"""Core Pydantic v2 request/response contracts for LinkAI entities."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    app_name: str
    environment: str
    demo_mode: bool
    database: Literal["sqlite", "postgresql", "other"]
    counts: dict[str, int]


class UserBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    handle: str = Field(..., min_length=2, max_length=80)
    headline: str = Field(..., min_length=2, max_length=240)
    bio: str = ""
    role_type: Literal["engineer", "recruiter", "founder", "student"] = "engineer"
    company: str = ""
    location: str = ""
    experience_level: Literal["fresher", "mid", "senior"] = "fresher"
    years_experience: float = Field(default=0.0, ge=0.0, le=60.0)
    open_to_work: bool = False
    skills: list[str] = Field(default_factory=list)
    experience: list[dict[str, Any]] = Field(default_factory=list)
    education: list[dict[str, Any]] = Field(default_factory=list)
    projects: list[dict[str, Any]] = Field(default_factory=list)
    certifications: list[dict[str, Any]] = Field(default_factory=list)
    github_url: str = ""
    verified_builder: bool = False
    avatar_url: str = ""
    cover_url: str = ""


class UserCreate(UserBase):
    pass


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    headline: str | None = Field(default=None, min_length=2, max_length=240)
    bio: str | None = None
    company: str | None = None
    location: str | None = None
    experience_level: Literal["fresher", "mid", "senior"] | None = None
    years_experience: float | None = Field(default=None, ge=0.0, le=60.0)
    open_to_work: bool | None = None
    skills: list[str] | None = None
    experience: list[dict[str, Any]] | None = None
    education: list[dict[str, Any]] | None = None
    projects: list[dict[str, Any]] | None = None
    certifications: list[dict[str, Any]] | None = None
    github_url: str | None = None
    avatar_url: str | None = None
    cover_url: str | None = None


class UserRead(UserBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    last_active_at: datetime | None = None
    created_at: datetime


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    handle: str
    headline: str
    company: str
    location: str
    verified_builder: bool
    avatar_url: str = ""
    last_active_at: datetime | None = None


class CommentCreate(BaseModel):
    author_id: str
    content: str = Field(..., min_length=1, max_length=1500)
    parent_id: str | None = None


class CommentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    post_id: str
    author_id: str
    parent_id: str | None = None
    content: str
    created_at: datetime
    author: UserSummary | None = None
    is_post_author: bool = False
    likes_count: int = 0
    replies_count: int = 0
    my_reaction: str | None = None
    reaction_counts: dict[str, int] = Field(default_factory=dict)


class PostCreate(BaseModel):
    author_id: str
    content: str = Field(..., min_length=1, max_length=4000)
    tags: list[str] = Field(default_factory=list)
    image_url: str = ""


class PostUpdate(BaseModel):
    content: str | None = Field(default=None, min_length=1, max_length=4000)
    tags: list[str] | None = None
    image_url: str | None = None


class PostRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    author_id: str
    content: str
    image_url: str = ""
    tags: list[str]
    likes_count: int
    shares_count: int
    moderation_status: str
    moderation_flags: list[str]
    created_at: datetime
    author: UserSummary | None = None
    comments_count: int = 0
    liked_by_me: bool = False
    my_reaction: str | None = None
    reaction_counts: dict[str, int] = Field(default_factory=dict)
    known_reactor: dict[str, Any] | None = None


class LikeToggleRequest(BaseModel):
    user_id: str | None = None
    reaction_type: Literal["like", "celebrate", "support", "love", "insightful", "funny"] = "like"


class JobCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=180)
    company: str = Field(..., min_length=2, max_length=120)
    location: str = Field(..., min_length=2, max_length=120)
    is_remote: bool = False
    employment_type: Literal["full-time", "internship", "contract", "part-time"] = "full-time"
    experience_level: Literal["fresher", "mid", "senior"] = "fresher"
    salary_range: str = ""
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    description: str = Field(..., min_length=10, max_length=6000)
    poster_id: str | None = None


class JobRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    company: str
    location: str
    is_remote: bool
    employment_type: str
    experience_level: str
    salary_range: str
    required_skills: list[str]
    preferred_skills: list[str]
    description: str
    poster_id: str | None
    trust_score: float
    created_at: datetime


class ConnectionCreate(BaseModel):
    user_a_id: str
    user_b_id: str
    requester_id: str | None = None
    context: str = Field(default="", max_length=240)


class ConnectionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_a_id: str
    user_b_id: str
    status: str
    requester_id: str = ""
    context: str
    created_at: datetime


class PendingInvitationRead(BaseModel):
    connection_id: str
    requester_id: str
    context: str
    created_at: datetime
    sender: UserSummary


class ConnectionStatusResponse(BaseModel):
    status: Literal["self", "accepted", "pending_outgoing", "pending_incoming", "none"]
    connection_id: str | None = None


class DirectMessageCreate(BaseModel):
    sender_id: str
    recipient_id: str
    content: str = Field(..., min_length=1, max_length=4000)


class DirectMessageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    sender_id: str
    recipient_id: str
    content: str
    is_read: bool
    created_at: datetime


class WarmIntroPathResponse(BaseModel):
    source_id: str
    target_id: str
    connected: bool
    hops: int
    path: list[UserSummary]
