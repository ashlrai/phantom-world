// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { suits, shells, tints } from '../../../public/map.js'
import { lobbyImport, lobbyTintLabel } from '../picker/lobby-import.mjs'

const original = ['Keeper', 'Moth', '#ff809c']
const example = '{"suit":"Pilot","shell":"Kite","tint":"#c4a0ff"}'
const other = '{"suit":"Ranger","shell":"Orb","tint":"#ffab68"}'
const review = () => lobbyImport.preview(example, ...original)

function inert(result, status) {
  assert.equal(result.status, status)
  assert.equal(result.before, null)
  assert.equal(result.proposed, null)
  assert.equal(result.confirmed, null)
  assert.ok(Object.isFrozen(result))
}

test('pin public lobby choices, swatch order and visible names', () => {
  assert.deepEqual(suits, ['Ranger', 'Pilot', 'Keeper'])
  assert.deepEqual(shells, ['Kite', 'Moth', 'Orb'])
  assert.deepEqual(tints, ['#6bf7d1', '#ffab68', '#c4a0ff', '#76ceff', '#ff809c', '#f7dc71'])
  assert.deepEqual(tints.map(lobbyTintLabel), ['Sea glass', 'Amber', 'Iris', 'Sky', 'Rose', 'Sun'])
  for (const x of ['Mint', 'Sea glass', '#ff0000', '#6BF7D1', null, {}])
    assert.equal(lobbyTintLabel(x), null)
})

test('all 54 by 54 transfers require explicit confirmation, including unchanged picks', () => {
  const triples = []
  for (const suit of suits) for (const shell of shells) for (const tint of tints)
    triples.push({ suit, shell, tint })
  assert.equal(triples.length, 54)
  for (const old of triples) for (const value of triples) {
    const args = [JSON.stringify(value), old.suit, old.shell, old.tint]
    const pending = lobbyImport.preview(...args)
    assert.equal(pending.status, 'preview')
    assert.deepEqual(pending.before, old)
    assert.deepEqual(pending.proposed, value)
    assert.equal(pending.confirmed, null)
    assert.ok([pending, pending.before, pending.proposed].every(Object.isFrozen))
    const final = pending.confirm(...args)
    assert.equal(final.status, 'confirmed')
    assert.deepEqual(final.confirmed, value)
    assert.deepEqual(Object.keys(final.confirmed), ['suit', 'shell', 'tint'])
    assert.ok(Object.isFrozen(final.confirmed))
    assert.equal(final.proposed, null)
    inert(final.confirm(...args), 'no-preview')
    inert(pending.cancel(), 'cancelled')
    inert(pending.cancel().confirm(...args), 'no-preview')
  }
  inert(lobbyImport, 'idle')
})

test('changed draft, changed controls and unavailable controls return no fallback write', () => {
  inert(lobbyImport.confirm(example, ...original), 'no-preview')
  for (const text of [other, null, example + ' '])
    inert(review().confirm(text, ...original), 'changed')
  for (const [i, value] of ['Pilot', 'Orb', '#76ceff'].entries()) {
    const changed = original.slice()
    changed[i] = value
    inert(review().confirm(example, ...changed), 'changed')
    for (const invalid of ['', undefined, null, {}, 1, 'invalid', 'x'.repeat(10000)]) {
      changed[i] = invalid
      inert(review().preview(example, ...changed), 'unavailable')
      inert(review().confirm(example, ...changed), 'changed')
    }
  }
  const next = review().preview(other, ...original)
  inert(next.confirm(example, ...original), 'changed')
  assert.equal(next.confirm(other, ...original).confirmed.tint, '#ffab68')
})

test('canonical strings only, with no object access, coercion or extra fields', () => {
  const hostile = { get suit() { assert.fail('read input') },
    toString() { assert.fail('coerced input') }, toJSON() { assert.fail('serialized input') } }
  const invalid = [null, 1, false, [], hostile, new String(example), example.repeat(10000),
    example+'\n', ' '+example, example.toUpperCase(), example.replace('#c4a0ff','Iris'),
    example.replace('#c4a0ff','#c4a0FF'), example.replace('#c4a0ff','#ffffff'),
    example.replace('Pilot','pilot'), example.replace('Kite','Bird'),
    '{"shell":"Kite","suit":"Pilot","tint":"#c4a0ff"}',
    '{"suit":"Pilot",'+example.slice(1), 'AW1-H-0159-00000-03']
  for (const field of ['name','chief','id','seed','seat','key','role','url','__proto__'])
    invalid.push(example.slice(0,-1)+',"' + field + '":0}')
  for (const text of invalid) {
    const result = review().preview(text, ...original)
    inert(result, 'invalid')
    inert(result.confirm(example, ...original), 'no-preview')
  }
  inert(review().preview(example, hostile, original[1], original[2]), 'unavailable')
  assert.throws(() => { review().proposed.suit = 'Keeper' }, TypeError)
})
