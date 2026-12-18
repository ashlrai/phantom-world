# District Window

A standalone visitor walkthrough with two local snapshots. Every listing, decision and receipt is fictional. There is no server, import form, persistent storage, invitation delivery, repository lookup or sign-in.

## Optional expedition through Lantern Hill

[Lantern Hill](lantern-hill/README.md) is an independent offline game. In **Upgrade Trials**, trace a ferry delay at the Studio, compare presses at the Forge and spot a collision at the Observatory. Balance three loads, audit your rule on unseen signs and name the new ferry. Only the three pinned Phantom examples come from the public exercise. All routes and costs are synthetic. No repository operation or invitation is connected.

With Node 22 or newer, run this from the **repository root**.

```sh
node packages/district-walkthrough/lantern-hill/build.mjs --write
```

Open **`packages/district-walkthrough/Lantern-Hill.html`** and select **Find the delay**. This single file can travel on its own. Move the existing file before rebuilding. No install or server is required.

For checks, run these from the repository root.

```sh
cd packages/district-walkthrough
npm run test:lantern
npm run test:lantern:browser
```

Only the browser tests need existing Playwright and Chromium. The default visitor build below still produces the two District Window snapshots.

## Visitor build

Run `node build.mjs` in this directory with Node 22 or later. Open either generated HTML file in a browser. No installation, server or internet connection is needed.

* **index.html** starts with a maintainer-approved public showcase and a separately approved storefront. Choose **Lantern House**, then **Request an invite**. The simulated receipt stops at pending. Switch to Paper Kite and back to check that the receipt belongs only to Lantern House.
* **Refresh sample** advances to the second public snapshot, where Lantern House has been withdrawn. Its selector, picture, text and receipt disappear. Repeated refreshes stay on that snapshot. Use Tab and Enter, a pointer or touch.
* **refreshed.html** starts with only Paper Kite. Use this replacement file to demonstrate absence from source bytes as well as the rendered page. Reloading the original file replays its original public snapshots. A withdrawal cannot recall existing downloads.

The visitor build accepts two preprojected public capsules. Each has `version: 1` and a `cards` array. To reproduce the replacement from a public JSON value, run this in the package with `node --input-type=module`.

```js
import { withdrawn } from './capsule.mjs';
import { buildVisitor } from './visitor.mjs';

const current = JSON.parse(JSON.stringify(withdrawn));
const html = buildVisitor(current, current);
console.log(html.length);
```

The fixture builder requires an explicit opt-in for the public showcase. Separately, the exact hand-written storefront constant must be selected for publication. There are no private records, approval controls or role switches in this package. Neither page sends requests or reads from another page.

The reader accepts the four reviewed combinations in `capsule.mjs`, including empty. It matches the complete JSON value against local constants. Unknown fields, altered strings, duplicates, reordering, missing snapshots and additions during refresh fail the build. The two card types uniquely identify the two synthetic examples. This closed catalog cannot verify real consent. The portable page includes only the selected public records and their illustrations, with a hash-based content security policy and connections disabled.

## Boundary with room admission

| Question | District Window | Existing offline room directory |
| --- | --- | --- |
| What does a request do? | Marks one currently visible card pending in this tab. | A rostered candidate can enter a bounded queue and receive a correlation ticket. |
| How does someone get a seat? | No seat, queue, ticket, offer or approval exists. | An organizer reserves a free seat for the oldest candidate. That candidate must confirm the matching ticket, seat and offer revision. |
| What does withdrawal do? | Removes the public card and its receipt on refresh. | Room revocation concerns an individual subject within a room. |
| What authority results? | None. A receipt cannot identify anyone or admit a player. | Even simulated admission has unverified authentication and no authority. |

See the [room model](../room-directory/README.md) and [enqueue, reserve and confirm](../room-directory/directory.js#L110-L149) on the review base. This package imports none of that code.

## Checks

```sh
node --test test/projection.test.mjs
node test/browser.cjs --captures
```

The first command needs only Node. The browser test needs existing Playwright and Chromium. Set `CHROMIUM_PATH` to a system executable if needed. Omit `--captures` to skip screenshots. Generated pages and `evidence/` are ignored.

The browser harness builds both examples. It supplies the exact bytes through intercepted, offline main-document navigations and rejects any other request. It checks keyboard focus, touch, pending receipts, stale controls, replacement, empty results and the absence of withdrawn data from the replacement file. Emulation does not verify physical devices, local file policies or real authorization.
