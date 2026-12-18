// SPDX-License-Identifier: MIT
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createSwitchyardFeedback } from '../src/feedback.mjs'

const scope = { mode: 'rehearsal', sourceId: 'sample', runId: 'run', revision: 'A' }
const movement = () => ({
  ...scope, id: 'm1', seq: 1, fresh: true, observedAtMs: performance.now(),
  kind: 'movement', basis: 'observed', from: 'a', to: 'b',
})

test('caption-only hosts receive accepted events with no device and cannot synthesize a gesture', async () => {
  const captions = []
  const kit = createSwitchyardFeedback({ scope, onCaption: text => captions.push(text) })
  assert.equal(kit.state().status, 'unsupported')
  assert.equal(kit.state().audible, false)
  assert.equal(await kit.enable(new Event('click')), false)
  assert.equal(kit.setTouch(true, { type: 'click', isTrusted: true }), false)
  assert.equal(kit.observe(movement()).sounded, false)
  assert.deepEqual(captions, ['Rehearsal · Movement observed · rail tap'])
  kit.observe(movement())
  assert.equal(captions.length, 1)
  kit.setCaptions(false)
  assert.equal(captions.at(-1), '')
  kit.setFocus(true)
  kit.setFocus(false)
  assert.equal(captions.length, 2)
  kit.dispose()
})

test('idempotent Shift, rapid re-entry, bounded controls and disposal', () => {
  const captions = []
  const kit = createSwitchyardFeedback({ scope, onCaption: text => captions.push(text) })
  kit.setFocus(true)
  kit.setFocus(true)
  assert.equal(captions.length, 1)
  kit.setFocus(false)
  kit.setFocus(true)
  assert.equal(captions.length, 3)
  assert.equal(captions.at(-1), 'Shift · room recedes')
  kit.setVolume(5)
  assert.equal(kit.state().volume, 1)
  kit.setVolume(NaN)
  assert.equal(kit.state().volume, 1)
  kit.setVolume(-2)
  assert.equal(kit.state().volume, 0)
  kit.setReducedMotion(true)
  assert.ok(kit.state().reducedMotion)
  kit.dispose()
  kit.dispose()
  kit.setVolume(0.5)
  kit.setFocus(true)
  assert.equal(kit.state().status, 'disposed')
  assert.equal(kit.state().volume, 0)
  assert.equal(kit.state().focused, false)
  assert.equal(kit.observe(movement()).accepted, false)
  assert.equal(captions.at(-1), '')
  assert.equal(captions.length, 4)
})

test('offline artifact pins script and style and has no external assets or capture APIs', () => {
  const html = readFileSync(new URL('../switchyard.html', import.meta.url), 'utf8')
  for (const match of [/<script type="module">([\s\S]*?)<\/script>/, /<style>([\s\S]*?)<\/style>/]) {
    const code = html.match(match)[1]
    const digest = createHash('sha256').update(code).digest('base64')
    assert.ok(html.includes("'sha256-" + digest + "'"))
  }
  assert.match(html, /connect-src 'none'/)
  assert.match(html, /default-src 'none'/)
  assert.doesNotMatch(html, /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|MediaRecorder|getUserMedia|getDisplayMedia|speechSynthesis|SpeechRecognition|createMediaStreamSource|localStorage|sessionStorage|indexedDB)\b/)
  assert.doesNotMatch(html, /\b(?:src|href)="(?!#)|@import|url\(/)
  assert.match(html, /MIT License/)
})
