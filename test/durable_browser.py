"""Run two Chromium processes against a real loopback service across restarts."""
import argparse
from contextlib import ExitStack
from pathlib import Path
import os
import re
import shutil
import signal
import subprocess
import tempfile

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def stop(server, force=False):
    early = server.poll()
    if early is not None:
        raise AssertionError(f"Room process exited before stop was requested ({early})")
    if os.name == "posix":
        # npm is the process-group leader. The Node test checks the child
        # service's own graceful exit independently of this wrapper.
        sig = signal.SIGKILL if force else signal.SIGTERM
        os.killpg(server.pid, sig)
        expected = {-sig} if force else {-sig, 128 + sig, 0}
    else:
        server.terminate()  # On Windows kill() is also TerminateProcess.
        expected = {1}  # Windows TerminateProcess
    code = server.wait(timeout=12)
    if code not in expected:
        raise AssertionError(f"Unexpected room process exit ({code})")


def launch(directory, observer_args, port=0):
    # npm.cmd does not own a portable process group. Keep direct CLI coverage
    # on Windows and exercise npm start on POSIX.
    prefix = ["npm", "start", "--"] if os.name == "posix" else ["node", "server/main.js"]
    server = subprocess.Popen(
        [*prefix, "--room-dir", directory, *observer_args],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        env={**os.environ, "PORT": str(port), "PHANTOM_WORLD_OBSERVER_DIR": str(directory)},
        text=True,
        start_new_session=os.name == "posix",
    )
    for line in server.stdout:
        match = re.search(r"http://127\.0\.0\.1:(\d+)", line)
        if match:
            return server, int(match.group(1))
    if server.poll() is None:
        stop(server)
    raise RuntimeError("The room server did not start.")


def write_exercise(path, revision, phase):
    # Synthetic only. The host selects this file independently of the browser.
    src = "import {example} from './fixtures/observation.js';"
    src += f"console.log(JSON.stringify(example(Date.now(),{revision},{phase})))"
    temp = path.with_suffix(".next")
    temp.write_bytes(subprocess.check_output(["node", "--input-type=module", "-e", src], cwd=ROOT))
    temp.replace(path)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sound", action="store_true", help="Audit opt-in audio across saved handoffs")
    parser.add_argument("--context-loss", action="store_true", help="Require WebGL 2 and WEBGL_lose_context")
    parser.add_argument("--captures", type=Path, help="Capture only the synthetic game, never the sign-in form")
    args = parser.parse_args()
    if args.sound:
        from sound_browser import PROBE

    def shot(tab, name):
        if args.captures:
            args.captures.mkdir(parents=True, exist_ok=True)
            expect(tab.locator("#entry")).not_to_be_visible()
            tab.screenshot(path=args.captures / (name + ".png"))

    with tempfile.TemporaryDirectory(prefix="paired-world-") as directory:
        setup = subprocess.check_output(
            ["node", "scripts/provision-room.js", directory], cwd=ROOT, text=True
        )
        owner_key, peer_key = re.findall(r"key\s+([A-Za-z0-9_-]{43})", setup)
        room_id = re.search(r"Room ID\s+([a-f0-9-]{36})", setup).group(1)
        observation = Path(directory) / "synthetic.json"
        write_exercise(observation, 1, 1)
        observer_args = ["--observe", str(observation), "--observe-room", room_id]
        server, port = launch(directory, observer_args)
        url = f"http://127.0.0.1:{port}/"
        try:
            with sync_playwright() as driver, ExitStack() as stack:
                errors, navigations = [], []

                def player(key, name, width):
                    browser = driver.chromium.launch(
                        args=["--mute-audio"],
                        executable_path=os.getenv("CHROMIUM") or shutil.which("chromium")
                    )
                    stack.callback(browser.close)
                    tab = browser.new_page(viewport={"width": width, "height": 844})
                    if args.sound:
                        tab.add_init_script(PROBE)
                    if not args.context_loss:
                        tab.add_init_script("localStorage.setItem('yard:render','atlas')")
                    tab.set_default_timeout(20000)
                    if args.context_loss:
                        expect.set_options(timeout=15000)
                    tab.on("pageerror", lambda e: errors.append(str(e)))
                    tab.on("framenavigated", lambda frame: navigations.append(tab) if frame == tab.main_frame else None)
                    tab.goto(url)
                    expect(tab.locator("#modes")).not_to_be_visible()
                    kind = "webgl2" if args.context_loss else "atlas"
                    expect(tab.locator("#yard")).to_have_attribute("data-renderer", kind, timeout=15000)
                    tab.fill("#memberKey", key)
                    tab.fill("#name", name)
                    tab.fill("#chief", name + "Chief")
                    tab.click("#enter")
                    expect(tab.locator("#mission h2")).to_be_visible()
                    assert key not in tab.url
                    return tab

                a = player(owner_key, "Rook", 1250)
                expect(a.locator("#mission h2")).to_have_text("Waiting for your partner")
                b = player(peer_key, "Dawn", 1140 if args.context_loss else 390)
                crew = [(a, owner_key), (b, peer_key)]

                def shared_state():
                    states = []
                    for tab, key in crew:
                        response = tab.request.get(url + "api/state", headers={"Authorization": "Bearer " + key})
                        assert response.status == 200
                        states.append(response.json())
                    x, y = states
                    assert x["seat"] == 0 and y["seat"] == 1
                    for field in ["roomId", "epoch", "revision", "game", "evidence", "mirror"]:
                        assert x[field] == y[field], field
                    assert x["roomId"] == room_id
                    return x

                expect(a.locator("#count")).to_have_text("2/2")

                def bells(expected):
                    for tab, _ in crew:
                        assert tab.evaluate("window.audioAudit.starts").count(0.69) == expected
                        if not expected:
                            expect(tab.locator(".sound-caption.verified")).to_have_count(0)

                def opt_in():
                    for tab, _ in crew:
                        speaker = tab.locator("#sound")
                        expect(speaker).to_have_attribute("aria-pressed", "false")
                        previous = tab.evaluate("window.audioAudit.starts")
                        speaker.click()
                        expect(speaker).to_have_attribute("aria-pressed", "true")
                        assert tab.evaluate("window.audioAudit.starts") == previous + [12]

                def repeat_accept(saved):
                    tab, key = crew[saved["to"]]
                    before = shared_state()
                    reply = tab.request.post(url + "api/command", headers={"Authorization": "Bearer " + key},
                                             data={"type": "accept", "id": saved["id"]})
                    assert reply.ok and reply.json()["receipt"] == saved
                    after = shared_state()
                    for field in ["revision", "events", "game", "evidence"]:
                        assert before[field] == after[field], field

                if args.sound:
                    for tab, _ in crew:
                        assert tab.evaluate("window.audioAudit.count") == 0
                    opt_in()
                    print("PASS · both signed-in members silent until explicit speaker activation")

                def restart(force):
                    nonlocal server
                    previous, server = server, None
                    stop(previous, force)
                    for tab in (a, b):
                        expect(tab.locator("#mission h2")).to_have_text("Signals unknown", timeout=10000)
                    server, _ = launch(directory, observer_args, port)
                    for tab in (a, b):
                        expect(tab.locator("#count")).to_have_text("2/2", timeout=10000)
                    if args.sound:
                        for tab, _ in crew:
                            audit = tab.evaluate("window.audioAudit")
                            assert audit["closed"] == audit["count"]
                            expect(tab.locator(".sound-caption.verified")).not_to_be_visible()
                        opt_in()
                        print("PASS · silent reconnect after", "forced" if force else "graceful",
                              "stop · fresh opt-in starts ambience alone")

                def stale_relay():
                    write_exercise(observation, 2, 2)
                    for tab, _ in crew:
                        expect(tab.locator("#feed")).to_have_text("Exercise · unknown", timeout=9500)
                        tab.click("#lens")
                        expect(tab.locator("#content")).to_contain_text("Relay · unknown")
                        expect(tab.locator("#content")).to_contain_text("61s")
                    original = shared_state()
                    assert original["mirror"]["status"] == "unknown"
                    assert original["evidence"]["frames"][-1]["status"] == "unknown"
                    assert original["game"]["handoff"]["acceptedAt"] is None
                    if args.context_loss:
                        shot(a, "01-before-context-loss")
                        lost = a.locator("#yard").evaluate("""canvas => {
                            const ext = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
                            if (!ext) return false;
                            ext.loseContext();
                            return true;
                        }""")
                        assert lost, "This browser does not provide WEBGL_lose_context"
                        expect(a.locator("#yard")).to_have_attribute("data-renderer", "atlas")
                        expect(b.locator("#yard")).to_have_attribute("data-renderer", "webgl2")
                        for tab, _ in crew:
                            expect(tab.locator("#sheet")).to_be_visible()
                            expect(tab.locator("#content")).to_contain_text("Relay · unknown")
                        shot(a, "02-shift-on-map")
                        shot(b, "03-shift-in-3d")
                        assert shared_state()["game"] == original["game"]
                    for tab, _ in crew:
                        tab.click("#dismiss")
                    return original

                choices = ["Claim route", "Power the rail", "Hold for signal", "Keep it locked", "Release carrier"]
                for step, choice in enumerate(choices):
                    captain, scout = (a, b) if step % 2 == 0 else (b, a)
                    if step:
                        take = captain.get_by_role("button", name="Accept handoff", exact=True)
                        expect(take).to_be_visible()
                        if step == 1:
                            restart(True)
                            expect(take).to_be_visible()
                        if step == 2:
                            stale = stale_relay()
                            if args.sound:
                                for tab, _ in crew:
                                    assert tab.evaluate("window.audioAudit.starts")[-1] == 0.365
                                    expect(tab.locator("#sound")).to_have_attribute("aria-pressed", "true")
                                bells(0)
                        if step == 3 and args.sound:
                            bells(1)
                            restart(False)
                            expect(take).to_be_visible()
                            repeat_accept(receipt)
                            bells(1)
                        take.click()
                        expect(take).not_to_be_visible(timeout=10000)
                        if args.sound:
                            repeat_accept(shared_state()["game"]["handoff"])
                            bells(int(step > 2))
                        if step == 2:
                            settled = shared_state()
                            receipt = settled["game"]["handoff"]
                            assert receipt["id"] == stale["game"]["handoff"]["id"]
                            assert receipt["acceptedRevision"] == stale["revision"] + 1
                            assert receipt["acceptedAt"] and receipt["to"] == 0
                            assert settled["game"]["score"] == stale["game"]["score"] == 200
                            assert settled["mirror"]["status"] == "unknown"
                            assert settled["evidence"] == stale["evidence"]
                            shot(a, "04-receiver-after-acceptance")
                            shot(b, "05-partner-after-acceptance")
                            print("PASS · Relay at 61s · matching accepted receipt · unknown observer · score 200")
                        if step == 1:
                            restart(False)
                            expect(captain.locator("#mission h2")).to_have_text("Catch the pulse")
                    expect(captain.locator("#mission small")).to_contain_text("Your switch")
                    captain.keyboard.press("e")
                    scout.keyboard.press("e")
                    expect(scout.locator("#mission")).to_contain_text("Link armed", timeout=10000)
                    captain.get_by_role("button", name=choice, exact=True).click()
                    if step == 2:
                        expect(b.get_by_role("button", name="Accept handoff", exact=True)).to_be_visible()
                        if args.sound:
                            for tab, _ in crew:
                                expect(tab.locator("#toast .verified")).to_contain_text("Public replay · Fast gate passed")
                            bells(1)
                        passed = shared_state()
                        assert passed["game"]["score"] == 300 and passed["game"]["step"] == 3
                        assert passed["revision"] == receipt["acceptedRevision"] + 1
                        assert passed["mirror"]["status"] == "unknown"
                        if args.context_loss:
                            print("PASS · WebGL context lost with Shift open · map receiver played · peer stayed in 3D · one award")
                for tab in (a, b):
                    expect(tab.locator("#mission")).to_contain_text("500 / 500")
                    expect(tab.locator("#mission")).to_contain_text("Perfect relay")
                    assert navigations.count(tab) == 1, "Unexpected page reload"
                final = shared_state()
                assert final["game"]["paired"] == list(range(5))
                assert final["revision"] == 9 and final["game"]["score"] == 500
                merge = final["evidence"]["frames"][-1]["commit"]
                assert merge == "90d71f5cd4aba3c1d2cd7fef645094e900983418"
                if args.context_loss:
                    expect(a.locator("#yard")).to_have_attribute("data-renderer", "atlas")
                    expect(b.locator("#yard")).to_have_attribute("data-renderer", "webgl2")
                shot(a, "06-finish-receiver")
                shot(b, "07-finish-partner")
                for tab, _ in crew:
                    tab.get_by_role("button", name="See receipts").click()
                    tab.locator("#content summary").click()
                    expect(tab.locator("#content")).to_contain_text(merge)
                    tab.locator("#content code").last.scroll_into_view_if_needed()
                    shot(tab, "08-receiver-merge" if tab == a else "09-partner-merge")
                    tab.click("#dismiss")
                print("PASS · both browsers display the same public merge · revision 9 · no page reload")
                a.get_by_role("button", name="Replay", exact=True).click()
                expect(b.locator("#mission h2")).to_have_text("Claim the signal")
                if args.sound:
                    repeat_accept(receipt)
                    bells(1)
                b.click("#crew")
                b.get_by_role("button", name="Sign out", exact=True).click()
                expect(a.locator("#count")).to_have_text("1/2")
                b.fill("#name", "Changed")
                b.fill("#memberKey", peer_key)
                b.click("#enter")
                expect(a.locator("#count")).to_have_text("2/2")
                if args.sound:
                    expect(b.locator("#sound")).to_have_attribute("aria-pressed", "false")
                    bells(1)
                    print("PASS · one 690 ms replay bell per member through duplicate accepts, restart, replay and return")
                b.click("#crew")
                expect(b.locator("#content")).to_contain_text("DawnChief")
                expect(b.locator("#content")).not_to_contain_text("Changed")
                assert navigations == [a, b], "Unexpected page navigation"
                assert not errors, errors
                print("PASS · separate browsers · hard and graceful restart · four handoffs · 500/500 · replay · sign in again")
        finally:
            if server is not None:
                stop(server)


if __name__ == "__main__":
    main()
