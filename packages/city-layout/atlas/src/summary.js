// The cost model is synthetic and fixed. No score is based on agent time,
// player activity or the number of trials. Declined designs earn no benefit.
import { catalog } from './catalog.js';

export function impactLabel(scope, saved) {
  return scope === 'revision'
    ? saved + ' repeat inspection' + (saved === 1 ? '' : 's') + ' avoided'
    : saved + 's of retry wait saved';
}

export function spectatorBrief(state, id = state.reports.at(-1)?.district) {
  const report = state.reports.find(r => r.district === id);
  if (!report) return null;
  const name = key => state.districts.find(d => d.id === key).name;
  const route = report.kind === 'proposal' ? name(id)
    : (report.channel === 'phantom-rehearsal' ? 'Phantom rehearsal' : name(report.source)) + ' → ' + name(id);
  const { scope, after, impact, audit, accepted } = report;
  const goal = catalog.goals[scope];
  const what = accepted
    ? route + (scope === 'revision'
      ? ' reduced simulated repeat inspections from ' + impact.before + ' to ' + impact.after + '.'
      : ' cut simulated retry wait from ' + impact.before + 's to ' + impact.after + 's.')
    : route + ' declined a design with ' + after.unsafe + ' unsafe suggestion' + (after.unsafe === 1 ? '' : 's')
      + ' and ' + after.falseHolds + ' valid record' + (after.falseHolds === 1 ? '' : 's') + ' blocked.';
  const why = (accepted ? goal.why : 'Review requires an improvement without misrouting any case.')
    + ' Both designs ran ' + audit.before.checks + ' mandatory checks on the same eight cases.';
  return {
    what, why,
    unknown: 'Real savings, live worker state and adoption by Phantom remain unknown. Nothing was sent.'
  };
}
