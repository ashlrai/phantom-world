import { layoutCity, toMap2D } from '../../src/index.js';
import { catalog, lock } from './catalog.js';
import { verifyCatalog } from './provenance.js';
import { expect, practice, blindReview, rulesFor } from './judge.js';
import { independentlyReplay } from './independent.js';

export { readPublicCheck } from './provenance.js';
export const DEFAULT_SEED = lock({ version: 1, value: 'forge' });
export const limits = catalog.limits;
export const criteria = catalog.criteria;
export const scopes = catalog.scopes;
export const goals = catalog.goals;

function projection() {
  const projects = catalog.districts.map(d => {
    const check = d.scope === 'revision';
    return {
      id: d.id, revision: d.revision,
      evidence: [{
        id: 'drill-' + d.id, stage: scopes[d.scope].station, revision: check ? d.prior : d.revision,
        freshness: check ? 'current' : 'stale', state: check ? 'passed' : 'running', causeId: null
      }]
    };
  });
  const links = projects.slice(1).map(({ id }, i) => ({
    from: projects[i].id, to: id, evidenceId: 'route-' + (i + 1)
  }));
  return { version: 1, origin: 'rehearsal', sourceId: catalog.sourceId, freshness: 'current', projects, links };
}

const find = id => catalog.districts.find(d => d.id === id);

function plainRecord(value) {
  return value && typeof value === 'object' && [null, Object.prototype].includes(Object.getPrototypeOf(value));
}

function ownData(obj, field) {
  const d = Object.getOwnPropertyDescriptor(obj, field);
  return Boolean(d?.enumerable && Object.hasOwn(d, 'value'));
}

function shape(obj, names) {
  expect(plainRecord(obj) && Reflect.ownKeys(obj).length === names.length
    && names.every(key => ownData(obj, key)), 'Unexpected fields in local action or replay');
}

const fields = new Map([
  ['visit', ['district']], ['inspect', []], ['start', ['variant']], ['trial', ['rules']],
  ['enroll', ['project']], ['pick', ['trial']], ['propose', []], ['reuse', ['blueprint']],
  ['offer', ['blueprint', 'destination']], ['review-offer', ['proposal']],
  ['reproduce', ['proposal']], ['reuse-phantom', ['proposal']], ['return', []]
]);

// A player can choose a known destination, deck or rule, never the outcome.
function actionOf(input, district) {
  expect(plainRecord(input) && ownData(input, 'type') && fields.has(input.type), 'Unknown local action');
  const type = input.type;
  shape(input, ['type', ...fields.get(type)]);
  if (type === 'visit') {
    expect(find(input.district), 'Unknown district');
    return { type, district: input.district };
  }
  if (type === 'enroll') {
    expect(district && input.project === catalog.projects[district.id], 'Only the selected sample project can be enrolled');
    return { type, project: input.project };
  }
  if (type === 'pick') {
    expect(Number.isSafeInteger(input.trial) && input.trial >= 1 && input.trial <= limits.trials, 'Invalid trial number');
    return { type, trial: input.trial };
  }
  if (type === 'start') {
    expect(district && scopes[district.scope].variants.some(([id]) => id === input.variant), 'Unknown practice deck');
    return { type, variant: input.variant };
  }
  if (type === 'trial') {
    expect(district, 'Select a district');
    return { type, rules: rulesFor(district.scope, input.rules) };
  }
  if (type === 'reuse' || type === 'offer') {
    expect(typeof input.blueprint === 'string' && input.blueprint.length <= 96, 'Invalid blueprint');
    if (type === 'offer') {
      expect(input.destination === 'phantom-rehearsal', 'Only a fictional Phantom rehearsal is available');
      return { type, blueprint: input.blueprint, destination: input.destination };
    }
    return { type, blueprint: input.blueprint };
  }
  if (fields.get(type)[0] === 'proposal') {
    expect(['phantom-revision', 'phantom-presence'].includes(input.proposal), 'Unknown Phantom proposal');
    return { type, proposal: input.proposal };
  }
  return { type };
}

function review(state, district, rules, sourceBlueprint, shared = false) {
  expect(!state.reports.some(r => r.district === district.id), 'District review already used');
  const result = blindReview(district, rules);
  const kind = sourceBlueprint ? 'transfer' : 'proposal';
  const code = 'bp/1/' + state.seed.value + '/' + district.id;
  const report = {
    kind, origin: 'synthetic', authority: 'game-only',
    channel: shared ? 'phantom-rehearsal' : 'my-factory',
    district: district.id, scope: district.scope,
    source: shared ? 'phantom' : sourceBlueprint?.district ?? district.id,
    blueprint: sourceBlueprint?.id ?? (result.accepted ? code : null),
    rules, reviewDigest: state.provenance.reviewDigest, ...result
  };
  const blueprints = state.blueprints.slice();
  if (kind === 'proposal' && report.accepted) {
    blueprints.push({
      id: code, district: district.id, scope: district.scope, rules,
      criteria: report.criteria, origin: report.origin, authority: report.authority
    });
  }
  return { ...state, phase: 'report', blueprints, reports: [...state.reports, report] };
}

// The offer is a new, synthetic rule-only copy. The original blueprint and the
// player's sample repository list never become part of the proposed payload.
function workshop(state, action) {
  expect(['map', 'report'].includes(state.phase), 'Return to the Atlas before opening the workshop');
  const { proposals } = state;
  if (action.type === 'offer') {
    const b = state.blueprints.find(item => item.id === action.blueprint);
    expect(b, 'Only an earned private blueprint can be offered');
    const id = 'phantom-' + b.scope;
    expect(!proposals.some(p => p.id === id), 'This pattern already has a Phantom proposal');
    const copy = { origin: 'synthetic', criteria: b.criteria, scope: b.scope, rules: [...b.rules] };
    const proposal = { id, copy, status: 'offered', review: null, independentMatch: null };
    return { ...state, proposals: [...proposals, proposal] };
  }
  const p = proposals.find(item => item.id === action.proposal);
  expect(p, 'No opt-in proposal for this pattern');
  let next;
  if (action.type === 'review-offer') {
    expect(p.status === 'offered', 'This proposal has already been reviewed');
    const result = blindReview({ id: p.id, scope: p.copy.scope }, p.copy.rules);
    next = { ...p, status: result.accepted ? 'reviewed' : 'declined', review: result };
  } else {
    expect(p.status === 'reviewed', 'An accepted Phantom review is required before replay');
    const match = independentlyReplay(p.copy, p.review);
    next = { ...p, status: match ? 'ready' : 'declined', independentMatch: match };
  }
  return { ...state, proposals: proposals.map(item => item === p ? next : item) };
}

function step(state, action) {
  const { phase, selected, plans, reports } = state;
  const d = find(selected);
  const plan = plans.find(p => p.district === selected);
  const unused = !reports.some(r => r.district === selected);
  const local = state.enrolled.includes(catalog.projects[selected]);
  switch (action.type) {
    case 'visit':
      expect(phase === 'map', 'Return to the map before traveling');
      return { ...state, phase: 'dossier', selected: action.district };
    case 'inspect':
      expect(phase === 'dossier', 'Open the district record first');
      return { ...state, phase: unused ? 'brief' : 'report' };
    case 'enroll':
      expect(phase === 'brief' && unused && !local, 'Inspect an unenrolled sample first');
      return { ...state, enrolled: [...state.enrolled, action.project] };
    case 'start': {
      expect(phase === 'brief' && unused, 'Read the district record before rehearsing');
      expect(local, 'Enroll this sample in your factory first');
      expect(!plan || plan.variant === action.variant, 'A practice deck is already bound to this district');
      const next = plan ?? { district: selected, variant: action.variant, trials: [], picked: 0 };
      return { ...state, phase: 'bench', plans: plan ? plans : [...plans, next] };
    }
    case 'trial': {
      expect(phase === 'bench' && plan && unused, 'Open an unused rehearsal');
      expect(plan.trials.length < limits.trials, 'Rehearsal budget spent');
      const key = action.rules.join('/');
      expect(!plan.trials.some(t => t.rules.join('/') === key), 'That combination was already tested');
      const { score } = practice(d, state.seed, plan.variant, action.rules);
      const next = { ...plan, trials: [...plan.trials, { rules: action.rules, score }], picked: plan.trials.length + 1 };
      return { ...state, plans: plans.map(p => p === plan ? next : p) };
    }
    case 'pick': {
      expect(phase === 'bench' && plan && action.trial <= plan.trials.length, 'Only completed trials can be selected');
      return { ...state, plans: plans.map(p => p === plan ? { ...p, picked: action.trial } : p) };
    }
    case 'propose':
      expect(phase === 'bench' && plan?.trials.length && unused, 'Test a design before proposing it');
      return review(state, d, plan.trials[plan.picked - 1].rules, null);
    case 'reuse': {
      expect(phase === 'brief' && unused, 'Inspect an unreviewed destination');
      expect(local, 'Private blueprints require an enrolled sample');
      const blueprint = state.blueprints.find(b => b.id === action.blueprint);
      expect(blueprint, 'Blueprint was not earned on this journey');
      expect(blueprint.district !== selected && blueprint.scope === d.scope
        && blueprint.criteria === criteria.version, 'Incompatible blueprint scope');
      // This makes the transfer an independent first look at the target district.
      expect(!plan?.trials.length, 'Transfer requires a district without local trials');
      return review(state, d, blueprint.rules, blueprint);
    }
    case 'offer':
    case 'review-offer':
    case 'reproduce':
      return workshop(state, action);
    case 'reuse-phantom': {
      expect(phase === 'brief' && unused && !local, 'Use a fresh district outside your factory');
      const p = state.proposals.find(item => item.id === action.proposal);
      expect(p?.status === 'ready' && p.independentMatch, 'Review and independent replay are required');
      expect(p.copy.scope === d.scope, 'Incompatible Phantom pattern');
      return review(state, d, p.copy.rules, p, true);
    }
    case 'return':
      expect(phase !== 'map', 'Already on the map');
      return { ...state, phase: 'map', selected: null };
    default:
      throw new TypeError('Unknown local action');
  }
}

export function currentPractice(state) {
  const plan = state.plans.find(p => p.district === state.selected);
  expect(state.phase === 'bench' && plan, 'No open rehearsal');
  return lock(practice(find(state.selected), state.seed, plan.variant, plan.trials[plan.picked - 1]?.rules));
}

export function compatibleTargets(state, blueprintId) {
  const blueprint = state.blueprints.find(b => b.id === blueprintId);
  if (!blueprint) return [];
  return state.districts.filter(d => d.id !== blueprint.district && d.scope === blueprint.scope
    && !state.reports.some(r => r.district === d.id)
    && !state.plans.some(p => p.district === d.id && p.trials.length)).map(d => d.id);
}

export function sharedTargets(state, proposalId) {
  const p = state.proposals.find(item => item.id === proposalId);
  if (p?.status !== 'ready' || !p.independentMatch) return [];
  return state.districts.filter(d => d.scope === p.copy.scope && !state.enrolled.includes(d.project)
    && !state.reports.some(r => r.district === d.id)).map(d => d.id);
}

export async function openAtlas(seed = DEFAULT_SEED) {
  // Validate and detach externally supplied seed before crossing an await.
  const city = layoutCity(projection(), seed);
  const provenance = await verifyCatalog();
  const map = toMap2D(city);
  const districts = map.districts.map(view => {
    const d = find(view.id);
    return {
      ...d, project: catalog.projects[d.id], row: view.row, column: view.column, x: view.x, y: view.y,
      record: view.stops.find(s => s.stage === scopes[d.scope].station)
    };
  });
  let state = lock({
    version: catalog.version, seed: city.seed, provenance, phase: 'map', selected: null,
    districts, rails: map.rails, width: map.width, height: map.height,
    enrolled: [], plans: [], reports: [], blueprints: [], proposals: []
  });
  const events = [];
  return Object.freeze({
    read() { return state; },
    act(input) {
      expect(events.length < limits.events, 'Journey action limit reached');
      const action = lock(actionOf(input, find(state.selected)));
      const next = lock(step(state, action));
      events.push(action);
      state = next;
      return state;
    },
    journal() {
      return lock({
        version: state.version, seed: state.seed, origin: 'synthetic',
        fixtureDigest: provenance.digest, events: events.slice()
      });
    }
  });
}

// Replay from choices only. Recompute the entire ledger, never import receipts.
export async function replayAtlas(journal) {
  shape(journal, ['version', 'seed', 'origin', 'fixtureDigest', 'events']);
  const { version, seed, origin, fixtureDigest, events } = journal;
  expect(version === catalog.version && origin === 'synthetic', 'Unsupported replay scope');
  expect(Array.isArray(events) && Object.getPrototypeOf(events) === Array.prototype
    && events.length <= limits.events && Reflect.ownKeys(events).length === events.length + 1, 'Invalid event list');
  // Snapshot canonical scalar fields and bounded rule arrays before verification
  // yields. A caller changing its log in the meantime cannot alter this replay.
  let destination;
  const choices = [];
  for (let i = 0; i < events.length; i++) {
    expect(ownData(events, i), 'Invalid event');
    const action = actionOf(events[i], destination);
    if (action.type === 'visit') destination = find(action.district);
    if (action.type === 'return') destination = undefined;
    choices.push(action);
  }
  const session = await openAtlas(seed);
  expect(fixtureDigest === session.read().provenance.digest, 'Replay fixture mismatch');
  for (const action of choices) session.act(action);
  return session;
}
