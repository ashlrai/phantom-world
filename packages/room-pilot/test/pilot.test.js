import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs, {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { request } from 'node:https';
import { Readable } from 'node:stream';
import { X509Certificate } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tints } from '../../../public/map.js';
import { allows, init } from '../fixtures.js';
import { start } from '../pilot.js';

test('only the assigned synthetic issuer and subject match a grant', () => {
  const grant = { subject: 'rook', room: 'fixture', seat: 0 };
  const principal = { issuer: 'local-synthetic-v1', subject: 'rook' };
  assert.ok(allows(grant, principal));
  assert.ok(!allows(grant, undefined));
  assert.ok(!allows(undefined, principal));
  assert.ok(!allows(grant, { ...principal, issuer: 'other' }));
  assert.ok(!allows(grant, { ...principal, subject: 'dawn' }));
});

test('the real init CLI issues a certificate with no tools on the caller PATH', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pilot-path-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'private fixture');
  const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'init', dir], {
    cwd: root,
    env: { PATH: root },
    timeout: 15000,
  });
  assert.equal(result.status, 0);
  const cert = new X509Certificate(readFileSync(join(dir, 'loopback.pem')));
  assert.equal(cert.subjectAltName, 'IP Address:127.0.0.1');
  assert.equal(cert.ca, false);
});

test('missing system OpenSSL stops init before any keys, store or marker exist', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pilot-missing-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'pilot');
  const probe = t.mock.method(fs, 'lstatSync', () => undefined);
  try {
    assert.throws(() => init(dir), /No supported system OpenSSL installation/);
  } finally {
    probe.mock.restore();
  }
  assert.deepEqual(readdirSync(dir), []);
});

function fixture(t, extra = false) {
  const root = mkdtempSync(join(tmpdir(), 'pilot-fixture-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'pilot');
  init(dir, extra);
  const read = (file) => readFileSync(join(dir, file), 'utf8').trim();
  const key = (subject) => read(subject + '.key');
  const ca = read('loopback.pem');
  return { dir, read, key, api: client(ca) };
}

const profile = (name) => ({ name, chief: name + 'Chief', suit: 'Pilot', shell: 'Kite', tint: tints[0] });
// Trust only this scratch fixture for these requests. Keep the default
// certificate, validity and IP checks. Do not share a socket across restarts.
function client(ca) {
  return (url, key, path = 'state', body, headers = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        url + '/api/' + path,
        {
          ca,
          agent: false,
          method: body ? 'POST' : 'GET',
          headers: {
            ...(key && { Authorization: 'Bearer ' + key }),
            'Content-Type': 'application/json',
            ...(body && { Origin: url }),
            ...headers,
          },
        },
        (res) => {
          assert.equal(res.socket.authorized, true);
          assert.equal(res.socket.getProtocol(), 'TLSv1.3');
          resolve(new Response(Readable.toWeb(res), { status: res.statusCode }));
        },
      );
      req.on('error', reject);
      req.end(JSON.stringify(body));
    });
}

test('fresh loopback leaves, isolated trust and fail-closed startup', async (t) => {
  const { dir, read, api } = fixture(t);
  const other = fixture(t);
  const leaf = new X509Certificate(read('loopback.pem'));
  assert.equal(leaf.ca, false);
  assert.equal(leaf.subjectAltName, 'IP Address:127.0.0.1');
  assert.deepEqual(leaf.keyUsage, ['1.3.6.1.5.5.7.3.1']);
  assert.ok(leaf.validToDate - leaf.validFromDate <= 2 * 86400000);
  assert.notEqual(leaf.fingerprint256, new X509Certificate(other.read('loopback.pem')).fingerprint256);
  if (process.getuid) assert.equal(statSync(join(dir, 'transport.pem')).mode & 0o077, 0);
  const app = await start(dir);
  try {
    const { rook } = app.urls;
    // No credentials sent on either negative trust check.
    for (const untrusted of [client(undefined), other.api])
      await assert.rejects(untrusted(rook), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
    assert.equal((await api(rook)).status, 401);
    assert.equal((await api(rook, null, 'enter', {}, { Origin: [] })).status, 403);
    assert.equal(
      (await api(rook, null, 'state', undefined, { Host: new URL(app.urls.dawn).host })).status,
      403,
    );
    for (const Origin of ['null', '', app.urls.dawn, [rook, rook]])
      assert.equal((await api(rook, null, 'state', undefined, { Origin })).status, 403);
  } finally {
    await app.stop();
  }
  writeFileSync(join(dir, 'loopback.pem'), other.read('loopback.pem'));
  await assert.rejects(start(dir), /Invalid or expired/);
  unlinkSync(join(dir, 'transport.pem'));
  await assert.rejects(start(dir), { code: 'ENOENT' });
});

test('provisioning is explicit and private, service never reads delivered proofs', async (t) => {
  const { dir, read, key, api } = fixture(t);
  assert.throws(() => init(dir), { code: 'EEXIST' });
  assert.notEqual(key('rook'), key('dawn'));
  const proof = key('rook');
  for (const subject of ['rook', 'dawn']) {
    assert.ok(!read('pilot.json').includes(key(subject)));
    const path = join(dir, subject + '.key');
    if (process.getuid) assert.equal(statSync(path).mode & 0o077, 0);
    unlinkSync(path);
  }
  const app = await start(dir);
  try {
    assert.deepEqual(Object.keys(app.urls), ['rook', 'dawn']);
    assert.ok(!JSON.stringify(app.urls).includes(proof));
    assert.equal((await api(app.urls.rook, proof, 'enter', { profile: profile('Rook') })).status, 200);
    const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
    for (const args of [
      ['start', dir],
      ['init', dir],
      ['start', dir, '--host'],
      ['start', join(dir, 'missing')],
    ]) {
      const child = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 5000 });
      assert.equal(child.status, args.includes('--host') ? 2 : 1);
      assert.equal(child.stdout, '');
      assert.ok(!child.stderr.includes(proof));
    }
  } finally {
    await app.stop();
  }
});

test('two rooms, four individual principals, exact audience and no client-selected membership', async (t) => {
  const { dir, key, api } = fixture(t, true);
  const app = await start(dir);
  const { urls } = app;
  const subjects = Object.keys(urls);
  try {
    assert.equal(new Set(Object.values(urls)).size, 4);
    assert.equal((await api(urls.dawn, key('dawn'), 'enter', { profile: profile('Dawn') })).status, 409);
    for (const subject of subjects) {
      const url = urls[subject];
      assert.match(url, /^https:\/\/127\.0\.0\.1:\d+$/);
      assert.equal((await api(url, null, 'state', undefined, { 'X-Subject': subject })).status, 401);
      assert.equal(
        (await api(url, key(subject), 'enter', { profile: profile(subject), seat: 0 })).status,
        400,
      );
      const result = await api(url, key(subject), 'enter', { profile: profile(subject) });
      assert.equal(result.status, 200);
      for (const other of subjects.filter((s) => s !== subject)) {
        for (const [path, body] of [
          ['state'],
          ['stream'],
          ['enter', { profile: profile(other) }],
          ['command', { type: 'halt' }],
        ]) {
          assert.equal((await api(url, key(other), path, body)).status, 401);
        }
      }
    }
    for (const path of ['create', 'join'])
      assert.equal((await api(urls.rook, key('rook'), path, {})).status, 403);
    assert.equal((await api(urls.rook, key('rook'), 'state', undefined, { Origin: urls.dawn })).status, 403);
    const [x, y, z, w] = await Promise.all(subjects.map(async (s) => (await api(urls[s], key(s))).json()));
    assert.deepEqual([x.seat, y.seat, z.seat, w.seat], [0, 1, 0, 1]);
    assert.equal(x.roomId, y.roomId);
    assert.equal(z.roomId, w.roomId);
    assert.notEqual(x.roomId, z.roomId);
    assert.deepEqual(
      x.players.map((p) => p.name),
      ['rook', 'dawn'],
    );
    assert.deepEqual(
      z.players.map((p) => p.name),
      ['fern', 'ash'],
    );
    assert.equal(x.mirror.authority, 'none');
    assert.equal(x.mirror.status, 'unknown');
    assert.match(x.mirror.reason, /stale/);
    assert.equal(x.mirror.nodes[1].capacity, null);
    assert.equal(z.mirror, null);
    assert.equal(w.mirror, null);
  } finally {
    await app.stop();
  }
});

test('presence never commits progress, closed pair stays closed and the other pair restarts alone', async (t) => {
  const { dir, key, api } = fixture(t, true);
  const app = await start(dir);
  const { rook, fern } = app.urls;
  const request = (path, body) => api(rook, key('rook'), path, body);
  let prior;
  try {
    prior = (await (await api(fern, key('fern'), 'enter', { profile: profile('Fern') })).json()).state;
    await request('enter', { profile: profile('Rook') });
    const stream = await request('stream');
    const state = async () => await (await request('state')).json();
    const before = await state();
    assert.equal(before.players[0].online, true);
    for (const body of [
      { type: 'publish' },
      { type: 'halt', evidence: { status: 'merged' } },
      { type: 'accept', id: 'unknown' },
    ])
      assert.equal((await request('command', body)).status, 400);
    const after = await state();
    assert.equal(after.revision, 0);
    assert.equal(after.game.handoff, null);
    assert.deepEqual(after.evidence, before.evidence);
    assert.equal(after.mirror.status, 'unknown');
    assert.equal((await request('command', { type: 'close' })).status, 200);
    await stream.body.cancel();
    assert.equal((await request('state')).status, 401);
  } finally {
    await app.stop();
  }
  const recovered = await start(dir);
  try {
    assert.deepEqual(Object.keys(recovered.urls), ['fern', 'ash']);
    assert.equal(recovered.urls.fern, fern);
    const snapshot = await (await api(fern, key('fern'))).json();
    assert.equal(snapshot.players[0].online, false);
    assert.equal(snapshot.roomId, prior.roomId);
    assert.equal(snapshot.mirror, null);
    assert.equal(snapshot.revision, 0);
  } finally {
    await recovered.stop();
  }
});

test('mismatched bindings fail closed, a busy port releases partial listeners and the writer', async (t) => {
  const { dir, read } = fixture(t);
  const original = read('pilot.json');
  const fixturePath = join(dir, 'pilot.json');
  const changed = JSON.parse(original);
  const [left, right] = changed.grants;
  [left.digest, right.digest] = [right.digest, left.digest];
  writeFileSync(fixturePath, JSON.stringify(changed));
  await assert.rejects(start(dir), /Seat changed/);
  writeFileSync(fixturePath, original);
  const app = await start(dir);
  await app.stop();
  const block = createServer();
  block.listen(Number(new URL(app.urls.dawn).port), '127.0.0.1');
  await once(block, 'listening');
  try {
    await assert.rejects(start(dir), { code: 'EADDRINUSE' });
  } finally {
    await new Promise((resolve) => block.close(resolve));
  }
  const retry = await start(dir);
  try {
    assert.deepEqual(retry.urls, app.urls);
  } finally {
    await retry.stop();
  }
});
