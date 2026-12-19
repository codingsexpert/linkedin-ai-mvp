"""Service layer for feed posts: moderation, auto-tagging, one-like-per-user & index sync."""

from __future__ import annotations

from sqlalchemy import or_, select

from app.ai.extraction import auto_tag_text
from app.ai.guardrails import inspect_input
from app.ai.index_manager import get_index_manager
from app.auth import Principal
from app.db.models import Connection, Post
from app.repositories.core_repo import PostRepository
from app.schemas.core import PostCreate, PostRead, PostUpdate, UserSummary
from app.services.notification_service import create_notification


def _serialize_post(
    post: Post,
    comments_count: int,
    *,
    liked_by_me: bool = False,
    my_reaction: str | None = None,
    reaction_counts: dict[str, int] | None = None,
    known_reactor: dict | None = None,
) -> PostRead:
    return PostRead(
        id=post.id,
        author_id=post.author_id,
        content=post.content,
        image_url=post.image_url or "",
        tags=post.tags,
        likes_count=post.likes_count,
        shares_count=post.shares_count,
        moderation_status=post.moderation_status,
        moderation_flags=post.moderation_flags,
        created_at=post.created_at,
        author=UserSummary.model_validate(post.author) if post.author else None,
        comments_count=comments_count,
        liked_by_me=liked_by_me,
        my_reaction=my_reaction,
        reaction_counts=reaction_counts or {},
        known_reactor=known_reactor,
    )


_REACTION_VERB = {
    "like": "likes this",
    "celebrate": "celebrates this",
    "support": "supports this",
    "love": "loves this",
    "insightful": "finds this insightful",
    "funny": "finds this funny",
}


class PostService:
    """Orchestrates PostRepository, guardrails, ownership checks, and incremental index sync."""

    def __init__(self, repo: PostRepository) -> None:
        self.repo = repo

    async def _connected_ids(self, viewer_id: str | None) -> set[str]:
        if not viewer_id:
            return set()
        conn_rows = list(
            (
                await self.repo.db.scalars(
                    select(Connection).where(
                        Connection.status == "accepted",
                        or_(
                            Connection.user_a_id == viewer_id,
                            Connection.user_b_id == viewer_id,
                        ),
                    )
                )
            ).all()
        )
        return {row.user_b_id if row.user_a_id == viewer_id else row.user_a_id for row in conn_rows}

    async def _enrich_posts(
        self, page: list[Post], viewer_id: str | None, connected_ids: set[str] | None = None
    ) -> list[PostRead]:
        post_ids = [p.id for p in page]
        counts = await self.repo.get_comment_counts(post_ids)
        reaction_rows = await self.repo.get_reactions_for_posts(post_ids)
        c_ids = connected_ids if connected_ids is not None else await self._connected_ids(viewer_id)

        by_post: dict[str, list[tuple]] = {}
        for lk, user in reaction_rows:
            by_post.setdefault(lk.post_id, []).append((lk, user))

        results: list[PostRead] = []
        for post in page:
            rows = by_post.get(post.id, [])
            r_counts: dict[str, int] = {}
            my_reaction: str | None = None
            known_conn_reactor: dict | None = None
            any_other_reactor: dict | None = None
            for lk, user in rows:
                r_counts[lk.reaction_type] = r_counts.get(lk.reaction_type, 0) + 1
                if viewer_id and lk.user_id == viewer_id:
                    my_reaction = lk.reaction_type
                else:
                    info = {
                        "user_id": user.id,
                        "name": user.name,
                        "avatar_url": user.avatar_url or "",
                        "reaction_type": lk.reaction_type,
                    }
                    if lk.user_id in c_ids and known_conn_reactor is None:
                        known_conn_reactor = info
                    elif any_other_reactor is None:
                        any_other_reactor = info
            results.append(
                _serialize_post(
                    post,
                    counts.get(post.id, 0),
                    liked_by_me=(my_reaction is not None),
                    my_reaction=my_reaction,
                    reaction_counts=r_counts,
                    known_reactor=known_conn_reactor or any_other_reactor,
                )
            )
        return results

    async def _connected_ids(self, viewer_id: str | None) -> set[str]:
        if not viewer_id:
            return set()
        conn_rows = list(
            (
                await self.repo.db.scalars(
                    select(Connection).where(
                        Connection.status == "accepted",
                        or_(
                            Connection.user_a_id == viewer_id,
                            Connection.user_b_id == viewer_id,
                        ),
                    )
                )
            ).all()
        )
        return {
            row.user_b_id if row.user_a_id == viewer_id else row.user_a_id for row in conn_rows
        }

    async def _enrich_posts(
        self, page: list[Post], viewer_id: str | None, connected_ids: set[str] | None = None
    ) -> list[PostRead]:
        post_ids = [p.id for p in page]
        counts = await self.repo.get_comment_counts(post_ids)
        reaction_rows = await self.repo.get_reactions_for_posts(post_ids)
        c_ids = connected_ids if connected_ids is not None else await self._connected_ids(viewer_id)

        by_post: dict[str, list[tuple]] = {}
        for lk, user in reaction_rows:
            by_post.setdefault(lk.post_id, []).append((lk, user))

        results: list[PostRead] = []
        for post in page:
            rows = by_post.get(post.id, [])
            r_counts: dict[str, int] = {}
            my_reaction: str | None = None
            known_conn_reactor: dict | None = None
            any_other_reactor: dict | None = None
            for lk, user in rows:
                r_counts[lk.reaction_type] = r_counts.get(lk.reaction_type, 0) + 1
                if viewer_id and lk.user_id == viewer_id:
                    my_reaction = lk.reaction_type
                else:
                    info = {
                        "user_id": user.id,
                        "name": user.name,
                        "avatar_url": user.avatar_url or "",
                        "reaction_type": lk.reaction_type,
                    }
                    if lk.user_id in c_ids and known_conn_reactor is None:
                        known_conn_reactor = info
                    elif any_other_reactor is None:
                        any_other_reactor = info
            results.append(
                _serialize_post(
                    post,
                    counts.get(post.id, 0),
                    liked_by_me=(my_reaction is not None),
                    my_reaction=my_reaction,
                    reaction_counts=r_counts,
                    known_reactor=known_conn_reactor or any_other_reactor,
                )
            )
        return results

    async def list_posts(
        self,
        *,
        author_id: str | None = None,
        tag: str | None = None,
        viewer_id: str | None = None,
        feed_mode: str | None = None,
        sort: str = "recent",
        limit: int = 30,
        offset: int = 0,
    ) -> list[PostRead]:
        items = await self.repo.list_posts(author_id=author_id)
        if tag:
            normalized = tag.lower().lstrip("#")
            items = [p for p in items if any(t.lower().lstrip("#") == normalized for t in p.tags)]

        connected_ids = await self._connected_ids(viewer_id)
        if feed_mode == "network" and viewer_id:
            items = [p for p in items if p.author_id in connected_ids]
        elif feed_mode == "for_you" and viewer_id and sort == "top":
            viewer = await self.repo.get_author(viewer_id)
            viewer_skills = {s.lower() for s in (viewer.skills if viewer else [])}

            def _for_you_score(post: Post) -> float:
                post_tags = {t.lower().lstrip("#") for t in post.tags}
                overlap = len(viewer_skills & post_tags)
                content_lc = post.content.lower()
                skill_hits = sum(1 for sk in viewer_skills if sk and sk in content_lc)
                engagement = post.likes_count + post.shares_count * 1.5
                return overlap * 20.0 + skill_hits * 4.0 + engagement

            items = sorted(items, key=_for_you_score, reverse=True)
        elif sort == "top":
            items = sorted(
                items,
                key=lambda p: (p.likes_count + p.shares_count, p.created_at),
                reverse=True,
            )

        page = items[offset : offset + limit]
        return await self._enrich_posts(page, viewer_id, connected_ids=connected_ids)

    async def get_post(self, post_id: str, *, viewer_id: str | None = None) -> PostRead | None:
        post = await self.repo.get_by_id(post_id)
        if not post:
            return None
        return (await self._enrich_posts([post], viewer_id))[0]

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
            image_url=payload.image_url or "",
            tags=cleaned_tags,
            moderation_status="flagged" if guard.flags else "approved",
            moderation_flags=guard.flags,
        )
        created = await self.repo.create(post)
        created.author = author
        get_index_manager().mark_dirty()
        return _serialize_post(created, 0, liked_by_me=False)

    async def toggle_like(
        self, post_id: str, *, user_id: str, reaction_type: str = "like"
    ) -> PostRead | None:
        post = await self.repo.get_by_id(post_id)
        if not post:
            return None
        actor = await self.repo.get_author(user_id)
        if not actor:
            raise LookupError("User not found")
        updated, liked, _ = await self.repo.toggle_like(post, user_id, reaction_type)
        if liked and post.author_id != user_id:
            verb = _REACTION_VERB.get(reaction_type, "reacted to")
            await create_notification(
                self.repo.db,
                recipient_id=post.author_id,
                actor_id=user_id,
                kind="like",
                entity_id=post_id,
                title=f"{actor.name} reacted ({reaction_type}) — {verb} your post",
                body=post.content[:140],
                href=f"/profile/{post.author_id}",
                commit=True,
            )
        return (await self._enrich_posts([updated], user_id))[0]

    async def list_reactions(self, post_id: str) -> dict:
        rows = await self.repo.get_reactions_for_posts([post_id])
        counts: dict[str, int] = {}
        items: list[dict] = []
        for lk, user in rows:
            counts[lk.reaction_type] = counts.get(lk.reaction_type, 0) + 1
            items.append(
                {
                    "user_id": user.id,
                    "name": user.name,
                    "headline": user.headline,
                    "avatar_url": user.avatar_url or "",
                    "reaction_type": lk.reaction_type,
                    "created_at": lk.created_at.isoformat(),
                }
            )
        return {"post_id": post_id, "total": len(items), "counts": counts, "items": items}

    async def repost(self, post_id: str, *, user_id: str) -> PostRead | None:
        post = await self.repo.get_by_id(post_id)
        if not post:
            return None
        actor = await self.repo.get_author(user_id)
        if not actor:
            raise LookupError("User not found")
        post.shares_count += 1
        await self.repo.db.commit()
        await self.repo.db.refresh(post)
        if post.author_id != user_id:
            await create_notification(
                self.repo.db,
                recipient_id=post.author_id,
                actor_id=user_id,
                kind="repost",
                entity_id=post_id,
                title=f"{actor.name} reposted your update",
                body=post.content[:140],
                href=f"/profile/{post.author_id}",
                commit=True,
            )
        counts = await self.repo.get_comment_counts([post_id])
        liked_ids = await self.repo.get_liked_post_ids([post_id], user_id)
        return _serialize_post(post, counts.get(post_id, 0), liked_by_me=(post_id in liked_ids))

    async def update_post(
        self,
        post_id: str,
        payload: PostUpdate,
        *,
        actor_id: str | None = None,
    ) -> PostRead | None:
        post = await self.repo.get_by_id(post_id)
        if not post:
            return None
        if actor_id and actor_id != post.author_id:
            raise PermissionError("You can only edit your own posts")
        if payload.content is not None:
            guard = inspect_input(payload.content, block_on_injection=False)
            post.content = guard.sanitized_text.strip()
            post.moderation_status = "flagged" if guard.flags else "approved"
            post.moderation_flags = guard.flags
        if payload.tags is not None:
            post.tags = [t if t.startswith("#") else f"#{t}" for t in payload.tags if t.strip()]
        if payload.image_url is not None:
            post.image_url = payload.image_url
        await self.repo.db.commit()
        await self.repo.db.refresh(post)
        get_index_manager().mark_dirty()
        counts = await self.repo.get_comment_counts([post_id])
        liked_ids = await self.repo.get_liked_post_ids([post_id], actor_id)
        return _serialize_post(post, counts.get(post_id, 0), liked_by_me=(post_id in liked_ids))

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
