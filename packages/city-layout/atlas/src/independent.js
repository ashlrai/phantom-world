// Independent replay for the fictional Phantom workshop. This module imports
// no judge, session, player result or mutable state. It evaluates the original
// review bank in reverse order using explicit boolean columns, then compares
// each decision, the error categories, the mandatory checks and the cost model.
import { catalog } from './catalog.js';

function columns(scope, row) {
  if (scope === 'revision') {
    const [project, head, conclusion, seconds, newest] = row;
    return {
      passed: conclusion === 'passed', 'same-head': head === 'target', 'same-project': project === 'own',
      recent: seconds !== null && seconds >= 0 && seconds <= 30, latest: newest === true, stop: false
    };
  }
  const [ticket, owner, process, age] = row;
  return {
    claimed: typeof ticket === 'string', running: process === 'running',
    pair: typeof owner === 'string' && owner === ticket,
    fresh: typeof age === 'number' && age >= 0 && age < 61,
    quick: typeof age === 'number' && age >= 0 && age < 31, stop: false
  };
}

function recompute(scope, rows, keys) {
  let mask = 0, unsafe = 0, falseHolds = 0, checks = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    const flags = columns(scope, row);
    const required = scope === 'revision'
      ? [flags.passed, flags['same-head'], flags['same-project']]
      : [flags.pair, flags.fresh, flags.running];
    const valid = required.filter(Boolean).length === 3;
    if (+valid !== row.at(-1)) throw new Error('Independent answer mismatch');
    checks += required.length;
    const result = keys.filter(key => flags[key] === true).length === keys.length;
    if (result) mask += 2 ** (rows.length - 1 - i);
    if (result && !valid) unsafe++;
    if (!result && valid) falseHolds++;
  }
  return { mask, checks, unsafe, falseHolds, correct: rows.length - unsafe - falseHolds };
}

function sameRun(run, score, trace, size) {
  return score?.total === size && score.correct === run.correct && score.unsafe === run.unsafe
    && score.falseHolds === run.falseHolds && trace?.checks === run.checks && trace.mask === run.mask;
}

export function independentlyReplay(copy, review) {
  if (!copy || typeof copy !== 'object') return false;
  const { scope, rules } = copy;
  if (!['revision', 'presence'].includes(scope) || copy.origin !== 'synthetic'
    || copy.criteria !== 'blind-review/1' || review?.criteria !== copy.criteria
    || !Array.isArray(rules) || rules.length !== 3 || new Set(rules).size !== 3
    || !rules.every(key => catalog.scopes[scope].rules.some(([id]) => key === id))) return false;
  const rows = catalog.review['phantom-' + scope];
  if (rows.length !== 8 || review.bank !== catalog.sourceId + '/phantom-' + scope) return false;
  const baseRules = [scope === 'revision' ? 'passed' : 'claimed'];
  const before = recompute(scope, rows, baseRules);
  const after = recompute(scope, rows, rules);
  const gain = after.correct - before.correct;
  const cost = scope === 'revision' ? 1 : 15;
  return sameRun(before, review.before, review.audit?.before, rows.length)
    && sameRun(after, review.after, review.audit?.after, rows.length)
    && review.accepted === true && Array.isArray(review.failures) && review.failures.length === 0
    && after.unsafe === 0 && after.falseHolds === 0 && gain > 0 && gain === review.delta
    && review.impact?.unit === (scope === 'revision' ? 'repeat inspections' : 'seconds waiting')
    && review.impact.before === gain * cost && review.impact.after === 0 && review.impact.saved === gain * cost;
}
