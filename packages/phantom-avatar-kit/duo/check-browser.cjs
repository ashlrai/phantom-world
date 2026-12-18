// SPDX-License-Identifier: MIT
// Optional end-to-end proof. Supply Playwright and Chromium locally.
// The generated HTML is the entry point. No development server or network.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require('playwright')
const html=fs.readFileSync(path.join(__dirname,'workshop.html'),'utf8')
const executablePath=process.env.CHROMIUM_PATH ||
  (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
const names=['cinder','spark','buoy','tide']
const kinds=['acknowledge','hold','handoff']
const tag=id=>'[data-id="'+id+'"]'
const cue=kind=>'[data-signal="'+kind+'"]'
const pause=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))

// Only the test observes calls. There is no instrumentation in the HTML.
function meter(disableCanvas) {
  const stats=window.crewStats={frames:[],costs:[],draws:0,triangles:0,uploads:0,bytes:0,blits:0,ticks:0,retired:0}
  if(disableCanvas) {HTMLCanvasElement.prototype.getContext=()=>null;return}
  const gpu=window.WebGL2RenderingContext?.prototype
  if(gpu) {
    const draw=gpu.drawElements,upload=gpu.bufferData,release=gpu.deleteBuffer
    gpu.deleteBuffer=function(buffer){
      release.call(this,buffer)
      stats.retired++
    }
    gpu.drawElements=function(...args){
      draw.apply(this,args)
      stats.triangles+=args[1]/3
      if(++stats.draws%4===0) stats.frames.push(performance.now())
    }
    gpu.bufferData=function(...args){
      upload.apply(this,args)
      stats.uploads++
      stats.bytes+=args[1].byteLength
    }
  }
  const cpu=CanvasRenderingContext2D.prototype,blit=cpu.putImageData
  cpu.putImageData=function(...args){
    blit.apply(this,args)
    stats.blits++
    stats.frames.push(performance.now())
  }
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=fn=>raf(fn.name==='tick'?now=>{
    const before=stats.frames.length, start=performance.now()
    stats.ticks++
    fn(now)
    if(before!==stats.frames.length) stats.costs.push(performance.now()-start)
  }:fn)
}

async function open(browser,{hard=false,touch=false,peak=false}={}) {
  const page=await browser.newPage({offline:true,reducedMotion:'reduce',hasTouch:touch,isMobile:touch,
    deviceScaleFactor:touch||peak?2:1,viewport:touch?{width:390,height:844}:peak?{width:1760,height:1000}:{width:1366,height:852}})
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  page.on('request',r=>requests.push(r.url()))
  page.setDefaultTimeout(6500)
  await page.evaluate(meter,hard)
  await page.setContent(html)
  await pause(page)
  const root=page.locator('#crew-demo')
  const status=key=>root.getAttribute('data-'+key)
  const view=()=>page.locator('.stage').getAttribute('data-view')
  const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click()
  const text=id=>page.locator('#'+id).textContent()
  const stats=()=>page.evaluate(()=>window.crewStats)
  const inject=detail=>root.evaluate((el,data)=>el.dispatchEvent(new CustomEvent('signal-crew:demo',{detail:data})),detail)
  const close=async()=>{
    assert.deepEqual(errors,[],'Unexpected browser errors')
    assert.deepEqual(requests,[],'External resource attempt')
    await page.close()
  }
  assert.equal(await status('models'),'2')
  assert.equal(await status('assemblies'),'4')
  assert.equal(await status('palettes'),'2')
  assert.equal(await status('caller'),'cinder')
  assert.equal(await status('motion'),'reduced')
  assert.equal(await status('phase'),'rest')
  assert.equal(await text('triangles'),'11,704 triangles')
  return {page,root,status,view,click,text,stats,inject,close}
}

// Capture color and occupied pixels immediately after a user control, before
// the browser discards a WebGL back buffer. Inspect every actor quadrant.
async function pixels(ui,kind='clear') {
  const result=await ui.page.evaluate(kind=>{
    const stage=document.querySelector('.stage'),canvas=stage.querySelector('canvas')
    const gl=canvas.getContext('webgl2'),w=canvas.width,h=canvas.height
    document.querySelector(kind==='clear'?'#clear':'[data-signal="'+kind+'"]').click()
    let data
    if(gl) {
      data=new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
    } else data=canvas.getContext('2d').getImageData(0,0,w,h).data
    const stacked=stage.classList.contains('stacked')
    const occupied=[0,0,0,0]
    let edge=0,shape=2166136261,color=2166136261
    for(let i=0;i<data.length;i+=4) {
      if(data[i+3]<128) continue
      const k=i/4, x=k%w, y=gl?h-1-Math.floor(k/w):Math.floor(k/w)
      if(x===0||y===0||x===w-1||y===h-1) edge++
      const slot=stacked?(x>=w/2?1:0)+(y>=h/2?2:0):Math.floor(4*x/w)
      occupied[slot]++
      shape=Math.imul(shape^k,16777619)
      color=Math.imul(color^(data[i]+(data[i+1]<<8)+(data[i+2]<<16)),16777619)
    }
    return {occupied,shape,color,edge,gl:!!gl,error:gl?.getError()||0,w,h}
  },kind)
  assert.equal(result.gl,await ui.view()==='webgl')
  assert.equal(result.error,0)
  assert.equal(result.edge,0,'An actor is clipped')
  assert.ok(result.w*result.h<=(result.gl?1120000:520000))
  assert.ok(result.occupied.every(n=>n>result.w*result.h*.006),JSON.stringify(result))
  return result
}

async function noTicks(ui) {
  await pause(ui.page)
  const old=await ui.stats()
  await ui.page.waitForTimeout(160)
  const current=await ui.stats()
  assert.equal(current.frames.length,old.frames.length,'Unexpected redraw')
  assert.equal(current.ticks,old.ticks,'Unexpected animation timer')
}

async function layout(ui,width) {
  const {page}=ui
  await page.setViewportSize({width,height:830})
  await pause(page)
  const problems=await page.evaluate(()=>{
    const out=[]
    const stage=document.querySelector('.stage').getBoundingClientRect()
    if(document.documentElement.scrollWidth>innerWidth) out.push('horizontal scroll')
    const boxes=[...document.querySelectorAll('.character')].map(el=>{
      const a=el.getBoundingClientRect()
      if(a.left<stage.left-1 || a.right>stage.right+1 || a.top<stage.top-1 || a.bottom>stage.bottom+1)
        out.push('outside stage '+el.dataset.id)
      if(el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1) out.push('text overflow '+el.dataset.id)
      if(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)?.closest('.character')!==el)
        out.push('hit area '+el.dataset.id)
      return a
    })
    for(let i=0;i<boxes.length;i++) for(let j=0;j<i;j++) {
      const a=boxes[i],b=boxes[j]
      if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
        Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1) out.push('overlap '+i+'/'+j)
    }
    for(const b of document.querySelectorAll('button,select,input')) {
      if(b.getClientRects().length===0) continue
      const rect=b.getBoundingClientRect()
      if(rect.width<24 || rect.height<24) out.push('small target '+b.outerHTML.slice(0,65))
      if(b.tagName==='BUTTON' && b.scrollWidth>b.clientWidth+1) out.push('button overflow '+b.textContent.trim())
    }
    return out
  })
  assert.deepEqual(problems,[],'Layout at '+width+'px')
}

async function keyboardAndSignals(ui,webgl) {
  const {page,status,view,stats,click,text,inject}=ui
  assert.equal(await view(),webgl?'webgl':'software')
  const start=await stats()
  if(webgl) {assert.equal(start.uploads,24);assert.equal(start.bytes,350124)}
  else assert.ok(start.blits>=1)
  assert.equal(await page.getByRole('switch',{name:'Reduce motion'}).getAttribute('aria-checked'),'true')
  for(const id of ['roster','motion','cinder']) {
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(()=>document.activeElement.id || document.activeElement.dataset.id),id)
  }
  for(const [dir,who] of [['Right','spark'],['Right','buoy'],['Up','cinder'],['Left','tide'],['Right','cinder']]) {
    await page.keyboard.press('Arrow'+dir)
    assert.equal(await status('caller'),who)
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.id),who)
    assert.equal(await page.locator(tag(who)).getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('.character[aria-pressed=true]').count(),1)
    assert.equal(await page.locator('.character.linked').count(),1)
    assert.equal(await status('cue'),'rest')
  }
  assert.equal((await stats()).uploads,start.uploads)
  assert.equal((await stats()).frames.length,start.frames.length)
  assert.match(await page.getByRole('button',{name:/Cinder, You, human/}).getAttribute('aria-label'),/Paired with Spark/)
  assert.match(await page.getByRole('button',{name:/Buoy, Their chief/}).getAttribute('aria-label'),/Paired with Tide/)
  await noTicks(ui)
  for(const invalid of [{kind:'hold'},{kind:'handoff',from:'tide',to:'buoy'},
    {kind:'hold',from:'buoy',permission:'grant'},{kind:'work',from:'cinder'}]) await inject(invalid)
  assert.equal(await status('phase'),'rest')
  assert.equal((await stats()).frames.length,start.frames.length)
  const base=await pixels(ui), poses=new Set([base.shape])
  for(const [i,kind] of kinds.entries()) {
    const pose=await pixels(ui,kind)
    poses.add(pose.shape)
    assert.equal(await status('cue'),kind)
    assert.equal(await status('phase'),'still')
    assert.equal(await text('phase'),['Acknowledged','Holding','Handed off'][i])
    assert.equal(await page.locator(cue(kind)).getAttribute('aria-pressed'),'true')
    await noTicks(ui)
  }
  assert.equal(poses.size,4)
  await click(tag('tide'))
  assert.match(await text('story'),/Spark passed a blank book to Buoy/)
  await inject({kind:'handoff',from:'buoy',to:'spark'})
  assert.match(await text('story'),/Buoy passed a blank book to Spark/)
  assert.equal(await status('caller'),'tide')
  await page.keyboard.press('Escape')
  assert.equal(await status('cue'),'rest')
  assert.deepEqual(await pixels(ui),base)
  await page.locator(cue('hold')).focus()
  await page.keyboard.press('Enter')
  assert.equal(await text('phase'),'Holding')
  await page.keyboard.press('Escape')
  assert.equal(await text('phase'),'At rest')
  assert.equal((await stats()).uploads,start.uploads)
  await click(tag('cinder'))
  return base
}

async function wardrobeFlow(ui,base) {
  const {page,click,text,status,stats}=ui
  const field=page.locator('#code'), seed=page.locator('#seed')
  const start=await field.inputValue()
  assert.equal(start,'AW1-H-0159-00000-03')
  const original=await stats()
  await click('#part-finish [aria-label="Lagoon"]')
  const same=await pixels(ui)
  assert.equal(same.shape,base.shape)
  assert.notEqual(same.color,base.color)
  assert.equal(await status('assemblies'),'4')
  assert.equal((await stats()).uploads-original.uploads,base.gl?6:0)
  await click('#original')
  await page.locator('#choose-shape').focus()
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.locator('#choose-shape').inputValue(),'1')
  await page.getByRole('button',{name:'Lock silhouette while forging'}).press('Space')
  assert.equal(await text('lock-count'),'1 locked')
  const saved=await field.inputValue()
  await click('#forge')
  const forged=await field.inputValue()
  assert.equal(forged[11],saved[11])
  for(const i of [12,13,14,15]) assert.notEqual(forged[i],saved[i])
  assert.equal(await status('cue'),'rest')
  assert.notEqual((await pixels(ui)).shape,base.shape)
  await click('#select-code')
  assert.equal(await field.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),forged)
  for(const slot of ['headwear','finish','glow','gear']) await click('#part-'+slot+' .lock')
  assert.equal(await text('lock-count'),'5 locked')
  assert.ok(await page.locator('#forge').isDisabled())
  assert.ok(await page.locator('#apply-seed').isDisabled())
  assert.match(await text('notice'),/Unlock one/)
  await click(tag('spark'))
  assert.equal(await text('lock-count'),'0 locked')
  const spark=await field.inputValue()
  for(const value of [forged, start+'x','https://example.invalid/asset','AW1-C-02DA-00000-48']) {
    await field.fill(value)
    await field.press('Enter')
    assert.equal(await field.inputValue(),spark)
    assert.match(await text('notice'),/Invalid chief code/)
  }
  await click(tag('tide'))
  await field.fill(forged)
  await click('#load-code')
  assert.equal(await field.inputValue(),forged)
  assert.equal(await status('caller'),'tide')
  assert.match(await text('companion'),/Buoy/)
  assert.equal(await status('cue'),'rest')
  await click('#original')
  await click(tag('cinder'))
  assert.equal(await text('lock-count'),'5 locked')
  assert.equal(await field.inputValue(),forged)
  await click('#original')
  assert.equal(await text('lock-count'),'0 locked')
  for(const invalid of ['-1','012','65536','1.6','']) {
    await seed.fill(invalid)
    await seed.press('Enter')
    assert.match(await text('notice'),/0 to 65535/)
    assert.equal(await field.inputValue(),start)
  }
  await seed.fill('0')
  await seed.press('Enter')
  assert.equal(await field.inputValue(),'AW1-H-0000-21111-93')
  await click('#original')
  assert.deepEqual(await pixels(ui),base)
  assert.equal(await status('models'),'2')
  if(base.gl) {
    const now=await stats()
    assert.equal(now.uploads-now.retired,24,'Six live buffers per character')
    assert.ok(now.retired>=6)
  }
  await noTicks(ui)
}

async function smallSilhouettes(ui) {
  const {page,click}=ui
  for(const name of ['buoy','tide']) {
    await click(tag(name))
    await click('#part-finish [aria-label="Foundry"]')
    await click('#part-glow [aria-label="Sea glass"]')
    await page.locator('#choose-gear').selectOption('0')
  }
  // Sample alpha on a 32 px/metre grid. Align feet and mirror the second
  // pair to remove the opposite camera angle. Ignore colors and all text.
  const distance=await page.evaluate(()=>{
    const stage=document.querySelector('.stage'), c=stage.querySelector('canvas')
    const gl=c.getContext('webgl2'),w=c.width,h=c.height
    document.getElementById('clear').click()
    let data
    if(gl) {
      data=new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
    } else data=c.getContext('2d').getImageData(0,0,w,h).data
    const unit=parseFloat(stage.style.getPropertyValue('--unit'))*w/stage.clientWidth
    const masks=[...document.querySelectorAll('.character')].map((el,index)=>{
      const origin=parseFloat(el.style.getPropertyValue('--x'))*w/100
      const floor=parseFloat(el.style.getPropertyValue('--base'))*h/stage.clientHeight
      const result=[]
      for(let row=0;row<64;row++) for(let col=-16;col<16;col++) {
        const x=Math.floor(origin+(index<2?1:-1)*(col+.5)*unit/32)
        const y=Math.floor(floor-(row+.5)*unit/32)
        result.push(data[((gl?h-1-y:y)*w+x)*4+3]>127)
      }
      return result
    })
    const compare=(a,b)=>{
      const first=masks[a],second=masks[b]
      const different=first.filter((p,i)=>p!==second[i]).length
      const union=first.filter((p,i)=>p||second[i]).length
      return Math.round(1000*different/union)/10
    }
    return {humans:compare(0,3),chiefs:compare(1,2),pairA:compare(0,1),pairB:compare(3,2)}
  })
  console.log('Shared finish, trim and emblem, 64 px silhouette difference (%)',distance)
  assert.ok(distance.humans>=4 && distance.chiefs>=4)
  assert.ok(distance.pairA>=20 && distance.pairB>=20)
  for(const name of ['buoy','tide']) {
    await click(tag(name))
    await click('#original')
  }
  await click(tag('cinder'))
}

async function responsive(ui) {
  const {page,click,view}=ui
  const mode=await view()
  for(const [i,width] of [1440,1180,1024,956,955,760,650,600,390,320].entries()) {
    await layout(ui,width)
    await click(tag(i%2?'tide':'cinder'))
    await pixels(ui)
    if(width<=955) await click('button[data-panel="signals"]')
    await pixels(ui,'handoff')
    await click('#roster')
    assert.equal(await view(),'roster')
    assert.equal(await page.locator('#state-buoy').innerText(),i%2?'Book passed':'Book received')
    await page.evaluate(()=>window.scrollTo(0,0))
    await layout(ui,width)
    await click('#roster')
    assert.equal(await view(),mode)
    await click('#clear')
    if(width<=955) await click('button[data-panel="looks"]')
    await page.evaluate(()=>window.scrollTo(0,0))
  }
}

async function touchFlow(ui,hard) {
  const {page,click,status,view,text}=ui
  if(hard) {
    assert.equal(await view(),'roster')
    assert.ok(await page.locator('#roster').isDisabled())
  }
  await click(tag('buoy'))
  assert.equal(await status('caller'),'buoy')
  await click('#part-headwear .lock')
  await click('#forge')
  assert.equal(await page.locator('#choose-headwear').inputValue(),'1')
  assert.equal(await status('cue'),'rest')
  await click('button[data-panel="signals"]')
  for(const [kind,expected] of [['acknowledge','Acknowledged'],['hold','Holding'],['handoff','Handed off']]) {
    await click(cue(kind))
    assert.equal(await text('phase'),expected)
    assert.equal(await status('phase'),'still')
    if(hard) assert.equal(await view(),'roster')
  }
  assert.match(await text('story'),/Buoy passed a blank book to Spark/)
  await click('button[data-panel="looks"]')
  assert.match(await text('mobile-state'),/Handed off/)
  await click('#original')
  assert.equal(await status('cue'),'handoff')
  await click('button[data-panel="signals"]')
  await click('#clear')
  await click(tag('cinder'))
  await click(cue('hold'))
  if(!hard) await click('#roster')
  assert.equal(await view(),'roster')
  assert.equal(await text('state-cinder'),'Palms raised')
  assert.equal(await text('state-spark'),'Palms raised')
  assert.equal(await text('state-buoy'),'At rest')
  await layout(ui,320)
  await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'})
  await layout(ui,320)
  await page.emulateMedia({forcedColors:'none',reducedMotion:'reduce'})
  await click('#clear')
  if(!hard) await click('#roster')
  await noTicks(ui)
}

const round=n=>Math.round(n*10)/10
function percentiles(values) {
  assert.ok(values.length>0)
  const ordered=[...values].sort((a,b)=>a-b)
  return [.5,.95].map(q=>round(ordered[Math.ceil(ordered.length*q)-1]))
}

// Measure one finite sequence through the same visible controls as a user.
// Durations include JS submission or software rasterization. They do not
// include GPU completion or measure a production scene's presentation time.
async function bench(ui,touch=false,triangles=11704) {
  const {page,status,stats,click,view}=ui
  const mode=await view()
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.waitForFunction(()=>document.querySelector('#crew-demo').dataset.motion==='full')
  await noTicks(ui)
  const start=await stats()
  const counts=[],intervals=[],costs=[]
  for(const kind of kinds) {
    const old=await stats()
    await click(cue(kind))
    assert.equal(await status('phase'),'playing')
    await page.waitForFunction(()=>document.querySelector('#crew-demo').dataset.phase==='still')
    const current=await stats()
    const frames=current.frames.slice(old.frames.length)
    assert.ok(frames.length>2,'No intermediate frames during '+kind)
    counts.push(frames.length)
    intervals.push(...frames.slice(1).map((v,i)=>v-frames[i]))
    costs.push(...current.costs.slice(old.costs.length))
    assert.equal(current.uploads,old.uploads,'No pose may upload a mesh')
    assert.equal(current.draws-old.draws,mode==='webgl'?frames.length*4:0)
    assert.equal(current.triangles-old.triangles,mode==='webgl'?frames.length*triangles:0)
    assert.equal(current.blits-old.blits,mode==='software'?frames.length:0)
    await noTicks(ui)
  }
  const end=await stats()
  assert.equal(end.uploads,start.uploads)
  const [w,h]=await page.locator('canvas').evaluate(c=>[c.width,c.height])
  assert.ok(w*h<=(mode==='webgl'?1120000:520000))
  console.log(JSON.stringify({mode,touch,triangles,buffer:[w,h],frames:counts,draws:end.draws-start.draws,
    uploads:end.uploads-start.uploads,blits:end.blits-start.blits,intervalMsP50P95:percentiles(intervals),
    framesPerSecond:round(1000*intervals.length/intervals.reduce((a,b)=>a+b,0)),
    callbackMsP50P95:percentiles(costs)}))
  await click(cue('acknowledge'))
  await click('#motion')
  assert.equal(await status('phase'),'still')
  await noTicks(ui)
  await click('#motion')
  assert.equal(await status('phase'),'still','Unfreezing cannot replay a cue')
  await click(cue('handoff'))
  await click('#clear')
  assert.equal(await status('phase'),'rest')
  await noTicks(ui)
}

async function heaviest(ui) {
  const {page,click,text,status,stats}=ui
  // These are per-character triangle maxima from enumerating all assemblies.
  for(const name of names) {
    await click(tag(name))
    await page.locator('#choose-shape').selectOption(['cinder','tide'].includes(name)?'2':'1')
    await page.locator('#choose-headwear').selectOption('1')
    await page.locator('#choose-gear').selectOption('2')
  }
  assert.equal(await text('triangles'),'12,944 triangles')
  assert.equal(await status('models'),'2')
  assert.equal(await status('cue'),'rest')
  const now=await stats()
  if(now.uploads) assert.equal(now.uploads-now.retired,24)
  await pixels(ui)
  await bench(ui,false,12944)
}

async function contextLoss(ui) {
  const {page,click,status,text}=ui
  await click(tag('buoy'))
  await click('#forge')
  await click(cue('handoff'))
  const current=await page.locator('#code').inputValue()
  const supported=await page.evaluate(()=>{
    window.loss=document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')
    if(!window.loss) return false
    window.loss.loseContext()
    return true
  })
  if(!supported) {console.log('Context loss extension unavailable');return}
  await page.waitForFunction(()=>document.querySelector('.stage').dataset.view==='roster')
  assert.ok(await page.locator('#roster').isDisabled())
  assert.equal(await text('state-spark'),'Book received')
  await page.evaluate(()=>window.loss.restoreContext())
  await page.waitForFunction(()=>document.querySelector('.stage').dataset.view==='webgl')
  assert.equal(await status('caller'),'buoy')
  assert.equal(await page.locator('#code').inputValue(),current)
  assert.equal(await status('phase'),'still')
  assert.match(await text('story'),/Buoy passed a blank book to Spark/)
  await noTicks(ui)
  console.log('Passed WebGL context loss and restoration.')
}

async function scriptOff(browser) {
  const page=await browser.newPage({offline:true,javaScriptEnabled:false})
  const requests=[]
  page.on('request',r=>requests.push(r.url()))
  await page.setContent(html)
  assert.match(await page.locator('noscript').textContent(),/Cinder.*Spark/s)
  assert.match(await page.locator('.offline').innerText(),/Tide.*Buoy/s)
  assert.equal(await page.locator('button:visible').count(),0)
  assert.deepEqual(requests,[])
  await page.close()
  console.log('Passed the static roster with scripts disabled.')
}

async function run(webgl) {
  const browser=await chromium.launch({executablePath,headless:true,
    args:webgl?['--enable-unsafe-swiftshader']:['--disable-webgl']})
  try {
    const mode=webgl?'webgl':'software'
    console.log('Chromium '+browser.version()+' / '+mode)
    const ui=await open(browser)
    const base=await keyboardAndSignals(ui,webgl)
    await wardrobeFlow(ui,base)
    await smallSilhouettes(ui)
    if(webgl) await contextLoss(ui)
    await responsive(ui)
    await ui.close()
    const desktop=await open(browser)
    await bench(desktop)
    await desktop.close()
    const mobile=await open(browser,{touch:true})
    assert.equal(await mobile.view(),mode)
    await touchFlow(mobile,false)
    await layout(mobile,390)
    await bench(mobile,true)
    await mobile.close()
    const peak=await open(browser,{peak:true})
    await heaviest(peak)
    await peak.close()
    if(!webgl) {
      await scriptOff(browser)
      const hard=await open(browser,{hard:true,touch:true})
      await touchFlow(hard,true)
      await hard.close()
      console.log('Passed without a drawing context, using the text roster.')
    }
    console.log('Passed keyboard, touch, motion, wardrobe, injected signals and 10 widths. Zero requests.')
  } finally {await browser.close()}
}

;(async()=>{
  const {buildWorkshop}=await import('./build.mjs')
  assert.ok(html===await buildWorkshop(),'Run node duo/build.mjs first')
  await run(true)
  await run(false)
})().catch(e=>{console.error(e);process.exitCode=1})
