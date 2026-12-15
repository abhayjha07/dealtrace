"""Rolling, recognition-month forecasts for the fixed fictional environment."""

from collections import defaultdict
from datetime import UTC, datetime
from math import sqrt
from statistics import mean

import sqlalchemy as sa

from .history import INDIA


def month(index):
    return f"{index // 12:04}-{index % 12 + 1:02}"


def score(actual, estimates):
    errors = [abs(a - b) for a, b in zip(actual, estimates, strict=True)]
    if not errors:
        return None
    return {
        "mae": mean(errors),
        "rmse": sqrt(mean(e * e for e in errors)),
        "wape": sum(errors) / sum(actual) if sum(actual) else None,
    }


def replay(records, first, target):
    changes = defaultdict(list)
    for row in records:
        when = max(row["occurred_at"], row["recorded_at"]).astimezone(UTC)
        changes[when.year * 12 + when.month - 1].append(row)
    prices = {}
    closed = set()
    history = []
    errors = []
    for k in range(first, target + 1):
        opening = sum(price for _, price in prices.values())
        row = {"month": month(k), "pipeline": opening, "open_count": len(prices)}
        if len(history) >= 12:
            sample = history[-6:]
            exposure = sum(r["pipeline"] for r in sample)
            weight = sum(r["from_open"] for r in sample) / exposure if exposure else 0
            moving = mean(r["actual"] for r in history[-3:])
            seasonal = history[-12]["actual"]
            weighted = opening * weight
            center = (weighted + moving) / 2
            row.update(
                weight=weight,
                naive=history[-1]["actual"],
                moving=moving,
                seasonal=seasonal,
                weighted=weighted,
                expected=center,
            )
            if len(errors) >= 6:
                residuals = sorted(errors[-18:])
                row.update(
                    low=max(0, center + residuals[int(0.1 * len(residuals))]),
                    high=max(0, center + residuals[int(0.9 * len(residuals))]),
                )
        if k == target:
            break
        actual = 0
        from_open = 0
        source = []
        prior = set(prices)
        for r in changes[k]:
            key = r["opportunity_id"]
            if key in closed:
                continue
            if r["amount_inr"] is not None and (
                key not in prices or prices[key][0] <= r["occurred_at"]
            ):
                prices[key] = (r["occurred_at"], float(r["amount_inr"]))
            if r["kind"] in ("lost", "won"):
                closed.add(key)
                price = prices.pop(key, (None, 0))[1]
                if r["kind"] == "won":
                    actual += price
                    if key in prior:
                        from_open += price
                    source.append(r["id"])
        if "expected" in row:
            errors.append(actual - row["expected"])
        history.append(dict(row, actual=actual, from_open=from_open, sources=source))
    tested = [r for r in history if "expected" in r]
    metrics = {
        key: score([r["actual"] for r in tested], [r[key] for r in tested])
        for key in ("naive", "moving", "seasonal", "weighted", "expected")
    }
    return {
        "forecast": row,
        "history": history,
        "metrics": metrics,
        "evaluated": len(tested),
    }


def forecast(conn, as_of, batch):
    if batch != INDIA:
        return {
            "unavailable": "Forecasting requires the generated India history. Other sources lack verified coverage."
        }
    at = as_of.astimezone(UTC)
    boundary = min(
        datetime(at.year, at.month, 1, tzinfo=UTC), datetime(2026, 12, 1, tzinfo=UTC)
    )
    target = boundary.year * 12 + boundary.month - 1
    first = 2023 * 12
    if target < first + 12:
        return {"unavailable": "Twelve completed observation months required."}
    rows = (
        conn.execute(
            sa.text("""select id,opportunity_id,recorded_at,occurred_at,kind,amount_inr from deal_events
        where batch_id=:batch and occurred_at<:end and recorded_at<:end and
        (amount_inr is not null or kind in ('won','lost')) order by recorded_at,occurred_at,id"""),
            {"batch": batch, "end": boundary},
        )
        .mappings()
        .all()
    )
    if not rows:
        return {"unavailable": "No generated history loaded."}
    return replay(rows, first, target)
