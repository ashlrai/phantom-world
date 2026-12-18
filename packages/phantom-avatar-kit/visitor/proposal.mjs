// SPDX-License-Identifier: MIT
// Export-only synthetic proposal. The worker ID is separate from every
// callsign, role, tint and leader. Scope follows Factory Workshop v1.
export const workshopSamples = Object.freeze(['loom-demo/beacon','loom-demo/parcel','loom-demo/spindle'])

export function createProposalReview() {
  let pending=null
  function cancel() { pending=null }
  function preview(workerId,sample,transcript) {
    cancel()
    if (workerId!=='stamp-01' || !workshopSamples.includes(sample) ||
        typeof transcript!=='string' || !transcript.trim() || transcript.length>140 ||
        !transcript.isWellFormed()) return null
    const payload = {
      kind:'world-workshop-proposal', version:1, workerId,
      scope:{repositories:[sample]}, transcript,
    }
    pending=Object.freeze({workerId,sample,transcript,json:JSON.stringify(payload,null,2)+'\n'})
    return pending
  }
  function take(review,workerId,sample,transcript) {
    if (!pending || review!==pending) return null
    cancel()
    if (workerId!==review.workerId || sample!==review.sample || transcript!==review.transcript) return null
    return review.json
  }
  return {preview,take,cancel}
}

function setupWorkshop(brief,dismiss) {
  const slot=byId('workshopScope')
  const review=createProposalReview()
  const status=byId('exportStatus')
  const preview=byId('proposalText')
  let ticket=null
  for (const sample of workshopSamples) slot.add(new Option(sample,sample))
  function invalidate(message='') {
    review.cancel()
    ticket=null
    preview.value=''
    byId('exportReview').hidden=true
    status.textContent=message
  }
  function reset() {
    invalidate()
    slot.selectedIndex=0
    byId('workshopExport').hidden=brief.read().address!=='stamp-01'
  }
  slot.onchange=()=>{dismiss();invalidate()}
  byId('reviewExport').onclick=()=>{
    dismiss()
    invalidate()
    const {address,request}=brief.read()
    ticket=review.preview(address,slot.value,request)
    if (!ticket) {
      status.textContent='Select Stamp 01, one sample and a short nonempty outcome.'
      return
    }
    preview.value=ticket.json
    byId('exportReview').hidden=false
    preview.setSelectionRange(0,0)
    preview.focus()
    preview.scrollTop=0
  }
  byId('cancelExport').onclick=()=>{
    invalidate('Review canceled. Nothing saved.')
    byId('reviewExport').focus()
  }
  byId('exportJson').onclick=()=>{
    const {address,request}=brief.read()
    const json=review.take(ticket,address,slot.value,request)
    if (!json || json!==preview.value) return invalidate('Brief changed. Review again.')
    // This explicit local download is the only handoff. No remote sender.
    const url=URL.createObjectURL(new Blob([json],{type:'application/json'}))
    try {
      const link=document.createElement('a')
      link.href=url
      link.download='workshop-proposal.json'
      link.click()
      invalidate('Download requested. Nothing was sent or run.')
      byId('reviewExport').focus()
    } finally { setTimeout(()=>URL.revokeObjectURL(url),1000) }
  }
  return {reset,invalidate}
}
