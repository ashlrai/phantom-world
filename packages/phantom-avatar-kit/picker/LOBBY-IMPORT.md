# Lobby cosmetic import

The [character studio](../studio-lobby/README.md) uses this pure, MIT-licensed adapter to review an exact three-field cosmetic export. The adapter is independent of the DOM, transport and room state. The offline fixture keeps a frozen proposal while its comparison dialog is open.

Verified against the public map at `2be8b31161a9352c9b2b1ca6bdc07cfd8a669279`.

## Host contract

Keep one current immutable state per open dialog. **Replace it with every returned state.** Old snapshots are historical values and must be discarded. Never retain an earlier confirm handler bound to an old snapshot. The host owns the dialog and all UI updates.

```js
import { lobbyImport, lobbyTintLabel } from './lobby-import.mjs'

let review = lobbyImport
const draft = '{"suit":"Pilot","shell":"Kite","tint":"#c4a0ff"}'

// On preview, pass just the three currently selected values.
review = review.preview(draft, 'Keeper', 'Moth', '#ff809c')
// Render review.before and review.proposed as plain text on status "preview".
const label = lobbyTintLabel(review.proposed.tint) // Iris

// Only in the explicit Confirm handler, re-read the draft and all controls.
review = review.confirm(draft, 'Keeper', 'Moth', '#ff809c')
const accepted = review.confirmed // frozen { suit, shell, tint } or null

// On Cancel, Escape, closure, or after consuming the result:
review = review.cancel()
```

Only a non-null `confirmed` result is eligible to replace the three local controls. Keep the lobby’s normal manual picks available at all times. Never pass full form data or submit anything in response to an import. No automatic applying, asynchronous callbacks, storage, telemetry or transport are present.

| Status | UI behavior |
| --- | --- |
| idle, cancelled, no-preview | Disable Confirm. Leave controls untouched. |
| unavailable | A current control is missing or unsupported. Keep manual selection. |
| invalid | Input is not an exact picker export. Discard the preview and offer correction. |
| preview | Show both triples, including the lobby color name and hex. Enable explicit confirmation. |
| changed | The draft or current picks changed. Require a fresh preview. |
| confirmed | Consume the three fields once, then discard the state. |

On every text edit, call preview again or cancel immediately. On manual lobby changes, cancel the preview. Re-read all four inputs on confirmation even if no edit event fired. The pure state machine compares values, not edit histories. Old immutable snapshots cannot be revoked by another snapshot.

## Vocabulary and loss

Outfits are Ranger, Pilot and Keeper. Chief shells are Kite, Moth and Orb. Each combination accepts exactly one of the following six lower-case tints. Only the hex value crosses the boundary.

| Hex | Lobby and studio |
| --- | --- |
| #6bf7d1 | Sea glass |
| #ffab68 | Amber |
| #c4a0ff | Iris |
| #76ceff | Sky |
| #ff809c | Rose |
| #f7dc71 | Sun |

The allowlist intersects these fixed choices with the public map. Unsupported future values require review. Input must be a primitive string, at most 64 characters, in exact compact JSON spelling and field order `suit`, `shell`, `tint`. No trimming, object input, duplicate or extra fields, labels, arbitrary colors or alternate encodings are accepted. The adapter matches complete strings without deserializing external data.

All 54 game triples are expressible. The studio’s Workshop suggestions cover 36 because only four human finishes suggest colors. Select Iris and Sky manually or import them through lobby text. Raw AW1 outfit codes, headpieces, emblems, independent human and chief colors, trim, generation seeds and locks have no slots in the three-field model. The adapter cannot reconstruct them. Names and identifiers are deliberately excluded.

## Verify

From the project root, run `node --test packages/phantom-avatar-kit/test/lobby-import.test.mjs`. The four tests cover exact option lists, all 2,916 before/after combinations, explicit confirmation, cancellation, stale input, malformed records and unavailable controls. No package install is required.
