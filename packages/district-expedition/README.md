# Harbor Lights

An offline expedition in Phantom World. All ten public projects sit in the Phantom district, with Phantom as the engine at home. Light a lantern by matching the project to its job. Bring all ten lights home to finish. Reload to play again.

Open `index.html` in a browser that supports local scripts. Keep its four JavaScript files and `harbor.css` together. The standalone edition embeds everything. No account, build, installation, storage, or server is needed to play.

## Controls

- Walk one bridge with the arrow keys, W A S D, or the four walk buttons. The courier travels on the bridge unless reduced motion is requested.
- Select an island or use **Project list** (M) for instant travel. Small maps use numbers matching that list. The map buttons and list follow the same order, with location and lantern state in text.
- Choose either job with 1 or 2, touch, or Tab and Enter. A wrong guess costs nothing. Correct answers light the island and suggest the nearest unlit project.
- Open **Project receipt** (R) for a snapshot and direct public links. **How to play** (?) can disable single-character shortcuts. Escape closes a panel.

## What the map represents

`district.js` is the complete fixed input. Names and project descriptions refer to public projects in the [ecosystem](https://phm.dev/ecosystem). Each project pins a public README revision by Git commit (`head`) and file object (`blob`). The snapshot link uses the commit. The repository link opens the current public repository separately. Links require an explicit visit and internet access. No external assets, provider calls, or repository writes occur during play.

Only the Engine House receipt shows a historical replay. It summarizes one check and merge from [Phantom PR 14518 in the public tape](https://github.com/ashlrai/phantom-world/blob/2be8b31161a9352c9b2b1ca6bdc07cfd8a669279/fixtures/phantom-14518.json). The test pins the serialized fixture digest. No current check or project status is inferred. The islands, bridges, lanterns, and job choices are fictional. A bridge indicates a walkable route. It makes no dependency claim. Progress is local to the open page.

`engine.js` implements a deterministic route graph and match state. `art.js` draws original procedural miniatures and a cached harbor on Canvas. `play.js` connects the map, project list, and receipt controls. MIT, see `LICENSE`.

## Build and verify

From this directory with Node 22 or newer, run the following in a UTF-8 shell.

```sh
node --test harbor.test.cjs
node build.mjs > Harbor-Lights.html
```

The builder reads a fixed file list and writes one HTML file to stdout. It normalizes line endings and uses exact SHA-256 script and style hashes. The tests use only Node built-ins.

For an optional browser check, use an environment with Playwright and Chromium already available. Set `CHROMIUM_PATH` if Chromium is elsewhere. Run `node browser.cjs` or `node browser.cjs --proof` to also write four PNGs in the working directory. The test intercepts a loopback origin in memory with networking disabled. It opens the actual source entry and standalone bytes, exercises keyboard and touch tours, and checks the receipts without following external links. It does not test local-file policy, screen reader software, or physical devices.
