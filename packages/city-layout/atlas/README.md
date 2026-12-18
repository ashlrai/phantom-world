# The Living Atlas · Phantom World

A local, synthetic campaign for the MIT city-layout package. Build a rule set for a sample repository, prove it works in a second district, and decide whether to offer a copy for a fictional Phantom review. You can finish both engineering goals entirely inside your own factory.

## Play offline

Build **The-Living-Atlas.html** and open it in a modern browser that permits local HTML, JavaScript modules and Web Crypto. The standalone file embeds the map, the game, the original SVG artwork, the MIT notice and all fixtures. No server, installation, account, connection or storage permission is needed.

Use Node.js 22 or newer from `packages/city-layout`.

```sh
node atlas/tools/build.mjs > The-Living-Atlas.html
```

If local HTML is disabled, use the command-line walkthrough below. The modular entry point at `atlas/index.html` is also available for integration in a trusted local browser context. It uses relative modules.

### Browser policy

The source entry loads one same-origin stylesheet and same-origin ES modules. District buttons carry only grid indices. Their positions come from `style.css`. The single-file export bundles the local modules and pins one script and one stylesheet by their exact SHA-256 digests. Both entry points disallow inline event handlers and style attributes. Rebuild after a code or style edit. The exporter normalizes CRLF inputs to LF before hashing and writing the document.

### Choose your route

1. Pick **Kiln Works** to avoid repeat inspections, or **Beacon Hill** to cut retry waits. Read the district record. A passing test on an older revision and a stale worker signal both leave the current state unknown. **Verify provenance** shows the local checksum.
2. Choose **Enroll sample in my factory**. This enrolls one fictional `sample:` ID for the current journey. No real repository is read or changed. Choose one of two practice decks.
3. Try up to three different designs. Every selected rule must hold. Compare five practice decisions, select any completed trial, then choose **Judge selected blueprint**. This spends the district’s one final review.
4. Return to the map. Enroll another compatible sample and choose **Reuse** before running any trial there. The unchanged blueprint faces eight new cases. A successful transfer proves a pattern. Each report includes a short spectator brief with the outcome, its cause and the limits of the evidence.
5. **Optional**. Leave a third matching district unenrolled. Open **Phantom workshop**, offer one copy, run its fictional review, then request independent local replay. Only a match unlocks a separate test in that district. Choose **Try the reviewed Phantom copy**, then **Test Phantom copy**. The sample stays outside your factory.

Opening the workshop does nothing to a blueprint. The offered copy contains the pattern ID, rule IDs, criteria version and synthetic origin only. The original remains private to the in-memory journey. There is no donation, compute sharing, network request, dispatch, repository write, merge, enrollment of real projects, policy change or grant of rights. The second implementation runs locally against a fixed bank. No external reviewer or live adoption is implied.

The map shows combined district savings. **Journey log** splits the totals between the two routes and lists enrolled samples. Workshop review results never add to those totals. The log also exposes reproducible choices and an exact local replay check. Reloading or closing the page ends this in-memory journey.

Use Tab and Shift+Tab to move, Enter to activate, Space to toggle a rule and Escape to close a panel. Names, status text, tables and a text list of dependency rails carry the information in the artwork. There is no timer or drag gesture.

## The two engineering goals

| Pattern | Districts in the sample route | Baseline | Fixed checks | Modeled cost of one routing error |
| --- | --- | --- | --- | --- |
| Source lock | Kiln Works → Slipway 8 → Copper Mill | A passing test | Passing result on the exact target revision of the same project | One repeat inspection |
| Pulse guard | Beacon Hill → East Viaduct → North Mast | A named claim | Running process, matching named worker, signal aged 0–60 seconds inclusive | One 15-second polling interval |

These models are teaching assumptions. No real wait duration or savings are measured. Each suggestion is compared with the independently authored answer. Both designs run all three mandatory checks on every case, including held cases. A proposal must improve the baseline by at least one correct decision, with zero unsafe suggestions and zero valid records blocked. A refusal earns no savings and no blueprint. A new trial at a destination ends its eligibility for a transfer. Reopening a district keeps its budget and result.

Each scope has ten practice cases across two decks, three eight-case district banks and one eight-case Phantom bank. All 42 inputs per scope are distinct. The held-out cases are outside practice and visible for source review. They are fixed by destination. The seed affects map orientation and practice order only. Branches, routes, worker names, costs and evidence in the campaign are synthetic.

## Replay and review

From `packages/city-layout`, no installation is required for the CLI or Node tests.

```sh
node --test test/atlas.test.js test/atlas-csp.test.js
node atlas/tools/demo.mjs
node atlas/tools/demo.mjs --phantom
node atlas/tools/demo.mjs --phantom --journal | node atlas/tools/demo.mjs --verify
```

The first walkthrough uses four factory samples. The flag `--phantom` explicitly opts into both optional paths in the local example. `--verify` reads up to 65,536 UTF-8 bytes from standard input. You can save the read-only JSON under **Journey log → Reproducible choices** as `choices.json` and run `node atlas/tools/demo.mjs --verify < choices.json`. It reconstructs results from the bounded choices. It cannot import a score or attest that someone played the game.

The ES module `atlas/src/game.js` exports `openAtlas({ version: 1, value: 'forge' })` and `replayAtlas(journal)`. A session has `read()`, `act(event)` and `journal()`. Event objects accept only their declared fields. Seed values follow the existing city-layout public ID grammar, with at most 64 characters. The journal accepts at most 192 events. Each district allows three slots per trial, three distinct trials, one review and one bound practice deck. `tools/demo.mjs` illustrates the full sequence.

The campaign passes an explicitly synthetic rehearsal projection through the existing `layoutCity` and `toMap2D` functions. Six districts and five declared dependencies form a small playable route. The add-on changes neither city-layout exports nor any hand-authored Switchyard coordinates. It has no game integration, server, renderer, audio or CI changes.

## Provenance and license

The application checks SHA-256 over the frozen catalog and all review banks before opening a session. This detects accidental drift relative to the included code. It provides no external attestation or tamper resistance against someone who changes both code and pins.

**Optional public replay record** verifies a bundled copy of [the pinned public fixture](https://github.com/ashlrai/phantom-world/blob/0431221ef0f8bcbb4b8ff5e976ae141dc1919fe8/fixtures/phantom-14518.json). The panel exposes only one completed historical job, its exact head and source metadata. It provides no evidence of current activity, other checks or deployment. This record never affects the simulation. An archive checksum failure hides the record while leaving the synthetic campaign available.

See [Verification](VERIFICATION.md) for repeatable measurements, checksum pins and coverage. The code, synthetic cases and original SVG diagrams use the repository’s [MIT license](../LICENSE). The public fixture is copied from the same MIT-licensed repository. No external fonts, imagery, asset packages or runtime libraries are used.
