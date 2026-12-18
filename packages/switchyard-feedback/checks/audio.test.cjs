// SPDX-License-Identifier: MIT
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { read, proof, writeProof, launch } = require('./helpers.cjs')

function waveFile(rate, pcm) {
  const header = Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(pcm.length + 36, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(2, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 4, 28)
  header.writeUInt16LE(4, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

test('native offline mix, Shift envelopes, stereo direction, result tones and mute', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true })
  const requests = []
  page.on('request', req => requests.push(req.url()))
  await page.setContent('<script type="module">' + read('src/sound.mjs') +
    '\nwindow.mix = createMixer</script>')
  await page.waitForFunction(() => typeof window.mix === 'function')
  const { duration, sequence } = await import('../demo/score.mjs')
  const { stats, pcm } = await page.evaluate(async ({ duration, sequence, exportPcm }) => {
    const rate = 48000
    const sample = seconds => Math.round(seconds * rate)
    async function render(seconds, configure) {
      const context = new OfflineAudioContext(2, sample(seconds), rate)
      const mixer = window.mix(context)
      configure(mixer)
      const buffer = await context.startRendering()
      const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
      mixer.dispose()
      return channels
    }
    function baseline(m) {
      m.level(1, 0, 0.16)
      m.level(0, duration - 0.16, 0.16)
    }
    const bed = await render(duration, baseline)
    const mix = await render(duration, m => {
      m.level(1, 0, 0.16)
      for (const event of sequence) {
        if (event.kind === 'shift') m.focus(true, event.at)
        if (event.kind === 'release') m.focus(false, event.at)
        else m.play(event.kind, (event.pan ?? 0) * 0.82, event.at)
      }
      m.level(0, duration - 0.16, 0.16)
    })
    const rapid = await render(1.3, m => {
      m.level(1, 0, 0.16)
      m.focus(true, 0.2)
      m.focus(false, 0.21)
      m.focus(true, 0.23)
      m.focus(false, 0.26)
    })
    const muted = await render(1.1, m => {
      m.level(1, 0, 0.16)
      m.play('verified', 0.1, 0.2)
      m.level(0, 0.24)
      m.level(0.5, 0.38)
    })
    const quiet = await render(0.45, m => {
      m.play('blocked', 0.5, 0.1)
      m.focus(true, 0.14)
    })
    const directions = ['movement', 'blocked', 'verified'].flatMap(kind =>
      [-0.82, 0.82].map(pan => ({ kind, pan })))
    const positioned = await render(5.3, m => {
      m.level(1, 0, 0.16)
      directions.forEach(({ kind, pan }, index) => m.play(kind, pan, 0.4 + 0.8 * index))
    })
    const db = ratio => 20 * Math.log10(Math.max(1e-12, ratio))
    function measure(data, from, to, subtractBed = 0) {
      return data.map((channel, side) => {
        let sum = 0, peak = 0, derivative = 0, previous
        const start = sample(from), end = sample(to)
        for (let i = start; i < end; i++) {
          const x = channel[i] - subtractBed * bed[side][i]
          sum += x * x
          peak = Math.max(peak, Math.abs(x))
          if (previous !== undefined) derivative = Math.max(derivative, Math.abs(x - previous))
          previous = x
        }
        return { peak, rms: Math.sqrt(sum / (end - start)), derivative }
      })
    }
    const gain = (data, a, b) => measure(data, a, b).map((value, index) =>
      db(value.rms / measure(bed, a, b)[index].rms))
    function stereo(a, b, background) {
      const [l, r] = measure(mix, a, b, background)
      return db(l.rms / r.rms)
    }
    function tone(a, b, f) {
      const start = sample(a), end = sample(b)
      let re = 0, im = 0
      for (let i = start; i < end; i++) {
        const s = mix[0][i] - bed[0][i]
        const phase = 2 * Math.PI * f * i / rate
        re += s * Math.cos(phase)
        im += s * Math.sin(phase)
      }
      return Math.hypot(re, im) / (end - start)
    }
    const stats = {
      rate, duration, program: measure(mix, 0, duration),
      room: measure(bed, 0.3, 1.5), shiftDb: gain(mix, 2.1, 2.7),
      recoveredDb: gain(mix, 4.2, 4.75),
      quickTapDb: gain(rapid, 0.32, 0.41), quickRecoveryDb: gain(rapid, 1, 1.27),
      rapidMaxStep: measure(rapid, 0.17, 1.1).map(m => m.derivative),
      moveLeftDb: stereo(2.8, 3.04, 0.05), gateLeftDb: stereo(4.85, 5.31, 1),
      passLeftDb: stereo(6.75, 7.45, 1),
      directionChecks: directions.map(({ kind, pan }, i) => {
        const at = 0.4 + i * 0.8
        const [l, r] = measure(positioned, at, at + 0.2, 1)
        return { kind, pan, leftOverRightDb: db(l.rms / r.rms) }
      }),
      firstNote440over660Db: db(tone(6.76, 6.88, 440) / tone(6.76, 6.88, 660)),
      secondNote660over440Db: db(tone(6.9, 7.05, 660) / tone(6.9, 7.05, 440)),
      zeroGainPeak: measure(quiet, 0, 0.45).map(m => m.peak),
      mutedPeak: measure(muted, 0.27, 0.375).map(m => m.peak),
      resumedResidual: measure(muted, 0.42, 0.8, 0.5).map(m => m.peak),
    }
    // Serialize only the deterministic offline render, never a device stream.
    let pcm
    if (exportPcm) {
      const bytes = new Uint8Array(mix[0].length * 4)
      const view = new DataView(bytes.buffer)
      for (let i = 0; i < mix[0].length; i++) {
        for (let j = 0; j < 2; j++) view.setInt16(4 * i + j * 2, Math.round(mix[j][i] * 32767), true)
      }
      let binary = ''
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
      }
      pcm = btoa(binary)
    }
    return { stats, pcm }
  }, { duration, sequence, exportPcm: !!proof })
  const report = { browser: browser.version(), ...stats, requests: requests.length }
  t.diagnostic(JSON.stringify(report, (key, v) => typeof v === 'number' ? +v.toFixed(5) : v))
  assert.deepEqual(requests, [])
  for (const ch of stats.program) assert.ok(ch.peak > 0.12 && ch.peak < 0.45 && ch.rms > 0.01)
  for (const value of [...stats.shiftDb, ...stats.quickTapDb]) assert.ok(Math.abs(value + 26.02) < 0.05)
  for (const value of [...stats.recoveredDb, ...stats.quickRecoveryDb]) assert.ok(Math.abs(value) < 0.01)
  for (const value of stats.rapidMaxStep) assert.ok(value < 0.03)
  assert.ok(stats.moveLeftDb > 12)
  assert.ok(stats.gateLeftDb < -12)
  assert.ok(Math.abs(stats.passLeftDb) < 0.05)
  for (const p of stats.directionChecks) assert.ok(p.leftOverRightDb * -Math.sign(p.pan) > 15)
  assert.ok(stats.firstNote440over660Db > 15)
  assert.ok(stats.secondNote660over440Db > 5)
  assert.deepEqual(stats.zeroGainPeak, [0, 0])
  assert.deepEqual(stats.mutedPeak, [0, 0])
  for (const peak of stats.resumedResidual) assert.ok(peak < 1e-6)
  writeProof('audio-metrics.json', JSON.stringify(report, null, 2) + '\n')
  if (pcm) writeProof('switchyard-rehearsal.wav', waveFile(stats.rate, Buffer.from(pcm, 'base64')))
})
