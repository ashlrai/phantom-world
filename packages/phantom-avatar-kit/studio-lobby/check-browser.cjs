// SPDX-License-Identifier: MIT
// Optional development check. Supply Chromium and Playwright separately.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {chromium} = require('playwright')
const html = fs.readFileSync(path.join(__dirname,'dist','studio.html'),'utf8')
const failures=[]
const out=process.env.SCREENSHOT_DIR
if(out) fs.mkdirSync(out,{recursive:true})

async function open(browser,options={},textOnly=false) {
  const page=await browser.newPage({offline:true,viewport:{width:1366,height:900},...options})
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>failures.push(e.message))
  page.on('request',()=>failures.push('Unexpected request'))
  page.on('websocket',()=>failures.push('Unexpected socket'))
  page.on('download',()=>failures.push('Unexpected download'))
  page.on('popup',()=>failures.push('Unexpected popup'))
  page.on('console',msg=>{if(msg.type()==='error') failures.push(msg.text())})
  await page.evaluate(disable=>{
    // Fail even if an unavailable API is accessed inside a try/catch.
    for(const [target,names] of [
      [window,['localStorage','sessionStorage','indexedDB','caches','cookieStore']],
      [navigator,['storage','serviceWorker','clipboard']],
      [document,['cookie']],
    ]) for(const key of names) {
      const denied=()=>{console.error('Unexpected access to '+key);throw Error(key)}
      Object.defineProperty(target,key,{get:denied,set:denied,configurable:true})
    }
    window.metrics={frames:0,uploads:0,draws:0}
    if(disable) HTMLCanvasElement.prototype.getContext=()=>null
    for(const [proto,key,counter] of [
      [WebGL2RenderingContext.prototype,'drawElements','draws'],
      [WebGL2RenderingContext.prototype,'clear','frames'],
      [WebGL2RenderingContext.prototype,'bufferData','uploads'],
      [CanvasRenderingContext2D.prototype,'putImageData','frames']]) {
      const original=proto[key]
      proto[key]=function(...args){
        if(this.canvas.id==='stage') window.metrics[counter]++
        return original.apply(this,args)
      }
    }
  },textOnly)
  await page.setContent(html)
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  assert.deepEqual(failures,[])
  assert.equal(await page.textContent('#caption'),'Ranger · Orb · Amber')
  return page
}
async function capture(p,name,fullPage=true) {
  if(out) {
    await p.waitForTimeout(350)
    await p.screenshot({path:path.join(out,name+'.png'),fullPage})
  }
}
async function fits(p) {
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth)))
}
async function comparisonFocus(browser,width,height,textSize) {
  const p=await open(browser,{viewport:{width,height}})
  await p.evaluate(size=>{document.documentElement.style.fontSize=size+'%'},textSize)
  const press=key=>p.keyboard.press(key)
  async function visibleFocus(id) {
    // Focus alone can pass with the entire button clipped by the scrollport.
    const box=await p.evaluate(()=>{
      const el=document.activeElement, rect=el.getBoundingClientRect()
      const clip=el.closest('dialog')?.getBoundingClientRect()
      const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)
      return {id:el.id,top:rect.top,bottom:rect.bottom,hit:el.contains(hit),
        start:Math.max(0,clip?.top??0),end:Math.min(innerHeight,clip?.bottom??innerHeight)}
    })
    assert.equal(box.id,id)
    assert.ok(box.hit && box.start<=box.top && box.bottom<=box.end,JSON.stringify(box))
  }
  await p.focus('#tint [title=Rose]')
  await press('Enter')
  await p.focus('#review')
  await press('Enter')
  assert.ok(await p.locator('#compare').evaluate(d=>d.scrollHeight>d.clientHeight))
  await visibleFocus('cancel')
  await press('Escape')
  await visibleFocus('review')
  await press('Enter')
  await visibleFocus('cancel')
  await press('End')
  await p.waitForFunction(()=>document.querySelector('#change-list').getBoundingClientRect().bottom<=
    document.querySelector('#compare .actions').getBoundingClientRect().top)
  await visibleFocus('cancel')
  await press('Tab')
  await visibleFocus('confirm')
  await press('Enter')
  assert.equal(await p.textContent('#compare-title'),'Look receipt')
  await visibleFocus('cancel')
  await press('Enter')
  await visibleFocus('review')
  console.log('Comparison focus passed',width,height,textSize+'%')
  await p.close()
}
async function desktop(browser) {
  const p=await open(browser)
  const metrics=()=>p.evaluate(()=>({...window.metrics}))
  const click=s=>p.click(s)
  const key=k=>p.keyboard.press(k)
  const text=s=>p.textContent(s)
  assert.ok((await metrics()).draws>0,'WebGL2 required in first run')
  await capture(p,'01-studio')
  const idle=await metrics()
  await p.waitForTimeout(200)
  assert.deepEqual(await metrics(),idle)
  await p.focus('[data-action=wave]')
  await key('Enter')
  await p.waitForFunction(n=>window.metrics.frames>=n+3,idle.frames)
  const playing=await metrics()
  assert.equal(playing.uploads,idle.uploads)
  assert.equal(playing.draws-idle.draws,2*(playing.frames-idle.frames))
  await key('Escape')
  assert.equal(await text('#motion-state'),'At rest')
  const stopped=await metrics()
  await p.waitForTimeout(160)
  assert.deepEqual(await metrics(),stopped)
  await click('[data-action=walk]')
  await click('[data-action=inspect]')
  assert.match(await text('#motion-state'),/inspect/)
  await click('#suit button[value=Pilot]')
  assert.equal(await text('#motion-state'),'At rest')
  await click('#shell button[value=Kite]')
  await click('#tint [title=Iris]')
  await click('#reduce')
  await click('[data-action=wave]')
  const pose=await metrics()
  await p.waitForTimeout(190)
  assert.deepEqual(await metrics(),pose)
  assert.equal(await text('#motion-state'),'Pose · wave')
  await capture(p,'02-wave')
  await click('#game-view')
  await capture(p,'03-game-model')
  await click('#review')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'cancel')
  await key('Escape')
  await click('#lobby')
  assert.match(await text('#one p'),/Ranger · Orb/)
  await key('Escape')
  await p.focus('#review')
  await key('Enter')
  await key('Tab')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'confirm')
  await key('Enter')
  assert.equal(await text('#compare-title'),'Look receipt')
  assert.match(await text('#after p'),/Iris #c4a0ff/)
  assert.match(await text('#before p'),/Amber #ffab68/)
  await capture(p,'04-receipt')
  await key('Enter')
  assert.equal(await p.locator('dialog[open]').count(),0)
  await click('#lobby')
  await capture(p,'05-local-lobby')
  await click('[data-edit="1"]')
  assert.equal(await text('#caption'),'Keeper · Moth · Sea glass')
  await click('#tint [title=Rose]')
  await click('[data-slot="0"]')
  assert.equal(await text('#caption'),'Pilot · Kite · Iris')
  await click('#receipt')
  await click('#confirm')
  assert.equal(await text('#compare-title'),'Restore previous look?')
  await click('#cancel')
  assert.equal(await text('#caption'),'Pilot · Kite · Iris')
  await click('#receipt')
  await click('#confirm')
  await click('#confirm')
  await click('#cancel')
  assert.equal(await text('#caption'),'Ranger · Orb · Amber')
  await click('[data-slot="1"]')
  assert.equal(await text('#caption'),'Keeper · Moth · Rose')
  await click('#discard')
  await key('Enter')
  assert.equal(await text('#badge'),'Draft')
  await click('#discard')
  await click('#reset-ok')
  assert.equal(await text('#caption'),'Keeper · Moth · Sea glass')
  await click('#import')
  for(const bad of ['{}','{"suit":"Keeper","shell":"Moth","tint":"#ffab68","v":1}','AW1-H-0159-00000-03']) {
    await p.fill('#data',bad)
    assert.ok(await p.isDisabled('#transfer-action'))
  }
  await key('Escape')
  await p.waitForFunction(()=>document.querySelector('#data').value==='')
  await click('#import')
  await click('#aw')
  await p.fill('#human','AW1-H-0159-00000-03')
  await p.fill('#chief','AW1-C-02DA-00000-49')
  await click('#transfer-action')
  await p.waitForFunction(()=>[...document.querySelectorAll('#transfer input')].every(el=>!el.value))
  assert.match(await text('#after p'),/Amber/)
  await key('Escape')
  assert.equal(await text('#caption'),'Keeper · Moth · Sea glass')
  await click('#reduce')
  await click('[data-action=turn]')
  await p.evaluate(()=>{
    const gl=document.querySelector('#stage').getContext('webgl2')
    window.loss=gl.getExtension('WEBGL_lose_context')
    window.loss.loseContext()
  })
  await p.waitForSelector('#text-stage')
  assert.ok(await p.isDisabled('[data-action=walk]'))
  await p.evaluate(()=>window.loss.restoreContext())
  await p.waitForSelector('#stage')
  assert.equal(await text('#motion-state'),'At rest')
  await click('[data-action=turn]')
  await p.waitForFunction(()=>document.querySelector('#stop').disabled)
  assert.equal(await text('#motion-state'),'At rest')
  const size=await p.evaluate(()=>[document.querySelector('#stage').width,document.querySelector('#stage').height])
  console.log('WebGL2',size,'idle',idle,'playing',playing,'stopped',stopped)
  await p.close()
}
async function mobile(browser) {
  const p=await open(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'})
  const tap=s=>p.tap(s)
  assert.equal(await p.getAttribute('#reduce','aria-checked'),'true')
  await tap('[data-action=inspect]')
  assert.equal(await p.textContent('#motion-state'),'Pose · inspect')
  await tap('#stop')
  await tap('#suit button[value=Keeper]')
  await tap('#shell button[value=Moth]')
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight))
  await tap('#tint [title=Sky]')
  await fits(p)
  const stage=await p.locator('#stage').boundingBox()
  assert.ok(stage.y>=0 && stage.y+stage.height<844)
  await capture(p,'06-touch-edit',false)
  await tap('#review')
  await tap('#confirm')
  assert.equal(await p.textContent('#compare-title'),'Look receipt')
  await fits(p)
  await capture(p,'07-touch-receipt',false)
  await tap('#cancel')
  await tap('#export')
  const value=await p.inputValue('#data')
  assert.equal(value,'{"suit":"Keeper","shell":"Moth","tint":"#76ceff"}')
  await tap('#transfer [data-close]')
  await p.waitForFunction(()=>document.querySelector('#data').value==='')
  await tap('[data-slot="1"]')
  await tap('#tint [title=Sun]')
  await tap('#import')
  await p.fill('#data',value)
  await tap('#transfer-action')
  assert.match(await p.textContent('#compare-info'),/unfinished draft/)
  await tap('#cancel')
  assert.equal(await p.textContent('#caption'),'Keeper · Moth · Sun')
  await p.setViewportSize({width:320,height:568})
  await fits(p)
  await tap('#review')
  await fits(p)
  await tap('#cancel')
  await p.close()
}
async function textOnly(browser) {
  const p=await open(browser,{viewport:{width:320,height:600}},true)
  assert.ok(await p.isVisible('#text-stage'))
  assert.ok(await p.isDisabled('[data-action=turn]'))
  await p.click('#tint [title=Rose]')
  await p.click('#review')
  await p.click('#confirm')
  assert.match(await p.textContent('#after p'),/Rose #ff809c/)
  await fits(p)
  await p.close()
}

async function pixels(browser) {
  const p=await open(browser,{viewport:{width:390,height:780}})
  assert.ok(await p.evaluate(()=>!!document.querySelector('#stage').getContext('2d')))
  const result=await p.evaluate(()=>{
    const el=s=>document.querySelector(s), click=s=>el(s).click()
    const canvas=el('#stage'),ctx=canvas.getContext('2d')
    function frame() {
      const {width,height}=canvas
      return new Uint32Array(ctx.getImageData(0,0,width,height).data.buffer)
    }
    function same(a,b) {return a.length===b.length && a.every((v,i)=>b[i]===v)}
    const frames=[[],[]]
    let count=0
    for(const s of document.querySelectorAll('#suit button'))
      for(const c of document.querySelectorAll('#shell button'))
        for(const t of document.querySelectorAll('#tint button')) {
          click('[data-slot="0"]')
          s.click();c.click();t.click()
          click('#studio-view')
          const studio=frame()
          click('#game-view')
          const game=frame()
          click('#export')
          const wire=el('#data').value
          if(wire!==JSON.stringify({suit:s.value,shell:c.value,tint:t.value})) throw Error('export mismatch')
          click('#transfer [data-close]')
          click('[data-slot="1"]')
          click('#import')
          el('#data').value=wire
          el('#data').dispatchEvent(new Event('input'))
          click('#transfer-action')
          if(el('#confirm').hidden) throw Error('Unexpected no-op')
          click('#confirm')
          if(el('#compare-title').textContent!=='Look receipt') throw Error('No receipt')
          click('#cancel')
          if(!same(game,frame())) throw Error('Game pixels changed '+wire)
          click('#studio-view')
          if(!same(studio,frame())) throw Error('Studio pixels changed '+wire)
          click('#export')
          if(el('#data').value!==wire) throw Error('Round-trip text changed')
          click('#transfer [data-close]')
          for(const [i,rgba] of [studio,game].entries()) {
            if(!rgba.some(Boolean) || frames[i].some(old=>same(old,rgba))) throw Error('Duplicate or blank '+wire)
            frames[i].push(rgba)
          }
          count++
        }
    return {count,width:canvas.width,height:canvas.height}
  })
  assert.equal(result.count,54)
  console.log('CPU exact RGBA + text round trips in both views',result)
  await p.close()
}
async function run() {
  const {buildStudio}=await import('./build.mjs')
  assert.ok(html===await buildStudio(),'Stale demo. Run node build.mjs before testing.')
  for(const gpu of [true,false]) {
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,
      args:gpu?['--enable-unsafe-swiftshader']:['--disable-webgl']})
    try {
      console.log('Chromium',browser.version(),gpu?'WebGL2':'software')
      if(gpu) {
        await comparisonFocus(browser,1024,340,100)
        await comparisonFocus(browser,1170,640,200)
        await desktop(browser)
        await mobile(browser)
        await textOnly(browser)
      }
      else await pixels(browser)
      assert.deepEqual(failures,[])
    } finally {await browser.close()}
  }
  console.log('Passed. No page errors, console errors or requests.')
}
run().catch(e=>{console.error(e);process.exitCode=1})
