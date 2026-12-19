import assert from 'node:assert/strict';
import { openFerry } from '../ferry/play.mjs';

// Freeze only one browser's own timers. The unmodified writer and partner
// keep running against real monotonic time. There is no explicit pause.
const slim = { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' };
const session = await openFerry({ headless: true, profiles: [slim, slim] });
const [reader, pilot] = session.pages;
const view = (p) => p.evaluate(() => window.twinDesk({ type: 'view' }));
const prompt = (p, text) => p.locator('#prompt').filter({ hasText: text }).waitFor({ timeout: 9500 });
async function choose(p, name) {
  await p.getByRole('button', { name, exact: true }).focus();
  await p.keyboard.press('Enter');
}
try {
  // Install before the browser document schedules its first regular read.
  const start = new Date('2026-01-01T00:00:00Z');
  await pilot.clock.install({ time: start });
  await pilot.reload();
  const seat = await pilot.getByRole('button', { name: 'Take Route' }).elementHandle();
  await seat.focus();
  const position = await seat.boundingBox();
  await choose(reader, 'Take Inspect');
  await prompt(reader, 'Waiting for Dawn');
  await pilot.waitForFunction(() => state.ready[0]);
  assert.ok(await seat.evaluate((button) => button.isConnected && button === document.activeElement));
  assert.deepEqual(await seat.boundingBox(), position);
  await pilot.keyboard.press('Enter');
  await prompt(pilot, 'Send a channel');
  await choose(pilot, 'Guide');
  await pilot.keyboard.press('1');
  assert.equal((await view(pilot)).phase, 'chart');
  await pilot.keyboard.press('Escape');
  await pilot.waitForFunction(() => document.activeElement.id === 'guide');
  await pilot.keyboard.press('1');
  await prompt(reader, 'matching bag');
  await reader.keyboard.press('3');
  await prompt(reader, 'Queued');
  await reader.keyboard.press('1');
  await prompt(pilot, 'ashore');
  const pending = await view(reader);
  await pilot.clock.pauseAt(new Date(start.getTime() + 60000));
  await prompt(reader, 'Partner paused');
  assert.match(await reader.locator('#handoff').innerText(), /Dawn must reconnect/);
  const held = await view(reader);
  assert.equal(held.phase, 'land');
  assert.deepEqual(held.links, [true, false]);
  assert.ok(pending.seconds - held.seconds <= 5);
  await reader.waitForTimeout(1300);
  assert.equal((await view(reader)).seconds, held.seconds);
  await pilot.clock.resume();
  await prompt(pilot, 'Your desk is paused');
  assert.match(await pilot.locator('#handoff').innerText(), /Reconnect here/);
  await choose(pilot, 'Reconnect');
  await prompt(pilot, 'ashore');
  assert.equal(await pilot.locator('#handoff').innerText(), '4 · Land · Your turn');
  const restored = await view(pilot);
  assert.deepEqual(restored.ticket, pending.ticket);
  assert.deepEqual(restored.pennant, pending.pennant);
  await choose(reader, 'Mail log');
  const ledger = reader.locator('#ledger');
  assert.match(await ledger.innerText(), /0 bags finished/);
  await pilot.keyboard.press('1');
  await prompt(reader, 'Watch for');
  assert.ok(await ledger.isVisible());
  assert.match(await ledger.innerText(), /1 bag finished/);
  assert.match(await ledger.innerText(), /Reed · R10 · A1 → Hold → Wait at buoy/);
  assert.equal(await reader.evaluate(() => document.activeElement.id), 'close');
  await choose(pilot, 'Mail log');
  assert.equal(await ledger.innerText(), await pilot.locator('#ledger').innerText());
  await Promise.all(session.pages.map((p) => p.keyboard.press('Escape')));
  const [a, b] = await Promise.all(session.pages.map(view));
  assert.deepEqual(a.log, b.log);
  assert.equal(a.summary.mail, 1);
  assert.equal(a.seals[0], 1);
  for (const p of session.pages) {
    assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(session.errors, []);
  console.log(
    'PASS independent desk stopped polling, automatic hold, keyboard reconnect, same pending flag, one landing, both 320×568, reduced motion',
  );
} finally {
  await session.close();
}
