"""API endpoints for structured extraction and content copilots."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.extraction import (
    compose_linkedin_post,
    parse_resume,
    run_recruiter_search,
    summarize_post_thread,
)
from app.db.database import get_db
from app.db.models import Comment, Post
from app.schemas.extraction import (
    ComposePostRequest,
    ComposePostResponse,
    RecruiterSearchRequest,
    RecruiterSearchResponse,
    ResumeParseRequest,
    ResumeParseResponse,
    ThreadSummaryResponse,
)

router = APIRouter(prefix="/api/ai", tags=["extraction-and-copilots"])


@router.post("/parse-resume", response_model=ResumeParseResponse)
async def parse_resume_endpoint(
    payload: ResumeParseRequest,
    db: AsyncSession = Depends(get_db),
) -> ResumeParseResponse:
    try:
        data = await parse_resume(db, raw_text=payload.raw_text)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return ResumeParseResponse(**data)


@router.post("/recruiter-search", response_model=RecruiterSearchResponse)
async def recruiter_search_endpoint(
    payload: RecruiterSearchRequest,
    db: AsyncSession = Depends(get_db),
) -> RecruiterSearchResponse:
    try:
        data = await run_recruiter_search(db, query=payload.query, top_k=payload.top_k)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return RecruiterSearchResponse(**data)


@router.post("/compose-post", response_model=ComposePostResponse)
async def compose_post_endpoint(
    payload: ComposePostRequest,
    db: AsyncSession = Depends(get_db),
) -> ComposePostResponse:
    try:
        data = await compose_linkedin_post(db, idea=payload.idea, tone=payload.tone)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return ComposePostResponse(**data)


@router.post("/summarize-thread/{post_id}", response_model=ThreadSummaryResponse)
async def summarize_thread_endpoint(
    post_id: str,
    db: AsyncSession = Depends(get_db),
) -> ThreadSummaryResponse:
    post = await db.get(Post, post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    comments = list(
        (
            await db.scalars(
                select(Comment)
                .options(selectinload(Comment.author))
                .where(Comment.post_id == post_id)
                .order_by(Comment.created_at.asc())
            )
        ).all()
    )
    data = await summarize_post_thread(db, post=post, comments=comments)
    return ThreadSummaryResponse(**data)
