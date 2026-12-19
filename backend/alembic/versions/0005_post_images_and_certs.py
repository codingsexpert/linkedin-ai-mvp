"""Add user certifications JSON column and post image_url column.

Revision ID: 0005_post_images_and_certs
Revises: 0004_social_polish
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0005_post_images_and_certs"
down_revision: str | None = "0004_social_polish"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(
            sa.Column("certifications", sa.JSON(), nullable=False, server_default="[]")
        )
    with op.batch_alter_table("posts") as batch_op:
        batch_op.add_column(sa.Column("image_url", sa.Text(), nullable=False, server_default=""))


def downgrade() -> None:
    with op.batch_alter_table("posts") as batch_op:
        batch_op.drop_column("image_url")
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("certifications")
