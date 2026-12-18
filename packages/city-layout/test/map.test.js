import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutCity, toMap2D, describeCity, walkingRoute } from '../src/index.js';
import { SEED, rehearsal } from '../example/rehearsal.js';

const build = scene => layoutCity(rehearsal(scene), SEED);
const district = map => map.districts.find(d => d.id === 'foundry');

test('the 2D plan preserves coordinates, sources, station references and directional links', () => {
  const city = build('held');
  const map = toMap2D(city);
  assert.equal(map.geometryOrigin, 'generated');
  assert.deepEqual(map.source, city.source);
  assert.equal(map.width, city.bounds.width);
  assert.equal(map.height, city.bounds.depth);
  for (const [index, d] of city.districts.entries()) {
    const view = map.districts[index];
    assert.equal(d.id, view.id);
    d.stops.forEach((s, i) => {
      const stop = view.stops[i];
      assert.equal(s.x, stop.x);
      assert.equal(s.z, stop.y);
      for (const key of ['stage','revision','state','reason','freshness','evidenceId','causeId']) {
        assert.equal(stop[key], s[key]);
      }
      for (const edge of stop.neighbors) {
        assert.ok(map.paths.some(p => p.kind === edge.kind &&
          ((p.from === edge.to && p.to === s.id) || (p.to === edge.to && p.from === s.id))));
      }
    });
  }
  assert.deepEqual(map.rails.map(({from,to,evidenceId}) => ({from,to,evidenceId})),
    city.rails.map(({from,to,evidenceId}) => ({from,to,evidenceId})));
  assert.deepEqual(map.causes.map(c => [c.causeId, c.evidenceId]), [['fault-47','hold-47'],['hold-47','wait-47']]);
  const text = describeCity(city);
  assert.match(text, /rehearsal \/ yard-held \/ current/);
  assert.match(text, /Reported cause was Test track failed \(fault-47\)/);
  assert.match(text, /Dependency cycle gearbox/);
  for (const rail of map.rails) assert.ok(text.includes(rail.label));
});

test('open and published are independent observations even on an identical route', () => {
  const open = toMap2D(build('open'));
  const published = toMap2D(build('published'));
  assert.equal(district(open).stops[3].state, 'open');
  assert.equal(district(open).stops[4].state, 'unknown');
  assert.equal(district(published).stops[4].state, 'published');
  assert.equal(open.causes.length, 1);
  assert.equal(published.causes.length, 2);
  assert.deepEqual(open.paths, published.paths);
});

test('stale data or a passed check on another revision does not imply a successful check', () => {
  const old = build('mismatch');
  const stop = district(toMap2D(old)).stops[2];
  assert.equal(stop.state, 'unknown');
  assert.equal(stop.reason, 'revision-mismatch');
  assert.equal(stop.revision, 'r47');
  assert.equal(district(toMap2D(old)).revision, 'r48');
  const stale = build('stale');
  for (const city of [old, stale]) {
    assert.equal(toMap2D(city).causes.length, 0);
    assert.doesNotMatch(describeCity(city), /Test track passed|Release beacon published|Evidence gate open/);
  }
  assert.ok(toMap2D(stale).districts.every(d => d.stops.every(s => s.state === 'unknown')));
  assert.ok(toMap2D(stale).rails.every(r => r.freshness === 'stale'));
});

test('a held gate is inspectable and never blocks the pedestrian bypass', () => {
  const city = build('held');
  const [yard, , , gate, beacon] = district(toMap2D(city)).stops;
  const path = walkingRoute(city, yard.id, gate.id);
  assert.deepEqual(path.map(p => p.to), [beacon.id, gate.id]);
  assert.deepEqual(path.map(p => p.kind), ['bypass','beacon-walk']);
});
