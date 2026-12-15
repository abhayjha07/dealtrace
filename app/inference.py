"""Only the synthetic replay model has a documented feature observation time."""

import hashlib
import json
from datetime import UTC, timedelta
from functools import lru_cache
from pathlib import Path

import sqlalchemy as sa

from .db import events, profiles
from .history import INDIA

ROOT = Path("local")


@lru_cache(maxsize=2)
def load(version, sha):
    import joblib

    path = ROOT / f"India-{version}.joblib"
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError("Checksum mismatch")
    return joblib.load(path)


def forecast(conn, key, cutoff):
    p = conn.execute(sa.select(profiles).where(profiles.c.id == key)).mappings().first()
    if not p:
        return {"unavailable": "Only generated India deals support day-14 replay."}
    e = events.c
    history = (
        conn.execute(
            sa.select(events)
            .where(
                e.opportunity_id == key,
                e.batch_id == INDIA,
                e.occurred_at <= cutoff,
                e.recorded_at <= cutoff,
            )
            .order_by(e.occurred_at, e.recorded_at, e.id)
        )
        .mappings()
        .all()
    )
    if not history or history[0]["recorded_at"] + timedelta(days=14) > cutoff:
        return {"unavailable": "14 recorded days of history required."}
    if (history[0]["recorded_at"] + timedelta(days=14)).astimezone(UTC).year < 2026:
        return {
            "unavailable": "Day 14 precedes the model’s January 2026 eligibility window."
        }
    if not (ROOT / "India.json").exists():
        return {"unavailable": "Train the local India model first."}
    import pandas as pd

    from .training import calibrate, features

    result = features(p, history)
    if not result:
        return {"unavailable": "No open day-14 observation."}
    values, refs, at = result
    try:
        report = json.loads((ROOT / "India.json").read_text())
        if report["data"] != INDIA:
            return {"unavailable": "Model and dataset fingerprints differ."}
        model, coef, base = load(report["version"], report["sha"])
    except (ValueError, OSError, TypeError, KeyError):
        return {"unavailable": "Model artifact missing or checksum failed."}
    # Exact telescoping changes from modal training values in schema order.
    path = [base]
    for k, v in values.items():
        path.append({**path[-1], k: v})
    frame = pd.DataFrame(path)[report["features"]]
    # For a linear classifier this is the exact additive log-odds difference
    # from replacing one one-hot feature block, including the calibration slope.
    logits = model.decision_function(frame) * coef[0] + coef[1]
    probs = calibrate(model.predict_proba(frame)[:, 1], coef)
    return {
        "at": at,
        "model": report["model"],
        "version": report["version"],
        "probability": float(probs[-1]),
        "baseline": float(probs[0]),
        "factors": [
            {
                "key": k,
                "value": v,
                "source": refs[k],
                "log_odds": float(logits[i + 1] - logits[i]),
                "delta": float(probs[i + 1] - probs[i]),
            }
            for i, (k, v) in enumerate(values.items())
        ],
    }
