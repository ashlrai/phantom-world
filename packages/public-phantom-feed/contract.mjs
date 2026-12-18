// A single, intentionally fixed public subject. The same pure projection runs in the local preview.
export function contract() {
  const repo = 'ashlrai/phantom';
  const run = 50177037388;
  const job = 154739757937;
  const head = '41d43461d7242b1d9e868a9ac1b7e9cb8786962d';
  const base = 'https://api.github.com/repos/' + repo;
  const subject = Object.freeze({
    repo, run, job, head, attempt: 1,
    api: base + '/actions/jobs/' + job,
    runUrl: base + '/actions/runs/' + run,
    page: 'https://github.com/' + repo + '/actions/runs/' + run + '/job/' + job,
    checkUrl: base + '/check-runs/' + job,
  });
  const horizon = 60_000;
  const timestamp = value => Number.isSafeInteger(value) && value > 0 && value <= 8_640_000_000_000_000;
  const schema = 'phantom-world.public-ci.v1';
  const unavailable = ['missing', 'rate-limited', 'forbidden', 'redirect', 'unavailable', 'invalid',
    'identity-mismatch', 'attempt-mismatch', 'head-mismatch', 'invalid-clock', 'stale'];
  const conclusions = ['success', 'failure', 'cancelled', 'skipped', 'timed_out', 'neutral',
    'action_required', 'startup_failure', 'stale'];
  const pending = ['requested', 'waiting', 'pending', 'queued', 'in_progress'];

  function empty(origin, observedAt, reason) {
    return { schema, origin, subject, observedAt, reason, responseAt: null, status: null,
      conclusion: null, createdAt: null, startedAt: null, completedAt: null, authority: 'none' };
  }

  function parseTime(value) {
    if (value === null) return null;
    const time = typeof value === 'string' ? Date.parse(value) : NaN;
    return timestamp(time) && new Date(time).toISOString().replace('.000Z', 'Z') === value ? time : NaN;
  }

  function consistent(row) {
    const { status, conclusion, createdAt, startedAt, completedAt, responseAt, observedAt } = row;
    if (!timestamp(responseAt) || responseAt > observedAt + 5000 ||
        !timestamp(createdAt) || createdAt > responseAt + 1000) return false;
    if (startedAt !== null && (!timestamp(startedAt) || startedAt < createdAt ||
        startedAt > responseAt + 1000)) return false;
    if (pending.includes(status)) {
      return conclusion === null && completedAt === null && (status !== 'in_progress' || startedAt !== null);
    }
    return status === 'completed' && conclusions.includes(conclusion) &&
      (conclusion !== 'success' || startedAt !== null) &&
      timestamp(completedAt) && completedAt >= (startedAt ?? createdAt) && completedAt <= responseAt + 1000;
  }

  function select(raw, observedAt, responseAt, origin) {
    const reject = reason => empty(origin, observedAt, reason);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return reject('invalid');
    if (raw.id !== job || raw.run_id !== run || raw.url !== subject.api ||
        raw.run_url !== subject.runUrl || raw.html_url !== subject.page ||
        raw.check_run_url !== subject.checkUrl) return reject('identity-mismatch');
    if (raw.run_attempt !== subject.attempt) return reject('attempt-mismatch');
    if (raw.head_sha !== head) return reject('head-mismatch');
    if (!timestamp(observedAt) || !timestamp(responseAt) || responseAt > observedAt + 5000)
      return reject('invalid-clock');
    if (observedAt - responseAt >= horizon) return reject('stale');
    const row = {
      ...empty(origin, observedAt, null), responseAt, status: raw.status, conclusion: raw.conclusion,
      createdAt: parseTime(raw.created_at), startedAt: parseTime(raw.started_at),
      completedAt: parseTime(raw.completed_at),
    };
    return consistent(row) ? row : reject('invalid');
  }

  function project(row, now) {
    const unknown = reason => ({ subject, state: 'unknown', reason, expiresAt: null,
      origin: null, observedAt: null, completedAt: null, authority: 'none' });
    if (!row || row.schema !== schema || row.authority !== 'none' ||
        !['github-public', 'exercise'].includes(row.origin) ||
        !Object.keys(subject).every(k => subject[k] === row.subject?.[k])) return unknown('invalid');
    if (!timestamp(now) || !timestamp(row.observedAt) || row.observedAt > now) return unknown('invalid-clock');
    const common = { ...unknown('invalid'), origin: row.origin, observedAt: row.observedAt };
    if (unavailable.includes(row.reason)) return { ...common, reason: row.reason };
    if (row.reason !== null || !consistent(row)) return common;
    const expiresAt = Math.min(row.observedAt, row.responseAt) + horizon;
    const view = { ...common, completedAt: row.completedAt, expiresAt };
    if (now >= expiresAt) return { ...view, reason: 'stale' };
    const state = row.status === 'completed' ? row.conclusion : row.status;
    return { ...view, state, reason: null };
  }
  return { subject, empty, select, project };
}
export const { subject, empty, select, project } = contract();
