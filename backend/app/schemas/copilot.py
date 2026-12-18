"""Pydantic schemas for the Multi-Agent Career Copilot and SSE trace events."""

from typing import Any

from pydantic import BaseModel, Field


class CopilotRequest(BaseModel):
    user_id: str = Field(..., min_length=1)
    job_id: str = Field(..., min_length=1)
    goal: str = Field(
        default="Land an interview and draft a grounded referral message",
        min_length=2,
        max_length=500,
    )
    max_retries: int = Field(default=2, ge=0, le=3)
    simulate_ungrounded_first_draft: bool = False


class RoadmapMilestone(BaseModel):
    week: int
    focus: str
    tasks: list[str]
    deliverable: str


class AgentTraceEvent(BaseModel):
    node: str
    status: str
    latency_ms: float
    summary: str
    attempt: int
    details: dict[str, Any]


class CopilotResponse(BaseModel):
    trace_id: str
    user_id: str
    job_id: str
    goal: str
    blocked: bool
    refusal_reason: str | None = None
    match_percentage: int
    matched_required_skills: list[str]
    missing_required_skills: list[str]
    trust_warning: str | None = None
    warm_intro_path: list[str]
    similar_jobs: list[str]
    roadmap: list[RoadmapMilestone]
    outreach_draft: str
    verification_passed: bool
    faithfulness_score: float
    unsupported_claims: list[str]
    retries_used: int
    guardrail_flags: list[str]
    model_tier: str
    model_name: str
    total_latency_ms: float
    trace_events: list[AgentTraceEvent]
