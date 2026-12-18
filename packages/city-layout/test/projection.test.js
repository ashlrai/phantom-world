import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readProjection, parseProjectionJSON } from '../src/projection.js';

const check = { id: 'check', stage: 'test-track', revision: 'r1', state: 'failed', freshness: 'current', causeId: null };
const gate = { ...check, id: 'gate', stage: 'evidence-gate', state: 'held', causeId: 'check' };
const input = {
  version: 1, origin: 'rehearsal', sourceId: 'sample', freshness: 'current',
  projects: [{ id: 'iron', revision: 'r1', evidence: [gate, check] }], links: []
};

test('only stated evidence appears and order does not affect causes', () => {
  const [p] = readProjection(input).projects;
  assert.deepEqual(p.signals.map(s => s.state), ['unknown', 'unknown', 'failed', 'held', 'unknown']);
  assert.equal(p.signals[3].causeId, 'check');
  const b = structuredClone(input);
  b.projects[0].evidence.reverse();
  assert.equal(JSON.stringify(readProjection(b)), JSON.stringify(readProjection(input)));
});

test('stale and mismatched evidence gives no positive signal or causal path', () => {
  for (const field of ['stale', 'unknown', 'r2', null]) {
    const b = structuredClone(input);
    if (field === 'stale' || field === 'unknown') b.freshness = field;
    else b.projects[0].revision = field;
    assert.ok(readProjection(b).projects[0].signals.every(s => s.state === 'unknown' && s.causeId === null));
  }
});

test('rejects unprojected fields, broken references, dangling links, and over-budget text', () => {
  assert.throws(() => readProjection({ ...input, unexpected: 'no' }), /root/);
  assert.throws(() => readProjection({ ...input, links: [{ from: 'iron', to: 'void', evidenceId: 'link' }] }), /endpoints/);
  const b = structuredClone(input);
  b.projects[0].evidence[0].causeId = 'none';
  assert.throws(() => readProjection(b), /causeId/);
  assert.throws(() => parseProjectionJSON(' '.repeat(524289)), /inputBytes/);
});

test('strict input vocabulary, limits and data properties fail closed', () => {
  const bad = [
    b => { b.version = 2; },
    b => { b.origin = 'unreviewed'; },
    b => { delete b.origin; },
    b => { b.sourceId = ''; },
    b => { b.sourceId = 'a'.repeat(65); },
    b => { b.freshness = 'fresh'; },
    b => { b.projects = new Array(257); },
    b => { b.projects = new Array(1); },
    b => { b.links = new Array(1025); },
    b => { b.projects.push(b.projects[0]); },
    b => { b.projects[0].id = 'unapproved/value'; },
    b => { b.projects[0].id = 'UPPER'; },
    b => { b.projects[0].id = '<mark>'; },
    b => { b.projects[0].id = 'a\n'; },
    b => { b.projects[0].id = 'a\u00a0'; },
    b => { b.projects[0].id = 'a\u0301'; },
    b => { b.projects[0].revision = false; },
    b => { b.projects[0].coordinates = { x: 1, z: 2 }; },
    b => { b.projects[0].evidence = Array(6).fill(check); },
    b => { b.projects[0].evidence.push({ ...check, id: 'other-check' }); },
    b => { b.projects[0].evidence[0].id = 'check'; },
    b => { b.projects[0].evidence[0].revision = 'r2'; },
    b => { b.projects[0].evidence[0].state = 'passed'; },
    b => { b.projects[0].evidence[0].freshness = null; },
    b => { b.projects[0].evidence[0].stage = 'unknown'; },
    b => { b.projects[0].evidence[1].causeId = 'gate'; },
    b => { b.projects[0].evidence[1].causeId = 'check'; },
    b => { b.links.push({ from: 'iron', to: 'iron', evidenceId: 'gate' }); },
    b => { b.links.push({ from: 'iron', to: 'iron', evidenceId: 'a' },
      { from: 'iron', to: 'iron', evidenceId: 'b' }); },
    b => { Object.setPrototypeOf(b.projects[0], { extra: true }); },
    b => { Object.defineProperty(b, 'hidden', { value: 'data' }); },
    b => { b[Symbol('extra')] = 'hidden'; },
    b => { b.projects.hidden = 0; },
    b => { Object.defineProperty(b.projects, 0, { get() { throw Error('getter invoked'); } }); },
    b => { Object.defineProperty(b, 'sourceId', { get() { throw Error('getter invoked'); } }); }
  ];
  for (const mutate of bad) {
    const candidate = structuredClone(input);
    mutate(candidate);
    assert.throws(() => readProjection(candidate), /^TypeError: Invalid city projection at /, String(mutate));
  }
});

test('JSON boundary limits UTF-8 bytes, rejects malformed input and never echoes supplied values', () => {
  const encoded = JSON.stringify(input);
  assert.deepEqual(parseProjectionJSON(encoded.padEnd(524288, ' ')), input);
  assert.throws(() => parseProjectionJSON('€'.repeat(180000)), /inputBytes/);
  assert.throws(() => parseProjectionJSON(null), /inputBytes/);
  const literal = 'unexpected-content';
  assert.throws(() => parseProjectionJSON('{' + literal), err => err instanceof TypeError && !err.message.includes(literal));
  assert.throws(() => parseProjectionJSON(encoded.replace('"iron"', '"a/b"')), /project.id/);
});

test('a stale cause never becomes current through a fresh effect, and missing facts stay missing', () => {
  const b = structuredClone(input);
  b.projects[0].evidence[1].freshness = 'stale';
  const [p] = readProjection(b).projects;
  assert.equal(p.signals[2].state, 'unknown');
  assert.equal(p.signals[2].reason, 'evidence-stale');
  assert.equal(p.signals[3].state, 'held');
  assert.equal(p.signals[3].causeId, null);
  assert.equal(p.signals[4].reason, 'missing');
  assert.equal(p.signals[4].evidenceId, null);
});

test('rehearsal and public projections remain explicitly distinguished', () => {
  const b = { ...input, origin: 'public', sourceId: 'public-example' };
  const projected = readProjection(b);
  assert.equal(projected.origin, 'public');
  assert.equal(projected.sourceId, 'public-example');
  assert.equal(readProjection(input).origin, 'rehearsal');
});
