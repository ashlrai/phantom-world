# Phantom World

A multiplayer companion to Phantom. Chapter I, **The Switchyard**, turns a public engineering record into a five-stop cooperative rail run. Original code and visuals under the [MIT license](LICENSE). No runtime packages, API keys, accounts, cloud services or build step.

## Play locally

Use Node.js 22 or newer. Run `npm start` and visit <http://127.0.0.1:4173>. The server binds loopback only. Set `PORT` to change it.

1. Choose **Host a duo**. Name your operator and chief, pick their look and create the room.
2. Select **Show seat key**. Open the same address in an independent browser profile. Choose **Join a crew**, give that player a different callsign and enter the key. The second seat is single-use. For one player choose **Play solo**.
3. Click a station, use WASD or select **Travel**. The two players alternate responsibility. Read the receipts with **Shift** and choose a route. A wrong answer costs 20 points. A full run earns up to 500.
4. Reload the same tab to reconnect. The owner can restart after a run or close the room. Sessions and rooms live in memory. An unattended room expires after 30 minutes.

## Reproduce

- `npm test` runs the Node tests.
- `npm run replay` shows the deterministic recording. Use `npm run replay -- --json` for machine-readable output.
- `npm run smoke` starts a disposable local server and plays the route through two real HTTP streams, with a third isolated room.
- For optional browser testing, use Python 3 with Playwright and Chromium. Run `python3 test/browser.py`.

## Evidence

The recording uses public [Phantom PR #14518](https://github.com/ashlrai/phantom/pull/14518), [its selected Fast gate](https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937), and [merge 90d71f5](https://github.com/ashlrai/phantom/commit/90d71f5cd4aba3c1d2cd7fef645094e900983418). The crew claims a game route. There is no public Phantom worker claim in this recording. In the Relay exercise the receiver misses intermediate job steps to illustrate the 60-second freshness limit. The last frame shows the historical merge, without making any claim about deployment or installation.

This is a local, read-only replay. No player, chief, or action has authority over the fleet. The game cannot launch a job or publish a change.
