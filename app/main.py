import sqlalchemy as sa
from fastapi import FastAPI, Query, UploadFile
from pydantic import AwareDatetime

from .db import deals, engine, events
from .imports import import_batch

app = FastAPI(title="DealTrace")


@app.get("/health")
def health():
    with engine.connect() as conn:
        conn.execute(sa.select(1))
    return {"status": "ok"}


@app.post("/import")
def ingest(opportunities: UploadFile, events: UploadFile | None = None):
    with engine.begin() as conn:
        return import_batch(
            conn, opportunities.file.read(), events.file.read() if events else None
        )


@app.get("/opportunities")
def search(
    q: str = "",
    page: int = Query(1, ge=1, le=1000000),
    size: int = Query(25, ge=1, le=100),
):
    match = sa.or_(
        deals.c.id.icontains(q, autoescape=True),
        deals.c.name.icontains(q, autoescape=True),
    )
    query = (
        sa.select(deals)
        .where(match)
        .order_by(deals.c.id)
        .offset((page - 1) * size)
        .limit(size)
    )
    with engine.connect() as conn:
        total = conn.scalar(sa.select(sa.func.count()).select_from(deals).where(match))
        items = [
            dict(row, amount_inr=str(row.amount_inr))
            for row in conn.execute(query).mappings()
        ]
    return {"page": page, "size": size, "total": total, "items": items}


@app.get("/opportunities/{deal_id}/timeline")
def timeline(deal_id: str, as_of: AwareDatetime):
    e = events.c
    query = (
        sa.select(events)
        .where(
            e.opportunity_id == deal_id, e.occurred_at <= as_of, e.recorded_at <= as_of
        )
        .order_by(e.occurred_at, e.recorded_at, e.id)
    )
    with engine.connect() as conn:
        rows = [dict(row) for row in conn.execute(query).mappings()]
    # Unknown IDs and IDs with no visible evidence are indistinguishable.
    fields = {key: None for key in ("name", "amount_inr", "stage", "outcome")}
    sources = {}
    for row in rows:
        del row["batch_id"]
        if row["amount_inr"] is not None:
            row["amount_inr"] = str(row["amount_inr"])
        for key in ("name", "amount_inr", "stage"):
            if row[key] is not None:
                fields[key] = row[key]
                sources[key] = row["id"]
        if row["kind"] in ("won", "lost"):
            fields["outcome"] = row["kind"]
            sources["outcome"] = row["id"]
    return {
        "opportunity_id": deal_id,
        "as_of": as_of,
        "is_demo": rows[0]["is_demo"] if rows else None,
        "state": fields,
        "unavailable": [k for k in fields if k not in sources],
        "supporting_event_ids": sources,
        "events": rows,
    }
