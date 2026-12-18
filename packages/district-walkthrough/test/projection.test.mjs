import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicCapsule, samplePublication, shared, showcase, storefront, withdrawn } from '../capsule.mjs';
import { buildVisitor } from '../visitor.mjs';

const onlyStorefront = { version: 1, cards: [storefront] };
const empty = { version: 1, cards: [] };
const privateContent = /owner|role switch|private notes|local path|internal label/i;
const retired = /Lantern House|illustrated maps|twilight/i;

test('absent by default, independent opt-ins, exact reviewed copy only', () => {
  assert.deepEqual(samplePublication(), empty);
  assert.deepEqual(samplePublication('yes', structuredClone(storefront)), empty);
  assert.deepEqual(samplePublication(false, storefront), onlyStorefront);
  assert.deepEqual(samplePublication(true, storefront), shared);
  assert.deepEqual(samplePublication(true), withdrawn);
  assert.deepEqual(withdrawn.cards, [showcase]);
  assert.deepEqual(shared.cards, [showcase, storefront]);
  assert.deepEqual(samplePublication(false, true), empty);
  assert.deepEqual(samplePublication(true, { ...storefront, extra: 1 }), withdrawn);
  assert.deepEqual(Object.keys(storefront), ['kind', 'title', 'description']);
  assert.throws(() => { shared.cards[1].activity = 'other'; }, TypeError);
});

test('public data round trips through JSON without relying on the demo', () => {
  const decoded = JSON.parse(JSON.stringify(shared));
  assert.equal(publicCapsule(decoded), shared);
  assert.equal(buildVisitor(decoded, withdrawn), buildVisitor(shared, withdrawn));
  assert.match(buildVisitor(shared, withdrawn), retired);
});

test('reject malformed, unreviewed or expanded inputs at either boundary', () => {
  const changed = (card) => ({ ...onlyStorefront, cards: [card] });
  for (const bad of [
    null, undefined, [], { ...shared, version: 2 }, { ...shared, notes: 'other' },
    { ...shared, cards: [showcase, showcase] }, { ...shared, cards: [storefront, showcase] },
    changed({ ...storefront, repository: 'extra' }), changed({ ...storefront, activity: 3 }),
    changed({ ...storefront, title: 'Other' }), changed({ ...storefront, description: '' }),
    changed({ ...showcase, repository: 'other/example' }), changed({ ...storefront, ticket: 1 }),
  ]) {
    assert.throws(() => buildVisitor(bad, empty), TypeError);
    assert.throws(() => buildVisitor(shared, bad), TypeError);
  }
  assert.throws(() => buildVisitor(withdrawn, shared), /only removes/);
});

test('scan complete visitor bytes, including embedded scripts, styles and artwork', () => {
  for (const capsule of [shared, withdrawn, onlyStorefront, empty]) {
    const html = buildVisitor(capsule, capsule);
    assert.doesNotMatch(html, privateContent);
    assert.doesNotMatch(html, /Simulated perspective|room-directory|ticket|enqueue|offerRevision/i);
    if (!capsule.cards.includes(storefront)) assert.doesNotMatch(html, retired);
    if (!capsule.cards.includes(showcase)) assert.doesNotMatch(html, /Paper Kite|sample-garden|wind maps/);
  }
});
