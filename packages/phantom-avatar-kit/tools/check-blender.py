# SPDX-License-Identifier: MIT
"""Optional Blender 4.3 import and deformation check for the shipped models."""
from pathlib import Path
import bpy

root = Path(__file__).resolve().parent.parent
for role, vertices, triangles in [('human', 2666, 3344), ('chief', 2632, 3024)]:
    file = root / 'models' / (role + '-foundry.glb')
    before = set(bpy.data.objects)
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(file))
    new = set(bpy.data.objects) - before
    arm, = [o for o in new if o.type == 'ARMATURE']
    # Blender may also create a shape for the bones. Count only the skinned mesh.
    mesh, = [o for o in new if o.type == 'MESH' and o.find_armature() == arm]
    assert len(arm.data.bones) == 19
    assert len(mesh.data.vertices) == vertices
    assert len(mesh.data.polygons) == triangles
    assert len(mesh.data.materials) == 1
    clips = {t.name: t.strips[0].action for t in arm.animation_data.nla_tracks}
    assert set(clips) == {'idle', 'follow', 'point', 'inspect'}
    bounds = {}
    for name, clip in clips.items():
        arm.animation_data.action = clip
        frames = []
        for fraction in [0, .25, .5, .75]:
            f = fraction * clip.frame_range[1]
            bpy.context.scene.frame_set(int(f), subframe=f-int(f))
            o = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
            v = [o.matrix_world @ p.co for p in o.data.vertices]
            assert abs(min(p.z for p in v)) < 1e-5, (role, name, 'ground contact')
            frames.append(tuple(round(max(p[i] for p in v), 5) for i in range(3)))
            if name == 'point':
                assert max(p.x for p in v) > .65
            if name == 'inspect':
                assert -min(p.y for p in v) > .44
        assert len(set(frames)) > 1, (role, name, 'static clip')
        bounds[name] = frames[0]
    assert len(set(bounds.values())) == 4
    print(f'{role} passed. {triangles} triangles, 19 bones, one skinned mesh, '
          'one material, 4 named clips, 16 deformed samples.')
