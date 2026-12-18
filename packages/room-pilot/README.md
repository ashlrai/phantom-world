# Room pilot · one local shift

Run two independent browsers against the merged Switchyard saved-room service.
The pilot emulates two preapproved people on **one trusted machine**. It binds only
to IPv4 loopback. It cannot prove who holds a key, that two humans participated,
or that traffic crossed two networks. Never forward these ports or use real keys.

## Run from the repository root

Use Node 22.13+ with built-in SQLite on a private local filesystem. No runtime
packages or external services are needed. On POSIX, create a fresh fixture outside
the checkout. Keep the printed URLs local.

```sh
pilot="$(mktemp -d)/shift"
node packages/room-pilot/cli.js init "$pilot"
node packages/room-pilot/cli.js start "$pilot"
```

1. Open the printed `rook` URL in a fresh browser profile. Enter only the
   generated contents of `$pilot/rook.key` in **Personal member key**, choose a callsign
   and chief, then enter. Repeat in a second browser at the **dawn** URL with
   `$pilot/dawn.key` and a distinct callsign. Wait for **Crew 2/2**.
2. Rook goes first. Press **E** in both windows. When the other player sees
   **Link armed**, the active player chooses **Claim route**. Dawn accepts the
   handoff. Repeat the movement and choose **Power the rail**.
3. Leave the next handoff pending. Stop the service with Ctrl+C. Both windows
   should show **Signals unknown**. Run the same `start` command with the same
   directory. The browser sessions reconnect to the same ports. Open **Shift**
   on both sides. Relay should still be unknown. Rook accepts the handoff once.
4. Play **Hold for signal**, **Keep it locked**, then **Release carrier**, taking
   turns and arming the link each time. Both players should see 500/500 and the
   historical public merge. Signing out removes presence. **Close room** deletes
   that pair permanently. Stop the service and discard the scratch directory
   after testing. Close both temporary profiles to discard browser state.

For an isolation check, pass `--isolation-pair` only to `init` in a new directory.
Fern and Ash get their own room, proofs and ports. They have no observer. Closing
Rook's room leaves their shift intact, even after restart.

## Check it automatically

```sh
npm --prefix packages/room-pilot test
python3 packages/room-pilot/test/browser.py
```

The first command runs native Node tests separately from the unchanged root
suite. The second requires Python 3 with Playwright and an installed Chromium
(`CHROMIUM` can point to its executable). It runs the CLI, creates a temporary
pair and launches two Chromium processes with the map renderer. Each page can
request only its own origin. The test checks independent profiles, a hard stop
during a pending handoff, a graceful stop after acceptance, matching snapshots
in new service epochs, retries of all four receipts, a complete five-station
shift without reload and sign-out. All files are synthetic and disposable.

One Linux run on Node 24.22.3 took 22.90 s. Across the three service processes
the startup samples were 165, 242 and 248 ms. Node used 1.33 CPU seconds in
total and peaked at 47,988 KiB resident. SQLite occupied 40,960 bytes after
shutdown. The script samples Linux process counters before each stop. These
figures exclude browser resources, TLS, identity services and WAN overhead.
They describe one local shift only.

## Boundaries and recovery

- Offline `init` requires a new directory. It uses the existing room provisioning
  transaction and writes separate synthetic bearer files privately. The local
  operator can read both. The fixture issuer is `local-synthetic-v1`. The same
  individual proof authenticates the synthetic principal and their saved seat.
  This simulates a binding, with no independent identity verification or MFA.
- `pilot.json` pins each subject to one room, seat and verifier. At startup the
  harness checks these against the locked database. At each API request the
  principal must match the listener, then the ordinary saved-room handler
  authorizes the key again. Neither a port, a profile, a browser header naming
  a subject nor a request body grants membership. Creation and join are offline.
  The application server itself has no listening socket.
- One Node process owns one SQLite store, even with the optional second pair.
  Keep `pilot.json`, `ports.json` and `switchyard.sqlite*` together. Service
  startup never needs the delivered `.key` files. The UI uses session storage.
  Use a trusted local OS account and a private directory. POSIX modes are 0700
  and 0600. Other platforms require private filesystem ACLs. If initialization
  is interrupted, use a new scratch directory. A second owner, changed seat
  binding or occupied port fails startup. Retry once the saved ports and
  writer are available. Closed rooms never acquire replacements.
- Connections and positions are ephemeral. Only the existing reducer and store
  commit game progress and recipient-specific handoff receipts. A game receipt
  conveys no work authority. The archive is the bundled Phantom #14518 replay.
  The separate exercise uses a 61-second-old execution sample at boot. It stays
  unknown and the observation itself expires. There is no external ingest,
  signature trust, dispatch, publication or client evidence path here.

## Review before a real private trial

1. Agree on the two consenting testers, permitted data, test window, operator,
   retention and rollback. Start with replay only. Obtain separate approval
   for hosting, ingress, identity configuration and any spend.
2. Review a dedicated HTTPS adapter with one private origin and one existing
   identity provider. Use its supported authorization-code flow with PKCE.
   Validate state, nonce, issuer, audience, signature and expiry server-side.
   Explicitly allowlist two distinct issuer/subject pairs for exactly one room
   and seat each. No email matching, automatic enrollment or shared bearer.
   Issue short-lived Secure, HttpOnly, SameSite sessions. Enforce origin and
   CSRF checks, recheck grants on commands and reconnect, and close streams on
   revocation or expiry. Keep provider tokens and internal seat credentials out
   of the browser, logs and URLs. Review this adapter independently of the
   loopback CLI. Do not expose this harness.
3. The minimum proposed footprint is one approved private TLS endpoint, one
   supervised service and one encrypted local persistent volume. Preserve
   streaming without proxy buffering, bound resource use, redact logs, test
   stopped-writer backup and restore, and prevent overlapping writers during
   upgrades. No replicas, shared database mounts, workers or fleet access.
4. With approval, have two humans on separate networks sign in individually.
   Check isolation, latency, link loss, pending and accepted restart recovery,
   duplicate receipt handling, stale evidence and session revocation. Compare
   redacted room revisions and receipts from both devices. Stop on any mismatch,
   disable access, revoke sessions and remove test data per the agreed policy.
   Only that trial can establish real two-network play.
