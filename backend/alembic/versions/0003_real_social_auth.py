"""Add real social auth fields, connection requester_id, and direct_messages table.

Revision ID: 0003_real_social_auth
Revises: 0002_post_likes
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003_real_social_auth"
down_revision: str | None = "0002_post_likes"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(
            sa.Column("email", sa.String(length=160), nullable=False, server_default="")
        )
        batch_op.add_column(
            sa.Column("password_hash", sa.String(length=255), nullable=False, server_default="")
        )
        batch_op.create_index("ix_users_email", ["email"])

    with op.batch_alter_table("connections") as batch_op:
        batch_op.add_column(
            sa.Column("requester_id", sa.String(length=64), nullable=False, server_default="")
        )
        batch_op.create_index("ix_connections_requester_id", ["requester_id"])

    op.create_table(
        "direct_messages",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "sender_id",
            sa.String(length=64),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "recipient_id",
            sa.String(length=64),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_direct_messages_sender_id", "direct_messages", ["sender_id"])
    op.create_index("ix_direct_messages_recipient_id", "direct_messages", ["recipient_id"])
    op.create_index("ix_direct_messages_created_at", "direct_messages", ["created_at"])


def downgrade() -> None:
    op.drop_table("direct_messages")
    with op.batch_alter_table("connections") as batch_op:
        batch_op.drop_index("ix_connections_requester_id")
        batch_op.drop_column("requester_id")
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_index("ix_users_email")
        batch_op.drop_column("password_hash")
        batch_op.drop_column("email")
