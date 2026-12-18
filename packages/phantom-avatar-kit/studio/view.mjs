// SPDX-License-Identifier: MIT
// Only the standalone viewer uses this renderer. The avatar kit owns no drawing loop.
import {vertexColors, skinMatrices, samplePose} from '../avatars.mjs';

function startStage(canvas) {
  const gl = canvas.getContext('webgl2', {antialias:true,alpha:true});
  const draw = gl ? gpuStage(gl) : cpuStage(canvas);
  return (entries, seconds, reducedMotion, pitch, scale, floor) => {
    const ratio = Math.min(window.devicePixelRatio || 1, gl ? 2 : 1.25, 1850/canvas.clientWidth);
    const width = Math.max(1,Math.round(canvas.clientWidth*ratio));
    const height = Math.max(1,Math.round(canvas.clientHeight*ratio));
    if(canvas.width!==width || canvas.height!==height) {
      canvas.width=width;
      canvas.height=height;
    }
    for(const e of entries) {
      const pose=samplePose(e.avatar.rig, e.cue, seconds, {reducedMotion});
      e.skin=skinMatrices(e.avatar.rig,pose,e.skin);
    }
    draw(entries,pitch,scale*ratio,floor*ratio,width,height);
  };
}

export function gpuStage(gl) {
  const program = gl.createProgram();
  function attach(type,source) {
    const s=gl.createShader(type);
    gl.shaderSource(s,source);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
    gl.deleteShader(s);
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 color;
    layout(location=3) in float joint;
    layout(location=4) in vec2 finish;
    uniform mat4 skin[19];
    uniform vec4 frame;
    uniform vec2 angles;
    out vec3 N;
    out vec3 base;
    out vec2 surface;
    out float height;
    void main() {
      mat4 m=skin[int(joint)];
      float a=cos(angles.x), b=sin(angles.x), c=cos(angles.y), d=sin(angles.y);
      mat3 yaw=mat3(a,0.,-b, 0.,1.,0., b,0.,a);
      vec3 pos=yaw*(m*vec4(point,1.)).xyz;
      N=yaw*transpose(inverse(mat3(m)))*normal;
      base=color;
      height=pos.y;
      surface=finish;
      gl_Position=vec4(pos.x*frame.x+frame.z,(pos.y*c-pos.z*d)*frame.y+frame.w,
        -.32*(pos.y*d+pos.z*c),1.);
    }`);
  attach(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec3 N;
    in vec3 base;
    in vec2 surface;
    in float height;
    out vec4 pixel;
    void main() {
      vec3 n=normalize(N);
      vec3 key=normalize(vec3(-.62,.78,.67));
      vec3 halfway=normalize(key+vec3(0.,.18,1.));
      float light=max(dot(key,n),0.);
      float edge=pow(max(0.,dot(n,normalize(vec3(.85,.55,-.52)))),3.);
      float gloss=pow(max(0.,dot(n,halfway)),mix(16.,57.,surface.x));
      vec3 ambient=mix(vec3(.52,.47,.45),vec3(.78,.83,.86),n.y*.5+.5);
      vec3 lit=base*(ambient+light*vec3(.415,.39,.35));
      lit+=edge*vec3(.35,.3,.22)+gloss*mix(.054,.28,surface.x);
      lit*=.82+.18*smoothstep(.0,.19,height);
      pixel=vec4(mix(lit,base,surface.y),1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  const uniform = key => gl.getUniformLocation(program,key);
  const skin=uniform('skin[0]'), frame=uniform('frame'), angles=uniform('angles');
  const models = new Map();
  function prepare(avatar) {
    const mesh = avatar.mesh;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffers=[];
    function upload(data,target=gl.ARRAY_BUFFER) {
      const b=gl.createBuffer();
      buffers.push(b);
      gl.bindBuffer(target,b);
      gl.bufferData(target,data,gl.STATIC_DRAW);
    }
    function attribute(loc,data,count,type=gl.FLOAT,normalized=false) {
      upload(data);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,count,type,normalized,0,0);
    }
    const finishes = new Uint8Array(mesh.slots.length*2);
    mesh.slots.forEach((s,i) => {
      const name=mesh.keys[s];
      finishes[i*2]=['ceramic','glass','metal','brass','signal'].includes(name) ? 205 : 0;
      finishes[i*2+1]=name==='light' ? 255 : 0;
    });
    attribute(0,mesh.positions,3);
    attribute(1,mesh.normals,3);
    attribute(2,vertexColors(avatar),3,gl.UNSIGNED_BYTE,true);
    attribute(3,mesh.joints,1,gl.UNSIGNED_BYTE);
    attribute(4,finishes,2,gl.UNSIGNED_BYTE,true);
    upload(mesh.indices,gl.ELEMENT_ARRAY_BUFFER);
    return {vao,buffers};
  }
  return (entries,pitch,scale,floor,width,height) => {
    gl.viewport(0,0,width,height);
    gl.clearColor(0,0,0,0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    for(const [a,{vao,buffers}] of models) {
      if(entries.some(e => e.avatar===a)) continue;
      gl.deleteVertexArray(vao);
      for(const b of buffers) gl.deleteBuffer(b);
      models.delete(a);
    }
    for(const {avatar,skin:bones,yaw,x} of entries) {
      if(!models.has(avatar)) models.set(avatar,prepare(avatar));
      gl.bindVertexArray(models.get(avatar).vao);
      gl.uniformMatrix4fv(skin,false,bones);
      gl.uniform4f(frame,2*scale/width,2*scale/height,x*2-1,1-floor*2/height);
      gl.uniform2f(angles,yaw,pitch);
      gl.drawElements(gl.TRIANGLES,avatar.mesh.indices.length,gl.UNSIGNED_SHORT,0);
    }
  };
}

// Portable software path with a depth buffer when WebGL is disabled.
export function cpuStage(canvas) {
  const ctx=canvas.getContext('2d');
  const models = new WeakMap();
  let pixels, depth;
  return (entries,pitch,scale,floor,w,h) => {
    if(!pixels || pixels.width!==w || pixels.height!==h) {
      pixels=ctx.createImageData(w,h);
      depth=new Float32Array(w*h);
    }
    const data=pixels.data;
    data.fill(0);
    depth.fill(-10);
    const cp=Math.cos(pitch), sp=Math.sin(pitch);
    for (const {avatar,skin:m,yaw,x:offset} of entries) {
      const {positions:p,normals:n,indices:idx,joints:b}=avatar.mesh;
      if(!models.has(avatar)) models.set(avatar,{v:new Float32Array(b.length*4),colors:vertexColors(avatar)});
      const {v,colors}=models.get(avatar);
      const cy=Math.cos(yaw), sy=Math.sin(yaw);
      for(let i=0;i<b.length;i++) {
        const k=b[i]*16, j=i*3, l=i*4;
        const X=p[j], Y=p[j+1], Z=p[j+2];
        const x=m[k]*X+m[k+4]*Y+m[k+8]*Z+m[k+12];
        const y=m[k+1]*X+m[k+5]*Y+m[k+9]*Z+m[k+13];
        const z=m[k+2]*X+m[k+6]*Y+m[k+10]*Z+m[k+14];
        const a=m[k]*n[j]+m[k+4]*n[j+1]+m[k+8]*n[j+2];
        const d=m[k+1]*n[j]+m[k+5]*n[j+1]+m[k+9]*n[j+2];
        const c=m[k+2]*n[j]+m[k+6]*n[j+1]+m[k+10]*n[j+2];
        const rz=cy*z-sy*x;
        v[l]=offset*w+scale*(cy*x+sy*z);
        v[l+1]=floor-scale*(cp*y-sp*rz);
        v[l+2]=cp*rz+sp*y;
        v[l+3]=.65+.15*d+.34*Math.max(0,-.62*(a*cy+c*sy)+.78*d+.67*(c*cy-a*sy));
      }
      for(let f=0;f<idx.length;f+=3) {
        const a=4*idx[f], b=4*idx[f+1], c=4*idx[f+2], base=3*idx[f];
        const x=v[a], y=v[a+1], xx=v[b], yy=v[b+1], xxx=v[c], yyy=v[c+1];
        const det=(xx-x)*(yyy-y)-(xxx-x)*(yy-y);
        if(det>=-.00001) continue;
        const x0=Math.max(0,Math.floor(Math.min(x,xx,xxx))), x1=Math.min(w-1,Math.ceil(Math.max(x,xx,xxx)));
        const y0=Math.max(0,Math.floor(Math.min(y,yy,yyy))), y1=Math.min(h-1,Math.ceil(Math.max(y,yy,yyy)));
        for(let j=y0;j<=y1;j++) for(let i=x0;i<=x1;i++) {
          const dx=i+.5-x, dy=j+.5-y;
          const t=(dx*(yyy-y)-dy*(xxx-x))/det, u=(dy*(xx-x)-dx*(yy-y))/det, s=1-t-u;
          if(t<0 || u<0 || s<0) continue;
          const z=s*v[a+2]+t*v[b+2]+u*v[c+2], loc=j*w+i;
          if(z<=depth[loc]) continue;
          depth[loc]=z;
          const light=s*v[a+3]+t*v[b+3]+u*v[c+3], o=loc*4;
          data[o]=light*colors[base];
          data[o+1]=light*colors[base+1];
          data[o+2]=light*colors[base+2];
          data[o+3]=255;
        }
      }
    }
    ctx.putImageData(pixels,0,0);
  };
}
