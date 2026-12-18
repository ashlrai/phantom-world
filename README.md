# Phantom World

Walk a railway above the city with a second builder and two custom chiefs. A train is stranded in **The Switchyard**, the first chapter of The Living Atlas. Carry one real [Phantom](https://github.com/ashlrai/phantom) change across five switches. The challenge is knowing when to stop.

**Playable locally.** The default chapter uses a deterministic record of [Phantom PR #14518](https://github.com/ashlrai/phantom/pull/14518). A separate optional observer can mirror selected read-only data. There is no hosted service, account requirement, third-party asset, build step or runtime dependency.

## Start in one minute

Use Node.js 22 or newer and a browser. From this directory run on macOS, Windows PowerShell or Linux:

```sh
npm start
```

Open **[http://127.0.0.1:4173](http://127.0.0.1:4173)**. Set the `PORT` environment variable if needed. The server binds loopback only.

1. Select **Host a duo**, pick a callsign, outfit and color, then name your chief and choose its shell.
2. Press **Show seat key**. In an independent browser profile on the same server choose **Join a crew** and enter the single-use key with a different callsign. For one person choose **Play solo** instead.
3. Walk with WASD or the arrow keys, tap the platform or a station, or press **E** to travel to your assigned switch. **Shift** opens the evidence. Each builder operates alternate switches. The other player can scout the **next** station, mark a station and signal the crew. Stand at the next station before your partner makes a safe choice to earn a teamwork mark. Pair Crossing with Intake for the fifth mark.
4. A good decision earns 100 points. An unsafe one costs 20 and keeps the switch in place. Finish at Crossing for up to 500 points. The host can replay or close the room from **Crew**.

Reload the same tab to recover your seat. The browser stores a session capability in session storage. If the second player loses their session, the host can choose **Crew → Replace offline seat**. That revokes the old token and clears earlier signals before the new key becomes usable. Default rooms stay in memory and expire after 30 minutes without a connected player. Restarting the default server clears them.

The optional [saved pair service](docs/durable-rooms.md) requires **Node 22.13.0 or newer with built-in SQLite**. Each player has a personal key and accepts incoming handoffs. One local process owns the database. The default game still works on Node 22.0.0 without SQLite.

Two computers can reach the same loopback server through an existing private, authenticated tunnel. For example, on a second computer with its own pre-authorized SSH access to the host, use `ssh -N -L 127.0.0.1:4173:127.0.0.1:4173 USER@HOST` and open the local URL above. Use a separate SSH account for each person. This build has no public listener, matchmaking, remote identity service or built-in tunnel. The tested setup uses local browser profiles.

## Generate the city, never the facts

**Phantom owns work.** Scheduling, execution, approvals, usage and publication stay with Phantom and the underlying provider. Machines, workers, human players and player chiefs remain distinct.

**Phantom World owns the experience.** The room controls movement, turn order, scoring, handoffs and replay position. A route claim only establishes game custody. The browser cannot submit engineering receipts. Player chiefs are cosmetic companions with local hints.

**Read the source.** The chapter follows one [recorded GitHub Actions job](https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937) on the public pull request and its [actual merge into master](https://github.com/ashlrai/phantom/commit/90d71f5cd4aba3c1d2cd7fef645094e900983418). The Relay puzzle withholds intermediate messages to test a stale signal. The public archive does not establish a live Phantom process or claim, deployment or installation.

## Observe and verify

| Command | Purpose |
| --- | --- |
| `npm run replay` | Print each recorded state and why it changed |
| `npm run --silent replay -- --json` | Export the deterministic projection to stdout |
| `npm run observe:demo` | Host an optional synthetic feed that cycles through claimed, running and stale states. Open the host-only URL printed by the server |
| `npm run observe:export -- …` | Write that export from real `phm` read-only JSON with the [observer bridge](packages/phantom-observer-bridge) |
| `npm start -- --observe FILE` | Attach a scoped local export to one observer room. No file paths are accepted from browsers |
| `npm test` | Run the chapter, replay QA, city layout, and feedback tests without shell globs |
| `npm run smoke` | Play a full run over authenticated HTTP with two independent clients and a third isolated room |
| `python3 test/browser.py` | Optional browser test with Python Playwright and Chromium. Use `--atlas` for the map or `--economy` for reduced-resolution 3D |
| `python3 test/observer_browser.py` | Test file changes and loss across three separate browser profiles |
| `python3 test/layout.py` | Check control visibility at ten viewport sizes |

See the [observer contract](docs/observer.md) for opt-in fields, signed inputs and freshness. The [architecture notes](docs/architecture.md) explain room boundaries and the renderer interface. The [source notes](docs/provenance.md) document the fixture, visual assets and licensing.

## Platform checks

The [native CI matrix](.github/workflows/native.yml) runs the Node tests, evidence replay, and two-client loopback smoke on macOS, Windows, and Linux. The game uses browser WebGL 2 with a lightweight map fallback. Passing the native matrix does not certify browser graphics drivers, frame rate, or phone controls.

## Contributing

Keep the 3D world, keyboard controls and lightweight map usable together. New fixtures should be synthetic or deliberately public and should include their source, clocks and failure cases. Keep private workloads, credentials, prompt history, internal host details and incompatible assets out of contributions. For ingest and multiplayer changes, document what is visible, who can write and what happens on disconnection.

Code and original visual assets are [MIT licensed](LICENSE).

### Standalone packages

The [district generator](packages/city-layout), [Switchyard feedback kit](packages/switchyard-feedback), [Signal Crew avatar kit](packages/phantom-avatar-kit), and [offline QA harness](qa/switchyard) are included for contributors. The district, feedback, and avatar packages are not wired into the chapter renderer. The QA harness uses synthetic captures and does not qualify a hosted or live fleet instance.
