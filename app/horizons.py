"""Development-only horizon study. No access to the 2026 evaluation population."""

import json
from collections import defaultdict
from datetime import timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import sqlalchemy as sa
from sklearn.base import clone
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder

from .db import engine
from .history import INDIA
from .training import FIELDS, MODELS, SEED, calibrate, metrics


def snapshot(p, events, days):
    at = events[0]["recorded_at"] + timedelta(days=days)
    visible = [e for e in events if max(e["occurred_at"], e["recorded_at"]) <= at]
    if any(e["kind"] in ("lost", "won") for e in visible):
        return None
    price = next(
        e["amount_inr"] for e in reversed(visible) if e["amount_inr"] is not None
    )
    elapsed = [(at - e["occurred_at"]).total_seconds() / 86400 for e in visible]
    gaps = -np.diff(elapsed)
    stage = next(i for i in reversed(range(len(visible))) if visible[i]["stage"])
    early = sum(v > days / 2 for v in elapsed)
    return {
        **{k: p[k] or "Unknown" for k in FIELDS},
        "value_band": int(np.log2(float(price))),
        "contacts": len(visible),
        "recency": int(elapsed[-1] // 4),
        "stage": visible[stage]["stage"],
        "stage_week": int(elapsed[stage] // 7),
        "momentum": len(visible) - 2 * early,
        "diversity": len({e["detail"] for e in visible}),
        "gap": int(np.mean(gaps) // 3) if len(gaps) else -1,
        "idle": int(elapsed[-1] // 2),
        "late": sum(
            e["recorded_at"] - e["occurred_at"] >= timedelta(days=1) for e in visible
        ),
        "revisions": sum("Proposal revision" in e["detail"] for e in visible),
        "rep": p["rep"],
        "missing": sum(p[k] is None for k in FIELDS),
    }


def study(profiles, hist, days):
    counts = defaultdict(int)
    rows = []
    for p in profiles:
        events = hist[p["id"]]
        if not events:
            continue
        at = events[0]["recorded_at"] + timedelta(days=days)
        if at.year >= 2026:
            continue
        features = snapshot(p, events, days)
        if features is None:
            counts["already_closed"] += 1
            continue
        counts["open"] += 1
        final = events[-1]
        if final["kind"] not in ("won", "lost") or final["recorded_at"].year != at.year:
            counts["unresolved_at_year_end"] += 1
            continue
        if final["occurred_at"] <= at:
            counts["late_closure_excluded"] += 1
            continue
        rows.append(dict(features, year=at.year, y=int(final["kind"] == "won")))
    df = pd.DataFrame(rows)
    train, val, test = [df.year == y for y in (2023, 2024, 2025)]
    y = df.y
    x = df.drop(columns=["year", "y"])
    results = {}
    for key, model in [
        ("Prior", MODELS["Prior"]),
        ("Original features", MODELS["Logistic"]),
        ("Extended", MODELS["Logistic"]),
        (
            "Balanced",
            LogisticRegression(alpha=6.667, class_weight="balanced", max_iter=500),
        ),
        ("Boost", MODELS["Boost"]),
    ]:
        a = x.iloc[:, :11] if key == "Original features" else x
        pipe = make_pipeline(
            OneHotEncoder(handle_unknown="ignore", sparse_output=False), clone(model)
        )
        pipe.fit(a[train], y[train])
        v, p = [pipe.predict_proba(a[mask])[:, 1] for mask in [val, test]]
        if key not in ("Prior", "Original features"):
            lr = LogisticRegression().fit(np.log(v / (1 - v)).reshape(-1, 1), y[val])
            v, p = [calibrate(z, [lr.coef_[0, 0], lr.intercept_[0]]) for z in [v, p]]
        threshold = max(
            np.arange(0.25, 0.66, 0.025),
            key=lambda t: balanced_accuracy_score(y[val], v >= t),
        )
        truth = y[test].to_numpy()
        rng = np.random.default_rng(SEED)
        auc = []
        for _ in range(200):
            idx = rng.integers(len(p), size=len(p))
            auc.append(roc_auc_score(truth[idx], p[idx]))
        results[key] = dict(
            metrics(truth, p),
            interval=np.quantile(auc, [0.025, 0.975]).tolist(),
            threshold=threshold,
            adjusted_balanced=balanced_accuracy_score(truth, p >= threshold),
            segments={
                s: float(np.mean((p[mask] - truth[mask]) ** 2))
                for s in sorted(set(x.industry))
                if (mask := (x[test].industry == s).to_numpy()).any()
            },
        )
    return {
        "counts": dict(counts),
        "partitions": [int(i.sum()) for i in (train, val, test)],
        "results": results,
    }


if __name__ == "__main__":
    hist = defaultdict(list)
    with engine.connect() as c:
        c.execute(sa.text("SET LOCAL TIME ZONE 'UTC'"))
        profiles = (
            c.execute(sa.text("select * from opening_profiles order by id"))
            .mappings()
            .all()
        )
        for r in c.execute(
            sa.text(
                """select * from deal_events where batch_id=:b and recorded_at<'2026-01-01' and occurred_at<'2026-01-01' order by opportunity_id,occurred_at,recorded_at,id"""
            ),
            {"b": INDIA},
        ).mappings():
            hist[r["opportunity_id"]].append(r)
    out = {d: study(profiles, hist, d) for d in (7, 14, 30)}
    Path("docs/release/horizons.json").write_text(json.dumps(out, indent=2))
