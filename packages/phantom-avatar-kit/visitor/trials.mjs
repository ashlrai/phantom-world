// SPDX-License-Identifier: MIT
// Synthetic signal press v1. Each job is one lane and one of two sign dies.
// A tick is a fixed workshop cost, not elapsed hardware time.
export const shifts = Object.freeze([
  Object.freeze({name:'Dawn', tape:'A1 B1 A1 B1 A2 B1 A2 B1'}),
  Object.freeze({name:'Noon', tape:'A1 A2 A1 A2 A1 A2 B1 B2 B1 B2'}),
  Object.freeze({name:'Dusk', tape:'A1 B1 B2 A1 B1 B2 A1'}),
])
export const racks = Object.freeze({
  common:'Store by sign alone. Both lanes draw from the same stack.',
  lanes:'Reserve a pocket for each lane. Replace its plate when the sign changes.',
  ink:'Print the symbol alone. Leave the caption stamp out of the cycle.',
  recent:'Keep the two most recently used lane and sign pairs.',
  fixed:'Keep the first plate in each lane for the whole shift.',
})
export const marks = Object.freeze({
  diagnosis:'Brass loupe', build:'Twin rivets', verify:'Proof seal',
})

function press(tape,plan) {
  const rack = new Map()
  let ticks = 0
  const rows = []
  for (const job of tape.split(' ')) {
    const [lane,sign] = job
    const slot = plan==='recent' ? job : plan==='common' ? sign : lane
    let plate = rack.get(slot)
    if (plan==='lanes' && plate?.sign!==sign) plate=undefined
    const hit = !!plate
    if (!hit) {
      plate = { lane, sign, caption:plan==='ink'?'':sign==='1'?'Stop':'Go' }
    }
    if (plan!=='original' && plan!=='ink') {
      rack.delete(slot)
      if (rack.size===2) rack.delete(rack.keys().next().value)
      rack.set(slot,plate)
    }
    const cost = hit ? 1 : plate.caption ? 4 : 3
    ticks += cost
    rows.push({job,plate,hit,cost,slots:rack.size})
  }
  return {ticks,rows}
}

// Check the actual printed stream against the pinned job order. A matching
// symbol cannot excuse a plate borrowed from another lane or a missing caption.
function inspect(rows,tape) {
  const jobs = tape.split(' ')
  const passes = check => rows.length===jobs.length && rows.every((r,i)=>check(r.plate,jobs[i]))
  return {
    correctness:passes((p,j)=>p.sign===j[1]),
    isolation:passes((p,j)=>p.lane===j[0]),
    accessibility:passes((p,j)=>p.caption===(j[1]==='1'?'Stop':'Go')),
  }
}

export function runPress(index,plan) {
  if (!Number.isInteger(index) || !shifts[index] || !Object.hasOwn(racks,plan)) throw RangeError('Unknown trial')
  const {tape} = shifts[index]
  const before = press(tape,'original')
  const after = press(tape,plan)
  const gates = inspect(after.rows,tape)
  const budget = tape.split(' ').length*4
  const fits = [before,after].every(run=>run.ticks<=budget && run.rows.every(row=>row.slots<=2))
  const saved = before.ticks-after.ticks
  const eligible = fits && saved>0 && Object.values(gates).every(Boolean)
  return {index,tape,plan,budget,before,after,gates,fits,saved,eligible}
}

export function examine(index) {
  const {tape} = shifts[index]
  const seen = new Set(), recuts = {A:0,B:0}
  for (const job of tape.split(' ')) {
    if (seen.has(job)) recuts[job[0]]++
    seen.add(job)
  }
  const answer = recuts.A===recuts.B?'tie':recuts.A>recuts.B?'A':'B'
  return {index,tape,ticks:tape.split(' ').length*4,recuts,answer}
}

function stamp(kind,index,plan) {
  if (kind==='diagnosis') {
    const data = examine(index)
    return JSON.stringify({v:1,kind,...data})
  }
  const trial = runPress(index,plan)
  if (!trial.eligible) return null
  return JSON.stringify({v:1,kind,...trial})
}

export function createShiftBook() {
  // The book only accepts local actions. There is no receipt import path.
  const records = new Map()
  const upgrades = new Map()
  let index=0, found=false, result=null, decision=''
  function earn(kind) {
    if (records.has(kind)) return
    const plan = result?.plan
    const data = stamp(kind,index,plan)
    if (data) records.set(kind,{data,index,plan})
  }
  function receipt(kind) {
    const row = records.get(kind)
    if (!row || row.data!==stamp(kind,row.index,row.plan)) return null
    return JSON.parse(row.data)
  }
  function snapshot() {
    return { index,found,decision,result:result && structuredClone(result),installed:upgrades.size,
      fitted:upgrades.get(index),earned:Object.keys(marks).filter(kind=>receipt(kind)) }
  }
  function diagnose(answer) {
    if (found) return
    const data = examine(index)
    found = answer===data.answer
    if (found) earn('diagnosis')
  }
  function discard() {
    if (upgrades.has(index)) return
    result=null
    decision=''
  }
  function run(plan) {
    if (!found || upgrades.has(index)) return
    result = runPress(index,plan)
    decision=''
    if (result.eligible) earn('build')
  }
  function decide(fit) {
    if (!result || decision || upgrades.has(index) || typeof fit!=='boolean') return
    const replay = runPress(index,result.plan)
    if (JSON.stringify(result)!==JSON.stringify(replay)) throw Error('Replay did not match')
    if (fit && replay.eligible) {
      upgrades.set(index,result.plan)
      earn('verify')
      decision='installed'
    } else decision=fit?'blocked':'kept'
  }
  function next() {
    if (!upgrades.has(index)) return
    index=(index+1)%shifts.length
    if (!index) upgrades.clear()
    found=false
    result=null
    decision=''
  }
  return Object.freeze({snapshot,diagnose,run,decide,next,receipt,discard})
}
