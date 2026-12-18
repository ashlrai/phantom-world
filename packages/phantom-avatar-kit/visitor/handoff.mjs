// SPDX-License-Identifier: MIT
import { caps, goals, createProxy, unpackProfile, crewPairs } from './proxy.mjs'

function setupHandoff(shift,compare,invalidate) {
  const proxy=createProxy()
  const goal=byId('goal'), cap=byId('cap'), rack=byId('rack')
  const storageKey='phantom.signalcrew.visitor.v1'
  const note=byId('memoryNote')
  const memory=crewPairs.map(()=>({goal:0,cap:0,last:0}))
  const greetings=['let’s read the line together.','count the cuts with me.','one plate at a time.']
  let proposal=null
  const who=()=>byId('duo').selectedIndex
  const persona=()=>memory[who()]
  goals.forEach(label=>goal.add(new Option(label)))
  caps.forEach(value=>cap.add(new Option(value?value+' ticks':'0 · Observe')))
  function greet() {
    const [human,name]=crewPairs[who()]
    const last=['',' You last declined.',' You last accepted.'][persona().last]
    byId('playerName').textContent=human
    byId('proxyName').textContent=name
    byId('voice').textContent=name+' · “'+human+', '+greetings[who()]+last+'”'
  }
  function dismiss(message='') {
    proxy.cancel()
    proposal=null
    byId('proposal').hidden=true
    byId('comparison').hidden=false
    byId('request').textContent=''
    byId('response').textContent=message
  }
  const brief=setupBrief(changed=>{
    dismiss()
    if (changed) workshop.reset()
    else workshop.invalidate()
    if (byId('desk').hidden) invalidate()
  })
  const workshop=setupWorkshop(brief,dismiss)
  function leave() {
    dismiss()
    brief.reset()
    workshop.reset()
  }
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) leave() })
  window.addEventListener('pagehide',leave)
  function suggest() {
    rack.value=goal.selectedIndex===0?'lanes':'recent'
    byId('instructions').textContent=racks[rack.value]
  }
  function sync() {
    dismiss()
    goal.selectedIndex=persona().goal
    cap.selectedIndex=persona().cap
    greet()
    brief.reset()
    workshop.reset()
    suggest()
    invalidate()
  }
  goal.onchange=()=>{
    persona().goal=goal.selectedIndex
    suggest()
    dismiss()
  }
  cap.onchange=()=>{
    persona().cap=cap.selectedIndex
    dismiss()
  }
  for (const field of [goal,cap,rack]) field.addEventListener('change',()=>{
    workshop.invalidate()
    invalidate()
  })
  rack.addEventListener('change',()=>dismiss())
  byId('run').onclick=()=>{
    workshop.invalidate()
    dismiss()
    invalidate()
    const {address,request}=brief.read()
    const o=proxy.propose(shift(),rack.value,who(),goal.selectedIndex,cap.selectedIndex,address,request)
    proposal=o
    const name=o.address==='chief'?crewPairs[o.who][1]+' · Chief proxy':'Stamp 01 · Worker'
    const zero=o.mode==='observe', held=o.mode==='held'
    byId('move').textContent='Review for '+name
    byId('request').textContent='Requested outcome · '+(o.request || goals[o.goal])
    byId('comparison').hidden=true
    byId('why').textContent=(zero?'Observe':designs[o.plan])+' · '+goals[o.goal]+'. The tape has '+o.repeats+' repeat cuts. '+
      (zero?'Review the count without starting Stamp 01.':racks[o.plan])
    byId('cost').textContent=zero?'0 ticks · No worker run.':
      'Two presses, two slots each. Reserve '+o.required+' ticks each against your '+o.cap+' tick cap.'+
      (held?' Cap too low. No run.':'')
    byId('scope').textContent=zero?'Local observation only. No upgrade.':
      'Stamp 01 can compare this order once in simulation. Fitting needs a separate check.'
    byId('accept').disabled=held
    byId('proposal').hidden=false
    byId('move').focus()
  }
  function respond(accept) {
    const o=proposal
    const target=brief.read()
    if (!o || o.who!==who() || o.index!==shift() || o.address!==target.address ||
        o.request!==target.request || o.plan!==rack.value || o.goal!==goal.selectedIndex ||
        o.cap!==caps[cap.selectedIndex]) return dismiss('Changed brief. Review again.')
    const result=proxy.respond(o,accept)
    if (!result || result==='held') return
    brief.clear()
    workshop.reset()
    if (o.address==='chief') persona().last=accept?2:1
    greet()
    if (result==='compare') {
      dismiss(o.address==='chief'?crewPairs[o.who][1]+' handed the order to Stamp 01. Local comparison complete.':
        'Stamp 01 completed the local comparison directly.')
      compare(o.plan)
    } else {
      dismiss(result==='declined'?'Declined. Nothing ran.':'Observed '+o.repeats+' repeats. No worker ran. Choose a tick cap to compare.')
      byId('run').focus()
    }
  }
  byId('accept').onclick=()=>respond(true)
  byId('decline').onclick=()=>respond(false)

  function restore([pair,suit,shell,tint,g,c,last]) {
    byId('duo').selectedIndex=pair
    for (const [key,i] of [['outfit',suit],['shell',shell],['tint',tint]]) {
      byId(key).querySelectorAll('input')[i].checked=true
    }
    memory[pair]={goal:g,cap:c,last}
    dress()
    sync()
  }
  byId('save').onclick=()=>{
    const {goal:g,cap:c,last}=persona()
    const data='SC1'+[who(),suitIndex(),shellIndex(),tintIndex(),g,c,last].join('')
    try {
      localStorage.setItem(storageKey,data)
      note.textContent='Saved this pair and its choices on this device.'
    } catch {note.textContent='Storage unavailable. Nothing saved.'}
  }
  byId('recall').onclick=()=>{
    let raw
    try {raw=localStorage.getItem(storageKey)}
    catch {note.textContent='Storage unavailable. No change.';return}
    const profile=unpackProfile(raw)
    if (!profile) {note.textContent='No valid profile here. No change.';return}
    restore(profile)
    note.textContent='Recalled your local choices. No actions were run.'
  }
  byId('reset').onclick=()=>{
    for (const m of memory) Object.assign(m,{goal:0,cap:0,last:0})
    restore([0,0,0,0,0,0,0])
    try {
      localStorage.removeItem(storageKey)
      note.textContent='Choices reset and saved copy cleared. Reload to reset trials.'
    } catch {note.textContent='Choices reset. Storage unavailable. Could not erase the saved copy.'}
  }
  byId('controls').addEventListener('change',()=>{sync();note.textContent=''})
  return {sync,dismiss,leave}
}
