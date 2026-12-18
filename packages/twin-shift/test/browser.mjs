import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openDesks } from '../play.mjs';
import { captureDirectory } from './captures.mjs';

const captures = captureDirectory(process.argv.slice(2));
if (captures) console.log('Screenshots in', captures);
async function shot(page, name) {
  if (!captures) return;
  await page.waitForTimeout(950);
  await page.screenshot({ path: join(captures, name + '.png'), fullPage: true });
}
const desktop = { viewport: { width: 1150, height: 830 } };
const phone = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
};
const choices = ['Awaiting start', 'Fresh start', 'Signal unknown', 'Test passed', 'Change merged'];
const routes = ['Hold here', 'Power rail', 'Hold here', 'Hold here', 'Cross bridge'];
const merge = '90d71f5cd4aba3c1d2cd7fef645094e900983418';

async function has(page, id, word) {
  await page.waitForFunction(([id, w]) => document.querySelector(id)?.textContent.includes(w), [id, word], {
    timeout: 6000,
  });
}
async function use(page, name) {
  const button = page.getByRole('button', { name, exact: true });
  await button.waitFor({ timeout: 5000 });
  const bounds = await button.boundingBox();
  assert.ok(bounds.height >= 44);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (page.viewportSize().width <= 400) await button.tap();
  else {
    await button.focus();
    await page.keyboard.press('Enter');
  }
}
async function book(page, count) {
  await use(page, 'Receipt book · ' + count + '/5');
  assert.equal(await page.locator('article').count(), count);
  const ledger = await page.locator('#content').innerText();
  assert.ok(ledger.includes('Historical public replay · No authority.'));
  assert.ok(ledger.includes('Worker claim, deployment and current activity are unknown.'));
  assert.ok(ledger.includes('Job 154739757937 · Run 50177037388 · Attempt 1'));
  assert.ok(ledger.includes('Head 41d43461d7242b1d9e868a9ac1b7e9cb8786962d'));
  assert.equal(ledger.includes(merge), count === 5);
  await page.keyboard.press('Escape');
  return ledger;
}
async function pairTest() {
  const session = await openDesks({ headless: true, profiles: [desktop, phone] });
  const [a, b] = session.pages;
  const both = (id, word) => Promise.all([a, b].map((page) => has(page, id, word)));
  try {
    assert.notEqual(a.context(), b.context());
    assert.notEqual(a.context().browser(), b.context().browser());
    await both('footer', 'Offline replay');
    await both('footer', 'No live actions');
    // The second hello repaints the first desk. Wait for its visible invitation
    // so that repaint cannot replace the focused Take button before Enter.
    await has(a, '#crew', 'Dawn · invited');
    await shot(a, '01-entry');
    await use(a, 'Take Inspect');
    await has(a, '#prompt', 'Waiting');
    await use(b, 'Take Route');
    await has(a, '#choices', 'Awaiting start');
    await has(b, '#prompt', 'Watch for');
    for (let i = 0; i < 5; i++) {
      if (i === 2) {
        await use(a, 'Still running');
        await has(a, '#feedback', 'Try again');
        await has(b, '#feedback', 'partner is checking');
      }
      await use(a, choices[i]);
      await has(b, '#prompt', 'Which track');
      if (i === 2) {
        await use(b, 'Pause link');
        await has(a, '#prompt', 'Partner paused');
        await has(b, '#prompt', 'Desk paused');
        await shot(a, '02-paused');
        await b.reload();
        await both('#sync', 'Dawn reconnected');
        await both('#count', '1 rejoins');
        await both('#slipTitle', 'Signal unknown');
        await both('#points', '200 / 500');
        await shot(b, '03-reconnected');
        console.log('PASS paired link held at 61s, real reload, same pending handoff and score');
      }
      if (i === 3) {
        await use(b, 'Cross bridge');
        await has(b, '#feedback', 'Try again');
        assert.equal((await book(b, 3)).includes(merge), false);
      }
      await use(b, routes[i]);
      await both('#book', i + 1 + '/5');
      if (i === 2) {
        await use(b, 'Repeat last move');
        await both('#sync', 'Counted once');
        await both('#points', '280 / 500');
        await both('#count', '1 repeats');
        await shot(a, '04-repeat');
      }
    }
    await both('#points', '460 / 500');
    assert.equal(await book(a, 5), await book(b, 5));
    console.log('PASS duplicate counted once, premature crossing held, identical five receipts, 460/500');
    await use(a, 'Swap & replay');
    await has(b, '#feedback', 'Rook is ready');
    await use(b, 'Swap & replay');
    await both('#run', '02');
    await has(a, '#role', 'Route');
    await has(b, '#role', 'Inspect');
    for (let i = 0; i < 5; i++) {
      if (i === 2) await has(b, '#feedback', 'Practice stop');
      if (i === 3) {
        await has(b, '#prompt', 'Which result is visible?');
        const ledger = await book(a, 3);
        await b.reload();
        await both('#sync', 'Dawn reconnected');
        await both('#count', '2 rejoins');
        await both('#points', '300 / 500');
        await has(b, '#clue', 'merge unseen');
        await has(a, '#slipTitle', 'Awaiting signal');
        assert.equal(await book(b, 3), ledger);
        console.log('PASS reloaded Inspect after swap, preserved three receipts, Route still waiting');
      }
      await use(b, ['No worker proof', 'Gate job', 'No fresh update', 'Fast gate only', 'Matching head'][i]);
      if (i === 3) await has(a, '#feedback', 'Practice stop');
      if (i === 4) {
        await both('#slipTitle', 'Matching head');
        await a.reload();
        await both('#sync', 'Rook reconnected');
        await both('#count', '3 rejoins');
        await both('#points', '400 / 500');
        await both('#slipTitle', 'Matching head');
        await has(a, '#prompt', 'Which track is safe?');
        assert.equal(await book(a, 4), await book(b, 4));
        console.log('PASS Rook reloaded at Crossing, same four receipts, pending final route');
      }
      await use(a, routes[i]);
      await both('#book', i + 1 + '/5');
    }
    await both('#points', '500 / 500');
    await both('#clue', '+40 points');
    await shot(a, '05-improvement');
    assert.equal(await book(a, 5), await book(b, 5));
    await use(a, 'Receipt book · 5/5');
    await a.locator('article').last().scrollIntoViewIfNeeded();
    await shot(a, '06-receipts');
    assert.deepEqual(session.errors, []);
    console.log(
      'PASS both consented, swapped desks, practice cues, 500/500 (+40), no page WebSockets or external requests',
    );
  } finally {
    await session.close();
  }
}
async function soloTest() {
  const session = await openDesks({
    headless: true,
    solo: true,
    profiles: [{ ...phone, viewport: { width: 320, height: 720 } }],
  });
  const [page] = session.pages;
  try {
    await use(page, 'How to play');
    await page.keyboard.press('Escape');
    await page.keyboard.press('1');
    for (let i = 0; i < 5; i++) {
      await has(page, '#prompt', 'What does');
      await use(page, choices[i]);
      await use(page, routes[i]);
    }
    await has(page, '#points', '500 / 500');
    assert.equal(await page.locator('#train').evaluate((e) => getComputedStyle(e).transitionDuration), '0s');
    assert.ok((await book(page, 5)).includes('Merge ' + merge));
    await use(page, 'Replay shift');
    await has(page, '#run', '02');
    assert.deepEqual(session.errors, []);
    console.log('PASS solo at 320px with reduced motion, touch, keyboard, receipt book and replay');
  } finally {
    await session.close();
  }
}
await pairTest();
await soloTest();
