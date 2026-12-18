import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clusterGraph } from '../src/graph.js';

const seed = { version: 1, value: 'iron' };

test('cycle, self-loop, downstream project and isolates are distinct', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const links = ['ab', 'ba', 'bc', 'dd'].map(([from, to]) => ({ from, to }));
  const { owner, clusters } = clusterGraph(ids.map(id => ({ id })), links, seed);
  assert.equal(owner.get('a'), owner.get('b'));
  assert.equal(owner.get('b').cyclic, true);
  assert.equal(owner.get('c').rank, 1);
  assert.equal(owner.get('c').cyclic, false);
  assert.equal(owner.get('d').cyclic, true);
  assert.deepEqual(clusters[0].projects, ['a', 'b', 'c']);
  assert.deepEqual(clusters.find(c => c.kind === 'platform').projects.slice().sort(), ['e', 'f']);
});

test('all 512 three-project directed graphs agree with independent transitive closure', () => {
  const projects = ['a', 'b', 'c'].map(id => ({ id }));
  for (let bits = 0; bits < 512; bits++) {
    const links = [];
    const connected = projects.map(() => [false, false, false]);
    const reaches = projects.map(({ id: from }, i) => projects.map(({ id: to }, j) => {
      if (!(bits & (1 << (3 * i + j)))) return false;
      links.push({ from, to });
      connected[i][j] = connected[j][i] = true;
      return true;
    }));
    for (const matrix of [connected, reaches]) {
      for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        matrix[i][j] ||= matrix[i][k] && matrix[k][j];
      }
    }
    const { owner, clusters } = clusterGraph(projects, links, seed);
    const cluster = id => clusters.find(c => c.projects.includes(id));
    assert.equal(new Set(clusters.flatMap(c => c.projects)).size, 3);
    for (const [i, a] of projects.entries()) {
      const group = owner.get(a.id);
      assert.equal(group.cyclic, reaches[i][i]);
      assert.equal(group.rank, Math.max(0, ...[...group.before].map(g => g.rank + 1)));
      for (const [j, b] of projects.entries()) {
        assert.equal(group === owner.get(b.id), i === j || (reaches[i][j] && reaches[j][i]));
        if (connected[i][j]) assert.equal(cluster(a.id), cluster(b.id));
        else if (i !== j && cluster(a.id) === cluster(b.id)) assert.equal(cluster(a.id).kind, 'platform');
        if (reaches[i][j] && !reaches[j][i]) assert.ok(group.rank < owner.get(b.id).rank);
      }
    }
  }
});
