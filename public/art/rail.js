import { stations } from '../map.js';
import { mix, clamp } from './math.js';

const anchors = [{x:-32,z:2.55},{x:-9,z:2.55},...stations,{x:9,z:2.55},{x:36,z:2.55}];
const wood='#875646', steel='#617184', dark='#15263b', brass='#cf944e', trim='#ffe094';
const rail='#92a4ae', engine='#1d6872';

function spline(a,b,c,d,t) {
  return b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a)));
}
export function along(t) {
  const i=clamp(Math.floor(t+2),0,anchors.length-2);
  const f=t+2-i;
  const at = (k,s) => spline(anchors[i-1]?.[k]??anchors[i][k],anchors[i][k],anchors[i+1][k],
    anchors[i+2]?.[k]??anchors[i+1][k],s);
  const x=at('x',f), z=at('z',f);
  return { x,z, angle:Math.atan2(at('x',f+.001)-x,at('z',f+.001)-z) };
}
const samples=[];
let length=0;
for(let i=0;i<=640;i++) {
  const pos=along(i/80-2);
  if (i) length+=Math.hypot(pos.x-samples[i-1].x,pos.z-samples[i-1].z);
  samples.push({...pos,t:i/80-2,length});
}
export function atLength(l) {
  const i=samples.findIndex(s=>s.length>=l);
  if(i<=0) return i<0?samples.at(-1):samples[0];
  const a=samples[i-1], b=samples[i];
  return along(mix(a.t,b.t,(l-a.length)/(b.length-a.length)));
}
export function stopAt(step) {
  return step>=5 ? samples.at(-1).length-1 : samples[(step+2)*80].length-1.45;
}

export function track(m) {
  for(let l=0;l<length;l+=.33){
    const {x,z,angle}=atLength(l);
    m.yaw([x,0,z],angle,()=>{
      m.box(0,.01,0,1.17,.06,.38,dark);
      m.box(0,.057,0,.99,.062,.16,wood);
      for(const s of [-1,1]){
        m.box(s*.33,.115,0,.075,.086,.395,rail);
        m.box(s*.438,.086,0,.072,.041,.078,steel);
      }
    });
  }
}

function wheels(m,z) {
  for(const s of [-1,1]){
    m.rod([s*.25,.302,z],[s*.403,.302,z],.155,dark,0,10);
    m.rod([s*.402,.302,z],[s*.422,.302,z],.12,brass,0,10);
    m.rod([s*.421,.302,z],[s*.44,.302,z],.071,steel,0,8);
  }
}

export function drawTrain(m,l,time,step) {
  if(l>=length-1.01) return;
  const {x,z,angle}=atLength(l);
  const lamp=step===5?'#73ffdc':trim;
  m.yaw([x,0,z],angle,()=>{
    for(const offset of [-.55,-.15,.265,.63]) wheels(m,offset);
    m.box(0,.443,0,.87,.143,1.65,dark);
    m.box(0,.52,0,.89,.055,1.69,brass);
    m.box(0,.623,.08,.66,.214,1.39,engine);
    m.rod([0,.822,-.2],[0,.822,.774],.321,engine,0,12);
    for(const p of [-.1,.25,.59,.772]) m.rod([0,.822,p],[0,.822,p+.034],.333,brass,0,12);
    m.rod([0,.822,.804],[0,.822,.841],.237,dark,0,12);
    m.rod([0,.822,.839],[0,.822,.869],.11,lamp,1,10);
    m.halo(0,.822,.922,1.6,lamp,.87);
    m.post(0,1.214,.491,.12,.16,.28,dark);
    m.post(0,1.346,.49,.17,.178,.044,brass);
    m.post(0,1.16,.045,.105,.09,.13,brass);
    m.box(0,.942,-.486,.794,.86,.63,engine);
    m.box(0,1.157,-.473,.812,.32,.472,lamp,.83);
    m.box(0,1.188,-.469,.835,.36,.042,brass);
    m.box(0,1.235,-.154,.66,.186,.038,lamp,.85);
    m.box(0,1.414,-.48,.956,.096,.797,dark);
    m.box(0,1.479,-.48,.88,.059,.682,engine);
    m.box(0,1.383,-.479,.96,.025,.81,brass);
    for(let i=0;i<5;i++){
      const t=(time*.53+i/5)%1;
      m.halo(Math.sin(6*t)*.043,1.41+t*.76,.49-.66*t,.45+t*.68,'#cfdeff',.19*(1.-t));
    }
  });
  for(let j=1;j<=2;j++){
    const p=atLength(l-1.33*j-.29);
    m.yaw([p.x,0,p.z],p.angle,()=>{
      wheels(m,-.37); wheels(m,.37);
      m.box(0,.44,0,.821,.14,1.19,dark);
      m.box(0,.61,0,.827,.222,1.18,engine);
      m.box(0,.74,0,.866,.055,1.21,brass);
      if (j===1) {
        m.gem(0,1.013+Math.sin(time*3)*.038,0,.24,.574,lamp,1);
        m.ring(0,1.012,0,.32,.035,.028,brass,0,14);
        m.halo(0,1.16,.04,1.4,lamp,.44);
      } else {
        m.box(0,.95,0,.72,.41,1.14,engine);
        for(const o of [-.35,0,.35]) m.box(0,.969,o,.735,.228,.25,lamp,.76);
        m.box(0,1.205,0,.862,.112,1.243,dark);
      }
    });
  }
}

export function drawRoute(m,step,time) {
  const from=stopAt(0)-1, to=stopAt(step);
  const hue=step===5?'#73ffdc':'#ffca76';
  for(let l=from+.72*(time%1);l<to;l+=.72){
    const {x,z,angle}=atLength(l);
    m.yaw([x,.125,z],angle,()=>m.box(0,0,0,.046,.049,.22,hue,1));
    m.halo(x,.18,z,.52,hue,.35);
  }
}
