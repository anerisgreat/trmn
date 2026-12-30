"""
Blender Python script: export the active scene as GLB.
Usage: blender --background file.blend --python export-glb.py -- /path/to/out.glb

Objects whose names start with '_' are guide/reference objects and are deleted
before export (e.g. _REF_character scale reference in templates).
"""
import bpy, sys, os

out = sys.argv[sys.argv.index('--') + 1]
out_dir = os.path.dirname(out)
if out_dir:
    os.makedirs(out_dir, exist_ok=True)

# Remove guide objects (names starting with '_') before export
for obj in [o for o in bpy.data.objects if o.name.startswith('_')]:
    bpy.data.objects.remove(obj, do_unlink=True)

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    use_selection=False,
    export_apply=True,
)
