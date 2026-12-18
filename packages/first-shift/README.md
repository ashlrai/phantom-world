# First Shift

Open **First-Shift.html** in a modern browser that permits local HTML. The portable edition is one file. No account, server, terminal, audio or setup is needed.

## Just watch

A silent public replay starts immediately. The train carries one change through an illustrated factory. The bridge stays down after a single test passes. It rises only when the recording shows the matching merge. Playback stops at 75 seconds.

- Pause or resume with the round control. Drag the timeline or use its arrow keys, Home and End. Seeking pauses the replay.
- Tap **Shift Evidence**, press and release Shift alone, or press I. The inspector pauses playback and shows only receipts available at the current cut. Close with Escape or the close button. Shift+Tab moves focus normally.
- **Watch the original Shift Tape** opens the existing film, initially paused, with its own captions and text mode. The back bar returns to the previous scene.
- Reduced motion replaces travel with still positions. The same recorded events appear without sliding, smoke movement or fading. Pausing stops the clock. Backgrounding the tab pauses playback.

## Take a turn

**Take the Signal** lets you operate the fictional crossing at three points in the same recording. Start at the gap, when no new receipt has arrived. **Hold the train** waits for the next recorded receipt; **Clear the crossing** only works once the matching merge is visible. Use **Shift Evidence** to inspect the receipts at each cut. The signal panel confirms a hold, explains why an early clear is blocked, and shows a cleared crossing only after the matching merge. No points, approvals, live activity or contribution are recorded. The silent replay is unchanged unless you choose to play.

**Neighbor · Local simulation** opens the existing Factory Workshop. Its example repositories, budget and charter are fictional. No grant, account, payment, dispatch or live access is involved. Export any charter you want to keep before going back. Closing either embedded page discards its local state. These roles describe ways to participate in the demo and carry no ownership, employment or reward rights.

## Evidence and boundaries

Built against [Phantom World 9dca4a1](https://github.com/ashlrai/phantom-world/tree/9dca4a1c0d1070dfe5426079352e022248fb9645). The [public recording](../../fixtures/phantom-14518.json) follows [Phantom #14518](https://github.com/ashlrai/phantom/pull/14518) on 17 December 2026. Film time is editorial. UTC is the last visible recorded event. The gap at 30 seconds is a narrative omission. Fast gate passes at 42 seconds. Only at 56 seconds does the replay reveal a merge of the same full revision into master. Deployment, installation, other checks and current activity are unknown.

The builder checks the normalized recording digest and equality with the copy in [Shift Tape](../shift-tape). It embeds that package’s unmodified projector for both replay and decision cuts. The train, signal and sky are illustrations, independent of any live system. The [original film](../shift-tape) and [Factory Workshop](../factory-workshop) are built from their existing sources and loaded only when selected. Sandboxed frames lack same-origin access. The outer content security policy pins inline scripts and styles and disallows connections and form submission. Workshop retains local form events and downloads.

## Reproduce offline

From this directory on Node 22 or later, with no installation, build the ignored local index and run the native tests.

```sh
node build.mjs
node --test test/first-shift.test.mjs
```

The build also supports `--stdout` for exact UTF-8 bytes. Use `node browser.cjs` with existing Playwright and Chromium, optionally setting `CHROMIUM_PATH`. This test uses a fresh offline context per viewport and fulfills only the initial document request from the builder’s bytes. Any additional request fails the check. The spectator check advances a virtual clock through the full film.

The browser test reports first contentful paint and time from a real browser click event to the second animation frame with both choices visible. It counts activations, checks control bounds and tests focus, both answers, receipts, touch, keyboard, reduced motion, browser history and both embedded tools. These synthetic measurements exclude reading and decision time. They do not establish human comprehension or performance on physical phones.

The repository’s root runner has a fixed package list. Run these checks separately. The scene artwork is original. The masthead mark and evidence projector come from Shift Tape. Code and artwork are covered by the included [MIT license](LICENSE).
