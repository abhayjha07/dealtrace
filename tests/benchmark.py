import json
import os
import statistics
import time
from pathlib import Path

import httpx
import sqlalchemy as sa

from app.history import INDIA
from app.main import engine
from app.metrics import Filters, statement

output = Path("local/benchmarks")
output.mkdir(parents=True, exist_ok=True)

at = "2026-12-15T00:00:00Z"
c = httpx.Client(base_url=os.getenv("API_URL", "http://127.0.0.1:8765"), timeout=30)
out = {}
for name, url, body in [
    ("search", "/opportunities?batch=" + INDIA + "&q=Avani", None),
    ("rewind", "/opportunities/D101/timeline?as_of=2026-01-10T00:00:00Z", None),
    ("prediction", "/opportunities/IN00003/prediction?as_of=" + at, None),
    ("analytics", "/metrics", {"as_of": at}),
    ("historical list", "/opportunities?batch=" + INDIA + "&as_of=" + at, None),
    ("comparison", "/opportunities/IN00003/comparison?as_of=" + at, None),
    ("filtered records", "/metrics?records=true", {"q": "Avani", "as_of": at}),
]:
    times = []
    for i in range(11):
        start = time.perf_counter()
        r = c.post(url, json=body) if body else c.get(url)
        r.raise_for_status()
        times.append(round((time.perf_counter() - start) * 1000, 2))
    if name == "prediction":
        p = r.json()
        assert (
            abs(
                p["baseline"] + sum(e["delta"] for e in p["factors"]) - p["probability"]
            )
            < 1e-8
        )
    out[name] = {
        "first": times[0],
        "median": statistics.median(times[1:]),
        "max_warm": max(times[1:]),
    }
    print(name, out[name], flush=True)
with engine.connect() as conn:
    sql, params = statement(Filters(as_of=at))
    rows = (
        conn.execute(sa.text("EXPLAIN (ANALYZE, BUFFERS) " + sql), params)
        .scalars()
        .all()
    )
    (output / "plan.txt").write_text("\n".join(rows))
    print(rows[-1])
(output / "latency.json").write_text(json.dumps(out, indent=2))
