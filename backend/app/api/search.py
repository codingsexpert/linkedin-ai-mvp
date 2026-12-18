"""Hybrid search and explainable job matching API endpoints."""

import time

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.index_manager import get_index_manager
from app.ai.matching import JobMatchResult, compute_job_match
from app.ai.retrieval import (
    EntityType,
    RetrievalMode,
    SearchFilter,
)
from app.db.database import get_db
from app.db.models import Job, User
from app.schemas.retrieval import (
    JobMatchResponse,
    SearchResponse,
    SearchResultItem,
    SearchScoreBreakdown,
)

router = APIRouter(tags=["search-and-matching"])

_VALID_ENTITY_TYPES: set[str] = {"user", "post", "job"}


def _to_snippet(text: str, max_len: int = 220) -> str:
    compact = " ".join(text.split())
    if len(compact) <= max_len:
        return compact
    return compact[: max_len - 1].rstrip() + "…"


def _serialize_match(result: JobMatchResult) -> JobMatchResponse:
    return JobMatchResponse(
        user_id=result.user_id,
        job_id=result.job_id,
        job_title=result.job_title,
        company=result.company,
        match_percentage=result.match_percentage,
        skill_coverage=result.skill_coverage,
        semantic_similarity=result.semantic_similarity,
        experience_fit=result.experience_fit,
        matched_required_skills=result.matched_required_skills,
        missing_required_skills=result.missing_required_skills,
        matched_preferred_skills=result.matched_preferred_skills,
        trust_score=result.trust_score,
        trust_warning=result.trust_warning,
        explanation=result.explanation,
    )


@router.get("/api/search", response_model=SearchResponse)
async def hybrid_search(
    q: str = Query(..., min_length=1, max_length=300),
    mode: RetrievalMode = Query(default="hybrid"),
    entity_types: str | None = Query(
        default=None,
        description="Comma-separated entity types: user,post,job",
    ),
    location: str | None = Query(default=None),
    experience_level: str | None = Query(default=None),
    is_remote: bool | None = Query(default=None),
    min_trust_score: float | None = Query(default=None, ge=0.0, le=1.0),
    top_k: int = Query(default=10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
) -> SearchResponse:
    parsed_types: set[EntityType] | None = None
    if entity_types:
        raw_items = {item.strip().lower() for item in entity_types.split(",") if item.strip()}
        invalid = raw_items - _VALID_ENTITY_TYPES
        if invalid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid entity_types: {', '.join(sorted(invalid))}",
            )
        parsed_types = raw_items  # type: ignore[assignment]

    start = time.perf_counter()
    filters = SearchFilter(
        entity_types=parsed_types,
        location=location,
        experience_level=experience_level,
        is_remote=is_remote,
        min_trust_score=min_trust_score,
    )
    index_manager = get_index_manager()
    scored_docs = await index_manager.search_async(db, q, mode=mode, filters=filters, top_k=top_k)
    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)

    items = [
        SearchResultItem(
            doc_id=item.document.doc_id,
            entity_type=item.document.entity_type,
            title=item.document.title,
            subtitle=item.document.subtitle,
            snippet=_to_snippet(item.document.text),
            skills=item.document.skills,
            metadata=item.document.metadata,
            scores=SearchScoreBreakdown(
                bm25_score=item.bm25_score,
                vector_score=item.vector_score,
                rrf_score=item.rrf_score,
                rerank_score=item.rerank_score,
                bm25_rank=item.bm25_rank,
                vector_rank=item.vector_rank,
                term_coverage=item.term_coverage,
                matched_terms=item.matched_terms,
                matched_skills=item.matched_skills,
            ),
        )
        for item in scored_docs
    ]
    return SearchResponse(
        query=q,
        mode=mode,
        rrf_k=60,
        total_results=len(items),
        latency_ms=elapsed_ms,
        results=items,
    )


@router.get("/api/jobs/{job_id}/match", response_model=JobMatchResponse)
async def match_job_to_user(
    job_id: str,
    user_id: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> JobMatchResponse:
    job = await db.get(Job, job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return _serialize_match(compute_job_match(user, job))


@router.get("/api/jobs/matches/for-user/{user_id}", response_model=list[JobMatchResponse])
async def rank_jobs_for_user(
    user_id: str,
    min_trust_score: float | None = Query(default=None, ge=0.0, le=1.0),
    db: AsyncSession = Depends(get_db),
) -> list[JobMatchResponse]:
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    stmt = select(Job)
    if min_trust_score is not None:
        stmt = stmt.where(Job.trust_score >= min_trust_score)
    jobs = list((await db.scalars(stmt)).all())

    matches = [compute_job_match(user, job) for job in jobs]
    matches.sort(key=lambda m: m.match_percentage, reverse=True)
    return [_serialize_match(m) for m in matches]
