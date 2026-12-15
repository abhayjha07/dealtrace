from datetime import UTC, date, datetime
from typing import Literal

import sqlalchemy as sa
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from .db import deals, reviews
from .metrics import Filters, population


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["Review", "Complete", "Snoozed"]
    note: str = Field("", max_length=2000)
    due: date | None = None
    snooze: date | None = None
    batch: str


def append(conn, key, data):
    if data.status == "Snoozed" and (
        not data.snooze or data.snooze <= datetime.now(UTC).date()
    ):
        raise HTTPException(422, "Choose a future wake date.")
    if not conn.scalar(
        sa.select(deals.c.id).where(deals.c.id == key, deals.c.batch_id == data.batch)
    ):
        raise HTTPException(404, "Opportunity unavailable.")
    if "\x00" in data.note:
        raise HTTPException(422, "Invalid note.")
    return conn.scalar(
        reviews.insert()
        .values(
            opportunity_id=key,
            status=data.status,
            note=data.note,
            due=data.due,
            snooze=data.snooze if data.status == "Snoozed" else None,
        )
        .returning(reviews.c.id)
    )


class Queue(Filters):
    view: Literal[
        "Ready",
        "Complete",
        "Snoozed",
        "Overdue",
        "DueToday",
        "Upcoming",
        "Stalled",
        "Recent",
        "Missing",
        "Changes",
        "Proposal",
        "All",
    ] = "Ready"
    order: Literal["Priority", "Value", "Inactivity", "Due"] = "Priority"


def queue(conn, f):
    conn.execute(sa.text("SET LOCAL TIME ZONE 'UTC'"))
    sql, params = population(f)
    rule = {
        "Ready": "not hidden",
        "Complete": "status='Complete'",
        "Snoozed": "snooze>today",
        "Overdue": "not hidden and due<today",
        "DueToday": "not hidden and due=today",
        "Upcoming": "not hidden and due between today and today+7",
        "Stalled": "not hidden and idle>=:days",
        "Recent": "reviewed_at is not null and reviewed_at>=:cutoff-interval '7 days'",
        "Missing": "missing or authority is null or authority='No'",
        "Changes": "changed>=:cutoff-interval '7 days'",
        "Proposal": "stage ilike 'proposal' and idle>=:days",
        "All": "true",
    }[f.view]
    sort = {
        "Priority": "priority desc,idle desc",
        "Value": "amount desc nulls last",
        "Inactivity": "idle desc",
        "Due": "due nulls last",
    }[f.order]
    sql += f""", latest as (select distinct on (opportunity_id) * from review_log
    where created_at<=:cutoff order by opportunity_id,created_at desc,id desc),
    queue as (select p.*,l.due,l.snooze,l.status,l.note,l.created_at reviewed_at,cast(:cutoff as date) today,
       coalesce(l.status='Complete' or l.snooze>cast(:cutoff as date),false) hidden,
       case when l.due<cast(:cutoff as date) then 100 when l.due<=cast(:cutoff as date)+7 then 50 else 0 end
       + case when p.idle>=:days then 20 else 0 end
       + case when p.stage ilike 'proposal' and p.idle>=:days then 10 else 0 end
       + case when p.missing then 5 else 0 end priority
    from population p left join latest l on p.id=l.opportunity_id where outcome is null)
    select *,count(*) over() total from queue where {rule} order by {sort},id limit :page_size offset :skip"""
    return [dict(r) for r in conn.execute(sa.text(sql), params).mappings()]
