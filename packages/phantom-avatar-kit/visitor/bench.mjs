// SPDX-License-Identifier: MIT
import { createShiftBook, examine, shifts, racks, marks } from './trials.mjs'

const designs = {common:'Common stack',lanes:'Lane pockets',ink:'Fast ink',recent:'Recent pair',fixed:'Fixed dies'}
const contributions = {diagnosis:'Diagnose',build:'Build',verify:'Verify'}
const criteria = {
  diagnosis:'Count the repeated codes in a pinned work order.',
  build:'Run a faster press that passes all three gates.',
  verify:'Verify and fit a passing design after checking the prints.',
}
const emblems = {
  diagnosis:'M24 18a7 7 0 1 1-14 0 7 7 0 0 1 14 0M22 23l7 7M14 17l3-3',
  build:'M8 20l6-7h12l6 7-6 7H14zM15 19v2m10-2v2',
  verify:'M20 8l10 6v12l-10 6-10-6V14zM14 20l4 4 8-9',
}
function pinArt(kind) {
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 40 40')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('class','pin '+kind)
  const path=document.createElementNS(ns,'path')
  path.setAttribute('d',emblems[kind])
  svg.append(path)
  return svg
}
function word(tag,value) {
  const e=document.createElement(tag)
  e.textContent=value
  return e
}
function breakdown(info) {
  return 'Repeat cuts per lane · A '+info.recuts.A+' / B '+info.recuts.B+'.'
}

function showPrints(r) {
  byId('score').textContent=r.before.ticks+' → '+r.after.ticks+' ticks'
  byId('gates').replaceChildren(...Object.entries(r.gates).map(([key,ok])=>{
    const item=word('li',key+' · '+(ok?'pass':'fail'))
    item.dataset.ok=String(ok)
    return item
  }))
  const rows = r.after.rows.map(({job,plate,cost,hit},i)=>{
    const row=document.createElement('tr')
    const expected=r.before.rows[i].plate
    const code=plate.lane+plate.sign
    const wrong=job!==code || plate.caption!==expected.caption
    row.dataset.ok=String(!wrong)
    row.append(word('th',job),word('td',expected.caption+' · 4'),
      word('td',code+' '+(plate.caption||'unlabeled')+(wrong?' !':'')),word('td',(hit?'Reuse ':'Cut ')+cost))
    return row
  })
  byId('rows').replaceChildren(...rows)
  const failed=r.after.rows.find(({job,plate})=>plate.lane+plate.sign!==job || !plate.caption)
  if (failed) {
    const {job,plate}=failed
    return !plate.caption ? job+' lost its text label. A symbol alone can’t pass.' :
      job+' printed from '+plate.lane+plate.sign+'. '+(plate.lane!==job[0]?'Keep lane plates separate.':'Change the die when the sign changes.')
  }
  return r.saved>0 ? 'All prints match. Replay the same order to verify before fitting.' :
    'No ticks saved. The rack replaced every plate before it could be used again.'
}

function setupBench(navigate) {
  const book=createShiftBook()
  let selected='diagnosis', worn=null
  const rack=byId('rack')
  for (const key of Object.keys(racks)) rack.add(new Option(designs[key],key))

  function profile() {
    const earned=book.snapshot().earned
    byId('total').textContent=earned.length+'/3'
    const entries=Object.keys(marks).map(kind=>{
      const b=document.createElement('button')
      b.setAttribute('aria-pressed',String(kind===selected))
      b.append(pinArt(kind),word('b',marks[kind]),word('span',
        kind===worn?'Worn':earned.includes(kind)?'Earned':contributions[kind]))
      b.onclick=()=>{
        selected=kind
        profile()
        byId('records').querySelector('[aria-pressed=true]').focus()
      }
      return b
    })
    byId('records').replaceChildren(...entries)
    const data=book.receipt(selected)
    byId('credit').textContent=marks[selected]+' · '+contributions[selected]
    byId('pin').hidden=!data
    byId('pin').textContent=worn===selected?'Unpin from card':'Wear on card'
    byId('provenance').textContent=data?
      'Press v1 · '+shifts[data.index].name+' · Replayed locally':'Unearned · No receipt yet'
    byId('evidence').textContent=!data?criteria[selected]:
      data.tape+' · '+(selected==='diagnosis'?breakdown(data):
      designs[data.plan]+' · '+data.before.ticks+' → '+data.after.ticks+' ticks · All gates passed.'+
      (selected==='verify'?' Replay matched. Upgrade fitted.':' Candidate tested.'))
  }
  byId('pin').onclick=()=>{
    if (!book.receipt(selected)) return
    worn=worn===selected?null:selected
    byId('badge').hidden=!worn
    byId('badge').replaceChildren()
    if (worn) byId('badge').append(pinArt(worn),word('span',marks[worn]))
    profile()
    navigate('card')
  }

  function panel() {
    const {index,found,decision,result:r,installed,fitted}=book.snapshot()
    const info=examine(index)
    byId('shift').textContent='Shift '+(index+1)+' / '+shifts.length+' · '+shifts[index].name
    byId('level').textContent=installed+'/'+shifts.length+' fitted'
    byId('press').classList.toggle('fitted',!!fitted)
    byId('tape').replaceChildren(...info.tape.split(' ').map((job,i)=>{
      const item=word('li',job)
      item.append(word('span',fitted?(r.after.rows[i].hit?'Reuse':'Cut'):'Cut'))
      return item
    }))
    byId('budget').textContent='Both presses · Same order · 2 slots · '+info.ticks+' ticks maximum · Empty start'
    byId('diagnose').hidden=found
    byId('build').hidden=!found || !!fitted
    byId('instructions').textContent=racks[rack.value]
    byId('hint').textContent=found ? breakdown(info)+(fitted?' '+designs[fitted]+' now runs this shift.':' Brass loupe earned.'):''
    byId('results').hidden=!r
    byId('trace').hidden=!r
    if (!r) byId('reason').textContent='Save ticks without changing a sign, sharing plates across lanes or losing readable labels. Every gate must pass.'
    byId('verdict').textContent=r?designs[r.plan]+(fitted?' fitted':r.eligible?' qualifies':' rejected'):'Before you fit a press'
    if (r) {
      byId('reason').textContent=fitted?'Replay matched every plate. The fitted press saves '+r.saved+' ticks.':showPrints(r)
      byId('decision').hidden=!!decision
      byId('outcome').textContent=({
        installed:'Proof seal earned. Inspect your marks in the field book.',
        blocked:'Fit blocked. The original is still running. Try another design.',
        kept:'Original kept. Run another comparison when ready.',
      })[decision] || (r.eligible?'Twin rivets earned for the build.':'')
      byId('next').hidden=!fitted
      byId('next').textContent=index===shifts.length-1?'Replay cycle · Keep marks':'Next shift →'
    }
    profile()
  }
  function init() {
    handoff.sync()
    byId('trace').open=false
  }
  for (const b of document.querySelectorAll('[data-answer]')) b.onclick=()=>{
    book.diagnose(b.dataset.answer)
    if (!book.snapshot().found) {
      byId('hint').textContent='Count each copy after the first. A1 and A2 use different plates.'
      return
    }
    panel()
    byId('address').focus()
  }
  rack.onchange=()=>{byId('instructions').textContent=racks[rack.value]}
  const handoff=setupHandoff(()=>book.snapshot().index,plan=>{
    book.run(plan)
    panel()
    byId('verdict').focus()
  },()=>{
    book.discard()
    panel()
  })
  function decide(fit) {
    handoff.dismiss()
    book.decide(fit)
    panel()
    byId('verdict').focus()
  }
  byId('keep').onclick=()=>decide(false)
  byId('fit').onclick=()=>decide(true)
  byId('next').onclick=()=>{
    book.next()
    init()
    byId('factoryTitle').focus()
  }
  init()
  return handoff
}
