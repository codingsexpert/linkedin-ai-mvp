"""AI guardrails, trace inspection, metrics, cache admin, and feedback endpoints."""

import time

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.cache import get_semantic_cache
from app.ai.guardrails import inspect_input
from app.ai.telemetry import compute_metrics_summary, record_ai_trace
from app.auth import Principal, require_roles
from app.db.database import get_db
from app.db.models import AIFeedback, AITrace
from app.schemas.ai_core import (
    FeedbackCreate,
    FeedbackRead,
    GuardrailCheckRequest,
    GuardrailCheckResponse,
    MetricsSummaryResponse,
    TraceRead,
)

router = APIRouter(tags=["ai-core-observability"])


@router.post("/api/ai/guardrails/check", response_model=GuardrailCheckResponse)
async def check_guardrails(
    payload: GuardrailCheckRequest,
    db: AsyncSession = Depends(get_db),
) -> GuardrailCheckResponse:
    start = time.perf_counter()
    result = inspect_input(payload.text, block_on_injection=payload.block_on_injection)
    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)

    trace = await record_ai_trace(
        db,
        endpoint="/api/ai/guardrails/check",
        model_tier="fast",
        model_name="guardrails-rule-engine-v1",
        cache_hit=False,
        guardrail_flagged=bool(result.flags),
        verification_passed=result.allowed,
        prompt_tokens=0,
        completion_tokens=0,
        estimated_cost_usd=0.0,
        total_latency_ms=elapsed_ms,
        spans=[
            {
                "node": "guardrails_inspect",
                "status": "completed",
                "latency_ms": elapsed_ms,
                "risk_level": result.risk_level,
                "flags": result.flags,
            }
        ],
    )
    return GuardrailCheckResponse(
        allowed=result.allowed,
        risk_level=result.risk_level,
        sanitized_text=result.sanitized_text,
        flags=result.flags,
        pii_redacted=result.pii_redacted,
        injection_score=result.injection_score,
        spam_score=result.spam_score,
        trace_id=trace.id,
    )


@router.get("/api/traces", response_model=list[TraceRead])
async def list_traces(
    endpoint: str | None = Query(default=None),
    model_tier: str | None = Query(default=None),
    cache_hit: bool | None = Query(default=None),
    guardrail_flagged: bool | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
) -> list[AITrace]:
    stmt = select(AITrace).order_by(AITrace.created_at.desc()).limit(limit)
    if endpoint:
        stmt = stmt.where(AITrace.endpoint == endpoint)
    if model_tier:
        stmt = stmt.where(AITrace.model_tier == model_tier)
    if cache_hit is not None:
        stmt = stmt.where(AITrace.cache_hit == cache_hit)
    if guardrail_flagged is not None:
        stmt = stmt.where(AITrace.guardrail_flagged == guardrail_flagged)
    return list((await db.scalars(stmt)).all())


@router.get("/api/traces/{trace_id}", response_model=TraceRead)
async def get_trace(trace_id: str, db: AsyncSession = Depends(get_db)) -> AITrace:
    trace = await db.get(AITrace, trace_id)
    if not trace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trace not found")
    return trace


@router.get("/api/metrics", response_model=MetricsSummaryResponse)
async def get_metrics(db: AsyncSession = Depends(get_db)) -> MetricsSummaryResponse:
    summary = await compute_metrics_summary(db)
    return MetricsSummaryResponse(**summary)


@router.post("/api/feedback", response_model=FeedbackRead, status_code=status.HTTP_201_CREATED)
async def submit_feedback(
    payload: FeedbackCreate,
    db: AsyncSession = Depends(get_db),
) -> AIFeedback:
    trace = await db.get(AITrace, payload.trace_id)
    if not trace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trace not found")
    feedback = AIFeedback(
        trace_id=payload.trace_id,
        rating=payload.rating,
        note=payload.note.strip(),
    )
    db.add(feedback)
    await db.commit()
    await db.refresh(feedback)
    return feedback


@router.post("/api/ai/cache/clear")
async def clear_semantic_cache(
    _: Principal | None = Depends(require_roles("recruiter", "admin")),
) -> dict[str, str]:
    get_semantic_cache().clear()
    return {"status": "cleared"}
