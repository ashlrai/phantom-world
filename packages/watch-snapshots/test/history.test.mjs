import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {archiveRows,historicalFrame} from '../historical.mjs'
import {sanitize,verifyCapture} from '../capture.mjs'

const raw=readFileSync(new URL('../history.json',import.meta.url),'utf8').replaceAll('\r\n','\n')
const capture=verifyCapture(raw)
const rows=archiveRows(capture)
const project=(t,record=capture)=>historicalFrame(archiveRows(record),t)

test('whitelist reproduces identical bytes and rejects partial or changed metadata',()=>{
  const release={...capture.release.data,ignored:'omit'}
  const input={jobs:[{id:1},{...capture.ci.data,ignored:'omit'}],latest:release,byId:release,
    ref:{...capture.tag,object:{...capture.tag.object,ignored:'omit'}}}
  assert.equal(sanitize(input),raw)
  assert.throws(()=>sanitize({...input,jobs:[]}))
  assert.throws(()=>sanitize({...input,jobs:[capture.ci.data,capture.ci.data]}))
  assert.throws(()=>sanitize({...input,byId:{...release,id:1}}))
  assert.throws(()=>sanitize({...input,ref:{}}))
  assert.throws(()=>verifyCapture(raw.replace('22:53:05','22:53:06')))
})

test('old observations never produce fresh state or leak future receipts',()=>{
  assert.deepEqual(rows.map(r=>r.cut),[5,16,24,43,57])
  assert.equal(project(0).last,null)
  for(let t=0;t<=72;t++){
    const frame=project(t)
    assert.equal(frame.missing,0)
    assert.ok(frame.visible.every(r=>r.cut<=t))
    assert.ok(!('current' in frame))
    if(t<43)assert.doesNotMatch(JSON.stringify(frame),/passed|success|22:53:05/)
    if(t<57)assert.ok(!JSON.stringify(frame).includes(capture.tag.object.sha))
  }
  assert.equal(project(32).last.time,capture.ci.data.started_at)
  assert.equal(project(43).last.sha,capture.ci.data.head_sha)
  assert.notEqual(project(57).last.sha,project(43).last.sha)
  assert.match(project(72).caption,/unknown/)
})

test('an incomplete job cannot borrow a release, result, timestamp or head',()=>{
  for(const [field,value] of Object.entries({
    head_sha:capture.ci.data.head_sha.slice(0,-1)+'e',run_attempt:2,id:5,created_at:null,
    run_id:10,check_run_url:'other',run_url:'other',html_url:'other',url:'other',
    completed_at:'2026-12-17T22:50:00Z',started_at:null,conclusion:null,status:'queued'
  })){
    const copy=structuredClone(capture)
    copy.ci.data[field]=value
    const f=project(43,copy)
    assert.ok(f.missing>0,field)
    assert.equal(f.title,'Receipt unavailable')
    assert.doesNotMatch(JSON.stringify(f),/passed/)
    assert.equal(project(5,copy).last.kind,'GitHub release')
  }
})

test('release, tag and selected job have independent failure boundaries',()=>{
  for(const field of ['release','confirmation','tag','ci']){
    const copy=structuredClone(capture)
    delete copy[field]
    const f=project(72,copy)
    assert.ok(f.missing>0)
    assert.equal(f.visible.some(row=>row.cut===43),field!=='ci')
    assert.equal(f.visible.some(row=>row.cut===57),field!=='tag')
    assert.equal(f.visible.some(row=>row.cut===5),!['release','confirmation'].includes(field))
  }
  for(const change of [{published_at:null},{draft:true},{prerelease:true},{id:1},{tag_name:'other'}]){
    const copy=structuredClone(capture)
    Object.assign(copy.release.data,change)
    assert.equal(project(5,copy).last,null)
    assert.equal(project(43,copy).last.kind,'GitHub Actions')
  }
  assert.equal(archiveRows(null).length,0)
})
