# Verification and handoff

**Signed off for standalone use** by Codex in the city-layout workstream, 2026-12-18 UTC. Scope covers the pure layout module, original rehearsal data and diagrams, offline browser example, tests and documentation under `packages/city-layout/`. The host still owns projection approval, integration, rendering and scene placement. No private source or real provider was connected. No authored scene, room service or game integration file was changed.

## Repeat the checks

Run these commands in this directory. Only the browser check requires separately installed development tools.

~~~sh
node --test test/*.test.js
node test/browser.cjs
node tools/offline.mjs > atlas.html
node tools/profile.mjs
~~~

The checks used Node v24.22.3, Chromium 156.0.8078.79 and Playwright 1.62.1. The original 23 Node tests passed. The CSP recheck passed all 49 current city-layout tests, including both district policy checks, with zero skips or failures. Both source and standalone browser checks passed. The README JavaScript and projection samples also ran successfully.

| Check | Observed result |
| --- | --- |
| Ordering | 64 permutations of input arrays and object keys gave identical layout, 2D plan and text bytes. Node and Chromium agreed on the full serialized layout after reversal. |
| Cycles | All 512 directed graphs on three projects agreed with an independent transitive-closure calculation. Mutual dependencies, self-loops and downstream ranks remained identifiable. |
| Size and navigation | 256 projects, 1,280 distinct reachable stops, 1,791 walks and 1,024 cited rails. Every point was an in-bounds integer. Both directions of a 256-project chain were traversable. |
| Sparse graphs | 29 isolates occupied four platforms of sizes 8, 8, 8 and 5. They had 28 footbridges and zero dependency rails. |
| Evidence | Scenario changes held geometry fixed. A gate could be open without a release. Stale records, mismatched revisions, missing facts and stale causes never supplied current success or causal arrows. |
| Input handling | Invalid identifiers, bad stages and state combinations, duplicate pairs, dangling references, unexpected fields, accessors, sparse arrays and oversize inputs were rejected. |
| Visibility | Inclusive boundaries, visibility veto, deterministic tie ordering, capped promotion and distance or budget culling passed. The text view remained complete. |
| Browser | Five snapshots and six districts, Enter and Space, focus after navigation, reported causes and effects, text view, forced colors, 150% and 200% text. Eleven tested widths ranged from 320 to 1,920 CSS pixels. |
| Offline | The source version used ten in-memory local responses. The portable HTML required zero additional resource requests. Both ran in offline browser contexts. |

The managed Chromium environment blocked direct `file://` navigation. The standalone check loaded the exact generated HTML with Playwright's `setContent` in an offline page. This verifies the standalone document and interactions. Browser policies governing a local file launch can vary. Use the README's loopback option where needed. Checks covered Chromium only and did not include a human screen-reader review.

## Reproducibility

The SHA-256 of the UTF-8 bytes of `JSON.stringify(layoutCity(rehearsal('held'), SEED))` is

~~~
13707b7acef4d53e796adf9a57adf881f0e02a5fee47af381feec321d4db2a00
~~~

The district example with CSP hashes and import map integrity is 98,302 bytes. Repeated builds, including LF and CRLF source inputs, matched byte for byte. Its SHA-256 is

~~~
085c0535790504e8e979e32abac7461543db20ea123354792fc090b5873dd1f8
~~~

## CPU sample

The largest synthetic profile had 256 projects, 1,280 observations, 1,024 links, 204,236 compact input bytes and 755,742 compact output bytes. Two runs of the final planner produced the following medians over 51 samples each, after eight warmups.

| Operation | Run A | Run B |
| --- | ---: | ---: |
| Validate and lay out | 4.582 ms | 10.679 ms |
| Construct the 2D view | 1.062 ms | 2.756 ms |
| Choose visibility tiers | 0.045 ms | 0.075 ms |

The shared CPU varied. Layout p95 ranged from 19.749 to 44.739 ms in those runs. Cache geometry between projection changes. A host sensitive to frame stalls can run the pure planner in a worker. These CPU samples exclude ingestion, drawing and GPU cost.
