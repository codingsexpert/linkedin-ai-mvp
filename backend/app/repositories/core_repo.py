"""Repository encapsulating post, comment, like, and user persistence queries."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Comment, Post, PostLike, User


class PostRepository:
    """Async SQLAlchemy repository for feed posts and per-user likes."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def list_posts(self, *, author_id: str | None = None) -> list[Post]:
        stmt = select(Post).options(selectinload(Post.author)).order_by(Post.created_at.desc())
        if author_id:
            stmt = stmt.where(Post.author_id == author_id)
        return list((await self.db.scalars(stmt)).all())

    async def get_by_id(self, post_id: str, *, with_author: bool = True) -> Post | None:
        if with_author:
            stmt = select(Post).options(selectinload(Post.author)).where(Post.id == post_id)
            return await self.db.scalar(stmt)
        return await self.db.get(Post, post_id)

    async def get_comment_counts(self, post_ids: list[str]) -> dict[str, int]:
        if not post_ids:
            return {}
        rows = await self.db.execute(
            select(Comment.post_id, func.count(Comment.id))
            .where(Comment.post_id.in_(post_ids))
            .group_by(Comment.post_id)
        )
        return {post_id: int(count) for post_id, count in rows.all()}

    async def get_liked_post_ids(self, post_ids: list[str], user_id: str | None) -> set[str]:
        if not post_ids or not user_id:
            return set()
        rows = await self.db.scalars(
            select(PostLike.post_id).where(
                PostLike.post_id.in_(post_ids),
                PostLike.user_id == user_id,
            )
        )
        return set(rows.all())

    async def get_reactions_for_posts(self, post_ids: list[str]) -> list[tuple[PostLike, User]]:
        if not post_ids:
            return []
        stmt = (
            select(PostLike, User)
            .join(User, User.id == PostLike.user_id)
            .where(PostLike.post_id.in_(post_ids))
            .order_by(PostLike.created_at.desc())
        )
        return list((await self.db.execute(stmt)).all())

    async def get_like(self, post_id: str, user_id: str) -> PostLike | None:
        return await self.db.scalar(
            select(PostLike).where(PostLike.post_id == post_id, PostLike.user_id == user_id)
        )

    async def toggle_like(
        self, post: Post, user_id: str, reaction_type: str = "like"
    ) -> tuple[Post, bool, str | None]:
        existing = await self.get_like(post.id, user_id)
        if existing is not None:
            if existing.reaction_type == reaction_type:
                await self.db.delete(existing)
                post.likes_count = max(0, post.likes_count - 1)
                liked = False
                active_reaction: str | None = None
            else:
                existing.reaction_type = reaction_type
                liked = True
                active_reaction = reaction_type
        else:
            self.db.add(PostLike(post_id=post.id, user_id=user_id, reaction_type=reaction_type))
            post.likes_count += 1
            liked = True
            active_reaction = reaction_type
        await self.db.commit()
        await self.db.refresh(post)
        return post, liked, active_reaction

    async def get_author(self, author_id: str) -> User | None:
        return await self.db.get(User, author_id)

    async def create(self, post: Post) -> Post:
        self.db.add(post)
        await self.db.commit()
        await self.db.refresh(post)
        return post

    async def delete(self, post: Post) -> None:
        await self.db.delete(post)
        await self.db.commit()
