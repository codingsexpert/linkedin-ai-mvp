"""Authentication endpoints: register, email/password login, and demo persona tokens."""

import re

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.index_manager import get_index_manager
from app.auth import (
    Principal,
    create_access_token,
    get_optional_principal,
    hash_password,
    verify_password,
)
from app.db.database import get_db
from app.db.models import User

router = APIRouter(prefix="/api/auth", tags=["auth"])


class TokenRequest(BaseModel):
    user_id: str


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=4, max_length=128)
    headline: str = Field(default="AI Engineer | LinkAI Member", max_length=240)
    location: str = Field(default="India", max_length=120)
    role_type: str = Field(default="engineer")


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    name: str
    role: str


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register_user(
    payload: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    email_norm = payload.email.strip().lower()
    existing = await db.scalar(select(User).where(User.email == email_norm))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    slug = re.sub(r"[^a-z0-9]+", "-", payload.name.lower()).strip("-") or "member"
    handle = f"{slug}-{email_norm.split('@')[0][:8]}"
    user = User(
        name=payload.name.strip(),
        handle=handle,
        headline=payload.headline.strip(),
        location=payload.location.strip(),
        role_type=payload.role_type
        if payload.role_type in {"engineer", "recruiter"}
        else "engineer",
        email=email_norm,
        password_hash=hash_password(payload.password),
        skills=["Python", "AI Engineering"],
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Handle or email already exists",
        ) from exc
    await db.refresh(user)
    get_index_manager().mark_dirty()
    token = create_access_token(user_id=user.id, role=user.role_type, name=user.name)
    return TokenResponse(access_token=token, user_id=user.id, name=user.name, role=user.role_type)


@router.post("/login", response_model=TokenResponse)
async def login_user(
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    email_norm = payload.email.strip().lower()
    user = await db.scalar(select(User).where(User.email == email_norm))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    token = create_access_token(user_id=user.id, role=user.role_type, name=user.name)
    return TokenResponse(access_token=token, user_id=user.id, name=user.name, role=user.role_type)


@router.post("/token", response_model=TokenResponse)
async def issue_persona_token(
    payload: TokenRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    user = await db.get(User, payload.user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    token = create_access_token(user_id=user.id, role=user.role_type, name=user.name)
    return TokenResponse(
        access_token=token,
        user_id=user.id,
        name=user.name,
        role=user.role_type,
    )


@router.get("/me")
async def get_me(principal: Principal | None = Depends(get_optional_principal)) -> dict:
    if principal is None:
        return {"authenticated": False, "user": None}
    return {
        "authenticated": True,
        "user": {"user_id": principal.user_id, "name": principal.name, "role": principal.role},
    }
