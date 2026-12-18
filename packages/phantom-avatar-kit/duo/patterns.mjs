// SPDX-License-Identifier: MIT
import { createRig, designer, chief, limbs } from '../avatars.mjs'
import { geometry } from '../geometry.mjs'

// Use the kit's original drawing functions once per role. A small-scale profile
// keeps fewer segments on tiny parts and leaves room for the chosen accessories.
// Route replaceable pieces when they are drawn, never by packed vertex ranges.
export function cutPattern(role,palette) {
  const rig=createRig(role), human=role==='human'
  const body=geometry(rig,palette), standard=geometry(rig,palette), bun=geometry(rig,palette)
  let joint
  function attach(name) {
    joint=name
    for(const sink of [body,standard,bun]) sink.attach(name)
  }
  function draw(tool,m,c,s,r,n,e) {
    let sink=body
    if(joint==='head') {
      // Glasses and signal eyes are cut separately for each character.
      if(human && c[1]>.5) sink=bun
      if(human && tool==='drum' && (m==='signal' || s[1]>.24)) sink=standard
      if(!human && c[1]>.44) sink=standard
    }
    if(!human && joint==='eyes') return
    if(joint==='spine' && c[2]<-.19) return // Back vents and pattern case.
    if(!human && joint==='head' && c[2]<-.24) return // Rear screw and vents.
    if(joint==='folio' && c[2]<-.025) return // Sandwiched pages.
    if(tool==='drum') n=Math.min(n??8,6)
    if(tool==='pod') n=m==='hair'&&s[0]>.35?8:6
    if(joint.endsWith('Index')) {
      // A broad mitten edge reads as an open palm in the stop and wave poses.
      return sink.shell(m,[joint==='leftIndex'?-.013:.013,-.026,-.034],[.116,.112,.116],[],6,.7)
    }
    if(tool==='shell') n=joint==='head'||joint==='spine'?n:Math.min(n??8,6)
    sink[tool](m,c,s,r,n,e)
  }
  const controls={attach,loft:body.loft,rim(){}}
  for(const key of ['block','drum','pod','shell']) controls[key]=(...args)=>draw(key,...args)
  if(human) designer(controls)
  else chief(controls)
  limbs(controls,rig)
  return {rig,mesh:body.finish(),standard:standard.finish(),bun:human?bun.finish():null}
}

// These small face details stay with the character when an outfit is shared.
export function faceDetails(person,rig,palette) {
  const p=geometry(rig,palette)
  if(person.role==='human') {
    p.attach('head')
    for(const s of [-1,1])
      p.rim(person.team?'leather':'ink',[s*.115,.219,.284],.108,.019,.021,person.team?6:12)
  } else {
    p.attach('eyes')
    for(const s of [-1,1]) {
      if(person.team) {
        p.shell('light',[s*.098,.008,.029],[.094,.054,.029],[0,0,-s*.14],6,.67)
        p.block('light',[s*.134,-.018,.031],[.023,.039,.017])
      } else p.shell('light',[s*.097,0,.029],[.061,.108,.029],[],8,.94)
    }
  }
  return p.finish()
}
