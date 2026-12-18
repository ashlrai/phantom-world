// All shaders are GLSL ES 3.00. Colors are authored in a display-referred palette.
export const quadVertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  uv=p;
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;

const camera = `
uniform vec3 eye,fwd,rightV,up;
uniform vec4 lens;
vec4 project(vec3 p) {
  vec3 v=p-eye;
  float d=dot(v,fwd);
  return vec4(lens.xy*vec2(dot(v,rightV),dot(v,up))+lens.zw*d,1.001*d-.16008,d);
}
`;

const sunlight = `
const vec3 sun=normalize(vec3(-.14,.68,-.68));
const vec3 east=normalize(cross(sun,vec3(0,1,0)));
const vec3 north=cross(east,sun);
vec3 lightMap(vec3 p){return vec3(dot(p,east)/18.,dot(p,north)/18.,-dot(p,sun)/55.);}
`;

export const shadowVertex =
  `#version 300 es
layout(location=0) in vec3 pos;
` +
  sunlight +
  `
void main(){gl_Position=vec4(lightMap(pos),1.);}
`;
export const shadowFragment = `#version 300 es
precision highp float;
void main(){}
`;

export function skyWith(treatment) {
  return `#version 300 es
precision highp float;
in vec2 uv;
uniform float shift, dawn;
out vec4 outColor;
` +
  camera +
  `
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
  vec2 f=fract(p),a=f*f*(3.-2.*f),i=floor(p);
  return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);
}
void main(){
  vec2 q=(uv*2.-1.-lens.zw)/lens.xy;
  vec3 d=normalize(fwd+q.x*rightV+q.y*up);
  float y=d.y;
  vec3 night=vec3(.075,.117,.25);
  vec3 mist=mix(vec3(.66,.39,.53),vec3(.91,.62,.44),dawn);
  vec3 ink=vec3(.14,.18,.33);
  vec3 col=mix(mist,night,smoothstep(-.12,.33,y));
  col=mix(col,ink,smoothstep(.05,.68,-y));
  vec2 p=vec2(atan(d.x,-d.z),d.y);
  float veil=noise(p*vec2(3.,19.))+noise(p*vec2(7.,50.))*.36+noise(p*vec2(15.,90.))*.18;
  col+=vec3(.29,.16,.14)*smoothstep(.46,1.13,veil)*exp(-abs(y-.075)*4.);
  vec2 st=p*180.;
  float h=hash(floor(st));
  col+=smoothstep(.95,1.,h)*(1.-smoothstep(.01,.18,length(fract(st)-.5)))*smoothstep(.03,.28,y);
  vec3 orb=normalize(vec3(-.28,.155,-1.));
  float rad=length(d-orb);
  col+=vec3(.7,.39,.15)*exp(-rad*6.);
  col+=vec3(.45,.33,.15)*(1.-smoothstep(.092,.094,rad));
  col+=vec3(.92,.63,.28)*exp(-abs(rad-.116)*670.)*.55;
  col+=vec3(.8,.44,.25)*exp(-abs(rad-.32)*1250.)*.4;
  for(int i=0;i<3;i++){
    float k=float(i);
    float ridge=noise(vec2(p.x*9.+k*46.,k))* .088+noise(vec2(p.x*21.,k))*.04-k*.045-.055;
    col=mix(col,mix(vec3(.41,.31,.46),vec3(.22,.23,.37),k/2.),(1.-smoothstep(ridge-.002,ridge+.002,y))*.57);
  }
  col=mix(col,vec3(.035,.19,.21),shift*.78);
${treatment}  outColor=vec4(col,1.);
}`;
}
export const skyFragment = skyWith('');

export const worldVertex =
  `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in float glow;
out vec3 vPos,vNorm,vColor;
out float vGlow;
` +
  camera +
  `
void main() {
  vPos=pos; vNorm=normal; vColor=color; vGlow=glow;
  gl_Position=project(pos);
}`;
export function worldWith(treatment) {
  return `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vPos,vNorm,vColor;
in float vGlow;
uniform sampler2DShadow shade;
uniform vec3 eye;
uniform vec2 focus;
uniform float shift, dawn;
out vec4 outColor;
` +
  sunlight +
  `
float shadow(vec3 p,vec3 n){
  vec3 s=lightMap(p+.018*n)*.5+.5;
  if(min(s.x,s.y)<.003||max(s.x,s.y)>.997) return 1.;
  s.z-=.00015;
  vec2 o=vec2(.0004,0.);
  return (texture(shade,s+o.xyy)+texture(shade,s-o.xyy)+texture(shade,s+o.yxy)+texture(shade,s-o.yxy))*.25;
}
void main(){
  vec3 n=normalize(vNorm), p=vPos;
  vec3 v=normalize(eye-p);
  float distr=length(p.xz);
  float dir=max(dot(n,sun),0.);
  float visibility=dir>.01?shadow(p,n):0.;
  float light=dir*visibility;
  vec3 fill=vec3(.46,.54,.71)+n.y*vec3(.16,.14,.10)+n.x*vec3(.05,.07,.09);
  vec3 col=vColor*(fill+vec3(.65,.50,.34)*light);
  float spec=pow(max(dot(normalize(v+sun),n),0.),38.)*visibility;
  float fres=pow(1.-max(.0,abs(dot(n,v))),3.);
  col+=vec3(1.,.65,.35)*spec*.125+fres*vec3(.092,.135,.175);
  col*=mix(.71,1.,smoothstep(-2.,.2,p.y));
  float f=length(p-vec3(focus.x,.85,focus.y));
  vec3 pool=vec3(.47,.25,.06)*exp(-f*1.13);
  pool+=vec3(.04,.24,.22)*exp(-abs(abs(p.z)-5.7)*1.55);
  pool+=vec3(.5,.20,.06)*exp(-length(p-vec3(0.,2.,-6.5))*.54);
  col+=pool;
  col=mix(col,vColor*min(1.55,1.+vGlow*.22),clamp(vGlow,0.,1.));
  float distant=smoothstep(9.,60.,distr);
  float below=smoothstep(.8,11.,-p.y);
  vec3 fog=mix(vec3(.32,.30,.45),vec3(.84,.50,.52),smoothstep(5.,44.,distr));
  col=mix(col,fog,clamp(.68*distant+.71*below+.045*smoothstep(6.,14.,distr),0.,.94));
  if(shift>.0) {
    float l=dot(col,vec3(.22,.66,.12));
    col=mix(col,vec3(.13,.95,.84)*l,shift*.78);
    vec2 q=abs(fract(p.xz*2.+.5)-.5)/max(fwidth(p.xz*2.),vec2(.0001));
    col+=vec3(.08,.35,.32)*(1.-smoothstep(0.,1.,min(q.x,q.y)))*shift*max(n.y,0.);
  }
${treatment}  outColor=vec4(col+dawn*vec3(.064,.035,.013),1.);
}`;
}
export const worldFragment = worldWith('');

export const glowVertex =
  `#version 300 es
layout(location=0) in vec4 center;
layout(location=1) in vec4 tint;
uniform float pixels;
out vec4 vColor;
` +
  camera +
  `
void main(){
  vec4 c=project(center.xyz);
  c.z-=.0011;
  gl_Position=c;
  gl_PointSize=clamp(pixels*center.w/max(.1,c.w),1.,480.);
  vColor=tint;
}`;
export const glowFragment = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 outColor;
void main(){
  vec2 xy=(gl_PointCoord-.5)*2.;
  float r=length(xy);
  float f=pow(max(0.,1.-r),3.)+.3*exp(-r*14.);
  outColor=vec4(vColor.rgb*f*vColor.a*.84,1.);
}`;
export const finalFragment = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 px;
in vec2 uv;
out vec4 outColor;
void main() {
  vec3 c=texture(image,uv).rgb;
  vec3 a=texture(image,uv+vec2(px.x,0.)).rgb;
  vec3 b=texture(image,uv-vec2(px.x,0.)).rgb;
  vec3 d=texture(image,uv+vec2(0.,px.y)).rgb;
  vec3 e=texture(image,uv-vec2(0.,px.y)).rgb;
  vec3 avg=(a+b+d+e)*.25;
  c=mix(c,avg,smoothstep(.18,.9,length(c-avg))*.32);
  float v=length((uv-.5)*vec2(1.1,.93));
  c*=1.03-.23*smoothstep(.29,.8,v);
  c+=vec3(.012,.009,.018);
  c+=.013*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5);
  outColor=vec4(c,1.);
}`;
