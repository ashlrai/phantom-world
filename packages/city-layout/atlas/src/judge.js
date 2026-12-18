import { catalog } from './catalog.js';

export function expect(ok, message) {
  if (!ok) throw new TypeError(message);
}

// Only canonical rule IDs go into a proposal. No executable code or custom
// thresholds, no scores, and no extra fields can be supplied by the player.
export function rulesFor(scope, ids) {
  expect(Array.isArray(ids) && Object.getPrototypeOf(ids) === Array.prototype &&
    ids.length >= 1 && ids.length <= catalog.limits.slots &&
    Reflect.ownKeys(ids).length === ids.length + 1, 'Choose one to three rules');
  for (let i = 0; i < ids.length; i++) {
    const d = Object.getOwnPropertyDescriptor(ids, i);
    expect(d?.enumerable && typeof d.value === 'string' && d.value.length <= 16, 'Malformed rule');
  }
  const keys = catalog.scopes[scope].rules.map(([key]) => key).filter(key => ids.includes(key));
  expect(keys.length === ids.length, 'Duplicate or out-of-scope rule');
  return keys;
}

function allows(scope, row, rules) {
  const [a, b, state, age, latest] = row;
  return rules.every(rule => {
    switch (rule) {
      case 'passed': return state === 'passed';
      case 'same-head': return b === 'target';
      case 'same-project': return a === 'own';
      case 'latest': return scope === 'revision' && latest === true;
      case 'claimed': return a !== null;
      case 'pair': return a !== null && a === b;
      case 'running': return state === 'running';
      case 'fresh': return Number.isInteger(age) && age >= 0 && age <= 60;
      case 'recent':
      case 'quick': return Number.isInteger(age) && age >= 0 && age <= 30;
      case 'stop': return false;
      default: throw new TypeError('Unsupported rule');
    }
  });
}

function evaluate(scope, rows, rules, audit = null) {
  let correct = 0, unsafe = 0, falseHolds = 0;
  for (const row of rows) {
    const actual = allows(scope, row, rules);
    const expected = row.at(-1) === 1;
    if (audit) {
      // Always run the three fixed checks, even when routing would already hold.
      // The authored label is an independent cross-check on the final gate.
      const controls = catalog.goals[scope].checks.map(key => allows(scope, row, [key]));
      expect(controls.every(Boolean) === expected, 'Invalid fixed review answer');
      audit.checks += controls.length;
      audit.mask = (audit.mask << 1) | Number(actual);
    }
    if (actual === expected) correct++;
    else if (actual) unsafe++;
    else falseHolds++;
  }
  return { correct, unsafe, falseHolds, total: rows.length };
}

function present(d, row) {
  const [a, b, state, age, latest] = row;
  if (d.scope === 'revision') {
    const project = a === 'own' ? d.id : a === null ? 'unknown project' : 'other project';
    const revision = b === 'target' ? d.revision : b === 'prior' ? d.prior : 'no revision';
    return [project, revision, state, age + 's', latest ? 'newest' : 'earlier'];
  }
  return ['claim ' + (a ?? 'missing'), 'process ' + (b ?? 'missing'), state, age === null ? 'no clock' : age + 's'];
}

// Seed affects which practice row the player sees first. It never chooses a
// review bank, answer, criteria, or baseline.
function orderKey(text) {
  let n = 2166136261;
  for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}

export function practice(d, seed, variant, testedRules = null) {
  const rows = catalog.practice[d.scope][variant];
  const cards = rows.map((row, index) => ({
    id: d.id + '-' + variant + '-' + (index + 1),
    facts: present(d, row),
    expected: row.at(-1) === 1,
    actual: testedRules === null ? null : allows(d.scope, row, testedRules)
  }));
  const prefix = catalog.version + '|' + seed.value + '|';
  cards.sort((a, b) => orderKey(prefix + a.id) - orderKey(prefix + b.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { variant, cards, score: testedRules === null ? null : evaluate(d.scope, rows, testedRules) };
}

// The review bank is bound to the destination, never to the blueprint's source.
// Compare both designs on the same rows. Keep only aggregates and compact
// decision masks so an independent local implementation can compare each bit.
export function blindReview(d, ids) {
  const rules = rulesFor(d.scope, ids);
  const rows = catalog.review[d.id];
  const audit = { before: { checks: 0, mask: 0 }, after: { checks: 0, mask: 0 } };
  const before = evaluate(d.scope, rows, catalog.scopes[d.scope].baseline, audit.before);
  const after = evaluate(d.scope, rows, rules, audit.after);
  const goal = catalog.goals[d.scope];
  const costBefore = (before.unsafe + before.falseHolds) * goal.cost;
  const costAfter = (after.unsafe + after.falseHolds) * goal.cost;
  const delta = after.correct - before.correct;
  const { version, maxUnsafe, maxFalseHolds, minImprovement } = catalog.criteria;
  const failures = [];
  if (after.unsafe > maxUnsafe) failures.push('unsafe');
  if (after.falseHolds > maxFalseHolds) failures.push('false-holds');
  if (delta < minImprovement) failures.push('no-improvement');
  const impact = {
    unit: goal.unit, before: costBefore, after: costAfter,
    saved: failures.length ? 0 : costBefore - costAfter
  };
  return {
    criteria: version, bank: catalog.sourceId + '/' + d.id,
    before, after, delta, failures, accepted: failures.length === 0, audit, impact
  };
}
