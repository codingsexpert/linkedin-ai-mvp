"""Real human-to-human direct messaging endpoints (zero auto-generated AI replies)."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import DirectMessage, User
from app.schemas.core import DirectMessageCreate, DirectMessageRead

router = APIRouter(prefix="/api/messages", tags=["direct-messages"])


@router.get("", response_model=list[DirectMessageRead])
async def list_thread_messages(
    user_id: str = Query(..., min_length=1),
    other_user_id: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> list[DirectMessage]:
    stmt = (
        select(DirectMessage)
        .where(
            or_(
                and_(
                    DirectMessage.sender_id == user_id,
                    DirectMessage.recipient_id == other_user_id,
                ),
                and_(
                    DirectMessage.sender_id == other_user_id,
                    DirectMessage.recipient_id == user_id,
                ),
            )
        )
        .order_by(DirectMessage.created_at.asc())
    )
    messages = list((await db.scalars(stmt)).all())
    # Mark incoming messages as read when opened
    dirty = False
    for msg in messages:
        if msg.recipient_id == user_id and not msg.is_read:
            msg.is_read = True
            dirty = True
    if dirty:
        await db.commit()
    return messages


@router.post("", response_model=DirectMessageRead, status_code=status.HTTP_201_CREATED)
async def send_direct_message(
    payload: DirectMessageCreate,
    db: AsyncSession = Depends(get_db),
) -> DirectMessage:
    if payload.sender_id == payload.recipient_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot message yourself",
        )
    if not await db.get(User, payload.sender_id) or not await db.get(User, payload.recipient_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    dm = DirectMessage(
        sender_id=payload.sender_id,
        recipient_id=payload.recipient_id,
        content=payload.content.strip(),
        is_read=False,
    )
    db.add(dm)
    await db.commit()
    await db.refresh(dm)
    return dm


@router.get("/inbox")
async def get_inbox_previews(
    user_id: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> dict[str, dict]:
    """Return latest message preview and unread count keyed by partner user_id."""
    stmt = (
        select(DirectMessage)
        .where(or_(DirectMessage.sender_id == user_id, DirectMessage.recipient_id == user_id))
        .order_by(DirectMessage.created_at.desc())
    )
    all_msgs = list((await db.scalars(stmt)).all())
    inbox: dict[str, dict] = {}
    for msg in all_msgs:
        partner_id = msg.recipient_id if msg.sender_id == user_id else msg.sender_id
        if partner_id not in inbox:
            inbox[partner_id] = {
                "last_message": msg.content,
                "last_sender_id": msg.sender_id,
                "last_at": msg.created_at.isoformat(),
                "unread_count": 0,
            }
        if msg.recipient_id == user_id and not msg.is_read:
            inbox[partner_id]["unread_count"] += 1
    return inbox
