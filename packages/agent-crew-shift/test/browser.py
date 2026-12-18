"""Optional offline integration check. Needs local Chromium and Python Playwright."""
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
HTML = subprocess.check_output(['node', 'build.mjs'], cwd=ROOT)
CLI = subprocess.check_output(['node', 'cli.mjs', '--enroll', 'lantern-line', '--json'], cwd=ROOT)
URL = 'http://127.0.0.1/Agent-Crew-Shift.html'


def page_for(browser, width, height, touch=False):
    page = browser.new_page(offline=True, viewport={'width': width, 'height': height},
                            has_touch=touch, is_mobile=touch, reduced_motion='reduce')
    page.set_default_timeout(4000)
    page.clock.install()
    failures = []
    page.on('pageerror', lambda exc: failures.append(str(exc)))
    page.on('console', lambda msg: failures.append(msg.text[:150]) if msg.type in ('error','warning') else None)
    page.on('websocket', lambda _: failures.append('unexpected socket'))
    page.on('request', lambda req: failures.append('unexpected request') if req.url != URL else None)
    page.route(URL, lambda route: route.fulfill(body=HTML, content_type='text/html; charset=utf-8'), times=1)
    page.goto(URL)
    expect(page.locator('#enroll')).to_be_visible()
    assert page.locator('#json').text_content() == '[]'
    assert page.evaluate('localStorage.length + sessionStorage.length') == 0
    return page, failures


def fits(page):
    assert page.evaluate('''() => {
        const pip = document.querySelector('#Pip').getBoundingClientRect();
        const lux = document.querySelector('#Lux').getBoundingClientRect();
        return document.documentElement.scrollWidth <= innerWidth &&
          pip.top === lux.top && pip.right < lux.left &&
          Array.from(document.querySelectorAll('button:not([hidden]),article')).every(node => {
            const box = node.getBoundingClientRect();
            return box.left >= 0 && box.right <= innerWidth && box.height >= 44;
          });
    }''')


def check_complete(browser, width, height, touch):
    page, failures = page_for(browser, width, height, touch)
    act = page.tap if touch else page.click
    fits(page)
    act('#enroll')
    for turn in range(1,13):
        act('#step')
        fits(page)
        if turn == 1:
            expect(page.locator('#Pip .reason')).to_contain_text('Y6 is not Y7')
            expect(page.locator('#Lux .decision')).to_contain_text('wait')
        if turn == 6:
            expect(page.locator('#message')).to_contain_text('Bell missed')
            assert not any(r['trial'] == 2 for r in json.loads(page.locator('#json').text_content()))
    expect(page.locator('#arrival')).to_have_text('2 / 3')
    expect(page.locator('#deadline')).to_have_text('3 / 3')
    expect(page.locator('#message')).to_contain_text('Deadline order wins')
    assert (page.locator('#json').text_content() + '\n').encode() == CLI
    page.locator('#history').press('Home')
    expect(page.locator('#cursor')).to_have_text('1 / 12')
    expect(page.locator('#Pip .decision')).to_contain_text('retry')
    assert not any(e.get('ref') == 'M05' for e in json.loads(page.locator('#json').text_content()))
    page.select_option('#filter', 'Lux')
    assert set(page.locator('#ledger li').evaluate_all('items => items.map(item => item.dataset.actor)')) == {'Lux'}
    page.locator('#history').press('End')
    assert (page.locator('#json').text_content() + '\n').encode() == CLI
    act('#data summary')
    expect(page.locator('#json')).to_be_visible()
    fits(page)
    assert page.evaluate('localStorage.length + sessionStorage.length') == 0
    assert not failures, failures
    print('PASS', width, height, 'touch' if touch else 'desktop', '12 turns, both agents, receipt filter, scrub, exact CLI bytes')
    page.close()


def check_controls(browser):
    page, failures = page_for(browser, 1250, 820)
    page.click('#enroll')
    page.click('#run')
    page.clock.run_for(1800)
    page.click('#pause')
    before = page.locator('#json').text_content()
    page.clock.fast_forward(5000)
    assert page.locator('#json').text_content() == before
    page.click('#resume')
    expect(page.locator('#step')).to_be_visible()
    page.clock.fast_forward(31000)
    expect(page.locator('#rearm')).to_be_visible()
    rows = json.loads(page.locator('#json').text_content())
    assert rows[-1]['kind'] == 'stale' and rows[-1]['tick'] == 2
    assert rows[-2]['kind'] == rows[-3]['kind'] == 'expired'
    page.click('#rearm')
    expect(page.locator('#turn')).to_have_text('Turn 2 / 6')
    page.click('#run')
    page.clock.run_for(17000)
    expect(page.locator('#mode')).to_have_text('Shift complete')
    expect(page.locator('#deadline')).to_have_text('3 / 3')
    final = page.locator('#json').text_content()
    page.clock.fast_forward(60000)
    assert final == page.locator('#json').text_content()
    assert not failures, failures
    print('PASS autoplay, pause, resume, 30 s inactivity, explicit re-enrollment, no work after finish')
    page.close()


with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
    print('Chromium', browser.version, 'HTML SHA-256', hashlib.sha256(HTML).hexdigest())
    print('CLI timeline SHA-256', hashlib.sha256(CLI).hexdigest())
    for w,h,t in [(1280,720,False),(1440,900,False),(390,844,True),(320,640,True)]:
        check_complete(browser, w, h, t)
    check_controls(browser)
    browser.close()
    print('PASS offline document only, no extra requests, warnings, errors or session/local storage')
