// SPDX-License-Identifier: MIT
// Indexed, rigid geometry in model-space rest coordinates, ready for a bone palette.
import {quat} from './rig.mjs';

const bevel = [[-.5,.78],[-.39,1],[.39,1],[.5,.78]];
const oval = [[-.5,.4],[-.31,.87],[0,1],[.32,.85],[.5,.39]];
const tube = [[-.5,1],[.5,1]];
const cache = new Map();
const unit = (x,y,z) => { const r = Math.hypot(x,y,z) || 1; return [x/r, y/r, z/r]; };

function ring(count, exponent) {
  const key = count + '/' + exponent;
  if (cache.has(key)) return cache.get(key);
  const signed = t => Math.sign(t)*Math.abs(t)**exponent;
  const points = Array.from({length:count}, (_,i) => {
    const a = 2*Math.PI*(i+.5)/count;
    return [signed(Math.cos(a)), signed(Math.sin(a))];
  });
  const w = Math.max(...points.map(p => p[0])), d = Math.max(...points.map(p => p[1]));
  const loop = points.map(([x,z]) => [x/w, z/d]);
  cache.set(key, loop);
  return loop;
}

export function geometry(rig, palette) {
  const positions = [], normals = [], indices = [], joints = [], slots = [];
  const keys = Object.keys(palette);
  let joint;
  function attach(name) {
    joint = rig.joints.findIndex(j => j.name === name);
    if (joint < 0) throw new RangeError('Unknown joint '+name);
  }
  // Each horizontal section specifies [height, width, depth?, lateral shift?, forward shift?].
  function loft(color, center, size, sections, count=8, exponent=.58, rotation=[]) {
    const [w,h,d] = size, [a,b,c] = rig.joints[joint].origin;
    const [qx,qy,qz,qw] = quat(...rotation);
    const slot = keys.indexOf(color);
    if (slot < 0) throw new RangeError('Unknown finish '+color);
    const loop = ring(count, exponent);
    const layers = sections.map(([level, width, depth=width, dx=0, dz=0]) =>
      loop.map(([u,v]) => {
        const x = w*(u*width*.5+dx), y = h*level, z = d*(v*depth*.5+dz);
        const tx = 2*(qy*z-qz*y), ty = 2*(qz*x-qx*z), tz = 2*(qx*y-qy*x);
        return [a+center[0]+x+qw*tx+qy*tz-qz*ty,
          b+center[1]+y+qw*ty+qz*tx-qx*tz, c+center[2]+z+qw*tz+qx*ty-qy*tx];
      }));
    function vertex(p,n) {
      positions.push(...p);
      normals.push(...n);
      joints.push(joint);
      slots.push(slot);
      return joints.length-1;
    }
    const normal = (a,b,c) => {
      const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2];
      const i=c[0]-a[0], j=c[1]-a[1], k=c[2]-a[2];
      return unit(y*k-z*j, z*i-x*k, x*j-y*i);
    };
    function face(points) {
      const n = normal(...points.slice(0,3));
      const vs = points.map(p => vertex(p,n));
      for(let i=1;i<vs.length-1;i++) indices.push(vs[0],vs[i],vs[i+1]);
    }
    const last = layers.length-1;
    if (last === 1) {
      face(layers[0]);
      face([...layers[1]].reverse());
      for(let i=0;i<count;i++) {
        const j=(i+1)%count;
        face([layers[0][i],layers[1][i],layers[1][j],layers[0][j]]);
      }
      return;
    }
    const rows = layers.map((layer,l) => layer.map((p,i) => {
      const prev=layer[(i+count-1)%count], next=layer[(i+1)%count];
      if (l===0 || l===last) return vertex(p, l===0 ? normal(prev,p,next) : normal(next,p,prev));
      const up=layers[l+1][i], down=layers[l-1][i];
      const n1=normal(p,up,next), n2=normal(p,prev,up);
      const n3=normal(p,next,down), n4=normal(p,down,prev);
      return vertex(p,unit(...n1.map((n,k) => n+n2[k]+n3[k]+n4[k])));
    }));
    for(let i=1;i<count-1;i++) {
      indices.push(rows[0][0],rows[0][i],rows[0][i+1],rows[last][0],rows[last][i+1],rows[last][i]);
    }
    for(let l=0;l<last;l++) for(let i=0;i<count;i++) {
      const j=(i+1)%count, b=rows[l], t=rows[l+1];
      indices.push(b[i],t[i],t[j], b[i],t[j],b[j]);
    }
  }
  // A hollow eyewire with real openings and a continuous front rim.
  function rim(m,[x,y,z],r,width,depth,count=12) {
    const [a,b,c] = rig.joints[joint].origin;
    const first = joints.length;
    for(let i=0;i<count;i++) {
      const t=Math.PI*2*i/count, cos=Math.cos(t), sin=Math.sin(t);
      for(const [rad,dz,n] of [[r,1,1],[r-width,1,-1],[r-width,-1,-1],[r,-1,1]]) {
        positions.push(a+x+rad*cos,b+y+rad*sin,c+z+dz*depth*.5);
        normals.push(...unit(n*cos,n*sin,dz*1.6));
        joints.push(joint);
        slots.push(keys.indexOf(m));
      }
      const u=first+i*4, v=first+(i+1)%count*4;
      for(let j=0;j<4;j++) {
        const k=(j+1)%4;
        indices.push(u+j,v+j,v+k, u+j,v+k,u+k);
      }
    }
  }
  const block = (m,c,s,r) => loft(m,c,s,tube,4,1,r);
  const drum = (m,c,s,r,n=8) => loft(m,c,s,tube,n,1,r);
  const shell = (m,c,s,r,n=8,e=.48) => loft(m,c,s,bevel,n,e,r);
  const pod = (m,c,s,r,n=8,e=1) => loft(m,c,s,oval,n,e,r);
  function finish() {
    if(joints.length>65535) throw new RangeError('Vertex limit exceeded');
    // Different pow implementations leave noise on mathematically zero axes.
    // Canonicalize only those components (including -0) before packing float32.
    const packedNormals = Float32Array.from(normals, n => Math.abs(n) < 1e-12 ? 0 : n);
    return {positions:new Float32Array(positions), normals:packedNormals,
      indices:new Uint16Array(indices), joints:new Uint8Array(joints), slots:new Uint8Array(slots), keys};
  }
  return {attach, loft, rim, block, drum, shell, pod, finish};
}
