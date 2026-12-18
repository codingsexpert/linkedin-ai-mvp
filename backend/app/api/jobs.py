"""Job listings CRUD endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.index_manager import get_index_manager
from app.db.database import get_db
from app.db.models import Job, User
from app.schemas.core import JobCreate, JobRead

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


@router.get("", response_model=list[JobRead])
async def list_jobs(
    employment_type: str | None = Query(default=None),
    experience_level: str | None = Query(default=None),
    is_remote: bool | None = Query(default=None),
    min_trust_score: float | None = Query(default=None, ge=0.0, le=1.0),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
) -> list[Job]:
    stmt = select(Job).order_by(Job.created_at.desc()).limit(limit)
    if employment_type:
        stmt = stmt.where(Job.employment_type == employment_type)
    if experience_level:
        stmt = stmt.where(Job.experience_level == experience_level)
    if is_remote is not None:
        stmt = stmt.where(Job.is_remote == is_remote)
    if min_trust_score is not None:
        stmt = stmt.where(Job.trust_score >= min_trust_score)
    return list((await db.scalars(stmt)).all())


@router.get("/{job_id}", response_model=JobRead)
async def get_job(job_id: str, db: AsyncSession = Depends(get_db)) -> Job:
    job = await db.get(Job, job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    return job


@router.post("", response_model=JobRead, status_code=status.HTTP_201_CREATED)
async def create_job(payload: JobCreate, db: AsyncSession = Depends(get_db)) -> Job:
    if payload.poster_id is not None:
        poster = await db.get(User, payload.poster_id)
        if not poster:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poster not found")

    job = Job(**payload.model_dump())
    db.add(job)
    await db.commit()
    await db.refresh(job)
    get_index_manager().mark_dirty()
    return job
