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
        p.screenshot(path="docs/screens/" + name + ".png")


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
p.goto("http://localhost:5173")
p.locator(".kpis").wait_for()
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
    ("AI Analyst", "form button.primary"),
]:
    nav(name)
    p.locator(selector).first.wait_for()
    if name == "AI Analyst":
        click("Ask")
        p.locator(".finding").first.wait_for()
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
p.locator(".meter").first.click()
p.locator("tbody").wait_for()
assert p.locator("tbody .badge").first.inner_text() == "Closed lost"
print("drill through passed")
click("Reset")
p.get_by_label("Search records").fill("IN00003")
p.locator("tbody button").first.click(timeout=10000)
p.locator(".factor").first.wait_for()
p.locator(".factor").last.evaluate("(e)=>e.scrollIntoView({block:'end'})")
snap("prediction")
p.locator(".factor").first.click()
assert p.locator("article.selected").count() == 1
nav("Overview")
click("D101 demo ↗")
wait("10 Jan 2026")
p.get_by_label("Compare deal").select_option("D102")
p.locator(".duo").wait_for()
snap("side-by-side")
click("10 Jan 2026")
expect(p.locator("article")).to_have_count(2)
assert "Closed lost" not in p.locator("body").inner_text()
with p.expect_download() as report:
    click("Report")
evidence = report.value.path().read_text()
assert "E03" not in evidence and "E04" not in evidence and "lost" not in evidence
click("Evidence drawer")
expect(p.locator("dialog[open]")).to_contain_text("E02")
click("Close")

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
p.get_by_label("Analytics cutoff").fill("2024-01-01T00:00")
click("Apply UTC")
p.locator(".kpis").wait_for()
assert "2026-" not in p.locator(".content").inner_text()
for action in ["Export CSV", "Export PNG"]:
    with p.expect_download() as exported:
        p.get_by_title(action).first.click()
    assert exported.value.path().stat().st_size > 200
p.get_by_title("Toggle data table").first.click()
p.locator(".plot table tbody tr").first.wait_for()
assert "2025-" not in p.locator(".plot").first.inner_text()
p.locator(".plot tbody button").first.click()
p.locator("tbody tr").first.wait_for()
expect(p.get_by_label("Search records")).to_be_visible()
assert not errors, errors
print("Snapshot, export and chart filters passed")
browser.close()
