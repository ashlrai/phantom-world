import { FRESH, timestamp } from './time.js';
import { readFileSync } from 'node:fs';

export const tape = JSON.parse(readFileSync(new URL('../fixtures/phantom-14518.json', import.meta.url)));

const sha = (value) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value) && !/^0+$/.test(value);

export const archiveTimes = (t) => [
  timestamp(t?.check?.created_at),
  timestamp(t?.check?.started_at),
  timestamp(t?.check?.started_at) + FRESH + 1000,
  timestamp(t?.check?.completed_at),
  timestamp(t?.publication?.merged_at),
];

// Project **only** events visible at this virtual instant. This models a receiver
// which missed all intermediate job steps. It cannot open a real-world gate.
export function projectArchive(t, at) {
  const job = t?.check ?? {};
  const pub = t?.publication ?? {};
  const opened = timestamp(t?.opened);
  const queued = timestamp(job.created_at);
  const start = timestamp(job.started_at);
  const end = timestamp(job.completed_at);
  const merged = timestamp(pub.merged_at);
  const state = (status, reason, fields = {}) => ({
    source: 'public-replay',
    authority: 'none',
    at,
    status,
    reason,
    phantomClaim: 'unknown',
    execution: 'unknown',
    check: 'unknown',
    publication: 'unknown',
    ...fields,
  });
  if (
    t?.schema !== 'world.public-tape.v1' ||
    t.repo !== 'ashlrai/phantom' ||
    !Number.isSafeInteger(at) ||
    !Number.isSafeInteger(t.pr) ||
    t.pr <= 0 ||
    !Number.isSafeInteger(t.run) ||
    t.run <= 0 ||
    !sha(t.head) ||
    !Number.isSafeInteger(job.id) ||
    job.id <= 0 ||
    !Number.isSafeInteger(job.run_attempt) ||
    job.run_attempt <= 0 ||
    job.head_sha !== t.head ||
    !(opened <= queued && queued <= at)
  ) {
    return state('unknown', 'No matching public job is visible.');
  }
  if (!(start >= queued)) return state('unknown', 'Job clock is incomplete.');
  if (at < start)
    return state('queued', 'The gate job is queued. There is no start receipt.', { execution: 'queued' });
  if (!(end >= start)) return state('unknown', 'Job boundaries are out of order.');
  if (at < end) {
    const age = at - start;
    return age <= FRESH
      ? state('running', 'A fresh job start matches the candidate commit.', { execution: 'running', age })
      : state(
          'unknown',
          'Last start signal is over 60 seconds old. Later steps are withheld in this exercise.',
          { age },
        );
  }
  if (job.conclusion !== 'success') {
    return ['failure', 'cancelled', 'timed_out'].includes(job.conclusion)
      ? state('blocked', 'The selected gate did not pass.', { execution: 'finished', check: 'failed' })
      : state('unknown', 'No conclusive check result.');
  }
  const result = { execution: 'finished', check: 'passed' };
  if (
    pub.pr !== t.pr ||
    pub.head !== t.head ||
    pub.base !== 'master' ||
    pub.merged !== true ||
    !sha(pub.commit) ||
    pub.commit === t.head ||
    !(end <= merged && merged <= at)
  ) {
    return state('checked', 'Fast gate passed. A matching merge is still missing.', result);
  }
  return state('merged', 'The public pull request merged into master.', {
    ...result,
    publication: 'merged',
    commit: pub.commit,
  });
}

export function archiveFrames(t = tape) {
  return archiveTimes(t).map((at) => projectArchive(t, at));
}

export const recording = {
  source: 'public-replay',
  label: 'Phantom #14518',
  repo: tape.repo,
  pr: tape.pr,
  attempt: tape.check.run_attempt,
  head: tape.head,
  job: tape.check.id,
  run: tape.run,
  name: 'Fast gate',
  frames: archiveFrames(),
};
