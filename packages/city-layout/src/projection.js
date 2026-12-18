// Projection approval, public redaction and evidence verification belong upstream.
// Accept a small data vocabulary only. In particular, never copy arbitrary fields.
export const LIMITS = Object.freeze({ projects: 256, links: 1024, id: 64, inputBytes: 524288 });
export const STAGES = Object.freeze([
  'switchyard', 'workshop', 'test-track', 'evidence-gate', 'release-beacon'
]);
const STATES = [
  ['queued', 'claimed'],
  ['running', 'finished', 'failed'],
  ['running', 'passed', 'failed'],
  ['held', 'open'],
  ['held', 'published']
];
const FRESHNESS = ['current', 'stale', 'unknown'];
const ID = /^[a-z0-9][a-z0-9._-]*$/;
export const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function requireValue(ok, field) {
  if (!ok) throw new TypeError('Invalid city projection at ' + field);
}

function dataProperty(obj, key) {
  const d = Object.getOwnPropertyDescriptor(obj, key);
  return d && d.enumerable && Object.hasOwn(d, 'value');
}

export function record(obj, fields, field) {
  requireValue(obj !== null && typeof obj === 'object'
    && [Object.prototype, null].includes(Object.getPrototypeOf(obj))
    && Reflect.ownKeys(obj).length === fields.length
    && fields.every(k => dataProperty(obj, k)), field);
}

export function list(value, max, field) {
  requireValue(Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype
    && value.length <= max && Reflect.ownKeys(value).length === value.length + 1, field);
  for (let i = 0; i < value.length; i++) requireValue(dataProperty(value, i), field);
}

export function id(value, field) {
  requireValue(typeof value === 'string' && value.length <= LIMITS.id && ID.test(value), field);
  return value;
}

function unique(seen, value, field) {
  id(value, field);
  requireValue(!seen.has(value), field);
  seen.add(value);
}

export function readSeed(input) {
  record(input, ['version', 'value'], 'seed');
  requireValue(input.version === 1, 'seed.version');
  return { version: 1, value: id(input.value, 'seed.value') };
}

export function readProjection(input) {
  record(input, ['version', 'origin', 'sourceId', 'freshness', 'projects', 'links'], 'root');
  const { version, origin, sourceId, freshness } = input;
  requireValue(version === 1, 'version');
  requireValue(['public', 'rehearsal'].includes(origin), 'origin');
  id(sourceId, 'sourceId');
  requireValue(FRESHNESS.includes(freshness), 'freshness');
  list(input.projects, LIMITS.projects, 'projects');
  list(input.links, LIMITS.links, 'links');
  const ids = new Set(), evidenceIds = new Set(), edges = new Set();
  const projects = input.projects.map(p => {
    record(p, ['id', 'revision', 'evidence'], 'project');
    unique(ids, p.id, 'project.id');
    if (p.revision !== null) id(p.revision, 'project.revision');
    list(p.evidence, STAGES.length, 'project.evidence');
    const stages = new Map();
    for (const fact of p.evidence) {
      record(fact, ['id', 'stage', 'revision', 'state', 'freshness', 'causeId'], 'fact');
      unique(evidenceIds, fact.id, 'fact.id');
      const index = STAGES.indexOf(fact.stage);
      requireValue(index >= 0 && !stages.has(index), 'fact.stage');
      requireValue(STATES[index].includes(fact.state), 'fact.state');
      requireValue(FRESHNESS.includes(fact.freshness), 'fact.freshness');
      id(fact.revision, 'fact.revision');
      if (fact.causeId !== null) id(fact.causeId, 'fact.causeId');
      stages.set(index, fact);
    }

    // Canonical station order also makes cause validation acyclic and independent
    // of input order. A cause must refer to an earlier station in this district.
    const earlier = new Map();
    const signals = STAGES.map((stage, index) => {
      const fact = stages.get(index);
      const reason = !fact ? 'missing'
        : freshness !== 'current' ? 'source-' + freshness
        : fact.freshness !== 'current' ? 'evidence-' + fact.freshness
        : p.revision === null ? 'revision-unknown'
        : fact.revision !== p.revision ? 'revision-mismatch'
        : null;
      let causeId = null;
      if (fact && fact.causeId !== null) {
        const parent = earlier.get(fact.causeId);
        requireValue(parent && parent.revision === fact.revision, 'fact.causeId');
        if (!reason && !parent.reason) causeId = fact.causeId;
      }
      const signal = {
        stage,
        state: reason ? 'unknown' : fact.state,
        reason,
        evidenceId: fact?.id ?? null,
        revision: fact?.revision ?? null,
        freshness: fact?.freshness ?? null,
        causeId
      };
      if (fact) earlier.set(fact.id, signal);
      return signal;
    });
    return { id: p.id, revision: p.revision, signals };
  }).sort((a, b) => compare(a.id, b.id));

  const links = input.links.map(link => {
    record(link, ['from', 'to', 'evidenceId'], 'link');
    const { from, to, evidenceId } = link;
    requireValue(ids.has(from) && ids.has(to), 'link.endpoints');
    const key = from + '/' + to;
    requireValue(!edges.has(key), 'link.duplicate');
    edges.add(key);
    unique(evidenceIds, evidenceId, 'link.evidenceId');
    return { from, to, evidenceId };
  }).sort((a, b) => compare(a.from, b.from) || compare(a.to, b.to));
  return { version, origin, sourceId, freshness, projects, links };
}

export function parseProjectionJSON(text) {
  requireValue(typeof text === 'string' && text.length <= LIMITS.inputBytes
    && new TextEncoder().encode(text).length <= LIMITS.inputBytes, 'inputBytes');
  let value;
  try { value = JSON.parse(text); }
  catch { throw new TypeError('Invalid city projection JSON'); }
  readProjection(value);
  return value;
}
