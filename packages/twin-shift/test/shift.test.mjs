import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { recording } from '../../../server/archive.js';
import { createShift } from '../shift.mjs';
import { pair } from '../pair.mjs';
import { documentFor } from '../build.mjs';
import { captureDirectory } from './captures.mjs';

test('screenshots require an explicit flag and use a fresh temporary directory', (t) => {
  assert.equal(captureDirectory([]), null);
  assert.throws(() => captureDirectory(['screenshots']), /Usage/);
  assert.throws(() => captureDirectory(['--capture', 'screenshots']), /Usage/);
  const first = captureDirectory(['--capture']);
  t.after(() => rmdirSync(first));
  const second = captureDirectory(['--capture']);
  t.after(() => rmdirSync(second));
  assert.notEqual(first, second);
  for (const directory of [first, second]) {
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
    assert.ok(basename(directory).startsWith('twin-shift-'));
  }
});

function players(game = pair()) {
  return [0, 1].map((seat) => {
    const act = (type) => game(seat, { type });
    const view = () => act('view');
    const play = (choice, revision = view().revision) => game(seat, { type: 'play', revision, choice });
    act('hello');
    return { act, view, play };
  });
}
function started() {
  const seats = players();
  for (const desk of seats) desk.act('take');
  return seats;
}
const signals = [0, 2, 1, 1, 0],
  routes = [0, 1, 0, 0, 2];

test('an explicit choice is needed at both desks and conveys no authority', () => {
  const dispatch = pair();
  const [a, b] = players(dispatch);
  assert.equal(a.act('take').active, false);
  assert.equal(b.view().frame, null);
  assert.equal(a.play(0).revision, 0);
  assert.equal(b.act('take').active, false);
  assert.equal(a.view().active, true);
  assert.equal(b.play(0).revision, 0);
  assert.equal(dispatch(0, { type: 'play', revision: 0, choice: 0, score: 500 }).revision, 0);
  assert.equal(dispatch(0, { type: 'play', revision: 0, choice: 0, seat: 1 }).revision, 0);
  assert.throws(() => dispatch(2, { type: 'take' }));
  const copy = a.view();
  copy.frame.status = 'merged';
  copy.slips.push({});
  assert.equal(a.view().frame.status, 'queued');
  assert.equal(a.view().slips.length, 0);
  for (const s of [a.view(), b.view()]) {
    assert.equal(s.authority, 'none');
    assert.equal(s.authentication, 'unverified');
    assert.equal(JSON.stringify(s).includes(recording.frames[4].commit), false);
  }
});

test('revision binding, duplicate intent and held link protect both turns and awards', () => {
  const [a, b] = started();
  const wrong = a.play(2);
  assert.equal(wrong.revision, 1);
  assert.deepEqual(a.play(2, 0).misses, [1, 0]);
  assert.equal(a.play(0, 0).revision, 1);
  const sent = a.play(0);
  assert.equal(b.act('pause').active, false);
  assert.equal(b.play(0).revision, sent.revision);
  assert.equal(a.view().links[1], false);
  const restored = b.act('hello');
  assert.equal(restored.reconnects, 1);
  assert.deepEqual(restored.signal, sent.signal);
  assert.equal(b.play(0).summary.points, 80);
  const retried = b.act('repeat');
  assert.equal(retried.duplicates, 2);
  assert.equal(a.view().summary.points, 80);
  assert.equal(a.view().revision, 3);
  assert.deepEqual(a.view().slips, retried.slips);
  assert.equal(b.play(0, 2).slips.length, 1);
  assert.equal(a.play(0, 1).revision, 3);
});

test('only matching public merge opens the crossing, swaps require two votes', () => {
  const [a, b] = started();
  for (let i = 0; i < 5; i++) {
    assert.equal(b.view().frame, null);
    const sent = a.play(signals[i]);
    assert.deepEqual(b.view().frame, recording.frames[i]);
    assert.equal(sent.signal.revision, sent.revision);
    if (i < 4) {
      const held = b.play(2);
      assert.equal(held.slips.length, i);
      assert.equal(held.index, i);
      assert.equal(held.frame.publication, 'unknown');
    }
    b.play(routes[i]);
  }
  const final = a.view();
  assert.equal(final.complete, true);
  assert.equal(final.summary.points, 420);
  assert.equal(final.slips[2].frame.age, 61000);
  assert.equal(final.slips[2].frame.status, 'unknown');
  assert.equal(final.slips[3].frame.check, 'passed');
  assert.equal(final.slips[4].frame.commit, '90d71f5cd4aba3c1d2cd7fef645094e900983418');
  assert.deepEqual(final.slips, b.view().slips);
  assert.equal(a.play('again').run, 1);
  assert.equal(a.play('again').run, 1);
  const swapped = b.play('again', final.revision);
  assert.equal(swapped.run, 2);
  assert.equal(swapped.inspector, 1);
  assert.deepEqual(swapped.previous, final.summary);
  assert.equal(swapped.summary.points, 0);
  assert.equal(a.play(0, 0).revision, swapped.revision);
  for (let i = 0; i < 5; i++) {
    b.play([1, 0, 2, 1, 2][i]);
    a.play(routes[i]);
  }
  assert.equal(a.view().summary.points, 500);
  assert.equal(b.view().summary.clean, 5);
});

test('unexpected recording shape stops the exercise and paired page omits future data', () => {
  for (const change of [{ status: 'checked' }, { authority: 'live' }, { commit: null }]) {
    const other = structuredClone(recording);
    Object.assign(other.frames[4], change);
    assert.throws(() => createShift(other));
  }
  const html = documentFor(true);
  assert.ok(!html.includes(recording.frames[4].commit));
  assert.ok(html.includes("default-src 'none'"));
  assert.equal(documentFor(), documentFor());
});

test('solo plays the same tape in order and repeats without a second player', () => {
  const game = createShift(recording);
  const dispatch = (type, choice, revision) =>
    game(0, choice === undefined ? { type } : { type, choice, revision });
  dispatch('hello');
  let s = dispatch('take');
  for (let i = 0; i < 5; i++) {
    s = dispatch('play', signals[i], s.revision);
    assert.equal(s.active, true);
    s = dispatch('play', routes[i], s.revision);
  }
  assert.equal(s.complete, true);
  assert.equal(s.summary.points, 500);
  assert.equal(dispatch('play', 'again', s.revision).run, 2);
});

test('portable and paired pages pin exactly the inline script and style bytes', () => {
  for (const paired of [false, true]) {
    const html = documentFor(paired);
    for (const tag of ['style', 'script']) {
      const body = html.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
      assert.ok(
        html.includes(tag + "-src 'sha256-" + createHash('sha256').update(body).digest('base64') + "'"),
      );
    }
    assert.ok(html.includes('MIT License'));
  }
});

test('both desk assignments expose only the current historical evidence after handoff', () => {
  const seats = started();
  for (const round of [0, 1]) {
    const reader = seats[round],
      driver = seats[1 - round];
    const answers = round ? [1, 0, 2, 1, 2] : signals;
    for (const [i, frame] of recording.frames.entries()) {
      const before = driver.view();
      assert.equal(before.frame, null);
      assert.equal(before.reading, null);
      assert.equal(before.question, null);
      assert.deepEqual(reader.view().frame, frame);
      assert.ok(!JSON.stringify(before).includes(recording.frames[4].commit));
      reader.play(answers[i]);
      for (const desk of seats) {
        const state = desk.view();
        assert.deepEqual(state.frame, frame);
        assert.equal(state.frame.phantomClaim, 'unknown');
        assert.equal(state.frame.authority, 'none');
        assert.equal(state.frame.publication, i === 4 ? 'merged' : 'unknown');
        assert.equal(state.authentication, 'unverified');
      }
      driver.play(routes[i]);
    }
    assert.deepEqual(
      driver.view().slips.map((s) => s.frame),
      recording.frames,
    );
    reader.play('again');
    driver.play('again');
  }
});
