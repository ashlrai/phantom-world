# The Missing Warning · Sound check

An offline, seven-frame rehearsal of the sorting line's signals. Follow two warnings that share a line and rule but come from different files. Inspect the sample, hold, lost warning, repair, verification and simulated fitting. This fixed synthetic story consumes no external evidence and makes no decisions about actual work.

## Open the rehearsal

From the repository root, build with Node 22 or later. The generated page needs no server, assets or dependencies. Open the output file in a browser that permits local HTML with JavaScript.

```sh
node packages/switchyard-feedback/missing-warning/build.mjs > Missing-Warning.html
```

Use **Next signal** or Tab and Enter. The icon and live caption explain each result without sound or animation. To hear the first pass, choose Soft or Clear and press **Sound off** before advancing. Press **Sound on** to mute. Hiding or leaving the page turns sound off. Back, replay and restored frames stay silent. Reload to start a fresh muted rehearsal.

| Signal | Caption | Optional tones |
| --- | --- | --- |
| ✓ | Sample passed, more evidence needed | One high tick |
| Ⅱ | Hold the decision | Two equal taps |
| × | Warning lost | Three falling notes |
| ↻ | Repair the match | Silent |
| ✓ | Repair verified, awaiting fit | Three rising notes |
| ★ | Sorter fitted in the simulation | Four rising notes |
| ? | Missing or invalid frame | Silent |

The exported storyboard accepts only indices into the fixed score. Start with index zero. Only a trusted forward input on the next unseen frame can sound. An invalid index displays the unavailable caption. The sound is synthesized locally with Web Audio. There are no recordings, remote calls, persistent preferences, Workshop hooks or automatic game actions.

## Verify

The Node tests run in the existing Switchyard feedback suite. The optional browser check needs an existing installation of Python Playwright and Chromium on PATH. It opens the generated file offline. If browser policy blocks file navigation, the test checks the same document bytes through an in-memory response. Speaker output is muted in automation.

```sh
node --test packages/switchyard-feedback/test/missing-warning.test.mjs
python3 packages/switchyard-feedback/missing-warning/browser.py Missing-Warning.html
```
