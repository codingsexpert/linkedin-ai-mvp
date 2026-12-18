"""Feed post CRUD and engagement endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.extraction import auto_tag_text
from app.ai.guardrails import inspect_input
from app.db.database import get_db
from app.db.models import Comment, Post, User
from app.schemas.core import PostCreate, PostRead, UserSummary

router = APIRouter(prefix="/api/posts", tags=["posts"])


def _serialize_post(post: Post, comments_count: int) -> PostRead:
    return PostRead(
        id=post.id,
        author_id=post.author_id,
        content=post.content,
        tags=post.tags,
        likes_count=post.likes_count,
        shares_count=post.shares_count,
        moderation_status=post.moderation_status,
        moderation_flags=post.moderation_flags,
        created_at=post.created_at,
        author=UserSummary.model_validate(post.author) if post.author else None,
        comments_count=comments_count,
    )


@router.get("", response_model=list[PostRead])
async def list_posts(
    author_id: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> list[PostRead]:
    stmt = select(Post).options(selectinload(Post.author)).order_by(Post.created_at.desc())
    if author_id:
        stmt = stmt.where(Post.author_id == author_id)
    result = list((await db.scalars(stmt)).all())

    if tag:
        normalized_tag = tag.lower().lstrip("#")
        result = [p for p in result if any(t.lower().lstrip("#") == normalized_tag for t in p.tags)]

    page = result[offset : offset + limit]
    if not page:
        return []

    post_ids = [p.id for p in page]
    counts_rows = await db.execute(
        select(Comment.post_id, func.count(Comment.id))
        .where(Comment.post_id.in_(post_ids))
        .group_by(Comment.post_id)
    )
    comment_counts = {post_id: int(count) for post_id, count in counts_rows.all()}
    return [_serialize_post(post, comment_counts.get(post.id, 0)) for post in page]


@router.get("/{post_id}", response_model=PostRead)
async def get_post(post_id: str, db: AsyncSession = Depends(get_db)) -> PostRead:
    stmt = select(Post).options(selectinload(Post.author)).where(Post.id == post_id)
    post = await db.scalar(stmt)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    comments_count = int(
        await db.scalar(select(func.count(Comment.id)).where(Comment.post_id == post_id)) or 0
    )
    return _serialize_post(post, comments_count)


@router.post("", response_model=PostRead, status_code=status.HTTP_201_CREATED)
async def create_post(payload: PostCreate, db: AsyncSession = Depends(get_db)) -> PostRead:
    author = await db.get(User, payload.author_id)
    if not author:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Author not found")

    guard = inspect_input(payload.content, block_on_injection=False)
    cleaned_tags = [t if t.startswith("#") else f"#{t}" for t in payload.tags if t.strip()]
    if not cleaned_tags:
        cleaned_tags = auto_tag_text(guard.sanitized_text)
    moderation_status = "flagged" if guard.flags else "approved"
    post = Post(
        author_id=payload.author_id,
        content=guard.sanitized_text.strip(),
        tags=cleaned_tags,
        moderation_status=moderation_status,
        moderation_flags=guard.flags,
    )
    db.add(post)
    await db.commit()
    await db.refresh(post)
    post.author = author
    return _serialize_post(post, 0)


@router.post("/{post_id}/like", response_model=PostRead)
async def like_post(post_id: str, db: AsyncSession = Depends(get_db)) -> PostRead:
    stmt = select(Post).options(selectinload(Post.author)).where(Post.id == post_id)
    post = await db.scalar(stmt)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    post.likes_count += 1
    await db.commit()
    await db.refresh(post)
    comments_count = int(
        await db.scalar(select(func.count(Comment.id)).where(Comment.post_id == post_id)) or 0
    )
    return _serialize_post(post, comments_count)


@router.delete("/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_post(post_id: str, db: AsyncSession = Depends(get_db)) -> None:
    post = await db.get(Post, post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    await db.delete(post)
    await db.commit()
