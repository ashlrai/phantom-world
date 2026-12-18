const $ = id => document.getElementById(id)
const programs = schedule(archive)
const player = transport(programs)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const hint = $('hint').textContent
let still = motion.matches
let paint
try { paint = night(document.querySelector('canvas')) } catch { paint = null }
if (!paint) {
  document.querySelector('canvas').hidden = true
  $('motion').disabled = true
  still = true
}
let timer, previous = -1, painted = false
const program = $('program')
const input = $('mark')
function show() {
  const f = project(programs,player.id,player.ms)
  const loss = player.lost
  program.dataset.mode = f.id
  program.dataset.loss = String(loss)
  $('badge').textContent = loss ? 'Signal lost' : f.label
  $('held').hidden = !player.paused
  $('slate').hidden = !loss
  $('chapter').textContent = 'Chapter '+f.chapter+'  /  '+f.cue.name
  $('caption').textContent = loss ? 'Signal lost · no new evidence' : f.caption
  $('detail').textContent = loss ? f.label+' · Last item · '+f.cue.caption : f.detail
  $('code').textContent = f.code
  $('source').textContent = f.source
  $('stamp').textContent = (f.id==='R1'?'Last receipt  ':'Last cue  ')+f.cue.stamp
  $('pause').textContent = player.paused ? 'Resume' : 'Pause'
  $('drop').textContent = loss ? 'Reconnect' : 'Simulate loss'
  $('drop').dataset.lost = String(loss)
  $('mode').value = f.id
  $('motion').setAttribute('aria-pressed',String(still))
  $('position').textContent = clock(f.second)+' / '+clock(programs[f.id].duration)
  $('scrub').max = programs[f.id].duration-1
  $('scrub').value = f.second
  $('scrub').setAttribute('aria-valuetext',f.code)
  input.placeholder=f.code
  for(const id of ['mode','go','scrub','mark']) $(id).disabled=loss
}
// At most one scheduled callback, and none while paused, hidden or disconnected.
function draw(force=false) {
  clearTimeout(timer)
  const second=Math.floor(player.ms/1000)
  if(force || second!==previous) show()
  previous=second
  if(paint && (!painted || !still && !player.lost)) {
    paint(player.ms/1000)
    painted=true
  }
  if(player.running()){
    const wait=still ? Math.ceil(1000-player.ms%1000) : 1000/15
    timer=setTimeout(()=>{player.tick(performance.now());draw()},Math.max(1,wait))
  }
}
function send(action,value) {
  player.send(action,performance.now(),value)
  $('hint').textContent=hint
  draw(true)
}
function toggleMotion(){
  if(!paint)return
  still=!still
  send('refresh')
}
function capture(active) {
  document.body.classList.toggle('capture',active)
  if(active) document.activeElement.blur()
  else $('clean').focus()
}
function go() {
  const point=locate(programs,input.value.toUpperCase())
  if (!point) {
    $('hint').textContent='Use a valid chapter and time, such as S1.02.00:30. The program is unchanged.'
    return
  }
  input.value=''
  send('go',point)
  $('pause').focus()
}
$('pause').onclick=()=>send('pause')
$('drop').onclick=()=>send(player.lost?'reconnect':'disconnect')
$('clean').onclick=()=>capture(true)
$('motion').onclick=toggleMotion
$('mode').onchange=e=>send('source',e.target.value)
$('scrub').oninput=e=>send('go',{id:player.id,ms:1000*Number(e.target.value)})
$('go').onclick=go
input.oninput=()=>{input.value=input.value.toUpperCase().replace(/[^0-9SR.:]/g,'')}
input.onkeydown=e=>{if(e.key==='Enter')go()}
program.ondblclick=()=>capture(!document.body.classList.contains('capture'))
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.target===input)return
  if(e.key==='Escape'&&document.body.classList.contains('capture')){capture(false);return}
  if(e.target.matches('select'))return
  if(e.code==='Space'&&e.target.matches('button'))return
  switch(e.key.toLowerCase()){
    case ' ': e.preventDefault();send('pause');break
    case 'p': send('pause');break
    case 'c': capture(!document.body.classList.contains('capture'));break
    case 'd': $('drop').click();break
    case 'm': toggleMotion();break
  }
})
document.addEventListener('visibilitychange',()=>send('visibility',document.hidden))
motion.addEventListener('change',e=>{if(e.matches&&!still)toggleMotion()})
$('desk').hidden=false
send('visibility',document.hidden)
