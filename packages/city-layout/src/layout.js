import { readProjection, readSeed } from './projection.js';
import { clusterGraph, mix } from './graph.js';

export const LAYOUT_VERSION = 'phantom-city-layout/1';
export const CELL = Object.freeze({ width: 144, depth: 112 });

function point(x, z) {
  return { x, z };
}

function position(p) {
  return point(p.x, p.z);
}

function path(kind, from, to, via = []) {
  return { kind, from: from.id, to: to.id, points: [position(from), ...via, position(to)] };
}

function block(project, row, column, facing, seed, cluster, group) {
  const x = column * CELL.width + CELL.width / 2;
  const z = row * CELL.depth + CELL.depth / 2;
  const local = (u, v) => point(x + facing * u, z + v);
  // Seeded setbacks vary the plan without moving stations when evidence changes.
  const variant = mix(seed, 'district/' + project.id);
  const shop = -38 - (variant % 10);
  const line = -23 - ((variant >>> 8) % 8);
  const pads = [local(-44, 18), local(shop, line), local(0, -10), local(44, line), local(44, 18)];
  const stops = project.signals.map((signal, i) => ({
    id: project.id + '/' + signal.stage, ...pads[i], ...signal
  }));
  const [yard, workshop, test, gate, beacon] = stops;
  const walks = [
    path('intake', yard, workshop, [local(-44, 0), local(shop, -6)]),
    path('test-spur', workshop, test, [local(-12, line), local(0, line + 7)]),
    path('inspection', test, gate, [local(12, line), local(34, line)]),
    path('beacon-walk', gate, beacon),
    // Gates are evidence displays. The bypass always remains walkable.
    path('bypass', beacon, yard, [local(44, 35), local(-44, 35)]),
    path('test-loop', test, test, [
      local(12, -10), local(18, -4), local(18, 6), local(12, 12),
      local(-12, 12), local(-18, 6), local(-18, -4), local(-12, -10)
    ])
  ];
  const district = {
    id: project.id, revision: project.revision, row, column, x, z,
    cluster, rank: group.rank, cycle: group.cyclic ? group.key : null, stops
  };
  return { district, walks, facing, yard, beacon };
}

function bridge(a, b) {
  if (a.district.row === b.district.row) return path('footbridge', a.beacon, b.yard);
  // At a row turn the walkway runs around the outside of both districts.
  const x = a.district.x + a.facing * 56;
  return path('footbridge', a.beacon, b.yard, [point(x, a.beacon.z), point(x, b.yard.z)]);
}

function rail(link, a, b, freshness) {
  // These guides run above the walking plane. Crossings are not junctions.
  const leave = a.district.x + a.facing * 64;
  const enter = b.district.x - b.facing * 64;
  const north = a.district.z - 48;
  const points = [position(a.beacon), point(leave, a.beacon.z)];
  if (leave !== enter) points.push(point(leave, north), point(enter, north));
  points.push(point(enter, b.yard.z), position(b.yard));
  const cycle = a.district.cycle !== null && a.district.cycle === b.district.cycle;
  return { ...link, freshness, cycle, points };
}

/** Pure conversion. Coordinates belong exclusively to this generated local frame. */
export function layoutCity(input, seedInput) {
  const seed = readSeed(seedInput);
  const { version, origin, sourceId, freshness, projects, links } = readProjection(input);
  const { clusters, owner } = clusterGraph(projects, links, seed);
  const byId = new Map(projects.map(p => [p.id, p]));
  const columns = Math.ceil(Math.sqrt(projects.length));
  const rows = columns ? Math.ceil(projects.length / columns) : 0;
  const heading = mix(seed, 'heading') % 2 ? 1 : -1;
  const cells = new Map(), districts = [], walkways = [];
  let prior;
  for (const [cluster, group] of clusters.entries()) {
    for (const id of group.projects) {
      const slot = districts.length;
      const row = Math.floor(slot / columns);
      const facing = row % 2 ? -heading : heading;
      const column = facing > 0 ? slot % columns : columns - 1 - slot % columns;
      const cell = block(byId.get(id), row, column, facing, seed, cluster, owner.get(id));
      cells.set(id, cell);
      districts.push(cell.district);
      if (prior) walkways.push(bridge(prior, cell));
      walkways.push(...cell.walks);
      prior = cell;
    }
  }
  return {
    version: LAYOUT_VERSION, seed, frame: 'generated-city-local', geometryOrigin: 'generated',
    source: { version, origin, sourceId, freshness },
    bounds: { columns, rows, width: columns * CELL.width, depth: rows * CELL.depth },
    entry: districts[0]?.stops[0].id ?? null,
    clusters, districts, walkways,
    rails: links.map(link => rail(link, cells.get(link.from), cells.get(link.to), freshness))
  };
}
