import os
import time

from playwright.sync_api import expect, sync_playwright

pw = sync_playwright().start()
browser = pw.chromium.launch(args=["--enable-precise-memory-info"])
p = browser.new_page(viewport={"width": 1440, "height": 1000})
p.set_default_timeout(7000)
errors = []
p.on("pageerror", lambda e: errors.append(str(e)))
p.on(
    "response",
    lambda r: print("FAIL", r.status, r.url[:60]) if r.status >= 400 else None,
)


def snap(name):
    p.wait_for_timeout(380)
    if os.getenv("CAPTURE_DEMOS") == "yes":
        p.screenshot(path="local/screens/" + name + ".png")


def nav(n):
    p.locator("nav").get_by_title(n, exact=True).click()


def click(n):
    p.get_by_text(n, exact=True).first.click()


def wait(n):
    p.get_by_text(n, exact=True).first.wait_for()


def size(w):
    p.set_viewport_size({"width": w, "height": 950})


def check(w):
    p.wait_for_timeout(220)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), w
    assert p.locator("nav button").evaluate_all(
        "els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)"
    ), w


t = time.perf_counter()
p.goto(os.getenv("APP_URL", "http://localhost:5173"))
p.get_by_text("Explore independently", exact=True).click()
p.locator(".kpi-grid").wait_for()
print("first kpis", time.perf_counter() - t)
p.locator("canvas").first.wait_for()
print("canvas", time.perf_counter() - t)
snap("overview")
for w in [375, 390, 430, 768, 1024, 1280, 1440, 1920]:
    size(w)
    check(w)
    snap("width-" + str(w))
size(1440)
for name, selector in [
    ("Opportunities", "tbody tr"),
    ("Analytics", "canvas"),
    ("Model Lab", "tbody tr"),
    ("Data Sources", "tbody tr"),
    ("Analyst", "form button.primary"),
]:
    nav(name)
    p.locator(selector).first.wait_for()
    if name == "Analyst":
        p.locator("form button.primary").first.click()
        p.locator(".analyst-card").first.wait_for()
    if name == "Analytics":
        p.wait_for_timeout(650)
    snap(name.lower().replace(" ", "-"))
    print(name, p.evaluate("document.documentElement.scrollWidth"))
    if name == "Analytics":
        p.evaluate("window.scrollTo(0,600)")
        snap("charts")
    if name == "Model Lab":
        click("Salvirt")
        snap("salvirt")
    for w in [375, 390, 430, 768, 1024, 1280, 1440, 1920]:
        size(w)
        check(w)
    size(1440)
nav("Overview")
p.get_by_role("tab", name="All (10,000)").click()
p.locator(".stage-row").filter(has_text="Closed lost").click()
p.locator("tbody").wait_for()
expect(p.locator("tbody tr").first).to_contain_text("Closed lost")
print("drill through passed")
click("Reset")
p.get_by_label("Search records").fill("IN00003")
expect(p.locator("tbody tr")).to_have_count(1)
p.locator("tbody").get_by_text("Autopsy", exact=False).first.click()
click("Deal Analyst & Model Replay")
p.locator(".factor-row").first.wait_for()
p.locator(".factor-row").last.evaluate("(e)=>e.scrollIntoView({block:'end'})")
snap("prediction")
p.locator(".factor-row").first.click()
expect(p.locator(".event-card.active")).to_have_count(1)
nav("Overview")
p.get_by_label("Guided walkthroughs and help").click()
click("1 · Rewind D101 (Lotus Logistics)")
click("Peer Comparison Drawer")
wait("10 Jan 2026")
p.get_by_label("Compare deal").select_option("D102")
expect(
    p.locator("dialog[open] .card").filter(has_text="Birch Freight").first
).to_be_visible()
snap("side-by-side")
p.get_by_label("Close drawer").click()
click("10 Jan 2026")
expect(p.locator(".event-card")).to_have_count(2)
assert "Closed lost" not in p.locator("body").inner_text()
with p.expect_download() as report:
    click("Export JSON")
evidence = report.value.path().read_text()
assert "E03" not in evidence and "E04" not in evidence and "lost" not in evidence
p.locator("#source-E02").click()
expect(p.locator(".event-card.active")).to_contain_text("E02")

snap("autopsy")
for w in [375, 390, 430, 768, 1024, 1280, 1440, 1920]:
    size(w)
    check(w)
    if w == 390:
        p.locator("main").evaluate("(e)=>e.scrollIntoView()")
        snap("mobile-autopsy")
size(1440)
p.get_by_title("Toggle theme").click()
p.evaluate("window.scrollTo(0,0)")
snap("dark")
print("heap", p.evaluate("performance.memory.usedJSHeapSize"))
click("Return to latest")
nav("Overview")
p.get_by_label("Dataset").select_option(label="India · Generated")
p.locator(".cutoff-btn").click()
p.get_by_label("Analytics cutoff").fill("2024-01-01T00:00")
click("Apply UTC")
p.locator(".kpi-grid").wait_for()
assert "2026-" not in p.locator(".workspace-body").inner_text()
for action in ["Export CSV", "Export PNG"]:
    with p.expect_download() as exported:
        p.get_by_title(action).first.click()
    assert exported.value.path().stat().st_size > 200
p.get_by_title("Toggle data table").first.click()
p.locator(".plot-card table tbody tr").first.wait_for()
assert "2025-" not in p.locator(".plot-card").first.inner_text()
p.locator(".plot-card tbody button").first.click()
p.locator("tbody tr").first.wait_for()
expect(p.get_by_label("Search records")).to_be_visible()
assert not errors, errors
print("Snapshot, export and chart filters passed")
browser.close()
