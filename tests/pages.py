"""Exercise the actual Pages build without using any API credentials."""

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
            p.locator("nav").get_by_title(s, exact=True).click()

        start = time.perf_counter()
        p.goto(url)
        try:
            p.locator(".kpis").wait_for()
            print(
                width,
                round(1000 * (time.perf_counter() - start)),
                "ms",
                p.locator(".kpis").inner_text()[:130],
            )
            p.locator("canvas").first.wait_for()
            p.wait_for_timeout(700)
            if url.startswith("https:"):
                p.screenshot(path=f"docs/media/public-{width}.png")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert "Import CSV" not in p.locator("body").inner_text()
            click("Skip guide")
            nav("Analytics")
            p.locator("canvas").first.wait_for()
            nav("Opportunities")
            p.get_by_label("Search records").fill("IN00003")
            expect(p.locator("tbody tr")).to_have_count(1)
            p.locator("tbody button").first.click()
            p.locator(".factor").first.wait_for()
            expect(p.locator(".rate")).to_contain_text("632")
            nav("Overview")
            click("Reset")
            nav("Forecast")
            expect(p.locator(".heroBand")).to_contain_text("15.57")
            p.get_by_label("Replay month").select_option("2025-05")
            nav("Scenarios")
            p.get_by_label("Conversion uplift", exact=True).fill("12")
            expect(p.locator(".kpis")).to_contain_text("17.44")
            nav("Model Lab")
            click("Salvirt")
            expect(p.locator(".content")).to_contain_text("0.795")
            nav("Action Center")
            p.locator(".task").first.click()
            expect(p.get_by_label("Personal note")).to_have_count(0)
            click("Close")
            nav("AI Analyst")
            click("Inactive for 21 days")
            p.locator(".finding").first.click()
            p.locator("article").first.wait_for()
            nav("Overview")
            click("D101 demo ↗")
            click("10 Jan 2026")
            expect(p.locator("article")).to_have_count(2)
            assert "payment terms" not in p.locator("body").inner_text().lower()
            with p.expect_download() as dl:
                click("10 Jan 2026 PDF")
            assert dl.value.path().read_bytes().startswith(b"%PDF")
            click("19 Jan · 09:00")
            expect(p.locator("article")).to_have_count(4)
            expect(p.locator(".metrics")).to_contain_text("lost", ignore_case=True)
            click("Return to latest")
            p.get_by_label("Dataset").select_option(label="India · Generated")
            p.goto(url + "#forecast")
            p.locator(".heroBand").wait_for()
            p.reload()
            p.locator(".heroBand").wait_for()
            nav("Overview")
            p.locator(".kpis").wait_for()
            assert not errors, errors
        finally:
            print("errors", errors[:4])
            p.close()

    for width in [1440, 390]:
        check(width)
    b.close()
