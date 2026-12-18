// Informational CPU measurements for local planning only. No renderer or I/O in timed sections.
import { performance } from 'node:perf_hooks';
import { layoutCity, planLOD, toMap2D } from '../src/index.js';

function fixture(count) {
  const projects = Array.from({ length: count }, (_, n) => {
    const id = 'p' + n;
    const evidence = [
      ['switchyard', 'claimed'], ['workshop', 'finished'], ['test-track', 'failed'],
      ['evidence-gate', 'held'], ['release-beacon', 'held']
    ].map(([stage, state], i) => ({
      id: id + '-' + i, stage, state, revision: 'r1', freshness: 'current',
      causeId: i >= 3 ? id + '-' + (i - 1) : null
    }));
    return { id, revision: 'r1', evidence };
  });
  const links = count === 1 ? [] : projects.flatMap(({ id: from }, n) =>
    [1, 3, 5, 9].map(offset => ({
      from, to: projects[(n + offset) % count].id, evidenceId: 'link-' + n + '-' + offset
    })));
  return { version: 1, origin: 'rehearsal', sourceId: 'profile', freshness: 'current', projects, links };
}

function timing(fn) {
  for (let i = 0; i < 8; i++) fn();
  const samples = [];
  for (let i = 0; i < 51; i++) {
    const start = performance.now();
    fn();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  return { medianMs: +samples[25].toFixed(3), p95Ms: +samples[48].toFixed(3) };
}

console.log('Node', process.version, '| 8 warmups and 51 timed samples per operation');
for (const count of [1, 32, 256]) {
  const input = fixture(count);
  const make = () => layoutCity(input, { version: 1, value: 'profile' });
  const city = make(), view = { x: city.bounds.width / 2, z: city.bounds.depth / 2 };
  console.log(JSON.stringify({
    projects: count, links: city.rails.length, observations: count * 5,
    inputBytes: Buffer.byteLength(JSON.stringify(input)),
    layoutBytes: Buffer.byteLength(JSON.stringify(city)),
    layout: timing(make), map: timing(() => toMap2D(city)), lod: timing(() => planLOD(city, view))
  }));
}
