// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {
  roles,actions,presets,createAvatar,createRig,selectPalette,vertexColors,
  skinMatrices,samplePose,resolveAction,periods,stride,
} from '../avatars.mjs';
import {bindAvatar} from '../bind.mjs';

const cue = (action, extra={}) => ({action,
  target:{visible:true,known:true,current:true,bearing:.77,elevation:.07,...extra}});
const examples = roles.map(role=>createAvatar({role}));
const near = (a,b,tol=1e-6) => assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
function world(m,base,p) {
  return [0,1,2].map(j=>m[base+j]*p[0]+m[base+4+j]*p[1]+m[base+8+j]*p[2]+m[base+12+j]);
}
function checkTopology(mesh) {
  const {positions:p,normals:n,joints,slots,indices:idx}=mesh;
  assert.equal(p.length,n.length);
  assert.equal(joints.length*3,p.length);
  assert.equal(slots.length,joints.length);
  assert.equal(idx.length%3,0);
  assert.ok(p.every(Number.isFinite));
  assert.ok(n.every(Number.isFinite));
  assert.ok(idx.every(k=>k<joints.length));
  assert.ok(slots.every(k=>k<mesh.keys.length));
  for(let i=0;i<n.length;i+=3) near(Math.hypot(...n.subarray(i,i+3)),1);
  for(let i=0;i<idx.length;i+=3) {
    const [a,b,c]=Array.from(idx.subarray(i,i+3),v=>v*3);
    const x=p[b]-p[a], y=p[b+1]-p[a+1], z=p[b+2]-p[a+2];
    const d=p[c]-p[a], e=p[c+1]-p[a+1], f=p[c+2]-p[a+2];
    const nx=y*f-z*e,ny=z*d-x*f,nz=x*e-y*d;
    assert.ok(Math.hypot(nx,ny,nz)>1e-8,'non-degenerate triangles');
    for(const j of [a,b,c]) {
      assert.ok(nx*n[j]+ny*n[j+1]+nz*n[j+2]>0,'normal agrees with winding');
      assert.equal(joints[j/3],joints[a/3]);
      assert.equal(slots[j/3],slots[a/3]);
    }
  }
}

test('only explicit, known, visible, current targets in the front hemisphere can gesture',()=>{
  for(const action of actions) assert.equal(resolveAction(cue(action)),action);
  for(const c of [undefined,null,{},false,{action:'point'},cue('running'),cue('passed'),
    ...['visible','current','known'].flatMap(k=>[false,undefined,0,'true',null].map(v=>cue('inspect',{[k]:v}))),
    ...[undefined,NaN,Infinity,Math.PI,-Math.PI,'0',null].map(bearing=>cue('point',{bearing})),
    ...[NaN,Infinity,Math.PI,'0',null].map(elevation=>cue('follow',{elevation}))]) {
    assert.equal(resolveAction(c),'idle');
    for(const {rig} of examples) assert.deepEqual(samplePose(rig,c,1),samplePose(rig,{},1));
  }
  for(const bearing of [-Math.PI/2,0,Math.PI/2]) assert.equal(resolveAction(cue('point',{bearing})),'point');
  const hidden={visible:false,get bearing(){throw Error('read hidden bearing')}};
  assert.equal(resolveAction({action:'point',target:hidden}),'idle');
  assert.equal(resolveAction({status:'verified',worker:'active',target:cue('follow').target}),'idle');
});

test('palette overrides and presets are local and preserve the geometry',()=>{
  assert.equal(presets.length,3);
  for(const {rig,mesh} of examples) {
    const colors=new Set();
    for(const preset of presets) {
      const model=createAvatar({role:rig.role,preset});
      assert.deepEqual(model.mesh,mesh);
      colors.add(Buffer.from(vertexColors(model)).toString('base64'));
    }
    assert.equal(colors.size,3);
  }
  assert.equal(selectPalette('foundry',{coat:'#abcDEF'}).coat,'#abcDEF');
  assert.notEqual(selectPalette().coat,'#abcDEF');
  for(const c of [{coat:'#abc'},{coat:'bad'},{other:'#112233'}]) assert.throws(()=>selectPalette('quay',c));
  assert.throws(()=>createAvatar({role:'worker'}));
  assert.throws(()=>createAvatar({preset:'other'}));
});

for(const {mesh,rig} of examples) {
  const role=rig.role;
  test(role+' has an indexed, textureless rigid mesh inside its budget',()=>{
    assert.equal(rig.joints.length,19);
    assert.equal(new Set(rig.joints.map(j=>j.name)).size,19);
    for(const [i,joint] of rig.joints.entries()) assert.ok(joint.parent<i&&joint.parent>=(i===0?-1:0));
    assert.ok(mesh.joints.length<=2800);
    assert.ok(mesh.indices.length/3<=(role==='human'?3600:3300));
    assert.ok(mesh.joints.every(n=>n<rig.joints.length));
    assert.equal(new Set(mesh.joints).size,19);
    checkTopology(mesh);
    const bind={poses:rig.joints.map(j=>({t:j.offset,q:[0,0,0,1],s:[1,1,1]}))};
    const m=skinMatrices(rig,bind);
    m.forEach((v,i)=>near(v,(i%16)%5===0?1:0));
  });

  test(role+' poses repeat, rewind and hold all four gestures in reduced motion',()=>{
    const still=new Set();
    for(const a of actions) {
      const c=cue(a), options={reducedMotion:true};
      const rest=samplePose(rig,c,0,options);
      still.add(JSON.stringify(rest.poses));
      assert.deepEqual(rest,samplePose(rig,c,157.83,{...options,distance:100}));
      assert.deepEqual(samplePose(rig,c,0),samplePose(rig,c,periods[a]));
      const before=skinMatrices(rig,samplePose(rig,c,-periods[a]*.25));
      const after=skinMatrices(rig,samplePose(rig,c,periods[a]*.75));
      before.forEach((v,i)=>near(v,after[i]));
      assert.notDeepEqual(samplePose(rig,c,.03).poses,samplePose(rig,c,.27).poses);
      assert.ok(skinMatrices(rig,samplePose(rig,c,Infinity)).every(Number.isFinite));
    }
    assert.equal(still.size,4);
    assert.deepEqual(samplePose(rig,cue('follow'),.5,{distance:.31}),samplePose(rig,cue('follow'),100,{distance:.31}));
  });

  test(role+' planted feet stay level and the stance foot cancels host travel',()=>{
    const index=rig.joints.findIndex(j=>j.name==='leftFoot');
    const foot=rig.joints[index].origin;
    let reference;
    const out=new Float32Array(rig.joints.length*16);
    for(const a of actions) for(let i=0;i<=100;i++) {
      const distance=stride(rig)*i/100;
      const sample=samplePose(rig,cue(a),periods[a]*i/100,{distance});
      const m=skinMatrices(rig,sample,out);
      assert.equal(m,out);
      assert.ok(m.every(Number.isFinite));
      let base=Infinity;
      for(let j=0;j<mesh.joints.length;j++) {
        const k=mesh.joints[j]*16, p=mesh.positions;
        const y=m[k+1]*p[j*3]+m[k+5]*p[j*3+1]+m[k+9]*p[j*3+2]+m[k+13];
        base=Math.min(base,y);
      }
      near(base,0);
      if(a==='follow' && i<=50) {
        const planted=world(m,index*16,foot);
        const z=planted[2]+distance;
        if(i===0) reference=z;
        near(z,reference);
        near(planted[1],foot[1]);
      }
    }
  });

  test(role+' points with the corresponding hand within 3.5 degrees',()=>{
    for(const bearing of [-1.52,-1,-.55,0,.25,.6,1.48]) for(const elevation of [-.65,0,.65]) {
      const desired=[Math.sin(bearing)*Math.cos(elevation),Math.sin(elevation),Math.cos(bearing)*Math.cos(elevation)];
      for(let i=0;i<24;i++) {
        const sample=samplePose(rig,cue('point',{bearing,elevation}),periods.point*i/24);
        const m=skinMatrices(rig,sample);
        const j=16*rig.joints.findIndex(j=>j.name===(bearing<0?'right':'left')+'Index');
        const dot=desired.reduce((sum,v,k)=>sum-m[j+4+k]*v,0);
        assert.ok(dot>Math.cos(3.5*Math.PI/180));
      }
    }
  });

  test(role+' node binding resolves once, drives the book, and clears stale gestures',()=>{
    const nodes=new Map();
    let calls=0;
    const binding=bindAvatar(role,name=>{
      calls++;
      const node={};
      for(const key of ['position','quaternion','scale']) node[key]={set(...v){this.value=v}};
      nodes.set(name,node);
      return node;
    });
    assert.equal(binding(cue('inspect'),1),'inspect');
    assert.ok(nodes.get('folio').position.value[2]>0);
    assert.equal(binding(cue('point',{current:false}),2),'idle');
    assert.ok(nodes.get('folio').position.value[2]<0);
    assert.equal(calls,createRig(role).joints.length);
    assert.throws(()=>bindAvatar(role,()=>undefined));
    assert.throws(()=>bindAvatar(role,()=>nodes.get('head')));
  });
}

test('core modules have no runtime feeds and fit the 26 KiB raw / 10 KiB gzip budget',async()=>{
  const pathList=['avatars.mjs','geometry.mjs','rig.mjs','skin.mjs','bind.mjs'];
  const code=Buffer.concat(await Promise.all(pathList.map(p=>readFile(new URL('../'+p,import.meta.url)))));
  assert.doesNotMatch(code.toString(),/\b(fetch|XMLHttpRequest|WebSocket|EventSource|document|window|localStorage|Date|performance)\b/);
  assert.ok(code.length<=26*1024);
  assert.ok(gzipSync(code,{level:9}).length<=10*1024);
});
