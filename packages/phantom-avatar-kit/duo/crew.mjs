// SPDX-License-Identifier: MIT
// Cosmetic examples. Callsigns cannot identify a session, command or capability.

export const roster = Object.freeze([
  { id:'cinder', name:'Cinder', role:'human', team:0, owner:'You', partner:'Spark' },
  { id:'spark',  name:'Spark',  role:'chief', team:0, owner:'Your chief', partner:'Cinder' },
  { id:'buoy',   name:'Buoy',   role:'chief', team:1, owner:'Their chief', partner:'Tide' },
  { id:'tide',   name:'Tide',   role:'human', team:1, owner:'Teammate', partner:'Buoy' },
].map(Object.freeze))

export const cueLengths = Object.freeze({ acknowledge:1450, hold:900, handoff:2200 })
export const cueName = 'signal-crew:demo'
export function actorById(id) { return roster.find(a=>a.id===id) }

// Only accept the narrow synthetic vocabulary. Do not copy arbitrary payloads,
// read getters or map any real room, account or work data to a performance.
export function readEvent(input) {
  if(!input || typeof input!=='object' || Array.isArray(input)) return null
  const proto=Object.getPrototypeOf(input)
  if(proto!==Object.prototype && proto!==null) return null
  const fields=Object.getOwnPropertyDescriptors(input)
  const keys=Reflect.ownKeys(fields)
  if(keys.some(k=>!['kind','from','to'].includes(k) || !Object.hasOwn(fields[k],'value'))) return null
  const kind=fields.kind?.value, from=fields.from?.value, to=fields.to?.value
  if(kind==='clear' && keys.length===1) return Object.freeze({kind})
  const actor=actorById(from)
  if(!actor || typeof kind!=='string' || !Object.hasOwn(cueLengths,kind)) return null
  if(kind==='handoff') {
    if(to!==(actor.team===0?'buoy':'spark')) return null
    return Object.freeze({kind,from,to})
  }
  return keys.length===2 ? Object.freeze({kind,from}) : null
}

// This is the sole state transition for a gesture. Time only samples the last
// explicitly accepted event. Cosmetic focus does not call this function.
export function createDirector() {
  let active=null, start=0
  return Object.freeze({
    inject(payload, now) {
      if(!Number.isFinite(now)) return false
      const accepted=readEvent(payload)
      if(!accepted) return false
      active=accepted.kind==='clear'?null:accepted
      start=now
      return true
    },
    frame(now, reduced=false) {
      if(!active) return {event:null,progress:0,running:false}
      const fraction=(now-start)/cueLengths[active.kind]
      const progress=reduced || !Number.isFinite(fraction)?1:Math.min(1,Math.max(0,fraction))
      return {event:active,progress,running:progress<1}
    }
  })
}
