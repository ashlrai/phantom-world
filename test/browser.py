"""Two separate browser profiles on a throwaway local server. Optional dev test."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import sync_playwright, expect


def check(browser, url, captures, atlas, economy):
    errors = []

    def page(width=1330, height=840):
        context = browser.new_context(viewport=dict(width=width, height=height))
        if atlas:
            context.add_init_script("localStorage.setItem('yard:render','atlas')")
        elif economy:
            context.add_init_script("localStorage.setItem('yard:render','economy')")
        tab = context.new_page()
        tab.on("pageerror", lambda e: errors.append(str(e)))
        tab.set_default_timeout(12000)
        tab.goto(url)
        tab.locator("#paint button").first.wait_for()
        expect(tab.locator("#yard")).to_have_attribute("data-renderer","atlas" if atlas else "webgl2")
        return tab

    def shot(tab, name):
        if captures:
            tab.wait_for_timeout(350)
            tab.screenshot(path=captures / (name + ".png"))

    a = page()
    shot(a, "lobby")
    a.fill("#name", "Ari")
    a.fill("#chief", "Vega")
    a.select_option("#shell", "Moth")
    a.click("#enter")
    a.click("#showKey")
    key = a.locator("#content .key").inner_text()
    a.click("#dismiss")
    b = page(390, 844)
    shot(b, "mobile-lobby")
    b.click('[data-mode="join"]')
    b.fill("#key", key)
    b.fill("#name", "Mae")
    b.fill("#chief", "Atlas")
    b.select_option("#shell", "Orb")
    b.click("#enter")
    expect(b.locator("#count")).to_have_text("2/2")
    expect(a.locator("#count")).to_have_text("2/2")
    expect(a.locator("#showKey")).not_to_be_visible()
    shot(a, "duo")
    shot(b, "mobile-duo")
    b.click("#crew")
    expect(b.locator("#content")).to_contain_text("Vega / Moth")
    expect(b.locator("#content")).to_contain_text("Atlas / Orb")
    b.click("#dismiss")
    a.click("#ping")
    expect(b.locator("#toast")).to_contain_text("Ari marked Intake")

    def command(kind):
        return a.expect_response(lambda r: r.url == url + "api/command" and r.request.post_data_json["type"] == kind)

    with command("walk") as walk:
        a.keyboard.down("ArrowRight")
    with command("halt") as halt:
        a.keyboard.up("ArrowRight")
    assert walk.value.ok and halt.value.ok
    a.click("#comms")
    a.get_by_role("button", name="On my way").click()
    expect(b.locator("#toast")).to_contain_text("Ari · On my way")
    for i, action in enumerate(["Claim route", "Power the rail", "Hold for signal", "Keep it locked", "Release carrier"]):
        player, witness = (a, b) if not i % 2 else (b, a)
        expect(player.locator("#mission small")).to_contain_text("Your switch")
        expect(witness.locator("#mission small")).not_to_contain_text("Your switch")
        if i==0:
            player.locator("#mission .primary").click()
        witness.locator("#mission .primary").click()
        expect(witness.locator("#mission .teamwork")).to_contain_text("Link armed",timeout=9000)
        option = player.get_by_role("button", name=action, exact=True)
        option.wait_for()
        if i == 2:
            b.reload()
            expect(b.locator("#count")).to_have_text("2/2")
            expect(b.locator("#mission")).to_contain_text("61s")
            a.keyboard.press("Shift")
            expect(a.locator("#content")).to_contain_text("unknown")
            shot(a, "shift")
            a.locator(".timeline button").first.click()
            expect(a.locator("#content")).to_contain_text("queued")
            expect(b.locator("#mission")).to_contain_text("61s")
            expect(a.locator(".timeline button").last).to_be_disabled()
            a.keyboard.press("Shift")
            a.get_by_role("button", name="Assume idle").click()
            expect(a.locator("#mission .error")).to_be_visible()
            expect(b.locator("#mission .error")).to_be_visible()
        shot(player, "switch-" + str(i))
        option.click()
        expect(player.locator("#mission h2")).not_to_have_text(
            ["Claim the signal", "Catch the pulse", "Cross the dead zone", "Split the light", "Light the crossing"][i])
    for tab in (a, b):
        expect(tab.locator("#mission")).to_contain_text("480 / 500")
        expect(tab.locator("#mission")).to_contain_text("Perfect relay")
        expect(tab.locator("#mission h2")).to_have_text("The line is alight")
    shot(a, "chapter")
    a.get_by_role("button",name="See receipts").click()
    a.locator("#content summary").click()
    expect(a.locator("#content")).to_contain_text("90d71f5cd4aba3c1d2cd7fef645094e900983418")
    a.click("#dismiss")
    a.get_by_role("button", name="Replay", exact=True).click()
    expect(b.locator("#mission h2")).to_have_text("Claim the signal")
    b.click("#crew")
    b.get_by_role("button", name="Disconnect…", exact=True).click()
    b.get_by_role("button", name="Leave room", exact=True).click()
    expect(b.locator("#entry")).to_be_visible()
    expect(a.locator("#count")).to_have_text("1/2")
    a.click("#crew")
    a.get_by_role("button", name="Replace offline seat…").click()
    a.get_by_role("button", name="Reopen seat", exact=True).click()
    a.click("#showKey")
    fresh=a.locator("#content .key").inner_text()
    assert fresh!=key
    a.click("#dismiss")
    b.click('[data-mode="join"]')
    b.fill("#key", fresh)
    b.fill("#name","Orion")
    b.click("#enter")
    expect(a.locator("#count")).to_have_text("2/2")
    a.click("#crew")
    expect(a.locator("#content")).to_contain_text("Orion")
    expect(a.locator("#content")).not_to_contain_text("Mae")
    a.get_by_role("button", name="Close room…", exact=True).click()
    a.get_by_role("button", name="Close room", exact=True).click()
    for tab in (a, b):
        expect(tab.locator("#entry")).to_be_visible()
    assert not errors, errors
    print("PASS · desktop + phone-sized Chromium profiles · five handoffs · wrong answer · reload · replay · close")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--captures", type=Path)
    parser.add_argument("--atlas", action="store_true")
    parser.add_argument("--economy", action="store_true")
    args = parser.parse_args()
    if args.captures:
        args.captures.mkdir(exist_ok=True, parents=True)
    server = subprocess.Popen(["node", "--input-type=module", "-e", """
        import {makeServer} from './server/http.js';
        const {server} = makeServer();
        server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
    """], stdout=subprocess.PIPE, text=True, cwd=Path(__file__).resolve().parents[1])
    try:
        url = "http://127.0.0.1:" + str(int(server.stdout.readline())) + "/"
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
            try:
                check(browser, url, args.captures, args.atlas, args.economy)
            finally:
                browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)


if __name__ == "__main__":
    main()
