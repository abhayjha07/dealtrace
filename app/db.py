import os
from pathlib import Path

import sqlalchemy as sa
from dotenv import load_dotenv

load_dotenv()
url = sa.make_url(os.environ["DATABASE_URL"])
if not url.host and "host" not in url.query:
    url = url.update_query_dict(
        {"host": Path(".pgdata/socket-dir").read_text().strip()}
    )
engine = sa.create_engine(url, pool_pre_ping=True)
metadata = sa.MetaData()
money = sa.Numeric(16, 2)
timestamp = sa.DateTime(timezone=True)

batches = sa.Table(
    "import_batches",
    metadata,
    sa.Column("id", sa.Text, primary_key=True),
    sa.Column("imported_at", timestamp, nullable=False, server_default=sa.func.now()),
    sa.Column("is_demo", sa.Boolean, nullable=False),
)
deals = sa.Table(
    "opportunities",
    metadata,
    sa.Column("id", sa.Text, primary_key=True),
    sa.Column("batch_id", sa.ForeignKey(batches.c.id), nullable=False),
    sa.Column("name", sa.Text, nullable=False),
    sa.Column("amount_inr", money, nullable=False),
    sa.Column("stage", sa.Text, nullable=False),
    sa.Column("outcome", sa.Text, nullable=False),
    sa.Column("is_demo", sa.Boolean, nullable=False),
    sa.CheckConstraint("amount_inr >= 0"),
    sa.CheckConstraint("outcome in ('open','won','lost')"),
)
events = sa.Table(
    "deal_events",
    metadata,
    sa.Column("id", sa.Text, primary_key=True),
    sa.Column("opportunity_id", sa.ForeignKey(deals.c.id), nullable=False),
    sa.Column("batch_id", sa.ForeignKey(batches.c.id), nullable=False),
    sa.Column("occurred_at", timestamp, nullable=False),
    sa.Column("recorded_at", timestamp, nullable=False),
    sa.Column("kind", sa.Text, nullable=False),
    sa.Column("detail", sa.Text, nullable=False),
    sa.Column("name", sa.Text),
    sa.Column("amount_inr", money),
    sa.Column("stage", sa.Text),
    sa.Column("is_demo", sa.Boolean, nullable=False),
    sa.CheckConstraint("recorded_at >= occurred_at"),
    sa.CheckConstraint("amount_inr >= 0"),
    sa.CheckConstraint("kind in ('activity','stage','won','lost')"),
    sa.Index("ix_deal_history", "opportunity_id", "occurred_at", "recorded_at"),
)

profiles = sa.Table(
    "opening_profiles",
    metadata,
    sa.Column("id", sa.ForeignKey(deals.c.id), primary_key=True),
    sa.Column("source_event", sa.ForeignKey(events.c.id), nullable=False),
    *[
        sa.Column(k, sa.Text)
        for k in (
            "industry",
            "product",
            "region",
            "team",
            "rep",
            "channel",
            "size",
            "budget",
            "authority",
            "competition",
        )
    ],
)
sa.Index("ix_batch_history", events.c.batch_id, events.c.opportunity_id)
sa.Index(
    "ix_batch_cutoff",
    events.c.batch_id,
    events.c.recorded_at,
    events.c.occurred_at,
)
sa.Index("ix_batch_deals", deals.c.batch_id, deals.c.id)

reviews = sa.Table(
    "review_log",
    metadata,
    sa.Column("id", sa.BigInteger, primary_key=True),
    sa.Column("opportunity_id", sa.ForeignKey(deals.c.id), nullable=False),
    sa.Column(
        "created_at",
        timestamp,
        nullable=False,
        server_default=sa.func.clock_timestamp(),
    ),
    sa.Column("status", sa.Text, nullable=False),
    sa.Column("note", sa.Text, nullable=False),
    sa.Column("due", sa.Date),
    sa.Column("snooze", sa.Date),
    sa.CheckConstraint("status in ('Review','Complete','Snoozed')"),
    sa.Index("ix_review_latest", "opportunity_id", "created_at", "id"),
)
