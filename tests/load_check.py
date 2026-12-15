"""Run against loopback only. No request bodies or CRM records written."""

import json
import os
import statistics
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx

from app.history import INDIA

at = "2026-12-15T00:00:00Z"
routes = {
    "search": ("/opportunities?batch=" + INDIA + "&q=Avani", None),
    "timeline": ("/opportunities/D101/timeline?as_of=2026-01-10T00:00:00Z", None),
    "inference": ("/opportunities/IN00003/prediction?as_of=" + at, None),
    "analytics": ("/metrics", {"as_of": at}),
    "historical": ("/opportunities?batch=" + INDIA + "&as_of=" + at, None),
    "peers": ("/opportunities/IN00003/comparison?as_of=" + at, None),
    "filtered": ("/metrics?records=true", {"as_of": at, "q": "Avani"}),
}


def request(key):
    url, body = routes[key]
    start = time.perf_counter()
    res = client.post(url, json=body) if body else client.get(url)
    res.raise_for_status()
    return (time.perf_counter() - start) * 1000, len(res.content)


def summary(samples):
    values = [r[0] for r in samples]
    return {
        "median": round(statistics.median(values), 2),
        "p95": round(statistics.quantiles(values, n=100, method="inclusive")[94], 2),
        "bytes": samples[0][1],
    }


if __name__ == "__main__":
    result = {}
    with httpx.Client(
        base_url=os.getenv("API_URL", "http://127.0.0.1:8765"), timeout=40
    ) as client:
        original = list(routes)
        routes["peers_page"] = (routes["peers"][0] + "&size=25", None)
        routes["forecast"] = ("/forecast?batch=" + INDIA + "&as_of=" + at, None)
        routes["queue"] = ("/actions", {"as_of": at})
        for name in routes:
            request(name)
            result[name] = summary([request(name) for _ in range(30)])
        with ThreadPoolExecutor(4) as workers:
            result["four_workers"] = summary(list(workers.map(request, original * 8)))
            result["four_workers"].pop("bytes")
    Path(sys.argv[1]).write_text(json.dumps(result, indent=2))
    print(result)
