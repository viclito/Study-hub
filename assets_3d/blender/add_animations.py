"""
Adds verified keyframe NLA actions ('Idle', 'Walk', 'Sit') directly onto
Avatar_Armature in avatar.blend, renders side/3-quarter verification frames,
and exports animated avatar.glb to BOTH assets_3d/blender/ and client-3d/public/models/.
"""
import math
import os
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

BASE_DIR = r"d:\Berglin\Websites\study-hub\assets_3d\blender"
BLEND_IN = os.path.join(BASE_DIR, "avatar.blend")
RENDERS_DIR = os.path.join(BASE_DIR, "renders")
MODELS_DIR = r"d:\Berglin\Websites\study-hub\client-3d\public\models"

bpy.ops.wm.open_mainfile(filepath=BLEND_IN)
scene = bpy.context.scene
arm = bpy.data.objects["Avatar_Armature"]
arm.animation_data_clear()
arm.animation_data_create()

# ---------------------------------------------------------------------------
# Smooth Knee & Elbow Gradient Skinning so cuffs/ankles NEVER detach on bend!
# ---------------------------------------------------------------------------
def smooth_blend_vgroups(obj_name, grp_upper, grp_lower, z_upper, z_lower):
    obj = bpy.data.objects.get(obj_name)
    if obj is None or obj.type != "MESH":
        return
    # Ensure both vertex groups exist
    vg_u = obj.vertex_groups.get(grp_upper) or obj.vertex_groups.new(name=grp_upper)
    vg_l = obj.vertex_groups.get(grp_lower) or obj.vertex_groups.new(name=grp_lower)
    mw = obj.matrix_world
    for v in obj.data.vertices:
        wz = (mw @ v.co).z
        if wz >= z_upper:
            wu, wl = 1.0, 0.0
        elif wz <= z_lower:
            wu, wl = 0.0, 1.0
        else:
            t = (wz - z_lower) / (z_upper - z_lower)
            # Smoothstep for organic joint crease
            wu = t * t * (3.0 - 2.0 * t)
            wl = 1.0 - wu
        vg_u.add([v.index], wu, "REPLACE")
        vg_l.add([v.index], wl, "REPLACE")

for side in ("L", "R"):
    smooth_blend_vgroups(f"Pants_Leg_{side}", f"Thigh.{side}", f"Shin.{side}", 0.54, 0.37)
    smooth_blend_vgroups(f"Jacket_Sleeve_Teal_{side}", f"UpperArm.{side}", f"Forearm.{side}", 1.185, 1.085)
    smooth_blend_vgroups(f"Jacket_Sleeve_Back_Charcoal_{side}", f"UpperArm.{side}", f"Forearm.{side}", 1.185, 1.085)
    # Keep sleeve cuff 100% locked onto forearm
    cuff = bpy.data.objects.get(f"Jacket_Cuff_Rib_{side}")
    if cuff:
        vg = cuff.vertex_groups.get(f"Forearm.{side}") or cuff.vertex_groups.new(name=f"Forearm.{side}")
        vg.add(list(range(len(cuff.data.vertices))), 1.0, "REPLACE")
    # Keep upper sleeve pocket 100% locked onto UpperArm
    for pnm in (f"Jacket_Sleeve_Pocket_{side}", f"Jacket_Sleeve_Pocket_Flap_{side}"):
        p = bpy.data.objects.get(pnm)
        if p:
            vg = p.vertex_groups.get(f"UpperArm.{side}") or p.vertex_groups.new(name=f"UpperArm.{side}")
            vg.add(list(range(len(p.data.vertices))), 1.0, "REPLACE")
    # Keep cargo pocket locked cleanly on Thigh
    for pnm in (f"Pants_Cargo_Pocket_{side}", f"Pants_Cargo_Flap_{side}"):
        p = bpy.data.objects.get(pnm)
        if p:
            vg = p.vertex_groups.get(f"Thigh.{side}") or p.vertex_groups.new(name=f"Thigh.{side}")
            vg.add(list(range(len(p.data.vertices))), 1.0, "REPLACE")

# Clear any leftover pose transforms
for pb in arm.pose.bones:
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    pb.location = (0, 0, 0)
bpy.context.view_layer.update()

# Record each bone's armature-space rest rotation so we pose cleanly in ARMATURE coords!
# Blender Armature coords: +X = Right, -X = Left, -Y = Front, +Y = Back, +Z = Up
REST_M = {pb.name: pb.bone.matrix_local.to_3x3().copy() for pb in arm.pose.bones}
PARENT_OF = {pb.name: (pb.parent.name if pb.parent else None) for pb in arm.pose.bones}

def apply_pose(bone_deltas_deg, hips_dz=0.0):
    """
    bone_deltas_deg: dict of {bone_name: (rx, ry, rz)} in ARMATURE space!
      - rx > 0 swings downward (-Z) limb FORWARD toward -Y (wait: let's verify mathematically!)
        For v = (0, 0, -1) in Blender (+X right, +Y back, +Z up):
        Rotating by +theta around +X: y' = y*cos - z*sin = +sin (goes +Y = BACKWARD!).
        Rotating by -theta around +X: y' = y*cos - z*sin = -sin (goes -Y = FORWARD!).
      - rz > 0 / ry > 0:
        For left arm pointing (-0.45, 0, -0.89): rotating around +Y by +theta:
          x' = x*cos + z*sin = -0.45*cos - 0.89*sin (goes FURTHER OUTWARD!)
          So rotating by -theta around +Y moves left arm (-X, -Z) INWARD toward x=0 (DOWN AT SIDES)!
        For right arm pointing (+0.45, 0, -0.89): rotating around +Y by +theta:
          x' = x*cos + z*sin = +0.45*cos - 0.89*sin (moves right arm INWARD toward x=0, DOWN AT SIDES)!
    Every child automatically INHERITS its parent's accumulated delta rotation!
    """
    acc = {}
    order = [
        "Root", "Hips", "Spine", "Chest", "Neck", "Head",
        "Shoulder.L", "UpperArm.L", "Forearm.L", "Hand.L",
        "Shoulder.R", "UpperArm.R", "Forearm.R", "Hand.R",
        "Thigh.L", "Shin.L", "Foot.L", "Toe.L",
        "Thigh.R", "Shin.R", "Foot.R", "Toe.R",
    ]
    for name in order:
        pb = arm.pose.bones.get(name)
        if pb is None:
            continue
        rx, ry, rz = bone_deltas_deg.get(name, (0.0, 0.0, 0.0))
        local_delta = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), "YXZ").to_matrix()
        parent_name = PARENT_OF[name]
        parent_acc = acc[parent_name] if parent_name and parent_name in acc else Matrix.Identity(3)
        my_acc = parent_acc @ local_delta
        acc[name] = my_acc

        # Desired armature-space rotation matrix for this bone
        desired_m = my_acc @ REST_M[name]
        # Convert to bone-local rotation matrix relative to parent posed matrix
        if parent_name and parent_name in REST_M:
            parent_desired = acc[parent_name] @ REST_M[parent_name]
            rest_rel = REST_M[parent_name].inverted() @ REST_M[name]
            pb_mat = rest_rel.inverted() @ (parent_desired.inverted() @ desired_m)
        else:
            pb_mat = REST_M[name].inverted() @ desired_m

        pb.rotation_quaternion = pb_mat.to_quaternion().normalized()
        if name == "Hips":
            pb.location = (0.0, 0.0, hips_dz)

    bpy.context.view_layer.update()

def key_all(action, frame):
    for pb in arm.pose.bones:
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        if pb.name == "Hips":
            pb.keyframe_insert(data_path="location", frame=frame)

def make_action(name):
    act = bpy.data.actions.new(name=name)
    act.use_fake_user = True
    arm.animation_data.action = act
    return act

# Verify directions numerically BEFORE creating keyframes!
apply_pose({
    "UpperArm.L": (0, -24, 0),   # Drop left arm DOWN close to side!
    "UpperArm.R": (0,  24, 0),   # Drop right arm DOWN close to side!
    "Thigh.L": (-34, 0, 0),      # Left thigh FORWARD (-Y)!
    "Shin.L": (20, 0, 0),        # Left knee slightly bent BACK (+Y)!
    "Thigh.R": (28, 0, 0),       # Right thigh BACKWARD (+Y)!
    "Shin.R": (36, 0, 0),        # Right knee trailing BACK (+Y)!
})
for bname in ("Hand.L", "Hand.R", "Foot.L", "Foot.R"):
    p = arm.matrix_world @ arm.pose.bones[bname].head
    print(f"CHECK {bname}: x={p.x:.3f}, y={p.y:.3f} (front=-Y), z={p.z:.3f}")

# ---------------- 1. IDLE ACTION (relaxed arms straight down at sides + soft breath) ----------------
act_idle = make_action("Idle")
for frame, breath, head_yaw in [(1, 0.0, 0.0), (25, 1.0, 4.0), (49, 0.0, 0.0)]:
    apply_pose({
        "Spine": (breath * 1.2, 0, 0),
        "Chest": (breath * 1.6, 0, 0),
        "Head": (-breath * 1.0, 0, head_yaw),
        "UpperArm.L": (-3, -24 - breath * 1.0, 0),
        "Forearm.L": (-10, 0, 0),
        "UpperArm.R": (-3,  24 + breath * 1.0, 0),
        "Forearm.R": (-10, 0, 0),
    }, hips_dz=breath * 0.004)
    key_all(act_idle, frame)

# ---------------- 2. WALK ACTION (crisp opposite alternating human stride, arms down!) ----------------
act_walk = make_action("Walk")
# 24-frame seamless loop (1 = L fwd/R back, 7 = pass, 13 = R fwd/L back, 19 = pass, 25 = loop)
walk_frames = [
    # Frame 1: Left leg FORWARD (-Y), Right leg BACK (+Y), Right arm FORWARD, Left arm BACK
    (1, {
        "Hips":   (-1.5, 0, -4.5),
        "Spine":  (-1.5, 0,  2.5),
        "Chest":  (-1.5, 0,  5.0),
        "Neck":   ( 1.5, 0, -2.0),
        "Head":   ( 1.5, 0, -1.5),
        "UpperArm.L": ( 24, -24, 0),   # Left arm swung BACK (+Y)
        "Forearm.L":  (-10,   0, 0),   # Relaxed slight elbow bend
        "UpperArm.R": (-26,  24, 0),   # Right arm swung FORWARD (-Y)
        "Forearm.R":  (-22,   0, 0),   # Soft natural forward elbow bend
        "Thigh.L": (-28, 0, 0),        # Left leg FORWARD (-Y)
        "Shin.L":  (  6, 0, 0),        # Near-straight landing leg
        "Foot.L":  ( -8, 0, 0),        # Gentle heel-strike pitch
        "Thigh.R": ( 22, 0, 0),        # Right leg BACKWARD (+Y)
        "Shin.R":  ( 24, 0, 0),        # Soft push-off bend
        "Foot.R":  ( 14, 0, 0),        # Toe-off pitch
    }, -0.020),
    # Frame 7: Passing (left planted, right knee lifting cleanly forward)
    (7, {
        "Hips":   (-2,  1.5,  0),
        "Spine":  (-1.5, -1,  0),
        "Chest":  (-1.5, -1,  0),
        "UpperArm.L": (  0, -25, 0),
        "Forearm.L":  (-14,   0, 0),
        "UpperArm.R": (  0,  25, 0),
        "Forearm.R":  (-14,   0, 0),
        "Thigh.L": ( -3, 0, 0),
        "Shin.L":  (  4, 0, 0),
        "Thigh.R": (-10, 0, 0),
        "Shin.R":  ( 36, 0, 0),        # Smooth knee lift
        "Foot.R":  (  8, 0, 0),
    }, 0.012),
    # Frame 13: Opposite extreme — Right leg FORWARD, Left leg BACK, Left arm FORWARD, Right arm BACK
    (13, {
        "Hips":   (-1.5, 0,  4.5),
        "Spine":  (-1.5, 0, -2.5),
        "Chest":  (-1.5, 0, -5.0),
        "Neck":   ( 1.5, 0,  2.0),
        "Head":   ( 1.5, 0,  1.5),
        "UpperArm.L": (-26, -24, 0),   # Left arm swung FORWARD (-Y)
        "Forearm.L":  (-22,   0, 0),
        "UpperArm.R": ( 24,  24, 0),   # Right arm swung BACK (+Y)
        "Forearm.R":  (-10,   0, 0),
        "Thigh.L": ( 22, 0, 0),        # Left leg BACKWARD (+Y)
        "Shin.L":  ( 24, 0, 0),
        "Foot.L":  ( 14, 0, 0),
        "Thigh.R": (-28, 0, 0),        # Right leg FORWARD (-Y)
        "Shin.R":  (  6, 0, 0),
        "Foot.R":  ( -8, 0, 0),
    }, -0.020),
    # Frame 19: Passing (right planted, left knee lifting cleanly forward)
    (19, {
        "Hips":   (-2, -1.5,  0),
        "Spine":  (-1.5,  1,  0),
        "Chest":  (-1.5,  1,  0),
        "UpperArm.L": (  0, -25, 0),
        "Forearm.L":  (-14,   0, 0),
        "UpperArm.R": (  0,  25, 0),
        "Forearm.R":  (-14,   0, 0),
        "Thigh.L": (-10, 0, 0),
        "Shin.L":  ( 36, 0, 0),
        "Foot.L":  (  8, 0, 0),
        "Thigh.R": ( -3, 0, 0),
        "Shin.R":  (  4, 0, 0),
    }, 0.012),
]
for f, pose, dz in walk_frames:
    apply_pose(pose, hips_dz=dz)
    key_all(act_walk, f)
# Seamless loop frame 25 == frame 1
apply_pose(walk_frames[0][1], hips_dz=walk_frames[0][2])
key_all(act_walk, 25)

# ---------------- 3. SIT ACTION (clean ~90° hip/knee seated posture) ----------------
act_sit = make_action("Sit")
for frame, b in [(1, 0.0), (25, 1.0), (49, 0.0)]:
    apply_pose({
        "Spine": (-3 + b * 1.2, 0, 0),
        "Chest": ( 2 + b * 1.4, 0, 0),
        "UpperArm.L": (-28, -22, 0),
        "Forearm.L":  (-48,   0, 0),
        "UpperArm.R": (-28,  22, 0),
        "Forearm.R":  (-48,   0, 0),
        "Thigh.L": (-86, 0, 0),
        "Shin.L":  ( 84, 0, 0),
        "Thigh.R": (-86, 0, 0),
        "Shin.R":  ( 84, 0, 0),
    }, hips_dz=-0.34)
    key_all(act_sit, frame)

# Put all 3 actions onto NLA tracks so glTF exporter includes ALL 3 clips!
for idx, (act, start_f, end_f) in enumerate([(act_idle, 1, 49), (act_walk, 1, 25), (act_sit, 1, 49)]):
    track = arm.animation_data.nla_tracks.new()
    track.name = act.name
    strip = track.strips.new(act.name, start_f, act)
    strip.action_frame_start = start_f
    strip.action_frame_end = end_f
    track.mute = (act.name != "Walk")

arm.animation_data.action = act_walk
scene.frame_start = 1
scene.frame_end = 25

# Render Side verification PNGs at Frame 1 (L fwd/R back) & Frame 13 (R fwd/L back) + Idle!
scene.render.resolution_x = 640
scene.render.resolution_y = 640
cam_side = bpy.data.objects["Cam_Side"]
cam_3q = bpy.data.objects["Cam_3Q"]

scene.camera = cam_side
scene.frame_set(1)
scene.render.filepath = os.path.join(RENDERS_DIR, "walk_side_f01.png")
bpy.ops.render.render(write_still=True)

scene.frame_set(13)
scene.render.filepath = os.path.join(RENDERS_DIR, "walk_side_f13.png")
bpy.ops.render.render(write_still=True)

scene.camera = cam_3q
scene.frame_set(1)
scene.render.filepath = os.path.join(RENDERS_DIR, "walk_3q_f01.png")
bpy.ops.render.render(write_still=True)

# Render Idle check too
arm.animation_data.action = act_idle
for tr in arm.animation_data.nla_tracks:
    tr.mute = (tr.name != "Idle")
scene.frame_set(1)
scene.camera = bpy.data.objects["Cam_Front"]
scene.render.filepath = os.path.join(RENDERS_DIR, "idle_front.png")
bpy.ops.render.render(write_still=True)

# Restore clean state for export (export ALL NLA animation actions!)
for tr in arm.animation_data.nla_tracks:
    tr.mute = False
arm.animation_data.action = None
bpy.ops.wm.save_as_mainfile(filepath=BLEND_IN)

bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
geom_col = bpy.data.collections["Avatar_Geometry"]
for o in geom_col.objects:
    if o.type == "MESH":
        o.select_set(True)

for glb_path in (os.path.join(BASE_DIR, "avatar.glb"), os.path.join(MODELS_DIR, "avatar.glb")):
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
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
    print("EXPORTED_ANIMATED_GLB:", glb_path)

print("BLENDER_ANIMATE_DONE: OK")
