// Offline print shop. A trial consumes only fixture IDs and a finite design catalog.
const UpgradeTrials = (() => {
  'use strict';

  const stations = [
    { name: 'Label press', seeds: [212, 487] },
    { name: 'Map bindery', seeds: [344, 643] },
    { name: 'Signal desk', seeds: [269, 809] },
  ];
  const policies = { due: 'Earliest due', short: 'Shortest job', batch: 'Group plates' };
  const guards = [1, 2, 3, null];
  const caps = [4, 5, 8];
  const limit = 64;
  const maxSkips = 3;
  const incumbent = { policy: 'fifo', guard: null, rack: 'exact' };

  // The plate carries the artwork revision, lane seal and minimum type size.
  const plates = [
    { art: 'A', lane: 'East', type: 14 },
    { art: 'B', lane: 'West', type: 14 },
    { art: 'A', lane: 'West', type: 14 },
    { art: 'B', lane: 'East', type: 18 },
  ];
  function queue(seed) {
    let x = seed;
    function roll(n) {
      x = (Math.imul(1664525, x) + 1013904223) >>> 0;
      return Math.floor(x * n / 4294967296);
    }
    return Array.from({ length: 12 }, (_, i) => {
      const arrive = i * 2;
      const plate = roll(4);
      const work = 1 + roll(3);
      const due = arrive + work + 3 + roll(19);
      return { id: 'J' + String(i + 1).padStart(2, '0'), arrive, plate, work, due };
    });
  }

  function rank(job, policy, mounted) {
    if (policy === 'due') return job.due;
    if (policy === 'short') return job.work;
    if (policy === 'batch') return job.plate === mounted ? 0 : 1;
    return 0;
  }

  function choose(ready, design, mounted) {
    const first = ready[0];
    if (design.guard !== null && first.skips >= design.guard) return { job: first, why: 'Queue guard' };
    const score = job => rank(job, design.policy, mounted);
    const job = ready.reduce((best, next) => score(next) < score(best) ? next : best);
    return { job, why: policies[design.policy] || 'Arrival order' };
  }

  function press(jobs, design, cap) {
    let moves = 0;
    const pending = jobs.map(job => ({ ...job, skips: 0 }));
    const rows = [];
    let tick = 0;
    let mounted = null;
    while (pending.length) {
      const start = Math.max(tick, pending[0].arrive);
      const ready = pending.filter(job => job.arrive <= start);
      const { job, why } = moves === cap ?
        { job: ready[0], why: 'Move cap reached' } : choose(ready, design, mounted);
      const index = pending.indexOf(job);
      if (index) moves++;
      for (const older of pending.slice(0, index)) older.skips++;
      pending.splice(index, 1);
      const change = mounted === null || (design.rack === 'exact' && mounted !== job.plate);
      if (change) mounted = job.plate;
      const setup = change ? 2 : 0;
      tick = start + job.work + setup;
      rows.push({ ...job, moves, start, end: tick, setup, mounted, why,
        wait: start - job.arrive, late: Math.max(0, tick - job.due) });
    }
    return rows;
  }

  function inspect(jobs, rows) {
    const gates = { correct: [], isolated: [], legible: [], fair: [], budget: [] };
    for (const job of jobs) {
      const printed = rows.filter(row => row.id === job.id);
      const row = printed[0];
      const expected = plates[job.plate];
      const actual = plates[row?.mounted];
      if (printed.length !== 1 || actual?.art !== expected.art) gates.correct.push(job.id);
      if (actual?.lane !== expected.lane) gates.isolated.push(job.id);
      if (!actual || actual.type < expected.type) gates.legible.push(job.id);
      if (row?.skips > maxSkips) gates.fair.push(job.id);
      if (row?.end > limit) gates.budget.push(job.id);
    }
    return {
      rows, gates, late: rows.reduce((total, row) => total + row.late, 0),
      misses: rows.filter(row => row.late > 0).length,
      worst: Math.max(...rows.map(row => row.skips)),
      ticks: rows.at(-1).end, moves: rows.at(-1).moves,
    };
  }

  function compare(station, run, design, cap = 8) {
    if (!caps.includes(cap) || !Number.isInteger(station) || !stations[station] || ![0, 1].includes(run) ||
        typeof design.policy !== 'string' || !Object.hasOwn(policies, design.policy) || !guards.includes(design.guard) ||
        !['exact', 'fixed'].includes(design.rack)) throw new TypeError('Unknown trial or design');
    const seed = stations[station].seeds[run];
    const jobs = queue(seed);
    const base = inspect(jobs, press(jobs, incumbent, cap));
    const test = inspect(jobs, press(jobs, design, cap));
    const saved = base.late - test.late;
    const valid = Object.values(test.gates).every(list => list.length === 0);
    return { seed, cap, jobs, base, test, saved, valid, won: valid && saved > 0 };
  }

  function worstTicket(rows) {
    return rows.reduce((worst, row) => row.late > worst.late ? row : worst);
  }

  // No external evidence or scores are accepted. Both receipts belong to one design.
  function campaign(first = 0, cap = 8) {
    if (!Number.isInteger(first) || !stations[first] || !caps.includes(cap)) throw new TypeError('Invalid shift');
    let index = first;
    let diagnosed = false;
    let design = null;
    let results = [];
    let stamps = [];
    const installed = [];
    const history = [];
    const fitted = () => installed.some(part => part.index === index);

    function baseline() {
      const seed = stations[index].seeds[0];
      const jobs = queue(seed);
      return { seed, ...inspect(jobs, press(jobs, incumbent, cap)) };
    }
    function locate(id) {
      if (worstTicket(baseline().rows).id !== id) return false;
      diagnosed = true;
      return true;
    }
    function test({ policy, guard, rack }) {
      if (!diagnosed || fitted()) return false;
      const draft = { policy, guard, rack };
      const first = compare(index, 0, draft, cap);
      design = draft;
      stamps = [false, false];
      results = [first];
      history.unshift({ design, results });
      if (history.length > 12) history.pop();
      return true;
    }
    function verify() {
      if (!stamps[0] || results.length !== 1) return false;
      results.push(compare(index, 1, design, cap));
      return true;
    }
    function inspectJob(run, id) {
      if (![0, 1].includes(run)) return false;
      const race = results[run];
      if (!race) return false;
      const before = race.base.rows.find(job => job.id === id);
      const after = race.test.rows.find(job => job.id === id);
      if (!before || !after) return false;
      if (race.won && before.late > after.late) stamps[run] = true;
      return true;
    }
    function install() {
      if (fitted() || results.length !== 2 || !stamps[0] || !stamps[1]) return false;
      const evidence = [0, 1].map(run => compare(index, run, design, cap));
      if (!evidence.every(race => race.won)) return false;
      installed.push({ index, design, results: evidence });
      return true;
    }
    function next() {
      if (!fitted() || installed.length === stations.length) return false;
      index = (index + 1) % stations.length;
      diagnosed = false;
      design = null;
      results = [];
      stamps = [];
      history.length = 0;
      return true;
    }
    function snapshot() {
      return structuredClone({ cap, index, diagnosed, design, results, stamps, installed, history });
    }
    return { baseline, locate, test, verify, inspectJob, install, next, snapshot };
  }

  function freeze(items) {
    for (const item of items) {
      if (item.seeds) Object.freeze(item.seeds);
      Object.freeze(item);
    }
    return Object.freeze(items);
  }
  return Object.freeze({
    incumbent: Object.freeze(incumbent), stations: freeze(stations), policies: Object.freeze(policies), guards: Object.freeze(guards),
    caps: Object.freeze(caps), limit, maxSkips, plates: freeze(plates), compare, campaign,
  });
})();
if (typeof module !== 'undefined') module.exports = UpgradeTrials;
