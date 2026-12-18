// SPDX-License-Identifier: MIT
import { importChoices, exportChoices } from './choices.mjs'
import { lobbyImport } from '../picker/lobby-import.mjs'

export const encode = v => exportChoices(v.suit, v.shell, v.tint)
const triple = v => [v.suit, v.shell, v.tint]
function createPlayer(...fields) {
  const current = importChoices(exportChoices(...fields))
  return { current, draft:current, receipt:null }
}

// Each player has a separate draft. Only the active, unmodified review may
// replace a confirmed look. No room, storage or DOM dependencies.
export function createStudio() {
  const slots = [createPlayer('Ranger','Orb','#ffab68'),createPlayer('Keeper','Moth','#6bf7d1')]
  let active = 0, pending = null
  function snapshot(index = active) {
    if (index !== 0 && index !== 1) throw RangeError('Unknown player')
    return Object.freeze({ index, ...slots[index], dirty:slots[index].draft !== slots[index].current })
  }
  function cancel() {
    if (pending) pending.check.cancel()
    pending = null
  }
  function select(index) {
    const next = snapshot(index)
    cancel()
    active = index
    return next
  }
  function change(suit,shell,tint) {
    cancel()
    slots[active].draft = importChoices(exportChoices(suit,shell,tint))
  }
  function review(kind, text) {
    cancel()
    const {current,draft,receipt} = slots[active]
    if (kind === 'draft') text = encode(draft)
    else if (kind === 'undo' && receipt) text = encode(receipt.before)
    else if (kind !== 'import') return null
    const check = lobbyImport.preview(text,...triple(current))
    if (!check.proposed) return null
    const card = Object.freeze({ index:active, kind, before:check.before, after:check.proposed,
      replacesDraft:current !== draft && encode(draft) !== text })
    pending = {card,check,text,draft}
    return card
  }
  function confirm(card) {
    const prev = pending
    pending = null
    const slot = slots[active]
    if (!prev || prev.card !== card || card.index !== active || prev.draft !== slot.draft) return null
    const {confirmed} = prev.check.confirm(prev.text,...triple(slot.current))
    if (!confirmed) return null
    slot.receipt = Object.freeze({index:active, before:slot.current, after:confirmed, kind:card.kind})
    slot.current = slot.draft = importChoices(encode(confirmed))
    return slot.receipt
  }
  function discard() {
    cancel()
    slots[active].draft = slots[active].current
  }
  return Object.freeze({snapshot,select,change,review,confirm,cancel,discard})
}
