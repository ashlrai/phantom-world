# The Receipt Line · offline verification

These are actual observations from the included tests and benchmark. Browser checks covered the frozen public history and the synthetic simulation. The Node timing workload used synthetic observations only. No hosted service or public load was involved in testing.

## Browser

Headless Chromium 156.0.8078.79 loaded the exact 42,239-byte portable build through an offline in-memory route. Application readiness measured 56.6 ms on the first navigation and 58.8, 30.9 and 38.5 ms on three subsequent navigations in fresh contexts. These are local navigation-to-initialization samples. They exclude browser startup and do not establish frame rate or typical performance.

Historical playback started paused with no visible receipt. Keyboard jumps to release and CI evidence moved focus to a visible heading at 1366 × 900, 375 × 812 and 320 × 700. At each width, Tab reached the evidence disclosure. Space and Enter opened and closed it while the replay stayed paused at 00:43. Space still toggled playback on the Play button and timeline. Arrow keys moved five seconds on the heading and one second on the range. Other checks covered hidden future receipts, the archive gap, stale state, tag lookup, rewinding, simulated mode switching and an iframe with opaque origin. A separate full-playback check advances each edition through all 72 seconds with a virtual clock. Each run admits one in-memory document navigation. The browser context records requests including repeated navigations to that same URL and blocks service workers. The test also checks WebSocket events and the resource timing buffer. Both editions reached the end with zero requests after document loading, zero WebSockets and zero resource entries.

The three new contexts carried the synthetic bookmark alone. All opened on historical mode. Selecting simulation started at zero. Only Resume restored the paused 00:29 cut. At 1366 and 320 pixels, playback, edition changes and reload made zero storage calls. Touch actions for Remember, Resume and Clear made exactly one write, read and removal respectively on the simulation key. Clearing during playback left it running. Clearing from history kept the paused 00:43 position. An unrelated key survived. Further checks covered legacy, invalid and expired points and all three actions with blocked storage. Simulation layout checks covered 320, 375, 768, 1024 and 1440 pixels. No external accessibility audit was performed.

## Node

Linux x64, Node v24.22.3. Timed checks include assertions, use synthetic in-memory inputs and represent one run.

| Operation | Count | Elapsed | Observation |
| --- | ---: | ---: | --- |
| Cold archive preparation | 1 | 7.974 ms | 73 cuts, 7 object reads |
| Full rebuild and checkpoint restore | 50 | 43.058 ms | Every restored frame matched |
| Repeated unchanged pointer | 20,000 | 53.420 ms | 0 additional object reads |
| Redaction and canonical byte comparison | 10,000 | 18.066 ms | 0 mismatches |
| Blocked reader burst | 4,096 | 12.995 ms | 2 polls, 4,094 waiting updates replaced |

The largest pointer was 135 bytes. The largest synthetic body was 149 bytes. The burst deliberately held the first lookup while later pointers arrived. One lookup ran at a time. At most two pointer slots were occupied. After release the reader reached sequence 106 and retained zero queued pointers. This is a lossy latest-update policy. It does not guarantee every event was handled.

Fourteen local test groups and four merged-reader contract tests passed. These include fragmented inputs, missing clocks, independent release and CI failures, replay boundaries, old observations, redaction, bounded pressure and CRLF build parity. The contract tests used the exact pinned sibling module bytes, with simulated response envelopes and clocks. No public network request was made by a test.

The test and benchmark print measurements to standard output. Node 22.22.3 and 24.22.3 produced identical HTML. The portable file SHA-256 is `cd95aff72c8404cf2537d2ef88d8e58c74547d969bbe3584193f538237537646`.
