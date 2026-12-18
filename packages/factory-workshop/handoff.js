// Internal view of Workshop's installed result. No deserializer or remote input.
const TrialHandoff = (() => {
  'use strict';
  const engine = typeof module === 'undefined' ? UpgradeTrials : require('./trial-engine.js');
  const total = (runs, side) => runs.reduce((sum, r) => sum + r[side].late, 0);

  function selection({ index, cap, design }, worker) {
    if (!design || worker !== 'stamp-01') return null;
    return ['fw1', index, cap, worker, design.policy, design.guard ?? 'off', design.rack].join('-');
  }

  function project(state, worker) {
    if (!Array.isArray(state?.installed) || !state.diagnosed) return null;
    const item = state.installed.at(-1);
    if (!item || worker !== 'stamp-01' || state.index !== item.index ||
        state.stamps?.[0] !== true || state.stamps[1] !== true ||
        item.results?.length !== 2 || !engine.caps.includes(state.cap)) return null;
    const { policy, guard, rack } = item.design ?? {};
    if (!Number.isInteger(item.index) || !engine.stations[item.index] ||
        typeof policy !== 'string' || !Object.hasOwn(engine.policies, policy) ||
        !engine.guards.includes(guard) || !['exact', 'fixed'].includes(rack)) return null;
    const candidate = { policy, guard, rack };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (!same(candidate, state.design) || !same(candidate, item.design)) return null;
    const runs = [0, 1].map(run => engine.compare(item.index, run, candidate, state.cap));
    if (!same(runs, item.results) || !same(runs, state.results) || !runs.every(r => r.won)) return null;
    const sides = runs.flatMap(r => [r.base, r.test]);
    const clear = key => sides.every(side => side.gates[key].length === 0);
    const gates = {
      correct: clear('correct'), isolated: clear('isolated'), accessible: clear('legible'),
      fair: clear('fair'), budget: clear('budget') && sides.every(side => side.moves <= state.cap),
    };
    if (!Object.values(gates).every(Boolean)) return null;
    const trialId = selection({ ...item, cap: state.cap }, worker);
    const baseline = total(runs, 'base');
    const challenger = total(runs, 'test');
    return {
      version: 1, trialId, selectedWorker: worker,
      scenario: { kind: 'synthetic', source: 'factory-workshop/trial-engine.v1', station: item.index,
        seeds: runs.map(r => r.seed), presses: 1, ticks: engine.limit, moves: state.cap, jobs: runs[0].jobs.length },
      baseline: { ...engine.incumbent }, candidate,
      score: { unit: 'late ticks', baseline, challenger, saved: baseline - challenger },
      hardGateVerdict: { passed: true, ...gates },
      evidence: '#' + trialId,
    };
  }
  // Fairness is a Workshop prerequisite. The district rejects extra proof keys.
  function foundryReceipt(packet) {
    if (!packet) return null;
    const { trialId: id, score, hardGateVerdict: gates } = packet;
    if (!gates.passed || !gates.fair || score.saved <= 0) return { id, state: 'rejected' };
    return { state: 'proven', id, proof: {
      id, complete: true, pinned: true, improved: score.saved > 0, budget: gates.budget,
      correct: gates.correct, isolated: gates.isolated, accessible: gates.accessible,
    } };
  }
  return Object.freeze({ project, selection, foundryReceipt });
})();
if (typeof module !== 'undefined') module.exports = TrialHandoff;
