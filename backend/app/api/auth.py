"""Authentication endpoints issuing signed demo persona tokens."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import Principal, create_access_token, get_optional_principal
from app.db.database import get_db
from app.db.models import User

router = APIRouter(prefix="/api/auth", tags=["auth"])


class TokenRequest(BaseModel):
    user_id: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    name: str
    role: str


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
