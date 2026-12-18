# Observatory display contract v1

This is a small World-side projection for a specific audience. It is deliberately separate from the game's optional host observation file and from Phantom's native reports. Raw upstream payloads fail validation. The example supplies only synthetic data.

## Opt in before exporting

An authorized host decides which records, attributes and relationships an audience may see. Omit all other rows and remove references to them. Every included row requires `share: true`. This declaration records a selection. It cannot establish consent, authenticity or user permissions. Keep the mapping between numbered slots and actual records outside this package. Allocate new slots for new identities within a stream.

No free-form strings, names, machine addresses, identifiers from a provider, credentials, billing details, private paths, prompt text, raw logs, process IDs, grants or executable commands are accepted. Counts and links may still be sensitive. Do not send data to unauthorized viewers. The package cannot prevent a sender from lying or encoding information in permitted values.

## One complete snapshot

Send `link.receive(text, now)` a JSON string of at most 32,768 ASCII bytes. Use ordinary `JSON.stringify` output. Indentation is allowed. Keys are unique. All permitted strings are fixed tokens with no whitespace. Alternate escapes, duplicate keys and noncanonical numbers fail the compact round-trip check. All fields below are required, including nullable fields. Unknown fields, duplicate aliases, dangling references and wrong types reject the entire frame.

```json
{
  "schema": "phantom-world.observatory.v1",
  "kind": "exercise",
  "source": 1,
  "revision": 1,
  "observedAt": 1767290400000,
  "nodes": [
    { "id": 1, "share": true, "at": 1767290397000, "platform": "darwin", "caps": ["build"], "reachable": true, "readiness": "ready" }
  ],
  "sessions": [
    { "id": 1, "share": true, "at": 1767290398000, "node": 1, "live": "yes", "pool": 1 }
  ],
  "pools": [
    { "id": 1, "share": true, "at": 1767290399000, "node": 1, "connected": true, "available": true, "lanes": 2, "busy": 2 }
  ],
  "work": [
    { "id": 1, "share": true, "at": 1767290399000, "session": 1, "state": "stalled" }
  ]
}
```

Use the sample's `observedAt` as its exercise clock. The full [fixture](exercise.js) has 18 records.

- `kind` is `exercise` or `observation`. An observation is an unsigned, selected host report. It establishes no live connection. Pin the kind and source at reader construction.
- `source` and all record IDs are local integer slots 1–99. IDs are unique within a table. A node and a session with the same number have no implied relationship.
- `revision` is a positive safe integer increasing within this source. A higher revision replaces all previous rows. Gaps are allowed. Identical revisions require the same canonical JSON including key and array order.
- `observedAt`, caller `now` and row `at` are nonnegative safe integer UTC milliseconds. Row time may be null. A row must not postdate the envelope. The caller supplies a nondecreasing clock.
- At most 12 nodes and 32 each of sessions, pools and work may be included. Empty arrays are allowed. An empty opted-in set cannot establish that the whole fleet is empty.

| Table | Required fields beyond id, share and at | What can be concluded |
| --- | --- | --- |
| `nodes` | `platform` is darwin, win32 or linux. `caps` is a unique subset of build, test and review. `reachable` is true, false or null. `readiness` is ready, degraded, blocked or unknown. | Reachability is a reported signal. False needs explicit disconnection evidence. Missing heartbeats yield unknown. Advertised capability and reported readiness are independent. |
| `sessions` | `node` references an included node. `live` is yes, no or unknown. `pool` is null or an explicit same-node pool slot. | Only a fresh yes establishes observed worker presence. No describes a process check that found none. A worker proves neither progress nor completion. |
| `pools` | `node` references an included node. `connected` and `available` are true, false or null. `lanes` and `busy` are both null or integers with 0 ≤ busy ≤ lanes ≤ 64. | A reporting link is separate from availability. When connected is not true, availability must be null. Only an available pool may provide counts. Free lanes equal lanes minus busy only when both are measured. |
| `work` | `session` references an included worker session or is null. `state` is healthy, stalled, guardrail-stall, claimed-no-worker or unknown. | The first three require a session reference and current observed worker. Claimed-no-worker needs explicit evidence of that condition with a null session. Unknown accepts either. |

All evidence for a row must be contemporaneous. Use the oldest supporting observation for `at`. Omit an optional fact or withhold the report if its timestamp or exact binding cannot be established. The exporter must verify an exact attempt and worker association before assigning a link. Never link by matching names, a nearby node, available lanes, player presence or a displayed provider label.

## Ordering, clocks and failure

1. `create({ kind, source })` returns a reader with no current facts. Allocate one per origin, stream and audience. `reader.connect()` invalidates the previous callback and clears current rows. An old handle's receive or close returns `superseded`.
2. A well-formed different kind or source returns `foreign` without advancing this reader's clock. Invalid input on the selected connection returns `invalid` and clears current facts. Errors omit input values.
3. A lower valid revision returns `older` without changing the accepted frame. A current identical revision returns `duplicate` and cannot extend freshness. Changed content at the current revision returns `conflict` and clears the view. Reusing a retired revision returns `retired`.
4. A regressing caller clock, a regressing envelope timestamp on a higher revision or a future envelope fails closed. A fresh higher revision with a valid clock can recover. Reader restart forgets its in-memory history. A host needing continuity must manage that boundary.
5. `reader.read(now)` reevaluates both clocks. At exactly 60,000 ms the reading is fresh. At 60,001 ms the affected row is stale. Null time means missing. Suppress current indications, capacity, capabilities and live links in those cases. The fresh envelope can still name a platform, host grouping or the age of a referenced session.
6. A fresh lane report with an expired, missing or unobserved session becomes unknown. Its `sessionEvidence` may identify the prerequisite and its age for inspection. Only `session` indicates a currently observed link. A session's pool attribution also needs a current session and fresh referenced pool record. Attribution establishes no shared funding, ownership or permission.
7. `link.close()`, a bad frame or full expiry clears the operational projection immediately on the next read. A reconnect requires a fresh higher revision, even after a brief gap. Do not reuse an earlier read result.

The frozen output always declares `authority: "none"`. If the entire source is unavailable, rows are empty, `coverage` is null and `revision` is solely the last accepted number. A fresh frame includes counts of the selected records and their freshness. These counts never aggregate money, provider capacity or jobs by inference. `decode(text)` only validates structure and returns a frozen input for tooling. Display the time-checked output of `read(now)` instead.
