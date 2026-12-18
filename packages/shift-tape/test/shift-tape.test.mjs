import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const file = name => new URL('../' + name, import.meta.url)
const read = name => readFileSync(file(name), 'utf8').replace(/\r\n/g, '\n')
const data = read('phantom-14518.json')
const record = JSON.parse(data)
const frame = runInNewContext(read('tape.js') + '\nframe')
const build = (path, ...args) => execFileSync(process.execPath, [path, ...args])

// Extract the exact inline text, including leading and trailing whitespace.
// The JSON script is a data block with its own integrity check.
function between(html, start, end) {
  const parts = html.split(start)
  assert.equal(parts.length, 2, 'expected one ' + start)
  const stop = parts[1].indexOf(end)
  assert.ok(stop >= 0, 'missing ' + end)
  return parts[1].slice(0, stop)
}

function verifyOutput(bytes) {
  const html = bytes.toString('utf8')
  assert.ok(!html.includes('\r'), 'output must be canonical LF')
  const policy = between(html, '<meta http-equiv="Content-Security-Policy" content="', '">')
  for (const tag of ['script', 'style']) {
    const inline = between(html, '<' + tag + '>', '</' + tag + '>')
    const digest = createHash('sha256').update(inline, 'utf8').digest('base64')
    const directives = policy.split(';').map(s => s.trim()).filter(s => s.startsWith(tag + '-src'))
    assert.deepEqual(directives, [tag + "-src 'sha256-" + digest + "'"])
  }
  assert.equal(between(html, '<script id="archive" type="application/json">', '</script>'), data)
}

test('entry embeds the exact pinned Git fixture and both inline CSP hashes', () => {
  const gitBlob = 'blob ' + Buffer.byteLength(data) + '\0' + data
  // SHA-1 here identifies the existing Git object. The builder pins SHA-256.
  assert.equal(createHash('sha1').update(gitBlob).digest('hex'), '7e42611d85b1c5c6f3554f98b4192dd68da19862')
  verifyOutput(build(fileURLToPath(file('build.mjs')), '--stdout'))
})

test('file and stdout builds agree across LF and CRLF checkouts', t => {
  const root = mkdtempSync(join(tmpdir(), 'shift tape-'))
  t.after(() => rmSync(root, {recursive:true, force:true}))
  const script = join(root, 'build.mjs')
  const expected = build(fileURLToPath(file('build.mjs')), '--stdout')
  for (const eol of ['\n', '\r\n']) {
    for (const name of ['build.mjs','page.html','style.css','tape.js','harbor.js','player.js','phantom-14518.json']) {
      writeFileSync(join(root, name), read(name).replaceAll('\n', eol))
    }
    const target = join(root, 'index.html')
    writeFileSync(target, 'stale build')
    const bytes = build(script, '--stdout')
    assert.deepEqual(bytes, expected)
    assert.equal(readFileSync(target, 'utf8'), 'stale build')
    build(script)
    const onDisk = readFileSync(target)
    assert.deepEqual(onDisk, bytes)
    verifyOutput(onDisk)
  }
})

test('strict reveal boundaries and no future receipts or clocks',()=>{
  const cuts=[0,9000,18000,30000,42000,56000]
  const count=[1,2,3,3,4,5]
  for(let i=0;i<cuts.length;i++){
    const f=frame(record,cuts[i])
    assert.equal(f.rows.length,count[i])
    assert.equal(f.chapter,i)
    if(i)assert.equal(frame(record,cuts[i]-1).chapter,i-1)
    if(i<5)assert.ok(!JSON.stringify(f).includes(record.publication.commit.slice(0,10)))
    if(i<4)assert.ok(!JSON.stringify(f).includes('passed'))
    assert.equal(f.supported,i===5)
  }
  assert.equal(frame(record,30000).clock,'22:51:02')
  assert.equal(frame(record,75000).clock,'22:56:30')
})
test('missing, impossible and plausible conflicting UTC times all fail closed',()=>{
  for(const path of ['opened','check.created_at','check.started_at','check.completed_at','publication.merged_at']){
    for(const val of [null,undefined,'2026-02-30T10:00:00Z','2026-12-17T22:51:03Z','2026-12-17T22:50:39Z',1,[]]){
      const r=structuredClone(record), keys=path.split('.'),key=keys.pop()
      const obj=keys.length?r[keys[0]]:r
      if(val===undefined)delete obj[key];else obj[key]=val
      const end=frame(r,75000)
      assert.equal(end.supported,false,path)
      assert.equal(end.clock,'Unknown')
      assert.equal(end.rows.at(-1).clock,null)
    }
  }
})
test('all identity, result and publication fields bind to this exact record',()=>{
  const changed='41d43461d7242b1d9e868a9ac1b7e9cb8786962e'
  for(const [path,value] of Object.entries({
    schema:'other',repo:'fork/phantom',pr:14519,run:record.run+1,head:changed,
    'check.id':record.check.id+1,'check.head_sha':changed,'check.run_attempt':2,
    'check.conclusion':'failure','publication.base':'main','publication.head':changed,
    'publication.pr':12,'publication.commit':changed,'publication.merged':1
  })){
    const r=structuredClone(record),keys=path.split('.'),key=keys.pop()
    ;(keys.length?r[keys[0]]:r)[key]=value
    assert.equal(frame(r,75000).supported,false,path)
  }
  const r=structuredClone(record)
  r.head=r.check.head_sha=r.publication.head=changed
  for(const bad of [r,null,{},[],{...record,check:null},{...record,publication:null}])assert.equal(frame(bad,75000).supported,false)
})
test('history independence, clamping and invisible future conflicts',()=>{
  const r=structuredClone(record)
  r.publication.merged_at=null
  for(let i=0;i<56000;i+=177)assert.deepEqual(frame(record,i),frame(r,i))
  for(const ms of [0,56100,30015,44872,60000,75000,1333]){
    const first=frame(record,ms)
    frame(record,75000);frame(null,ms);frame(record,0)
    assert.deepEqual(frame(record,ms),first)
  }
  for(const ms of [-10,NaN,Infinity,undefined])assert.equal(frame(record,ms).ms,0)
  assert.equal(frame(record,80000).ms,75000)
})
