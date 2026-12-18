// SPDX-License-Identifier: MIT
import { recipe } from '../duo/recipe.mjs'
import { createWardrobe } from '../duo/wardrobe.mjs'
import { poseCrew } from '../duo/motion.mjs'
import { samplePose, skinMatrices } from '../avatars.mjs'
import { cpuStage, gpuStage } from '../studio/view.mjs'
import { operatorModel } from './operator.mjs'
import { encode } from './session.mjs'
import { outfits, companions, signals } from './choices.mjs'

// The lobby retains one shared tint. Explicitly preserve it on luminous parts,
// including Iris and Sky, which have no automatic Workshop finish suggestion.
export function studioPattern(value) {
  encode(value)
  const s = outfits.indexOf(value.suit), c = companions.indexOf(value.shell), k = signals.indexOf(value.tint)
  const finish = [1,0,2,1,2,3][k]
  return {
    human:recipe('human',0,[[0,2,1][s],[0,2,1][s],finish,0,s]),
    chief:recipe('chief',0,[[2,1,0][c],[2,1,0][c],finish,0,c]),
    coat:['#13b7a1','#f66a36','#9967de','#299bca','#d34b75','#edb640'][k]
  }
}

export function makeCast() {
  const wardrobe = createWardrobe()
  const pair = wardrobe.entries.slice(0,2)
  const operators = new Map()
  let current = null
  const identity = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1])
  function game(value) {
    const code = encode(value)
    if (!operators.has(code)) {
      if (operators.size === 5) operators.delete(operators.keys().next().value)
      operators.set(code,operatorModel(value))
    }
    return [{avatar:operators.get(code),skin:identity,x:.44,yaw:0}]
  }
  function dress(value) {
    const code = encode(value)
    if (code === current) return
    const look = studioPattern(value)
    for (const e of pair) {
      const avatar = wardrobe.dress(e.person,look[e.person.role])
      const {tint} = value
      const palette = {...avatar.palette,coat:look.coat,light:tint,trim:tint,signal:tint}
      e.avatar = {...avatar,palette}
    }
    current = code
  }
  function sample(action,u,space) {
    const wave = action === 'wave'
    const phase = u<.8?u/.8:1-(u-.8)*5
    poseCrew(pair,{event:wave?{kind:'acknowledge',from:'cinder'}:null,progress:Math.max(0,phase)},
      {stacked:false,x:[.5-space,.5+space]})
    for(const e of pair) {
      if (action === 'turn') e.yaw += Math.PI*2*u
      if (action === 'walk' || action === 'inspect') {
        const cue = {action:action==='walk'?'follow':'inspect',
          target:{known:true,visible:true,current:true,bearing:0}}
        const pose = samplePose(e.avatar.rig,cue,u*3.36)
        const t = Math.min(1,u*8,(1-u)*8)
        // Ease the book, hands and feet between rest and the existing rig clips.
        pose.poses.forEach((p,i)=>{
          const base=e.rest.poses[i]
          for (const key of ['t','q','s']) p[key]=p[key].map((v,k)=>base[key][k]+(v-base[key][k])*t)
          const length=Math.hypot(...p.q)
          p.q=p.q.map(v=>v/length)
        })
        skinMatrices(e.avatar.rig,pose,e.skin)
      }
    }
    return pair
  }
  return {game,dress,sample,counts:wardrobe.counts}
}

export function createStage(canvas, notify) {
  const cast = makeCast()
  const stills = new WeakMap()
  let draw, gl, value, gameView = false, reduced = false
  let action = '', start = 0, last = -Infinity, raf = 0, u = 0
  const duration = {wave:1950,walk:3360,inspect:2800,turn:3000}
  function init() {
    try {
      gl=canvas.getContext('webgl2',{alpha:true,antialias:true})
      draw=gl?gpuStage(gl):canvas.getContext('2d')?cpuStage(canvas):null
    } catch { draw=null }
    canvas.hidden=!draw
  }
  function render() {
    if (!value || !draw) return
    const w=canvas.clientWidth, h=canvas.clientHeight
    if (!w || !h) return
    const ratio=Math.min(gl?2:1.5, Math.max(1,devicePixelRatio), Math.sqrt((gl?1120000:480000)/(w*h)))
    const width=Math.floor(w*ratio),height=Math.floor(h*ratio)
    if (width!==canvas.width || height!==canvas.height) {canvas.width=width;canvas.height=height}
    const scale=Math.min(width/(gameView?2.7:2.98),height/2.37)
    const floor=height*.9
    const entries=gameView?cast.game(value):cast.sample(action,u,Math.min(.206,.641*scale/width))
    if(gameView && action==='turn') entries[0].yaw=u*Math.PI*2
    try {draw(entries,.104,scale,floor,width,height)}
    catch {draw=null;canvas.hidden=true;stop()}
  }
  function still(target,look) {
    if (!target.getContext('2d')) {target.hidden=true;return}
    if (!stills.has(target)) stills.set(target,cpuStage(target))
    const w=target.width,h=target.height
    stills.get(target)(cast.game(look),.104,Math.min(w/2.5,h/2.17),h*.938,w,h)
  }
  function tick(time) {
    raf=0
    if (!action || document.hidden) return
    if (time-last >= 31) {
      u=Math.min(1,Math.max(0,(time-start)/duration[action]))
      if (u>=1) return stop()
      last=time
      render()
    }
    if(action) raf=requestAnimationFrame(tick)
  }
  function stop() {
    cancelAnimationFrame(raf)
    raf=0; action=''; u=0
    render()
    notify('',false,!!draw,gameView)
  }
  function play(kind) {
    if (!Object.hasOwn(duration,kind) || !draw) return
    cancelAnimationFrame(raf)
    raf=0
    if (kind!=='turn') gameView=false
    start=last=performance.now()
    action=kind
    u=reduced?(kind==='turn'?.25:kind==='wave'?.72:.43):0
    render()
    notify(action,reduced,!!draw,gameView)
    if (draw && !reduced) raf=requestAnimationFrame(tick)
  }
  function display(next, game=gameView) {
    gameView=game
    value=next
    cast.dress(value)
    stop()
  }
  function motion(flag) { reduced=flag; stop() }
  init()
  new ResizeObserver(render).observe(canvas.parentElement)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();draw=null;canvas.hidden=true;stop()})
  canvas.addEventListener('webglcontextrestored',()=>{init();stop()})
  return {display,play,stop,motion,still}
}
