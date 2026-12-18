import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync,writeFileSync,mkdtempSync,rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

const file = name => fileURLToPath(new URL('../'+name, import.meta.url))
const read = name => readFileSync(file(name),'utf8').replaceAll('\r\n','\n')
const fixture = read('phantom-14518.json')
const {schedule,project,locate,transport} = runInNewContext(
  read('program.js')+'\n;({schedule,project,locate,transport})')
const programs = schedule(JSON.parse(fixture))
const recorded = ms=>project(programs,'R1',ms)
const build = (path,...args) => execFileSync(process.execPath,[path,...args],{stdio:'pipe'})

test('output pins the public fixture, both CSP hashes and LF across checkouts',t=>{
  const root=mkdtempSync(join(tmpdir(),'broadcast desk-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  for(const name of ['build.mjs','studio.html','desk.css','program.js','desk.js','night.js','phantom-14518.json']){
    writeFileSync(join(root,name),read(name).replaceAll('\n','\r\n'))
  }
  const expected=build(file('build.mjs'),'--stdout')
  build(join(root,'build.mjs'))
  assert.deepEqual(readFileSync(join(root,'index.html')),expected)
  const html=expected.toString('utf8')
  assert.ok(!html.includes('\r') && html.includes(fixture))
  assert.equal(createHash('sha256').update(fixture).digest('hex'),'7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919')
  for(const tag of ['style','script']){
    const split=html.split('<'+tag+'>')
    assert.equal(split.length,2)
    const bytes=split[1].split('</'+tag+'>')[0]
    const hash=createHash('sha256').update(bytes).digest('base64')
    assert.ok(html.includes(tag+"-src 'sha256-"+hash+"';"))
  }
  writeFileSync(join(root,'phantom-14518.json'),fixture.replace('22:56:30','22:56:29'))
  assert.throws(()=>build(join(root,'build.mjs'),'--stdout'),/Unexpected fixture/)
})

test('all source codes round-trip to the exact second and chapter',()=>{
  for(const id of Object.keys(programs)){
    for(let s=0;s<programs[id].duration;s++){
      const f=project(programs,id,s*1000+999)
      const pos=locate(programs,f.code)
      assert.equal(pos.ms,s*1000)
      assert.equal(pos.id,id)
      if(id==='S1') assert.doesNotMatch(JSON.stringify(f),/GitHub|14518|master|passed/)
    }
  }
  for(const bad of ['S1.03.00:00','S1.04.02:00','R1.05.06:20','S1.01.00:69','S2.01.00:01','https://fake','']){
    assert.equal(locate(programs,bad),null)
  }
})

test('last receipt times never interpolate through a quiet interval',()=>{
  const seconds=[0,4,22,145,350]
  const times=['22:50:40','22:50:44','22:51:02','22:53:05','22:56:30']
  for(const [i,s] of seconds.entries()){
    assert.equal(recorded(s*1000).cue.stamp,times[i]+' UTC')
    if(i>0) assert.equal(recorded(s*1000-1).cue.stamp,times[i-1]+' UTC')
  }
  assert.match(recorded(83000).caption,/No new receipt/)
  assert.match(recorded(144999).detail,/unknown/)
  assert.doesNotMatch(JSON.stringify(recorded(349999)),/90d71f5cd4/)
  assert.match(recorded(350000).detail,/90d71f5cd4/)
  assert.match(recorded(379999).detail,/unknown/)
})

test('loss on a boundary cannot promote a record or skip a paused hold',()=>{
  const t=transport(programs)
  t.send('source',0,'R1')
  t.tick(349999)
  t.send('disconnect',350001)
  t.send('source',400000,'S1')
  t.send('go',500000,{id:'R1',ms:370000})
  t.send('reconnect',900000)
  assert.equal(t.id,'R1')
  assert.equal(t.ms,349999)
  assert.equal(t.tick(900001),350000)
  t.send('pause',900002)
  t.send('disconnect',900003)
  t.send('reconnect',910000)
  assert.equal(t.tick(920000),350001)
  assert.equal(t.running(),false)
  t.send('pause',920000)
  t.send('visibility',920001,true)
  t.send('visibility',950000,false)
  assert.equal(t.tick(950001),350003)
})

test('seven simulated days per source stay in range with a fixed schedule',()=>{
  for(const [id,p] of Object.entries(programs)){
    const t=transport(programs)
    const initial=JSON.stringify(p)
    t.send('source',0,id)
    for(let i=1;i<=604800;i++){
      const ms=t.tick(i*1000)
      assert.equal(ms,i*1000%(p.duration*1000))
      if(i%367===0){
        t.send('disconnect',i*1000)
        t.send('reconnect',i*1000)
        assert.equal(t.ms,ms)
      }
    }
    assert.equal(JSON.stringify(p),initial)
  }
})
