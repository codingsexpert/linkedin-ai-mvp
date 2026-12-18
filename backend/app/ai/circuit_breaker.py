"""Stateful per-provider circuit breaker (closed → open → half_open)."""

from __future__ import annotations

import time
from dataclasses import dataclass
from threading import Lock
from typing import Any, Literal

BreakerState = Literal["closed", "open", "half_open"]


@dataclass
class _ProviderBreaker:
    state: BreakerState = "closed"
    consecutive_failures: int = 0
    opened_at: float = 0.0
    total_failures: int = 0
    total_successes: int = 0
    short_circuited_requests: int = 0


class CircuitBreakerRegistry:
    """Thread-safe registry tracking independent circuit breakers per LLM provider."""

    def __init__(
        self,
        *,
        failure_threshold: int = 3,
        recovery_seconds: float = 30.0,
    ) -> None:
        self.failure_threshold = failure_threshold
        self.recovery_seconds = recovery_seconds
        self._breakers: dict[str, _ProviderBreaker] = {}
        self._lock = Lock()

    def _get(self, provider: str) -> _ProviderBreaker:
        if provider not in self._breakers:
            self._breakers[provider] = _ProviderBreaker()
        return self._breakers[provider]

    def allow_request(self, provider: str) -> bool:
        now = time.monotonic()
        with self._lock:
            br = self._get(provider)
            if br.state == "closed":
                return True
            if br.state == "open":
                if (now - br.opened_at) >= self.recovery_seconds:
                    br.state = "half_open"
                    return True
                br.short_circuited_requests += 1
                return False
            # half_open allows a probe call
            return True

    def record_success(self, provider: str) -> None:
        with self._lock:
            br = self._get(provider)
            br.consecutive_failures = 0
            br.state = "closed"
            br.total_successes += 1

    def record_failure(self, provider: str) -> None:
        now = time.monotonic()
        with self._lock:
            br = self._get(provider)
            br.consecutive_failures += 1
            br.total_failures += 1
            if br.state == "half_open" or br.consecutive_failures >= self.failure_threshold:
                br.state = "open"
                br.opened_at = now

    def reset(self) -> None:
        with self._lock:
            self._breakers.clear()

    def stats(self) -> dict[str, Any]:
        with self._lock:
            return {
                name: {
                    "state": br.state,
                    "consecutive_failures": br.consecutive_failures,
                    "total_failures": br.total_failures,
                    "total_successes": br.total_successes,
                    "short_circuited_requests": br.short_circuited_requests,
                }
                for name, br in sorted(self._breakers.items())
            }


_default_registry: CircuitBreakerRegistry | None = None


def get_circuit_breakers() -> CircuitBreakerRegistry:
    global _default_registry
    if _default_registry is None:
        from app.config import get_settings

        settings = get_settings()
        _default_registry = CircuitBreakerRegistry(
            failure_threshold=settings.circuit_breaker_failure_threshold,
            recovery_seconds=settings.circuit_breaker_recovery_seconds,
        )
    return _default_registry
