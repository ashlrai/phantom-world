# Optional Phantom observation v1

The default game needs no feed. To exercise the entire rendering path without real machines, run `npm run observe:demo`. Open the printed host-only link, then create a room. The demo cycles a synthetic claim through no worker, observed execution and a stale report every nine seconds. The label is **Exercise**. The two test machines are independent of the two human seats. Click the feed indicator to see exact totals and recorded clock medians.

## Explicit file attachment

Write the file from real Phantom output with the [observer bridge](../packages/phantom-observer-bridge). It runs `phm fleet claim-execution --json`, `phm node readiness --json` and `phm fleet replay --json`, or reads their captured output, keeps only the named claim row and the fields below, and replaces the file atomically. Its [conformance reports](../packages/phantom-observer-bridge/conformance) come from Phantom's own CLI code.

Run `npm start -- --observe ./observation.json` for an unsigned host export, or add `--observer-key ./observer-public.pem` for a pinned external Ed25519 observer. Use files directly inside the working directory. This also applies to saved pairs. For a separate export directory, the host must select it independently, for example on POSIX

```sh
PHANTOM_WORLD_OBSERVER_DIR=/abs/dir npm start -- --observe /abs/dir/observation.json
```

The directory setting replaces the default. Choose a JSON observation and optional public PEM key in the same directory. Use the extensions `.json` and `.pem` and file names containing only letters, numbers, spaces, underscores, periods or hyphens. The host process is the only file reader. The game never runs Phantom or scans a home directory. The file reader is designed for a POSIX host, opens a bounded regular file read-only and rejects a final-component symlink. Use host-controlled directories and paths without parent (`..`) segments for both files. The reader pins the resolved directory when it first becomes available. Replace the file atomically within that directory. Do not embed secrets or unrelated reports.

The observer URL contains a random host capability in the fragment. The browser removes it from the address bar and uses it only to enroll the owner. Creating an ordinary room at the plain URL yields no feed. At most one observer room may be open. Give player two only the one-use in-game seat key if both people may see the selected data. A browser cannot provide an observer path, payload or trust key. No default key ships with the game.

## Payload

The following fields define the **World sidecar format**. It wraps upstream reports and adds explicit scope. It is not an upstream Phantom command. The [runnable example](../fixtures/observation.js) produces an exercise payload. To inspect a standalone example at the current clock use

```sh
node --input-type=module -e "import {example} from './fixtures/observation.js'; console.log(JSON.stringify(example(Date.now()), null, 2))"
```

| Field | Rule |
| --- | --- |
| `schema` | `phantom-world.observe.v1` |
| `kind` | `observation` or `exercise`. Exercises cannot carry trusted history |
| `revision` | Monotone positive integer. Identical content may repeat at the same revision. Changed bytes need a new revision |
| `observedAt` | UTC ISO timestamp, second or millisecond precision. Future observations and ages over 60 s fail closed |
| `subject` | Object with an exact `owner/repo` in `repo`, safe `claimId`, uppercase `RQ-…` `jobId`, positive integer `attempt` and 40-hex candidate `head` |
| `claimExecution` | Selected `fleet.claim-execution.v1` report from `phm fleet claim-execution --json`, or null for a completed signed history |
| `nodes` | Array of zero to two objects. Each contains slot 1 or 2, `shareCapacity: true` and `snapshot`. Omit nodes without consent |
| `replay` | Optional `fleet.replay.v1` summary from `phm fleet replay --json`. Never use a recording flag |
| `history` | Optional external attestation as described below |

Use only a deliberately selected **public or synthetic** job, node and summary. An authorized exporter outside the game must bind the correct attempt and head. Native claim reports alone have no attempt or head field. The server never emits claim text, claim ID, job routing token, username, worker PID, hostname, pool label, provider, grant, exception, transcript, path or raw report. The opted-in candidate SHA, attempt and revision are shown. Node capacity and stage timing can still be sensitive. Omit them when not intended for both seats.

A claim needs `authority: "none"`, a known ledger, a fresh `asOf`, exactly one matching scoped row, and unexpired positive lifetime. A worker needs a healthy process observation, `RUNNING`, positive integer PID, valid lane and tier labels, and nonnegative integer or null age. `CLAIMED_NO_WORKER` with a null worker means claimed. An unknown or unavailable process stays unknown. Worker's elapsed runtime is not report freshness.

A node snapshot can be raw `phantom.node-readiness` with `schemaVersion: 1`, or the read-only `phm node readiness --json` envelope. Only a fresh, opted-in node with self-consistent nonnegative lane counts contributes capacity. Unavailable pools are excluded. A blocked node's free-lane count is an observation, never permission to allocate it. Missing medians are null, never zero by inference.

## Optional signed history

Without a pinned key, the projection is **Unsigned host export** or **Synthetic exercise**. Neither may assert a verified check or publication. With a key, the file must instead be a JSON wrapper with `schema: "phantom-world.signed.v1"`, `payload` and `signature`. Both fields are unpadded base64url. The external observer signs the exact UTF-8 payload bytes using Ed25519. The public key is a PEM SPKI file. Unknown wrappers, invalid signatures, a wrong key and unsigned downgrades fail closed. No signing service or private key is included.

The external observer is trusted only by host configuration. A signature authenticates that observer's report. It does not independently prove provider behavior. A signed exercise remains an exercise. Use fresh signed observations to keep a completed historical job visible. The following three `history` members each carry precisely the same `subject` as the envelope.

1. `run` has `startedAt`, `finishedAt` and `report`. The report is a contemporaneous qualifying RUNNING claim observation during the run.
2. `check` has positive `id`, `required: true`, matching `head`, `completedAt` at or after finish and `conclusion`. Failure blocks. Success establishes a checked state. Skipped and malformed reports stay unknown.
3. `publication` is optional. It requires matching `checkId` and `head`, positive `pr`, `merged: true`, an actual separate merge `commit`, and `mergedAt` between check completion and envelope observation. Missing publication keeps a passed job checked. Mismatches cannot open a gate.

See [tests](../test/phantom.test.js) for exact sample fields and in-memory ephemeral test signing. No test key is accepted by default. The observer polls once per second. Deletion, malformed bytes, stale reports and rollback yield unknown. The default process keeps its revision high-water mark in memory. The [saved pair service](durable-rooms.md) persists rollback guards independently for the explicitly selected room. Re-provision trust deliberately after a restart. The maximum file size is 256 KiB, including the signed wrapper.

## Evidence versus play

A game decision cannot modify the feed. An observed work state cannot move the rehearsal train. The Shift timeline and the feed indicator have separate labels and clocks. The companion never writes back to Phantom, sends code, requests credentials, starts providers, issues approvals, or spends execution capacity.
