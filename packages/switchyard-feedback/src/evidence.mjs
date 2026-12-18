// SPDX-License-Identifier: MIT
// Consume an already validated, read-only projection. This is a presentation
// filter, never an evidence verifier. It emits no work or world events.
const cueRules = Object.freeze({
  movement: { gap: 850, text: 'Movement observed · rail tap' },
  blocked:  { gap: 1800, text: 'Gate blocked · double knock' },
  verified: { gap: 2000, text: 'Check passed on this revision · rising bell' },
})

function token(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 160 && value.trim() === value
}

export function createEvidenceGate({ mode, sourceId, runId, revision }) {
  if (!['public', 'rehearsal'].includes(mode) || ![sourceId, runId, revision].every(token)) {
    throw new TypeError('A mode, sourceId, runId and revision are required')
  }
  let sequence = -1
  const seen = new Set()
  const last = { movement: -Infinity, blocked: -Infinity, verified: -Infinity }
  const skip = reason => ({ accepted: false, reason })

  return function consider(event, nowMs) {
    if (!event || event.mode !== mode || event.sourceId !== sourceId ||
        event.runId !== runId || event.revision !== revision) return skip('different scope')
    const { kind, id, seq, observedAtMs, pan } = event
    if (typeof kind !== 'string' || !Object.hasOwn(cueRules, kind) || !token(id) ||
        !Number.isSafeInteger(seq) || seq < 0 ||
        (pan !== undefined && (!Number.isFinite(pan) || Math.abs(pan) > 1))) {
      return skip('invalid observation')
    }
    if (seq <= sequence || seen.has(id)) return skip('duplicate or out of order')
    // Consume suppressed transitions too. Never queue a belated sound.
    sequence = seq
    seen.add(id)
    if (seen.size > 256) seen.delete(seen.values().next().value)
    if (event.fresh !== true || !Number.isFinite(observedAtMs) ||
        !Number.isFinite(nowMs) || observedAtMs < 0 || observedAtMs > nowMs ||
        nowMs - observedAtMs > 1500) return skip('stale or missing evidence')
    if (kind === 'movement' && (event.basis !== 'observed' ||
        !token(event.from) || !token(event.to) || event.from === event.to)) {
      return skip('no observed movement')
    }
    if (kind === 'blocked' && (event.basis !== 'observed' || !token(event.gateId) ||
        event.wasBlocked !== false || event.blocked !== true)) return skip('no new block')
    if (kind === 'verified' && (event.basis !== 'verified' || !token(event.checkId) ||
        event.result !== 'passed' || event.testedRevision !== revision)) {
      return skip('no verified pass for this revision')
    }
    const rule = cueRules[kind]
    // A check can displace chatter. Lower-priority cues never mask its tail.
    if (nowMs - last[kind] < rule.gap || nowMs - last.verified < 750 ||
        (kind === 'movement' && nowMs - last.blocked < 600)) return skip('cooldown')
    last[kind] = nowMs
    const side = pan === undefined ? '' : pan < -0.2 ? 'left' : pan > 0.2 ? 'right' : 'center'
    const label = mode === 'rehearsal' ? 'Rehearsal' : 'Public evidence'
    return {
      accepted: true, kind, pan: (pan ?? 0) * 0.82, side,
      caption: [label, rule.text, side].filter(Boolean).join(' · '),
    }
  }
}
