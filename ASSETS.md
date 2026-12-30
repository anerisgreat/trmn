# Asset Creation Guide

## Aesthetic

All scenes are **low-poly**, flat-shaded, cinematic. Think PS1-era geometry with intentional crudeness — boxes, wedges, cylinders with 6–12 sides max. No bevels, no subdivision. The camera is a narrow FOV (26°) at roughly eye level, so scenes feel slightly compressed and theatrical.

Lighting comes from the runtime (ambient + two directional lights), so **do not add lights to .blend files**. Materials in Blender are only used for the GLB export color; the runtime may override WALLS and FLOOR colors procedurally.

---

## File Structure

Each location ID maps directly to a `.blend` file path under `assets/scenes/`:

```
location ID          →  file path
─────────────────────────────────────────────────────
home                 →  assets/scenes/home.blend
home/bedroom         →  assets/scenes/home/bedroom.blend
home/kitchen         →  assets/scenes/home/kitchen.blend
home/living_room     →  assets/scenes/home/living_room.blend
home/bathroom        →  assets/scenes/home/bathroom.blend
home/dining_room     →  assets/scenes/home/dining_room.blend
home/yard            →  assets/scenes/home/yard.blend
home/desk            →  assets/scenes/home/desk.blend
home/children_room   →  assets/scenes/home/children_room.blend
office               →  assets/scenes/office.blend
office/conference    →  assets/scenes/office/conference.blend
cafeteria            →  assets/scenes/cafeteria.blend
job_site             →  assets/scenes/job_site.blend
store                →  assets/scenes/store.blend
studio               →  assets/scenes/studio.blend
school/classroom     →  assets/scenes/school/classroom.blend
school/playground    →  assets/scenes/school/playground.blend
school/cafeteria     →  assets/scenes/school/cafeteria.blend
school/nap_room      →  assets/scenes/school/nap_room.blend
university/hall      →  assets/scenes/university/hall.blend
university/library   →  assets/scenes/university/library.blend
university/lab       →  assets/scenes/university/lab.blend
university/cafeteria →  assets/scenes/university/cafeteria.blend
dorm/room            →  assets/scenes/dorm/room.blend
bar                  →  assets/scenes/bar.blend
park                 →  assets/scenes/park.blend
neighborhood         →  assets/scenes/neighborhood.blend
friend_home          →  assets/scenes/friend_home.blend
venue                →  assets/scenes/venue.blend
hospital             →  assets/scenes/hospital.blend
cemetery             →  assets/scenes/cemetery.blend
car                  →  assets/scenes/car.blend
transit              →  assets/scenes/transit.blend
street               →  assets/scenes/street.blend
```

---

## Mesh Naming Conventions

The runtime reads mesh names to apply procedural overrides. **Names are case-sensitive.**

### Conditional meshes — `IF_<NAME>`

Meshes whose visibility is toggled at runtime based on player state. Name them with the `IF_` prefix. If not in the visible set, the mesh is hidden; if it is, it's shown.

| Mesh name        | Visible when                         |
|------------------|--------------------------------------|
| `IF_CRIB`        | age < 3                              |
| `IF_CHILD_BED`   | age 3–12                             |
| `IF_ADULT_BED`   | age ≥ 13                             |
| `IF_TV_LARGE`    | wealthLevel > 70                     |
| `IF_TV_SMALL`    | wealthLevel ≤ 70                     |
| `IF_SOFA_NICE`   | wealthLevel > 50 (living room)       |
| `IF_SOFA_BASIC`  | wealthLevel ≤ 50 (living room)       |
| `IF_TOYS`        | numChildren > 0 (bedroom)            |
| `IF_CHILD_TOYS`  | numChildren > 0 (children_room)      |
| `IF_EXEC_DESK`   | jobTier ≥ 3 (office)                 |
| `IF_BASIC_DESK`  | jobTier < 3 (office)                 |
| `IF_DORM_BED`    | always (dorm/room)                   |
| `IF_STUDY_LAMP`  | always (dorm/room)                   |

Add new `IF_` names freely — just add the corresponding logic to `locations.js` → `resolveConditionalMeshes()`.

### Color swap targets

| Mesh name | Effect                                                    |
|-----------|-----------------------------------------------------------|
| `WALLS`   | Material color replaced with procedurally chosen wall color |
| `FLOOR`   | Material color replaced with procedurally chosen floor color |

These should be the main architectural surfaces. The runtime clones the material before modifying it, so the original Blender color is a fallback if the runtime doesn't recognize the name.

### Everything else

Any mesh without a special name is always visible and untouched. Name things descriptively (`TABLE`, `LAMP`, `WINDOW`, `DOOR`) — it helps when debugging in the browser console.

---

## Blender Setup

### Export settings

The build uses:
```
blender --background file.blend --python scripts/export-glb.py -- output.glb
```

The export script calls `bpy.ops.export_scene.gltf` with `export_apply=True` (applies modifiers). Keep this in mind:
- **Apply all modifiers before relying on shape** — or use real geometry
- **No armatures/animations** — purely static scenes
- **One scene per file** — the exporter uses the active scene

### Materials

Use **flat, diffuse colors** — the runtime uses `MeshLambertMaterial` with `flatShading: true`. Avoid:
- Principled BSDF with roughness/metalness (exports fine but looks wrong under Lambert lighting)
- Emission or transparency (not used in the runtime)
- Texture maps (no UV pipeline exists yet)

Use a basic **Diffuse BSDF** or the legacy **Diffuse** shader in Blender. One material per distinct color is fine.

### Scale and coordinate system

The character is ~2 units tall. A typical interior room should be about **5–8 units wide, 3 units tall**. The camera sits at roughly `(0.5, 1.6, 6.5)` looking toward `(0, 1.0, 0)` at FOV 26°, so place the scene so its "interesting area" falls in that view frustum.

The GLB exporter converts Blender's Y-up to glTF's Y-up correctly — no manual axis rotation needed if you model with Z-up in Blender (the default).

---

## Templates

Generate the starter `.blend` files once from the project root (requires `nix develop`):

```bash
blender --background --python scripts/make-templates.py
```

This writes two files:

**`assets/scenes/_template_scene.blend`** — interior room starting point:
- `WALLS` (back + side walls, joined), `FLOOR`
- Example `IF_*` meshes already named: `IF_ADULT_BED`, `IF_CHILD_BED`, `IF_CRIB`, `IF_TV_LARGE`, `IF_TV_SMALL`
- `_REF_character` wire box for scale reference (2 units tall — deleted on export)
- Camera (`_REF_Camera_Runtime`) positioned and aimed to match the runtime view exactly — use **View → Cameras → Active Camera** (`Numpad 0`) to preview as the player will see it

**`assets/scenes/_template_prop.blend`** — single object starting point:
- A 0.5-unit cube to reshape into your prop
- `_REF_ground` wire plane for scale context

### `_REF_*` guide objects

Any object whose name starts with `_` is a **guide only** — `scripts/export-glb.py` removes them before the GLB export. You can add as many as you like (`_REF_ruler`, `_REF_old_camera`, etc.) and they will never end up in the pack.

### Workflow for a new location

1. Duplicate `_template_scene.blend` and rename it to match the location ID path (e.g. `home/bedroom.blend`)
2. Delete `IF_*` meshes that don't apply to this location
3. Add your geometry — keep the `WALLS` and `FLOOR` objects so runtime colors work
4. `git add` the file, then `nix build` to see it in the debug panel

---

## Build & Test Workflow

1. Create `assets/scenes/some/location.blend`
2. `git add assets/scenes/` (Nix only builds git-tracked files)
3. `nix build` — Blender exports each .blend to GLB, pack-scenes.mjs bundles them
4. `nix run` — serves on `http://localhost:8080`
5. Open the **▸ scene debug** panel at the bottom of the page
6. Select the location from the dropdown, adjust sliders, click **load scene**

The debug panel shows wall/floor color swatches and which `IF_*` meshes will be toggled even without loading a scene — useful for checking the procedural props before the geometry exists.

If a scene isn't in the pack yet, the load button shows `[not in pack — add .blend file]`.

To force a strict build error on any missing location (useful before shipping):
```bash
STRICT_LOCATIONS=1 nix build
```

---

## Tips

- **Start with boxes.** Even placeholder box-rooms let you test the full pipeline. Refine geometry later.
- **Keep polygon count under ~500 triangles per scene.** Low-poly reads better under flat shading, and the pack stays small.
- **Test with `d-sync`.** The "sync from today" button in the debug panel pulls the actual simulated player's age, wealth, children, and job tier — so you see exactly what the current character would experience.
- **Home scenes regenerate on each move.** The wall/floor color changes every time the character moves city. This is seeded, so the same move count always gives the same colors — the geometry never changes.
- **outdoor locations** (park, street, neighborhood, yard) don't need WALLS or FLOOR — skip them or name them something neutral. The runtime won't error on missing swap targets.
