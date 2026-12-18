"""Check the actual portable build, offline. No HTTP server or external origin."""
import hashlib, os, shutil, subprocess, sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
html=subprocess.check_output(['node',str(root/'build.mjs'),'--stdout'])
if len(sys.argv)>1:
    assert html==Path(sys.argv[1]).read_bytes()
errors=[]
url='https://watch.test/index.html'
host='https://shell.test/embed.html'
key='phantom.watch.synthetic.v2'
stats={'sha256':hashlib.sha256(html).hexdigest(),'bytes':len(html),'readyMs':[]}

def open_view(context):
    page=context.new_page()
    page.on('request',lambda r:errors.append(r.url) if r.url not in (url,host) else None)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.route(url,lambda r:r.fulfill(body=html,content_type='text/html; charset=utf-8'))
    response=page.goto(url)
    assert response.body()==html
    page.locator('#play:enabled').wait_for(timeout=5000)
    stats['readyMs'].append(round(page.evaluate("performance.getEntriesByName('watch-ready')[0].startTime"),2))
    return page

def stored(page):
    return page.evaluate('key=>localStorage.getItem(key)',key)

def history(page):
    return page.locator('#history').text_content()

def verify_source_keys(page):
    # Start at the heading focused by Go. Reach the disclosure by keyboard.
    press=page.keyboard.press
    assert page.evaluate('document.activeElement.id')=='title'
    press('ArrowRight')
    assert page.locator('#seek').input_value()=='48'
    press('ArrowLeft')
    assert page.locator('#seek').input_value()=='43'
    summary=page.locator('#sources summary')
    for _ in range(16):
        if summary.evaluate('s=>s===document.activeElement'):break
        press('Tab')
    assert summary.evaluate('s=>s===document.activeElement')
    def check(opened):
        assert summary.evaluate('s=>s.parentElement.open')==opened
        assert summary.evaluate('s=>s===document.activeElement')
        assert page.locator('#seek').input_value()=='43'
        assert page.locator('#mode').text_content()=='Historical replay · Paused'
    check(False)
    for key in ('Space','Enter'):
        press(key)
        check(True)
        assert page.locator('#pins').is_visible()
        press(key)
        check(False)
    # The native Play button and global Space shortcut must still work.
    play=page.locator('#play')
    play.press('Space')
    assert play.text_content()=='Pause'
    play.press('Space')
    assert play.text_content()=='Play'
    seek=page.locator('#seek')
    seek.press('Space')
    assert play.text_content()=='Pause'
    seek.press('Space')
    assert play.text_content()=='Play'
    second=int(seek.input_value())
    press('ArrowRight')
    assert int(seek.input_value())==second+1
    press('ArrowLeft')
    assert int(seek.input_value())==second

def verify_cut_cache(page):
    # A same-cut seek must preserve the node. A different cut must refresh it.
    page.locator('#cuts button').nth(1).click()
    receipt=page.locator('#history li').element_handle()
    seek=page.locator('#seek')
    seek.press('ArrowRight')
    assert seek.input_value()=='6' and receipt.evaluate('node=>node.isConnected')
    page.locator('#cuts button').nth(2).click()
    assert not receipt.evaluate('node=>node.isConnected')
    assert 'Fast gate created' in history(page)
    page.locator('#cuts button').nth(1).click()
    assert 'Fast gate' not in history(page) and 'v4.0.10' in history(page)
    # Re-enter the same opening cut after viewing a fresh simulated receipt.
    seek.press('Home')
    page.select_option('#edition','synthetic')
    page.locator('#cuts button').first.click()
    assert 'Within the 12-second window' in page.locator('#health').text_content()
    assert 'PHM-DEMO-101' in history(page)
    page.select_option('#edition','history')
    assert not history(page) and page.locator('#health').text_content()=='No receipt visible'
    page.select_option('#edition','synthetic')
    assert 'PHM-DEMO-101' in history(page)
    page.locator('#reset').click()
    page.select_option('#edition','history')

def verify_storage(browser,width):
    # Trace calls separately from inspecting stored data via the browser context.
    ctx=browser.new_context(offline=True,has_touch=True,viewport={'width':width,'height':700},
        storage_state={'cookies':[],'origins':[{'origin':'https://watch.test',
            'localStorage':[{'name':'other','value':'untouched'}]}]})
    ctx.add_init_script("""window.calls=[]
        for(const method of ['getItem','setItem','removeItem','clear','key']){
            const original=Storage.prototype[method]
            Storage.prototype[method]=function(...args){
                calls.push([method,args[0]])
                return original.apply(this,args)
            }
        }""")
    p=ctx.new_page()
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route(url,lambda r:r.fulfill(body=html,content_type='text/html; charset=utf-8'))
    p.clock.install(time=1800000000)
    p.clock.pause_at(1800000001)
    p.goto(url)
    p.locator('#play:enabled').wait_for(timeout=4000)
    def check_clean():
        assert p.evaluate('window.calls')==[]
        assert ctx.storage_state()['origins'][0]['localStorage']==[{'name':'other','value':'untouched'}]
    p.select_option('#edition','synthetic')
    p.clock.fast_forward(1100)
    assert p.locator('#seek').input_value()=='1'
    p.select_option('#edition','history')
    check_clean()
    p.reload()
    p.locator('#play:enabled').wait_for(timeout=4000)
    assert p.locator('#reset').is_visible() and p.locator('#remember').is_hidden()
    p.locator('#cuts button').nth(5).tap()
    check_clean()
    p.select_option('#edition','synthetic')
    p.clock.fast_forward(2100)
    check_clean()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.locator('#remember').tap()
    assert 'Saved 00:02' in p.locator('#feedback').text_content()
    p.clock.fast_forward(1000)
    p.locator('#load').tap()
    assert p.locator('#seek').input_value()=='2'
    p.locator('#follow').tap()
    p.locator('#reset').tap()
    assert p.locator('#mode').text_content()=='Simulation'
    p.clock.fast_forward(1000)
    assert p.locator('#seek').input_value()=='4'
    assert p.evaluate('window.calls')==[['setItem',key],['getItem',key],['removeItem',key]]
    p.evaluate('window.calls=[]')
    check_clean()
    p.locator('#remember').tap()
    p.select_option('#edition','history')
    p.locator('#cuts button').nth(5).tap()
    p.locator('#reset').press('Space')
    assert p.locator('#seek').input_value()=='43'
    assert p.locator('#mode').text_content()=='Historical replay · Paused'
    assert p.evaluate('window.calls')==[['setItem',key],['removeItem',key]]
    p.evaluate('window.calls=[]')
    check_clean()
    ctx.close()

def verify_playback(browser, edition):
    # Admit one in-memory navigation. Count every later request, including
    # repeats to the same URL. No remote transport or service worker is used.
    ctx=browser.new_context(offline=True,service_workers='block')
    page=ctx.new_page()
    requests=[]
    sockets=[]
    ctx.on('request',lambda request:requests.append(request.resource_type))
    page.on('websocket',lambda _:sockets.append(True))
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    def serve(route):
        if route.request.url==url and requests==['document']:
            route.fulfill(body=html,content_type='text/html; charset=utf-8')
        else:
            route.abort()
    ctx.route('**/*',serve)
    page.clock.install(time=1700000000)
    page.clock.pause_at(1700000001)
    assert page.goto(url).body()==html
    page.locator('#play:enabled').wait_for(timeout=4000)
    if edition=='synthetic':
        page.select_option('#edition','synthetic')
    else:
        page.locator('#play').click()
    assert requests==['document']
    for second in range(1,73):
        page.clock.fast_forward(1000)
        assert int(page.locator('#seek').input_value())==second
        if edition=='history':
            status=page.locator('#health').text_content()
            assert status==('No receipt visible' if second<5 else 'Stale · current state unknown')
            assert 'Historical replay' in page.locator('#mode').text_content()
            caption=page.locator('#story').text_content()
            if second==5:
                assert 'does not verify a signed rollout' in caption
            if second==43:
                assert 'one check' in caption and 'unknown' in caption
            if second==57:
                assert 'different commit' in caption and 'no signature or rollout' in caption
            if second==72:
                assert 'Current status is unknown' in caption
    assert page.locator('#play').text_content()=='Restart'
    assert not page.evaluate("performance.getEntriesByType('resource').length")
    assert requests==['document'] and not sockets
    stats[edition+'Playback']={'seconds':72,'requestsAfterDocument':len(requests)-1,'webSockets':len(sockets)}
    ctx.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),
                               args=['--disable-background-networking'])
    stats['chromium']=browser.version
    ctx=browser.new_context(offline=True,viewport={'width':1366,'height':900})
    p=open_view(ctx)
    def at(name):return p.locator('#'+name).text_content()
    def jump(n):
        p.locator('#cuts button').nth(n).click()
        assert 'Replay' in at('mode') and 'Paused' in at('mode')
    assert 'Historical replay' in at('mode') and 'Paused' in at('mode')
    assert not history(p) and 'No receipt' in at('health')
    assert not p.locator('a[href],iframe,audio,video,img').count()
    verify_cut_cache(p)
    p.locator('#play').click()
    p.get_by_text('00:01 / 01:12',exact=True).wait_for(timeout=4000)
    p.locator('#play').click()
    for w,h in [(1366,900),(375,812),(320,700)]:
        p.set_viewport_size({'width':w,'height':h})
        combo=p.get_by_role('combobox',name='Jump to receipt')
        combo.focus()
        combo.press('Home')
        combo.press('Tab')
        assert p.evaluate('document.activeElement.id')=='jump'
        p.keyboard.press('Enter')
        assert p.evaluate('document.activeElement.id')=='title'
        assert 'v4.0.10' in at('title') and 'signed rollout' in at('story')
        assert '485865804' in at('meta') and '2026-12-17 05:50:36' in at('meta')
        assert 'PHM-DEMO' not in history(p)
        p.locator('#cuts button').nth(4).click()
        assert 'No intervening' in at('title') and '22:51:02' in at('clock')
        assert 'passed' not in history(p)
        combo.focus()
        combo.press('Home')
        for _ in range(3):combo.press('ArrowDown')
        combo.press('Tab')
        p.keyboard.press('Enter')
        assert p.evaluate('document.activeElement.id')=='title'
        assert p.locator('#title').evaluate('n=>n.getBoundingClientRect().bottom<=innerHeight')
        assert 'passed' in at('title') and 'Stale' in at('health')
        assert '22:53:05' in at('meta') and '154739757937' in at('meta')
        verify_source_keys(p)
        p.locator('#sources summary').click()
        assert '41d43461d7242b1d9e868a9ac1b7e9cb8786962d' in at('pins')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
        p.locator('#sources summary').click()
        p.locator('#cuts button').nth(6).click()
        assert 'a87ee221c8f3daa4617209c5b5d7610525e015b4' in at('pins')
        assert 'different commit' in at('story') and 'GitHub tag' in at('meta')
        p.locator('#cuts button').nth(7).click()
        assert 'unknown' in at('story') and 'installation' in at('story')
        p.locator('#seek').press('Home')
        assert not history(p) and not at('pins') and not at('meta')
        assert stored(p) is None
    p.set_viewport_size({'width':1366,'height':900})
    p.select_option('#edition','synthetic')
    assert 'Session only' in at('resume') and at('mode')=='Simulation'
    assert 'Synthetic' in at('meta') and 'PHM-DEMO-101' in at('meta')
    p.get_by_text('00:01 / 01:12',exact=True).wait_for(timeout=5000)
    jump(1)
    assert at('title')=='Quiet interval' and '102' in history(p)
    jump(2)
    assert 'unknown' in at('health') and '08:00:18 UTC' in at('meta')
    jump(3)
    assert 'Missing receipt' in history(p) and 'PHM-DEMO-103' not in history(p)
    assert 'PHM-DEMO-104' in at('meta')
    jump(4)
    recovered=history(p)
    assert 'PHM-DEMO-103' in recovered and 'recovered at 00:29' in recovered
    assert 'PHM-DEMO-104' in at('meta')
    jump(5)
    assert 'One check' in at('title')
    jump(6)
    assert 'unknown' in at('health') and 'PHM-DEMO-106' not in history(p)
    jump(7)
    assert 'PHM-DEMO-106' in history(p) and '08:01:07 UTC' in at('meta')
    jump(8)
    assert 'unknown' in at('health')
    jump(0)
    assert '102' not in history(p)
    p.locator('#seek').press('End')
    assert p.locator('#seek').input_value()=='72'
    p.locator('#seek').press('Home')
    assert p.locator('#seek').input_value()=='0'
    p.keyboard.press('f')
    assert at('mode')=='Simulation' and int(p.locator('#seek').input_value())>=1
    bar=p.locator('#seek')
    bar.scroll_into_view_if_needed()
    box=bar.bounding_box()
    p.mouse.move(box['x']+10,box['y']+box['height']/2)
    p.mouse.down()
    p.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2,steps=12)
    p.mouse.up()
    assert int(bar.input_value()) in [35,36,37]
    assert at('mode')=='Replay · Paused'
    jump(4)
    assert stored(p) is None
    p.locator('#remember').press('Space')
    assert 'Saved 00:29' in at('feedback') and at('mode')=='Replay · Paused'
    saved=stored(p)
    assert saved.startswith('shift-v2@29|')
    jump(6)
    assert stored(p)==saved
    state=ctx.storage_state()
    assert state['cookies']==[] and state['origins'][0]['localStorage']==[{'name':key,'value':saved}]
    ctx.close()
    # Independent browser contexts receive only the preceding synthetic bookmark.
    for i in range(3):
        ctx=browser.new_context(offline=True,storage_state=state,reduced_motion='reduce')
        p=open_view(ctx)
        assert 'Historical replay' in at('mode') and not history(p)
        p.select_option('#edition','synthetic')
        assert at('mode')=='Simulation' and 'Session only' in at('resume')
        p.locator('#load').press('Enter')
        assert at('mode')=='Replay · Paused' and 'Resumed at 00:29' in at('feedback')
        assert history(p)==recovered and p.locator('#seek').input_value()=='29'
        assert p.locator('#parcel').evaluate('s=>getComputedStyle(s).animationName')=='none'
        state=ctx.storage_state()
        if i!=2:ctx.close()
    for w in [320,375,768,1024,1440]:
        p.set_viewport_size({'width':w,'height':840})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
        assert p.locator('#follow').evaluate('s=>s.scrollWidth<=s.clientWidth+1')
    p.locator('#reset').click()
    assert stored(p) is None
    assert at('mode')=='Replay · Paused' and p.locator('#seek').input_value()=='29'
    p.locator('#load').click()
    assert 'No saved point' in at('feedback')
    for invalid in ['shift-v2@1','unexpected-input','shift-v2@1|1000000000000']:
        p.evaluate('args=>localStorage.setItem(...args)',[key,invalid])
        p.reload()
        p.locator('#play:enabled').wait_for(timeout=4000)
        assert 'Historical replay' in at('mode') and 'Paused' in at('mode')
        assert not history(p) and 'No receipt' in at('health')
        p.select_option('#edition','synthetic')
        assert at('mode')=='Simulation' and 'Session only' in at('resume')
        jump(4)
        p.locator('#load').click()
        assert 'invalid or expired' in at('feedback') and stored(p)==invalid
        assert invalid not in p.locator('body').text_content()
        assert p.locator('#seek').input_value()=='29' and history(p)==recovered
        p.select_option('#edition','history')
        p.locator('#reset').click()
        assert stored(p) is None and 'cleared' in at('feedback')
    p.route(host,lambda r:r.fulfill(content_type='text/html',body=(
        '<iframe width="880" height="800" sandbox="allow-scripts" referrerpolicy="no-referrer" src="'+url+'"></iframe>')))
    p.goto(host)
    embedded=p.frame_locator('iframe')
    embedded.locator('#play:enabled').wait_for(timeout=4000)
    embedded.locator('#cuts button').nth(5).click()
    assert 'Fast gate passed' in embedded.locator('#title').text_content()
    embedded.locator('#edition').select_option('synthetic')
    embedded.locator('#cuts button').nth(6).click()
    assert 'unknown' in embedded.locator('#health').text_content()
    for action,message in [('remember','not saved'),('load','Cannot resume'),('reset','Could not clear')]:
        embedded.locator('#'+action).click()
        assert message in embedded.locator('#feedback').text_content()
        assert 'unknown' in embedded.locator('#health').text_content()
    embedded.locator('#cuts button').nth(4).click()
    assert 'recovered' in embedded.locator('#title').text_content()
    assert p.evaluate('document.querySelector("iframe").contentDocument===null')
    ctx.close()
    for width in (1366,320):verify_storage(browser,width)
    for edition in ('history','synthetic'):
        verify_playback(browser,edition)
    browser.close()
    assert errors==[],errors
    stats['extraneousRequests']=0
    print(json.dumps(stats,indent=2))
