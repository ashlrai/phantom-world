'use strict';
// Optional test dependency only. Serve the unmodified package files in memory.
const { chromium } = require('playwright');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { text } = require('node:stream/consumers');
const assert = require('node:assert/strict');
const { describe, serialize, repositories } = require('../charter.js');

const origin = 'http://127.0.0.1/';
const portable = require('../standalone.cjs');
const executablePath = process.env.CHROMIUM_PATH ||
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

async function exercise(browser, standalone) {
  const files = standalone ? ['Factory-Workshop.html'] : ['index.html', 'workshop.css', 'charter.js', 'workshop.js', 'trial-engine.js', 'trials.js', 'trials.css', 'proposal.js'];
  console.log('Entry point ' + files[0]);
  const page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: true });
  page.setDefaultTimeout(5000);
  const errors = [];
  const reads = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (['warning', 'error'].includes(message.type())) errors.push(message.text());
  });
  page.on('websocket', () => errors.push('Unexpected WebSocket'));
  await page.route('**/*', (route) => {
    const request = route.request();
    const file = files.find((name) => origin + name === request.url());
    if (file && request.method() === 'GET') {
      reads.push(file);
      if (standalone) return route.fulfill({ body: portable, contentType: 'text/html; charset=utf-8' });
      return route.fulfill({ path: join(__dirname, '..', file) });
    }
    errors.push('Unexpected request ' + request.method() + ' ' + request.url());
    return route.abort();
  });
  const $ = (selector) => page.locator(selector);
  const role = (name, label) => page.getByRole(name, { name: label });
  const press = (key) => page.keyboard.press(key);
  const focused = async (selector) => assert.equal(await $(selector + ':focus').count(), 1, selector);
  const next = () => $('#next').click();
  const apply = () => $('#apply').click();
  const download = async () => {
    const [item] = await Promise.all([page.waitForEvent('download'), next()]);
    assert.equal(item.suggestedFilename(), 'factory-charter.v1.json');
    return text(await item.createReadStream());
  };
  const widths = [320, 390, 768, 821, 1024, 1440];
  async function fits() {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        const nodes = [root, ...document.querySelectorAll('button, .choice, .ticket, dialog, pre, .step, ol')];
        return nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.nodeName + '.' + n.className);
      });
      assert.deepEqual(overflow, [], 'Overflow at ' + width + 'px: ' + overflow.join(', '));
    }
  }
  async function bayView(view) {
    await focused('#bay-title');
    assert.equal(await $('#bay').getAttribute('data-view'), view);
    assert.equal(await $('#boundary').innerText(), 'SYNTHETIC · NO DISPATCH');
    assert.equal(await $('#receipt').isVisible(), view === 'receipt');
    assert.equal(await $('#decide').isVisible(), view === 'inspect');
    const fitsBay = await $('#bay').evaluate((dialog) => {
      const box = dialog.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight &&
        dialog.scrollHeight <= dialog.clientHeight && dialog.scrollWidth <= dialog.clientWidth;
    });
    assert.ok(fitsBay, 'Whole job fits at 320×568');
  }
  async function activate(selector, tabs = 1) {
    for (let i = 0; i < tabs; i++) await press('Tab');
    await focused(selector);
    await press('Enter');
  }
  async function sampleJobs() {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const draft = await $('#summary').innerText();
    await press('Tab');
    await focused('#load');
    if (!standalone) {
      await press('Tab');
      await focused('#open-trials');
    }
    await activate('#play-job');
    await bayView('pick');
    await activate('#labels');
    await bayView('inspect');
    assert.equal(await $('#part').innerText(), 'Label template');
    assert.equal(await $('#need').innerText(), 'Revision 4');
    assert.equal(await $('#found').innerText(), 'Revision 3');
    await activate('#move', 2);
    await bayView('receipt');
    assert.equal(await $('#job-id').innerText(), 'PL-04');
    assert.equal(await $('#call').innerText(), 'Move to review');
    assert.equal(await $('#outcome').innerText(), 'Parcel held');
    assert.match(await $('#reason').innerText(), /blocked/);
    await activate('#retry');
    await bayView('inspect');
    await activate('#hold');
    await bayView('receipt');
    assert.equal(await $('#call').innerText(), 'Hold');
    assert.match(await $('#reason').innerText(), /Good call/);
    await activate('#repick', 2);
    await bayView('pick');
    await activate('#guide', 2);
    await bayView('inspect');
    assert.equal(await $('#part').innerText(), 'Diagram set');
    assert.equal(await $('#need').innerText(), 'Revision 7');
    assert.equal(await $('#found').innerText(), 'Revision 7');
    await activate('#hold');
    await bayView('receipt');
    assert.equal(await $('#outcome').innerText(), 'Parcel held');
    assert.match(await $('#reason').innerText(), /You chose/);
    await activate('#retry');
    await activate('#move', 2);
    await bayView('receipt');
    assert.equal(await $('#job-id').innerText(), 'IG-07');
    assert.equal(await $('#outcome').innerText(), 'Parcel in review');
    assert.match(await $('#reason').innerText(), /match/);
    assert.equal(await $('#parcel').evaluate((el) => getComputedStyle(el).transitionDuration), '0s');
    await press('Escape');
    await focused('#play-job');
    await press('Space');
    await bayView('pick');
    await press('Shift+Tab');
    await focused('#leave');
    await press('Enter');
    await focused('#play-job');
    assert.equal(await $('#summary').innerText(), draft);
    assert.equal(await $('#repos :checked').count(), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    console.log('PASS cold 320×568 keyboard, both jobs and decisions, receipt, retry, reduced motion and draft isolation');
  }
  await page.goto(origin + files[0]);
  const compareNames = (left, right) => {
    if (left === right) return 0;
    return left < right ? -1 : 1;
  };
  assert.deepEqual(reads.slice().sort(compareNames), files.slice().sort(compareNames));
  assert.equal(await role('radio', /Fix a bug/).isChecked(), true);
  assert.equal(await $('#repos :checked').count(), 0);
  await sampleJobs();
  await fits();
  await focused('#play-job');
  await press('Tab');
  await press('ArrowRight');
  assert.equal(await role('radio', /Add a feature/).isChecked(), true);
  assert.equal(await $('#emblem').getAttribute('href'), '#cube');
  await press('Tab');
  await press('Enter');
  await focused('.step:not([hidden]) h2');
  await fits();
  await next();
  await focused('#repos input:first-of-type');
  assert.match(await $('#error').innerText(), /at least one/);
  await press('Space');
  await role('checkbox', /spindle/).check();
  assert.equal(await $('#cargo use:not(.missing)').count(), 2);
  await next();
  await fits();
  console.log('PASS keyboard navigation, focus, empty enrollment guard, explicit two-repo scope and cargo');

  for (const bad of ['', '0', '-1', '101', '2.5', '012', '3e1', '1 ', 'NaN']) {
    await $('#units').fill(bad);
    await next();
    await focused('#units');
    assert.match(await $('#error').innerText(), /whole number/);
    assert.equal(await $('#json').textContent(), '');
  }
  await $('#scale').press('End');
  await $('#more').click();
  assert.equal(await $('#units').inputValue(), '100');
  await $('#scale').press('Home');
  await $('#less').click();
  assert.equal(await $('#units').inputValue(), '1');
  await $('#units').fill('62');
  await $('#more').click();
  await next();
  assert.equal(await $('#budget').innerText(), '63 units reserved');
  assert.equal(await $('#cells .lit').count(), 4);
  assert.equal(await $('#steam').isVisible(), true);
  assert.equal(await $('.policy dd').count(), 4);
  assert.match(await $('.policy').innerText(), /approval required/i);
  assert.match(await $('.policy').innerText(), /blocked/i);
  await $('summary').click();
  await fits();
  const expected = serialize(describe('add-feature', [repositories[2], repositories[0]], 63));
  assert.equal(await $('#json').textContent(), expected);
  const saved = await download();
  assert.equal(saved, expected);
  await $('#back').click();
  assert.equal(await $('#json').textContent(), '');
  assert.match(await $('#budget').innerText(), /proposed/);
  await $('#back').click();
  assert.equal(await $('#repos :checked').count(), 2);
  await next();
  await next();
  assert.equal(await download(), saved);
  console.log('PASS nine invalid budgets, slider bounds, reservation, approval preview, Back and exact exports');

  await role('button', /Import charter/).click();
  const snapshot = await $('#summary').innerText();
  for (const invalid of ['{', saved.replace('63', '101'), saved.replace('loom-demo', 'other'),
    saved.replace('{', '{"approved":true,'), saved.replace('"mode"', '"run":"<img src=x>","mode"')]) {
    await $('#paste').fill(invalid);
    await apply();
    assert.ok(await $('#issue').innerText());
    assert.equal(await $('#incoming').isVisible(), false);
    assert.equal(await $('#summary').innerText(), snapshot);
  }
  const setFile = (buffer) => $('#source').setInputFiles({ name: 'example.json', mimeType: 'application/json', buffer });
  await setFile(Buffer.alloc(4097));
  await apply();
  assert.match(await $('#issue').innerText(), /4 KiB/);
  await setFile(Buffer.from([0xff, 0xfe]));
  await apply();
  await page.waitForFunction(() => document.querySelector('#issue').textContent.includes('UTF-8'));
  const replacement = serialize(describe('write-docs', repositories, 1));
  await $('#paste').fill(replacement);
  await apply();
  await focused('#proposal');
  assert.match(await $('#proposal').innerText(), /Write docs/);
  assert.equal(await $('#summary').innerText(), snapshot);
  await fits();
  await $('#paste').fill('invalid');
  assert.equal(await $('#incoming').isVisible(), false);
  await press('Escape');
  await focused('#load');
  assert.equal(await $('#summary').innerText(), snapshot);
  console.log('PASS invalid JSON, scope, fields, size, UTF-8, preview invalidation and cancel preserve draft');

  await $('#load').click();
  await $('#paste').fill(replacement);
  await apply();
  await apply();
  assert.equal(await download(), replacement);
  await fits();
  await $('#load').click();
  await setFile(Buffer.from(saved));
  await apply();
  await $('#incoming').waitFor();
  assert.equal(await $('#json').textContent(), replacement);
  await apply();
  assert.equal(await download(), expected);
  console.log('PASS confirmed paste and file imports, byte-identical download after reimport');
  console.log('PASS horizontal overflow checks on all four steps and import at widths ' + widths.join(', '));

  await page.reload();
  assert.equal(await $('#repos :checked').count(), 0);
  assert.equal(await $('#scope').innerText(), 'None enrolled');
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  assert.equal(reads.length, 2 * files.length);
  assert.deepEqual(errors, []);
  console.log('PASS reload starts fresh, ' + reads.length + ' intercepted local GETs across two loads, no other requests or console errors');
}

(async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    console.log('Playwright ' + require('playwright/package.json').version + ', Chromium ' + browser.version());
    await exercise(browser, false);
    await exercise(browser, true);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
