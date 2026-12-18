# Phantom World · City layout v1

Turn an approved, read-only project projection into a walkable industrial district for each project. Inspect a failed test, follow its recorded effect to an evidence gate, then check whether the release beacon has its own record. The same plan supplies paths, a north-up map, and a text alternative.

The module is dependency-free JavaScript for Node 18+ and modern browsers. It has no provider client, network access, persistent storage, timer, renderer, or multiplayer service. All example data is synthetic rehearsal data.

## Try it

From the package directory, run the tests and build a portable example with Node.

~~~sh
node --test test/*.test.js
node tools/offline.mjs > atlas.html
~~~

Open `atlas.html` in a browser that supports import map integrity and CSP hashes for modules. The export pins the exact stylesheet, import map, entry script and embedded modules. Rebuild after changing the sources. For browsers without this support or with local file restrictions, serve the source from this directory on loopback and open [the example](http://127.0.0.1:4173/example/).

~~~sh
python3 -m http.server 4173 --bind 127.0.0.1
~~~

Choose **Failed check**. In the evidence trail, follow the recorded cause from the gate to the test track. Select **Gate open** and inspect the release beacon. It stays unknown until **Published** supplies its own record. **Old revision** and **Stale data** show why evidence can become unusable. Tab to each station or district and press Enter or Space. When large text needs more room, the diagram reflows into a list of stations. The text map lists every station, neighbor, citation and rail.

## Use the module

Copy `packages/city-layout/` as one directory. No root configuration changes are needed. From the package directory this snippet runs under `node --input-type=module`.

~~~js
import {
  layoutCity, toMap2D, describeCity, walkingRoute, planLOD
} from './src/index.js';
import { rehearsal, SEED } from './example/rehearsal.js';

const city = layoutCity(rehearsal('held'), SEED);
const map = toMap2D(city);
const steps = walkingRoute(city, city.entry, 'foundry/evidence-gate');
const tiers = planLOD(city, { x: 216, z: 56, visible: ['foundry', 'gearbox'] });
console.log(map.causes, steps.map(s => s.kind), tiers);
console.log(describeCity(city));
~~~

`layoutCity(input, { version: 1, value: 'forge' })` validates and copies input. It returns plain JSON in its own `generated-city-local` frame. The host can mount that frame separately. The package never reads, reserves, imports or rewrites hand-authored Switchyard coordinates. Do not merge generated station identifiers into the authored scene's namespace.

## Projection contract

Only pass an already approved projection. The caller owns permission, redaction, public ID assignment, source verification, revision identity, freshness and revocation. Syntactic validation cannot establish those facts. Use opaque public references. Keep raw workload fields, arbitrary strings, private identifiers and credentials outside this boundary. Never combine rehearsal and public records in one projection.

Pass a plain data object, or use `parseProjectionJSON(text)` for serialized input. The parser limits UTF-8 size before JSON parsing and validates the decoded object. Layout validates again. The boundary expects ordinary JSON data, with no custom prototypes, proxies or accessors. Failures throw `TypeError` with a field name and no input value. Empty arrays produce an empty plan with `entry: null`.

~~~json
{
  "version": 1,
  "origin": "rehearsal",
  "sourceId": "demo",
  "freshness": "current",
  "projects": [
    {
      "id": "foundry",
      "revision": "r47",
      "evidence": [
        { "id": "check-1", "stage": "test-track", "revision": "r47", "state": "failed", "freshness": "current", "causeId": null },
        { "id": "hold-1", "stage": "evidence-gate", "revision": "r47", "state": "held", "freshness": "current", "causeId": "check-1" }
      ]
    },
    { "id": "gearbox", "revision": null, "evidence": [] }
  ],
  "links": [
    { "from": "foundry", "to": "gearbox", "evidenceId": "dependency-1" }
  ]
}
~~~

| Field | v1 rule |
| --- | --- |
| ID, revision, seed value | 1–64 ASCII characters matching `^[a-z0-9][a-z0-9._-]{0,63}$`. A project target alone may be `null`. |
| Origin and freshness | `public` or `rehearsal` at the root. Freshness is `current`, `stale` or `unknown` at the root and on each observation. |
| Size | At most 256 projects, 1,024 links and five observations per project. Serialized JSON additionally has a 524,288-byte limit. |
| Projects | Distinct IDs. At most one observation per station. Empty evidence is explicit. |
| Evidence | Observation IDs and link evidence IDs share a unique namespace. Each refers to a supplied source record. |
| Cause | `null` or the explicit ID of an earlier station's observation in the same project and revision. There is no implicit causal relation between consecutive stations. |
| Links | `from` is the upstream prerequisite, `to` is the consumer. Both endpoints must exist. Repeated directed pairs are rejected. Self-loops and cycles are retained and marked. |
| Extra data | Missing, unlisted and malformed fields are rejected. No coordinates or custom labels are accepted. |

| Station | Accepted observations |
| --- | --- |
| `switchyard` | `queued`, `claimed` |
| `workshop` | `running`, `finished`, `failed` |
| `test-track` | `running`, `passed`, `failed` |
| `evidence-gate` | `held`, `open` |
| `release-beacon` | `held`, `published` |

An observation is displayed only when both freshness values are current and its revision matches the known target. Otherwise `state` becomes `unknown` with a `reason`. The source ID, observation reference and revision remain traceable. Missing observations have no reference. Causal arrows require two displayable observations. A withdrawn approval requires removing that input upstream. A lost source requires the caller to provide a stale or unknown projection, or an empty one. The module never fetches, caches or upgrades the last good state. Structural rails inherit the projection's freshness and remain historical context when stale.

## Layout and traversal

- `version` is `phantom-city-layout/1`. The seed carries its own version. Exact output order is part of the contract. Source keys, array order and locale do not affect JSON bytes.
- ASCII ordering canonicalizes project IDs and directed pairs. Iterative Kosaraju groups strongly connected components. A pass through the condensed graph assigns longest-path ranks. Members of a cycle share a rank and cycle key, the least ID in that component.
- Each weak component occupies contiguous slots on the walking route. Isolated projects share platforms of at most eight. This is spatial grouping only. The graph uses adjacency lists, with linear traversal, bounded sorting and no recursion.
- The city uses a compact serpentine grid. A cell measures 144 by 112 local units. Positive x runs east and positive z runs south. Versioned 32-bit FNV-1a on validated ASCII keys selects heading, equal-rank order and workshop setbacks. IDs break hash ties. No random source, floating-point trigonometry, timestamps or locale sorting participate.
- A station ID is `project/stage`. Each district has an intake path, workshop spur, octagonal test loop, inspection path, beacon walk and pedestrian bypass. Footbridges join consecutive districts. Gate state never restricts the player's ability to inspect a station.
- `geometryOrigin` is `generated`. `source` carries the projection's origin and reference. `walkways` are bidirectional generated polylines. `rails` correspond one-for-one to supplied directed links. Treat them as elevated guides from an upstream beacon to a downstream switchyard. Shared corridors and geometric crossings create no graph junctions. The host chooses elevation.
- `walkingRoute(city, from, to)` minimizes pedestrian hops with canonical tie-breaking. It returns ordered, correctly oriented polylines. Equal endpoints return an empty array. Unknown endpoints throw.
- `toMap2D(city)` maps x/z to x/y and retains every district, station, neighbor, rail, reference and visible cause. `describeCity(city)` emits the same information as linear text. Both views ignore render culling.
- Freshness, revision and observation changes leave positions and walks fixed. Project or dependency edits may repack the city. Keep selections by station ID, and key saved layouts by layout version, seed and projection identity.

## Distance and visibility

Build the layout when the projection changes. Use `planLOD(city, { x, z, visible })` as the camera moves. Supply a list of project IDs after visibility testing, `[]` for none, or omit it for all. Coordinates must be finite within ±1,000,000. The returned array includes every project ordered by squared center distance, then ID. Hidden districts consume no budget. The nearest eligible tier wins. Overflow falls through to cheaper tiers and then culls. Reasons distinguish `hidden`, `distance` and `budget`.

| Tier | Inclusive radius | District cap | Suggested host detail |
| --- | ---: | ---: | --- |
| `detail` | 180 | 6 | Stations, local paths, labels, recorded causes |
| `block` | 450 | 18 | Block outlines, selected links and station status markers |
| `silhouette` | 960 | 48 | District footprint and identifier |
| `culled` | — | Remaining | Omit visual geometry. Keep the complete map and walking graph. |

Use the cheaper endpoint tier for a rail. Omit geometry if either endpoint is culled. Combine shared corridors visually at distance while preserving each supplied link in the text view. These are planning hints. Rendering and scene integration remain with the host.

## Verify

- `node --test test/*.test.js` uses the Node standard library.
- `node test/browser.cjs` uses an existing Playwright and Chromium installation. Set `CHROME_BIN` for a custom executable. It serves source modules from memory and exercises the standalone HTML in an offline context.
- `node tools/profile.mjs` measures local CPU time for layout, the 2D view and visibility. Timings vary by machine. It does not measure a renderer.

See [verification notes](VERIFICATION.md) for the exact v1 fixture digest and tested boundaries.

## License and assets

MIT, under the [Phantom World license](LICENSE). The rehearsal snapshots, geometric plan, inline station symbols, example mark and CSS are original to this package. It uses system fonts and no downloaded assets. Playwright and Chromium are optional test tools and are not bundled.
