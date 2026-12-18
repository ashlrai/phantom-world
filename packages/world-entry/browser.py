"""Offline browser QA. Supply the original alpha on stdin."""
import json
import os
from pathlib import Path
import subprocess
import sys

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ENTRY = 'https://entry.test/index.html'
REPLAY = 'https://entry.test/First-Shift.html'


def build(release):
    args = ['node', 'build.mjs']
    if release:
        args.append('--release')
    result = json.loads(subprocess.check_output(args, input=release, cwd=HERE))
    assert result['held'] == (not release)
    print(result)
    folder = Path(result['out'])
    docs = {ENTRY: (folder / 'index.html').read_bytes()}
    if release:
        docs[REPLAY] = (folder / 'First-Shift.html').read_bytes()
        assert docs[REPLAY] == release
    return docs


def tab_to(page, selector):
    for _ in range(10):
        if page.locator(selector + ':focus').count():
            return
        page.keyboard.press('Tab')
    raise AssertionError(selector)


def activate(page, selector, touch):
    if touch:
        page.locator(selector).tap()
    else:
        tab_to(page, selector)
        page.keyboard.press('Enter')


def inspect_at(page, touch, seconds, count):
    assert page.locator('#seek').input_value() == str(seconds)
    activate(page, '#inspect', touch)
    page.locator('dialog[open]').wait_for()
    assert '#14518' in page.locator('dialog').text_content()
    labels = [term.split(' · ')[-1] for term in page.locator('#facts dt').all_text_contents()]
    assert labels == ['PR opened', 'Fast gate created', 'Job started', 'Job completed', 'PR merged'][:count]
    page.clock.fast_forward(2000)
    if touch:
        page.locator('#close').tap()
    else:
        page.keyboard.press('Escape')
    page.locator('dialog').wait_for(state='hidden')
    assert page.locator('#seek').input_value() == str(seconds)
    assert page.locator('#toggle').get_attribute('aria-label') == 'Play replay'


def check_destination(page, fragment, motion, touch):
    assert page.locator('body').get_attribute('data-view') == 'home'
    assert page.locator('#toggle').get_attribute('aria-label') == 'Pause replay'
    assert not page.locator('audio,video').count()
    if motion == 'reduce':
        assert page.locator('#vapor').evaluate('s => getComputedStyle(s).animationName') == 'none'
    assert page.locator('#timer').inner_text() == '0:00 / 1:15'
    if not fragment:
        activate(page, '#toggle', touch)
        assert page.locator('#toggle').get_attribute('aria-label') == 'Play replay'
        activate(page, '#toggle', touch)
        page.clock.fast_forward(43000)
        inspect_at(page, touch, 43, 4)
        activate(page, '#toggle', touch)
        page.clock.fast_forward(32000)
        assert page.locator('#timer').inner_text() == '1:15 / 1:15'
        assert page.locator('#cue').text_content() == 'Merged into master'
        inspect_at(page, touch, 75, 5)
        if not touch:
            tab_to(page, '#seek')
            page.keyboard.press('Home')
            page.keyboard.press('End')
            assert page.locator('#seek').input_value() == '75'
        return
    # A fresh navigation after Back can focus a control but carries no time.
    assert page.locator(fragment + ':focus').count() == 1
    if fragment == '#inspect':
        assert not page.locator('dialog[open]').count()
        inspect_at(page, touch, 0, 1)
    else:
        activate(page, fragment, touch)
        page.locator('#decision').wait_for()
        activate(page, '[data-choice="check"]', touch)
        page.locator('#hold').wait_for()
        for section in ('#decision', '#home'):
            if touch:
                page.locator('#back').tap()
            else:
                page.keyboard.press('Escape')
            page.locator(section).wait_for()


def visit(browser, docs, width, height, motion, touch=False):
    errors, requests = [], []
    ctx = browser.new_context(offline=True, service_workers='block', reduced_motion=motion,
                              has_touch=touch, is_mobile=touch, viewport={'width': width, 'height': height})

    def serve(route):
        req = route.request
        if req.url in docs and req.resource_type == 'document' and req.method == 'GET':
            route.fulfill(content_type='text/html; charset=utf-8', body=docs[req.url])
        else:
            errors.append('Unexpected request')
            route.abort()

    ctx.on('request', lambda req: requests.append(req.url))
    ctx.route('**/*', serve)
    p = ctx.new_page()
    p.set_default_timeout(4000)
    p.on('pageerror', lambda exc: errors.append(str(exc)))
    p.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    p.on('websocket', lambda _: errors.append('socket'))
    p.clock.install(time=1700000000)
    p.clock.pause_at(1700000001)
    assert p.goto(ENTRY).body() == docs[ENTRY]
    assert requests == [ENTRY]
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert p.evaluate('document.getAnimations().length') == 0
    assert 'Held' in p.locator('footer').text_content()
    if REPLAY not in docs:
        assert p.locator('a,button').count() == 0
        assert p.locator('strong').count() == 3
        assert not p.locator('nav p:visible').count()
    else:
        actions = [('Watch', ''), ('Explore from 0:00', '#inspect'), ('Play', '#play')]
        assert 'Shift Evidence' in p.locator('#hint').inner_text()
        assert 'fresh replay' in p.locator('#explore').inner_text()
        for name, _ in actions:
            p.keyboard.press('Tab')
            link = p.get_by_role('link', name=name, exact=True)
            assert link.evaluate("a => a.matches(':focus-visible') && getComputedStyle(a).outlineStyle === 'solid'")
            box = link.bounding_box()
            assert 0 <= box['x'] and box['x'] + box['width'] <= width and box['height'] >= 44
            if name == 'Watch':
                assert box['y'] + box['height'] <= height
        p.keyboard.press('Shift+Tab')
        p.keyboard.press('Shift+Tab')
        for _, fragment in actions:
            with p.expect_response(REPLAY) as response:
                activate(p, f'a[href="./First-Shift.html{fragment}"]', touch)
            p.wait_for_url(REPLAY + fragment)
            assert response.value.body() == docs[REPLAY]
            check_destination(p, fragment, motion, touch)
            p.go_back()
            p.wait_for_url(ENTRY)
        assert requests == [ENTRY] + [REPLAY, ENTRY] * 3
    assert ctx.storage_state() == {'cookies': [], 'origins': []}
    assert not p.evaluate('sessionStorage.length')
    assert not errors, errors
    print(width, height, motion, 'touch' if touch else 'keyboard', 'documents', len(requests), 'external requests 0')
    ctx.close()


if __name__ == '__main__':
    original = sys.stdin.buffer.read(118259)
    assert len(original) == 118258
    regular, held = build(original), build(b'')
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        print('Chromium', chromium.version)
        for w, h in [(320, 568), (1280, 800)]:
            for preference in ['reduce', 'no-preference']:
                visit(chromium, regular, w, h, preference)
            visit(chromium, held, w, h, 'reduce')
        visit(chromium, regular, 320, 568, 'reduce', touch=True)
        chromium.close()
