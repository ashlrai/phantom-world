# Local contribution receipts

This offline exercise uses separate, synthetic weekly windows for two pools. Start with Factory 09. Pick 25% of Provider A's 125 remaining build units to see a proposed cap of 31 and 94 reserved for you. The public export stays `null` until you select Mission 04 and press **Preview offer**. Provider B initially has no reset time. Choose **Known allowance** on that card to try its 80 review units separately.

## Run

From this directory with Node 22 or later and the adjacent Observatory reader installed in `../observatory.js`, run the following commands.

```sh
node --test adapter.test.mjs
node preview.mjs
python3 preview_test.py
```

Open the generated `receipt-preview.html` in a browser that permits local files. It is self-contained. The optional Python test uses Playwright and Chromium, regenerates that exact page and loads its contents into an offline browser. The clock advances only with the two time buttons. Try **Reset in 10s** followed by **+15 seconds**. A new synthetic snapshot starts private at 0%.

## Adapter

```js
const f = require('./fixtures.js');
const r = require('./adapter.js').create({
  kind: 'exercise', source: 7, project: 9, mission: 4, provider: 1, pool: 1,
});
const link = r.connect();
const now = f.start;
link.receive(JSON.stringify(f.snapshot()), now);
r.setPercent(25);
const { card } = r.read(now); // Local display only. Never export this card.
// Simulate a separate explicit confirmation for this exact revision and choice.
r.offer(f.request(card, now, false, false), now);
console.log(r.read(now).publicOffer);
r.withdraw();
```

One instance tracks one owner-local project, source kind and alias, provider, pool and possible mission. Set `mission: null` for a strictly private instance. The adapter reads only the supplied JSON and millisecond UTC clocks. A host must supply a current nondecreasing clock at each display or export, clear displays at expiry, and close the link on source loss. Never cache a previous offer as current. No timers, persistent storage, host discovery, transport, account access, dispatch or job control are included.

- The input is a 2,048-byte maximum ASCII JSON projection with exact keys as in `fixtures.js`. Supply fixed enums, local numeric aliases, increasing revisions and explicit `share: true` permission for local processing. Omit sensitive information before constructing it. Unknown measurements use `null`. Extra fields, unapproved capabilities and incompatible scopes cannot enter an offer.
- The [Phantom node record](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/drive/nodes/state.ts#L21-L36) and [readiness types](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/resources/node-readiness.ts#L24-L81) informed the heartbeat, capabilities, platform and readiness fields. This projection adds its own reachability, disclosure, owner-local availability and eligible window evidence. Public types give no proof of a fleet, allowance or permission.
- A node can advertise a capability without being available. Require fresh heartbeat and readiness, explicit reachability and local availability, and a positive observed free count. Missing capacity remains unknown. Zero free slots is evidence of unavailability. No user presence, account or ownership is inferred.
- Require an explicitly eligible weekly window with supplied start, reset, measurement time and known remaining eligible units. The measurement and current clock must fall in that window. The adapter trusts the supplied boundaries, never estimates reset from a calendar, and withholds amounts on missing or stale evidence. Each pool keeps its own units. The proposed ceiling is `floor(remaining × percent / 100)` for integer percentages 0–100, with the rest reserved in the illustration. Zero cannot produce an offer. At 100% the ceiling is the current eligible remainder. No actual amount is locked or spent.
- Only `publicOffer` describes a possible export. The preview shows the exact object or `null`. The owner can include one advertised capability and a bounded slot count independently. The project, source, remaining balance, percentage and raw observations stay local. Consent binds to the current card and window. The request expires within 30 seconds (15 in the exercise), or earlier at reset, local validity or the 60-second freshness boundary for any required evidence.
- Changing the amount, destination or disclosures requires a new confirmation. Pause removes the offer while keeping the proposed setting. Revoke disconnects and clears the evidence and percentage. A new frame or reconnect clears the choice. The reader retains its revision high-water mark across reconnects. No automatic renewal occurs. Withdrawal stops future display immediately but cannot recall a copied object. Running jobs are unaffected.

## Path to a federated display

Keep each adapter under the owner's control. Enable it only for a project and a provider/pool where the owner has permission. Keep private factories local. For a shared mission, a future authenticated owner client would bind the approved display fields to a mission-scoped alias, consent generation, increasing revision and expiry. These local numbers and the approval boolean supply no authentication or execution authority.

Partition future read-only indexes by mission and owner alias. Retain only the latest short-lived receipt per stream, reject older revisions, and keep a withdrawal marker long enough to reject delayed updates. Remove offers on withdrawal or loss of evidence and expire them independently at every reader. A reconnect should fetch a scoped snapshot and require fresh consent. Use bounded pages and incremental updates. Keep budget decisions with each owner. Never combine provider units, transfer subscriptions or centralize credentials or billing. This example makes no determination of provider terms and implements no federation or enforcement.
