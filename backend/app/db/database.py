"""Async SQLAlchemy engine, session factory, and schema initialization."""

from collections.abc import AsyncGenerator
from pathlib import Path

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.config import get_settings


class Base(DeclarativeBase):
    """Declarative base shared across all ORM models."""


def _ensure_sqlite_parent_dir(database_url: str) -> None:
    url = make_url(database_url)
    if url.get_backend_name() == "sqlite" and url.database and url.database != ":memory:":
        db_path = Path(url.database)
        db_path.parent.mkdir(parents=True, exist_ok=True)


def _normalize_async_url(database_url: str) -> str:
    """Accept raw Supabase/Postgres URIs (postgres:// or postgresql://) and map to asyncpg."""
    if database_url.startswith("postgres://"):
        return database_url.replace("postgres://", "postgresql+asyncpg://", 1)
    if database_url.startswith("postgresql://"):
        return database_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return database_url


def create_engine(database_url: str | None = None) -> AsyncEngine:
    raw_url = database_url or get_settings().database_url
    url = _normalize_async_url(raw_url)
    _ensure_sqlite_parent_dir(url)
    if url.startswith("sqlite"):
        connect_args: dict = {"check_same_thread": False}
        return create_async_engine(url, echo=False, future=True, connect_args=connect_args)

    # Supabase Transaction Pooler (PgBouncer port 6543) requires disabling statement cache
    connect_args = {}
    parsed = make_url(url)
    if parsed.port == 6543 or (parsed.host and "pooler.supabase.com" in parsed.host):
        connect_args["statement_cache_size"] = 0
    return create_async_engine(
        url,
        echo=False,
        future=True,
        pool_pre_ping=True,
        connect_args=connect_args,
    )


engine = create_engine()
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def init_db(target_engine: AsyncEngine | None = None) -> None:
    """Create all declared tables if they do not yet exist."""
    from app.db import models  # noqa: F401  (registers ORM metadata)

    active_engine = target_engine or engine
    async with active_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding an async database session."""
    async with AsyncSessionLocal() as session:
        yield session
