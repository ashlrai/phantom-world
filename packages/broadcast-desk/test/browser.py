"""Exercise the on-demand bytes in an offline Chromium context. No server."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = subprocess.check_output(['node', str(ROOT/'build.mjs'), '--stdout'])
if len(sys.argv) > 1:
    assert HTML == Path(sys.argv[1]).read_bytes()
URL = 'https://broadcast-desk.test/index.html'
errors = []

# A bounded virtual clock for long runs. One call advances to one actual
# scheduled paint, as if the browser throttled its timer in between frames.
CLOCK = """(()=>{
 let now=0,id=0,max=0,canvases=0
 const pending=new Map()
 const create=document.createElement.bind(document)
 document.createElement=(tag,...args)=>{
   if(tag==='canvas')canvases++
   return create(tag,...args)
 }
 Object.defineProperty(performance,'now',{value:()=>now})
 window.setTimeout=(fn,delay)=>{
   pending.set(++id,[fn,now+delay]);max=Math.max(max,pending.size);return id
 }
 window.clearTimeout=key=>pending.delete(key)
 window.advance=(ms)=>{
   now+=ms
   for(const [key,[fn,due]] of [...pending]){
     if(due<=now){pending.delete(key);fn()}
   }
 }
 window.stats=()=>[pending.size,max,canvases,document.querySelectorAll('*').length]
})()"""

def entry(browser, fake=True, reduced=False):
    page=browser.new_page(offline=True,viewport={'width':1280,'height':720},
                          reduced_motion='reduce' if reduced else 'no-preference')
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:errors.append(e.text) if e.type=='error' else None)
    page.on('request',lambda r:errors.append(r.url) if r.url!=URL else None)
    if fake:
        page.add_init_script(CLOCK)
    page.route(URL,lambda r:r.fulfill(body=HTML,content_type='text/html; charset=utf-8'))
    response=page.goto(URL)
    assert response.body()==HTML
    assert page.locator('#desk').is_visible(),errors
    return page

def measure(session):
    session.send('HeapProfiler.collectGarbage')
    return {m['name']:m['value'] for m in session.send('Performance.getMetrics')['metrics']}

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),
                                args=['--disable-background-networking'])
    print('Chromium',browser.version,'HTML SHA-256',hashlib.sha256(HTML).hexdigest())
    # Exercise real timers before installing the long-run harness.
    actual=entry(browser,fake=False)
    actual.get_by_text('S1.01.00:01',exact=True).wait_for(timeout=5000)
    actual.locator('#pause').click()
    assert actual.locator('#held').is_visible()
    actual.close()

    p=entry(browser)
    loc=p.locator
    key=p.keyboard.press
    def text(name):
        return loc('#'+name).text_content()
    def advance(ms):
        p.evaluate('n=>advance(n)',ms)
    def sample():
        return p.evaluate("""()=>['badge','caption','detail','code','source','stamp']
             .map(s=>document.getElementById(s).textContent)""")
    assert text('badge')=='Rehearsal' and 'Synthetic' in text('source')
    assert p.locator('audio,video,iframe').count()==0
    advance(46000)
    assert 'Quiet interval' in text('caption')
    loc('#mode').select_option('R1')
    advance(83000)
    assert text('badge')=='Recorded' and text('code')=='R1.03.01:23'
    assert text('stamp').endswith('22:51:02 UTC') and 'unknown' in text('detail')
    loc('#clean').click()
    assert not loc('#desk').is_visible()
    for w,h in [(1920,1080),(1280,720),(854,480),(375,812)]:
        p.set_viewport_size({'width':w,'height':h})
        box=loc('#program').bounding_box()
        assert abs(box['width']/box['height']-16/9)<0.002
        assert loc('#program').evaluate('s=>s.scrollWidth<=s.clientWidth+1 && s.scrollHeight<=s.clientHeight+1')
    p.set_viewport_size({'width':1280,'height':720})
    saved=sample()
    key('d')
    assert text('badge')=='Signal lost' and loc('#slate').is_visible()
    assert 'Simulated' in text('slate') and loc('#mode').is_disabled()
    lost=sample()
    advance(3600000)
    assert sample()==lost and p.evaluate('stats()[0]')==0
    key('d')
    assert sample()==saved
    advance(62000)
    assert text('stamp').endswith('22:53:05 UTC') and 'One check' in text('caption')
    advance(205000)
    assert '90d71f5cd4' in text('detail')
    advance(30000)
    assert text('code')=='R1.01.00:00' and '90d71f5cd4' not in text('detail')
    key('Escape')
    loc('#mark').fill('R1.03.01:23')
    loc('#go').click()
    assert sample()==saved and loc('#held').is_visible()
    loc('#drop').click()
    advance(999000)
    loc('#drop').click()
    advance(5000)
    assert sample()==saved and loc('#held').is_visible()
    loc('#mark').fill('R1.05.01:23')
    loc('#go').click()
    assert sample()==saved and 'valid chapter' in text('hint')
    loc('#pause').click()
    loc('#motion').click()
    assert loc('#motion').get_attribute('aria-pressed')=='true'
    before=p.evaluate("document.querySelector('canvas').toDataURL()")
    advance(5000)
    assert p.evaluate("document.querySelector('canvas').toDataURL()")==before
    assert text('code')=='R1.03.01:28'
    loc('#motion').click()

    # GC snapshots measure retained JS heap, not total process or GPU memory.
    session=p.context.new_cdp_session(p)
    session.send('Performance.enable')
    p.evaluate('()=>{for(let i=0;i<40;i++)advance(3000)}')
    start=p.evaluate('stats()')
    first=measure(session)
    assert start[:3]==[1,1,3],start
    p.evaluate("""()=>{
      for(let i=0;i<720;i++){
        advance(120000)
        if(i%6===0) {
          document.getElementById('drop').click()
          document.getElementById('drop').click()
        }
      }
    }""")
    end=p.evaluate('stats()')
    last=measure(session)
    delta=last['JSHeapUsedSize']-first['JSHeapUsedSize']
    print('24 simulated hours, 720 sampled paints, 120 reconnects',
          'timer count / peak / layer allocations / elements',end,
          'post-GC JS heap delta',delta,'bytes')
    assert start==end and delta<2*1024*1024
    assert last['JSEventListeners']==first['JSEventListeners']
    p.close()
    reduced=entry(browser,reduced=True)
    assert reduced.locator('#motion').get_attribute('aria-pressed')=='true'
    reduced.evaluate('advance(120000)')
    assert reduced.locator('#code').inner_text()=='S1.01.00:00'
    reduced.close()
    browser.close()
    assert not errors,errors
    print('PASS · offline entry, codes, status, layout, pause, still, signal recovery and resource bounds')
