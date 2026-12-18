import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  PROJECT, IDLE_MS, MAX_TRIES, TURNS, tickets, replay, scout, verifier,
  createShift, timeline, score, judge, describe
} from '../shift.mjs';

function start() {
  const shift = createShift();
  shift.send('enroll', 0, 0, PROJECT);
  return shift;
}

function advance(shift, now) {
  return shift.send('next', shift.status().version, now);
}

function run() {
  const shift = start();
  for (let t = 1; t <= TURNS * 2; t++) advance(shift, t * 10);
  return shift;
}

function node(name, ...args) {
  return spawnSync(process.execPath, [fileURLToPath(new URL('../' + name, import.meta.url)), ...args],
    { encoding: 'utf8', timeout: 10000 });
}

test('no enrollment, different project or unrecognized controls cannot advance the toy project', () => {
  const desk = createShift();
  for (const [type, project] of [['enroll'], ['enroll', 'other'], ['next'], ['resume'], ['completed']]) {
    assert.throws(() => desk.send(type, 0, 0, project), /enrollment/);
  }
  assert.deepEqual(desk.status(), { mode: 'idle', version: 0, events: [] });
  const off = start();
  assert.throws(() => off.send('completed', off.status().version, 0), /unavailable/);
  for (const args of [[], ['--enroll', 'x'], ['--enroll', PROJECT, 'extra']]) {
    const result = node('cli.mjs', ...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});

test('replay, issued receipts and past snapshots remain immutable', () => {
  const desk = start();
  const original = desk.status();
  assert.throws(() => { replay[0].revision = 'Y7'; }, TypeError);
  assert.throws(() => { tickets[0].due = 1; }, TypeError);
  assert.throws(() => { original.events[0].actor = 'Pip'; }, TypeError);
  assert.throws(() => original.events.pop(), TypeError);
  advance(desk, 1);
  assert.equal(original.events.length, original.version);
  assert.equal(original.events.some(e => e.kind === 'fact'), false);
  assert.equal(desk.status().events.some(e => e.ref === 'M05'), false);
});

test('both agents propose a role and act once per turn within their own three-turn lease', () => {
  const { events } = run().status();
  const leases = events.filter(e => e.kind === 'claim');
  assert.equal(leases.length, 8);
  for (const c of leases) {
    const offer = events[c.offer - 1];
    assert.equal(offer.kind, 'offer');
    assert.equal(offer.actor, c.actor);
    assert.equal(offer.role, c.role);
    assert.equal(c.role, c.actor === 'Pip' ? 'Check reader' : 'Merge reviewer');
    assert.equal(c.through - c.tick, 3);
    const actions = events.filter(e => e.claim === c.id);
    const expiry = actions.pop();
    assert.equal(expiry.kind, 'expired');
    assert.deepEqual(actions.map(e => e.tick), [c.tick + 1, c.tick + 2, c.through]);
    assert.ok(actions.every(e => e.actor === c.actor && e.trial === c.trial));
    const allowed = c.actor === 'Pip' ? ['checked', 'retry', 'wait'] : ['completed', 'wait'];
    assert.ok(actions.every(e => allowed.includes(e.kind)));
  }
});

test('both trials inspect the same replay with no early facts or same-turn handoffs', () => {
  const { events } = run().status();
  for (const trial of [1, 2]) {
    const rows = events.filter(e => e.trial === trial);
    const facts = rows.filter(e => e.kind === 'fact');
    assert.deepEqual(facts.map(e => [e.ref, e.tick]), replay.map(f => [f.id, f.at]));
    for (const e of rows.filter(e => e.claim && e.ref)) {
      assert.ok(facts.some(f => f.ref === e.ref && f.tick <= e.tick && f.id < e.id));
      if (e.kind === 'completed') {
        const check = rows.find(c => c.id === e.handoff);
        assert.ok(check.tick < e.tick);
        assert.equal(check.kind, 'checked');
        assert.equal(check.revision, e.revision);
      }
    }
  }
  const first = events.find(e => e.actor === 'Lux' && e.tick === 1 && e.trial === 2);
  assert.equal(first.kind, 'wait');
  const past = [{ kind: 'checked', job: 'Bell', revision: 'B2' }];
  assert.equal(verifier({ facts: replay.slice(0, 3), past, tick: 2 }).kind, 'wait');
});

test('wrong revision waits, one retry can recover, persistent absence cannot produce a third attempt', () => {
  const { events } = run().status();
  const yard = events.filter(e => e.trial === 1 && e.actor === 'Pip' && e.job === 'Yard');
  assert.deepEqual(yard.map(e => [e.kind, e.ref, e.attempt]), [['retry', 'C01', 1], ['checked', 'C04', 2]]);
  const past = [];
  for (let tick = 1; tick <= TURNS; tick++) {
    const result = scout({ facts: [], past, schedule: 'arrival', tick });
    past.push({ actor: 'Pip', ...result });
  }
  const retries = past.filter(e => e.job === 'Yard');
  assert.equal(retries.length, MAX_TRIES);
  assert.match(retries.at(-1).reason, /limit reached/);
  assert.ok(!past.some(e => e.kind === 'checked'));
});

test('human pause stops work and a stale version never authorizes a new action', () => {
  const desk = start();
  const one = advance(desk, 1);
  const paused = desk.send('pause', one.version, 2);
  assert.throws(() => advance(desk, 3), /unavailable/);
  assert.throws(() => desk.send('resume', one.version, 4), /Outdated/);
  assert.deepEqual(desk.status(), paused);
  const resumed = desk.send('resume', paused.version, 10);
  assert.equal(resumed.events.at(-1).tick, 1);
  assert.equal(advance(desk, 11).events.at(-1).tick, 2);
});

test('expiry blocks steps or resume even without polling, requires explicit enrollment and issues fresh leases', () => {
  for (const paused of [false, true]) {
    const desk = start();
    let state = advance(desk, 1);
    if (paused) state = desk.send('pause', state.version, 1);
    assert.equal(desk.send('poll', state.version, IDLE_MS).version, state.version);
    const stale = desk.send(paused ? 'resume' : 'next', state.version, 1 + IDLE_MS);
    assert.equal(stale.mode, 'stale');
    assert.equal(stale.events.at(-1).tick, 1);
    assert.equal(stale.events.filter(e => e.kind === 'expired').length, 2);
    assert.throws(() => advance(desk, 31000), /Fresh enrollment/);
    assert.throws(() => desk.send('rearm', stale.version, 31000, 'other'), /Fresh enrollment/);
    const fresh = desk.send('rearm', stale.version, 31000, PROJECT);
    assert.equal(fresh.events.at(-1).tick, 1);
    const moved = advance(desk, 31001);
    assert.ok(moved.events.slice(-2).every(e => e.claim > stale.version && e.tick === 2));
  }
});

test('clock reversal fails closed and a completed shift cannot restart', () => {
  const desk = start();
  desk.send('poll', desk.status().version, 100);
  const stale = advance(desk, 99);
  assert.equal(stale.mode, 'stale');
  assert.equal(desk.send('rearm', stale.version, 99, PROJECT).mode, 'active');
  assert.throws(() => advance(desk, NaN), /Invalid time/);
  assert.throws(() => advance(run(), 999), /complete/);
});

test('duplicate JSON receipts never advance the timeline, conflicting IDs and missing IDs fail', () => {
  const { events } = run().status();
  const copies = JSON.parse(JSON.stringify(events));
  assert.deepEqual(timeline([...events, ...copies]), events);
  assert.deepEqual(score([...events, ...copies], 2), ['Yard', 'Arch', 'Bell']);
  assert.throws(() => timeline([...events, { ...copies[0], kind: 'claim' }]), /conflict/);
  assert.throws(() => timeline(events.slice(1)), /gap/);
  assert.throws(() => timeline([{ ...copies[0], simulation: false }]), /Outside/);
});

test('schedule proposal follows the miss and wins only on correct, on-time handoffs', () => {
  const { events } = run().status();
  const proposal = events.find(e => e.kind === 'proposal');
  assert.equal(proposal.actor, 'Pip');
  assert.equal(proposal.schedule, 'deadline');
  assert.match(proposal.reason, /Bell missed/);
  assert.equal(events[proposal.id - 2].kind, 'result');
  assert.equal(events[proposal.id].schedule, proposal.schedule);
  assert.equal(events.find(e => e.trial === 2 && e.kind === 'checked').job, 'Bell');
  assert.deepEqual(score(events, 1), ['Yard', 'Arch']);
  assert.deepEqual(score(events, 2), ['Yard', 'Arch', 'Bell']);
  assert.equal(events.at(-1).winner, 'deadline');
  assert.equal(judge(2, 2), 'arrival');
  assert.equal(judge(3, 1), 'arrival');
  for (const invalid of [{ tick: 3 }, { revision: 'B1' }, { ref: 'M06' }, { handoff: 1 }]) {
    const altered = events.map(e => e.job === 'Bell' && e.kind === 'completed' ? { ...e, ...invalid } : e);
    assert.equal(score(altered, 2).length, 2);
  }
});

test('CLI JSON and text use the identical simulation timeline', () => {
  const { events } = run().status();
  const json = node('cli.mjs', '--enroll', PROJECT, '--json');
  const text = node('cli.mjs', '--enroll', PROJECT);
  assert.equal(json.status, 0);
  assert.equal(text.status, 0);
  assert.deepEqual(JSON.parse(json.stdout), events);
  assert.deepEqual(text.stdout.trimEnd().split('\n').slice(1), events.map(describe));
  assert.ok(events.every(e => e.project === PROJECT && e.simulation));
});

test('offline HTML reproduces and pins its only script and stylesheet', () => {
  const built = node('build.mjs');
  assert.equal(built.status, 0);
  assert.ok(built.stdout === node('build.mjs').stdout);
  for (const tag of ['style', 'script']) {
    const pattern = tag === 'style' ? /<style>([\s\S]*?)<\/style>/g : /<script type="module">([\s\S]*?)<\/script>/g;
    const blocks = Array.from(built.stdout.matchAll(pattern));
    assert.equal(blocks.length, 1);
    const hash = createHash('sha256').update(blocks[0][1]).digest('base64');
    assert.ok(built.stdout.includes(tag + "-src 'sha256-" + hash + "'"));
  }
  assert.ok(built.stdout.includes("connect-src 'none'"));
});
