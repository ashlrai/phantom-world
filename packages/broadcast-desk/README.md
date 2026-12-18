# Phantom World · Broadcast Desk

**North Relay** is a silent 16:9 channel for local rehearsal and screen capture. Moonlight, fireflies, the observatory and the railway are fictional scenery. Only the caption strip reports evidence. There are no accounts, service integrations, external artwork, network calls, microphones, audio, tracking, storage or incoming feeds. Nothing publishes from this package.

## Start

Open the standalone HTML in a browser that allows local files. To generate that file from this source, run `node build.mjs` here with Node 22 or later and open the resulting `index.html`. The generated file is ignored by Git. No installation or World server is needed.

The silent synthetic schedule starts automatically. Choose **Recorded** for the public fixture. Each source starts at its beginning and repeats with the same codes. Switching sources preserves the pause setting. Pause before switching to inspect the opening frame. A hidden document suspends playback, so keep the capture window visible.

| Control | Effect |
| --- | --- |
| Pause, P, or Space outside a button or input | Freeze or resume the program clock and illustration |
| Still view or M | Freeze the illustration while the clock and captions continue. Reduced motion starts in this mode. |
| Simulate loss or D | Hold the last frame and evidence time, label the interruption, and lock seeking and source changes |
| Reconnect or D again | Return to the held second. No missed events are added. Paused programs stay paused. |
| Capture view or C | Hide controls, retain provenance, and fit a 16:9 image inside the window |
| Escape, C or double-click the image | Leave capture view |
| Slider or cue code and Go | Jump to a second and pause. Enter works in the code field. |

**A viewer can quote a cue code without sharing a URL, file path or account.** For example, `R1.03.01:23` means recorded edition 1, chapter 03, 1 minute 23 seconds into the program. Enter it in another copy of this edition. The desk checks the chapter against the second. `S1.02.00:30` visits the synthetic quiet interval. The last two fields are elapsed program minutes and seconds. They never identify a wall clock or a new event. Codes recur on each loop. There is no clipboard access or automatic sharing.

This desk has no join flow. A separate, reviewed community entrance could explain the code and let visitors opt in elsewhere. Keep memberships, invite tokens, session keys and participant information outside the captured picture.

## What viewers can infer

**Rehearsal · S1 · 02:00** uses invented production cues at 00:00, 00:23, 01:23 and 01:45. The lower right shows the last synthetic cue offset. The passage of time never creates a work result.

**Recorded · R1 · 06:20** follows the [public Phantom fixture](https://github.com/ashlrai/phantom-world/blob/b0eab03b44cc9db275523b645905fb6ae694c8d7/fixtures/phantom-14518.json) from [Phantom World main at b0eab03](https://github.com/ashlrai/phantom-world/commit/b0eab03b44cc9db275523b645905fb6ae694c8d7). The Git blob is `7e42611d85b1c5c6f3554f98b4192dd68da19862`. The builder checks its LF-normalized SHA-256 before embedding it in the hashed script. [Provenance notes](https://github.com/ashlrai/phantom-world/blob/b0eab03b44cc9db275523b645905fb6ae694c8d7/docs/provenance.md) identify [PR #14518](https://github.com/ashlrai/phantom/pull/14518), [one Fast gate job](https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937) and [its separate merge receipt](https://github.com/ashlrai/phantom/commit/90d71f5cd4aba3c1d2cd7fef645094e900983418).

| Program position | Last receipt on 17 Dec 2026 UTC | Recorded fact |
| --- | --- | --- |
| 00:00 | 22:50:40 | PR opened on head 41d43461d7242b1d9e868a9ac1b7e9cb8786962d |
| 00:04 | 22:50:44 | Job 154739757937 created in run 50177037388, attempt 1 |
| 00:22 | 22:51:02 | Selected job started |
| 02:25 | 22:53:05 | Fast gate passed on the same head |
| 05:50 | 22:56:30 | PR merged into master as 90d71f5cd4aba3c1d2cd7fef645094e900983418 |

The UTC label stays on the last receipt. After 12 seconds the strip explicitly describes the quiet interval. No omitted step, stale checkpoint or animated light counts as evidence. The last receipt holds for 30 seconds before the archive repeats. All other checks, live activity, worker identity, deployment and installation are unknown. The desk never polls a provider or authenticates a modified copy.

**Signal lost** is a local fault simulation. It proves nothing about GitHub or a streaming service. The slate identifies the held source and time. Reconnection is a local clock operation. It cannot recover external data.

## Private OBS rehearsal checklist

1. Use a dedicated local profile with notifications, extensions, autofill, sync and remote control disabled. Close messages, private repositories, dashboards, terminals, job logs, password managers and participant lists. Keep the approved HTML alone in the capture window. Use a neutral file name.
2. In OBS or an equivalent recorder, start with a blank local scene collection and a 1920 × 1080 or 1280 × 720 canvas. Leave service accounts and stream keys unconfigured. Create a separate safe fallback scene with plain text such as “Back shortly”. Disable desktop audio and microphones. Do not add chat, browser docks, alert plugins, cameras or log overlays.
3. Enter **Capture view** and fullscreen the dedicated browser. Use a **window capture** restricted to that exact window's content. Exclude browser chrome, title bar, file paths, cursor and adjacent windows. Avoid whole-display capture and automatic matching to a different window. Keep the mode badge, fictional landscape label, complete evidence strip and clock within frame. Confirm that the desk remains visible to the browser while recording.
4. Make a short **local recording**. Try S1, R1, quiet time, pause, D twice and a source-window closure. Inspect the recording frame by frame and listen for accidental audio. Confirm that closing the source cannot expose the desktop or another window. If the capture fails, switch to the fallback scene before troubleshooting. Never open developer tools, sign in, paste secrets, view logs or enter private repository names, freelancer identities or invite details in a captured window.
5. Stop after local review. Any public broadcast, community invitation or newcomer entrance needs its own approval and privacy review. This package supplies no public endpoint.

## Verification

- `node --test test/desk.test.mjs` checks all 500 valid source seconds, contradictory codes, exact receipt boundaries, loss at a boundary, pause and visibility, seven simulated days per schedule, the fixture digest, CRLF builds and both CSP hashes.
- `python3 test/browser.py index.html` after a build checks the exact disk bytes against fresh binary output. With no argument it builds in memory. The optional test needs existing Python Playwright and Chromium. Set CHROMIUM to its executable if necessary. Chromium stays offline while an in-memory route returns the same bytes. A real-clock smoke check precedes virtual-clock tests.
- The long-run browser check samples 720 paints across 24 simulated hours and 120 simulated reconnects. It requires one pending timer at most, three offscreen layer allocations, stable element and listener counts, and under 2 MiB retained JavaScript heap growth after garbage collection. These checks do not measure total process or GPU memory or establish uninterrupted real-time performance.
- One 1600 × 900 canvas and three cached layers require roughly 22 MiB in raw RGBA pixels before browser overhead. The timer targets at most 15 ambient updates per second. Still view wakes once per program second. Pausing, losing the signal or hiding the document cancels the timer.

The original drawing code and package use the included MIT license. No core runtime changes are needed.
