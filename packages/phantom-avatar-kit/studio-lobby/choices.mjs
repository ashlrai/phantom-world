// SPDX-License-Identifier: MIT
import { suits, shells, tints } from '../../../public/map.js'
import { parseCode } from '../duo/recipe.mjs'

// Copy only the three public cosmetic vocabularies. Import is an exact lookup
// against their canonical JSON strings. No untrusted object is deserialized.
export const outfits = Object.freeze([...suits])
export const companions = Object.freeze([...shells])
export const signals = Object.freeze([...tints])
const cards = new Map()
for (const suit of outfits) for (const shell of companions) for (const tint of signals) {
  const value = Object.freeze({ suit, shell, tint })
  cards.set(JSON.stringify(value), value)
}

export function exportChoices(suit, shell, tint) {
  if (!outfits.includes(suit) || !companions.includes(shell) || !signals.includes(tint))
    throw new RangeError('Unknown cosmetic choice')
  return JSON.stringify({ suit, shell, tint })
}

export function importChoices(text) {
  if (typeof text !== 'string' || text.length > 64) return null
  return cards.get(text) ?? null
}

// Deliberately lossy. These are suggestions, never a reverse encoding of AW1.
export function suggestChoices(humanCode, chiefCode) {
  const human = parseCode(humanCode, 'human')
  const chief = parseCode(chiefCode, 'chief')
  if (!human || !chief) return null
  const suit = ['Ranger', 'Keeper', 'Pilot'][human.parts[0]]
  const shell = ['Orb', 'Moth', 'Kite'][chief.parts[0]]
  const tint = ['#ffab68', '#6bf7d1', '#ff809c', '#f7dc71'][human.parts[2]]
  return importChoices(exportChoices(suit, shell, tint))
}
