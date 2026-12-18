"""Initial LinkAI schema including persisted embeddings, cache, and trace request_id.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-18
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0001_initial_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("handle", sa.String(length=80), nullable=False, unique=True),
        sa.Column("headline", sa.String(length=240), nullable=False),
        sa.Column("bio", sa.Text(), nullable=False, server_default=""),
        sa.Column("role_type", sa.String(length=40), nullable=False, server_default="engineer"),
        sa.Column("company", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("location", sa.String(length=120), nullable=False, server_default=""),
        sa.Column(
            "experience_level", sa.String(length=40), nullable=False, server_default="fresher"
        ),
        sa.Column("years_experience", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("open_to_work", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("skills", sa.JSON(), nullable=False),
        sa.Column("experience", sa.JSON(), nullable=False),
        sa.Column("education", sa.JSON(), nullable=False),
        sa.Column("projects", sa.JSON(), nullable=False),
        sa.Column("github_url", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("verified_builder", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_name", "users", ["name"])
    op.create_index("ix_users_handle", "users", ["handle"])
    op.create_index("ix_users_location", "users", ["location"])

    op.create_table(
        "connections",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("user_a_id", sa.String(length=64), sa.ForeignKey("users.id", ondelete="CASCADE")),
        sa.Column("user_b_id", sa.String(length=64), sa.ForeignKey("users.id", ondelete="CASCADE")),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="accepted"),
        sa.Column("context", sa.String(length=240), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_a_id", "user_b_id", name="uq_connection_pair"),
    )

    op.create_table(
        "posts",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("author_id", sa.String(length=64), sa.ForeignKey("users.id", ondelete="CASCADE")),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("likes_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("shares_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "moderation_status", sa.String(length=32), nullable=False, server_default="approved"
        ),
        sa.Column("moderation_flags", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "comments",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("post_id", sa.String(length=64), sa.ForeignKey("posts.id", ondelete="CASCADE")),
        sa.Column("author_id", sa.String(length=64), sa.ForeignKey("users.id", ondelete="CASCADE")),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "jobs",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("title", sa.String(length=180), nullable=False),
        sa.Column("company", sa.String(length=120), nullable=False),
        sa.Column("location", sa.String(length=120), nullable=False),
        sa.Column("is_remote", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "employment_type", sa.String(length=40), nullable=False, server_default="full-time"
        ),
        sa.Column(
            "experience_level", sa.String(length=40), nullable=False, server_default="fresher"
        ),
        sa.Column("salary_range", sa.String(length=100), nullable=False, server_default=""),
        sa.Column("required_skills", sa.JSON(), nullable=False),
        sa.Column("preferred_skills", sa.JSON(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column(
            "poster_id",
            sa.String(length=64),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("trust_score", sa.Float(), nullable=False, server_default="0.9"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "ai_traces",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("request_id", sa.String(length=64), nullable=False, server_default=""),
        sa.Column("endpoint", sa.String(length=120), nullable=False),
        sa.Column("model_tier", sa.String(length=32), nullable=False, server_default="demo"),
        sa.Column(
            "model_name",
            sa.String(length=80),
            nullable=False,
            server_default="deterministic-demo",
        ),
        sa.Column("cache_hit", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("guardrail_flagged", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("verification_passed", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("prompt_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("completion_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("estimated_cost_usd", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("total_latency_ms", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("spans", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_ai_traces_request_id", "ai_traces", ["request_id"])
    op.create_index("ix_ai_traces_endpoint", "ai_traces", ["endpoint"])

    op.create_table(
        "ai_feedback",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "trace_id", sa.String(length=64), sa.ForeignKey("ai_traces.id", ondelete="CASCADE")
        ),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "document_embeddings",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("entity_type", sa.String(length=32), nullable=False),
        sa.Column("doc_id", sa.String(length=64), nullable=False),
        sa.Column("provider", sa.String(length=64), nullable=False, server_default="local"),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("embedding_dim", sa.Integer(), nullable=False),
        sa.Column("vector_bytes", sa.LargeBinary(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("entity_type", "doc_id", name="uq_embedding_entity_doc"),
    )
    op.create_index("ix_document_embeddings_entity_type", "document_embeddings", ["entity_type"])
    op.create_index("ix_document_embeddings_doc_id", "document_embeddings", ["doc_id"])

    op.create_table(
        "semantic_cache_entries",
        sa.Column("cache_key", sa.String(length=512), primary_key=True),
        sa.Column("scope", sa.String(length=120), nullable=False),
        sa.Column("model_tier", sa.String(length=32), nullable=False),
        sa.Column("query", sa.Text(), nullable=False),
        sa.Column("vector_bytes", sa.LargeBinary(), nullable=False),
        sa.Column("value_json", sa.JSON(), nullable=False),
        sa.Column("latency_saved_ms", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("cost_saved_usd", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_semantic_cache_entries_scope", "semantic_cache_entries", ["scope"])


def downgrade() -> None:
    op.drop_table("semantic_cache_entries")
    op.drop_table("document_embeddings")
    op.drop_table("ai_feedback")
    op.drop_table("ai_traces")
    op.drop_table("jobs")
    op.drop_table("comments")
    op.drop_table("posts")
    op.drop_table("connections")
    op.drop_table("users")
