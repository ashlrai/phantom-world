import test from 'node:test';
import assert from 'node:assert/strict';
import api from '../observatory.js';
import exercise from '../exercise.js';

const { start } = exercise;
const sample = () => exercise.frame(api);
const wire = JSON.stringify;
const next = (frame, n = 1) => ({ ...frame, revision: frame.revision + n, observedAt: frame.observedAt + n });
const by = (rows, id) => rows.find(row => row.id === id);
function connected(frame = sample()) {
  const reader = api.create({ kind: frame.kind, source: frame.source });
  const link = reader.connect();
  assert.equal(link.receive(wire(frame), start), 'accepted');
  return { reader, link, view: reader.read(start) };
}
function hidden(view, state) {
  assert.equal(view.state, state);
  assert.equal(view.authority, 'none');
  assert.equal(view.ageMs, null);
  for (const field of ['nodes', 'sessions', 'pools', 'work']) assert.deepEqual(view[field], []);
}

test('exercise exposes all three platforms and never implies authority', () => {
  const { view } = connected();
  assert.equal(view.kind, 'exercise');
  assert.equal(view.authority, 'none');
  assert.equal(view.revision, 41);
  assert.deepEqual(view.nodes.map(row => row.platform), ['darwin', 'win32', 'linux']);
  assert.deepEqual(view.nodes.map(row => row.reachable), [true, true, null]);
  assert.deepEqual(view.sessions.map(row => row.live), ['yes', 'yes', 'yes', 'unknown', 'no']);
  assert.deepEqual(view.pools.map(row => row.connected), [true, true, true, false]);
  assert.deepEqual(view.work.map(row => row.state), [
    'stalled', 'unknown', 'healthy', 'guardrail-stall', 'claimed-no-worker', 'unknown',
  ]);
});

test('all steps seek deterministically without borrowing live data or rewinding a connection', () => {
  const steps = exercise.steps.map((_, i) => exercise.at(api, i));
  assert.deepEqual(steps.map(v => v.state), ['fresh', 'fresh', 'stale', 'disconnected', 'awaiting', 'fresh']);
  assert.deepEqual(steps.map(v => v.revision), [41, 41, 41, 41, 41, 42]);
  assert.equal(by(steps[1].work, 3).state, 'unknown');
  assert.equal(by(steps[5].work, 3).state, 'healthy');
  assert.deepEqual(exercise.at(api, 0), steps[0]);
  assert.throws(() => exercise.at(api, 6), RangeError);
});

test('no worker observed, unknown worker, healthy lane and confirmed claim are different', () => {
  const { view } = connected();
  assert.equal(by(view.sessions, 5).live, 'no');
  assert.equal(by(view.sessions, 4).live, 'unknown');
  assert.equal(by(view.work, 5).state, 'claimed-no-worker');
  assert.equal(by(view.work, 1).state, 'healthy');
  assert.equal(by(view.work, 6).freshness, 'missing');
});

test('a fresh stalled report needs a fresh, observed worker', () => {
  const { view } = connected();
  const row = by(view.work, 4);
  assert.equal(row.state, 'unknown');
  assert.equal(row.freshness, 'fresh');
  assert.equal(row.session, null);
  assert.equal(row.reason, 'unconfirmed-session');
  assert.deepEqual(row.sessionEvidence, { id: 4, ageMs: 82_000, freshness: 'stale' });
  for (const live of ['no', 'unknown']) {
    const frame = sample();
    by(frame.sessions, 3).live = live;
    const problem = by(connected(frame).view.work, 3);
    assert.equal(problem.state, 'unknown');
    assert.equal(problem.session, null);
  }
});

test('worker presence never creates a lane assessment or proves progress', () => {
  const frame = sample();
  by(frame.work, 1).state = 'unknown';
  const { view } = connected(frame);
  assert.equal(by(view.work, 1).state, 'unknown');
  assert.equal(by(view.work, 3).state, 'stalled');
  assert.equal(by(view.sessions, 3).live, 'yes');
});

test('node readiness, advertised capability, reachability and pool access are independent', () => {
  const frame = sample();
  by(frame.nodes, 1).readiness = 'blocked';
  const { view } = connected(frame);
  const node = by(view.nodes, 1);
  assert.equal(node.reachable, true);
  assert.equal(node.readiness, 'blocked');
  assert.deepEqual(node.caps, ['build', 'test']);
  assert.equal(by(view.pools, 1).free, 2);
  assert.equal(by(view.pools, 2).free, 0);
  assert.equal(by(view.pools, 2).available, true);
  assert.equal(by(view.pools, 3).connected, true);
  assert.equal(by(view.pools, 3).available, false);
  assert.equal(by(view.pools, 3).free, null);
  assert.equal(by(view.pools, 4).available, null);
  assert.equal(by(view.pools, 4).connected, false);
  assert.equal('total' in view, false);
});

test('a pool link is explicit, never inferred from co-location, availability or missing counts', () => {
  const frame = sample();
  Object.assign(frame.pools[0], { busy: null, lanes: null });
  const { view } = connected(frame);
  assert.equal(by(view.sessions, 1).pool, 1);
  assert.equal(by(view.sessions, 2).pool, null);
  assert.equal(by(view.pools, 1).free, null);
  assert.equal(by(view.pools, 1).available, true);
});

test('one expired node cannot erase independently current worker and pool observations', () => {
  const { reader } = connected();
  const view = reader.read(start + 51_000);
  assert.equal(by(view.nodes, 2).reachable, null);
  assert.equal(by(view.nodes, 2).readiness, 'unknown');
  assert.equal(by(view.nodes, 2).caps, null);
  assert.equal(by(view.sessions, 3).live, 'yes');
  assert.equal(by(view.pools, 2).free, 0);
});

test('stale pool attribution is withheld despite a fresh worker', () => {
  const frame = sample();
  by(frame.pools, 1).at = start - 60_001;
  const { view } = connected(frame);
  const pool = by(view.pools, 1);
  for (const field of ['connected', 'available', 'lanes', 'busy', 'free']) assert.equal(pool[field], null);
  assert.equal(by(view.sessions, 1).live, 'yes');
  assert.equal(by(view.sessions, 1).pool, null);
});

test('the inclusive age limit applies to every row, then all operational facts clear', () => {
  const frame = sample();
  for (const table of ['nodes', 'sessions', 'pools', 'work']) for (const row of frame[table]) row.at = start - 60_000;
  const { reader, view } = connected(frame);
  assert.equal(by(view.work, 3).state, 'stalled');
  const expired = reader.read(start + 1);
  assert.ok(expired.nodes.every(n => n.reachable === null && n.caps === null && n.readiness === 'unknown'));
  assert.ok(expired.sessions.every(s => s.live === 'unknown' && s.pool === null));
  assert.ok(expired.pools.every(p => p.connected === null && p.available === null && p.free === null));
  assert.ok(expired.work.every(w => w.state === 'unknown' && w.session === null && w.sessionEvidence === null));
});

test('a missing observation time never carries positive or negative facts', () => {
  const frame = sample();
  for (const rows of [frame.nodes, frame.sessions, frame.pools, frame.work]) rows[0].at = null;
  const { view } = connected(frame);
  assert.equal(view.nodes[0].reachable, null);
  assert.equal(view.sessions[0].live, 'unknown');
  assert.equal(view.pools[0].connected, null);
  assert.equal(view.work[0].state, 'unknown');
});

test('one stream cannot refresh, replace or erase another, even with the same aliases', () => {
  const { reader, link, view } = connected();
  const host = { ...sample(), kind: 'observation' };
  const other = connected(host);
  assert.equal(link.receive(wire(next(host)), start + 1), 'foreign');
  assert.equal(link.receive(wire({ ...sample(), source: 2, revision: 9999 }), start + 2), 'foreign');
  assert.equal(other.link.receive(wire(sample()), start), 'foreign');
  assert.equal(other.view.kind, 'observation');
  assert.equal(other.view.authority, 'none');
  assert.deepEqual(reader.read(start), view);
  assert.equal(link.receive(wire(host), start + 60_001), 'foreign');
  hidden(reader.read(start + 60_001), 'stale');
  assert.equal(other.reader.read(start).state, 'fresh');
});

test('complete snapshots may skip revisions, retire omitted rows and reject delayed delivery', () => {
  const { reader, link } = connected();
  const update = next(sample(), 3);
  update.work.splice(1, 1);
  assert.equal(link.receive(wire(update), start + 3), 'accepted');
  assert.equal(link.receive(wire(next(sample())), start + 4), 'older');
  assert.equal(reader.read(start + 5).revision, 44);
  assert.equal(reader.read(start + 5).work.length, 5);
});

test('an identical retry cannot extend the age of a snapshot', () => {
  const { reader, link } = connected();
  assert.equal(link.receive(JSON.stringify(sample(), null, 2), start + 59_000), 'duplicate');
  assert.equal(reader.read(start + 60_000).state, 'fresh');
  assert.equal(link.receive(wire(sample()), start + 60_001), 'retired');
  hidden(reader.read(start + 60_001), 'stale');
});

test('a conflicting revision hides current facts until a higher fresh revision arrives', () => {
  const { reader, link } = connected();
  const collision = sample();
  collision.nodes[0].caps = [];
  assert.equal(link.receive(wire(collision), start), 'conflict');
  hidden(reader.read(start), 'conflict');
  assert.equal(link.receive(wire(sample()), start), 'retired');
  assert.equal(link.receive(wire(next(sample())), start + 1), 'accepted');
  assert.equal(reader.read(start + 1).revision, 42);
});

test('reconnect ignores old deliveries and closes, retains its high-water mark and requires a new frame', () => {
  const { reader, link } = connected();
  assert.equal(link.close(), 'disconnected');
  hidden(reader.read(start), 'disconnected');
  const newer = reader.connect();
  hidden(reader.read(start), 'awaiting');
  assert.equal(link.receive(wire(next(sample(), 20)), start + 20), 'superseded');
  assert.equal(newer.receive(wire(sample()), start + 1), 'retired');
  hidden(reader.read(start + 1), 'awaiting');
  assert.equal(newer.receive(wire(next(sample(), 2)), start + 2), 'accepted');
  assert.equal(link.close(), 'superseded');
  assert.equal(reader.read(start + 3).revision, 43);
  assert.equal(reader.read(start + 3).state, 'fresh');
});

test('source timestamp regression, future snapshots and clock rollback all hide current readings', () => {
  const { reader, link } = connected();
  assert.equal(link.receive(wire({ ...next(sample()), observedAt: start - 1 }), start + 1), 'invalid-clock');
  hidden(reader.read(start + 1), 'invalid-clock');
  assert.equal(link.receive(wire(next(sample(), 5)), start + 2), 'invalid-clock');
  assert.equal(link.receive(wire(next(sample(), 5)), start + 5), 'accepted');
  hidden(reader.read(start + 4), 'invalid-clock');
  assert.equal(link.receive(wire(next(sample(), 5)), start + 6), 'retired');
  hidden(reader.read(NaN), 'invalid-clock');
});

test('a stale first frame cannot establish a revision or a roster', () => {
  const reader = api.create({ kind: 'exercise', source: 1 });
  const link = reader.connect();
  assert.equal(link.receive(wire(sample()), start + 60_001), 'stale');
  hidden(reader.read(start + 60_001), 'stale');
  assert.equal(reader.read(start + 60_001).revision, null);
});

test('caller mutation cannot change an accepted frame, the read model or future reads', () => {
  const frame = sample();
  const { view, reader } = connected(frame);
  frame.nodes[0].caps = [];
  assert.throws(() => view.nodes[0].caps.push('review'), TypeError);
  assert.throws(() => { view.work[0].state = 'healthy'; }, TypeError);
  assert.deepEqual(reader.read(start), view);
});

const rejections = [
  ['schema mismatch', frame => { frame.schema = 'phantom-world.observe.v1'; }],
  ['unknown source kind', frame => { frame.kind = 'live'; }],
  ['non-slot source', frame => { frame.source = 'example'; }],
  ['unsafe revision', frame => { frame.revision = Number.MAX_SAFE_INTEGER + 1; }],
  ['missing envelope time', frame => { frame.observedAt = null; }],
  ['future row within a snapshot', frame => { frame.work[0].at = start + 1; }],
  ['unknown platform', frame => { frame.nodes[0].platform = 'other'; }],
  ['unapproved capability text', frame => { frame.nodes[0].caps = ['custom']; }],
  ['duplicate capabilities', frame => { frame.nodes[0].caps = ['test', 'test']; }],
  ['string instead of a boolean', frame => { frame.nodes[0].reachable = 'true'; }],
  ['unrecognized readiness', frame => { frame.nodes[0].readiness = 'active'; }],
  ['session pointing to a different node pool', frame => { frame.sessions[0].pool = 2; }],
  ['nonexistent pool', frame => { frame.sessions[0].pool = 80; }],
  ['nonexistent node', frame => { frame.pools[0].node = 80; }],
  ['dangling work reference', frame => { frame.work[0].session = 80; }],
  ['a stall without a session binding', frame => { frame.work[0].session = null; }],
  ['a claim-only row with a session', frame => { frame.work[4].session = 1; }],
  ['unsupported positive outcome', frame => { frame.work[0].state = 'published'; }],
  ['more busy lanes than capacity', frame => { frame.pools[0].busy = 5; }],
  ['capacity on an unavailable pool', frame => { frame.pools[0].available = false; }],
  ['partial lane counts', frame => { frame.pools[0].lanes = null; }],
  ['availability without a link', frame => { frame.pools[0].connected = null; }],
  ['unbounded roster', frame => { frame.nodes = Array.from({ length: 13 }, (_, i) => ({ ...frame.nodes[0], id: i+1 })); }],
];
for (const [name, change] of rejections) {
  test('rejects ' + name, () => {
    const frame = sample();
    change(frame);
    assert.throws(() => api.decode(wire(frame)), { name: 'TypeError', message: 'Invalid observatory frame' });
  });
}

test('only opted-in rows with distinct bounded aliases may be displayed in each table', () => {
  for (const type of ['nodes', 'sessions', 'pools', 'work']) {
    for (const patch of [{ share: false }, { share: undefined }, { share: 1 }, { id: 0 }, { id: 100 },
      { id: sample()[type][1].id }, { at: undefined }]) {
      const frame = sample();
      Object.assign(frame[type][0], patch);
      assert.throws(() => api.decode(wire(frame)), /Invalid observatory frame/);
    }
  }
});

test('unexpected fields at any depth fail closed without putting their values in errors or views', () => {
  const fields = ['authority', 'accountId', 'hostname', 'token', 'pid', 'path', 'prompt', 'log', 'player', 'grant'];
  for (const type of [null, 'nodes', 'sessions', 'pools', 'work']) {
    for (const field of fields) {
      const { reader, link } = connected();
      const frame = next(sample());
      (type ? frame[type][0] : frame)[field] = 'synthetic-extra-value';
      assert.throws(() => api.decode(wire(frame)), { message: 'Invalid observatory frame' });
      assert.equal(link.receive(wire(frame), start + 1), 'invalid');
      hidden(reader.read(start + 1), 'invalid');
      assert.ok(!wire(reader.read(start + 1)).includes('synthetic-extra-value'));
    }
  }
});

test('rejects duplicate fields, unbounded text and malformed input; replacement requires a newer revision', () => {
  for (const invalid of [
    '', 'null', {}, '[]', 'a'.repeat(api.MAX_BYTES + 1), wire(sample()).replace('{', '{"revision":8,'),
  ]) {
    const { reader, link } = connected();
    assert.equal(link.receive(invalid, start), 'invalid');
    hidden(reader.read(start), 'invalid');
    assert.equal(link.receive(wire(sample()), start), 'retired');
    assert.equal(link.receive(wire(next(sample())), start + 1), 'accepted');
  }
});

test('sample coverage counts fresh, stale and missing independently of work and capacity', () => {
  const { view, reader } = connected();
  assert.deepEqual(view.coverage, {
    records: 18, fresh: 15, stale: 2, missing: 1,
    reachable: 2, observed: 3, connected: 3, stalled: 1, unknownWork: 2,
  });
  assert.equal(reader.read(start + 60_001).coverage, null);
  const empty = connected({ ...sample(), nodes: [], sessions: [], pools: [], work: [] });
  assert.equal(empty.view.coverage.records, 0);
  assert.equal(empty.view.state, 'fresh');
});

test('a later revision can remove consent without leaving rows or references in the next projection', () => {
  const { reader, link } = connected();
  const without = next(sample());
  without.nodes = without.nodes.filter(row => row.id !== 3);
  without.pools = without.pools.filter(row => row.node !== 3);
  without.sessions = without.sessions.filter(row => row.node !== 3);
  without.work = without.work.filter(row => row.session !== 4);
  assert.equal(link.receive(wire(without), start + 1), 'accepted');
  const view = reader.read(start + 1);
  assert.equal(view.nodes.length, 2);
  assert.ok(!view.sessions.some(row => row.node === 3));
  assert.ok(!view.pools.some(row => row.node === 3));
  assert.ok(!view.work.some(row => row.sessionEvidence?.id === 4));
  assert.equal(link.receive(wire(sample()), start + 2), 'older');
  assert.equal(reader.read(start + 2).nodes.length, 2);
});

test('a reporting link can be unknown without inventing zero capacity or an available provider', () => {
  const frame = sample();
  const pool = by(frame.pools, 4);
  pool.connected = null;
  const projected = by(connected(frame).view.pools, 4);
  assert.equal(projected.connected, null);
  assert.equal(projected.available, null);
  assert.equal(projected.free, null);
});
