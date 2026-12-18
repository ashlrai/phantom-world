import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { makeServer } from '../server/http.js';
import { stations, tints } from '../public/map.js';

const app = makeServer();
app.server.listen(0, '127.0.0.1');
await once(app.server, 'listening');
const url = 'http://127.0.0.1:' + app.server.address().port + '/api/';

async function request(route, body, token, status = 200) {
  const response = await fetch(url + route, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(4000),
  });
  const data = await response.json();
  assert.equal(response.status, status, route + ' ' + (data.error || 'unexpected status'));
  return data;
}

async function seat(name, chief, key) {
  const profile = {
    name,
    chief,
    shell: key ? 'Orb' : 'Kite',
    suit: key ? 'Pilot' : 'Ranger',
    tint: tints[key ? 1 : 0],
  };
  const { token, state } = await request(
    key ? 'join' : 'create',
    key ? { key, profile } : { mode: 'duo', profile },
    null,
    201,
  );
  let controller;
  return {
    state,
    token,
    async connect() {
      controller = new AbortController();
      const res = await fetch(url + 'stream', {
        headers: { Authorization: 'Bearer ' + token },
        signal: controller.signal,
      });
      assert.equal(res.status, 200);
      const read = async () => {
        let text = '';
        for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
          const lines = (text + chunk).split('\n');
          text = lines.pop();
          for (const line of lines) this.state = JSON.parse(line);
        }
      };
      read().catch((err) => {
        if (err.name !== 'AbortError') throw err;
      });
      await this.wait((s) => s.players[s.seat].online);
    },
    async wait(condition) {
      const timeout = Date.now() + 7000;
      while (!condition(this.state)) {
        if (Date.now() > timeout) throw Error('Timeout for ' + name + ' waiting for ' + String(condition));
        await delay(12);
      }
    },
    disconnect() {
      controller.abort();
    },
    send(body, status) {
      return request('command', body, token, status);
    },
  };
}

try {
  const a = await seat('Ada', 'Gale');
  const b = await seat('Kai', 'River', a.state.key);
  const c = await seat('Luz', 'Pip');
  await Promise.all([a.connect(), b.connect(), c.connect()]);
  await a.wait((s) => s.players.length === 2 && s.players[1].online);
  assert.notEqual(a.token, b.token);
  assert.equal(b.state.players[0].chief, 'Gale');
  assert.equal(c.state.players.length, 1);
  await request('state', null, null, 401);
  await a.send({ type: 'publish' }, 400);
  await b.send({ type: 'choose', choice: 0, revision: 0 }, 403);
  await a.send({ type: 'choose', choice: 0, revision: 0 }, 409);
  console.log('Two authenticated seats, independent room and action boundaries passed.');
  for (const [i, choice] of [0, 1, 0, 1, 0].entries()) {
    const player = i % 2 ? b : a;
    const witness = i % 2 ? a : b;
    const { x, z, name } = stations[i];
    await player.send({ type: 'walk', x, z });
    await witness.wait((s) => s.players[i % 2].x === x && s.players[i % 2].z === z);
    await player.send({ type: 'choose', revision: i, choice });
    await Promise.all([a.wait((s) => s.game.step === i + 1), b.wait((s) => s.game.step === i + 1)]);
    assert.equal(c.state.game.step, 0);
    console.log(name, '→', a.state.events.at(-1).message);
    if (i === 1) {
      b.disconnect();
      await a.wait((s) => !s.players[1].online);
      await b.connect();
      await a.wait((s) => s.players[1].online);
      await b.wait((s) => s.events.at(-1).step === 1);
      assert.equal(b.state.evidence.frames.at(-1).status, 'unknown');
      console.log('Reconnect restored the same seat and history. Telemetry held at unknown.');
    }
  }
  assert.equal(a.state.game.score, 500);
  assert.deepEqual(a.state.evidence, b.state.evidence);
  assert.equal(a.state.evidence.frames.at(-1).commit, '90d71f5cd4aba3c1d2cd7fef645094e900983418');
  await a.send({ type: 'replay', revision: a.state.revision });
  await b.wait((s) => s.game.run === 2 && s.game.step === 0);
  assert.equal(b.state.evidence.frames.length, 1);
  console.log('Same recorded merge seen by both players. Replay restarted cleanly.');
  await b.send({ type: 'leave' });
  await a.wait((s) => !s.players[1].online);
  await request('state', null, b.token, 401);
  await a.send({ type: 'reopen' });
  await a.wait((s) => s.players.length === 1 && s.key !== null);
  const d = await seat('June', 'Sol', a.state.key);
  await d.connect();
  await a.wait((s) => s.players.length === 2 && s.players[1].online);
  assert.equal(a.state.players[1].chief, 'Sol');
  assert.doesNotMatch(JSON.stringify(d.state), /Kai|River/);
  await a.send({ type: 'close' });
  await request('state', null, d.token, 401);
  assert.equal((await request('state', null, c.token)).players[0].name, 'Luz');
  console.log('Revocation, replacement, host close and third-room survival passed.');
  d.disconnect();
  a.disconnect();
  b.disconnect();
  c.disconnect();
} finally {
  await app.stop();
}
