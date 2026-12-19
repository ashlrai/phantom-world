'use strict';
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { chromium } = require('playwright');

const { reviewedBrief, crew, panel } = require('../route-sources.cjs');
const brief = crew();
for (const edit of [
  b => b.workerId = 'chief', b => b.scope.repositories[0] = 'loom-demo/spindle',
  b => b.transcript += ' Changed.', b => b.extra = true,
]) {
  const copy = structuredClone(brief);
  edit(copy);
  assert.throws(() => reviewedBrief(JSON.stringify(copy, null, 2) + '\n'), /Review the worker/);
}

const entry = 'http://127.0.0.1/Founder-Route.html';
execFileSync(process.execPath, [join(__dirname, '..', 'build-route.cjs')]);
const body = readFileSync(join(__dirname, '..', 'Founder-Route.html'));

async function verifyAdapter() {
  const { fromWorkshop } = await panel();
  const { campaign } = require('../trial-engine.js');
  const { selection, project, foundryReceipt } = require('../handoff.js');
  const game = campaign();
  game.locate('J10');
  game.test({ policy: 'due', guard: 2, rack: 'exact' });
  const active = selection(game.snapshot(), brief.workerId);
  game.inspectJob(0, 'J07');
  game.verify();
  game.inspectJob(1, 'J07');
  assert.ok(game.install());
  const receipt = foundryReceipt(project(game.snapshot(), brief.workerId));
  assert.deepEqual(fromWorkshop(active, receipt), receipt);
  assert.equal(fromWorkshop(null, receipt).state, 'stale');
  assert.equal(fromWorkshop(active + '-changed', receipt).state, 'stale');
  assert.equal(fromWorkshop(active, null), null);
  assert.equal(fromWorkshop(active, { state: 'historical' }).state, 'historical');
  for (const key of ['complete', 'pinned', 'budget', 'improved', 'correct', 'isolated', 'accessible']) {
    const proof = { ...receipt.proof, [key]: false };
    assert.equal(fromWorkshop(active, { ...receipt, proof }).state, 'rejected');
    delete proof[key];
    assert.equal(fromWorkshop(active, { ...receipt, proof }).state, 'rejected');
  }
  receipt.proof.fair = true;
  assert.equal(fromWorkshop(active, receipt).state, 'unknown');
  console.log('PASS #46 adapter with current, stale, cleared, historical, rejected and extra-field cases');
}

// Hold back the host script so the opening frame cannot race a fast browser.
async function opening(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: width === 320 ? 568 : 840 }, offline: true });
  const start = body.indexOf('<script>');
  assert.ok(start > 0);
  await page.setContent(body.subarray(0, start).toString());
  assert.equal(await page.locator('body > :is(header,main,footer):visible').count(), 0);
  assert.equal(await page.locator('#meet').isDisabled(), true);
  const scene = page.locator('#journey iframe');
  assert.ok(await scene.isVisible());
  assert.equal(await scene.getAttribute('sandbox'), 'allow-scripts');
  const film = execFileSync(process.execPath, [join(__dirname, '../../broadcast-desk/build.mjs'), '--stdout']);
  assert.equal(await scene.getAttribute('srcdoc'), film.toString());
  assert.equal(await page.frameLocator('#journey iframe').locator('#mode').inputValue(), 'S1');
  await page.close();
  console.log('PASS North Relay before the host script, original film and hidden Workshop', width);
}

async function walk(browser, width, keyboard) {
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 840 }, offline: true,
    hasTouch: !keyboard, reducedMotion: keyboard ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(5000);
  const failures = [];
  page.context().on('serviceworker', () => failures.push('service worker'));
  page.on('pageerror', e => failures.push(e.message));
  page.on('console', m => { if (m.type() === 'error') failures.push(m.text()); });
  for (const type of ['websocket', 'download', 'popup']) page.on(type, () => failures.push(type));
  let reads = 0;
  await page.route('**/*', route => {
    if (route.request().url() !== entry || route.request().method() !== 'GET') {
      failures.push(route.request().url());
      return route.abort();
    }
    reads++;
    return route.fulfill({ body, contentType: 'text/html; charset=utf-8' });
  });
  const key = k => page.keyboard.press(k);
  const find = s => page.locator(s);
  async function tab(s) {
    const target = find(s).and(find(':focus'));
    for (let i = 0; i < 40; i++) {
      if (await target.count()) return;
      await key('Tab');
    }
    assert.fail('Cannot reach ' + s);
  }
  async function pick(s) {
    if (keyboard) {
      await tab(s);
      await key('Enter');
    } else await find(s).tap();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, s);
  }
  async function second(s, value) {
    if (keyboard) {
      await tab(s);
      await key('Home');
      await key('ArrowDown');
    } else await find(s).selectOption(value);
    assert.equal(await find(s).inputValue(), value);
  }
  await page.goto(entry);
  const relay = page.frameLocator('#journey iframe');
  assert.match(await relay.locator('#code').innerText(), /^S1\./);
  assert.equal(await relay.locator('#mode').inputValue(), 'S1');
  assert.equal(await find('#journey iframe').getAttribute('sandbox'), 'allow-scripts');
  if (keyboard) {
    await key('Tab');
    assert.equal(await find('#meet:focus').count(), 1);
  }
  await pick('#meet');
  assert.equal(await find('#mission-focus:focus').count(), 1);
  assert.equal(page.frames().length, 1);
  const note = await find('#crew-note').innerText();
  for (const value of [brief.workerId, brief.scope.repositories[0], brief.transcript]) assert.ok(note.includes(value));
  assert.equal(await find('#crew-note :is(select,textarea,input)').count(), 0);
  for (const s of ['#delegate', '[data-find="J10"]', '#craft', '#run-test']) await pick(s);
  assert.equal(await find('#mission-focus').innerText(), 'Rejected');
  assert.equal(await find('#install, #district').count(), 0);
  await pick('#edit-case');
  await second('#guard', '2');
  await pick('#run-test');
  assert.equal(await find('#inspect-case').innerText(), 'Inspect J07');
  assert.equal(await find('#second-run, #install, #district').count(), 0);
  await pick('#inspect-case');
  assert.match(await find('.trace:focus').innerText(), /J07[\s\S]*12 fewer late ticks/);
  await pick('#second-run');
  assert.equal(await find('#inspect-case').innerText(), 'Inspect J12');
  assert.equal(await find('#install, #district').count(), 0);
  await pick('[data-show="J07"]');
  await pick('#install');
  assert.equal(await find('#district').getAttribute('data-phase'), 'Proven');
  assert.equal(await find('#district [data-source]').innerText().then(s => s.toLowerCase()), 'synthetic simulation');
  assert.match(await find('#district [data-receipt]').innerText(), /All six checks passed/);
  assert.equal(await find('#receipt-title:focus').count(), 1);
  assert.match(await find('#receipt-title').innerText(), /stamp-01 · 93 late ticks saved/);
  for (const [i, name] of ['Yard', 'Drive', 'Intake'].entries()) {
    const camera = '#district button[data-view]';
    if (!i && keyboard) await tab(camera + ':first-of-type');
    if (i && keyboard) await key('ArrowRight');
    if (!keyboard) await find(camera).nth(i).tap();
    assert.ok((await find('#district [data-caption]').innerText()).startsWith(name));
    const image = find('#district [data-lens] img:visible');
    assert.equal(await image.count(), 1);
    assert.ok(await image.evaluate(async el => { await el.decode(); return el.naturalWidth > 0; }));
  }
  await pick('.manifest > details > summary');
  assert.match(await find('#tapes').innerText(), /212 · 73 → 32[\s\S]*487 · 73 → 21/);
  await pick('.manifest details details summary');
  const packet = JSON.parse(await find('.manifest pre').innerText());
  assert.equal(packet.version, 1);
  assert.ok(!JSON.stringify(packet).includes(brief.transcript));
  assert.equal(packet.selectedWorker, brief.workerId);
  assert.equal(packet.hardGateVerdict.passed, true);
  assert.equal(packet.score.saved, 93);
  assert.equal(await find(packet.evidence).getAttribute('id'), packet.trialId);
  await pick('#back-to-kit');
  assert.equal(await find('#mission-focus:focus').count(), 1);
  assert.equal(await find('#district, #tapes').count(), 0);
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  assert.equal(reads, 1);
  assert.deepEqual(failures, []);
  await page.close();
  console.log('PASS North Relay → Kit → reject → repair → Foundry → receipt → Kit', width, keyboard ? 'keyboard' : 'touch');
}

(async () => {
  await verifyAdapter();
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    await opening(browser, 320);
    await opening(browser, 1280);
    await walk(browser, 320, true);
    await walk(browser, 320, false);
    await walk(browser, 1280, false);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
