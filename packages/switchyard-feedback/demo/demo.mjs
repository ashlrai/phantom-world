// SPDX-License-Identifier: MIT
import { createSwitchyardFeedback } from '../src/feedback.mjs'
import { sequence, duration } from './score.mjs'

const $ = id => document.getElementById(id)
const all = selector => document.querySelectorAll(selector)
const scope = { mode: 'rehearsal', sourceId: 'sample', runId: 'demo', revision: 'R1' }
let pan = 0, seq = 0, latched = false, held = new Set()
let timer, raf, playing = false, startedAt = 0
const keys = { movement: $('move'), blocked: $('gate'), verified: $('check') }
const labels = {
  idle: 'Sound off', starting: 'Starting', muted: 'Muted', blocked: 'Audio blocked',
  'muted-hidden': 'Muted', interrupted: 'Paused', unsupported: 'No audio API', disposed: 'Closed',
}
const feedback = createSwitchyardFeedback({
  scope, onCaption: text => { $('caption').textContent = text }, onChange: render,
})

function render(state) {
  const on = state.status === 'on' || state.status === 'starting'
  const silent = !state.audible
  $('sound').disabled = state.status === 'unsupported'
  $('sound').classList.toggle('on', on)
  $('sound').querySelector('span').textContent = on ? 'Mute' :
    state.status === 'unsupported' ? 'Audio unavailable' :
    state.status === 'blocked' ? 'Retry sound' : 'Enable sound'
  $('speakerIcon').setAttribute('href', on ? '#silent' : '#speaker')
  $('status').textContent = labels[state.status] ??
    (silent ? 'Volume zero' : state.focused ? 'Room −26 dB' : 'Room on')
  $('status').classList.toggle('live', !silent)
  $('level').textContent = Math.round(state.volume * 100) + '%'
  $('volume').value = Math.round(state.volume * 100)
  $('shift').setAttribute('aria-pressed', state.focused)
  $('shiftHint').textContent = state.focused ? (latched ? 'Tap to release' : 'Held') : 'Tap to hold'
  $('captions').setAttribute('aria-checked', state.captions)
  $('captionRow').hidden = !state.captions
  $('reduce').setAttribute('aria-checked', state.reducedMotion)
  $('reduce').disabled = state.systemReduced
  $('touch').setAttribute('aria-checked', state.touch)
  $('touch').disabled = state.reducedMotion || !state.canTouch
  $('touchHelp').textContent = state.reducedMotion ? 'Reduced motion disables pulses and the playhead.' :
    !state.canTouch ? 'Vibration unavailable here.' :
    state.touch ? 'Pulses follow audible cues on supported devices.' :
    'Optional pulses on supported devices.'
  if (state.reducedMotion) $('cursor').classList.remove('active')
}
render(feedback.state())

$('sound').addEventListener('click', async event => {
  const status = feedback.state().status
  if (status === 'on' || status === 'starting') feedback.mute()
  else if (await feedback.enable(event)) {
    if (feedback.state().captions) $('caption').textContent = feedback.state().focused ?
      'Shift · transformer and air recede' : 'Room tone · transformer hum and air through steel'
  }
})
$('volume').addEventListener('input', event => feedback.setVolume(event.target.valueAsNumber / 100))
$('touch').addEventListener('click', event => feedback.setTouch(!feedback.state().touch, event))
$('reduce').addEventListener('click', () => feedback.setReducedMotion(!feedback.state().reducedMotion))
$('captions').addEventListener('click', () => {
  feedback.setCaptions(!feedback.state().captions)
  if (feedback.state().captions) $('caption').textContent = 'Captions on.'
})
for (const button of all('[data-position]')) button.addEventListener('click', () => {
  pan = Number(button.dataset.position)
  for (const pos of all('[data-position]')) pos.setAttribute('aria-pressed', pos === button)
})

function synthetic(kind, position, patch = {}) {
  const fields = {
    movement: { basis: 'observed', from: 'A', to: 'B' },
    blocked: { basis: 'observed', gateId: 'door', wasBlocked: false, blocked: true },
    verified: { basis: 'verified', result: 'passed', checkId: 'sample', testedRevision: 'R1' },
  }
  seq += 1
  return {
    ...scope, id: 'example-' + seq, seq, fresh: true, observedAtMs: performance.now(),
    kind, pan: position, ...fields[kind], ...patch,
  }
}
function highlight(selected) {
  for (const [kind, key] of Object.entries(keys)) key.classList.toggle('active', selected === kind)
}
function trigger(kind, position) {
  const cue = feedback.observe(synthetic(kind, position))
  if (cue.reason === 'hidden') return
  if (!cue.accepted) {
    highlight('')
    $('report').textContent = 'Quiet · ' + cue.reason + '. Repeated cues are limited.'
    return
  }
  highlight(kind)
  $('report').textContent = 'Last rehearsal cue · ' + keys[kind].querySelector('strong').textContent +
    ' · ' + cue.side
}
for (const key of Object.values(keys)) key.addEventListener('click', () => {
  stopSequence()
  trigger(key.dataset.cue, pan)
})
function focusInput() {
  highlight('')
  feedback.setFocus(latched || held.size > 0)
  render(feedback.state())
  $('report').textContent = feedback.state().focused ?
    'Shift held · the room drops by 26 dB. Evidence cues stay clear.' : 'Shift released · the room returns.'
}
$('shift').addEventListener('click', () => {
  stopSequence()
  latched = !latched
  focusInput()
})
window.addEventListener('keydown', e => {
  if (e.key !== 'Shift' || e.repeat || e.isComposing) return
  stopSequence()
  held.add(e.code)
  focusInput()
})
window.addEventListener('keyup', e => {
  if (e.key === 'Shift' && held.delete(e.code)) focusInput()
})
function clearInput() {
  const wasActive = playing || feedback.state().focused
  stopSequence()
  latched = false
  held.clear()
  feedback.setFocus(false)
  highlight('')
  if (wasActive) $('report').textContent = 'Rehearsal paused. Shift released.'
}
window.addEventListener('blur', clearInput)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearInput()
  else if (feedback.state().captions && !$('caption').textContent) {
    $('caption').textContent = 'Rehearsal paused. Try a cue or enable sound.'
  }
})
window.addEventListener('pagehide', clearInput)

function markTransport() {
  $('sequence').querySelector('span').textContent = playing ? 'Stop sequence' : 'Play 8.5 s sequence'
  $('sequence').querySelector('use').setAttribute('href', playing ? '#stop' : '#play')
}
function stopSequence() {
  if (!playing) return
  clearTimeout(timer)
  cancelAnimationFrame(raf)
  playing = false
  markTransport()
  $('cursor').classList.remove('active')
  feedback.setFocus(false)
  highlight('')
  $('report').textContent = 'Sequence stopped. The room control is independent.'
}
function plotTime() {
  if (!playing || feedback.state().reducedMotion) return
  const x = Math.min(1020, (performance.now() - startedAt) * 1.02 / duration)
  $('cursor').setAttribute('x1', x)
  $('cursor').setAttribute('x2', x)
  $('cursor').classList.add('active')
  raf = requestAnimationFrame(plotTime)
}
$('sequence').addEventListener('click', () => {
  if (playing) return stopSequence()
  clearInput()
  playing = true
  markTransport()
  startedAt = performance.now()
  $('report').textContent = 'Rehearsal sequence · fixed positions, left to right to center.'
  if (feedback.state().captions) $('caption').textContent = 'Room tone · transformer hum and air through steel'
  plotTime()
  function step(index) {
    const item = sequence[index]
    const due = startedAt + (item?.at ?? duration) * 1000
    timer = setTimeout(() => {
      if (!playing) return
      if (!item || document.hidden || performance.now() - due > 250) {
        stopSequence()
        if (!item) $('report').textContent = 'Sequence complete. The room control is independent.'
        return
      }
      if (item.kind === 'shift' || item.kind === 'release') {
        highlight('')
        feedback.setFocus(item.kind === 'shift')
      } else trigger(item.kind, item.pan)
      step(index + 1)
    }, Math.max(0, due - performance.now()))
  }
  step(0)
})

for (const button of all('[data-probe]')) button.addEventListener('click', () => {
  stopSequence()
  const [kind, patch] = {
    claim: ['movement', { basis: 'claim' }],
    stale: ['movement', { fresh: false }],
    revision: ['verified', { testedRevision: 'R0' }],
    reported: ['verified', { basis: 'reported' }],
  }[button.dataset.probe]
  const cue = feedback.observe(synthetic(kind, pan, patch))
  $('probeResult').textContent = button.textContent + ' · ' +
    (cue.accepted ? 'Unexpected cue' : 'Suppressed · ' + cue.reason)
})
