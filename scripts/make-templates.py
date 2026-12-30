"""
Generate starter .blend template files for trmn location scene authoring.

Run from the project root (requires Blender in PATH via `nix develop`):
  blender --background --python scripts/make-templates.py

Outputs:
  assets/scenes/_template_scene.blend   interior room starting point
  assets/scenes/_template_prop.blend    single prop/object starting point

NAMING CONVENTIONS (see ASSETS.md for full reference):
  IF_<NAME>   — conditional mesh, toggled visible/hidden at runtime
  WALLS       — material color swapped by generateLocationProps()
  FLOOR       — material color swapped by generateLocationProps()
  _REF_*      — guide objects, deleted by export-glb.py, never in GLB
"""

import bpy, mathutils, os, math

# ── Helpers ───────────────────────────────────────────────────────────────────

def reset_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for block in (*bpy.data.meshes, *bpy.data.materials, *bpy.data.cameras, *bpy.data.lights):
        bpy.data.batch_remove(ids=[block])


def mat(name, r, g, b, a=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = False
    m.diffuse_color = (r, g, b, a)
    return m


def add_box(name, sx, sy, sz, loc, material=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = o.data.name = name
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    if material:
        if not o.data.materials:
            o.data.materials.append(material)
        else:
            o.data.materials[0] = material
    return o


def runtime_camera():
    """
    Camera matching the trmn Three.js runtime view, converted to Blender Z-up coords.

    Three.js (Y-up):  pos (0.5, 1.6, 6.5), look-at (0, 1.0, 0), vFOV 26°
    Blender (Z-up):   pos (0.5, -6.5, 1.6), look-at (0, 0, 1.0)

    Conversion: THREE (x,y,z) → Blender (x, -z, y)
    """
    cam_data = bpy.data.cameras.new('Camera')
    cam_data.lens = 52          # ~26° vertical FOV on 24mm sensor height
    cam_data.sensor_fit = 'VERTICAL'
    cam_data.sensor_height = 24

    cam_obj = bpy.data.objects.new('_REF_Camera_Runtime', cam_data)
    bpy.context.collection.objects.link(cam_obj)

    cam_obj.location = (0.5, -6.5, 1.6)

    # Aim at Blender (0, 0, 1.0)
    look_at = mathutils.Vector((0.0, 0.0, 1.0))
    direction = look_at - mathutils.Vector(cam_obj.location)
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

    bpy.context.scene.camera = cam_obj

    # 2.39:1 render resolution so Viewport Camera preview matches runtime
    bpy.context.scene.render.resolution_x = 1434
    bpy.context.scene.render.resolution_y = 600

    return cam_obj


# ── Scene template ─────────────────────────────────────────────────────────────
#
# A generic interior room: WALLS + FLOOR + example IF_* conditional meshes.
# The _REF_character box is a scale guide (deleted on export).
#
# Coordinate system (Blender Z-up, matching GLTF export):
#   Z = up,  Y = depth (negative = toward camera),  X = right
#   Character: feet at Z=0, top of head at Z≈2
#   Room: 8 units wide (X), 8 units deep (Y), 3 units tall (Z)

reset_scene()

m_wall  = mat('WALLS_mat',  0.75, 0.70, 0.62)
m_floor = mat('FLOOR_mat',  0.45, 0.32, 0.18)
m_ref   = mat('_ref_char',  0.25, 0.40, 0.55, 0.5)

# Coordinate layout (Blender Z-up):
#   Camera is at Y=-6.5, looking toward +Y.
#   Back wall (far from camera) is at Y=+4.
#   Front of room (open, toward camera) is at Y=-3.
#   Floor is Z=0, ceiling would be Z=3.

# FLOOR
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0.5, 0))
floor_obj = bpy.context.active_object
floor_obj.name = floor_obj.data.name = 'FLOOR'
floor_obj.data.materials.append(m_floor)

# WALLS — three planes joined into one mesh so runtime targets a single object
# Back wall (far from camera, at Y=+4)
add_box('__wall_back',  8.0, 0.1, 3.0, ( 0.0,  4.0, 1.5), m_wall)
back = bpy.context.active_object
# Left wall
add_box('__wall_left',  0.1, 7.0, 3.0, (-4.0,  0.5, 1.5), m_wall)
left = bpy.context.active_object
# Right wall
add_box('__wall_right', 0.1, 7.0, 3.0, ( 4.0,  0.5, 1.5), m_wall)
right = bpy.context.active_object

# Join → rename to WALLS
bpy.ops.object.select_all(action='DESELECT')
for o in [back, left, right]:
    o.select_set(True)
bpy.context.view_layer.objects.active = back
bpy.ops.object.join()
walls_obj = bpy.context.active_object
walls_obj.name = walls_obj.data.name = 'WALLS'

# ── Example conditional meshes (IF_*) ─────────────────────────────────────────
# These are hidden in the viewport by default so the base room is clean.
# The runtime shows/hides them based on player state.
# Add/rename these to suit the specific location you are building.

# IF_ADULT_BED — visible when age >= 13 (default: shown)
# Placed against the left side of the back wall
bed = add_box('IF_ADULT_BED', 1.6, 2.2, 0.5, (-1.8, 2.5, 0.25),
              mat('bed_mat', 0.35, 0.30, 0.50))

# IF_CHILD_BED — visible when age 3-12
child_bed = add_box('IF_CHILD_BED', 1.2, 1.8, 0.4, (-1.8, 2.5, 0.20),
                    mat('child_bed_mat', 0.55, 0.75, 0.55))
child_bed.hide_set(True)

# IF_CRIB — visible when age < 3
crib = add_box('IF_CRIB', 0.8, 1.4, 0.7, (-1.8, 2.5, 0.35),
               mat('crib_mat', 0.88, 0.82, 0.70))
crib.hide_set(True)

# IF_TV_LARGE — visible when wealthLevel > 70, mounted on back wall
tv_large = add_box('IF_TV_LARGE', 1.4, 0.08, 0.85, (1.5, 3.9, 1.20),
                   mat('tv_mat', 0.08, 0.08, 0.10))
tv_large.hide_set(True)

# IF_TV_SMALL — visible when wealthLevel <= 70
tv_small = add_box('IF_TV_SMALL', 0.8, 0.08, 0.55, (1.5, 3.9, 1.05),
                   mat('tv_small_mat', 0.08, 0.08, 0.10))

# ── Scale reference ────────────────────────────────────────────────────────────
# _REF_* objects are DELETED on export (export-glb.py skips them).
# Use as visual guides while authoring.

# Rough character silhouette: ~0.5 wide, ~0.3 deep, 2 units tall
# Placed at the front-centre of the room, where the character typically stands
char = add_box('_REF_character', 0.5, 0.3, 2.0, (0.0, 0.0, 1.0), m_ref)
char.display_type = 'WIRE'

# Runtime camera (also a _REF_ — deleted on export)
runtime_camera()

# ── Save ──────────────────────────────────────────────────────────────────────
os.makedirs('assets/scenes', exist_ok=True)
scene_path = os.path.abspath('assets/scenes/_template_scene.blend')
bpy.ops.wm.save_as_mainfile(filepath=scene_path)
print(f'Saved: {scene_path}')


# ── Prop template ──────────────────────────────────────────────────────────────
#
# Starting point for a standalone prop (furniture, decoration, held object).
# Scale reference: 1 Blender unit ≈ 1 metre in the scene.
# The book (scripts/gen-book.mjs) is 0.14 × 0.18 × 0.03 units for reference.

reset_scene()

# Unit scale cube — replace/reshape into your prop
bpy.ops.mesh.primitive_cube_add(size=0.5, location=(0, 0, 0.25))
prop_cube = bpy.context.active_object
prop_cube.name = prop_cube.data.name = 'prop_mesh'
prop_cube.data.materials.append(mat('prop_mat', 0.6, 0.5, 0.4))

# Ground reference plane (_REF_ — deleted on export)
bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0, 0))
ground = bpy.context.active_object
ground.name = '_REF_ground'
ground.data.name = '_REF_ground'
ground.display_type = 'WIRE'

prop_path = os.path.abspath('assets/scenes/_template_prop.blend')
bpy.ops.wm.save_as_mainfile(filepath=prop_path)
print(f'Saved: {prop_path}')
