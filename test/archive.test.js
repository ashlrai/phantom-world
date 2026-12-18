import { FRESH } from '../server/time.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { tape, archiveFrames, projectArchive, archiveTimes } from '../server/archive.js';

test('Recorded checkpoints are deterministic and never claim actual fleet authority', () => {
  const frames = archiveFrames();
  assert.deepEqual(archiveFrames(structuredClone(tape)), frames);
  assert.deepEqual(
    frames.map((f) => f.status),
    ['queued', 'running', 'unknown', 'checked', 'merged'],
  );
  assert.ok(frames.every((f) => f.authority === 'none' && f.phantomClaim === 'unknown'));
  assert.ok(frames.slice(0, 4).every((f) => !f.commit && f.publication === 'unknown'));
});

test('Signal is unknown after the bound, never idle', () => {
  const start = archiveTimes(tape)[1];
  assert.equal(projectArchive(tape, start + FRESH).execution, 'running');
  assert.equal(projectArchive(tape, start + FRESH + 1).execution, 'unknown');
});

test('Publication needs successful matching check and historical merge', () => {
  const at = archiveTimes(tape).at(-1);
  for (const [name, patch] of [
    ['check', { conclusion: 'failure' }],
    ['check', { run_attempt: 0 }],
    ['publication', { commit: tape.head }],
    ['publication', { commit: '0'.repeat(40) }],
    ['publication', { merged_at: '2026-12-17 22:56:30' }],
    ['check', { head_sha: '0'.repeat(40) }],
    ['check', { completed_at: tape.opened }],
    ['publication', { head: 'f'.repeat(40) }],
    ['publication', { pr: 99 }],
    ['publication', { merged: false }],
    ['publication', { commit: '' }],
    ['publication', { merged_at: new Date(at + 1).toISOString() }],
    ['publication', { merged_at: tape.opened }],
  ]) {
    const changed = structuredClone(tape);
    Object.assign(changed[name], patch);
    assert.equal(projectArchive(changed, at).publication, 'unknown');
  }
});
