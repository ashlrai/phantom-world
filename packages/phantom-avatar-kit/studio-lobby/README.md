# Signal Crew character studio

An offline, two-player rehearsal for choosing an operator and a chief. This page has no connection to a live lobby. It keeps two independent drafts, confirmed looks and latest receipts in memory. Reloading starts over.

## Open

To build the standalone demo from the repository root with Node 22 or 24, run

```sh
node packages/phantom-avatar-kit/studio-lobby/build.mjs
```

Open **packages/phantom-avatar-kit/studio-lobby/dist/studio.html**. Use a current browser that allows local HTML with JavaScript. The generated dist directory is ignored by Git. The template is a build input. It contains the scripts, style, vector hangar and mesh constructors. No installation, server or asset downloads are needed. The content policy pins the inline sources and blocks connections.

## Try it

1. Choose Pilot, Kite and Iris. Try Wave, Walk, Inspect and Turn. Game model shows the game's operator and floating companion. Turn works in either view. The other actions return to the articulated Studio pair.
2. Switch to Player 2, change the color and open Local lobby. Both confirmed looks are still in place. Return to Player 1. The draft is still there.
3. Choose Review for lobby. Compare the two game models, names and hex values. Cancel keeps the draft. Confirm look commits only the active slot and opens its before/after receipt. Review undo requires another confirmation. A matching look needs no change. Discard edits has a separate prompt.
4. Export selects the active look, including an unfinished draft. Copy the exact text manually, switch slots and use Import, Lobby text and Preview changes. An unfinished draft replacement is called out before confirmation. To keep a look across reloads, retain the text outside this page.

Use Tab and Shift+Tab to move, Enter or Space to activate and Escape to close a dialog or stop motion. The dialog initially focuses a safe action. Tap the same controls on a touchscreen. Stop, editing, switching players, changing views, opening a dialog and hiding the tab all interrupt playback. Reduce motion follows the system preference on load and can be toggled locally. A reduced preview holds a single pose.

## What transfers

The exact format is compact, ordered JSON such as `{"suit":"Pilot","shell":"Kite","tint":"#c4a0ff"}`. A fixed lookup matches the complete string. Both slots use the same deterministic art for the same values. The [existing adapter](../picker/LOBBY-IMPORT.md) checks the proposed and current triples. The host invalidates reviews on edits or dismissal and consumes the active card once.

The public map at `2be8b31161a9352c9b2b1ca6bdc07cfd8a669279` allows Ranger, Pilot or Keeper with Kite, Moth or Orb and one of six tints. Sea glass, Amber, Iris, Sky, Rose and Sun make 54 combinations. No player identifier, authority, account, room information or custom field belongs in the text.

**Workshop codes** provide an optional suggestion from a human and chief AW1 pair. Silhouettes choose the outfit and shell. Human finish suggests one of Amber, Sea glass, Rose or Sun. Select Iris and Sky manually or use lobby text. There is no way to represent independent finishes, headpieces, glow, emblems, seeds or locks in the three fields. Only lobby text round-trips exactly.

## Art and limits

The [MIT license](../LICENSE) covers this code and the original inline SVG artwork. Studio reuses the kit's Workshop wardrobe, rig, pose sampling and viewer. The Game model and receipt use the public game's drawOperator geometry frozen at time zero under kit lighting. They omit scene effects. Receipt tiles use the software renderer. These views illustrate different levels of detail. Neither player slot changes the art associated with a triple.

| Measured over all 54 looks | Triangles per frame | Peak typed mesh and RGB bytes |
| --- | ---: | ---: |
| Studio pair | 5,380–6,484 | 188,826 |
| Game model | 2,264–2,904 | 270,072 |

Bytes count indices, positions, normals, joints, slots and vertex RGB, excluding runtime, cache and GPU memory. One wardrobe reconstructs two bases and caches up to eight assemblies. Five operator meshes are cached. Sampling does not rebuild geometry. The WebGL2 stage is capped at 1,120,000 pixels and the software stage at 480,000. Each receipt tile is 480 × 370. The WebGL pair uses two draws per frame. Playback samples at intervals of at least 31 ms between scheduled animation updates, with no continuing render loop at rest. Clips last 1.95–3.36 seconds. No hardware frame rate is guaranteed.

When WebGL2 is unavailable the preview uses the kit's software depth buffer. Canvas failure or WebGL context loss leaves labeled controls, comparison text, confirmation and exports usable. Context restoration resumes at rest.

## Check

The existing Signal Crew assets suite discovers both test files in the kit's test directory via `npm test`. Native tests build the browser pages in memory, verify the inline hashes and scan for transport and persistent storage APIs. They require neither generated files nor a browser. The optional browser check consumes the emitted demo and compares it with a fresh build before exercising the page. Closing the transfer dialog clears all three text fields.

From the repository root, run

```sh
cd packages/phantom-avatar-kit
node --test test/lobby-import.test.mjs test/studio-lobby.test.mjs
cd studio-lobby
node build.mjs
node check-browser.cjs
```

Browser checks use an already available Playwright installation and Chromium. Set CHROMIUM to an executable path if needed and optionally set SCREENSHOT_DIR to an output directory. The check loads the emitted HTML verbatim into an offline page with setContent. It exercises keyboard and touch, interruption, system motion preference, context loss and recovery, no canvas, both slots, discard, undo, malformed inputs and both import modes. It checks for unexpected requests and browser errors. Software mode compares every RGBA pixel before and after transfer in both views at the same viewport and checks all 54 frames per view are distinct. This comparison is within one browser run. Lighting and rasterization can differ between graphics paths and devices.
