import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BridgeError,
  MAX_BYTES,
  bindSubject,
  buildObservation,
  describe,
  nextRevision,
  previousRevision,
} from '../bridge.mjs';

const load = (name) => JSON.parse(readFileSync(new URL('../conformance/' + name + '.json', import.meta.url), 'utf8')).stdout;
const NOW = Date.parse('2026-12-18T03:00:00.000Z');
const SUBJECT = { claimId: 'C-PUBLIC-3', jobId: 'RQ-RAIL-7', repo: 'example/rail', attempt: 1, head: 'a1b2c3d4'.repeat(5) };
const build = (over = {}) =>
  buildObservation({
    subject: SUBJECT,
    claims: load('claim-running'),
    nodes: { 1: load('node-ready'), 2: load('node-partial-pool') },
    replay: load('replay-known'),
    observedAt: NOW + 1000,
    revision: 7,
    ...over,
  });

test('the subject must be named exactly', () => {
  assert.deepEqual(bindSubject(SUBJECT), SUBJECT);
  for (const bad of [
    { claimId: 'UNKNOWN' },
    { claimId: 'has space' },
    { jobId: 'rq-rail-7' },
    { repo: 'rail' },
    { repo: 'a/b/c' },
    { attempt: 0 },
    { attempt: 1.5 },
    { head: 'abc' },
    { head: '0'.repeat(40) },
  ]) {
    assert.throws(() => bindSubject({ ...SUBJECT, ...bad }), BridgeError, JSON.stringify(bad));
  }
});

test('a fresh export of real Phantom outputs projects as an unsigned host observation', () => {
  const { value, projection, notes } = build();
  assert.deepEqual(notes, []);
  assert.equal(value.kind, 'observation');
  assert.equal(projection.source, 'unsigned-export');
  assert.equal(projection.status, 'running');
  assert.equal(projection.revision, 7);
  assert.deepEqual(
    projection.nodes.map((n) => [n.slot, n.status, n.capacity]),
    [
      [1, 'ready', { lanes: 4, busy: 2, free: 2 }],
      [2, 'degraded', { lanes: 4, busy: 2, free: 2 }],
    ],
  );
  assert.equal(projection.clocks.jobs, 2);
  assert.match(describe(projection), /^World will show: running · .* node 1 ready 2\/4 busy · node 2 degraded 2\/4 busy · clocks from 2 jobs$/);
});

test('an export can never claim to be signed or carry history', () => {
  const { value } = build();
  assert.equal('history' in value, false);
  assert.equal(value.kind, 'observation');
});

test('nodes appear only when the host passes them', () => {
  const { value, projection } = build({ nodes: {} });
  assert.deepEqual(value.nodes, []);
  assert.deepEqual(projection.nodes, []);
  assert.throws(() => build({ nodes: { 3: load('node-ready') } }), /slots are 1 and 2/);
});

test('degraded Phantom reads stay unknown and explain why', () => {
  const ledger = build({ claims: load('claim-ledger-unavailable') });
  assert.equal(ledger.projection.status, 'unknown');
  assert.ok(ledger.notes.some((n) => n.includes('ledger unavailable')));
  const procs = build({ claims: load('claim-processes-unavailable') });
  assert.equal(procs.projection.status, 'unknown');
  assert.ok(procs.notes.some((n) => n.includes('process table')));
  const missing = build({ subject: { ...SUBJECT, claimId: 'C-PUBLIC-9' } });
  assert.equal(missing.projection.status, 'unknown');
  assert.ok(missing.notes.some((n) => n.includes('No live claim C-PUBLIC-9')));
  assert.deepEqual(missing.value.claimExecution.rows, []);
});

test('old captures are written but flagged and shown as unknown', () => {
  const late = NOW + 61_000;
  const { projection, notes } = build({ observedAt: late, nodes: { 1: load('node-ready') } });
  assert.equal(projection.status, 'unknown');
  assert.equal(projection.nodes[0].status, 'unknown');
  assert.ok(notes.some((n) => n.includes('claim report is more than 60 seconds old')));
  assert.ok(notes.some((n) => n.includes('Node 1 readiness is more than 60 seconds old')));
});

test('a capture from the future is flagged and never trusted', () => {
  const { projection, notes } = build({ observedAt: NOW - 5000, nodes: {} });
  assert.equal(projection.status, 'unknown');
  assert.ok(notes.some((n) => n.includes('ahead of this clock')));
});

test('inputs with the wrong schema are refused rather than written', () => {
  assert.throws(() => build({ claims: { schema: 'other' } }), /fleet.claim-execution.v1/);
  assert.throws(() => build({ nodes: { 1: { schema: 'phantom.node-readiness', schemaVersion: 2 } } }), /v1 snapshot/);
  assert.throws(() => build({ replay: { schema: 'fleet.replay.v2' } }), /fleet.replay.v1/);
});

test('the export stays under World\u2019s file limit', () => {
  const claims = load('claim-running');
  const row = claims.rows.find((r) => r.claimId === SUBJECT.claimId);
  const huge = { ...claims, rows: Array.from({ length: 3000 }, () => ({ ...row, worker: { ...row.worker, lane: 'x'.repeat(120) } })) };
  assert.throws(() => build({ claims: huge }), /256 KiB/);
  assert.equal(MAX_BYTES, 256 * 1024);
});

test('revisions move forward within a second and across restarts', () => {
  const t = 1_797_562_800_000;
  assert.equal(nextRevision(null, t), 1_797_562_800);
  assert.equal(nextRevision(1_797_562_800, t), 1_797_562_801);
  assert.equal(nextRevision(1_797_562_801, t + 500), 1_797_562_802);
  assert.equal(nextRevision(5, t), 1_797_562_800);
  assert.equal(previousRevision(Buffer.from(JSON.stringify({ schema: 'phantom-world.observe.v1', revision: 9 }))), 9);
  assert.equal(previousRevision(Buffer.from('{"schema":"other","revision":9}')), null);
  assert.equal(previousRevision(Buffer.from('not json')), null);
});
