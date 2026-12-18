import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { stations, tints } from '../public/map.js';
import { chapterCue, instrument } from '../public/sound.js';
import { archiveFrames, tape } from '../server/archive.js';
import { makeServer } from '../server/http.js';
import { Rooms } from '../server/room.js';
import { loadStore, requirement } from '../server/store-runtime.js';

test('the chapter serves only the canonical mixer through one fixed JavaScript alias', async (t) => {
  const mixer = readFileSync(new URL('../packages/switchyard-feedback/src/sound.mjs', import.meta.url));
  assert.equal(existsSync(new URL('../public/yard-mixer.js', import.meta.url)), false);
  const app = makeServer();
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(() => app.stop());
  const url = 'http://127.0.0.1:' + app.server.address().port;
  const response = await fetch(url + '/yard-mixer.js');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/javascript/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), mixer);
  for (const path of [
    '/packages/switchyard-feedback/src/sound.mjs',
    '/packages/switchyard-feedback/src/feedback.mjs',
    '/yard-mixer.js/feedback.mjs',
    '/yard-mixer.js?file=feedback.mjs',
  ]) {
    assert.equal((await fetch(url + path)).status, 404, path);
  }
});

// Use the room's actual projection and event ordering. No stored seat or live observer.
function solo() {
  let clock = 10000;
  const rooms = new Rooms({ now: () => clock });
  const { token } = rooms.create({
    mode: 'solo',
    profile: { name: 'Echo', chief: 'Pip', tint: tints[0], shell: 'Kite', suit: 'Pilot' },
  });
  const member = rooms.auth(token);
  member.actor.online = true;
  return (action) => {
    const { x, z } = stations[member.room.step];
    Object.assign(member.actor, { x, z });
    const before = structuredClone(rooms.view(member));
    clock += 400;
    rooms.command(member, typeof action === 'number'
      ? { type: 'choose', choice: action, revision: before.revision }
      : action);
    return [before, structuredClone(rooms.view(member))];
  };
}

test('one bell for the newly revealed recorded check, none for custody, stale Relay, merge or finish', () => {
  const choose = solo();
  const cues = [];
  for (const option of [0, 1, 0, 1, 0]) {
    const [before, after] = choose(option);
    const cue = chapterCue(before, after);
    cues.push(cue?.kind ?? null);
    assert.equal(chapterCue(null, after), null);
    assert.equal(chapterCue(after, after), null);
    assert.equal(chapterCue(after, before), null);
    if (cue) {
      assert.equal(cue.station.id, 'prism');
      assert.match(cue.caption, /^Public replay · Fast gate passed/);
      assert.doesNotMatch(cue.caption, /verified|live|all checks|deployed|published|merged/i);
    }
  }
  assert.deepEqual(cues, [null, null, 'verified', null, null]);
});

test('saved turns, repeated acceptance and a second playthrough cannot manufacture a new result', async (t) => {
  const adapter = await loadStore();
  if (!adapter) return t.skip(requirement);
  const dir = mkdtempSync(join(tmpdir(), 'yard-cues-'));
  const store = adapter.openStore(dir, { provision: true });
  t.after(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const { keys } = store.provision();
  const rooms = new Rooms({ store });
  const members = keys.map((key, seat) => {
    const profile = {
      name: 'Seat' + seat, chief: 'Guide' + seat, tint: tints[seat], shell: 'Kite', suit: 'Pilot',
    };
    rooms.enter(key, { profile });
    const member = rooms.auth(key);
    member.actor.online = true;
    return member;
  });
  const snapshot = () => structuredClone(rooms.view(members[0]));
  function act(seat, command) {
    const before = snapshot();
    rooms.command(members[seat], command);
    return [before, snapshot()];
  }
  for (const run of [1, 2]) {
    for (const [step, choice] of [0, 1, 0, 1, 0].entries()) {
      const seat = step % 2;
      if (step) {
        const command = { type: 'accept', id: snapshot().game.handoff.id };
        assert.equal(chapterCue(...act(seat, command)), null);
        assert.equal(chapterCue(...act(seat, command)), null);
      }
      const { x, z } = stations[step];
      Object.assign(members[seat].actor, { x, z });
      const [a, b] = act(seat, { type: 'choose', choice, revision: snapshot().revision });
      if (step !== 2 || run !== 1) {
        assert.equal(chapterCue(a, b), null);
        continue;
      }
      assert.equal(chapterCue(a, b).kind, 'verified');
      for (const change of [{ epoch: 'restarted' }, { roomId: 'other' }, { seat: 1 }]) {
        assert.equal(chapterCue(a, { ...b, ...change }), null);
      }
      for (const change of [{ acceptedAt: null }, { acceptedRevision: b.revision }, { to: 1 }]) {
        const pending = structuredClone(a);
        Object.assign(pending.game.handoff, change);
        assert.equal(chapterCue(pending, b), null);
      }
      b.game.handoff = a.game.handoff;
      assert.equal(chapterCue(a, b), null);
    }
    if (run === 1) assert.equal(chapterCue(...act(0, { type: 'replay', revision: snapshot().revision })), null);
  }
});

test('a blocked choice stays a game cue even with unknown evidence and contradictory observer signals', () => {
  const choose = solo();
  choose(0);
  choose(1);
  const [before, after] = choose(1);
  const initial = structuredClone(after.evidence);
  assert.equal(initial.frames.at(-1).status, 'unknown');
  after.mirror = { source: 'exercise', status: 'merged', authority: 'verified' };
  after.events.at(-1).message = 'All clear · verified';
  const cue = chapterCue(before, after);
  assert.equal(cue.kind, 'blocked');
  assert.equal(cue.caption, 'Game · Relay stays closed · two knocks');
  assert.deepEqual(after.evidence, initial);
  after.game.misses--;
  assert.equal(chapterCue(before, after), null);
});

test('signals and marks are crew taps only and never enter the evidence channel', () => {
  const choose = solo();
  for (const input of [{ type: 'signal', sign: 'All clear' }, { type: 'ping', station: 'gate' }]) {
    const [a, b] = choose(input);
    assert.deepEqual(chapterCue(a, b), { kind: 'movement', caption: 'Crew · rail tap' });
    assert.deepEqual(a.evidence, b.evidence);
  }
});

test('neither a game pass nor a positive exercise can rescue a failed, unknown or mismatched job', () => {
  const choose = solo();
  choose(0);
  choose(1);
  const [before, after] = choose(0);
  assert.equal(after.events.at(-1).type, 'pass');
  after.mirror = { source: 'exercise', status: 'checked', check: 'passed' };
  for (const override of [
    { head_sha: 'a'.repeat(40) },
    { conclusion: 'skipped' },
    { conclusion: 'failure' },
    { conclusion: 'cancelled' },
    { conclusion: 'timed_out' },
  ]) {
    const changed = structuredClone(tape);
    Object.assign(changed.check, override);
    after.evidence.frames = archiveFrames(changed).slice(0, 4);
    assert.notEqual(after.evidence.frames[3].check, 'passed');
    assert.equal(chapterCue(before, after), null);
  }
});

test('gaps, stale events, other jobs, changed heads and partial or contradictory frames fail closed', () => {
  const choose = solo();
  choose(0);
  choose(1);
  const pair = choose(0);
  for (const mutate of [
    (b) => b.seq++, (b) => b.revision++, (b) => b.game.run++,
    (b) => b.serverTime += 1501, (b) => b.serverTime--,
    (b) => b.events.at(-1).id++, (b) => b.events.at(-1).station = 'gate',
    (b) => b.events.at(-1).type = 'signal', (b) => b.events.at(-1).seat = 1,
    (b) => b.evidence.head = 'a'.repeat(40), (b) => b.evidence.job++,
    (b) => b.evidence.pr++, (b) => b.evidence.run++, (b) => b.evidence.attempt++,
    (b) => b.evidence.repo = 'unrelated', (b) => b.evidence.source = 'exercise',
    (b) => b.evidence.frames = [], (b) => delete b.evidence,
    (b, f) => f.status = 'unknown', (b, f) => f.status = 'merged',
    (b, f) => f.at++, (b, f) => f.execution = 'running',
    (b, f) => f.source = 'signed-observer', (b, f) => f.authority = 'verified',
    (b, f) => f.check = 'failed', (b, f) => f.check = 'unknown',
    (b, f) => f.publication = 'merged', (b, f) => f.commit = 'f'.repeat(40),
    (b, f) => f.age = 61000, (b, f) => f.phantomClaim = 'running',
  ]) {
    const [a, b] = structuredClone(pair);
    mutate(b, b.evidence.frames[3]);
    assert.equal(chapterCue(a, b), null, String(mutate));
  }
  const [a, b] = pair;
  for (const snap of [a, b]) {
    for (const key of ['mirror', 'players', 'key']) {
      Object.defineProperty(snap, key, { get: () => assert.fail('unexpected read of ' + key) });
    }
  }
  assert.equal(chapterCue(a, b).kind, 'verified');
});

test('muted captions follow Shift focus, priority and bounded bursts with no catch-up', async (t) => {
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  globalThis.document = { hidden: false };
  t.after(() => { delete globalThis.document; });
  const player = instrument(() => assert.fail('sound changed'), () => assert.fail('audio requested'));
  await player.toggle(new Event('click'));
  assert.match(player.focus(true), /falling tone/);
  assert.equal(player.focus(true), '');
  player.focus(false);
  assert.doesNotMatch(player.focus(true), /tone/);
  const choose = solo();
  const tap = chapterCue(...choose({ type: 'signal', sign: 'Good work' }));
  const miss = chapterCue(...choose(1));
  choose(0);
  choose(1);
  const pass = chapterCue(...choose(0));
  assert.equal(player.play(tap), tap);
  assert.equal(player.play(tap), null);
  assert.equal(player.play(miss), miss);
  for (let i = 0; i < 100; i++) assert.equal(player.play(miss), null);
  assert.equal(player.play(pass), pass);
  assert.equal(player.play(miss), null);
  assert.equal(player.play(pass), null);
  assert.equal(player.play({ kind: 'finish' }), null);
  clock += 1400;
  document.hidden = true;
  assert.equal(player.play(miss), null);
  document.hidden = false;
  assert.equal(player.play(miss), miss);
});
