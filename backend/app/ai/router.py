"""Tiered model router with retries, exponential fallback, and zero-key demo mode."""

from __future__ import annotations

import asyncio
import math
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

import httpx

from app.ai.circuit_breaker import CircuitBreakerRegistry, get_circuit_breakers
from app.config import Settings, get_settings

ModelTier = Literal["fast", "reasoning", "demo"]

# Indicative USD pricing per 1K tokens used for transparent cost telemetry.
COST_PER_1K_TOKENS: dict[ModelTier, tuple[float, float]] = {
    "fast": (0.00010, 0.00040),
    "reasoning": (0.00125, 0.00500),
    "demo": (0.0, 0.0),
}


def estimate_tokens(text: str) -> int:
    """Fast deterministic token approximation (~4 chars per token)."""
    if not text:
        return 0
    return max(1, math.ceil(len(text) / 4))


def estimate_cost_usd(tier: ModelTier, prompt_tokens: int, completion_tokens: int) -> float:
    in_rate, out_rate = COST_PER_1K_TOKENS[tier]
    cost = (prompt_tokens / 1000.0) * in_rate + (completion_tokens / 1000.0) * out_rate
    return round(cost, 6)


@dataclass
class ModelResponse:
    """Normalized response returned across live LLM providers and demo mode."""

    text: str
    tier_used: ModelTier
    model_name: str
    provider: str
    prompt_tokens: int
    completion_tokens: int
    estimated_cost_usd: float
    latency_ms: float
    fallback_used: bool = False
    attempts: int = 1


DEFAULT_MODELS: dict[str, dict[ModelTier, str]] = {
    "groq": {"fast": "openai/gpt-oss-20b", "reasoning": "openai/gpt-oss-120b"},
    "gemini": {"fast": "gemini-3-flash-preview", "reasoning": "gemini-3-flash-preview"},
    "openai": {"fast": "gpt-4o-mini", "reasoning": "gpt-4o"},
}


class ModelRouter:
    """Routes prompts across fast/reasoning providers with circuit breaker & fallback."""

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        max_retries: int = 1,
        breakers: CircuitBreakerRegistry | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.max_retries = max_retries
        self.breakers = breakers or get_circuit_breakers()

    def select_tier(self, task_complexity: Literal["simple", "complex"]) -> ModelTier:
        if self.settings.effective_demo_mode:
            return "demo"
        return "fast" if task_complexity == "simple" else "reasoning"

    def _model_name_for_tier(self, tier: ModelTier, provider: str = "gemini") -> str:
        if tier == "demo":
            return "deterministic-demo-v1"
        provider_models = DEFAULT_MODELS.get(provider)
        if provider_models and tier in provider_models:
            return provider_models[tier]
        return self.settings.fast_model if tier == "fast" else self.settings.reasoning_model

    def _configured_providers(self, requested_tier: ModelTier) -> list[str]:
        if self.settings.effective_demo_mode:
            return []
        if self.settings.llm_provider != "auto":
            return [self.settings.llm_provider]
        # Prefer Groq (low-latency & active reasoning) -> Gemini -> OpenAI
        order = ("groq", "gemini", "openai")
        key_map = {
            "openai": self.settings.openai_api_key,
            "groq": self.settings.groq_api_key,
            "gemini": self.settings.gemini_api_key,
        }
        return [p for p in order if key_map.get(p)]

    def _provider_name(self) -> str:
        configured = self._configured_providers("reasoning")
        return configured[0] if configured else "local-demo"

    async def _call_live_provider(
        self,
        *,
        provider: str,
        model_name: str,
        system_prompt: str,
        user_prompt: str,
    ) -> str:
        async with httpx.AsyncClient(timeout=15.0) as client:
            if provider == "gemini" and self.settings.gemini_api_key:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model_name}:generateContent"
                )
                resp = await client.post(
                    url,
                    params={"key": self.settings.gemini_api_key},
                    json={
                        "contents": [
                            {"parts": [{"text": f"{system_prompt}\n\n{user_prompt}".strip()}]}
                        ]
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return str(data["candidates"][0]["content"]["parts"][0]["text"])

            if provider in {"openai", "groq"}:
                base_url = (
                    "https://api.openai.com/v1/chat/completions"
                    if provider == "openai"
                    else "https://api.groq.com/openai/v1/chat/completions"
                )
                api_key = (
                    self.settings.openai_api_key
                    if provider == "openai"
                    else self.settings.groq_api_key
                )
                if not api_key:
                    raise RuntimeError(f"Missing API key for provider '{provider}'")
                resp = await client.post(
                    base_url,
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={
                        "model": model_name,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.2,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return str(data["choices"][0]["message"]["content"])

        raise RuntimeError(f"Unsupported or unconfigured provider '{provider}'")

    async def generate(
        self,
        *,
        task_complexity: Literal["simple", "complex"],
        system_prompt: str,
        user_prompt: str,
        demo_fn: Callable[[], str],
    ) -> ModelResponse:
        """Execute generation via routed provider, falling back cleanly to ``demo_fn``."""
        start = time.perf_counter()
        requested_tier = self.select_tier(task_complexity)
        prompt_tokens = estimate_tokens(f"{system_prompt}\n{user_prompt}")

        if requested_tier == "demo":
            output = demo_fn()
            completion_tokens = estimate_tokens(output)
            elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
            return ModelResponse(
                text=output,
                tier_used="demo",
                model_name=self._model_name_for_tier("demo"),
                provider="local-demo",
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                estimated_cost_usd=0.0,
                latency_ms=elapsed_ms,
                fallback_used=False,
                attempts=1,
            )

        providers = self._configured_providers(requested_tier)
        if not providers:
            output = demo_fn()
            completion_tokens = estimate_tokens(output)
            elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
            return ModelResponse(
                text=output,
                tier_used="demo",
                model_name=self._model_name_for_tier("demo"),
                provider="local-demo",
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                estimated_cost_usd=0.0,
                latency_ms=elapsed_ms,
                fallback_used=False,
                attempts=1,
            )

        tier_chain: list[ModelTier] = (
            ["reasoning", "fast"] if requested_tier == "reasoning" else ["fast"]
        )
        attempts = 0
        any_circuit_open = False
        for p_idx, provider in enumerate(providers):
            if not self.breakers.allow_request(provider):
                any_circuit_open = True
                continue
            for tier in tier_chain:
                model_name = self._model_name_for_tier(tier, provider)
                for retry_idx in range(self.max_retries + 1):
                    attempts += 1
                    try:
                        output = await self._call_live_provider(
                            provider=provider,
                            model_name=model_name,
                            system_prompt=system_prompt,
                            user_prompt=user_prompt,
                        )
                        self.breakers.record_success(provider)
                        completion_tokens = estimate_tokens(output)
                        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
                        return ModelResponse(
                            text=output,
                            tier_used=tier,
                            model_name=model_name,
                            provider=provider,
                            prompt_tokens=prompt_tokens,
                            completion_tokens=completion_tokens,
                            estimated_cost_usd=estimate_cost_usd(
                                tier, prompt_tokens, completion_tokens
                            ),
                            latency_ms=elapsed_ms,
                            fallback_used=(p_idx > 0 or tier != requested_tier or retry_idx > 0),
                            attempts=attempts,
                        )
                    except Exception:
                        self.breakers.record_failure(provider)
                        if retry_idx < self.max_retries:
                            await asyncio.sleep(0.05 * (2**retry_idx))

        # Circuit-breaker fallback to deterministic local engine
        output = demo_fn()
        completion_tokens = estimate_tokens(output)
        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
        fallback_provider = (
            "local-demo-circuit-open"
            if any_circuit_open and attempts == 0
            else "local-demo-fallback"
        )
        return ModelResponse(
            text=output,
            tier_used="demo",
            model_name=self._model_name_for_tier("demo"),
            provider=fallback_provider,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            estimated_cost_usd=0.0,
            latency_ms=elapsed_ms,
            fallback_used=True,
            attempts=attempts if attempts == 0 and any_circuit_open else attempts + 1,
        )
