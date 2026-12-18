import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openFerry } from '../ferry/play.mjs';
import { captureDirectory } from './captures.mjs';

const args = process.argv.slice(2);
const wall = args.includes('--wall');
const captures = captureDirectory(args.filter((a) => a !== '--wall'));
if (captures) console.log('Captures', captures);
const desktop = { viewport: { width: 625, height: 815 } };
const phone = {
  viewport: { width: 320, height: 740 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
};
let simulated = 0;
const session = await openFerry({
  profiles: [desktop, phone],
  headless: true,
  clock: wall ? undefined : () => simulated,
});
const [rook, dawn] = session.pages;
const both = (fn) => Promise.all(session.pages.map((page) => fn(page)));
const state = (p) => p.evaluate(() => window.twinDesk({ type: 'view' }));
const view = (p, id) => p.locator('#' + id).innerText();
const wait = (p, id, t) =>
  p
    .locator('#' + id)
    .filter({ hasText: t })
    .waitFor({ timeout: 8000 });
const shot = async (p, file) => {
  if (captures) await p.screenshot({ path: join(captures, file + '.png'), fullPage: true });
};
async function press(p, el) {
  await el.waitFor();
  const box = await el.boundingBox();
  assert.ok(
    box.height >= 44 && box.width >= 44 && box.x >= 0 && box.x + box.width <= p.viewportSize().width + 1,
  );
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (p === dawn) await el.tap();
  else {
    await el.focus();
    await p.keyboard.press('Enter');
  }
}
const button = (p, name) => press(p, p.getByRole('button', { name, exact: true }));
async function turn(actor, partner, step, name) {
  await wait(actor, 'handoff', step + ' · Your turn');
  await wait(partner, 'handoff', step + ' · ' + name + '’s turn');
  assert.equal(await partner.locator('#choices button').count(), 0);
}
async function swapDesks() {
  await both((p) => wait(p, 'handoff', '0/2 votes'));
  await wait(rook, 'clue', 'Your next job is Route');
  await wait(dawn, 'clue', 'Your next job is Inspect');
  const vote = await dawn.getByRole('button', { name: 'Swap & replay' }).elementHandle();
  await vote.focus();
  const before = await vote.boundingBox();
  await button(rook, 'Swap & replay');
  await wait(rook, 'prompt', 'Waiting for your partner');
  await wait(dawn, 'handoff', '1/2 votes · Rook voted to swap');
  assert.ok(await vote.evaluate((b) => b.isConnected && b === document.activeElement));
  assert.deepEqual(await vote.boundingBox(), before);
  await rook.reload();
  await wait(rook, 'handoff', '1/2 votes · You voted to swap');
  assert.equal(await rook.locator('#choices button').count(), 0);
  assert.equal((await state(dawn)).run, 1);
  await shot(dawn, 'swap');
  await button(rook, 'Mail log');
  assert.equal(await rook.locator('#ledger article').count(), 6);
  await button(dawn, 'Swap & replay');
  await wait(rook, 'role', 'Now Route');
  await wait(dawn, 'role', 'Now Inspect');
  assert.ok(await rook.locator('dialog').isHidden());
  assert.equal(await rook.evaluate(() => document.activeElement.id), 'book');
  await button(rook, 'Mail log');
  await wait(rook, 'ledger', '0 bags finished');
  assert.equal(await rook.locator('#ledger article').count(), 0);
  await rook.keyboard.press('Escape');
  await turn(rook, dawn, '1 · Send', 'Rook');
}
async function firstSwappedBag() {
  await button(rook, 'Moon · 7 m');
  await turn(dawn, rook, '2 · Match', 'Dawn');
  await button(dawn, 'Moon · R77 · A2');
  await turn(dawn, rook, '3 · Flag', 'Dawn');
  await wait(dawn, 'prompt', 'One check failed');
  await button(dawn, 'Hold');
  await turn(rook, dawn, '4 · Land', 'Rook');
  await button(rook, 'Wait at buoy');
  await turn(rook, dawn, '1 · Send', 'Rook');
  const [left, right] = await both(state);
  assert.deepEqual(left.log, right.log);
  assert.equal(left.summary.mail, 1);
  assert.equal(left.summary.score, 60);
  assert.equal(await view(rook, 'role'), 'Rook / Route');
  assert.equal(await view(dawn, 'role'), 'Dawn / Inspect');
  console.log('PASS one vote held through reload, next roles announced, swapped crew landed one steady bag');
}
async function jump(ms) {
  assert.ok(!wall);
  while (ms > 0) {
    const step = Math.min(ms, 3000);
    simulated += step;
    ms -= step;
    await both(state);
  }
}
async function inspectFlag() {
  const description = await view(rook, 'prompt');
  if (description.startsWith('Start') && Number(description.match(/^Start · (\d{1,3})s ago$/)?.[1]) <= 60)
    return 'Fresh start';
  if (/passed/.test(description)) return 'Check only';
  if (/same revision|Matching merge/.test(description)) return 'Matched merge';
  return 'Hold';
}
// Solve only from the on-screen labels. Never read the writer's answer key.
async function bag({ rush = false, reload = false, late = false, miss = false } = {}) {
  await wait(dawn, 'prompt', 'Send a channel');
  const draft = Number((await view(dawn, 'prompt')).match(/draft (\d+)/)[1]);
  const options = await dawn.locator('#choices button').allTextContents();
  const depth = (x) => Number(x.match(/^(?:Reed|Kite|Moon) · (\d{1,2}) m$/)?.[1]);
  const channel = options.filter((x) => depth(x) >= draft).sort((a, b) => depth(a) - depth(b))[0];
  if (rush) await dawn.locator('#wager').tap();
  await button(dawn, channel);
  await wait(rook, 'prompt', 'matching bag');
  if (reload) await turn(rook, dawn, '2 · Match', 'Rook');
  const ticket = await view(rook, 'signal');
  assert.ok(ticket.startsWith(channel.split(' · ')[0]));
  if (miss) {
    const other = (await rook.locator('#choices button').allTextContents()).find((x) => x !== ticket);
    await button(rook, other);
    await wait(rook, 'note', 'Try again');
  }
  await button(rook, ticket);
  await wait(rook, 'clue', 'Send the flag');
  if (reload) await turn(rook, dawn, '3 · Flag', 'Rook');
  const flag = await inspectFlag();
  await button(rook, flag);
  await wait(dawn, 'prompt', 'ashore');
  await wait(rook, 'signal', '→');
  assert.equal(await view(rook, 'signal'), await view(dawn, 'signal'));
  if (reload) {
    const before = await state(dawn);
    await button(dawn, 'Pause');
    await wait(rook, 'prompt', 'Partner paused');
    const paused = await state(rook);
    if (!wall) await jump(95000);
    else await rook.waitForTimeout(1000);
    assert.equal((await state(rook)).remaining, paused.remaining);
    await dawn.reload();
    await wait(dawn, 'prompt', 'ashore');
    await turn(dawn, rook, '4 · Land', 'Dawn');
    await wait(rook, 'connection', 'rejoined');
    const after = await state(dawn);
    assert.deepEqual(after.pennant, before.pennant);
    assert.deepEqual(after.ticket, before.ticket);
    assert.equal(after.id, before.id);
    await shot(dawn, 'recovered');
    console.log('PASS Route reloaded with both signals preserved, active time held');
  }
  if (late) await jump(16000);
  const action =
    flag === 'Fresh start' ? 'Power rail' : flag === 'Matched merge' ? 'Cross bridge' : 'Wait at buoy';
  await button(dawn, action);
  await wait(dawn, 'prompt', 'Send a channel');
  await wait(rook, 'prompt', 'Watch for');
  const [a, b] = await both(state);
  assert.deepEqual(a.log, b.log);
  assert.equal(b.lastMail.sparks, rush ? (late || miss ? 0 : 2) : 1);
  assert.equal(a.lastMail.berth, action);
  assert.equal(a.lastMail.pennant.label, flag);
  assert.equal(a.lastMail.errors, Number(miss));
}
async function tideEnd(port) {
  if (wall) {
    const s = await state(rook);
    const destination = s.islands[port + 1]?.name || 'Home by dawn';
    await both((p) => p.locator('#place').filter({ hasText: destination }).waitFor({ timeout: 110000 }));
  } else await jump((await state(rook)).remaining * 1000);
  // Wait for the new tide to reach each screen before reading its chart.
  if (port < 4) {
    const s = await state(rook);
    assert.equal(s.port, port + 1);
    await both((p) => wait(p, 'place', s.islands[s.port].name));
  }
}
try {
  assert.notEqual(rook.context().browser(), dawn.context().browser());
  for (const p of session.pages) p.setDefaultTimeout(8000);
  await both((p) => wait(p, 'time', '08:20'));
  for (const p of session.pages) {
    assert.equal(await p.locator('.over').innerText(), 'SYNTHETIC REHEARSAL');
    assert.match(await p.locator('footer').innerText(), /Fictional cargo · No work or approvals/);
    const first = await state(p);
    assert.equal(first.authority, 'none');
    assert.equal(first.authentication, 'unverified');
    assert.equal(first.source, 'synthetic rehearsal');
  }
  await shot(rook, 'entry');
  await both((p) => wait(p, 'handoff', 'Tile both windows'));
  await button(rook, 'Take Inspect');
  await wait(rook, 'prompt', 'Waiting for Dawn');
  await wait(rook, 'clue', 'Take Route in the other window');
  await wait(dawn, 'handoff', 'Rook ready');
  await button(dawn, 'Take Route');
  const start = performance.now();
  console.log(
    wall ? 'Normal monotonic clock' : 'Test-only synthetic clock',
    '· Chromium',
    rook.context().browser().version(),
  );
  await wait(dawn, 'prompt', 'Send a channel');
  await turn(dawn, rook, '1 · Send', 'Dawn');
  await shot(dawn, 'chart');
  for (let i = 0; i < 5; i++) {
    if (!wall && i === 0) await bag({ rush: true, late: true });
    for (let j = 0; j < 4; j++) {
      if (wall && j) await rook.waitForTimeout(17000);
      await bag({ rush: j === 1 || j === 3, reload: i === 0 && j === 0, miss: i === 1 && j === 0 });
      if (i === 2 && j === 1) {
        await rook.reload();
        await wait(rook, 'prompt', 'Watch for');
        assert.equal((await state(rook)).returns, 2);
      }
    }
    const s = await state(dawn);
    assert.equal(s.seals[i], 6);
    console.log(
      'Lit',
      s.islands[i].name,
      '· active',
      500 - s.seconds,
      's · bags',
      s.summary.mail,
      '· points',
      s.summary.score,
    );
    if (i === 0) await shot(rook, 'stars');
    await tideEnd(i);
  }
  await both((p) => wait(p, 'place', 'Home by dawn'));
  const duration = (performance.now() - start) / 1000;
  const [a, b] = await both(state);
  assert.deepEqual(a.summary, b.summary);
  assert.equal(a.summary.stars, 5);
  assert.equal(a.summary.lit, 5);
  assert.equal(a.log.length, 6);
  assert.equal(a.seconds, 0);
  if (wall) assert.ok(duration >= 499);
  console.log('PASS dawn · wall seconds', duration.toFixed(1), JSON.stringify(a.summary));
  await shot(rook, 'win');
  await both((p) => button(p, 'Mail log'));
  assert.equal(await view(rook, 'ledger'), await view(dawn, 'ledger'));
  assert.equal(await dawn.locator('article').count(), 6);
  const stamp = (seconds) => new Date(seconds * 1000).toISOString().slice(14, 19);
  const { ticket, pennant, at } = a.lastMail;
  assert.ok(
    (await view(rook, 'ledger')).includes(
      'Sent ' + stamp(ticket.at) + ' → Flag ' + stamp(pennant.at) + ' → Landed ' + stamp(at),
    ),
  );
  await both((p) => p.keyboard.press('Escape'));
  await swapDesks();
  assert.deepEqual((await state(rook)).previous, a.summary);
  await firstSwappedBag();
  if (!wall) {
    for (let i = 0; i < 5; i++) await tideEnd(i);
    await both((p) => wait(p, 'place', 'Lost in the fog'));
    await both((p) => wait(p, 'signal', '0 lights · 0 stars · 1 bag · Best streak 1'));
    await wait(dawn, 'clue', 'Your next job is Route');
    await wait(rook, 'clue', 'Your next job is Inspect');
    await shot(dawn, 'fog');
    assert.equal((await state(rook)).summary.won, false);
  }
  for (const p of session.pages) {
    assert.deepEqual(await p.context().storageState({ indexedDB: true }), { cookies: [], origins: [] });
    assert.equal(await p.evaluate(() => sessionStorage.length), 0);
  }
  assert.deepEqual(session.errors, []);
  console.log(
    'PASS votes, role swap, shared log, keyboard, touch, reduced motion, no page egress or storage',
    wall ? '' : '· fog ending',
  );
} finally {
  await session.close();
}
