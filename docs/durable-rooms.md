# Saved two-member rooms

The normal `npm start` experience stays in memory and supports Node 22.0.0 without SQLite. For saved rooms the supported minimum is **Node 22.13.0 with built-in `node:sqlite`**. The optional adapter needs no extra installation or database daemon. Some Node releases print an experimental SQLite warning. If the module is unavailable, provisioning and saved startup stop with a runtime requirement before opening a database or listener.

## Play a saved shift

1. With the service stopped, run `node scripts/provision-room.js .local/rooms` once. This prints a random room ID, one host key and a different peer key. Keep the terminal private. Wait for a successful exit and save each key separately. Discard any displayed keys if the command fails. The service cannot recover a lost key. Running the command again creates a different pair.
2. Run `npm start -- --room-dir .local/rooms`. Open [the loopback page](http://127.0.0.1:4173) in two independent browser profiles. Enter the host key first, then the peer key in the other profile. Choose different callsigns. Each key fixes one seat and its first successful sign-in fixes that seat's profile.
3. The host operates Intake. Each safe choice before Crossing saves a handoff to the other member. Press **Accept handoff** as that member, travel with **E** and choose a line. Each person can leave the game while waiting. The receiver can accept while the sender is offline.
4. Stop and restart the service with the same directory and port. Open tabs reconnect automatically. Return from a new tab using the original key. Players respawn at the entrance. The shift, score, paired marks and pending or accepted handoff survive.
5. **Crew → Sign out** clears this tab's session. **Crew → Close room** permanently removes the pair and its saved history after host confirmation. Closing one room leaves other pairs intact. The regular service shutdown keeps all pairs.

## Boundaries

- The service listens only on `127.0.0.1`. It uses two independently random 256-bit bearer credentials created by a trusted local operator. A credential proves possession and selects one member in one room. Two people cannot be distinguished if they copy a key. There is no external identity provider, public ingress, account verification, TLS termination or remote key delivery.
- Keys are sent in the Authorization header. A browser retains its own key in tab-scoped session storage. The server keeps only SHA-256 verifiers, which have a fixed application-specific prefix in their input. Room IDs and aliases grant no access. The two member keys, verifiers and observer paths are absent from snapshots.
- Provisioning is offline only. A saved service rejects open creation, invitation joins, role overrides, swapping a seat, and replacing an offline member. An authorized sign-in retry restores the saved profile. Up to three streams may reconnect to a single member without adding a person.
- Keep the directory outside shared folders and `public/`. On POSIX it must be owned by the current user with owner-only access. On Windows use a protected user directory. SQLite contains profiles and play history in plaintext. A single service process owns an exclusive database connection. Back up only while stopped. A restored backup could revive old keys or undo newer decisions.
- Provision at most 64 pairs in a directory. The service retains a saved room until the host removes it. Each completed shift adds four small receipts. Room data does not expire automatically. This adapter does synchronous writes for small local sessions. It has no multi-host coordination or automatic key rotation.

## One writer and failure recovery

**Multi-instance operation is unsupported.** One process holds an exclusive SQLite lock for the lifetime of the service. Use a local filesystem with working SQLite locks. A second writer trying to open the same database gets a busy error before it can listen. Stopping the owner releases the lock. Each service can host several separately provisioned pairs in its own store.

| Event | What players see and how to recover |
| --- | --- |
| First provisioning stopped after creating an empty database file | Retry provisioning in the same private directory. Only provisioning may initialize a zero-byte, unmarked file after taking the exclusive lock. Other unrecognized databases are refused |
| Key output fails or is incomplete | The command exits with an error and rolls back the pair. A successful write confirms the operating system accepted the bytes. It cannot confirm a person saved them |
| The selected observer room was closed | Startup reports the observer offline and restores all other pairs without a feed. Only an explicit selection of an existing room can reattach observation |
| Temporary busy error with no committed change | HTTP 503 and a short retry interval. The existing shift stays in place. Reconnect and inspect the current turn before manually retrying |
| Receipt insertion fails after the progress update | Both writes roll back. No speculative score, acceptance event or handoff is broadcast |
| Confirmation lost after a commit | Reconnect to read the saved revision. A repeat acceptance by the original recipient returns the same receipt without awarding points |
| Rollback cannot be confirmed | The writer pauses, streams disconnect, game requests return 503 and signals become unknown. Restart the single service from the same directory to inspect the durable outcome |
| The observer cannot save a rollback guard | Live data becomes unknown. A later valid refresh may restore the read-only view. The game revision does not depend on the feed |

## Server contract

All calls below use a member bearer, JSON bodies for POSTs, and the existing loopback origin check. The browser never selects a room ID, member ID or role in a command.

| Operation | Durable behavior |
| --- | --- |
| `POST /api/enter` with `{profile}` | Bind the first profile or resume that member. Respond with seat and state. No credential is echoed. Both members must enter before the first switch |
| `GET /api/state` and `GET /api/stream` | Return only the bound room. A process epoch scopes the transient snapshot sequence. The game revision survives process restarts |
| `POST /api/command` with `{"type":"accept","id":"…"}` | Only the intended recipient with a connected stream can accept the pending ID. The returned receipt records the two seats, run, step, offer and acceptance times, and acceptance revision |
| Existing `choose` and `replay` commands | Require the current revision. Choosing requires the right turn, proximity and any pending handoff to be accepted. Decisions and acceptance each advance revision once. A replay starts a new run |
| Existing `close` command | Host only. Remove the saved pair, receipts and observer watermark in one cascading delete, then end streams |

The [shift reducer](../server/shift.js) produces a candidate state without writing to storage or streams. [Membership](../server/membership.js) resolves a verifier to a server-assigned seat. [Presence](../server/presence.js) handles temporary streams. The [SQLite adapter](../server/store.js) commits the game state by expected version and appends a unique receipt in the same transaction. The server applies and broadcasts the change only after commit. A duplicate acceptance from the same room and recipient returns its original receipt, even after another handoff, replay or restart. It creates no event and cannot advance a newer turn. Repeated switch choices still require the current revision.

## Independent observation

The recorded public tape stays a replay. To attach a deliberately scoped file to exactly one saved pair, use the room ID printed at provisioning.

```sh
npm start -- --room-dir .local/rooms --observe-room ROOM_ID --observe FILE
```

Use the existing [observer contract](observer.md), including an optional `--observer-key PUBLIC.pem`. Both members of that pair see the selected data. Omitting the file on a later launch detaches it. No browser can select an input or change the trust key. The database stores only rollback guards for the last accepted report, including revision, time, attempt and digests. A guard cannot produce evidence. The service must read and evaluate a current file again. Missing, stale, malformed or older input stays unknown. The guard rejects a different payload at the same revision. Keep revisions increasing for that pair.

Presence, movement targets, signals, event messages, connection sequence numbers and raw evidence are transient. A game acceptance has no effect on a job claim, execution, verification or publication.

## Verify

Run `npm test` for the repository suites and the [saved-room checks](../test/durable.test.js). They use synthetic inputs, a temporary SQLite file, controlled persistence failures, independent clients and real child process restarts. On Node 22.13 and later in the 22.x line, a missing SQLite adapter fails the suite. On Node 22.0.0, SQLite-dependent tests report why they skip. Child exit checks run on both versions. `npm run smoke` exercises the transient service.

With Python Playwright and Chromium installed, run `python3 test/durable_browser.py`. On POSIX the browser test launches `npm start`, on Windows it runs the same Node entry point directly. Two independent Chromium processes play four handoffs through forced and normal restarts, replay and sign-in recovery.

Run `python3 test/durable_browser.py --context-loss` to require WebGL 2 and the browser's `WEBGL_lose_context` test extension. At Relay one browser loses its context with Shift open. The test checks the map fallback, the other browser's 3D view, unknown stale evidence, one acceptance, one award and both final receipts without page navigation. Add `--captures .local/proof` for screenshots of synthetic gameplay.
