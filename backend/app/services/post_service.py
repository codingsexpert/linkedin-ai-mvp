"""Service layer for feed posts: moderation, auto-tagging, ownership & index sync."""

from __future__ import annotations

from app.ai.extraction import auto_tag_text
from app.ai.guardrails import inspect_input
from app.ai.index_manager import get_index_manager
from app.auth import Principal
from app.db.models import Post
from app.repositories.core_repo import PostRepository
from app.schemas.core import PostCreate, PostRead, UserSummary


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


class PostService:
    """Orchestrates PostRepository, guardrails, ownership checks, and incremental index sync."""

    def __init__(self, repo: PostRepository) -> None:
        self.repo = repo

    async def list_posts(
        self,
        *,
        author_id: str | None = None,
        tag: str | None = None,
        limit: int = 30,
        offset: int = 0,
    ) -> list[PostRead]:
        items = await self.repo.list_posts(author_id=author_id)
        if tag:
            normalized = tag.lower().lstrip("#")
            items = [p for p in items if any(t.lower().lstrip("#") == normalized for t in p.tags)]
        page = items[offset : offset + limit]
        counts = await self.repo.get_comment_counts([p.id for p in page])
        return [_serialize_post(post, counts.get(post.id, 0)) for post in page]

    async def get_post(self, post_id: str) -> PostRead | None:
        post = await self.repo.get_by_id(post_id)
        if not post:
            return None
        counts = await self.repo.get_comment_counts([post_id])
        return _serialize_post(post, counts.get(post_id, 0))

    async def create_post(self, payload: PostCreate) -> PostRead:
        author = await self.repo.get_author(payload.author_id)
        if not author:
            raise LookupError("Author not found")

        guard = inspect_input(payload.content, block_on_injection=False)
        cleaned_tags = [t if t.startswith("#") else f"#{t}" for t in payload.tags if t.strip()]
        if not cleaned_tags:
            cleaned_tags = auto_tag_text(guard.sanitized_text)

        post = Post(
            author_id=payload.author_id,
            content=guard.sanitized_text.strip(),
            tags=cleaned_tags,
            moderation_status="flagged" if guard.flags else "approved",
            moderation_flags=guard.flags,
        )
        created = await self.repo.create(post)
        created.author = author
        get_index_manager().mark_dirty()
        return _serialize_post(created, 0)

    async def like_post(self, post_id: str) -> PostRead | None:
        post = await self.repo.get_by_id(post_id)
        if not post:
            return None
        post.likes_count += 1
        updated = await self.repo.save(post)
        counts = await self.repo.get_comment_counts([post_id])
        return _serialize_post(updated, counts.get(post_id, 0))

    async def delete_post(self, post_id: str, *, principal: Principal | None = None) -> bool:
        post = await self.repo.get_by_id(post_id, with_author=False)
        if not post:
            return False
        if (
            principal is not None
            and principal.user_id != post.author_id
            and principal.role != "admin"
        ):
            raise PermissionError("You can only delete your own posts")
        await self.repo.delete(post)
        get_index_manager().mark_dirty()
        return True
