import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from './build.mjs'

const page = dir => readFileSync(join(dir, 'index.html'), 'utf8')
function checkEntry(result) {
  const html = page(result.out)
  assert.doesNotMatch(html, /<(script|iframe|object|embed|audio|video|form|link|base)\b|\bsrc=|https?:\/\/(?!www\.w3\.org)/i)
  assert.doesNotMatch(html, /\r|\{\{|animation:|transition:/)
  assert.match(html, /Shared room · Held/)
  const css = html.split('<style>')[1].split('</style>')[0]
  const hash = createHash('sha256').update(css).digest('base64')
  assert.ok(html.includes("default-src 'none'; style-src 'sha256-" + hash + "'"))
  assert.ok(Buffer.byteLength(html) <= 10240)
  assert.ok(gzipSync(html).length <= 3900)
}

function checkHeld(result) {
  checkEntry(result)
  assert.equal(result.held, true)
  assert.deepEqual(new Set(readdirSync(result.out)), new Set(['index.html', 'LICENSE']))
  assert.doesNotMatch(page(result.out), /<a\b|<button\b|First-Shift\.html|Explore from|While watching/)
  assert.equal(page(result.out).match(/held · Replay unavailable/g).length, 3)
}

test('absent or unapproved content keeps all three actions held', () => {
  for (const bytes of [null, './First-Shift.html', Buffer.alloc(118258), Buffer.from('<script>')]) {
    checkHeld(build(bytes))
  }
})

test('short and oversized inputs leave a safe page and signal a packaging error', () => {
  const cli = fileURLToPath(new URL('build.mjs', import.meta.url))
  for (const length of [118257, 118259]) {
    const result = spawnSync(process.execPath, [cli, '--release'], { input: Buffer.alloc(length) })
    assert.equal(result.status, 1)
    checkHeld(JSON.parse(result.stdout))
  }
})

if (process.argv[2] === '--release') {
  const bytes = readFileSync(0)
  test('approved replay is copied once, with only existing native anchors', () => {
    const result = build(bytes)
    checkEntry(result)
    assert.equal(result.held, false)
    const html = page(result.out)
    assert.equal(page(build(bytes).out), html)
    assert.deepEqual(new Set(readdirSync(result.out)), new Set(['index.html', 'LICENSE', 'First-Shift.html']))
    assert.deepEqual(readFileSync(join(result.out, 'First-Shift.html')), bytes)
    const links = Array.from(html.matchAll(/<a href="([^"]+)"/g), m => m[1])
    assert.deepEqual(links, ['./First-Shift.html', './First-Shift.html#inspect', './First-Shift.html#play'])
    assert.match(html, /aria-describedby="watch hint">Watch/)
    assert.match(html, /id="hint">While watching, choose <b>Shift Evidence<\/b> to inspect receipts without losing your place/)
    assert.match(html, /aria-describedby="explore">Explore from 0:00/)
    assert.match(html, /id="explore">Starts a fresh replay/)
    assert.match(bytes.toString(), /<button id="inspect"/)
    assert.match(bytes.toString(), /<button id="play"/)
    const changed = Buffer.from(bytes)
    changed[123] ^= 1
    checkHeld(build(changed))
  })
}
