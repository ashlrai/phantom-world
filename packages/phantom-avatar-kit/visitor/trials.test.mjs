// SPDX-License-Identifier: MIT
import { dictation, sampleSource } from './brief.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createShiftBook, examine, runPress, shifts, racks } from './trials.mjs'
import { createProxy, unpackProfile } from './proxy.mjs'

test('both racks start empty on identical jobs, even a faster unsafe press fails',()=>{
  const winners=[['lanes','recent'],['recent'],['lanes']]
  for (const [i,s] of shifts.entries()) {
    for (const plan of Object.keys(racks)) {
      const r=runPress(i,plan)
      assert.deepEqual(runPress(i,plan),r)
      assert.equal(r.eligible,winners[i].includes(plan))
      for (const run of [r.before,r.after]) {
        assert.equal(run.rows.map(x=>x.job).join(' '),s.tape)
        assert.equal(run.rows[0].hit,false)
        assert.equal(run.rows.reduce((n,row)=>n+row.cost,0),run.ticks)
        assert.ok(run.ticks<=r.budget && run.rows.every(x=>x.slots<=2))
      }
    }
  }
  for (const [plan,gate] of [['common','isolation'],['fixed','correctness'],['ink','accessibility']]) {
    const r=runPress(0,plan)
    assert.ok(r.saved>0)
    assert.equal(r.gates[gate],false)
    assert.equal(r.eligible,false)
  }
  assert.throws(()=>runPress(5,'lanes'))
  assert.throws(()=>runPress(0,'other'))
})

test('three distinct contributions require the matching action and replay across the full cycle',()=>{
  const book=createShiftBook()
  book.run('lanes')
  book.decide(true)
  book.diagnose('A')
  assert.deepEqual(book.snapshot().earned,[])
  book.diagnose('B')
  assert.deepEqual(book.receipt('diagnosis').recuts,{A:2,B:3})
  book.run('common')
  const copy=book.snapshot()
  copy.result.eligible=true
  book.decide(true)
  assert.equal(book.snapshot().decision,'blocked')
  assert.deepEqual(book.snapshot().earned,['diagnosis'])
  book.run('lanes')
  assert.equal(book.receipt('build').saved,15)
  assert.equal(book.receipt('verify'),null)
  book.decide(false)
  book.decide(true)
  assert.equal(book.receipt('verify'),null)
  book.run('lanes')
  book.discard()
  book.decide(true)
  assert.equal(book.snapshot().installed,0)
  for(const [i,plan] of ['lanes','recent','lanes'].entries()){
    const answer=['B','A','tie'][i]
    assert.equal(examine(i).answer,answer)
    book.diagnose(answer)
    book.run(plan)
    book.decide(true)
    book.decide(true)
    assert.equal(book.snapshot().installed,i+1)
    book.next()
  }
  assert.equal(book.snapshot().installed,0)
  const proof=book.receipt('verify')
  proof.tape=''
  assert.equal(book.receipt('verify').tape,shifts[0].tape)
  assert.deepEqual(book.snapshot().earned,['diagnosis','build','verify'])
})

test('proposal is bounded, cancellable, tied to a single review and never implies a fit',()=>{
  const proxy=createProxy()
  const observe=proxy.propose(0,'lanes',0,0,0)
  assert.equal(proxy.respond(observe,true),'observe')
  const held=proxy.propose(1,'lanes',1,1,1)
  assert.equal(proxy.respond(held,true),'held')
  const offer=proxy.propose(1,'recent',1,1,2)
  assert.equal(proxy.respond({...offer},true),null)
  assert.equal(proxy.respond(offer,false),'declined')
  assert.equal(proxy.respond(offer,true),null)
  const again=proxy.propose(2,'lanes',2,0,2)
  proxy.cancel()
  assert.equal(proxy.respond(again,true),null)
  assert.throws(()=>proxy.propose(2,'lanes',3,0,2))
})

test('saved choices are bounded local indexes only',()=>{
  assert.deepEqual(unpackProfile('SC12225122'),[2,2,2,5,1,2,2])
  for (const v of ['SC10000000x','SC10006000','SC10000030','SC10002005','SC12322222','',{},null]) {
    assert.equal(unpackProfile(v),null)
  }
})


test('press requires explicit stop, discards canceled late results and keeps denial typed-only',()=>{
  const inserts=[], status=[]
  const listen=start=>dictation(start,text=>inserts.push(text),(msg,on)=>status.push([msg,on]))
  const sample=listen(sampleSource)
  sample.press()
  assert.equal(status.at(-1)[1],true)
  assert.equal(inserts.length,0)
  sample.stop()
  sample.stop()
  assert.equal(inserts.length,1)
  let complete
  const late=listen(text=>{
    complete=text
    return {stop(){},cancel(){}}
  })
  late.press()
  complete('early')
  late.stop()
  late.cancel()
  complete('stale')
  assert.equal(inserts.length,1)
  const denied=listen((_,reject)=>reject())
  denied.press()
  denied.stop()
  assert.match(status.at(-1)[0],/denied/)
  assert.equal(status.at(-1)[1],false)
  assert.equal(inserts.length,1)
})

test('address and draft belong to one immutable proposal',()=>{
  const p=createProxy()
  const original=p.propose(0,'lanes',1,1,2,'chief','First note')
  const replacement=p.propose(0,'lanes',1,1,2,'stamp-01','Second note')
  assert.equal(p.respond(original,true),null)
  assert.equal(p.respond({...replacement,address:'chief'},true),null)
  assert.equal(p.respond(replacement,true),'compare')
  assert.equal(p.respond(replacement,true),null)
  assert.throws(()=>p.propose(0,'lanes',1,1,2,'third',''))
  assert.throws(()=>p.propose(0,'lanes',1,1,2,'chief','x'.repeat(141)))
})
