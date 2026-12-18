'use strict';
// Optional harness using existing Playwright and Chromium. No Phantom commands or real files.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { MAX_BYTES } = require('./snapshot.cjs');

const url = 'http://127.0.0.1/Join-Phantom.html';
const bytes = execFileSync(process.execPath, [join(__dirname, 'build.mjs'), '--stdout']);
const executablePath = process.env.CHROMIUM_PATH ||
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const token = 'PRIVATE_SENTINEL_X25';

async function exercise(browser, width, height, touch) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: touch, hasTouch: touch, offline: true, reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  const messages = [];
  let reads = 0;
  page.on('console', (message) => {
    messages.push(message.text());
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('websocket', () => errors.push('Unexpected socket'));
  page.on('popup', () => errors.push('Unexpected window'));
  page.on('download', () => errors.push('Unexpected download'));
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.url() === url && request.method() === 'GET' && reads++ === 0) {
      return route.fulfill({ body: bytes, contentType: 'text/html; charset=utf-8' });
    }
    errors.push('Unexpected request');
    return route.abort();
  });
  const $ = (id) => page.locator('#' + id);
  const choose = async (object) => {
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), $('choose').click()]);
    const buffer = Buffer.isBuffer(object) ? object : Buffer.from(JSON.stringify(object));
    await picker.setFiles({ name: token + '.json', mimeType: 'application/json', buffer });
  };
  async function title(value) {
    await page.waitForFunction((expected) => document.getElementById('title').textContent === expected, value);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator('input[type=file]').count(), 0);
    assert.ok(!(await page.content()).includes(token));
    assert.equal(await page.locator('iframe').count(), 0);
    assert.match(await page.locator('.hold').innerText(), /Enrollment is closed/);
  }
  await page.goto(url);
  const film = page.frameLocator('iframe');
  await film.locator('#home').waitFor();
  assert.equal(await film.locator('#toggle').getAttribute('aria-label'), 'Pause replay');
  assert.equal(await $('desk').isVisible(), false);
  await film.locator('#inspect').click();
  await film.locator('#facts dt').first().waitFor();
  await film.locator('#close').click();
  if (touch) await $('enter').tap();
  else await $('enter').press('Enter');
  await title('Nothing selected');
  await $('sample').click();
  await title('Node blocked');
  for (const [option, expected] of [
    ['ready', 'No blockers listed'], ['stale', 'Report is stale'],
    ['degraded', 'Warnings reported'], ['contributor', 'Prerequisites blocked'],
  ]) {
    await $('scenario').selectOption(option);
    await title(expected);
    assert.match(await $('origin').innerText(), /fictional sample/i);
  }
  await $('clear').click();
  await title('Nothing selected');

  const report = {
    schemaVersion: 1, command: 'node readiness', readOnly: true,
    readiness: {
      schema: 'phantom.node-readiness', schemaVersion: 1, generatedAt: new Date().toISOString(),
      status: 'blocked', node: { id: token, hostname: token }, grants: [{ name: token, granted: false }],
      capacity: { lanes: 2, busy: 1, free: 1 },
      pools: [{ provider: token, id: token, available: true, laneCapacity: 2, lanesBusy: 1 }],
      blockers: [{ severity: 'blocking', detail: token, fix: '<img src="' + token + '">' }],
    },
  };
  await choose(report);
  await title('Node blocked');
  assert.match(await $('origin').innerText(), /local file/i);
  assert.match(await $('numbers').innerText(), /1 of 2/);
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      File.prototype.arrayBuffer = original;
      return Promise.reject(new Error('Synthetic file-read failure'));
    };
  });
  await choose(report);
  await title('Cannot verify this report');
  assert.equal(await $('numbers').textContent(), '');
  await choose(report);
  await title('Node blocked');
  await choose({ ...report, readOnly: false });
  await title('Cannot verify this report');
  assert.equal(await $('numbers').textContent(), '');
  const status = {
    schemaVersion: 1, command: 'contributor', verb: 'status', readOnly: true, broker: 'not-deployed',
    enrolled: false, providerSignIn: { [token]: token }, checkout: { path: token }, localNodes: [{ id: token }],
    nextStep: token, blockers: [{ verdict: 'git', fix: token }],
  };
  await choose(status);
  await title('Prerequisites blocked');
  assert.match(await $('numbers').innerText(), /Unknown/);
  for (const bad of [{ ...status, enrolled: true }, Buffer.from([255]), Buffer.alloc(MAX_BYTES + 1)]) {
    await $('clear').click();
    await choose(bad);
    await title('Cannot verify this report');
  }
  await page.locator('details summary').nth(1).click();
  assert.ok(await page.getByText('phm node contributor status --json', { exact: true }).isVisible());
  await choose({ ...status, nextStep: null, blockers: [] });
  await title('No blockers listed');
  await $('back').click();
  await film.locator('#home').waitFor();
  await $('enter').click();
  await title('Nothing selected');
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, '']);
  assert.equal(reads, 1);
  assert.ok(!messages.join('').includes(token));
  assert.deepEqual(errors, []);
  console.log('PASS', width + 'x' + height, touch ? 'touch' : 'keyboard/mouse',
    'replay, inspector, opt-in, 5 samples, local picker, omissions, invalid inputs, clear, return');
  console.log('No external requests, storage entries, console errors or leaked sentinel. Console notices:', [...new Set(messages)]);
  await page.close();
}
(async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    console.log('Chromium', browser.version(), 'Playwright', require('playwright/package.json').version, bytes.length, 'bytes');
    await exercise(browser, 1366, 768, false);
    await exercise(browser, 390, 844, true);
    await exercise(browser, 320, 568, true);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
