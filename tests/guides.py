"""Fresh visitor checks against the populated app or its static build."""

import os
import re
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8144/"
widths = tuple(
    map(int, os.getenv("WIDTHS", "320 375 390 430 768 1024 1280 1440 1920").split())
)
help_label = "Guided walkthroughs and help"


def check(browser, w):
    p = browser.new_page(
        viewport={"width": w, "height": 750 if w < 500 else 940},
        has_touch=w < 500,
        reduced_motion="reduce",
    )
    p.set_default_timeout(15000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda e: errors.append(e.text) if e.type == "error" else None)
    if w in (375, 768, 1440):
        p.add_init_script("localStorage.theme='dark'")
    p.goto(url)
    welcome = p.locator(".welcome")
    expect(welcome).to_contain_text("10,004 opportunities · 77,322 events")
    p.keyboard.press("Shift+Tab")
    assert welcome.evaluate("e=>e.contains(document.activeElement)")

    def start():
        btn = welcome.get_by_text("Take a guided tour")
        if w < 500:
            btn.tap()
        else:
            btn.click()

    start()
    card = p.locator(".guide-card")
    card.get_by_text("Skip tour").click()
    p.reload()
    p.locator(".kpi-grid").wait_for()
    expect(welcome).to_have_count(0)
    p.get_by_label(help_label).click()
    start()
    stage = p.locator(".guide-stage")
    for n in (10, 8):
        for i in range(n):
            button = card.get_by_text("Next" if i < n - 1 else "Finish", exact=True)
            button.wait_for()
            assert "view is unavailable" not in card.inner_text(), (w, i)
            spot = stage.locator(".spotlight")
            expect(spot).to_have_count(1)
            assert p.evaluate(
                """()=>{let el=s=>document.querySelector(s).getBoundingClientRect(),s=el('.spotlight'),c=el('.guide-card'),v=document.querySelector('.guide-stage');return s.top<c.top && s.bottom>0 && c.left>=0 && c.right<=innerWidth+1 && c.bottom<=innerHeight+1 && v.scrollWidth<=v.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1}"""
            ), (w, i)
            if (n, i) in [(10, 4), (8, 3)]:
                assert stage.locator(".event-card").evaluate_all(
                    "els=>els.map(e=>e.id)"
                ) == ["source-E01", "source-E02"]
                assert all(
                    x not in p.locator(".guide").inner_text().lower()
                    for x in ["e03", "e04", "renewed", "lost", "payment terms"]
                )
            if n == 8 and i == 4:
                expect(stage.locator("#source-E03")).to_contain_text("payment terms")
                expect(stage.locator("#source-E04")).to_have_count(0)
                p.keyboard.press("ArrowLeft")
                expect(stage.locator(".event-card")).to_have_count(2)
                card.get_by_text("Next", exact=True).click()
                expect(stage.locator(".event-card")).to_have_count(3)
                button.wait_for()
            if (n, i) in [(10, 5), (8, 6)]:
                expect(stage.locator("#source-E04")).to_contain_text("renewed")
            if n == 10 and i == 6:
                card.get_by_text("Show counts").click()
                stage.locator(".spotlight tbody tr").first.wait_for()
                card.get_by_text("Show chart").click()
                stage.locator(".spotlight canvas").first.wait_for()
            if n == 10 and i == 8:
                expect(spot).to_contain_text("17.44")
                card.get_by_text("Reset to baseline").click()
                expect(spot).not_to_contain_text("17.44")
                expect(spot).to_contain_text("15.57")
            if n == 10 and i == 9:
                expect(card).to_contain_text("Inspect IN")
            if n == 8 and i == 7 and w == 1440:
                with p.expect_download() as dl:
                    card.get_by_text("Download 10 January PDF").click()
                assert dl.value.path().read_bytes().startswith(b"%PDF")
            if i == 0:
                p.keyboard.press("ArrowRight")
            else:
                button.click()
        card.get_by_text("Return to my view").click()
        if n == 10:
            p.get_by_label(help_label).click()
            welcome.get_by_text("Investigate a ₹12 lakh deal").click()
    assert not errors, errors
    p.close()
    print("Both tours", w, flush=True)


def edge(browser):
    p = browser.new_page()
    p.set_default_timeout(14000)
    p.add_init_script(
        """Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})"""
    )
    p.goto(url)
    p.locator(".welcome").wait_for()
    p.keyboard.press("Escape")
    p.get_by_title("Toggle theme").click()
    p.get_by_label("Explain Win rate").click()
    expect(p.locator("dialog[open]")).to_contain_text(
        "4093 wins ÷ 9361 closures = 43.7%"
    )
    p.keyboard.press("Escape")
    expect(p.get_by_label("Explain Win rate")).to_be_focused()
    p.locator("nav").get_by_title("Opportunities", exact=True).click()
    q = p.get_by_label("Search records")
    q.fill("IN00003")
    expect(p.locator("tbody tr")).to_have_count(1)
    current = p.url
    p.get_by_label(help_label).click()
    p.get_by_label("Search glossary").fill("Brier")
    expect(p.locator("summary").filter(has_text="Brier score")).to_be_visible()
    p.add_style_tag(content=".guide .overview-hero{display:none!important}")
    p.get_by_text("Take a guided tour").click()
    expect(p.locator(".guide-card")).to_contain_text(
        "view is unavailable", timeout=11000
    )
    p.keyboard.press("Escape")
    expect(p.get_by_label(help_label)).to_be_focused()
    expect(q).to_have_value("IN00003")
    assert current == p.url
    p.get_by_label(help_label).click()
    p.get_by_text("1 · Rewind D101").click()
    p.get_by_text("10 Jan 2026", exact=True).click()
    expect(p.locator(".event-card")).to_have_count(2)
    p.go_back()
    expect(p.locator(".event-card")).to_have_count(4)
    p.go_forward()
    expect(p.locator(".event-card")).to_have_count(2)
    p.reload()
    expect(p.locator(".event-card")).to_have_count(2)
    expect(p.get_by_label("Dataset")).to_have_value(
        "70bb0338bf012791539360b5368a66b81498c615a71109894757b23d59e61105"
    )
    p.close()
    print(
        "Storage, explanations, cancellation, missing targets and history passed",
        flush=True,
    )


def chart(browser):
    p = browser.new_page(viewport={"width": 1440, "height": 940})
    # Observe the actual rich-text canvas, including crosshair labels.
    p.add_init_script("""window.drawn=[];
      const fill=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(t,...args){
        drawn.push(String(t));return fill.call(this,t,...args)
      }""")
    p.goto(url + "#forecast")
    p.get_by_text("Explore independently").click()
    canvas = p.locator("canvas").first
    canvas.wait_for()
    p.wait_for_timeout(700)
    p.evaluate("drawn=[]")
    r = canvas.bounding_box()
    p.mouse.move(r["x"] + 0.74 * r["width"], r["y"] + 0.45 * r["height"])
    p.wait_for_function("drawn.some(t=>t.includes('10–90%'))")
    drawn = p.evaluate("drawn")
    assert any(re.fullmatch(r"10–90%  ₹[0-9.]+ Cr – ₹[0-9.]+ Cr", t) for t in drawn), (
        drawn
    )
    assert any(re.fullmatch(r"₹[0-9.]+ Cr", t) for t in drawn), drawn
    assert not any(re.search(r"\d+,\d{3},\d{3}", t) for t in drawn)
    p.get_by_title("Toggle data table").first.click()
    expect(p.locator(".plot-card").first).to_contain_text("Upper (90%)")
    expect(p.locator(".plot-card").first).to_contain_text("Lower (10%)")
    p.close()
    print("Forecast range, crosshair and accessible table passed")


with sync_playwright() as pw, TemporaryDirectory(ignore_cleanup_errors=True) as home:
    for name in os.getenv("BROWSERS", "chromium firefox webkit").split():
        env = dict(os.environ)
        if name == "firefox":
            env.update(HOME=home, CFFIXED_USER_HOME=home, MOZ_LEGACY_PROFILES="1")
        b = getattr(pw, name).launch(env=env)
        print(name, flush=True)
        for w in widths:
            check(b, w)
        if name == "chromium":
            edge(b)
            chart(b)
        b.close()
