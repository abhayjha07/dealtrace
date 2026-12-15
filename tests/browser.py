"""Opt-in local Chromium checks. Run only against a disposable database."""

import os
import re
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("APP_URL", "http://localhost:5173")


def open_nav(page, name):
    menu = page.get_by_label("Open navigation menu")
    if menu.is_visible():
        menu.click()
    page.locator("nav").get_by_title(name, exact=True).click()


def review(page, width):
    page.set_viewport_size({"width": width, "height": 950})
    page.goto(BASE)

    def click(label):
        page.get_by_text(label, exact=True).first.click()

    # Load demo from Deal Autopsy (or inspect already-loaded D101 on mobile)
    page.get_by_text("Load demo", exact=True).or_(
        page.get_by_text("10 Jan 2026", exact=True)
    ).first.wait_for()
    if page.get_by_text("Load demo", exact=True).first.is_visible():
        click("Load demo")
        page.get_by_text("10 Jan 2026", exact=True).wait_for()
    click("10 Jan 2026")
    expect(page.locator(".event-card")).to_have_count(2)
    expect(page.locator("main")).to_contain_text("Proposal")
    expect(page.locator("main")).to_contain_text("Unavailable (Open)")
    text = page.locator("body").inner_text().lower()
    assert all(
        s not in text for s in ("lost", "e04", "e03", "won", "renewed", "payment terms")
    )
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    # Peer Comparison Drawer at Jan 10 -> 3 peers, insufficient evidence
    click("Peer Comparison Drawer")
    expect(page.locator("dialog[open]")).to_contain_text("Insufficient evidence")
    expect(page.locator("dialog[open] tbody tr")).to_have_count(3)
    page.get_by_label("Close drawer").click()

    # Deal Analyst Drawer at Jan 10 -> warnings missing, changes cites E02
    click("Deal Analyst & Model Replay")
    click("Ask analyst")
    expect(page.locator("dialog[open]")).to_contain_text("Rules-based summary")
    page.get_by_label("Analyst question").select_option("changes")
    click("Ask analyst")
    page.locator("dialog[open] .chip-btn").last.click()
    expect(page.locator("#source-E02")).to_be_focused()
    expect(page.locator("main")).to_contain_text("2026-01-10")
    expect(page.locator("#source-E02")).to_have_class(re.compile(r"\bactive\b"))

    # Jan 19 08:59:59 UTC -> E01..E03 visible, outcome still unavailable
    page.get_by_label("Cutoff UTC").fill("2026-01-19T08:59:59")
    click("Rewind")
    expect(page.locator(".event-card")).to_have_count(3)
    expect(page.locator("main")).to_contain_text("Unavailable (Open)")

    # Jan 19 09:00:00 UTC -> E01..E04 visible, outcome lost
    click("19 Jan · 09:00")
    expect(page.locator("#source-E04")).to_be_visible()
    expect(page.locator("main")).to_contain_text("Lost", ignore_case=True)
    click("Return to latest")
    expect(page.locator("main")).to_contain_text("50% peer win rate")
    print(width, "demo, both cutoffs, fallback, citations, comparison passed")


def imports(page):
    key = "TEST" + uuid4().hex[:8]
    url = BASE + "/api/opportunities?q=" + key
    header = "id,name,amount_inr,stage,outcome,is_demo\n"
    valid = header + key + ",Demo Browser Test,2500,Proposal,open,true\n"

    def upload(content):
        page.locator("input[name=opportunities]").set_input_files(
            {
                "name": "opportunities.csv",
                "mimeType": "text/csv",
                "buffer": content.encode(),
            }
        )
        page.get_by_text("Import files", exact=True).click()

    page.get_by_text("Import CSV").click()
    upload(valid + key + "X,Demo Error,invalid,Proposal,open,true\n")
    expect(page.get_by_role("alert")).to_contain_text("opportunities.csv · Row 3")
    assert page.request.get(url).json()["total"] == 0
    upload(valid)
    expect(page.get_by_text("Imported · 1 deals · 0 events")).to_be_visible()
    assert page.request.get(url).json()["total"] == 1
    page.get_by_text("Import CSV").click()
    upload(valid)
    expect(page.get_by_text("Already imported · 1 deals · 0 events")).to_be_visible()
    if page.get_by_title("Show opportunity picker").is_visible():
        page.get_by_title("Show opportunity picker").click()
    page.get_by_label("Search deals").fill(key)
    expect(page.locator(".deal-item")).to_have_count(1)
    page.locator(".deal-item").click()
    expect(page.locator("main")).to_contain_text("No recorded evidence")
    print("invalid atomic, valid, duplicate, search, no history passed")


def races(page):
    page.add_init_script("""const fetchNow=window.fetch;
    window.fetch=async (...args)=>{
      const result=await fetchNow(...args);
      if(window.hold && String(args[0]).includes(window.hold)){
        window.hold=null;
        const copy=new Response(await result.text());
        await new Promise(resolve=>window.release=resolve);
        return copy;
      }
      return result;
    }""")
    page.goto(BASE)

    def hold(path):
        page.evaluate("path=>{window.release=null;window.hold=path}", path)

    def ready():
        page.wait_for_function("!!window.release")

    def release():
        page.evaluate("window.release()")
        page.wait_for_timeout(200)

    page.get_by_text("Lotus Logistics", exact=True).last.wait_for()
    hold("D102/timeline")
    page.get_by_text("Birch Freight", exact=True).first.click()
    ready()
    page.get_by_text("Lotus Logistics", exact=True).first.click()
    expect(page.locator("main h1")).to_have_text("Lotus Logistics")
    release()
    expect(page.locator("main h1")).to_have_text("Lotus Logistics")

    page.get_by_text("Deal Analyst & Model Replay").click()
    hold("/analyst")
    page.get_by_text("Ask analyst").click()
    ready()
    page.get_by_label("Close drawer").click()
    page.get_by_text("10 Jan 2026").click()
    expect(page.locator(".event-card")).to_have_count(2)
    release()
    expect(page.locator(".event-card")).to_have_count(2)

    hold("D101/timeline")
    page.get_by_text("19 Jan · 09:00").click()
    ready()
    expect(page.locator(".event-card")).to_have_count(0)
    page.get_by_label("Cutoff UTC").fill("2026-01-10T00:00:00")
    page.get_by_text("Rewind", exact=True).click()
    expect(page.locator(".event-card")).to_have_count(2)
    release()
    expect(page.locator(".event-card")).to_have_count(2)
    expect(page.locator("main")).to_contain_text("Unavailable (Open)")
    expect(page.get_by_text("Rules-based summary")).to_have_count(0)
    print("delayed deal, analyst and cutoff responses passed")


if __name__ == "__main__":
    if os.getenv("DISPOSABLE_DB") != "yes":
        raise SystemExit(
            "Point the local API at a disposable database and set DISPOSABLE_DB=yes"
        )
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page()
        page.set_default_timeout(7000)
        review(page, 1440)
        review(page, 390)
        page.set_viewport_size({"width": 1440, "height": 950})
        races(page)
        imports(page)
        browser.close()
