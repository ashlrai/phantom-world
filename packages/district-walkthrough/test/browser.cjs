'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '..');
const evidence = join(root, 'evidence');
const captures = process.argv.includes('--captures');
if (captures) mkdirSync(evidence, { recursive: true });
const address = 'https://district.invalid/example.html';
const retired = /Lantern House|illustrated maps|twilight/i;
const privateContent = /owner|role switch|private notes|local path|internal label/i;
const read = (path) => readFileSync(join(root, path), 'utf8');

async function walkthrough(browser, files, width, height, touch) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: touch, hasTouch: touch,
    offline: true, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  const find = (selector) => page.locator(selector);
  const text = (selector) => find(selector).innerText();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // Intercept each expected main document once. Never start a listener.
  let documentBytes;
  await page.route('**/*', (route) => {
    const request = route.request();
    if (documentBytes && request.url() === address && request.resourceType() === 'document' &&
        request.method() === 'GET' && request.frame() === page.mainFrame()) {
      const body = documentBytes;
      documentBytes = undefined;
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
    }
    errors.push(request.resourceType());
    return route.abort();
  });
  async function load(bytes) {
    documentBytes = bytes;
    if (page.url() === address) await page.reload();
    else await page.goto(address);
    assert.equal(documentBytes, undefined);
  }

  // Use real keyboard traversal, never programmatically focus the target.
  async function activate(selector) {
    if (touch) return find(selector).tap();
    for (let n = 0; n < 6; n++) {
      if (await find(selector + ':focus').count()) {
        await page.keyboard.press('Enter');
        return;
      }
      await page.keyboard.press('Tab');
    }
    assert.fail('Unreachable by Tab: ' + selector);
  }

  async function check(step, mode = 'visitor') {
    const surface = await page.content() + await find('body').ariaSnapshot();
    assert.doesNotMatch(surface, privateContent);
    if (mode === 'current') assert.doesNotMatch(surface, retired);
    assert.equal(page.url(), address);
    assert.deepEqual(await page.evaluate(() => [
      document.documentElement.scrollWidth > innerWidth, localStorage.length,
      sessionStorage.length, document.cookie, history.state, document.getAnimations().length,
      document.querySelectorAll('form, input, a[href], iframe').length,
    ]), [false, 0, 0, '', null, 0, 0]);
    assert.ok(await find('button').evaluateAll((buttons) =>
      buttons.every((button) => button.getBoundingClientRect().height >= 44)));
    assert.deepEqual(errors, []);
    if (captures && step) {
      await page.screenshot({ path: join(evidence, width + '-' + step + '.png'), fullPage: true });
    }
  }

  await load(files.visitor);
  assert.equal(await text('h2'), 'Paper Kite');
  assert.equal(await text('code'), 'sample-garden/paper-kite');
  assert.equal(await text('.note strong'), 'Maintainer opted in');
  assert.deepEqual(await find('button').allTextContents(),
    ['Paper Kite', 'Lantern House', 'Request an invite', 'Refresh sample']);
  await check('arrival');
  const choose = '.choices button:last-child';
  const oldChoice = await find(choose).elementHandle();
  await activate(choose);
  const oldRequest = await find('.primary').elementHandle();
  const published = await find('.print').innerHTML();
  assert.equal(await text('h2'), 'Lantern House');
  assert.equal(await find('code').count(), 0);
  if (width > 320) {
    const action = await find('.primary').boundingBox();
    assert.ok(action.y + action.height <= height);
  }
  await check('storefront');
  await activate('.primary');
  assert.equal(await text('h3'), 'Request pending');
  assert.match(await text('.panel'), /no access, approval or room seat/);
  assert.equal(await find('h3:focus').count(), 1);
  assert.equal(await find('.primary').count(), 0);
  assert.equal(await find('.print').innerHTML(), published);
  assert.deepEqual(await find('button').allTextContents(), ['Paper Kite', 'Lantern House', 'Refresh sample']);
  await check('pending');
  await activate('.choices button:first-child');
  assert.equal(await text('h3'), 'Just visiting');
  await activate(choose);
  assert.equal(await text('h3'), 'Request pending');
  await activate('.refresh');
  assert.equal(await find('h2:focus').count(), 1);
  for (const selector of ['#announcement', 'h2']) {
    const box = await find(selector).boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= height);
  }
  assert.equal(await find('.choices').count(), 0);
  assert.equal(await text('h2'), 'Paper Kite');
  assert.equal(await text('h3'), 'Just visiting');
  await check('refresh', 'current');
  const remaining = await find('#stage').innerHTML();
  // Even retained callbacks from the old snapshot cannot restore the card.
  await oldChoice.evaluate((button) => button.click());
  await oldRequest.evaluate((button) => button.click());
  await activate('.refresh');
  assert.equal(await find('#stage').innerHTML(), remaining);
  await check(null, 'current');

  // Simulate replacing the original file with a freshly projected build.
  await load(files.fresh);
  assert.equal(await find('#stage').innerHTML(), remaining);
  await check('replacement', 'current');
  await activate('.primary');
  await activate('.refresh');
  assert.equal(await text('h3'), 'Request pending');
  assert.equal(await find('.primary').count(), 0);
  await check(null, 'current');
  await load(files.emptyNext);
  await activate('.primary');
  await activate('.refresh');
  assert.equal(await text('h2'), 'No public listings');
  assert.equal(await find('article, .primary').count(), 0);
  await check('empty', 'current');

  await page.close();
  console.log(width + 'x' + height, touch ? 'touch' : 'Tab + Enter',
    'PASS • pending only, refresh, stale controls, replacement, empty view after withdrawal');
}

async function run() {
  const { shared } = await import('../capsule.mjs');
  const { buildVisitor } = await import('../visitor.mjs');
  execFileSync(process.execPath, [join(root, 'build.mjs')]);
  const visitor = read('index.html');
  const fresh = read('refreshed.html');
  assert.doesNotMatch(visitor + fresh, privateContent);
  assert.doesNotMatch(fresh, retired);
  const emptyNext = buildVisitor({ version: 1, cards: [shared.cards[1]] }, { version: 1, cards: [] });
  const files = { visitor, fresh, emptyNext };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    console.log('Chromium', browser.version(), '• offline • reduced motion');
    await walkthrough(browser, files, 1440, 900, false);
    await walkthrough(browser, files, 390, 844, true);
    await walkthrough(browser, files, 320, 568, true);
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
