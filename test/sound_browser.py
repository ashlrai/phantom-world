"""Optional speaker-free chapter check. Only loopback traffic and synthetic solo rooms."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import expect, sync_playwright


# Keep the actual Web Audio graph. Observe scheduled source durations, bed
# ramps and pan without reading any media, network payloads or seat credentials.
PROBE = """
const audit = window.audioAudit = {count:0, starts:[], levels:[], pans:[], closed:0};
const Native = window.AudioContext;
window.AudioContext = class extends Native {
  constructor(options) {
    if (audit.deny) throw new DOMException('Denied', 'NotAllowedError');
    super(options);
    audit.count++;
    window.suspendOutput = () => this.suspend();
  }
  resume() {
    if (audit.pending) return new Promise(resolve => { window.finishResume = resolve; });
    return super.resume();
  }
  createBufferSource() {
    const source = super.createBufferSource(), start = source.start.bind(source);
    source.start = (...args) => {
      if (audit.broken && !source.loop) throw new Error('Simulated output interruption');
      audit.starts.push(+source.buffer.duration.toFixed(3));
      return start(...args);
    };
    return source;
  }
  createGain() {
    const node = super.createGain(), ramp = node.gain.linearRampToValueAtTime.bind(node.gain);
    node.gain.linearRampToValueAtTime = (v, t) => {
      audit.levels.push(v);
      document.documentElement.dataset.lastRamp = v;
      return ramp(v, t);
    };
    return node;
  }
  createStereoPanner() {
    const node = super.createStereoPanner(), set = node.pan.setValueAtTime.bind(node.pan);
    node.pan.setValueAtTime = (v, t) => { audit.pans.push(v); return set(v, t); };
    return node;
  }
  close() {
    document.documentElement.dataset.graphsClosed = ++audit.closed;
    return super.close();
  }
};
"""


def exercise(browser, url, renderer, captures):
    errors = []
    mixer_requests = []

    def check_request(req):
        if not req.url.startswith(url):
            errors.append("unexpected origin")
        if req.url == url + "yard-mixer.js":
            mixer_requests.append(req.url)

    def page(width, height):
        context = browser.new_context(viewport=dict(width=width, height=height),
                                      has_touch=width < 600, reduced_motion="reduce")
        context.add_init_script(PROBE + f"localStorage.setItem('yard:render','{renderer}')")
        p = context.new_page()
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.on("request", check_request)
        p.set_default_timeout(15000)
        p.goto(url)
        expect(p.locator("#yard")).to_have_attribute("data-renderer", renderer)
        p.click('[data-mode="solo"]')
        p.click("#enter")
        p.wait_for_selector("#mission h2")
        return p

    def shot(p, name):
        if captures:
            p.screenshot(path=captures / (renderer + "-" + name + ".png"))

    def choose(p, label):
        p.get_by_role("button", name=label, exact=True).click()

    def audit(p):
        return p.evaluate("window.audioAudit")

    p = page(1280, 820)
    speaker = p.locator("#sound")
    p.evaluate("document.getElementById('sound').click()")
    expect(speaker).to_have_attribute("aria-pressed", "false")
    p.click("#help")
    p.locator("#cueVolume").evaluate("(e) => { e.value = 37; e.dispatchEvent(new Event('input')); }")
    shot(p, "controls")
    p.click("#dismiss")
    assert audit(p)["count"] == 0 and not mixer_requests
    speaker.press("Enter")
    expect(speaker).to_have_attribute("aria-pressed", "true")
    assert len(mixer_requests) == 1
    assert audit(p)["starts"] == [12] and 0.37 in audit(p)["levels"]
    p.keyboard.press("Shift")
    expect(p.locator("#sheetCue")).to_contain_text("falling tone")
    shot(p, "shift")
    assert audit(p)["starts"] == [12, 0.365]
    assert audit(p)["levels"][-1] == 0.05
    p.locator(".timeline button").first.click()
    expect(p.locator("#sheetCue")).to_have_text("")
    p.keyboard.press("Escape")
    expect(p.locator("html")).to_have_attribute("data-last-ramp", "1")
    assert audit(p)["starts"] == [12, 0.365]

    for i, choice in enumerate(["Claim route", "Power the rail", "Hold for signal"]):
        p.locator("#mission .primary").click()
        if i == 0:
            choose(p, "Mark running")
            expect(p.locator("#toast .sound-caption")).to_contain_text("Game · Intake stays closed")
            expect(p.locator("#mission .readout")).to_contain_text("queued")
            shot(p, "blocked")
            assert audit(p)["starts"][-1] == 0.44 and audit(p)["pans"][-1] < 0
        if i == 2:
            expect(p.locator("#mission")).to_contain_text("61s")
        assert 0.69 not in audit(p)["starts"]
        choose(p, choice)
        expect(p.locator("#mission .primary")).to_contain_text("Travel to")
    expect(p.locator("#toast .sound-caption")).to_contain_text("Public replay · Fast gate passed")
    expect(p.locator("#mission .readout")).to_contain_text("Merge missing")
    shot(p, "verified")
    assert audit(p)["starts"] == [12, 0.365, 0.44, 0.69] and audit(p)["pans"][-1] > 0
    # The status has pointer-events:none. A hit test alone would miss a
    # caption painted over a station name. Check the actual rectangles.
    for width, height in [(320, 568), (375, 667), (667, 375), (820, 380), (1280, 820)]:
        p.set_viewport_size(dict(width=width, height=height))
        p.evaluate("() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))")
        covered = p.evaluate("""() => {
          const r = document.getElementById('toast').getBoundingClientRect();
          if (!r.width || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)
            return ['caption outside viewport'];
          return [...document.querySelectorAll('button')].filter(button => {
            const {x, y, width:w, height:h} = button.getBoundingClientRect();
            return w && h && r.left < x+w/2 && r.right > x+w/2 && r.top < y+h/2 && r.bottom > y+h/2;
          }).map(b => b.ariaLabel || b.textContent);
        }""")
        assert not covered, (width, height, covered)
    print("PASS · active replay caption leaves controls readable at five viewport sizes")
    p.click("#lens")
    p.locator(".timeline button").nth(2).click()
    expect(p.locator("#content")).to_contain_text("unknown")
    p.locator(".timeline button").nth(3).click()
    p.keyboard.press("Shift")
    expect(p.locator("#sheet")).not_to_be_visible()
    assert audit(p)["starts"].count(0.69) == 1
    print("PASS ·", renderer, "·", audit(p))
    prior = audit(p)["starts"]
    p.evaluate("window.suspendOutput()")
    expect(speaker).to_have_attribute("aria-pressed", "false")
    expect(p.locator("html")).to_have_attribute("data-graphs-closed", "1")
    speaker.click()
    expect(speaker).to_have_attribute("aria-pressed", "true")
    assert audit(p)["starts"] == prior + [12]
    assert len(mixer_requests) == 1
    print("PASS · no mixer request before opt-in, one local module reused after audio interruption")
    print("PASS · interrupted audio requires a new gesture and resumes with ambience only")

    # A reconnected seat with the result already visible gets no bell.
    p.reload()
    expect(p.locator("#mission .readout")).to_contain_text("Merge missing")
    assert audit(p)["count"] == 0
    p.evaluate("window.audioAudit.pending = true")
    speaker.click()
    speaker.click()
    p.evaluate("() => { window.audioAudit.pending = false; window.finishResume(); }")
    expect(speaker).to_have_attribute("aria-pressed", "false")
    assert audit(p)["starts"] == [] and audit(p)["closed"] == 1
    speaker.click()
    expect(speaker).to_have_attribute("aria-pressed", "true")
    for choice in ["Keep it locked", "Release carrier"]:
        p.locator("#mission .primary").click()
        choose(p, choice)
    expect(p.locator("#mission")).to_contain_text("480 / 500")
    assert audit(p)["starts"] == [12]
    speaker.click()
    expect(p.locator("html")).to_have_attribute("data-graphs-closed", "2")
    expect(speaker).to_have_attribute("aria-pressed", "false")
    speaker.click()
    expect(speaker).to_have_attribute("aria-pressed", "true")
    p.evaluate("""() => {
      Object.defineProperty(document, 'hidden', {value:true, configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    expect(speaker).to_have_attribute("aria-pressed", "false")
    assert audit(p)["closed"] == 3 and audit(p)["starts"] == [12, 12]
    speaker.click()
    expect(speaker).to_have_attribute("aria-pressed", "true")
    p.evaluate("window.audioAudit.broken = true")
    p.click("#lens")
    expect(speaker).to_have_attribute("aria-pressed", "false")
    expect(p.locator("#sheetCue")).to_contain_text("falling tone")
    expect(p.locator("#content")).to_contain_text("merged")
    expect(p.locator("#linkstate")).not_to_be_visible()
    p.context.close()

    mobile = page(390, 844)
    mobile.locator("#lens").tap()
    expect(mobile.locator("#sheetCue")).to_contain_text("falling tone")
    shot(mobile, "muted-shift")
    mobile.click("#dismiss")
    mobile.evaluate("window.audioAudit.deny = true")
    mobile.locator("#sound").tap()
    expect(mobile.locator("#toast")).to_contain_text("unavailable")
    mobile.locator("#mission .primary").tap()
    choose(mobile, "Mark running")
    expect(mobile.locator("#toast .sound-caption")).to_contain_text("two knocks")
    expect(mobile.locator("#mission .error")).to_be_visible()
    shot(mobile, "muted-block")
    mobile.click("#help")
    choose(mobile, "Sound captions · on")
    mobile.click("#dismiss")
    mobile.locator("#lens").tap()
    expect(mobile.locator("#sheetCue")).to_have_text("")
    expect(mobile.locator("#content")).to_contain_text("queued")
    mobile.click("#dismiss")
    mobile.click("#help")
    choose(mobile, "Sound captions · off")
    mobile.click("#dismiss")
    choose(mobile, "Claim route")
    mobile.locator("#mission .primary").tap()
    choose(mobile, "Power the rail")
    mobile.locator("#mission .primary").tap()
    with mobile.expect_response(url + "api/command") as decision:
        choose(mobile, "Assume idle")
    assert decision.value.ok
    expect(mobile.locator("#mission .error")).to_contain_text("No recent signal means unknown")
    expect(mobile.locator("#mission .readout")).to_contain_text("61s")
    expect(mobile.locator("#toast")).not_to_contain_text("Fast gate passed")
    # Show the inspector while the loopback server is handling a decision.
    with mobile.expect_response(url + "api/command") as decision:
        mobile.get_by_role("button", name="Hold for signal").evaluate(
            "button => { button.click(); document.getElementById('lens').click(); }")
    assert decision.value.ok
    expect(mobile.locator("#sheetCue")).to_contain_text("Public replay · Fast gate passed")
    expect(mobile.locator("#content")).to_contain_text("Prism · checked")
    shot(mobile, "muted-check")
    assert audit(mobile)["count"] == 0
    mobile.context.close()
    # A failed optional import must leave the chapter playable with captions.
    fallback = page(390, 844)
    fallback.route(url + "yard-mixer.js", lambda route: route.abort())
    fallback.click("#sound")
    expect(fallback.locator("#toast")).to_contain_text("unavailable")
    expect(fallback.locator("#sound")).to_have_attribute("aria-pressed", "false")
    assert audit(fallback)["closed"] == 1 and not audit(fallback)["starts"]
    fallback.click("#lens")
    expect(fallback.locator("#sheetCue")).to_contain_text("falling tone")
    expect(fallback.locator("#content")).to_contain_text("queued")
    fallback.context.close()
    print("PASS · unavailable mixer leaves Shift, evidence and captions usable")
    assert not errors, errors
    print("PASS · muted touch, denied/broken output, captions, canceled unlock, hidden, reconnect, merge and finish")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--webgl", action="store_true")
    parser.add_argument("--captures", type=Path)
    opts = parser.parse_args()
    if opts.captures:
        opts.captures.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen(["node", "--input-type=module", "-e", """
        import {makeServer} from './server/http.js';
        const {server} = makeServer();
        server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
    """], cwd=Path(__file__).resolve().parents[1], text=True, stdout=subprocess.PIPE)
    try:
        base = "http://127.0.0.1:" + str(int(server.stdout.readline())) + "/"
        with sync_playwright() as driver:
            chrome = driver.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"),
                                            args=["--mute-audio"])
            try:
                exercise(chrome, base, "webgl2" if opts.webgl else "atlas", opts.captures)
            finally:
                chrome.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
