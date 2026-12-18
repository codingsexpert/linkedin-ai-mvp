"""Connection graph endpoints with real pending -> accept/ignore lifecycle & BFS pathfinding."""

from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import Connection, User, UserBlock
from app.db.seed import canonical_pair
from app.schemas.core import (
    ConnectionCreate,
    ConnectionRead,
    ConnectionStatusResponse,
    PendingInvitationRead,
    UserSummary,
    WarmIntroPathResponse,
)
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/connections", tags=["connections"])


async def _load_adjacency(db: AsyncSession) -> dict[str, set[str]]:
    edges = list(
        (await db.scalars(select(Connection).where(Connection.status == "accepted"))).all()
    )
    adj: dict[str, set[str]] = defaultdict(set)
    for edge in edges:
        adj[edge.user_a_id].add(edge.user_b_id)
        adj[edge.user_b_id].add(edge.user_a_id)
    return adj


@router.get("", response_model=list[ConnectionRead])
async def list_connections(
    user_id: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    db: AsyncSession = Depends(get_db),
) -> list[Connection]:
    stmt = select(Connection).order_by(Connection.created_at.desc())
    if user_id:
        stmt = stmt.where(or_(Connection.user_a_id == user_id, Connection.user_b_id == user_id))
    if status_filter:
        stmt = stmt.where(Connection.status == status_filter)
    return list((await db.scalars(stmt)).all())


@router.get("/invitations", response_model=list[PendingInvitationRead])
async def list_incoming_invitations(
    user_id: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> list[PendingInvitationRead]:
    """Return pending incoming connection requests where ``user_id`` is the recipient."""
    stmt = (
        select(Connection)
        .where(
            Connection.status == "pending",
            or_(Connection.user_a_id == user_id, Connection.user_b_id == user_id),
            Connection.requester_id != user_id,
        )
        .order_by(Connection.created_at.desc())
    )
    pending_edges = list((await db.scalars(stmt)).all())
    if not pending_edges:
        return []
    sender_ids = [
        e.requester_id or (e.user_b_id if e.user_a_id == user_id else e.user_a_id)
        for e in pending_edges
    ]
    users = list((await db.scalars(select(User).where(User.id.in_(sender_ids)))).all())
    by_id = {u.id: u for u in users}

    result: list[PendingInvitationRead] = []
    for edge in pending_edges:
        sid = edge.requester_id or (edge.user_b_id if edge.user_a_id == user_id else edge.user_a_id)
        sender = by_id.get(sid)
        if not sender:
            continue
        result.append(
            PendingInvitationRead(
                connection_id=edge.id,
                requester_id=sid,
                context=edge.context,
                created_at=edge.created_at,
                sender=UserSummary.model_validate(sender),
            )
        )
    return result


@router.get("/status", response_model=ConnectionStatusResponse)
async def get_connection_status(
    source_id: str = Query(...),
    target_id: str = Query(...),
    db: AsyncSession = Depends(get_db),
) -> ConnectionStatusResponse:
    if source_id == target_id:
        return ConnectionStatusResponse(status="self")
    a, b = canonical_pair(source_id, target_id)
    edge = await db.scalar(
        select(Connection).where(Connection.user_a_id == a, Connection.user_b_id == b)
    )
    if not edge:
        return ConnectionStatusResponse(status="none")
    if edge.status == "accepted":
        return ConnectionStatusResponse(status="accepted", connection_id=edge.id)
    if edge.requester_id == source_id:
        return ConnectionStatusResponse(status="pending_outgoing", connection_id=edge.id)
    return ConnectionStatusResponse(status="pending_incoming", connection_id=edge.id)


@router.post("", response_model=ConnectionRead, status_code=status.HTTP_201_CREATED)
async def create_connection(
    payload: ConnectionCreate,
    db: AsyncSession = Depends(get_db),
) -> Connection:
    """Create a real PENDING connection request (never auto-accepted)."""
    if payload.user_a_id == payload.user_b_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot connect a user to themselves",
        )
    user_a = await db.get(User, payload.user_a_id)
    user_b = await db.get(User, payload.user_b_id)
    if not user_a or not user_b:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    blocked = await db.scalar(
        select(UserBlock).where(
            or_(
                and_(
                    UserBlock.blocker_id == payload.user_a_id,
                    UserBlock.blocked_id == payload.user_b_id,
                ),
                and_(
                    UserBlock.blocker_id == payload.user_b_id,
                    UserBlock.blocked_id == payload.user_a_id,
                ),
            )
        )
    )
    if blocked:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot send connection request because one user has blocked the other",
        )

    requester = payload.requester_id or payload.user_a_id
    recipient = payload.user_b_id if requester == payload.user_a_id else payload.user_a_id
    req_user = user_a if requester == user_a.id else user_b
    a, b = canonical_pair(payload.user_a_id, payload.user_b_id)
    conn = Connection(
        user_a_id=a,
        user_b_id=b,
        status="pending",
        requester_id=requester,
        context=payload.context.strip(),
    )
    db.add(conn)
    try:
        await db.flush()
        await create_notification(
            db,
            recipient_id=recipient,
            actor_id=requester,
            kind="connection_request",
            entity_id=conn.id,
            title=f"{req_user.name} sent you a connection request",
            body=conn.context or req_user.headline,
            href="/network",
        )
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Connection or pending request already exists",
        ) from exc
    await db.refresh(conn)
    return conn


@router.post("/{connection_id}/accept", response_model=ConnectionRead)
async def accept_connection(
    connection_id: str,
    db: AsyncSession = Depends(get_db),
) -> Connection:
    conn = await db.get(Connection, connection_id)
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connection not found")
    conn.status = "accepted"
    accepter_id = conn.user_b_id if conn.requester_id == conn.user_a_id else conn.user_a_id
    accepter = await db.get(User, accepter_id)
    await create_notification(
        db,
        recipient_id=conn.requester_id,
        actor_id=accepter_id,
        kind="connection_accepted",
        entity_id=conn.id,
        title=f"{accepter.name if accepter else 'A member'} accepted your connection request",
        body="You are now 1st-degree connections.",
        href=f"/profile/{accepter_id}",
    )
    await db.commit()
    await db.refresh(conn)
    return conn


@router.post("/{connection_id}/ignore", status_code=status.HTTP_204_NO_CONTENT)
@router.delete("/{connection_id}", status_code=status.HTTP_204_NO_CONTENT)
async def ignore_or_remove_connection(
    connection_id: str,
    db: AsyncSession = Depends(get_db),
) -> None:
    conn = await db.get(Connection, connection_id)
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connection not found")
    await db.delete(conn)
    await db.commit()


@router.get("/path", response_model=WarmIntroPathResponse)
async def find_warm_intro_path(
    source_id: str = Query(...),
    target_id: str = Query(...),
    db: AsyncSession = Depends(get_db),
) -> WarmIntroPathResponse:
    """Compute the shortest accepted connection path between two users using BFS."""
    if not await db.get(User, source_id) or not await db.get(User, target_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if source_id == target_id:
        user = await db.get(User, source_id)
        return WarmIntroPathResponse(
            source_id=source_id,
            target_id=target_id,
            connected=True,
            hops=0,
            path=[UserSummary.model_validate(user)],
        )

    adj = await _load_adjacency(db)
    queue: deque[list[str]] = deque([[source_id]])
    visited: set[str] = {source_id}
    found_path: list[str] | None = None

    while queue:
        current_path = queue.popleft()
        last = current_path[-1]
        for neighbor in sorted(adj.get(last, set())):
            if neighbor in visited:
                continue
            next_path = [*current_path, neighbor]
            if neighbor == target_id:
                found_path = next_path
                break
            visited.add(neighbor)
            queue.append(next_path)
        if found_path is not None:
            break

    if not found_path:
        return WarmIntroPathResponse(
            source_id=source_id,
            target_id=target_id,
            connected=False,
            hops=-1,
            path=[],
        )

    users = list((await db.scalars(select(User).where(User.id.in_(found_path)))).all())
    by_id = {u.id: u for u in users}
    ordered = [UserSummary.model_validate(by_id[uid]) for uid in found_path]
    return WarmIntroPathResponse(
        source_id=source_id,
        target_id=target_id,
        connected=True,
        hops=len(found_path) - 1,
        path=ordered,
    )


@router.get("/{user_id}/mutuals", response_model=list[UserSummary])
async def get_mutual_connections(
    user_id: str,
    other_user_id: str = Query(...),
    db: AsyncSession = Depends(get_db),
) -> list[UserSummary]:
    if not await db.get(User, user_id) or not await db.get(User, other_user_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    adj = await _load_adjacency(db)
    mutual_ids = sorted(adj.get(user_id, set()) & adj.get(other_user_id, set()))
    if not mutual_ids:
        return []
    users = list((await db.scalars(select(User).where(User.id.in_(mutual_ids)))).all())
    by_id = {u.id: u for u in users}
    return [UserSummary.model_validate(by_id[uid]) for uid in mutual_ids if uid in by_id]
