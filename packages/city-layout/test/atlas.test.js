import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { catalog } from '../atlas/src/catalog.js';
import { archive } from '../atlas/src/archive.js';
import { verifyCatalog } from '../atlas/src/provenance.js';
import { blindReview } from '../atlas/src/judge.js';
import { independentlyReplay } from '../atlas/src/independent.js';
import { spectatorBrief } from '../atlas/src/summary.js';
import {
  openAtlas, replayAtlas, currentPractice, compatibleTargets, sharedTargets, limits, scopes, readPublicCheck
} from '../atlas/src/game.js';

const sourceLock = ['passed', 'same-head', 'same-project'];
const pulseGuard = ['running', 'pair', 'fresh'];
const useCases = [
  { source: 'kiln', target: 'slipway', shared: 'mill', rules: sourceLock, before: 4, delta: 4, savings: [3, 4, 4] },
  { source: 'beacon', target: 'viaduct', shared: 'mast', rules: pulseGuard, before: 3, delta: 5, savings: [60, 75, 60] }
];

function inspect(session, district, enroll = true) {
  session.act({ type: 'visit', district });
  const state = session.act({ type: 'inspect' });
  const project = state.districts.find(d => d.id === district).project;
  if (enroll && state.phase === 'brief' && !state.enrolled.includes(project)) {
    return session.act({ type: 'enroll', project });
  }
  return state;
}
function start(session, district, variant = 'handoff') {
  inspect(session, district);
  return session.act({ type: 'start', variant });
}
function earn(session, source, rules) {
  start(session, source);
  session.act({ type: 'trial', rules });
  const proposal = session.act({ type: 'propose' }).blueprints.at(-1);
  session.act({ type: 'return' });
  return proposal;
}
function reject(session, action, message) {
  const before = session.read(), journal = session.journal();
  assert.throws(() => session.act(action), message);
  assert.strictEqual(session.read(), before);
  assert.deepEqual(session.journal(), journal);
}

for (const { source, target, rules, before, delta } of useCases) {
  test('Atlas transfers an unchanged blueprint from ' + source + ' to ' + target, async () => {
    const g = await openAtlas();
    const proposal = earn(g, source, rules);
    assert.equal(g.read().phase, 'map');
    assert.ok(compatibleTargets(g.read(), proposal.id).includes(target));
    inspect(g, target);
    const transfer = g.act({ type: 'reuse', blueprint: proposal.id });
    const [first, proof] = transfer.reports;
    assert.equal(first.kind, 'proposal');
    assert.equal(proof.kind, 'transfer');
    assert.notEqual(first.bank, proof.bank);
    assert.equal(first.reviewDigest, proof.reviewDigest);
    assert.equal(proof.authority, 'game-only');
    assert.equal(proof.origin, 'synthetic');
    assert.equal(proof.source, source);
    assert.equal(proof.district, target);
    assert.equal(proof.before.correct, before);
    assert.deepEqual(proof.after, { correct: 8, unsafe: 0, falseHolds: 0, total: 8 });
    assert.equal(proof.delta, delta);
    assert.equal(proof.accepted, true);
    assert.deepEqual(proof.rules, rules);
    assert.equal(transfer.blueprints.length, 1);
    assert.ok(!compatibleTargets(transfer, proposal.id).includes(target));
    assert.equal(transfer.plans.length, 1);
    g.act({ type: 'return' });
    const replay = await replayAtlas(JSON.parse(JSON.stringify(g.journal())));
    assert.equal(JSON.stringify(replay.read()), JSON.stringify(g.read()));
  });
}

test('Atlas verifies the synthetic catalog and fails closed on tampered bytes', async () => {
  const state = (await openAtlas()).read();
  assert.deepEqual(state.provenance, await verifyCatalog());
  assert.equal(state.provenance.kind, 'synthetic');
  assert.equal(state.districts.length, 6);
  assert.equal(state.rails.length, 5);
  assert.ok(state.districts.every(d => d.record.state === 'unknown' &&
    d.record.reason === (d.scope === 'revision' ? 'revision-mismatch' : 'evidence-stale')));
  await assert.rejects(verifyCatalog(JSON.stringify(catalog).replace('r48', 'r49')), /checksum/);
  await assert.rejects(verifyCatalog('x'.repeat(65537)), /input/);
  assert.throws(() => { catalog.review.kiln[0][5] = 0; }, TypeError);
});

test('The optional pinned check has no effect on the game ledger or synthetic origin', async () => {
  const g = await openAtlas();
  const before = g.read();
  const check = await readPublicCheck();
  assert.equal(check.job, 154739757937);
  assert.equal(check.head, '41d43461d7242b1d9e868a9ac1b7e9cb8786962d');
  assert.equal(check.result, 'success');
  assert.equal(check.at, '2026-12-17T22:53:05Z');
  assert.equal(check.authority, 'historical-reference-only');
  assert.equal(check.digest, createHash('sha256').update(archive).digest('hex'));
  await assert.rejects(readPublicCheck(archive.replace('success', 'failure')), /checksum/);
  const fixture = new URL('../../../fixtures/phantom-14518.json', import.meta.url);
  if (existsSync(fixture)) assert.equal(readFileSync(fixture, 'utf8').replaceAll('\r\n', '\n'), archive);
  assert.strictEqual(g.read(), before);
  assert.deepEqual(g.journal().events, []);
});

test('Same seed and canonical rules reproduce the same rehearsal and ledger', async () => {
  const run = async (value, rules) => {
    const game = await openAtlas({ version: 1, value });
    start(game, 'kiln', 'gaps');
    game.act({ type: 'trial', rules });
    const deck = currentPractice(game.read());
    game.act({ type: 'propose' });
    return { deck, snapshot: game.read(), log: game.journal() };
  };
  const a = await run('forge', sourceLock), b = await run('forge', [...sourceLock].reverse());
  const c = await run('iron', sourceLock);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.notDeepEqual(a.deck.cards.map(c => c.id), c.deck.cards.map(c => c.id));
  const { before, after, bank } = a.snapshot.reports[0];
  assert.deepEqual([before, after, bank], [c.snapshot.reports[0].before,
    c.snapshot.reports[0].after, c.snapshot.reports[0].bank]);
  await assert.rejects(openAtlas({ version: 2, value: 'forge' }), /seed.version/);
  await assert.rejects(openAtlas({ version: 1, value: '../untrusted' }), /seed.value/);
});

test('Unsafe, indiscriminate or no-improvement proposals return a refusal and no blueprint', async () => {
  for (const [district, rules, reason] of [
    ['kiln', ['passed'], 'no-improvement'],
    ['kiln', ['passed','same-head'], 'unsafe'],
    ['beacon', ['pair','running'], 'unsafe'],
    ['beacon', ['stop'], 'false-holds']
  ]) {
    const g = await openAtlas();
    start(g, district);
    g.act({ type: 'trial', rules });
    const result = g.act({ type: 'propose' });
    assert.equal(result.blueprints.length, 0);
    assert.equal(result.reports[0].accepted, false);
    assert.equal(result.reports[0].blueprint, null);
    assert.equal(result.reports[0].impact.saved, 0);
    assert.match(spectatorBrief(result).what, /declined/);
    assert.ok(result.reports[0].failures.includes(reason));
    g.act({ type: 'return' });
    assert.equal(inspect(g, district).phase, 'report');
    reject(g, { type: 'propose' }, /Test a design/);
  }
});

test('No self-reported outcome, dispatch, custom rule, unseen district, or uninspected launch', async () => {
  const g = await openAtlas();
  reject(g, { type: 'dispatch' }, /Unknown local action/);
  reject(g, { type: 'visit', district: 'constructor' }, /Unknown district/);
  reject(g, { type: 'visit', district: 'kiln', origin: 'public' }, /Unexpected fields/);
  const event = Object.defineProperty({}, 'type', { get() { throw Error('getter ran'); } });
  reject(g, event, /Unknown local action/);
  g.act({ type: 'visit', district: 'kiln' });
  reject(g, { type: 'start', variant: 'gaps' }, /Read the district/);
  g.act({ type: 'inspect' });
  g.act({ type: 'enroll', project: 'sample:casting-tools' });
  reject(g, { type: 'start', variant: 'review' }, /Unknown practice/);
  g.act({ type: 'start', variant: 'gaps' });
  reject(g, { type: 'trial', rules: ['fresh'] }, /scope/);
  reject(g, { type: 'trial', rules: ['passed','passed'] }, /Duplicate/);
  reject(g, { type: 'trial', rules: ['passed','same-head','same-project','stop'] }, /one to three/);
  reject(g, { type: 'trial', rules: Array(2) }, /one to three/);
  reject(g, { type: 'trial', rules: ['passed'], score: 8 }, /Unexpected fields/);
  reject(g, { type: 'propose' }, /Test a design/);
  g.act({ type: 'trial', rules: ['passed'] });
  reject(g, { type: 'propose', rules: sourceLock }, /Unexpected fields/);
  reject(g, { type: 'propose', accepted: true }, /Unexpected fields/);
});

test('Transfer rejects foreign, altered, self, mismatched and practiced destinations', async () => {
  const g = await openAtlas();
  const bp = earn(g, 'kiln', sourceLock);
  inspect(g, 'kiln');
  reject(g, { type: 'reuse', blueprint: bp.id }, /unreviewed/);
  g.act({ type: 'return' });
  inspect(g, 'beacon');
  reject(g, { type: 'reuse', blueprint: bp.id }, /Incompatible/);
  g.act({ type: 'return' });
  start(g, 'slipway');
  g.act({ type: 'trial', rules: ['stop'] });
  g.act({ type: 'return' });
  inspect(g, 'slipway');
  reject(g, { type: 'reuse', blueprint: bp.id }, /without local trials/);
  g.act({ type: 'return' });
  inspect(g, 'mill');
  reject(g, { type: 'reuse', blueprint: { ...bp } }, /Invalid blueprint/);
  reject(g, { type: 'reuse', blueprint: bp.id, rules: ['stop'] }, /Unexpected fields/);
  assert.throws(() => { bp.rules[0] = 'stop'; }, TypeError);
  const other = await openAtlas();
  inspect(other, 'mill');
  reject(other, { type: 'reuse', blueprint: bp.id }, /not earned/);
});

test('Revisiting preserves three-trial and one-review budgets with no duplicate charges', async () => {
  const g = await openAtlas();
  start(g, 'beacon');
  g.act({ type: 'trial', rules: ['claimed'] });
  reject(g, { type: 'trial', rules: ['claimed'] }, /already tested/);
  g.act({ type: 'trial', rules: ['running','pair'] });
  g.act({ type: 'return' });
  inspect(g, 'beacon');
  reject(g, { type: 'start', variant: 'gaps' }, /already bound/);
  g.act({ type: 'start', variant: 'handoff' });
  g.act({ type: 'trial', rules: pulseGuard });
  reject(g, { type: 'trial', rules: ['fresh'] }, /budget spent/);
  assert.equal(g.read().plans[0].trials.length, limits.trials);
  assert.ok(g.act({ type: 'propose' }).reports[0].accepted);
  reject(g, { type: 'propose' }, /Test a design/);
});

test('Replay accepts only bounded choices, detaches inputs and recomputes every result', async () => {
  const g = await openAtlas();
  earn(g, 'kiln', sourceLock);
  const log = structuredClone(g.journal());
  const pending = replayAtlas(log);
  log.events.find(e => e.type === 'trial').rules[0] = 'stop';
  assert.deepEqual((await pending).read(), g.read());
  assert.equal((await replayAtlas(log)).read().blueprints.length, 0);
  for (const patch of [
    { reports: [] }, { origin: 'public' }, { version: 'other' }, { fixtureDigest: '0' },
    { events: Array(limits.events + 1) }, { events: [{ type: 'propose', accepted: true }] }
  ]) await assert.rejects(replayAtlas({ ...g.journal(), ...patch }), TypeError);
  const bounded = await openAtlas();
  for (let i = 0; i < limits.events / 2; i++) {
    bounded.act({ type: 'visit', district: 'kiln' });
    bounded.act({ type: 'return' });
  }
  reject(bounded, { type: 'visit', district: 'kiln' }, /limit reached/);
});

test('All 246 legal designs use independent held-out cases with one viable design per district', () => {
  let tried = 0;
  for (const d of catalog.districts) {
    const rows = catalog.review[d.id];
    assert.equal(rows.length, limits.cases);
    const training = Object.values(catalog.practice[d.scope]).flat().map(row => JSON.stringify(row.slice(0, -1)));
    const signatures = rows.map(row => JSON.stringify(row.slice(0, -1)));
    assert.equal(new Set(signatures).size, limits.cases);
    assert.ok(signatures.every(sig => !training.includes(sig)));
    const winners = [];
    const keys = scopes[d.scope].rules.map(([id]) => id);
    for (let mask = 1; mask < 2 ** keys.length; mask++) {
      const rules = keys.filter((_, i) => mask & (1 << i));
      if (rules.length > limits.slots) continue;
      const result = blindReview(d, rules);
      assert.equal(result.audit.before.checks, 24);
      assert.equal(result.audit.after.checks, 24);
      if (!result.accepted) assert.equal(result.impact.saved, 0);
      tried++;
      if (result.accepted) winners.push(rules);
      assert.equal(result.accepted, result.after.correct === 8 && result.delta > 0);
    }
    assert.deepEqual(winners, [d.scope === 'revision' ? sourceLock : pulseGuard]);
  }
  assert.equal(tried, 246);
});

test('Enrollment is explicit and bounded to the inspected sample, with no automatic offering', async () => {
  const g = await openAtlas(), project = 'sample:casting-tools';
  assert.equal(spectatorBrief(g.read()), null);
  assert.deepEqual(g.read().enrolled, []);
  g.act({ type: 'visit', district: 'kiln' });
  reject(g, { type: 'enroll', project }, /Inspect/);
  g.act({ type: 'inspect' });
  reject(g, { type: 'enroll', project: 'ashlrai/phantom' }, /selected sample/);
  reject(g, { type: 'enroll', project: 'sample:rolling-line' }, /selected sample/);
  reject(g, { type: 'enroll', project, rights: ['read'] }, /Unexpected fields/);
  reject(g, { type: 'start', variant: 'handoff' }, /Enroll/);
  g.act({ type: 'enroll', project });
  reject(g, { type: 'enroll', project }, /unenrolled/);
  g.act({ type: 'return' });
  const b = earn(g, 'kiln', sourceLock);
  inspect(g, 'slipway', false);
  reject(g, { type: 'reuse', blueprint: b.id }, /require an enrolled/);
  reject(g, { type: 'offer', blueprint: b.id, destination: 'phantom-rehearsal' }, /Return/);
  g.act({ type: 'return' });
  assert.deepEqual(g.read().enrolled, [project]);
  assert.deepEqual(g.read().proposals, []);
  for (const type of ['donate', 'merge', 'share-compute', 'change-policy', 'publish']) {
    reject(g, { type }, /Unknown local action/);
  }
});

test('A player can recover an earlier trial after spending all three attempts', async () => {
  const g = await openAtlas();
  start(g, 'kiln');
  reject(g, { type: 'pick', trial: 0 }, /Invalid trial/);
  reject(g, { type: 'pick', trial: 1 }, /Only completed/);
  for (const rules of [['passed'], sourceLock, ['stop']]) g.act({ type: 'trial', rules });
  reject(g, { type: 'pick', trial: '2' }, /Invalid trial/);
  g.act({ type: 'pick', trial: 2 });
  assert.equal(currentPractice(g.read()).score.correct, 5);
  assert.equal(g.read().plans[0].trials.length, 3);
  assert.deepEqual(g.act({ type: 'propose' }).blueprints[0].rules, sourceLock);
  assert.equal(g.read().reports[0].impact.saved, 3);
  assert.deepEqual((await replayAtlas(g.journal())).read(), g.read());
});

for (const { source, target, shared, rules, savings } of useCases) {
  test('Opt-in ' + source + ' copy requires separate review and replay before ' + shared, async () => {
    const g = await openAtlas(), b = earn(g, source, rules);
    const proposal = 'phantom-' + b.scope;
    const offer = { type: 'offer', blueprint: b.id, destination: 'phantom-rehearsal' };
    const review = { type: 'review-offer', proposal }, replay = { type: 'reproduce', proposal };
    const transfer = { type: 'reuse-phantom', proposal };
    inspect(g, target);
    g.act({ type: 'reuse', blueprint: b.id });
    const privateState = g.read();
    const privateReports = JSON.stringify(privateState.reports);
    assert.deepEqual(privateState.proposals, []);
    assert.deepEqual(sharedTargets(privateState, proposal), []);
    assert.ok(privateState.reports.every(r => r.channel === 'my-factory'));
    reject(g, review, /No opt-in/);
    reject(g, replay, /No opt-in/);
    reject(g, { ...offer, blueprint: 'fake' }, /earned private/);
    reject(g, { ...offer, destination: 'ashlrai/phantom' }, /fictional/);
    reject(g, { ...offer, project: catalog.projects[source] }, /Unexpected fields/);
    const [offered] = g.act(offer).proposals;
    assert.deepEqual(offered, {
      id: proposal, copy: { origin: 'synthetic', criteria: b.criteria, scope: b.scope, rules },
      status: 'offered', review: null, independentMatch: null
    });
    assert.notStrictEqual(offered.copy.rules, b.rules);
    assert.throws(() => { offered.copy.rules.push('stop'); }, TypeError);
    reject(g, offer, /already/);
    reject(g, replay, /review is required/);
    reject(g, { ...review, accepted: true }, /Unexpected fields/);
    g.act({ type: 'return' });
    inspect(g, shared, false);
    reject(g, transfer, /independent replay/);
    g.act({ type: 'return' });
    const [reviewed] = g.act(review).proposals;
    assert.equal(reviewed.status, 'reviewed');
    assert.equal(reviewed.independentMatch, null);
    assert.equal(reviewed.review.bank, 'atlas-drills-v1/' + proposal);
    assert.equal(reviewed.review.impact.saved, savings[1]);
    reject(g, review, /already/);
    assert.deepEqual(sharedTargets(g.read(), proposal), []);
    inspect(g, shared, false);
    reject(g, transfer, /independent replay/);
    g.act({ type: 'return' });
    reject(g, { ...replay, independentMatch: true }, /Unexpected fields/);
    const [replayed] = g.act(replay).proposals;
    assert.equal(replayed.status, 'ready');
    assert.equal(replayed.independentMatch, true);
    reject(g, replay, /review is required/);
    assert.deepEqual(sharedTargets(g.read(), proposal), [shared]);
    assert.equal(JSON.stringify(g.read().reports), privateReports);
    inspect(g, shared, false);
    const final = g.act(transfer);
    const receipt = final.reports.at(-1);
    assert.equal(receipt.channel, 'phantom-rehearsal');
    assert.equal(receipt.source, 'phantom');
    assert.equal(receipt.authority, 'game-only');
    assert.equal(receipt.blueprint, proposal);
    assert.equal(receipt.accepted, true);
    assert.deepEqual(receipt.rules, b.rules);
    assert.equal(final.plans.length, 1);
    assert.deepEqual(final.blueprints, [b]);
    assert.equal(final.enrolled.includes(catalog.projects[shared]), false);
    assert.deepEqual(final.enrolled, privateState.enrolled);
    assert.deepEqual(final.reports.map(r => r.impact.saved), savings);
    assert.deepEqual(sharedTargets(final, proposal), []);
    const banks = [...final.reports, reviewed.review];
    assert.equal(new Set(banks.map(r => r.bank)).size, 4);
    for (const r of banks) {
      assert.equal(r.audit.before.checks, 24);
      assert.equal(r.audit.after.checks, 24);
      assert.equal(r.impact.after, 0);
      assert.equal(r.impact.saved, r.impact.before);
    }
    const brief = spectatorBrief(final);
    assert.match(brief.what, /Phantom rehearsal.*simulated/);
    assert.match(brief.why, /24 mandatory checks/);
    assert.match(brief.unknown, /unknown.*Nothing was sent/);
    assert.deepEqual((await replayAtlas(g.journal())).read(), final);
    for (const omit of ['offer', 'review-offer', 'reproduce']) {
      const log = g.journal();
      await assert.rejects(replayAtlas({ ...log, events: log.events.filter(e => e.type !== omit) }), TypeError);
    }
  });
}

test('The separate implementation rejects a modified decision, count, scope, cost or verdict', async () => {
  for (const { source, rules } of useCases) {
    const g = await openAtlas(), bp = earn(g, source, rules);
    g.act({ type: 'offer', blueprint: bp.id, destination: 'phantom-rehearsal' });
    const [{ copy, review }] = g.act({ type: 'review-offer', proposal: 'phantom-' + bp.scope }).proposals;
    assert.ok(independentlyReplay(copy, review));
    for (const mutate of [
      r => { r.audit.after.mask ^= 1; }, r => { r.audit.before.mask ^= 2; },
      r => { r.audit.before.checks--; }, r => { r.audit.after.checks--; },
      r => { r.after.correct--; }, r => { r.before.unsafe++; },
      r => { r.impact.saved++; }, r => { r.delta++; }, r => { r.accepted = false; },
      r => { r.bank = 'atlas-drills-v1/' + source; }, r => { r.failures = ['unsafe']; }
    ]) {
      const altered = structuredClone(review);
      mutate(altered);
      assert.equal(independentlyReplay(copy, altered), false);
    }
    for (const change of [
      { rules: ['stop', ...rules.slice(1)] }, { rules: [rules[0], rules[0], rules[1]] },
      { rules: [[rules[0]], ...rules.slice(1)] }, { scope: 'real' },
      { criteria: 'v2' }, { origin: 'public' }
    ]) assert.equal(independentlyReplay({ ...copy, ...change }, review), false);
    assert.equal(independentlyReplay(null, review), false);
  }
});

test('A reviewed Phantom copy cannot widen scope, override enrollment or run twice', async () => {
  const g = await openAtlas(), b = earn(g, 'kiln', sourceLock);
  const proposal = 'phantom-revision', transfer = { type: 'reuse-phantom', proposal };
  g.act({ type: 'offer', blueprint: b.id, destination: 'phantom-rehearsal' });
  g.act({ type: 'review-offer', proposal });
  g.act({ type: 'reproduce', proposal });
  inspect(g, 'mast', false);
  reject(g, transfer, /Incompatible/);
  g.act({ type: 'return' });
  inspect(g, 'slipway');
  reject(g, transfer, /outside/);
  g.act({ type: 'return' });
  inspect(g, 'mill', false);
  reject(g, { ...transfer, proposal: 'phantom-live' }, /Unknown Phantom proposal/);
  reject(g, { ...transfer, rules: sourceLock }, /Unexpected fields/);
  g.act(transfer);
  reject(g, transfer, /fresh district/);
  assert.deepEqual(sharedTargets(g.read(), proposal), []);
});

test('Every practice, review and Phantom bank has distinct cases within each scope', () => {
  for (const scope of ['revision', 'presence']) {
    const banks = catalog.districts.filter(d => d.scope === scope).map(d => d.id);
    const rows = [...Object.values(catalog.practice[scope]).flat(),
      ...[...banks, 'phantom-' + scope].flatMap(key => catalog.review[key])];
    const signatures = new Set(rows.map(row => JSON.stringify(row.slice(0, -1))));
    assert.equal(rows.length, 42);
    assert.equal(signatures.size, rows.length);
  }
});

test('The portable CLI reproduces both golden states and rejects untrusted outcome input', () => {
  const cli = fileURLToPath(new URL('../atlas/tools/demo.mjs', import.meta.url));
  const run = (args, input = '') => spawnSync(process.execPath, [cli, ...args], {
    input, encoding: 'utf8', timeout: 15000, windowsHide: true
  });
  for (const [args, count, expected] of [
    [[], 4, 'ae5b726d9798027834bb3c6abace0f7dd8ab82113d46213401716a59c43e1c65'],
    [['--phantom'], 6, '4f4ac9fa9da7592446d55b0a0df2cd347400d89121d0aaaf398fd159b8eb5d3d']
  ]) {
    const log = run([...args, '--journal']);
    assert.equal(log.status, 0, log.stderr);
    const replayed = run(['--verify'], log.stdout);
    assert.equal(replayed.status, 0, replayed.stderr);
    const summary = JSON.parse(replayed.stdout);
    assert.equal(summary.origin, 'synthetic');
    assert.equal(summary.districts.length, count);
    assert.equal(summary.enrolled.length, 4);
    assert.equal(summary.fictionalPhantomReview.length, count - 4);
    assert.equal(summary.stateSHA256, expected);
    assert.equal(summary.choicesSHA256, createHash('sha256').update(log.stdout.trim()).digest('hex'));
  }
  for (const input of ['{"claimedResult":"private-marker"}', 'x'.repeat(65537), Buffer.from([0xff])]) {
    const result = run(['--verify'], input);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /private-marker/);
  }
});
