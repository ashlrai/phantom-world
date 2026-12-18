// SPDX-License-Identifier: MIT
// All timbres are original, synthesized locally. No assets, inputs or timers.
const TAU = Math.PI * 2
const RATE = 24000
const LOOP_SECONDS = 12
export const SHIFT_GAIN = 0.05
export const DROP_SECONDS = 0.072
export const RECOVER_SECONDS = 0.54
const MINIMUM_DIP_SECONDS = 0.19

function randomSource(seed) {
  let state = seed
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return state / 2147483648
  }
}

// One transformer, two slightly detuned steel spans. Each oscillator completes
// whole cycles over the loop. The fan is a pair of independent bands of air.
function room() {
  // This is the only large buffer. Interpolate a sine table so a first
  // gesture does not have to evaluate millions of trigonometric functions.
  const wave = Float32Array.from({ length: 8192 }, (_, i) => Math.sin(TAU * i / 8192))
  function sine(radians) {
    const f = radians * (8192 / TAU)
    const i = Math.floor(f)
    const a = wave[i & 8191]
    return a + (wave[(i + 1) & 8191] - a) * (f - i)
  }
  const n = RATE * LOOP_SECONDS
  const overlap = Math.round(RATE * 0.23)
  const channels = [new Float32Array(n), new Float32Array(n)]
  const noise = randomSource(0x7161696c)
  for (const [index, samples] of channels.entries()) {
    const side = index ? 1 : -1
    let wind = 0, duct = 0, mesh = 0
    for (let i = 0; i < n + overlap; i++) {
      const white = noise()
      wind += 0.094 * (white - wind)
      duct += 0.024 * (white - duct)
      mesh += 0.39 * (white - mesh)
      const phase = TAU * i / n
      const air = (wind - duct) * (0.072 + 0.015 * sine(phase * 3 + side)) +
                  (mesh - wind) * 0.007
      if (i < n) samples[i] = air
      else {
        const j = i - n
        const theta = 0.25 * TAU * j / overlap
        samples[j] = air * Math.cos(theta) + samples[j] * Math.sin(theta)
      }
    }
    for (let i = 0; i < n; i++) {
      const t = TAU * i / RATE
      const sway = sine(t / LOOP_SECONDS + side * 0.6)
      samples[i] +=
        (0.024 + 0.002 * sway) * sine(t * 55) +
        0.029 * sine(t * 110 + 0.8 + side * 0.06) +
        0.014 * sine(t * 165 + 0.6 * sway) +
        0.007 * sine(t * (220 + side / 6) + side * 0.4) +
        (0.005 + 0.0018 * sway) * sine(t * (330 + side / 12)) +
        0.002 * sine(t * 660 + 0.42 * sway)
    }
  }
  return channels
}

// Struck resonator. The pitch settles exponentially after contact.
function partial(t, hz, bend, decay, attack = 0.002) {
  if (t <= 0) return 0
  const cycles = t * hz + bend * 0.018 * (1 - Math.exp(-t / 0.018))
  return Math.sin(TAU * cycles) * Math.exp(-t / decay) * Math.min(1, t / attack)
}

function strike(t, air, f) {
  if (t <= 0) return 0
  return partial(t, f, f * 0.44, 0.048) +
    0.46 * partial(t, f * 2.72, 30, 0.026) +
    0.23 * partial(t, f * 6.17, 15, 0.013) +
    air * Math.exp(-t / 0.008) * Math.min(1, t / 0.001)
}

function bell(t, f) {
  return partial(t, f, 4, 0.126, 0.005) +
    0.27 * partial(t, f * 2.013, 8, 0.082) +
    0.13 * partial(t, f * 3.91, 0, 0.044)
}

const voices = {
  movement: [0.23, 0.142, (t, air) =>
    strike(t, air * 1.65, 184) + 0.24 * partial(t, 704, -37, 0.053)],
  blocked: [0.44, 0.205, (t, air) =>
    strike(t, air, 132) + 0.89 * strike(t - 0.147, air, 101) +
    0.24 * partial(t - 0.147, 282, 22, 0.072)],
  verified: [0.69, 0.215, t => bell(t, 440) + 0.85 * bell(t - 0.137, 660)],
  shift: [0.365, 0.206, (t, air) => {
    // The latch falls after the air has gone. A sliding inharmonic overtone
    // folds down into the room's A, distinct from the upward check interval.
    const u = t - DROP_SECONDS
    const intake = air * 0.39 * Math.sin(Math.PI * Math.min(1, t / 0.11)) ** 2
    if (u < 0) return intake
    const glide = Math.sin(TAU * (220 * u + 490 * 0.051 * (1 - Math.exp(-u / 0.051))))
    return intake + glide * Math.min(1, u / 0.004) * Math.exp(-u / 0.064) +
      0.36 * partial(u, 881, -18, 0.046) + 0.56 * partial(u, 165, 24, 0.072)
  }],
}

function oneShot(kind) {
  const [length, ceiling, sample] = voices[kind]
  const noise = randomSource(0x77726972)
  const samples = new Float32Array(Math.round(length * RATE))
  let peak = 0, air = 0
  for (let i = 0; i < samples.length; i++) {
    air += 0.66 * (noise() - air)
    // Short reflections from the girders, with a 16 ms tail fade.
    const echo = 0.13 * (samples[i - 624] ?? 0) + 0.075 * (samples[i - 1032] ?? 0)
    const fade = Math.min(1, (samples.length - 1 - i) / (0.016 * RATE))
    samples[i] = (sample(i / RATE, air) + echo) * fade
    peak = Math.max(peak, Math.abs(samples[i]))
  }
  for (let i = 0; i < samples.length; i++) samples[i] *= ceiling / peak
  return [samples]
}

export function synthesize(name) {
  if (name === 'room') return { sampleRate: RATE, channels: room() }
  if (!Object.hasOwn(voices, name)) throw new RangeError('Unknown sound')
  return { sampleRate: RATE, channels: oneShot(name) }
}

function makeBuffer(context, name) {
  const { sampleRate, channels } = synthesize(name)
  const buffer = context.createBuffer(channels.length, channels[0].length, sampleRate)
  channels.forEach((data, index) => buffer.getChannelData(index).set(data))
  return buffer
}

// Anchor interrupted linear fades at the actual interpolated value. This
// works in offline renders and browsers without cancelAndHoldAtTime.
function envelope(param, initial) {
  param.setValueAtTime(initial, 0)
  // Retain the dip and its scheduled recovery. A second Shift can arrive
  // before the automatically held dip has even reached its lowest point.
  let points = [{ at: 0, level: initial }]
  return (value, time, seconds) => {
    const before = points.filter(p => p.at < time).slice(-2)
    const a = before.at(-1)
    const b = points.find(p => p.at >= time)
    const current = a && b ? a.level + (b.level - a.level) * (time - a.at) / (b.at - a.at)
      : (a ?? b).level
    param.cancelScheduledValues(time)
    if (a && b) param.linearRampToValueAtTime(current, time)
    else param.setValueAtTime(current, time)
    param.linearRampToValueAtTime(value, time + seconds)
    points = [...before, { at: time, level: current }, { at: time + seconds, level: value }]
  }
}

// Low-level driver, also used with an OfflineAudioContext in the tests.
// The application-facing entry point is createSwitchyardFeedback.
export function createMixer(context, destination = context.destination) {
  const buffers = new Map()
  for (const name of ['room', ...Object.keys(voices)]) buffers.set(name, makeBuffer(context, name))
  const master = context.createGain()
  const bed = context.createGain()
  const source = context.createBufferSource()
  const setLevel = envelope(master.gain, 0)
  const setBed = envelope(bed.gain, 1)
  source.buffer = buffers.get('room')
  source.loop = true
  source.connect(bed).connect(master).connect(destination)
  source.start(context.currentTime)
  const active = new Set()
  let closed = false
  let earliestRecovery = 0

  function fadeOut(voice, at) {
    if (voice.stopped) return
    voice.stopped = true
    voice.gain.gain.setValueAtTime(1, at)
    voice.gain.gain.linearRampToValueAtTime(0, at + 0.012)
    voice.source.stop(at + 0.013)
  }

  return {
    level(value, at = context.currentTime, duration = 0.024) {
      if (closed) return
      setLevel(value, at, duration)
      if (value === 0) for (const voice of active) fadeOut(voice, at)
    },
    focus(enabled, at = context.currentTime) {
      if (closed) return
      if (enabled) {
        earliestRecovery = at + MINIMUM_DIP_SECONDS
        setBed(SHIFT_GAIN, at, DROP_SECONDS)
      } else setBed(1, Math.max(at, earliestRecovery), RECOVER_SECONDS)
    },
    play(kind, pan = 0, at = context.currentTime) {
      if (closed || !Object.hasOwn(voices, kind)) return
      // Keep a single evidence voice beside the dedicated Shift voice.
      const shift = kind === 'shift'
      for (const old of active) if (old.shift === shift) fadeOut(old, at)
      const sound = context.createBufferSource()
      const gain = context.createGain()
      sound.buffer = buffers.get(kind)
      sound.connect(gain)
      let panner
      if (typeof context.createStereoPanner === 'function') {
        panner = context.createStereoPanner()
        panner.pan.setValueAtTime(pan, at)
        gain.connect(panner).connect(master)
      } else gain.connect(master)
      const voice = { source: sound, gain, shift, stopped: false }
      active.add(voice)
      sound.onended = () => {
        active.delete(voice)
        sound.disconnect()
        gain.disconnect()
        panner?.disconnect()
      }
      sound.start(at)
    },
    dispose() {
      if (closed) return
      closed = true
      for (const voice of active) voice.source.stop()
      active.clear()
      source.stop()
      source.disconnect()
      bed.disconnect()
      master.disconnect()
      buffers.clear()
    },
  }
}
