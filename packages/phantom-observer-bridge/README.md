# Phantom observer bridge

Write the optional [observer file](../../docs/observer.md) from the JSON that Phantom's own read-only verbs print. Until now the game could read a sidecar but nothing in this repository produced one from real Phantom output, so the only working feed was the synthetic `npm run observe:demo`. The bridge closes that gap without giving the game any new reach: it runs outside the server, the server still only reads one host-selected file, and every value it writes comes from Phantom.

## Use it

Name the one job you want both seats to see. Attempt and head are **your assertion**. Phantom's claim report carries neither, so the file is an **Unsigned host export** and can never show a verified check or merge.

With files you captured yourself (each holds the stdout of one command):

```sh
phm fleet claim-execution --json > /abs/dir/claims.json
phm node readiness --json        > /abs/dir/node.json     # optional, never --write
phm fleet replay --json          > /abs/dir/replay.json   # optional, never --record

npm run --silent observe:export -- --out /abs/dir/observation.json \
  --claim-id CLAIM --job RQ-… --repo OWNER/NAME --attempt 1 --head FULL_SHA \
  --claims /abs/dir/claims.json --node1 /abs/dir/node.json --replay /abs/dir/replay.json
```

Or let the bridge run exactly those three verbs itself, without a shell, and rewrite the file every few seconds:

```sh
npm run --silent observe:export -- --out /abs/dir/observation.json \
  --claim-id CLAIM --job RQ-… --repo OWNER/NAME --attempt 1 --head FULL_SHA \
  --phm phm --this-node 1 --with-replay --every 5
```

Then select that [export directory](../../docs/observer.md) and start the game with `PHANTOM_WORLD_OBSERVER_DIR=/abs/dir npm start -- --observe /abs/dir/observation.json` on POSIX. Each write prints what World will show for that file at that moment, for example `World will show: running · A fresh, matching process was observed. · node 1 ready 2/4 busy`. Notes on stderr explain an unknown result, such as a stale capture or a missing claim.

| Flag | Meaning |
| --- | --- |
| `--claims FILE` or `--phm COMMAND` | Claim source. Exactly one is required |
| `--node1 FILE`, `--node2 FILE` | Opt a captured node into slot 1 or 2. Omitted nodes are not exported |
| `--this-node 1\|2` | With `--phm`, export this computer's readiness in that slot |
| `--replay FILE`, `--with-replay` | Add aggregate stage medians |
| `--every SECONDS` | Rewrite every 2 to 50 seconds until stopped. A failed read writes nothing, so World lets the last file expire after 60 seconds |

Exit codes: 0 written, 1 input refused or unreadable (nothing written), 2 usage.

## What is written

| Source | Kept | Dropped |
| --- | --- | --- |
| `fleet.claim-execution.v1` | `schema`, `authority`, `asOf`, `ledger`, `processes`, and only the named claim's row: `claimId`, `repo`, `jobId`, `state`, `expiresInSeconds`, worker `pid`, `lane`, `tier`, `ageSeconds` | Every other claim, `agent`, `counts`, `reasons`, `note`, `framed` |
| `phantom.node-readiness` v1 | `schema`, `schemaVersion`, `generatedAt`, `status`, `capacity`, pool `available`/`laneCapacity`/`lanesBusy`, grant `granted`/`required`, CLI `status`, blocker `severity`. Array lengths stay the same | Node identity and hostname, platform, pool and provider names, grant and CLI names, every detail, reason and fix, lane triage paths |
| `fleet.replay.v1` | `schema`, `known`, `jobs`, each stage's `stage`, `jobs`, `p50_ms` | Totals, p95, max, slowest stage, ledger flags |

The bridge refuses a `--write` readiness envelope and a `--record` replay, because neither is a read-only report. It never rewrites a value. When Phantom recorded a claim with a bare repository name, the row is kept as written and World shows unknown, because World binds the exact `owner/name`.

The file is written beside its destination with owner-only permissions, flushed, then renamed into place. Revisions follow whole seconds and always exceed the previous file's revision, so a restarted bridge never looks like a rollback.

## Conformance with Phantom

[conformance/](conformance) holds twelve reports that **Phantom's own CLI handlers produced** at the commit recorded in each file, from synthetic injected inputs. Phantom computed every field. The tests check that World's adapters read each one as expected and that the bridge's scoping and redaction change no projection.

To refresh them after Phantom changes a report, check out [ashlrai/phantom](https://github.com/ashlrai/phantom) and run, with Node 22.18 or newer:

```sh
node packages/phantom-observer-bridge/tools/generate-conformance.mjs --phantom /abs/path/to/phantom
```

The generator uses the same injection seams as Phantom's tests. Readers that would touch a host (coordination ledger, process table, metrics root) and the `--frame` agent-bus formatter are replaced by small modules in [strip-hooks.mjs](tools/strip-hooks.mjs). It needs no Phantom dependencies and makes no network request.

## Limits

- The bridge cannot prove which attempt or commit a worker is running. Bind the subject deliberately.
- Only public or synthetic jobs and nodes belong in a file that two seats can see. Lane counts and stage timing can still be sensitive.
- Signed history is out of scope. A host that needs **Signed observer** status must sign the payload with its own external observer as the [observer contract](../../docs/observer.md) describes.
