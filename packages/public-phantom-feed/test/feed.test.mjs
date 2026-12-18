import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { job, exercise, exerciseClock as t } from '../fixture.mjs';
import { select, subject, project } from '../contract.mjs';
import { preview } from '../preview.mjs';
import { refresh } from '../refresh.mjs';

const result = (patch = {}, now = t, server = t) => select({ ...job, ...patch }, now, server, 'exercise');
const state = patch => project(result(patch), t).state;

test('subject matches the pinned tape independently of the public endpoint', () => {
  const text = readFileSync(new URL('../../../fixtures/phantom-14518.json', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(createHash('sha256').update(text).digest('hex'), '7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919');
  const tape = JSON.parse(text);
  assert.equal(subject.repo, tape.repo);
  assert.equal(subject.run, tape.run);
  assert.equal(subject.head, tape.head);
  assert.notEqual(subject.head, tape.publication.commit);
  for (const [key, value] of Object.entries(tape.check)) assert.equal(job[key], value);
  assert.equal(project(exercise(), t).state, 'success');
  assert.equal(exercise().authority, 'none');
});

for (const [key, value] of Object.entries({
  id: job.id + 1, run_id: job.run_id + 1, run_attempt: 2, head_sha: job.head_sha.slice(0, 39) + 'a',
  html_url: job.html_url + '/', run_url: job.run_url + '0', url: job.url + '0', check_run_url: job.check_run_url + '0',
})) {
  test('independent exact match for ' + key, () => {
    for (const alternative of [value, null, undefined]) {
      const receipt = result({ [key]: alternative });
      assert.equal(project(receipt, t).state, 'unknown');
      assert.equal(receipt.conclusion, null);
    }
  });
}

for (const conclusion of ['failure', 'skipped', 'cancelled', 'timed_out', 'neutral', 'action_required']) {
  test('completed job preserves ' + conclusion, () => {
    assert.equal(state({ conclusion }), conclusion);
    assert.equal(state({ status: 'queued', conclusion }), 'unknown');
  });
}

test('no conclusion by inference from status, name, steps or a false clock', () => {
  for (const patch of [
    { conclusion: null, name: 'success', steps: [{ conclusion: 'success' }] },
    { conclusion: 'other' }, { status: 'success' }, { status: 'in_progress' },
    { started_at: null }, { completed_at: null }, { created_at: job.completed_at },
    { completed_at: '2026-12-18T00:00:00Z' }, { created_at: undefined },
  ]) assert.equal(state(patch), 'unknown');
  assert.equal(state({ status: 'in_progress', conclusion: null, completed_at: null }), 'in_progress');
  assert.equal(state({ status: 'queued', started_at: null, conclusion: null, completed_at: null }), 'queued');
  assert.equal(state({ conclusion: 'skipped', started_at: null }), 'skipped');
});

test('source and read freshness are independent of historical job age', () => {
  const row = result({}, t + 3_600_000, t + 3_590_000);
  assert.equal(project(row, t + 3_649_999).state, 'success');
  assert.equal(project(row, t + 3_650_000).reason, 'stale');
  assert.equal(project(row, t).state, 'unknown');
  assert.equal(result({}, t + 60_000, t).reason, 'stale');
  assert.equal(result({}, t, t + 6000).reason, 'invalid-clock');
  assert.equal(result({}, t, NaN).reason, 'invalid-clock');
  assert.equal(project({ ...row, subject: { ...subject, attempt: 2 } }, t + 3_600_000).state, 'unknown');
});

function mock(context, status, payload, headers = {}) {
  const calls = context.mock.method(globalThis, 'fetch', async () => new Response(payload, {
    status, headers: { 'Content-Type': 'application/json', date: new Date().toUTCString(), ...headers },
  }));
  return () => {
    assert.equal(calls.mock.callCount(), 1);
    const [url, options] = calls.mock.calls[0].arguments;
    assert.equal(url, 'https://api.github.com/repos/ashlrai/phantom/actions/jobs/154739757937');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.credentials, 'omit');
    assert.deepEqual(Object.keys(options.headers).sort(), ['Accept', 'User-Agent', 'X-GitHub-Api-Version']);
  };
}

for (const [status, reason, headers] of [
  [403, 'rate-limited', { 'x-ratelimit-remaining': '0' }], [403, 'rate-limited', { 'retry-after': '60' }],
  [403, 'forbidden'], [429, 'rate-limited'], [404, 'missing'], [502, 'unavailable'],
  [302, 'redirect', { location: 'https://example.invalid' }], [200, 'stale', { age: '60' }],
  [200, 'invalid', { 'content-type': 'text/html' }], [200, 'invalid'],
]) {
  test('single public GET stub · ' + status + ' ' + reason, async context => {
    const check = mock(context, status, 'discard-me', headers);
    const receipt = await refresh();
    check();
    assert.equal(receipt.reason, reason);
    assert.equal(project(receipt, Date.now()).state, 'unknown');
    assert.ok(!preview(receipt).includes('discard-me'));
  });
}

test('one bounded input, no upstream text or nested metadata in output', async context => {
  const data = { ...job, steps: [{ name: 'discard-me' }], runner_name: 'discard-me', name: 'discard-me' };
  context.mock.method(Date, 'now', () => t);
  const check = mock(context, 200, JSON.stringify(data), { date: new Date(t).toUTCString() });
  const row = await refresh();
  check();
  assert.deepEqual(row, { ...exercise(), origin: 'github-public' });
  assert.ok(!preview(row).includes('discard-me'));
});

test('response too large', async context => {
  const check = mock(context, 200, ' '.repeat(262144) + JSON.stringify(job));
  assert.equal((await refresh()).reason, 'invalid');
  check();
});

test('transport failure is unknown and never retried', async context => {
  const calls = context.mock.method(globalThis, 'fetch', async () => { throw Error('discard-me'); });
  assert.equal((await refresh()).reason, 'unavailable');
  assert.equal(calls.mock.callCount(), 1);
});

test('CLI refuses unrecognized or additional selectors without fetching', () => {
  const path = fileURLToPath(new URL('../cli.mjs', import.meta.url));
  for (const args of [[], ['--refresh', 'anything'], ['--repo'], ['--url'], ['--exercise', '--refresh']]) {
    const result = spawnSync(process.execPath, ['--import', 'data:text/javascript,globalThis.fetch%3D()%3D%3Eprocess.exit(88)', path, ...args]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout.length, 0);
  }
});

test('spectator keeps exercise and control envelopes out of the public CI panel', async () => {
  const { spectator } = await import('../spectator.mjs');
  for (const other of [null, exercise(), { ...exercise(), origin: 'github-public', schema: 'phantom-world.signed.v1' },
    { ...exercise(), origin: 'github-public', authority: 'claim' }]) {
    assert.equal(spectator(other, t).state, 'unknown');
  }
  const row = { ...exercise(), origin: 'github-public', extra: 'discard-me' };
  const panel = spectator(row, t);
  assert.ok(Object.isFrozen(panel));
  assert.equal(panel.authority, 'none');
  assert.equal(panel.state, 'success');
  assert.equal(panel.label, 'Public CI observation');
  assert.equal(spectator(row, panel.expiresAt).state, 'unknown');
  assert.ok(!JSON.stringify(panel).includes('discard-me'));
});
