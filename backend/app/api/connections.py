"""Connection graph endpoints including mutuals and BFS warm-intro pathfinding."""

from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import Connection, User
from app.db.seed import canonical_pair
from app.schemas.core import ConnectionCreate, ConnectionRead, UserSummary, WarmIntroPathResponse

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
    db: AsyncSession = Depends(get_db),
) -> list[Connection]:
    stmt = select(Connection).order_by(Connection.created_at.desc())
    if user_id:
        stmt = stmt.where(or_(Connection.user_a_id == user_id, Connection.user_b_id == user_id))
    return list((await db.scalars(stmt)).all())


@router.post("", response_model=ConnectionRead, status_code=status.HTTP_201_CREATED)
async def create_connection(
    payload: ConnectionCreate,
    db: AsyncSession = Depends(get_db),
) -> Connection:
    if payload.user_a_id == payload.user_b_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot connect a user to themselves",
        )
    user_a = await db.get(User, payload.user_a_id)
    user_b = await db.get(User, payload.user_b_id)
    if not user_a or not user_b:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    a, b = canonical_pair(payload.user_a_id, payload.user_b_id)
    conn = Connection(user_a_id=a, user_b_id=b, status="accepted", context=payload.context.strip())
    db.add(conn)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Connection already exists",
        ) from exc
    await db.refresh(conn)
    return conn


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
