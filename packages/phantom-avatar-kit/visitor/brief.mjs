// SPDX-License-Identifier: MIT
// Only the local sample is bundled. The injection contract takes text and
// denial callbacks. It never handles audio, requests a device or opens a URL.
export function sampleSource(text) {
  return { stop:()=>text('Compare these plates and flag any broken gate.'), cancel(){} }
}

export function dictation(start,insert,report) {
  let active=null
  function cancel() {
    const old=active
    active=null
    if (old) {
      try { old.source?.cancel() } catch { /* Cancellation still invalidates the callback. */ }
      report('Canceled. Draft unchanged.',false)
    }
  }
  function press() {
    if (active) return
    const current={released:false}
    active=current
    function denied() {
      if (active!==current) return
      active=null
      report('Voice unavailable or denied. Type your request instead.',false)
    }
    function transcript(text) {
      if (active!==current || !current.released) return
      active=null
      if (typeof text!=='string' || !text.trim()) return report('No transcript. Type instead.',false)
      insert(text.trim().slice(0,140))
      report('Sample added. Edit and review it before deciding.',false)
    }
    report('Listening to sample only. Release or press Stop.',true)
    try { current.source=start(transcript,denied) } catch { denied() }
  }
  function stop() {
    if (!active || active.released) return
    active.released=true
    try { active.source.stop() }
    catch { cancel() }
  }
  return {press,stop,cancel}
}

function setupBrief(invalidate,start=sampleSource) {
  const draft=byId('draft'), target=byId('address'), talk=byId('talk')
  const note=byId('listening')
  const button=byId('stopTalk')
  const mic=dictation(start,text=>{
    draft.value=[draft.value.trim(),text].filter(Boolean).join(' ').slice(0,140)
    invalidate()
  },(message,on)=>{
    note.textContent=message
    talk.setAttribute('aria-pressed',String(on))
    button.hidden=!on
    byId('run').disabled=on
    byId('reviewExport').disabled=on
  })
  function clear() {
    mic.cancel()
    draft.value=''
    note.textContent=''
    byId('request').textContent=''
  }
  function reset() {
    clear()
    target.value=byId('desk').hidden?'chief':'stamp-01'
    target.options[0].textContent=byId('proxyName').textContent+' · Chief proxy'
  }
  target.onchange=()=>{
    clear()
    invalidate(true)
    note.textContent='Recipient changed. Start a fresh draft.'
  }
  draft.oninput=()=>{
    mic.cancel()
    note.textContent=''
    invalidate()
  }
  function begin() {
    invalidate()
    mic.press()
  }
  talk.onpointerdown=e=>{
    if (e.button!==0 || !e.isPrimary) return
    talk.setPointerCapture(e.pointerId)
    begin()
  }
  talk.onpointerup=e=>{ if (e.isPrimary) mic.stop() }
  talk.onpointercancel=mic.cancel
  talk.onlostpointercapture=mic.cancel
  talk.onkeydown=e=>{
    if (e.key===' ' || e.key==='Enter') {
      e.preventDefault()
      if (!e.repeat) begin()
    }
  }
  talk.onkeyup=e=>{
    if (e.key===' ' || e.key==='Enter') {
      e.preventDefault()
      mic.stop()
    }
  }
  // Assistive activation can dispatch a click without pointer events.
  talk.onclick=e=>{ if (e.detail===0) begin() }
  button.onclick=()=>{mic.stop();talk.focus()}
  window.addEventListener('blur',mic.cancel)
  byId('cancelDraft').onclick=()=>{
    clear()
    invalidate()
    draft.focus()
    note.textContent='Draft canceled. Nothing ran.'
  }
  return {reset,clear,read:()=>({address:target.value,request:draft.value.trim()})}
}
