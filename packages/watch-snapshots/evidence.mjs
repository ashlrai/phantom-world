// The allowlist is the entire synthetic publication contract. No original
// message, metadata bag, repository path or arbitrary URL crosses this boundary.
export const epoch = Date.UTC(2030,0,1,8)
export const lifetime = 12000
export const duration = 72
const stages = [
  [0, 'draft', 'Change proposed', 'A proposed change has a receipt. No checks are recorded yet.'],
  [6, 'queue', 'Check queued', 'A queue receipt records the request. Execution is unknown.'],
  [22, 'start', 'Check started', 'A start time is recorded for the synthetic check. Its outcome is unknown.'],
  [25, 'review', 'Review requested', 'A request for review does not establish a decision.'],
  [38, 'result', 'One check passed', 'Only this example check has a result. Other checks and publication are unknown.'],
  [55, 'revision', 'Revision proposed', 'The new revision has no check result here. The earlier result belongs to the previous revision.']
]
export const catalog = Object.freeze(stages.map(([offset,kind,title,detail],i)=>{
  const at=epoch+offset*1000
  const seq=101+i
  const fields=Object.freeze({v:2,channel:'shift-demo',seq,at,source:'synthetic',
    receipt:'PHM-DEMO-'+seq,expiresAt:at+lifetime,kind})
  return Object.freeze({fields,title,detail})
}))

export function redact(value) {
  if (!value || typeof value!=='object' || Array.isArray(value)) return null
  // Only own data properties qualify. Never invoke a caller's formatting hooks.
  const get=key=>Object.getOwnPropertyDescriptor(value,key)?.value
  const seq=get('seq')
  if (!Number.isSafeInteger(seq)) return null
  const row=catalog[seq-101]?.fields
  if (!row || !Object.keys(row).every(key=>get(key)===row[key])) return null
  return row
}

export function checkpoint(second) {
  if(!Number.isInteger(second)||second<0||second>duration)throw RangeError('Invalid replay position')
  return 'shift-v2@'+second
}
export function restore(value) {
  if(typeof value!=='string'||!/^shift-v2@(0|[1-9][0-9]?)$/.test(value))return null
  const n=Number(value.slice(9))
  return n<=duration?n:null
}

// The old automatic save was a bare checkpoint. Only a dated, explicit
// bookmark is eligible for resume. Expiry limits use, not storage retention.
export function bookmark(second,now) {
  return checkpoint(second)+'|'+now
}
export function readBookmark(value,now) {
  if(typeof value!=='string'||value.length>25||!Number.isSafeInteger(now))return null
  const [point,savedAt,...extra]=value.split('|')
  if(extra.length||!/^[1-9]\d{12}$/.test(savedAt))return null
  const age=now-Number(savedAt)
  return age>=0 && age<86400000 ? restore(point) : null
}
