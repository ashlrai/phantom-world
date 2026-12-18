// SPDX-License-Identifier: MIT
// Binary glTF 2.0 with one rigidly weighted mesh, one material and named clips.
// All resources are embedded. No extensions, codecs, SDK or network required.
import {Buffer} from 'node:buffer';
import {actions, periods, samplePose, vertexColors} from '../avatars.mjs';

const component = new Map([[Float32Array,5126], [Uint16Array,5123], [Uint8Array,5121]]);
const widths = {SCALAR:1,VEC3:3,VEC4:4,MAT4:16};
const vertexBuffer=34962, indexBuffer=34963;
const pad = size => (4-size%4)%4;
const word = n => { const b=Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const linear = byte => {
  const x=byte/255;
  return Math.round(65535*(x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4));
};

function clip(rig,action) {
  const cue={action, target:{known:true,current:true,visible:true,
    bearing:action==='point'?1.02:.31,elevation:action==='point'?.075:0}};
  const length=periods[action];
  const intervals=action==='follow'?32:36;
  const times=Array.from({length:intervals+1},(_,i)=>length*i/intervals);
  if(action!=='follow') {
    for(const i of [-1,0,1]) times.push(length*(4.7+i/7.6)/(2*Math.PI));
    times.sort((a,b)=>a-b);
  }
  const samples=times.map(t=>samplePose(rig,cue,t).poses);
  return {name:action,times,samples};
}

export function makeGLB(avatar) {
  if (new Uint8Array(new Uint16Array([1]).buffer)[0]!==1) throw Error('Little-endian host required');
  const {mesh,rig}=avatar, n=mesh.joints.length;
  const name=rig.role==='human'?'Designer':'Crew chief';
  const scene={
    asset:{version:'2.0',generator:'Phantom World / Signal crew',copyright:'2026 AshlrAI, MIT'},
    scene:0, scenes:[{name,nodes:[0,1]}], nodes:[{mesh:0,skin:0,name}],
    buffers:[{byteLength:0}],bufferViews:[],accessors:[],
    materials:[{name:'Workshop enamel',pbrMetallicRoughness:{roughnessFactor:.69,metallicFactor:0}}],
    meshes:[],skins:[],animations:[],
  };
  const chunks=[], cache=new Map();
  function accessor(array,type,{target,normalized=false,bounds=false}={}) {
    const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
    const key=target?null:type+'|'+data.toString('base64');
    if(key && cache.has(key)) return cache.get(key);
    const view={buffer:0,byteOffset:scene.buffers[0].byteLength,byteLength:data.byteLength};
    if(target) view.target=target;
    const width=widths[type];
    const a={bufferView:scene.bufferViews.length,componentType:component.get(array.constructor),
      type,count:array.length/width};
    if(normalized) a.normalized=true;
    if(bounds) {
      a.min=Array(width).fill(Infinity);
      a.max=Array(width).fill(-Infinity);
      array.forEach((v,i)=>{a.min[i%width]=Math.min(a.min[i%width],v); a.max[i%width]=Math.max(a.max[i%width],v)});
    }
    scene.bufferViews.push(view);
    scene.buffers[0].byteLength+=data.byteLength+pad(data.byteLength);
    chunks.push(data,Buffer.alloc(pad(data.byteLength)));
    const id=scene.accessors.push(a)-1;
    if(key) cache.set(key,id);
    return id;
  }

  const rgb=vertexColors(avatar), rgba=new Uint16Array(n*4);
  const indices=new Uint8Array(n*4), weights=new Uint8Array(n*4);
  for(let i=0;i<n;i++) {
    for(let j=0;j<3;j++) rgba[4*i+j]=linear(rgb[3*i+j]);
    rgba[4*i+3]=65535;
    indices[4*i]=mesh.joints[i];
    weights[4*i]=255;
  }
  const attrs={target:vertexBuffer}, normalized={target:vertexBuffer,normalized:true};
  const attributes={
    POSITION:accessor(mesh.positions,'VEC3',{...attrs,bounds:true}),
    NORMAL:accessor(mesh.normals,'VEC3',attrs),
    COLOR_0:accessor(rgba,'VEC4',normalized),
    JOINTS_0:accessor(indices,'VEC4',attrs),
    WEIGHTS_0:accessor(weights,'VEC4',normalized),
  };
  scene.meshes.push({name,primitives:[{attributes,indices:accessor(mesh.indices,'SCALAR',{target:indexBuffer}),material:0}]});
  const rest=samplePose(rig,{},0,{reducedMotion:true}).poses;
  const inverseBind=[];
  rig.joints.forEach(({name,parent,origin:[x,y,z]},i)=>{
    const node={name,translation:rest[i].t,rotation:rest[i].q};
    scene.nodes.push(node);
    if(parent>=0) (scene.nodes[parent+1].children??=[]).push(i+1);
    inverseBind.push(1,0,0,0, 0,1,0,0, 0,0,1,0, -x,-y,-z,1);
  });
  scene.skins.push({name,skeleton:1,joints:rig.joints.map((_,i)=>i+1),
    inverseBindMatrices:accessor(new Float32Array(inverseBind),'MAT4')});

  const clips = actions.map(a=>clip(rig,a));
  const paths={t:'translation',q:'rotation',s:'scale'};
  // Include all channels used anywhere, even if constant in this clip. Switching
  // directly away from inspect then reliably stows the book in basic players.
  const channels=[];
  for(let j=0;j<rig.joints.length;j++) for(const k of Object.keys(paths)) {
    if(clips.some(c=>c.samples.some(p=>p[j][k].some((v,i)=>Math.abs(v-rest[j][k][i])>1e-7))))
      channels.push([j,k]);
  }
  for(const {name,times,samples} of clips) {
    const anim={name,channels:[],samplers:[]};
    for(const [j,k] of channels) {
      const data=samples.map(p=>p[j][k]);
      const fixed=data.every(a=>a.every((v,i)=>Math.abs(v-data[0][i])<1e-7));
      const input=accessor(new Float32Array(fixed?[0,times.at(-1)]:times),'SCALAR',{bounds:true});
      const output=accessor(new Float32Array((fixed?[data[0],data[0]]:data).flat()),k==='q'?'VEC4':'VEC3');
      anim.channels.push({sampler:anim.samplers.length,target:{node:j+1,path:paths[k]}});
      anim.samplers.push({input,output,interpolation:'LINEAR'});
    }
    scene.animations.push(anim);
  }
  const json=Buffer.from(JSON.stringify(scene));
  const meta=Buffer.concat([json,Buffer.alloc(pad(json.length),32)]);
  const binary=Buffer.concat(chunks);
  return Buffer.concat([Buffer.from('glTF'),word(2),word(28+meta.length+binary.length),
    word(meta.length),Buffer.from('JSON'),meta,word(binary.length),Buffer.from('BIN\0'),binary]);
}
