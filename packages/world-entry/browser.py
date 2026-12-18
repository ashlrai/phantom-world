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


def check_destination(page, fragment, motion):
    assert page.locator('body').get_attribute('data-view') == 'home'
    assert page.locator('#toggle').get_attribute('aria-label') == 'Pause replay'
    assert not page.locator('audio,video').count()
    if motion == 'reduce':
        assert page.locator('#vapor').evaluate('s => getComputedStyle(s).animationName') == 'none'
    if not fragment:
        tab_to(page, '#toggle')
        page.keyboard.press('Enter')
        assert page.locator('#toggle').get_attribute('aria-label') == 'Play replay'
        tab_to(page, '#seek')
        page.keyboard.press('End')
        assert page.locator('#timer').inner_text() == '1:15 / 1:15'
        assert page.locator('#cue').text_content() == 'Merged into master'
        return
    # Arriving by fragment focuses the named button without activating it.
    assert page.locator(fragment + ':focus').count() == 1
    page.keyboard.press('Enter')
    if fragment == '#inspect':
        page.locator('dialog[open]').wait_for()
        assert '#14518' in page.locator('dialog').text_content()
        page.keyboard.press('Escape')
        page.locator('dialog').wait_for(state='hidden')
    else:
        page.locator('#decision').wait_for()
        tab_to(page, '[data-choice="check"]')
        page.keyboard.press('Enter')
        page.locator('#hold').wait_for()
        for section in ('#decision', '#home'):
            page.keyboard.press('Escape')
            page.locator(section).wait_for()


def visit(browser, docs, width, height, motion):
    errors, requests = [], []
    ctx = browser.new_context(offline=True, service_workers='block', reduced_motion=motion,
                              viewport={'width': width, 'height': height})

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
        actions = [('Watch', ''), ('Explore', '#inspect'), ('Play', '#play')]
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
        for name, fragment in actions:
            tab_to(p, 'a[aria-describedby="' + name.lower() + '"]')
            with p.expect_response(REPLAY) as response:
                p.keyboard.press('Enter')
            p.wait_for_url(REPLAY + fragment)
            assert response.value.body() == docs[REPLAY]
            check_destination(p, fragment, motion)
            p.go_back()
            p.wait_for_url(ENTRY)
        assert requests == [ENTRY] + [REPLAY, ENTRY] * 3
    assert not errors, errors
    print(width, height, motion, 'documents', len(requests), 'external requests 0')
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
        chromium.close()
