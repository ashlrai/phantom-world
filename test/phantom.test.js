import { timestamp } from '../server/time.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, writeFile, symlink, readFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { example } from '../fixtures/observation.js';
import {
  claimProjection,
  capacityProjection,
  clockProjection,
  projectObservation,
} from '../server/phantom.js';
import { observer, observerInput, readBounded, fileObserver } from '../server/observer.js';
import { viewOfMirror, visualState } from '../public/projection.js';

const now = Date.UTC(2026, 10, 5, 12);
const iso = (ms) => new Date(now + ms).toISOString();
const asBytes = (x) => Buffer.from(JSON.stringify(x));

function completed() {
  const value = example(now);
  const subject = value.subject;
  const report = structuredClone(value.claimExecution);
  report.asOf = iso(-124000);
  value.kind = 'observation';
  value.claimExecution = null;
  value.history = {
    run: { subject: { ...subject }, startedAt: iso(-128000), report, finishedAt: iso(-66000) },
    check: {
      subject: { ...subject },
      required: true,
      id: 301,
      head: subject.head,
      completedAt: iso(-64000),
      conclusion: 'success',
    },
    publication: {
      subject: { ...subject },
      head: subject.head,
      checkId: 301,
      merged: true,
      mergedAt: iso(-10),
      commit: 'b'.repeat(40),
      pr: 78,
    },
  };
  return value;
}

function signed(value, key) {
  const payload = asBytes(value);
  return asBytes({
    schema: 'phantom-world.signed.v1',
    payload: payload.toString('base64url'),
    signature: sign(null, payload, key).toString('base64url'),
  });
}

test('Canonical timestamps reject invalid, floating, or local clock values', () => {
  assert.equal(timestamp('2026-11-05T12:00:00Z'), now);
  assert.equal(timestamp('2026-11-05T12:00:00.008Z'), now + 8);
  for (const t of ['2026-11-05', '2026-02-30T12:00:00Z', '2026-11-05T12:00:00', now, null, {}, 'invalid']) {
    assert.ok(Number.isNaN(timestamp(t)));
  }
});

test('Fresh claim without worker stays claimed, failure of process observation keeps claim only', () => {
  const x = example(now, 1, 0),
    r = x.claimExecution;
  assert.equal(claimProjection(r, x.subject, now).status, 'claimed');
  r.processes = 'unavailable';
  assert.deepEqual(claimProjection(r, x.subject, now), {
    status: 'unknown',
    claimed: true,
    reason: 'Process observation unavailable.',
  });
});

test('Exact repository, claim, execution and freshness required', () => {
  const { subject, claimExecution: src } = example(now);
  assert.equal(claimProjection(src, subject, now + 60000).status, 'running');
  assert.equal(claimProjection(src, subject, now + 60001).status, 'unknown');
  for (const edit of [
    (r) => (r.rows[0].worker.pid = -5),
    (r) => (r.rows[0].worker.pid = 1.1),
    (r) => (r.rows[0].worker.ageSeconds = -1),
    (r) => (r.rows[0].worker.lane = 'UNKNOWN'),
    (r) => (r.rows[0].worker = null),
    (r) => (r.rows[0].state = 'UNKNOWN'),
    (r) => (r.rows[0].jobId = 'RQ-RAIL-71'),
    (r) => (r.rows[0].repo = 'foreign/rail'),
    (r) => (r.rows[0].repo = 'rail'),
    (r) => (r.rows[0].claimId = 'c-public-3'),
    (r) => r.rows.push(r.rows[0]),
    (r) => (r.rows[0].expiresInSeconds = 0),
    (r) => (r.asOf = iso(1)),
    (r) => (r.rows[0].expiresInSeconds = 2.5),
    (r) => (r.authority = 'owner'),
    (r) => (r.ledger = 'unavailable'),
    (r) => (r.schema = 'fleet.claim-execution.v2'),
    (r) => (r.rows = null),
    (r) => (r.rows = Array(51).fill(r.rows[0])),
  ]) {
    const r = structuredClone(src);
    edit(r);
    assert.equal(claimProjection(r, subject, now).status, 'unknown', String(edit));
  }
  src.rows[0].expiresInSeconds = 5;
  assert.equal(claimProjection(src, subject, now + 4999).status, 'running');
  assert.equal(claimProjection(src, subject, now + 5000).status, 'unknown');
});

test('Both node readiness v1 forms expose only consistent opted-in capacity', () => {
  const value = example(now);
  const node = value.nodes[0].snapshot;
  const cli = { schemaVersion: 1, command: 'node readiness', readOnly: true, readiness: node };
  assert.deepEqual(capacityProjection(cli, now), capacityProjection(node, now));
  assert.equal(capacityProjection(cli, now + 60001).capacity, null);
  assert.equal(capacityProjection(node, now - 1).status, 'unknown');
  for (const edit of [
    (n) => (n.capacity.busy = 5),
    (n) => (n.capacity.free = 2.5),
    (n) => (n.pools[0].lanesBusy = 0),
    (n) => (n.pools[0].available = false),
    (n) => (n.schemaVersion = 2),
    (n) => (n.pools = [null]),
    (n) => (n.status = 'idle'),
    (n) => (n.capacity = null),
  ]) {
    const n = structuredClone(node);
    edit(n);
    assert.equal(capacityProjection(n, now).capacity, null, String(edit));
  }
  value.nodes[0].shareCapacity = false;
  value.nodes[1].snapshot.node.hostname = 'DO_NOT_EXPOSE';
  value.nodes[1].snapshot.grants = [{ name: 'DO_NOT_EXPOSE', granted: true }];
  value.nodes[1].snapshot.pools[0].provider = 'DO_NOT_EXPOSE';
  value.claimExecution.rows[0].agent = 'DO_NOT_EXPOSE';
  value.claimExecution.rows[0].worker.lane = 'DO_NOT_EXPOSE';
  const safe = projectObservation(value, now);
  assert.equal(safe.nodes.length, 1);
  assert.equal(safe.nodes[0].slot, 2);
  assert.doesNotMatch(JSON.stringify(safe), /DO_NOT_EXPOSE|hostname|provider|pid|claimId|example\/rail/);
});

test('Clock summaries preserve nulls and never imply a passing check', () => {
  const value = example(now),
    summary = value.replay;
  const view = clockProjection(summary);
  assert.equal(view.medians.merge, null);
  assert.equal(view.medians.queue_wait, 418);
  summary.stages[5].jobs = 1;
  summary.stages[5].p50_ms = 3;
  assert.equal(projectObservation(value, now).status, 'running');
  summary.stages[4].p50_ms = -1;
  assert.equal(clockProjection(summary), null);
});

test('Signed attempt chain supports honest blocked, checked and merged outcomes', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const value = completed();
  let bytes = signed(value, privateKey);
  const feed = observer({ publicKey, read: async () => bytes, now: () => now });
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'merged');
  assert.equal(feed.snapshot().source, 'signed-observer');
  assert.equal(feed.snapshot().authority, 'none');
  assert.equal(feed.snapshot().commit, 'b'.repeat(40));
  const checked = completed();
  delete checked.history.publication;
  assert.equal(projectObservation(checked, now, true).status, 'checked');
  checked.history.check.conclusion = 'failure';
  assert.equal(projectObservation(checked, now, true).status, 'blocked');
  assert.equal(projectObservation(value, now).status, 'unknown');
  value.kind = 'exercise';
  assert.equal(projectObservation(value, now, true).status, 'unknown');
  assert.equal(projectObservation(value, now, true).source, 'exercise');
  const other = generateKeyPairSync('ed25519');
  bytes = signed(completed(), other.privateKey);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'unknown');
  bytes = asBytes(completed());
  await feed.refresh();
  assert.equal(feed.snapshot().source, 'unavailable');
});

test('Checks and publication must match scope, revision, attempt, job and chronology', () => {
  for (const edit of [
    (h) => (h.run.subject.attempt = 2),
    (h) => (h.check.subject.jobId = 'RQ-OTHER'),
    (h) => (h.check.id = 0),
    (h) => (h.run.report.rows[0].worker = null),
    (h) => (h.run.finishedAt = iso(-10)),
    (h) => (h.check.required = false),
    (h) => (h.check.head = 'f'.repeat(40)),
    (h) => (h.check.conclusion = 'skipped'),
    (h) => (h.publication.subject.repo = 'another/rail'),
    (h) => (h.publication.checkId = 302),
    (h) => (h.publication.head = 'b'.repeat(40)),
    (h) => (h.publication.merged = false),
    (h) => (h.publication.commit = null),
    (h) => (h.publication.mergedAt = iso(10)),
    (h) => (h.publication.mergedAt = iso(-78000)),
  ]) {
    const v = completed();
    edit(v.history);
    const result = projectObservation(v, now, true);
    assert.equal(result.status, 'unknown', String(edit));
    assert.equal(result.commit, undefined);
  }
});

test('Missing, oversized and partial files fail closed. Atomic source reads never write', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'world-observer-'));
  t.after(async () => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'source.json');
  const feed = await fileObserver(path);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'unknown');
  await writeFile(path, '{');
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'unknown');
  const bytes = asBytes(example(Date.now()));
  await writeFile(path, bytes);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'running');
  assert.deepEqual(await readFile(path), bytes);
  await assert.rejects(() => readBounded(path, 24));
  await assert.rejects(() => readBounded(dir));
  if (process.platform !== 'win32') {
    const link = join(dir, 'link');
    await symlink(path, link);
    await assert.rejects(() => readBounded(link));
  }
});

test('The observer CLI selects a typed file only in the host-approved directory', () => {
  const root = join(tmpdir(), 'World exports');
  const json = join(root, 'fresh observation.json');
  const key = join(root, 'observer-public.pem');
  assert.equal(observerInput(root, json, '.json'), json);
  assert.equal(observerInput(root, key, '.pem'), key);
  assert.equal(observerInput(process.cwd(), './exercise.json', '.json'), join(process.cwd(), 'exercise.json'));
  assert.throws(() => observerInput(root, json, '.pem'));
  assert.throws(() => observerInput(root, key, '.json'));
  assert.throws(() => observerInput(join(tmpdir(), 'other room'), json, '.json'));
});

test('A pinned observer follows atomic replacements without granting authority to a signed exercise', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'world signed '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'current observation.json');
  const key = join(dir, 'observer-public.pem');
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  await writeFile(key, publicKey.export({ type: 'spki', format: 'pem' }));
  const feed = await fileObserver(path, key);
  await feed.refresh();
  assert.equal(feed.snapshot().source, 'unavailable');
  for (const [revision, phase, status] of [[1, 0, 'claimed'], [2, 1, 'running']]) {
    await writeFile(path + '.next', signed(example(Date.now(), revision, phase), privateKey));
    await rename(path + '.next', path);
    await feed.refresh();
    const view = feed.snapshot();
    assert.equal(view.source, 'exercise');
    assert.equal(view.authority, 'none');
    assert.equal(view.status, status);
    assert.equal(JSON.stringify(view).includes(dir), false);
  }
  await writeFile(path, asBytes(example(Date.now(), 3)));
  await feed.refresh();
  assert.equal(feed.snapshot().source, 'unavailable');
});

test('Freshness, revision rollback and same-revision equivocation fail closed and recover', async () => {
  let clock = now,
    v = example(now, 5);
  const feed = observer({ read: async () => asBytes(v), now: () => clock });
  await feed.refresh();
  const snapshot = feed.snapshot();
  assert.equal(snapshot.status, 'running');
  assert.equal(viewOfMirror(snapshot, now + 60001).status, 'unknown');
  assert.equal(viewOfMirror(snapshot, now + 60001).nodes.length, 0);
  assert.equal(visualState(null, false, snapshot).observer, null);
  v = example(now, 4);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'unknown');
  v = example(now, 5, 0);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'unknown');
  v = example(now, 6);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'running');
  clock += 61000;
  assert.equal(feed.snapshot().status, 'unknown');
  v = example(clock, 7);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'running');
  v = example(clock, 8);
  v.subject.head = 'c'.repeat(40);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'unknown');
});
