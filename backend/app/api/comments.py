"""Post comments endpoints with threaded replies and per-user multi-reactions."""

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.database import get_db
from app.db.models import Comment, CommentLike, Post, User
from app.schemas.core import CommentCreate, CommentRead, LikeToggleRequest, UserSummary
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/posts/{post_id}/comments", tags=["comments"])


async def _serialize_comments(
    db: AsyncSession,
    comments: list[Comment],
    post_author_id: str,
    viewer_id: str | None,
) -> list[CommentRead]:
    if not comments:
        return []
    c_ids = [c.id for c in comments]
    reply_counts: dict[str, int] = {}
    for c in comments:
        if c.parent_id:
            reply_counts[c.parent_id] = reply_counts.get(c.parent_id, 0) + 1

    likes = list(
        (await db.scalars(select(CommentLike).where(CommentLike.comment_id.in_(c_ids)))).all()
    )
    by_comment: dict[str, list[CommentLike]] = {}
    for lk in likes:
        by_comment.setdefault(lk.comment_id, []).append(lk)

    out: list[CommentRead] = []
    for c in comments:
        c_likes = by_comment.get(c.id, [])
        r_counts: dict[str, int] = {}
        my_rx: str | None = None
        for lk in c_likes:
            r_counts[lk.reaction_type] = r_counts.get(lk.reaction_type, 0) + 1
            if viewer_id and lk.user_id == viewer_id:
                my_rx = lk.reaction_type
        out.append(
            CommentRead(
                id=c.id,
                post_id=c.post_id,
                author_id=c.author_id,
                parent_id=c.parent_id,
                content=c.content,
                created_at=c.created_at,
                author=UserSummary.model_validate(c.author) if c.author else None,
                is_post_author=(c.author_id == post_author_id),
                likes_count=len(c_likes),
                replies_count=reply_counts.get(c.id, 0),
                my_reaction=my_rx,
                reaction_counts=r_counts,
            )
        )
    return out


@router.get("", response_model=list[CommentRead])
async def list_comments(
    post_id: str,
    viewer_id: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[CommentRead]:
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
    return await _serialize_comments(db, comments, post.author_id, viewer_id)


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

    parent_author_id: str | None = None
    if payload.parent_id:
        parent = await db.get(Comment, payload.parent_id)
        if not parent or parent.post_id != post_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Parent comment not found"
            )
        parent_author_id = parent.author_id

    comment = Comment(
        post_id=post_id,
        author_id=payload.author_id,
        parent_id=payload.parent_id,
        content=payload.content.strip(),
    )
    db.add(comment)

    recipient_id = parent_author_id if parent_author_id else post.author_id
    title = (
        f"{author.name} replied to your comment"
        if parent_author_id
        else f"{author.name} commented on your post"
    )
    await create_notification(
        db,
        recipient_id=recipient_id,
        actor_id=payload.author_id,
        kind="comment",
        entity_id=post_id,
        title=title,
        body=payload.content.strip()[:140],
        href=f"/profile/{post.author_id}",
    )
    await db.commit()
    await db.refresh(comment)
    return CommentRead(
        id=comment.id,
        post_id=comment.post_id,
        author_id=comment.author_id,
        parent_id=comment.parent_id,
        content=comment.content,
        created_at=comment.created_at,
        author=UserSummary.model_validate(author),
        is_post_author=(comment.author_id == post.author_id),
        likes_count=0,
        replies_count=0,
        my_reaction=None,
        reaction_counts={},
    )


@router.post("/{comment_id}/react", response_model=CommentRead)
async def react_to_comment(
    post_id: str,
    comment_id: str,
    payload: LikeToggleRequest | None = Body(default=None),
    db: AsyncSession = Depends(get_db),
) -> CommentRead:
    post = await db.get(Post, post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    stmt = (
        select(Comment)
        .options(selectinload(Comment.author))
        .where(Comment.id == comment_id, Comment.post_id == post_id)
    )
    comment = await db.scalar(stmt)
    if not comment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found")

    user_id = payload.user_id if payload and payload.user_id else "u_aarav"
    reaction = payload.reaction_type if payload else "like"

    existing = await db.scalar(
        select(CommentLike).where(
            CommentLike.comment_id == comment_id, CommentLike.user_id == user_id
        )
    )
    if existing is not None:
        if existing.reaction_type == reaction:
            await db.delete(existing)
        else:
            existing.reaction_type = reaction
    else:
        db.add(CommentLike(comment_id=comment_id, user_id=user_id, reaction_type=reaction))
    await db.commit()

    all_comments = list(
        (
            await db.scalars(
                select(Comment)
                .options(selectinload(Comment.author))
                .where(Comment.post_id == post_id)
                .order_by(Comment.created_at.asc())
            )
        ).all()
    )
    serialized = await _serialize_comments(db, all_comments, post.author_id, user_id)
    for item in serialized:
        if item.id == comment_id:
            return item
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found")
