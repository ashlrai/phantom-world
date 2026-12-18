// SPDX-License-Identifier: MIT
// Exact release check. Optional argument is the root of the first export.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createAvatar} from '../avatars.mjs';
import {makeGLB} from './glb.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const snapshots={
  human:'f51ceb954f58bfc28c4c6f76bbbc835d0954cefe1fcaabcfc3454fc7fce92240',
  chief:'5bf7e4a7dd981194a0c5e1cbb9950b4a9a73cd30abb0c9fba54f4231b0aeaa28',
};
const previousRoot=process.argv[2];
console.log(process.version,process.platform,process.arch);
for(const [role,expected] of Object.entries(snapshots)) {
  const file='models/'+role+'-foundry.glb';
  const stored=await readFile(new URL('../'+file,import.meta.url));
  const generated=makeGLB(createAvatar({role}));
  assert.equal(hash(stored),expected,role+' package digest');
  if(!stored.equals(generated)) {
    const first=stored.findIndex((x,i)=>x!==generated[i]);
    throw Error(role+' differs at byte '+(first<0?stored.length:first)+', generated SHA-256 '+hash(generated));
  }
  const jsonEnd=20+stored.readUInt32LE(12);
  const doc=JSON.parse(stored.subarray(20,jsonEnd));
  const a=doc.accessors[doc.meshes[0].primitives[0].attributes.NORMAL];
  const view=doc.bufferViews[a.bufferView];
  assert.equal(a.componentType,5126);
  assert.equal(a.type,'VEC3');
  assert.equal(view.byteLength,a.count*12);
  const lo=jsonEnd+8+view.byteOffset, hi=lo+view.byteLength;
  for(let j=lo;j<hi;j+=4) {
    const x=stored.readFloatLE(j);
    assert.ok(Number.isFinite(x) && (Object.is(x,0) || Math.abs(x)>=1e-12));
  }
  console.log(role,stored.length,'bytes, generated and stored match',expected);
  if(!previousRoot) continue;
  const old=await readFile(resolve(previousRoot,file));
  // The binary layout, metadata, other buffers and nonzero axes must be identical.
  assert.equal(old.length,stored.length);
  assert.ok(old.subarray(0,lo).equals(stored.subarray(0,lo)),role+' before normals');
  assert.ok(old.subarray(hi).equals(stored.subarray(hi)),role+' after normals');
  let tiny=0,negativeZero=0,maxDelta=0;
  for(let j=lo;j<hi;j+=4) {
    const x=old.readFloatLE(j), y=stored.readFloatLE(j);
    assert.ok(Object.is(y,Math.abs(x)<1e-12?0:x),role+' normal at byte '+j);
    if(Object.is(x,-0)) negativeZero++;
    else if(x!==y) { tiny++; maxDelta=Math.max(maxDelta,Math.abs(x-y)); }
  }
  console.log({unchangedOutsideNormals:stored.length-view.byteLength,tiny,negativeZero,maxDelta});
}
