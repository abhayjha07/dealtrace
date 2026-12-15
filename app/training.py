"""Offline experiments. Frozen partitions, validation ranking, untouched final scores."""

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sqlalchemy as sa
from sklearn import metrics as m
from sklearn.base import clone
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder

from .db import engine
from .history import INDIA

ROOT = Path("local")
SEED = 1742
MODELS = {
    "Prior": DummyClassifier(),
    "Logistic": LogisticRegression(alpha=1 / 0.15, max_iter=500),
    "Forest": RandomForestClassifier(
        n_estimators=90, min_samples_leaf=12, n_jobs=2, random_state=SEED
    ),
    "Boost": GradientBoostingClassifier(
        n_estimators=60, max_depth=2, random_state=SEED
    ),
}
FIELDS = [
    "industry",
    "product",
    "size",
    "channel",
    "region",
    "budget",
    "authority",
    "competition",
]


def features(profile, events):
    # Opening CRM evidence is the anchor. The profile was recorded with that event.
    anchor = next(e for e in events if e["id"] == profile["source_event"])
    cutoff = anchor["recorded_at"] + pd.Timedelta(days=14)
    visible = [e for e in events if max(e["occurred_at"], e["recorded_at"]) <= cutoff]
    if any(e["kind"] in ("won", "lost") for e in visible):
        return None
    price = next(e for e in reversed(visible) if e["amount_inr"] is not None)
    latest = visible[-1]
    values = {k: profile[k] or "Unknown" for k in FIELDS}
    values.update(
        value_band=str(int(np.log2(float(price["amount_inr"])))),
        contacts=str(len(visible)),
        recency=str((cutoff - latest["occurred_at"]).days // 4),
    )
    refs = {k: anchor["id"] for k in FIELDS}
    refs.update(value_band=price["id"], contacts=latest["id"], recency=latest["id"])
    return values, refs, cutoff


def india():
    with engine.connect() as c:
        c.execute(sa.text("SET LOCAL TIME ZONE 'UTC'"))
        profiles = c.execute(sa.text("select * from opening_profiles")).mappings().all()
        rows = c.execute(
            sa.text(
                "select * from deal_events where batch_id=:b order by opportunity_id, occurred_at, recorded_at,id"
            ),
            {"b": INDIA},
        ).mappings()
        events = {}
        for row in rows:
            events.setdefault(row["opportunity_id"], []).append(row)
    data = []
    for profile in sorted(profiles, key=lambda p: p["id"]):
        history = events[profile["id"]]
        close = history[-1]
        if close["kind"] not in ("won", "lost"):
            continue
        result = features(profile, history)
        if result:
            values, _, at = result
            data.append(
                dict(
                    **values,
                    target=int(close["kind"] == "won"),
                    year=at.year,
                    known=close["recorded_at"].year,
                )
            )
    df = pd.DataFrame(data)
    return (
        df.drop(columns=["year", "known", "target"]),
        df.target,
        [(df.known < 2025, (df.year == 2025) & (df.known < 2026), df.year >= 2026)],
        "Unique fictional accounts. Day 14 after opening entry. Fit labels through 2024, validate and calibrate on 2025 snapshots closed by year end, evaluate 2026 closed snapshots.",
    )


def public(name):
    df = pd.read_csv(ROOT / (name.lower() + "_clean.csv"))
    if name == "Maven":
        df = df[df.deal_stage.isin(["Won", "Lost"]) & df.account.notna()].reset_index(
            drop=True
        )
        groups = df.account.map(
            lambda a: int(hashlib.sha256(a.encode()).hexdigest(), 16) % 5
        )
        parts = [
            (
                (df.close_date < "2017-05-01") & (groups < 3),
                (df.engage_date >= "2017-05-01")
                & (df.close_date < "2017-09-01")
                & (groups == 3),
                (df.engage_date >= "2017-09-01") & (groups == 4),
            )
        ]
        return (
            df[["product", "sales_agent", "sector", "regional_office"]].fillna(
                "Unknown"
            ),
            (df.deal_stage == "Won").astype(int),
            parts,
            "Fictional account hash groups 0–2 closed before May 2017, group 3 engaged May–August and closed before September, group 4 engaged September onward. Retrospective attributes lack recording times.",
        )
    x = df[
        [
            "Product",
            "Seller",
            "Authority",
            "Comp_size",
            "Competitors",
            "Purch_dept",
            "Partnership",
            "Budgt_alloc",
            "Forml_tend",
            "Source",
            "Client",
            "Deal_type",
        ]
    ].fillna("Unknown")
    y = (df.Status == "Won").astype(int)
    group = pd.util.hash_pandas_object(x, index=False)
    folds = []
    for repeat in range(3):
        parts = [
            test
            for _, test in StratifiedGroupKFold(
                5, shuffle=True, random_state=SEED + repeat
            ).split(x, y, group)
        ]
        for i, test in enumerate(parts):
            folds.append(
                (
                    np.concatenate([parts[(i + j) % 5] for j in (2, 3, 4)]),
                    parts[(i + 1) % 5],
                    test,
                )
            )
    return (
        x,
        y,
        folds,
        "Retrospective only. Three repeated five-fold grouped runs, three folds fit, one validation, one test. Identical input profiles grouped. No account ID, chronology or independent holdout.",
    )


def metrics(y, p):
    pred = p >= 0.5
    precision, recall, _ = m.precision_recall_curve(y, p)
    bins = []
    for i in range(10):
        mask = np.minimum((p * 10).astype(int), 9) == i
        if mask.any():
            bins.append([float(p[mask].mean()), float(y[mask].mean()), int(mask.sum())])
    return {
        "auc": m.roc_auc_score(y, p),
        "ap": m.average_precision_score(y, p),
        "pr": m.auc(recall, precision),
        "precision": m.precision_score(y, pred, zero_division=0),
        "recall": m.recall_score(y, pred, zero_division=0),
        "f1": m.f1_score(y, pred, zero_division=0),
        "balanced": m.balanced_accuracy_score(y, pred),
        "brier": m.brier_score_loss(y, p),
        "loss": m.log_loss(y, p),
        "ece": sum(abs(a - b) * n for a, b, n in bins) / len(y),
        "matrix": m.confusion_matrix(y, pred).tolist(),
        "bins": bins,
    }


def calibrate(p, coef):
    return 1 / (
        1
        + np.exp(
            -(
                coef[0] * np.log(np.clip(p, 1e-8, 1 - 1e-8) / np.clip(1 - p, 1e-8, 1))
                + coef[1]
            )
        )
    )


def train(name):
    x, y, folds, note = india() if name == "India" else public(name)
    results = {k: [] for k in [*MODELS, "Selected"]}
    history = []
    scores = []
    errors = []
    importance = {}
    for train, val, test in folds:
        candidates = {}
        for key, model in MODELS.items():
            pipe = make_pipeline(
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                clone(model),
            )
            pipe.fit(x.loc[train], y.loc[train])
            v = pipe.predict_proba(x.loc[val])[:, 1]
            candidates[key] = (m.log_loss(y.loc[val], v), pipe, v)
        best = min(candidates, key=lambda k: candidates[k][0])
        _, model, v = candidates[best]
        coef = [1.0, 0.0]
        if name == "India":
            lr = LogisticRegression().fit(
                np.log(np.clip(v, 1e-8, 1) / np.clip(1 - v, 1e-8, 1)).reshape(-1, 1),
                y.loc[val],
            )
            coef = [float(lr.coef_[0, 0]), float(lr.intercept_[0])]
        xt = x.loc[test]
        yt = y.loc[test].to_numpy()
        for k, (_, pipe, _) in candidates.items():
            results[k].append(pipe.predict_proba(xt)[:, 1])
        p = calibrate(results[best][-1], coef)
        results["Selected"].append(p)
        history.append(
            {
                "train": len(x.loc[train]),
                "validation": len(x.loc[val]),
                "test": len(yt),
                "winner": best,
                "validation_loss": {k: v[0] for k, v in candidates.items()},
            }
        )
        scores.append(xt.assign(actual=yt, prob=p))
        for j in np.argsort(-abs(yt - p))[:3]:
            errors.append(
                {"row": int(xt.index[j]), "observed": int(yt[j]), "score": float(p[j])}
            )
        rng = np.random.default_rng(SEED)
        for key in x:
            perm = xt.assign(**{key: rng.permutation(xt[key])})
            diff = m.log_loss(
                yt, calibrate(model.predict_proba(perm)[:, 1], coef)
            ) - m.log_loss(yt, p)
            importance[key] = importance.get(key, 0) + diff / len(folds)
    pool = pd.concat(scores)
    actual = pool.actual.to_numpy()
    output = {k: metrics(actual, np.concatenate(v)) for k, v in results.items()}
    interval = None
    if name == "India":
        rng = np.random.default_rng(SEED)
        samples = []
        for _ in range(500):
            ids = rng.integers(0, len(actual), len(actual))
            samples.append(m.roc_auc_score(actual[ids], pool.prob.to_numpy()[ids]))
        interval = np.quantile(samples, [0.025, 0.975]).tolist()
    provenance = json.loads((ROOT / "sources.json").read_text())[name]
    feature_hash = hashlib.sha256(
        pd.util.hash_pandas_object(x.assign(target=y), index=True).values.tobytes()
    ).hexdigest()
    version = hashlib.sha256(
        Path(__file__).read_bytes() + provenance["sha"].encode() + feature_hash.encode()
    ).hexdigest()[:12]
    path = ROOT / (name + "-" + version + ".joblib")
    joblib.dump((model, coef, x.loc[train].mode().iloc[0].to_dict()), path)
    segment = {"India": "industry", "Maven": "product", "Salvirt": "Product"}[name]
    segments = {
        k: {"n": len(g), "brier": float(((g.actual - g.prob) ** 2).mean())}
        for k, g in pool.groupby(segment)
    }
    return {
        "auc_interval": interval,
        "feature_hash": feature_hash,
        "configuration": {k: v.get_params() for k, v in MODELS.items()},
        "threshold": 0.5,
        "name": name,
        "version": version,
        "sha": hashlib.sha256(path.read_bytes()).hexdigest(),
        "data": provenance["sha"],
        "rows": provenance["rows"],
        "eligible": len(x),
        "seed": SEED,
        "method": note,
        "features": list(x),
        "splits": history,
        "metrics": output,
        "segments": segments,
        "errors": errors[:3],
        "importance": importance,
        "trained": datetime.now(UTC).isoformat(),
        "model": best if len(folds) == 1 else "Fold-specific",
        "prevalence": float(actual.mean()),
        "coverage": len(pool) / (3 if name == "Salvirt" else 1) / provenance["rows"],
    }


if __name__ == "__main__":
    for name in ("India", "Maven", "Salvirt"):
        report = train(name)
        print(name, report["model"], report["metrics"]["Selected"]["auc"], flush=True)
        data = json.dumps(report, indent=2)
        (ROOT / (name + "-" + report["version"] + ".json")).write_text(data)
        (ROOT / (name + ".json")).write_text(data)
