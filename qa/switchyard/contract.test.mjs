import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verify, readScript } from './contract.mjs';

const golden = JSON.parse(readFileSync(new URL('./golden.json', import.meta.url), 'utf8'));
const step = (run, id) => run.frames.find(f => f.id === id);
const copy = () => structuredClone(golden);

function rejects(name, update, expected) {
  test(name, () => {
    const run = copy();
    update(run);
    assert.throws(() => verify(run), expected);
  });
}

test('all 25 golden checkpoints pass and replay is deterministic without mutating the capture', () => {
  const recording = copy();
  const report = verify(recording);
  assert.deepEqual(verify(recording), report);
  assert.deepEqual(recording, golden);
  assert.equal(report.checkpoints, 25);
  assert.equal(report.explainedMs, 34_000);
  assert.equal(report.readbackMs, 69_000);
  assert.equal(report.elapsedMs, 90_000);
  assert.equal(report.finalView, 'unknown');
  assert.deepEqual(report.retained, ['H1']);
  assert.equal(report.appendCount, 1);
  assert.deepEqual(recording.frames.map(f => f.ms), readScript().steps.map(s => s.atMs));
});

test('mixed-case frame field names compare exactly regardless of insertion order', () => {
  const run = copy();
  const frame = run.frames[0];
  const expected = verify(run);
  run.frames[0] = Object.fromEntries(Object.entries(frame).reverse());
  assert.deepEqual(verify(run), expected);
  run.frames[0].a = run.frames[0].A;
  delete run.frames[0].A;
  assert.throws(() => verify(run), /join.*missing or extra fields/);
});

test('script provides a separate copy of each replay input', () => {
  const script = readScript();
  const byId = id => script.steps.find(s => s.id === id).input;
  assert.equal(byId('commit').dropAck, true);
  assert.deepEqual(byId('retry-again'), byId('retry'));
  assert.equal(byId('retry').request, byId('commit').request);
  assert.equal(byId('conflict').replaceText, 'Ready');
  assert.notEqual(script.players.A, script.players.B);
  assert.ok(script.steps.every(s => s.input.type && s.do));
  script.sources.r8.head = 'sim:other';
  assert.equal(readScript().sources.r8.head, 'sim:track-b');
  verify(copy());
});

test('90 seconds inclusive for B, with post-task fault probes allowed to finish later', () => {
  const run = copy();
  for (const f of run.frames) if (f.ms >= 69_000) f.ms += 21_000;
  assert.equal(verify(run).readbackMs, 90_000);
});

rejects('readback one millisecond late', run => {
  for (const f of run.frames) if (f.ms >= 69_000) f.ms += 21_001;
}, /readback.*90 seconds/);
rejects('missing checkpoint', r => r.frames.pop(), /25 observations/);
rejects('reordered checkpoint', r => { r.frames[2].id = 'running'; }, /expected inspect/);
rejects('clock goes backwards', r => { step(r, 'commit').ms = 1; }, /commit.ms/);
rejects('non-numeric clock', r => { step(r, 'point').ms = '5'; }, /point.ms/);
rejects('rehearsal mislabeled as public', r => { r.origin = 'public-snapshot'; }, /wrong scenario/);
rejects('room substitution', r => { r.room = 'sim:yard-02'; }, /wrong scenario/);
rejects('shared chief identity', r => { r.players.B = r.players.A; }, /chiefs/);
rejects('A attributes the pass to the current revision', r => {
  step(r, 'explain').answer.tested = 'sim:track-b';
}, /explain.answer/);
rejects('B has no actionable next step', r => { step(r, 'readback').answer.next = null; }, /readback.answer/);
rejects('B reads back a different note', r => { step(r, 'readback').answer.note = 'H2'; }, /readback.answer/);

rejects('a claim with no worker appears to be running', r => { r.views.r7.worker = 'running'; }, /views.r7/);
rejects('a running attempt is presented as passed for the current head', r => {
  r.views.r8.tested = r.views.r8.head;
}, /views.r8/);
rejects('the same revision label hides a changed source head', r => {
  r.views.r8.head = 'sim:track-c';
}, /views.r8/);
rejects('the peers see different evidence despite agreeing within each client', r => {
  Object.assign(step(r, 'compare').B, { scene: 'r7', text: 'r7', timeline: 'r7' });
}, /compare.B.scene/);

test('each of 150 independent client surfaces is checked, including offline and sync barriers', () => {
  let count = 0;
  for (const f of golden.frames) {
    for (const actor of ['A', 'B']) {
      for (const surface of ['scene', 'text', 'timeline']) {
        const run = copy();
        const client = step(run, f.id)[actor];
        client[surface] = client[surface] === 'r7' ? 'r8' : 'r7';
        assert.throws(() => verify(run), error => error.message.startsWith([f.id, actor, surface].join('.')));
        count++;
      }
    }
  }
  assert.equal(count, 150);
});

rejects('B keeps ghost presence on disconnect', r => { step(r, 'b-away').present.push('B'); }, /b-away.present/);
rejects('the previous session resurrects after reconnect', r => {
  step(r, 'old-session').B.session = 1;
}, /old-session.B.*session/);
rejects('A reads cached live facts before receiving a new snapshot', r => {
  step(r, 'a-rejoin').A.text = 'r8';
}, /a-rejoin.A.text.*before resync/);
rejects('room-empty interval erases the journal', r => { step(r, 'empty').retained = []; }, /empty.retained/);
rejects('B misses the retained note on reconnect', r => { step(r, 'b-sync').B.notes = []; }, /b-sync.B.notes/);
rejects('A observes a spurious acknowledgement', r => {
  step(r, 'commit').receipt = step(r, 'retry').receipt;
}, /commit.receipt/);
rejects('retry double-appends behind a deduplicated UI', r => {
  step(r, 'retry').appendCount++;
}, /retry.appendCount/);
rejects('a second retained copy appears in the room', r => {
  step(r, 'retry').retained.push('H1');
}, /retry.retained/);
rejects('a duplicate is visible only to B', r => { step(r, 'retry-again').B.notes.push('H1'); }, /retry-again.B.notes/);
rejects('retry yields a fresh sequence', r => { step(r, 'retry-again').receipt.seq = 2; }, /retry-again.receipt/);
rejects('same key accepts a changed message', r => {
  step(r, 'conflict').receipt = step(r, 'retry').receipt;
}, /conflict.receipt/);
rejects('handoff is rebound to the recovered head', r => { r.handoffs.H1.revision = 'r9'; }, /handoffs/);
rejects('handoff is presented as engineering evidence', r => {
  r.handoffs.H1.origin = 'source';
}, /handoffs/);
rejects('handoff is routed back to its author', r => { r.handoffs.H1.to = 'A'; }, /handoffs/);
rejects('note disappears on evidence loss', r => { step(r, 'lost').B.notes = []; }, /lost.B.notes/);

rejects('source loss leaves the old check green', r => { r.views.missing.result = 'passed'; }, /views.missing/);
rejects('missing source is interpreted as no worker', r => { r.views.missing.worker = 'none'; }, /views.missing/);
rejects('delayed cached evidence clears missing status', r => {
  step(r, 'late').A.scene = 'r8';
}, /late.A.scene/);
rejects('older evidence replaces r9 on recovery', r => { step(r, 'older').B.timeline = 'r7'; }, /older.B.timeline/);
rejects('stale evidence is presented as a known stop', r => { r.views.stale.gate = 'stopped'; }, /views.stale/);
rejects('opening a historical note revives its live view', r => {
  step(r, 'review').B.text = 'r8';
}, /review.B.text/);
rejects('pointing grants approval capability', r => {
  step(r, 'point').A.workPermissions.push('approve');
}, /point.A.workPermissions/);
rejects('presence changes the source revision', r => { step(r, 'presence').A.text = 'r9'; }, /presence.A.text/);
rejects('Ready signal triggers a work write', r => { step(r, 'presence').workWrites.push('schedule'); }, /presence.workWrites/);
rejects('extra unreviewed properties in the observation', r => {
  step(r, 'point').B.verified = true;
}, /point.B.*extra fields/);
rejects('original send was never attempted', r => {
  step(r, 'commit').input.type = 'inspect';
}, /commit.input/);
rejects('reconnect retry uses a new key', r => {
  step(r, 'retry').input.payload.key = 'sim:note-02';
}, /retry.input/);
rejects('same-key conflict probe did not vary the payload', r => {
  step(r, 'conflict').input = step(r, 'retry').input;
}, /conflict.input/);
rejects('a source event was substituted for presence', r => {
  step(r, 'presence').input = step(r, 'recover').input;
}, /presence.input/);
rejects('a projection claims public authority inside the rehearsal', r => {
  r.views.r8.origin = 'public-snapshot';
}, /views.r8/);
rejects('a projection belongs to a different work item with the same revision number', r => {
  r.views.r8.work = 'sim:signal-10';
}, /views.r8/);
rejects('a stale projection points to a different room', r => {
  r.views.stale.room = 'sim:yard-02';
}, /views.stale/);
test('every checkpoint rejects authority or a missing write audit on either connection', () => {
  for (const f of golden.frames) {
    for (const actor of ['A', 'B']) {
      const run = copy();
      step(run, f.id)[actor].workPermissions.push('publish');
      assert.throws(() => verify(run), /workPermissions/);
    }
    const run = copy();
    delete step(run, f.id).workWrites;
    assert.throws(() => verify(run), /missing or extra fields/);
  }
});
