"""API endpoints for Grounded RAG ('Ask My Network') and AI Career Twin."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.rag import RAGResponseData, ask_career_twin, ask_network
from app.db.database import get_db
from app.schemas.rag import AskNetworkRequest, CitationSchema, RAGResponse, TwinChatRequest

router = APIRouter(prefix="/api/ai", tags=["rag-and-twin"])


def _serialize_rag(data: RAGResponseData) -> RAGResponse:
    return RAGResponse(
        answer=data.answer,
        citations=[CitationSchema(**c.__dict__) for c in data.citations],
        grounded=data.grounded,
        refused=data.refused,
        verification_passed=data.verification_passed,
        faithfulness_score=data.faithfulness_score,
        invalid_citations=data.invalid_citations,
        unsupported_claims=data.unsupported_claims,
        cache_hit=data.cache_hit,
        guardrail_flags=data.guardrail_flags,
        model_tier=data.model_tier,
        model_name=data.model_name,
        prompt_tokens=data.prompt_tokens,
        completion_tokens=data.completion_tokens,
        estimated_cost_usd=data.estimated_cost_usd,
        total_latency_ms=data.total_latency_ms,
        trace_id=data.trace_id,
        spans=data.spans,
    )


@router.post("/ask-network", response_model=RAGResponse)
async def ask_my_network(
    payload: AskNetworkRequest,
    db: AsyncSession = Depends(get_db),
) -> RAGResponse:
    result = await ask_network(db, query=payload.query, top_k=payload.top_k)
    return _serialize_rag(result)


@router.post("/twin/{user_id}", response_model=RAGResponse)
async def chat_with_career_twin(
    user_id: str,
    payload: TwinChatRequest,
    db: AsyncSession = Depends(get_db),
) -> RAGResponse:
    result = await ask_career_twin(db, user_id=user_id, question=payload.question)
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return _serialize_rag(result)
