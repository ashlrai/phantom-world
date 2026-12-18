// v0.1.0-alpha.1 First-Shift.html. Only accept the published bytes via explicit input.
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const releaseHash = '7a56bad214e55854da503f00ff1e4b811ffa5d42ecb06fdcf4e872f6f4a796ce'
const size = 118258
const local = name => new URL(name, import.meta.url)
const read = name => readFileSync(local(name), 'utf8').replaceAll('\r\n', '\n')
const digest = (data, format = 'hex') => createHash('sha256').update(data).digest(format)

async function input() {
  if (process.stdin.isTTY) return null
  const bytes = Buffer.alloc(size)
  let offset = 0
  for await (const chunk of process.stdin) {
    if (offset + chunk.length > size) return null
    offset += chunk.copy(bytes, offset)
  }
  return offset === size ? bytes : null
}

function action(label, fragment, ready, caption = label) {
  if (!ready) return `<strong>${label} held · Replay unavailable</strong>`
  const icon = fragment
    ? '<path fill="none" stroke="currentColor" stroke-width="2" d="M3 17 17 3M4 3h13v13"/>'
    : '<path fill="currentColor" d="M4 2l13 8-13 8z"/>'
  const description = label === 'Watch' ? 'watch hint' : label.toLowerCase()
  return `<a href="./First-Shift.html${fragment}" aria-describedby="${description}">${caption}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20">${icon}</svg></a>`
}

export function build(bytes) {
  const ready = Buffer.isBuffer(bytes) && bytes.length === size && digest(bytes) === releaseHash
  const css = read('entry.css')
  const page = read('entry.html')
    .replace('{{pin}}', digest(css, 'base64'))
    .replace('{{style}}', () => css)
    .replace('{{print}}', () => read('viaduct.svg'))
    .replace('{{watch}}', action('Watch', '', ready))
    .replace('{{explore}}', action('Explore', '#inspect', ready, 'Explore from 0:00'))
    .replace('{{play}}', action('Play', '#play', ready))
    .replaceAll('{{visibility}}', ready ? '' : ' hidden')
    .replace('{{hint}}', ready ? 'While watching, choose <b>Shift Evidence</b> to inspect receipts without losing your place. Use Back to return here.'
      : 'This package needs the original First Shift alpha replay.')
  const raw = Buffer.byteLength(page)
  const gzip = gzipSync(page).byteLength
  if (raw > 10240 || gzip > 3900) throw Error('Entry exceeds 10 KiB raw or 3,900 bytes gzip')
  const work = fileURLToPath(local('.work/'))
  mkdirSync(work, { recursive: true })
  const out = mkdtempSync(join(work, 'visit-'))
  if (ready) writeFileSync(join(out, 'First-Shift.html'), bytes, { flag: 'wx' })
  writeFileSync(join(out, 'LICENSE'), read('../../LICENSE'), { flag: 'wx' })
  writeFileSync(join(out, 'index.html'), page, { flag: 'wx' })
  return { out, raw, gzip, held: !ready, sha256: digest(page) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const supplied = process.argv.length === 3 && process.argv[2] === '--release'
  const result = build(supplied ? await input() : null)
  console.log(JSON.stringify(result))
  if (supplied && result.held) process.exitCode = 1
}
