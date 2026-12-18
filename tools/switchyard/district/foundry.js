// An offline set built on the stock yard. No state from rooms or observers.
import { Mesh } from '/art/mesh.js';
import { populate } from '/art/yard.js';
import { drawOperator, fireflies } from '/art/actors.js';
import { drawTrain, stopAt, along } from '/art/rail.js';
import { camera, random } from '/art/math.js';
import { switchyard } from '/art/switchyard.js';
import { pipeline } from '/art/gl.js';

const iron='#20324a', oil='#0e1e33', blue='#236679', brass='#da9952', edge='#ffdc94', steel='#8c9bae';
function drive(m, phase) {
  const lit=['#ffc16a','#80ccff','#ff653b','#62ffca'][phase];
  const power=phase===3, error=phase===2;
  const spin=[.16,.44,-.11,.81][phase];
  const hot=phase?1.12:.36;
  const h=2.12, z=-.47;
  // Intake semaphore. It stays on the same side of the track in all three shots.
  m.post(-6.49,1.04,1.42,.079,.079,2.08,brass);
  m.yaw([-6.49,1.98,1.42],.68,()=>{
    m.roll([0,0,0],[0,.44,-.48,1.1][phase],()=>{
      m.box(.33,0,0,1.06,.18,.09,iron);
      m.box(.39,0,.054,.83,.117,.02,lit,hot);
    });
    m.rod([0,0,-.12],[0,0,.12],.215,brass);
    m.rod([0,0,.12],[0,0,.143],.157,lit,1.1);
    m.halo(0,0,.15,1.36,lit,.78);
  });
  m.box(0,.23,z,5,.46,2.62,iron);
  m.box(0,.48,z,5.09,.075,2.65,brass);
  m.box(0,.3,.86,4.52,.067,.03,lit,hot);
  for(const side of [-1,1]){
    const x=side*2.04;
    const y=power?4.05:phase===1?3.16:error?2:2.58;
    m.box(x,1.41,z,.81,1.8,1.47,oil);
    m.post(x,y/2+.34,z,.31,.31,y,steel,0,12);
    for(let j=0;j<7;j++){
      m.post(x,1+j*.23,z+.56,.41,.41,.184,j%2?blue:brass);
      m.post(x,1+j*.23,z+.56,.423,.423,.041,j<(power?7:error?1:3)?lit:oil,hot);
    }
    for(const [band,b] of [0,.24,.38].entries()){
      m.post(x,y+b,z,.42,.42,.12,band===1?lit:brass,band===1?hot:0);
    }
    m.post(x,y+.46,z,.42,.27,.12,iron);
    m.gem(x,y+.78,z,.15,.45,lit,hot,6);
    m.halo(x,y+.77,z+.16,2.52,lit,phase?.77:.3);
    for(const off of [0,.22,.44]){
      const a=[x,y-.5-off,z-.19], b=[x+side*(.84+off),y-.5-off,z-.19];
      m.rod(a,b,.083,brass);
      m.rod(b,[b[0],.1,b[2]],.083,brass);
      m.post(b[0],b[1],b[2],.114,.114,.21,steel);
    }
    // Two switch arms uncouple when the candidate fails.
    m.roll([side*1.89,.69,.53],side*(error?-.15:power?.71:.39),()=>{
      m.box(0,1,0,.23,2.06,.23,brass);
      m.box(0,1,.13,.071,1.73,.03,lit,hot);
      m.rod([0,2,-.13],[0,2,.2],.22,iron);
    });
  }
  m.rod([0,h,z-1],[0,h,z+.8],1.37,oil,0,36);
  m.pitch([0,h,z+.82],Math.PI/2,()=>{
    for(const [r,w,c,e] of [[1.61,.1,iron,0],[1.53,.05,brass,0],[1.39,.083,lit,hot],[1.26,.09,brass,0],[.72,.037,edge,.6]]){
      m.ring(0,0,0,r,w,.22,c,e,56);
    }
    for(let i=0;i<36;i++)m.yaw([0,0,0],Math.PI*i/18,()=>{
      m.box(0,0,1.66,.14,.26,.19,i%3?blue:brass);
      m.box(0,.17,1.53,.041,.024,.13,edge,.7);
    });
    for(let i=0;i<12;i++)m.yaw([0,.14,0],spin+Math.PI*i/6,()=>{
      m.box(0,0,.81,.107,.12,.95,brass);
      m.box(0,.07,.87,.052,.04,.54,lit,power?1:.2);
    });
    m.post(0,.18,0,.56,.56,.24,blue,0,24);
    m.ring(0,.33,0,.48,.042,.065,edge,.54,24);
    m.post(0,.38,0,.34,.23,.14,lit,hot,8);
    m.halo(0,.53,0,4,lit,phase?.81:.19);
  });
  // Grounded feeder runs from the engine plinth to the nearest rail.
  for(const side of [-1,1]){
    for(let i=0;i<18;i++){
      const v=along(side*(i/18)*1.75+2);
      m.box(v.x,.21,v.z,.15,.09,.15,lit,power?1:.1);
      if(power&&i%3===0)m.halo(v.x,.27,v.z,.91,lit,.54);
    }
    m.rod([side*1.6,.09,.9],[side*1.6,.09,3.8],.041,brass);
    for(let i=0;i<6;i++)m.box(side*1.6,.15,1.13+i*.49,.16,.08,.32,lit,hot);
    m.rod([side*1.6,.09,3.8],[side*6.4,.09,3.8],.057,power?lit:brass,power?1:0);
    m.rod([side*6.4,.09,3.8],[side*6.4,.09,2.55],.057,power?lit:brass,power?1:0);
    if(power){
      m.rod([side*2,3.89,z],[side*1.03,3.38,z],.1,brass);
      m.halo(side*1.36,h,.54,2.74,lit,.64);
    }
  }
}
export function set(canvas) {
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false});
  const gpu=pipeline(gl,false,switchyard(canvas,true).code);
  const fixed=new Mesh(1<<21),moving=new Mesh(1<<18);
  populate(fixed);
  gpu.setSize(1600,900);
  gpu.bake(fixed);
  return (phase,angle)=>{
    moving.clear();
    drive(moving,phase);
    drawTrain(moving,stopAt(0)+(phase===3?1.25:0),2.6,0);
    drawOperator(moving,{online:true,x:-3.21,z:1.73,tint:'#7bf4ca',suit:'Pilot',seat:0,shell:'Kite',heading:.92},2);
    fireflies(moving,3,random(771));
    const cam=camera(1600,900,false,angle);
    gpu.scene(cam,false,false,[0,0],moving,fixed.lights,true);
    if(gl.getError())throw Error('Capture failed');
    const small=document.createElement('canvas');
    small.width=720;
    small.height=405;
    small.getContext('2d').drawImage(canvas,0,0,720,405);
    return [canvas,small].map(surface=>surface.toDataURL('image/webp',.85));
  };
}
