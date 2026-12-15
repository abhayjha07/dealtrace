"""Pinned public snapshots and independent, deterministic fictional CRM."""

import csv
import hashlib
import io
import json
import random
import subprocess
import zipfile
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pandas as pd

from .db import engine, profiles
from .imports import import_batch

ROOT = Path("local")
SEED = 1742
FILES = {
    "maven.zip": (
        "https://maven-datasets.s3.amazonaws.com/CRM+Sales+Opportunities/CRM+Sales+Opportunities.zip",
        "f7d1a04f2651dd8c0a2d01d2e9c161438983dde01db47c3d8ba6e774012d01a1",
    ),
    "salvirt.csv": (
        "https://huggingface.co/datasets/markobo/B2B_Sales_data/resolve/c3bae20f010d8ec74f6e9f85ef19368811dd15d3/Salvirt_B2B_ML_dataset_HF.csv",
        "8dee635b95bdcb00896b654efe62fc20177090081c81ef5224e8641ba31c3061",
    ),
}


def quality(frame):
    return {
        "rows": len(frame),
        "duplicates": int(frame.duplicated().sum()),
        "missing": frame.isna().sum().to_dict(),
        "categories": frame.nunique().to_dict(),
    }


def acquire():
    for name, (url, sha) in FILES.items():
        path = ROOT / name
        if not path.exists():
            subprocess.run(["curl", "-fsSL", url, "-o", str(path)], check=True)
        if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            raise ValueError(f"Unexpected release of {name}")
    z = zipfile.ZipFile(ROOT / "maven.zip")
    x = pd.read_csv(z.open("sales_pipeline.csv"))
    x["product"] = x["product"].replace({"GTXPro": "GTX Pro"})
    for table, key in [
        ("products", "product"),
        ("sales_teams", "sales_agent"),
        ("accounts", "account"),
    ]:
        lookup = pd.read_csv(z.open(table + ".csv"))
        if not x[key].dropna().isin(lookup[key]).all():
            raise ValueError("Invalid reference " + key)
        x = x.merge(lookup, on=key, how="left", validate="m:1")
    for d in ["engage_date", "close_date"]:
        x[d] = pd.to_datetime(x[d], format="%Y-%m-%d")
    if x.opportunity_id.duplicated().any() or (x.close_date < x.engage_date).any():
        raise ValueError("Invalid opportunity history")
    x.to_csv(ROOT / "maven_clean.csv", index=False)
    y = pd.read_csv(ROOT / "salvirt.csv", sep=";").replace("Unknown", pd.NA)
    if len(y.columns) != 23 or set(y.Status) != {"Won", "Lost"}:
        raise ValueError("Unexpected Salvirt schema")
    y.to_csv(ROOT / "salvirt_clean.csv", index=False)
    return {
        "Maven": dict(
            quality(x), license="Public Domain · fictional", sha=FILES["maven.zip"][1]
        ),
        "Salvirt": dict(
            quality(y), license="CC BY 4.0 · retrospective", sha=FILES["salvirt.csv"][1]
        ),
    }


def generate(n=10000):
    rng = random.Random(SEED)
    pick = rng.choice
    start = datetime(2023, 1, 1, 5, tzinfo=UTC)
    end = datetime(2026, 12, 1, tzinfo=UTC)
    op, ev = io.StringIO(), io.StringIO()
    deals, events = csv.writer(op), csv.writer(ev)
    deals.writerow(["id", "name", "amount_inr", "stage", "outcome", "is_demo"])
    events.writerow(
        [
            "id",
            "opportunity_id",
            "occurred_at",
            "recorded_at",
            "kind",
            "detail",
            "name",
            "amount_inr",
            "stage",
            "is_demo",
        ]
    )
    rows = []
    for i in range(n):
        key = f"IN{i + 1:05}"
        opened = start + timedelta(
            days=rng.randrange((end - start).days), hours=rng.randrange(8)
        )
        if opened.month in (3, 9) and rng.random() < 0.38:
            opened += timedelta(days=8)
        team = rng.randrange(4)
        industry = pick(
            [
                "Logistics",
                "Healthcare",
                "Manufacturing",
                "Technology",
                "Retail",
                "Energy",
            ]
        )
        name = (
            pick(
                [
                    "Avani",
                    "Kaveri",
                    "Nila",
                    "Aroha",
                    "Vistaar",
                    "Navya",
                    "Mandar",
                    "Satara",
                    "Mira",
                    "Kanak",
                    "Aarav",
                    "Raahi",
                ]
            )
            + " "
            + pick(
                ["Bridge", "Nexus", "Peak", "Grid", "Harbour", "Grove", "Arc", "Orbit"]
            )
            + " "
            + industry
            + " "
            + str(i + 1)
        )
        size = pick(["SMB", "Growth", "Enterprise"])
        amount = (
            int(
                rng.lognormvariate(13.7, 0.72)
                * {"SMB": 0.45, "Growth": 1, "Enterprise": 3}[size]
                // 1000
            )
            * 1000
        )
        product = pick(["Atlas ERP", "Relay CRM", "Pulse BI", "Orbit Cloud"])
        channel = pick(["Partner", "Outbound", "Inbound", "Events", "Referral"])
        budget, authority, competition = [
            pick(["Yes", "No", "Yes", None]) for _ in range(3)
        ]
        rep = [
            "Aditi",
            "Kabir",
            "Neha",
            "Ishaan",
            "Mira",
            "Tejas",
            "Kavya",
            "Rohan",
            "Anand",
            "Leela",
            "Zoya",
            "Dev",
        ][team * 3 + rng.randrange(3)]
        region = ["North", "South", "West", "East"][team]
        rows.append(
            {
                "id": key,
                "industry": industry,
                "product": product,
                "team": region + " field",
                "region": region,
                "rep": rep,
                "channel": channel,
                "size": size,
                "budget": budget,
                "authority": authority,
                "competition": competition,
                "source_event": key + "-0",
            }
        )
        fit = (
            rng.gauss(0, 1.1)
            + 0.62 * (budget == "Yes")
            + 0.5 * (authority == "Yes")
            - 0.45 * (competition == "Yes")
            + 0.4 * (channel == "Referral")
            - 0.5
        )
        stage = "Discovery"
        outcome = "open"
        when = opened
        steps = rng.randint(4, 10)
        for j in range(steps + 1):
            if j:
                when += timedelta(
                    days=rng.randint(2, 16)
                    + (6 if size == "Enterprise" else 0)
                    + (5 if fit < -0.8 else 0)
                )
            logged = when + timedelta(
                hours=rng.randint(1, 9),
                days=rng.randint(2, 8) if j and rng.random() < 0.16 else 0,
            )
            if logged > end:
                break
            kind = "activity"
            new_stage = None
            price = None
            if not j:
                text = f"Discovery meeting · {product} · {channel}. Budget {budget or 'unknown'}, authority {authority or 'unknown'}, competition {competition or 'unknown'}."
                price = amount
                new_stage = stage
            elif j == steps:
                outcome = "won" if fit + rng.gauss(0, 1.8) > 0.25 else "lost"
                kind = outcome
                stage = new_stage = "Closed " + outcome
                text = (
                    pick(["Signed agreement", "Purchase order received"])
                    if outcome == "won"
                    else pick(
                        [
                            "Budget deferred",
                            "Renewed with competitor",
                            "No response · abandoned",
                            "Integration objection unresolved",
                        ]
                    )
                )
            elif j in (2, 4, 6) and rng.random() < 0.78:
                stage = new_stage = {2: "Qualified", 4: "Proposal", 6: "Negotiation"}[j]
                text = {
                    "Qualified": "Requirements confirmed",
                    "Proposal": "Proposal sent by email",
                    "Negotiation": "Commercial review meeting",
                }[stage]
                kind = "stage"
            else:
                text = pick(
                    [
                        "Email follow-up",
                        "Awaiting security approval",
                        "Meeting with procurement",
                        "Delayed response",
                        "Competitor evaluation",
                        "Budget uncertainty",
                        "Customer objection on migration",
                        "Discount request",
                        "Follow-up call",
                        "Negotiation on payment terms",
                    ]
                )
                if j > 4 and rng.random() < 0.28:
                    text = "Proposal revision after scope review"
                    amount = price = round(amount * rng.uniform(0.87, 1.12))
            events.writerow(
                [
                    f"{key}-{j}",
                    key,
                    when.isoformat(),
                    logged.isoformat(),
                    kind,
                    text,
                    name if not j else "",
                    price,
                    new_stage,
                    True,
                ]
            )
        deals.writerow([key, name, amount, stage, outcome, True])
    return op.getvalue().encode(), ev.getvalue().encode(), rows


if __name__ == "__main__":
    ROOT.mkdir(exist_ok=True)
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--fictional-only",
        action="store_true",
        help="Skip external benchmark downloads",
    )
    args = parser.parse_args()
    manifest = ROOT / "sources.json"
    report = (
        (json.loads(manifest.read_text()) if manifest.exists() else {})
        if args.fictional_only
        else acquire()
    )
    op, ev, rows = generate()
    with engine.begin() as conn:
        result = import_batch(conn, op, ev)
        if not result["duplicate"]:
            conn.execute(profiles.insert(), rows)
    report["India"] = dict(
        quality(pd.DataFrame(rows)),
        license="Generated · seed 1742",
        sha=result["batch_id"],
        events=result["events"],
    )
    (ROOT / "sources.json").write_text(json.dumps(report, indent=2))
    print(result)
