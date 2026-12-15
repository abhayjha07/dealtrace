"""Read-only demo acceptance. Capture only fictional records in a prepared workspace."""

import os
from tempfile import TemporaryDirectory
from time import perf_counter

from playwright.sync_api import expect, sync_playwright

widths = (375, 390, 430, 768, 1024, 1280, 1440, 1920)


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
        page.locator("nav").get_by_title(n, exact=True).click()

    def click(n):
        page.get_by_text(n, exact=True).first.click()

    def snap(name):
        page.wait_for_timeout(340)
        if browser_name == "chromium" and os.getenv("CAPTURE_DEMOS") == "yes":
            page.screenshot(path="docs/release/" + name + ".png")

    def sweep(label):
        for width in widths:
            page.set_viewport_size({"width": width, "height": 955})
            page.wait_for_timeout(110)
            assert page.evaluate(
                "document.documentElement.scrollWidth<=innerWidth+1"
            ), (label, width)
            if width == 390:
                snap(label + "-mobile")
        page.set_viewport_size({"width": 1440, "height": 995})
        print(browser_name, label, "8 widths", flush=True)

    t = perf_counter()
    page.goto("http://localhost:5173")
    page.locator(".kpis").wait_for()
    print(browser_name, "KPIs", round((perf_counter() - t) * 1000))
    page.locator("canvas").first.wait_for()
    print(browser_name, "chart", round((perf_counter() - t) * 1000))
    snap("overview")
    click("Skip guide")
    nav("Action Center")
    page.locator(".task").first.wait_for()
    snap("actions")
    sweep("actions")
    page.locator(".task").first.click()
    page.get_by_label("Personal note").wait_for()
    snap("review")
    click("Close")
    nav("Forecast")
    page.locator(".heroBand").wait_for()
    page.locator("canvas").first.wait_for()
    snap("forecast")
    sweep("forecast")
    page.get_by_label("Replay month").select_option("2025-05")
    page.get_by_text("Inspect closing events").click()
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
    nav("AI Analyst")
    click("Inactive for 21 days")
    page.locator(".finding").first.wait_for()
    click("What about the South region?")
    expect(page.locator(".chat details")).to_have_count(2)
    snap("analyst")
    sweep("analyst")
    page.get_by_label("Dataset").select_option(label="Original · Fictional")
    expect(page.locator(".chat details")).to_have_count(0)
    nav("AI Provider")
    page.get_by_text("Local rules", exact=True).wait_for()
    snap("provider")
    sweep("provider")
    page.keyboard.press("Control+k")
    page.get_by_label("Search commands").fill("Overview")
    page.keyboard.press("Enter")
    click("D101 demo ↗")
    click("10 Jan 2026")
    expect(page.locator("article")).to_have_count(2)
    page.locator(".pdf").wait_for()
    snap("autopsy")
    page.get_by_title("Toggle theme").click()
    page.reload()
    page.locator(".kpis").wait_for()
    assert page.locator("html").get_attribute("data-theme") == "dark"
    snap("dark")
    assert not errors, errors
    print(browser_name, "workflow passed", flush=True)
    browser.close()


with sync_playwright() as pw, TemporaryDirectory(ignore_cleanup_errors=True) as home:
    for name in os.getenv("BROWSERS", "chromium firefox webkit").split():
        walkthrough(name)
