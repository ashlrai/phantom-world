// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {buildPreview} from '../tools/build-preview.mjs'
import {buildWorkshop} from '../duo/build.mjs'
import {buildStudio} from '../studio-lobby/build.mjs'
import {outfits,companions,signals,suggestChoices,importChoices} from '../studio-lobby/choices.mjs'
import {createStudio,encode} from '../studio-lobby/session.mjs'
import {makeCast,studioPattern} from '../studio-lobby/stage.mjs'
import {vertexColors} from '../avatars.mjs'
import {shareCode,firstLooks} from '../duo/recipe.mjs'

const looks=[]
for(const suit of outfits) for(const shell of companions) for(const tint of signals)
  looks.push({suit,shell,tint})

test('exact lobby round trip and receipt from each player for all choices',()=>{
  assert.equal(looks.length,54)
  const host=createStudio()
  for(const value of looks) {
    const text=JSON.stringify(value)
    assert.deepEqual(importChoices(text),value)
    for(const index of [0,1]) {
      host.select(index)
      const previous=host.snapshot()
      const other=host.snapshot(1-index)
      const card=host.review('import',text)
      assert.deepEqual(host.snapshot(),previous)
      const receipt=host.confirm(card)
      assert.deepEqual(receipt,{kind:'import',index,before:previous.current,after:value})
      assert.ok(Object.isFrozen(receipt) && Object.isFrozen(receipt.after))
      assert.equal(encode(host.snapshot().current),text)
      assert.equal(host.snapshot().dirty,false)
      assert.deepEqual(host.snapshot(1-index),other)
      assert.equal(host.confirm(card),null)
    }
  }
})

test('independent edits survive dismissal, slot switches, a rejected import and undo',()=>{
  const host=createStudio()
  const base=host.snapshot()
  host.change('Keeper','Kite','#76ceff')
  const draft=host.snapshot()
  assert.equal(draft.dirty,true)
  const first=host.review('draft')
  host.select(1)
  assert.equal(host.confirm(first),null)
  host.change('Pilot','Orb','#ff809c')
  const second=host.snapshot()
  assert.deepEqual(host.select(0),draft)
  for(const text of ['{}',' '+encode(base.current),encode(base.current)+'\n',null,'x'.repeat(1000)])
    assert.equal(host.review('import',text),null)
  const card=host.review('import',encode(second.draft))
  assert.equal(card.replacesDraft,true)
  host.cancel()
  assert.equal(host.confirm(card),null)
  assert.deepEqual(host.snapshot(),draft)
  const receipt=host.confirm(host.review('draft'))
  assert.deepEqual(receipt.before,base.current)
  assert.deepEqual(receipt.after,draft.draft)
  host.change('Ranger','Moth','#6bf7d1')
  const undo=host.review('undo')
  assert.equal(undo.replacesDraft,true)
  assert.deepEqual(host.confirm(undo).after,base.current)
  assert.deepEqual(host.snapshot(1),second)
  host.select(1)
  host.discard()
  assert.equal(host.snapshot().dirty,false)
  assert.throws(()=>host.select(2),RangeError)
})

test('stale and substituted review cards fail closed',()=>{
  const host=createStudio(), initial=host.snapshot()
  for(const fn of [()=>host.change('Keeper','Moth','#ff809c'),()=>host.discard(),
    ()=>host.review('draft'),()=>host.review('import',''),()=>host.select(0)]) {
    const card=host.review('import',encode(looks[1]))
    fn()
    assert.equal(host.confirm(card),null)
    assert.deepEqual(host.snapshot().current,initial.current)
  }
  const card=host.review('import',encode(looks[1]))
  assert.equal(host.confirm({...card}),null)
  assert.equal(host.confirm(card),null)
  assert.equal(host.confirm(null),null)
})

test('Workshop suggestions never stand in for the exact wire format',()=>{
  const [human,chief]=firstLooks.map(shareCode)
  assert.equal(suggestChoices(chief,human),null)
  assert.equal(importChoices(human),null)
  assert.deepEqual(suggestChoices(human,chief),{suit:'Ranger',shell:'Orb',tint:'#ffab68'})
  for(const look of looks) {
    const pair=studioPattern(look)
    const suggested=suggestChoices(shareCode(pair.human),shareCode(pair.chief))
    assert.equal(suggested.suit,look.suit)
    assert.equal(suggested.shell,look.shell)
    if(!['#c4a0ff','#76ceff'].includes(look.tint)) assert.equal(suggested.tint,look.tint)
  }
})

function measure(entries) {
  const hash=createHash('sha256')
  let triangles=0,bytes=0
  for(const {avatar,skin} of entries) {
    const m=avatar.mesh
    assert.ok(skin.every(Number.isFinite))
    triangles+=m.indices.length/3
    for(const buffer of [m.indices,m.positions,m.normals,m.joints,m.slots,vertexColors(avatar)]) {
      bytes+=buffer.byteLength
      hash.update(buffer)
    }
    hash.update(skin)
  }
  return {hash:hash.digest('hex'),triangles,bytes}
}
test('all looks have distinct meshes or colors and rebuild to identical data',t=>{
  const cast=makeCast()
  for(const mode of ['studio','game']) {
    const hashes=new Set()
    let min=Infinity,max=0,peak=0
    for(const look of looks) {
      cast.dress(look)
      const read=()=>measure(mode==='game'?cast.game(look):cast.sample('',0,.2))
      const first=read()
      hashes.add(first.hash)
      min=Math.min(min,first.triangles)
      max=Math.max(max,first.triangles)
      peak=Math.max(peak,first.bytes)
      for(const other of looks.slice(0,7)) cast.game(other)
      cast.dress(looks.at(-1))
      cast.dress(importChoices(encode(look)))
      assert.deepEqual(read(),first)
    }
    t.diagnostic(JSON.stringify({mode,min,max,peak}))
    assert.equal(hashes.size,54)
    assert.ok(max<=(mode==='studio'?6500:3000))
    assert.ok(peak<=(mode==='studio'?190000:280000))
  }
  assert.equal(cast.counts().reconstructions,2)
  assert.ok(cast.counts().assembled<=8)
})

test('each gesture visibly changes the pose, with no mesh builds or residual pose',()=>{
  const cast=makeCast()
  cast.dress(looks[0])
  const before=cast.counts()
  const frame=(action,u)=>cast.sample(action,u,.2).map(e=>[e.yaw,...e.skin])
  const rest=frame('',0)
  for(const action of ['wave','walk','turn','inspect']) {
    for(const u of [.23,.51,.78]) {
      const pose=frame(action,u)
      assert.ok(pose.flat().every(Number.isFinite))
      assert.notDeepEqual(pose,rest)
    }
    assert.deepEqual(frame('',0),rest)
  }
  assert.deepEqual(cast.counts(),before)
})

test('studio is repeatable and under the standalone size limit',async t=>{
  const html=await buildStudio()
  assert.equal(html,await buildStudio())
  t.diagnostic(Buffer.byteLength(html)+' bytes')
  assert.ok(Buffer.byteLength(html)<120000)
})

// Guard the generated output, including code inherited from game and kit modules.
// These tripwires supplement the browser checks. They are not a JS sandbox.
for(const [name,build] of [['preview',buildPreview],['workshop',buildWorkshop],['studio',buildStudio]]) {
  test(name+' has pinned inline code and no external or persistent data paths',async()=>{
    const html=await build()
    const policy=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1]
    const rules=policy.split(';').map(rule=>rule.trim())
    for(const key of ['default-src','base-uri','form-action','connect-src'])
      assert.ok(rules.includes(key+" 'none'"),key)
    for(const tag of ['script','style']) {
      const blocks=[...html.matchAll(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>','g'))]
      assert.equal(blocks.length,1)
      const source=blocks[0][1]
      const digest=createHash('sha256').update(source).digest('base64')
      assert.ok(rules.includes(tag+"-src 'sha256-"+digest+"'"))
      if(tag==='script') assert.doesNotThrow(()=>new Function(source))
    }
    const forbidden=[
      /(?:<[a-z][^<>]*\s|\.)(?:src|srcset|href|formaction)\s*=|https?:\/\//i,
      /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|WebTransport|sendBeacon|RTCPeerConnection|postMessage|BroadcastChannel)\b/,
      /\b(?:localStorage|sessionStorage|indexedDB|cookie|cookieStore|caches|serviceWorker|clipboard|showSaveFilePicker)\b/,
      /\b(?:navigator\.storage|history\.(?:pushState|replaceState)|window\.name)\b/,
    ]
    for(const pattern of forbidden) {
      const found=pattern.exec(html)
      assert.equal(found?.[0],undefined,'Unexpected browser API or external reference: '+found?.[0])
    }
  })
}
