"""FastAPI application entrypoint for LinkAI."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    auth,
    comments,
    connections,
    copilot,
    extraction,
    health,
    jobs,
    messages,
    observability,
    posts,
    rag,
    search,
    social,
    users,
)
from app.api.middleware import RequestContextAndRateLimitMiddleware
from app.config import get_settings
from app.db.database import AsyncSessionLocal, init_db
from app.db.seed import seed_database


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    await init_db()
    if settings.seed_on_startup:
        async with AsyncSessionLocal() as session:
            await seed_database(session)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="LinkAI — AI-Powered LinkedIn Clone API",
        version="0.1.0",
        description=(
            "FastAPI backend for LinkAI with core LinkedIn entities, connection graph "
            "pathfinding, and modular AI engineering pipelines (built phase-by-phase)."
        ),
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID"],
    )
    app.add_middleware(RequestContextAndRateLimitMiddleware)
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(users.router)
    app.include_router(posts.router)
    app.include_router(comments.router)
    app.include_router(jobs.router)
    app.include_router(connections.router)
    app.include_router(messages.router)
    app.include_router(social.router)
    app.include_router(search.router)
    app.include_router(observability.router)
    app.include_router(rag.router)
    app.include_router(copilot.router)
    app.include_router(extraction.router)
    return app


app = create_app()
