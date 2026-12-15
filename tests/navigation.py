"""Chromium development-server navigation timings with forced GC at checkpoints."""

import json
import os
import statistics
from pathlib import Path
from time import perf_counter

from playwright.sync_api import sync_playwright

BASE = os.getenv("APP_URL", "http://localhost:5173")

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 970})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    session = page.context.new_cdp_session(page)
    results = {}
    start = perf_counter()
    page.goto(BASE)
    page.get_by_text("Explore independently", exact=True).click()
    page.locator(".kpi-grid").wait_for()
    results["first_kpi_ms"] = round((perf_counter() - start) * 1000, 1)
    page.locator("canvas").first.wait_for()
    results["first_canvas_ms"] = round((perf_counter() - start) * 1000, 1)
    times = {"overview_ms": [], "investigation_ms": []}
    for i in range(35):
        start = perf_counter()
        page.get_by_label("Guided walkthroughs and help").click()
        page.get_by_text("1 · Rewind D101 (Lotus Logistics)").click()
        page.locator(".event-card").first.wait_for()
        if i >= 5:
            times["investigation_ms"].append((perf_counter() - start) * 1000)
        start = perf_counter()
        page.locator("nav").get_by_title("Overview", exact=True).click()
        page.get_by_label("Dataset").select_option(label="India · Generated")
        page.get_by_text("10,000 matching records", exact=False).first.wait_for()
        page.locator("canvas").first.wait_for()
        if i >= 5:
            times["overview_ms"].append((perf_counter() - start) * 1000)
        if i in [4, 14, 24, 34]:
            page.wait_for_timeout(450)
            session.send("HeapProfiler.collectGarbage")
            results[f"heap_after_{i + 1}"] = session.send("Runtime.getHeapUsage")[
                "usedSize"
            ]
    for k, v in times.items():
        results[k] = {
            "median": round(statistics.median(v), 1),
            "p95": round(statistics.quantiles(v, n=100, method="inclusive")[94], 1),
        }
    assert not errors, errors
    print(results)
    output = Path("local/benchmarks/navigation.json")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(results, indent=2))
    browser.close()
