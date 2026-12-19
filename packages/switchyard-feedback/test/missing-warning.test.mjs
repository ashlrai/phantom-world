// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { score, storyboard } from '../missing-warning/feedback.mjs';

const click = { isTrusted: true };

test('the synthetic score distinguishes a sample from verification and fit without sound', () => {
  const frames = [];
  const show = storyboard(frame => frames.push(frame));
  score.forEach((_, index) => show(index, 'advance', click));
  assert.deepEqual(frames.map(frame => frame.state), [
    'waiting', 'recoverable', 'recoverable', 'failed', 'recoverable', 'accepted', 'accepted',
  ]);
  assert.match(frames[3].caption, /dropped b.js/);
  assert.match(frames[5].caption, /Awaiting fit/);
  assert.equal(new Set(frames.map(frame => frame.title)).size, score.length);
  assert.ok(frames.every(frame => frame.icon && frame.caption && Object.isFrozen(frame.notes)));
});

test('only new forward gestures can sound, even after browsing older frames', () => {
  const heard = [];
  const present = storyboard(() => {}, frame => heard.push(frame.notes));
  present(0);
  for (let i = 1; i < score.length; i++) {
    present(i, 'advance', click);
    present(i, 'advance', click);
    present(i - 1, 'review', click);
  }
  assert.deepEqual(heard, [[740], [392, 392], [370, 247, 165], [523, 659, 784], [523, 659, 784, 1046]]);
});

test('restore, replay, startup, unknown and untrusted inputs do not cue or queue sound', () => {
  let current;
  const present = storyboard(frame => { current = frame; }, () => assert.fail('unexpected audio'));
  present(1);
  present(2, 'restore', click);
  present(3, 'review', click);
  present(4, 'advance', click);
  present(5, 'advance', { isTrusted: false });
  present(5, 'advance', click);
  present(6, 'restore', click);
  for (const invalid of [null, -1, 99, '5', { state: 'accepted' }]) {
    present(invalid, 'advance', click);
    assert.equal(current.state, 'stale');
  }
});

test('one reproducible offline page pins both its script and its style', () => {
  const build = fileURLToPath(new URL('../missing-warning/build.mjs', import.meta.url));
  const render = () => execFileSync(process.execPath, [build], { encoding: 'utf8' });
  const html = render();
  assert.equal(html, render());
  assert.ok(html.includes(`<h2><span id="icon" aria-hidden="true"></span><span id="title">${score[0].title}</span></h2>`),
    'The built heading must name the first signal before the script runs');
  for (const pattern of [/<script type="module">([\s\S]*?)<\/script>/, /<style>([\s\S]*?)<\/style>/]) {
    const digest = createHash('sha256').update(html.match(pattern)[1]).digest('base64');
    assert.ok(html.includes("'sha256-" + digest + "'"));
  }
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /\b(?:src|href)=|\b(?:fetch|WebSocket|localStorage|getUserMedia|MediaRecorder)\b/);
});
