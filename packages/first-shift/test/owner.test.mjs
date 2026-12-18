import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownerCheck, summarizeObserver } from '../observer.mjs';
import { exerciseOwner, fixture } from './owner-build.mjs';

const now = Date.parse('2026-12-18T03:00:00Z');

test('scoped worker receipts retain no labels, IDs, raw reports, capacity or routing data', () => {
  const value = fixture(now, 1);
  const row = value.claimExecution.rows[0];
  row.worker.lane = 'sensitive-label';
  row.extra = '<script>attack</script>';
  assert.deepEqual(summarizeObserver(value, now), {
    status: 'running', exercise: true, revision: 7, attempt: 1, observedAt: now,
    sampled: now, expiresAt: now + 60001,
  });
  assert.equal(summarizeObserver(fixture(now, 0), now).status, 'claimed');
  assert.equal(summarizeObserver(value, now + 60001).missing, 'Stale');
  assert.equal(summarizeObserver(value, now - 1).missing, 'Unknown');
  row.expiresInSeconds = 2;
  assert.equal(summarizeObserver(value, now).expiresAt, now + 2000);
  assert.equal(summarizeObserver(value, now + 2000).missing, 'Unknown');
});

test('only a single explicitly scoped row can be read and exercise data stays separate', async () => {
  const value = fixture(now, 1);
  value.kind = 'observation';
  const [row] = value.claimExecution.rows;
  for (const repo of ['example/rail', 'private/project']) {
    value.subject.repo = row.repo = repo;
    assert.deepEqual(summarizeObserver(value, now), { missing: 'Unknown' });
  }
  value.subject.repo = row.repo = 'ashlrai/phantom';
  assert.equal(summarizeObserver(value, now).exercise, false);
  value.claimExecution.rows.push(row);
  assert.deepEqual(summarizeObserver(value, now), { missing: 'Unknown' });
  await assert.rejects(ownerCheck('observation.json', '4173@host'), /local World port/);
  await assert.rejects(ownerCheck('../outside.json'), /selected directory/);
});

test('a real loopback World and selected export are checked independently without entering a room', async () => {
  const { fresh, stale, unknown, disconnected, requests } = await exerciseOwner();
  const reading = html => JSON.parse(html.toString().split('const ownerReading = ')[1].split(';')[0]);
  assert.equal(fresh.mirrorStatus, 'running');
  assert.equal(reading(fresh.html).status, fresh.mirrorStatus);
  assert.equal(reading(fresh.html).exercise, true);
  assert.equal(reading(stale.html).missing, 'Stale');
  assert.equal(stale.mirrorStatus, 'unknown');
  assert.equal(reading(unknown.html).missing, 'Unknown');
  assert.equal(unknown.mirrorStatus, 'unknown');
  assert.match(reading(disconnected).missing, /Disconnected/);
  assert.deepEqual(requests, Array(3).fill(['GET', '/arrival.js', false, false]));
  assert.doesNotMatch(fresh.html.toString(), /example\/rail|RQ-RAIL-7|C-PUBLIC-3|#observe=/);
  assert.ok(fresh.html.length < 150 * 1024);
});
