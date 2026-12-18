// SPDX-License-Identifier: MIT
import { createStudio, encode } from './session.mjs'
import { lobbyTintLabel } from '../picker/lobby-import.mjs'
import { createStage } from './stage.mjs'
import { outfits, companions, signals, importChoices, suggestChoices } from './choices.mjs'

const byId = id => document.getElementById(id)
const all = selector => [...document.querySelectorAll(selector)]
const pressed = (el,value) => el.setAttribute('aria-pressed',String(value))
const label = v => [v.suit,v.shell,lobbyTintLabel(v.tint)].join(' · ')
const studio = createStudio()
const motionPref = matchMedia('(prefers-reduced-motion:reduce)')
const stage = createStage(byId('stage'),(action,still,available,game)=>{
  byId('text-stage').hidden = available
  byId('motion-state').textContent = !available?'Text only':action?
    (still?'Pose · ':'Playing · ')+action:'At rest'
  byId('stop').disabled = !action
  for(const button of all('[data-action]')) {
    button.disabled = !available
    pressed(button,button.dataset.action===action)
  }
  pressed(byId('studio-view'),!game)
  pressed(byId('game-view'),game)
})

function setReduced(enabled) {
  byId('reduce').setAttribute('aria-checked',String(enabled))
  stage.motion(enabled)
}
setReduced(motionPref.matches)
motionPref.addEventListener('change',event=>setReduced(event.matches))
byId('reduce').onclick = ()=>setReduced(byId('reduce').getAttribute('aria-checked')!=='true')
for(const button of all('[data-action]')) button.onclick=()=>stage.play(button.dataset.action)
byId('stop').onclick = stage.stop
byId('studio-view').onclick = ()=>stage.display(studio.snapshot().draft,false)
byId('game-view').onclick = ()=>stage.display(studio.snapshot().draft,true)
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && !document.querySelector('dialog[open]')) stage.stop()
  if(event.repeat && (event.key==='Enter' || event.key===' ')) event.preventDefault()
})

const icons = {
  Ranger:'<path d="M14 37V19Q26 3 38 19v18z" fill="#ffe7bd"/><path d="M10 20 16 6l9 3 9-3 6 14zM4 20h44l-7 5H11z"/>',
  Pilot:'<path d="M9 29V19C9-2 43-2 43 19v10L33 38H19z"/><path d="M6 17h6v12H6zm34 0h6v12h-6z" fill="#ffe7bd"/>',
  Keeper:'<path d="M14 34V15h24v19l-12 5z" fill="#ffe7bd"/><path d="M9 20Q11 4 22 6h8q11-2 13 14zM7 18h38v5H7zM23 5h6v10h-6z"/>',
  Kite:'<path d="M2 15 26 3l24 12-24 24z"/><path fill="#ffedd8" d="m2 15 24 6 24-6-24 24z"/>',
  Moth:'<path d="M26 20 3 6l4 18 7 2-4 10 16-5 16 5-4-10 7-2 4-18z"/><path d="m16 3 10 17L36 3" fill="none"/>',
  Orb:'<circle cx="26" cy="22" r="17"/><path d="M4 23q0 10 22 9t22-9M26 4v7" fill="none"/>'
}
for(const [key,items] of [['suit',outfits],['shell',companions],['tint',signals]]) {
  for(const option of items) {
    const button=document.createElement('button')
    button.value=option
    if(key==='tint') {
      button.title=lobbyTintLabel(option)
      button.setAttribute('aria-label',button.title)
      button.style.setProperty('--swatch',option)
    } else {
      const y=key==='suit'?27:21
      button.innerHTML='<svg aria-hidden="true" viewBox="0 0 52 42">'+icons[option]+
        '<rect fill="#203842" x="15" y="'+(y-4)+'" width="22" height="9" rx="4"/>'+
        '<path stroke="#8df8d2" stroke-width="3" d="M20 '+y+'h4m4 0h4"/></svg>'
      button.append(option)
    }
    button.onclick=()=>{
      const next={...studio.snapshot().draft,[key]:option}
      studio.change(next.suit,next.shell,next.tint)
      refresh()
    }
    byId(key).append(button)
  }
}
function refresh() {
  const {index,draft,dirty,receipt}=studio.snapshot()
  const player='Player '+(index+1)
  byId('player').textContent=player
  byId('badge').textContent=dirty?'Draft':'Confirmed'
  byId('badge').classList.toggle('dirty',dirty)
  byId('receipt').hidden=!receipt
  byId('discard').disabled=!dirty
  byId('caption').textContent=label(draft)
  byId('text-stage').textContent='3D unavailable. '+player+' · '+label(draft)+' '+draft.tint
  byId('status').textContent=[player,byId('badge').textContent,label(draft)].join('. ')
  byId('hex').textContent=draft.tint
  byId('name').textContent=lobbyTintLabel(draft.tint)
  document.documentElement.style.setProperty('--tint',draft.tint)
  for(const el of all('[data-slot]')) {
    const slot=studio.snapshot(+el.dataset.slot)
    pressed(el,slot.index===index)
    el.style.setProperty('--slot',slot.draft.tint)
    el.classList.toggle('dirty',slot.dirty)
    el.setAttribute('aria-label','Player '+(slot.index+1)+(slot.dirty?', draft':''))
  }
  for(const key of ['suit','shell','tint'])
    for(const el of byId(key).children) pressed(el,el.value===draft[key])
  stage.display(draft)
}
function chooseSlot(index) {
  studio.select(index)
  refresh()
}
for(const button of all('[data-slot]')) button.onclick=()=>chooseSlot(+button.dataset.slot)

function present(dialog) {
  stage.stop()
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
}
for(const button of all('[data-close]')) button.onclick=()=>button.closest('dialog').close()
function model(id,value) {
  const panel=byId(id), caption=panel.querySelector('p')
  stage.still(panel.querySelector('canvas'),value)
  const swatch=document.createElement('span')
  swatch.style.setProperty('--swatch',value.tint)
  swatch.textContent=lobbyTintLabel(value.tint)+' '+value.tint
  caption.replaceChildren(value.suit+' · '+value.shell, swatch)
}
byId('lobby').onclick=()=>{
  model('one',studio.snapshot(0).current)
  model('two',studio.snapshot(1).current)
  present(byId('roster'))
}
for(const button of all('[data-edit]')) button.onclick=()=>{
  byId('roster').close()
  chooseSlot(+button.dataset.edit)
  all('[data-slot]')[+button.dataset.edit].focus()
}
byId('discard').onclick=()=>{
  const {index,current}=studio.snapshot()
  byId('reset-note').textContent='Player '+(index+1)+' will return to '+label(current)+'.'
  present(byId('reset'))
}
byId('reset-ok').onclick=()=>{
  studio.discard()
  byId('reset').close()
  refresh()
  byId('review').focus()
}

const compare = byId('compare')
function dismiss() {
  studio.cancel()
  compare.close()
}
compare.oncancel = ()=>studio.cancel()
compare.onclose = ()=>{
  if(!compare.open) {
    studio.cancel()
    byId('confirm').onclick=null
  }
}
byId('cancel').onclick=dismiss
function comparison(card,receipt=false) {
  if(!card) return dismiss()
  const {index,before,after,kind,replacesDraft}=card
  const changed=['suit','shell','tint'].filter(k=>before[k]!==after[k])
    .map(k=>({suit:'outfit',shell:'chief shell',tint:'signal color'})[k])
  byId('who').textContent='Player '+(index+1)+' · Local lobby'
  byId('compare-title').textContent=receipt?'Look receipt':kind==='undo'?'Restore previous look?':
    kind==='import'?'Review import':'Review your look'
  byId('compare-info').textContent=receipt?'Confirmed on this device. Only the three values shown carry over.':
    !changed.length?'You already have this look in the lobby. Close to keep editing.':
    replacesDraft?'Confirming also replaces your unfinished draft. Cancel to keep it.':
    'Compare game models. Your confirmed look stays the same until you confirm.'
  model('before',before)
  model('after',after)
  const details=['No changes','One change','Two changes','Three changes'][changed.length]
  byId('change-list').textContent=changed.length?details+' · '+changed.join(' · '):'Both looks match.'
  const ok=byId('confirm')
  byId('cancel').textContent=receipt || !changed.length?'Done':'Cancel'
  ok.textContent=receipt?'Review undo':kind==='undo'?'Restore look':'Confirm look'
  ok.hidden=!changed.length
  // A second tap on the old Confirm position should dismiss the receipt.
  const close=byId('cancel')
  ok.classList.toggle('primary',!receipt)
  close.classList.toggle('primary',receipt)
  close.parentElement.append(receipt?close:ok)
  ok.onclick=()=>{
    if(receipt) return comparison(studio.review('undo'))
    const result=studio.confirm(card)
    if(!result) return dismiss()
    refresh()
    comparison(result,true)
  }
  present(compare)
  byId('cancel').focus({preventScroll:true})
}
byId('review').onclick=()=>comparison(studio.review('draft'))
byId('receipt').onclick=()=>comparison(studio.snapshot().receipt,true)

const transfer=byId('transfer'), data=byId('data'), transferAction=byId('transfer-action')
// Imported text is transient, including invalid paste attempts.
function clearTransfer() {
  data.value=byId('human').value=byId('chief').value=''
  byId('feedback').textContent=''
}
transfer.onclose=()=>{if(!transfer.open) clearTransfer()}
window.addEventListener('pagehide',()=>{transfer.close();clearTransfer()})
function validateInput() {
  const workshop=byId('data-label').hidden
  const value=workshop?suggestChoices(byId('human').value,byId('chief').value):importChoices(data.value)
  const empty=workshop?!byId('human').value && !byId('chief').value:!data.value
  byId('feedback').textContent=value?label(value):empty?'':workshop?
    'Enter a matching human and chief code.':'Use the exact lobby text from Export, with no spaces or extra fields.'
  byId('feedback').classList.toggle('error',!value&&!empty)
  transferAction.disabled=!value
  return value
}
function transferMode(workshop,output=false) {
  pressed(byId('aw'),workshop)
  pressed(byId('exact'),!workshop)
  byId('aw-fields').hidden=!workshop
  byId('data-label').hidden=workshop
  byId('type').hidden=output
  data.readOnly=output
  byId('hint').textContent=output?'Copy this text to bring the exact look into either player slot.':
    workshop?'A suggestion only. Shapes and human finish choose the closest lobby look. Other details stay in the Workshop.':
    'Paste the exact three-field text from Export. You’ll see a comparison before anything changes.'
  transferAction.textContent=output?'Select text':'Preview changes'
  transferAction.disabled=false
  byId('feedback').classList.remove('error')
  byId('feedback').textContent=''
  if(!output) validateInput()
  transferAction.onclick=()=>{
    if(output) {data.focus();data.select();return}
    const next=validateInput()
    if(!next) return
    transfer.close()
    comparison(studio.review('import',encode(next)))
  }
}
function openTransfer(output) {
  const {index,draft,dirty}=studio.snapshot()
  byId('transfer-who').textContent='Player '+(index+1)+' · '+(dirty?'Draft':'Confirmed')
  byId('transfer-title').textContent=output?'Export look':'Import look'
  data.value=output?encode(draft):''
  byId('human').value=byId('chief').value=''
  transferMode(false,output)
  present(transfer)
  data.focus()
  if(output) data.select()
}
for(const input of all('#transfer input, #data')) input.oninput=()=>{if(!data.readOnly)validateInput()}
byId('aw').onclick=()=>transferMode(true)
byId('exact').onclick=()=>transferMode(false)
byId('export').onclick=()=>openTransfer(true)
byId('import').onclick=()=>openTransfer(false)
refresh()
