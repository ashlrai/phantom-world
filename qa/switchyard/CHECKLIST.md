# Switchyard playtest card

**Status** — Manual checks are open. Fill one card per device pair and run. Use an offline local build with synthetic input only. Keep names, account details, real fleet data and credentials out of all records.

| Build revision | Device class and browser | Viewport and scale | Input mode | Run number |
| --- | --- | --- | --- | --- |
| | | | | |

## Give the newcomer only this prompt

> The release train has stopped. Find out why. Leave one useful handoff for the other player so they know what to check next.

Start timing at the first usable room view with both players connected. Give no hints. Allow 90 seconds and record any help separately. A uses one input mode and B uses the other. Swap roles on a fresh run. Keep the script and answer key off the players' screens.

## Observer rubric

- [ ] A finds Inspect and traces a passing brake check to `sim:track-a`.
- [ ] A identifies `sim:track-b` as current and explains why the old pass cannot clear this train. A running attempt supplies no matching pass.
- [ ] A leaves B one note with the mismatch, r8 context and the next step to find a passing check for the current head. No work is dispatched.
- [ ] B opens the retained note and reads back both heads, the reason and the next step. Count completion here, within 90 seconds, without a hint.
- [ ] The pair distinguishes a held claim with no worker from a running attempt, and both from a missing or stale source. A player standing by the train cannot alter those facts.

Accept accurate paraphrases for a human trial. The deterministic contract run uses the scripted note verbatim. When coding an uncoached answer, record `pass-on-other-head` and `find-matching-check` only when the player expressed those ideas. Record a miss or missing answer as a failure. Never infer comprehension from a button press.

| A explanation (s) | Handoff sent (s) | B readback (s) | Hint count | Outcome and first point of confusion |
| --- | --- | --- | --- | --- |
| | | | | |

## Mobile and keyboard

- [ ] Try 320 × 568 and 390 × 844 CSS pixels, then landscape. On a physical phone check safe areas, text scaling and virtual keyboard overlap. Verify both heads and the next step remain readable without horizontal scrolling.
- [ ] Use touch alone. Inspect, compare, open timeline, write, send once and reopen H1 without hover, dragging or holding a modifier. Aim for 44 × 44 CSS pixel touch targets. Check a second tap cannot create a second note.
- [ ] Use keyboard alone. Tab and Shift+Tab follow a predictable path with visible focus. Shift reveals evidence and a focusable Inspect control gives the same access. Enter or Space activates controls. Escape closes a panel and returns focus to its opener.
- [ ] Type uppercase text in the note. Shift and movement shortcuts must not intercept typing. Enter in a multiline field must not accidentally submit. Confirm the Send control is operable by keyboard.
- [ ] At 200% zoom and with reduced motion, finish via the accessible text view. Screen reader output includes the claim, worker, both heads, stop reason and next step in a useful order. Do not rely on color, camera movement or sound.
- [ ] Repeat the scripted disconnections. No ghost avatar, duplicate chief, stale live state, unexpected focus jump or duplicate note after resync. Keep an unfinished draft distinguishable from a committed note.
- [ ] Lose the source with both players present. The three live surfaces agree on unknown. History and the rehearsal label stay visible. After fresh r9, an old note still says r8. Expiry makes current facts unknown again.

## Frame budget

These are suggested acceptance targets for this scenario. Record actual numbers and flag unmeasured cases.

| Profile | Target | p95 interval | p99 interval | Longest interval |
| --- | --- | --- | --- | --- |
| Desktop | 60 fps | ≤ 1000/60 + 1 ms | ≤ 2000/60 + 1 ms | ≤ 100 ms |
| Mobile | 30 fps | ≤ 1000/30 + 1 ms | ≤ 2000/30 + 1 ms | ≤ 100 ms |

- [ ] Use a local release build. Record the device class, browser, refresh rate, resolution, quality preset and whether motion is reduced. Warm up once, then measure three 90-second passes per profile. Include both players, inspection, reconnect and source loss. Keep the tab foregrounded. Repeat an interrupted run in full.
- [ ] Export elapsed presentation timestamps in milliseconds. Set the first to zero. Stop at the first frame at or after 90,000 ms. Keep every long interval. If using animation callbacks, label them as a pacing proxy and record the limitation. Do not mix methods.
- [ ] Save only `{"profile":"mobile","timestampsMs":[...]}` or the desktop equivalent with a full numeric timestamp array. Run `node frame-budget.mjs ./sample.json` with a regular file in the current directory. The CLI accepts only `sample.json`, `./sample.json` or `-` for standard input. For other names, use shell redirection such as `node frame-budget.mjs - < recording.json` in a POSIX shell. Both modes accept up to 1 MiB. The tool uses nearest-rank percentiles with a 1 ms jitter allowance and counts intervals over 50 ms. Exit codes are 0 within budget, 1 over budget and 2 invalid input.
- [ ] Report all runs. Investigate the worst interval against the corresponding replay action. Passing one profile cannot cover another. Repeat with reduced visual quality if needed and verify evidence, controls and handoff remain available.

| Run | Timing method | p50 / p95 / p99 / max (ms) | Intervals over 50 ms | Worst action | Outcome |
| --- | --- | --- | --- | --- | --- |
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
