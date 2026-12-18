"""Optional acceptance check. Uses Python Playwright and an installed Chromium."""
import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
from contextlib import contextmanager
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def entry():
    proc = subprocess.Popen(
        ["node", "preview.mjs"], cwd=ROOT, env={**os.environ, "PORT": "0"},
        stdout=subprocess.PIPE, text=True,
    )
    try:
        url = proc.stdout.readline().strip().split()[-1]
        assert re.fullmatch(r"http://127\.0\.0\.1:[0-9]+/", url), "Expected a loopback URL"
        yield url
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def check_layout(page):
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.viewport_size
    assert not page.evaluate("""() => [...document.querySelectorAll('button,select')].some(item => {
        const box = item.getBoundingClientRect();
        return box.width && (box.left < -1 || box.right > innerWidth+1 || box.height < 43);
    })"""), page.viewport_size
    assert page.evaluate("""() => {
        const box = document.querySelector('#sky').getBoundingClientRect();
        const pins = [...document.querySelectorAll('.station')].map(p => p.getBoundingClientRect());
        const inside = p => p.top >= box.top && p.bottom < box.bottom && p.left >= box.left && p.right <= box.right;
        return pins.length === 3 && pins.every(inside) &&
            pins.every((p, i) => pins.slice(i+1).every(q => p.right <= q.left || p.bottom <= q.top || q.bottom <= p.top));
    }"""), page.viewport_size


def inspect(page, selector, title):
    page.locator(selector).click()
    expect(page.locator("#detail-title")).to_have_text(title)


def category(page, group):
    control = page.locator('#categories [data-type="' + group + '"]')
    control.click()
    expect(control).to_have_attribute("aria-pressed", "true")
    expect(control).to_be_focused()


def shot(page, folder, name):
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(folder / (name + ".png")), full_page=True)


def core(page, folder):
    expect(page.get_by_role("heading", level=1)).to_have_text("Fleet observatory")
    expect(page.get_by_text("Synthetic fixture", exact=True)).to_be_visible()
    expect(page.get_by_role("combobox", name="Exercise clock")).to_be_visible()
    expect(page.locator("#feed")).to_have_text("15 of 18 records fresh")
    expect(page.get_by_role("table", name="Work signals")).to_be_visible()
    expect(page.get_by_role("columnheader", name="Lane evidence")).to_have_count(1)
    expect(page.get_by_role("button", name="Inspect Work 04")).to_be_visible()
    expect(page.locator("#records tbody tr")).to_have_count(6)
    expect(page.locator("#details")).to_contain_text("no recent progress")
    expect(page.locator("#categories")).to_contain_text("1 stalled")
    expect(page.locator("#categories")).to_contain_text("2 unknown")
    check_layout(page)
    shot(page, folder, "desktop")

    page.keyboard.press("Tab")
    expect(page.locator(".skip")).to_be_focused()
    page.keyboard.press("Tab")
    expect(page.locator("#guide-open")).to_be_focused()
    page.keyboard.press("Enter")
    expect(page.get_by_role("dialog")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#guide-open")).to_be_focused()
    page.keyboard.press("Tab")
    expect(page.locator("#phase")).to_be_focused()
    page.keyboard.press("Tab")
    expect(page.locator('.station[data-slot="1"]')).to_be_focused()
    page.keyboard.press("Enter")
    expect(page.locator("#detail-title")).to_have_text("Node 01 · macOS")
    expect(page.locator("#details")).to_be_focused()
    expect(page.locator("#details")).to_contain_text("build, test")
    inspect(page, '.station[data-slot="3"]', "Node 03 · Linux")
    expect(page.locator("#details")).to_contain_text("Stale · 78s")
    expect(page.locator("#details")).not_to_contain_text("blocked")
    inspect(page, '.station[data-slot="2"]', "Node 02 · Windows")
    expect(page.locator("#details")).to_contain_text("Degraded")

    category(page, "work")
    inspect(page, "#details .related-button:has-text('Session 03')", "Session 03")
    expect(page.locator("#details")).to_contain_text("Pool attributionPool 02")
    inspect(page, "#details .related-button:has-text('Pool 02')", "Pool 02")
    expect(page.locator("#details")).to_contain_text("0 of 2")
    category(page, "work")
    page.locator('#records [data-id="4"]').focus()
    page.keyboard.press("Space")
    expect(page.locator("#details")).to_contain_text("82 seconds ago")
    expect(page.locator("#details")).to_contain_text("Worker presenceUnknown")
    expect(page.locator('#records [data-id="4"]')).to_be_focused()
    shot(page, folder, "unknown")
    inspect(page, "#details .related-button", "Session 04")
    expect(page.locator("#details")).to_contain_text("Stale · 82s")
    expect(page.locator("#details")).to_contain_text("Pool attributionUnknown")

    page.locator("#evidence-open").click()
    expect(page.locator("#coverage")).to_have_text("15 fresh · 2 stale · 1 missing")
    expect(page.locator("#gaps button")).to_have_count(3)
    shot(page, folder, "evidence")
    page.locator("#gaps button").last.click()
    expect(page.locator("#detail-title")).to_have_text("Work 06")
    expect(page.locator("#details")).to_contain_text("no observation time")
    expect(page.locator("#details")).to_be_focused()
    page.select_option("#filter", label="Missing time")
    expect(page.locator("#records tbody tr")).to_have_count(1)
    page.select_option("#filter", label="Fresh evidence")
    expect(page.locator("#records tbody tr")).to_have_count(5)
    category(page, "sessions")
    inspect(page, '#records [data-id="2"]', "Session 02")
    expect(page.locator("#details")).to_contain_text("No fresh pool attribution")
    inspect(page, '#records [data-id="5"]', "Session 05")
    expect(page.locator("#details")).to_contain_text("Not seen")
    category(page, "pools")
    inspect(page, '#records [data-id="2"]', "Pool 02")
    expect(page.locator("#details")).to_contain_text("0 of 2")
    expect(page.locator("#details")).to_contain_text("Available")
    inspect(page, '#records [data-id="3"]', "Pool 03")
    expect(page.locator("#details")).to_contain_text("Connected")
    expect(page.locator("#details")).to_contain_text("Unavailable")
    shot(page, folder, "pools")
    page.select_option("#filter", label="Disconnected")
    expect(page.locator("#records tbody tr")).to_have_count(1)
    expect(page.locator("#detail-title")).to_have_text("Pool 04")
    page.select_option("#filter", label="Stale evidence")
    expect(page.locator("#details")).to_be_hidden()
    page.get_by_role("button", name="Show all readings").click()
    expect(page.locator("#records tbody tr")).to_have_count(4)

    category(page, "work")
    page.select_option("#filter", label="Unknown")
    expect(page.locator("#records tbody tr")).to_have_count(2)
    page.select_option("#filter", label="Stalled")
    expect(page.locator("#records tbody tr")).to_have_count(1)
    page.select_option("#phase", "1")
    expect(page.locator("#categories")).to_contain_text("0 stalled")
    expect(page.locator("#records")).not_to_contain_text("Stalled")
    for index, message in [(2, "Evidence expired"), (3, "Source lost"), (4, "Awaiting a new revision")]:
        page.select_option("#phase", str(index))
        expect(page.locator("#records")).to_contain_text(message)
        expect(page.locator("#records table")).to_have_count(0)
        expect(page.locator("#rev")).to_contain_text("Last revision")
        expect(page.locator("#details")).to_be_hidden()
        expect(page.locator("#details")).to_be_empty()
        expect(page.locator("#categories strong")).to_have_text(["Unknown"] * 4)
        expect(page.locator("#gaps")).to_be_empty()
        expect(page.locator("#evidence-open")).to_be_disabled()
        expect(page.locator("#stations button:disabled")).to_have_count(3)
        expect(page.locator(".station-state")).to_have_text(["Unknown"] * 3)
        check_layout(page)
    shot(page, folder, "reconnecting")
    page.get_by_role("button", name="View restored exercise").click()
    expect(page.locator("#rev")).to_have_text("Source 01 · Revision 42")
    expect(page.locator("#records")).to_contain_text("Healthy")
    expect(page.locator("#categories")).to_contain_text("3 / 3")
    expect(page.locator("#categories")).to_contain_text("0 stalled")
    page.select_option("#phase", "0")
    expect(page.locator("#categories")).to_contain_text("1 stalled")
    print("PASS keyboard, guide, three nodes, pool attribution, filters, expiry, disconnect, reconnect, recovery")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path, help="Optional output directory for exercise screenshots")
    args = parser.parse_args()
    errors, requests = [], []
    with entry() as url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
        print(browser.version)
        try:
            def tab(**options):
                context = browser.new_context(**options)
                def local_only(route):
                    if route.request.url.startswith(url):
                        route.continue_()
                    else:
                        errors.append("Nonlocal request")
                        route.abort()
                context.route("**/*", local_only)
                page = context.new_page()
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
                page.on("request", lambda request: requests.append(request.url))
                page.set_default_timeout(5000)
                return page

            main_page = tab(viewport={"width": 1440, "height": 990})
            main_page.goto(url)
            core(main_page, args.screenshots)
            sizes = [(320, 568), (360, 800), (390, 844), (568, 320), (630, 800), (631, 900),
                     (768, 1024), (850, 900), (851, 820), (910, 820), (1280, 720), (1920, 1080)]
            for width, height in sizes:
                main_page.set_viewport_size({"width": width, "height": height})
                for group in ["nodes", "sessions", "pools", "work"]:
                    category(main_page, group)
                    check_layout(main_page)
            print("PASS", len(sizes), "viewports across 4 record types")

            mobile = tab(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True,
                         reduced_motion="reduce")
            mobile.goto(url)
            check_layout(mobile)
            shot(mobile, args.screenshots, "mobile")
            expect(mobile.get_by_role("table", name="Work signals")).to_be_visible()
            expect(mobile.get_by_role("columnheader", name="Lane evidence")).to_have_count(1)
            expect(mobile.get_by_role("combobox", name="Filter readings")).to_be_visible()
            mobile.get_by_role("button", name="Inspect Work 04").tap()
            expect(mobile.locator("#details")).to_be_focused()
            mobile.locator(".return").tap()
            expect(mobile.locator('#records [data-id="4"]')).to_be_focused()
            mobile.locator('.station[data-slot="3"]').tap()
            expect(mobile.locator("#detail-title")).to_have_text("Node 03 · Linux")
            mobile.emulate_media(forced_colors="active")
            check_layout(mobile)
            print("PASS touch emulation, return to selected row, reduced motion and forced-color layout")

            standalone = tab(viewport={"width": 1440, "height": 990}, offline=True)
            html = subprocess.check_output(
                ["node", "--input-type=module", "-e",
                 "import {bundle} from './bundle.mjs';process.stdout.write(bundle())"], cwd=ROOT,
            ).decode("utf-8")
            before = len(requests)
            standalone.set_content(html)
            core(standalone, None)
            assert len(requests) == before, "Single-file example requested a resource"
            print("PASS offline bundled HTML through in-memory document, no resource requests")
            assert not errors, errors
            assert all(request.startswith(url) for request in requests)
            print("PASS no browser errors, all preview requests stayed on loopback")
        finally:
            browser.close()


if __name__ == "__main__":
    main()
