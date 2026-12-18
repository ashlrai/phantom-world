// An oracle for one offline scenario. No room implementation, clocks or sockets.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const load = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const plan = load('./script.json');
const anchor = load('./sources.json');

export function readScript() {
  return structuredClone(plan);
}

// The wire observation includes the full request, so a new key on retry is observable.
export function stimulus(step) {
  const { request, replaceText, ...input } = structuredClone(step.input);
  if (request === undefined) return input;
  if (request !== 'note') throw new Error('Unknown scripted request');
  const payload = { ...plan.note };
  if (replaceText !== undefined) payload.text = replaceText;
  return { ...input, payload };
}

// Specify observations by phase, independently of the golden capture.
// 1/2 mean ready on that session. A returning client cannot use its previous view.
const phases = [
  [['join', 'point', 'inspect'],                                     'r7',      1, 1],
  [['running', 'compare', 'explain'],                                'r8',      1, 1],
  [['b-away', 'commit'],                                            'r8',      1, 'off'],
  [['empty'],                                                       'r8',      'off', 'off'],
  [['b-rejoin', 'old-session'],                                     'r8',      'off', 'sync'],
  [['b-sync'],                                                      'r8',      'off', 2],
  [['a-rejoin'],                                                    'r8',      'sync', 2],
  [['a-sync', 'retry', 'retry-again', 'conflict', 'readback'],        'r8',      2, 2],
  [['lost', 'presence', 'late'],                                    'missing', 2, 2],
  [['recover', 'older'],                                            'r9',      2, 2],
  [['stale', 'review'],                                             'stale',   2, 2]
];
const checkpoints = phases.flatMap(([ids, view, a, b]) => ids.map(id => ({ id, view, a, b })));
const commitIndex = checkpoints.findIndex(step => step.id === 'commit');
const budgetMs = 90_000;

// Do not echo candidate text into CI logs.
function requireThat(ok, where, reason) {
  if (!ok) throw new Error(where + ' — ' + reason);
}
function same(actual, expected, where, reason) {
  requireThat(isDeepStrictEqual(actual, expected), where, reason);
}
// Match the default string sort's UTF-16 code-unit order, independent of locale.
function compareFieldNames(left, right) {
  if (left < right) return -1;
  return Number(left > right);
}
function fields(value, keys, where) {
  const record = value !== null && typeof value === 'object' && !Array.isArray(value);
  requireThat(record, where, 'expected an object');
  same(Object.keys(value).sort(compareFieldNames), keys.split(' ').sort(compareFieldNames),
    where, 'missing or extra fields');
}

function fresh(revision) {
  const source = plan.sources[revision];
  requireThat(source.result === 'passed' && source.tested !== source.head, revision, 'invalid rehearsal setup');
  return { revision, freshness: 'fresh', ...source, gate: 'stopped', reason: 'pass-on-other-head' };
}
function unknown(revision, freshness) {
  // revision identifies the last source observed. It conveys no current facts.
  return {
    revision, freshness, head: null, claim: 'unknown', worker: 'unknown', attempt: null,
    check: null, tested: null, result: 'unknown', gate: 'unknown', reason: 'unknown'
  };
}

function checkCatalog(run) {
  fields(run, 'scenario origin room work players views handoffs frames', 'capture');
  const { scenario, origin, room, work, players, note } = plan;
  same([origin, room, work], [anchor.scenario.origin, anchor.scenario.room, anchor.scenario.work],
    'script', 'rehearsal scope changed');
  same([run.scenario, run.origin, run.room, run.work, run.players], [scenario, origin, room, work, players],
    'capture', 'wrong scenario, origin, room, work or chiefs');
  same(checkpoints.map(s => s.id), plan.steps.map(s => s.id), 'script', 'wrong checkpoint order');
  const views = {
    r7: fresh('r7'), r8: fresh('r8'), missing: unknown('r8', 'missing'),
    r9: fresh('r9'), stale: unknown('r9', 'stale')
  };
  fields(run.views, 'r7 r8 missing r9 stale', 'views');
  for (const [key, expected] of Object.entries(views)) {
    same(run.views[key], {origin, room, work, ...expected}, 'views.' + key,
      'evidence scope, facts or freshness differ from the source');
  }
  same(run.handoffs, { H1: {seq: 1, origin: 'player-note', scope: origin, room, work, ...note} },
    'handoffs', 'expected one unchanged player note about r8 from A to B');
}

function checkClient(client, where, mode, view, retained) {
  fields(client, 'session link scene text timeline notes workPermissions', where);
  const ready = typeof mode === 'number';
  const session = ready ? mode : mode === 'off' ? 1 : 2;
  const link = ready ? 'ready' : mode === 'off' ? 'offline' : 'syncing';
  same([client.session, client.link], [session, link], where, 'wrong connection session or readiness');
  for (const surface of ['scene', 'text', 'timeline']) {
    same(client[surface], ready ? view : null, where + '.' + surface,
      ready ? 'expected the room evidence view ' + view : 'live view before resync');
  }
  same(client.notes, ready ? retained : [], where + '.notes', 'incorrect visible retained notes');
  same(client.workPermissions, [], where + '.workPermissions', 'presence cannot grant work authority');
}

function checkAnswer(frame) {
  const { id, ms, answer } = frame;
  if (id !== 'explain' && id !== 'readback') {
    same(answer, null, id, 'unexpected answer');
    return;
  }
  const { tested, head } = plan.sources.r8;
  const first = id === 'explain';
  same(answer, {
    actor: first ? 'A' : 'B', revision: 'r8', tested, head,
    reason: 'pass-on-other-head', next: 'find-matching-check', note: first ? null : 'H1'
  }, id + '.answer', 'name the tested and current heads, explain the stop and identify the next check');
  requireThat(ms <= budgetMs, id, 'newcomer task exceeded 90 seconds');
}

function checkReceipt(frame) {
  const { id, receipt } = frame;
  const { key } = plan.note;
  if (id === 'retry' || id === 'retry-again') {
    same(receipt, {status: 'accepted', id: 'H1', seq: 1, key}, id + '.receipt', 'retry must return the original receipt');
  } else if (id === 'conflict') {
    same(receipt, {status: 'conflict', key}, id + '.receipt', 'changed payload under the same key must conflict');
  } else {
    same(receipt, null, id + '.receipt', 'unexpected acknowledgement');
  }
}

// Only observations enter this API. Never replay commands against a provider.
export function verify(run) {
  checkCatalog(run);
  requireThat(Array.isArray(run.frames) && run.frames.length === checkpoints.length,
    'frames', 'expected ' + checkpoints.length + ' observations');
  let previous = -1;
  let explainedMs, readbackMs;
  for (const [i, {id, view, a, b}] of checkpoints.entries()) {
    const frame = run.frames[i];
    fields(frame, 'id ms input A B present retained appendCount workWrites receipt answer', id);
    same(frame.id, id, 'frames[' + i + ']', 'expected ' + id);
    same(frame.input, stimulus(plan.steps[i]), id + '.input', 'observed stimulus differs from the scripted action');
    requireThat(Number.isSafeInteger(frame.ms) && frame.ms > previous && (i > 0 || frame.ms === 0),
      id + '.ms', 'elapsed milliseconds must start at zero and increase');
    previous = frame.ms;
    const retained = i >= commitIndex ? ['H1'] : [];
    same(frame.retained, retained, id + '.retained', 'retained room log must contain the handoff exactly once after commit');
    same(frame.appendCount, retained.length, id + '.appendCount', 'wrong cumulative number of durable appends');
    same(frame.workWrites, [], id + '.workWrites', 'no engineering writes are allowed');
    const present = [];
    if (typeof a === 'number') present.push('A');
    if (typeof b === 'number') present.push('B');
    same(frame.present, present, id + '.present', 'presence must reflect ready clients only');
    checkClient(frame.A, id + '.A', a, view, retained);
    checkClient(frame.B, id + '.B', b, view, retained);
    checkReceipt(frame);
    checkAnswer(frame);
    if (id === 'explain') explainedMs = frame.ms;
    if (id === 'readback') readbackMs = frame.ms;
  }
  return {
    scenario: run.scenario, origin: run.origin, room: run.room,
    checkpoints: run.frames.length, explainedMs, readbackMs, budgetMs, elapsedMs: previous,
    retained: run.frames.at(-1).retained, appendCount: run.frames.at(-1).appendCount,
    finalView: run.views[run.frames.at(-1).B.text].gate
  };
}
