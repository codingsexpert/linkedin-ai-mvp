"""Health check and database status endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.database import get_db
from app.db.models import AITrace, Comment, Connection, Job, Post, User
from app.schemas.core import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check(db: AsyncSession = Depends(get_db)) -> HealthResponse:
    settings = get_settings()
    db_kind = (
        "sqlite"
        if settings.database_url.startswith("sqlite")
        else "postgresql"
        if settings.database_url.startswith("postgresql")
        else "other"
    )
    counts = {
        "users": int(await db.scalar(select(func.count()).select_from(User)) or 0),
        "connections": int(await db.scalar(select(func.count()).select_from(Connection)) or 0),
        "posts": int(await db.scalar(select(func.count()).select_from(Post)) or 0),
        "comments": int(await db.scalar(select(func.count()).select_from(Comment)) or 0),
        "jobs": int(await db.scalar(select(func.count()).select_from(Job)) or 0),
        "ai_traces": int(await db.scalar(select(func.count()).select_from(AITrace)) or 0),
    }
    return HealthResponse(
        app_name=settings.app_name,
        environment=settings.app_env,
        demo_mode=settings.effective_demo_mode,
        database=db_kind,
        counts=counts,
    )
