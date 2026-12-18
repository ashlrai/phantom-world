// SPDX-License-Identifier: MIT
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {roles,actions,presets,createAvatar} from '../avatars.mjs';
const read = path => readFile(new URL('../'+path,import.meta.url));
const sources=['avatars.mjs','geometry.mjs','rig.mjs','skin.mjs','bind.mjs'];
const js=Buffer.concat(await Promise.all(sources.map(read)));
const assets=await Promise.all(roles.map(async role=>{
  const {mesh,rig}=createAvatar({role});
  const arrays=Object.values(mesh).filter(v=>ArrayBuffer.isView(v));
  return {
    role, vertices:mesh.joints.length, triangles:mesh.indices.length/3,
    joints:rig.joints.length, textureFiles:0, materialSlotsUsed:new Set(mesh.slots).size,
    typedArrayBytes:arrays.reduce((s,a)=>s+a.byteLength,0),
    glbBytes:(await read('models/'+role+'-foundry.glb')).length,
  };
}));
console.log(JSON.stringify({
  assets,presets,actions,
  pair:{triangles:assets.reduce((s,a)=>s+a.triangles,0),
    typedArrayBytes:assets.reduce((s,a)=>s+a.typedArrayBytes,0), webglDrawCalls:assets.length},
  sourceFiles:sources,rawSourceBytes:js.length,concatenatedGzip9Bytes:gzipSync(js,{level:9}).length,
  standalonePreviewBytes:(await read('preview.html')).length,
},null,2));
