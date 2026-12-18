'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { describe, parse, serialize, goals, repositories, maxBytes } = require('../charter.js');

const [first, second, third] = repositories;
const example = () => describe('write-docs', [third, first], 15);
const json = serialize(example());
function rejects(model) {
  assert.throws(() => serialize(model), TypeError);
  assert.throws(() => parse(JSON.stringify(model)), TypeError);
}

test('pinned v1 bytes, detached sorted scope, stable across field order', () => {
  const list = [third, first];
  const result = describe('write-docs', list, 15);
  assert.deepEqual(list, [third, first]);
  list.pop();
  assert.equal(require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "example.v1.json"), "utf8").replace(/\r\n/g, "\n"), json);
  assert.equal(serialize(result), `{
  "kind": "factory-workshop",
  "version": 1,
  "goal": "write-docs",
  "scope": {
    "repositories": [
      "loom-demo/beacon",
      "loom-demo/spindle"
    ]
  },
  "compute": {
    "mode": "local-simulation",
    "units": 15
  }
}
`);
  const unordered = Object.fromEntries(Object.entries(result).reverse());
  unordered.scope.repositories.reverse();
  assert.equal(serialize(parse(JSON.stringify(unordered))), json);
  assert.deepEqual(unordered.scope.repositories, [third, first]);
});

test('all 2,100 valid goal, scope and budget combinations round-trip', () => {
  let count = 0;
  for (const goal of goals) {
    for (let mask = 1; mask < 8; mask++) {
      const list = repositories.filter((_, i) => mask & (1 << i));
      for (let units = 1; units <= 100; units++) {
        const text = serialize(describe(goal, list, units));
        const model = parse(text);
        assert.deepEqual(model.scope.repositories, list);
        assert.equal(model.goal, goal);
        assert.equal(model.compute.units, units);
        assert.equal(serialize(model), text);
        count++;
      }
    }
  }
  assert.equal(count, 2100);
});

test('kind, version, goal and simulation mode are exact', () => {
  for (const v of [null, '', 0, 2, '1', true, {}, [], 'other', 'FIX-BUG', 'fix-bug ', 'constructor']) {
    for (const key of ['kind', 'version', 'goal']) rejects({ ...example(), [key]: v });
    rejects({ ...example(), compute: { mode: v, units: 1 } });
  }
});

test('compute is bounded and never coerced', () => {
  for (const units of [null, true, '', '1', [1], {}, -1, 0, 1.5, 101, 1e30, NaN, Infinity, -Infinity]) {
    rejects({ ...example(), compute: { mode: 'local-simulation', units } });
  }
  for (const token of ['1e2', '1.0', '1.0000000000000001', '1e9999', '1e-9999']) {
    assert.throws(() => parse(json.replace('15', token)), /whole numbers/);
  }
});

test('scope is a non-empty, distinct subset of the fictional catalog', () => {
  for (const list of [first, null, {}, [null], [], [first, first], [first, second, third, third],
    [[first]], [first, 0], [first, second, 'other/parcel'], ['*'], ['loom-demo/*'], [first.toUpperCase()],
    [first + ' '], [first + '\n'], ['../' + first], [first + '/..'], ['https://example.invalid/' + first],
    [first + '.git'], ['constructor'], [{ name: first }], [first, , third]]) {
    rejects({ ...example(), scope: { repositories: list } });
  }
});

test('unknown and missing fields are rejected at every depth', () => {
  for (const path of [null, 'compute', 'scope']) {
    const get = (model) => path ? model[path] : model;
    for (const key of Object.keys(get(example()))) {
      const model = example();
      delete get(model)[key];
      rejects(model);
    }
    for (const key of ['run', 'commands', 'approved', 'url', 'auth', 'constructor', '__proto__', 'notes']) {
      const model = example();
      Object.defineProperty(get(model), key, { value: true, enumerable: true });
      rejects(model);
    }
  }
});

test('plain own data only, no getters, array metadata or serialization hooks', () => {
  let called = false;
  const hook = () => { called = true; };
  const variants = [
    Object.create(example()), { ...example(), toJSON: hook }, { ...example(), [Symbol()]: true },
    Object.defineProperty(example(), 'goal', { get: hook }),
    Object.defineProperty(example(), 'extra', { value: true }),
  ];
  for (const value of variants) assert.throws(() => serialize(value), TypeError);
  for (const key of ['0', 'extra', 'toJSON', Symbol.iterator]) {
    const model = example();
    Object.defineProperty(model.scope.repositories, key, { get: hook });
    assert.throws(() => serialize(model), TypeError);
  }
  assert.equal(called, false);
});

test('duplicate fields, including escaped keys, cannot mask bad data', () => {
  assert.throws(() => parse(json.replace('{', '{"goal":false,')), /duplicate/);
  assert.throws(() => parse(json.replace('"units"', '"\\u0075nits":0,"units"')), /duplicate/);
  assert.throws(() => parse(json.replace('"repositories"', '"repositories":[],"repositories"')), /duplicate/);
});

test('bounded UTF-8 input and malformed JSON', () => {
  const exact = json.padEnd(maxBytes);
  assert.deepEqual(parse(exact), example());
  assert.throws(() => parse(exact + ' '), /4 KiB/);
  assert.throws(() => parse('ü'.repeat(maxBytes)), /4 KiB/);
  for (const text of [null, 0, {}, [], '', 'null', '{}', '[]', json + json, '{', 'false']) {
    assert.throws(() => parse(text), TypeError);
  }
});
