"""Helper for creating real persisted notifications without notifying oneself."""

from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Notification


async def create_notification(
    db: AsyncSession,
    *,
    recipient_id: str,
    actor_id: str,
    kind: str,
    title: str,
    body: str = "",
    entity_id: str = "",
    href: str = "/",
    commit: bool = False,
) -> Notification | None:
    if not recipient_id or not actor_id or recipient_id == actor_id:
        return None
    notif = Notification(
        recipient_id=recipient_id,
        actor_id=actor_id,
        kind=kind,
        entity_id=entity_id,
        title=title[:240],
        body=body[:500],
        href=href[:240],
        is_read=False,
    )
    db.add(notif)
    if commit:
        await db.commit()
        await db.refresh(notif)
    return notif
