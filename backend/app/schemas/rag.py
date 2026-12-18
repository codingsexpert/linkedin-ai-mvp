"""Pydantic schemas for grounded RAG and single-profile AI Career Twin."""

from typing import Any

from pydantic import BaseModel, Field


class AskNetworkRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=600)
    top_k: int = Field(default=5, ge=1, le=10)


class TwinChatRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)


class CitationSchema(BaseModel):
    citation_id: str
    doc_id: str
    entity_type: str
    title: str
    subtitle: str
    snippet: str
    rerank_score: float


class RAGResponse(BaseModel):
    answer: str
    citations: list[CitationSchema]
    grounded: bool
    refused: bool
    verification_passed: bool
    faithfulness_score: float
    invalid_citations: list[str]
    unsupported_claims: list[str]
    cache_hit: bool
    guardrail_flags: list[str]
    model_tier: str
    model_name: str
    prompt_tokens: int
    completion_tokens: int
    estimated_cost_usd: float
    total_latency_ms: float
    trace_id: str
    spans: list[dict[str, Any]]
