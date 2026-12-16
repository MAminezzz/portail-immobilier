"""Initial relational + PostGIS + Outbox schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-16 00:05:00
"""
from typing import Sequence, Union

from alembic import op
import geoalchemy2
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis;")
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist;")
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto;")

    op.create_table(
        "agencies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("city", sa.String(80), nullable=False),
        sa.Column("address", sa.String(255), nullable=False),
        sa.Column("phone", sa.String(40), nullable=False),
        sa.Column("email", sa.String(150), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(180), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(150), nullable=False),
        sa.Column("phone", sa.String(40), nullable=True),
        sa.Column("role", sa.String(20), nullable=False, server_default="client"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.CheckConstraint("role IN ('client', 'agent', 'admin')", name="ck_users_role"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "agents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("agency_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("agencies.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("license_number", sa.String(60), nullable=False, unique=True),
        sa.Column("specialty", sa.String(120), nullable=False, server_default="Résidentiel"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "owners",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("full_name", sa.String(150), nullable=False),
        sa.Column("email", sa.String(180), nullable=False),
        sa.Column("phone", sa.String(40), nullable=False),
        sa.Column("owner_type", sa.String(30), nullable=False, server_default="particulier"),
        sa.Column("city", sa.String(80), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.CheckConstraint("owner_type IN ('particulier', 'promoteur', 'entreprise')", name="ck_owners_type"),
    )

    op.create_table(
        "neighborhoods",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("city", sa.String(80), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("boundary", geoalchemy2.Geometry(geometry_type="POLYGON", srid=4326), nullable=False),
        sa.Column("center_lat", sa.Float(), nullable=False),
        sa.Column("center_lon", sa.Float(), nullable=False),
        sa.UniqueConstraint("city", "name", name="uq_neighborhoods_city_name"),
    )

    op.create_table(
        "properties",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("reference_code", sa.String(40), nullable=False, unique=True),
        sa.Column("title", sa.String(220), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("transaction_type", sa.String(20), nullable=False),
        sa.Column("property_type", sa.String(30), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="disponible"),
        sa.Column("price_mad", sa.Numeric(14, 2), nullable=False),
        sa.Column("surface_m2", sa.Numeric(10, 2), nullable=False),
        sa.Column("price_per_m2", sa.Numeric(12, 2), sa.Computed("ROUND(price_mad / surface_m2, 2)", persisted=True)),
        sa.Column("rooms", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("bedrooms", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("bathrooms", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("floor", sa.Integer(), nullable=True),
        sa.Column("has_elevator", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("has_parking", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("has_garden", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("has_pool", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("city", sa.String(80), nullable=False),
        sa.Column("neighborhood_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("neighborhoods.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("neighborhood", sa.String(120), nullable=False),
        sa.Column("address", sa.String(255), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("location", geoalchemy2.Geometry(geometry_type="POINT", srid=4326), nullable=False),
        sa.Column("images", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("agency_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("agencies.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("agent_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("owners.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.CheckConstraint("transaction_type IN ('vente', 'location')", name="ck_properties_tx_type"),
        sa.CheckConstraint(
            "property_type IN ('appartement', 'villa', 'riad', 'duplex', 'studio', 'terrain', 'bureau')",
            name="ck_properties_type",
        ),
        sa.CheckConstraint("status IN ('disponible', 'reserve', 'vendu', 'loue', 'archive')", name="ck_properties_status"),
        sa.CheckConstraint("price_mad > 0", name="ck_properties_price"),
        sa.CheckConstraint("surface_m2 > 0", name="ck_properties_surface"),
        sa.CheckConstraint("rooms >= 0 AND bedrooms >= 0 AND bathrooms >= 0", name="ck_properties_rooms"),
    )
    op.create_index("ix_properties_city", "properties", ["city"])
    op.create_index("ix_properties_neighborhood", "properties", ["neighborhood"])
    op.create_index("ix_properties_city_tx_status", "properties", ["city", "transaction_type", "status"])
    op.create_index("ix_properties_price_mad", "properties", ["price_mad"])

    op.create_table(
        "visits",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("property_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("properties.id", ondelete="CASCADE"), nullable=False),
        sa.Column("agent_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scheduled_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("scheduled_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="planifiee"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('planifiee', 'confirmee', 'annulee', 'terminee')", name="ck_visits_status"),
        sa.CheckConstraint("scheduled_end > scheduled_start", name="ck_visits_interval"),
    )
    op.create_index("ix_visits_property_id", "visits", ["property_id"])
    op.create_index("ix_visits_agent_id", "visits", ["agent_id"])
    op.create_index("ix_visits_client_id", "visits", ["client_id"])

    # Exclusion constraints preventing any overlapping active visits on the same property or agent
    op.execute(
        """
        ALTER TABLE visits
        ADD CONSTRAINT ex_visits_no_property_overlap
        EXCLUDE USING gist (
            property_id WITH =,
            tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
        )
        WHERE (status IN ('planifiee', 'confirmee'));
        """
    )
    op.execute(
        """
        ALTER TABLE visits
        ADD CONSTRAINT ex_visits_no_agent_overlap
        EXCLUDE USING gist (
            agent_id WITH =,
            tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
        )
        WHERE (status IN ('planifiee', 'confirmee'));
        """
    )

    op.create_table(
        "transactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("property_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("properties.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("agent_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("transaction_type", sa.String(20), nullable=False),
        sa.Column("amount_mad", sa.Numeric(14, 2), nullable=False),
        sa.Column("commission_mad", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("status", sa.String(20), nullable=False, server_default="en_cours"),
        sa.Column("signed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.CheckConstraint("transaction_type IN ('vente', 'location')", name="ck_transactions_tx_type"),
        sa.CheckConstraint("status IN ('en_cours', 'finalisee', 'annulee')", name="ck_transactions_status"),
        sa.CheckConstraint("amount_mad > 0 AND commission_mad >= 0", name="ck_transactions_amounts"),
    )
    op.create_index("ix_transactions_property_id", "transactions", ["property_id"])
    op.execute(
        """
        CREATE UNIQUE INDEX uq_transactions_finalized_property
        ON transactions (property_id)
        WHERE status = 'finalisee';
        """
    )

    op.create_table(
        "favorites",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("property_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("properties.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "property_id", name="uq_favorites_user_property"),
    )

    op.create_table(
        "saved_searches",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("criteria", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("email_alerts", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_saved_searches_user_id", "saved_searches", ["user_id"])

    op.create_table(
        "alerts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("saved_search_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("saved_searches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("property_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("properties.id", ondelete="CASCADE"), nullable=False),
        sa.Column("channel_in_app", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("channel_email", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("email_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("saved_search_id", "property_id", name="uq_alerts_search_property"),
    )
    op.create_index("ix_alerts_user_id", "alerts", ["user_id"])

    op.create_table(
        "outbox_events",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("aggregate_type", sa.String(40), nullable=False),
        sa.Column("aggregate_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("event_type", sa.String(20), nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("retry_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("next_retry_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("event_type IN ('UPSERT', 'DELETE')", name="ck_outbox_event_type"),
        sa.CheckConstraint("status IN ('pending', 'processing', 'processed', 'failed')", name="ck_outbox_status"),
    )
    op.create_index("ix_outbox_aggregate_id", "outbox_events", ["aggregate_id"])
    op.create_index("ix_outbox_poll", "outbox_events", ["status", "next_retry_at", "id"])

    op.create_table(
        "sync_dead_letters",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("outbox_event_id", sa.BigInteger(), nullable=True),
        sa.Column("aggregate_type", sa.String(40), nullable=False),
        sa.Column("aggregate_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("event_type", sa.String(20), nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("error_message", sa.Text(), nullable=False),
        sa.Column("retry_count", sa.Integer(), nullable=False, default=0),
        sa.Column("resolved", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("sync_dead_letters")
    op.drop_table("outbox_events")
    op.drop_table("alerts")
    op.drop_table("saved_searches")
    op.drop_table("favorites")
    op.drop_table("transactions")
    op.drop_table("visits")
    op.drop_table("properties")
    op.drop_table("neighborhoods")
    op.drop_table("owners")
    op.drop_table("agents")
    op.drop_table("users")
    op.drop_table("agencies")
