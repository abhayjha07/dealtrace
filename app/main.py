from pathlib import Path

import sqlalchemy as sa
from fastapi import FastAPI, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import AwareDatetime

from .analyst import Question, answer
from .db import deals, engine, events
from .history import INDIA, compare, snapshots
from .imports import import_batch
from .metrics import Filters, measure
from .questions import Ask, respond, route

app = FastAPI(title="DealTrace")


@app.middleware("http")
async def no_cache(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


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


SAMPLES = Path(__file__).resolve().parents[1] / "samples"


@app.post("/demo")
def demo():
    with engine.begin() as conn:
        return import_batch(
            conn,
            (SAMPLES / "opportunities.csv").read_bytes(),
            (SAMPLES / "events.csv").read_bytes(),
        )


@app.get("/samples/{file}")
def sample(file: str):

    if file not in ("opportunities.csv", "events.csv"):
        raise HTTPException(404)
    return FileResponse(SAMPLES / file, filename=file)


@app.get("/opportunities")
def search(
    q: str = "",
    batch: str = "",
    stage: str = "",
    as_of: AwareDatetime | None = None,
    page: int = Query(1, ge=1, le=1000000),
    size: int = Query(25, ge=1, le=100),
):
    table = (
        snapshots(as_of, batch)
        if as_of
        else sa.select(deals)
        .where(deals.c.batch_id == batch if batch else deals.c.batch_id != INDIA)
        .subquery()
    )
    c = table.c
    match = sa.or_(
        c.id.icontains(q, autoescape=True), c.name.icontains(q, autoescape=True)
    )
    if stage:
        match = sa.and_(match, c.stage == stage)
    query = (
        sa.select(table)
        .where(match)
        .order_by(c.id)
        .offset((page - 1) * size)
        .limit(size)
    )
    with engine.connect() as conn:
        stages = conn.scalars(
            sa.select(c.stage).where(c.stage.is_not(None)).distinct().order_by(c.stage)
        ).all()
        total = conn.scalar(sa.select(sa.func.count()).select_from(table).where(match))
        items = [
            dict(
                row,
                amount_inr=str(row.amount_inr) if row.amount_inr is not None else None,
            )
            for row in conn.execute(query).mappings()
        ]
    if as_of:
        for row in items:
            row.pop("batch_id")
    return {
        "page": page,
        "size": size,
        "total": total,
        "items": items,
        "stages": stages,
    }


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


@app.get("/opportunities/{deal_id}/comparison")
def comparison(deal_id: str, as_of: AwareDatetime):

    with engine.connect() as conn:
        return compare(conn, deal_id, as_of)


@app.post("/opportunities/{deal_id}/analyst")
def analyst(deal_id: str, question: Question):
    view = timeline(deal_id, question.as_of)
    cohort = (
        comparison(deal_id, question.as_of)
        if question.focus in ("comparison", "peers")
        else None
    )
    if question.focus in ("prediction", "before", "peers"):
        from .analyst import investigate

        return investigate(
            question.focus,
            view,
            cohort,
            prediction(deal_id, question.as_of)
            if question.focus == "prediction"
            else {},
        )
    return answer(question, view, cohort)


@app.post("/metrics")
def metrics(filters: Filters, records: bool = False):
    with engine.connect() as conn:
        return measure(conn, filters, records)


@app.get("/sources")
def sources():
    import json

    report = Path("local/sources.json")
    with engine.connect() as conn:
        rows = conn.execute(
            sa.text("""
        select b.*,d.deals,e.events from import_batches b
        join (select batch_id,count(*) deals from opportunities group by batch_id)d on d.batch_id=b.id
        left join (select batch_id,count(*) events from deal_events group by batch_id)e on e.batch_id=b.id
        order by imported_at desc""")
        ).mappings()
        return {
            "quality": json.loads(report.read_text()) if report.exists() else {},
            "history": [dict(r) for r in rows],
        }


@app.get("/models")
def models():
    import json

    return [
        json.loads(p.read_text())
        for p in (
            Path("local") / f"{name}.json" for name in ["India", "Maven", "Salvirt"]
        )
        if p.exists()
    ]


@app.get("/opportunities/{deal_id}/prediction")
def prediction(deal_id: str, as_of: AwareDatetime):
    from .inference import forecast

    with engine.connect() as conn:
        return forecast(conn, deal_id, as_of)


@app.post("/ask")
def ask_business(request: Ask):
    tool, mode = route(request.question)
    with engine.connect() as conn:
        return respond(conn, request.filters, tool, mode)


@app.post("/movement")
def transitions(filters: Filters):
    from .metrics import movement

    with engine.connect() as conn:
        return movement(conn, filters)


@app.get("/forecast")
def forecast_months(batch: str, as_of: AwareDatetime):
    from .forecast import forecast

    with engine.connect() as conn:
        return forecast(conn, as_of, batch)
