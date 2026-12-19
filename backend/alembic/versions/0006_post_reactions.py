"""Add reaction_type column to post_likes for LinkedIn-style multi-reactions.

Revision ID: 0006_post_reactions
Revises: 0005_post_images_and_certs
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006_post_reactions"
down_revision: str | None = "0005_post_images_and_certs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("post_likes") as batch_op:
        batch_op.add_column(
            sa.Column("reaction_type", sa.String(length=24), nullable=False, server_default="like")
        )


def downgrade() -> None:
    with op.batch_alter_table("post_likes") as batch_op:
        batch_op.drop_column("reaction_type")
