# Origin and licensing

**Project** — Phantom World, Signal crew avatar kit

**License** — MIT, Copyright (c) 2026 AshlrAI. Include the notice in [LICENSE](LICENSE) when redistributing the source, models, preview or substantial portions. The standalone preview embeds the full notice.

**Reference** — Public [Phantom World README](https://github.com/ashlrai/phantom-world/blob/322fa816e8f3fbfba4d79fafc81d9b17c6b7c336/README.md) and [project license](https://github.com/ashlrai/phantom-world/blob/322fa816e8f3fbfba4d79fafc81d9b17c6b7c336/LICENSE) at main revision 322fa816e8f3fbfba4d79fafc81d9b17c6b7c336. The public project license was retained verbatim. This revision contained the README and license only.

| Deliverable | Origin |
| --- | --- |
| Designer and chief | Original procedural geometry authored in this task with Codex. Superellipse sections, extruded solids and hollow eyewires are defined locally in geometry.mjs and avatars.mjs. |
| Colors and props | Hand-specified sRGB slots, clothing, flag, device housing, brass fittings, pattern case, spectacles and field books. No textures or external meshes. |
| Rig and gestures | Original joint hierarchy, analytic leg motion, hand poses and deterministic timing in rig.mjs and skin.mjs. No motion capture, outsourced animation or generated service data. |
| GLB files | Local exports from the same source using tools/glb.mjs. Each model embeds all its geometry, color attributes, skin and sampled clips. |
| Preview | Original local shaders, CPU rasterizer, CSS, inline vector icons and synthetic controls. System fonts are selected at runtime. No fonts or browser binaries ship with the kit. |

The designs use fictional characters. No personal likeness, proprietary character, imported game asset, online avatar generator, private work record, provider feed, external library code or third-party art is included. Node.js, Chromium, Playwright, QEMU and Blender were used locally for generation or verification. The tools themselves are outside the distribution.

Generated GLB files should travel with the supplied license. The MIT notice applies to the package independently of which renderer or game imports it.
