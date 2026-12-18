"""Post comments endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.database import get_db
from app.db.models import Comment, Post, User
from app.schemas.core import CommentCreate, CommentRead, UserSummary
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/posts/{post_id}/comments", tags=["comments"])


@router.get("", response_model=list[CommentRead])
async def list_comments(post_id: str, db: AsyncSession = Depends(get_db)) -> list[CommentRead]:
    post = await db.get(Post, post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    stmt = (
        select(Comment)
        .options(selectinload(Comment.author))
        .where(Comment.post_id == post_id)
        .order_by(Comment.created_at.asc())
    )
    comments = list((await db.scalars(stmt)).all())
    return [
        CommentRead(
            id=c.id,
            post_id=c.post_id,
            author_id=c.author_id,
            content=c.content,
            created_at=c.created_at,
            author=UserSummary.model_validate(c.author) if c.author else None,
        )
        for c in comments
    ]


@router.post("", response_model=CommentRead, status_code=status.HTTP_201_CREATED)
async def create_comment(
    post_id: str,
    payload: CommentCreate,
    db: AsyncSession = Depends(get_db),
) -> CommentRead:
    post = await db.get(Post, post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    author = await db.get(User, payload.author_id)
    if not author:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Author not found")

    comment = Comment(post_id=post_id, author_id=payload.author_id, content=payload.content.strip())
    db.add(comment)
    await create_notification(
        db,
        recipient_id=post.author_id,
        actor_id=payload.author_id,
        kind="comment",
        entity_id=post_id,
        title=f"{author.name} commented on your post",
        body=payload.content.strip()[:140],
        href=f"/profile/{post.author_id}",
    )
    await db.commit()
    await db.refresh(comment)
    return CommentRead(
        id=comment.id,
        post_id=comment.post_id,
        author_id=comment.author_id,
        content=comment.content,
        created_at=comment.created_at,
        author=UserSummary.model_validate(author),
    )
