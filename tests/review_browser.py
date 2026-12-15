"""Writes only to a disposable API on port 8768 with the original demo loaded."""

import os

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("APP_URL", "http://localhost:5173")

if os.getenv("DISPOSABLE_DB") != "yes":
    raise SystemExit("Requires disposable API on port 8768")
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    p = browser.new_page()
    p.set_default_timeout(7500)
    p.route(
        "**/api/**",
        lambda r: r.fulfill(
            response=r.fetch(
                url=r.request.url.replace("localhost:5173/api", "127.0.0.1:8768")
                .replace("127.0.0.1:5174/api", "127.0.0.1:8768")
                .replace("127.0.0.1:5175/api", "127.0.0.1:8768")
            )
        ),
    )

    def open_queue():
        p.locator("nav").get_by_title("Action Center").click()
        p.get_by_label("Dataset").select_option(label="Original · Fictional")
        p.get_by_role("tab", name="All open").click()
        p.locator(".queue-row").filter(has_text="D103").click()

    p.goto(BASE)
    open_queue()
    p.get_by_label("Personal note").fill("Fictional follow-up for D103")
    p.get_by_label("Follow-up due date").fill("2026-01-01")
    p.get_by_text("Save review", exact=True).click()
    expect(p.locator(".queue-row").filter(has_text="D103")).to_contain_text("Overdue")
    p.reload()
    open_queue()
    expect(p.locator("dialog[open]")).to_contain_text("Fictional follow-up for D103")
    p.get_by_label("Review status").select_option("Complete")
    p.get_by_text("Save review", exact=True).click()
    p.get_by_role("tab", name="Complete", exact=True).click()
    expect(p.locator(".queue-row").first).to_contain_text("D103")
    p.locator(".cutoff-btn").click()
    p.get_by_label("Analytics cutoff").fill("2026-01-10T00:00")
    p.get_by_text("Apply UTC", exact=True).click()
    p.locator(".queue-row").filter(has_text="D103").click()
    expect(p.locator("dialog[open]")).to_contain_text("No personal reviews recorded")
    print("Review, due date, persistence, completion and historical isolation passed")
    browser.close()
