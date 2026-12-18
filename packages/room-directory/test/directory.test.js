import assert from 'node:assert/strict';
import test from 'node:test';
import { lifetimeMs, memoryDirectory, spectator, synthetic } from '../directory.js';

const [owner, a, b, c, d] = ['keeper', 'rook', 'dawn', 'fern', 'ash'].map(synthetic);
const spec = { id: 'yard', owner, candidates: [a, b, c, d] };
const setup = (limit = 2) => {
  const store = memoryDirectory([spec], limit);
  return { store, w: store.writer('yard') };
};
const reserve = (w, row, seat = 0) => w.reserve(owner, row.actor, row.ticket, seat);
const confirm = (w, row) => w.confirm(row.actor, row.ticket, row.seat, row.offerRevision);

function invariant(w, limit) {
  const { queue, seats } = w.snapshot(owner);
  assert.ok(queue.length <= limit);
  assert.equal(seats.length, 2);
  for (const row of queue) {
    assert.equal(row.state, 'queued');
    assert.equal(row.seat, null);
  }
  seats.forEach((row, index) => {
    if (row) {
      assert.ok(['reserved', 'admitted'].includes(row.state));
      assert.equal(row.seat, index);
    }
  });
  const live = [...queue, ...seats.filter(Boolean)];
  assert.equal(new Set(live.map((row) => row.actor)).size, live.length);
  for (const row of live) {
    assert.ok(Object.isFrozen(row));
    assert.equal(row.authentication, 'unverified');
    assert.equal(row.authority, 'none');
  }
}

test('public replay and sign-in descriptors confer no room identity', () => {
  const { w } = setup();
  assert.equal(spectator.url, 'https://world.invalid/watch/switchyard');
  assert.equal(spectator.signInUrl, 'https://world.invalid/sign-in');
  assert.deepEqual(Object.keys(spectator).sort(), [
    'authentication',
    'authority',
    'signInUrl',
    'state',
    'url',
  ]);
  assert.ok(Object.isFrozen(spectator) && Object.isFrozen(a));
  for (const actor of [
    spectator,
    spectator.url,
    spectator.signInUrl,
    owner,
    synthetic('rook'),
    { ...a },
    null,
  ]) {
    assert.equal(w.enqueue(actor, 1).state, 'denied');
  }
  assert.equal(w.snapshot(a).state, 'denied');
  assert.equal(w.snapshot(owner).revision, 0);
});

test('fixed membership and finite bounds are checked before use', () => {
  const candidates = [a, b];
  const store = memoryDirectory([{ ...spec, candidates }]);
  candidates.push(c);
  assert.equal(store.writer('yard').enqueue(c, 1).state, 'denied');
  assert.equal(store.writer('another').state, 'unknown-room');
  for (const roster of [[a], [a, owner], [a, synthetic('rook')], [a, { ...b }], Array(257).fill(a)])
    assert.throws(() => memoryDirectory([{ ...spec, candidates: roster }]));
  assert.throws(() => memoryDirectory([spec, spec]));
  for (const limit of [0, 65, NaN, 1.1]) assert.throws(() => setup(limit));
  const { w } = setup();
  for (const n of [0, -1, NaN, 1.5, '1', Number.MAX_SAFE_INTEGER + 1])
    assert.equal(w.enqueue(a, n).state, 'invalid');
  assert.equal(w.snapshot(owner).revision, 0);
});

test('FIFO, owner offer and subject confirmation are separate idempotent transitions', () => {
  const { w, store } = setup();
  const qa = w.enqueue(a, 1),
    qb = w.enqueue(b, 1);
  assert.equal(qa.state, 'queued');
  assert.equal(w.confirm(a, qa.ticket, 0, qa.revision).state, 'no-offer');
  assert.equal(w.enqueue(a, 2).state, 'conflict');
  assert.equal(w.enqueue(c, 1).retryAfterMs, 1000);
  assert.equal(reserve(w, qb).state, 'retry');
  assert.equal(w.reserve(a, a, qa.ticket, 0).state, 'denied');
  assert.equal(reserve(w, qa, 2).state, 'invalid');
  store.advanceTo(100);
  assert.equal(w.enqueue(a, 1), qa);
  const offer = reserve(w, qa);
  assert.equal(offer.state, 'reserved');
  assert.equal(w.enqueue(c, 1).state, 'queued');
  assert.equal(reserve(w, qb).state, 'retry');
  assert.equal(reserve(w, qa, 1).state, 'conflict');
  assert.equal(w.confirm(b, offer.ticket, 0, offer.offerRevision).state, 'stale');
  assert.equal(w.confirm(a, offer.ticket, 0, qa.revision).state, 'conflict');
  assert.equal(w.confirm(a, offer.ticket, 1, offer.offerRevision).state, 'conflict');
  store.advanceTo(500);
  assert.equal(reserve(w, qa), offer);
  assert.equal(w.enqueue(a, 1), offer);
  const accepted = confirm(w, offer);
  assert.equal(accepted.state, 'admitted');
  assert.equal(confirm(w, offer), accepted);
  assert.equal(reserve(w, qa), accepted);
  assert.equal(w.snapshot(owner).revision, 5);
  invariant(w, 2);
});

test('each deadline is exclusive and retries cannot extend or resurrect a record', () => {
  for (const phase of ['queued', 'reserved', 'admitted']) {
    const { store, w } = setup(1);
    let row = w.enqueue(a, 1);
    if (phase !== 'queued') row = reserve(w, row);
    if (phase === 'admitted') row = confirm(w, row);
    store.advanceTo(lifetimeMs[phase] - 1);
    assert.equal(w.enqueue(a, 1), row);
    if (phase === 'queued') assert.equal(w.enqueue(b, 1).retryAfterMs, 1);
    store.advanceTo(lifetimeMs[phase]);
    const expired = w.enqueue(a, 1);
    assert.equal(expired.state, 'expired');
    assert.equal(confirm(w, row), expired);
    assert.equal(reserve(w, row), expired);
    assert.equal(w.snapshot(owner).revision, row.revision + 1);
    assert.equal(w.enqueue(a, 2).state, 'queued');
    assert.equal(w.enqueue(a, 1).state, 'stale');
    assert.equal(w.disconnect(a, row.ticket).state, 'stale');
    invariant(w, 1);
    for (const ms of [0, NaN, Infinity, Number.MAX_SAFE_INTEGER]) assert.throws(() => store.advanceTo(ms));
  }
});

test('disconnect frees a queue slot or seat once and late disconnect cannot remove a successor', () => {
  for (const phase of ['queued', 'reserved', 'admitted']) {
    const { w } = setup(1);
    let row = w.enqueue(a, 1);
    if (phase !== 'queued') row = reserve(w, row);
    if (phase === 'admitted') row = confirm(w, row);
    const left = w.disconnect(a, row.ticket);
    assert.equal(left.state, 'left');
    assert.equal(w.disconnect(a, row.ticket), left);
    assert.equal(w.enqueue(a, 1), left);
    const next = reserve(w, w.enqueue(a, 2));
    assert.equal(next.state, 'reserved');
    assert.equal(w.disconnect(a, row.ticket).state, 'stale');
    assert.equal(w.snapshot(owner).seats[0], next);
    invariant(w, 1);
  }
});

test('room-scoped revocation is immediate, terminal and restricted to that owner', () => {
  const other = synthetic('other');
  const store = memoryDirectory([spec, { ...spec, id: 'pier', owner: other }]);
  const w = store.writer('yard'),
    sibling = store.writer('pier');
  const admitted = confirm(w, reserve(w, w.enqueue(a, 1)));
  const held = reserve(w, w.enqueue(b, 1), 1);
  const waiting = w.enqueue(c, 1);
  const adjacent = sibling.enqueue(a, 1);
  assert.equal(sibling.reserve(other, a, admitted.ticket, 0).state, 'stale');
  assert.equal(w.revoke(other, a).state, 'denied');
  for (const actor of [a, b, c, d]) {
    const ended = w.revoke(owner, actor);
    assert.equal(ended.state, 'revoked');
    assert.equal(w.revoke(owner, actor), ended);
    assert.equal(w.enqueue(actor, 2), ended);
  }
  for (const row of [admitted, held, waiting]) assert.equal(confirm(w, row).state, 'revoked');
  assert.deepEqual(w.snapshot(owner).seats, [null, null]);
  assert.equal(w.snapshot(owner).queue.length, 0);
  assert.equal(sibling.enqueue(a, 1), adjacent);
});

test('the owner can close one room without reopening it or disturbing its neighbor', () => {
  const directory = memoryDirectory([spec, { ...spec, id: 'pier' }]);
  const yard = directory.writer('yard'),
    pier = directory.writer('pier');
  const offer = reserve(yard, yard.enqueue(a, 1));
  const separate = reserve(pier, pier.enqueue(a, 1));
  assert.equal(yard.close(a).state, 'denied');
  assert.equal(yard.close(owner).state, 'closed');
  assert.equal(confirm(yard, offer).state, 'retired');
  assert.equal(directory.writer('yard').state, 'closed');
  assert.equal(confirm(pier, separate).state, 'admitted');
});

test('writer replacement preserves records, sweeps overdue offers and fences delayed calls', () => {
  const { store, w } = setup();
  const offer = reserve(w, w.enqueue(a, 1));
  const admitted = confirm(w, reserve(w, w.enqueue(b, 1), 1));
  const waiting = w.enqueue(c, 1);
  w.revoke(owner, d);
  assert.equal(store.writer('yard').state, 'writer-busy');
  assert.equal(w.release().state, 'released');
  store.advanceTo(offer.expiresAt);
  const next = store.writer('yard');
  assert.equal(next.epoch, w.epoch + 1);
  for (const stale of [
    w.enqueue(a, 2),
    w.disconnect(b, admitted.ticket),
    w.revoke(owner, b),
    w.release(),
    confirm(w, offer),
  ])
    assert.equal(stale.state, 'retired');
  assert.equal(store.writer('yard').state, 'writer-busy');
  assert.equal(confirm(next, offer).state, 'expired');
  assert.equal(confirm(next, admitted), admitted);
  assert.equal(next.enqueue(c, 1), waiting);
  assert.equal(next.enqueue(d, 2).state, 'revoked');
  invariant(next, 2);
});

test('128 competing fixture requests and a duplicate wave respect the queue and the last seat', async () => {
  const candidates = Array.from({ length: 129 }, (_, i) => synthetic('player-' + i));
  const store = memoryDirectory([{ ...spec, candidates }], 8);
  const w = store.writer('yard');
  const first = confirm(w, reserve(w, w.enqueue(candidates[0], 1)));
  const wave = () =>
    Promise.all(candidates.slice(1).map((actor) => Promise.resolve().then(() => w.enqueue(actor, 1))));
  const replies = await wave();
  assert.deepEqual(await wave(), replies);
  const pending = replies.filter((r) => r.state === 'queued');
  assert.equal(pending.length, 8);
  assert.equal(replies.filter((r) => r.state === 'retry' && r.retryAfterMs === 1000).length, 120);
  assert.equal(w.snapshot(owner).revision, 11);
  const claims = await Promise.all(pending.map((q) => Promise.resolve().then(() => reserve(w, q, 1))));
  assert.equal(claims.filter((r) => r.state === 'reserved').length, 1);
  assert.equal(claims.filter((r) => r.state === 'retry').length, 7);
  const winner = claims[0];
  const accepted = confirm(w, winner);
  assert.equal(accepted.state, 'admitted');
  assert.deepEqual(w.snapshot(owner).seats, [first, accepted]);
  assert.equal(w.snapshot(owner).queue.length, 7);
  invariant(w, 8);
});

function* orders(items) {
  if (!items.length) yield [];
  for (const item of items) {
    for (const tail of orders(items.filter((v) => v !== item))) yield [item, ...tail];
  }
}

test('all 24 orders of duplicate offer, confirmation, departure and owner revocation converge', () => {
  let cases = 0;
  for (const order of orders(['reserve', 'confirm', 'leave', 'revoke'])) {
    const { w } = setup();
    const offer = reserve(w, w.enqueue(a, 1));
    const ops = {
      reserve: () => reserve(w, offer),
      confirm: () => confirm(w, offer),
      leave: () => w.disconnect(a, offer.ticket),
      revoke: () => w.revoke(owner, a),
    };
    let revoked = false;
    for (const op of order) {
      const row = ops[op]();
      if (op === 'revoke') revoked = true;
      if (revoked) assert.equal(row.state, 'revoked');
      invariant(w, 2);
    }
    assert.equal(w.enqueue(a, 2).state, 'revoked');
    assert.deepEqual(w.snapshot(owner).seats, [null, null]);
    cases++;
  }
  assert.equal(cases, 24);
});
