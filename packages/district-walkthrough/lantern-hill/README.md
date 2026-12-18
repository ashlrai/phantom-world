# Lantern Hill

An offline, single-project walk through the Phantom district. This pilot occupies only `packages/district-walkthrough/lantern-hill/`. It leaves District Window, Harbor Lights, the watch flow and all shared systems unchanged.

## Make the playable file

From this directory, use Node 22 or newer. No installation or server is needed.

```sh
node build.mjs > Lantern-Hill.html
node --test check.test.mjs
```

Open the resulting HTML in a browser that permits local JavaScript. `page.html` is a build template. The supplied standalone file is ready to open.

## Walk the route

1. **Studio.** The ferry crew ordered `ship-it` and received `--ship-it--`. Choose **Fix it at the Forge** or **Accept the misprint**. Accepting a misprint explains the mismatch and lets you try again.
2. **Forge.** Fit the tools in either order. The sign changes as you work. Compare the printed and expected values. Try trimming alone, then run the checks. The sign looks right but one other example still fails. Merge the repeated dashes and check again. A later edit invalidates the result.
3. **Observatory.** Open **Local receipt** to compare each title before and after the repair. The receipt becomes invalid when you change the tools. Probe the fix with `Café`. The output `caf` loses a letter. Decide what the three passing checks actually support. Return to the forge to revisit the repair or ride home with an accurate report.
4. **Studio return.** The ferry lights and the sign is repaired. Open the same local receipt to review all three results. The optional agent brief is selectable text. Only the visitor can copy it, run a separate exercise or follow an external link.

Tab and Shift+Tab move focus. Enter activates buttons and Space toggles the tools. Touch works throughout. Reduced motion skips the tram ride. Reloading clears the local exercise.

## Source and limits

The buildings, railway, ferry, story and café probe are original fictional game content. The walk models a string transformation. It does not run an agent, change a repository, control permissions, invite anyone, sign in, use a provider, save progress or publish. GitHub links open in new tabs on explicit selection. The contribution link opens a guide. The brief is intended for the actual upstream sample in a disposable local checkout, not the fixture files in this directory.

The [Phantom README](https://github.com/ashlrai/phantom/blob/5c973981c0df08d6810dcd3c05c44021d3623cf9/README.md) identifies the workbench and uses the [official Phantom mark](https://github.com/ashlrai/phantom/blob/5c973981c0df08d6810dcd3c05c44021d3623cf9/src/web-ui/public/logos/phantom-workbench-logo.svg). The other mark is the [Phantom World icon](https://github.com/ashlrai/phantom-world/blob/814c41c4a7fc022df31cc2c8fc55f42890698a3f/public/mark.svg). Both are local, unchanged copies used to identify their projects. The [Phantom MIT notice](https://github.com/ashlrai/phantom/blob/5c973981c0df08d6810dcd3c05c44021d3623cf9/LICENSE) and the [World MIT notice](https://github.com/ashlrai/phantom-world/blob/814c41c4a7fc022df31cc2c8fc55f42890698a3f/LICENSE) are retained here and embedded in the standalone file.

The [first verified change exercise](https://github.com/ashlrai/phantom/tree/5c973981c0df08d6810dcd3c05c44021d3623cf9/examples/first-verified-change) supplies `src/slugify.js`, `test/slugify.test.js` and `package.json`. These files are preserved as text under `sample/` so the intentionally failing baseline cannot enter repository test discovery. The suite checks Git blob IDs and the published test digest, then runs those unchanged tests in a temporary directory against the original and all three tool combinations. The playable file calculates the same three comparisons locally. It never invokes Node, npm or the upstream verifier. The separate café example is excluded from the score.

## Browser proof

With existing Playwright and Chromium, run `node browser.cjs`. Set `CHROMIUM_PATH` to a system executable if needed. Add `--proof` from an output directory to save eight screenshots. The harness intercepts the generated document in memory, rejects additional requests and opens no listener. It checks each station, wrong turns, cancellation of stale results, keyboard focus, touch, reduced motion, ordinary motion, forced colors, enlarged text, the agent brief and restarting. Emulation cannot verify real touch hardware, screen readers, other browser engines, direct file policies or external services.
