// SPDX-License-Identifier: MIT
import { createEvidenceGate } from './evidence.mjs'
import { createMixer } from './sound.mjs'

const touches = {
  shift: [15],
  movement: [7],
  blocked: [18, 58, 18],
  verified: [8, 46, 24],
}

function intentional(event) {
  return typeof Event !== 'undefined' && event instanceof Event &&
    event.isTrusted && event.currentTarget !== null &&
    (event.type === 'click' || (event.type === 'keydown' && !event.repeat &&
      (event.key === 'Enter' || event.key === ' '))) &&
    globalThis.navigator?.userActivation?.isActive !== false
}

export function createSwitchyardFeedback({ scope, onCaption = () => {}, onChange = () => {} }) {
  const consider = createEvidenceGate(scope)
  const doc = globalThis.document
  const nav = globalThis.navigator
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext
  const hidden = () => doc?.hidden === true
  const reduced = () => manualReduce || motion?.matches === true
  const audible = () => status === 'on' && volume > 0 && !hidden() && context?.state === 'running'
  let status = Audio ? 'idle' : 'unsupported'
  let context, mixer, pauseTimer
  let generation = 0
  let volume = 0.58
  let captions = true, manualReduce = false, focus = false, touch = false
  let lastShift = -Infinity, pulseUntil = -Infinity
  let canTouch = !!Audio && typeof nav?.vibrate === 'function'

  function state() {
    return Object.freeze({
      status, volume, audible: audible(), focused: focus, captions, touch, canTouch,
      reducedMotion: reduced(), systemReduced: motion?.matches === true,
    })
  }
  const changed = () => onChange(state())
  function caption(text) {
    if (captions && !hidden()) onCaption(text)
  }
  function cancelTouch() {
    if (pulseUntil > performance.now()) {
      try { nav.vibrate(0) } catch { /* optional hardware */ }
    }
    pulseUntil = -Infinity
  }
  function pulse(kind, now) {
    if (!touch || !canTouch || reduced() || !audible() || now < pulseUntil) return
    try {
      if (nav.vibrate(touches[kind])) {
        pulseUntil = now + touches[kind].reduce((a, b) => a + b, 0)
        return
      }
    } catch { /* A denied output must never prevent captions or sound. */ }
    canTouch = touch = false
    changed()
  }
  function releaseAudio() {
    clearTimeout(pauseTimer)
    const old = context
    context = undefined
    mixer?.dispose()
    mixer = undefined
    if (old) {
      old.onstatechange = null
      if (old.state !== 'closed') {
        try { void old.close().catch(() => {}) } catch { /* already closed */ }
      }
    }
  }
  function silence(next) {
    if (status === 'disposed') return
    generation++
    cancelTouch()
    clearTimeout(pauseTimer)
    const previous = status
    status = next
    if (next === 'muted' && previous === 'on' && context?.state === 'running') {
      mixer.level(0)
      const token = generation
      pauseTimer = setTimeout(() => {
        if (token === generation && context?.state === 'running') {
          void context.suspend().catch(() => {
            if (token === generation) releaseAudio()
          })
        }
      }, 50)
    } else releaseAudio()
    changed()
  }
  async function enable(event) {
    if (status === 'disposed' || status === 'starting' || !Audio || hidden() || !intentional(event)) return false
    if (status === 'on') return true
    clearTimeout(pauseTimer)
    const token = ++generation
    status = 'starting'
    try {
      if (!context || context.state === 'closed') {
        context = new Audio({ latencyHint: 'interactive' })
        context.onstatechange = () => {
          if (status === 'on' && context?.state !== 'running') silence('interrupted')
        }
      }
      // Call resume within the trusted event, before any await or PCM generation.
      const resumed = context.resume()
      changed()
      await resumed
      if (generation !== token) return false
      if (hidden() || context.state !== 'running') {
        silence('interrupted')
        return false
      }
      mixer ??= createMixer(context)
      if (generation !== token) return false
      mixer.focus(focus)
      mixer.level(volume, context.currentTime, 0.16)
      status = 'on'
      changed()
      return true
    } catch {
      if (generation === token) silence('blocked')
      return false
    }
  }
  function mute() {
    if (status === 'on' || status === 'starting') silence('muted')
  }
  function setVolume(value) {
    if (status === 'disposed' || !Number.isFinite(value)) return
    volume = Math.min(1, Math.max(0, value))
    if (volume === 0) cancelTouch()
    if (status === 'on') mixer.level(volume)
    changed()
  }
  function setFocus(enabled) {
    if (typeof enabled !== 'boolean' || status === 'disposed' || hidden() || enabled === focus) return
    focus = enabled
    if (status === 'on') mixer.focus(focus)
    const now = performance.now()
    if (focus) {
      const chime = now - lastShift >= 520
      if (chime) {
        lastShift = now
        if (audible()) {
          mixer.play('shift')
          pulse('shift', now)
        }
      }
      caption(chime ? 'Shift · room recedes · descending tone' : 'Shift · room recedes')
    } else caption('Shift released · room returns')
    changed()
  }
  function observe(event) {
    if (status === 'disposed') return { accepted: false, reason: 'disposed', sounded: false }
    const now = performance.now()
    const cue = consider(event, now)
    if (hidden()) return { accepted: false, reason: 'hidden', sounded: false }
    if (!cue.accepted) return { ...cue, sounded: false }
    const sounded = audible()
    if (sounded) {
      mixer.play(cue.kind, cue.pan)
      pulse(cue.kind, now)
    }
    caption(cue.caption)
    return { ...cue, sounded }
  }
  function setCaptions(enabled) {
    if (status === 'disposed') return
    captions = enabled === true
    if (!captions) onCaption('')
    changed()
  }
  function setTouch(enabled, event) {
    if (status === 'disposed') return false
    if (enabled === true && (!intentional(event) || reduced() || !canTouch || hidden())) return false
    touch = enabled === true
    if (!touch) cancelTouch()
    changed()
    return touch
  }
  function motionChanged() {
    if (reduced()) {
      touch = false
      cancelTouch()
    }
    changed()
  }
  function setReducedMotion(enabled) {
    if (status === 'disposed') return
    manualReduce = enabled === true
    motionChanged()
  }
  function hide() {
    focus = false
    if (status === 'on' || status === 'starting' || status === 'muted') silence('muted-hidden')
    else changed()
    if (captions) onCaption('')
  }
  function visibility() { if (hidden()) hide() }
  function dispose() {
    if (status === 'disposed') return
    doc?.removeEventListener('visibilitychange', visibility)
    globalThis.removeEventListener?.('pagehide', hide)
    motion?.removeEventListener?.('change', motionChanged)
    touch = focus = false
    silence('disposed')
    if (captions) onCaption('')
  }
  doc?.addEventListener('visibilitychange', visibility)
  globalThis.addEventListener?.('pagehide', hide)
  motion?.addEventListener?.('change', motionChanged)
  return Object.freeze({
    state, enable, mute, setVolume, setFocus, observe, setCaptions, setTouch,
    setReducedMotion, dispose,
  })
}
