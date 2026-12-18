"""Feed post REST routes delegating cleanly to PostService -> PostRepository."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import Principal, get_current_principal
from app.db.database import get_db
from app.repositories.core_repo import PostRepository
from app.schemas.core import PostCreate, PostRead
from app.services.post_service import PostService

router = APIRouter(prefix="/api/posts", tags=["posts"])


def _service(db: AsyncSession = Depends(get_db)) -> PostService:
    return PostService(PostRepository(db))


@router.get("", response_model=list[PostRead])
async def list_posts(
    author_id: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    svc: PostService = Depends(_service),
) -> list[PostRead]:
    return await svc.list_posts(author_id=author_id, tag=tag, limit=limit, offset=offset)


@router.get("/{post_id}", response_model=PostRead)
async def get_post(post_id: str, svc: PostService = Depends(_service)) -> PostRead:
    post = await svc.get_post(post_id)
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
async def like_post(post_id: str, svc: PostService = Depends(_service)) -> PostRead:
    post = await svc.like_post(post_id)
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    return post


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
