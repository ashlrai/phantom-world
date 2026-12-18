# Signal crew verification

**Release 1.1** includes the [GLB portability report](PORTABILITY.md). The original tests, offline browser checks and independent import checks were repeated on the revised assets.

**Scope sign-off by Codex, 18 December 2026** — Passed for the isolated avatar asset module, its two generated models and its standalone synthetic preview. No change was made to a game, Switchyard renderer, repository branch or deployment. This sign-off covers the supplied files only. No production scene or live fleet was available or exercised.

## Reproduce the checks

All commands run from the extracted kit directory. The recorded local environment used Node 24.22.3 on Linux. Node tests need only the standard library.

```sh
sha256sum -c SHA256SUMS
node --test test/kit.test.mjs test/files.test.mjs
node tools/budget.mjs
```

All **16 Node tests passed**. The checks validate foreground cues and safe fallback, preset isolation, in-range indices, finite unit normals, winding, triangle area, joint ownership, bind transforms, replay, reduced motion, foot planting, pointing direction, node binding, build limits, GLB structure, byte reproducibility and the embedded preview sources.

- The floor check samples 101 phases per gesture per avatar, 808 poses in total. Each minimum sole height is within 0.000001 m of ground level. The stance-foot check applies the same travel distance as the host.
- The pointing check samples 7 bearings, 3 elevations and 24 phases on both rigs. The extended index stays within 3.5 degrees of the requested ray in this sample.
- The exported files match the generated binary output. The suite compares every stored key time to the source pose and verifies the rigid weights and inverse bind transforms.
- [budget.json](budget.json) records 6,368 triangles and 175,956 typed mesh bytes for the pair. The three finishes share topology. The draw count is from the preview's one indexed draw per visible mesh. No frame-rate guarantee is made.

## Offline interaction

With local Playwright 1.62.1 and Chromium 156.0.8078.79 available, run the following optional check. Set CHROMIUM_PATH if the installed executable has another path.

```sh
node tools/check-browser.cjs
```

WebGL 2 and the Canvas 2D software depth buffer both passed. Each exercised all four gestures, three visibility states, three finishes and three character views. The check covers pointer drag, arrow keys and Home, system and manual motion preferences, a moving walk and stationary reduced poses, target marker removal, visible pixels, edge clipping and controls fitting seven viewport widths from 320 to 1,370 CSS pixels. Both contexts were offline and made **zero resource requests**.

Direct file navigation was blocked by the managed Chromium policy. The check loads the exact HTML bytes into an offline page with Playwright's setContent method. No browser policy was changed and no server was started. Screenshot comparisons exclude the keyboard focus rim and allow at most two channel levels of Chromium background dithering. This test does not certify local file access in every managed browser.

## Independent import

Run with a local Blender 4.3 installation. This starts a separate background process with its bundled startup scene and leaves existing projects alone.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/check-blender.py
```

Blender 4.3.2 imported each model with one skinned mesh, one material and 19 bones. The designer retained 3,344 triangles and the chief 3,024. The four clips on each armature were evaluated at four phases, 32 deformed samples in total. The checks confirm distinct poses, movement within each clip, a forward book position for inspect, reach for point and a grounded sole.

## Integration boundary

GLB players do not know the host's target state. Gate a selected clip with resolveAction or drive the node setters with bindAvatar. Pass the user's reduced-motion preference to the module. The host remains responsible for world placement, visibility and source freshness. The example is entirely synthetic. The public reference revision, licenses and authorship are recorded in [PROVENANCE.md](PROVENANCE.md).
