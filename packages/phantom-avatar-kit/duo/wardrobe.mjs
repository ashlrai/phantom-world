// SPDX-License-Identifier: MIT
import { selectPalette, samplePose } from '../avatars.mjs'
import { geometry } from '../geometry.mjs'
import { roster } from './crew.mjs'
import { firstLooks, validateLook } from './recipe.mjs'
import { cutPattern, faceDetails } from './patterns.mjs'

export const finishColors=Object.freeze(['#f66337','#11b9ac','#cd5486','#edb435'])
export const glowColors=Object.freeze(['#78ffd7','#ffe070','#f6adff','#b9eeff'])
const enamel=[
  ['#1f4752','#ff582d','#fff1d6','#ecaf47'],
  ['#182f4b','#24deca','#477998','#ffbc54'],
  ['#432345','#ff88b7','#ffddd6','#df9f4f'],
  ['#183f3e','#ffb527','#fff0ad','#ce793c'],
]

function stackMeshes(chunks) {
  const mesh={keys:chunks[0].keys}
  const n=chunks.reduce((total,part)=>total+part.joints.length,0)
  if(n>65535) throw RangeError('Vertex budget exceeded')
  for(const k of ['positions','normals','slots','joints','indices']) {
    const out=new chunks[0][k].constructor(chunks.reduce((len,m)=>len+m[k].length,0))
    let start=0, offset=0
    for(const m of chunks) {
      if(k==='indices') m[k].forEach((v,i)=>{out[start+i]=v+offset})
      else out.set(m[k],start)
      start+=m[k].length
      offset+=m.joints.length
    }
    mesh[k]=out
  }
  return mesh
}

function headgear(p,human,style) {
  const {attach,loft,shell,block,drum,pod}=p
  attach('head')
  if(human && style===1) {
    // Raised hard hat with rolled brim, centre rib and two registration bars.
    loft('coat',[0,.555,-.047],[.765,.466,.774],
      [[-.5,.962],[-.29,1],[.17,.97],[.374,.92],[.47,.795],[.5,.59]],12,.64)
    shell('cloth',[0,.357,.025],[.794,.068,.867],[],12,.69)
    shell('coat',[0,.388,.047],[.803,.05,.874],[],12,.71)
    shell('trim',[0,.699,-.043],[.105,.201,.68],[],8,.59)
    shell('cloth',[0,.518,.331],[.23,.151,.05],[],8,.6)
    for(const i of [-1,1]) block('light',[i*.036,.521,.363],[.033,.084,.009],[0,0,-.28])
  } else if(human && style===2) {
    // A padded radio headset with a short boom microphone.
    for(const s of [-1,1]) {
      drum('cloth',[s*.304,.187,-.007],[.259,.133,.267],[0,0,Math.PI/2],6)
      drum('coat',[s*.376,.187,-.007],[.194,.043,.201],[0,0,Math.PI/2],6)
      drum('light',[s*.401,.187,-.007],[.087,.018,.09],[0,0,Math.PI/2],6)
      shell('coat',[s*.269,.406,-.018],[.056,.416,.073],[0,0,s*.26],4)
    }
    shell('coat',[0,.584,-.022],[.496,.077,.084],[],4)
    block('metal',[-.283,.118,.142],[.026,.028,.313],[.335,-.23])
    block('metal',[-.19,.07,.292],[.15,.021,.021],[0,-.11,.13])
    pod('rubber',[-.107,.079,.302],[.077,.057,.053],[],4)
  } else if(!human && style===1) {
    // The two signal vanes have a different silhouette from Spark's single flag.
    for(const s of [-1,1]) {
      drum('brass',[s*.135,.525,-.021],[.044,.132,.044],[],6)
      shell('cloth',[s*.21,.591,-.021],[.252,.119,.096],[0,0,s*.147],8,.45)
      block('light',[s*.228,.598,.029],[.114,.044,.008],[0,0,s*.147])
      shell('signal',[s*.397,.31,-.05],[.081,.359,.173],[-.4,0,-s*.12])
      pod('brass',[s*.417,.465,-.119],[.108,.104,.115],[],6)
    }
  } else if(!human && style===2) {
    shell('coat',[0,.407,.192],[.8,.076,.46],[-.083],12,.56)
    shell('cloth',[0,.432,.029],[.727,.067,.473],[],12,.61)
    block('light',[0,.41,.418],[.382,.019,.016],[-.083])
    for(const s of [-1,1]) {
      drum('cloth',[s*.386,.216,-.007],[.326,.104,.321],[0,0,Math.PI/2],6)
      drum('light',[s*.438,.214,-.007],[.211,.033,.206],[0,0,Math.PI/2],6)
      drum('coat',[s*.458,.213,-.007],[.144,.035,.143],[0,0,Math.PI/2],6)
    }
  }
}

function silhouette(p,human,style) {
  const {attach,loft,shell,block}=p
  if(style===1) {
    attach('spine')
    if(human) {
      // Flared canvas cape with a double hem and high weather collar.
      loft('cloth',[0,.073,-.18],[.786,.713,.347],
        [[-.5,.942,.88,0,-.209],[-.41,.986,.95,0,-.19],[.34,.717,.821],[.5,.48,.65]],8,.56)
      block('trim',[0,-.207,-.41],[.643,.035,.031],[-.14])
      shell('coat',[0,.39,-.044],[.5,.122,.462],[],10,.71)
      shell('light',[0,.411,-.042],[.509,.024,.466],[],10,.71)
    } else {
      for(const s of [-1,1]) {
        shell('cloth',[s*.316,.184,-.161],[.166,.341,.149],[.31,0,-s*.258])
        shell('signal',[s*.407,.193,-.176],[.087,.265,.15],[.31,0,-s*.35])
        block('light',[s*.437,.238,-.087],[.047,.085,.028],[0,0,-s*.35])
      }
    }
  } else if(style===2) {
    for(const s of [-1,1]) {
      attach((s<0?'right':'left')+'Arm')
      shell(human?'cloth':'coat',[s*.04,-.045,0],[.263,.173,.307],[0,0,s*.167],6)
      shell('brass',[s*.044,-.091,.004],[.276,.045,.322],[0,0,s*.167],4)
      block('light',[s*.061,-.027,.152],[.092,.029,.021],[0,0,s*.167])
    }
    attach('spine')
    shell('cloth',[0,.15,-.214],[.497,.4,.235],[],6)
    for(const s of [-1,1]) block('brass',[s*.156,.149,-.331],[.047,.374,.024])
  }
}

function insignia(p,human,style) {
  const {attach,shell,block,drum}=p
  attach('spine')
  const y=human?.208:.134, z=human?.25:.222
  shell('cloth',[0,y,z],[.18,.151,.044])
  if(style===0) {
    block('light',[0,y,z+.027],[.083,.083,.015],[0,0,Math.PI/4])
    block('cloth',[0,y,z+.038],[.038,.038,.013],[0,0,Math.PI/4])
  } else if(style===1) {
    for(const s of [-1,1]) block('light',[s*.031,y,z+.025],[.028,.087,.014],[0,0,-.28])
  } else {
    drum('brass',[0,y,z+.028],[.123,.016,.123],[Math.PI/2],6)
    drum('glass',[0,y,z+.04],[.094,.014,.094],[Math.PI/2],6)
    block('light',[0,y,z+.054],[.023,.082,.012],[0,0,-.48])
  }
}

export function createWardrobe(reconstruct=cutPattern,makePalette=selectPalette) {
  const palettes=new Map(), extras=new Map(), assemblies=new Map()
  let builds=0
  function colorway(finish,glow) {
    const paletteKey=4*finish+glow
    if(!palettes.has(paletteKey)) {
      const [cloth,signal,ceramic,brass]=enamel[finish]
      const paint=makePalette('foundry',{cloth,signal,ceramic,brass,coat:finishColors[finish],
        light:glowColors[glow],trim:glowColors[glow]})
      palettes.set(paletteKey,{paint,tide:Object.freeze({...paint,skin:'#edaf79',hair:'#642d24',leather:'#5b3641'})})
    }
    return palettes.get(paletteKey)
  }
  const stock=colorway(0,0).paint
  const bases={human:reconstruct('human',stock),chief:reconstruct('chief',stock)}
  const faces=new Map(roster.map(a=>[a.id,faceDetails(a,bases[a.role].rig,stock)]))
  function dress(person,look) {
    if(!roster.includes(person) || person.role!==validateLook(look).role) throw RangeError('Role mismatch')
    const {role}=person, base=bases[role]
    const [shape,headwear,finish,glow,gear]=look.parts
    const colors=colorway(finish,glow)
    const palette=person.id==='tide'?colors.tide:colors.paint
    const meshKey=person.id+'/'+shape+headwear+gear
    if(!assemblies.has(meshKey)) {
      const list=[base.mesh,faces.get(person.id)]
      if(person.id==='cinder' && headwear!==1) list.push(base.bun)
      if(headwear===0) list.push(base.standard)
      for(const [part,index,add] of [['shape',shape,silhouette],['headwear',headwear,headgear],['gear',gear,insignia]]) {
        if(index===0 && part!=='gear') continue
        const key=role+'/'+part+index
        if(!extras.has(key)) {
          const p=geometry(base.rig,palette)
          add(p,role==='human',index)
          extras.set(key,p.finish())
        }
        list.push(extras.get(key))
      }
      // Small FIFO. Eviction may rejoin buffers after a deliberate wardrobe edit.
      if(assemblies.size>=8) assemblies.delete(assemblies.keys().next().value)
      assemblies.set(meshKey,stackMeshes(list))
      builds++
    }
    return {rig:base.rig,mesh:assemblies.get(meshKey),palette}
  }
  const entries=roster.map((person,i)=>{
    const look=firstLooks[i], avatar=dress(person,look)
    const rest=samplePose(avatar.rig,{},0,{reducedMotion:true})
    const pose={poses:rest.poses.map(p=>({t:p.t,q:p.q,s:p.s}))}
    const bones=Object.fromEntries(avatar.rig.joints.map((j,i)=>[j.name,i]))
    return {person,avatar,look,locks:0,rest,pose,bones,skin:new Float32Array(avatar.rig.joints.length*16)}
  })
  return {entries,dress,counts:()=>({reconstructions:Object.keys(bases).length,palettes:palettes.size,parts:extras.size,assembled:assemblies.size,builds})}
}
