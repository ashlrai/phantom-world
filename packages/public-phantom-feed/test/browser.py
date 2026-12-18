"""Offline tests. Every --refresh here has fetch replaced before loading the CLI."""
import datetime
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    cwd = Path(temp)
    for source in [*root.glob("*.mjs"), root / "board.html"]:
        shutil.copyfile(source, cwd / source.name)
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    errors = []
    at = datetime.datetime(2026, 12, 17, 23, 0, 0, tzinfo=datetime.timezone.utc)
    ms = int(at.timestamp() * 1000)

    def run_cli(condition):
        code = """
        import {job} from './fixture.mjs';
        Date.now = () => %d;
        globalThis.fetch = async () => new Response(JSON.stringify({...job,conclusion:'%s'}),{
          status:%d, headers:{'content-type':'application/json',date:new Date(Date.now()).toUTCString()}
        });
        """ % (ms, condition, 429 if condition == "limited" else 200)
        (cwd / "mock.mjs").write_text(code, encoding="utf-8")
        mode = "--exercise" if condition == "fixture" else "--refresh"
        result = subprocess.run(["node", "--import", "./mock.mjs", "cli.mjs", mode],
                                cwd=cwd, capture_output=True, text=True, check=False)
        assert result.returncode == (1 if condition == "limited" else 0), result.stderr
        row = json.loads(result.stdout)
        html = cwd / ("exercise.html" if mode == "--exercise" else "public-ci.html")
        return row, html.read_text(encoding="utf-8")

    for case in ["fixture", "success", "failure", "skipped", "cancelled", "limited"]:
        row, html = run_cli(case)
        page = browser.new_page(offline=True)
        page.clock.install(time=at)
        page.on("request", lambda request: errors.append(request.url))
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.set_content(html)
        assert not errors, errors
        assert page.locator("h1").inner_text() == "Public CI observation"
        assert page.locator("#head").inner_text() == row["subject"]["head"]
        assert page.locator("#job").inner_text() == str(row["subject"]["job"])
        assert ("Synthetic fixture" in page.locator("#source").inner_text()) == (case == "fixture")
        status = page.locator("body").get_attribute("data-state")
        assert status == {"limited": "unknown", "fixture": "success"}.get(case, case), status
        page.locator("summary").press("Enter")
        assert page.locator("#api").is_visible()
        for width in [320, 390, 800, 1320]:
            page.set_viewport_size({"width": width, "height": 920})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (case, width)
        page.clock.fast_forward(61000)
        if case == "fixture":
            assert page.locator("#verdict").inner_text() == "Job · success"
        else:
            assert page.locator("#verdict").inner_text() == "Unknown"
            assert ("limited" if case == "limited" else "expired") in page.locator("#detail").inner_text()
        assert not errors, errors
        page.close()
    print("PASS", browser.version, "6 CLI outputs, expiry, keyboard, 4 widths, zero requests or errors")
    browser.close()
