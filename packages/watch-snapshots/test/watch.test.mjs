import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReader,encode,objectKey,makePump} from '../reader.mjs'
import {catalog,epoch,restore,checkpoint,redact,bookmark,readBookmark} from '../evidence.mjs'
import {prepareChannel} from '../rehearsal.mjs'

const frames=await Promise.all(catalog.map(x=>encode(x.fields)))
const [a,b]=frames
const raw=text=>new TextEncoder().encode(text)
const str=bytes=>new TextDecoder().decode(bytes)
const edit=(bytes,extra)=>raw(JSON.stringify({...JSON.parse(str(bytes)),...extra}))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

test('projection copies only the exact synthetic allowlist, deterministically',async()=>{
  for(const [i,{fields}] of catalog.entries()){
    const noisy={...fields,identity:'exclude-me',repository:'exclude-me',diagnostic:['exclude-me']}
    Object.defineProperty(noisy,'arbitrary',{get(){throw Error('never read')}})
    noisy.toJSON=()=>{throw Error('never serialize source')}
    const clean=await encode(noisy)
    assert.deepEqual(clean,frames[i])
    assert.equal(clean.key,objectKey(hash(clean.body)))
    assert.ok(clean.pointer.length<=256 && clean.body.length<=512)
    assert.doesNotMatch(str(clean.body),/exclude-me/)
    for(const key of Object.keys(fields)){
      assert.equal(redact({...noisy,[key]:'exclude-me'}),null)
      const copy={...fields};delete copy[key]
      assert.equal(redact(copy),null)
    }
    const trap={...fields}
    Object.defineProperty(trap,'kind',{get(){throw Error('never read')}})
    assert.equal(redact(trap),null)
  }
  assert.throws(()=>objectKey('../x'))
  await assert.rejects(encode({}),'unrecognized')
})

test('corrupt, noncanonical, oversized and unlisted inputs cannot load an object',async()=>{
  let reads=0
  const r=createReader(()=>epoch,()=>{reads++;return a.body})
  for(const bytes of [new Uint8Array(257),raw('null'),raw('{}'),raw(' '+str(a.pointer)),
    raw('{"seq":101,'+str(a.pointer).slice(1)),edit(a.pointer,{url:'fake'}),
    edit(a.pointer,{at:null}),edit(a.pointer,{seq:987654}),edit(a.pointer,{channel:'other'}),
    edit(a.pointer,{sha256:'../x'}),edit(a.pointer,{sha256:'f'.repeat(63)})]){
    assert.equal((await r.poll(bytes)).reason,'pointer')
  }
  assert.equal((await r.poll(b.pointer)).reason,'future')
  assert.equal(reads,0)
})

test('identical pointers never extend freshness',async()=>{
  let now=epoch, reads=0
  const r=createReader(()=>now,()=>{reads++;return a.body})
  await r.poll(a.pointer)
  now+=11999
  assert.equal((await r.poll(a.pointer)).current.seq,101)
  now++
  const expired=await r.poll(a.pointer)
  assert.equal(expired.reason,'expired')
  assert.equal(expired.current,null)
  assert.equal(expired.last.seq,101)
  assert.equal(reads,1)
  assert.throws(()=>{expired.last.seq=999})
})

test('conflict, missing, rollback, digest and recovery remain distinct',async()=>{
  let body=a.body
  const r=createReader(()=>epoch+6000,()=>body)
  await r.poll(a.pointer)
  assert.equal((await r.poll(edit(a.pointer,{sha256:hash(b.body)}))).reason,'conflict')
  body=null
  assert.equal((await r.poll(b.pointer)).reason,'missing')
  assert.equal((await r.poll(a.pointer)).reason,'rollback')
  body=new Uint8Array(513)
  assert.equal((await r.poll(b.pointer)).reason,'invalid')
  body=a.body
  assert.equal((await r.poll(b.pointer)).reason,'digest')
  assert.equal(r.view().last.seq,101)
  assert.equal(r.view().current,null)
  body=b.body
  assert.equal((await r.poll(b.pointer)).current.seq,102)
  assert.equal((await r.poll(null)).reason,'disconnected')
  assert.equal((await r.poll(b.pointer)).current.seq,102)
})

test('hash cannot authorize unapproved content, expiry or source type',async()=>{
  for(const body of [b.body,edit(a.body,{source:'other'}),edit(a.body,{expiresAt:epoch+13000}),
    edit(a.body,{kind:'other'}),edit(a.body,{extra:'exclude-me'})]){
    const r=createReader(()=>epoch,()=>body)
    assert.equal((await r.poll(edit(a.pointer,{sha256:hash(body)}))).reason,'binding')
    assert.equal(r.view().last,null)
  }
})

test('single flight uses completion clock and fails closed on clock reversal',async()=>{
  let now=epoch,finish,reads=0
  const r=createReader(()=>now,()=>new Promise(resolve=>{reads++;finish=resolve}))
  const pending=r.poll(a.pointer)
  assert.equal((await r.poll(a.pointer)).reason,'loading')
  assert.equal(reads,1)
  now+=12000
  finish(a.body)
  assert.equal((await pending).reason,'expired')
  now=epoch
  assert.equal((await r.poll(a.pointer)).reason,'clock')
  now=NaN
  assert.equal(r.view().reason,'clock')
  const broken=createReader(()=>epoch,()=>{throw Error('exclude-me')})
  assert.equal((await broken.poll(a.pointer)).reason,'unavailable')
})

test('blocked consumer holds one active and one pending slot for 4096 pushes',async()=>{
  let release,active=0,peak=0
  const seen=[]
  const r=createReader(()=>epoch+56000,async key=>{
    active++;peak=Math.max(peak,active)
    if(!seen.length)await new Promise(resolve=>{release=resolve})
    seen.push(key);active--
    return frames.find(row=>row.key===key).body
  })
  const pump=makePump(r)
  assert.equal(pump.push(raw('{}')),false)
  pump.push(a.pointer)
  await Promise.resolve()
  for(let i=1;i<4096;i++){
    const bytes=frames[Math.ceil(i*5/4095)].pointer.slice()
    assert.equal(pump.push(bytes),true)
    bytes.fill(0)
  }
  assert.equal(pump.stats().retained,2)
  release()
  await pump.idle()
  assert.deepEqual(seen,[a.key,frames[5].key])
  assert.equal(peak,1)
  assert.deepEqual(pump.stats(),{pushed:4096,polled:2,replaced:4094,peak:2,retained:0})
  assert.equal(r.view().current.seq,106)
})

test('every replay cut, backfill and repeated resume preserve evidence boundaries',async()=>{
  const first=await prepareChannel()
  const second=await prepareChannel()
  assert.deepEqual(first,second)
  const f=first.frames
  assert.equal(first.reads,7)
  assert.equal(f[12].state,'quiet')
  assert.equal(f[18].reason,'expired')
  assert.equal(f[24].last.seq,102)
  assert.equal(f[25].missed,1)
  assert.equal(f[28].receipts.some(r=>r.seq===103),false)
  assert.equal(f[29].receipts.find(r=>r.seq===103).received,29)
  assert.equal(f[29].last.seq,104)
  assert.equal(f[55].reason,'digest')
  assert.equal(f[58].last.seq,105)
  assert.equal(f[59].last.seq,106)
  assert.equal(f[67].reason,'expired')
  for(let n=72;n>=0;n--){
    const resumed=second.frames[restore(checkpoint(n))]
    assert.deepEqual(resumed,f[n])
    assert.ok(resumed.receipts.every(row=>row.at<=resumed.now && row.received<=n))
  }
  for(const input of [null,{},'shift-v2@-1','shift-v2@99','shift-v1@10','shift-v2@010','shift-v2@8x']){
    assert.equal(restore(input),null)
  }
})

test('only an explicit, unexpired simulation point can resume',()=>{
  const now=1800000000000
  for(let n=0;n<=72;n++){
    const value=bookmark(n,now)
    assert.equal(readBookmark(value,now),n)
    assert.equal(readBookmark(value,now+86400000-1),n)
    assert.equal(readBookmark(value,now+86400000),null)
    assert.equal(readBookmark(value,now-1),null)
    assert.equal(readBookmark(checkpoint(n),now),null)
  }
  for(const invalid of [null,{},'',bookmark(1,now)+'|',bookmark(1,now)+'x',
    'shift-v2@73|'+now,'shift-v2@01|'+now,checkpoint(1)+'|','x'.repeat(1000)]){
    assert.equal(readBookmark(invalid,now),null)
  }
})

test('portable entry repeats byte-for-byte on CRLF input and both CSP hashes match',async t=>{
  const {execFileSync}=await import('node:child_process')
  const {fileURLToPath}=await import('node:url')
  const {mkdtempSync,readFileSync,rmSync,writeFileSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const path=name=>fileURLToPath(new URL('../'+name,import.meta.url))
  const output=execFileSync(process.execPath,[path('build.mjs'),'--stdout'])
  const temp=mkdtempSync(join(tmpdir(),'watch v2-'))
  t.after(()=>rmSync(temp,{recursive:true,force:true}))
  for(const name of ['build.mjs','capture.mjs','history.json','historical.mjs','reader.mjs','evidence.mjs','rehearsal.mjs','view.mjs','watch.html','watch.css']){
    writeFileSync(join(temp,name),readFileSync(path(name),'utf8').replace(/\r?\n/g,'\r\n'))
  }
  execFileSync(process.execPath,[join(temp,'build.mjs')])
  assert.deepEqual(output,readFileSync(join(temp,'index.html')))
  const html=output.toString('utf8')
  for(const tag of ['style','script']){
    const parts=html.split('<'+tag+'>')
    assert.equal(parts.length,2)
    const sha=createHash('sha256').update(parts[1].split('</'+tag+'>')[0]).digest('base64')
    assert.ok(html.includes(tag+"-src 'sha256-"+sha+"';"))
  }
  assert.ok(html.includes("connect-src 'none'"))
})
