"""Exercise the exact generated file in an offline Chromium page."""
import json
import shutil
from pathlib import Path
from subprocess import check_output

from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
check_output(["node", "preview.mjs"], cwd=here)
html = (here / "receipt-preview.html").read_text(encoding="utf-8")
start = 1767290400000  # 2026-01-01 18:00:00 UTC


def exported(card):
    return json.loads(card.locator("pre").inner_text())


def amounts(card, cap, personal):
    assert card.locator(".cap").inner_text() == str(cap)
    assert card.locator(".reserved").inner_text() == str(personal)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(offline=True, viewport={"width": 1280, "height": 1024})
    page.set_default_timeout(2500)
    issues = []
    page.on("pageerror", lambda error: issues.append(str(error)))
    page.on("console", lambda msg: issues.append(msg.text) if msg.type == "error" else None)
    page.on("request", lambda request: issues.append(request.url))
    page.set_content(html)
    assert not issues, issues
    assert page.get_by_role("article").count() == 2
    a, b = (page.locator("article").nth(i) for i in range(2))
    for card in (a, b):
        assert card.locator(".destination").input_value() == "private"
        assert card.get_by_role("slider").input_value() == "0"
        assert card.locator(".primary").is_disabled()
        assert exported(card) is None
    amounts(a, 0, 125)
    amounts(b, "Unknown", "Unknown")
    assert b.get_by_role("slider").is_disabled()
    a.get_by_role("slider").fill("25")
    amounts(a, 31, 94)
    assert a.locator(".primary").is_disabled()
    a.locator(".destination").select_option("mission")
    assert exported(a) is None
    a.locator(".primary").press("Enter")
    assert exported(a) == {
        "schema": "phantom-world.local-offer.v1", "kind": "exercise", "mission": 4,
        "sequence": 1, "provider": 1, "pool": 1, "scope": "owner-local",
        "windowStart": start - 4 * 86400000, "resetAt": start + 3 * 86400000,
        "cap": 31, "expiresAt": start + 15000, "authority": "none",
    }, exported(a)
    a.locator(".slots").check()
    assert exported(a) is None
    a.locator(".capability").check()
    a.locator(".primary").click()
    assert exported(a)["offeredSlots"] == 1 and exported(a)["advertised"] == "build"
    for width in [320, 390, 820, 1280]:
        page.set_viewport_size({"width": width, "height": 900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
    a.get_by_role("slider").press("End")
    amounts(a, 125, 0)
    assert exported(a) is None
    a.locator(".primary").click()
    assert exported(a)["cap"] == 125
    a.get_by_role("slider").press("Home")
    amounts(a, 0, 125)
    assert exported(a) is None
    for scenario in ["no-allowance", "expired-reading", "ineligible", "no-reset"]:
        b.locator(".scenario").select_option(scenario)
        b.locator(".destination").select_option("mission")
        amounts(b, "Unknown", "Unknown")
        assert b.locator(".primary").is_disabled() and exported(b) is None
    b.locator(".scenario").select_option("ready")
    b.get_by_role("slider").press("End")
    b.locator(".destination").select_option("mission")
    b.locator(".primary").click()
    amounts(b, 80, 0)
    assert exported(b)["cap"] == 80 and exported(b)["pool"] == 2
    a.get_by_role("slider").fill("50")
    a.locator(".primary").click()
    assert exported(a)["cap"] == 62
    a.locator(".pause").click()
    assert exported(a) is None and exported(b)["cap"] == 80
    a.locator(".primary").click()
    a.locator(".destination").select_option("private")
    assert exported(a) is None
    a.locator(".destination").select_option("mission")
    a.locator(".primary").click()
    a.locator(".revoke").click()
    assert exported(a) is None and a.get_by_role("slider").is_disabled()
    assert "Revoked" in a.locator(".message").inner_text()
    assert exported(b)["cap"] == 80
    a.locator(".refresh").click()
    assert a.locator(".destination").input_value() == "private"
    assert not a.locator(".slots").is_checked()
    amounts(a, 0, 125)
    a.locator(".scenario").select_option("reset-soon")
    a.get_by_role("slider").press("End")
    a.locator(".destination").select_option("mission")
    a.locator(".primary").click()
    assert exported(a)["expiresAt"] == start + 10000
    page.locator("#advance").click()
    assert exported(a) is None and exported(b) is None
    assert "reset" in a.locator(".units").inner_text()
    amounts(a, "Unknown", "Unknown")
    assert "expired" in b.locator(".message").inner_text()
    page.locator("#advance60").click()
    amounts(b, "Unknown", "Unknown")
    assert b.locator(".primary").is_disabled()
    assert not issues, issues
    print("PASS", browser.version, "private, exact JSON, keyboard, independent pools, pause, revoke, reset, expiry")
    print("PASS widths 320/390/820/1280, no page requests or errors")
    browser.close()
