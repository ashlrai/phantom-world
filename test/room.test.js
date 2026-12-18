import test from 'node:test';
import assert from 'node:assert/strict';
import { once, EventEmitter } from 'node:events';
import { Rooms } from '../server/room.js';
import { makeServer } from '../server/http.js';
import { example } from '../fixtures/observation.js';
import { projectObservation } from '../server/phantom.js';
import { visualState } from '../public/projection.js';
import { tints, stations } from '../public/map.js';

const profile = { name: 'Rook', chief: 'Rain', tint: tints[0], shell: 'Kite', suit: 'Pilot' };
const second = { ...profile, name: 'Nia', chief: 'Flare', tint: tints[1], shell: 'Moth' };
class Stream extends EventEmitter {
  write(line) {
    this.latest = JSON.parse(line);
  }
  end() {
    this.emit('close');
  }
}
function play(mode = 'duo') {
  let clock = 10_000;
  const rooms = new Rooms({ now: () => clock });
  const a = rooms.create({ mode, profile });
  const b = mode === 'duo' ? rooms.join({ key: a.state.key, profile: second }) : null;
  const host = rooms.auth(a.token),
    guest = b ? rooms.auth(b.token) : null;
  const stream = new Stream(),
    other = new Stream();
  rooms.connect(host, stream);
  if (guest) rooms.connect(guest, other);
  const advance = (ms = 4000) => {
    for (let i = 0; i < ms; i += 100) {
      clock += 100;
      rooms.tick();
    }
  };
  const go = (who, index) => {
    const { x, z } = stations[index];
    rooms.command(who, { type: 'walk', x, z });
    advance();
  };
  return { rooms, host, guest, stream, other, go, advance };
}
const status = (code) => (err) => err.status === code;
test('A key authorizes only one new participant and tokens never enter room snapshots', () => {
  const rooms = new Rooms();
  const a = rooms.create({ mode: 'duo', profile });
  const key = a.state.key;
  assert.throws(() => rooms.join({ key, profile }), status(409));
  const b = rooms.join({ key, profile: second });
  assert.throws(() => rooms.join({ key, profile: second }), status(403));
  assert.throws(() => rooms.auth(key), status(401));
  assert.throws(() => rooms.auth(''), status(401));
  for (const credential of [a.token, b.token]) {
    const snapshot = rooms.view(rooms.auth(credential));
    assert.equal(snapshot.key, null);
    for (const secret of [key, a.token, b.token]) assert.ok(!JSON.stringify(snapshot).includes(secret));
    const view = visualState(snapshot, true, null);
    assert.equal(view.participants.length, 2);
    assert.equal(view.evidence.attempt, 1);
    assert.equal(view.evidence.job, 154739757937);
    assert.equal(view.participants[1].chief.alias, 'Flare');
    assert.equal(view.observer, null);
    assert.equal(view.evidence.work, 'queued');
  }
});

test('Player actions are server-scoped, proximity-limited and cannot set evidence', () => {
  const { rooms, host, guest, go, stream, other } = play();
  const before = JSON.stringify(stream.latest.evidence);
  for (const cmd of [
    { type: 'walk', x: 90, z: 0 },
    { type: 'walk', x: null, z: 0 },
    { type: 'walk', x: 0, z: 0, seat: 1 },
    { type: 'choose', choice: 0, revision: 0, commit: 'a'.repeat(40) },
    { type: 'publish' },
    { type: 'signal', sign: 'unknown text' },
    { type: 'report', nodes: [] },
    { type: 'observe', authority: 'verified' },
    { type: 'ping', station: 'elsewhere' },
    { type: 'signal', sign: 'On my way', mirror: {} },
  ])
    assert.throws(() => rooms.command(host, cmd), status(400));
  const take = { type: 'choose', choice: 0, revision: 0 };
  assert.throws(() => rooms.command(host, take), status(409));
  go(guest, 0);
  assert.throws(() => rooms.command(guest, take), status(403));
  assert.throws(() => rooms.command(guest, { type: 'close' }), status(403));
  go(host, 0);
  rooms.command(host, { type: 'signal', sign: 'On my way' });
  assert.equal(JSON.stringify(stream.latest.evidence), before);
  rooms.command(host, take);
  assert.equal(other.latest.game.turn, 1);
  assert.equal(other.latest.evidence.frames.at(-1).status, 'running');
  assert.throws(() => rooms.command(host, take), status(409));
  assert.equal(other.latest.revision, 1);
  assert.equal(stream.latest.game.score, 100);
  assert.equal(stream.latest.events.filter((e) => e.type === 'pass').length, 1);
});

test('No skipped stations or duplicate scores, misses do not advance the replay', () => {
  const { rooms, host, guest, stream, go } = play();
  go(host, 0);
  rooms.command(host, { type: 'choose', choice: 1, revision: 0 });
  assert.equal(stream.latest.game.step, 0);
  assert.equal(stream.latest.evidence.frames.length, 1);
  assert.throws(() => rooms.command(host, { type: 'replay', revision: 1 }), status(409));
  for (const [i, choice] of [0, 1, 0, 1, 0].entries()) {
    const who = i % 2 ? guest : host;
    go(who, i);
    rooms.command(who, { type: 'choose', choice, revision: i + 1 });
  }
  assert.equal(stream.latest.game.complete, true);
  assert.equal(stream.latest.game.score, 480);
  assert.throws(() => rooms.command(guest, { type: 'replay', revision: 6 }), status(403));
  rooms.command(host, { type: 'replay', revision: 6 });
  assert.equal(stream.latest.game.run, 2);
  assert.equal(stream.latest.game.step, 0);
  assert.equal(stream.latest.players[0].online, true);
});

test('Network disconnect removes presence, retains seat, and expires after idle grace', () => {
  const { rooms, host, guest, stream, other, advance } = play();
  rooms.command(guest, { type: 'ping', station: 'coil' });
  rooms.command(guest, { type: 'walk', x: 1, z: 1 });
  other.end();
  assert.equal(stream.latest.players[1].online, false);
  assert.equal(stream.latest.players[1].target, null);
  assert.throws(() => rooms.command(guest, { type: 'halt' }), status(409));
  const next = new Stream();
  rooms.connect(rooms.auth(guest.token), next);
  assert.equal(next.latest.events.at(-1).station, 'coil');
  assert.equal(next.latest.players[1].chief, 'Flare');
  next.end();
  stream.end();
  advance(30 * 60_000);
  assert.throws(() => rooms.auth(host.token), status(401));
  assert.equal(rooms.rooms.size, 0);
});

test('Mirror bound only to enrolled room, no public registration of observer feeds', async (t) => {
  const now = Date.now();
  const fixture = example(now);
  const mirror = { pin: 'test-capability', snapshot: () => projectObservation(fixture, now) };
  const app = makeServer({ mirror });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(() => app.stop());
  const url = 'http://127.0.0.1:' + app.server.address().port;
  const post = async (body, route = 'create', token = '') =>
    fetch(url + '/api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    });
  assert.equal((await post({ mode: 'duo', profile, observe: 'invalid' })).status, 403);
  const body = { mode: 'duo', profile, observe: mirror.pin };
  const a = await (await post(body)).json();
  assert.equal(a.state.mirror.status, 'running');
  assert.ok(!JSON.stringify(a).includes(mirror.pin));
  assert.equal((await post(body)).status, 409);
  const b = await (await post({ key: a.state.key, profile: second }, 'join')).json();
  assert.deepEqual(b.state.mirror, a.state.mirror);
  const other = await (await post({ mode: 'solo', profile })).json();
  assert.equal(other.state.mirror, null);
  assert.equal((await post({ mode: 'duo', profile, feed: fixture })).status, 400);
  assert.equal((await post(fixture, 'observation', a.token)).status, 404);
  assert.equal((await fetch(url + '/api/state')).status, 401);
  assert.equal((await fetch(url + '/api/stream')).status, 401);
  assert.equal((await fetch(url + '/server/phantom.js')).status, 404);
  const local = (origin) => fetch(url + '/', { headers: { Origin: origin } });
  assert.equal((await local(url)).status, 200);
  const otherPort = new URL(url);
  otherPort.port = otherPort.port === '4173' ? '4174' : '4173';
  for (const origin of [otherPort.origin, url.replace('127.0.0.1', 'localhost'), url.replace('http:', 'https:')]) {
    assert.equal((await local(origin)).status, 403);
  }
  assert.equal(
    (await fetch(url + '/api/state', { headers: { Origin: 'https://example.invalid' } })).status,
    403,
  );
  assert.equal(
    (
      await fetch(url + '/api/state', { headers: { Authorization: 'Bearer ' + other.token } }).then((r) =>
        r.json(),
      )
    ).mirror,
    null,
  );
});

test('Solo has no second seat and completes the same puzzle without a fake partner', () => {
  const { rooms, host, go, stream } = play('solo');
  assert.equal(stream.latest.key, null);
  assert.equal(stream.latest.players.length, 1);
  for (const [revision, choice] of [0, 1, 0, 1, 0].entries()) {
    go(host, revision);
    rooms.command(host, { type: 'choose', choice, revision });
  }
  assert.equal(stream.latest.game.score, 500);
  rooms.command(host, { type: 'close' });
  assert.throws(() => rooms.auth(host.token), status(401));
});

test('Five simultaneous scout links require two connected humans in different positions', () => {
  const { rooms, host, guest, stream, other, go } = play();
  go(guest, 1);
  assert.equal(stream.latest.game.support.ready, true);
  other.end();
  assert.equal(stream.latest.game.support.ready, false);
  const restored = new Stream();
  rooms.connect(guest, restored);
  for (const [i, choice] of [0, 1, 0, 1, 0].entries()) {
    const captain = i % 2 ? guest : host,
      scout = i % 2 ? host : guest;
    go(captain, i);
    go(scout, (i + 1) % 5);
    assert.equal(stream.latest.game.support.ready, true);
    rooms.command(captain, { type: 'choose', revision: i, choice });
    assert.equal(stream.latest.game.paired.length, i + 1);
    assert.deepEqual(restored.latest.game.paired, stream.latest.game.paired);
  }
  assert.equal(restored.latest.game.score, 500);
  assert.deepEqual(restored.latest.game.paired, [0, 1, 2, 3, 4]);
  assert.equal(restored.latest.evidence.source, 'public-replay');
  rooms.command(host, { type: 'replay', revision: 5 });
  assert.deepEqual(stream.latest.game.paired, []);
});

test('Host recovers an abandoned seat without passing old sessions or conversations to its replacement', () => {
  const { rooms, host, guest, stream, other, go } = play();
  assert.throws(() => rooms.command(host, { type: 'reopen' }), status(409));
  assert.throws(() => rooms.command(guest, { type: 'reopen' }), status(403));
  go(host, 0);
  rooms.command(host, { type: 'choose', choice: 0, revision: 0 });
  rooms.command(guest, { type: 'signal', sign: 'All clear' });
  other.end();
  rooms.command(host, { type: 'reopen' });
  assert.throws(() => rooms.auth(guest.token), status(401));
  const key = stream.latest.key;
  assert.ok(key);
  const fresh = rooms.join({ key, profile: { ...second, name: 'Newcomer', chief: 'Mint' } });
  assert.equal(fresh.state.game.step, 1);
  assert.equal(fresh.state.game.turn, 1);
  assert.doesNotMatch(JSON.stringify(fresh.state), /All clear|Nia|Flare/);
  const next = rooms.auth(fresh.token);
  rooms.connect(next, new Stream());
  rooms.command(next, { type: 'leave' });
  assert.throws(() => rooms.auth(next.token), status(401));
  assert.equal(stream.latest.players[1].online, false);
});

test('Host may claim the game route before a second player arrives', () => {
  const rooms = new Rooms();
  const first = rooms.create({ profile, mode: 'duo' });
  const host = rooms.auth(first.token),
    stream = new Stream();
  rooms.connect(host, stream);
  Object.assign(host.actor, { x: stations[0].x, z: stations[0].z });
  rooms.command(host, { type: 'choose', revision: 0, choice: 0 });
  assert.equal(stream.latest.game.turn, 1);
  assert.equal(stream.latest.game.support.ready, false);
  assert.equal(stream.latest.key, first.state.key);
  const secondSeat = rooms.join({ profile: second, key: stream.latest.key });
  assert.equal(secondSeat.state.game.step, 1);
  assert.equal(secondSeat.state.game.turn, 1);
});

test('An HTTP stream ending asynchronously never receives another snapshot', () => {
  const { rooms, host, guest, other, stream } = play();
  const delayed = new Stream();
  for (const channel of [other, delayed]) {
    channel.end = function () {
      this.writableEnded = true;
    };
    channel.write = function () {
      assert.ok(!this.writableEnded, 'write after end');
    };
  }
  rooms.connect(guest, delayed);
  rooms.command(guest, { type: 'leave' });
  assert.equal(guest.streams.size, 0);
  assert.ok(other.writableEnded && delayed.writableEnded);
  rooms.command(host, { type: 'reopen' });
  const key = stream.latest.key;
  const replacement = rooms.join({ key, profile: second });
  rooms.connect(rooms.auth(replacement.token), new Stream());
  const seq = stream.latest.seq;
  other.emit('close');
  delayed.emit('close');
  assert.equal(stream.latest.seq, seq);
  assert.equal(stream.latest.players[1].online, true);
});
