import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { observer, readBounded } from '../../../server/observer.js';
import { viewOfMirror } from '../../../public/projection.js';
import { BridgeError, VERBS } from '../bridge.mjs';
import { exportOnce, main, parseArgs, runVerb, writeAtomically } from '../cli.mjs';

const load = (name) => JSON.parse(readFileSync(new URL('../conformance/' + name + '.json', import.meta.url), 'utf8')).stdout;
const NOW = Date.parse('2026-12-18T03:00:00.000Z');
const HEAD = 'a1b2c3d4'.repeat(5);
const CLI = fileURLToPath(new URL('../cli.mjs', import.meta.url));

async function scratch(t) {
  const dir = await mkdtemp(join(tmpdir(), 'observer-bridge-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const subjectArgs = ['--claim-id', 'C-PUBLIC-3', '--job', 'RQ-RAIL-7', '--repo', 'example/rail', '--attempt', '1', '--head', HEAD];

// A stand-in for `phm` that answers only the three fixed read-only verbs.
function fakePhm(calls, answers = {}) {
  return async (command, args) => {
    calls.push([command, ...args]);
    const key = args.join(' ');
    if (key === VERBS.claims.join(' ')) return answers.claims ?? load('claim-running');
    if (key === VERBS.node.join(' ')) return answers.node ?? load('node-ready');
    if (key === VERBS.replay.join(' ')) return answers.replay ?? load('replay-known');
    throw Error('unexpected verb ' + key);
  };
}

test('arguments are explicit, absolute and exclusive', () => {
  const out = '/tmp/obs.json';
  const ok = parseArgs(['--out', out, ...subjectArgs, '--phm', 'phm', '--this-node', '1', '--with-replay']);
  assert.deepEqual(ok.phm, { command: 'phm', node: 1, replay: true });
  assert.equal(ok.subject.attempt, 1);
  assert.equal(ok.every, null);
  for (const bad of [
    ['--out', out, ...subjectArgs],
    ['--out', out, ...subjectArgs, '--claims', '/a.json', '--phm', 'phm'],
    ['--out', 'relative.json', ...subjectArgs, '--claims', '/a.json'],
    ['--out', out, ...subjectArgs, '--claims', 'a.json'],
    ['--out', out, ...subjectArgs, '--claims', '/a.json', '--this-node', '1'],
    ['--out', out, ...subjectArgs, '--phm', 'phm', '--node1', '/n.json'],
    ['--out', out, ...subjectArgs, '--phm', 'phm', '--this-node', '3'],
    ['--out', out, ...subjectArgs, '--phm', 'phm', '--every', '1'],
    ['--out', out, ...subjectArgs, '--phm', 'phm', '--every', '61'],
    ['--out', out, ...subjectArgs, '--phm', 'phm', '--record'],
    ['--out', out, '--out', out, ...subjectArgs, '--phm', 'phm'],
  ]) {
    assert.throws(() => parseArgs(bad), BridgeError, bad.join(' '));
  }
});

test('live mode runs only the three read-only verbs and World reads the result', async (t) => {
  const dir = await scratch(t);
  const out = join(dir, 'observation.json');
  const calls = [];
  const options = parseArgs(['--out', out, ...subjectArgs, '--phm', '/opt/phm', '--this-node', '2', '--with-replay']);
  const built = await exportOnce(options, { exec: fakePhm(calls), now: () => NOW + 1000 });
  assert.deepEqual(calls.sort(), [
    ['/opt/phm', 'fleet', 'claim-execution', '--json'],
    ['/opt/phm', 'fleet', 'replay', '--json'],
    ['/opt/phm', 'node', 'readiness', '--json'],
  ]);
  const bytes = await readBounded(out);
  assert.deepEqual(bytes, built.bytes);
  for (const gone of ['example-host', 'C-PUBLIC-4', 'example-agent', 'note', 'synthetic']) {
    assert.ok(!bytes.toString().includes(gone), 'export kept ' + gone);
  }
  if (process.platform !== 'win32') assert.equal((await stat(out)).mode & 0o777, 0o600);
  assert.deepEqual(await readdir(dir), ['observation.json']);

  // World's own file observer and browser projection, at the same clock.
  const feed = observer({ read: () => readBounded(out), now: () => NOW + 2000 });
  await feed.refresh();
  const mirror = feed.snapshot();
  assert.equal(mirror.source, 'unsigned-export');
  assert.equal(mirror.status, 'running');
  assert.equal(mirror.head, HEAD);
  assert.deepEqual(mirror.nodes, [{ slot: 2, status: 'ready', capacity: { lanes: 4, busy: 2, free: 2 }, validUntil: Date.parse('2026-12-18T03:00:58.001Z') }]);
  assert.equal(mirror.clocks.medians.verify, 61000);
  assert.equal(viewOfMirror(mirror, NOW + 2000).status, 'running');
  assert.equal(viewOfMirror(mirror, NOW + 61_001).status, 'unknown');
});

test('a second write replaces the file with a higher revision World accepts', async (t) => {
  const dir = await scratch(t);
  const out = join(dir, 'observation.json');
  const options = parseArgs(['--out', out, ...subjectArgs, '--phm', 'phm']);
  let clock = NOW + 1000;
  const feed = observer({ read: () => readBounded(out), now: () => clock });
  const first = await exportOnce(options, { exec: fakePhm([]), now: () => clock });
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'running');

  clock += 200; // same second, new bytes
  const second = await exportOnce(options, {
    exec: fakePhm([], { claims: load('claim-no-worker') }),
    now: () => clock,
  });
  assert.equal(second.value.revision, first.value.revision + 1);
  await feed.refresh();
  assert.equal(feed.snapshot().status, 'claimed');
  assert.equal(feed.snapshot().revision, second.value.revision);
  assert.deepEqual(await readdir(dir), ['observation.json']);
});

test('a failed Phantom read writes nothing and keeps the earlier file intact', async (t) => {
  const dir = await scratch(t);
  const out = join(dir, 'observation.json');
  await writeFile(out, 'earlier');
  const options = parseArgs(['--out', out, ...subjectArgs, '--phm', 'phm']);
  const failing = async () => new BridgeError('`phm fleet claim-execution --json` printed no JSON.');
  await assert.rejects(exportOnce(options, { exec: failing, now: () => NOW }), /printed no JSON/);
  await assert.rejects(
    exportOnce(options, { exec: fakePhm([], { claims: { schema: 'nope' } }), now: () => NOW }),
    /fleet.claim-execution.v1/,
  );
  assert.equal(await readFile(out, 'utf8'), 'earlier');
  assert.deepEqual(await readdir(dir), ['observation.json']);
});

test('atomic writes need an existing directory and leave no temporary file', async (t) => {
  const dir = await scratch(t);
  await assert.rejects(writeAtomically(join(dir, 'missing', 'o.json'), Buffer.from('x')));
  await writeAtomically(join(dir, 'o.json'), Buffer.from('one'));
  await writeAtomically(join(dir, 'o.json'), Buffer.from('two'));
  assert.equal(await readFile(join(dir, 'o.json'), 'utf8'), 'two');
  assert.deepEqual(await readdir(dir), ['o.json']);
});

test('runVerb parses stdout without a shell and reports a missing command', async () => {
  const script = 'process.stdout.write(JSON.stringify({ ok: process.argv.slice(1) })); process.exit(1)';
  assert.deepEqual(await runVerb(process.execPath, ['-e', script, 'a b;c']), { ok: ['a b;c'] });
  const missing = await runVerb(join(tmpdir(), 'no-such-phantom-cli'), ['fleet']);
  assert.ok(missing instanceof BridgeError);
  assert.match(missing.message, /no JSON/);
});

test('watch mode writes on each tick and stops when asked', async (t) => {
  const dir = await scratch(t);
  const out = join(dir, 'observation.json');
  const controller = new AbortController();
  const lines = [];
  const code = await main(['--out', out, ...subjectArgs, '--phm', 'phm', '--every', '2'], {
    exec: fakePhm([]),
    now: () => NOW + 1000,
    log: (line) => {
      lines.push(line);
      controller.abort();
    },
    warn: () => {},
    signal: controller.signal,
  });
  assert.equal(code, 0);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Wrote revision \d+ to observation\.json · World will show: running/);
});

test('the command line writes captured files and prints usage on errors', async (t) => {
  const dir = await scratch(t);
  const claims = join(dir, 'claims.json');
  const node = join(dir, 'node.json');
  await writeFile(claims, JSON.stringify(load('claim-running')));
  await writeFile(node, JSON.stringify(load('node-ready')));
  const out = join(dir, 'observation.json');
  const run = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

  const help = run(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--claim-id ID --job RQ-/);

  const usage = run(['--out', out]);
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /Missing --claim-id/);

  // The captures are from a fixed past clock, so World would show them as stale.
  const written = run(['--out', out, ...subjectArgs, '--claims', claims, '--node1', node]);
  assert.equal(written.status, 0, written.stderr);
  assert.match(written.stdout, /World will show: unknown · Claim report stale/);
  assert.match(written.stderr, /more than 60 seconds old/);
  assert.equal(JSON.parse(await readFile(out, 'utf8')).subject.head, HEAD);

  const refused = run(['--out', out, ...subjectArgs, '--claims', node]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /not a fleet\.claim-execution\.v1 report/);
});
