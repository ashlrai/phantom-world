// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createProposalReview, workshopSamples } from './proposal.mjs'
import { dictation } from './brief.mjs'

const workshop=createRequire(import.meta.url)('../../factory-workshop/charter.js')
const sample=await readFile(new URL('workshop-proposal.v1.json',import.meta.url),'utf8')
const args=['stamp-01','loom-demo/parcel','Compare the parcel labels and report missing text.']

test('Workshop fixture matches the export byte for byte and uses its exact scope vocabulary',()=>{
  const review=createProposalReview()
  const ticket=review.preview(...args)
  assert.equal(review.take(ticket,...args),sample.replaceAll('\r\n','\n'))
  assert.equal(review.take(ticket,...args),null)
  const fixture=JSON.parse(sample)
  assert.deepEqual(Object.keys(fixture),['kind','version','workerId','scope','transcript'])
  assert.deepEqual(workshopSamples,workshop.repositories)
  for(const id of workshopSamples) {
    const payload=JSON.parse(review.preview(args[0],id,args[2]).json)
    const charter=workshop.describe('write-docs',[id],1)
    assert.deepEqual(payload.scope,charter.scope)
    assert.throws(()=>workshop.parse(JSON.stringify(payload)),TypeError)
  }
})

test('edited, superseded, canceled or misaddressed proposals cannot export',()=>{
  const review=createProposalReview()
  for (const edit of [['chief',args[1],args[2]], [args[0],workshopSamples[0],args[2]],
    [args[0],args[1],'edited']]) {
    const ticket=review.preview(...args)
    assert.equal(review.take(ticket,...edit),null)
    assert.equal(review.take(ticket,...args),null)
  }
  const old=review.preview(...args)
  const current=review.preview(...args)
  assert.equal(review.take(old,...args),null)
  review.cancel()
  assert.equal(review.take(current,...args),null)
  for(const invalid of [['worker',args[1],args[2]],['chief',args[1],args[2]],
    [args[0],'other',args[2]],[args[0],args[1],'  '],[args[0],args[1],'x'.repeat(141)]]) {
    assert.equal(review.preview(...invalid),null)
  }
})

test('denied and canceled input cannot insert a stale transcript or block typed review',()=>{
  const review=createProposalReview()
  const inserts=[]
  let deliver,reject,enabled=false
  const source=dictation((append,deny)=>{
    deliver=append
    reject=deny
    return {stop(){},cancel(){throw Error('source already closed')}}
  },v=>inserts.push(v),(_,active)=>{enabled=!active})
  source.press()
  source.stop()
  reject()
  deliver('late denied')
  assert.ok(enabled)
  source.press()
  source.stop()
  source.cancel()
  deliver('late canceled')
  assert.deepEqual(inserts,[])
  assert.ok(enabled)
  const typed=review.preview(...args)
  assert.ok(review.take(typed,...args))
})
