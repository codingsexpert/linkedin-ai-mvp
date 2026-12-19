"""SQLAlchemy 2.0 ORM models for LinkAI core entities and AI telemetry."""

from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _new_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:10]}"


class User(Base):
    """LinkedIn-style user profile with structured skills and experience."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("u"))
    name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    handle: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    headline: Mapped[str] = mapped_column(String(240), nullable=False)
    bio: Mapped[str] = mapped_column(Text, default="", nullable=False)
    role_type: Mapped[str] = mapped_column(String(40), default="engineer", nullable=False)
    company: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    location: Mapped[str] = mapped_column(String(120), default="", nullable=False, index=True)
    experience_level: Mapped[str] = mapped_column(String(40), default="fresher", nullable=False)
    years_experience: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    open_to_work: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    experience: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    education: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    projects: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    certifications: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    github_url: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    verified_builder: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    email: Mapped[str] = mapped_column(String(160), default="", nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    avatar_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    cover_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    last_active_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    posts: Mapped[list["Post"]] = relationship(
        back_populates="author", cascade="all, delete-orphan"
    )
    comments: Mapped[list["Comment"]] = relationship(
        back_populates="author", cascade="all, delete-orphan"
    )


class Connection(Base):
    """Bidirectional (stored canonically ordered) connection edge between two users."""

    __tablename__ = "connections"
    __table_args__ = (UniqueConstraint("user_a_id", "user_b_id", name="uq_connection_pair"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("cn"))
    user_a_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_b_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)
    requester_id: Mapped[str] = mapped_column(String(64), default="", nullable=False, index=True)
    context: Mapped[str] = mapped_column(String(240), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class Post(Base):
    """Feed post with tags, engagement metrics, and moderation metadata."""

    __tablename__ = "posts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("p"))
    author_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    likes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    shares_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    moderation_status: Mapped[str] = mapped_column(String(32), default="approved", nullable=False)
    moderation_flags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )

    author: Mapped[User] = relationship(back_populates="posts")
    comments: Mapped[list["Comment"]] = relationship(
        back_populates="post", cascade="all, delete-orphan"
    )


class DirectMessage(Base):
    """Persisted human-to-human direct message (no auto-generated AI replies)."""

    __tablename__ = "direct_messages"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("dm"))
    sender_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    recipient_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )


class UserBlock(Base):
    """Directed block edge: blocker_id has blocked blocked_id."""

    __tablename__ = "user_blocks"
    __table_args__ = (UniqueConstraint("blocker_id", "blocked_id", name="uq_user_block_pair"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("blk"))
    blocker_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    blocked_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class Notification(Base):
    """Real persisted activity notifications (likes, comments, reposts, connections, DMs)."""

    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("ntf"))
    recipient_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    body: Mapped[str] = mapped_column(Text, default="", nullable=False)
    href: Mapped[str] = mapped_column(String(240), default="/", nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )


class PostLike(Base):
    """Per-user unique like record enabling atomic one-like-per-user toggle semantics."""

    __tablename__ = "post_likes"
    __table_args__ = (UniqueConstraint("post_id", "user_id", name="uq_post_like_user"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("lk"))
    post_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("posts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reaction_type: Mapped[str] = mapped_column(String(24), default="like", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class Comment(Base):
    """Comment belonging to a feed post."""

    __tablename__ = "comments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("c"))
    post_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("posts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parent_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True, index=True
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    post: Mapped[Post] = relationship(back_populates="comments")
    author: Mapped[User] = relationship(back_populates="comments")


class CommentLike(Base):
    """Per-user reaction on a comment or reply (1 reaction per user per comment)."""

    __tablename__ = "comment_likes"
    __table_args__ = (UniqueConstraint("comment_id", "user_id", name="uq_comment_like_user"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("clk"))
    comment_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("comments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reaction_type: Mapped[str] = mapped_column(String(24), default="like", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class Job(Base):
    """Job listing with structured skills, remote flag, and trust score."""

    __tablename__ = "jobs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("j"))
    title: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    company: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    location: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    is_remote: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    employment_type: Mapped[str] = mapped_column(String(40), default="full-time", nullable=False)
    experience_level: Mapped[str] = mapped_column(String(40), default="fresher", nullable=False)
    salary_range: Mapped[str] = mapped_column(String(100), default="", nullable=False)
    required_skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    preferred_skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    poster_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    trust_score: Mapped[float] = mapped_column(Float, default=0.9, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )


class AITrace(Base):
    """Persisted AI observability trace record (populated from Phase 3 onward)."""

    __tablename__ = "ai_traces"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("tr"))
    request_id: Mapped[str] = mapped_column(String(64), default="", nullable=False, index=True)
    endpoint: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    model_tier: Mapped[str] = mapped_column(String(32), default="demo", nullable=False)
    model_name: Mapped[str] = mapped_column(
        String(80), default="deterministic-demo", nullable=False
    )
    cache_hit: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    guardrail_flagged: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    verification_passed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completion_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    estimated_cost_usd: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_latency_ms: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    spans: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )


class AIFeedback(Base):
    """Human-in-the-loop thumbs up/down feedback linked to an AI trace."""

    __tablename__ = "ai_feedback"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("fb"))
    trace_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("ai_traces.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)  # 1 (up) or -1 (down)
    note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class DocumentEmbedding(Base):
    """Persisted normalized float32 embedding vectors keyed by content SHA-256 hash."""

    __tablename__ = "document_embeddings"
    __table_args__ = (UniqueConstraint("entity_type", "doc_id", name="uq_embedding_entity_doc"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _new_id("emb"))
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    doc_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    provider: Mapped[str] = mapped_column(String(64), default="local", nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    embedding_dim: Mapped[int] = mapped_column(Integer, nullable=False)
    vector_bytes: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class SemanticCacheEntry(Base):
    """Optional restart-safe persistent semantic cache record stored in SQL."""

    __tablename__ = "semantic_cache_entries"

    cache_key: Mapped[str] = mapped_column(String(512), primary_key=True)
    scope: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    model_tier: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    query: Mapped[str] = mapped_column(Text, nullable=False)
    vector_bytes: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    value_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    latency_saved_ms: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    cost_saved_usd: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
