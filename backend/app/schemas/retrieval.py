"""Pydantic schemas for hybrid search explainability and candidate-job matching."""

from typing import Any, Literal

from pydantic import BaseModel, Field


class SearchScoreBreakdown(BaseModel):
    bm25_score: float
    vector_score: float
    rrf_score: float
    rerank_score: float
    bm25_rank: int | None
    vector_rank: int | None
    term_coverage: float
    matched_terms: list[str]
    matched_skills: list[str]


VerticalType = Literal[
    "user",
    "post",
    "job",
    "company",
    "group",
    "course",
    "product",
    "school",
    "event",
    "service",
]


class SearchResultItem(BaseModel):
    doc_id: str
    entity_type: VerticalType
    title: str
    subtitle: str
    snippet: str
    skills: list[str]
    metadata: dict[str, Any]
    scores: SearchScoreBreakdown


class SearchResponse(BaseModel):
    query: str
    mode: Literal["hybrid", "bm25", "vector"]
    rrf_k: int = 60
    detected_intent: str = "all"
    facet_counts: dict[str, int] = Field(default_factory=dict)
    total_results: int
    latency_ms: float
    results: list[SearchResultItem]


class SearchSuggestionItem(BaseModel):
    doc_id: str
    entity_type: VerticalType
    title: str
    subtitle: str
    degree: str = ""
    verified_builder: bool = False
    score: float
    href: str


class SearchSuggestResponse(BaseModel):
    query: str
    latency_ms: float
    suggestions: list[SearchSuggestionItem]


class JobMatchResponse(BaseModel):
    user_id: str
    job_id: str
    job_title: str
    company: str
    match_percentage: int = Field(..., ge=0, le=100)
    skill_coverage: float
    semantic_similarity: float
    experience_fit: float
    matched_required_skills: list[str]
    missing_required_skills: list[str]
    matched_preferred_skills: list[str]
    trust_score: float
    trust_warning: str | None = None
    explanation: str
