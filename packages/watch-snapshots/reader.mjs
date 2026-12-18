// Side-effect-free reader for a single allowlisted offline edition.
import {redact,catalog} from './evidence.mjs'
export const POINTER = 'watch/shift-demo/v2/latest.json'
const stream = 'shift-demo'
const digestPattern = /^[0-9a-f]{64}$/
const isEpoch = n => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000
const json = value => new TextEncoder().encode(JSON.stringify(value))

// Canonical key order, strict integers and closed vocabulary. No text, URLs,
// user identifiers or extension fields ever enter a rendered snapshot.
function parse(bytes, pointer) {
  if (!(bytes instanceof Uint8Array) || bytes.length > (pointer ? 256 : 512)) return null
  try {
    const text = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
    const value=JSON.parse(text)
    const {v,channel,seq,at,sha256}=value
    if (v !== 2 || channel !== stream || !Number.isSafeInteger(seq) || seq <= 0 || !isEpoch(at)) return null
    if (catalog[seq-101]?.fields.at!==at) return null
    if (pointer && (typeof sha256 !== 'string' || !digestPattern.test(sha256))) return null
    const obj = pointer ? {v,channel,seq,at,sha256} : redact(value)
    if (!obj) return null
    return JSON.stringify(obj) === text ? Object.freeze(obj) : null
  } catch {
    return null
  }
}

async function hash(bytes) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(digest),b => b.toString(16).padStart(2,'0')).join('')
}

export function objectKey(sha256) {
  if (typeof sha256 !== 'string' || !digestPattern.test(sha256)) throw Error('Invalid object digest')
  return 'watch/shift-demo/v2/objects/'+sha256+'.json'
}

// Only the local synthetic fixture generator calls this encoder.
export async function encode(input) {
  const row=redact(input)
  if (!row) throw Error('Unrecognized synthetic receipt')
  const {v,channel,seq,at}=row
  const body=json(row)
  const sha256=await hash(body)
  return {key:objectKey(sha256),body,pointer:json({v,channel,seq,at,sha256})}
}

// clock() supplies UTC epoch milliseconds. load(key) returns bounded raw
// bytes from a caller-owned read-only cache. No remote URL is accepted.
export function createReader(clock,load) {
  let last=null, high=null, issue='empty', latestTime=0, pending=false

  function view() {
    const now=clock()
    const clockOK=isEpoch(now) && now>=latestTime
    if (clockOK) latestTime=now
    const age=clockOK && last ? now-last.at : null
    let reason=issue
    if (!clockOK) reason='clock'
    else if (!reason && now>=last.expiresAt) reason='expired'
    return Object.freeze({last,current:reason ? null : last,age,reason})
  }

  function fail(reason) {
    issue=reason
    return view()
  }

  async function poll(pointerBytes) {
    // Single flight. A concurrent request is declined and never queued.
    if (pending) return view()
    const now=clock()
    if (!isEpoch(now) || now<latestTime) return fail('clock')
    latestTime=now
    if (pointerBytes==null) return fail('disconnected')
    const p=parse(pointerBytes,true)
    if (!p) return fail('pointer')
    if (p.at>now) return fail('future')
    if (high) {
      if (p.seq<high.seq || p.at<high.at) return fail('rollback')
      if (p.seq===high.seq && (p.at!==high.at || p.sha256!==high.sha256)) return fail('conflict')
    }
    // Hold the high-water mark even when a cache misses its referenced object.
    high=p
    if (last && p.seq===last.seq) {
      issue=null
      return view()
    }
    issue='loading'
    pending=true
    try {
      const raw=await load(objectKey(p.sha256))
      if (raw==null) return fail('missing')
      if (!(raw instanceof Uint8Array) || raw.length>512) return fail('invalid')
      // Detach caller-owned bytes before hashing. Buffer.slice shares memory.
      const bytes=new Uint8Array(raw)
      if (await hash(bytes)!==p.sha256) return fail('digest')
      const s=parse(bytes,false)
      if (!s || s.seq!==p.seq || s.at!==p.at) return fail('binding')
      last=Object.freeze({...s,sha256:p.sha256})
      issue=null
      return view()
    } catch {
      return fail('unavailable')
    } finally {
      pending=false
    }
  }
  return Object.freeze({poll,view})
}

// Bounded push adapter. One active lookup and at most one replacement.
// Only canonical pointer bytes may wait in the slot, never a raw source event.
export function makePump(reader) {
  let running=null, next=null, pushed=0, polled=0, replaced=0, peak=0
  async function drain(bytes) {
    try {
      while(true) {
        polled++
        await reader.poll(bytes)
        if (!next) return
        bytes=next
        next=null
      }
    } finally {running=null}
  }
  function push(bytes) {
    if (!parse(bytes,true)) return false
    const copy=new Uint8Array(bytes)
    pushed++
    if (running) {
      if (next) replaced++
      next=copy
      peak=2
    } else {
      peak=Math.max(peak,1)
      running=Promise.resolve().then(()=>drain(copy))
    }
    return true
  }
  return Object.freeze({push,idle:()=>running??Promise.resolve(),
    stats:()=>({pushed,polled,replaced,peak,retained:Number(!!running)+Number(!!next)})})
}
