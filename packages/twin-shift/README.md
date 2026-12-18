# Twin Shift

Two local players guide a train through five moments of the same [public
Phantom change](https://github.com/ashlrai/phantom/pull/14518). Rook inspects
the record. Dawn chooses the track. Each correct pair of decisions files one
game receipt. A second shift swaps desks and changes the inspection questions.

## Last Ferry · timed rehearsal

Two players can also take the [Last Ferry](ferry/README.md) through five fictional islands.
It lasts 8 minutes and 20 seconds of active play. Use the same local prerequisites below.

```sh
npm --prefix packages/twin-shift run ferry
```

Route finds a safe channel. Inspect matches the bag and sends a flag back.
Route lands the bag. Keep a steady pace or risk double cargo on a 16-second rush.
The original public replay and solo commands below remain available.

## Play

From the repository root, on a system with a graphical display, Node 22+,
Playwright for Node and Chromium already installed, run

```sh
npm --prefix packages/twin-shift start
```

Playwright must be resolvable by Node. Tested with Playwright 1.62.1. Set
`CHROMIUM_PATH` to a local Chromium executable if necessary. The launcher
otherwise uses `/usr/bin/chromium` when present or Playwright's Chromium.
It opens two independent processes and contexts on the **same computer**.
Arrange the windows side by side. Closing either ends the pair and discards
the rehearsal.

- In one window choose **Take Inspect**. In the other choose **Take Route**.
  Both players must accept before moves are available.
- Read the time and signal slip. Inspect sends the narrowest supported claim.
  Route holds on a queue, stale signal or passing check, powers a fresh start
  and crosses only on a matching merge. Open **How to play** at any point.
- Each stop is worth 100. A correction costs 20 down to zero for that stop.
  There is no timer. Use touch, click, Tab and Enter, or number keys 1–3.
  Escape closes the guide or receipt book. Reduced motion removes train travel.
- At Relay, pause the Route link after the handoff. Both screens hold. Reload
  that window or choose **Reconnect**. The pending signal and score return.
  **Repeat last move** resends the desk's last intent. Both players see a
  repeat counter, with no additional reward or penalty.
- **Receipt book** shows the public source, run, job, attempt, head and each
  completed stop's recorded UTC, decision pair, move numbers and corrections.
  Both players must choose **Swap & replay**. New questions alternate with the
  originals on successive runs. The previous score and per-stop corrections
  carry over as practice cues. No records leave memory.

### Solo or shared keyboard

```sh
npm --prefix packages/twin-shift run build
```

Open the generated `packages/twin-shift/Twin-Shift.html` in a modern browser
that permits local HTML. Choose **Play both desks** and alternate Inspect and
Route on one screen. No Playwright dependency is needed for this build or
file. If local HTML is unavailable, the optional Playwright launcher can
also run the same solo document with
`npm --prefix packages/twin-shift run solo`. Reloading solo starts over.

## Boundaries

- The [recording](../../fixtures/phantom-14518.json) is pinned by normalized
  SHA-256. The existing [archive projector](../../server/archive.js) supplies
  all five cuts. Relay omits intermediate updates for the exercise. A 61-second
  gap leaves execution unknown. Only the last cut shows the matching merge.
  No inference is made about current work, worker identity or deployment.
- The paired launcher uses the [room directory](../room-directory) in memory.
  A fixed synthetic organizer prepares two seat offers. Each player explicitly
  confirms one. The fixture clock stays at zero. Expiration, identity services
  and real admission are outside this exercise. Every game view carries
  `authentication: unverified` and `authority: none`.
- Playwright fulfills one inert document URL offline and passes moves through
  local browser bindings. No service listens on a port. The writer binds each
  page to its fixture seat, checks the acting role and move revision, and
  projects a snapshot every 300 ms on request. Paired clients receive no future
  archive frames. Solo embeds the whole public recording.
- Reconnect covers a browser reload while its local writer remains alive.
  Pausing is an explicit simulation. No process recovery, cross-network
  synchronization, login or human identity is claimed. Receipts describe
  game decisions. There are no GitHub writes, fleet commands or credentials.
  The skyline and train are original inline SVG. The repository MIT license
  is included in the portable HTML.

## Verify

```sh
npm --prefix packages/twin-shift test
npm --prefix packages/twin-shift run test:browser
```

The native tests also run in the root suite and need no browser. The separate
browser command runs the same player entry point headlessly with independent
Chromium processes, using keyboard and touch. It reloads both roles at
different cuts and checks duplicate handling, a blocked early crossing,
equal ledgers, both swap votes, an improved second run and single-screen play
at 320 px. To save screenshots, use
`npm --prefix packages/twin-shift run test:browser -- --capture`.
The test prints the new temporary directory it creates. It accepts no output
path and saves no screenshots by default.
