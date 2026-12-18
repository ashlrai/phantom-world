// SPDX-License-Identifier: MIT
import { gpuStage, cpuStage } from '../studio/view.mjs'
import { createDirector, roster, actorById, cueName } from './crew.mjs'
import { firstLooks, optionsFor, partKeys, setPart, forgeSeed, forgeNext, shareCode, parseCode } from './recipe.mjs'
import { finishColors, glowColors, createWardrobe } from './wardrobe.mjs'
import { poseCrew, stageLayout } from './motion.mjs'

const byId=id=>document.getElementById(id)
const root=byId('crew-demo'), scene=root.querySelector('.stage'), canvas=scene.querySelector('canvas')
const wardrobe=createWardrobe(), {entries}=wardrobe
const director=createDirector(), media=matchMedia('(prefers-reduced-motion: reduce)')
const partLabels=['Silhouette','Headpiece','Finish','Light trim','Emblem']
let selected=0, reduced=media.matches, listMode=false, draw=null, renderer='', lastFrame=-1
let pending=0, settled=false, layout, lastState=''
const current=()=>entries[selected]
function element(tag,cls,text) {
  const el=document.createElement(tag)
  if(cls) el.className=cls
  if(text!==undefined) el.textContent=text
  return el
}
function note(text='',error=false) {
  byId('notice').classList.toggle('error',error)
  byId('notice').textContent=text
}
function lookNames(e) {
  return partKeys.map((key,i)=>optionsFor(e.person.role,key)[e.look.parts[i]])
}

function actionLine(e,frame) {
  const event=frame.event
  if(!event) return 'At rest'
  const from=actorById(event.from)
  if(event.kind==='handoff') {
    if(e.person.role==='human') return 'Watching'
    if(e.person.id===event.to) return frame.running?'Reaching':'Book received'
    return frame.running?'Passing book':'Book passed'
  }
  if(e.person.team!==from.team) return 'At rest'
  if(event.kind==='hold') return frame.running?'Raising palms':'Palms raised'
  return frame.running?'Waving':'Hand raised'
}
function announce(frame) {
  const event=frame.event
  const state=(event?.kind||'rest')+'/'+event?.from+'/'+frame.running
  if(state===lastState) return
  lastState=state
  const from=actorById(event?.from)
  let phase='At rest', story='Choose a character, then send a local cue.'
  if(event) {
    const pair=from.name+' and '+from.partner
    if(event.kind==='acknowledge') {
      phase=frame.running?'Acknowledging':'Acknowledged'
      story=pair+' nod and raise a hand.'
    } else if(event.kind==='hold') {
      phase=frame.running?'Raising hands':'Holding'
      story=pair+' show both palms. Clear the cue to lower them.'
    } else {
      const giver=from.team===0?'Spark':'Buoy', target=actorById(event.to).name
      phase=frame.running?'Passing':'Handed off'
      story=from.name+' calls the pass. '+giver+(frame.running?' passes':' passed')+' a blank book to '+target+'.'
    }
  }
  root.dataset.cue=event?.kind||'rest'
  root.dataset.phase=frame.running?'playing':event?'still':'rest'
  byId('phase').textContent=phase
  byId('story').textContent=story
  byId('mobile-state').textContent=event?phase+' · '+story:''
  for(const button of root.querySelectorAll('[data-signal]'))
    button.setAttribute('aria-pressed',String(event?.kind===button.dataset.signal))
  for(const e of entries) e.line.textContent=actionLine(e,frame)
}
function syncMode() {
  const list=!draw || listMode
  scene.classList.toggle('list',list)
  byId('roster').disabled=!draw
  byId('roster').setAttribute('aria-pressed',String(list))
  byId('motion').setAttribute('aria-checked',String(reduced))
  byId('mode').textContent=list?'Text roster':renderer
  scene.dataset.view=list?'roster':renderer==='WebGL 2'?'webgl':'software'
  root.dataset.motion=reduced?'reduced':'full'
}
function initGraphics() {
  draw=null
  try {
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
    if(gl) {draw=gpuStage(gl);renderer='WebGL 2'}
    else if(canvas.getContext('2d')) {draw=cpuStage(canvas);renderer='Software 3D'}
  } catch { draw=null }
  syncMode()
}
function paint(now=performance.now()) {
  if(!layout || document.hidden) return
  const frame=director.frame(now,reduced || settled || listMode || !draw)
  if(!frame.running && frame.event) settled=true
  announce(frame)
  if(!draw || listMode) return
  const {width,height,pitch,scale,floor}=layout
  const cap=renderer==='WebGL 2'?1120000:520000
  const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(cap/(width*height)))
  const w=Math.max(1,Math.floor(width*ratio)), h=Math.max(1,Math.floor(height*ratio))
  if(canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h}
  poseCrew(entries,frame,layout)
  try {
    draw(entries,pitch,scale*ratio,floor*ratio,w,h)
  } catch {
    draw=null
    syncMode()
    paint(now)
    return
  }
  lastFrame=now
  if(frame.running && !pending) pending=requestAnimationFrame(tick)
}
function tick(now) {
  pending=0
  if(document.hidden) return
  if(now-lastFrame>=1000/32 || reduced || listMode) paint(now)
  else pending=requestAnimationFrame(tick)
}
function repaint() {
  cancelAnimationFrame(pending)
  pending=0
  paint()
}
function arrange() {
  const w=scene.clientWidth, h=scene.clientHeight
  if(!w || !h) return
  layout=stageLayout(w,h)
  scene.classList.toggle('stacked',layout.stacked)
  scene.style.setProperty('--unit',layout.scale+'px')
  entries.forEach((e,i)=>{
    const floor=layout.floor-(layout.stacked && i<2?layout.row:0)
    for(const el of [e.tile,e.base]) {
      el.style.setProperty('--x',layout.x[i]*100+'%')
      el.style.setProperty('--base',floor+'px')
    }
  })
  repaint()
}
function selectCaller(i) {
  selected=i
  const e=current(), who=e.person
  root.dataset.team=scene.dataset.focus=String(who.team)
  root.dataset.caller=who.id
  entries.forEach((item,j)=>{
    const linked=who.team===item.person.team && j!==i
    item.tile.setAttribute('aria-pressed',String(i===j))
    item.tile.classList.toggle('linked',linked)
    item.base.classList.toggle('chosen',j===i)
    item.base.classList.toggle('linked',linked)
  })
  byId('owner').textContent=(who.team===0?'You':'Teammate')+' / '+(who.role==='human'?'Human':'Chief proxy')
  byId('selected').textContent=who.name
  byId('caller').textContent='Caller · '+who.name
  byId('companion').textContent=who.role==='human'
    ?(who.team===0?'Your chief is ':who.name+'’s chief is ')+who.partner+'.'
    :who.name+' is '+who.partner+'’s chief.'
  renderPartControls()
  refreshWardrobe()
  note()
}
function refreshWardrobe() {
  const e=current()
  const locked=partKeys.filter((_,i)=>e.locks&(1<<i)).length
  byId('lock-count').textContent=locked+' locked'
  byId('forge').disabled=byId('apply-seed').disabled=locked===partKeys.length
  byId('code').value=shareCode(e.look)
  byId('seed').value=String(e.look.seed)
  const names=lookNames(e)
  for(const [i,key] of partKeys.entries()) {
    const row=byId('part-'+key)
    const select=row.querySelector('select')
    if(select) select.value=String(e.look.parts[i])
    else {
      row.querySelector('small').textContent=names[i]
      row.querySelectorAll('[data-value]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.value)===e.look.parts[i])))
    }
    const padlock=row.querySelector('.lock')
    const active=!!(e.locks&(1<<i))
    padlock.setAttribute('aria-pressed',String(active))
    padlock.title=(active?'Unlock ':'Lock ')+partLabels[i].toLowerCase()
    padlock.querySelector('path').setAttribute('d',active?'M7 10V7a5 5 0 0 1 10 0v3':'M7 10V7a5 5 0 0 1 10 0')
  }
  let triangles=0
  for(const item of entries) {
    const look=lookNames(item).join(' · ')
    item.outfit.textContent=look
    const p=item.person
    item.tile.setAttribute('aria-label',p.name+', '+p.owner+', '+p.role+'. Paired with '+p.partner+'. '+look)
    triangles+=item.avatar.mesh.indices.length/3
  }
  byId('triangles').textContent=triangles.toLocaleString('en-US')+' triangles'
  const counts=wardrobe.counts()
  root.dataset.models=String(counts.reconstructions)
  root.dataset.palettes=String(counts.palettes)
  root.dataset.assemblies=String(counts.builds)
}
function edit(look,message) {
  const e=current()
  const changed=e.look.parts.some((v,i)=>v!==look.parts[i])
  if(changed) e.avatar=wardrobe.dress(e.person,look)
  e.look=look
  refreshWardrobe()
  note(message)
  if(changed) repaint()
}
function renderPartControls() {
  const parts=byId('parts')
  parts.replaceChildren()
  partKeys.forEach((key,i)=>{
    const row=element('div','part')
    row.id='part-'+key
    const names=optionsFor(current().person.role,key)
    const pick=value=>edit(setPart(current().look,key,value),partLabels[i]+' · '+names[value])
    if(i===2 || i===3) {
      const label=element('span','key',partLabels[i])
      label.append(element('small'))
      const swatches=element('div','swatches')
      swatches.setAttribute('role','group')
      swatches.setAttribute('aria-label',partLabels[i])
      names.forEach((name,value)=>{
        const swatch=element('button')
        swatch.title=name
        swatch.dataset.value=String(value)
        swatch.setAttribute('aria-label',name)
        swatch.style.setProperty('--chip',(i===2?finishColors:glowColors)[value])
        swatch.onclick=()=>pick(value)
        swatches.append(swatch)
      })
      row.append(label,swatches)
    } else {
      const label=element('label','',partLabels[i]), select=element('select')
      label.htmlFor=select.id='choose-'+key
      names.forEach((name,value)=>select.add(new Option(name,String(value))))
      select.onchange=()=>pick(Number(select.value))
      row.append(label,select)
    }
    const lock=element('button','lock')
    lock.setAttribute('aria-label','Lock '+partLabels[i].toLowerCase()+' while forging')
    lock.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path/><rect x="4" y="10" width="16" height="12" rx="3"/><circle cx="12" cy="16" r="1"/></svg>'
    lock.onclick=()=>{
      current().locks^=1<<i
      refreshWardrobe()
      note(current().locks===31?'All parts locked. Unlock one to forge.':partLabels[i]+(current().locks&(1<<i)?' locked for forging.':' unlocked.'))
    }
    row.append(lock)
    parts.append(row)
  })
}
for(const [i,e] of entries.entries()) {
  const cls=e.person.team===0?'a':'b'
  e.base=element('div','base '+cls)
  byId('bases').append(e.base)
  const button=e.tile=element('button','character '+cls)
  button.dataset.id=e.person.id
  const plate=element('span','plate')
  plate.append(element('strong','',e.person.name),element('small','',e.person.owner))
  const description=element('span','describe')
  e.line=element('span')
  e.line.id='state-'+e.person.id
  button.setAttribute('aria-describedby',e.line.id)
  e.outfit=element('span')
  description.append(e.line,element('span','', 'With '+e.person.partner),e.outfit)
  button.append(plate,description)
  button.onclick=()=>selectCaller(i)
  button.onkeydown=ev=>{
    const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[ev.key]
    if(!Number.isInteger(d) || ev.altKey || ev.ctrlKey || ev.metaKey) return
    ev.preventDefault()
    const next=(i+d+entries.length)%entries.length
    selectCaller(next)
    entries[next].tile.focus()
  }
  byId('cast').append(button)
}
byId('forge').onclick=()=>edit(forgeNext(current().look,current().locks),'New look forged. Locked parts stayed in place.')
byId('original').onclick=()=>{
  current().locks=0
  edit(firstLooks[selected],'Original outfit restored. Parts unlocked.')
}
byId('apply-seed').onclick=()=>{
  const text=byId('seed').value
  if(!/^(0|[1-9][0-9]{0,4})$/.test(text) || Number(text)>65535)
    return note('Use a whole seed from 0 to 65535.',true)
  edit(forgeSeed(current().look,Number(text),current().locks),'Seed applied to unlocked parts.')
}
byId('select-code').onclick=()=>{
  const code=byId('code')
  code.value=shareCode(current().look)
  code.focus()
  code.select()
  note('Code selected. Use your device’s Copy command.')
}
byId('load-code').onclick=()=>{
  const look=parseCode(byId('code').value,current().person.role)
  if(!look) {
    byId('code').value=shareCode(current().look)
    return note('Invalid '+current().person.role+' code. The outfit is unchanged.',true)
  }
  edit(look,'Outfit loaded. The pairing stays the same.')
}
for(const [id,button] of [['code','load-code'],['seed','apply-seed']]) {
  byId(id).onkeydown=e=>{
    if(e.key==='Enter') {e.preventDefault();byId(button).click()}
  }
}

// No timer, selection or wardrobe change sends an event.
root.addEventListener(cueName,e=>{
  if(!director.inject(e.detail,performance.now())) return
  settled=false
  lastState=''
  repaint()
})
const inject=detail=>root.dispatchEvent(new CustomEvent(cueName,{detail}))
for(const button of root.querySelectorAll('[data-signal]')) {
  button.onclick=()=>{
    const kind=button.dataset.signal, actor=current().person
    const cue={kind,from:actor.id}
    if(kind==='handoff') cue.to=actor.team===0?'buoy':'spark'
    inject(cue)
  }
}
byId('clear').onclick=()=>inject({kind:'clear'})
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && !event.repeat && !event.target.matches('select,input')) byId('clear').click()
})
for(const tab of root.querySelectorAll('.tabs button')) tab.onclick=()=>{
  root.dataset.panel=tab.dataset.panel
  tab.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)))
}
byId('motion').onclick=()=>{reduced=!reduced;syncMode();repaint()}
media.addEventListener('change',e=>{reduced=e.matches;syncMode();repaint()})
byId('roster').onclick=()=>{listMode=!listMode;syncMode();repaint()}
document.addEventListener('visibilitychange',repaint)
canvas.addEventListener('webglcontextlost',ev=>{ev.preventDefault();draw=null;syncMode();repaint()})
canvas.addEventListener('webglcontextrestored',()=>{initGraphics();arrange()})
selectCaller(0)
initGraphics()
arrange()
new ResizeObserver(arrange).observe(scene)
