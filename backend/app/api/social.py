"""Presence heartbeat, user blocking, and real activity notifications endpoints."""

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import Connection, Notification, User, UserBlock
from app.db.seed import canonical_pair

router = APIRouter(prefix="/api", tags=["social"])


class BlockCreate(BaseModel):
    blocker_id: str
    blocked_id: str


class NotificationRead(BaseModel):
    id: str
    recipient_id: str
    actor_id: str
    actor_name: str
    actor_avatar_url: str
    kind: str
    entity_id: str
    title: str
    body: str
    href: str
    is_read: bool
    created_at: datetime


@router.post("/users/{user_id}/heartbeat")
async def user_heartbeat(user_id: str, db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    """Record user's online presence timestamp."""
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    now = datetime.now(UTC)
    user.last_active_at = now
    await db.commit()
    return {"user_id": user_id, "last_active_at": now.isoformat()}


@router.get("/blocks")
async def list_blocked_users(
    user_id: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, str]]:
    rows = list((await db.scalars(select(UserBlock).where(UserBlock.blocker_id == user_id))).all())
    if not rows:
        return []
    target_ids = [r.blocked_id for r in rows]
    users = list((await db.scalars(select(User).where(User.id.in_(target_ids)))).all())
    by_id = {u.id: u for u in users}
    return [
        {
            "blocked_id": r.blocked_id,
            "name": by_id[r.blocked_id].name if r.blocked_id in by_id else r.blocked_id,
            "headline": by_id[r.blocked_id].headline if r.blocked_id in by_id else "",
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/blocks/status")
async def get_block_status(
    blocker_id: str = Query(..., min_length=1),
    target_id: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool]:
    rows = list(
        (
            await db.scalars(
                select(UserBlock).where(
                    or_(
                        and_(
                            UserBlock.blocker_id == blocker_id,
                            UserBlock.blocked_id == target_id,
                        ),
                        and_(
                            UserBlock.blocker_id == target_id,
                            UserBlock.blocked_id == blocker_id,
                        ),
                    )
                )
            )
        ).all()
    )
    return {
        "blocked_by_me": any(r.blocker_id == blocker_id for r in rows),
        "blocked_me": any(r.blocker_id == target_id for r in rows),
    }


@router.post("/blocks", status_code=status.HTTP_201_CREATED)
async def block_user(
    payload: BlockCreate,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    if payload.blocker_id == payload.blocked_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot block yourself")
    if not await db.get(User, payload.blocker_id) or not await db.get(User, payload.blocked_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    # Remove any existing connection or pending request between the two users
    a, b = canonical_pair(payload.blocker_id, payload.blocked_id)
    conn = await db.scalar(
        select(Connection).where(Connection.user_a_id == a, Connection.user_b_id == b)
    )
    if conn:
        await db.delete(conn)

    block = UserBlock(blocker_id=payload.blocker_id, blocked_id=payload.blocked_id)
    db.add(block)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
    return {"blocker_id": payload.blocker_id, "blocked_id": payload.blocked_id, "status": "blocked"}


@router.delete("/blocks", status_code=status.HTTP_204_NO_CONTENT)
async def unblock_user(
    blocker_id: str = Query(..., min_length=1),
    blocked_id: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> None:
    row = await db.scalar(
        select(UserBlock).where(
            UserBlock.blocker_id == blocker_id, UserBlock.blocked_id == blocked_id
        )
    )
    if row:
        await db.delete(row)
        await db.commit()


@router.get("/notifications")
async def list_notifications(
    user_id: str = Query(..., min_length=1),
    limit: int = Query(default=40, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(Notification)
        .where(Notification.recipient_id == user_id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    )
    rows = list((await db.scalars(stmt)).all())
    actor_ids = list({r.actor_id for r in rows})
    by_id: dict[str, User] = {}
    if actor_ids:
        users = list((await db.scalars(select(User).where(User.id.in_(actor_ids)))).all())
        by_id = {u.id: u for u in users}

    items = [
        NotificationRead(
            id=r.id,
            recipient_id=r.recipient_id,
            actor_id=r.actor_id,
            actor_name=by_id[r.actor_id].name if r.actor_id in by_id else r.actor_id,
            actor_avatar_url=by_id[r.actor_id].avatar_url if r.actor_id in by_id else "",
            kind=r.kind,
            entity_id=r.entity_id,
            title=r.title,
            body=r.body,
            href=r.href,
            is_read=r.is_read,
            created_at=r.created_at,
        ).model_dump(mode="json")
        for r in rows
    ]
    unread_count = sum(1 for r in rows if not r.is_read)
    return {"items": items, "unread_count": unread_count}


@router.post("/notifications/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool]:
    notif = await db.get(Notification, notification_id)
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    notif.is_read = True
    await db.commit()
    return {"is_read": True}


@router.post("/notifications/read-all")
async def mark_all_notifications_read(
    user_id: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> dict[str, int]:
    rows = list(
        (
            await db.scalars(
                select(Notification).where(
                    Notification.recipient_id == user_id, Notification.is_read.is_(False)
                )
            )
        ).all()
    )
    for r in rows:
        r.is_read = True
    if rows:
        await db.commit()
    return {"marked_read": len(rows)}
