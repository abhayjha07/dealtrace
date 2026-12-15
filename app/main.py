import os
from pathlib import Path

import sqlalchemy as sa
from fastapi import FastAPI, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import AwareDatetime

from .actions import Queue, Review, append, queue
from .analyst import Question, answer
from .db import deals, engine, events, profiles, reviews
from .history import INDIA, compare, snapshots
from .imports import import_batch
from .metrics import Filters, measure
from .questions import Ask, interpret, provider_info, respond

app = FastAPI(title="DealTrace")

ALLOWED_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8765",
    "http://127.0.0.1:8765",
    *{
        item.strip()
        for item in os.getenv("ALLOWED_ORIGINS", "").split(",")
        if item.strip()
    },
}


@app.middleware("http")
async def no_cache(request, call_next):
    origin = request.headers.get("origin")
    if request.method == "POST" and origin and origin not in ALLOWED_ORIGINS:
        return Response(status_code=403)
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
    limit = 32 * 1024 * 1024
    first = opportunities.file.read(limit + 1)
    second = events.file.read(limit + 1) if events else None
    if len(first) + len(second or b"") > limit:
        raise HTTPException(413, "Combined CSV limit is 32 MiB.")
    with engine.begin() as conn:
        return import_batch(conn, first, second)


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
        if as_of:
            # Materialize the historical population once for facets, count and page.
            facets = (
                sa.select(
                    sa.func.array_agg(sa.distinct(c.stage))
                    .filter(c.stage.is_not(None))
                    .label("stages"),
                    sa.func.count().filter(match).label("total"),
                )
                .select_from(table)
                .subquery()
            )
            selected = query.subquery()
            result = (
                conn.execute(
                    sa.select(facets, selected)
                    .select_from(facets.outerjoin(selected, sa.true()))
                    .order_by(selected.c.id)
                )
                .mappings()
                .all()
            )
            stages, total = result[0]["stages"] or [], result[0]["total"]
            items = [
                {k: v for k, v in row.items() if k not in ("stages", "total")}
                for row in result
                if row["id"]
            ]
        else:
            stages = conn.scalars(sa.select(c.stage).distinct().order_by(c.stage)).all()
            total = conn.scalar(
                sa.select(sa.func.count()).select_from(table).where(match)
            )
            items = [dict(row) for row in conn.execute(query).mappings()]
        for item in items:
            if item["amount_inr"] is not None:
                item["amount_inr"] = str(item["amount_inr"])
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
def timeline(deal_id: str, as_of: AwareDatetime, batch: str = ""):
    e = events.c
    query = (
        sa.select(events)
        .where(
            e.opportunity_id == deal_id, e.occurred_at <= as_of, e.recorded_at <= as_of
        )
        .order_by(e.occurred_at, e.recorded_at, e.id)
    )
    if batch:
        query = query.where(e.batch_id == batch)
    with engine.connect() as conn:
        rows = [dict(row) for row in conn.execute(query).mappings()]
        if (
            batch
            and not rows
            and conn.scalar(
                sa.select(e.id)
                .where(
                    e.opportunity_id == deal_id,
                    e.occurred_at <= as_of,
                    e.recorded_at <= as_of,
                )
                .limit(1)
            )
        ):
            raise HTTPException(404, "No visible evidence in this dataset.")
        profile_row = (
            conn.execute(sa.select(profiles).where(profiles.c.id == deal_id))
            .mappings()
            .first()
        )
    # Unknown IDs and IDs with no visible evidence are indistinguishable.
    fields = {key: None for key in ("name", "amount_inr", "stage", "outcome")}
    sources = {}
    visible_ids = set()
    for row in rows:
        visible_ids.add(row["id"])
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
    profile = None
    if profile_row and profile_row["source_event"] in visible_ids:
        profile = {
            k: profile_row[k]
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
        }
    return {
        "opportunity_id": deal_id,
        "as_of": as_of,
        "is_demo": rows[0]["is_demo"] if rows else None,
        "state": fields,
        "profile": profile,
        "unavailable": [k for k in fields if k not in sources],
        "supporting_event_ids": sources,
        "events": rows,
    }


@app.get("/opportunities/{deal_id}/comparison")
def comparison(
    deal_id: str, as_of: AwareDatetime, page: int = 1, size: int | None = None
):
    if not 1 <= page <= 100000 or (size is not None and not 1 <= size <= 100):
        raise HTTPException(422, "Invalid comparison page")

    with engine.connect() as conn:
        return compare(conn, deal_id, as_of, page, size)


@app.post("/opportunities/{deal_id}/analyst")
def analyst(deal_id: str, question: Question):
    view = timeline(deal_id, question.as_of)
    cohort = (
        comparison(deal_id, question.as_of, size=5)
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
    filters, tool, mode, q = interpret(request)
    with engine.connect() as conn:
        return respond(conn, filters, tool, mode, q)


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


@app.post("/actions")
def action_list(filters: Queue):
    with engine.connect() as conn:
        return queue(conn, filters)


@app.post("/opportunities/{deal_id}/reviews")
def add_review(deal_id: str, review: Review):
    with engine.begin() as conn:
        return {"id": append(conn, deal_id, review)}


@app.get("/opportunities/{deal_id}/reviews")
def review_history(deal_id: str, as_of: AwareDatetime):
    with engine.connect() as conn:
        return [
            dict(row)
            for row in conn.execute(
                sa.select(reviews)
                .where(
                    reviews.c.opportunity_id == deal_id, reviews.c.created_at <= as_of
                )
                .order_by(reviews.c.id.desc())
            ).mappings()
        ]


@app.get("/opportunities/{deal_id}/dossier.pdf", response_class=Response)
def investigation(deal_id: str, as_of: AwareDatetime):
    from .dossier import dossier

    view = timeline(deal_id, as_of)
    with engine.connect() as conn:
        batch = (
            conn.scalar(
                sa.select(events.c.batch_id).where(
                    events.c.id == view["events"][0]["id"]
                )
            )
            if view["events"]
            else None
        )
        peers = compare(conn, deal_id, as_of, size=3)
    model = (
        prediction(deal_id, as_of) if batch else {"unavailable": "No visible evidence."}
    )
    return Response(
        dossier(view, batch, peers, model),
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="DealTrace-investigation.pdf"'
        },
    )


@app.get("/provider")
def provider():
    return provider_info()


@app.post("/provider/verify")
def verify_provider():
    return provider_info(True)


@app.get("/forecast.pdf", response_class=Response)
def forecast_pdf(batch: str, as_of: AwareDatetime):
    from .dossier import outlook

    report = forecast_months(batch, as_of)
    if "unavailable" in report:
        raise HTTPException(422, report["unavailable"])
    return Response(
        outlook(report, as_of),
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="DealTrace-forecast.pdf"'
        },
    )


@app.post("/opportunities/export.csv", response_class=Response)
def opportunities_csv(filters: Filters):
    from .metrics import export_records

    with engine.connect() as conn:
        return Response(
            export_records(conn, filters),
            media_type="text/csv",
            headers={
                "Content-Disposition": 'attachment; filename="DealTrace-records.csv"'
            },
        )


@app.get("/models.pdf", response_class=Response)
def evaluation_pdf():
    from .dossier import evaluation

    saved = models()
    if not saved:
        raise HTTPException(404, "No saved evaluations.")
    return Response(
        evaluation(saved),
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="DealTrace-evaluation.pdf"'
        },
    )
