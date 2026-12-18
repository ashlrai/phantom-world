// SPDX-License-Identifier: MIT
// Optional bridge for hosts with position/quaternion/scale setters. Pass a
// character-local lookup. Do not let an animation mixer write the same joints.
import {createRig,samplePose} from './rig.mjs';

export function bindAvatar(role, find) {
  const rig=createRig(role);
  const nodes=rig.joints.map(({name})=>{
    const node=find(name);
    if(!node || !['position','quaternion','scale'].every(k=>typeof node[k]?.set==='function'))
      throw new TypeError('Missing transform setters for '+name);
    return node;
  });
  if(new Set(nodes).size!==nodes.length) throw new TypeError('Each joint needs its own node');
  return (cue, seconds, options)=>{
    const {action,poses}=samplePose(rig,cue,seconds,options);
    for(let i=0;i<nodes.length;i++) {
      const node=nodes[i], {t,q,s}=poses[i];
      node.position.set(...t);
      node.quaternion.set(...q);
      node.scale.set(...s);
    }
    return action;
  };
}
