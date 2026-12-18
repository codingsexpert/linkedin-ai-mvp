"""Hybrid search and explainable job matching API endpoints."""

import time
from collections import defaultdict
from urllib.parse import quote_plus

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.catalog import CATALOG_DOCUMENTS
from app.ai.index_manager import get_index_manager
from app.ai.matching import JobMatchResult, compute_job_match
from app.ai.retrieval import (
    EntityType,
    RetrievalMode,
    SearchFilter,
)
from app.db.database import get_db
from app.db.models import Connection, Job, User
from app.schemas.retrieval import (
    JobMatchResponse,
    SearchResponse,
    SearchResultItem,
    SearchScoreBreakdown,
    SearchSuggestionItem,
    SearchSuggestResponse,
)

router = APIRouter(tags=["search-and-matching"])

_VALID_ENTITY_TYPES: set[str] = {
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
}

_INTENT_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("job", ("job", "jobs", "intern", "internship", "hiring", "role", "opening", "lpa", "salary")),
    ("company", ("company", "companies", "startup", "firm", "organization")),
    ("group", ("group", "groups", "community")),
    ("course", ("course", "courses", "bootcamp", "tutorial", "curriculum")),
    ("product", ("product", "products", "tool", "tools", "toolkit", "middleware")),
    ("school", ("school", "schools", "college", "university", "nit", "iit", "iiit", "iisc")),
    ("event", ("event", "events", "meetup", "hackathon", "webinar", "conference")),
    ("service", ("service", "services", "consulting", "audit", "agency")),
    ("post", ("post", "posts", "discussion", "article")),
    ("user", ("people", "person", "recruiter", "engineer", "developer", "student", "mentor")),
)


def detect_search_intent(query: str) -> str:
    tokens = set(query.lower().split())
    for intent, keywords in _INTENT_KEYWORDS:
        if any(kw in tokens for kw in keywords):
            return intent
    return "all"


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


@router.get("/api/search/suggest", response_model=SearchSuggestResponse)
async def search_suggest(
    q: str = Query(..., min_length=1, max_length=120),
    viewer_id: str | None = Query(default=None),
    limit: int = Query(default=7, ge=1, le=12),
    db: AsyncSession = Depends(get_db),
) -> SearchSuggestResponse:
    """Fast prefix + degree-ranked typeahead endpoint for the top search bar."""
    start = time.perf_counter()
    needle = q.strip().lower()
    if not needle:
        return SearchSuggestResponse(query=q, latency_ms=0.0, suggestions=[])

    users = list((await db.scalars(select(User))).all())
    jobs = list((await db.scalars(select(Job))).all())
    edges = list(
        (await db.scalars(select(Connection).where(Connection.status == "accepted"))).all()
    )

    # Compute 1st and 2nd degree sets relative to viewer_id
    adj: dict[str, set[str]] = defaultdict(set)
    for edge in edges:
        adj[edge.user_a_id].add(edge.user_b_id)
        adj[edge.user_b_id].add(edge.user_a_id)

    first_deg = adj.get(viewer_id, set()) if viewer_id else set()
    second_deg: set[str] = set()
    if viewer_id:
        for friend in first_deg:
            second_deg.update(adj.get(friend, set()))
        second_deg.discard(viewer_id)
        second_deg -= first_deg

    scored: list[SearchSuggestionItem] = []

    for u in users:
        name_l = u.name.lower()
        words = name_l.split()
        handle_l = u.handle.lower()
        headline_l = u.headline.lower()
        company_l = u.company.lower()
        skills_l = [s.lower() for s in u.skills]

        base = 0.0
        if name_l.startswith(needle):
            base = 100.0
        elif any(w.startswith(needle) for w in words):
            base = 85.0
        elif handle_l.startswith(needle) or company_l.startswith(needle):
            base = 68.0
        elif any(s.startswith(needle) for s in skills_l):
            base = 62.0
        elif needle in name_l:
            base = 52.0
        elif needle in headline_l or needle in company_l or any(needle in s for s in skills_l):
            base = 38.0

        if base <= 0.0:
            continue

        if viewer_id and u.id == viewer_id:
            degree, boost = "You", 14.0
        elif u.id in first_deg:
            degree, boost = "1st", 9.0
        elif u.id in second_deg:
            degree, boost = "2nd", 5.0
        else:
            degree, boost = "3rd+", 0.0

        if u.verified_builder:
            boost += 3.0

        scored.append(
            SearchSuggestionItem(
                doc_id=u.id,
                entity_type="user",
                title=u.name,
                subtitle=u.headline,
                degree=degree,
                verified_builder=u.verified_builder,
                score=round(base + boost, 2),
                href=f"/profile/{u.id}",
            )
        )

    for j in jobs:
        title_l = j.title.lower()
        company_l = j.company.lower()
        skills_l = [s.lower() for s in [*j.required_skills, *j.preferred_skills]]
        j_score = 0.0
        if title_l.startswith(needle) or company_l.startswith(needle):
            j_score = 55.0
        elif needle in title_l or needle in company_l or any(needle in s for s in skills_l):
            j_score = 32.0
        if j_score > 0.0 and j.trust_score >= 0.5:
            scored.append(
                SearchSuggestionItem(
                    doc_id=j.id,
                    entity_type="job",
                    title=j.title,
                    subtitle=f"{j.company} · {j.location}",
                    degree="Job",
                    verified_builder=False,
                    score=j_score,
                    href=f"/copilot?jobId={j.id}",
                )
            )

    for doc in CATALOG_DOCUMENTS:
        title_l = doc.title.lower()
        sub_l = doc.subtitle.lower()
        text_l = doc.text.lower()
        skills_l = [s.lower() for s in doc.skills]
        c_score = 0.0
        if title_l.startswith(needle):
            c_score = 72.0
        elif needle in title_l:
            c_score = 58.0
        elif any(s.startswith(needle) for s in skills_l):
            c_score = 46.0
        elif needle in sub_l or needle in text_l:
            c_score = 30.0
        if c_score > 0.0:
            scored.append(
                SearchSuggestionItem(
                    doc_id=doc.doc_id,
                    entity_type=doc.entity_type,
                    title=doc.title,
                    subtitle=doc.subtitle,
                    degree=doc.entity_type.title(),
                    verified_builder=False,
                    score=c_score,
                    href=f"/search?q={quote_plus(doc.title)}&entity_types={doc.entity_type}",
                )
            )

    scored.sort(key=lambda item: (-item.score, item.title.lower()))
    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
    return SearchSuggestResponse(query=q, latency_ms=elapsed_ms, suggestions=scored[:limit])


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
    index_manager = get_index_manager()
    detected_intent = detect_search_intent(q)
    base_filters = SearchFilter(
        entity_types=None,
        location=location,
        experience_level=experience_level,
        is_remote=is_remote,
        min_trust_score=min_trust_score,
    )
    all_candidates = await index_manager.search_async(
        db, q, mode=mode, filters=base_filters, top_k=50
    )
    # Strict relevance gate: never return random unrelated docs when neither lexical nor dense match
    relevant_all = [
        item for item in all_candidates if item.bm25_score > 0.0 or item.vector_score >= 0.28
    ]
    facet_counts: dict[str, int] = {}
    for item in relevant_all:
        et = item.document.entity_type
        facet_counts[et] = facet_counts.get(et, 0) + 1

    if parsed_types:
        scored_docs = [item for item in relevant_all if item.document.entity_type in parsed_types]
    else:
        scored_docs = relevant_all
    scored_docs = scored_docs[:top_k]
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
        detected_intent=detected_intent,
        facet_counts=facet_counts,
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
