# Switchyard sound & touch

A standalone MIT feedback kit for [Phantom World](https://github.com/ashlrai/phantom-world). The three runtime modules are plain JavaScript. They synthesize the room and every cue in memory. The demo needs no installation, server, samples, network or speakers.

## Try it

1. Open **switchyard.html** in a browser that permits local HTML. It starts silent. Select **Enable sound** to hear the room, or keep sound off for captions.
2. Hold **Shift** or tap its key to latch. Try **Movement** while the room is quiet, then release Shift. Choose a position and compare **Gate blocked** with **Check passed**.
3. **Play 8.5 s sequence** previews the whole score at fixed positions. It works with captions alone. The graph shows the authored score even while muted.
4. Open **What stays silent?** and try a claim, stale movement, a different revision or a reported pass. Each should give a suppression reason without a sound, vibration or work caption.

All demo events are synthetic rehearsals. This is an isolated instrument. It changes no game files, scene, queue, check or provider state.

## Sound and touch

| Trigger | Sound | Optional vibration in milliseconds |
| --- | --- | --- |
| Room | A continuous transformer fundamental at 55 Hz, two beating steel spans and filtered air. A 12-second stereo loop has no activity ticks. | None |
| Shift entry | The bed drops to 5% gain in 72 ms. A 365 ms air intake and falling latch stand clear. | 15 |
| Movement observed | A single 230 ms muted rail strike. | 7 |
| Gate changes to blocked | Two heavy impacts 147 ms apart. | 18 on, 58 off, 18 on |
| Verified passing check | A short 440 Hz to 660 Hz bell on the tested revision. | 8 on, 46 off, 24 on |

Shift remains quiet while held. A quick tap still reaches the dip, with recovery beginning no earlier than 190 ms after entry. Release restores the bed over 540 ms. Shift repeats within 520 ms change focus without another chime. Evidence voices stay at their intended level. A higher priority cue fades out the prior evidence voice in 12 ms. Shift has its own voice.

The ambient loop is scenery and conveys no worker activity. The cue sheet is an offline preview of the synthesized mix. It never reads device audio.

## Use from a browser module

Copy **src/** and **LICENSE** together. Import only the controller. Bind it to one host-validated source, run and revision at a time. These field names are the kit's input contract. The host maps its evidence to this contract and remains responsible for origin, validation and freshness. The kit performs no verification or dispatch.

```js
import { createSwitchyardFeedback } from './src/feedback.mjs'

const scope = {
  mode: 'rehearsal', sourceId: 'example', runId: 'run-1', revision: 'R1',
}
const kit = createSwitchyardFeedback({
  scope,
  onCaption(text) { captionElement.textContent = text },
  onChange(state) { updateSoundControls(state) },
})
updateSoundControls(kit.state())
soundButton.addEventListener('click', event => {
  if (['on', 'starting'].includes(kit.state().status)) kit.mute()
  else void kit.enable(event)
})
touchButton.addEventListener('click', event => kit.setTouch(!kit.state().touch, event))
volumeInput.addEventListener('input', () => kit.setVolume(volumeInput.valueAsNumber / 100))

// Use the existing accessible focus action for both keyboard and touch.
function onFocusChanged(held) { kit.setFocus(held) }

// Synthetic example of a newly observed transition.
kit.observe({
  ...scope, id: 'move-1', seq: 1, fresh: true, observedAtMs: performance.now(),
  kind: 'movement', basis: 'observed', from: 'A', to: 'B', pan: -0.9,
})

// On unmount, run change or revision change, call kit.dispose().
```

The example assumes the host owns the named controls and render function. The complete working bindings are in **demo/demo.mjs**. Use a polite, atomic status region for captions. Clear the focus action on blur, and dispose the controller when its scope changes.

### Evidence contract

Supply only normalized, already validated transitions. Never map chat, a request, a claim, a predicted route, a pressed button or a repeated snapshot to an observed change. The demo buttons are isolated synthetic fixtures.

- Bind `mode` to `rehearsal` or `public` and match `sourceId`, `runId` and `revision` exactly. Use opaque tokens of 1–160 characters without outer whitespace. Do not send names, messages or private records.
- Use a stable transition `id` and strictly increasing nonnegative safe integer `seq` across all three kinds. The filter keeps a high-water mark and the latest 256 distinct IDs. Preserve the original sequence on replay.
- Set `fresh: true` only if the underlying evidence is still current. Set `observedAtMs` on first observation in the same monotonic `performance.now()` clock domain. Never restamp old data on render. Future timestamps, missing evidence and observations over 1,500 ms old are suppressed.
- Optional `pan` is the listener-relative direction in [−1, 1]. The mixer scales it by 0.82. Omit it when unknown. Output then centers without asserting a side. Browsers lacking a stereo panner still receive the cue and text.

| kind | Additional requirements | Minimum interval |
| --- | --- | --- |
| `movement` | `basis: 'observed'`, distinct nonempty `from` and `to` tokens | 850 ms |
| `blocked` | `basis: 'observed'`, `gateId`, `wasBlocked: false`, `blocked: true` | 1,800 ms |
| `verified` | `basis: 'verified'`, `checkId`, `result: 'passed'`, `testedRevision` exactly matching the bound revision | 2,000 ms |

A passing cue describes one check only. It never announces a release. Pending, failed and caller-reported results stay quiet. A verified cue protects its tail for 750 ms. A block suppresses movement for 600 ms. Suppressed or muted events never enter a playback queue.

### Controller

| Method | Behavior |
| --- | --- |
| `enable(event)` | Call directly inside a trusted button click or non-repeated Enter/Space keydown. Returns a promise of a boolean. Never opens audio on page load. |
| `mute()`, `setVolume(0..1)` | Mute fades the master, cancels touch and suspends the graph. Zero volume also suppresses cue output. Raising volume cannot unlock a muted context. |
| `setFocus(boolean)` | Receives the host's Shift or accessible latch state. Repeated identical values are ignored. |
| `observe(event)` | Returns `accepted` and `sounded`, plus cue fields or a rejection `reason`. Sounded means the graph scheduled the cue. It cannot confirm device playback. |
| `setCaptions(boolean)` | Captions default on, remain independent of sound and clear with an empty string. Render callback text as plain text. |
| `setTouch(boolean, event)` | Opt-in needs a trusted control gesture. Touch follows audible cues. Support and physical feel vary by device. |
| `setReducedMotion(boolean)` | Applies in addition to the system preference. Either setting disables pulses and the demo playhead. Re-enable vibration separately after reduction ends. |
| `state()`, `dispose()` | Read an immutable settings snapshot or close the graph, cancel touch, clear captions and detach listeners. |

Page hiding closes the graph and clears the last cue. Interruption also requires a new sound gesture. Preferences exist only for the current instance. The demo's content policy blocks network connections and permits only the embedded script and style by hash.

## Rebuild and check

Run from this directory. No package installation is needed for the demo, build or Node tests.

```sh
node build.mjs
node build.mjs --check
node --test test/*.test.mjs
```

The optional integration suite uses an already installed Playwright and Chromium. Set `CHROME_PATH` if the executable is elsewhere. It runs offline, with browser sound output muted. Set `SWITCHYARD_PROOF_DIR` only to export a new stereo WAV, metrics and responsive screenshots.

```sh
node --test checks/*.test.cjs
SWITCHYARD_PROOF_DIR=./local-proof node --test --test-reporter=tap test/*.test.mjs checks/*.test.cjs
```

The WAV is a deterministic synthesis render with a short end fade. The runtime does not load it. See **proof/** for the measured results and test transcript.

## Provenance and scope

The [public project description](https://github.com/ashlrai/phantom-world/blob/322fa816e8f3fbfba4d79fafc81d9b17c6b7c336/README.md) informed the evidence rules. No production integration or runtime API is assumed. All synthesis, touch patterns, fixture data, SVG marks and UI were authored for this kit. They and their generated audio are covered by the included project MIT license. No samples, third-party art, hosted fonts, microphone, recording, speech services, telemetry, persistence or provider calls are used.
