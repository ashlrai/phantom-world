import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { world, item, scenario } = JSON.parse(readFileSync(new URL('./sources.json', import.meta.url), 'utf8'));

test('Switchyard spec is commit-pinned and public work has the captured PR head', () => {
  assert.equal(world.revision, '322fa816e8f3fbfba4d79fafc81d9b17c6b7c336');
  assert.equal(world.source, 'https://github.com/ashlrai/phantom-world/blob/' + world.revision + '/README.md#L7-L21');
  assert.equal(world.blob, '3068071bffdbe5230b42810d0c3181477272163a');
  assert.equal(item.origin, 'public-snapshot');
  assert.equal(item.url, 'https://github.com/ashlrai/phantom/pull/10744');
  assert.equal(item.head, '1c05fd14eb6ceb92e5c2db23212f055231d6f365');
  assert.equal(item.source, 'https://github.com/ashlrai/phantom/commit/' + item.head);
  assert.equal(item.mergeCommit, 'a4fbdbbf38b676763b4425b893c91ae5f52c3381');
  assert.notEqual(item.head, item.mergeCommit);
});

test('a green rehearsal check covers a different revision and has no public attribution', () => {
  assert.equal(scenario.origin, 'synthetic-rehearsal');
  for (const key of ['room', 'work', 'current', 'tested', 'check']) {
    assert.match(scenario[key], /^sim:[a-z0-9-]+$/);
  }
  assert.equal(scenario.result, 'passed');
  assert.notEqual(scenario.current, scenario.tested);
  assert.deepEqual(Object.keys(item).sort(), ['head', 'mergeCommit', 'mergedAt', 'origin', 'source', 'title', 'url']);
  assert.deepEqual(Object.keys(scenario).sort(), ['check', 'current', 'origin', 'result', 'room', 'tested', 'work']);
});

test('captured public fields and initial rehearsal align without sharing record identities', () => {
  assert.equal(item.title, 'feat(prs): batch offline three-way evidence by exact head');
  assert.equal(item.mergedAt, '2026-11-28T07:19:37Z');
  const script = JSON.parse(readFileSync(new URL('./script.json', import.meta.url), 'utf8'));
  assert.deepEqual([script.origin, script.room, script.work], [scenario.origin, scenario.room, scenario.work]);
  for (const revision of ['r7', 'r8']) {
    const { head, tested, check, result } = script.sources[revision];
    assert.deepEqual([head, tested, check, result], [scenario.current, scenario.tested, scenario.check, scenario.result]);
  }
  for (const file of ['./script.json', './golden.json']) {
    const bytes = readFileSync(new URL(file, import.meta.url), 'utf8');
    for (const fact of [item.url, item.head, item.mergeCommit, item.title, item.origin]) {
      assert.equal(bytes.includes(fact), false);
    }
  }
});
