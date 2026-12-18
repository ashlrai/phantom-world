const { test } = require('node:test');
const assert = require('node:assert/strict');
const { campaign, compare } = require('../trial-engine.js');
const { project, selection, foundryReceipt } = require('../handoff.js');

const design = { policy: 'due', guard: 2, rack: 'exact' };
function prepared() {
  const game = campaign();
  game.locate('J10');
  game.test(design);
  game.inspectJob(0, 'J07');
  game.verify();
  game.inspectJob(1, 'J07');
  return game;
}

test('v1 identifies the installed pair, assignment, budget and local receipt', () => {
  const game = prepared();
  assert.equal(project(game.snapshot(), 'stamp-01'), null);
  assert.ok(game.install());
  const state = game.snapshot();
  const packet = project(state, 'stamp-01');
  assert.deepEqual(packet, {
    version: 1, trialId: 'fw1-0-8-stamp-01-due-2-exact', selectedWorker: 'stamp-01',
    scenario: { kind: 'synthetic', source: 'factory-workshop/trial-engine.v1', station: 0,
      seeds: [212, 487], presses: 1, ticks: 64, moves: 8, jobs: 12 },
    baseline: { policy: 'fifo', guard: null, rack: 'exact' }, candidate: design,
    score: { unit: 'late ticks', baseline: 146, challenger: 53, saved: 93 },
    hardGateVerdict: { passed: true, correct: true, isolated: true, accessible: true, fair: true, budget: true },
    evidence: '#fw1-0-8-stamp-01-due-2-exact',
  });
  assert.equal(project(state, 'Outside worker'), null);
  assert.ok(game.next());
  assert.equal(project(game.snapshot(), 'stamp-01'), null);
});

test('incomplete, edited, mismatched or reordered results cannot produce a proof', () => {
  const game = prepared();
  game.install();
  for (const change of [
    s => s.stamps.pop(), s => s.results.pop(), s => s.cap = 4, s => s.index = 1,
    s => s.results[0].test.late--, s => s.installed[0].results[0].base.rows[0].end++,
    s => s.results.reverse(), s => s.installed[0].design = null, s => s.design.guard = 3,
    s => s.installed[0].design.policy = 'custom',
  ]) {
    const state = game.snapshot();
    change(state);
    assert.equal(project(state, 'stamp-01'), null);
  }
});

test('even identical evidence on both copies must win each seed and pass all gates', () => {
  for (const bad of [{ ...design, guard: null }, { ...design, rack: 'fixed' }, { ...design, policy: 'short' }]) {
    const game = prepared();
    game.install();
    const state = game.snapshot();
    state.design = state.installed[0].design = bad;
    state.results = state.installed[0].results = [0, 1].map(i => compare(0, i, bad));
    assert.ok(state.results[0].saved > 0);
    assert.equal(project(state, 'stamp-01'), null);
  }
});

test('the active design precedes the award and the district sees only its allowed checks', () => {
  const game = prepared();
  const id = selection(game.snapshot(), 'stamp-01');
  assert.equal(foundryReceipt(project(game.snapshot(), 'stamp-01')), null);
  game.install();
  const packet = project(game.snapshot(), 'stamp-01');
  assert.deepEqual(foundryReceipt(packet), {
    state: 'proven', id, proof: { id, complete: true, pinned: true, improved: true,
      correct: true, accessible: true, isolated: true, budget: true },
  });
  packet.hardGateVerdict.fair = false;
  assert.deepEqual(foundryReceipt(packet), { state: 'rejected', id });
  game.next();
  assert.equal(selection(game.snapshot(), 'stamp-01'), null);
});
