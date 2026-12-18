"""Pydantic schemas for guardrails, traces, metrics, and human-in-the-loop feedback."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class GuardrailCheckRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=6000)
    block_on_injection: bool = True


class GuardrailCheckResponse(BaseModel):
    allowed: bool
    risk_level: Literal["safe", "warn", "block"]
    sanitized_text: str
    flags: list[str]
    pii_redacted: list[str]
    injection_score: float
    spam_score: float
    trace_id: str | None = None


class TraceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    request_id: str = ""
    endpoint: str
    model_tier: str
    model_name: str
    cache_hit: bool
    guardrail_flagged: bool
    verification_passed: bool
    prompt_tokens: int
    completion_tokens: int
    estimated_cost_usd: float
    total_latency_ms: float
    spans: list[dict[str, Any]]
    created_at: datetime


class FeedbackCreate(BaseModel):
    trace_id: str
    rating: Literal[1, -1]
    note: str = Field(default="", max_length=500)


class FeedbackRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    trace_id: str
    rating: int
    note: str
    created_at: datetime


class MetricsSummaryResponse(BaseModel):
    total_requests: int
    cache_hit_rate: float
    guardrail_flag_rate: float
    verification_pass_rate: float
    avg_latency_ms: float
    p95_latency_ms: float
    total_prompt_tokens: int
    total_completion_tokens: int
    total_estimated_cost_usd: float
    requests_by_tier: dict[str, int]
    requests_by_endpoint: dict[str, int]
    feedback: dict[str, int]
    semantic_cache: dict[str, Any]
    index_manager: dict[str, Any] = Field(default_factory=dict)
    circuit_breakers: dict[str, Any] = Field(default_factory=dict)
    prompt_versions: dict[str, str] = Field(default_factory=dict)
