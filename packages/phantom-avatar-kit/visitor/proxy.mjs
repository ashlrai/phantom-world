// SPDX-License-Identifier: MIT
import { shifts, racks } from './trials.mjs'

export const goals = ['Keep lanes separate','Reuse recent plates']
export const caps = [0,32,40]
export const crewPairs = [['Echo','Pip'],['Cinder','Spark'],['Tide','Buoy']]

// A profile contains six choice indexes and one explicit decision. No records,
// marks, arbitrary names or live state. Never consult storage on startup.
export function unpackProfile(raw) {
  if (typeof raw!=='string' || raw.length!==10 || !/^SC1[0-2]{3}[0-5][01][0-2][0-2]$/.test(raw)) return null
  return raw.slice(3).split('').map(Number)
}

export function createProxy() {
  let pending=null
  function cancel() { pending=null }
  function propose(index,plan,who,goal,limit,address='chief',request='') {
    cancel()
    if (!['chief','stamp-01'].includes(address) || typeof request!=='string' || request.length>140 ||
        ![index,who,goal,limit].every(Number.isInteger) || !shifts[index] ||
        !crewPairs[who] || !goals[goal] || caps[limit]===undefined || !Object.hasOwn(racks,plan)) {
      throw RangeError('Unknown proposal')
    }
    const jobs=shifts[index].tape.split(' ')
    const required=jobs.length*4
    const cap=caps[limit]
    pending=Object.freeze({index,plan,who,goal,cap,required,address,request,
      repeats:jobs.length-new Set(jobs).size,
      mode:cap===0?'observe':cap<required?'held':'compare'})
    return pending
  }
  function respond(offer,accept) {
    if (!pending || pending!==offer || typeof accept!=='boolean') return null
    cancel()
    if (!accept) return 'declined'
    if (offer.mode==='held') return 'held'
    return offer.mode
  }
  return Object.freeze({cancel,propose,respond})
}
