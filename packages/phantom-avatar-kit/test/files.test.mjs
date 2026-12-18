// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {buildPreview} from '../tools/build-preview.mjs';
import {roles,actions,periods,createAvatar,samplePose} from '../avatars.mjs';
import {makeGLB} from '../tools/glb.mjs';

const source = path => readFile(new URL('../'+path,import.meta.url));
const near = (a,b,tol=1e-6) => assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
function parse(buffer) {
  assert.equal(buffer.toString('ascii',0,4),'glTF');
  assert.equal(buffer.readUInt32LE(4),2);
  assert.equal(buffer.readUInt32LE(8),buffer.length);
  const jsonLength=buffer.readUInt32LE(12);
  assert.equal(buffer.toString('ascii',16,20),'JSON');
  const model=JSON.parse(buffer.toString('utf8',20,20+jsonLength));
  const base=28+jsonLength;
  assert.equal(buffer.toString('ascii',base-4,base),'BIN\0');
  assert.equal(buffer.readUInt32LE(base-8),buffer.length-base);
  assert.deepEqual(model.buffers,[{byteLength:buffer.length-base}]);
  const values=model.accessors.map(a=>{
    const v=model.bufferViews[a.bufferView];
    assert.equal(v.buffer,0);
    assert.equal(v.byteOffset%4,0);
    assert.ok(v.byteOffset+v.byteLength<=buffer.length-base);
    const Type=({5126:Float32Array,5123:Uint16Array,5121:Uint8Array})[a.componentType];
    const width=({SCALAR:1,VEC3:3,VEC4:4,MAT4:16})[a.type];
    assert.equal(v.byteLength,a.count*width*Type.BYTES_PER_ELEMENT);
    const arr=new Type(buffer.buffer,buffer.byteOffset+base+v.byteOffset,a.count*width);
    assert.ok(arr.every(Number.isFinite));
    if(a.min) arr.forEach((v,i)=>assert.ok(v>=a.min[i%width]&&v<=a.max[i%width]));
    return arr;
  });
  return {model,values};
}

for(const role of roles) test(role+' GLB is self-contained, reproducible and matches the procedural rig',async()=>{
  const stored=await source('models/'+role+'-foundry.glb');
  const avatar=createAvatar({role}), {mesh,rig}=avatar;
  assert.deepEqual(stored,makeGLB(avatar));
  assert.ok(stored.length<=165*1024);
  const {model:m,values:v}=parse(stored);
  assert.equal(m.images,undefined);
  assert.equal(m.textures,undefined);
  assert.equal(m.extensionsRequired,undefined);
  assert.equal(m.skins.length,1);
  assert.equal(m.materials.length,1);
  assert.equal(m.meshes.length,1);
  assert.equal(m.meshes[0].primitives.length,1);
  const primitive=m.meshes[0].primitives[0], attr=primitive.attributes;
  assert.deepEqual(v[attr.POSITION],mesh.positions);
  assert.deepEqual(v[attr.NORMAL],mesh.normals);
  assert.deepEqual(v[primitive.indices],mesh.indices);
  assert.ok(m.accessors[attr.WEIGHTS_0].normalized && m.accessors[attr.COLOR_0].normalized);
  for(let i=0;i<mesh.joints.length;i++) {
    assert.equal(v[attr.JOINTS_0][i*4],mesh.joints[i]);
    assert.deepEqual([...v[attr.WEIGHTS_0].slice(i*4,i*4+4)],[255,0,0,0]);
    assert.equal(v[attr.COLOR_0][i*4+3],65535);
  }
  const skin=m.skins[0], inverse=v[skin.inverseBindMatrices];
  assert.equal(skin.joints.length,rig.joints.length);
  assert.equal(m.nodes[0].skin,0);
  for(let i=0;i<rig.joints.length;i++) {
    const j=rig.joints[i], id=skin.joints[i];
    assert.equal(m.nodes[id].name,j.name);
    if(j.parent>=0) assert.ok(m.nodes[skin.joints[j.parent]].children.includes(id));
    j.origin.forEach((value,k)=>near(inverse[16*i+12+k],-value));
  }
  assert.deepEqual(m.animations.map(a=>a.name),actions);
  for(const {name,samplers,channels} of m.animations) {
    const times=new Set();
    for(const channel of channels) {
      const sampler=samplers[channel.sampler];
      assert.equal(sampler.interpolation,'LINEAR');
      const input=v[sampler.input];
      assert.equal(input[0],0);
      near(input.at(-1),periods[name]);
      assert.ok(input.every((t,i)=>i===0||t>input[i-1]));
      assert.equal(m.accessors[sampler.output].count,input.length);
      input.forEach(t=>times.add(t));
    }
    assert.ok(times.size>=33);
    const cue={action:name,target:{known:true,visible:true,current:true,
      bearing:name==='point'?1.02:.31,elevation:name==='point'?.075:0}};
    for(const t of times) {
      const sourcePose=samplePose(rig,cue,t).poses;
      for(let i=0;i<rig.joints.length;i++) {
        const node=m.nodes[skin.joints[i]];
        for(const [path,key] of [['translation','t'],['rotation','q'],['scale','s']]) {
          const channel=channels.find(c=>c.target.node===i+1&&c.target.path===path);
          let actual=node[path]||[1,1,1];
          if(channel) {
            const {input,output}=samplers[channel.sampler];
            const count=path==='rotation'?4:3;
            const frame=v[input].length===2 ? 0 : v[input].indexOf(t);
            assert.ok(frame>=0);
            actual=v[output].subarray(frame*count,(frame+1)*count);
          }
          assert.equal(actual.length,sourcePose[i][key].length);
          actual.forEach((value,k)=>near(value,sourcePose[i][key][k],.00002));
        }
      }
    }
  }
});

test('offline preview embeds the MIT license and exact local modules without resource URLs',async()=>{
  const html=await buildPreview();
  assert.doesNotMatch(html, /unsafe-inline|\bstyle\s*=/);
  for (const kind of ['style', 'script']) {
    const content = html.match(new RegExp('<'+kind+'>([\\s\\S]*?)</'+kind+'>'))?.[1];
    assert.ok(content);
    const digest = createHash('sha256').update(content).digest('base64');
    assert.ok(html.includes(kind+"-src 'sha256-"+digest+"'"));
  }
  assert.ok(Buffer.byteLength(html)<56*1024);
  assert.ok(html.includes((await source('LICENSE')).toString().trim()));
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/\b(?:src|href)\s*=|https?:\/\/|\b(?:fetch|WebSocket|EventSource|XMLHttpRequest)\s*\(/i);
  for(const path of ['rig.mjs','geometry.mjs','skin.mjs','avatars.mjs','studio/view.mjs','studio/controls.mjs']) {
    const script=(await source(path)).toString().replace(/^(?:import |export \{).*$/gm,'').replace(/^export /gm,'');
    assert.ok(html.includes(script),path+' differs from bundled source');
  }
});
