# The Living Atlas · Local verification

Review base [ashlrai/phantom-world at 9dca4a1](https://github.com/ashlrai/phantom-world/tree/9dca4a1c0d1070dfe5426079352e022248fb9645). The campaign and its tests are isolated in `packages/city-layout/atlas/`, `test/atlas.test.js` and `test/atlas-csp.test.js` within the city-layout package. The six existing city-layout runtime modules remain unchanged.

## Reproduce

Use Node.js 22+ in `packages/city-layout`. The Node tests and walkthrough require only built-ins.

```sh
node --test test/atlas.test.js test/atlas-csp.test.js
node atlas/tools/demo.mjs
node atlas/tools/demo.mjs --phantom
node atlas/tools/demo.mjs --phantom --journal | node atlas/tools/demo.mjs --verify
node atlas/tools/build.mjs > The-Living-Atlas.html
```

For the full city-layout suite in the repository, run `node --test test/*.test.js`. The platform script already discovers both Atlas test files. For the optional browser check with preinstalled Playwright and Chromium, use `node atlas/tools/browser.cjs`. Set `CHROMIUM_PATH` if necessary. The browser check is separate from the built-in tests.

## Verified environment and limits

- Linux, Node.js 24.22.3. All 22 Atlas tests and 23 existing city-layout tests passed. The CLI verified both complete journeys and refused excessive, malformed and result-bearing input.
- Playwright 1.62.1 and Chromium 156.0.8078.79. The source modules and built standalone HTML completed both private transfers and both optional transfers using keyboard controls. The browser and Node replayed identical choices. All four browser runs with LF or CRLF markup and modules produced equal ledgers.
- Policy tests independently recompute the standalone script and stylesheet hashes. A temporary copy of the full export inputs with CRLF endings rebuilt byte for byte identically to the LF version. Tests leave repository line-ending preferences unchanged.
- Both entry points ran without unexpected policy violations. Separate in-memory fixtures added four inert probes to each document. Chromium blocked a script block, an event handler, a style block and a style attribute in each fixture. The harness verified enforcement events and absence of effects.
- The browser ran offline with service workers blocked. The harness answered 16 local resources for the module version and one for the standalone version, all from memory. It made zero external requests and opened no listening socket. Managed browser policy prevented direct `file:` navigation. The launch test used an intercepted local origin with Web Crypto.
- Layout checks covered widths from 320 to 1920 CSS pixels. A separate refusal journey exercised forced colors and 200% root text size. The tests checked page overflow, district positions, overlapping district labels, focus, keyboard controls and text routes. These checks do not establish screen-reader compatibility or accessibility certification.
- A modified catalog stopped the campaign. A modified archive hid the historical record while leaving all six districts available. Both browser cases were tested by altering only the intercepted in-memory response.
- No Windows, macOS, hosted, native app, room integration or live productivity result is claimed.

## Reference run

Seed `{ "version": 1, "value": "forge" }`, fixture `living-atlas/1`, criteria `blind-review/1`. The first and second rows of each pattern are private. The third requires a separate opt-in, local review, independent replay and explicit use in a matching unenrolled district.

| District | Action | Correct decisions | Simulated cost before → after | Required checks before / after |
| --- | --- | --- | --- | --- |
| Kiln Works | Build Source lock | 5/8 → 8/8 | 3 → 0 rechecks | 24 / 24 |
| Slipway 8 | Reuse privately | 4/8 → 8/8 | 4 → 0 rechecks | 24 / 24 |
| Copper Mill | Test Phantom copy | 4/8 → 8/8 | 4 → 0 rechecks | 24 / 24 |
| Beacon Hill | Build Pulse guard | 4/8 → 8/8 | 60 → 0 seconds waiting | 24 / 24 |
| East Viaduct | Reuse privately | 3/8 → 8/8 | 75 → 0 seconds waiting | 24 / 24 |
| North Mast | Test Phantom copy | 4/8 → 8/8 | 60 → 0 seconds waiting | 24 / 24 |

The two optional Phantom challenge banks improved from 4/8 and 3/8 to 8/8. A separate implementation in `src/independent.js` recomputed the two eight-bit routing masks in reverse row order. It compared every decision, unsafe and false-hold counts, required check counts, authored answers, criteria, bank, cost and verdict. The workshop results grant no savings on the map. The measured benefits are confined to this authored cost model.

The test suite enumerates all 41 nonempty subsets of up to three of six rules per district. Across 246 combinations exactly one rule set passes in each district. Every other combination receives zero credit. Tests cover mismatched scope, prior local trials, repeated reviews, rejected offers, forged scores, modified replay masks and skipped consent or review steps. All 84 practice and review records are disjoint within their own scopes.

## Integrity references

SHA-256 digests of fixture objects and states use UTF-8 `JSON.stringify` output in declared order with no trailing newline. The public record and HTML use exact file bytes. The state hashes below refer to the scripted demo, which makes one successful trial per source. An interactive journey with different trials has its own ledger.

| Input | SHA-256 |
| --- | --- |
| Synthetic catalog | `989ea6ff8b2019012173deaeb7e4fc2da48621c1f7195564f93cf4af04120f8f` |
| All fixed review banks | `4881e891b85d915b4d2fe05de1940b40615a9d0b0b82f7c2d43e036a588c6dc4` |
| Optional public record | `7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919` |
| Factory choices | `26ba83cbc9b5078287667e6ca77ba9ffbb261ed66bcc3ca402599f77ddad5040` |
| Factory state | `ae5b726d9798027834bb3c6abace0f7dd8ab82113d46213401716a59c43e1c65` |
| Both routes, choices | `fae3ec7b6e8973eee6e28222a987599fcb65bc5d57b0598d48397654722babdb` |
| Both routes, state | `4f4ac9fa9da7592446d55b0a0df2cd347400d89121d0aaaf398fd159b8eb5d3d` |
| Standalone HTML | `fe94fa24f9e96bb4c8c888b9aeec7fbb567196cd0c46f657513e1ac52eea9464` |

The optional [public record](https://github.com/ashlrai/phantom-world/blob/0431221ef0f8bcbb4b8ff5e976ae141dc1919fe8/fixtures/phantom-14518.json) is Git blob `7e42611d85b1c5c6f3554f98b4192dd68da19862`. It records success for job `154739757937` at `2026-12-17T22:53:05Z` on head `41d43461d7242b1d9e868a9ac1b7e9cb8786962d` for ashlrai/phantom PR 14518. This single historical observation is never used to grade a design or infer live activity.
