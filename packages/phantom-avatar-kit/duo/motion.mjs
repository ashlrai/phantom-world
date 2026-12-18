// SPDX-License-Identifier: MIT
// Pure pose sampling from a validated demo frame. All actors are still at rest.
import { quat } from '../rig.mjs'
import { skinMatrices } from '../skin.mjs'
import { actorById } from './crew.mjs'

const ease=(start,end,u)=>{
  const t=Math.max(0,Math.min(1,(u-start)/(end-start)))
  return t*t*(3-2*t)
}
const mix=(a,b,t)=>a+(b-a)*t

export function stageLayout(width,height) {
  const stacked=width<610, row=height/(stacked?2:1)
  const scale=Math.max(1,Math.min(width/(stacked?3.46:5.2),(row-(stacked?92:149))/2.06))
  const floor=height-(stacked?55:90)
  const x=stacked?[.25,.75,.25,.75]:[.14,.36,.64,.86]
  return {width,height,stacked,scale,floor,row,x,pitch:.12}
}

function jointMix(e,name,amount,x,y=0,z=0) {
  if(amount===0) return
  const i=e.bones[name], base=e.rest.poses[i].q, q=quat(x,y,z)
  const sign=q[0]*base[0]+q[1]*base[1]+q[2]*base[2]+q[3]*base[3]<0?-1:1
  for(let k=0;k<4;k++) q[k]=mix(base[k],sign*q[k],amount)
  const length=Math.hypot(...q)
  for(let k=0;k<4;k++) q[k]/=length
  e.pose.poses[i].q=q
}

function perform(e,frame,layout) {
  const {event,progress:u}=frame
  const human=e.person.role==='human', side=e.person.team===0?1:-1
  const neutralYaw=side*(human?.254:-.25)
  e.yaw=neutralYaw
  for(let i=0;i<e.pose.poses.length;i++) e.pose.poses[i].q=e.rest.poses[i].q
  if(!event) return
  const sender=actorById(event.from).team===e.person.team
  const lead=e.person.id===event.from
  const beat=lead?u:Math.max(0,(u-.135)/.865)
  if(event.kind==='acknowledge' && sender) {
    const lift=ease(0,.39,beat)
    const nod=Math.sin(Math.PI*ease(.14,.77,beat))
    const wave=Math.sin(Math.PI*3*ease(.3,1,beat))
    const sign=human?-side:side, arm=sign>0?'left':'right'
    jointMix(e,'head',lift,.014+.32*nod,side*(human?.16:-.16),.073*sign)
    jointMix(e,'spine',lift,.034+.045*nod,0,.036*sign)
    jointMix(e,arm+'Arm',lift,-.28,0,sign*(lead?1.16:1.02))
    jointMix(e,arm+'Elbow',lift,-.23,0,sign*(1.65+.19*wave))
    jointMix(e,arm+'Hand',lift,-.18,0,sign*(.3+.38*wave))
    jointMix(e,arm+'Index',lift,.17)
  } else if(event.kind==='hold' && sender) {
    const lift=ease(0,.87,beat)
    jointMix(e,'head',lift,-.12,0,0)
    jointMix(e,'spine',lift,-.085,0,0)
    e.yaw=neutralYaw*(1-lift)
    for(const s of [-1,1]) {
      const arm=s===1?'left':'right'
      jointMix(e,arm+'Arm',lift,-1.00,0,.34*s)
      jointMix(e,arm+'Elbow',lift,-1.49,0,-.12*s)
      jointMix(e,arm+'Hand',lift,-.66,.1*s,.11*s)
      jointMix(e,arm+'Index',lift,-.02)
    }
  } else if(event.kind==='handoff') {
    const attention=ease(0,.28,u)
    const receipt=ease(.73,1,u)
    const nod=Math.sin(Math.PI*ease(.71,1,u))
    const reach=attention*(1-(sender?.92:.36)*receipt)
    if(human) {
      jointMix(e,'head',attention,.12+.14*(sender?0:nod),.4*side,-.055*side)
      jointMix(e,'spine',attention,.079,.1*side,0)
      const arm=side>0?'left':'right'
      jointMix(e,arm+'Arm',.7*reach,-.83,side*.43,side*.24)
      jointMix(e,arm+'Elbow',reach,-.85)
      return
    }
    const s=side*(layout.stacked?-1:1), arm=s>0?'left':'right'
    e.yaw=mix(neutralYaw,.47*s,attention)
    jointMix(e,'head',attention,.06+(sender?0:.14*nod),.23*s,-.021*s)
    jointMix(e,'spine',attention,.05,.1*s,0)
    jointMix(e,arm+'Arm',reach,-1.26,s*.74,s*.105)
    jointMix(e,arm+'Elbow',reach,-.6)
    jointMix(e,arm+'Hand',reach,-.245)
    jointMix(e,arm+'Index',reach,.81)
  }
}

// Camera-space locations are measured in model units before pitch. The floor
// translation for the two-row phone layout has already been applied to skin.
export function worldJoint(e,name,layout,offset=[0,0,0]) {
  const j=e.bones[name], k=j*16, m=e.skin
  const p=e.avatar.rig.joints[j].origin
  const x=p[0]+offset[0], y=p[1]+offset[1], z=p[2]+offset[2]
  const a=m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12]
  const b=m[k+1]*x+m[k+5]*y+m[k+9]*z+m[k+13]
  const c=m[k+2]*x+m[k+6]*y+m[k+10]*z+m[k+14]
  const co=Math.cos(e.yaw),si=Math.sin(e.yaw)
  return [e.x*layout.width/layout.scale+co*a+si*c,b,co*c-si*a]
}

function passBook(sender,receiver,progress,layout) {
  // Move the existing book pivot. Neither the mesh nor the pairing changes.
  const hand=e=>{
    const left=(e.person.team===0)!==layout.stacked
    const p=worldJoint(e,left?'leftHand':'rightHand',layout,[0,-.055,0])
    return [p[0],p[1]+.135,p[2]+.108]
  }
  const a=hand(sender), b=hand(receiver)
  const from=worldJoint(sender,'folio',layout)
  const lift=ease(.03,.25,progress), flight=ease(.28,.72,progress)
  if(!lift) return
  const arc=4*flight*(1-flight)
  const target=from.map((v,i)=>mix(v,mix(a[i],b[i],flight),lift))
  if(layout.stacked && lift===1) {
    // The book travels through the clear gap between the phone nameplates.
    // Give the left-aligned second pair heading a little extra clearance.
    const lane=.52*layout.width/layout.scale
    target[0]=mix(mix(a[0],lane,ease(0,.31,flight)),b[0],ease(.69,1,flight))
  }
  target[1]+=.304*arc
  target[2]+=.13*arc
  target[0]+=4*lift*(1-lift)*(a[0]-from[0])*.61
  const dx=target[0]-sender.x*layout.width/layout.scale
  const c=Math.cos(sender.yaw),s=Math.sin(sender.yaw)
  const t=[dx*c-target[2]*s,target[1],dx*s+target[2]*c]
  const q=quat(-.075,-sender.yaw*lift,(flight-.5)*.41)
  const i=sender.bones.folio, joint=sender.avatar.rig.joints[i]
  skinMatrices({joints:[{origin:joint.origin,parent:-1}]},
    {poses:[{q,t,s:[1,1,1]}]},sender.skin.subarray(i*16,i*16+16))
}

export function poseCrew(entries,frame,layout) {
  for(const [index,e] of entries.entries()) {
    e.x=layout.x[index]
    perform(e,frame,layout)
    skinMatrices(e.avatar.rig,e.pose,e.skin)
    if(layout.stacked && index<2) {
      const dy=layout.row/(layout.scale*Math.cos(layout.pitch))
      for(let i=13;i<e.skin.length;i+=16) e.skin[i]+=dy
    }
  }
  if(frame.event?.kind==='handoff') {
    const first=frame.event.to==='buoy'
    passBook(entries[first?1:2],entries[first?2:1],frame.progress,layout)
  }
}
