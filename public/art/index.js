import { createAtlas } from './atlas.js';
import { Mesh } from './mesh.js';
import { camera, clamp, random, mix } from './math.js';
import { pipeline } from './gl.js';
import { populate, drawSignals } from './yard.js';
import { drawOperator, fireflies } from './actors.js';
import { drawTrain, drawRoute, stopAt } from './rail.js';
import { stations } from '../map.js';

function three(gl) {
  const gpu=pipeline(gl);
  const land=new Mesh(1<<20);
  const dynamic=new Mesh(1<<17);
  populate(land);
  gpu.bake(land);
  const lights=land.lights;
  land.data=null; // static triangles now live on the GPU
  let cam, last='', step, start, end, began=0;
  function draw(frame) {
    const { width,height,lobby,time,actors,shift }=frame;
    const key=[width,height,lobby,shift,frame.step].join('/');
    const changed=last!==key;
    if(changed) {
      cam=camera(width,height,lobby);
      const scale=Math.min(devicePixelRatio,1.6,Math.sqrt(2200000/(width*height)));
      gpu.setSize(Math.round(width*scale),Math.round(height*scale));
      last=key;
    }
    if(step!==frame.step) {
      const prev=step;
      step=frame.step;
      start=stopAt(prev===step-1?prev:step); end=stopAt(step);
      began=time;
    }
    const k=time===0 ? 1 : clamp((time-began)/(step===5?5.3:1.65),0,1);
    const travel=mix(start,end,k*k*(3-2*k));
    const focus=stations[step]??stations[4];
    dynamic.clear();
    drawRoute(dynamic,step,time);
    drawTrain(dynamic,travel,time,step);
    drawSignals(dynamic,step,time);
    for(const actor of actors) drawOperator(dynamic,actor,time,lobby);
    fireflies(dynamic,time,random(771));
    gpu.scene(cam,shift,step===5,[focus.x,focus.z],dynamic,lights,changed);
  }
  return { draw, project:(...p)=>cam.project(...p), ground:(...p)=>cam.ground(...p), kind:'webgl2' };
}

export function createScene(canvas) {
  if (localStorage.getItem('yard:render')!=='atlas') {
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
    if(gl) {
      try {
        const scene=three(gl);
        canvas.dataset.renderer=scene.kind;
        canvas.addEventListener('webglcontextrestored',()=>location.reload());
        return scene;
      } catch(error) {
        console.warn('Switching to Atlas view.',error);
        const copy=canvas.cloneNode();
        canvas.replaceWith(copy);
        canvas=copy;
      }
    }
  }
  canvas.dataset.renderer='atlas';
  return createAtlas(canvas);
}
