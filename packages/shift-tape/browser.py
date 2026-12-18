"""Offline browser checks. Python Playwright and Chromium are optional test tools."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import hashlib, os, shutil, subprocess
BASE=Path(__file__).resolve().parent
# Keep subprocess output binary. Text mode would translate newlines on Windows.
HTML = subprocess.check_output(['node', str(BASE / 'build.mjs'), '--stdout'])
URL='https://shift-tape.test/index.html'
errors=[]
def open_tape(html=HTML,reduce=False,js=True,canvas=True):
    page=browser.new_page(offline=True,java_script_enabled=js,
        reduced_motion='reduce' if reduce else 'no-preference',
        viewport={'width':1280,'height':900})
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.on('request',lambda req:errors.append(req.url) if req.url!=URL else None)
    # The managed browser disallows file://. Fulfill the exact entry bytes in
    # memory before any network access. All other destinations stay offline.
    page.route(URL,lambda route:route.fulfill(body=html,content_type='text/html; charset=utf-8'))
    if not canvas:page.add_init_script('HTMLCanvasElement.prototype.getContext=()=>null')
    page.clock.install(time=1700000000)
    page.clock.pause_at(1700000001)
    response=page.goto(URL)
    assert response.body()==html
    if js:assert page.locator('#play').is_visible(),errors
    return page
def seek(p,ms):
    p.locator('#scrub').evaluate("(s,t)=>{s.value=t/1000;s.dispatchEvent(new Event('input'))}",ms)
def state(p):
    return p.evaluate("""()=>[document.querySelector('canvas').toDataURL(),
        ...['now','title','caption','summary','utc','facts'].map(id=>document.getElementById(id).textContent),
        document.querySelector('#proof').dataset.supported]""")
def pixelhash(p):
    return hashlib.sha256(state(p)[0].encode()).hexdigest()
with sync_playwright() as engine:
    browser=engine.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),
        args=['--disable-background-networking'])
    print('Chromium',browser.version,'entry SHA-256',hashlib.sha256(HTML).hexdigest())
    p=open_tape()
    key=p.keyboard.press
    p.select_option('#mode','film')
    p.locator('#mode').blur()
    samples=[0,8999,9000,18000,30000,41999,42000,55999,56000,57300,60000,61800,65800,68000,74999,75000]
    baseline={}
    for ms in reversed(samples):
        seek(p,ms)
        baseline[ms]=state(p)
        assert baseline[ms][-1]==('true' if ms>=56000 else 'false')
    assert len({baseline[ms][0] for ms in samples})>12
    played={}
    key('Space')
    previous=0
    for ms in samples[1:]:
        p.clock.fast_forward(ms-previous)
        previous=ms
        # Align to the exact millisecond of the delivered animation frame.
        shown=round(float(p.locator('#scrub').input_value())*1000)
        assert abs(ms-shown)<45,(ms,shown)
        played[shown]=state(p)
        if shown in baseline:assert played[shown]==baseline[shown],(ms,shown)
    p.clock.fast_forward(60)
    assert state(p)==baseline[75000]
    for shown,actual in played.items():
        seek(p,shown)
        assert state(p)==actual,shown
    seek(p,75000)
    assert p.locator('#play').get_attribute('aria-label')=='Replay'
    key('Home')
    assert state(p)==baseline[0]
    key('Shift+Tab')
    assert not p.locator('#receipts').is_visible()
    key('Shift')
    assert p.locator('#receipts').is_visible() and p.locator('li').count()==1
    key('Escape')
    key('5')
    assert state(p)==baseline[42000]
    key('ArrowLeft')
    assert p.locator('#now').inner_text()=='00:37'
    key('ArrowRight')
    key('c')
    assert not p.locator('#caption').is_visible()
    key('c')
    key('?')
    assert p.locator('dialog').is_visible()
    key('Escape')
    p.locator('#speed').click()
    p.locator('#play').click()
    p.clock.fast_forward(2000)
    assert p.locator('#now').inner_text()=='00:45'
    key('Shift')
    assert p.locator('#play').get_attribute('aria-label')=='Play'
    assert p.locator('li').count()==4
    key('Escape')
    for width,height in [(320,568),(375,812),(430,932),(768,1024),(1024,768),(1440,900)]:
        p.set_viewport_size({'width':width,'height':height})
        for chapter in '123456':
            key(chapter)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
            assert p.locator('#inspect').evaluate('b=>b.scrollWidth<=b.clientWidth && b.scrollHeight<=b.clientHeight'),width
        p.locator('#inspect').click()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.locator('#close').click()
    p.set_viewport_size({'width':1280,'height':900})
    slider=p.locator('#scrub')
    slider.scroll_into_view_if_needed()
    box=slider.bounding_box()
    x,y=box['x'],box['y']+box['height']/2
    p.mouse.move(x+box['width']*.88,y)
    p.mouse.down()
    p.mouse.move(x+box['width']*.50,y,steps=8)
    p.mouse.up()
    assert 37<float(slider.input_value())<38
    assert state(p)[-1]=='false'
    p.select_option('#mode','still')
    seek(p,56000)
    hold=pixelhash(p)
    seek(p,73000)
    assert pixelhash(p)==hold
    p.close()
    p=open_tape(reduce=True)
    assert p.locator('#mode').input_value()=='text'
    assert p.locator('#description').is_visible() and not p.locator('canvas').is_visible()
    p.locator('#play').click()
    p.clock.fast_forward(75000)
    assert p.locator('#now').inner_text()=='01:15'
    p.close()
    p=open_tape(canvas=False)
    assert p.locator('#mode').input_value()=='text'
    p.close()
    p=open_tape(js=False)
    assert '22:56:30' in p.locator('main').inner_text() and not p.locator('#play').is_visible()
    p.close()
    damaged_frames=[]
    # Change the data block only, leaving the validated executable intact.
    for before,after in [(b'22:56:30Z',b'22:56:31Z'),(b'"merged": true',b'"merged": false'),
                         (b'"run_attempt": 1',b'"run_attempt": 2'),(b'"success"',b'"failure"')]:
        damaged=HTML.replace(before,after,1)
        assert damaged!=HTML
        p=open_tape(damaged)
        p.select_option('#mode','film')
        seek(p,68000)
        assert state(p)[-1]=='false' and state(p)[5]=='Unknown'
        assert state(p)[0]!=baseline[68000][0]
        assert 'closed' in state(p)[3]
        damaged_frames.append(pixelhash(p))
        p.close()
    assert len(set(damaged_frames))==1
    browser.close()
    assert not errors,errors
    print('PASS · 16 seek/playback samples, transport, 6 layouts, reduced motion, stills, no canvas, no JS, 4 damaged tapes, no external requests')
