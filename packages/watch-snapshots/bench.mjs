// Fixed synthetic loads on the same modules as the browser bundle.
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {catalog,epoch,redact,checkpoint,restore} from './evidence.mjs'
import {createReader,makePump,encode} from './reader.mjs'
import {prepareChannel} from './rehearsal.mjs'

const cases=[]
let started=performance.now()
function record(name,count,observations={}){
  const elapsed=performance.now()-started
  cases.push({name,count,elapsedMs:+elapsed.toFixed(3),...observations})
  started=performance.now()
}
const first=await prepareChannel()
record('Cold archive preparation',1,{cuts:first.frames.length,objectReads:first.reads})
for(let i=0;i<50;i++){
  const rebuilt=await prepareChannel()
  const t=restore(checkpoint(i%73))
  assert.deepEqual(rebuilt.frames[t],first.frames[t])
}
record('Archive rebuild and checkpoint restore',50)
const samples=await Promise.all(catalog.map(row=>encode(row.fields)))
const cache=new Map(samples.map(s=>[s.key,s.body]))
let loads=0
const reader=createReader(()=>epoch+56000,key=>{loads++;return cache.get(key)})
await reader.poll(samples.at(-1).pointer)
started=performance.now()
for(let i=0;i<20000;i++) assert.equal((await reader.poll(samples.at(-1).pointer)).current.seq,106)
assert.equal(loads,1)
record('Unchanged pointer',20000,{extraObjectReads:loads-1})
for(let i=0;i<10000;i++){
  const j=i%catalog.length
  const fields=catalog[j].fields
  const safe=redact({...fields,discarded:'synthetic-'+i,metadata:{unexpected:i}})
  assert.equal(safe,fields)
  assert.equal(JSON.stringify(safe),new TextDecoder().decode(samples[j].body))
}
record('Redaction and exact byte comparison',10000,{mismatches:0})
let hold,active=0,max=0
const slow=createReader(()=>epoch+56000,async key=>{
  active++
  max=Math.max(max,active)
  if(key===samples[0].key)await new Promise(resolve=>{hold=resolve})
  active--
  return cache.get(key)
})
const pump=makePump(slow)
pump.push(samples[0].pointer)
await Promise.resolve()
for(let i=1;i<4096;i++)pump.push(samples[Math.ceil(i*5/4095)].pointer)
assert.equal(pump.stats().retained,2)
hold()
await pump.idle()
assert.equal(slow.view().current.seq,106)
assert.equal(max,1)
assert.equal(pump.stats().polled,2)
record('Blocked reader burst',4096,{...pump.stats(),maxConcurrentLoads:max,finalSequence:slow.view().current.seq})
console.log(JSON.stringify({runtime:process.version,platform:process.platform,arch:process.arch,
 maxPointerBytes:Math.max(...samples.map(s=>s.pointer.length)),
 maxObjectBytes:Math.max(...samples.map(s=>s.body.length)),cases},null,2))
