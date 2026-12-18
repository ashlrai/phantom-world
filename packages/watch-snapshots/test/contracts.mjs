import {refresh} from '../../public-phantom-feed/refresh.mjs'
// Integration test for the merged sibling modules, run from a full checkout.
// The mocked response date and simulated local clock exist only in this test.
// No current receipt is minted for the distributed archive.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {select,subject} from '../../public-phantom-feed/contract.mjs'
import {spectator} from '../../public-phantom-feed/spectator.mjs'
import {createReleaseReader} from '../../public-phantom-release/release.mjs'
import {verifyCapture} from '../capture.mjs'

const {ci,release}=verifyCapture(readFileSync(new URL('../history.json',import.meta.url),'utf8'))

const releaseKeys=record=>Object.keys(record).sort((a,b)=>a.localeCompare(b,'en'))

test('release key order is independent of insertion order and preserves unexpected casing',()=>{
  const expected=['id','page','publishedAt','Tag']
  assert.deepEqual(releaseKeys({Tag:1,publishedAt:2,page:3,id:4}),expected)
  assert.deepEqual(releaseKeys({page:3,id:4,Tag:1,publishedAt:2}),expected)
})

test('merged exact CI contract accepts only the selected job and retires its result',()=>{
  assert.equal(subject.job,ci.data.id)
  assert.equal(subject.head,ci.data.head_sha)
  const now=Date.parse(ci.capturedAt)
  const fixture=select(ci.data,now,now,'exercise')
  assert.equal(spectator(fixture,now).state,'unknown')
  // Simulated transport envelope for the public selector, confined to this test.
  const selected=select(ci.data,now,now,'github-public')
  assert.equal(spectator(selected,now).state,'success')
  assert.equal(spectator(selected,now+60000).reason,'stale')
  assert.equal(spectator(select(ci.data,now,now-61000,'github-public'),now).state,'unknown')
  for(const change of [{head_sha:'0'.repeat(40)},{run_attempt:2},{conclusion:null},{started_at:null}]){
    assert.equal(spectator(select({...ci.data,...change},now,now,'github-public'),now).state,'unknown')
  }
})

test('merged release reader independently accepts metadata and clears stale or partial responses',async t=>{
  let now=Date.parse(release.capturedAt)
  let payload=release.data
  t.mock.method(Date,'now',()=>now)
  let requests=0
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    requests++
    assert.equal(url,release.url)
    assert.equal(options.credentials,'omit')
    const response=new Response(JSON.stringify(payload),{
      status:200,headers:{'content-type':'application/json',date:new Date(now).toUTCString()}
    })
    return Object.defineProperty(response,'url',{value:url})
  })
  const reader=createReleaseReader()
  assert.equal(reader.read().release,null)
  await reader.refresh()
  const observation=reader.read()
  assert.equal(observation.state,'observed')
  assert.equal(observation.authority,'none')
  assert.deepEqual(releaseKeys(observation.release),['id','page','publishedAt','tag'])
  assert.equal(observation.release.tag,release.data.tag_name)
  now+=60000
  assert.equal(reader.read().reason,'stale')
  assert.equal(reader.read().release,null)
  payload={...release.data,published_at:null}
  await reader.refresh()
  assert.equal(reader.read().release,null)
  assert.equal(requests,2)
})

test('merged CI reader handles fragmented bytes, missing fragments and stale headers',async t=>{
  const now=Date.parse(ci.capturedAt)
  let age='0',truncate=false
  t.mock.method(Date,'now',()=>now)
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,ci.data.url)
    assert.equal(options.credentials,'omit')
    const bytes=new TextEncoder().encode(JSON.stringify(ci.data))
    const body=new ReadableStream({start(controller){
      controller.enqueue(bytes.slice(0,27))
      if(!truncate)controller.enqueue(bytes.slice(27))
      controller.close()
    }})
    return new Response(body,{headers:{'content-type':'application/json',date:new Date(now).toUTCString(),age}})
  })
  assert.equal(spectator(await refresh(),now).state,'success')
  truncate=true
  assert.equal(spectator(await refresh(),now).state,'unknown')
  truncate=false
  age='60'
  assert.equal(spectator(await refresh(),now).reason,'stale')
})
