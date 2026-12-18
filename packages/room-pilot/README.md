# Room pilot · one local shift

Run two independent browsers against the merged Switchyard saved-room service.
The pilot emulates two preapproved people on **one trusted machine**. It binds only
to IPv4 loopback. It cannot prove who holds a key, that two humans participated,
or that traffic crossed two networks. Never forward these ports or use real keys.

## Run from the repository root

Use Node 22.13+ with built-in SQLite and a private local filesystem. Fixture
creation and native tests require a system-managed OpenSSL-compatible CLI with
`req -x509` support. The pilot checks only these fixed locations.

- Linux and macOS use `/usr/bin/openssl`.
- Windows checks `C:\Program Files\OpenSSL\bin\openssl.exe` and then
  `C:\Program Files\OpenSSL-Win64\bin\openssl.exe`.

The executable must be a regular file. Keep the installation directory under
administrator control. Setup ignores the caller's PATH and passes only the
selected binary's directory as the child PATH. Setup fails if the binary is
missing or certificate issuance fails. Service startup uses Node's
built-in HTTPS server and the existing fixture. No npm packages or external
services are needed.

For the browser walkthrough use Linux Chromium, Python 3 with Playwright and
NSS `certutil` (Debian's `libnss3-tools`). The helper trusts only the generated
server certificate as a peer in a temporary NSS database per browser process.
Never install it in a regular profile or system store, forward a port or click
through a certificate warning. On other platforms use the native tests.

Create a new disposable fixture outside the checkout. Keep the printed URLs
local. Note the scratch path for the second terminal.

```sh
pilot="$(mktemp -d)/shift"
echo "$pilot"
node packages/room-pilot/cli.js init "$pilot"
node packages/room-pilot/cli.js start "$pilot"
```

In another terminal on the same machine with a graphical display, substitute
the printed directory and keep this process running until the shift ends.

```sh
python3 packages/room-pilot/test/local_browser.py /path/to/shift
```

1. The helper opens two isolated browsers at the printed HTTPS URLs. In
   **rook**, enter only the generated contents of `$pilot/rook.key` in
   **Personal member key**, choose a callsign and chief, then enter. Repeat in
   **dawn** with `$pilot/dawn.key` and a distinct callsign. Wait for **Crew 2/2**.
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
   that pair permanently. Press Enter in the helper terminal to close both
   browsers and discard their temporary profiles. Stop the service and
   discard the scratch directory after testing.

For an isolation check, pass `--isolation-pair` only to `init` in a new directory.
Fern and Ash get their own room, proofs and ports. They have no observer. Closing
Rook's room leaves their shift intact, even after restart.

## Check it automatically

```sh
npm --prefix packages/room-pilot test
python3 packages/room-pilot/test/browser.py
```

The first command runs just the pilot tests included in the root `npm test`
suite. They check TLS trust, individual authorization, isolation, recovery and
single ownership. The second uses the Linux browser setup above without a
display (`CHROMIUM` can point to its executable). It runs the CLI, creates a
temporary pair and launches two Chromium processes with the map renderer. Each page can
request only its own origin. The test checks independent profiles, a hard stop
during a pending handoff, a graceful stop after acceptance, matching snapshots
in new service epochs, retries of all four receipts, a complete five-station
shift without reload and sign-out. All files are synthetic and disposable.

One Linux run on Node 24.22.3 took 21.49 s. Across the three service processes
the startup samples were 205, 216 and 175 ms. Node used 1.08 CPU seconds in
total and peaked at 49,780 KiB resident. SQLite occupied 40,960 bytes after
shutdown. The script samples Linux process counters before each stop. These
figures include local TLS and exclude browser resources, identity services and WAN overhead.
They describe one local shift only.

## Boundaries and recovery

- Every route uses TLS 1.3. Each fixture generates a fresh P-256 server key
  and a self-signed, non-CA certificate valid for two days for `127.0.0.1`
  only. Keep `transport.pem` private. The service requires the matching key
  and `loopback.pem` across restarts. Start a fresh fixture after expiry or
  when upgrading an older plaintext pilot. There is no plaintext fallback.
- The HTTPS listener checks the exact loopback Host and port, requires one
  matching HTTPS Origin on writes and validates any Origin on reads. It
  consumes this header before in-process dispatch to the existing loopback
  handler. The dispatcher never binds a second socket. Both the synthetic
  principal check and the ordinary member-key check still run.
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
