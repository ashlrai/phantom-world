# Upgrade Trials · Lantern Hill

A 12-leg offline expedition in the Phantom district. The design target is a 10–15 minute first visit with time to read the receipts and try different plates. The pace is self-directed and has no timer. It leaves District Window, Harbor Lights, the watch flow and all shared systems unchanged.

## Make the playable file

From this directory, use Node 22 or newer. No installation or server is needed.

```sh
node build.mjs --write
node --test check.test.mjs
```

Open **`../Lantern-Hill.html`** in a browser that permits local JavaScript. Select **Find the delay** at the Studio. The builder prints the full file URL and refuses to overwrite a previous copy. Move it before rebuilding. `page.html` is only a template.

From the repository root, the same command is `node packages/district-walkthrough/lantern-hill/build.mjs --write`. It always writes `packages/district-walkthrough/Lantern-Hill.html`. Omit `--write` to stream the identical UTF-8 document to standard output for another packager.

## Explore the district

Use the Studio, Forge and Observatory buttons or tap their illustrations. Each landmark has a close-up and a clue. Resume returns to the same assignment without changing the load or advancing the trial. Tab moves between controls. Enter and Space activate buttons. Reduced motion skips the tram animation.

1. **Diagnose.** Trace a bad ferry sign. Read the Studio’s time study and identify the bottleneck.
2. **Repair.** Combine the Forge tools in either order. Match the three public examples with their original answers. Changing a tool invalidates the check.
3. **Compare.** Nominate Swift or Atlas. Both run against the incumbent on the same public examples and Sunset orders. Inspect individual results. Your choice sets up the first practice load.
4. **Catch the regression.** Open the fog chart at the Observatory and mark the two signs Swift made identical.
5. **Route by hand.** Use Load all Swift or Load all Atlas, then switch individual signs. Each of three practice loads has its own deadline. Each completed load lights a dock lamp.
6. **Audit.** Commit a single routing rule before opening First light. It must also protect the earlier examples and routes. Retrying uses the same orders, with a replay label.
7. **Explain.** Create a name that distinguishes the two measuring rules. Check the effect of an accent and decide what the original tests actually support.
8. **Return.** A second named ferry appears, the railway lights and the sky changes. Inspect the report, the per-order comparisons and the optional brief for your agent. Starting again or reloading clears progress.

## What the receipts mean

The three original Phantom assertions measure exact string equality. They are a public source snapshot. There is no live activity or historical performance claim.

All timing data comes from a synthetic single-press model. One tick is an invented unit. The incumbent runs the original transformation and takes two ticks. Swift truncates the repaired address at 12 characters and takes one tick. Atlas keeps the full address and takes two ticks. Every mismatch costs four additional correction ticks regardless of press. A correction never earns a first-print pass. All competitors receive identical inputs, order, answer keys, cost rules and deadlines.

The synthetic Sunset and Fog bank routes allow 12 ticks each. The independent First light route allows eight. All six signs on each route must match, and the final rule must beat the incumbent’s cost on every route. The score excludes the three practice loads, the custom name, the café probe and the public sample. The known synthetic orders and answer keys are fixed in `trials.cjs`. Held-out means hidden by the interface until a choice is made in this expedition. Anyone can read the offline source. These fixtures cannot certify real improvements. Repeat attempts are practice.

## Source and limits

The buildings, railway, ferry, story and café probe are original fictional game content. The walk models a string transformation. It does not run an agent, change a repository, control permissions, invite anyone, sign in, use a provider, save progress or publish. GitHub links open in new tabs on explicit selection. The contribution link opens a guide. The brief is intended for the actual upstream sample in a disposable local checkout, not the fixture files in this directory.

The [Phantom README](https://github.com/ashlrai/phantom/blob/5c973981c0df08d6810dcd3c05c44021d3623cf9/README.md) identifies the workbench and uses the [official Phantom mark](https://github.com/ashlrai/phantom/blob/5c973981c0df08d6810dcd3c05c44021d3623cf9/src/web-ui/public/logos/phantom-workbench-logo.svg). The other mark is the [Phantom World icon](https://github.com/ashlrai/phantom-world/blob/814c41c4a7fc022df31cc2c8fc55f42890698a3f/public/mark.svg). Both are local, unchanged copies used to identify their projects. The [Phantom MIT notice](https://github.com/ashlrai/phantom/blob/5c973981c0df08d6810dcd3c05c44021d3623cf9/LICENSE) and the [World MIT notice](https://github.com/ashlrai/phantom-world/blob/814c41c4a7fc022df31cc2c8fc55f42890698a3f/LICENSE) are retained here and embedded in the standalone file.

The [first verified change exercise](https://github.com/ashlrai/phantom/tree/5c973981c0df08d6810dcd3c05c44021d3623cf9/examples/first-verified-change) supplies `src/slugify.js`, `test/slugify.test.js` and `package.json`. These files are preserved as text under `sample/` so the intentionally failing baseline cannot enter repository test discovery. The suite checks SHA-256 digests of the LF-normalized public files, including the published test digest, then runs those unchanged tests in a temporary directory against the original and all three tool combinations. The playable file calculates the same three comparisons locally. It never invokes Node, npm or the upstream verifier. The separate café example is excluded from the score.

## Browser proof

With existing Playwright and Chromium, run `node browser.cjs`. Set `CHROMIUM_PATH` to a system executable if needed. Add `--proof` from an output directory to save screenshots. The harness intercepts the generated document in memory, rejects additional requests and opens no listener. It checks each station, wrong turns, cancellation of stale results, keyboard focus, touch, reduced motion, ordinary motion, forced colors, enlarged text, the agent brief and restarting. Emulation cannot verify real touch hardware, screen readers, other browser engines, direct file policies or external services.
