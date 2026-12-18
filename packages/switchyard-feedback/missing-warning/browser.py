"""Check the built page with installed Playwright and Chromium, offline and speaker-muted."""
import hashlib
import shutil
import sys
from pathlib import Path
from playwright.sync_api import Error, expect, sync_playwright

artifact = Path(sys.argv[1]).resolve()
digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
print('Entry SHA-256', digest)
probe = """
window.notes = [];
window.starts = 0;
window.AudioContext = class extends AudioContext {
  constructor(...args) { super(...args); window.starts++; }
};
const start = OscillatorNode.prototype.start;
OscillatorNode.prototype.start = function(...args) {
  notes.push(this.frequency.value);
  return start.apply(this, args);
};
"""


def check(browser, width, audio):
    page = browser.new_page(offline=True, service_workers='block', has_touch=not audio,
                            viewport={'width': width, 'height': 640}, reduced_motion='reduce')
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.add_init_script(probe if audio else 'window.AudioContext = undefined;')
    try:
        page.goto(artifact.as_uri())
        entry = 'file'
    except Error as error:
        if 'ERR_BLOCKED_BY_ADMINISTRATOR' not in str(error):
            raise
        entry = 'intercepted HTML after file policy block'
        target = 'https://warning.invalid/Missing-Warning.html'

        def route(request):
            if request.request.url == target and request.request.is_navigation_request():
                request.fulfill(path=artifact, content_type='text/html; charset=utf-8')
            else:
                errors.append('unexpected request')
                request.abort()

        page.route('**/*', route)
        assert hashlib.sha256(page.goto(target).body()).hexdigest() == digest
    sound = page.locator('#sound')
    title = page.locator('#title')
    next_button = page.locator('#next')

    frames = ['Two files, one line', 'Sample passed', 'Hold the decision', 'Warning lost',
              'Repair the match', 'Repair verified', 'Sorter fitted']
    region = page.get_by_role('status')
    expect(region).to_have_attribute('aria-atomic', 'true')

    def verify(number, prefix=''):
        text = prefix + frames[number - 1]
        expect(title).to_have_text(text)
        assert page.inner_text('#caption') and page.inner_text('#icon')
        assert page.inner_text('#count') == f'{number} / 7'
        status = region.aria_snapshot()
        assert status.count(f'Signal {number} of 7.') == 1
        assert text in status and page.inner_text('#caption') in status
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate('document.getAnimations().length===0')
        assert not errors, errors

    verify(1)
    expect(sound).to_have_attribute('aria-pressed', 'false')
    if audio:
        assert page.evaluate('starts === 0 && notes.length === 0')
        for key in ['Tab', 'ArrowDown', 'Tab', 'Enter']:
            page.keyboard.press(key)
        expect(sound).to_have_attribute('aria-pressed', 'true')
        assert page.evaluate('starts === 1 && notes.length === 0')
        page.keyboard.press('Tab')
        expect(next_button).to_be_focused()
    else:
        sound.tap()
        expect(sound).to_have_text('Retry sound')

    for number in range(2, 8):
        if audio:
            page.keyboard.press('Enter')
        else:
            next_button.tap()
        verify(number)
        if audio and number == 4:
            # Revisit the hold and lost warning without leaving the keyboard or repeating a cue.
            before = page.evaluate('notes')
            page.keyboard.press('Shift+Tab')
            expect(page.locator('#back')).to_be_focused()
            page.keyboard.press('Enter')
            verify(3, 'Replay · ')
            page.keyboard.press('Tab')
            expect(next_button).to_be_focused()
            page.keyboard.press('Enter')
            verify(4, 'Replay · ')
            assert page.evaluate('notes') == before

    if audio:
        expected = [740, 392, 392, 370, 247, 165, 523, 659, 784, 523, 659, 784, 1046]
        assert page.evaluate('notes') == expected
        page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
        verify(7, 'Restored · ')
        for number in range(1, 8):
            page.keyboard.press('Enter')
            verify(number, 'Replay · ')
        assert page.evaluate('notes') == expected
        page.locator('#back').click()
        verify(6, 'Replay · ')
        assert page.evaluate('notes') == expected
        page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
        expect(sound).to_have_attribute('aria-pressed', 'false')
        page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
        verify(6, 'Restored · ')
        assert page.evaluate('starts === 1')
        assert page.evaluate('notes') == expected
        page.reload()
        verify(1)
        sound.click()
        expect(sound).to_have_attribute('aria-pressed', 'true')
        sound.click()
        page.keyboard.press('Tab')
        expect(next_button).to_be_focused()
        for number in range(2, 8):
            page.keyboard.press('Enter')
            verify(number)
        assert page.evaluate('starts === 1 && notes.length === 0')
    print('PASS', width, 'keyboard, live status, restore, replay, mute' if audio else 'touch without audio', entry)
    page.close()


with sync_playwright() as runner:
    chromium = runner.chromium.launch(executable_path=shutil.which('chromium'),
                                      args=['--disable-background-networking', '--mute-audio'])
    print('Chromium', chromium.version)
    check(chromium, 320, True)
    check(chromium, 390, False)
    check(chromium, 1024, True)
    chromium.close()
