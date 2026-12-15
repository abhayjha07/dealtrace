import csv
import hashlib
import io
import re
from decimal import Decimal
from typing import Literal

import sqlalchemy as sa
from fastapi import HTTPException
from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    ValidationError,
    field_validator,
)

from .db import batches, deals, events


class Row(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, str_min_length=1)
    id: str
    is_demo: bool = False
    amount_inr: Decimal | None = None

    @field_validator("amount_inr", mode="before")
    @classmethod
    def money(cls, value):
        if value is not None and not re.fullmatch(
            r"[0-9]{1,14}(?:\.[0-9]{1,2})?", value
        ):
            raise ValueError("expected nonnegative INR with up to two decimal places")
        return value

    @field_validator("id")
    @classmethod
    def identifier(cls, value):
        if not re.fullmatch(r"[A-Za-z0-9_.-]+", value) or value in (".", ".."):
            raise ValueError("invalid ID")
        return value


class Deal(Row):
    name: str
    stage: str
    outcome: Literal["open", "won", "lost"]
    amount_inr: Decimal


class Event(Row):
    opportunity_id: str
    occurred_at: AwareDatetime
    recorded_at: AwareDatetime
    kind: Literal["activity", "stage", "won", "lost"]
    detail: str
    stage: str | None = None
    name: str | None = None

    @field_validator("occurred_at", "recorded_at", mode="before")
    @classmethod
    def timestamp(cls, value):
        if not re.fullmatch(
            r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)", value
        ):
            raise ValueError("expected ISO timestamp with zone")
        return value


def fail(file, row, message):
    raise HTTPException(422, {"file": file, "row": row, "message": message})


def parse(data, file, model):
    try:
        content = data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        fail(file, data[: exc.start].count(b"\n") + 1, "invalid UTF-8")
    reader = csv.reader(io.StringIO(content, newline=""), strict=True)
    rows = {}
    line = 1
    try:
        header = next(reader, [])
        required = {k for k, v in model.model_fields.items() if v.is_required()}
        if (
            len(set(header)) != len(header)
            or not required.issubset(header)
            or set(header) - model.model_fields.keys()
        ):
            fail(file, 1, f"check unique column names, required: {sorted(required)}")
        while True:
            line = reader.line_num + 1
            values = next(reader, None)
            if values is None:
                break
            if len(values) != len(header) or any("\x00" in v for v in values):
                fail(file, line, "wrong column count or NUL character")
            raw = {k: v.strip() for k, v in zip(header, values) if v.strip()}
            try:
                row = model.model_validate(raw)
            except ValidationError as exc:
                error = exc.errors()[0]
                fail(file, line, f"{error['loc'][0]}: {error['msg']}")
            if row.id in rows:
                fail(file, line, f"duplicate ID {row.id}")
            rows[row.id] = (line, row)
    except csv.Error as exc:
        fail(file, line, str(exc))
    return rows


def import_batch(conn, opportunities, history):
    first, second = "opportunities.csv", "events.csv"
    current = parse(opportunities, first, Deal)
    if not current:
        fail(first, 2, "expected at least one opportunity")
    activity = parse(history, second, Event) if history is not None else {}
    demo = next(iter(current.values()))[1].is_demo
    for line, deal in current.values():
        if deal.is_demo != demo:
            fail(first, line, "cannot mix demo and live records")
    closed = set()
    for line, event in activity.values():
        key = event.opportunity_id
        if key not in current:
            fail(second, line, "unknown opportunity_id")
        if event.is_demo != demo:
            fail(second, line, "is_demo must match opportunity")
        if event.recorded_at < event.occurred_at:
            fail(second, line, "recorded_at precedes occurred_at")
        if event.kind == "stage" and not event.stage:
            fail(second, line, "stage required")
        if (
            event.stage
            and event.kind not in ("won", "lost")
            and re.search(r"\b(?:won|lost)\b", event.stage, re.IGNORECASE)
        ):
            fail(second, line, "terminal stage requires a closing event")
        if event.kind in ("won", "lost"):
            if key in closed or event.kind != current[key][1].outcome:
                fail(second, line, "duplicate or inconsistent closing event")
            closed.add(key)

    digest = hashlib.sha256(
        len(opportunities).to_bytes(8, "big") + opportunities + (history or b"")
    ).hexdigest()
    result = {
        "batch_id": digest,
        "opportunities": len(current),
        "events": len(activity),
        "is_demo": demo,
    }
    # Serialize import writers through commit, including the idempotency check.
    conn.execute(sa.text("LOCK TABLE import_batches IN SHARE ROW EXCLUSIVE MODE"))
    if conn.scalar(sa.select(batches.c.id).where(batches.c.id == digest)):
        return dict(result, duplicate=True)
    groups = [(deals, current, first), (events, activity, second)]
    for table, rows, file in groups:
        conflict = conn.scalar(
            sa.select(table.c.id)
            .where(
                table.c.id
                == sa.any_(sa.bindparam("ids", list(rows), type_=sa.ARRAY(sa.Text)))
            )
            .limit(1)
        )
        if conflict:
            fail(file, rows[conflict][0], f"existing ID {conflict}")
    conn.execute(batches.insert().values(id=digest, is_demo=demo))
    for table, rows, _ in groups:
        if rows:
            conn.execute(
                table.insert(),
                [dict(r.model_dump(), batch_id=digest) for _, r in rows.values()],
            )
    return dict(result, duplicate=False)
