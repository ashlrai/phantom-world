# Signal crew

**Release 1.1** fixes GLB reproducibility across Node math implementations. See the [portability report](PORTABILITY.md) for the diagnosis and verification matrix.

Two original, textureless 3D characters for Phantom World. The human designer wears round spectacles, carries a pattern case and keeps a pencil behind one ear. The agent chief has a broad porcelain head, mint lights, brass rank chevrons and an offset signal flag. A blank field book moves from the back to both hands during inspection.

## Avatar Workshop

Run `node duo/build.mjs` and open **duo/workshop.html** to try four characters, lock individual outfit parts, forge a look from a seed and rehearse a field book handoff. The [workshop guide](duo/README.md) covers keyboard controls, local events, outfit codes and measured budgets. This separate demo uses the kit’s procedural patterns and preview drawing functions. The original turntable and both GLBs keep their exact bytes.

## Character studio

Run `node studio-lobby/build.mjs` and open **studio-lobby/dist/studio.html**. Try two local drafts, compare game models and confirm or undo each look. The [studio guide](studio-lobby/README.md) covers exact transfer of all 54 lobby combinations, Workshop suggestions and the optional browser checks. The studio stays separate from the live lobby.

## Try the portable preview

Run `node tools/build-preview.mjs`, then open **preview.html** in a browser that permits local HTML. The generated preview is not tracked in the source repository. All scripts, geometry and controls are embedded. No installation, account or network is required.

1. Select the pair, designer or chief. Try Foundry, Quay and Berry.
2. Choose **Point** to see the synthetic markers. Choose **Hidden** or **Stale** to remove the markers and return to idle. **Visible** restores the selected gesture.
3. Choose **Inspect** to open the field book, or **Follow** to see the in-place walk.
4. Drag to turn. With the canvas focused, arrow keys rotate and tilt, and Home centers the view. **Reduce motion** freezes each gesture in a readable pose. The initial setting follows the device preference.

The turntable uses WebGL 2 and has a software depth-buffer fallback. The two renderers have different lighting. Neither is part of the runtime module. In a managed browser that blocks local files, the optional browser check exercises the same HTML from memory.

## Use just the assets

Keep the two **models/** files for a conventional glTF 2.0 pipeline. Each embeds one mesh, one vertex-color material, one 19-joint skeleton and four named in-place clips. The supplied models use Foundry. The GLB clips are fixed illustrative performances with a right-of-center target. They do not evaluate visibility or freshness themselves.

For dynamic targeting, use **rig.mjs** plus **bind.mjs** with the named nodes of one imported model. A local lookup must return objects with position, quaternion and scale setters. Use one animation driver per rig. Keep the imported skeleton and mesh under the same host transform.

```js
import { bindAvatar } from './bind.mjs';

// The host passes the root of one loaded chief GLB.
export function attachChief(root) {
  const pose = bindAvatar('chief', name => root.getObjectByName(name));
  return (presentationCue, seconds, reducedMotion, metresTravelled) =>
    pose(presentationCue, seconds, { reducedMotion, distance: metresTravelled });
}
```

The return value is the resolved action for accessible text or replay. The host owns the simulation clock, root travel, visibility, freshness and draw scheduling.

## Generate the geometry directly

Copy **avatars.mjs**, **geometry.mjs**, **rig.mjs**, **skin.mjs** and **LICENSE** together. These ES modules have no engine, DOM or runtime package dependencies. Keep **bind.mjs** only if using its optional node adapter.

```js
import { createAvatar, samplePose, skinMatrices, vertexColors } from './avatars.mjs';

const model = createAvatar({
  role: 'human', preset: 'quay',
  colors: { coat: '#d65837', brass: '#e9ac55' }
});
const { mesh, rig } = model;
const rgb = vertexColors(model);
const matrices = new Float32Array(16 * rig.joints.length);

// A local example, deliberately independent of any fleet or provider.
const cue = {
  action: 'point',
  target: { known: true, visible: true, current: true, bearing: 0.8, elevation: 0.1 }
};

const sample = samplePose(rig, cue, 0.4, { reducedMotion: true });
skinMatrices(rig, sample, matrices);
```

- Units are metres with +Y up and +Z forward. The origin is at ground level between the feet. Positive bearing turns toward +X, the character's left. Positive elevation points up. Both angles are local radians.
- **mesh.positions** and **mesh.normals** are packed Float32 XYZ triples in the bind pose. **mesh.indices** holds Uint16 triangle indices with counterclockwise winding. **mesh.joints** and **mesh.slots** hold one Uint8 joint and color-slot index per vertex. All three vertices of a face share a joint and slot.
- **vertexColors(model)** returns packed sRGB bytes. Convert to linear color for a linear-light workflow. **mesh.keys** maps slot indices to **model.palette**. **selectPalette(preset, colors)** can change finishes while keeping the same geometry. Pass six-digit hex values and names from **slots**. **roles**, **presets**, **actions** and **periods** expose the supported choices.
- Each pose is parent-local. Translation, XYZW quaternion and scale are stored as **t**, **q** and **s**. **skinMatrices** writes column-major model-space matrices with the inverse bind transforms already applied. Multiply positions by the matrix of their joint. Transform normals with its inverse transpose to account for eyelid scaling.
- **rig.joints** lists parents before children. **hips** parents the legs and **spine**. Each leg has a thigh, knee and foot. Each arm has an arm, elbow, hand and index. **head** carries **eyes**. **folio** is a child of **spine**.

## Cues and motion

Call **resolveAction(cue)** or use **samplePose(rig, cue, seconds, options)**. Only the explicit presentation cue controls a gesture. Never pass work records or infer a gesture from a worker, provider, check result, claim, message or queue.

| Cue | Visible result |
| --- | --- |
| idle or unsupported | Resting posture, small head movement and blinking |
| follow | In-place gait with alternating arms, knees and grounded feet |
| point | The hand nearest the bearing extends its index, with the torso and head turning toward the target |
| inspect | The crew member leans forward and holds a blank field book |

For all three directed gestures, **target.known**, **target.visible** and **target.current** must each be exactly true. **bearing** must be finite and between −π/2 and π/2. Optional **elevation** has the same validity range and defaults to zero. The arm aims within ±0.65 radians of horizontal. An unsupported, absent, unknown, hidden, stale or out-of-view target returns immediately to neutral idle. Supply only a cue for an actor the host has chosen to display. No state is persisted or sent.

Pass **reducedMotion: true** to remove all automatic movement, including blinking, while preserving the selected pose. Redraw only when the cue or view changes. Full motion is a deterministic function of host time. For level-ground follow, **distance** in accumulated local metres takes precedence over time. A full cycle covers **stride(rig)**, 0.5406 m for the designer and 0.3366 m for the chief. Translate the character root externally at the same rate. The kit leaves navigation, collisions, turns and terrain adaptation to the host.

## Measured budgets

| Asset | Vertices | Triangles | Triangle cap | Joints | Mesh arrays | Optional GLB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Designer | 2,666 | 3,344 | 3,600 | 19 | 89,380 B | 162,720 B |
| Chief | 2,632 | 3,024 | 3,300 | 19 | 86,576 B | 159,448 B |
| Pair | 5,298 | 6,368 | 6,900 | 38 | 175,956 B | 322,168 B |

Two geometry assets serve all three finishes. There are zero texture files. Each visible model takes one indexed draw in the WebGL preview. The five runtime modules total 23,437 bytes, or 8,936 bytes concatenated and gzipped at level 9. The standalone preview is 52,193 bytes. Limits are 2,800 vertices per avatar, 26 KiB of runtime source, 10 KiB gzipped, 56 KiB for the preview and 165 KiB per optional GLB.

Array sizes sum the typed mesh buffers only. They exclude JS objects, the generated RGB buffer, animation matrices, driver allocation and framebuffers. These are asset budgets. Actual frame times depend on the host.

## Rebuild and verify

Run in this directory with Node.js 22 or newer. There is no package install step.

```sh
node --test test/kit.test.mjs test/files.test.mjs
node tools/check-portability.mjs
node tools/budget.mjs
```

To regenerate the preview, Foundry files and budget report from source, use the following commands. The exporter accepts **quay** or **berry** for separate optional variants.

```sh
node tools/build-preview.mjs
node tools/export-glb.mjs foundry
node tools/budget.mjs > budget.json
```

See [verification](VERIFICATION.md) for optional browser and Blender checks, and [provenance](PROVENANCE.md) for the asset record. The code, geometry, animations, preview and exported models are covered by the included [MIT license](LICENSE).
