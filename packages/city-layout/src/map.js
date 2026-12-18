import { requireValue } from './projection.js';

const NAMES = new Map([
  ['switchyard', 'Switchyard'],
  ['workshop', 'Workshop'],
  ['test-track', 'Test track'],
  ['evidence-gate', 'Evidence gate'],
  ['release-beacon', 'Release beacon']
]);
const REASONS = new Map([
  ['missing', 'no evidence'],
  ['source-stale', 'stale projection'],
  ['source-unknown', 'projection freshness unknown'],
  ['evidence-stale', 'stale evidence'],
  ['evidence-unknown', 'evidence freshness unknown'],
  ['revision-unknown', 'target revision unknown'],
  ['revision-mismatch', 'different revision']
]);

const xy = p => ({ x: p.x, y: p.z });

/** A complete, unculled, north-up 2D plan with plain-text equivalents. */
export function toMap2D(city) {
  const { source, bounds } = city;
  const sourceLabel = source.origin + ' / ' + source.sourceId + ' / ' + source.freshness;
  const adjacency = new Map();
  for (const d of city.districts) for (const s of d.stops) adjacency.set(s.id, []);
  const paths = city.walkways.map(walk => {
    const { kind, from, to } = walk;
    adjacency.get(from).push({ kind, to });
    if (from !== to) adjacency.get(to).push({ kind, to: from });
    return { kind, from, to, points: walk.points.map(xy) };
  });

  const causes = [];
  const districts = city.districts.map(d => {
    const facts = new Map(d.stops.filter(s => s.evidenceId).map(s => [s.evidenceId, s]));
    const label = d.id + ' at row ' + (d.row + 1) + ', column ' + (d.column + 1)
      + (d.cycle === null ? '' : '. Dependency cycle ' + d.cycle);
    const stops = d.stops.map(s => {
      const name = NAMES.get(s.stage);
      const cause = facts.get(s.causeId);
      if (cause) causes.push({
        from: cause.id, to: s.id, causeId: cause.evidenceId, evidenceId: s.evidenceId
      });
      const status = s.state + (s.reason ? ' (' + REASONS.get(s.reason) + ')' : '');
      const reference = s.evidenceId ? '. Evidence ' + s.evidenceId + ' on ' + s.revision : '';
      const causeLabel = cause ? NAMES.get(cause.stage) + ' ' + cause.state + ' (' + cause.evidenceId + ')' : null;
      const summary = name + ' ' + status + reference + (causeLabel ? '. Reported cause was ' + causeLabel : '') + '.';
      return {
        id: s.id, ...xy(s), stage: s.stage, name, state: s.state, status, summary, causeLabel,
        reason: s.reason, freshness: s.freshness,
        evidenceId: s.evidenceId, causeId: s.causeId, revision: s.revision,
        neighbors: adjacency.get(s.id)
      };
    });
    return { id: d.id, ...xy(d), row: d.row, column: d.column, label, revision: d.revision, stops };
  });
  const rails = city.rails.map(r => ({
    from: r.from, to: r.to, evidenceId: r.evidenceId, freshness: r.freshness,
    cycle: r.cycle, points: r.points.map(xy),
    label: r.from + ' to ' + r.to + (r.cycle ? ' (cycle)' : '')
      + '. Link ' + r.evidenceId + ' in ' + source.freshness + ' projection.'
  }));
  return {
    frame: city.frame, geometryOrigin: city.geometryOrigin, source: { ...source },
    sourceLabel, width: bounds.width, height: bounds.depth,
    legend: 'North is up. Walking paths are generated. Raised rails represent supplied dependencies, upstream to downstream.',
    districts, paths, rails, causes
  };
}

/** A linear alternative for screen readers, small terminals and plain-text exports. */
export function describeCity(city) {
  const map = toMap2D(city);
  const lines = [map.sourceLabel, map.legend];
  if (!map.districts.length) lines.push('No projected districts.');
  for (const district of map.districts) {
    lines.push('', district.label + '. Target ' + (district.revision ?? 'unknown') + '.');
    for (const stop of district.stops) {
      lines.push(stop.summary + ' East ' + stop.x + ', south ' + stop.y + '.');
      lines.push('Walk ' + stop.neighbors.map(n => n.kind + ' to ' + n.to).join(', ') + '.');
    }
  }
  lines.push('', 'Dependency links (' + map.rails.length + ')');
  for (const rail of map.rails) lines.push(rail.label);
  return lines.join('\n');
}

// Breadth-first traversal minimizes walkway hops. Ties follow canonical path order.
// Only pedestrian paths are traversable. A dependency never invents a shortcut.
export function walkingRoute(city, from, to) {
  const adjacency = new Map();
  for (const d of city.districts) for (const s of d.stops) adjacency.set(s.id, []);
  requireValue(adjacency.has(from) && adjacency.has(to), 'route.station');
  for (const walk of city.walkways) {
    adjacency.get(walk.from).push({ to: walk.to, walk, reverse: false });
    adjacency.get(walk.to).push({ to: walk.from, walk, reverse: true });
  }
  const seen = new Map([[from, null]]);
  const queue = [from];
  for (const current of queue) {
    if (current === to) break;
    for (const edge of adjacency.get(current)) {
      if (seen.has(edge.to)) continue;
      seen.set(edge.to, { ...edge, from: current });
      queue.push(edge.to);
    }
  }
  const route = [];
  for (let end = to; end !== from;) {
    const edge = seen.get(end);
    if (!edge) throw new Error('Disconnected city walkway');
    const points = edge.walk.points.map(p => ({ ...p }));
    route.push({
      from: edge.from, to: end, kind: edge.walk.kind,
      points: edge.reverse ? points.reverse() : points
    });
    end = edge.from;
  }
  return route.reverse();
}
