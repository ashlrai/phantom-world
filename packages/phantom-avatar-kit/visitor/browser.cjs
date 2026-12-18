// SPDX-License-Identifier: MIT
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { readFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')
const html = readFileSync(join(__dirname,'crew-card.html'),'utf8')
const out = process.env.SCREENSHOT_DIR
const errors = []
if (out) mkdirSync(out,{recursive:true})

async function shot(page,name) {
  if (out) await page.screenshot({path:join(out,name+'.png'), fullPage:true})
}
async function open(browser,width,height,mode) {
  const p = await browser.newPage({viewport:{width,height},offline:true,serviceWorkers:'block',
    hasTouch:width<500,isMobile:width<500,reducedMotion:mode==='normal'?'no-preference':'reduce'})
  p.setDefaultTimeout(5000)
  for (const event of ['websocket','download','popup','request','pageerror']) {
    p.on(event,e=>errors.push(event+' '+String(e)))
  }
  p.on('console',msg=>{if (msg.type()==='error') errors.push(msg.text())})
  await p.evaluate(mode=>{
    for (const [target,props] of [[window,['localStorage','sessionStorage','indexedDB','caches']],
      [document,['cookie']],[navigator,['storage','clipboard','serviceWorker']]]) {
      for (const prop of props) {
        function denied() { console.error('Unexpected '+prop); throw Error(prop) }
        Object.defineProperty(target,prop,{get:denied,set:denied})
      }
    }
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function(kind,...args) {
      if (mode==='text' || (mode==='software' && kind==='webgl2')) return null
      return context.call(this,kind,...args)
    }
    window.framesDrawn = 0
    for (const [proto,key] of [[WebGL2RenderingContext.prototype,'clear'],[CanvasRenderingContext2D.prototype,'putImageData']]) {
      const fn = proto[key]
      proto[key] = function(...args) { window.framesDrawn++; return fn.apply(this,args) }
    }
  },mode)
  await p.setContent(html)
  await p.waitForSelector('#duo:visible')
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  assert.deepEqual(errors,[])
  assert.equal(await p.textContent('#alias'),'Echo')
  assert.equal(await p.textContent('#chief'),'Pip')
  assert.match(await p.textContent('#boundary'),/separately in the lobby/)
  assert.equal(await p.locator('a,form,iframe,input:not([type=radio])').count(),0)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if (mode!=='text') assert.ok(await p.evaluate(()=>window.framesDrawn>0))
  return p
}

async function focus(p,id) {
  const actual = await p.evaluate(()=>{
    const e=document.activeElement, r=e.getBoundingClientRect()
    return [e.id||e.name,r.y>=0 && r.bottom<=innerHeight]
  })
  assert.deepEqual(actual,[id,true])
}

async function keyboard(browser) {
  const p=await open(browser,1280,900,'normal')
  const press=k=>p.keyboard.press(k)
  await shot(p,'desktop')
  for (const id of ['crewTab','pressTab','bookTab','wave']) {
    await press('Tab')
    await focus(p,id)
  }
  await press('Space')
  assert.equal(await p.textContent('#wave'),'Stop')
  await press('Escape')
  assert.equal(await p.textContent('#motion'),'At rest')
  await press('Tab')
  await press('Enter')
  assert.equal(await p.textContent('#turn'),'Stop')
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.waitForFunction(()=>document.querySelector('#motion').textContent==='Still poses')
  await press('Tab')
  await focus(p,'duo')
  await press('ArrowDown')
  for (const key of ['outfit','shell','tint']) {
    await press('Tab')
    await focus(p,key)
    await press('ArrowRight')
  }
  await press('Tab')
  await focus(p,'show')
  await press('Enter')
  await focus(p,'title')
  assert.equal(await p.textContent('#title'),'Visitor card')
  assert.equal(await p.textContent('#alias'),'Cinder')
  assert.equal(await p.textContent('#chief'),'Spark')
  assert.equal(await p.textContent('#job'),'Signal pilot')
  assert.equal(await p.textContent('#finish'),'Moth shell')
  assert.equal(await p.textContent('#signal'),'Amber')
  await press('Escape')
  await focus(p,'duo')
  await p.close()
  console.log('Desktop · keyboard, focus return, interrupt and live reduced motion passed')
}

async function phone(browser,width,height) {
  const p=await open(browser,width,height,'software')
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('fieldset label,button,select')].filter(e=>e.getClientRects().length).every(e=>{
    const r=e.getBoundingClientRect()
    return r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth
  })))
  await p.selectOption('#duo',{label:'Tide & Buoy'})
  for (const name of ['Track keeper','Orb','Iris']) await p.getByRole('radio',{name,exact:true}).tap()
  await p.tap('#show')
  await focus(p,'title')
  assert.equal(await p.textContent('#job'),'Track keeper')
  assert.equal(await p.textContent('#finish'),'Orb shell')
  assert.equal(await p.textContent('#signal'),'Iris')
  assert.equal(await p.textContent('#chief'),'Buoy')
  await p.tap('#wave')
  assert.equal(await p.textContent('#motion'),'Wave · Still pose')
  const count=await p.evaluate(()=>window.framesDrawn)
  await p.waitForTimeout(220)
  assert.equal(await p.evaluate(()=>window.framesDrawn),count)
  await shot(p,'visitor-'+width)
  await p.tap('#edit')
  await focus(p,'duo')
  assert.equal(await p.textContent('#motion'),'Still poses')
  assert.equal(await p.getByRole('radio',{name:'Iris'}).isChecked(),true)
  await p.close()
  console.log(width+'×'+height+' · touch, software drawing, static wave, edit passed')
}

async function run() {
  assert.equal(html,await (await import('./build.mjs')).buildCard())
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
  try {
    await keyboard(browser)
    await phone(browser,320,568)
    await phone(browser,390,844)
    const p=await open(browser,320,568,'text')
    assert.ok(await p.isVisible('#fallback'))
    assert.ok(await p.isDisabled('#wave'))
    await p.getByRole('radio',{name:'Moth'}).tap()
    await p.tap('#show')
    assert.equal(await p.textContent('#finish'),'Moth shell')
    await p.close()
    assert.deepEqual(errors,[])
    console.log('Text fallback passed · no requests, storage, sockets, popups or downloads')
  } finally { await browser.close() }
}
run().catch(err=>{console.error(err);process.exitCode=1})
