"""Read-only demo acceptance. Capture only fictional records in a prepared workspace."""

import os
from tempfile import TemporaryDirectory
from time import perf_counter

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("APP_URL", "http://localhost:5173")
widths = (320, 375, 390, 430, 768, 1024, 1280, 1366, 1440, 1920)


def walkthrough(browser_name):
    env = dict(os.environ)
    if browser_name == "firefox":
        env.update(HOME=home, CFFIXED_USER_HOME=home, MOZ_LEGACY_PROFILES="1")
    browser = getattr(pw, browser_name).launch(env=env)
    page = browser.new_page(viewport={"width": 1440, "height": 995})
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def nav(n):
        menu = page.get_by_label("Open navigation menu")
        if menu.is_visible():
            menu.click()
        page.locator("nav").get_by_title(n, exact=True).click()

    def click(n):
        page.get_by_text(n, exact=True).first.click()

    def snap(name):
        page.wait_for_timeout(340)
        if browser_name == "chromium" and os.getenv("CAPTURE_DEMOS") == "yes":
            page.screenshot(path="local/screens/" + name + ".png")

    def sweep(label):
        for width in widths:
            page.set_viewport_size({"width": width, "height": 955})
            page.wait_for_timeout(120)
            assert page.evaluate(
                "document.documentElement.scrollWidth<=innerWidth+1"
            ), (label, width)
            if width == 390:
                snap(label + "-mobile")
        page.set_viewport_size({"width": 1440, "height": 995})
        print(browser_name, label, "10 widths", flush=True)

    t = perf_counter()
    page.goto(BASE)
    page.get_by_text("Explore independently", exact=True).click()
    page.locator(".kpi-grid").wait_for()
    print(browser_name, "KPIs", round((perf_counter() - t) * 1000))
    page.locator("canvas:not(.dot-grid__canvas)").first.wait_for()
    print(browser_name, "chart", round((perf_counter() - t) * 1000))
    snap("overview")

    if browser_name == "chromium":
        page.locator(".cutoff-btn").click()
        page.get_by_label("Analytics cutoff").fill("2025-03-01T00:00")
        click("Apply UTC")
        page.get_by_text("Return to latest", exact=True).first.wait_for()
        page.route(
            "**/api/actions", lambda r: r.fulfill(status=503, body="{}"), times=1
        )
        nav("Action Center")
        with page.expect_request("**/api/actions") as retry:
            page.get_by_text("Retry", exact=False).first.click()
        assert retry.value.post_data_json["as_of"].startswith("2025-03-01")
        page.locator(".queue-row").first.click()
        expect(page.locator("dialog[open]")).to_contain_text("Review History")
        expect(page.get_by_label("Personal note")).to_have_count(0)
        click("Close")
        click("Return to latest")

    nav("Action Center")
    page.locator(".queue-row").first.wait_for()
    snap("actions")
    sweep("actions")
    page.locator(".queue-row").first.click()
    page.get_by_label("Personal note").wait_for()
    snap("review")
    click("Close")

    nav("Forecast")
    page.locator(".kpi-grid").wait_for()
    page.locator("canvas:not(.dot-grid__canvas)").first.wait_for()
    if browser_name == "chromium":
        with page.expect_download() as pdf:
            click("Forecast PDF")
        assert pdf.value.path().read_bytes().startswith(b"%PDF")
    snap("forecast")
    sweep("forecast")
    page.get_by_label("Replay month", exact=True).select_option("2025-05")
    expect(page.locator("details button").first).to_be_visible()

    nav("Scenarios")
    page.get_by_label("Conversion uplift", exact=True).fill("12")
    for name in ("Expansion", "Renewal"):
        click("Save view")
        page.get_by_label("View name").fill(name)
        click("Save")
        page.get_by_label("Additional discount", exact=True).fill("7")
    page.get_by_label("Saved views").select_option("Expansion")
    expect(page.get_by_label("Additional discount", exact=True)).to_have_value("0")
    snap("scenarios")
    sweep("scenarios")
    if browser_name == "chromium":
        with page.expect_download() as exported:
            click("Export")
        assert "Expansion" in exported.value.path().read_text()
        click("Reset")
        expect(page.get_by_label("Conversion uplift", exact=True)).to_have_value("0")

    nav("Analyst")
    click("Inactive for 21 days")
    page.locator(".analyst-card").first.wait_for()
    click("What about the South region?")
    expect(page.locator(".analyst-card")).to_have_count(2)
    snap("analyst")
    sweep("analyst")
    page.get_by_label("Dataset").select_option(label="Original · Fictional")
    expect(page.locator(".analyst-card")).to_have_count(0)

    nav("AI Provider")
    page.get_by_text("Local rules", exact=True).wait_for()
    snap("provider")
    sweep("provider")

    page.keyboard.press("Control+k")
    page.get_by_label("Search commands", exact=True).fill("Overview")
    page.keyboard.press("Enter")
    page.get_by_label("Guided walkthroughs and help").click()
    click("1 · Rewind D101 (Lotus Logistics)")
    click("10 Jan 2026")
    expect(page.locator(".event-card")).to_have_count(2)
    click("PDF dossier")
    snap("autopsy")

    nav("Overview")
    page.get_by_title("Toggle theme").click()
    page.reload()
    page.locator(".kpi-grid").wait_for()
    assert page.locator("html").get_attribute("data-theme") == "dark"
    page.locator("canvas:not(.dot-grid__canvas)").first.wait_for()
    snap("dark")
    page.get_by_title("Toggle theme").click()

    if browser_name == "chromium":
        nav("Opportunities")
        page.get_by_label("Dataset").select_option(label="India · Generated")
        page.get_by_label("Search records").fill("IN00003")
        expect(page.locator("tbody tr")).to_have_count(1)
        with page.expect_download() as records:
            click("Export filtered CSV")
        csv = records.value.path().read_text()
        assert "IN00003" in csv and len(csv.splitlines()) == 2
        snap("records")
        page.locator("tbody").get_by_text("Autopsy", exact=False).first.click()
        page.get_by_text("Deal Analyst & Model Replay").click()
        page.locator(".factor-row").first.wait_for()
        page.get_by_label("Close drawer").click()
        page.get_by_text("Peer Comparison Drawer").click()
        expect(page.locator("dialog[open] tbody tr")).to_have_count(25)
        before = page.locator("dialog[open] tbody td").first.text_content()
        click("Next peers")
        expect(page.locator("dialog[open] tbody td").first).not_to_have_text(before)
        snap("peers")
        page.get_by_label("Close drawer").click()
        nav("Model Lab")
        with page.expect_download() as report:
            click("All evaluations PDF")
        assert report.value.path().read_bytes().startswith(b"%PDF")
        snap("lab")

    assert not errors, errors
    print(browser_name, "workflow passed", flush=True)
    browser.close()


with sync_playwright() as pw, TemporaryDirectory(ignore_cleanup_errors=True) as home:
    for name in os.getenv("BROWSERS", "chromium firefox webkit").split():
        walkthrough(name)
