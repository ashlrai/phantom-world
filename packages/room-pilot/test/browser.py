"""Run from the checkout. Two fresh Chromium processes, no external website."""
from contextlib import ExitStack
import json
import os
from pathlib import Path
import signal
import subprocess
from tempfile import TemporaryDirectory
from time import monotonic

from playwright.sync_api import expect, sync_playwright

from local_browser import open_page

CLI = ["node", str(Path(__file__).resolve().parents[1] / "cli.js")]


def launch(folder):
    before = monotonic()
    service = subprocess.Popen([*CLI, "start", folder], stdout=subprocess.PIPE, text=True)
    try:
        urls = json.loads(service.stdout.readline())
        assert set(urls) == {"rook", "dawn"} and len(set(urls.values())) == 2
        assert all(url.startswith("https://127.0.0.1:") for url in urls.values())
        print(f"Ready in {1000 * (monotonic() - before):.0f} ms")
        return service, urls
    except BaseException:
        service.kill()
        service.wait(timeout=10)
        raise


def stop(service, hard=False):
    assert service.poll() is None, "Service exited early"
    status = Path(f"/proc/{service.pid}/status")
    if status.exists():
        peak = next(line for line in status.read_text().splitlines() if line.startswith("VmHWM:"))
        ticks = status.with_name("stat").read_text().rsplit(")", 1)[1].split()
        cpu = (int(ticks[11]) + int(ticks[12])) / os.sysconf("SC_CLK_TCK")
        print(f"Node CPU {cpu:.2f}s, {peak}")
    if hard:
        service.kill()
    else:
        service.terminate()
    code = service.wait(timeout=10)
    expected = (-signal.SIGKILL if hard else 0) if os.name == "posix" else 1
    assert code == expected, f"Unexpected service exit {code}"


def run(folder, driver, stack):
    subprocess.run([*CLI, "init", folder], check=True)
    service, urls = launch(folder)
    try:
        errors, navigations = [], []

        def player(subject, chief, width):
            origin = urls[subject]
            tab = open_page(driver, stack, folder / "loopback.pem", origin, width)
            tab.add_init_script("localStorage.setItem('yard:render','atlas')")
            tab.on("pageerror", lambda error: errors.append(str(error)))
            tab.on("framenavigated", lambda frame: navigations.append(tab) if frame == tab.main_frame else None)
            response = tab.goto(origin)
            assert response.security_details()["protocol"] == "TLS 1.3"
            proof = (folder / (subject + ".key")).read_text().strip()
            tab.fill("#memberKey", proof)
            tab.fill("#name", subject.title())
            tab.fill("#chief", chief)
            tab.click("#enter")
            expect(tab.locator("#mission h2")).to_be_visible()
            assert tab.url == origin + "/"
            return tab

        # Use the browser's authenticated HTTPS connection and certificate checks
        # for assertions as well as gameplay. No second trust configuration.
        def api(tab, body=None):
            return tab.evaluate("""async body => {
                const headers = {Authorization: 'Bearer ' + sessionStorage.getItem('phantom-world:member:v1')};
                const response = body
                    ? await fetch('/api/command', {method: 'POST', body: JSON.stringify(body),
                        headers: {...headers, 'Content-Type': 'application/json'}})
                    : await fetch('/api/state', {headers});
                if (!response.ok) throw Error('Unexpected response ' + response.status);
                return response.json();
            }""", body)

        crew = [player("rook", "Flux", 1260), player("dawn", "Quill", 390)]
        a, b = crew

        def both():
            for tab in (a, b):
                expect(tab.locator("#count")).to_have_text("2/2", timeout=15000)
            left, right = [api(tab) for tab in crew]
            assert left["seat"] == 0 and right["seat"] == 1
            for field in ("roomId", "epoch", "revision", "game", "evidence", "mirror"):
                assert left[field] == right[field], field
            assert left["mirror"]["status"] == "unknown" and left["mirror"]["authority"] == "none"
            assert all(frame["authority"] == "none" for frame in left["evidence"]["frames"])
            return left

        def restart(hard):
            nonlocal service
            prior = both()
            previous, service = service, None
            stop(previous, hard)
            for tab in (a, b):
                expect(tab.locator("#mission h2")).to_have_text("Signals unknown", timeout=10000)
            service, rebound = launch(folder)
            assert rebound == urls
            recovered = both()
            assert prior["epoch"] != recovered["epoch"]
            for field in ("roomId", "revision", "evidence"):
                assert prior[field] == recovered[field], field
            for field in ("handoff", "score", "step", "paired"):
                assert prior["game"][field] == recovered["game"][field], field

        assert [p["chief"] for p in both()["players"]] == ["Flux", "Quill"]
        choices = ["Claim route", "Power the rail", "Hold for signal", "Keep it locked", "Release carrier"]
        for step, choice in enumerate(choices):
            captain, scout = (a, b) if step % 2 == 0 else (b, a)
            if step:
                take = captain.get_by_role("button", name="Accept handoff", exact=True)
                expect(take).to_be_visible()
                if step == 2:
                    restart(True)
                    for tab in (a, b):
                        tab.click("#lens")
                        expect(tab.locator("#content")).to_contain_text("Relay · unknown")
                        tab.click("#dismiss")
                    assert both()["evidence"]["frames"][-1]["status"] == "unknown"
                pending = both()
                assert pending["game"]["handoff"]["acceptedAt"] is None
                take.click()
                expect(take).not_to_be_visible()
                if step == 2:
                    restart(False)
                settled = both()
                receipt = settled["game"]["handoff"]
                assert receipt["id"] == pending["game"]["handoff"]["id"]
                assert receipt["acceptedRevision"] == settled["revision"] == pending["revision"] + 1
                assert receipt["to"] == step % 2 and receipt["acceptedAt"]
                assert settled["evidence"] == pending["evidence"]
                retry = api(captain, {"type": "accept", "id": receipt["id"]})
                assert retry["receipt"] == receipt
                assert both()["revision"] == settled["revision"]
            expect(captain.locator("#mission small")).to_contain_text("Your switch")
            captain.keyboard.press("e")
            scout.keyboard.press("e")
            expect(scout.locator("#mission")).to_contain_text("Link armed", timeout=10000)
            captain.get_by_role("button", name=choice, exact=True).click()
        for tab in (a, b):
            expect(tab.locator("#mission")).to_contain_text("500 / 500")
        final = both()
        assert final["revision"] == 9 and final["game"]["paired"] == list(range(5))
        assert final["evidence"]["frames"][-1]["commit"] == "90d71f5cd4aba3c1d2cd7fef645094e900983418"
        b.click("#crew")
        b.get_by_role("button", name="Sign out", exact=True).click()
        expect(a.locator("#count")).to_have_text("1/2")
        assert navigations == [a, b] and not errors
        print("PASS two local browsers, two restarts, four idempotent receipts, stale Relay, 500/500")
    finally:
        if service is not None:
            stop(service)
    print("SQLite bytes after shutdown", (folder / "switchyard.sqlite").stat().st_size)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with Python assertions enabled")
    with TemporaryDirectory() as temp, sync_playwright() as driver, ExitStack() as stack:
        started = monotonic()
        run(Path(temp) / "synthetic", driver, stack)
        print(f"Walkthrough elapsed {monotonic() - started:.2f}s")
