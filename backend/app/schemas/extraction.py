"""Pydantic schemas for resume parsing, NL recruiter filters, post composer & thread summary."""

from typing import Literal

from pydantic import BaseModel, Field


class ResumeParseRequest(BaseModel):
    raw_text: str = Field(..., min_length=20, max_length=15000)


class ResumeParseResponse(BaseModel):
    detected_name: str
    suggested_headline: str
    summary: str
    skills: list[str]
    experience_level: Literal["fresher", "mid", "senior"]
    years_experience: float
    highlights: list[str]
    improvement_suggestions: list[str]
    pii_redacted: list[str]
    guardrail_flags: list[str]
    trace_id: str
    model_tier: str


class RecruiterSearchRequest(BaseModel):
    query: str = Field(..., min_length=3, max_length=500)
    top_k: int = Field(default=5, ge=1, le=20)


class ParsedRecruiterFilters(BaseModel):
    experience_level: str | None = None
    location: str | None = None
    open_to_work: bool | None = None
    role_type: str | None = None
    skills: list[str]
    semantic_query: str


class CandidateShortlistItem(BaseModel):
    user_id: str
    name: str
    headline: str
    location: str
    experience_level: str
    open_to_work: bool
    skills: list[str]
    matched_skills: list[str]
    rerank_score: float


class RecruiterSearchResponse(BaseModel):
    original_query: str
    parsed_filters: ParsedRecruiterFilters
    total_matches: int
    candidates: list[CandidateShortlistItem]
    trace_id: str
    latency_ms: float


class ComposePostRequest(BaseModel):
    idea: str = Field(..., min_length=5, max_length=1500)
    tone: Literal["professional", "storytelling", "concise", "technical"] = "professional"


class ComposePostResponse(BaseModel):
    draft: str
    tone: str
    hashtags: list[str]
    read_time_seconds: int
    pii_redacted: list[str]
    guardrail_flags: list[str]
    model_tier: str
    trace_id: str


class ThreadSummaryResponse(BaseModel):
    post_id: str
    comment_count: int
    topics: list[str]
    takeaways: list[str]
    open_questions: list[str]
    smart_replies: list[str]
    trace_id: str
