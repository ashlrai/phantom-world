// SPDX-License-Identifier: MIT
// Compose Y-up rig transforms directly into a column-major skinning palette.
// Positions are in the bind pose. No inverse bind matrix is needed by the caller.
export function skinMatrices(rig, pose, out = new Float32Array(rig.joints.length*16)) {
  for (let i=0; i<rig.joints.length; i++) {
    const {t, q:[x,y,z,w], s} = pose.poses[i];
    const n = i*16, p = rig.joints[i].parent*16;
    out[n]   = (1 - 2*(y*y+z*z))*s[0];
    out[n+1] = 2*(x*y+w*z)*s[0];
    out[n+2] = 2*(x*z-w*y)*s[0];
    out[n+4] = 2*(x*y-w*z)*s[1];
    out[n+5] = (1 - 2*(x*x+z*z))*s[1];
    out[n+6] = 2*(y*z+w*x)*s[1];
    out[n+8] = 2*(x*z+w*y)*s[2];
    out[n+9] = 2*(y*z-w*x)*s[2];
    out[n+10]= (1 - 2*(x*x+y*y))*s[2];
    out[n+12]=t[0]; out[n+13]=t[1]; out[n+14]=t[2];
    out[n+3]=out[n+7]=out[n+11]=0; out[n+15]=1;
    if (p < 0) continue;
    for (let j=n;j<n+16;j+=4) {
      const a=out[j], b=out[j+1], c=out[j+2], d=out[j+3];
      out[j]   = out[p]*a   + out[p+4]*b + out[p+8]*c  + out[p+12]*d;
      out[j+1] = out[p+1]*a + out[p+5]*b + out[p+9]*c  + out[p+13]*d;
      out[j+2] = out[p+2]*a + out[p+6]*b + out[p+10]*c + out[p+14]*d;
    }
  }
  for (let i=0;i<rig.joints.length;i++) {
    const [x,y,z]=rig.joints[i].origin;
    const n=i*16;
    for(let j=n;j<n+3;j++) out[j+12]-=out[j]*x+out[j+4]*y+out[j+8]*z;
  }
  return out;
}

export function vertexColors(avatar) {
  const colors = avatar.mesh.keys.map(k => parseInt(avatar.palette[k].slice(1),16));
  const bytes = new Uint8Array(avatar.mesh.slots.length * 3);
  avatar.mesh.slots.forEach((slot,i) => {
    const rgb = colors[slot];
    bytes[i*3]=rgb>>16;
    bytes[i*3+1]=rgb>>8;
    bytes[i*3+2]=rgb;
  });
  return bytes;
}
