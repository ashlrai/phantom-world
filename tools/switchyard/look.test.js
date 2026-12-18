import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { frameBudget, TIERS } from '../../public/art/budget.js';
import { Mesh } from '../../public/art/mesh.js';
import { track } from '../../public/art/rail.js';
import { switchyard } from '../../public/art/switchyard.js';
import { route } from './route.mjs';

test('inspected and ordinary rails differ only in the material of the same steel', () => {
  const stock = new Mesh(), inspected = new Mesh();
  track(stock);
  track(inspected, -1);
  assert.equal(stock.length, inspected.length);
  let tagged = 0;
  for (let i = 0; i < inspected.length; i++) {
    if (inspected.data[i] === stock.data[i]) continue;
    assert.equal(i % 10, 9);
    assert.equal(stock.data[i], 0);
    assert.equal(inspected.data[i], -1);
    assert.equal(Math.round(255 * stock.data[i - 3]), 0x92);
    assert.equal(Math.round(255 * stock.data[i - 2]), 0xa4);
    assert.equal(Math.round(255 * stock.data[i - 1]), 0xae);
    tagged++;
  }
  assert.ok(tagged > 0);
  assert.equal(tagged * 3 * 10, stock.length); // two rails out of each six boxes
});

test('reduced motion, daybreak and Shift suppress the same weather pass', t => {
  const original = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: false });
  t.after(() => {
    if (original) globalThis.matchMedia = original;
    else delete globalThis.matchMedia;
  });
  const a = switchyard({ dataset: {} }, false);
  for (const frame of [{ time: 0 }, { time: 12, shift: true }, { time: 12, step: 5 }]) {
    a.weather(Object.freeze(frame));
    assert.equal(a.moving.length, 0);
  }
  a.weather({ time: 12 });
  assert.ok(a.moving.length);
  assert.ok(a.moving.data.every(Number.isFinite));
});

test('the game route yields both chiefs and the recorded unknown before merge and replay', async () => {
  const frames = await route(fileURLToPath(new URL('../../', import.meta.url)));
  assert.equal(frames.length, 40);
  assert.deepEqual(frames[0].participants.map(p => p.chief.alias), ['Rain', 'Flare']);
  assert.equal(frames[20].evidence.work, 'unknown');
  assert.equal(frames[38].evidence.publication, 'merged');
  assert.equal(frames[39].evidence.work, 'queued');
  assert.ok(frames.every(f => f.observer === null));
});

function feed(b, count, interval) {
  for (let i = 0; i < count; i++) b.observe(interval);
}
test('automatic quality moves down quickly, ignores the deadband and needs six good blocks to recover', () => {
  const b = frameBudget(true);
  assert.equal(b.target, 1000 / 60);
  assert.equal(b.tier, 'balanced');
  for (const invalid of [NaN, Infinity, -1, 0, 3000]) feed(b, 20, invalid);
  feed(b, 12, 23);
  assert.equal(b.tier, 'economy');
  feed(b, 6, 100); // cooldown
  assert.equal(b.changes, 1);
  feed(b, 12, 23);
  assert.equal(b.tier, 'motion');
  feed(b, 6, 100);
  feed(b, 120, 19.5);
  assert.equal(b.tier, 'motion');
  feed(b, 71, 16.66);
  assert.equal(b.tier, 'motion');
  feed(b, 1, 16.66);
  assert.equal(b.tier, 'economy');
  feed(b, 3, 250);
  assert.equal(b.tier, 'economy');
  feed(b, 60, 16);
  feed(b, 12, 19.4); // a merely adequate block resets the recovery streak
  feed(b, 12, 16);
  assert.equal(b.tier, 'economy');
  feed(b, 500, 16);
  assert.equal(b.tier, 'sharp');
  assert.equal(b.cap, TIERS.at(-1).cap);
  assert.equal(b.changes, 6);
  b.clear();
  assert.equal(b.tier, 'balanced');
  assert.equal(b.changes, 0);
});
test('touch targets 30 Hz and ignores isolated long frames', () => {
  const b = frameBudget(true, true);
  assert.equal(b.target, 1000 / 30);
  for (let n = 0; n < 8; n++) {
    b.observe(130);
    feed(b, 11, 33.333);
  }
  assert.equal(b.tier, 'balanced');
  assert.equal(b.changes, 0);
  for (const x of [89, 16.7, 90, 88]) b.observe(x);
  assert.equal(b.tier, 'motion');
  assert.equal(b.changes, 1);
  feed(b, 6 + 72, 22);
  assert.equal(b.tier, 'economy');
  b.setTouch(false);
  assert.equal(b.target, 1000 / 60);
  assert.equal(b.tier, 'economy');
  const fixed = frameBudget(false);
  feed(fixed, 300, 80);
  assert.equal(fixed.tier, null);
  assert.equal(fixed.target, null);
  assert.equal(fixed.changes, 0);
});
