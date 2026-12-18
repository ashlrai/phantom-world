# Nightshift

In Phantom World open **? → View → Nightshift**. Choose **3D** to return to standard graphics.
The same option is available before joining or while playing. A change reloads this tab and
restores the existing seat through the game's usual session mechanism. The room keeps running.
Choose **Map** for the lowest graphics load.

The active option has `aria-pressed="true"`. If the browser blocks preferences, the current
view stays playable. If a tab cannot restore its seat, the game keeps it open on the current view.
A tab without session storage loses its in-memory seat on manual reload.

## Integration

This renderer uses the existing chapter camera, station picking, controls, speaker, captions,
clock and room projection. There is no second scene or animation loop. Only the opt-in preferences
load switchyard.js and budget.js. A missing optional module uses standard graphics. Missing WebGL,
a failed framebuffer or context loss selects the existing Atlas map. Context loss preserves the
scene handle, room and open Shift sheet.

The stock GL pipeline body and sky-first draw order stay in place. The optional shader sources are
selected once during initialization. The new material tag lives on the two existing rail boxes.
Shift lights their actual surfaces. The outline is neutral while inspecting any point on the
timeline. The host sheet owns work state, source, job, attempt, publication and staleness.
Node towers use only projected observer data. Keep appearance recipes and Signal Crew cosmetic.

Nightshift uses the existing economy shadow map and resolve, wet paving, blue-hour lighting,
adaptive facet counts and rain. Daybreak, reduced motion and Shift suppress rain. Only Nightshift
samples frame time. Its five backing pixel ceilings are 104k, 196k, 388k, 732k and 1.42M. CSS
projection stays constant. It starts at 388k, drops on overload and recovers after six consecutive
good 12-frame windows. Fine and coarse pointer targets are 60 and 30 Hz respectively. These are
control targets. Actual speed depends on the device. The earlier switchyard-high preference remains
available for diagnostics and is never selected by the menu or default.

## Local review

Start with Node 22.13+ and SQLite. Use installed Chromium, Python Playwright and Node playwright-core
for the optional browser checks. Set CHROMIUM to the path of the local browser if necessary. Run
from repository root with both renderer and menu patches applied.

```sh
node server/main.js
```

Run tests separately. Each browser check launches its own disposable loopback service.

```sh
node --test test/geometry.test.js test/room.test.js test/durable.test.js test/sound.test.js tools/switchyard/look.test.js
node scripts/replay.js
node tools/switchyard/check.mjs
node tools/switchyard/menu.mjs
python3 tools/switchyard/game.py browser
python3 tools/switchyard/game.py durable_browser --context-loss --sound
python3 test/sound_browser.py
node tools/switchyard/profile.mjs /path/to/clean-43987ce forward.json --high
node tools/switchyard/profile.mjs /path/to/clean-43987ce reverse.json --reverse
```

The menu test joins two independent two-person rooms through the real game, selects Nightshift
from the View menu on desktop and touch, checks room isolation and attempts, switches back to 3D
and exercises blocked storage. The Python wrapper selects Nightshift before navigation to reuse
the existing browser scenarios unchanged. The profiler separately times 40 frozen frames per lap
from real Rooms and visualState. It checks stock pixels and ordered draws outside timing.
Run performance captures sequentially on an idle computer. The flags request SwiftShader.
Software timings do not predict hardware or native mobile performance.
