# Fleet observatory

A read-only view of compute nodes, worker sessions, provider pools and work for Phantom World. Explore the synthetic skyline, trace a signal across related records and see what changes when evidence expires.

## Run the example

Use Node.js 22 or newer. No install, account or external connection is required. From the World repository or the extracted archive, run

```sh
cd packages/fleet-observatory
npm start
```

Open [127.0.0.1:4187](http://127.0.0.1:4187/) on the same computer. Press Ctrl+C to stop. The equivalent command is `node preview.mjs`. Set `PORT` before launch to choose another port. The preview binds to loopback and serves six fixed package files. It has no feed or upload endpoint.

For one portable page, run `node bundle.mjs` and open **fleet-observatory.html** where local HTML is permitted. This combines the same page, styles, original SVG drawing code and scripts, with inline content hashes. The browser example never reads files from a user-selected location. Neither entry point needs a live Phantom instance.

## Try these comparisons

1. Select **Work 03**. A fresh lane report shows a stall, even though **Session 03** is present. Follow the session to **Pool 02**. That pool is connected and available with zero free lanes.
2. Select **Work 04**. Its lane report is four seconds old. The associated worker check is 82 seconds old, past the 60-second limit. The combined result is **Unknown**. Open **Session 04** to see why.
3. Select **15 of 18 records fresh** on the skyline. Inspect the stale Linux node, expired session or missing work timestamp. A stale node does not invalidate an independent pool report. **Pool 03** is connected and unavailable.
4. Use **Exercise clock** to advance through partial expiry, full expiry, source loss and reconnect. The old revision cannot revive the display. **Restored** supplies revision 42. The clock pauses between selections. Seeking starts a separate deterministic replay.

Keyboard users can Tab to the guide, clock, towers, freshness list, category buttons, filters and row buttons. Activate with Enter or Space, use arrow keys on the native selects and Escape to close dialogs. On narrow screens, **Back to selected row** returns from the detail pane. Text and shape accompany color. The skyline is decorative apart from the labeled node signals.

## Reuse the projection

[observatory.js](observatory.js) has no DOM, file, storage or network dependency. In a Node ES module use the default import below. A classic browser script exposes the same `FleetObservatory` binding to later scripts. The host supplies its own monotonic sequence of UTC millisecond readings. For this exercise only, use the fixture clock.

```js
import observatory from './observatory.js';
import exercise from './exercise.js';

const reader = observatory.create({ kind: 'exercise', source: 1 });
const link = reader.connect();
const text = JSON.stringify(exercise.frame(observatory));
link.receive(text, exercise.start);
const snapshot = reader.read(exercise.start);
console.log(snapshot.coverage, snapshot.work[0].state);
link.close();
console.log(reader.read(exercise.start).state); // disconnected
```

Use the frozen result of `read(now)` for all surfaces. Call it at display time, including after a connection or clock change. Discard earlier projections. The reader has no timer or background task. A host that stops reading must clear its prior display.

[The contract](CONTRACT.md) defines the small, opt-in frame. The optional observation scope accepts a deliberately prepared, unsigned display frame in memory only. It supplies no transport, node access, identity check or authority. Keep each source and audience separate. The browser always uses the [original exercise](exercise.js). [Source notes](SOURCES.md) pin the inspected public Phantom code and identify which choices are local to this package.

## Verify

Run from this package directory

```sh
npm test
python3 test/browser.py
```

The first command uses Node built-ins. The optional browser check needs Python Playwright and Chromium already installed. Use `python` if that is your interpreter command. Set `CHROMIUM` for a nonstandard browser location. Add `--screenshots OUTPUT_DIRECTORY` to capture synthetic views. The browser check starts the same local entry on an ephemeral port and tests the self-contained document in memory. No live endpoint, participant or device is involved.

The example, icons, skyline and fixture are original and [MIT licensed](LICENSE). This standalone package makes no changes to the game server, host observer, multiplayer room, renderer, city layout, audio or root test registry.
