// SPDX-License-Identifier: MIT
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { read, proof, writeProof, launch } = require('./helpers.cjs')
let browser
before(async () => { browser = await launch() })
after(async () => browser?.close())

const text = (page, id) => page.locator('#' + id).textContent()
const click = (page, id) => page.locator('#' + id).click()
// An SVG vertical line paints a stroke but has a zero-width geometric box.
const cursorPainted = page => page.locator('#cursor').evaluate(line => {
  const style = getComputedStyle(line)
  return style.display !== 'none' && style.stroke !== 'none' && parseFloat(style.strokeWidth) > 0 &&
    line.getBoundingClientRect().height > 0
})
const waitText = (page, id, value) => page.waitForFunction(
  ([id, value]) => document.getElementById(id).textContent === value, [id, value])
const stats = page => page.evaluate(() => ({
  instances: window.probe.instances.length,
  state: window.probe.instances.at(-1)?.state,
  starts: window.probe.starts,
  pulses: window.probe.pulses,
}))
async function pageFor(t, config = {}) {
  const page = await browser.newPage({
    offline: true, viewport: { width: 1300, height: 960 }, hasTouch: config.mobile === true,
    reducedMotion: config.reduce ? 'reduce' : 'no-preference',
  })
  page.setDefaultTimeout(6000)
  const errors = [], requests = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('request', req => requests.push(req.url()))
  t.after(async () => {
    await page.close()
    assert.deepEqual(requests, [], 'no page network requests')
    assert.deepEqual(errors, [], 'no uncaught exceptions or CSP violations')
  })
  // Count real Web Audio source starts. Substitute an output-only vibration
  // spy since desktop hardware cannot prove a physical pulse was felt.
  await page.evaluate(config => {
    const probe = window.probe = { instances: [], starts: [], pulses: [] }
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: config.touch === 'absent' ? undefined : pattern => {
        probe.pulses.push(pattern)
        if (config.touch === 'throw') throw new Error('device unavailable')
        return config.touch !== 'deny'
      },
    })
    const NativeAudio = window.AudioContext
    window.webkitAudioContext = undefined
    window.AudioContext = config.audio === 'absent' ? undefined : class extends NativeAudio {
      constructor(options) {
        if (config.audio === 'deny') throw new DOMException('blocked', 'NotAllowedError')
        super(options)
        probe.instances.push(this)
      }
      resume() {
        if (config.audio === 'pending') return new Promise(resolve => { probe.continue = resolve })
        return super.resume()
      }
      createBufferSource() {
        const source = super.createBufferSource()
        const start = source.start.bind(source)
        source.start = (...args) => {
          probe.starts.push(+source.buffer.duration.toFixed(3))
          start(...args)
        }
        return source
      }
    }
  }, config)
  // Feed the exact standalone file to the offline page. No server, file URL,
  // script injection into the production module, permission or sound output.
  await page.setContent(read('switchyard.html'))
  await page.waitForFunction(() => document.getElementById('touchHelp').textContent.length > 0)
  return page
}
async function enable(page) {
  await click(page, 'sound')
  await waitText(page, 'status', 'Room on')
}

test('no autoplay, synthetic unlock, backfill, or output at zero volume', async t => {
  const p = await pageFor(t)
  assert.equal(await text(p, 'status'), 'Sound off')
  await p.evaluate(() => {
    document.getElementById('sound').click()
    document.getElementById('touch').click()
  })
  await click(p, 'move')
  assert.match(await text(p, 'caption'), /Rehearsal.*Movement.*center/)
  assert.deepEqual(await stats(p), { instances: 0, state: undefined, starts: [], pulses: [] })
  await p.getByRole('button', { name: 'Enable sound' }).press('Enter')
  await waitText(p, 'status', 'Room on')
  assert.deepEqual((await stats(p)).starts, [12])
  await p.locator('#volume').press('Home')
  assert.equal(await text(p, 'level'), '0%')
  assert.equal(await text(p, 'status'), 'Volume zero')
  await click(p, 'touch')
  await click(p, 'gate')
  assert.match(await text(p, 'caption'), /Gate blocked/)
  assert.deepEqual((await stats(p)).starts, [12])
  assert.deepEqual((await stats(p)).pulses, [])
  await p.locator('#volume').press('End')
  assert.equal(await text(p, 'level'), '100%')
  await click(p, 'sound')
  await waitText(p, 'status', 'Muted')
  await p.waitForFunction(() => window.probe.instances[0].state === 'suspended')
  await click(p, 'check')
  assert.match(await text(p, 'caption'), /Check passed/)
  await enable(p)
  assert.deepEqual((await stats(p)).starts, [12])
  assert.deepEqual((await stats(p)).pulses, [])
})

test('one Shift cue on repeat, two physical keys, touch latch and blur release', async t => {
  const p = await pageFor(t, { mobile: true })
  await enable(p)
  await p.keyboard.down('ShiftLeft')
  await p.keyboard.down('ShiftLeft')
  await p.keyboard.down('ShiftRight')
  assert.equal(await text(p, 'status'), 'Room −26 dB')
  assert.match(await text(p, 'caption'), /descending tone/)
  await p.keyboard.up('ShiftLeft')
  assert.equal(await p.locator('#shift').getAttribute('aria-pressed'), 'true')
  await p.keyboard.up('ShiftRight')
  assert.equal(await text(p, 'status'), 'Room on')
  assert.deepEqual((await stats(p)).starts, [12, 0.365])
  assert.deepEqual((await stats(p)).pulses, [])
  await p.locator('#shift').tap()
  assert.equal(await p.locator('#shift').getAttribute('aria-pressed'), 'true')
  assert.match(await text(p, 'caption'), /room recedes/)
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  assert.equal(await p.locator('#shift').getAttribute('aria-pressed'), 'false')
  assert.equal(await text(p, 'status'), 'Room on')
})

test('an opt-in sequence follows the score once, then stops', async t => {
  const p = await pageFor(t)
  await enable(p)
  await click(p, 'touch')
  assert.deepEqual((await stats(p)).pulses, [])
  await click(p, 'sequence')
  await waitText(p, 'status', 'Room −26 dB')
  await p.waitForFunction(() => document.getElementById('caption').textContent.includes('rail tap · left'))
  assert.ok(await cursorPainted(p))
  assert.ok(+(await p.locator('#cursor').getAttribute('x1')) > 300)
  await p.waitForFunction(() => document.getElementById('caption').textContent.includes('knock · right'))
  await p.waitForFunction(() => document.getElementById('caption').textContent.includes('bell · center'))
  await p.waitForFunction(() => document.getElementById('report').textContent.startsWith('Sequence complete'))
  const result = await stats(p)
  assert.deepEqual(result.starts, [12, 0.365, 0.23, 0.44, 0.69])
  assert.deepEqual(result.pulses, [[15], [7], [18, 58, 18], [8, 46, 24]])
  assert.equal(await cursorPainted(p), false)
  assert.equal(await text(p, 'status'), 'Room on')
  await click(p, 'sequence')
  await click(p, 'sequence')
  assert.match(await text(p, 'report'), /Sequence stopped/)
})

test('all four negative probes stay quiet, including captions and touch', async t => {
  const p = await pageFor(t)
  await enable(p)
  await click(p, 'touch')
  const before = await text(p, 'caption')
  await p.locator('summary').click()
  for (const probe of ['claim', 'stale', 'revision', 'reported']) {
    await p.locator('[data-probe="' + probe + '"]').click()
    assert.match(await text(p, 'probeResult'), /Suppressed/)
    assert.equal(await text(p, 'caption'), before)
  }
  assert.deepEqual((await stats(p)).starts, [12])
  assert.deepEqual((await stats(p)).pulses, [])
  await p.locator('[data-position="-0.9"]').click()
  await click(p, 'move')
  await click(p, 'move')
  assert.match(await text(p, 'report'), /cooldown/)
  assert.match(await text(p, 'caption'), /left/)
  assert.deepEqual((await stats(p)).starts, [12, 0.23])
  await click(p, 'captions')
  await click(p, 'check')
  assert.equal(await text(p, 'caption'), '')
  assert.equal(await p.locator('#captionRow').isVisible(), false)
  await click(p, 'captions')
  assert.equal(await p.locator('#captionRow').isVisible(), true)
})

test('system or manual reduced motion removes vibration and moving cursor', async t => {
  const p = await pageFor(t, { reduce: true })
  assert.ok(await p.locator('#reduce').isDisabled())
  assert.ok(await p.locator('#touch').isDisabled())
  await enable(p)
  await click(p, 'sequence')
  assert.equal(await cursorPainted(p), false)
  await click(p, 'sequence')
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await p.waitForFunction(() => !document.getElementById('touch').disabled)
  await click(p, 'touch')
  assert.equal(await p.locator('#touch').getAttribute('aria-checked'), 'true')
  await click(p, 'reduce')
  assert.ok(await p.locator('#touch').isDisabled())
  assert.equal(await p.locator('#touch').getAttribute('aria-checked'), 'false')
  await click(p, 'check')
  assert.match(await text(p, 'caption'), /Check passed/)
  assert.deepEqual((await stats(p)).pulses, [])
  await click(p, 'reduce')
  await click(p, 'touch')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.waitForFunction(() => document.getElementById('touch').disabled)
  assert.equal(await p.locator('#touch').getAttribute('aria-checked'), 'false')
})

test('missing or denied output keeps the rehearsal accessible', async t => {
  for (const audio of ['absent', 'deny']) {
    const p = await pageFor(t, { audio, touch: 'absent' })
    assert.ok(await p.locator('#touch').isDisabled())
    if (audio === 'absent') assert.ok(await p.locator('#sound').isDisabled())
    else {
      await click(p, 'sound')
      assert.equal(await text(p, 'status'), 'Audio blocked')
    }
    await click(p, 'gate')
    assert.match(await text(p, 'caption'), /Gate blocked/)
    assert.deepEqual((await stats(p)).starts, [])
  }
  for (const touch of ['deny', 'throw']) {
    const p = await pageFor(t, { touch })
    await enable(p)
    await click(p, 'touch')
    await click(p, 'check')
    assert.ok(await p.locator('#touch').isDisabled())
    assert.match(await text(p, 'caption'), /Check passed/)
    assert.deepEqual((await stats(p)).starts, [12, 0.69])
  }
})

test('mute wins over a pending audio activation', async t => {
  const p = await pageFor(t, { audio: 'pending' })
  await click(p, 'sound')
  assert.equal(await text(p, 'status'), 'Starting')
  await click(p, 'sound')
  await p.evaluate(() => window.probe.continue())
  assert.equal(await text(p, 'status'), 'Muted')
  assert.deepEqual((await stats(p)).starts, [])
  await p.waitForFunction(() => window.probe.instances[0].state === 'closed')
})

test('hiding cancels touch and closes the graph, with no automatic restart or delayed cues', async t => {
  const p = await pageFor(t)
  await enable(p)
  await click(p, 'touch')
  await p.evaluate(() => {
    document.getElementById('gate').click()
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    document.getElementById('check').click()
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await p.waitForFunction(() => window.probe.instances[0].state === 'closed')
  assert.deepEqual((await stats(p)).pulses, [[18, 58, 18], 0])
  assert.deepEqual((await stats(p)).starts, [12, 0.44])
  assert.equal(await text(p, 'status'), 'Muted')
  assert.doesNotMatch(await text(p, 'caption'), /Gate blocked|Check passed/)
  assert.doesNotMatch(await text(p, 'report'), /Check passed/)
  await enable(p)
  assert.deepEqual((await stats(p)).starts, [12, 0.44, 12])
  await p.evaluate(() => window.probe.instances.at(-1).suspend())
  await waitText(p, 'status', 'Paused')
  await p.waitForFunction(() => window.probe.instances.at(-1).state === 'closed')
  assert.equal((await stats(p)).instances, 2)
})

test('offline responsive layout, visible controls and legible score labels', async t => {
  const p = await pageFor(t, { mobile: true })
  for (const width of [320, 360, 390, 393, 520, 700, 768, 820, 960, 1024, 1280]) {
    await p.setViewportSize({ width, height: width < 800 ? 844 : 960 })
    const layout = await p.evaluate(() => {
      const rect = el => el.getBoundingClientRect()
      const labels = [...document.querySelectorAll('.guide span')].map(rect)
      const targets = [...document.querySelectorAll('button')].filter(b => b.offsetHeight > 0)
      return {
        width: document.documentElement.scrollWidth,
        minHeight: Math.min(...targets.map(b => rect(b).height)),
        separated: labels.every((label, i) => !i || labels[i - 1].right < label.left),
        fits: targets.every(b => rect(b).left >= 0 && rect(b).right <= window.innerWidth &&
          b.scrollWidth <= b.clientWidth + 1),
      }
    })
    assert.equal(layout.width, width)
    assert.ok(layout.minHeight >= 44 && layout.separated && layout.fits, JSON.stringify(layout))
    if (proof && width === 1280) writeProof('desktop.png', await p.screenshot({ fullPage: true }))
  }
  if (proof) {
    await p.setViewportSize({ width: 390, height: 844 })
    await enable(p)
    await p.locator('#shift').tap()
    await p.locator('[data-position="-0.9"]').tap()
    await p.locator('#move').tap()
    writeProof('mobile.png', await p.screenshot({ fullPage: true }))
  }
})
