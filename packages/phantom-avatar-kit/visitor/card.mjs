// SPDX-License-Identifier: MIT
import { createStage } from '../studio-lobby/stage.mjs'
import { outfits, companions, signals } from '../studio-lobby/choices.mjs'
import { lobbyTintLabel } from '../picker/lobby-import.mjs'

const byId = id => document.getElementById(id)
const pairs = crewPairs
const jobs = ['Route scout','Signal pilot','Track keeper']
const selector = byId('duo')
for (const [human,chief] of pairs) selector.add(new Option(human+' & '+chief))
selector.selectedIndex = 0

// A native radio group has one tab stop and arrow-key selection. Cosmetic
// roles are translated into existing suits, never passed to the renderer.
function choices(id,values,labels) {
  const group = byId(id)
  const radios = values.map((value,i)=>{
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'radio'
    input.name = id
    input.autocomplete = 'off'
    input.value = value
    input.checked = i === 0
    const word = document.createElement('span')
    word.textContent = labels[i]
    if (id === 'tint') {
      label.dataset.signal = String(i)
      label.title = labels[i]
    }
    label.append(input,word)
    group.append(label)
    return input
  })
  return () => radios.findIndex(r=>r.checked)
}

const suitIndex = choices('outfit',outfits,jobs)
const shellIndex = choices('shell',companions,companions)
const tintIndex = choices('tint',signals,signals.map(lobbyTintLabel))
const pref = matchMedia('(prefers-reduced-motion: reduce)')
let active = ''
function motionState(action,still,available) {
  active = action
  byId('fallback').hidden = available
  for (const name of ['wave','turn']) {
    const button = byId(name)
    button.disabled = !available
    button.textContent = action === name ? (still?'Rest':'Stop') : name === 'turn'?'Turn':'Wave'
  }
  byId('motion').textContent = !available?'Text only':action?
    (action==='turn'?'Turn':'Wave')+(still?' · Still pose':' · Esc to stop'):
    pref.matches?'Still poses':'At rest'
}
const stage = createStage(byId('pair'),motionState)
stage.motion(pref.matches)
pref.addEventListener('change',()=>stage.motion(pref.matches))

function dress() {
  const [human,chief] = pairs[selector.selectedIndex]
  const i = suitIndex(), j = shellIndex(), k = tintIndex()
  const suit = outfits[i], shell = companions[j], tint = signals[k]
  byId('alias').textContent = human
  byId('chief').textContent = chief
  byId('job').textContent = jobs[i]
  byId('finish').textContent = shell+' shell'
  byId('signal').textContent = lobbyTintLabel(tint)
  byId('colorName').textContent = lobbyTintLabel(tint)
  byId('portrait').dataset.signal = String(k)
  stage.display({suit,shell,tint})
}

function navigate(view) {
  stage.stop()
  const desk=byId('desk')
  desk.hidden=view!=='desk'
  byId('address').disabled=!desk.hidden
  if (!desk.hidden) desk.append(byId('briefing'))
  else byId('build').prepend(byId('briefing'))
  chiefPlan.leave()
  document.body.classList.toggle('present',view==='card')
  for (const tab of ['crew','press','book']) {
    byId(tab+'Tab').setAttribute('aria-pressed',String(view===tab || (view==='card' && tab==='crew')))
  }
  const layout=document.querySelector('.layout')
  const portrait=byId('portrait')
  // Move the same rigs between places. A new stage would rebuild the wardrobe.
  if (view==='press') byId('stationPair').append(portrait)
  else if (portrait.parentElement!==layout) layout.prepend(portrait)
  layout.hidden = view==='press' || !desk.hidden
  byId('press').hidden = view!=='press'
  byId('controls').hidden = view!=='crew'
  byId('collection').hidden = view!=='book'
  byId('edit').hidden = view!=='card'
  byId('title').textContent = view==='card'?'Visitor card':view==='book'?'Your field book':'The Upgrade Trials'
  if (!desk.hidden) byId('deskTitle').focus()
  else if (view==='crew') selector.focus()
  else if (view==='press') byId('factoryTitle').focus()
  else if (view==='book') byId('records').querySelector('[aria-pressed=true]').focus()
  else byId('title').focus()
}

for (const tab of ['crew','press','book']) byId(tab+'Tab').onclick = ()=>navigate(tab)
byId('openDesk').onclick=()=>navigate('desk')
byId('start').onclick=()=>navigate('press')
const chiefPlan=setupBench(navigate)
document.querySelector('nav').hidden=false
byId('controls').addEventListener('change',dress)
byId('show').onclick = ()=>navigate('card')
byId('edit').onclick = ()=>navigate('crew')
for (const action of ['wave','turn']) {
  byId(action).onclick = ()=>active === action ? stage.stop() : stage.play(action)
}
document.addEventListener('keydown',e=>{
  if (e.key !== 'Escape' || e.repeat) return
  if (active) stage.stop()
  else if (!byId('edit').hidden || !byId('desk').hidden) navigate('crew')
})
document.querySelector('.layout').hidden = false
dress()
