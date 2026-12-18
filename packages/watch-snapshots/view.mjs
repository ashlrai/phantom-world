import {archiveRows,archiveCuts,historicalFrame} from './historical.mjs'
import {prepareChannel,cuts} from './rehearsal.mjs'
import {catalog,duration,bookmark,readBookmark,epoch} from './evidence.mjs'

const $=id=>document.getElementById(id)
const utc=ms=>new Date(ms).toISOString().slice(11,19)
const stamp=second=>String(Math.floor(second/60)).padStart(2,'0')+':'+String(second%60).padStart(2,'0')
const storageKey='phantom.watch.synthetic.v2'
const text=(tag,value)=>{
  const node=document.createElement(tag)
  node.textContent=value
  return node
}
const notices={
  quiet:['Quiet interval','No new receipt in this interval. The last observation has not changed.'],
  stale:['The last receipt expired','Current state unknown. The timeline still shows the last verified observation.'],
  gap:['One receipt is missing','Receipt 104 arrived without 103. The missing event is unknown.'],
  recovered:['Missing receipt recovered','The archive returned receipt 103. Receipt 104 remains the latest observation.'],
  mismatch:['Snapshot rejected','The bytes did not match the pointer. The last known receipt stays visible.'],
  retry:['Retry verified','Receipt 106 is now readable. Its expiry still counts from the original observation.']
}

function evidence(frame) {
  const {last,current,receipts,missed}=frame
  $('status').dataset.unknown=String(!current || !!missed)
  $('health').textContent=!current?'Current state unknown':missed?'Incomplete history':'Within the 12-second window'
  $('last').textContent=last?'Last known · '+catalog[last.seq-101].title:'No verified receipt'
  $('count').textContent=receipts.length+(receipts.length===1?' receipt':' receipts')
  $('meta').replaceChildren()
  if(last){
    for(const [label,value] of [['Source','Synthetic · Phantom demo'],['Receipt',last.receipt],
      ['Date',new Date(last.at).toISOString().slice(0,10)],['Observed',utc(last.at)+' UTC'],
      ['Expires',utc(last.expiresAt)+' UTC'],['SHA-256',last.sha256.slice(0,15)+'…']]){
      const dd=text('dd',value)
      if(label==='SHA-256')dd.title=last.sha256
      $('meta').append(text('dt',label),dd)
    }
  }
  $('history').replaceChildren()
  for(const r of receipts) {
    const item=document.createElement('li')
    const row=document.createElement('div')
    row.className='entry'
    row.append(text('b',catalog[r.seq-101].title),text('time',utc(r.at)))
    const recovery=r.received*1000>r.at-epoch?' · recovered at '+stamp(r.received):''
    item.append(row,text('p',r.receipt+' · expires '+utc(r.expiresAt)+recovery))
    $('history').append(item)
    if(missed && r.seq===104){
      const gap=text('li','103 · Missing receipt · time unknown')
      gap.className='gap'
      $('history').append(gap)
    }
  }
}

function paintArchive(frame) {
  const {last,visible,missing}=frame
  $('title').textContent=frame.title
  $('story').textContent=frame.caption
  $('clock').textContent=last?'Receipt · '+last.time.slice(11,19)+' UTC':'No receipt yet'
  $('count').textContent=visible.length+(visible.length===1?' receipt':' receipts')
  $('status').dataset.unknown='true'
  $('health').textContent=missing?'Incomplete archive':last?'Stale · current state unknown':'No receipt visible'
  $('last').textContent=last?'Historical · '+last.title:'No current observation'
  $('history').replaceChildren()
  $('meta').replaceChildren()
  $('pins').replaceChildren()
  $('sources').hidden=!last
  if(!last)return
  const meta=[['Source',last.kind],['Reference',last.id],
    [last.kind==='GitHub tag lookup'?'Lookup UTC':'Event UTC',last.time.replace('T',' ').slice(0,19)],
    ['Read UTC',last.retrieved.replace('T',' ').slice(0,19)]]
  if(last.attempt)meta.push(['Run / try',last.attempt])
  if(last.sha)meta.push(['Commit',last.sha.slice(0,12)+'…'])
  for(const [label,value] of meta)$('meta').append(text('dt',label),text('dd',value))
  $('sources').querySelector('summary').textContent=last.sha?'Full SHA and source URLs':'Release source URLs'
  if(last.sha)$('pins').append(text('code',last.sha))
  for(const url of last.urls)$('pins').append(text('code',url))
  for(const row of [...visible].reverse()){
    const item=document.createElement('li')
    const entry=document.createElement('div')
    entry.className='entry'
    entry.append(text('b',row.title),text('time',row.time.slice(11,19)))
    item.append(entry,text('p',row.kind+' · '+row.time.slice(0,10)))
    $('history').append(item)
  }
}

async function start(){
  const {frames}=await prepareChannel()
  const rows=archiveRows(archive)
  let historical=true, position=0, following=false, playing=false
  let replayStart=0, origin=performance.now(), replayAt=origin
  let timer, edgeTimer
  let previousCut=-1, previousFrame=''
  let activeCuts=[], buttons=[]
  function edge(){return Math.min(duration,Math.floor((performance.now()-origin)/1000))}
  function draw(){
    const label=historical?'Historical replay':following?'Simulation':'Replay'
    $('mode').dataset.replay=String(!following)
    $('mode').textContent=label+(position===duration?' · End':playing?'':' · Paused')
    $('play').textContent=playing?'Pause':position===duration?'Restart':'Play'
    $('follow').textContent='Follow simulation · '+stamp(edge())
    $('seek').value=position
    $('elapsed').textContent=stamp(position)+' / 01:12'
    $('seek').setAttribute('aria-valuetext',label+' '+stamp(position)+' of 01:12')
    const active=activeCuts.findLastIndex(([second])=>second<=position)
    buttons.forEach((b,i)=>i===active?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'))
    if(historical){
      document.body.dataset.hold=String(!playing)
      if(active!==previousCut){
        paintArchive(historicalFrame(rows,position))
        previousCut=active
      }
      return
    }
    const f=frames[position]
    $('clock').textContent=utc(f.now)+' UTC'
    document.body.dataset.hold=String(!playing||!f.current||f.state!=='sample')
    const id=f.state+'-'+f.last?.seq+'-'+f.receipts.length
    if(id!==previousFrame){
      const row=catalog[f.last?.seq-101]
      const [title,detail]=notices[f.state]??[row?.title??'Unknown',row?.detail??'No evidence']
      $('title').textContent=title
      $('story').textContent=detail
      evidence(f)
      previousFrame=id
    }
  }
  function tick(){
    clearTimeout(timer)
    if(!playing)return
    const second=following?edge():Math.min(duration,replayStart+Math.floor((performance.now()-replayAt)/1000))
    if(second!==position){
      position=second
      if(position===duration)playing=false
      draw()
    }
    if(playing)timer=setTimeout(tick,Math.max(1,Math.ceil(1000-(performance.now()-(following?origin:replayAt))%1000)))
  }
  function seek(value){
    clearTimeout(timer)
    following=false;playing=false
    position=Math.min(duration,Math.max(0,value))
    draw()
  }
  function toggle(){
    if(playing)return seek(position)
    if(position===duration)position=0
    following=false;playing=true;replayStart=position;replayAt=performance.now()
    draw();tick()
  }
  function follow(){
    if(historical)return
    position=edge();following=true;playing=position<duration
    draw();tick()
  }
  function choose(){
    clearTimeout(timer)
    clearInterval(edgeTimer)
    historical=$('edition').value==='history'
    previousCut=-1
    previousFrame=''
    document.body.dataset.archive=String(historical)
    $('follow').hidden=historical
    $('remember').hidden=historical
    $('load').hidden=historical
    feedback.textContent=''
    $('bookmarkHint').textContent=historical?
      'Clear a saved point here without switching to the simulation.':
      'Remember one point in this browser. Resume for 24 hours. Clear to delete.'
    $('sources').open=false
    $('sources').hidden=true
    $('pins').replaceChildren()
    activeCuts=historical?archiveCuts:cuts
    buttons=activeCuts.map(([second,label])=>{
      const b=text('button',label)
      b.prepend(text('time',stamp(second)))
      b.onclick=()=>seek(second)
      return b
    })
    $('cuts').replaceChildren(...buttons)
    const choices=historical?[[5,'Release'],[16,'Job created'],[24,'Start'],[43,'Result'],[57,'Tag lookup']]:
      [[0,'101'],[6,'102'],[29,'103 recovered'],[25,'104'],[38,'105'],[59,'106']]
    $('destination').replaceChildren(...choices.map(([t,label])=>{
      const option=text('option',stamp(t)+' · '+label)
      option.value=t
      return option
    }))
    if(historical){
      $('resume').textContent='17–18 Dec 2026 · Public GitHub archive'
      $('legend').textContent='Illustration / Recorded GitHub metadata'
      $('shortcut').textContent='Time is compressed'
      seek(0)
    }else{
      origin=performance.now()
      edgeTimer=setInterval(()=>{
        const at=edge()
        if(!following&&!document.hidden)$('follow').textContent='Follow simulation · '+stamp(at)
        if(at===duration)clearInterval(edgeTimer)
      },1000)
      position=0;following=true;playing=true
      $('resume').textContent='Session only · No automatic saves'
      $('legend').textContent='Illustration / Synthetic receipts'
      $('shortcut').textContent='F follows the simulated channel'
      draw();tick()
    }
  }
  // Only these explicit actions access storage. A bookmark is one fixed cut.
  const feedback=$('feedback')
  $('remember').onclick=()=>{
    if(historical)return
    try{
      localStorage.setItem(storageKey,bookmark(position,Date.now()))
      feedback.textContent='Saved '+stamp(position)+' in this browser.'
    }catch{feedback.textContent='Storage unavailable. Point not saved.'}
  }
  $('load').onclick=()=>{
    if(historical)return
    let raw
    try{raw=localStorage.getItem(storageKey)}
    catch{feedback.textContent='Storage unavailable. Cannot resume.';return}
    const saved=readBookmark(raw,Date.now())
    if(saved===null){
      feedback.textContent=raw===null?'No saved point.':'Old, invalid or expired point. Clear it or save a new one.'
      return
    }
    seek(saved)
    feedback.textContent='Resumed at '+stamp(saved)+'.'
  }
  $('reset').onclick=()=>{
    try{
      localStorage.removeItem(storageKey)
      feedback.textContent='Simulation bookmark cleared.'
    }catch{feedback.textContent='Storage unavailable. Could not clear the bookmark.'}
  }
  $('jump').onclick=()=>{
    seek(Number($('destination').value))
    $('title').focus()
  }
  $('edition').onchange=choose
  $('play').onclick=toggle
  $('follow').onclick=follow
  $('seek').oninput=e=>seek(Number(e.target.value))
  for(const id of ['play','follow','seek','edition'])$(id).disabled=false
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.matches('select'))return
    if(e.key===' '&&!e.target.matches('button,summary')){e.preventDefault();toggle()}
    if(e.key.toLowerCase()==='f')follow()
    if(e.target!==$('seek') && ['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();seek(position+(e.key==='ArrowRight'?5:-5))
    }
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden && playing)seek(position)})
  $('edition').value='history'
  choose()
  performance.mark('watch-ready')
}

start().catch(()=>{
  $('title').textContent='Verification unavailable'
  $('story').textContent='No current observation. This offline archive needs a browser with Web Crypto.'
  $('resume').textContent='Archive unavailable'
})
