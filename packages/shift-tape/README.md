# Shift Tape 01 · Saltglass Viaduct

A silent 75-second spectator film about [Phantom PR #14518](https://github.com/ashlrai/phantom/pull/14518). A train waits above a fictional harbor until the viewer can see evidence of a matching merge. The scenery, signal, train and running time are illustrations. No character represents a worker or a process.

Run `node build.mjs` here with Node 22 or newer, then open the generated **index.html** in a modern browser that permits local HTML. The output is ignored by Git. Everything needed for playback is embedded, including the recorded data. Nothing is fetched, sent or stored. A downloaded standalone copy opens without Node. This package runs independently of the World server, renderer, rooms, credentials and observers.

## Watch and inspect

- Press Space or K to start. Space on a focused button activates that button. Press K to toggle playback from an ordinary button.
- Drag the timeline, press left or right to move five seconds, or use Home, End and keys 1–6. The speed control cycles through 1×, 1.5×, 2× and 0.5×.
- Tap **Shift** alone, I or **Receipts** to pause and inspect the current record. Shift+Tab still moves focus back. Close with Escape. Press play again to continue. The inspector updates if you seek while it is open.
- C toggles captions. The summary remains visible. Use **Text only** for a scene description with captions always present, or **Still frames** for six static illustrations. A reduced-motion preference starts in text. Reduced data or at most two reported hardware threads defaults to stills. If canvas creation fails, the player switches to text. With JavaScript disabled the whole record is available as prose.
- Playback starts paused, pauses on a hidden document and stops at the end. No victory announcement or live region reports success.

## Evidence contract

Base revision [c918389ecff4a11c9bd98292612189c828ee88dc](https://github.com/ashlrai/phantom-world/commit/c918389ecff4a11c9bd98292612189c828ee88dc). The bundled JSON is the [public fixture](https://github.com/ashlrai/phantom-world/blob/c918389ecff4a11c9bd98292612189c828ee88dc/fixtures/phantom-14518.json), Git blob 7e42611d85b1c5c6f3554f98b4192dd68da19862. The [source notes](https://github.com/ashlrai/phantom-world/blob/c918389ecff4a11c9bd98292612189c828ee88dc/docs/provenance.md) identify the [selected job](https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937) and [merge](https://github.com/ashlrai/phantom/commit/90d71f5cd4aba3c1d2cd7fef645094e900983418).

| Film | Recorded UTC on 17 Dec 2026 | What the scene adds |
| --- | --- | --- |
| 00:00 | 22:50:40 | PR opened at candidate head 41d43461d7242b1d9e868a9ac1b7e9cb8786962d |
| 00:09 | 22:50:44 | Run 50177037388, job 154739757937, attempt 1 created for that head |
| 00:18 | 22:51:02 | Selected job started |
| 00:30 | No new receipt | Scripted omission of intermediate steps after a fictional 61-second wait. The clock stays on the last receipt. No incident or current job state is established. |
| 00:42 | 22:53:05 | Fast gate passed. The span is still closed. |
| 00:56 | 22:56:30 | Same PR and full head merged into master as 90d71f5cd4aba3c1d2cd7fef645094e900983418. Only now can the bridge extend. |

Film time is editorial. The displayed UTC value is never interpolated. The projector compares each revealed field with an independent literal pin. The first missing or contradictory required field makes that receipt and dependent claims unknown. An absent future receipt has no effect on the current cut. A similar prefix, another run or attempt, or even a consistent replacement of all three head IDs cannot unlock this film. The inspector exposes the full IDs. The projection never establishes all checks, deployment, installation, authorization, Phantom ownership or worker state.

The bundled fixture is fixed at build time. There is no import API or signature verifier. The digest detects accidental changes to the expected source. A modified player cannot authenticate itself.

## Reproduce

From this directory run `node --test test/shift-tape.test.mjs`. These native Node tests work before any build. They generate temporary LF and CRLF checkouts, compare the file output with the binary stdout stream, and recompute the CSP script and style hashes directly from the emitted HTML. They also check the embedded fixture and evidence rules. The builder verifies the fixture SHA-256 after line-ending normalization.

For optional browser checks with an existing Python Playwright and Chromium, run `python3 browser.py`. Set CHROMIUM to the executable path if needed. The harness invokes `node build.mjs --stdout` and uses the fresh bytes even if a stale local build exists. The browser stays offline. Playwright serves the original bytes from memory, exercises the visible controls, compares rendered canvas pixels and receipt text after non-linear seeks, and tries damaged data blocks. These checks do not qualify other browsers or measure device battery usage.

The 800 × 336 canvas reuses procedurally drawn scene layers. Each frame is a function of a fixed seed, the validated cut and a 24 fps time index. Still mode redraws only on a chapter change, and text mode needs no canvas. The animation and player use system fonts and original drawing code. MIT license included.
