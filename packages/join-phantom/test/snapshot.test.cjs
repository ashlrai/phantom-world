'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, freshness, MAX_BYTES, FRESH_MS } = require('../snapshot.cjs');

const now = Date.parse('2026-12-17T14:10:00.000Z');
const iso = (ms) => new Date(ms).toISOString();
const sentinel = 'NEVER_EXPOSE_775';
const node = (overrides = {}) => ({
  schema: 'phantom.node-readiness', schemaVersion: 1, generatedAt: iso(now), status: 'ready',
  capacity: { lanes: 3, busy: 1, free: 2 }, blockers: [], ...overrides,
});
const envelope = (overrides = {}) => ({
  command: 'node readiness', schemaVersion: 1, readOnly: true, readiness: node(), ...overrides,
});
const status = (overrides = {}) => ({
  schemaVersion: 1, command: 'contributor', verb: 'status', broker: 'not-deployed',
  enrolled: false, readOnly: true, blockers: [], ...overrides,
});
const read = (data) => parse(JSON.stringify(data), now);
function reject(value) {
  assert.deepEqual(read(value), { kind: 'invalid' });
}

test('absent, invalid and redacted v1 reports are distinct', () => {
  assert.deepEqual(parse(), { kind: 'missing' });
  assert.deepEqual(parse(''), { kind: 'missing' });
  for (const data of [null, 0, [], {}, { readiness: node() }, 'string']) reject(data);
  assert.deepEqual(read(envelope()), read(node()));
  assert.deepEqual(read(node()), {
    kind: 'node', timestamp: now, status: 'ready', blocking: 0, warnings: 0, free: 2, lanes: 3,
  });
  for (const key of Object.keys(node())) reject(node({ [key]: undefined }));
});

test('clock is strict UTC, freshness expires at 15 minutes and rolls over without reimport', () => {
  assert.equal(freshness(read(node()), now + FRESH_MS), 'fresh');
  assert.equal(freshness(read(node()), now + FRESH_MS + 1), 'stale');
  assert.equal(freshness(read(node()), now - 1), 'invalid');
  assert.equal(freshness(read(node({ generatedAt: iso(now - 86400000) })), now), 'stale');
  assert.equal(freshness(read(status()), now), 'unknown');
  for (const generatedAt of [null, now, '12/17/2026', iso(now + 1), '2026-02-30T14:10:00Z', '2026-01-01']) {
    reject(node({ generatedAt }));
  }
});

test('blocking, warning and count consistency, with zero lanes allowed if no pools exist', () => {
  const blocked = node({ status: 'blocked', blockers: [{ severity: 'blocking' }, { severity: 'warning' }] });
  assert.equal(read(blocked).blocking, 1);
  assert.equal(read(blocked).warnings, 1);
  assert.equal(read(node({ status: 'degraded', blockers: [{ severity: 'warning' }] })).status, 'degraded');
  assert.equal(read(node({ pools: [], capacity: { lanes: 0, busy: 0, free: 0 } })).free, 0);
  for (const status of ['ready', 'degraded', 'unknown']) reject({ ...blocked, status });
  for (const blockers of [null, ['x'], [{}], [{ severity: 'ok' }], Array(65).fill({ severity: 'blocking' })]) {
    reject(node({ status: 'blocked', blockers }));
  }
  reject(node({ status: 'blocked' }));
  for (const [lanes, busy, free] of [[0, 1, 0], [1, 0, 2], [1, -1, 2], [2, 1.5, 0.5], ['1', 0, 1], [1e20, 0, 1e20]]) {
    reject(node({ capacity: { lanes, busy, free } }));
  }
  reject(node({ pools: [{ available: true, laneCapacity: 3, lanesBusy: 2 }] }));
  reject(node({ grants: [{ granted: false }] }));
  reject(node({ cli: [{ status: 'fail' }] }));
  reject(node({ laneTriage: [{ state: 'stalled' }] }));
});

test('identity, grants, providers, free text, paths and instructions disappear', () => {
  const report = node({
    status: 'blocked', node: { id: sentinel, hostname: sentinel, release: sentinel },
    grants: [{ name: sentinel, granted: false, required: true }],
    pools: [{ id: sentinel, provider: sentinel, available: true, laneCapacity: 3, lanesBusy: 1 }],
    cli: [{ id: sentinel, status: 'pass', detail: sentinel, label: sentinel }],
    laneTriage: [{ id: sentinel, path: sentinel, state: 'healthy' }],
    blockers: [{ id: sentinel, detail: sentinel, fix: sentinel, severity: 'blocking' }],
  });
  const projected = read(envelope({ readiness: report }));
  assert.equal(projected.status, 'blocked');
  assert.ok(!JSON.stringify(projected).includes(sentinel));
  assert.ok(Object.isFrozen(projected));
});

test('contributor reports are undated, independent of compute capacity, and expose no private probe details', () => {
  assert.deepEqual(read(status({ nextStep: null, capacity: { hold: true } })), {
    kind: 'contributor', first: 'none', blocking: 0,
  });
  const data = status({
    blockers: [{ verdict: 'git', fix: sentinel }, { verdict: 'disk', fix: sentinel }],
    nextStep: sentinel, checkout: { path: sentinel }, providerSignIn: { [sentinel]: sentinel },
    localNodes: [{ id: sentinel }], nodeJoin: sentinel, guideUrl: sentinel, repo: 'ashlrai/phantom',
  });
  assert.deepEqual(read(data), { kind: 'contributor', first: 'tools', blocking: 2 });
  reject({ ...data, nextStep: 'different' });
  reject(status({ nextStep: sentinel }));
  reject(status({ blockers: [{ verdict: sentinel }] }));
  reject(status({ repo: 'other' }));
});

test('unsupported writes, enrollment claims, broker changes, errors and conflicting fields fail closed', () => {
  for (const patch of [{ readOnly: false }, { readOnly: 1 }, { error: {} }, { schemaVersion: '1' },
    { schemaVersion: 2 }, { extra: true }, { written: null }, { command: 'unknown' }]) {
    reject(envelope(patch));
    reject(status(patch));
  }
  for (const patch of [{ enrolled: true }, { enrolled: 'false' }, { enrolled: null }, { verb: 'join' },
    { verb: 'leave' }, { broker: 'deployed' }, { generatedAt: iso(now) }, { blockers: undefined }]) {
    reject(status(patch));
  }
});

test('bounds, invalid syntax, escaped duplicates, dangerous keys and hidden rounding fail safely', () => {
  const valid = JSON.stringify(envelope());
  const key = String.raw`"\u0073tatus"`;
  for (const raw of ['{', valid + valid, valid.padEnd(MAX_BYTES + 1), 'ü'.repeat(MAX_BYTES),
    valid.replace('"status"', key + ':"blocked","status"'), valid.replace('{', '{"__proto__":{},'),
    valid.replace('"busy":1', '"busy":1.000000000000000001'),
    JSON.stringify(status({ checkout: '['.repeat(100) })).replace('"' + '['.repeat(100) + '"', '['.repeat(30) + ']'.repeat(30))]) {
    assert.deepEqual(parse(raw, now), { kind: 'invalid' });
  }
  assert.equal(parse(valid.padEnd(MAX_BYTES), now).kind, 'node');
});
