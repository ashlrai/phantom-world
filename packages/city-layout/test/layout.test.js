import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutCity, STAGES } from '../src/index.js';

const seed = { version: 1, value: 'factory' };
const projection = {
  version: 1, origin: 'rehearsal', sourceId: 'plan', freshness: 'current',
  projects: ['d', 'c', 'a', 'b'].map(id => ({ id, revision: null, evidence: [] })),
  links: ['ab', 'ba', 'bc', 'dd'].map(([from, to]) => ({ from, to, evidenceId: from + to }))
};

test('byte-identical JSON under project and link permutation', () => {
  const original = JSON.stringify(projection);
  const a = layoutCity(projection, seed);
  const b = layoutCity({ ...projection, projects: [...projection.projects].reverse(),
    links: [...projection.links].reverse() }, seed);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(JSON.stringify(projection), original);
  assert.equal(a.frame, 'generated-city-local');
  assert.equal(a.rails.filter(r => r.cycle).length, 3);
  assert.equal(a.districts.length, 4);
  assert.equal(a.walkways.length, 27);
  for (const district of a.districts) {
    assert.deepEqual(district.stops.map(s => s.stage), STAGES);
    assert.ok(district.stops.every(s => s.state === 'unknown'));
  }
});

test('empty projection stays empty, with no implied spawn or evidence', () => {
  const city = layoutCity({ ...projection, projects: [], links: [] }, seed);
  assert.equal(city.entry, null);
  assert.equal(city.districts.length + city.rails.length + city.walkways.length + city.clusters.length, 0);
  assert.deepEqual(city.bounds, { rows: 0, columns: 0, width: 0, depth: 0 });
});
