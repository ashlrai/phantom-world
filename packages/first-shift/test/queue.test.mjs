import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { publicTicket, compareSources } from '../queue/archive.mjs';
import { project, publicCuts, rehearsal } from '../queue/replay.mjs';

const path = name => new URL(name, import.meta.url);
const load = name => JSON.parse(readFileSync(path(name), 'utf8'));
const tape = load('../../../fixtures/phantom-14518.json');
const sample = load('../queue/jobs.json');
const ticket = publicTicket(tape, sample);
const stateAt = (frame, key) => frame.stops.find(stop => stop.key === key).state;

test('public cuts bind three specific parallel jobs and keep the merge independent', () => {
  assert.equal(ticket.head, tape.head);
  const cuts = publicCuts(ticket);
  assert.deepEqual(cuts.map(c => c.second), [0, 4, 11, 22, 43, 145, 350]);
  const at = i => project(ticket, 'public', i);
  assert.equal(stateAt(at(1), 'site'), 'Created');
  assert.equal(stateAt(at(1), 'test'), 'Skipped');
  assert.equal(stateAt(at(2), 'site'), 'Running');
  assert.equal(stateAt(at(2), 'gate'), 'Created');
  assert.equal(stateAt(at(3), 'gate'), 'Running');
  assert.equal(stateAt(at(4), 'site'), 'Passed');
  assert.equal(stateAt(at(5), 'gate'), 'Passed');
  assert.equal(stateAt(at(5), 'merge'), 'Unknown');
  assert.equal(stateAt(at(6), 'merge'), 'Merged');
  assert.notEqual(ticket.head, ticket.merge);
  for (const key of ['issue', 'review', 'artifact', 'sign', 'release', 'eligible', 'deploy']) {
    assert.equal(stateAt(at(6), key), 'Unknown');
  }
  assert.equal(at(6).seen.get('gate').href, sample.jobs[1].html_url);
  assert.equal(at(6).seen.get('gate').checked, sample.checked);
  assert.equal(at(6).seen.get('merge').checked, sample.prChecked);
});

test('foreign origin, repo, revision, attempt, job, false skip and missing clocks cannot enter the ticket', () => {
  const replace = (row, changes) => publicTicket(tape, { ...sample, jobs: [sample.jobs[0], { ...row, ...changes }, sample.jobs[2]] });
  const gate = sample.jobs[1];
  const corrupt = [
    { repo: 'other/phantom' }, { origin: 'https://example.invalid' }, { run_attempt: 2 }, { run_attempt: '1' }, { run_id: 4 }, { id: sample.jobs[0].id },
    { head_sha: tape.publication.commit }, { html_url: gate.html_url + '?token=sentinel' },
    { html_url: gate.html_url.replace('github.com', 'github.com.invalid') },
    { html_url: gate.html_url.replace('/phantom/', '/other/') }, { conclusion: 'skipped' },
    { completed_at: null }, { started_at: gate.completed_at }, { created_at: 'unknown' },
  ];
  for (const value of corrupt) assert.equal(replace(gate, value), null);
  assert.equal(publicTicket({ ...tape, repo: 'other/phantom' }, sample), null);
  assert.equal(publicTicket({ ...tape, check: { ...tape.check, run_attempt: 2 } }, sample), null);
  assert.equal(publicTicket({ ...tape, publication: { ...tape.publication, head: ticket.merge } }, sample), null);
  for (const update of [{ source: 'https://wrong.invalid' }, { checked: '' }, { jobs: [] }, { jobs: sample.jobs.slice(1) }]) {
    assert.equal(publicTicket(tape, { ...sample, ...update }), null);
  }
  assert.equal(publicCuts(null)[0].loss, 'Unavailable');
  assert.equal(project(null, 'public', 0).seen.size, 0);
  assert.throws(() => project(ticket, 'live', 0), /Unknown edition/);
  assert.throws(() => project(ticket, 'exercise', -1), RangeError);
  assert.ok(!JSON.stringify(replace(gate, { logs: 'SENTINEL' })).includes('SENTINEL'));
});

const at = t => project(ticket, 'exercise', rehearsal.findIndex(c => c.second === t));
test('retry starts with no inherited verdict or old pass and no invented claim', () => {
  const held = at(80);
  assert.equal(stateAt(held, 'gate'), 'Failed');
  assert.equal(stateAt(held, 'review'), 'Blocked');
  assert.equal(held.stops.find(s => s.key === 'review').age, 35);
  assert.equal(held.attempt, 1);
  const retry = at(90);
  assert.equal(retry.attempt, 2);
  assert.equal(stateAt(retry, 'site'), 'Queued');
  assert.equal(stateAt(retry, 'gate'), 'Queued');
  assert.equal(stateAt(retry, 'review'), 'Unknown');
  assert.equal(stateAt(retry, 'test'), 'Skipped');
  assert.equal(stateAt(at(114), 'review'), 'Unknown');
  assert.equal(stateAt(at(130), 'merge'), 'Unknown');
  assert.deepEqual(held, at(80));
});

test('build, signing, release, eligibility and deployment each require their own receipt', () => {
  for (const [before, after, key] of [[145, 167, 'artifact'], [167, 183, 'sign'], [183, 205, 'release'],
    [205, 222, 'eligible'], [313, 335, 'deploy']]) {
    assert.equal(stateAt(at(before), key), 'Unknown');
    assert.notEqual(stateAt(at(after), key), 'Unknown');
  }
  assert.equal(stateAt(at(222), 'deploy'), 'Unknown');
  for (const time of [292, 300]) {
    assert.ok(at(time).stops.every(stop => stop.state === 'Unknown' && stop.age === null));
    assert.equal(at(time).seen.size, 0);
    assert.equal(at(time).checked, 222);
  }
  assert.equal(at(292).cut.loss, 'Stale');
  assert.equal(at(300).cut.loss, 'Offline');
  assert.equal(stateAt(at(313), 'eligible'), 'Eligible');
  assert.equal(stateAt(at(335), 'deploy'), 'Deployed');
  assert.equal(stateAt(project(ticket, 'public', 6), 'deploy'), 'Unknown');
});

const build = (...args) => execFileSync(process.execPath, [fileURLToPath(path('../queue/build.mjs')), ...args],
  { encoding: 'utf8', stdio: 'pipe' });
test('offline assembly is deterministic, pins both documents and accepts no target', () => {
  const bytes = build('--stdout');
  assert.equal(bytes, build('--stdout'));
  assert.ok(Buffer.byteLength(bytes) < 220 * 1024);
  const policy = bytes.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  const data = JSON.parse(bytes.split('id="material" type="application/json">')[1].split('</script>')[0]);
  assert.deepEqual(data.ticket, ticket);
  assert.match(policy, /connect-src 'none'/);
  for (const tag of ['script', 'style']) {
    for (const doc of [bytes, data.film]) {
      const content = doc.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
      const pin = createHash('sha256').update(content).digest('base64');
      assert.ok(policy.includes("'sha256-" + pin + "'"));
    }
  }
  assert.throws(() => build('--stdout', '--observer', 'input.json'));
  assert.throws(() => build('--stdout', '--public-check'));
  assert.doesNotMatch(bytes, /\bfetch\(|XMLHttpRequest|WebSocket/);
});

const receipts = load('../queue/provenance.json');
test('4.0.17 metadata matches the publisher attempt but the tag points elsewhere', () => {
  const result = compareSources(receipts);
  assert.equal(result.sources.length, 4);
  assert.equal(result.digest, receipts[0].sha512);
  assert.equal(result.runComparison, 'Same commit');
  assert.equal(result.publisher, 'eaa4254db46ba3782d8388109fa3eab5996c8944');
  assert.equal(result.tag, '72b63aecbc63a6b6bec05c8848b6e1a5c28dcfe0');
  assert.equal(result.tagComparison, 'Different commits');
  assert.deepEqual([result.desktop, result.signing, result.deployment], ['Unknown', 'Unknown', 'Unknown']);
  assert.deepEqual(compareSources([...receipts].reverse()), result);
  assert.deepEqual(compareSources([...receipts, { id: 'future-independent-record' }]), result);
});

test('a forged matching tag, duplicate ID or missing tag cannot create a match', () => {
  const [pkg, statement, run, tag] = receipts;
  for (const other of [[{ ...tag, head: run.head }], [tag, tag], [], [{ ...tag, type: 'tag' }]]) {
    const result = compareSources([pkg, statement, run, ...other]);
    assert.equal(result.runComparison, 'Same commit');
    assert.equal(result.tagComparison, 'Unknown');
    assert.equal(result.tag, null);
    assert.equal(result.deployment, 'Unknown');
  }
});

test('mismatched source, attempt, repository, digest or full revision hides publisher comparisons', () => {
  for (const [i, change] of [
    [0, { sha512: '0'.repeat(128) }], [1, { head: receipts[1].head.slice(0, 12) }],
    [1, { url: 'https://registry.npmjs.org.invalid/4.0.17' }], [1, { predicate: 'other' }],
    [2, { repo: 'other/phantom' }], [2, { attempt: 2 }], [2, { checked: null }],
    [2, { head: receipts[3].head }], [2, { workflow: 'other' }],
  ]) {
    const modified = structuredClone(receipts);
    Object.assign(modified[i], change);
    const result = compareSources(modified);
    assert.equal(result.runComparison, 'Unknown');
    assert.equal(result.publisher, null);
    assert.equal(result.tagComparison, 'Unknown');
    assert.equal(result.tag, receipts[3].head);
    assert.equal(result.desktop, 'Unknown');
  }
});
