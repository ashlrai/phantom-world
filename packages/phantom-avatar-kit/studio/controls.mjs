// SPDX-License-Identifier: MIT
import {createAvatar, roles, presets, resolveAction, selectPalette} from '../avatars.mjs';
import {startStage} from './view.mjs';

const el = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const scene = canvas.parentElement;
const marks = document.querySelectorAll('.mark');
const aims = document.querySelectorAll('.aim');
const labels = document.querySelectorAll('.scene-caption');
const media = matchMedia('(prefers-reduced-motion: reduce)');
const models = roles.map(role => createAvatar({role}));
const opts = {role:'pair', preset:'foundry', action:'idle', target:'visible'};
let drawStage=startStage(canvas), reduced=media.matches, orbit=0, pitch=.137;
let entries=[], frame=0, scale=1, floor=0, start=performance.now(), elapsed=0, lastPaint=-100;
const descriptions = {
  idle:'At rest. Choose a gesture to see how it responds to the target.',
  follow:'Walking in place. The host controls travel through the world.',
  point:'Each hand points at a synthetic marker. Hide the target to return to idle.',
  inspect:'The crew consults a blank field book. No work status is inferred.'
};
const names=['Human designer with a pencil and brass spectacles','Porcelain crew chief with a signal flag and luminous eyes'];

for(const preset of presets) {
  const btn=document.createElement('button');
  btn.dataset.value=preset;
  const row=document.createElement('span');
  row.className='palette';
  row.setAttribute('aria-hidden','true');
  const palette=selectPalette(preset);
  for(const key of ['cloth','coat','trim']) {
    const dot=document.createElement('i');
    dot.style.setProperty('--sample',palette[key]);
    row.append(dot);
  }
  btn.append(row,preset[0].toUpperCase()+preset.slice(1));
  document.querySelector('.swatches').append(btn);
}

// Project a synthetic marker along the requested bearing from the index joint.
// It belongs to this turntable only, never to the model or the work record.
function aim(e) {
  const {bearing,elevation}=e.cue.target, rig=e.avatar.rig;
  const index=rig.joints.findIndex(j=>j.name===(bearing<0?'rightIndex':'leftIndex'));
  const m=e.skin, k=index*16;
  const [x,y,z]=rig.joints[index].origin;
  const [sx,sy,sz]=[0,1,2].map(i=>x*m[k+i]+y*m[k+4+i]+z*m[k+8+i]+m[k+12+i]);
  const distance=.263, reach=distance*Math.cos(elevation);
  const ax=sx*Math.cos(e.yaw)+sz*Math.sin(e.yaw)+reach*Math.sin(e.yaw+bearing);
  const ay=sy+distance*Math.sin(elevation);
  const az=sz*Math.cos(e.yaw)-sx*Math.sin(e.yaw)+reach*Math.cos(e.yaw+bearing);
  const el=aims[e.i];
  el.style.left=e.x*canvas.clientWidth+ax*scale+'px';
  el.style.top=floor-(ay*Math.cos(pitch)-az*Math.sin(pitch))*scale+'px';
}

function render() {
  if(!entries.length || document.hidden) return;
  for(const e of entries) e.yaw=orbit+e.rest;
  drawStage(entries,elapsed,reduced,pitch,scale,floor);
  if(resolveAction(entries[0].cue)==='point') entries.forEach(aim);
}

function animate(now) {
  frame=0;
  if(reduced || document.hidden) return;
  if(now-lastPaint>=1000/32) {
    elapsed=(now-start)*.001;
    lastPaint=now;
    render();
  }
  frame=requestAnimationFrame(animate);
}

function schedule() {
  cancelAnimationFrame(frame);
  frame=0;
  start=performance.now()-elapsed*1000;
  render();
  if(!reduced && !document.hidden) frame=requestAnimationFrame(animate);
}

function layout() {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if(!w || !h) return;
  const pair=entries.length===2;
  const pointing=resolveAction(entries[0].cue)==='point';
  const height=opts.role==='chief'?1.51:1.94;
  scale=Math.min((h-43)/(height+.17),w/(pointing?(pair?4.05:2.34):(pair?3.6:1.91)));
  floor=(h+height*scale-.18*scale-14)/2;
  const spread=Math.min(.235,scale*(pointing?.847:.74)/w);
  scene.style.setProperty('--unit',scale+'px');
  scene.style.setProperty('--base',floor+'px');
  for(const e of entries) {
    e.x=pair ? .5+(e.i===0?-spread:spread) : .5;
    marks[e.i].style.left=labels[e.i].style.left=100*e.x+'%';
  }
  render();
}

function update() {
  document.querySelectorAll('[data-key]').forEach(group => {
    for (const btn of group.querySelectorAll('button'))
      btn.setAttribute('aria-pressed', String(opts[group.dataset.key]===btn.dataset.value));
  });
  el('motion').setAttribute('aria-checked',String(reduced));
  const pair=opts.role==='pair';
  entries=[];
  models.forEach((model,i) => {
    const show=pair || model.rig.role===opts.role;
    marks[i].hidden=labels[i].hidden=!show;
    aims[i].hidden=true;
    if(!show) return;
    const sign=i===0?1:-1;
    const cue={action:opts.action,target:{
      known:true, visible:opts.target!=='hidden', current:opts.target!=='stale',
      bearing:sign*(opts.action==='point'?1.02:.31), elevation:opts.action==='point'?.075:0,
    }};
    aims[i].hidden=resolveAction(cue)!=='point';
    if(model.preset!==opts.preset)
      models[i]={...model,preset:opts.preset,palette:selectPalette(opts.preset)};
    entries.push({avatar:models[i],cue,rest:sign*(pair?.295:.23),i});
  });
  const action=resolveAction(entries[0].cue);
  const reason=opts.target==='hidden'?'hidden':'stale';
  const hint=opts.target!=='visible' ? 'Idle because the target is '+reason+'. The selected gesture is held back.'
    : reduced && action==='follow' ? 'A still stride represents follow with reduced motion on.' : descriptions[action];
  el('hint').textContent=hint;
  const tris=entries.reduce((sum,e)=>sum+e.avatar.mesh.indices.length/3,0);
  el('budget').textContent=entries.length+(pair?' avatars':' avatar')+'  /  '+tris.toLocaleString('en-US')+' triangles  /  0 textures';
  canvas.setAttribute('aria-label',entries.map(e=>names[e.i]).join(' and ')+'. '+
    opts.preset+' finish. Gesture '+action+'. '+(reduced?'Still pose.':''));
  canvas.dataset.action=action;
  layout();
  schedule();
}

document.querySelectorAll('[data-key]').forEach(group=>group.addEventListener('click', event=>{
  const button=event.target.closest('button');
  if(!button || opts[group.dataset.key]===button.dataset.value) return;
  opts[group.dataset.key]=button.dataset.value;
  if(group.dataset.key==='action') elapsed=0;
  update();
}));
el('motion').addEventListener('click',()=>{reduced=!reduced;update()});
media.addEventListener('change',event=>{reduced=event.matches;update()});
document.addEventListener('visibilitychange',schedule);
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();cancelAnimationFrame(frame)});
canvas.addEventListener('webglcontextrestored',()=>{drawStage=startStage(canvas);schedule()});
const rotate=step=>{orbit=(orbit+step)%(2*Math.PI);render()};
const center=()=>{orbit=0;pitch=.137;render()};
el('left').onclick=()=>rotate(-Math.PI/8);
el('right').onclick=()=>rotate(Math.PI/8);
el('home').onclick=center;
canvas.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft') rotate(-Math.PI/12);
  else if(e.key==='ArrowRight') rotate(Math.PI/12);
  else if(e.key==='Home') center();
  else if(e.key==='ArrowUp'||e.key==='ArrowDown') {
    pitch=Math.max(.04,Math.min(.42,pitch+(e.key==='ArrowUp'?.055:-.055)));
    render();
  } else return;
  e.preventDefault();
});
let drag;
canvas.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0) return;
  drag={x:event.clientX,y:event.clientY,orbit,pitch,id:event.pointerId};
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(!drag || drag.id!==e.pointerId) return;
  orbit=drag.orbit+(e.clientX-drag.x)*6/canvas.clientWidth;
  pitch=Math.max(.04,Math.min(.42,drag.pitch+(e.clientY-drag.y)*.002));
  render();
});
canvas.addEventListener('lostpointercapture',()=>{drag=null});
new ResizeObserver(layout).observe(canvas);
update();
