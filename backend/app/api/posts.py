"""Feed post REST routes delegating cleanly to PostService -> PostRepository."""

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import Principal, get_current_principal
from app.db.database import get_db
from app.repositories.core_repo import PostRepository
from app.schemas.core import LikeToggleRequest, PostCreate, PostRead, PostUpdate
from app.services.post_service import PostService

router = APIRouter(prefix="/api/posts", tags=["posts"])


def _service(db: AsyncSession = Depends(get_db)) -> PostService:
    return PostService(PostRepository(db))


@router.get("", response_model=list[PostRead])
async def list_posts(
    author_id: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    viewer_id: str | None = Query(default=None),
    feed_mode: str | None = Query(default=None, pattern="^(for_you|network)$"),
    sort: str = Query(default="recent", pattern="^(top|recent)$"),
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    principal: Principal | None = Depends(get_current_principal),
    svc: PostService = Depends(_service),
) -> list[PostRead]:
    active_viewer = viewer_id or (principal.user_id if principal else None)
    return await svc.list_posts(
        author_id=author_id,
        tag=tag,
        viewer_id=active_viewer,
        feed_mode=feed_mode,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@router.get("/{post_id}", response_model=PostRead)
async def get_post(
    post_id: str,
    viewer_id: str | None = Query(default=None),
    principal: Principal | None = Depends(get_current_principal),
    svc: PostService = Depends(_service),
) -> PostRead:
    active_viewer = viewer_id or (principal.user_id if principal else None)
    post = await svc.get_post(post_id, viewer_id=active_viewer)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    return post


@router.post("", response_model=PostRead, status_code=status.HTTP_201_CREATED)
async def create_post(
    payload: PostCreate,
    svc: PostService = Depends(_service),
) -> PostRead:
    try:
        return await svc.create_post(payload)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{post_id}/like", response_model=PostRead)
async def like_post(
    post_id: str,
    payload: LikeToggleRequest | None = Body(default=None),
    principal: Principal | None = Depends(get_current_principal),
    svc: PostService = Depends(_service),
) -> PostRead:
    actor_id = (
        principal.user_id
        if principal is not None
        else (payload.user_id if payload and payload.user_id else "u_aarav")
    )
    reaction = payload.reaction_type if payload else "like"
    try:
        post = await svc.toggle_like(post_id, user_id=actor_id, reaction_type=reaction)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    return post


@router.get("/{post_id}/reactions")
async def get_post_reactions(
    post_id: str,
    svc: PostService = Depends(_service),
) -> dict:
    return await svc.list_reactions(post_id)


@router.post("/{post_id}/repost", response_model=PostRead)
async def repost_post(
    post_id: str,
    payload: LikeToggleRequest | None = Body(default=None),
    principal: Principal | None = Depends(get_current_principal),
    svc: PostService = Depends(_service),
) -> PostRead:
    actor_id = (
        principal.user_id
        if principal is not None
        else (payload.user_id if payload and payload.user_id else "u_aarav")
    )
    try:
        post = await svc.repost(post_id, user_id=actor_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    return post


@router.patch("/{post_id}", response_model=PostRead)
async def update_post(
    post_id: str,
    payload: PostUpdate,
    actor_id: str | None = Query(default=None),
    principal: Principal | None = Depends(get_current_principal),
    svc: PostService = Depends(_service),
) -> PostRead:
    owner_id = principal.user_id if principal is not None else actor_id
    try:
        updated = await svc.update_post(post_id, payload, actor_id=owner_id)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    return updated


@router.delete("/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_post(
    post_id: str,
    principal: Principal | None = Depends(get_current_principal),
    svc: PostService = Depends(_service),
) -> None:
    try:
        deleted = await svc.delete_post(post_id, principal=principal)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
