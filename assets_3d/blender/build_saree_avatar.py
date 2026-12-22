import bpy, bmesh, json, math, os, struct
from mathutils import Vector, Quaternion

base_dir = r"d:\Berglin\Websites\study-hub\assets_3d\blender"
tex_dir = os.path.join(base_dir, "textures_saree")
render_dir = os.path.join(base_dir, "renders")
os.makedirs(render_dir, exist_ok=True)
glb_out = r"d:\Berglin\Websites\study-hub\client-3d\public\models\female_saree_avatar.glb"
styled_blend = os.path.join(base_dir, "female_saree_avatar.blend")

arm = bpy.data.objects.get("Object_5")
if arm is None:
    raise RuntimeError("Object_5 armature not found")
amw = arm.matrix_world

# Clean stray Icosphere
ico = bpy.data.objects.get('Icosphere')
if ico:
    bpy.data.objects.remove(ico, do_unlink=True)

def hex_lin(h):
    h = h.lstrip('#')
    rgb = [int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)]
    def c(x):
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    return (c(rgb[0]), c(rgb[1]), c(rgb[2]), 1.0)

def load_img(fname, cs='sRGB'):
    p = os.path.join(tex_dir, fname)
    img = bpy.data.images.load(p, check_existing=True)
    img.colorspace_settings.name = cs
    try:
        img.pack()
    except Exception:
        pass
    return img

# 1. Replace outfit texture with realistic blush-pink sheer saree (#E6A398) + matte black blouse (#1D1D1D)
#    AND keep the delicate fabric fold normal map intact!
m_outfit = bpy.data.materials.get('outfit')
if m_outfit and m_outfit.use_nodes:
    nt = m_outfit.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf:
        bsdf.inputs['Roughness'].default_value = 0.68
        if 'Sheen Weight' in bsdf.inputs:
            bsdf.inputs['Sheen Weight'].default_value = 0.35
        if 'Sheen Roughness' in bsdf.inputs:
            bsdf.inputs['Sheen Roughness'].default_value = 0.45
    # Swap base color image node to saree_outfit_blush.png
    for n in nt.nodes:
        if n.type == 'TEX_IMAGE' and n.image and 'baseColor' in n.image.name:
            n.image = load_img('saree_outfit_blush.png', 'sRGB')
    m_outfit.name = 'Mat_Saree_Outfit'

# 2. Update haircut strands to warm dark brown (#3D2A22), keep alpha mask crisp
m_hair = bpy.data.materials.get('haircut')
if m_hair and m_hair.use_nodes:
    nt = m_hair.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf:
        bsdf.inputs['Roughness'].default_value = 0.52
        if 'Specular IOR Level' in bsdf.inputs:
            bsdf.inputs['Specular IOR Level'].default_value = 0.45
    for n in nt.nodes:
        if n.type == 'TEX_IMAGE' and n.image and 'baseColor' in n.image.name:
            n.image = load_img('saree_hair_brown.png', 'sRGB')
    m_hair.name = 'Mat_Hair'

# Subtle soft skin polish on AvatarHead & AvatarBody
for mn in ('AvatarHead', 'AvatarBody'):
    mm = bpy.data.materials.get(mn)
    if mm and mm.use_nodes:
        bsdf = next((n for n in mm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf:
            bsdf.inputs['Roughness'].default_value = 0.48
            if 'Subsurface Weight' in bsdf.inputs:
                bsdf.inputs['Subsurface Weight'].default_value = 0.08

# Rename outfit mesh for clarity and ensure skin/eyeballs keep crisp gloss
def make_metal_mat(name, hx, roughness=0.32, metallic=0.88):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = hex_lin(hx)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return m

mat_silver = make_metal_mat('Mat_Silver_Jewelry', '#B4B6B8', roughness=0.30, metallic=0.90)
mat_bindi  = make_metal_mat('Mat_Bindi_Maroon',   '#7C1E22', roughness=0.55, metallic=0.0)
mat_tassel = make_metal_mat('Mat_Saree_Tassel',   '#E6A398', roughness=0.78, metallic=0.0)

def attach_skinned(obj, bone_name):
    obj.parent = arm
    obj.matrix_parent_inverse = arm.matrix_world.inverted()
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
    mod = obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm

# Downscale oversized 2048px+ packed images slightly so GLB loads in <0.5s while keeping crisp photorealism!
for im in bpy.data.images:
    if im.size[0] > 1024 or im.size[1] > 1024:
        if 'hair' not in im.name.lower():
            im.scale(1024, 1024)
            try:
                im.pack()
            except Exception:
                pass

# 3. Delicate small maroon Bindi dot between eyebrows (snapped to front forehead of Object_9!)
o9 = bpy.data.objects['Object_9']
mw9 = o9.matrix_world
ws9 = [mw9 @ v.co for v in o9.data.vertices]
brow_cand = [p for p in ws9 if abs(p.x) < 0.015 and 1.475 < p.z < 1.515 and p.y < -0.04]
if brow_cand:
    brow_cand.sort(key=lambda p: p.y)
    bp = brow_cand[0]
    bm_b = bmesh.new()
    bmesh.ops.create_uvsphere(bm_b, u_segments=10, v_segments=8, radius=0.0028)
    for v in bm_b.verts:
        v.co.y *= 0.35
    bmesh.ops.translate(bm_b, verts=bm_b.verts[:], vec=(0.0, bp.y - 0.0012, bp.z))
    me_bi = bpy.data.meshes.new('Saree_Bindi')
    bm_b.to_mesh(me_bi); bm_b.free()
    for p in me_bi.polygons: p.use_smooth = True
    bindi = bpy.data.objects.new('Saree_Bindi', me_bi)
    bpy.context.collection.objects.link(bindi)
    bindi.data.materials.append(mat_bindi)
    attach_skinned(bindi, 'Head_08')
    print("Placed bindi on forehead at", (0.0, round(bp.y,4), round(bp.z,4)))

# 4. Oxidized Silver Jhumka Earrings on left & right earlobes!
for side, sx in [('L', +1), ('R', -1)]:
    ear_cand = [p for p in ws9 if (p.x > 0.055 if sx > 0 else p.x < -0.055) and 1.43 < p.z < 1.475]
    if ear_cand:
        ear_cand.sort(key=lambda p: (-p.x if sx > 0 else p.x))
        ep = ear_cand[0]
        bm = bmesh.new()
        # Small top stud + delicate bell cone (jhumka!)
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.0085, radius2=0.0028, depth=0.016)
        bmesh.ops.translate(bm, verts=bm.verts[:], vec=(0, 0, -0.011))
        # Tiny bottom bead
        bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=0.0025)
        bmesh.ops.translate(bm, verts=bm.verts[-26:], vec=(0, 0, -0.010))
        me = bpy.data.meshes.new(f'Saree_Jhumka_{side}')
        bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = True
        j = bpy.data.objects.new(f'Saree_Jhumka_{side}', me)
        bpy.context.collection.objects.link(j)
        j.location = (ep.x + sx * 0.003, ep.y, ep.z - 0.006)
        j.data.materials.append(mat_silver)
        attach_skinned(j, 'Head_08')
        print(f"Placed Jhumka {side} at {j.location[:]}")

# 5. Stacked Oxidized Silver Bangles on RIGHT wrist (5 slim metallic rings!)
r_fore = amw @ arm.data.bones['RightForeArm_040'].head_local
r_hand = amw @ arm.data.bones['RightHand_043'].head_local
axis_arm = (r_hand - r_fore).normalized()
bm = bmesh.new()
for i in range(5):
    t = 0.80 + i * 0.032
    center = r_fore.lerp(r_hand, t)
    segs = 20
    R, r_tube = 0.029, 0.0030
    q = Vector((1, 0, 0)).rotation_difference(axis_arm)
    ring_loops = []
    for s in range(segs):
        a = 2.0 * math.pi * s / segs
        ca, sa = math.cos(a), math.sin(a)
        loop = []
        for u in range(8):
            b = 2.0 * math.pi * u / 8
            local_p = Vector((math.cos(b) * r_tube, (R + math.sin(b) * r_tube) * ca, (R + math.sin(b) * r_tube) * sa))
            loop.append(bm.verts.new(center + (q @ local_p)))
        ring_loops.append(loop)
    for s in range(segs):
        sn = (s + 1) % segs
        for u in range(8):
            un = (u + 1) % 8
            bm.faces.new((ring_loops[s][u], ring_loops[sn][u], ring_loops[sn][un], ring_loops[s][un]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
me_b = bpy.data.meshes.new('Saree_Bangles_R')
bm.to_mesh(me_b); bm.free()
for p in me_b.polygons: p.use_smooth = True
bangles = bpy.data.objects.new('Saree_Bangles_R', me_b)
bpy.context.collection.objects.link(bangles)
bangles.data.materials.append(mat_silver)
attach_skinned(bangles, 'RightForeArm_040')
print("Placed 5 stacked oxidized silver bangles on right wrist!")

# 6. Delicate Blush-Pink Tassels hanging along rear pallu bottom edge!
o17 = bpy.data.objects['Object_17']
mw17 = o17.matrix_world
ws17 = [mw17 @ v.co for v in o17.data.vertices]
pallu_bottom = [p for p in ws17 if p.y > 0.16 and 0.12 < p.z < 0.25 and p.x > 0.02]
if pallu_bottom:
    pallu_bottom.sort(key=lambda p: p.x)
    bm_t = bmesh.new()
    step = max(1, len(pallu_bottom) // 5)
    chosen = [pallu_bottom[min(len(pallu_bottom)-1, int(i * len(pallu_bottom) / 5 + step // 2))] for i in range(5)]
    for tp in chosen:
        # Small hanging tassel cone
        c_bm = bmesh.new()
        bmesh.ops.create_cone(c_bm, cap_ends=True, segments=8, radius1=0.011, radius2=0.0025, depth=0.042)
        bmesh.ops.translate(c_bm, verts=c_bm.verts[:], vec=(tp.x, tp.y, tp.z - 0.024))
        for f in c_bm.faces:
            nv = [bm_t.verts.new(v.co) for v in f.verts]
            bm_t.faces.new(nv)
        c_bm.free()
    me_t = bpy.data.meshes.new('Saree_Tassels')
    bm_t.to_mesh(me_t); bm_t.free()
    for p in me_t.polygons: p.use_smooth = True
    tassels = bpy.data.objects.new('Saree_Tassels', me_t)
    bpy.context.collection.objects.link(tassels)
    tassels.data.materials.append(mat_tassel)
    attach_skinned(tassels, 'Hips_01')
    print(f"Placed 5 delicate pallu tassels!")

# 7. Bake Idle, Walk (graceful narrow-stride saree walk!), Sit on the 74-bone rig
bpy.context.scene.render.fps = 24
if arm.animation_data is None:
    arm.animation_data_create()
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a, do_unlink=True)

x_ax = Vector((1,0,0)); y_ax = Vector((0,1,0)); z_ax = Vector((0,0,1))

def clear_pose():
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    bpy.context.view_layer.update()

def rot_w(bname, axis_w, deg):
    pb = arm.pose.bones.get(bname)
    if not pb: return
    pb.rotation_mode = 'QUATERNION'
    b_w3 = (amw @ pb.matrix).to_3x3().normalized()
    R_w = Quaternion(Vector(axis_w).normalized(), math.radians(deg)).to_matrix()
    delta = b_w3.transposed() @ (R_w @ b_w3)
    pb.rotation_quaternion = (pb.rotation_quaternion.to_matrix() @ delta).to_quaternion()
    bpy.context.view_layer.update()

def hips_dz(dz):
    pb = arm.pose.bones['Hips_01']
    b_rest_w = amw @ pb.bone.matrix_local
    pb.location = b_rest_w.to_3x3().inverted() @ Vector((0, 0, dz))
    bpy.context.view_layer.update()

# Detect if Avaturn arm rest is T-pose (~horizontal) or A-pose (already angled down)
l_arm_dir = ((amw @ arm.data.bones['LeftForeArm_014'].head_local) - (amw @ arm.data.bones['LeftArm_013'].head_local)).normalized()
arm_drop_deg = max(0.0, 74.0 - math.degrees(math.acos(max(-1.0, min(1.0, l_arm_dir.dot(Vector((0, 0, -1))))))) )
# Wait: calculate exact angle from -Z: if horizontal, acos(0)=90 -> drop = 90 - 18 = 72 deg!
angle_from_down = math.degrees(math.acos(max(-1.0, min(1.0, l_arm_dir.dot(Vector((0, 0, -1)))))))
drop_to_a = max(0.0, angle_from_down - 14.0)
print(f"Left arm angle from straight down: {angle_from_down:.1f} deg -> dropping {drop_to_a:.1f} deg for natural Idle A-pose!")

KEY_BONES = [
    'Hips_01','Spine_02','Spine1_03','Spine2_04','Neck_05','Head_08',
    'LeftShoulder_012','LeftArm_013','LeftForeArm_014','LeftHand_017',
    'RightShoulder_038','RightArm_039','RightForeArm_040','RightHand_043',
    'LeftUpLeg_063','LeftLeg_064','LeftFoot_065',
    'RightUpLeg_068','RightLeg_069','RightFoot_070',
]

def key_frame(f):
    for bn in KEY_BONES:
        pb = arm.pose.bones.get(bn)
        if pb:
            pb.keyframe_insert(data_path='rotation_quaternion', frame=f)
            if bn == 'Hips_01':
                pb.keyframe_insert(data_path='location', frame=f)

# IDLE (graceful breathing, relaxed A-pose!)
act_idle = bpy.data.actions.new('Idle'); act_idle.use_fake_user = True
arm.animation_data.action = act_idle
for f in (1, 13, 25, 37, 49):
    clear_pose()
    t = (f - 1) / 48.0 * 2.0 * math.pi
    br = math.sin(t)
    rot_w('LeftArm_013', y_ax, drop_to_a + br * 0.8)
    rot_w('LeftForeArm_014', x_ax, -12)
    rot_w('RightArm_039', y_ax, -drop_to_a - br * 0.8)
    rot_w('RightForeArm_040', x_ax, -12)
    rot_w('Spine1_03', x_ax, br * 1.2)
    rot_w('Head_08', z_ax, math.sin(t * 0.5) * 1.6)
    hips_dz(br * 0.003)
    key_frame(f)

# WALK (graceful narrow-stride saree walk so the draped skirt stays smooth & elegant!)
act_walk = bpy.data.actions.new('Walk'); act_walk.use_fake_user = True
arm.animation_data.action = act_walk
for i in range(9):
    f = 1 + i * 3
    clear_pose()
    ph = (i / 8.0) * 2.0 * math.pi
    s = math.sin(ph); c = math.cos(ph)
    hips_dz(-abs(s) * 0.016 + 0.004)
    rot_w('Hips_01', z_ax, s * 5.0)
    rot_w('Spine1_03', z_ax, -s * 5.5)
    rot_w('Spine1_03', x_ax, -2.5)
    rot_w('Head_08', x_ax, 2.0)
    # Narrower elegant stride (19° vs 30°) keeps saree pleats super smooth & natural!
    l_th = -s * 19.0; r_th = s * 19.0
    l_kn = max(0.0, s * 14.0 + max(0.0, -c) * 18.0)
    r_kn = max(0.0, -s * 14.0 + max(0.0, c) * 18.0)
    rot_w('LeftUpLeg_063', x_ax, l_th); rot_w('LeftLeg_064', x_ax, l_kn); rot_w('LeftFoot_065', x_ax, -l_th*0.3 - l_kn*0.2)
    rot_w('RightUpLeg_068', x_ax, r_th); rot_w('RightLeg_069', x_ax, r_kn); rot_w('RightFoot_070', x_ax, -r_th*0.3 - r_kn*0.2)
    # Graceful soft opposite arm swing
    rot_w('LeftArm_013', y_ax, drop_to_a)
    rot_w('LeftArm_013', x_ax, s * 17.0)
    rot_w('LeftForeArm_014', x_ax, -14 - max(0.0, -s) * 12.0)
    rot_w('RightArm_039', y_ax, -drop_to_a)
    rot_w('RightArm_039', x_ax, -s * 17.0)
    rot_w('RightForeArm_040', x_ax, -14 - max(0.0, s) * 12.0)
    key_frame(f)

# SIT (graceful upright study posture, hands resting gently forward)
act_sit = bpy.data.actions.new('Sit'); act_sit.use_fake_user = True
arm.animation_data.action = act_sit
for f in (1, 13, 25):
    clear_pose()
    t = (f - 1) / 24.0 * 2.0 * math.pi
    b = math.sin(t)
    hips_dz(-0.345)
    rot_w('LeftUpLeg_063', x_ax, -82); rot_w('LeftLeg_064', x_ax, 82)
    rot_w('RightUpLeg_068', x_ax, -82); rot_w('RightLeg_069', x_ax, 82)
    rot_w('Spine1_03', x_ax, -4.0 + b * 0.9)
    rot_w('LeftArm_013', y_ax, drop_to_a - 6); rot_w('LeftArm_013', x_ax, -28); rot_w('LeftForeArm_014', x_ax, -46)
    rot_w('RightArm_039', y_ax, -(drop_to_a - 6)); rot_w('RightArm_039', x_ax, -28); rot_w('RightForeArm_040', x_ax, -46)
    key_frame(f)

for tr in list(arm.animation_data.nla_tracks):
    arm.animation_data.nla_tracks.remove(tr)
for act in (act_idle, act_walk, act_sit):
    tr = arm.animation_data.nla_tracks.new()
    tr.name = act.name
    st = tr.strips.new(act.name, 1, act)
    st.action = act

# 8. Fold weights onto 20 core bones, gently decimate heavy hair/outfit/teeth, keep face/eyes razor sharp!
CORE_BONES = set(KEY_BONES)
def core_anc(bn):
    b = arm.data.bones.get(bn)
    while b is not None:
        if b.name in CORE_BONES:
            return b.name
        b = b.parent
    return 'Hips_01'

meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in ('Icosphere',)]
for obj in meshes:
    vgs = obj.vertex_groups
    remaps = {vg.index: core_anc(vg.name) for vg in vgs if vg.name not in CORE_BONES}
    if remaps:
        for tgt in set(remaps.values()):
            if tgt not in vgs: vgs.new(name=tgt)
        accum = {}
        for v in obj.data.vertices:
            for g in v.groups:
                if g.group in remaps and g.weight > 1e-4:
                    k = (v.index, remaps[g.group])
                    accum[k] = accum.get(k, 0.0) + g.weight
        for (vi, tgt), w in accum.items():
            vg = vgs[tgt]
            old_w = sum(g.weight for g in obj.data.vertices[vi].groups if g.group == vg.index)
            vg.add([vi], min(1.0, old_w + w), 'REPLACE')
        for vg in [g for g in list(vgs) if g.name not in CORE_BONES]:
            vgs.remove(vg)

# Keep face/eyes/lashes crisp; optimize high-density hair, outfit, teeth cleanly!
DECIM = {
    'Object_16': 0.36, # hair strands 45k -> ~16k
    'Object_17': 0.58, # saree drape 36k -> ~21k (keeps pleats super crisp!)
    'Object_14': 0.35, # lower teeth
    'Object_15': 0.35, # upper teeth
    'Object_8':  0.45, # eyelashes
}
for nm, ratio in DECIM.items():
    o = bpy.data.objects.get(nm)
    if not o or o.type != 'MESH': continue
    if o.data.shape_keys: o.shape_key_clear()
    bpy.ops.object.select_all(action='DESELECT')
    o.hide_set(False); o.select_set(True)
    bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new('DecOpt', 'DECIMATE')
    mod.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=mod.name)
    print(f"Decimated {nm} -> {len(o.data.polygons)} polys")

# Prune armature to 20 core bones
bpy.ops.object.select_all(action='DESELECT')
arm.hide_set(False); arm.hide_viewport = False; arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for b in list(arm.data.edit_bones):
    if b.name in CORE_BONES and b.parent and b.parent.name not in CORE_BONES:
        p = b.parent
        while p and p.name not in CORE_BONES: p = p.parent
        b.parent = p
for b in list(arm.data.edit_bones):
    if b.name not in CORE_BONES:
        arm.data.edit_bones.remove(b)
bpy.ops.object.mode_set(mode='OBJECT')
for act in bpy.data.actions:
    for fc in list(act.fcurves):
        if fc.data_path.startswith('pose.bones["'):
            bn = fc.data_path.split('pose.bones["')[1].split('"]')[0]
            if bn not in CORE_BONES:
                act.fcurves.remove(fc)

# Save stylized master blend (before joining so parts remain editable!)
arm.animation_data.action = act_idle
bpy.context.scene.frame_set(1)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=styled_blend)
print("Saved styled saree master:", styled_blend)

# Render crisp Front, Side, Back, Face close-up verification PNGs!
bpy.context.scene.render.engine = 'BLENDER_EEVEE_NEXT'
bpy.context.scene.render.resolution_x = 512
bpy.context.scene.render.resolution_y = 640
cam = bpy.data.objects.get('Cam_Front')
def snap(fname, loc, tgt, rx=512, ry=640):
    bpy.context.scene.render.resolution_x = rx
    bpy.context.scene.render.resolution_y = ry
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = os.path.join(render_dir, fname)
    bpy.ops.render.render(write_still=True)

snap("saree_front.png", (0.0, -3.05, 0.85), (0.0, 0.0, 0.82))
snap("saree_back.png",  (0.0,  3.05, 0.85), (0.0, 0.0, 0.82))
snap("saree_side.png",  (2.95, 0.0,  0.85), (0.0, 0.0, 0.82))
snap("saree_face.png",  (0.0, -0.78, 1.46), (0.0, 0.0, 1.44), 512, 512)

# Clean empty TEX_IMAGE nodes and export GLB (preserve alpha on hair PNG via AUTO/JPEG fallback? Wait: export JPEG breaks hair alpha -> use 'AUTO' so RGBA PNG stays PNG!)
for m in bpy.data.materials:
    if not m or not m.use_nodes: continue
    for n in list(m.node_tree.nodes):
        if n.type == 'TEX_IMAGE' and n.image is None:
            m.node_tree.nodes.remove(n)

# Join all non-hair meshes? Actually exporting selected objects directly preserves crisp alpha mask on hair while merging body+outfit+jewelry into 1 fast mesh!
# Wait: keep Object_16 (hair alpha) + join everything else into Saree_Body_Fast
for o in meshes:
    if o.data.shape_keys: o.shape_key_clear()
    if o.data.uv_layers: o.data.uv_layers[0].name = 'UVMap'

non_hair = [o for o in meshes if o.name != 'Object_16']
body_target = bpy.data.objects['Object_17']
body_target.name = 'Saree_Body_Fast'
bpy.ops.object.select_all(action='DESELECT')
for o in non_hair:
    o.hide_set(False); o.select_set(True)
bpy.context.view_layer.objects.active = body_target
bpy.ops.object.join()

# Export GLB with NLA animations!
arm.animation_data.action = None
for tr in arm.animation_data.nla_tracks: tr.mute = False
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
body_target.select_set(True)
hair_obj = bpy.data.objects.get('Object_16')
if hair_obj: hair_obj.select_set(True)
bpy.context.view_layer.objects.active = arm

bpy.ops.export_scene.gltf(
    filepath=glb_out,
    export_format='GLB',
    use_selection=True,
    export_apply=False,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='AUTO',
    export_skins=True,
    export_all_influences=False,
    export_def_bones=False,
    export_animations=True,
    export_animation_mode='NLA_TRACKS',
    export_nla_strips=True,
    export_optimize_animation_size=True,
    export_lights=False,
    export_cameras=False,
)

# Validate GLB JSON chunk
with open(glb_out, 'rb') as f:
    magic, ver, length = struct.unpack('<III', f.read(12))
    chunk_len, chunk_type = struct.unpack('<II', f.read(8))
    gltf = json.loads(f.read(chunk_len).decode('utf-8'))

imgs = gltf.get('images', []); texs = gltf.get('textures', []); bvs = gltf.get('bufferViews', [])
dangling = sum(1 for t in texs if t.get('source') is None or t['source'] >= len(imgs))
dangling += sum(1 for im in imgs if im.get('bufferView') is not None and im['bufferView'] >= len(bvs))
total_tris = sum(gltf['accessors'][p['indices']]['count']//3 for m in gltf.get('meshes',[]) for p in m.get('primitives',[]) if p.get('indices') is not None)

print("=== SAREE GLB VALIDATION ===")
print(f"Size: {os.path.getsize(glb_out):,} bytes ({os.path.getsize(glb_out)/1024/1024:.2f} MB)")
print(f"Meshes: {len(gltf.get('meshes', []))}, Total tris: {total_tris:,}")
print(f"Materials: {[m.get('name') for m in gltf.get('materials', [])]}")
print(f"Images: {len(imgs)}, Textures: {len(texs)}, Dangling: {dangling}")
print(f"Joints: {[len(s.get('joints', [])) for s in gltf.get('skins', [])]}")
print(f"Animations: {[a.get('name') for a in gltf.get('animations', [])]}")
