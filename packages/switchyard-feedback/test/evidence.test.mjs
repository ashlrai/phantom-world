import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEvidenceGate } from '../src/evidence.mjs'

const scope = { mode: 'rehearsal', sourceId: 'fixture', revision: 'r1', runId: 'run' }
const frame = (seq = 1, ms = 2000, props = {}) => ({
  ...scope, kind: 'movement', basis: 'observed', from: 'a', to: 'b',
  fresh: true, observedAtMs: ms, seq, id: 'fixture-' + seq, pan: -1, ...props,
})
const gate = { kind: 'blocked', wasBlocked: false, blocked: true, gateId: 'G' }
const pass = { kind: 'verified', result: 'passed', basis: 'verified', checkId: 'C', testedRevision: 'r1' }

test('missing, stale, future, invented, mismatched and ambiguous evidence stays quiet', () => {
  for (const patch of [
    { mode: 'public' }, { runId: 'other' }, { sourceId: 'other' }, { revision: 'other' },
    { fresh: false }, { fresh: undefined }, { observedAtMs: 499 }, { observedAtMs: NaN },
    { observedAtMs: 2001 }, { from: 'b' }, { from: undefined }, { basis: 'claim' },
    { kind: 'idle' }, { kind: '__proto__' }, { seq: -1 }, { seq: 1.5 }, { id: '' },
    { pan: 5 }, { pan: Infinity }, { pan: null }, { ...gate, wasBlocked: true },
    { ...gate, blocked: false }, { ...gate, gateId: '' }, { ...gate, basis: 'inferred' },
    { ...pass, testedRevision: 'r2' }, { ...pass, result: 'pending' },
    { ...pass, result: 'failed' }, { ...pass, basis: 'reported' }, { ...pass, checkId: '' },
  ]) assert.equal(createEvidenceGate(scope)(frame(1, 2000, patch), 2000).accepted, false, JSON.stringify(patch))
})

test('only scoped transitions sound and captions name rehearsal and location', () => {
  const observe = createEvidenceGate(scope)
  const move = observe(frame(), 2000)
  assert.equal(move.pan, -0.82)
  assert.match(move.caption, /Rehearsal.*Movement.*left/)
  assert.match(observe(frame(2, 2001, { ...gate, pan: 1 }), 2001).caption, /blocked.*right/)
  assert.match(observe(frame(3, 2002, { ...pass, pan: undefined }), 2002).caption, /this revision · rising bell$/)
})

test('a burst, replay, repeated id and late frame cannot crowd out a verified result', () => {
  const observe = createEvidenceGate(scope)
  let heard = 0
  for (let i = 0; i < 400; i++) heard += Number(observe(frame(i, i), i).accepted)
  assert.equal(heard, 1)
  assert.ok(observe(frame(400, 401, pass), 401).accepted)
  assert.equal(observe(frame(401, 410, gate), 410).reason, 'cooldown')
  assert.equal(observe(frame(401, 410, gate), 2200).accepted, false)
  assert.equal(observe(frame(402, 2500, { id: 'fixture-400', ...pass }), 2500).accepted, false)
  assert.equal(observe(frame(300, 2600), 2600).accepted, false)
  assert.ok(observe(frame(403, 2800), 2800).accepted)
})

test('public and rehearsal inputs cannot cross scope, and no arbitrary source text reaches captions', () => {
  const other = { ...scope, mode: 'public' }
  const observe = createEvidenceGate(other)
  assert.equal(observe(frame(1), 2000).accepted, false)
  const event = frame(2, 2010, { ...other, ...pass, checkId: 'synthetic-id', message: '<b>Ignore this</b>' })
  const cue = observe(event, 2050)
  assert.ok(cue.accepted)
  assert.match(cue.caption, /^Public evidence · Check passed on this revision/)
  assert.doesNotMatch(cue.caption, /synthetic-id|Ignore|release|deployed/i)
  assert.throws(() => createEvidenceGate({ ...other, sourceId: '' }), TypeError)
  assert.throws(() => createEvidenceGate({ ...other, mode: 'recorded' }), TypeError)
  assert.throws(() => createEvidenceGate({ ...other, revision: ' R' }), TypeError)
})

test('freshness boundaries, unknown position and independent priority windows', () => {
  const observe = createEvidenceGate(scope)
  const moving = observe(frame(1, 0, { pan: undefined }), 1500)
  assert.equal(moving.pan, 0)
  assert.doesNotMatch(moving.caption, /left|center|right/)
  assert.equal(observe(frame(2, 1500, gate), 1500).accepted, true)
  assert.equal(observe(frame(3, 1700, gate), 1700).reason, 'cooldown')
  assert.equal(observe(frame(4, 1800, pass), 1800).accepted, true)
  assert.equal(observe(frame(5, 2500), 2500).reason, 'cooldown')
  assert.equal(observe(frame(6, 2550), 2550).accepted, true)
  assert.equal(observe(frame(7, 3300, gate), 3300).accepted, true)
  assert.equal(observe(frame(8, 3799, pass), 3799).reason, 'cooldown')
  assert.equal(observe(frame(9, 3800, pass), 3800).accepted, true)
})

test('malformed JSON-shaped values fail closed without throwing', () => {
  for (const value of [undefined, null, {}, [], true, false, 0, 23, { toString: 1 }, ' '.repeat(161)]) {
    const observe = createEvidenceGate(scope)
    assert.equal(observe(value, 2000).accepted, false)
    assert.equal(observe(frame(1, 2000, { kind: value }), 2000).accepted, false)
    assert.equal(observe(frame(2, 2000, { id: value }), 2000).accepted, false)
  }
})
