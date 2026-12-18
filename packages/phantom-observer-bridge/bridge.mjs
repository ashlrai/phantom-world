// Phantom observer bridge: turns the JSON that Phantom's own read-only verbs
// print into one scoped World sidecar (phantom-world.observe.v1).
//
// The bridge never invents a value. It copies the fields World reads from the
// upstream reports, drops everything else, and binds the job to a subject the
// host names explicitly. Attempt and head are the host's assertion: Phantom's
// claim report carries neither. The result is an unsigned host export.
import { projectObservation } from '../../server/phantom.js';
import { FRESH, timestamp } from '../../server/time.js';

export const SCHEMA = 'phantom-world.observe.v1';
export const MAX_BYTES = 256 * 1024;
export const VERBS = Object.freeze({
  claims: Object.freeze(['fleet', 'claim-execution', '--json']),
  node: Object.freeze(['node', 'readiness', '--json']),
  replay: Object.freeze(['fleet', 'replay', '--json']),
});

const LABEL = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const JOB = /^RQ-[A-Z0-9][A-Z0-9-]{2,80}$/;
const SHA = /^[a-f0-9]{40}$/;
const object = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const pick = (from, keys) => Object.fromEntries(keys.filter((k) => Object.hasOwn(from, k)).map((k) => [k, from[k]]));

export class BridgeError extends Error {}

/** Validate the host-named subject. Returns a fresh object or throws with every problem. */
export function bindSubject(input) {
  const problems = [];
  const s = object(input) ? input : {};
  if (!LABEL.test(s.claimId ?? '') || s.claimId === 'UNKNOWN') problems.push('claim id must be one safe label');
  if (!JOB.test(s.jobId ?? '')) problems.push('job must look like RQ-…');
  const parts = typeof s.repo === 'string' ? s.repo.split('/') : [];
  if (parts.length !== 2 || !parts.every((p) => LABEL.test(p) && p !== 'UNKNOWN'))
    problems.push('repo must be one owner/name pair');
  if (!Number.isSafeInteger(s.attempt) || s.attempt < 1) problems.push('attempt must be a positive integer');
  if (!SHA.test(s.head ?? '') || /^0+$/.test(s.head)) problems.push('head must be a full 40-character commit SHA');
  if (problems.length) throw new BridgeError('Invalid subject: ' + problems.join('; ') + '.');
  return { claimId: s.claimId, jobId: s.jobId, repo: s.repo, attempt: s.attempt, head: s.head };
}

/**
 * Keep the claim report's source states and only the subject's own row.
 * counts, reasons, note and framed describe the rest of the ledger and are
 * dropped. Rows are copied field by field from Phantom's output.
 */
export function scopeClaims(report, subject) {
  const notes = [];
  if (!object(report) || report.schema !== 'fleet.claim-execution.v1') {
    throw new BridgeError('Claim input is not a fleet.claim-execution.v1 report.');
  }
  const rows = Array.isArray(report.rows) ? report.rows.filter((r) => r?.claimId === subject.claimId) : [];
  if (report.ledger !== 'known') notes.push('Phantom reports the coordination ledger unavailable.');
  if (report.processes !== 'healthy') notes.push('Phantom reports the process table unavailable or stale.');
  if (rows.length === 0 && report.ledger === 'known') notes.push('No live claim ' + subject.claimId + ' in the ledger.');
  if (rows.length > 1) notes.push('Claim ' + subject.claimId + ' appears more than once.');
  for (const row of rows) {
    if (row.jobId !== subject.jobId) notes.push('Claim ' + subject.claimId + ' names job ' + row.jobId + ', not ' + subject.jobId + '.');
    if (row.repo !== subject.repo) {
      notes.push(
        typeof row.repo === 'string' && !row.repo.includes('/') && row.repo === subject.repo.split('/')[1]
          ? 'Phantom recorded the bare repo name ' + row.repo + '. World requires the exact owner/name and will show unknown.'
          : 'Claim repo ' + row.repo + ' differs from ' + subject.repo + '.',
      );
    }
  }
  const scoped = pick(report, ['schema', 'authority', 'asOf', 'ledger', 'processes']);
  scoped.rows = rows.map((row) => {
    const copy = pick(row, ['claimId', 'repo', 'jobId', 'state', 'expiresInSeconds']);
    copy.worker = object(row.worker) ? pick(row.worker, ['pid', 'lane', 'tier', 'ageSeconds']) : (row.worker ?? null);
    return copy;
  });
  return { report: scoped, notes };
}

/**
 * Accept the `phm node readiness --json` envelope or a raw snapshot. Remove
 * identity and free text, keep every status, count and array length World
 * reads. A `--write` envelope is refused because it is not a read-only report.
 */
export function redactReadiness(input) {
  let snap = input;
  if (object(input) && input.command === 'node readiness') {
    if (input.schemaVersion !== 1 || input.readOnly !== true || !object(input.readiness)) {
      throw new BridgeError('Node input is not a read-only `node readiness --json` envelope. Run it without --write.');
    }
    snap = input.readiness;
  }
  if (!object(snap) || snap.schema !== 'phantom.node-readiness' || snap.schemaVersion !== 1) {
    throw new BridgeError('Node input is not a phantom.node-readiness v1 snapshot.');
  }
  const list = (value, keys) => (Array.isArray(value) ? value.map((v) => (object(v) ? pick(v, keys) : {})) : value);
  return {
    schema: snap.schema,
    schemaVersion: snap.schemaVersion,
    generatedAt: snap.generatedAt,
    node: {},
    status: snap.status,
    grants: list(snap.grants, ['granted', 'required']),
    cli: list(snap.cli, ['status']),
    pools: list(snap.pools, ['available', 'laneCapacity', 'lanesBusy']),
    capacity: object(snap.capacity) ? pick(snap.capacity, ['lanes', 'busy', 'free']) : snap.capacity,
    blockers: list(snap.blockers, ['severity']),
  };
}

/** Keep the aggregate stage clocks. A summary from `--record` or an unknown ledger is dropped. */
export function scopeReplay(summary) {
  if (!object(summary) || summary.schema !== 'fleet.replay.v1') throw new BridgeError('Replay input is not fleet.replay.v1.');
  if (summary.recorded !== undefined && summary.recorded !== null) {
    throw new BridgeError('Replay was captured with --record. Capture it without recording.');
  }
  if (summary.known !== true) return { replay: null, notes: ['Phantom reports the jobs ledger unreadable.'] };
  const stages = Array.isArray(summary.stages)
    ? summary.stages.map((s) => (object(s) ? pick(s, ['stage', 'jobs', 'p50_ms']) : s))
    : summary.stages;
  return { replay: { schema: summary.schema, known: true, jobs: summary.jobs, stages }, notes: [] };
}

/** The next revision: never below the previous file, and tied to whole seconds so a restart moves forward. */
export function nextRevision(previous, observedAt) {
  const floor = Math.max(1, Math.floor(observedAt / 1000));
  return Number.isSafeInteger(previous) && previous >= floor ? previous + 1 : floor;
}

/** Read the revision of an earlier export, or null when there is none to continue. */
export function previousRevision(bytes) {
  try {
    const value = JSON.parse(bytes.toString('utf8'));
    return value?.schema === SCHEMA && Number.isSafeInteger(value.revision) && value.revision > 0 ? value.revision : null;
  } catch {
    return null;
  }
}

/**
 * Build one sidecar from parsed Phantom outputs. `nodes` maps slot 1 or 2 to
 * a node readiness output the host opted in. `observedAt` is the clock after
 * every input was read.
 */
export function buildObservation({ subject, claims, nodes = {}, replay, observedAt, revision }) {
  const bound = bindSubject(subject);
  if (!Number.isSafeInteger(observedAt) || observedAt < 0) throw new BridgeError('Invalid clock.');
  const notes = [];
  const scoped = scopeClaims(claims, bound);
  notes.push(...scoped.notes);
  const asOf = timestamp(scoped.report.asOf);
  if (!(asOf <= observedAt)) notes.push('The claim report time is missing or ahead of this clock.');
  else if (observedAt - asOf > FRESH) notes.push('The claim report is more than 60 seconds old. Capture it again.');
  for (const slot of Object.keys(nodes)) {
    if (slot !== '1' && slot !== '2') throw new BridgeError('Node slots are 1 and 2.');
  }
  const entries = [];
  for (const slot of [1, 2]) {
    if (nodes[slot] === undefined) continue;
    const snapshot = redactReadiness(nodes[slot]);
    const generated = timestamp(snapshot.generatedAt);
    if (!(generated <= observedAt)) notes.push('Node ' + slot + ' readiness time is missing or ahead of this clock.');
    else if (observedAt - generated > FRESH) notes.push('Node ' + slot + ' readiness is more than 60 seconds old.');
    entries.push({ slot, shareCapacity: true, snapshot });
  }
  let clocks = null;
  if (replay !== undefined) {
    const r = scopeReplay(replay);
    clocks = r.replay;
    notes.push(...r.notes);
  }
  const value = {
    schema: SCHEMA,
    kind: 'observation',
    revision,
    observedAt: new Date(observedAt).toISOString(),
    subject: bound,
    claimExecution: scoped.report,
    nodes: entries,
    ...(clocks ? { replay: clocks } : {}),
  };
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  if (bytes.length > MAX_BYTES) throw new BridgeError('Export exceeds 256 KiB.');
  return { value, bytes, notes, projection: projectObservation(value, observedAt, false) };
}

/** One line describing what World will display for this export at its own clock. */
export function describe(projection) {
  if (projection.source === 'unavailable') return 'World will show: unavailable · ' + projection.reason;
  const parts = ['World will show: ' + projection.status, projection.reason];
  for (const n of projection.nodes) {
    parts.push('node ' + n.slot + ' ' + n.status + (n.capacity ? ' ' + n.capacity.busy + '/' + n.capacity.lanes + ' busy' : ''));
  }
  if (projection.clocks) parts.push('clocks from ' + projection.clocks.jobs + ' jobs');
  return parts.join(' · ');
}
