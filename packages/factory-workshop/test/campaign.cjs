'use strict';
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { chromium } = require('playwright');

const origin = 'http://127.0.0.1/';
const portable = execFileSync(process.execPath, [join(__dirname, '..', 'standalone.cjs'), '--trials']);
const files = ['index.html', 'charter.js', 'workshop.js', 'workshop.css', 'trial-engine.js', 'proposal.js', 'trials.js', 'trials.css'];

async function exercise(browser, standalone, keyboard, width, height = 860) {
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : height }, offline: true, serviceWorkers: 'block',
    hasTouch: !keyboard, reducedMotion: keyboard ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(4500);
  const entry = standalone ? 'Trials.html' : 'index.html';
  const errors = [];
  let reads = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (['warning','error'].includes(m.type())) errors.push(m.text()); });
  for (const type of ['websocket', 'download', 'popup']) page.on(type, () => errors.push(type));
  await page.route('**/*', route => {
    const request = route.request();
    const file = (standalone ? [entry] : files).find(f => request.url() === origin + f);
    if (!file || request.method() !== 'GET') {
      errors.push(request.url());
      return route.abort();
    }
    reads++;
    return route.fulfill(standalone ? { body: portable, contentType: 'text/html; charset=utf-8' } :
      { path: join(__dirname, '..', file) });
  });
  const key = value => page.keyboard.press(value);
  const text = selector => page.locator(selector).innerText();
  async function tabTo(selector) {
    const focused = page.locator(selector).and(page.locator(':focus'));
    for (let i = 0; i < 40; i++) {
      if (await focused.count()) return;
      await key('Tab');
    }
    assert.fail('Tab did not reach ' + selector);
  }
  async function fits() {
    const overflow = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll(
      '#trials .board, #trials button, #trials pre, #trials table, #trials .island')].filter(
        node => node.scrollWidth > node.clientWidth + 1).map(n => n.id || n.tagName));
    assert.deepEqual(overflow, []);
  }
  async function pick(selector) {
    if (keyboard) {
      await tabTo(selector);
      await key('Enter');
    } else await page.tap(selector);
    await fits();
  }
  async function setDesign(index, guard) {
    if (keyboard) {
      await tabTo('[name="policy"]:checked');
      const chosen = () => page.locator('[name="policy"]:checked').inputValue();
      const goal = ['due', 'short', 'batch'][index];
      for (let i = 0; i < 3 && await chosen() !== goal; i++) await key('ArrowRight');
      assert.equal(await chosen(), goal);
      await tabTo('#guard');
      await key('Home');
      for (let i = 1; i < guard; i++) await key('ArrowDown');
    } else {
      await page.locator('.rule').nth(index).tap();
      await page.selectOption('#guard', String(guard));
    }
  }
  async function checkVerdict(delta, ticket, reason) {
    assert.equal(await text('.net'), delta);
    assert.equal(await text('#inspect-case'), 'Inspect ' + ticket);
    assert.match(await text('.lead'), reason);
    assert.equal(await page.locator('#mission-focus:focus').getAttribute('aria-describedby'), 'verdict-text');
    const visible = await page.locator('.verdict').evaluate(panel => {
      const { top, bottom } = panel.getBoundingClientRect();
      const actions = [...panel.querySelectorAll('button')];
      return top >= 0 && bottom <= innerHeight &&
        actions.every(button => button.offsetWidth >= 44 && button.offsetHeight >= 44);
    });
    assert.ok(visible, 'The verdict, explanation and touch targets fit in the first viewport');
    assert.equal(await page.locator('#install, #second-run, .stamped').count(), 0);
  }
  async function stamp() {
    const ticket = page.locator('[data-show]').filter({ hasText: /\+\d/ }).first();
    const id = await ticket.getAttribute('data-show');
    await pick('[data-show="' + id + '"]');
    assert.match(await text('.trace'), /Required/);
    assert.match(await text('.stamped'), /Evidence stamped/);
  }
  await page.goto(origin + entry);
  if (!standalone) await pick('#open-trials');
  assert.match(await text('#mission-focus'), /Founder/);
  if (keyboard) assert.equal(await page.locator('.plant').evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  await pick('#delegate');
  await pick('[data-find="J01"]');
  assert.equal(await page.locator('#craft').count(), 0);
  for (const [i, target] of ['J10', 'J12', 'J10'].entries()) {
    await pick('[data-find="' + target + '"]');
    await pick('#craft');
    if (!i) {
      await pick('#run-test');
      assert.equal(await text('#mission-focus'), 'Rejected');
      await checkVerdict('47 fewer late ticks', 'J04', /J04 was passed 6 times. The limit is 3/);
      assert.match(await text('.seals'), /Fair queue · Fail J04/);
      await pick('.timebox summary');
      if (keyboard) await tabTo('#tick');
      else await page.focus('#tick');
      await key('End');
      assert.equal((await text('#heads')).match(/12 done/g).length, 2);
      await pick('[data-show="J04"]');
      assert.equal(await page.locator('#install, #second-run').count(), 0);
      await pick('#revise');
      await setDesign(1, 2);
      await pick('#run-test');
      await stamp();
      await pick('#second-run');
      assert.equal(await text('#mission-focus'), 'No upgrade');
      await checkVerdict('4 more late ticks', 'J03', /J03 had 7 more late ticks/);
      await pick('#inspect-case');
      assert.match(await text('.trace:focus'), /J03[\s\S]*7 more late ticks/);
      assert.equal(await page.locator('.stamped').count(), 0);
      assert.equal(await page.locator('#install').count(), 0);
      await pick('#revise');
    }
    await setDesign(i, [2, 1, 3][i]);
    await pick('#run-test');
    await stamp();
    await pick('#second-run');
    if (!i) {
      await pick('#flip');
      assert.match(await text('.lead'), /Evidence stamped for 212\.$/);
      await pick('#flip');
      assert.match(await text('.lead'), /Inspect a saving to stamp this run\.$/);
    }
    assert.equal(await page.locator('#install').count(), 0);
    await stamp();
    await pick('#install');
    assert.match(await text('.under'), new RegExp((i + 1) + ' of 3 upgrades'));
    if (!i) {
      await pick('#preview-review');
      await pick('#cancel-preview');
      assert.match(await text('.board'), /Cancelled/);
      await pick('#preview-review');
      await pick('#make-preview');
      await pick('.board details:nth-of-type(1) summary');
      await pick('.board details:nth-of-type(2) summary');
      const proposal = JSON.parse(await text('#proposal-data'));
      assert.equal(proposal.execution, 'unconfirmed');
      assert.equal(proposal.submitted, false);
      assert.deepEqual(proposal.scope, ['packages/factory-workshop/README.md']);
      await pick('#reject-review');
      assert.match(await text('.board'), /Rejected locally/);
      assert.equal(await page.locator('#proposal-data').count(), 0);
    }
    if (i < 2) await pick('#advance');
  }
  assert.match(await text('#mission-focus'), /All three/);
  await pick('#advance');
  assert.match(await text('.under'), /0 of 3/);
  if (!keyboard) {
    await page.selectOption('#task', '2');
    await page.selectOption('#cap', '4');
    await pick('#delegate');
    assert.match(await text('.board .mono'), /SIGNAL DESK · 4 MOVES/);
    await pick('[data-find="J10"]');
    await pick('#craft');
    await page.selectOption('#rack', 'fixed');
    await pick('#run-test');
    assert.match(await text('.seals'), /Lane isolation · Fail/);
    assert.match(await text('.seals'), /Readable type · Fail/);
    assert.equal(await page.locator('#install, #second-run').count(), 0);
    await pick('#to-workshop');
    await pick('#open-trials');
    assert.equal(await text('#mission-focus'), 'Rejected');
  }
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  assert.equal(reads, standalone ? 1 : files.length);
  assert.deepEqual(errors, []);
  console.log('PASS', entry, width, keyboard ? 'keyboard' : 'touch', 'all three stations, both seeds, fail, revise, review, cancel, reject and replay');
  await page.close();
}

(async () => {
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    await exercise(browser, true, true, 320);
    await exercise(browser, false, false, 320);
    await exercise(browser, true, false, 1280);
    await exercise(browser, true, true, 1024, 640);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
