import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  layoutCity, toMap2D, describeCity, walkingRoute, planLOD, STAGES, LIMITS, CELL
} from '../src/index.js';
import { rehearsal, SEED } from '../example/rehearsal.js';

function graph(size, offsets) {
  const projects = Array.from({ length: size }, (_, i) => ({
    id: 'p' + String(i).padStart(3, '0'), revision: null, evidence: []
  }));
  const links = projects.flatMap(({ id }, i) => offsets.flatMap(offset => {
    const j = i + offset;
    const next = projects[(j + size) % size];
    return [{ from: id, to: next.id, evidenceId: 'e-' + id + '-' + next.id }];
  }));
  return { version: 1, origin: 'rehearsal', sourceId: 'fixture', freshness: 'current', projects, links };
}

// Deterministic Fisher–Yates permutation, including object key insertion order.
function shuffle(value, state) {
  function permute(array) {
    for (let i = array.length - 1; i > 0; i--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = state % (i + 1);
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
  function visit(element) {
    if (Array.isArray(element)) return permute(element.map(visit));
    if (element && typeof element === 'object') {
      return Object.fromEntries(permute(Object.entries(element)).map(([k, v]) => [k, visit(v)]));
    }
    return element;
  }
  return visit(value);
}

const digest = city => createHash('sha256').update(JSON.stringify(city)).digest('hex');

test('v1 golden vector pins exact JSON bytes across input and key permutations', () => {
  const input = rehearsal();
  const expected = layoutCity(input, SEED);
  assert.equal(digest(expected), '13707b7acef4d53e796adf9a57adf881f0e02a5fee47af381feec321d4db2a00');
  for (let i = 0; i < 64; i++) {
    const city = layoutCity(shuffle(input, i), shuffle(SEED, i));
    assert.equal(JSON.stringify(city), JSON.stringify(expected));
    assert.equal(JSON.stringify(toMap2D(city)), JSON.stringify(toMap2D(expected)));
    assert.equal(describeCity(city), describeCity(expected));
  }
});

test('different seeds can move stations, but never create evidence or dependencies', () => {
  const a = layoutCity(rehearsal(), SEED);
  const b = layoutCity(rehearsal(), { ...SEED, value: 'iron' });
  assert.notDeepEqual(a.districts.map(d => d.stops), b.districts.map(d => d.stops));
  const states = city => city.districts.flatMap(d => d.stops).map(({x,z,...s}) => s)
    .sort((a,b) => a.id < b.id ? -1 : 1);
  assert.deepEqual(states(a), states(b));
  assert.deepEqual(a.rails.map(({points,...r}) => r), b.rails.map(({points,...r}) => r));
  assert.throws(() => layoutCity(rehearsal(), { version: 2, value: 'iron' }), /seed.version/);
});

test('changing evidence and source freshness cannot move buildings or walkways', () => {
  const geometry = city => ({
    blocks: city.districts.map(d => d.stops.map(({ id, x, z }) => ({ id, x, z }))),
    clusters: city.clusters, paths: city.walkways, railPaths: city.rails.map(r => r.points)
  });
  const first = geometry(layoutCity(rehearsal(), SEED));
  for (const scene of ['open', 'published', 'mismatch', 'stale']) {
    assert.deepEqual(geometry(layoutCity(rehearsal(scene), SEED)), first);
  }
});

test('all 256 districts, 1280 stops and 1024 rails fit, connect and serialize', () => {
  const input = graph(LIMITS.projects, [1, 2, 7, 11]);
  const city = layoutCity(input, SEED);
  assert.equal(city.districts.length, LIMITS.projects);
  assert.equal(city.rails.length, LIMITS.links);
  assert.equal(city.walkways.length, 7 * LIMITS.projects - 1);
  assert.ok(city.rails.every(r => r.cycle));
  assert.equal(digest(layoutCity(shuffle(input, 425), SEED)), digest(city));
  const points = new Map(), locations = new Set();
  for (const d of city.districts) {
    assert.deepEqual(d.stops.map(s => s.stage), STAGES);
    for (const stop of d.stops) {
      assert.ok(Math.abs(d.x - stop.x) < CELL.width / 2 && Math.abs(d.z - stop.z) < CELL.depth / 2);
      const point = { x: stop.x, z: stop.z };
      points.set(stop.id, point);
      locations.add(JSON.stringify(point));
    }
  }
  assert.equal(locations.size, LIMITS.projects * STAGES.length);
  const adjacency = new Map([...points.keys()].map(id => [id, []]));
  for (const w of city.walkways) {
    assert.deepEqual(w.points[0], points.get(w.from));
    assert.deepEqual(w.points.at(-1), points.get(w.to));
    assert.equal(w.from === w.to, w.kind === 'test-loop');
    adjacency.get(w.from).push(w.to);
    adjacency.get(w.to).push(w.from);
  }
  const visited = new Set([city.entry]);
  for (const id of visited) for (const neighbor of adjacency.get(id)) visited.add(neighbor);
  assert.equal(visited.size, points.size);
  for (const r of city.rails) {
    assert.deepEqual(r.points[0], points.get(r.from + '/release-beacon'));
    assert.deepEqual(r.points.at(-1), points.get(r.to + '/switchyard'));
  }
  for (const path of [...city.walkways, ...city.rails]) {
    for (const [index, p] of path.points.entries()) {
      assert.ok(Number.isSafeInteger(p.x) && p.x >= 0 && p.x < city.bounds.width);
      assert.ok(Number.isSafeInteger(p.z) && p.z >= 0 && p.z < city.bounds.depth);
      if (index) assert.notDeepEqual(p, path.points[index - 1]);
    }
  }
});

test('a maximum-length chain has strict ranks and a continuous route in either direction', () => {
  const input = graph(LIMITS.projects, [1]);
  input.links.pop(); // remove last-to-first edge
  const city = layoutCity(input, SEED);
  assert.ok(city.districts.every((d, i) => d.rank === i && d.cycle === null));
  const end = city.districts.at(-1).stops.at(-1).id;
  const there = walkingRoute(city, city.entry, end);
  const back = walkingRoute(city, end, city.entry);
  assert.equal(there.length, LIMITS.projects * 2 - 1);
  assert.equal(back.length, there.length);
  for (const [i, leg] of there.entries()) {
    assert.deepEqual(leg.points, back.at(-1 - i).points.slice().reverse());
    if (i) assert.equal(leg.from, there[i - 1].to);
    assert.ok(['footbridge', 'bypass'].includes(leg.kind));
  }
});

test('sparse isolates have bounded platforms and walk connections, zero inferred rails', () => {
  const city = layoutCity(graph(29, []), SEED);
  assert.deepEqual(city.clusters.map(c => c.projects.length), [8, 8, 8, 5]);
  assert.ok(city.clusters.every(c => c.kind === 'platform'));
  assert.equal(city.walkways.filter(p => p.kind === 'footbridge').length, 28);
  assert.equal(city.rails.length, 0);
  assert.deepEqual(walkingRoute(city, city.entry, city.entry), []);
  assert.throws(() => walkingRoute(city, city.entry, 'ghost/switchyard'), /route.station/);
});

test('input, output and the 2D and walking views share no mutable storage', () => {
  const input = rehearsal();
  const city = layoutCity(input, SEED);
  const snapshot = JSON.stringify(city);
  const map = toMap2D(city);
  const route = walkingRoute(city, city.entry, city.districts.at(-1).stops[0].id);
  input.projects[0].id = 'changed';
  input.links[0].from = 'changed';
  map.districts[0].stops[0].name = 'changed';
  map.source.sourceId = 'changed';
  map.paths[0].points[0].x = -1;
  route[0].points[0].x = -1;
  assert.equal(JSON.stringify(city), snapshot);
});

test('LOD uses exact inclusive boundaries, deterministic ties, and visibility before budgets', () => {
  const city = layoutCity(graph(1, []), SEED);
  const [{ x, z }] = city.districts;
  for (const [delta, expected] of [[0,'detail'],[180,'detail'],[181,'block'],[450,'block'],
    [451,'silhouette'],[960,'silhouette'],[961,'culled']]) {
    const [item] = planLOD(city, { x: x + delta, z });
    assert.equal(item.level, expected);
  }
  assert.equal(planLOD(city, { x, z, visible: [] })[0].reason, 'hidden');
  assert.throws(() => planLOD(city, { x: NaN, z }), /position/);
  assert.throws(() => planLOD(city, { x, z, visible: ['missing'] }), /visible/);
  assert.throws(() => planLOD(city, { x, z, visible: ['p000', 'p000'] }), /visible/);
  const large = layoutCity(graph(LIMITS.projects, []), SEED);
  const view = { x: large.bounds.width / 2, z: large.bounds.depth / 2 };
  const result = planLOD(large, view);
  const count = level => result.filter(item => item.level === level).length;
  assert.ok(count('detail') <= 6);
  assert.equal(count('block'), 18);
  assert.equal(count('silhouette'), 48);
  assert.ok(result.some(item => item.reason === 'budget'));
  assert.ok(result.some(item => item.reason === 'distance'));
  for (let i = 1; i < result.length; i++) {
    const a = result[i - 1], b = result[i];
    assert.ok(a.distanceSquared < b.distanceSquared || (a.distanceSquared === b.distanceSquared && a.id < b.id));
  }
  const visible = result.slice(2, 6).map(item => item.id);
  const only = planLOD(large, { ...view, visible });
  assert.deepEqual(only, planLOD(large, { ...view, visible: visible.slice().reverse() }));
  assert.deepEqual(only.filter(i => i.level !== 'culled').map(i => i.id), visible);
  assert.equal(toMap2D(large).districts.length, LIMITS.projects);
});
