# Signal Foundry · Workshop outcome panel

Mount the panel under the Workshop’s existing trial result. The Workshop owns selection, comparison, active run identity and evidence. This renderer only displays the outcome.

## Offline renderer demo

Open index.html with the included plates and repository mark, or generate a self-contained demo using Node. No installs, renderer loop, live data, storage or WebGL are required to play. The review lives entirely outside the stock game entry. Its synthetic test bench is a local client of the district renderer, separate from any campaign rules.

Pick which fields identify a lamp. Run comparison to process the first six requests. Inspect the pairs, then finish. The incumbent builds on every request. The challenger uses the selected fields as a cache key, evicting the oldest entry when four slots are occupied. Both sides consume the same frozen twelve requests and have the same four-slot ceiling and twelve-build allowance. Builds count real lamp record constructions in this fixture, not milliseconds, energy or cost. A missed yard, aspect or spoken cue invalidates a saving. The spoken cue check is a semantic output comparison, not screen-reader certification.

Try Signal alone first. The two builds save ten but the first yard collision appears at request 3. Add Yard. At request 9 the first spoken cue goes stale. Include all three fields to use six builds and activate the feeder. Reset or editing removes the effect. Nothing persists, controls an external system or grants any authority.

Use Tab, Space for checkboxes, Enter for buttons and Left/Right in camera controls. Each step waits for the player. View drive returns to the result on narrow layouts. District views are stills with a text equivalent in every mode. There are no automatic camera moves. The smaller plates use 720 × 405 pixels at widths up to 700 CSS pixels. The offline file contains all plates so its download is larger than the selected image set.

## Read-only Workshop adapter

At build time, import `foundryPanel` from `tools/switchyard/district/panel.mjs`. Its fixed local markup embeds the plates. Include the returned CSS and script in the host’s existing pinned build. Keep its CSP and escape rules. Do not include index.html, bench.js, review.js or review.css. No second navigation entry is needed.

```js
// At build time, resolve from the repository root.
import { foundryPanel } from './tools/switchyard/district/panel.mjs';
const { markup, css, script } = await foundryPanel();
```

```js
// In the host module after the panel is present.
import { fromWorkshop } from './tools/switchyard/district/workshop.mjs';
const render = SwitchyardDistrict.mount(document.querySelector('#district'));
function showOutcome(activeRunId, verifiedView) {
  render(fromWorkshop(activeRunId, verifiedView));
}
```

The second argument is a local presentation record produced by the Workshop after its own checks. For example, the following synthetic receipt matches the demo. Always take the first argument from the Workshop’s selected run, independently of the receipt.

```js
showOutcome('intake/1/111', {
  state: 'proven', id: 'intake/1/111',
  proof: { id: 'intake/1/111', complete: true, pinned: true, budget: true,
    improved: true, correct: true, isolated: true, accessible: true }
});
showOutcome('intake/1/111', { state: 'stale' }); // immediately on expiry
showOutcome('intake/1/111', null); // before an edit or change of run
```

Only exact fields, matching nonblank ids and literal true for every check can light the upgrade. The plain same-realm input carries no room, ledger, private labels, markup, asset paths or commands. A rejected, incomplete, missing, stale or foreign result stays visibly offline. Map historical observations to `{state:'historical'}`, gaps to `{state:'unknown'}`, and expired observations to `{state:'stale'}`. They park the drive and show “Current state unknown”. No spectator observation grants a trial result. The Workshop must send the cleared or expired projection on invalidation. There is no renderer clock or polling loop. This adapter does not authenticate a caller. The demo alone shows the unfinished bench and local build counts.

All 12 views derive from the original Switchyard meshes, cameras and Nightshift lighting. The additional flywheel, lift, feeders and Intake semaphore live in foundry.js. bake.mjs supplies offline camera lenses in a disposable Chromium page. The train uses the same along-track distance as the Switchyard. New art and source use the repository MIT license. No game API, room, observer, stock shader or server file changes.

## Reproduce from this directory

Use existing Node 24, playwright-core and Chromium for the browser checks. Set CHROMIUM to the local executable if needed. The portable builder needs only Node. The optional bake rewrites only plates, whose compressed bytes may vary by driver and codec.

```sh
node --test bench.test.mjs
node portable.mjs > /tmp/Upgrade-Trials.html
node browser.mjs
# Optional regeneration in a disposable worktree
node bake.mjs
```

The browser check creates and prints a fresh temporary output directory. It accepts no destination argument. The paired screen compares a frozen waiting image to proof-driven swaps in the same harness. Inputs, images resident in memory, proof and text remain the same. Two alternating pairs per viewport, each with 24 trusted Enter presses. The second animation callback is a paint opportunity, not measured presentation. The thresholds are p95 at most 50 ms and no more than one 60 Hz refresh above control. The tool checks camera keys, touch, proof and resets separately from timing. The low-power screen uses emulated 320 px touch, reduced motion and disabled WebGL. The offline browser route fulfills only allowlisted files in memory.
