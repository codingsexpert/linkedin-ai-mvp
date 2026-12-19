"""Add parent_id to comments and comment_likes table for threaded replies & reactions.

Revision ID: 0007_comment_threading_reactions
Revises: 0006_post_reactions
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007_comment_threading_reactions"
down_revision: str | None = "0006_post_reactions"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("comments") as batch_op:
        batch_op.add_column(sa.Column("parent_id", sa.String(length=64), nullable=True))
        batch_op.create_index("ix_comments_parent_id", ["parent_id"])

    op.create_table(
        "comment_likes",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "comment_id",
            sa.String(length=64),
            sa.ForeignKey("comments.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.String(length=64),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("reaction_type", sa.String(length=24), nullable=False, server_default="like"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("comment_id", "user_id", name="uq_comment_like_user"),
    )
    op.create_index("ix_comment_likes_comment_id", "comment_likes", ["comment_id"])
    op.create_index("ix_comment_likes_user_id", "comment_likes", ["user_id"])


def downgrade() -> None:
    op.drop_table("comment_likes")
    with op.batch_alter_table("comments") as batch_op:
        batch_op.drop_index("ix_comments_parent_id")
        batch_op.drop_column("parent_id")
