// World's adapters against outputs that Phantom's own CLI code produced.
// Regenerate with tools/generate-conformance.mjs when Phantom's report shapes change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { claimProjection, capacityProjection, clockProjection } from '../../../server/phantom.js';
import { BridgeError, redactReadiness, scopeClaims, scopeReplay } from '../bridge.mjs';

const dir = new URL('../conformance/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name + '.json', dir), 'utf8'));
const NOW = Date.parse('2026-12-18T03:00:00.000Z');
const SUBJECT = { claimId: 'C-PUBLIC-3', jobId: 'RQ-RAIL-7', repo: 'example/rail', attempt: 1, head: 'a1b2c3d4'.repeat(5) };

const CLAIMS = {
  'claim-running': 'running',
  'claim-no-worker': 'claimed',
  'claim-processes-unavailable': 'unknown',
  'claim-process-snapshot-stale': 'unknown',
  'claim-ledger-unavailable': 'unknown',
  'claim-bare-repo': 'unknown',
};
const NODES = {
  'node-ready': ['ready', { lanes: 4, busy: 2, free: 2 }],
  'node-degraded': ['degraded', { lanes: 4, busy: 2, free: 2 }],
  'node-blocked': ['blocked', { lanes: 4, busy: 2, free: 2 }],
  'node-partial-pool': ['degraded', { lanes: 4, busy: 2, free: 2 }],
};

test('every fixture names the Phantom commit that produced it and is marked synthetic', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(
    files.map((f) => f.replace(/\.json$/, '')),
    [...Object.keys(CLAIMS), ...Object.keys(NODES), 'node-written', 'replay-known'].sort(),
  );
  for (const file of files) {
    const body = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    assert.match(body.phantomCommit, /^[a-f0-9]{40}$/, file);
    assert.equal(body.synthetic, true, file);
    assert.equal(typeof body.stdout, 'object', file);
  }
});

test('Phantom claim task text never reaches a report', () => {
  for (const name of Object.keys(CLAIMS)) assert.doesNotMatch(JSON.stringify(load(name)), /task text|synthetic RQ/);
});

test('World reads each real claim-execution report as expected', () => {
  for (const [name, status] of Object.entries(CLAIMS)) {
    assert.equal(claimProjection(load(name).stdout, SUBJECT, NOW).status, status, name);
  }
  // Upstream keeps the claim's own repo spelling. A bare name never matches
  // World's exact owner/name binding, so the projection stays unknown.
  assert.equal(load('claim-bare-repo').stdout.rows[0].repo, 'rail');
});

test('scoping keeps only the subject row and changes no projection', () => {
  for (const name of Object.keys(CLAIMS)) {
    const report = load(name).stdout;
    const { report: scoped } = scopeClaims(report, SUBJECT);
    assert.deepEqual(claimProjection(scoped, SUBJECT, NOW), claimProjection(report, SUBJECT, NOW), name);
    const text = JSON.stringify(scoped);
    for (const gone of ['C-PUBLIC-4', 'RQ-SIGNAL-2', 'example-agent', 'counts', 'reasons', 'note']) {
      assert.ok(!text.includes(gone), name + ' kept ' + gone);
    }
  }
  const { notes } = scopeClaims(load('claim-bare-repo').stdout, SUBJECT);
  assert.ok(notes.some((n) => n.includes('bare repo name rail')));
});

test('World reads each real node readiness envelope, and redaction keeps the reading', () => {
  for (const [name, [status, capacity]] of Object.entries(NODES)) {
    const envelope = load(name).stdout;
    const direct = capacityProjection(envelope, NOW);
    assert.equal(direct.status, status, name);
    assert.deepEqual(direct.capacity, capacity, name);
    const redacted = redactReadiness(envelope);
    assert.deepEqual(capacityProjection(redacted, NOW), direct, name);
    assert.deepEqual(capacityProjection(redactReadiness(envelope.readiness), NOW), direct, name);
    const text = JSON.stringify(redacted);
    for (const gone of ['example-1', 'example-host', 'linux', 'example-grant', 'Example CLI', 'sample', 'offline', 'synthetic', 'fix']) {
      assert.ok(!text.includes(gone), name + ' kept ' + gone);
    }
    assert.equal(redacted.blockers.length, envelope.readiness.blockers.length);
    assert.equal(redacted.pools.length, envelope.readiness.pools.length);
  }
});

test('a --write readiness envelope is refused by World and by the bridge', () => {
  const written = load('node-written').stdout;
  assert.equal(written.readOnly, false);
  assert.equal(capacityProjection(written, NOW).status, 'unknown');
  assert.throws(() => redactReadiness(written), BridgeError);
});

test('World reads the real replay summary, and scoping keeps the medians', () => {
  const summary = load('replay-known').stdout;
  const expected = {
    jobs: 2,
    medians: { queue_wait: 400, lane_start: 20, first_token: 500, tool_dispatch: 900, verify: 61000, merge: 20000 },
  };
  assert.deepEqual(clockProjection(summary), expected);
  assert.deepEqual(clockProjection(scopeReplay(summary).replay), expected);
  assert.throws(() => scopeReplay({ ...summary, recorded: 2 }), /--record/);
  assert.equal(scopeReplay({ ...summary, known: false }).replay, null);
});
