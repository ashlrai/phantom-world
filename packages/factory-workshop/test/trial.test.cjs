'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { stations, policies, guards, compare, campaign } = require('../trial-engine.js');
const design = (policy, guard, rack = 'exact') => ({ policy, guard, rack });
const winners = [design('due', 2), design('short', 1), design('batch', 3)];

for (const cap of [4, 5, 8]) {
  test('144 matched comparisons with one press and a limit of ' + cap + ' moves', () => {
    let count = 0;
    for (const index of stations.keys()) {
      for (const run of [0, 1]) {
        for (const policy of Object.keys(policies)) {
          for (const guard of guards) {
            for (const rack of ['exact', 'fixed']) {
              const recipe = design(policy, guard, rack);
              const race = compare(index, run, recipe, cap);
              assert.deepEqual(race, compare(index, run, recipe, cap));
              assert.equal(race.jobs.length, 12);
              for (const side of [race.base, race.test]) {
                assert.ok(side.moves <= cap);
                let clock = 0;
                for (const row of side.rows) {
                  const order = race.jobs.find(job => job.id === row.id);
                  for (const field of Object.keys(order)) assert.equal(row[field], order[field]);
                  assert.ok(row.start >= clock && row.start >= order.arrive);
                  assert.equal(row.end, row.start + row.setup + order.work);
                  assert.equal(row.late, Math.max(0, row.end - order.due));
                  clock = row.end;
                }
                assert.equal(new Set(side.rows.map(row => row.id)).size, 12);
                assert.ok(clock <= 64);
              }
              assert.equal(race.saved, race.base.late - race.test.late);
              assert.equal(race.won, race.saved > 0 && Object.values(race.test.gates).every(ids => !ids.length));
              count++;
            }
          }
        }
      }
    }
    assert.equal(count, 144);
  });
}

test('a faster unsafe design, a fair non-winner and a readable label failure are distinct', () => {
  const fast = compare(0, 0, design('due', null));
  assert.equal(fast.saved, 47);
  assert.equal(fast.won, false);
  assert.deepEqual(fast.test.gates.fair, ['J04']);
  const loss = compare(0, 1, design('short', 2));
  assert.ok(loss.valid && !loss.won);
  assert.equal(loss.saved, -4);
  assert.ok(loss.test.rows.find(row => row.id === 'J05').late < loss.base.rows[4].late);
  const pinned = compare(2, 1, design('due', 1, 'fixed'));
  for (const key of ['correct', 'isolated', 'legible']) assert.ok(pinned.test.gates[key].length);
  assert.equal(pinned.won, false);
  assert.throws(() => compare(0, 2, winners[0]), TypeError);
  assert.throws(() => compare(0, 0, design('extra', 3)), TypeError);
});

test('no forged stamp, skipped diagnosis, failed retest, or previous-design carry-over', () => {
  const game = campaign();
  assert.equal(game.test(winners[0]), false);
  assert.equal(game.install(), false);
  assert.equal(game.locate('J01'), false);
  assert.ok(game.locate('J10'));
  game.test(design('due', null));
  game.inspectJob(0, 'J07');
  assert.equal(game.verify(), false);
  game.test(design('short', 2));
  game.inspectJob(0, 'J07');
  assert.ok(game.verify());
  game.inspectJob(1, 'J05');
  const fake = game.snapshot();
  fake.stamps[1] = true;
  fake.results[1].won = true;
  assert.equal(game.install(), false);
  game.test(winners[0]);
  assert.equal(game.verify(), false);
  assert.equal(game.install(), false);
  assert.equal(game.next(), false);
});

test('all three upgrades require two proven seeds and inspection of actual improvements', () => {
  const game = campaign();
  for (const [index, recipe] of winners.entries()) {
    assert.ok(game.locate(['J10', 'J12', 'J10'][index]));
    assert.ok(game.test(recipe));
    for (const run of [0, 1]) {
      if (run) assert.ok(game.verify());
      const { base, test: side } = game.snapshot().results[run];
      game.inspectJob(run, 'J01');
      assert.equal(game.install(), false);
      const improved = side.rows.find(row => row.late < base.rows.find(job => job.id === row.id).late);
      assert.ok(game.inspectJob(run, improved.id));
    }
    assert.ok(game.install());
    assert.equal(game.install(), false);
    assert.equal(game.test(recipe), false);
    assert.equal(game.next(), index < 2);
  }
  assert.deepEqual(game.snapshot().installed.map(x => x.results.map(r => r.saved)), [[41,52],[17,1],[6,7]]);
});

test('the founder cap binds both tests, all routes are winnable and station order rotates', () => {
  for (const cap of [4, 5, 8]) {
    for (const start of [0, 1, 2]) {
      const game = campaign(start, cap);
      for (let n = 0; n < 3; n++) {
        const index = (start + n) % 3;
        assert.equal(game.snapshot().index, index);
        game.locate(['J10', 'J12', 'J10'][index]);
        game.test(winners[index]);
        for (const run of [0, 1]) {
          if (run) assert.ok(game.verify());
          const race = game.snapshot().results[run];
          assert.equal(race.cap, cap);
          assert.ok(race.base.moves <= cap && race.test.moves <= cap);
          const better = race.test.rows.find(j => race.base.rows.find(b => j.id === b.id).late > j.late);
          game.inspectJob(run, better.id);
        }
        assert.ok(game.install());
        assert.equal(game.next(), n < 2);
      }
    }
  }
  const restricted = compare(0, 0, design('due', null), 4);
  assert.ok(restricted.test.rows.some(j => j.why === 'Move cap reached'));
  assert.equal(restricted.test.moves, 4);
  for (const cap of [0, 3, 9, null, '8']) assert.throws(() => campaign(0, cap), TypeError);
});
