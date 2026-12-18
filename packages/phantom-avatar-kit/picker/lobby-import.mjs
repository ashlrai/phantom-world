// SPDX-License-Identifier: MIT
// Read-only vocabulary. No DOM, events, storage, callbacks or external IO.
import { suits, shells, tints } from '../../../public/map.js'

// Deliberate intersection. A removed option disappears and a new one needs
// explicit review before it becomes importable. Display names are not tokens.
const colors = new Map([
  ['#6bf7d1', 'Sea glass'], ['#ffab68', 'Amber'], ['#c4a0ff', 'Iris'],
  ['#76ceff', 'Sky'], ['#ff809c', 'Rose'], ['#f7dc71', 'Sun'],
].filter(([hex]) => tints.includes(hex)))

export function lobbyTintLabel(hex) {
  return colors.get(hex) ?? null
}

const allowed = new Map()
for (const suit of ['Ranger', 'Pilot', 'Keeper']) {
  if (!suits.includes(suit)) continue
  for (const shell of ['Kite', 'Moth', 'Orb']) {
    if (!shells.includes(shell)) continue
    for (const tint of colors.keys()) {
      const triple = Object.freeze({ suit, shell, tint })
      allowed.set(JSON.stringify(triple), triple)
    }
  }
}

function decode(text) {
  // Match the exact picker export. Never parse input objects or echo raw text.
  return typeof text === 'string' && text.length <= 64 ? allowed.get(text) ?? null : null
}

function selection(suit, shell, tint) {
  if (typeof suit !== 'string' || suit.length > 6 ||
      typeof shell !== 'string' || shell.length > 4 ||
      typeof tint !== 'string' || tint.length !== 7) return null
  return decode(JSON.stringify({ suit, shell, tint }))
}

// Each call returns the next immutable state. The host must keep only the
// latest return value, including on edits, dismissal and explicit cancellation.
function state(status, before = null, proposed = null, confirmed = null) {
  return Object.freeze({
    status, before, proposed, confirmed,
    preview(text, suit, shell, tint) {
      const current = selection(suit, shell, tint)
      if (!current) return state('unavailable')
      const next = decode(text)
      return next ? state('preview', current, next) : state('invalid')
    },
    confirm(text, suit, shell, tint) {
      if (!proposed) return state('no-preview')
      // Both lookups return the same interned records only for exact matches.
      if (decode(text) !== proposed || selection(suit, shell, tint) !== before)
        return state('changed')
      return state('confirmed', null, null, proposed)
    },
    cancel() {
      return state('cancelled')
    },
  })
}

export const lobbyImport = state('idle')
