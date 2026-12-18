# Founder route · offline integration

The optional build links the existing North Relay broadcast, Kit’s Workshop campaign and the Signal Foundry presentation. It leaves all three default entries alone. North Relay serves as the overlook. Its source selector switches between synthetic cues and a recorded public fixture. Neither source supplies trial results. The fictional assignment comes from the exact synthetic Stamp 01 export. There is no profile transfer.

## Rebuild from the repository root

Start with this Workshop revision in a clean checkout. Node 22+ builds the file without any npm dependencies. Stage these two public Git objects once if the reviewed sibling sources are absent. The local object reader uses only `/usr/bin/git` on macOS and Linux or `C:\Program Files\Git\cmd\git.exe` on Windows. A checkout containing the exact sibling inputs builds without Git. No patch, branch switch, merge or private repository is needed.

```sh
git fetch --no-tags https://github.com/ashlrai/phantom-world.git 345fab660ee8c27518cc38157eff87676adbb396 bb454fb6aac91803b9b3159957e1267bda5961c4
```

Then build offline with one command.

```sh
node packages/factory-workshop/build-route.cjs
```

The result is `packages/factory-workshop/Founder-Route.html`. The builder checks the expected 3,829,384 bytes and SHA-256 `7ca9ecd0b139176c2e70f2872eeee7e806e69731bf2a635ec4186bc4cdf007c6` before writing. A second build compares the existing file and refuses to overwrite different bytes. See `route-lock.json` for the exact source and output pins. Generated files stay out of Git.

## Review order

1. Phantom World main `2aa49635f5398f70ebbd753d0a96acf06e7adeb4` supplies Broadcast Desk. Review the Workshop campaign and local proposal preview separately from the optional integration.
2. Review #45 and #46 independently against that base. The builder reads the exact local checkout files when present and otherwise uses the pinned local Git objects. It never fetches. Source drift requires renewed review. The two sibling paths are disjoint from Workshop.
3. Review the integration commit only after those interfaces. Run the build and the browser check explicitly. Root native checks exercise the Workshop logic independently of both optional siblings.

- [Avatar Kit #45](https://github.com/ashlrai/phantom-world/blob/345fab660ee8c27518cc38157eff87676adbb396/packages/phantom-avatar-kit/visitor/README.md#workshop-proposal) supplies only `workshop-proposal.v1.json`. The builder checks the exact LF-normalized SHA-256 `daf1f1b989e4e3f05ab941a429001a437767f0e6fec8283f475774ba52117a91`. A changed recipient, scope, note or other byte requires a fresh review. Recipient selection, editing, review invalidation and export stay with Avatar Kit. The route renders the fixed worker, sample and note as plain text. No importer or microphone is present. Only the worker ID reaches the receipt. The synthetic parcel note asks about missing text, which the queue test cannot answer.
- [Signal Foundry #46](https://github.com/ashlrai/phantom-world/blob/bb454fb6aac91803b9b3159957e1267bda5961c4/tools/switchyard/district/README.md#read-only-workshop-adapter) supplies `foundryPanel()` and `fromWorkshop()`. Verify the five source files and 24 original WebP plates as a single SHA-256 over ordered name, space, byte length, LF and content, with text normalized to LF. The build uses those same bytes in a fresh temporary directory and excludes the sibling benchmark and its controls.
- Workshop captures its own active ID at test selection. It checks both results before projecting the district’s strict proof fields. Fairness remains a Workshop prerequisite. Only a matching proven view opens the receipt. Revision and exit clear the selection.

## Check and play

```sh
node --test packages/factory-workshop/test/handoff.test.cjs
node packages/factory-workshop/test/route.cjs
```

The second check requires existing Playwright and Chromium. Set `CHROMIUM_PATH` if necessary.

Open the HTML where local scripts are allowed. The sandboxed broadcast is destroyed on **Meet Kit**. Read the Stamp 01 sample and choose Label press and eight moves. Inspect J10. Test earliest due with guard off to see J04 bypassed six times. Revise to guard two with exact plates. Inspect J07 on each seed. Fit the upgrade, change Foundry cameras, then open **Inspect both test receipts** and **Handoff v1**. Back to Kit returns to the ledger. Reload clears everything.

## Handoff v1

`TrialHandoff.project(snapshot, worker)` consumes only the internal in-memory Workshop snapshot after fitting. There is no import, cross-frame message, storage or submission. It compares the full installed and current job records with fresh computations on both seeds. Missing stamps, edits, non-wins and gate failures produce no Foundry proof. A player may revise inside Workshop.

- `version` is 1. `trialId` identifies a repeatable fixture pair by version, station, cap, worker ID and design. Equal repeats intentionally share an ID.
- `scenario` specifies synthetic engine version, zero-based station, ordered seeds, jobs, presses, ticks and maximum moves per side per seed. `selectedWorker` is the synthetic worker ID.
- `baseline` and `candidate` carry policy, guard (null means off) and rack. `score` sums late ticks across seeds. Saved ticks equal baseline minus challenger. Each seed must independently improve.
- `hardGateVerdict` covers correctness, isolation, accessibility (minimum type), fairness and budget, across both sides and seeds. The adapter sends the district only its existing presentation fields after validation.
- `evidence` is the same-page fragment for the two receipts while displayed. It expires when leaving Foundry. This is repeatable synthetic evidence with no external authority. The separate review preview remains unsubmitted and execution unconfirmed.
