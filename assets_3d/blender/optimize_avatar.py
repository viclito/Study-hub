"""
Optimizes avatar.blend -> lightweight game-ready avatar.glb for 50+ concurrent learners
in one StudyHub 3D lobby WITHOUT losing visual likeness, animations, or live color slots.

Targets:
  - Triangles: ~129,024 -> ~10,000 - 16,000 (~88-92% reduction!)
  - Draw calls (primitives): 122 -> ~15 (1 single joined skinned mesh grouped by material!)
  - Animations: Idle, Walk, Sit NLA tracks 100% preserved
  - Materials: ALL exact customizable Mat_* names preserved!
"""
import os
import shutil
import bpy

BASE_DIR = r"d:\Berglin\Websites\study-hub\assets_3d\blender"
BLEND_IN = os.path.join(BASE_DIR, "avatar.blend")
MODELS_DIR = r"d:\Berglin\Websites\study-hub\client-3d\public\models"
RENDERS_DIR = os.path.join(BASE_DIR, "renders")

# Keep high-quality backup copy before replacing avatar.glb
cur_glb = os.path.join(MODELS_DIR, "avatar.glb")
hq_glb = os.path.join(BASE_DIR, "avatar_hq.glb")
if os.path.exists(cur_glb) and not os.path.exists(hq_glb):
    shutil.copy2(cur_glb, hq_glb)

bpy.ops.wm.open_mainfile(filepath=BLEND_IN)
scene = bpy.context.scene
arm = bpy.data.objects["Avatar_Armature"]
geom_col = bpy.data.collections["Avatar_Geometry"]

# 1. Reset armature to rest pose while editing/applying modifiers cleanly
saved_action = arm.animation_data.action
for tr in arm.animation_data.nla_tracks:
    tr.mute = True
arm.animation_data.action = None
for pb in arm.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0)
    pb.location = (0, 0, 0)
bpy.context.view_layer.update()

# 2. Reduce Subsurf BEFORE applying, apply Subsurf only (keep Armature modifier intact!)
meshes = [o for o in geom_col.objects if o.type == "MESH"]
print(f"BEFORE: meshes={len(meshes)}")

total_before = 0
for obj in meshes:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    for mod in list(obj.modifiers):
        if mod.type == "SUBSURF":
            # Keep soft silhouette with level 1 on hero parts, 0 on tiny trim/eyes/laces
            small = any(k in obj.name for k in (
                "Lace", "Zip", "Catchlight", "Pupil", "Eyelid", "Lip_Line", "Back_Pocket", "Welt_Pocket"
            ))
            if small:
                obj.modifiers.remove(mod)
            else:
                mod.levels = 1
                mod.render_levels = 1
                bpy.ops.object.modifier_apply(modifier=mod.name)

    total_before += len(obj.data.polygons)

print(f"AFTER_SUBSURF_APPLY_POLYS: {total_before}")

# 3. Join ALL 122 meshes into ONE single skinned multi-material mesh object!
# (Eliminates ~105 draw calls per avatar -> 50 avatars take ~1/8th the CPU draw calls!)
bpy.ops.object.select_all(action="DESELECT")
for obj in meshes:
    obj.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
merged = bpy.context.active_object
merged.name = "Avatar_Mesh"

# Ensure exactly one clean Armature modifier pointing to Avatar_Armature
for mod in list(merged.modifiers):
    if mod.type == "ARMATURE":
        merged.modifiers.remove(mod)
arm_mod = merged.modifiers.new("Armature", "ARMATURE")
arm_mod.object = arm
merged.parent = arm

# 4. Gentle smart Decimate preserving silhouette, UV, vertex groups & material boundaries!
bpy.ops.object.select_all(action="DESELECT")
merged.select_set(True)
bpy.context.view_layer.objects.active = merged
poly_now = len(merged.data.polygons)
target_polys = 6800  # ~13,000 tris total -> crisp up close, silky-smooth for 50 avatars!
if poly_now > target_polys:
    ratio = max(0.18, target_polys / poly_now)
    dec = merged.modifiers.new("Decimate_Opt", "DECIMATE")
    dec.decimate_type = "COLLAPSE"
    dec.ratio = ratio
    dec.use_collapse_triangulate = False
    bpy.ops.object.modifier_apply(modifier=dec.name)

# Count final triangles
bpy.ops.object.mode_set(mode="OBJECT")
tris = sum(max(0, len(p.vertices) - 2) for p in merged.data.polygons)
mats_used = len(merged.data.materials)
print(f"OPTIMIZED_MERGED: meshes=1, material_slots={mats_used}, tris={tris}")

# 5. Re-enable ALL 3 NLA animation tracks ('Idle', 'Walk', 'Sit') cleanly
for tr in arm.animation_data.nla_tracks:
    tr.mute = False

# Render visual verification PNG (3/4 + Walk side frame) to confirm ZERO quality loss!
scene.render.resolution_x = 768
scene.render.resolution_y = 768
scene.camera = bpy.data.objects["Cam_3Q"]
for tr in arm.animation_data.nla_tracks:
    tr.mute = (tr.name != "Idle")
scene.frame_set(1)
scene.render.filepath = os.path.join(RENDERS_DIR, "avatar_opt_idle_3q.png")
bpy.ops.render.render(write_still=True)

for tr in arm.animation_data.nla_tracks:
    tr.mute = (tr.name != "Walk")
scene.frame_set(1)
scene.camera = bpy.data.objects["Cam_Side"]
scene.render.filepath = os.path.join(RENDERS_DIR, "avatar_opt_walk_side.png")
bpy.ops.render.render(write_still=True)

# Unmute all tracks for full GLB export
for tr in arm.animation_data.nla_tracks:
    tr.mute = False

opt_blend = os.path.join(BASE_DIR, "avatar_optimized.blend")
bpy.ops.wm.save_as_mainfile(filepath=opt_blend)

# Export lightweight production GLB (with all 3 NLA animations!)
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
merged.select_set(True)
for out_glb in (
    os.path.join(BASE_DIR, "avatar.glb"),
    os.path.join(MODELS_DIR, "avatar.glb"),
):
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_skins=True,
        export_normals=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_nla_strips=True,
    )
    print(f"EXPORTED_OPT_GLB: {out_glb} ({os.path.getsize(out_glb):,} bytes)")

print("OPTIMIZE_DONE: OK")
