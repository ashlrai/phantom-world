# Phantom World · Offline editions

One keyboard-navigable starting page for five existing editions. Extract the entire ZIP, open **offline-editions/index.html** and follow a title. Browser Back returns to the guide. The folder can move as a unit.

## The Phantom district

**Explore** opens the local film. **Star on GitHub** opens the public `ashlrai/phantom` repository. Starring is a separate action on GitHub. **Contribute** opens that repository’s public `CONTRIBUTING.md`. Both external destinations require a connection and open in a new tab only when selected. Browsing the guide requires no login. No form, submission, referral tracking, enrollment or dispatch is involved.

### Ten project locations, one district

Follow **See all 10 projects** from the first card or **District projects** in the header. Phantom World is the shared map. **Phantom** is the home engine of the flagship district. The other nine locations each have one short job description. **Skip project links** moves to the access note.

The descriptions follow the [Phantom ecosystem](https://phm.dev/ecosystem). Each project name links to its public repository, opens in a new tab and requires a connection. The directory is static. It contains no activity, membership, private data or repository controls. Independent public repositories can have districts of their own. A storefront is opt-in and subject to manual approval. Watching grants no admission or repository access.

## Choose what to watch

- **Historical replay** opens Shift Tape 01, paused. The recorded check and merge belong to Phantom PR #14518. The crossing is illustrated. The guide includes a three-step text version that works with scripts disabled.
- **Synthetic exercises** opens Broadcast Desk, Fleet Observatory or The Living Atlas. Broadcast Desk starts on the fictional schedule. **Recorded** is a deliberate change of source.
- **Local draft** opens Factory Workshop. Its samples are fictional and your own selections shape the draft. Exporting a charter saves a local description. Nothing is allocated.

All pages work from local files in browsers that allow them. The five edition pages use their original scripts. The guide itself uses native links and a disclosure without JavaScript. Tab moves focus, Enter follows a link, and Enter or Space opens the text recap. No account, room, provider, upload, external resource or listener is needed.

## Build and check

From the repository root with Node.js 22 or later, run the following commands. No install step is needed.

```sh
node --test packages/offline-guide/guide.test.mjs
node packages/offline-guide/build.mjs
```

Open `offline-editions/index.html`. Keep its five HTML siblings and `LICENSE.txt` together. The builder accepts no arguments. It creates only a fresh `offline-editions` folder in the working directory. Move the folder before rebuilding, or run the builder from a different working directory using its absolute script path.

To make and check a ZIP, run these commands from the directory **containing** `offline-editions` with Python 3.

```sh
python3 -m zipfile -c Phantom-World-Offline.zip offline-editions
python3 -m zipfile -t Phantom-World-Offline.zip
python3 -m zipfile -e Phantom-World-Offline.zip review
```

With Playwright and Chromium already installed, the optional browser smoke test runs from the repository root. Set `CHROMIUM_PATH` if needed.

```sh
node packages/offline-guide/browser.cjs review/offline-editions
```

This check intercepts a local origin entirely in memory. It rejects unlisted requests, follows local links by keyboard, inspects the district actions and project links without visiting external sites, checks the initial source of Broadcast Desk, verifies Back and exercises the guide at narrow widths, enlarged type and forced colors. It does not certify every browser's local file policy or screen reader behavior.

## Source boundaries

| File in the archive | Existing source under `packages/` |
| --- | --- |
| `shift-tape.html` | `shift-tape/build.mjs --stdout` |
| `broadcast.html` | `broadcast-desk/build.mjs --stdout` |
| `observatory.html` | `fleet-observatory/bundle.mjs` exported `bundle()` |
| `atlas.html` | `city-layout/atlas/tools/build.mjs` |
| `factory.html` | `factory-workshop/standalone.cjs` |

The historical summary is checked against [the pinned record](../../fixtures/phantom-14518.json). That record cannot establish a deployment or current worker state. All illustrations and text in the guide are original. The archive carries the [repository MIT license](../../LICENSE).
