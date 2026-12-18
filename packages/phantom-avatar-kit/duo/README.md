# Avatar Workshop

An offline fitting room and signal rehearsal for two fictional pairs. Built against Phantom World `c918389ecff4a11c9bd98292612189c828ee88dc`. The source and demo are covered by the [kit’s MIT license](../LICENSE).

Open the supplied **Avatar Workshop HTML** in a browser that allows local HTML, or build it from the kit directory with Node.js 22 or later.

```sh
node duo/build.mjs
```

Open **duo/workshop.html**. It stands alone. No installation, account, connection, local server or model download is needed. The generated HTML is excluded from Git.

## Try a look

| Pair | Human | Chief proxy | Pair mark |
| --- | --- | --- | --- |
| You | Cinder, round spectacles and a chignon | Spark, two vertical light bars and a signal flag | Orange diamond |
| Teammate | Tide, cropped hair and hexagonal spectacles | Buoy, bent lights and twin vanes | Mint double stripe |

1. Select a character by tapping the figure or its nameplate. With a keyboard, Tab to the cast and use the arrow keys. The filled label identifies the caller. The outlined companion, role labels and pair heading show who goes together.
2. Pick **Storm cape** on Cinder, lock **Silhouette**, then choose **Forge a look**. The remaining four parts change. From the original outfit this produces `AW1-H-015C-12222-42`. Use the curved-arrow button to restore that character’s starting look and unlock its parts.
3. Use **Select to copy** and the device’s Copy command. Choose Tide and load the code. Tide keeps the same face, paired chief and place on stage. Human and chief codes are separate. The workshop never reads the clipboard.
4. Tap **Demo signals** on narrow screens. Select **Handoff** to see the two chiefs pass a blank field book. Select the other pair and repeat to change direction. **Clear** or Escape returns everyone to rest. Escape is reserved for text fields and native select menus while those controls have focus.

**Reduce motion** initially follows the device preference. It displays the final pose and text immediately. Turning motion back on does not replay the last event. **Roster view** gives each character a text description, partner and current action. The same controls work by keyboard or touch. If WebGL 2 is unavailable the kit uses software 3D. A missing drawing context or a lost WebGL context switches to the text roster. With scripts disabled a static roster remains.

## Wardrobe and codes

| Part | Human choices | Chief choices |
| --- | --- | --- |
| Silhouette | Workshop, Storm cape, Expedition | Bell, Wings, Heavy lift |
| Headpiece | Pencil, Hard hat, Earmuffs | Semaphore, Twin vanes, Sun visor |
| Finish | Foundry, Lagoon, Mulberry, Saffron | Same four coordinated shell finishes |
| Light trim | Sea glass, Amber, Orchid, Ice | Same four luminous colors |
| Emblem | Diamond, Twin bars, Compass | Same three chest plates |

Each role has 432 outfits. Pair marks on the stage and identity panel stay fixed even when the wearable emblem changes. The five lock buttons affect only their current character. A lock protects its slot during **Forge a look** and **Use seed**. Direct manual edits and loading an exact outfit can replace locked choices. Unlock at least one part to forge.

**Use seed** applies a 16-bit decimal seed to the unlocked slots. **Forge a look** advances from the displayed seed, wrapping after 65535 and skipping results that repeat any unlocked slot. A role, starting recipe and lock mask always give the same next look. The integer mixer is local to [recipe.mjs](recipe.mjs). The displayed seed records the last generation input. Use the full code to preserve manual choices or locked parts.

The v1 record contains exactly `{v:1, role:'human'|'chief', seed:0..65535, parts:[shape,headwear,finish,glow,gear]}`. The parts are five zero-based indices in the order above. The exact share string is 19 ASCII characters. For example, `AW1-H-0159-00000-03` is Cinder’s initial look. `H` or `C` selects a role, four uppercase hexadecimal digits encode the seed and the next five decimal digits encode the parts. The final two decimal digits are a mod-97 typo check. They have no security meaning.

Only the closed v1 vocabulary is accepted. There are no names, links, account fields, permissions, external assets, executable instructions or custom colors in a code. A malformed, wrong-role or unsupported code leaves the outfit intact. Changes stay in memory until the page closes or reloads. Sharing is manual.

## Local cue interface

[crew.mjs](crew.mjs) validates a small plain-data event. The buttons inject these same events into the workshop. Selecting a caller or changing an outfit never starts a gesture. Time only samples the last accepted event.

| Accepted detail | Performance | End state |
| --- | --- | --- |
| `{kind:'acknowledge',from:'cinder'}` | Caller and companion nod and wave in sequence, 1.45 s | One raised hand each |
| `{kind:'hold',from:'spark'}` | Caller and companion raise both palms, 0.90 s | Palms up |
| `{kind:'handoff',from:'tide',to:'spark'}` | Buoy passes a blank book to Spark while the humans follow it, 2.20 s | Book in Spark’s hand |
| `{kind:'clear'}` | Immediate | At rest |

Every caller may be `cinder`, `spark`, `buoy` or `tide`. Handoff requires the opposite chief explicitly, `buoy` from Cinder or Spark and `spark` from Tide or Buoy. Other fields or destinations are rejected. An invalid event leaves the current performance intact. A new valid event replaces it.

```js
const workshop = document.getElementById('crew-demo')
workshop.dispatchEvent(new CustomEvent('signal-crew:demo', {
  detail: {kind: 'handoff', from: 'spark', to: 'buoy'}
}))
```

These are fictional gestures. A wave conveys no approval, a hold pauses no work and the book carries no data. A callsign, code, color, pair mark or gesture has no role in authentication or authority.

## Later renderer adapter

Follow the public [renderer contract](https://github.com/ashlrai/phantom-world/blob/c918389ecff4a11c9bd98292612189c828ee88dc/docs/architecture.md) and its `visualState` projection. Keep the existing `createScene(canvas)` interface, including `draw(frame)`, `project(x,y,z)`, `ground(screenX,screenY)` and `kind`. Screen positions use CSS pixels. Coordinates are right-handed with +Y up, +Z toward the viewer and the floor at Y = 0.

A future host could map allowed cosmetic fields in version 1 `participants[]` onto local defaults. Resolve placement and heading from `actors[]` and use the host clock and reduced-motion setting. Let the HUD own interaction. Keep roster and authority decisions with the host. The demo’s two-row layout and its camera-space book path are for this stage only.

Version 1 has no workshop cue channel. Do not infer a performance from room presence, observer data, station activity, evidence, pairing, support flags or work state. A future performance needs a separate explicit cosmetic input. This demo imports no game code and sends no command or message to the renderer, app or server.

## Construction and provenance

[patterns.mjs](patterns.mjs) calls the kit’s existing designer, chief and limb drawing functions once per role. It separates replaceable parts while each original primitive is being drawn. It reduces segments on small fittings and omits selected rear details in this front-facing preview. The base GLBs are unchanged. The human and chief keep all 19 joints, including the field book. Spectacles, hair and light shapes distinguish characters even when they share a palette.

[wardrobe.mjs](wardrobe.mjs) combines original procedural shells, lofts, drums and blocks around those pivots. [motion.mjs](motion.mjs) samples the poses and transfers the sender’s existing book between the two moving hands. The local [kit viewer](../studio/view.mjs) supplies the unchanged WebGL shaders and software rasterizer. The skyline, stage, icons and controls were drawn locally with SVG and CSS. All artwork is original to this MIT kit. Only system fonts are used. No remote generation, imported artwork, textures, motion capture or model dependencies are included.

See [verification and budgets](VERIFICATION.md) for the tests and measured limits.
