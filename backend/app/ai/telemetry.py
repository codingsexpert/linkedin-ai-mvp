"""Observability helpers persisting AI traces, spans, and aggregate metrics."""

from __future__ import annotations

import math
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.cache import get_semantic_cache
from app.ai.circuit_breaker import get_circuit_breakers
from app.ai.index_manager import get_index_manager
from app.ai.prompts import list_prompt_versions
from app.context import request_id_var
from app.db.models import AIFeedback, AITrace


async def record_ai_trace(
    db: AsyncSession,
    *,
    endpoint: str,
    model_tier: str,
    model_name: str,
    cache_hit: bool,
    guardrail_flagged: bool,
    verification_passed: bool,
    prompt_tokens: int,
    completion_tokens: int,
    estimated_cost_usd: float,
    total_latency_ms: float,
    spans: list[dict[str, Any]] | None = None,
    request_id: str | None = None,
) -> AITrace:
    """Persist a structured trace record for inspection in ``/ai-console``."""
    trace = AITrace(
        request_id=request_id if request_id is not None else request_id_var.get(""),
        endpoint=endpoint,
        model_tier=model_tier,
        model_name=model_name,
        cache_hit=cache_hit,
        guardrail_flagged=guardrail_flagged,
        verification_passed=verification_passed,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        estimated_cost_usd=round(estimated_cost_usd, 6),
        total_latency_ms=round(total_latency_ms, 2),
        spans=spans or [],
    )
    db.add(trace)
    await db.commit()
    await db.refresh(trace)
    return trace


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, math.ceil(pct * len(ordered)) - 1))
    return round(ordered[idx], 2)


async def compute_metrics_summary(db: AsyncSession) -> dict[str, Any]:
    """Compute live operational AI metrics across traces, feedback, and semantic cache."""
    traces = list((await db.scalars(select(AITrace))).all())
    feedback_rows = list((await db.scalars(select(AIFeedback))).all())

    total = len(traces)
    latencies = [t.total_latency_ms for t in traces]
    by_tier: dict[str, int] = {}
    by_endpoint: dict[str, int] = {}
    for trace in traces:
        by_tier[trace.model_tier] = by_tier.get(trace.model_tier, 0) + 1
        by_endpoint[trace.endpoint] = by_endpoint.get(trace.endpoint, 0) + 1

    cache_hits = sum(1 for t in traces if t.cache_hit)
    guardrail_flags = sum(1 for t in traces if t.guardrail_flagged)
    verified = sum(1 for t in traces if t.verification_passed)
    thumbs_up = sum(1 for f in feedback_rows if f.rating > 0)
    thumbs_down = sum(1 for f in feedback_rows if f.rating < 0)

    return {
        "total_requests": total,
        "cache_hit_rate": round(cache_hits / total, 4) if total else 0.0,
        "guardrail_flag_rate": round(guardrail_flags / total, 4) if total else 0.0,
        "verification_pass_rate": round(verified / total, 4) if total else 1.0,
        "avg_latency_ms": round(sum(latencies) / total, 2) if total else 0.0,
        "p95_latency_ms": _percentile(latencies, 0.95),
        "total_prompt_tokens": sum(t.prompt_tokens for t in traces),
        "total_completion_tokens": sum(t.completion_tokens for t in traces),
        "total_estimated_cost_usd": round(sum(t.estimated_cost_usd for t in traces), 6),
        "requests_by_tier": by_tier,
        "requests_by_endpoint": by_endpoint,
        "feedback": {"thumbs_up": thumbs_up, "thumbs_down": thumbs_down},
        "semantic_cache": get_semantic_cache().stats(),
        "index_manager": get_index_manager().stats(),
        "circuit_breakers": get_circuit_breakers().stats(),
        "prompt_versions": list_prompt_versions(),
    }
