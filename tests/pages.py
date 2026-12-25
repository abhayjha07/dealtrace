"""Exercise the actual Pages build without using any API credentials."""

import os
import sys
import time

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8144/"
with sync_playwright() as pw:
    b = pw.chromium.launch()

    def check(width):
        p = b.new_page(
            viewport={"width": width, "height": 960 if width == 1440 else 844}
        )
        p.set_default_timeout(18000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on(
            "response",
            lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None,
        )
        p.on(
            "request",
            lambda r: (
                errors.append(r.url) if r.method != "GET" or "/api/" in r.url else None
            ),
        )
        p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        def click(s):
            p.get_by_text(s, exact=True).first.click()

        def nav(s):
            menu = p.get_by_label("Open navigation menu")
            if menu.is_visible():
                menu.click()
            p.locator("nav").get_by_title(s, exact=True).click()

        start = time.perf_counter()
        p.goto(url)
        p.get_by_text("Explore independently", exact=True).click()
        try:
            p.locator(".kpi-grid").wait_for()
            print(
                width,
                round(1000 * (time.perf_counter() - start)),
                "ms",
                p.locator(".kpi-grid").inner_text()[:130].replace("\n", " "),
            )
            p.locator("canvas:not(.dot-grid__canvas)").first.wait_for()
            p.wait_for_timeout(500)
            if os.getenv("CAPTURE_DEMOS") == "yes":
                p.screenshot(path=f"docs/media/public-{width}.png")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert "Import CSV" not in p.locator("body").inner_text()
            nav("Analytics")
            p.locator("canvas:not(.dot-grid__canvas)").first.wait_for()
            p.get_by_title("Toggle data table").first.click()
            p.get_by_title("Show chart").first.click()
            nav("Opportunities")
            p.get_by_label("Search records").fill("IN00003")
            expect(p.locator("tbody tr")).to_have_count(1)
            p.locator("tbody").get_by_text("Autopsy", exact=False).first.click()
            p.get_by_text("Deal Analyst & Model Replay").click()
            p.locator(".factor-row").first.wait_for()
            p.get_by_label("Close drawer").click()
            p.get_by_text("Peer Comparison Drawer").click()
            expect(p.locator("dialog[open]")).to_contain_text("632")
            p.get_by_label("Close drawer").click()
            nav("Overview")
            expect(p.get_by_title("Reset all filters")).to_be_disabled()
            nav("Opportunities")
            expect(p.get_by_label("Search records")).to_have_value("IN00003")
            click("Reset")
            nav("Forecast")
            expect(p.locator(".kpi-grid")).to_contain_text("15.57")
            p.get_by_label("Replay month", exact=True).select_option("2025-05")
            nav("Scenarios")
            p.get_by_label("Conversion uplift", exact=True).fill("12")
            expect(p.locator(".kpi-grid")).to_contain_text("17.44")
            nav("Model Lab")
            click("Salvirt")
            expect(p.locator(".workspace-body")).to_contain_text("0.795")
            nav("Action Center")
            p.locator(".queue-row").first.click()
            expect(p.get_by_label("Personal note")).to_have_count(0)
            click("Close")
            nav("Analyst")
            click("Inactive for 21 days")
            p.locator(".analyst-card").first.wait_for()
            p.locator(".analyst-card .chip-btn").first.click()
            p.locator(".event-card").first.wait_for()
            nav("Overview")
            p.get_by_label("Guided walkthroughs and help").click()
            click("1 · Rewind D101 (Lotus Logistics)")
            click("10 Jan 2026")
            expect(p.locator(".event-card")).to_have_count(2)
            assert "payment terms" not in p.locator("body").inner_text().lower()
            with p.expect_download() as dl:
                click("10 Jan 2026 PDF")
            assert dl.value.path().read_bytes().startswith(b"%PDF")
            click("19 Jan · 09:00")
            expect(p.locator(".event-card")).to_have_count(4)
            expect(p.locator("main")).to_contain_text("Lost", ignore_case=True)
            click("Return to latest")
            p.get_by_label("Dataset").select_option(label="India · Generated")
            p.goto(url + "#forecast")
            p.locator(".kpi-grid").wait_for()
            p.reload()
            p.locator(".kpi-grid").wait_for()
            nav("Overview")
            p.locator(".kpi-grid").wait_for()
            assert not errors, errors
        finally:
            print("errors", errors[:4])
            p.close()

    for width in [1440, 390]:
        check(width)
    b.close()
