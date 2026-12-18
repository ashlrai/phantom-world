'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

const html = execFileSync(process.execPath, [join(__dirname, 'build.mjs'), '--stdout']);
const url = 'http://127.0.0.1/queue';
const job = 'https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937';
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

async function start(browser, width, height, touch) {
  const page = await browser.newPage({
    viewport: { width, height }, offline: true, hasTouch: touch, isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(3500);
  const loads = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('websocket', () => errors.push('Unexpected socket'));
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text());
  });
  await page.context().route('**/*', route => {
    const target = route.request().url();
    loads.push(target);
    if (target === url && loads.length === 1) return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
    if (target === job) return route.fulfill({ body: 'Intercepted offline', contentType: 'text/plain' });
    return route.abort();
  });
  await page.goto(url);
  await page.evaluate(() => {
    window.actions = 0;
    document.addEventListener('click', () => window.actions++, true);
  });
  const act = id => touch ? page.locator(id).tap() : page.locator(id).press('Enter');
  const text = id => page.locator(id).innerText();
  return { page, act, text, errors, loads, touch };
}

async function checkBounds(page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    [...document.querySelectorAll('#stops button')].every(btn => {
      const box = btn.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && box.height >= 44 && btn.scrollWidth <= btn.clientWidth;
    }));
  assert.ok(fits, 'Station controls fit the viewport and retain touch targets');
}

async function checkSelection(page, mode, status) {
  assert.equal(await page.locator('body').getAttribute('data-mode'), mode);
  assert.equal(await page.locator('#status').innerText(), status);
  assert.equal(await page.locator('#record').getAttribute('aria-pressed'), String(mode === 'public'));
  assert.equal(await page.locator('#demo').getAttribute('aria-pressed'), String(mode === 'exercise'));
  assert.equal(await page.locator('#compare').isVisible(), mode === 'public');
}

async function publicReceipt({ page, act, text, loads, touch }) {
  await checkSelection(page, 'public', 'Offline archive · Stale for current use');
  assert.equal(await page.locator('#' + (touch ? 'list' : 'world')).getAttribute('aria-pressed'), 'true');
  await checkBounds(page);
  if (!touch) {
    for (let n = 0; n < 22 && !(await page.locator('#stop-gate:focus').count()); n++) await page.keyboard.press('Tab');
    assert.equal(await page.locator('#stop-gate:focus').count(), 1);
  }
  await act('#stop-gate');
  assert.equal(await page.evaluate(() => window.actions), 1);
  assert.equal(await page.locator('#close:focus').count(), 1);
  assert.match(await text('#station'), /Fast gate · Passed/);
  assert.match(await text('#details'), /50177037388 \/ 1/);
  assert.match(await text('#details'), /2026-12-18T20:41:14Z/);
  assert.deepEqual(loads, [url]);
  const popup = page.waitForEvent('popup');
  await act('#source');
  const target = await popup;
  await target.waitForLoadState();
  assert.deepEqual(loads, [url, job]);
  assert.deepEqual(await target.evaluate(() => [window.opener, document.referrer]), [null, '']);
  await target.close();
  await page.bringToFront();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#stop-gate:focus').count(), 1);
  await act(touch ? '#world' : '#list');
  await checkBounds(page);
  await act('#stop-gate');
  assert.equal(await page.locator('#source').getAttribute('href'), job);
  await act('#close');
  await act('#stop-deploy');
  assert.equal(await page.locator('#source').getAttribute('href'), null);
  assert.match(await text('#station'), /Unknown/);
  await act('#back');
  await act('#scope summary');
  assert.match(await text('#scope'), /load balancer/);
}

async function compareVersions({ page, act, text, touch }) {
  const before = await text('#stops');
  await act('#compare');
  assert.equal(await text('#station'), 'Different commits');
  assert.equal(await page.locator('#source').getAttribute('href'), null);
  const body = await text('#details');
  assert.match(body, /Same commit/);
  assert.match(body, /eaa4254db46ba3782d8388109fa3eab5996c8944/);
  assert.match(body, /72b63aecbc63a6b6bec05c8848b6e1a5c28dcfe0/);
  assert.equal(await page.locator('#details dd').getByText('Unknown', { exact: true }).count(), 3);
  const links = page.locator('#citations a');
  assert.equal(await links.count(), 4);
  assert.ok(await links.evaluateAll(nodes => nodes.every(node =>
    node.target === '_blank' && node.rel === 'noopener noreferrer' && node.referrerPolicy === 'no-referrer')));
  assert.equal(await page.locator('#receipt').evaluate(node => node.scrollWidth > node.clientWidth), false);
  await act('#back');
  assert.equal(await page.locator('#compare:focus').count(), 1);
  assert.equal(await text('#stops'), before);
  await act(touch ? '#list' : '#world');
  await act('#compare');
  assert.equal(await text('#station'), 'Different commits');
  await page.keyboard.press('Escape');
  await act('#stop-release');
  assert.equal(await text('#station'), 'Release · Unknown');
  assert.equal(await page.locator('#citations').isHidden(), true);
  await act('#close');
}

async function playback({ page, act, text }) {
  const range = page.locator('#seek');
  await act('#play');
  await page.waitForFunction(() => document.getElementById('seek').value === '1');
  assert.equal(await range.inputValue(), '1');
  await act('#play');
  await page.waitForTimeout(2600);
  assert.equal(await range.inputValue(), '1');
  await range.press('ArrowRight');
  assert.match(await text('#stop-site'), /Running/);
  assert.match(await text('#stop-gate'), /Created/);
  await range.fill('5');
  assert.match(await text('#stop-gate'), /Passed/);
  assert.match(await text('#stop-merge'), /Unknown/);
  assert.equal(await page.locator('#diorama.crossed').count(), 0);
  await act('#next');
  assert.equal(await page.locator('#diorama.crossed').count(), 1);
  await act('#inspect');
  assert.match(await text('#details'), /90d71f5cd4aba3c1d2cd7fef645094e900983418/);
  await act('#close');
}

async function trial({ page, act, text }) {
  await act('#demo');
  await checkSelection(page, 'exercise', 'Synthetic · Fictional clock and roles');
  assert.match(await text('#edition'), /SYNTHETIC/i);
  assert.match(await text('#stop-gate'), /Failed/);
  assert.match(await text('#stop-review'), /Blocked/);
  await checkBounds(page);
  await act('#inspect');
  assert.match(await text('#details'), /35 seconds/);
  assert.match(await text('#details'), /Test steward/);
  assert.equal(await page.locator('#source').isHidden(), true);
  await act('#close');
  await act('#next');
  assert.match(await text('#stop-gate'), /Queued/);
  assert.match(await text('#stop-site'), /Queued/);
  assert.match(await text('#edition'), /ATTEMPT 2/i);
  await act('#stop-gate');
  await act('#prior');
  assert.match(await text('#stop-review'), /Blocked/);
  await page.locator('#seek').press('Home');
  assert.match(await text('#stop-issue'), /Filed/);
  for (let step = 1; step <= 15; step++) {
    await page.locator('#seek').press('ArrowRight');
    assert.match(await text('#stop-deploy'), /Unknown/);
    if (step === 12) assert.match(await text('#stop-sign'), /Unknown/);
    if (step === 13) assert.match(await text('#stop-release'), /Unknown/);
  }
  assert.match(await text('#stop-eligible'), /Eligible/);
  await act('[data-answer=eligible]');
  assert.match(await text('#answer'), /permission only/);
  await act('[data-answer=deploy]');
  assert.match(await text('#answer'), /No delivery/);
}

async function recovery({ page, act, text, touch }) {
  for (const label of ['stale', 'offline']) {
    await act('#next');
    assert.ok((await text('#headline')).includes(label));
    assert.equal(await page.locator('#stops [data-tone=dim]').count(), 12);
    assert.equal(await page.locator('#question').isVisible(), false);
    assert.equal(await page.locator('#diorama.crossed').count(), 0);
  }
  await act('#next');
  assert.match(await text('#stop-eligible'), /Eligible/);
  assert.match(await text('#stop-deploy'), /Unknown/);
  await act('#next');
  assert.match(await text('#stop-deploy'), /Deployed/);
  assert.equal(await page.locator('#beacon').isVisible(), true);
  await act('[data-answer=deploy]');
  assert.match(await text('#answer'), /D4 names East Pier/);
  await act('#stop-deploy');
  assert.match(await text('#details'), /L-17 → C7 → M8 → A9 → R3 → D4/);
  await act('#back');
  const final = await text('#stops');
  await page.selectOption('#jump', '6');
  await page.locator('#seek').press('End');
  assert.equal(await text('#stops'), final);
  if (touch) assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  await act('#record');
  await checkSelection(page, 'public', 'Offline archive · Stale for current use');
  assert.match(await text('#edition'), /#14518 · Attempt 1/i);
  assert.equal(await page.locator('#beacon').isVisible(), false);
  assert.match(await text('#stop-deploy'), /Unknown/);
}

async function checkWorkshopHelp(first, section, touch) {
  const notice = first.locator(section + ' .workshop-help');
  const summary = notice.locator('summary');
  assert.match(await summary.innerText(), /Neighbor · Standalone only/);
  if (touch) await summary.tap();
  else {
    const previous = first.locator(section === '#paths' ? '#play' : '#cross h2');
    await previous.press('Tab');
    assert.equal(await notice.locator('summary:focus').count(), 1);
    await summary.press('Enter');
  }
  await notice.locator('p').last().waitFor({ state: 'visible' });
  assert.match(await notice.innerText(), /Workshop forms are unavailable here.*First-Shift\.html.*Neighbor/s);
  assert.match(await notice.innerText(), /Upgrade Trials/);
  await notice.evaluate(el => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await notice.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.top >= -1 && box.bottom <= innerHeight + 1 && el.scrollWidth <= el.clientWidth;
  }), 'Workshop guidance fits in view');
  assert.equal(await first.locator('iframe, form, [data-open="workshop"]').count(), 0);
  if (touch) await summary.tap();
  else await summary.press('Space');
  assert.equal(await notice.getAttribute('open'), null);
}

async function nestedPaths(first, touch) {
  const choose = selector => touch ? first.locator(selector).tap() : first.locator(selector).press('Enter');
  await checkWorkshopHelp(first, '#paths', touch);
  await choose('#trial-entry');
  await first.locator('#trials').waitFor();
  assert.match(await first.locator('#trial-step').innerText(), /Twin line/i);
  await choose('#trial-close');
  await choose('#play');
  await choose('[data-choice=hold]');
  await choose('[data-choice=hold]');
  await choose('[data-choice=clear]');
  await first.locator('#cross').waitFor();
  await checkWorkshopHelp(first, '#cross', touch);
  await choose('#cross [data-open=tape]');
  const tape = first.frameLocator('iframe[title="Shift Tape"]');
  await tape.locator('#play').waitFor();
  await choose('#return');
  await first.locator('#cross').waitFor();
}

async function film({ page, act, loads, errors, touch }) {
  await act('#film');
  const first = page.frameLocator('iframe[title="First Shift"]');
  assert.equal(await page.locator('#screen iframe').getAttribute('sandbox'), 'allow-scripts');
  await nestedPaths(first, touch);
  await act('#film');
  assert.equal(await page.locator('iframe').count(), 0);
  await act('#film');
  const moment = first.locator('#moment');
  if (touch) await moment.tap();
  else await moment.press('Enter');
  await first.locator('#hold-proof').waitFor({ state: 'visible' });
  assert.equal(await first.locator('#seek').inputValue(), '42');
  await first.locator('#meet > summary').click();
  await first.locator('#try-trials').click();
  assert.equal(await first.locator('#trials').isVisible(), true);
  await act('#film');
  assert.equal(await page.locator('iframe').count(), 0);
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  assert.deepEqual(loads, [url, job]);
  assert.deepEqual(errors, []);
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    console.log('Chromium', browser.version(), html.length, 'bytes');
    for (const [width, height, touch] of [[320, 568, true], [1280, 800, false]]) {
      const visit = await start(browser, width, height, touch);
      await publicReceipt(visit);
      await compareVersions(visit);
      await playback(visit);
      await trial(visit);
      await recovery(visit);
      await film(visit);
      console.log('PASS', width, 'queue, one activation to evidence, 4.0.17 split, isolated target, both views, retry, release, loss, recovery, both nested Workshop notices, Trials, Shift Tape');
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
