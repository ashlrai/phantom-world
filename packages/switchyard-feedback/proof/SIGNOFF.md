# Switchyard feedback sign-off

**Accepted for standalone rehearsal and integration review.** This delivery covers the controller, evidence filter, procedural sound design, optional vibration, accessible cue sheet, demo fixtures and tests. It leaves game wiring, rooms, 3D scenes and the public repository untouched. No service was deployed and no real work data or providers entered the demo.

## Reproduction

The included [TAP report](checks.tap) records 22 passing tests, zero failures, zero skips. The [audio measurements](audio-metrics.json) come from the actual mixer in a stereo browser OfflineAudioContext. Tools used were Node 24.22.3, Playwright 1.62.1 and Chromium 156.0.8078.79. Browser audio output was muted. All demo pages were offline.

```sh
node build.mjs --check
node --test test/*.test.mjs
node --test checks/*.test.cjs
```

The first two commands need only Node. See the parent README for the optional browser test setup. Run the following command in the extracted kit root to check the delivered files before rebuilding.

```sh
sha256sum -c SHA256SUMS
```

## Targeted results

| Property | Observed |
| --- | --- |
| Standalone HTML | 48,585 bytes. Rebuilding from source matched exactly. |
| Runtime modules | 19,531 bytes combined, with no runtime dependency or asset files. |
| Startup | No AudioContext, vibration or source start before a trusted sound gesture. Synthetic clicks did not unlock output. |
| Shift | −26.0206 dB in each channel, including rapid re-entry. After recovery the room matched the reference at 0 dB difference. |
| Position | Each of the three cues favored its intended channel by 16.93 dB at the kit's extremes. In the authored sequence the movement favored left by 13.61 dB and the block favored right by 13.61 dB. The check was centered. |
| Check | The first note favored 440 Hz by 37.13 dB over 660 Hz. The second favored 660 Hz by 8.52 dB over 440 Hz. |
| Headroom | Peak values 0.203 left and 0.220 right at full kit gain. No clipping in the rendered sequence. |
| Mute | Zero measured samples in the muted window, with no residual bell after resuming. Pending activation lost to mute. |
| Evidence | A 400-event burst over 400 ms yielded one movement. A following verified pass was admitted. Claim, stale, wrong-revision and reported-pass controls produced zero work voices, pulses or new cue captions. |
| Touch and motion | An output spy saw the four intended patterns. Hiding canceled the active pulse. Reduced motion disabled vibration and the moving playhead. |
| Layout and isolation | Eleven widths from 320 to 1,280 px passed, with no horizontal overflow and visible buttons at least 44 px tall. No page network requests or browser console errors. |

The optional **switchyard-rehearsal.wav** is 8.5 seconds of generated stereo PCM at 48 kHz and 16 bits. Its SHA-256 in this run was `255725363ae56997cda80273a1e3852faea8e02c0197edc1ec602b3f7d66d87c`. The runtime never loads this file.

## Limits

The managed browser blocked direct navigation to local file URLs. Playwright loaded the exact HTML bytes into an offline page in memory. Browser policy was unchanged. Tests demonstrate rendered audio and requested vibration patterns. They do not establish physical speaker output, tactile strength or support on a particular handset. All observations were synthetic. The host must validate public evidence before it reaches the kit.
