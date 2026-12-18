// SPDX-License-Identifier: MIT
// Build a fully offline, double-clickable HTML instrument with no dependencies.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { sequence, duration } from './demo/score.mjs'
import { synthesize, SHIFT_GAIN, DROP_SECONDS, RECOVER_SECONDS } from './src/sound.mjs'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const hash = value => createHash('sha256').update(value).digest('base64')
const modules = ['src/evidence.mjs', 'src/sound.mjs', 'src/feedback.mjs', 'demo/score.mjs', 'demo/demo.mjs']
const script = modules.map(file => read(file)
  .replace(/^import \{[^\n]+\} from '[^'\n]+'\n/gm, '')
  .replace(/^export (?=const|function)/gm, '')
).join('\n')
const css = read('demo/style.css')
const license = read('LICENSE')
const room = synthesize('room')
const samples = new Float32Array(Math.round(duration * room.sampleRate))
const [enter, , exit] = sequence
const clamp = x => Math.max(0, Math.min(1, x))
for (let i = 0; i < samples.length; i++) {
  const t = i / room.sampleRate
  const gain = 1 - (1 - SHIFT_GAIN) * (clamp((t - enter.at) / DROP_SECONDS) -
    clamp((t - exit.at) / RECOVER_SECONDS))
  samples[i] = gain * (room.channels[0][i] + room.channels[1][i]) / 2
}
const segments = [{ kind: 'base', start: 0, end: duration }]
for (const { at, kind, pan = 0 } of sequence) {
  if (kind === 'release') continue
  const data = synthesize(kind).channels[0]
  const angle = (1 + pan * 0.82) * Math.PI / 4
  for (let i = 0; i < data.length; i++) {
    samples[Math.round(at * room.sampleRate) + i] += data[i] * (Math.cos(angle) + Math.sin(angle)) / 2
  }
  segments.push({ kind, start: at, end: at + data.length / room.sampleRate })
}
// Mean stereo peak per bucket. This is a score preview, never an input meter.
const paths = new Map(segments.map(({ kind }) => [kind, '']))
for (let x = 2; x < 1020; x += 4) {
  let peak = 0
  const a = (x - 2) * samples.length / 1020, b = (x + 2) * samples.length / 1020
  for (let i = Math.floor(a); i < b; i++) peak = Math.max(peak, Math.abs(samples[i]))
  const h = Math.min(63, peak * 365)
  const t = x * duration / 1020
  const { kind } = segments.findLast(s => t >= s.start && t < s.end)
  paths.set(kind, paths.get(kind) + 'M' + x + ' ' + (66 - h).toFixed(1) + 'V' + (66 + h).toFixed(1))
}
const wave = [...paths.entries()].map(([name,d]) => '<path class="' + name + '" d="' + d + '"/>').join('\n')
const html = read('demo/page.html')
  .replace('<head>', () => '<head>\n<!--\n' + license + '-->')
  .replace('__SCRIPT_HASH__', hash(script))
  .replace('__STYLE_HASH__', hash(css))
  .replace('__STYLE__', () => css)
  .replace('__WAVE__', () => wave)
  .replace('__SCRIPT__', () => script)
if (process.argv.includes('--check')) {
  if (read('switchyard.html') !== html) throw new Error('Rebuild switchyard.html with node build.mjs')
  console.log('Standalone demo matches the source.')
} else {
  writeFileSync(new URL('switchyard.html', import.meta.url), html)
  console.log('Wrote switchyard.html (' + Buffer.byteLength(html) + ' bytes)')
}
