import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { job, exerciseClock } from '../../public-phantom-feed/fixture.mjs';

const here = file => new URL(file, import.meta.url);
const source = readFileSync(here('../check.js'), 'utf8');
const fixture = { ...job, runner_name: 'NEVER_FORWARD', steps: [{ name: 'NEVER_FORWARD' }] };

// Run the real one-shot builder with a synthetic response and a frozen clock.
function build(raw, status = 200) {
  const code = `
    import assert from 'node:assert/strict';
    Date.now = () => ${exerciseClock};
    let calls = 0;
    globalThis.fetch = async (url, options) => {
      calls++;
      assert.equal(url, 'https://api.github.com/repos/ashlrai/phantom/actions/jobs/154739757937');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'manual');
      return new Response(${JSON.stringify(JSON.stringify(raw))}, {
        status: ${status}, headers: {'content-type':'application/json', date:new Date(Date.now()).toUTCString()}
      });
    };
    await import(process.argv[1]);
    assert.equal(calls, 1);
  `;
  const html = execFileSync(process.execPath, ['--input-type=module', '-e', code,
    here('../build.mjs').href, '--stdout', '--public-check'], { encoding: 'utf8' });
  assert.doesNotMatch(html, /NEVER_FORWARD/);
  return JSON.parse(html.split('const publicCheck = ')[1].split(';')[0]);
}

function mount(snapshot) {
  const status = {}, clear = { hidden: true };
  const events = {};
  const on = (name, fn) => { events[name] = fn; };
  let now = exerciseClock;
  const attach = runInNewContext(source + '\nattachCheck', {
    window: { addEventListener: on }, document: { addEventListener: on },
    Date: class extends Date { static now() { return now; } },
    performance: { now: () => 0 }, clearTimeout() {},
    setTimeout(fn) { events.timer = fn; },
  });
  const open = attach(snapshot, status, clear);
  return { status, clear, events, open, advance(ms) { now += ms; } };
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
  assert.match(view.status.textContent, /Historical job result · success/);
  view.advance(1);
  view.events.timer();
  assert.match(view.status.textContent, /^Stale · Current check unknown$/);
  assert.ok(view.clear.hidden);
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
