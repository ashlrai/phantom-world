// SPDX-License-Identifier: MIT
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { synthesize } from '../src/sound.mjs'

function rms(data, rate, a, b) {
  const from = Math.round(a * rate), to = Math.round(b * rate)
  let power = 0
  for (let i = from; i < to; i++) power += data[i] ** 2
  return Math.sqrt(power / (to - from))
}

function strength(data, rate, a, b, hz) {
  const from = Math.round(a * rate), to = Math.round(b * rate)
  let x = 0, y = 0
  for (let i = from; i < to; i++) {
    const phase = 2 * Math.PI * hz * i / rate
    x += data[i] * Math.cos(phase)
    y += data[i] * Math.sin(phase)
  }
  return Math.hypot(x, y) * 2 / (to - from)
}

test('room has a shared transformer, separate air, and no exceptional wrap step', () => {
  const { channels, sampleRate } = synthesize('room')
  assert.equal(channels.length, 2)
  assert.equal(channels[0].length, 12 * sampleRate)
  assert.deepEqual(synthesize('room').channels, channels)
  let difference = 0
  for (const data of channels) {
    let peak = 0, step = 0
    for (let i = 0; i < data.length; i++) {
      peak = Math.max(peak, Math.abs(data[i]))
      if (i) step = Math.max(step, Math.abs(data[i] - data[i - 1]))
      difference += Math.abs(channels[0][i] - channels[1][i])
    }
    assert.ok(peak < 0.1 && step < 0.025)
    assert.ok(Math.abs(data[0] - data.at(-1)) < step)
    assert.ok(strength(data, sampleRate, 0, 12, 55) > 0.02)
    assert.ok(strength(data, sampleRate, 0, 12, 110) > 0.025)
    assert.ok(strength(data, sampleRate, 0, 12, 165) > 0.01)
  }
  assert.ok(difference / (2 * channels[0].length) > 0.004)
})

test('short, deterministic one-shots begin and end at zero with mix headroom', () => {
  let maxMix = 0.1
  for (const [name, seconds] of Object.entries({
    movement: 0.23, blocked: 0.44, verified: 0.69, shift: 0.365,
  })) {
    const { channels, sampleRate } = synthesize(name)
    const [data] = channels
    assert.equal(channels.length, 1)
    assert.equal(data.length, Math.round(seconds * sampleRate))
    assert.equal(Math.abs(data[0]), 0)
    assert.equal(Math.abs(data.at(-1)), 0)
    assert.deepEqual(synthesize(name).channels[0], data)
    const peak = data.reduce((v, x) => Math.max(v, Math.abs(x)), 0)
    assert.ok(peak >= 0.14 && peak < 0.22)
    maxMix += peak
  }
  assert.ok(maxMix < 0.9)
  assert.throws(() => synthesize('claimed'), RangeError)
})

test('one rail tap, two gate impacts, a falling Shift and an ascending check', () => {
  const { channels: [move], sampleRate: r } = synthesize('movement')
  const { channels: [gate] } = synthesize('blocked')
  const { channels: [shift] } = synthesize('shift')
  const { channels: [pass] } = synthesize('verified')
  assert.ok(rms(move, r, 0, 0.03) > 12 * rms(move, r, 0.15, 0.18))
  const valley = rms(gate, r, 0.11, 0.14)
  assert.ok(rms(gate, r, 0, 0.03) > 8 * valley)
  assert.ok(rms(gate, r, 0.15, 0.18) > 8 * valley)
  assert.ok(strength(shift, r, 0.115, 0.15, 376) > strength(shift, r, 0.115, 0.15, 244))
  assert.ok(strength(shift, r, 0.2, 0.26, 244) > strength(shift, r, 0.2, 0.26, 376))
  assert.ok(strength(pass, r, 0, 0.13, 440) > strength(pass, r, 0, 0.13, 660))
  assert.ok(strength(pass, r, 0.16, 0.28, 660) > strength(pass, r, 0.16, 0.28, 440))
})
