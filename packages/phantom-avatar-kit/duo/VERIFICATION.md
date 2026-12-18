# Avatar Workshop verification

**Scope signed off by Codex on 18 December 2026.** The isolated workshop under `packages/phantom-avatar-kit` is based on Phantom World `c918389ecff4a11c9bd98292612189c828ee88dc`. This covers the two local previews, the recipe and cue modules, the workshop geometry profile and the supplied tests. The game renderer, app, server, sound, CI and campaign are outside this change. No hosting or live integration is part of this sign-off.

## Reproduce the checks

Run from `packages/phantom-avatar-kit` with Node.js 22 or later. The build and Node tests use only built-in modules.

```sh
node tools/build-preview.mjs
node duo/build.mjs
node --test test/kit.test.mjs test/files.test.mjs duo/workshop.test.mjs
node tools/check-portability.mjs
node duo/budget.mjs
sha256sum --check SHA256SUMS
```

On macOS the equivalent manifest check is `shasum -a 256 -c SHA256SUMS`. Generated HTML is excluded from this source manifest. The optional browser proofs use a separately supplied Playwright and Chromium. Set `CHROMIUM_PATH` if necessary.

```sh
node tools/check-browser.cjs
node duo/check-browser.cjs
```

The workshop browser test first compares the supplied HTML byte for byte with an in-memory build. It loads that HTML into an offline page, then exercises the visible controls and the documented DOM event. It records draw and upload counts by wrapping browser methods in the test page. No meter is installed by the workshop itself.

## Results

- All 27 tests passed on Linux x64 with Node 22.22.3, 24.22.3 and 26.15.0 and on emulated Linux ARM64 with Node 22.22.3. All four builds produced the same workshop and turntable bytes. Both Foundry GLBs still match their exact stored bytes.
- All 864 role-specific looks round-tripped. Invalid versions, extra fields, getters, oversized strings, invalid digits, malformed checksums and wrong roles were rejected. Tests exercised all 32 lock masks. For all 432 starting outfits per role, a full sweep of 65,536 seeds found worst circular search gaps of 90 for humans and 95 for chiefs. The bounded search allows 128 attempts. Locking a slot only removes a comparison.
- All 108 character and part assemblies passed checks for finite positions, unit normals, winding, nonzero area, indices, rigid slots and joints. Every combination stays below the original cap of 2,800 vertices and 3,600 human or 3,300 chief triangles. Even the shortest human stands over 0.30 m taller than the tallest chief in the bind pose.
- Gesture checks cover all four callers, rejected payloads, both handoff directions, the moving palms and book apex, grounded feet, interruption, clearing, repeatability and reduced motion. Over 1,608 sampled handoff frames, model and skin-buffer references stayed stable and no additional assembly occurred.
- The existing turntable browser suite passed in WebGL 2 and software 3D at seven widths. The workshop passed both paths at ten viewport widths from 320 to 1,440 CSS pixels. The checks include keyboard, emulated touch, forced colors on the narrow roster, native reduced-motion preference, exact code selection, locks, non-overlapping buttons, four visible figures, unclipped canvas edges, WebGL loss and restoration, missing drawing contexts and disabled scripts. Both entry points made zero page requests.
- With the same Foundry finish, Sea glass trim and Diamond emblem, masks were sampled on a 32 × 64 grid at 32 px per metre. The second pair was mirrored to align the views. The fraction of occupied pixels present in only one silhouette was 16.1% between humans and 16.3% between chiefs in WebGL. The human and chief within each pair differed by 37.7% and 44.5%. This measures rendered outline separation and does not establish human recognition rates.

## Asset and cache budgets

The four-actor start contains **11,704 triangles**. The most detailed combination by triangle count uses **12,944**. All meshes use vertex colors and zero texture files.

| Actor | Start vertices | Start triangles | Peak vertices | Peak triangles | Peak typed mesh bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cinder | 2,266 | 2,808 | 2,774 | 3,424 | 91,900 |
| Spark | 2,088 | 2,544 | 2,548 | 3,100 | 84,080 |
| Buoy | 2,480 | 3,064 | 2,580 | 3,092 | 84,864 |
| Tide | 2,496 | 3,288 | 2,660 | 3,328 | 87,904 |
| All four | 9,330 | 11,704 | 10,562 | 12,944 | 348,748 |

Peaks are computed independently for each column. The active starting typed meshes total 312,804 B. The four 19-joint matrix arrays use 4,864 B. WebGL vertex and index payloads total 350,124 B initially and at most 390,996 B. These counts exclude cached parts, JS objects, driver memory, images for software rasterization and framebuffers.

- Two reusable body patterns, four face details, at most 14 optional mesh parts and 16 cached colorways. The palette constructor runs once per finish and light pair. The alternate human complexion is derived once for each colorway.
- Up to eight assembled meshes are retained in insertion order. Four visible actors may still reference earlier meshes. A deliberate edit can rejoin evicted parts. Color changes reuse the mesh. Character selection leaves the mesh and GPU buffers alone.
- WebGL uses one program and four indexed draws per frame. The first upload uses 24 buffers. Each changed model retires its six buffers. Pose sampling made zero new buffer uploads. The software path presents one image per frame.
- The workshop HTML is 91,565 B, or 32,211 B gzipped at level 9 on Node 24.22.3. The tested limits are 96 KiB raw and 36 KiB gzip. Both generated files include the MIT notice and a hash-pinned script and style policy.

## Measured frame timing

One offline run used Playwright 1.62.1 and headless Chromium 156.0.8078.79 on Linux x64. WebGL used Chromium’s software GPU path. The second path disabled WebGL and used the kit’s Canvas 2D depth buffer. The desktop viewport was 1366 × 852 at 1×, touch was 390 × 830 at 2× and the maximum-triangle run used 1760 × 1000 at 2×. Buffers are capped at 1.12 million pixels for WebGL and 520,000 for software 3D.

| Path and load | Buffer in pixels | Submitted frames/s | Frame gap p50 / p95, ms | Drawing callback p50 / p95, ms |
| --- | ---: | ---: | ---: | ---: |
| WebGL desktop | 888 × 510 | 29.8 | 33.3 / 34.1 | 0.2 / 0.4 |
| WebGL touch | 734 × 808 | 29.7 | 33.3 / 34.3 | 0.2 / 0.4 |
| WebGL maximum | 1373 × 815 | 29.6 | 33.8 / 42.1 | 0.2 / 0.5 |
| Software desktop | 888 × 510 | 29.8 | 33.3 / 37.6 | 9.9 / 13.7 |
| Software touch | 687 × 756 | 29.7 | 33.3 / 34.9 | 5.0 / 5.7 |
| Software maximum | 936 × 555 | 29.7 | 33.4 / 39.7 | 12.3 / 16.3 |

Each row includes one acknowledge, hold and handoff, with 45, 28 and 67 submissions respectively in this run. Intervals exclude time between cues. The 32 Hz scheduling cap yielded about 30 submissions per second on this display. The callback samples measure elapsed JS submission or CPU drawing time. GPU completion and display presentation are unmeasured. No animation ticks or redraws were observed in the 160 ms idle checks after settling. The workshop draws again on explicit input or a viewport change.

An earlier 1.55-million-pixel cap yielded 26.9 WebGL submissions/s in the maximum case, with a 53.3 ms p95 gap. Lowering that cap preserved the geometry and improved the measured cadence. Timings depend on the host and are not a renderer or hardware guarantee.

## Reproducibility and limits

| Generated file | SHA-256 |
| --- | --- |
| duo/workshop.html | `3d7fc7caf14003c20ed68baf6387664b52b9a4e9fb41a0fbbda9e6300fb1459b` |
| preview.html | `1d625594afad3a7199aaa63dbe8c422cbc2a1d956a882b83432b9396fa8a6368` |

The original turntable still builds to the same 52,193 bytes as this public revision. The kit’s existing drawing functions gained named exports so the workshop could reuse them. Their bodies and the old shaders are unchanged. The kit source-size report was refreshed, including the existing turntable size.

Managed Chromium blocks direct local-file navigation here. Browser tests used the generated bytes through `page.setContent` in an offline page. Native macOS, physical touch devices, assistive hardware, a hardware GPU, the live Switchyard and multiplayer were not exercised. No browser binaries, test runtimes or external assets are bundled.
