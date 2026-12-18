import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { job, exerciseClock } from '../../public-phantom-feed/fixture.mjs';
import { fixture, buildFixture } from './public-build.mjs';

const source = readFileSync(new URL('../check.js', import.meta.url), 'utf8');
function build(raw, status) {
  const html = buildFixture(raw, status);
  return JSON.parse(html.split('const publicCheck = ')[1].split(';')[0]);
}

function mount(snapshot) {
  const status = {}, label = {}, clear = { hidden: true };
  const events = {};
  const on = (name, fn) => { events[name] = fn; };
  let now = exerciseClock;
  const attach = runInNewContext(source + '\nattachCheck', {
    window: { addEventListener: on }, document: { addEventListener: on },
    Date: class extends Date { static now() { return now; } },
    performance: { now: () => 0 }, clearTimeout() {},
    setTimeout(fn) { events.timer = fn; },
  });
  const open = attach(snapshot, status, clear, label);
  return { status, label, clear, events, open, advance(ms) { now += ms; } };
}

const sample = build(fixture);

test('the public reader forwards four bounded facts and withholds other jobs and failed reads', () => {
  assert.deepEqual(sample, {
    state: 'success', observedAt: exerciseClock, expiresAt: exerciseClock + 60000,
    completedAt: Date.parse(job.completed_at),
  });
  for (const input of [{ ...fixture, id: 1 }, { ...fixture, run_attempt: 2 }, { ...fixture, head_sha: '' }]) {
    assert.deepEqual(build(input), { missing: 'Offline or unavailable' });
  }
  assert.deepEqual(build({}, 403), { missing: 'Offline or unavailable' });
});

test('expiry, clock rollback and revocation are terminal for a view', () => {
  const view = mount(sample);
  view.advance(59999);
  view.open();
  assert.equal(view.label.textContent, 'Recorded job');
  assert.match(view.status.textContent, /Completed 2026-12-17T22:53:05.000Z · success/);
  view.advance(1);
  view.events.timer();
  assert.match(view.status.textContent, /^Stale · Current check unknown$/);
  assert.ok(view.clear.hidden);
  assert.equal(view.label.textContent, 'Stale');
  view.advance(-1000);
  view.open();
  assert.match(view.status.textContent, /^Stale/);
  const rollback = mount(sample);
  rollback.advance(-1);
  rollback.events.pageshow();
  assert.match(rollback.status.textContent, /^Clock invalid/);
  const removed = mount(sample);
  removed.clear.onclick();
  removed.events.visibilitychange();
  removed.open();
  assert.equal(removed.status.textContent, 'Revoked for this view · Current check unknown');
  const lost = mount(sample);
  lost.events.pagehide();
  lost.events.pageshow();
  assert.match(lost.status.textContent, /^Disconnected/);
});

test('only a fresh in-progress reading can describe activity at read time', () => {
  const running = { ...fixture, status: 'in_progress', completed_at: null, conclusion: null };
  const view = mount(build(running));
  assert.equal(view.label.textContent, 'Job live at read');
  view.advance(60000);
  view.events.timer();
  assert.equal(view.label.textContent, 'Stale');
  assert.doesNotMatch(view.status.textContent, /progress/);
  const pending = build({ ...running, status: 'queued', started_at: null });
  assert.equal(mount(pending).label.textContent, 'Job pending at read');
  assert.equal(mount(build({}, 403)).label.textContent, 'Offline or unavailable');
  // A stale job conclusion is a historical event, distinct from an expired read.
  assert.equal(mount(build({ ...fixture, conclusion: 'stale' })).label.textContent, 'Recorded job');
});
