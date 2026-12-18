// An allow-list projection. Raw objects never cross the HTTP boundary. The
// observer must be selected at process startup, independently of room members.
import { FRESH, timestamp } from './time.js';

const whole = (x) => Number.isSafeInteger(x) && x >= 0;
const count = (x) => whole(x) && x <= 100_000;
const label = (x) => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(x) && x !== 'UNKNOWN';
const sha = (x) => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x) && !/^0+$/.test(x);
const stages = ['queue_wait', 'lane_start', 'first_token', 'tool_dispatch', 'verify', 'merge'];
const object = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

function validSubject(s) {
  return (
    object(s) &&
    label(s.claimId) &&
    typeof s.repo === 'string' &&
    s.repo.split('/').length === 2 &&
    s.repo.split('/').every(label) &&
    typeof s.jobId === 'string' &&
    /^RQ-[A-Z0-9][A-Z0-9-]{2,80}$/.test(s.jobId) &&
    whole(s.attempt) &&
    s.attempt > 0 &&
    sha(s.head)
  );
}

export function claimProjection(r, subject, now) {
  const unknown = (reason, claimed = false) => ({ status: 'unknown', claimed, reason });
  if (
    !whole(now) ||
    !validSubject(subject) ||
    r?.schema !== 'fleet.claim-execution.v1' ||
    r.authority !== 'none' ||
    r.ledger !== 'known' ||
    !Array.isArray(r.rows) ||
    r.rows.length > 50
  ) {
    return unknown('No usable claim report.');
  }
  const stamp = timestamp(r.asOf);
  if (!(stamp <= now && now - stamp <= FRESH)) return unknown('Claim report stale or clock invalid.');
  const rows = r.rows.filter((row) => row?.claimId === subject.claimId);
  const item = rows[0];
  if (rows.length !== 1 || item.jobId !== subject.jobId || item.repo !== subject.repo) {
    return unknown('Missing or ambiguous claim for this job.');
  }
  if (!whole(item.expiresInSeconds) || item.expiresInSeconds <= (now - stamp) / 1000) {
    return unknown('Claim is expired or its lifetime is unknown.');
  }
  const validUntil = Math.min(stamp + FRESH + 1, stamp + item.expiresInSeconds * 1000);
  if (r.processes !== 'healthy') return unknown('Process observation unavailable.', true);
  if (item.state === 'CLAIMED_NO_WORKER' && item.worker === null) {
    return {
      status: 'claimed',
      claimed: true,
      reason: 'A claim exists. No matching worker was seen.',
      validUntil,
    };
  }
  const worker = item.worker;
  if (
    item.state !== 'RUNNING' ||
    !whole(worker?.pid) ||
    worker.pid === 0 ||
    !label(worker.lane) ||
    !label(worker.tier) ||
    !(worker.ageSeconds === null || whole(worker.ageSeconds))
  ) {
    return unknown('Execution is unconfirmed.', true);
  }
  return { status: 'running', claimed: true, reason: 'A fresh, matching process was observed.', validUntil };
}

export function capacityProjection(raw, now) {
  const unknown = { status: 'unknown', capacity: null };
  const n =
    raw?.schemaVersion === 1 && raw?.command === 'node readiness' && raw.readOnly === true
      ? raw.readiness
      : raw;
  const stamp = timestamp(n?.generatedAt);
  if (
    !whole(now) ||
    n?.schema !== 'phantom.node-readiness' ||
    n.schemaVersion !== 1 ||
    !(stamp <= now && now - stamp <= FRESH) ||
    !['ready', 'degraded', 'blocked'].includes(n.status) ||
    !Array.isArray(n.pools) ||
    n.pools.length > 64 ||
    !Array.isArray(n.blockers) ||
    !Array.isArray(n.grants) ||
    !Array.isArray(n.cli) ||
    !object(n.node)
  )
    return unknown;
  const cap = n.capacity;
  if (!count(cap?.lanes) || !count(cap.busy) || !count(cap.free) || cap.lanes !== cap.busy + cap.free)
    return unknown;
  let busy = 0,
    lanes = 0;
  for (const p of n.pools) {
    if (
      typeof p?.available !== 'boolean' ||
      !count(p.laneCapacity) ||
      !count(p.lanesBusy) ||
      p.lanesBusy > p.laneCapacity
    )
      return unknown;
    if (p.available) {
      busy += p.lanesBusy;
      lanes += p.laneCapacity;
    }
  }
  if (lanes !== cap.lanes || busy !== cap.busy) return unknown;
  return { status: n.status, capacity: { lanes, busy, free: lanes - busy }, validUntil: stamp + FRESH + 1 };
}

export function clockProjection(summary) {
  if (
    summary?.schema !== 'fleet.replay.v1' ||
    summary.known !== true ||
    !whole(summary.jobs) ||
    !Array.isArray(summary.stages) ||
    summary.stages.length !== stages.length
  )
    return null;
  const medians = {};
  for (const key of stages) {
    const entries = summary.stages.filter((s) => s?.stage === key);
    const s = entries[0];
    if (
      entries.length !== 1 ||
      !whole(s.jobs) ||
      s.jobs > summary.jobs ||
      !(s.jobs === 0 ? s.p50_ms === null : whole(s.p50_ms))
    )
      return null;
    medians[key] = s.p50_ms;
  }
  return { jobs: summary.jobs, medians };
}

const sameAttempt = (a, b) =>
  validSubject(a) && ['claimId', 'repo', 'jobId', 'attempt', 'head'].every((k) => a[k] === b[k]);

// A completed job no longer needs a live PID. Its signed history needs a
// contemporaneous RUNNING observation, then a passing check and a matching
// publication in order. Aggregate replay durations are never receipts.
function historicalWork(envelope, observed) {
  const { history, subject } = envelope;
  const invalid = {
    status: 'unknown',
    claimed: false,
    reason: 'Attempt history is incomplete or inconsistent.',
  };
  const run = history?.run,
    check = history?.check,
    pub = history?.publication;
  if (!sameAttempt(run?.subject, subject) || !sameAttempt(check?.subject, subject)) return invalid;
  const began = timestamp(run.startedAt),
    finished = timestamp(run.finishedAt);
  const seen = timestamp(run.report?.asOf),
    verified = timestamp(check.completedAt);
  if (
    !(began <= seen && seen <= finished && finished <= verified && verified <= observed) ||
    claimProjection(run.report, subject, seen).status !== 'running' ||
    check.required !== true ||
    check.head !== subject.head ||
    !whole(check.id) ||
    check.id === 0
  )
    return invalid;
  if (check.conclusion === 'failure')
    return { status: 'blocked', claimed: true, reason: 'The signed required check failed.' };
  if (check.conclusion !== 'success') return invalid;
  const passed = {
    status: 'checked',
    claimed: true,
    reason: 'Signed check passed. No matching merge receipt.',
    check: check.id,
  };
  if (pub == null) return passed;
  const merged = timestamp(pub.mergedAt);
  if (
    !sameAttempt(pub.subject, subject) ||
    pub.merged !== true ||
    !whole(pub.pr) ||
    pub.pr === 0 ||
    !sha(pub.commit) ||
    pub.commit === subject.head ||
    pub.head !== subject.head ||
    pub.checkId !== check.id ||
    !(verified <= merged && merged <= observed)
  )
    return invalid;
  return {
    ...passed,
    status: 'merged',
    commit: pub.commit,
    pr: pub.pr,
    reason: 'The configured observer attests that this checked revision merged.',
  };
}

export function unavailable(reason = 'No current observation.') {
  return {
    schema: 'world.mirror.v1',
    source: 'unavailable',
    authority: 'none',
    status: 'unknown',
    reason,
    nodes: [],
    clocks: null,
  };
}

export function projectObservation(value, now, signed = false) {
  if (
    value?.schema !== 'phantom-world.observe.v1' ||
    !['observation', 'exercise'].includes(value.kind) ||
    !whole(value.revision) ||
    value.revision === 0 ||
    !whole(now) ||
    !validSubject(value.subject) ||
    !Array.isArray(value.nodes) ||
    value.nodes.length > 2
  )
    return unavailable('Unsupported observation.');
  const observed = timestamp(value.observedAt);
  if (!(observed <= now && now - observed <= FRESH))
    return unavailable('Observation stale or clock invalid.');
  const attested = signed && value.kind === 'observation';
  const source = value.kind === 'exercise' ? 'exercise' : attested ? 'signed-observer' : 'unsigned-export';
  const nodes = [];
  for (const node of value.nodes) {
    if (node?.shareCapacity !== true) continue;
    if (![1, 2].includes(node.slot) || nodes.some((n) => n.slot === node.slot))
      return unavailable('Invalid node scope.');
    const snap = node.snapshot;
    const capacity =
      timestamp(snap?.readiness?.generatedAt ?? snap?.generatedAt) <= observed
        ? capacityProjection(snap, now)
        : { status: 'unknown', capacity: null };
    nodes.push({ slot: node.slot, ...capacity });
  }
  const current =
    timestamp(value.claimExecution?.asOf) <= observed
      ? claimProjection(value.claimExecution, value.subject, now)
      : { status: 'unknown', claimed: false, reason: 'Missing or future claim observation.' };
  const work = attested && value.history ? historicalWork(value, observed) : current;
  const until = observed + FRESH + 1;
  return {
    schema: 'world.mirror.v1',
    source,
    authority: 'none',
    revision: value.revision,
    observedAt: observed,
    attempt: value.subject.attempt,
    head: value.subject.head,
    ...work,
    validUntil: Math.min(until, work.validUntil ?? until),
    nodes,
    clocks: clockProjection(value.replay),
  };
}
