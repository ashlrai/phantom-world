import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const { raceSorters, tides, inspectSorter } = runInNewContext(
  readFileSync(new URL('../trials.js', import.meta.url), 'utf8') +
    '\n({raceSorters, tides, inspectSorter})',
);
const complete = { route: true, split: true, stamp: true };

function auditTrace(run, order) {
  const slots = new Set();
  for (const move of run.moves) {
    const slot = move.tick + move.lane;
    assert.ok(move.tick >= 1 && move.tick <= 8 && /^[NS]$/.test(move.lane));
    assert.ok(!slots.has(slot));
    slots.add(slot);
  }
  assert.equal(run.moves.map(m => m.crate).sort((a, b) => a.localeCompare(b)).join(' '),
    order.split(' ').sort((a, b) => a.localeCompare(b)).join(' '));
}

for (const [stage, house, rush, safe, fault] of [[0, 8, 4, 5, 'S got N2'], [1, 6, 4, 4, 'N got N4']]) {
  test(tides[stage].name + ' never rewards a tie, even with perfect gates', () => {
    const { accepted, reasons, change } = raceSorters(stage, { ...complete, copy: true });
    assert.ok(Object.values(reasons).every(reason => reason === ''));
    assert.equal(change, 0);
    assert.equal(accepted, false);
  });
  test(tides[stage].name + ' compares identical loads and budgets, with each safeguard independently necessary', () => {
    for (let bits = 0; bits < 8; bits++) {
      const design = { route: Boolean(bits & 1), split: Boolean(bits & 2), stamp: Boolean(bits & 4) };
      const result = raceSorters(stage, design);
      assert.deepEqual(result, raceSorters(stage, design));
      const { baseline, candidate, reasons, change, accepted } = result;
      auditTrace(baseline, tides[stage].order);
      auditTrace(candidate, tides[stage].order);
      assert.equal(baseline.ticks, house);
      assert.equal(candidate.ticks, design.route ? safe : rush);
      assert.equal(change, candidate.ticks - house);
      assert.ok(change < 0);
      assert.equal(accepted, bits === 7);
      assert.equal(Boolean(reasons.isolation), !design.split);
      assert.equal(Boolean(reasons.accessibility), !design.stamp);
      assert.equal(Boolean(reasons.correctness), !design.route);
      if (!design.route) assert.ok(reasons.correctness.includes(fault));
    }
  });
}

test('a lost delivery fails even if the rest of the trace is safe', () => {
  const { candidate } = raceSorters(1, complete);
  candidate.moves.pop();
  assert.equal(inspectSorter(tides[1].order, candidate).correctness, 'Incomplete manifest.');
});
