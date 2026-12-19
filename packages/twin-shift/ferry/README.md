# Last Ferry

Light four of the five islands before dawn. You have **100 seconds per island** for a total of **8 minutes 20 seconds** of active play. Each island needs three sparks. Lighting all five leaves a bright trail home. Collect six sparks at a single island to draw a constellation there.

## Start together

From the source root, use Node 22+ with the Playwright Node module and Chromium already available. The existing Twin Shift launcher uses CHROMIUM_PATH if set, otherwise /usr/bin/chromium when present, otherwise Playwright’s local Chromium.

```sh
npm --prefix packages/twin-shift run ferry
```

Two Chromium processes open on this computer. Place the windows side by side. Each person takes their own desk. The clock waits for both of you. The player windows support touch, click, Tab and Enter. Number keys 1–4 choose an active move. Open Guide for the rules and Mail log to compare the last six deliveries. Escape closes either book. Pause before reading if you need more time.

## Your first crossing

1. **Dawn takes Route.** Look for the shallowest open lane at least as deep as your boat’s draft. Choose Reed on the first trip. Leave Rush unchecked.
2. **Rook takes Inspect.** Read the ticket from Dawn. Choose the bag with all three matching marks. The first ticket is Reed, revision 10, attempt 1. The first record says queued. Send Hold.
3. **Dawn lands the bag.** Wait at buoy is the right move for Hold. It earns a spark. A cautious decision can help the crew win.
4. Keep sailing. Wick lights at three sparks. Try for six before the next tide. Then a fresh island and its own mission appear. The tide clears unfinished bags, even a pending return flag. Scores and completed lights stay with you.

| Record on the matched seal | Inspect sends | Route chooses |
| --- | --- | --- |
| Queued, stale, failed or different revision | Hold | Wait at buoy |
| Start aged 0–60 seconds | Fresh start | Power rail |
| One passing check | Check only | Wait at buoy |
| Merge on this revision | Matched merge | Cross bridge |

A stale record says nothing about whether work continued. A merge proves no installation. Ages are printed examples in the fictional cargo, separate from the shift clock.

## Risk and recovery

On a steady crossing, fix mistakes and still earn one spark. Select **Rush** before sending a channel to wager on two sparks. Finish a clean bag in strictly less than 16 seconds after the accepted channel. Any correction on the bag, even a wrong channel first, or a late finish yields zero sparks in Rush. Finish the bag to move on. A tide can end sooner than the rush timer. Sparks earn 50 points each plus 10 per clean bag in the current streak, capped at 50 bonus per bag. A correction, an unsuccessful rush or the end of a tide resets the streak.

Both players see the same ticket and return flag. Either can pause. A paused desk can choose Reconnect or reload its own window. Reloading keeps that seat while the writer is alive. If a desk stops reporting, at most four seconds of active time pass before the clock holds. If both lose contact, both must resume. A slow or backgrounded browser may trigger this behavior. Repeating the last accepted move never pays twice. Closing a window ends the rehearsal and discards the room.

At dawn compare the lights, bag count, stars and longest streak. Read your next job before choosing **Swap & replay**. One vote waits. The second starts a new deck, resets the clocks and keeps the last score for comparison. Stay in your own window. The new Route player sends first.

## First playtest with two people

Give each player a window. Let them try a steady crossing without reading out the answers above. If one window covers the other, tile them side by side. The clock starts when the second player takes a seat.

- Follow **Send → Match → Flag → Land**. Ask whose turn it is at each handoff. Notice any turn where both players wait, reach for the same window or need a hint.
- Open **Mail log** after the first bag. Compare Sent, Flag and Landed on both desks. These are whole seconds of active shift time shown as minutes and seconds. Pauses and setup time are excluded. The last six entries stay in memory for this run.
- At dawn have just one player vote, then reload that player's window. Confirm both players see one vote. Ask who sends first next time. Have the other player vote, then land one more bag in the new roles.

Keep anonymous notes on delays, corrections and where help was needed. The game sends no measurements anywhere.

## What is real

The clients are independent local processes. One in-memory writer controls a fictional clock, offers two fixed fixture seats through the existing room directory and requires each desk’s confirmation. Directory time is fixed at zero for synthetic membership. The game uses a monotonic clock for active time. No human identity or remote access is established. Only the launcher fixes the seat. It checks the role, current move number and choice. The two desk documents receive different puzzle views. They never supply a clock, successful result, award or work action.

All cargo is invented. The browser pages work offline with one intercepted document and a frame-bound local binding. There is no game endpoint, login, chat, browser storage, persistence, command stream, fleet action or approval path. The public replay in the original Twin Shift remains separate. All illustrations are inline original SVG.

## Reproduce

```sh
npm --prefix packages/twin-shift test
npm --prefix packages/twin-shift run test:browser
npm --prefix packages/twin-shift run ferry:check
npm --prefix packages/twin-shift run ferry:resume
npm --prefix packages/twin-shift run ferry:wall
```

The first command needs only Node. The second exercises the original replay. The third drives both ferry windows with a test clock, including a late rush and fog ending. The fourth freezes a single browser’s timers and checks automatic clock hold, reconnect and both desks at 320 × 568. The fifth runs the same desks for a complete normal-clock crossing with scripted inputs. Add `-- --capture` to test:browser, ferry:check or ferry:wall for local screenshots in a new temporary directory. The automated runs check game rules and interaction, not two humans’ enjoyment or performance.
