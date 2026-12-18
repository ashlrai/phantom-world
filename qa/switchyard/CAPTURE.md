# Recording a local run

Use a synthetic, isolated test build. Keep real provider and fleet connections disabled. The file format is a proposed test interface. It imposes no network protocol on the game.

## Drive the scenario

Read the ordered steps in [script.json](script.json). Each step has an ID, a target elapsed time, a machine-readable input and a short instruction. `readScript()` returns a copy. `stimulus(step)` expands the note payload and the changed-text probe. The disconnected client and withheld acknowledgement are local fixture conditions.

For each step, apply the input to the local test build and record the actual observed input, both clients and the room after the step settles. Capture state **before** snapshot delivery on the two rejoin steps. Retain interval evidence such as durable appends and work write attempts even if the final UI hides them. No source change is allowed except the named read-only fixture updates. An expired source is an explicit fixture condition independent of the wall clock.

Use stable normalized IDs across the entire capture. Map the two users to A and B, their chiefs to the two script IDs, their first and second sessions to 1 and 2, and the first retained record to H1 with log position 1. Preserve distinct identities if a second record appears. Keep note text, request key, evidence values, links and ordering unchanged. No personal identifiers belong in the capture.

## Export the observations

Run `node replay.mjs --expand > example.json` for the full inline shape. The example is generated from the golden file. A recorder must populate fields from observations. Missing instrumentation makes the run unverified. Never substitute an expected value for a missing observation.

| Field | Meaning |
| --- | --- |
| `format` | `switchyard.inline.v1` for full per-client observations. The compact golden format uses top-level `views` and `handoffs` dictionaries instead. |
| `scenario`, `origin`, `room`, `work`, `players` | Observed rehearsal identity and player-to-chief mapping. Only synthetic scope is admitted. |
| `frames[].id`, `ms`, `input` | One observation per scripted step. Use integer milliseconds starting at 0 and increasing strictly. Capture the full submitted payload on each send, including retries. |
| `A`, `B` | Each client reports its session, link, scene, accessible text, timeline, visible retained notes and work permissions. Sample the three surfaces independently. |
| `present` | Ready participants in A, B order. A disconnected or synchronizing client has no live projections and no live notes. A clearly separate historical cache is outside this field. |
| `retained`, `appendCount` | Read the actual retained log and cumulative number of durable handoff appends. The count includes duplicates even if a UI collapses them. Read the room observation while both peers are absent. |
| `workPermissions`, `workWrites` | Per-client engineering capabilities and all attempted engineering writes since the last frame. These arrays must be observed empty. Record rejected attempts too. Room notes and cosmetic controls are outside this category. |
| `receipt` | Sender-visible response for that step. No receipt at commit, identical canonical receipt on both retries and conflict on changed text. |
| `answer` | At explain and readback, encode the actual response using the [checklist rubric](CHECKLIST.md). B must identify the retained H1. All other frames use null. |

The inline reader interns identical records. A changed payload with the same identity fails before indexing. Each projection carries its own origin, room and work identifier. Each fresh projection also carries the source revision, claim, worker, attempt, check, tested head, current head, result, gate and reason. Missing and stale projections retain the last revision solely as history. They clear the heads, check and attempt, and mark every current status unknown. A disconnected or syncing client uses null for each live surface.

A note contains `origin: player-note`, its rehearsal scope, room, work, sender, recipient, original key, log position and r8 explanation. It can survive a change of source without changing the current evidence. The log position, connection session and source revision have distinct meanings.

For an in-process test using the same files

```js
import { compact } from './capture.mjs';
import { verify } from './contract.mjs';

export function checkLocalRecording(recording) {
  return verify(compact(recording));
}
```

The oracle rejects omitted steps, unrecognized fields, contradictory content and out-of-order clocks. B's readback can occur at exactly 90,000 ms. Later source probes can finish after that deadline. The synthetic sequence tests a bounded reconnect window without a process restart. It makes no claim about delivery guarantees outside that window.
