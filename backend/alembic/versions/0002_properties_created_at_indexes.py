"""Add sorting indexes on properties.created_at for fast agent/admin management listings

Revision ID: 0002_properties_created_at_indexes
Revises: 0001_initial_schema
Create Date: 2026-12-16 22:50:00
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0002_properties_created_at_indexes"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_properties_created_at_desc ON properties (created_at DESC)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_properties_agent_created_desc ON properties (agent_id, created_at DESC)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS idx_properties_agent_created_desc")
    op.execute("DROP INDEX IF EXISTS idx_properties_created_at_desc")
