import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreFrames } from './frame-budget.mjs';

// Numerical examples only. These values do not describe a device or game.
const clock = fps => Array.from({length: fps * 90 + 1}, (_, i) => i * 1000 / fps);

test('budget arithmetic accepts uniform desktop and mobile examples', () => {
  for (const [profile, fps] of [['desktop', 60], ['mobile', 30]]) {
    const report = scoreFrames({profile, timestampsMs: clock(fps)});
    assert.equal(report.pass, true);
    assert.equal(report.intervals, 90 * fps);
    assert.equal(report.stallsOver50Ms, 0);
    assert.ok(Math.abs(report.measuredMs.p95 - 1000 / fps) < 1e-6);
  }
});

test('desktop p95 catches a sustained 30 fps recording', () => {
  const report = scoreFrames({profile: 'desktop', timestampsMs: clock(30)});
  assert.deepEqual(report.over, ['p95']);
  assert.equal(report.pass, false);
});

test('mobile p99 catches repeated stalls even when p95 passes', () => {
  const t = clock(30).filter((_, i) => i % 50 !== 10 && i % 50 !== 11);
  const report = scoreFrames({profile: 'mobile', timestampsMs: t});
  assert.equal(report.over.includes('p95'), false);
  assert.equal(report.over.includes('p99'), true);
});

test('one long pause fails even with good percentiles', () => {
  const t = clock(60);
  t.splice(10, 8);
  const report = scoreFrames({profile: 'desktop', timestampsMs: t});
  assert.deepEqual(report.over, ['max']);
  assert.equal(report.stallsOver50Ms, 1);
});

test('incomplete, padded, non-finite and reversed timing data cannot pass', () => {
  for (const timestampsMs of [[0], [0, 89_999], [0, 90_000, 91_000], [0, NaN, 90_000],
    [0, '30', 90_000], [0, 20, 10, 90_000], [0, 0, 90_000]]) {
    assert.throws(() => scoreFrames({profile: 'mobile', timestampsMs}));
  }
  assert.throws(() => scoreFrames({profile: 'other', timestampsMs: clock(60)}));
});
