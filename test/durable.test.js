import assert from 'node:assert/strict';
import test from 'node:test';
import { once, EventEmitter } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { Rooms } from '../server/room.js';
import { makeServer } from '../server/http.js';
import { observer } from '../server/observer.js';
import { loadStore, requirement } from '../server/store-runtime.js';
import { token, verifier } from '../server/membership.js';
import { stations, tints } from '../public/map.js';
import { example } from '../fixtures/observation.js';

// Exercise the same import path as npm start. On supported Node 22 builds
// a missing module is an error, never a green run that skipped persistence.
const adapter = await loadStore();
const [major, minor] = process.versions.node.split('.').map(Number);
if (major === 22 && minor >= 13) assert.ok(adapter, requirement);
const { openStore } = adapter ?? {};
const optional = { skip: adapter ? false : requirement };
const host = { name: 'Mira', chief: 'Flux', suit: 'Pilot', shell: 'Kite', tint: tints[0] };
const peer = { ...host, name: 'Rin', chief: 'Quill', tint: tints[3] };

function prepare(t) {
  const dir = mkdtempSync(join(tmpdir(), 'world-pair-'));
  const store = openStore(dir, { provision: true });
  const first = store.provision();
  const second = store.provision();
  store.close();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, first, second };
}

test(
  'Only provisioning may recover a private, empty first bootstrap under the writer lock',
  optional,
  async (t) => {
    const { DatabaseSync } = await import('node:sqlite');
    const dir = mkdtempSync(join(tmpdir(), 'world-bootstrap-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const path = join(dir, 'switchyard.sqlite');
    writeFileSync(path, '', { mode: 0o600 });
    assert.throws(() => openStore(dir), /Unknown room schema/);
    const holder = new DatabaseSync(path);
    try {
      holder.exec('BEGIN EXCLUSIVE');
      assert.throws(() => openStore(dir, { provision: true }), { code: 'ERR_SQLITE_ERROR' });
    } finally {
      holder.close();
    }
    assert.equal(readFileSync(path).length, 0);
    const store = openStore(dir, { provision: true });
    try {
      assert.equal(store.load().length, 0);
      store.provision();
      assert.equal(store.load().length, 1);
    } finally {
      store.close();
    }

    // Even an object-free SQLite database with a real header is not a blank file.
    const foreign = mkdtempSync(join(tmpdir(), 'world-unrelated-'));
    t.after(() => rmSync(foreign, { recursive: true, force: true }));
    const file = join(foreign, 'switchyard.sqlite');
    writeFileSync(file, '', { mode: 0o600 });
    const db = new DatabaseSync(file);
    try {
      db.exec('VACUUM');
    } finally {
      db.close();
    }
    const original = readFileSync(file);
    assert.ok(original.length > 0);
    assert.throws(() => openStore(foreign, { provision: true }), /Unknown room schema/);
    assert.deepEqual(readFileSync(file), original);
    writeFileSync(file, 'unrecognized storage');
    assert.throws(() => openStore(foreign, { provision: true }));
    assert.equal(readFileSync(file, 'utf8'), 'unrecognized storage');
  },
);

test(
  'Failed CLI output and incomplete delivery roll back both member verifiers and the pair',
  optional,
  (t) => {
    const { dir, first, second } = prepare(t);
    const cli = fileURLToPath(new URL('../scripts/provision-room.js', import.meta.url));
    const sink = join(dir, 'read-only-output');
    writeFileSync(sink, '');
    const fd = openSync(sink, 'r');
    try {
      const failed = spawnSync(process.execPath, [cli, dir], {
        stdio: ['ignore', fd, 'pipe'],
        encoding: 'utf8',
        timeout: 8000,
      });
      assert.equal(failed.status, 1);
      assert.ok(failed.stderr.includes('Could not deliver both member keys.'));
      assert.ok(!/Host key|Peer key|[A-Za-z0-9_-]{43}/.test(failed.stderr));
    } finally {
      closeSync(fd);
    }
    const store = openStore(dir, { provision: true });
    try {
      assert.throws(() => store.provision(() => false), /Incomplete key delivery/);
      assert.deepEqual(
        store
          .load()
          .map((r) => r.id)
          .sort(),
        [first.id, second.id].sort(),
      );
    } finally {
      store.close();
    }
    const retry = spawnSync(process.execPath, [cli, dir], { encoding: 'utf8', timeout: 8000 });
    assert.equal(retry.status, 0);
    const issued = Array.from(retry.stdout.matchAll(/(?:Host|Peer) key +([A-Za-z0-9_-]{43})/g), (m) => m[1]);
    assert.equal(new Set(issued).size, 2);
    const reopened = openStore(dir);
    try {
      const records = reopened.load();
      assert.equal(records.length, 3);
      const created = records.find((r) => r.id !== first.id && r.id !== second.id);
      assert.ok(created.members.every((m) => m.digest === verifier(issued[m.seat])));
    } finally {
      reopened.close();
    }
  },
);

class Channel extends EventEmitter {
  write(line) {
    this.latest = JSON.parse(line);
  }
  end() {
    this.emit('close');
  }
}

test(
  'Provisioning is exclusive and enrollment is limited to two preassigned members per room',
  optional,
  (t) => {
    const { dir, first, second } = prepare(t);
    const store = openStore(dir);
    const rooms = new Rooms({ store });
    try {
      assert.throws(() => openStore(dir));
      assert.throws(() => store.provision());
      assert.notEqual(first.keys[0], first.keys[1]);
      assert.notEqual(first.id, second.id);
      assert.throws(() => rooms.create({ profile: host, mode: 'duo' }), { status: 403 });
      assert.throws(() => rooms.join({ profile: peer, key: first.id }), { status: 403 });
      assert.throws(() => rooms.enter(token(), { profile: host }), { status: 401 });
      assert.throws(() => rooms.enter(first.keys[1], { profile: peer }), { status: 409 });
      assert.throws(() => rooms.enter(first.keys[0], { profile: host, seat: 1 }), { status: 400 });
      const a = rooms.enter(first.keys[0], { profile: host });
      const retry = rooms.enter(first.keys[0], { profile: peer });
      assert.equal(retry.seat, 0);
      assert.deepEqual(retry.state.players, a.state.players);
      assert.equal(retry.state.players.length, 1);
      const owner = rooms.auth(first.keys[0]);
      rooms.connect(owner, new Channel());
      Object.assign(owner.actor, { x: stations[0].x, z: stations[0].z });
      assert.throws(() => rooms.command(owner, { type: 'choose', revision: 0, choice: 0 }), { status: 409 });
      assert.throws(() => rooms.enter(first.keys[1], { profile: host }), { status: 409 });
      const b = rooms.enter(first.keys[1], { profile: peer });
      assert.equal(b.seat, 1);
      assert.equal(b.state.key, null);
      assert.throws(() => rooms.command(owner, { type: 'reopen' }), { status: 403 });
      const other = rooms.enter(second.keys[0], { profile: peer });
      assert.equal(other.state.players.length, 1);
      for (const key of [...first.keys, ...second.keys]) {
        assert.ok(!JSON.stringify(b).includes(key));
        assert.ok(!JSON.stringify(b).includes(verifier(key)));
        assert.ok(!readFileSync(join(dir, 'switchyard.sqlite')).includes(key));
      }
    } finally {
      rooms.shutdown();
    }
  },
);

test(
  'Failed writes and stale versions do not broadcast a speculative handoff or duplicate a score',
  optional,
  (t) => {
    const { dir, first } = prepare(t);
    const store = openStore(dir);
    const rooms = new Rooms({ store });
    try {
      const [a, b] = first.keys.map((key, seat) => {
        rooms.enter(key, { profile: seat ? peer : host });
        const member = rooms.auth(key);
        rooms.connect(member, new Channel());
        Object.assign(member.actor, { x: stations[seat].x, z: stations[seat].z });
        return member;
      });
      const stream = [...b.streams][0];
      const attempt = { type: 'choose', revision: 0, choice: 0 };
      const commit = store.commit;
      const seq = stream.latest.seq;
      store.commit = () => {
        throw Error('Simulated write failure');
      };
      assert.throws(() => rooms.command(a, attempt), /write failure/);
      assert.equal(stream.latest.seq, seq);
      assert.equal(a.room.step, 0);
      store.commit = commit;
      rooms.command(a, attempt);
      const pending = store.load().find((r) => r.id === first.id);
      const h = stream.latest.game.handoff;
      assert.equal(h.acceptedAt, null);
      assert.throws(() => rooms.command(b, { type: 'choose', revision: 1, choice: 1 }), { status: 409 });
      assert.throws(() => rooms.command(a, { type: 'accept', id: h.id }), { status: 403 });
      assert.throws(() => rooms.command(b, { type: 'accept', id: h.id, verified: true }), { status: 400 });
      const accept = { type: 'accept', id: h.id };
      const receipt = rooms.command(b, accept);
      assert.deepEqual(rooms.command(b, accept), receipt);
      assert.equal(stream.latest.game.score, 100);
      assert.equal(stream.latest.events.filter((e) => e.type === 'accept').length, 1);
      assert.equal(stream.latest.revision, 2);
      const saved = store.load().find((r) => r.id === first.id);
      assert.throws(() => commit(first.id, 0, pending.shift), /Outdated/);
      // A second insert of the same receipt rolls back the accompanying update.
      assert.throws(
        () => commit(first.id, saved.version, { ...saved.shift, revision: saved.version + 1 }, receipt),
        /UNIQUE/,
      );
      assert.deepEqual(
        store.load().find((r) => r.id === first.id),
        saved,
      );
      rooms.command(b, { type: 'choose', revision: 2, choice: 1 });
      assert.deepEqual(rooms.command(b, accept), receipt);
      assert.equal(stream.latest.revision, 3);
      assert.notEqual(stream.latest.game.handoff.id, h.id);
      assert.equal(stream.latest.evidence.frames.at(-1).status, 'unknown');
    } finally {
      rooms.shutdown();
    }
  },
);

async function stopChild(child, signal = 'SIGTERM') {
  assert.equal(child.exitCode, null, 'Server exited before stop was requested.');
  assert.equal(child.signalCode, null, 'Server was killed before stop was requested.');
  const done = once(child, 'close');
  assert.ok(child.kill(signal), 'Server did not receive the requested stop.');
  const [code, killed] = await done;
  if (process.platform === 'win32') {
    // Windows may terminate the process directly instead of delivering a signal.
    assert.ok(killed === signal || (killed === null && code === 1));
  } else if (signal === 'SIGKILL') {
    assert.equal(killed, 'SIGKILL');
    assert.equal(code, null);
  } else {
    assert.equal(code, 0);
    assert.equal(killed, null);
  }
}

test('Restart checks reject an already-exited child even on a zero exit code', async () => {
  for (const status of [0, 7]) {
    const child = spawn(process.execPath, ['-e', 'process.exit(' + status + ')'], { stdio: 'ignore' });
    await once(child, 'close');
    await assert.rejects(stopChild(child), /Server exited before stop/);
  }
});

// Exercise the actual command-line entry point in a child process. No public
// listener, browser session, external identity service or external database.
async function launch(dir, room, path) {
  const child = spawn(
    process.execPath,
    [
      fileURLToPath(new URL('../server/main.js', import.meta.url)),
      '--room-dir',
      dir,
      '--observe-room',
      room,
      '--observe',
      path,
    ],
    { env: { ...process.env, PORT: '0', PHANTOM_WORLD_OBSERVER_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  child.stderr.on('data', (s) => {
    output += s;
  });
  const url = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      reject(Error('Room startup timed out.'));
    }, 8000);
    child.on('error', reject);
    child.once('exit', () => {
      clearTimeout(timeout);
      reject(Error('Server stopped. ' + output));
    });
    child.stdout.on('data', (s) => {
      output += s;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[0]);
      }
    });
  });
  let stopping;
  return {
    url,
    get output() {
      return output;
    },
    stop(signal) {
      return (stopping ??= stopChild(child, signal));
    },
  };
}

function player(key, service) {
  let controller;
  async function api(route, body, status = 200) {
    const res = await fetch(service.url + '/api/' + route, {
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json();
    assert.equal(res.status, status, route + ' ' + (data.error || 'unexpected status'));
    return data;
  }
  return {
    enter: (profile, status) => api('enter', { profile }, status),
    state: (status) => api('state', undefined, status),
    send: (body, status) => api('command', body, status),
    disconnect: () => controller.abort(),
    async connect() {
      controller = new AbortController();
      const stream = await fetch(service.url + '/api/stream', {
        headers: { Authorization: 'Bearer ' + key },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      });
      assert.equal(stream.status, 200);
      stream.body.pipeTo(new WritableStream()).catch(() => {}); // expected at restart
    },
    async wait(predicate) {
      const end = Date.now() + 6000;
      while (Date.now() < end) {
        const snapshot = await api('state');
        if (predicate(snapshot)) return snapshot;
        await delay(25);
      }
      assert.fail('Room state timeout.');
    },
  };
}

test(
  'Two HTTP clients recover pending and accepted handoffs across process death while evidence expires independently',
  { ...optional, timeout: 40000 },
  async (t) => {
    const { dir, first, second } = prepare(t);
    const path = join(dir, 'exercise.json');
    const replace = (revision, phase = 1) => {
      const payload = example(Date.now(), revision, phase);
      writeFileSync(path + '.next', JSON.stringify(payload));
      renameSync(path + '.next', path);
    };
    replace(7);
    let server = await launch(dir, first.id, path);
    const clients = () => [...first.keys, ...second.keys].map((key) => player(key, server));
    let [a, b, c, d] = clients();
    try {
      const secondWriter = spawnSync(
        process.execPath,
        [fileURLToPath(new URL('../server/main.js', import.meta.url)), '--room-dir', dir],
        { env: { ...process.env, PORT: '0' }, encoding: 'utf8', timeout: 5000 },
      );
      assert.equal(secondWriter.status, 1);
      assert.match(secondWriter.stderr, /Room store is busy/);
      assert.doesNotMatch(secondWriter.stdout, /127\.0\.0\.1/);
      await player(token(), server).state(401);
      await b.enter(peer, 409);
      await Promise.all([a.enter(host), c.enter(host)]);
      await Promise.all([b.enter(peer), d.enter(peer)]);
      await Promise.all([a.connect(), b.connect(), c.connect(), d.connect()]);
      assert.equal((await b.state()).mirror.status, 'running');
      assert.equal((await c.state()).mirror, null);
      const { x, z } = stations[0];
      await a.send({ type: 'walk', x, z });
      await b.wait((s) => s.players[0].x === x && s.players[0].z === z);
      await a.send({ type: 'choose', revision: 0, choice: 0 });
      const pending = await b.state();
      const action = { type: 'accept', id: pending.game.handoff.id };
      assert.equal(pending.game.handoff.acceptedAt, null);
      await d.send(action, 403);
      await a.send(action, 403);
      await server.stop('SIGKILL');

      replace(8, 2);
      server = await launch(dir, first.id, path);
      [a, b, c, d] = clients();
      const restored = await b.state();
      assert.equal(restored.roomId, first.id);
      assert.notEqual(restored.epoch, pending.epoch);
      assert.deepEqual(restored.game.handoff, pending.game.handoff);
      assert.ok(restored.players.every((p) => !p.online && p.target === null));
      assert.equal(restored.mirror.status, 'unknown');
      assert.equal(restored.mirror.nodes[1].capacity, null);
      assert.equal(restored.game.score, 100);
      assert.deepEqual(restored.evidence, pending.evidence);
      assert.equal((await c.state()).game.step, 0);
      await Promise.all([a.connect(), b.connect(), d.connect()]);
      const accepted = await Promise.all([b.send(action), b.send(action), b.send(action)]);
      assert.ok(accepted[0].receipt.acceptedAt);
      assert.deepEqual(accepted[0], accepted[1]);
      assert.deepEqual(accepted[0], accepted[2]);
      const after = await a.state();
      assert.equal(after.game.score, 100);
      assert.equal(after.revision, 2);
      assert.equal(after.events.filter((e) => e.type === 'accept').length, 1);
      assert.equal(after.mirror.status, 'unknown');
      assert.deepEqual(after.evidence, pending.evidence);
      await d.send(action, 403);
      await server.stop('SIGKILL');

      replace(7); // fresh timestamp but an older observer revision
      server = await launch(dir, first.id, path);
      [a, b, c, d] = clients();
      await Promise.all([a.connect(), b.connect()]);
      assert.equal((await b.state()).mirror.status, 'unknown');
      assert.deepEqual(await b.send(action), accepted[0]);
      assert.equal((await a.state()).revision, 2);
      replace(9);
      const recovered = await b.wait((s) => s.mirror.status === 'running');
      assert.equal(recovered.game.step, 1);
      assert.deepEqual(recovered.game.handoff, accepted[0].receipt);
      const next = stations[1];
      await b.send({ type: 'walk', x: next.x, z: next.z });
      await a.wait((s) => s.players[1].x === next.x && s.players[1].z === next.z);
      await b.send({ type: 'choose', revision: 2, choice: 1 });
      assert.equal((await a.state()).game.handoff.to, 0);
      await b.send({ type: 'close' }, 403);
      await a.send({ type: 'close' });
      await b.state(401);
      await server.stop();
      // Restart with exactly the old observer arguments after deleting its
      // selected room. The surviving pair must stay available and unobserved.
      server = await launch(dir, first.id, path);
      [a, b, c, d] = clients();
      await a.state(401);
      await b.state(401);
      await Promise.all([c.connect(), d.connect()]);
      assert.equal((await c.state()).roomId, second.id);
      assert.equal((await c.state()).mirror, null);
      assert.equal((await d.state()).mirror, null);
      await server.stop();
      assert.match(server.output, /Observer offline/);
      // A later, explicit selection of the other room is still honored.
      server = await launch(dir, second.id, path);
      [a, b, c, d] = clients();
      await a.enter(host, 401);
      await b.state(401);
      assert.equal((await c.state()).roomId, second.id);
      assert.equal((await c.state()).mirror.status, 'running');
    } finally {
      await server.stop();
    }
  },
);

const busyStore = () =>
  Object.assign(Error('synthetic lock detail'), { code: 'ERR_SQLITE_ERROR', errcode: 5 });

test('Busy COMMIT rolls back before retry and an unconfirmed rollback pauses the writer', optional, () => {
  const calls = [];
  let rollbackFails = false;
  const writer = adapter.transactions({
    exec(sql) {
      calls.push(sql);
      if (sql === 'COMMIT') throw busyStore();
      if (sql === 'ROLLBACK' && rollbackFails) throw Error('synthetic rollback failure');
    },
  });
  const save = () => writer.run(() => calls.push('update'));
  assert.throws(save, /synthetic lock/);
  assert.deepEqual(calls, ['BEGIN EXCLUSIVE', 'update', 'COMMIT', 'ROLLBACK']);
  assert.equal(writer.paused, false);
  rollbackFails = true;
  assert.throws(save, /synthetic lock/);
  assert.equal(writer.paused, true);
  assert.throws(save, /restart/);
  assert.equal(calls.length, 8);
});

test(
  'A failed observer write yields unknown independently of a saved pair and recovers on refresh',
  optional,
  async (t) => {
    const { dir, first } = prepare(t);
    const store = openStore(dir);
    try {
      let time = Date.now();
      const fixture = Buffer.from(JSON.stringify(example(time)));
      const watermark = store.watermark(first.id);
      const write = watermark.write;
      watermark.write = () => {
        throw busyStore();
      };
      const mirror = observer({ read: async () => fixture, now: () => time, watermark });
      await mirror.refresh();
      assert.equal(mirror.snapshot().status, 'unknown');
      assert.equal(watermark.read(), null);
      assert.equal(store.paused, false);
      watermark.write = write;
      await mirror.refresh();
      assert.equal(mirror.snapshot().status, 'running');
      assert.equal(watermark.read().revision, 1);
      time += 61000;
      assert.equal(mirror.snapshot().status, 'unknown');
      assert.equal(store.load()[0].shift.revision, 0);
      const bytes = readFileSync(join(dir, 'switchyard.sqlite'));
      for (const raw of ['example/rail', 'C-PUBLIC-3', 'RQ-RAIL-7', 'example-1', 'RUNNING'])
        assert.ok(!bytes.includes(raw));
    } finally {
      store.close();
    }
  },
);

test(
  'HTTP busy retry, dropped peer and lost acceptance acknowledgement reconcile from the durable receipt',
  optional,
  async (t) => {
    const { dir, first } = prepare(t);
    const store = openStore(dir);
    let mode = 'busy',
      uncertain = false;
    // Test adapter around an actual SQLite file. No browser input can select
    // a failure mode. The final case loses the reply *after* a real commit.
    const fixture = {
      ...store,
      get paused() {
        return uncertain || store.paused;
      },
      commit(...args) {
        if (mode === 'busy') throw busyStore();
        store.commit(...args);
        if (mode === 'lost') {
          uncertain = true;
          throw Error('synthetic lost reply');
        }
      },
    };
    async function serve(db) {
      const app = makeServer({ store: db });
      app.server.listen(0, '127.0.0.1');
      await once(app.server, 'listening');
      const endpoint = { url: 'http://127.0.0.1:' + app.server.address().port };
      return { app, clients: first.keys.map((key) => player(key, endpoint)) };
    }
    let {
      app,
      clients: [a, b],
    } = await serve(fixture);
    try {
      await a.enter(host);
      await b.enter(peer);
      await Promise.all([a.connect(), b.connect()]);
      const [actor] = [...app.rooms.rooms][0].players;
      Object.assign(actor, { x: stations[0].x, z: stations[0].z });
      const take = { type: 'choose', revision: 0, choice: 0 };
      const failure = await a.send(take, 503);
      assert.match(failure.error, /storage is busy/);
      assert.doesNotMatch(failure.error, /synthetic/);
      assert.equal((await b.state()).game.score, 0);
      mode = 'ready';
      await a.send(take);
      const pending = await b.state();
      const accept = { type: 'accept', id: pending.game.handoff.id };
      mode = 'busy';
      await b.send(accept, 503);
      b.disconnect();
      await a.wait((s) => !s.players[1].online);
      await b.connect();
      const resumed = await b.state();
      assert.deepEqual(resumed.game.handoff, pending.game.handoff);
      assert.equal(resumed.revision, 1);
      assert.ok(!resumed.events.some((e) => e.type === 'accept'));
      mode = 'lost';
      const lost = await b.send(accept, 503);
      assert.match(lost.error, /restart/);
      await a.state(503);
      await b.enter(peer, 503);
      app.rooms.tick();
      assert.ok([...app.rooms.rooms][0].players.every((p) => !p.online));
      await app.stop();
      ({
        app,
        clients: [a, b],
      } = await serve(openStore(dir)));
      await Promise.all([a.connect(), b.connect()]);
      const confirmed = await a.state();
      assert.equal(confirmed.game.score, 100);
      assert.equal(confirmed.revision, 2);
      assert.equal(confirmed.game.handoff.acceptedRevision, 2);
      assert.deepEqual((await b.send(accept)).receipt, confirmed.game.handoff);
      assert.equal((await b.state()).revision, 2);
    } finally {
      await app.stop();
    }
  },
);
