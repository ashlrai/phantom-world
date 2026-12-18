// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { selectPalette, vertexColors } from '../avatars.mjs'
import { roster, readEvent, createDirector, cueLengths } from './crew.mjs'
import { partKeys, optionsFor, recipe, firstLooks, forgeSeed, forgeNext, setPart, shareCode, parseCode } from './recipe.mjs'
import { cutPattern } from './patterns.mjs'
import { createWardrobe } from './wardrobe.mjs'
import { stageLayout, poseCrew, worldJoint } from './motion.mjs'
import { buildWorkshop } from './build.mjs'
import { measureWorkshop } from './budget.mjs'

const hash=x=>createHash('sha256').update(x).digest('base64')
const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<=epsilon,a+' vs '+b)
const example=(person,kind)=>kind==='handoff'
  ?{kind,from:person.id,to:person.team?'spark':'buoy'}:{kind,from:person.id}

function* combinations() {
  for(let a=0;a<3;a++) for(let b=0;b<3;b++) for(let c=0;c<4;c++)
    for(let d=0;d<4;d++) for(let e=0;e<3;e++) yield [a,b,c,d,e]
}

test('four cosmetic callsigns have reciprocal pair labels, stable presets and reproducible seeds',()=>{
  assert.deepEqual(roster.map(a=>[a.name,a.partner]),[
    ['Cinder','Spark'],['Spark','Cinder'],['Buoy','Tide'],['Tide','Buoy']])
  assert.deepEqual(firstLooks.map(shareCode),[
    'AW1-H-0159-00000-03','AW1-C-02DA-00000-49','AW1-C-03DE-11111-27','AW1-H-003C-11111-38'])
  assert.deepEqual(firstLooks.map(l=>shareCode(forgeNext(l))),[
    'AW1-H-015C-22222-26','AW1-C-02E6-11132-04','AW1-C-03E2-00232-67','AW1-H-0044-02020-81'])
  for(const [i,p] of roster.entries()) {
    const look=firstLooks[i], partner=roster.find(a=>a.name===p.partner)
    assert.equal(p.team,partner.team)
    assert.notEqual(p.role,partner.role)
    assert.equal(p.role,look.role)
    assert.equal(p.name,partner.partner)
    assert.deepEqual(forgeSeed(look,look.seed),look)
    assert.deepEqual(partKeys.map(key=>optionsFor(p.role,key).length),[3,3,4,4,3])
    assert.ok([p,look,look.parts].every(Object.isFrozen))
  }
})

test('all 864 role-specific v1 outfits round-trip without actor, lock or authority fields',()=>{
  const codes=new Set()
  for(const role of ['human','chief']) for(const parts of combinations()) {
    const look=recipe(role,65535,parts), code=shareCode(look)
    assert.match(code,/^AW1-[HC]-FFFF-[0-2][0-2][0-3][0-3][0-2]-[0-9]{2}$/)
    assert.equal(code.length,19)
    assert.deepEqual(parseCode(code,role),look)
    assert.equal(parseCode(code,role==='human'?'chief':'human'),null)
    assert.equal(parseCode(code.slice(0,18)+(Number(code.at(-1))+1)%10,role),null)
    codes.add(code)
  }
  assert.equal(codes.size,864)
})

test('the code and local record reject malformed, extra, inherited and accessor fields',()=>{
  const base=firstLooks[0], code=shareCode(base), get=()=>assert.fail('getter invoked')
  for(const value of [null,{},[],false,42,'',code+' ',code+'\n',code.toLowerCase(),
    code.replace('AW1','AW2'),code.replace('00000','90000'),code.repeat(2000),'file:asset',
    'https://example.invalid/look','{"role":"human","grants":true}',new String(code)])
    assert.equal(parseCode(value,'human'),null)
  for(const value of [null,false,3,'human',{...base,v:2},{...base,role:'other'},
    {...base,seed:-1},{...base,seed:65536},{...base,seed:2.5},{...base,parts:null},
    {...base,parts:[0,0,0,0,3]},{...base,parts:[0,0,,0,0]},{...base,parts:new Uint8Array(5)},
    {...base,parts:Object.assign(base.parts.slice(),{url:'x'})},
    {...base,grants:true},{...base,[Symbol('extra')]:true},
    Object.create(base),Object.defineProperty({...base},'seed',{get}),
    {...base,parts:Object.defineProperty(base.parts.slice(),2,{get})}])
    assert.throws(()=>shareCode(value),RangeError)
  for(const seed of [-1,-0,65536,Infinity,NaN,1.1,null,'12',{},true])
    assert.throws(()=>forgeSeed(base,seed),RangeError)
  for(const mask of [-1,32,{},'1',null,NaN]) assert.throws(()=>forgeNext(base,mask),RangeError)
  assert.throws(()=>setPart(base,'url',0),RangeError)
  assert.throws(()=>setPart(base,'gear',3),RangeError)
  assert.throws(()=>optionsFor('toString','shape'),RangeError)
  assert.equal(shareCode(base),code)
})

test('every 5-bit lock mask preserves exactly its slots through repeated deterministic rerolls',()=>{
  for(const preset of firstLooks) for(let mask=0;mask<32;mask++) {
    let prev=recipe(preset.role,65535,preset.parts)
    for(let step=0;step<12;step++) {
      const next=forgeNext(prev,mask)
      assert.deepEqual(forgeNext(prev,mask),next)
      assert.deepEqual(forgeSeed(prev,next.seed,mask),next)
      assert.equal(next===prev,mask===31)
      for(let i=0;i<5;i++) assert.equal(next.parts[i]===prev.parts[i],!!(mask&(1<<i)))
      prev=next
    }
  }
})

test('every possible outfit and seed can change all free slots inside the bounded search',()=>{
  for(const [index,expected] of [[0,90],[1,95]]) {
    const sequence=Array.from({length:65536},(_,i)=>forgeSeed(firstLooks[index],i).parts)
    assert.equal(new Set(sequence.map(p=>p.join(''))).size,432)
    // Unlocked is the strictest case. Any lock removes one comparison.
    let worst=0
    for(const [a,b,c,d,e] of combinations()) {
      let first=-1,last=-1
      for(let i=0;i<sequence.length;i++) {
        const p=sequence[i]
        if(p[0]===a || p[1]===b || p[2]===c || p[3]===d || p[4]===e) continue
        if(first<0) first=i
        else worst=Math.max(worst,i-last)
        last=i
      }
      assert.notEqual(first,-1)
      worst=Math.max(worst,first+sequence.length-last)
    }
    assert.equal(worst,expected)
    assert.ok(worst<=128)
  }
})

function checkMesh({mesh,rig}) {
  const {positions:p,normals:n,joints,slots,indices:idx,keys}=mesh
  assert.equal(rig.joints.length,19)
  assert.ok(joints.length<=2800 && idx.length/3<=(rig.role==='human'?3600:3300))
  assert.equal(p.length,n.length)
  assert.equal(joints.length*3,p.length)
  assert.equal(slots.length,joints.length)
  assert.equal(idx.length%3,0)
  assert.equal(new Set(joints).size,19)
  assert.ok(p.every(Number.isFinite) && n.every(Number.isFinite))
  assert.ok(idx.every(k=>k<joints.length))
  assert.ok(joints.every(k=>k<19) && slots.every(k=>k<keys.length))
  for(let i=0;i<n.length;i+=3) near(Math.hypot(n[i],n[i+1],n[i+2]),1)
  for(let i=0;i<idx.length;i+=3) {
    const a=3*idx[i], b=3*idx[i+1], c=3*idx[i+2]
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const d=p[c]-p[a],e=p[c+1]-p[a+1],f=p[c+2]-p[a+2]
    const nx=y*f-z*e,ny=z*d-x*f,nz=x*e-y*d
    assert.ok(Math.hypot(nx,ny,nz)>1e-8)
    for(const v of [a,b,c]) {
      assert.ok(nx*n[v]+ny*n[v+1]+nz*n[v+2]>0)
      assert.equal(joints[v/3],joints[a/3])
      assert.equal(slots[v/3],slots[a/3])
    }
  }
}

test('all 108 distinct silhouettes, headpieces and emblems fit the original rigid mesh caps',()=>{
  const w=createWardrobe(), variants=new Set(), heights=[]
  for(const {person} of w.entries) {
    let min=Infinity,max=-Infinity
    for(const [shape,headwear,finish,glow,gear] of combinations()) {
      if(finish || glow) continue
      const look=recipe(person.role,0,[shape,headwear,0,0,gear])
      const model=w.dress(person,look)
      checkMesh(model)
      variants.add(hash(model.mesh.positions))
      const height=Math.max(...model.mesh.positions.filter((_,i)=>i%3===1))
      min=Math.min(min,height)
      max=Math.max(max,height)
    }
    heights.push([min,max])
  }
  assert.equal(variants.size,108)
  assert.ok(Math.min(heights[0][0],heights[3][0])-Math.max(heights[1][1],heights[2][1])>.30)
  assert.equal(w.counts().assembled,8)
  assert.equal(w.counts().parts,14)
  assert.throws(()=>w.dress(roster[0],firstLooks[1]),RangeError)
  assert.throws(()=>w.dress({...roster[0],team:1},firstLooks[0]),RangeError)
})

test('all palette choices reuse each mesh, with one pattern per role and one palette per colorway',()=>{
  const patterns=[],paints=[]
  const w=createWardrobe((...args)=>{patterns.push(args[0]);return cutPattern(...args)},
    (...args)=>{paints.push(JSON.stringify(args));return selectPalette(...args)})
  for(const {avatar,person,look} of w.entries) {
    const colors=new Set()
    for(let f=0;f<4;f++) for(let g=0;g<4;g++) {
      const next=setPart(setPart(look,'finish',f),'glow',g)
      const model=w.dress(person,next)
      assert.equal(model.mesh,avatar.mesh)
      assert.equal(model.palette,w.dress(person,next).palette)
      colors.add(hash(vertexColors(model)))
    }
    assert.equal(colors.size,16)
  }
  assert.deepEqual(patterns,['human','chief'])
  assert.equal(paints.length,16)
  assert.equal(new Set(paints).size,16)
  assert.equal(w.counts().builds,4)
  assert.equal(w.counts().palettes,16)
})

test('only explicitly addressed demo events change a performance',()=>{
  const d=createDirector()
  assert.deepEqual(d.frame(12345),{event:null,progress:0,running:false})
  const handoff={kind:'handoff',from:'spark',to:'buoy'}
  assert.ok(d.inject(handoff,100))
  handoff.to='cinder'
  const before=d.frame(650)
  assert.equal(before.event.to,'buoy')
  assert.equal(before.progress,.25)
  assert.ok(Object.isFrozen(before.event))
  for(const invalid of [null,'acknowledge',{},[],{kind:'hold'},{kind:'accept',from:'cinder'},
    {kind:'acknowledge',from:'other'},{kind:'clear',from:'cinder'},{kind:'hold',from:'buoy',to:'spark'},
    {kind:'handoff',from:'cinder'},handoff,{kind:'handoff',from:'buoy',to:'buoy'},
    {kind:'hold',from:'cinder',permissions:['act']},{kind:'hold',from:'cinder',url:'x'},
    {kind:'hold',from:'cinder',[Symbol('extra')]:true},Object.create({kind:'clear'}),
    {kind:'hold',get from(){assert.fail('getter invoked')}}]) {
    assert.equal(readEvent(invalid),null)
    assert.equal(d.inject(invalid,400),false)
    assert.deepEqual(d.frame(650),before)
  }
  assert.equal(d.inject({kind:'clear'},NaN),false)
  for(const p of roster) for(const [kind,ms] of Object.entries(cueLengths)) {
    const event=example(p,kind)
    assert.ok(d.inject(event,1000))
    assert.deepEqual(d.frame(1000),{event,progress:0,running:true})
    assert.equal(d.frame(1000+ms/2).progress,.5)
    assert.deepEqual(d.frame(1000+ms),{event,progress:1,running:false})
    assert.deepEqual(d.frame(1000,true),d.frame(1000+ms))
    assert.deepEqual(d.frame(99999),d.frame(1000+ms))
  }
  assert.ok(d.inject({kind:'clear'},1200))
  assert.equal(d.frame(1200).event,null)
})

test('both pair cues settle on distinct poses and only move the selected pair',()=>{
  const w=createWardrobe(), layout=stageLayout(920,530), d=createDirector()
  const sample=now=>{
    poseCrew(w.entries,d.frame(now),layout)
    return w.entries.map(e=>hash(e.skin))
  }
  const rest=sample(0)
  for(const p of roster) {
    const results=[]
    for(const kind of ['acknowledge','hold']) {
      d.inject(example(p,kind),0)
      assert.deepEqual(sample(0),rest)
      const active=sample(cueLengths[kind]/2), end=sample(cueLengths[kind])
      assert.deepEqual(sample(9999),end)
      for(const [i,item] of roster.entries()) {
        assert.equal(active[i]===rest[i],p.team!==item.team)
        assert.equal(end[i]===rest[i],p.team!==item.team)
      }
      results.push(end)
      d.inject({kind:'clear'},10000)
      assert.deepEqual(sample(10000),rest)
    }
    assert.notDeepEqual(...results)
  }
})

test('both handoff directions track the correct hands on desktop and stacked phone layouts',()=>{
  const w=createWardrobe(), d=createDirector()
  const initial=w.counts(), refs=w.entries.map(e=>[e.avatar,e.skin])
  for(const layout of [stageLayout(950,590),stageLayout(301,404)]) for(const caller of roster) {
    const [from,to]=caller.team===0?[w.entries[1],w.entries[2]]:[w.entries[2],w.entries[1]]
    d.inject(example(caller,'handoff'),0)
    for(let step=0;step<=200;step++) {
      const frame=d.frame(step*11)
      poseCrew(w.entries,frame,layout)
      for(const [i,e] of w.entries.entries()) {
        assert.ok(e.skin.every(Number.isFinite))
        assert.equal(e.avatar,refs[i][0])
        assert.equal(e.skin,refs[i][1])
        for(const name of ['leftFoot','rightFoot']) {
          const y=worldJoint(e,name,layout)[1]
          const dy=layout.stacked && i<2 ? layout.row/(layout.scale*Math.cos(layout.pitch)) : 0
          near(y-dy,e.person.role==='human'?.125:.12)
        }
      }
      if(![56,100,144,200].includes(step)) continue
      const palm=e=>{
        const left=(e.person.team===0)!==layout.stacked
        return worldJoint(e,left?'leftHand':'rightHand',layout,[0,-.055,0])
      }
      const a=palm(from), b=palm(to), actual=worldJoint(from,'folio',layout)
      const mid=step===100, extra=[0,.135+(mid?.304:0),.108+(mid?.13:0)]
      actual.forEach((v,i)=>{
        const middle=layout.stacked && i===0?.52*layout.width/layout.scale:(a[i]+b[i])/2
        near(v,(mid?middle:step===56?a[i]:b[i])+extra[i])
      })
    }
  }
  assert.deepEqual(w.counts(),initial)
})

test('the exact standalone entry has a hash-pinned offline policy and no external dependencies',async()=>{
  const html=await buildWorkshop()
  assert.equal(html,await buildWorkshop())
  assert.ok(html.includes((await readFile(new URL('../LICENSE',import.meta.url),'utf8')).trim()))
  for(const kind of ['script','style']) {
    const body=html.split('<'+kind+'>')[1].split('</'+kind+'>')[0]
    assert.ok(html.includes(kind+"-src 'sha256-"+hash(body)+"'"))
  }
  assert.match(html,/connect-src 'none'/)
  assert.doesNotMatch(html,/unsafe-inline|\b(?:src|href|style)\s*=\s*["']|https?:\/\//i)
  assert.doesNotMatch(html,/\b(?:fetch|WebSocket|EventSource|XMLHttpRequest|localStorage|sessionStorage|indexedDB|postMessage|setInterval|setTimeout)\b|Math\.random/)
  const budget=await measureWorkshop()
  assert.ok(budget.htmlBytes<96*1024)
  assert.ok(budget.htmlGzip9Bytes<36*1024)
  assert.equal(budget.start.triangles,11704)
  assert.equal(budget.peak.triangles,12944)
  assert.ok(budget.peak.vertexAndIndexBytes<=400000)
  assert.equal(budget.skinBytes,4864)
})
