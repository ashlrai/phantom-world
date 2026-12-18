# Switchyard QA · two players, one stopped train

**Newcomer task** — Explain why the train stopped and leave a handoff the other player can use in 90 seconds.

The brake check passed on `sim:track-a`. The train needs evidence for `sim:track-b`. A running attempt does not cover that gap. A leaves a note asking B to find a passing check for the current head. B reconnects, finds the note and reads back the next step.

This folder is an independent MIT-licensed test kit. It uses Node built-ins only and runs offline. It contains no game, server, renderer, sockets, provider clients, assets or real fleet state.

## Run locally

Use Node 22 or newer. Tested on Node 24.22.3. From the extracted folder or the project root, run

```sh
cd qa/switchyard
node --test *.test.mjs
node replay.mjs --timeline
node replay.mjs --json
```

The checked-in [golden observation file](golden.json) is an example of a passing run. The [input script](script.json) and [oracle](contract.mjs) are separate. The oracle checks every capture, including the golden one. It reads neither a remote source nor wall-clock time. No install or environment variables are required.

| Scripted time | What the observer should see |
| --- | --- |
| 0–18 s | Two players and distinct chiefs see the same claim. At r7 there is explicitly no worker. A source update at r8 shows an attempt running. |
| 25–34 s | The scene, text view and timeline agree. A identifies both heads and the missing check. |
| 38–45 s | B goes offline. A sends H1. The room retains it but A misses the acknowledgement. Both disconnect. |
| 49–58 s | Each reconnect starts a new session. B ignores a late session 1 snapshot. Both see exactly one H1 after syncing. |
| 61–69 s | Two identical retries return the same receipt. A different payload with that key conflicts. B opens H1 and explains what to do. |
| 72–90 s | Source loss makes current facts unknown even with both players present. A cached observation cannot revive them. Fresh r9 recovers, then expires. H1 stays a historical note about r8. |

The example reaches readback at 69 seconds. That is a scripted target. Use the [manual checklist](CHECKLIST.md) for uncoached completion times, keyboard and touch access, and device frame pacing.

## Which source is real?

[Phantom World’s Switchyard brief](https://github.com/ashlrai/phantom-world/blob/322fa816e8f3fbfba4d79fafc81d9b17c6b7c336/README.md#L7-L21) describes the evidence boundaries. The public work anchor is [Phantom PR #10744](https://github.com/ashlrai/phantom/pull/10744) at [head 1c05fd14](https://github.com/ashlrai/phantom/commit/1c05fd14eb6ceb92e5c2db23212f055231d6f365). The PR was merged. Its separate [merge commit](https://github.com/ashlrai/phantom/commit/a4fbdbbf38b676763b4425b893c91ae5f52c3381) is recorded to prevent substituting it for the head. [Source metadata](sources.json) pins both repositories. Only historical public metadata is included.

All train, claim, worker, check, connection and player observations are original **synthetic rehearsal** data. The public item supplies no check result or stop reason. Its identifiers stay outside the script and capture. No fleet action can be authorized by presence, a chief, replay, a player message or a green rehearsal check.

## Test a local integration

1. Follow [the capture contract](CAPTURE.md) in an isolated local test environment with synthetic data and two independently measured clients.
2. Use `node replay.mjs --expand > example.json` to inspect the fully expanded observation format. Store actual observations in a separate file.
3. Run `node replay.mjs --json ./observed.json` or `node replay.mjs --timeline ./observed.json`. A failure identifies the checkpoint and field. Exit codes are 0 for pass, 1 for an invalid capture and 2 for usage errors.

The golden run establishes that the checks and fixtures work together. A real integration still needs an independent capture, local two-client verification, human trials and device measurements. A capture can demonstrate the visible results of the specified retry sequence. It cannot authenticate its recorder or establish durability under arbitrary server failures.
