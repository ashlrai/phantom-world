const $=id=>document.getElementById(id)
let record
try {record=JSON.parse($('archive').textContent)} catch {record=null}
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const light=navigator.connection?.saveData || navigator.hardwareConcurrency<=2
const mode=$('mode'), slider=$('scrub'), panel=$('receipts'), keys=$('keys')
let paint=null, ms=0, rate=1, running=false, anchor=0, base=0, timer=0, raf=0
let prevCue=-1, prevScene=-1, prevTick=-1, captions=true
function stamp(value){
  const s=Math.floor(value/1000)
  return [Math.floor(s/60),s%60].map(v=>String(v).padStart(2,'0')).join(':')
}
const buttons=chapters.map(([time,name],index)=>{
  const button=document.createElement('button'), label=document.createElement('span')
  label.className='chapterTime';label.textContent=stamp(time)
  button.append(label,name)
  button.title='Scene '+(index+1)+' · '+name
  button.onclick=()=>seek(time)
  $('chapters').append(button)
  return button
})
function showFacts(f){
  $('facts').replaceChildren(...f.rows.map(row=>{
    const li=document.createElement('li')
    for(const [tag,value] of [['time',row.clock?row.clock.slice(11,19)+' UTC':'Unknown'],['b',row.label],['span',row.detail]]){
      const item=document.createElement(tag);item.textContent=value;li.append(item)
    }
    return li
  }))
  $('scope').textContent=!f.valid?'Unknown. The evidence chain breaks at the first unverified row.':
    ['Only the candidate revision is known. No job receipt is visible yet.',
     'Creation establishes a queue entry. Start and outcome are unknown.',
     'This job has a recorded start. Its outcome is unknown.',
     'No additional receipt here. The 61-second gap is staged. Current job state is unknown.',
     'This result covers only Fast gate. No matching merge receipt is visible yet.',
     'Both records bind to the same full head. The merge commit on master has its own SHA.'][f.chapter]
  $('limits').textContent=limitations
}
function render(force=false){
  const f=frame(record,ms), sceneChanged=force||prevScene!==f.chapter
  if(force||prevCue!==f.cue){
    $('caption').textContent=f.caption
    $('caption').hidden=mode.value!=='text'&&!captions
    prevCue=f.cue
  }
  if(sceneChanged){
    $('title').textContent=f.title
    $('shot').textContent='0'+(f.chapter+1)+'  '+chapters[f.chapter][1].toUpperCase()
    $('utc').textContent=f.clock==='Unknown'?f.clock:f.clock+' UTC'
    $('summary').textContent=f.summary
    $('proof').dataset.supported=String(f.supported)
    $('description').textContent=f.supported?'Fictional scene · The bridge extends and the train crosses.':'Fictional scene · The span remains closed.'
    showFacts(f)
    buttons.forEach((b,i)=>i===f.chapter?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'))
    prevScene=f.chapter
  }
  slider.value=f.ms/1000
  $('now').textContent=stamp(f.ms)
  slider.setAttribute('aria-valuetext',stamp(f.ms)+' of 01:15 · '+chapters[f.chapter][1])
  const tick=Math.floor(f.ms*24/1000)
  if(mode.value==='film' ? force||tick!==prevTick : mode.value==='still'&&sceneChanged){
    try {
      paint??=harbor(document.querySelector('canvas'))
      // Quantize motion only. Source changes are sampled at exact cut times.
      paint({...f,ms:tick*1000/24},mode.value==='still')
    } catch {return view('text')}
    prevTick=tick
  }
}
function view(v){
  mode.value=v
  document.body.classList.toggle('text',v==='text')
  $('description').hidden=v!=='text'
  render(true)
  if(running)schedule()
}
function sample(){return Math.min(LENGTH,Math.floor(base+(performance.now()-anchor)*rate))}
function schedule(){
  cancelAnimationFrame(raf);clearTimeout(timer)
  if(!running)return
  if(mode.value==='film') raf=requestAnimationFrame(advance)
  else {
    const nextCue=beats.find(([time])=>time>ms)?.[0]??LENGTH
    const next=Math.min(nextCue,(Math.floor(ms/1000)+1)*1000)
    timer=setTimeout(advance,Math.max(1,Math.ceil((next-sample())/rate)))
  }
}
function advance(){
  if(!running)return
  const next=sample()
  if(next===LENGTH){ms=next;pause(false);render();return}
  if(mode.value!=='film'||Math.floor(next*24/1000)!==prevTick){ms=next;render()}
  schedule()
}
function seek(value){
  ms=base=Math.min(LENGTH,Math.max(0,Math.round(value)));anchor=performance.now()
  if(!running||ms===LENGTH)pause(false)
  render();schedule()
}
function pause(sync=true){
  if(running&&sync){ms=sample();render()}
  running=false;schedule()
  $('play').setAttribute('aria-label',ms===LENGTH?'Replay':'Play')
  $('glyph').setAttribute('d','M6 3L21 12L6 21Z')
}
function toggle(){
  if(running)return pause()
  if(ms===LENGTH)seek(0)
  running=true;anchor=performance.now();base=ms
  $('play').setAttribute('aria-label','Pause')
  $('glyph').setAttribute('d','M5 4H10V20H5ZM14 4H19V20H14Z')
  schedule()
}
function inspect(){
  const opening=panel.hidden
  if(opening)pause()
  panel.hidden=!opening
  $('inspect').setAttribute('aria-expanded',String(opening))
  if(opening){
    $('close').focus({preventScroll:true})
    panel.scrollIntoView({block:'nearest'})
  }else $('inspect').focus()
}
$('inspect').onclick=$('close').onclick=inspect
$('play').onclick=toggle
$('speed').onclick=()=>{
  if(running){ms=base=sample();anchor=performance.now();render()}
  rate = rate===1 ? 1.5 : rate===1.5 ? 2 : rate===2 ? .5 : 1
  $('speed').textContent=rate+'×';schedule()
}
$('cc').onclick=()=>{
  captions=!captions;$('cc').setAttribute('aria-pressed',String(captions));render(true)
}
$('help').onclick=()=>{pause();keys.showModal()}
mode.onchange=()=>view(mode.value)
reduce.onchange=e=>{if(e.matches&&mode.value==='film')view('still')}
slider.oninput=()=>seek(Number(slider.value)*1000)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
let singleShift=false
window.addEventListener('blur',()=>{singleShift=false})
window.addEventListener('keydown',e=>{
  if(e.key==='Shift' && e.repeat)return
  singleShift=false
  if(keys.open||e.ctrlKey||e.metaKey||e.altKey)return
  if(e.key==='Shift'){singleShift=true;return}
  if(e.key==='?'){e.preventDefault();$('help').click();return}
  if(e.shiftKey)return
  if(e.key==='Escape'&&!panel.hidden){inspect();return}
  if(e.target===mode||e.key===' '&&e.target.closest('button,summary'))return
  const key=e.key.toLowerCase()
  if(['arrowleft','arrowright','home','end'].includes(key)){
    e.preventDefault()
    seek(key==='home'?0:key==='end'?LENGTH:ms+(key==='arrowleft'?-5000:5000))
  }else if(!e.repeat){
    if(key===' '||key==='k'){e.preventDefault();toggle()}
    else if(key==='c'&&mode.value!=='text')$('cc').click()
    else if(key==='i')inspect()
    else if(/^[1-6]$/.test(key))seek(chapters[Number(key)-1][0])
  }
})
window.addEventListener('keyup',e=>{
  if(e.key==='Shift'&&singleShift){singleShift=false;inspect()}
})
window.addEventListener('pointerdown',()=>{singleShift=false})
view(reduce.matches?'text':light?'still':'film')
document.body.classList.add('ready')
