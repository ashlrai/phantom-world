# The Receipt Line · First Shift watch reference

This offline spectator opens on a paused historical replay. A separate synthetic simulation exercises missed events and recovery. Base inspected at [Phantom World 2be8b31](https://github.com/ashlrai/phantom-world/tree/2be8b31161a9352c9b2b1ca6bdc07cfd8a669279). No other package is required.

## Open the archive

From `packages/watch-snapshots`, run `node build.mjs` with Node 22 or newer and open the generated `index.html` in a browser with Web Crypto. No server, installation, connection, registration, microphone or player account is required. The portable entry has a restrictive content security policy. No fetch, audio, room or job operations are implemented.

Choose **Historical · GitHub** or **Synthetic simulation** under Edition. The two programs have independent evidence, clocks, captions and receipt lists. A historical session starts at the empty opening. It never reads or saves a simulation bookmark. No edition has a live input. The simulation alone has a Follow button.

Use **Jump to receipt** with Tab and the arrow keys, then Tab to Go and press Enter. The film pauses and moves focus to the selected heading. Tab to the source disclosure under Evidence. Space or Enter opens and closes it without changing playback. It shows the source URLs and full commit hashes. They are plain text, so visiting a receipt never navigates away or calls GitHub. The source clock holds on the last recorded event while the 72-second playback clock advances.

### Historical cuts

| Replay | Evidence visible |
| --- | --- |
| 00:00 | No receipt is visible. |
| 00:05 | GitHub recorded publication of v4.0.10 at 05:50:36 UTC on 17 December 2026. This does not verify signed rollout, an artifact or an installation. |
| 00:16 and 00:24 | The selected Fast gate job was created and started, respectively. |
| 00:32 | No intermediate step is available in this selection. The start time stays put. |
| 00:43 | That job completed successfully. The result covers only one job on the captured candidate head. |
| 00:57 | A separate tag lookup on 18 December resolved to a different commit. No release provenance chain can be inferred from that CI result. |
| 01:06 | The current state remains unknown. |

See [CAPTURE.md](CAPTURE.md) for the pinned URLs, source clocks, exact SHA values, sanitization and reader checks. The historical records are explicitly stale for present-tense claims. The decorative illustration never represents a worker.

## Synthetic simulation

This is an **offline simulation** with six fabricated Phantom work receipts on 1 January 2030 UTC. There is no live mode. The floating parcels are decorative. A hash-verified synthetic record alone says nothing about actual work.

1. Each time you select this edition, the simulated channel advances from 00:00 to 01:12. The top right clock is the simulated UTC position. The observation and expiry clocks in Evidence belong to the last verified receipt.
2. Drag the scrubber or select any chapter to switch to paused **Replay**. The complete prerecorded timeline is available, including later seconds. Press Play to continue replay. The simulation clock advances independently until 01:12. Follow simulation or F returns to its position. A fresh page starts its own simulation clock.
3. Space toggles playback on the timeline or page. Buttons, menus and the source disclosure keep their native keyboard behavior. Left and right seek five seconds, or one second on the focused native range. Home and End work on the range. The changing evidence status has a polite announcement. Reduced motion removes the decorative movement. Hiding the page pauses viewing in replay.
4. Playback is **session only**. Select Backfill at 00:29 and choose **Remember** to save that one point in this browser. Playback and seeking leave it unchanged. Reopen the same file in the same profile, select Synthetic simulation and choose **Resume** to pause at 00:29. **Clear** is available in both editions and removes the simulation bookmark without changing the playhead or interrupting playback.
5. To isolate the viewer in an existing offline host, use an iframe with `sandbox="allow-scripts"` and `referrerpolicy="no-referrer"`. No parent messaging, same-origin permission or public URL is needed. An opaque sandbox intentionally has no cross-session bookmark.

Only these three button actions touch local storage. Remember replaces `phantom.watch.synthetic.v2` with a checkpoint and a save time in Unix milliseconds, for example `shift-v2@29|1800000000000`. Resume accepts a point for 24 hours by the device clock. It ignores undated automatic saves, malformed values, future dates and expired points. Expiry prevents resume. The value stays until you clear or replace it, or the browser removes it. No other keys are inspected or modified. Storage on file URLs depends on the browser. Blocked actions report failure and playback continues.

### Check the synthetic evidence boundaries

| Replay | What viewers can see |
| --- | --- |
| 00:00 | PHM-DEMO-101 proposes a change. |
| 00:06 | PHM-DEMO-102 records a queue entry. The 00:12 refresh repeats it and never extends expiry. |
| 00:18 | That receipt expires. The current state is unknown and the previous observation stays visible. |
| 00:25 | PHM-DEMO-104 requests review. The absence of 103 appears explicitly, with no inferred time. |
| 00:29 | A separate historical read verifies 103, observed at 00:22. It fills the gap without moving the head back from 104. Seeking to 00:28 hides it again. |
| 00:38 | PHM-DEMO-105 records one synthetic check result. No publication claim follows. |
| 00:55 | The object for 106 fails digest verification. 105 remains historical. |
| 00:59 | A matching retry reveals a revision proposal. Its original observation time is 00:55 and it expires at 01:07. The earlier check does not transfer to this revision. |
| 01:07 | Current state is unknown through the end of the recording. |

Quiet captions explicitly identify intervals without a new receipt. The observation clock never advances on a cache hit, a failed transfer, a retry or a replay seek.

### Synthetic reader and publication format

`evidence.mjs` contains the entire synthetic allowlist. Each record has immutable version, edition, sequence, UTC observation time in milliseconds, source type, receipt ID, expiration and event kind. Receipt IDs are the local provenance references. There are no external evidence URLs. Exact matches project to a fresh canonical representation of the allowlisted record. Unrecognized core fields fail closed. Other fields are discarded before serialization. Display text is local, assigned via textContent. The browser exposes no arbitrary input, upload or remote ingestion path.

`reader.mjs` verifies canonical UTF-8 JSON. A 256-byte maximum pointer contains v, channel, seq, at and sha256. The immutable object is capped at 512 bytes and additionally binds the source, receipt, expiresAt and kind. Field order and canonical encoding are checked. Body bytes are copied before hashing. SHA-256 detects content mismatches. It cannot authenticate a publisher who can replace the whole application.

The conceptual shared pointer key is `watch/shift-demo/v2/latest.json`. Immutable keys are `watch/shift-demo/v2/objects/<lowercase SHA-256>.json`. A future static publisher could distribute verified objects before updating a short-lived shared pointer. Use separate anonymous asset paths, no credentials or reader-specific cache keys, bounded responses, request timeouts, and no persistent negative caching. These are design notes. The supplied lookup is an in-memory map only.

`rehearsal.mjs` runs the actual reader, queue and object cache during startup. It prepares 73 immutable cuts using only the receipt prefix visible at each simulated second. The browser chooses these cuts by playhead position. No sequential network history is required. The bounded push adapter holds one active lookup plus one waiting pointer. A later accepted push replaces the waiting pointer. This intentionally sacrifices intermediate deliveries for bounded space. Missing history must be retrieved separately. The fixture uses a known receipt index and a separate history reader. A latest pointer alone cannot reconstruct history.

## Reproduce verification

From this directory run the following commands.

```sh
node build.mjs
node --test test/watch.test.mjs test/history.test.mjs
node bench.mjs
python3 test/browser.py index.html
```

In a full checkout also run `node --test test/contracts.mjs`. It imports the merged CI and release modules from their own sibling directories and supplies only offline responses. The portable build and its own tests do not depend on them.

The optional browser check uses an already installed Python Playwright and Chromium. Set CHROMIUM if required. It compares generated bytes, loads them in memory with the browser offline, tests keyboard and pointer playback, crosses all evidence boundaries, checks five widths, traces storage calls, tests manual resume across independent contexts and exercises the restricted iframe. The managed browser blocks direct file navigation, so local-file persistence on a particular device remains unverified. See [BENCHMARK.md](BENCHMARK.md) for measured results.

Original scene and code under the included MIT license. The generated HTML is separate from the source patch.
