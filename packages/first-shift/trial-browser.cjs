'use strict';
const assert = require('node:assert/strict');

async function keyboard(page, selector) {
  const target = page.locator(selector);
  for (let i = 0; i < 14; i++) {
    if (await target.evaluate(el => el === document.activeElement)) {
      return page.keyboard.press(selector.includes('input') ? 'Space' : 'Enter');
    }
    await page.keyboard.press('Tab');
  }
  assert.fail('No tab stop for ' + selector);
}

async function checkRace(page, act, reduced) {
  const seek = page.locator('#race-seek');
  if (reduced) {
    assert.equal(await page.locator('#race-play').innerText(), 'Play');
    await act('#race-step');
  } else {
    await page.waitForFunction(() => Number(document.querySelector('#race-seek').value) >= 1);
    await act('#race-play');
    await seek.fill('1');
  }
  const tiles = page.locator('#spark-line');
  const first = await tiles.textContent();
  assert.equal(first, 'N1N2×');
  assert.match(await page.locator('#pairs').textContent(), /N2→S/);
  await seek.press('End');
  assert.equal(await page.locator('#spark-time').innerText(), '4 ticks');
  await seek.press('Home');
  assert.equal(await tiles.textContent(), '');
  await seek.press('ArrowRight');
  assert.equal(await tiles.textContent(), first);
  await page.waitForTimeout(620);
  assert.equal(await seek.inputValue(), '1');
}

async function checkVerdict(page, act, stage) {
  const advance = '#advance';
  const gate = page.locator('#gate-list .failed');
  await act(advance);
  assert.equal(await page.locator('#trial-title').innerText(), 'Faster. Rejected.');
  assert.equal(await gate.count(), stage ? 1 : 3);
  await act('#receipt summary');
  const trace = await page.locator('#trace').innerText();
  assert.ok(trace.includes(stage ? 'N4→N' : 'N2→S'));
  assert.equal(await page.locator('#yard').getAttribute('data-upgrade'), stage ? 'twin' : null);
  await act('#rerun');
  await act(advance);
  await act('#receipt summary');
  assert.equal(await page.locator('#trace').innerText(), trace);
  await act(advance);
  if (stage) {
    await act('input#copy');
    await act(advance);
    await act(advance);
    assert.equal(await gate.count(), 0);
    assert.equal(await page.locator('#delta').innerText(), '0');
    assert.equal(await page.locator(advance).innerText(), 'Refit Spark');
    await act(advance);
    await act('input#copy');
  }
  const name = stage ? 'Take the oldest matching crate' : 'Wait for the matching chute';
  assert.ok(await page.getByRole('checkbox', { name, exact: true }).isVisible());
  await act('input#route');
  if (!stage) {
    await act('input#split');
    await act(advance);
    await act(advance);
    assert.equal(await gate.count(), 1);
    assert.match(await gate.textContent(), /accessibility/);
    assert.equal(await page.locator('#yard[data-upgrade]').count(), 0);
    await act(advance);
    await act('input#stamp');
  }
  await act(advance);
  await act(advance);
  assert.deepEqual(await page.locator('#metric b').allTextContents(),
    stage ? ['6', '4', '-2'] : ['8', '5', '-3']);
  assert.equal(await page.locator('#gate-list .passed').count(), 3);
  await act(advance);
  assert.equal(await page.locator('#yard').getAttribute('data-upgrade'), stage ? 'bypass' : 'twin');
  assert.equal(await page.locator('#yard.open').count(), 0);
  assert.equal(await page.locator('#seek').inputValue(), '42');
  assert.ok(await page.locator('#factory-award').isVisible());
  await page.waitForFunction(id => getComputedStyle(document.getElementById(id)).opacity === '1',
    stage ? 'bypass' : 'twin-hall');
}

module.exports = async function trials(page, fits, touch) {
  const act = selector => touch ? page.tap(selector) : keyboard(page, selector);
  await fits(page, '#trial-entry');
  await act('#trial-entry');
  assert.equal(await page.evaluate(() => window.actions.length), 1);
  assert.equal(await page.locator('#trial-title:focus').count(), 1);
  assert.ok(await page.getByRole('dialog', { name: 'One idle chute', exact: true }).isVisible());
  await page.keyboard.press('Shift');
  assert.equal(await page.locator('dialog[open]').count(), 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#trial-entry:focus').count(), 1);
  if (!touch) await page.keyboard.press('Shift+Tab');
  await act('#moment');
  await fits(page, '#meet > summary, #job-link');
  await act('#meet > summary');
  const welcome = await page.locator('#meet').innerText();
  for (const text of ['shared world', 'private factory', 'zero compute']) assert.ok(welcome.includes(text));
  await act('#try-trials');
  for (const stage of [0, 1]) {
    if (stage) await act('#trial-entry');
    assert.match(await page.locator('#trial-step').innerText(), /BASELINE/i);
    await fits(page, '#advance');
    await act('#advance');
    await act('#advance');
    if (!stage) await checkRace(page, act, touch);
    await checkVerdict(page, act, stage);
  }
  await act('#trial-entry');
  await act('#reset-trials');
  assert.equal(await page.locator('#yard[data-upgrade]').count(), 0);
  assert.equal(await page.locator('#trials').evaluate(el => el.scrollWidth > el.clientWidth), false);
  if (touch) assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  console.log('PASS leader preview, two trials, blocked refit, receipt, replay, cosmetic upgrades, reset',
    touch ? '320 touch reduced' : '1280 keyboard');
  await page.context().close();
};
