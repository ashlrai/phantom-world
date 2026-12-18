// Generate frames using the same Rooms > visualState path as the game.
// Only render inputs leave this function, never the local enrollment details.
import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export async function route(root) {
  const source = path => import(pathToFileURL(resolve(root, path)));
  const { Rooms } = await source('server/room.js');
  const { stations, tints } = await source('public/map.js');
  const { visualState } = await source('public/projection.js');
  let now = 10000;
  const rooms = new Rooms({ now: () => now });
  const first = rooms.create({ mode: 'duo',
    profile: { name: 'Rook', chief: 'Rain', tint: tints[0], suit: 'Pilot', shell: 'Kite' } });
  const second = rooms.join({ key: first.state.key,
    profile: { name: 'Peri', chief: 'Flare', tint: tints[1], suit: 'Keeper', shell: 'Moth' } });
  const seats = [rooms.auth(first.token), rooms.auth(second.token)];
  class Sink extends EventEmitter {
    write() {}
    end() { this.emit('close'); }
  }
  for (const seat of seats) rooms.connect(seat, new Sink());
  const records = [];
  function sample(shift) {
    const state = rooms.view(seats[0]);
    const { game } = state;
    const view = visualState(state, true, null);
    assert.equal(view.evidence.source, 'public-replay');
    assert.equal(view.evidence.job, 154739757937);
    assert.equal(view.evidence.attempt, 1);
    assert.deepEqual(state.evidence, rooms.view(seats[1]).evidence);
    records.push(structuredClone({
      ...view, paired: game.paired, support: game.support, step: game.step,
      actors: state.players.map(({ x, z, seat, suit, shell, tint, online, target }) =>
        ({ x, z, seat, suit, shell, tint, online, moving: !!target, heading: 0 })),
      elapsed: Math.max(0, now - game.switchedAt) / 1000, time: now / 1000,
      lobby: false, shift, online: true,
    }));
  }
  function advance(n) {
    for (let j = 0; j < n; j++) { now += 100; rooms.tick(); }
  }
  for (const [i, choice] of [0, 1, 0, 1, 0].entries()) {
    for (let j = 0; j <= 1; j++) {
      const { x, z } = stations[(i + j) % 5];
      rooms.command(seats[(i + j) % 2], { type: 'walk', x, z });
    }
    for (let j = 0; j < 5; j++) { advance(4); sample(false); }
    advance(15);
    sample(true);
    sample(true);
    rooms.command(seats[i % 2], { type: 'choose', revision: i, choice });
  }
  assert.equal(rooms.view(seats[0]).game.score, 500);
  for (let j = 0; j < 4; j++) { advance(14); sample(j === 3); }
  rooms.command(seats[0], { type: 'replay', revision: 5 });
  sample(false);
  assert.deepEqual([...new Set(records.map(r => r.evidence.work))],
    ['queued', 'running', 'unknown', 'checked', 'merged']);
  assert.equal(records.at(-1).evidence.work, 'queued');
  assert.equal(records.at(-1).step, 0);
  rooms.shutdown();
  return records;
}
