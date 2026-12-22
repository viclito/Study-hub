import bpy, bmesh, json, math, os, struct
from mathutils import Vector, Quaternion

base_dir = r"d:\Berglin\Websites\study-hub\assets_3d\blender"
tex_dir = os.path.join(base_dir, "textures_anarkali")
saree_tex_dir = os.path.join(base_dir, "textures_saree")
render_dir = os.path.join(base_dir, "renders")
os.makedirs(render_dir, exist_ok=True)
glb_out = r"d:\Berglin\Websites\study-hub\client-3d\public\models\anarkali_avatar.glb"
out_blend = os.path.join(base_dir, "anarkali_avatar.blend")

arm = bpy.data.objects.get("Object_5")
if arm is None:
    raise RuntimeError("Object_5 armature not found")
amw = arm.matrix_world

# Clean out saree outfit mesh (Object_17) and Icosphere!
for rm in ('Object_17', 'Icosphere'):
    o = bpy.data.objects.get(rm)
    if o:
        bpy.data.objects.remove(o, do_unlink=True)

def hex_lin(h):
    h = h.lstrip('#')
    rgb = [int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)]
    def c(x):
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    return (c(rgb[0]), c(rgb[1]), c(rgb[2]), 1.0)

def load_img(path, cs='sRGB'):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = cs
    try:
        img.pack()
    except Exception:
        pass
    return img

def make_mat_tex(name, img_path, roughness=0.72, metallic=0.0, sheen=0.35):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if 'Sheen Weight' in bsdf.inputs:
        bsdf.inputs['Sheen Weight'].default_value = sheen
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = load_img(img_path)
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return m

def make_metal_mat(name, hx, roughness=0.30, metallic=0.88):
    m = bpy.data.materials.new(name)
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

# Warm dark brown hair matching turnaround
m_hair = bpy.data.materials.get('haircut')
if m_hair and m_hair.use_nodes:
    for n in m_hair.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and 'baseColor' in n.image.name:
            n.image = load_img(os.path.join(saree_tex_dir, 'saree_hair_brown.png'))
    m_hair.name = 'Mat_Hair'

# Downscale skin/head/eye textures to 512-1024px for blazing-fast web loading!
for im in bpy.data.images:
    if 'hair' in im.name.lower():
        continue
    if im.size[0] > 1024 or im.size[1] > 1024:
        im.scale(1024, 1024)
        try: im.pack()
        except Exception: pass
    elif im.size[0] > 512 and ('teeth' in im.name.lower() or 'body' in im.name.lower()):
        im.scale(512, 512)
        try: im.pack()
        except Exception: pass

mat_dress   = make_mat_tex('Mat_Anarkali_Dress',   os.path.join(tex_dir, 'anarkali_black.png'),   roughness=0.72, sheen=0.40)
mat_cuff    = make_mat_tex('Mat_Anarkali_Cuff',    os.path.join(tex_dir, 'anarkali_cuff.png'),    roughness=0.46, metallic=0.25, sheen=0.35)
mat_dupatta = make_mat_tex('Mat_Anarkali_Dupatta', os.path.join(tex_dir, 'anarkali_dupatta.png'), roughness=0.58, sheen=0.45)
mat_gold    = make_metal_mat('Mat_Gold_Trim',      '#C8A24A', roughness=0.28, metallic=0.88)
mat_bindi   = make_metal_mat('Mat_Bindi_Maroon',   '#7C1E22', roughness=0.55, metallic=0.0)

# Helper to measure real AvatarBody cross-section at any Z height so the Anarkali hugs her body cleanly with zero clipping!
body_obj = bpy.data.objects['Object_7']
mw_b = body_obj.matrix_world
ws_b = [mw_b @ v.co for v in body_obj.data.vertices]
def torso_radii(z, pad=0.015):
    band = [p for p in ws_b if abs(p.z - z) < 0.025 and abs(p.x) < 0.19]
    if not band:
        return (0.14 + pad, 0.09 + pad, 0.0)
    rx = max(abs(p.x) for p in band) + pad
    y_min = min(p.y for p in band) - pad
    y_max = max(p.y for p in band) + pad
    ry = (y_max - y_min) * 0.5
    yc = (y_max + y_min) * 0.5
    return (rx, ry, yc)

def make_obj_from_bm(bm, name, mat, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(mat)
    o.parent = arm
    o.matrix_parent_inverse = arm.matrix_world.inverted()
    mod = o.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm
    return o

# 1. FULL-LENGTH PLEATED ANARKALI GOWN (fitted bodice with round neckline + 24 flowing flared kalis/pleats from waist down to ankle!)
bm = bmesh.new()
uv_layer = bm.loops.layers.uv.new('UVMap')
# Z profiles: (z, rx, ry, yc, pleat_amp, is_skirt)
SEGS = 48
PLEATS = 16
levels = [
    (1.36, 0.148, 0.102, 0.014, 0.000),        # tailored shoulders / round neckline top
    (1.29, max(0.145, torso_radii(1.29, 0.026)[0]), max(0.118, torso_radii(1.29, 0.028)[1]), 0.016, 0.000),
    (1.22, max(0.145, torso_radii(1.22, 0.028)[0]), max(0.126, torso_radii(1.22, 0.032)[1]), 0.018, 0.000),
    (1.14, max(0.142, torso_radii(1.14, 0.032)[0]), max(0.130, torso_radii(1.14, 0.036)[1]), 0.020, 0.000),
    (1.06, max(0.140, torso_radii(1.06, 0.044)[0]), max(0.134, torso_radii(1.06, 0.048)[1]), 0.022, 0.006), # smooth full waist — zero pinch!
    (0.95, max(0.172, torso_radii(0.95, 0.044)[0]), max(0.152, torso_radii(0.95, 0.044)[1]), 0.018, 0.010),
    (0.80, 0.215, 0.170, 0.014, 0.016),
    (0.62, 0.265, 0.208, 0.014, 0.022),
    (0.42, 0.315, 0.246, 0.014, 0.026),
    (0.22, 0.355, 0.282, 0.014, 0.030),
    (0.06, 0.382, 0.304, 0.014, 0.032),        # ankle-length sweeping flare!
]
rings = []
for li, (z, rx, ry, yc, amp) in enumerate(levels):
    ring = []
    for i in range(SEGS):
        a = 2.0 * math.pi * i / SEGS
        ca, sa = math.cos(a), math.sin(a)
        pleat = math.sin(a * PLEATS) * amp
        # Scoop round front neckline (-Y) slightly lower at very top ring
        zz = z
        if li == 0:
            # Smooth round front & slight back scoop neckline!
            if sa < -0.15:
                zz -= (abs(sa) - 0.15) * 0.11
            elif sa > 0.35:
                zz -= (sa - 0.35) * 0.055
            # Narrow neck opening cleanly near X=0
            scale_in = 0.72 + 0.28 * abs(ca)
            v = bm.verts.new(((rx * scale_in) * ca, yc + (ry * 0.92) * sa, zz))
        else:
            v = bm.verts.new(((rx + pleat) * ca, yc + (ry + pleat) * sa, zz))
        ring.append(v)
    rings.append(ring)

for li in range(len(rings) - 1):
    r0, r1 = rings[li], rings[li + 1]
    v0 = li / (len(rings) - 1)
    v1 = (li + 1) / (len(rings) - 1)
    for i in range(SEGS):
        inext = (i + 1) % SEGS
        f = bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
        u0, u1 = i / SEGS, (i + 1) / SEGS
        for loop, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
            loop[uv_layer].uv = uv

dress_obj = make_obj_from_bm(bm, 'Anarkali_Dress', mat_dress)
# Smooth skinning weights for bodice + skirt (blend hips -> thighs smoothly so walking/sitting never tears!)
vg_sp2 = dress_obj.vertex_groups.new(name='Spine2_04')
vg_sp1 = dress_obj.vertex_groups.new(name='Spine1_03')
vg_hp  = dress_obj.vertex_groups.new(name='Hips_01')
vg_lu  = dress_obj.vertex_groups.new(name='LeftUpLeg_063')
vg_ru  = dress_obj.vertex_groups.new(name='RightUpLeg_068')
vg_ll  = dress_obj.vertex_groups.new(name='LeftLeg_064')
vg_rl  = dress_obj.vertex_groups.new(name='RightLeg_069')
for v in dress_obj.data.vertices:
    p = v.co
    if p.z >= 1.24:
        vg_sp2.add([v.index], 1.0, 'REPLACE')
    elif p.z >= 1.00:
        # Smooth 3-way gradient across bust -> ribcage -> waist so zero crease/pinch forms on idle/sit!
        t_top = max(0.0, min(1.0, (p.z - 1.06) / 0.18))
        t_mid = 1.0 - abs(p.z - 1.12) / 0.12
        t_mid = max(0.0, min(1.0, t_mid))
        t_hp  = max(0.0, min(1.0, (1.12 - p.z) / 0.12))
        s_tot = max(1e-4, t_top + t_mid + t_hp)
        vg_sp2.add([v.index], t_top / s_tot, 'REPLACE')
        vg_sp1.add([v.index], t_mid / s_tot, 'REPLACE')
        vg_hp.add([v.index], t_hp / s_tot, 'REPLACE')
    elif p.z >= 0.85:
        vg_hp.add([v.index], 1.0, 'REPLACE')
    else:
        # Skirt hem smoothly splits left/right leg blend near thighs/knees so walk strides drape gracefully!
        lr = max(0.0, min(1.0, (p.x + 0.08) / 0.16))
        if p.z >= 0.48:
            t_leg = (0.85 - p.z) / 0.37 * 0.65
            vg_hp.add([v.index], 1.0 - t_leg, 'REPLACE')
            vg_lu.add([v.index], t_leg * lr, 'REPLACE')
            vg_ru.add([v.index], t_leg * (1.0 - lr), 'REPLACE')
        else:
            t_shin = (0.48 - p.z) / 0.42 * 0.55
            vg_lu.add([v.index], (0.65 - t_shin * 0.5) * lr, 'REPLACE')
            vg_ru.add([v.index], (0.65 - t_shin * 0.5) * (1.0 - lr), 'REPLACE')
            vg_ll.add([v.index], t_shin * 0.5 * lr, 'REPLACE')
            vg_rl.add([v.index], t_shin * 0.5 * (1.0 - lr), 'REPLACE')
            vg_hp.add([v.index], 0.35, 'REPLACE')

# 2. FITTED FULL SLEEVES + ORNATE GOLD EMBROIDERED CUFFS (left & right!)
def build_sleeve(side, b_sh, b_el, b_wr, upper_vg, fore_vg):
    p_sh = amw @ arm.data.bones[b_sh].head_local
    p_el = amw @ arm.data.bones[b_el].head_local
    p_wr = amw @ arm.data.bones[b_wr].head_local
    # Sleeve tube from shoulder to cuff start (82% of forearm)
    pts = [
        (p_sh, 0.064),
        (p_sh.lerp(p_el, 0.5), 0.056),
        (p_el, 0.051),
        (p_el.lerp(p_wr, 0.5), 0.044),
        (p_el.lerp(p_wr, 0.68), 0.038),
        (p_el.lerp(p_wr, 0.96), 0.035),
    ]
    bm_s = bmesh.new()
    # Smooth rounded shoulder cap so sleeves blend seamlessly onto the bodice!
    ret_cap = bmesh.ops.create_uvsphere(bm_s, u_segments=14, v_segments=10, radius=0.063)
    bmesh.ops.translate(bm_s, verts=ret_cap['verts'], vec=p_sh)
    uv_s = bm_s.loops.layers.uv.new('UVMap')
    n_seg = 16
    s_rings = []
    for k, (pt, rad) in enumerate(pts):
        d_vec = (p_wr - p_sh).normalized()
        up = Vector((0, 0, 1))
        side_v = d_vec.cross(up).normalized()
        up_v = side_v.cross(d_vec).normalized()
        ring = []
        for i in range(n_seg):
            a = 2.0 * math.pi * i / n_seg
            ring.append(bm_s.verts.new(pt + (side_v * math.cos(a) + up_v * math.sin(a)) * rad))
        s_rings.append(ring)
    for k in range(len(s_rings) - 1):
        r0, r1 = s_rings[k], s_rings[k + 1]
        is_cuff = (k >= 4)
        for i in range(n_seg):
            inext = (i + 1) % n_seg
            f = bm_s.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
            f.material_index = 1 if is_cuff else 0
            u0, u1 = i / n_seg, (i + 1) / n_seg
            v0, v1 = (0.0, 1.0) if is_cuff else (k / 4.0, (k + 1) / 4.0)
            for loop, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                loop[uv_s].uv = uv
    so = make_obj_from_bm(bm_s, f'Anarkali_Sleeve_{side}', mat_dress)
    so.data.materials.append(mat_cuff)
    vu = so.vertex_groups.new(name=upper_vg)
    vf = so.vertex_groups.new(name=fore_vg)
    for v in so.data.vertices:
        dist_sh = (v.co - p_sh).length
        dist_tot = (p_wr - p_sh).length
        if dist_sh < dist_tot * 0.44:
            vu.add([v.index], 1.0, 'REPLACE')
        elif dist_sh < dist_tot * 0.56:
            t = (dist_sh - dist_tot * 0.44) / (dist_tot * 0.12)
            vu.add([v.index], 1.0 - t, 'REPLACE')
            vf.add([v.index], t, 'REPLACE')
        else:
            vf.add([v.index], 1.0, 'REPLACE')

build_sleeve('L', 'LeftArm_013',  'LeftForeArm_014',  'LeftHand_017',  'LeftArm_013',  'LeftForeArm_014')
build_sleeve('R', 'RightArm_039', 'RightForeArm_040', 'RightHand_043', 'RightArm_039', 'RightForeArm_040')

# 3. GOLD-EMBROIDERED LEFT-SHOULDER DUPATTA (draped cleanly front & back over left shoulder down to mid-calf!)
bm_d = bmesh.new()
uv_d = bm_d.loops.layers.uv.new('UVMap')
# Path along left shoulder (+X ~ +0.115): tightly draped over shoulder & flowing front/back!
dup_spine = [
    (0.14, -0.265, 0.36, 0.165),
    (0.14, -0.230, 0.56, 0.155),
    (0.13, -0.185, 0.78, 0.145),
    (0.12, -0.145, 0.99, 0.125),
    (0.11, -0.122, 1.19, 0.105),
    (0.105, -0.045, 1.355, 0.088),
    (0.105,  0.045, 1.355, 0.092),
    (0.115,  0.115, 1.19, 0.115),
    (0.125,  0.155, 0.96, 0.135),
    (0.135,  0.195, 0.74, 0.150),
    (0.14,  0.235, 0.54, 0.160),
    (0.14,  0.268, 0.35, 0.170),
]
W_SEGS = 6
d_rows = []
for ri, (cx, cy, cz, hw) in enumerate(dup_spine):
    row = []
    for wi in range(W_SEGS + 1):
        u = wi / W_SEGS - 0.5
        wave = math.sin(wi * 1.6 + ri * 0.5) * 0.008
        row.append(bm_d.verts.new((cx + u * hw, cy + wave * (1 if cy > 0 else -1), cz)))
    d_rows.append(row)
for ri in range(len(d_rows) - 1):
    # Scale V symmetrically from bottom front (0) -> shoulder (0.5) -> bottom back (1.0)
    # so floral motifs stay crisp, natural & round without vertical stretching!
    v0 = ri / (len(d_rows) - 1)
    v1 = (ri + 1) / (len(d_rows) - 1)
    # Flip front half vs back half cleanly so gold scalloped edge lands on BOTH bottom ends!
    if ri < 6:
        vv0 = 0.98 - (ri / 5.5) * 0.85
        vv1 = 0.98 - ((ri + 1) / 5.5) * 0.85
    else:
        vv0 = 0.13 + ((ri - 6) / 5.0) * 0.85
        vv1 = 0.13 + ((ri - 5) / 5.0) * 0.85
    vv0 = max(0.02, min(0.99, vv0))
    vv1 = max(0.02, min(0.99, vv1))
    for wi in range(W_SEGS):
        u0 = wi / W_SEGS
        u1 = (wi + 1) / W_SEGS
        f = bm_d.faces.new((d_rows[ri][wi], d_rows[ri][wi+1], d_rows[ri+1][wi+1], d_rows[ri+1][wi]))
        for loop, uv in zip(f.loops, ((u0, vv0), (u1, vv0), (u1, vv1), (u0, vv1))):
            loop[uv_d].uv = uv
# Give subtle 3mm thickness via solidify modifier applied so both front & back look crisp in WebGL!
dup_obj = make_obj_from_bm(bm_d, 'Anarkali_Dupatta', mat_dupatta)
sol = dup_obj.modifiers.new('Sol', 'SOLIDIFY')
sol.thickness = 0.004
bpy.ops.object.select_all(action='DESELECT')
dup_obj.select_set(True)
bpy.context.view_layer.objects.active = dup_obj
bpy.ops.object.modifier_apply(modifier=sol.name)

vg_dsp2 = dup_obj.vertex_groups.new(name='Spine2_04')
vg_dhp  = dup_obj.vertex_groups.new(name='Hips_01')
for v in dup_obj.data.vertices:
    t = max(0.0, min(1.0, (v.co.z - 0.72) / 0.48))
    vg_dsp2.add([v.index], t, 'REPLACE')
    vg_dhp.add([v.index], 1.0 - t, 'REPLACE')

# 4. Tiny maroon forehead Bindi & Gold Jhumka earrings
o9 = bpy.data.objects['Object_9']
ws9 = [o9.matrix_world @ v.co for v in o9.data.vertices]
def attach_single(obj, bone_name):
    obj.parent = arm
    obj.matrix_parent_inverse = arm.matrix_world.inverted()
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
    mod = obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm

brow = [p for p in ws9 if abs(p.x) < 0.015 and 1.475 < p.z < 1.515 and p.y < -0.04]
if brow:
    brow.sort(key=lambda p: p.y)
    bp = brow[0]
    bmb = bmesh.new()
    bmesh.ops.create_uvsphere(bmb, u_segments=8, v_segments=6, radius=0.0028)
    for v in bmb.verts: v.co.y *= 0.35
    bmesh.ops.translate(bmb, verts=bmb.verts[:], vec=(0.0, bp.y - 0.0012, bp.z))
    meb = bpy.data.meshes.new('Anarkali_Bindi'); bmb.to_mesh(meb); bmb.free()
    bi = bpy.data.objects.new('Anarkali_Bindi', meb)
    bpy.context.collection.objects.link(bi); bi.data.materials.append(mat_bindi)
    attach_single(bi, 'Head_08')

for side, sx in [('L', +1), ('R', -1)]:
    ear = [p for p in ws9 if (p.x > 0.055 if sx > 0 else p.x < -0.055) and 1.43 < p.z < 1.475]
    if ear:
        ear.sort(key=lambda p: (-p.x if sx > 0 else p.x))
        ep = ear[0]
        bmj = bmesh.new()
        bmesh.ops.create_cone(bmj, cap_ends=True, segments=12, radius1=0.0082, radius2=0.0026, depth=0.016)
        bmesh.ops.translate(bmj, verts=bmj.verts[:], vec=(0, 0, -0.011))
        mej = bpy.data.meshes.new(f'Anarkali_Jhumka_{side}'); bmj.to_mesh(mej); bmj.free()
        for p in mej.polygons: p.use_smooth = True
        j = bpy.data.objects.new(f'Anarkali_Jhumka_{side}', mej)
        bpy.context.collection.objects.link(j); j.location = (ep.x + sx*0.003, ep.y, ep.z - 0.006)
        j.data.materials.append(mat_gold)
        attach_single(j, 'Head_08')

# 5. Subtle 4 tiny gold front bodice buttons! (Translate ONLY each sphere's own verts!)
bm_btn = bmesh.new()
for zi in (1.21, 1.175, 1.14, 1.105):
    cand = [p for p in ws_b if abs(p.x) < 0.02 and abs(p.z - zi) < 0.025 and p.y < -0.04]
    by = min(p.y for p in cand) - 0.028 if cand else -0.108
    ret = bmesh.ops.create_uvsphere(bm_btn, u_segments=8, v_segments=6, radius=0.0042)
    bmesh.ops.translate(bm_btn, verts=ret['verts'], vec=(0.0, by, zi))
me_btn = bpy.data.meshes.new('Anarkali_Buttons'); bm_btn.to_mesh(me_btn); bm_btn.free()
btn = bpy.data.objects.new('Anarkali_Buttons', me_btn)
bpy.context.collection.objects.link(btn); btn.data.materials.append(mat_gold)
attach_single(btn, 'Spine2_04')

# 6. Bake Idle, Walk (graceful flowing gown stride!), Sit
bpy.context.scene.render.fps = 24
if arm.animation_data is None: arm.animation_data_create()
for a in list(bpy.data.actions): bpy.data.actions.remove(a, do_unlink=True)
x_ax, y_ax, z_ax = Vector((1,0,0)), Vector((0,1,0)), Vector((0,0,1))

def clear_pose():
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1,0,0,0)
        pb.location = (0,0,0)
    bpy.context.view_layer.update()

def rot_w(bn, ax, deg):
    pb = arm.pose.bones.get(bn)
    if not pb: return
    pb.rotation_mode = 'QUATERNION'
    b_w3 = (amw @ pb.matrix).to_3x3().normalized()
    R_w = Quaternion(Vector(ax).normalized(), math.radians(deg)).to_matrix()
    delta = b_w3.transposed() @ (R_w @ b_w3)
    pb.rotation_quaternion = (pb.rotation_quaternion.to_matrix() @ delta).to_quaternion()
    bpy.context.view_layer.update()

def hips_dz(dz):
    pb = arm.pose.bones['Hips_01']
    b_rest_w = amw @ pb.bone.matrix_local
    pb.location = b_rest_w.to_3x3().inverted() @ Vector((0,0,dz))
    bpy.context.view_layer.update()

l_arm_dir = ((amw @ arm.data.bones['LeftForeArm_014'].head_local) - (amw @ arm.data.bones['LeftArm_013'].head_local)).normalized()
drop_to_a = max(0.0, math.degrees(math.acos(max(-1, min(1, l_arm_dir.dot(Vector((0,0,-1))))))) - 19.0)

KEY_BONES = [
    'Hips_01','Spine_02','Spine1_03','Spine2_04','Neck_05','Head_08',
    'LeftShoulder_012','LeftArm_013','LeftForeArm_014','LeftHand_017',
    'RightShoulder_038','RightArm_039','RightForeArm_040','RightHand_043',
    'LeftUpLeg_063','LeftLeg_064','LeftFoot_065',
    'RightUpLeg_068','RightLeg_069','RightFoot_070',
]
def key_f(f):
    for bn in KEY_BONES:
        pb = arm.pose.bones.get(bn)
        if pb:
            pb.keyframe_insert(data_path='rotation_quaternion', frame=f)
            if bn == 'Hips_01': pb.keyframe_insert(data_path='location', frame=f)

act_idle = bpy.data.actions.new('Idle'); act_idle.use_fake_user = True; arm.animation_data.action = act_idle
for f in (1, 13, 25, 37, 49):
    clear_pose()
    t = (f-1)/48.0 * 2.0 * math.pi; br = math.sin(t)
    rot_w('LeftArm_013', y_ax, drop_to_a + br * 0.8); rot_w('LeftForeArm_014', x_ax, -10)
    rot_w('RightArm_039', y_ax, -drop_to_a - br * 0.8); rot_w('RightForeArm_040', x_ax, -10)
    rot_w('Spine1_03', x_ax, br * 1.1); rot_w('Head_08', z_ax, math.sin(t*0.5)*1.5)
    hips_dz(br * 0.003); key_f(f)

act_walk = bpy.data.actions.new('Walk'); act_walk.use_fake_user = True; arm.animation_data.action = act_walk
for i in range(9):
    f = 1 + i*3; clear_pose()
    ph = (i/8.0)*2.0*math.pi; s = math.sin(ph); c = math.cos(ph)
    hips_dz(-abs(s)*0.016 + 0.004)
    rot_w('Hips_01', z_ax, s*5.0); rot_w('Spine1_03', z_ax, -s*5.5); rot_w('Spine1_03', x_ax, -2.5)
    l_th = -s*22; r_th = s*22
    l_kn = max(0, s*16 + max(0,-c)*20); r_kn = max(0, -s*16 + max(0,c)*20)
    rot_w('LeftUpLeg_063', x_ax, l_th); rot_w('LeftLeg_064', x_ax, l_kn); rot_w('LeftFoot_065', x_ax, -l_th*0.3 - l_kn*0.2)
    rot_w('RightUpLeg_068', x_ax, r_th); rot_w('RightLeg_069', x_ax, r_kn); rot_w('RightFoot_070', x_ax, -r_th*0.3 - r_kn*0.2)
    rot_w('LeftArm_013', y_ax, drop_to_a); rot_w('LeftArm_013', x_ax, s*18); rot_w('LeftForeArm_014', x_ax, -14 - max(0,-s)*12)
    rot_w('RightArm_039', y_ax, -drop_to_a); rot_w('RightArm_039', x_ax, -s*18); rot_w('RightForeArm_040', x_ax, -14 - max(0,s)*12)
    key_f(f)

act_sit = bpy.data.actions.new('Sit'); act_sit.use_fake_user = True; arm.animation_data.action = act_sit
for f in (1, 13, 25):
    clear_pose(); t = (f-1)/24.0*2.0*math.pi; b = math.sin(t)
    hips_dz(-0.345)
    rot_w('LeftUpLeg_063', x_ax, -82); rot_w('LeftLeg_064', x_ax, 82)
    rot_w('RightUpLeg_068', x_ax, -82); rot_w('RightLeg_069', x_ax, 82)
    rot_w('Spine1_03', x_ax, -4.0 + b*0.8)
    rot_w('LeftArm_013', y_ax, drop_to_a - 6); rot_w('LeftArm_013', x_ax, -28); rot_w('LeftForeArm_014', x_ax, -46)
    rot_w('RightArm_039', y_ax, -(drop_to_a - 6)); rot_w('RightArm_039', x_ax, -28); rot_w('RightForeArm_040', x_ax, -46)
    key_f(f)

for tr in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(tr)
for act in (act_idle, act_walk, act_sit):
    tr = arm.animation_data.nla_tracks.new(); tr.name = act.name
    tr.strips.new(act.name, 1, act).action = act

# 7. Fold weights to 20 core bones + lightweight decimation so Anarkali loads FAST!
CORE_BONES = set(KEY_BONES)
def anc(bn):
    b = arm.data.bones.get(bn)
    while b:
        if b.name in CORE_BONES: return b.name
        b = b.parent
    return 'Hips_01'

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for obj in meshes:
    vgs = obj.vertex_groups
    rm = {vg.index: anc(vg.name) for vg in vgs if vg.name not in CORE_BONES}
    if rm:
        for tgt in set(rm.values()):
            if tgt not in vgs: vgs.new(name=tgt)
        accum = {}
        for v in obj.data.vertices:
            for g in v.groups:
                if g.group in rm and g.weight > 1e-4:
                    k = (v.index, rm[g.group])
                    accum[k] = accum.get(k, 0.0) + g.weight
        for (vi, tgt), w in accum.items():
            vg = vgs[tgt]
            ow = sum(g.weight for g in obj.data.vertices[vi].groups if g.group == vg.index)
            vg.add([vi], min(1.0, ow + w), 'REPLACE')
        for vg in [g for g in list(vgs) if g.name not in CORE_BONES]: vgs.remove(vg)

for nm, r in {'Object_16': 0.30, 'Object_14': 0.25, 'Object_15': 0.25, 'Object_8': 0.35}.items():
    o = bpy.data.objects.get(nm)
    if not o or o.type != 'MESH': continue
    if o.data.shape_keys: o.shape_key_clear()
    bpy.ops.object.select_all(action='DESELECT')
    o.hide_set(False); o.select_set(True); bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new('Dec', 'DECIMATE'); mod.ratio = r
    bpy.ops.object.modifier_apply(modifier=mod.name)

bpy.ops.object.select_all(action='DESELECT')
arm.hide_set(False); arm.hide_viewport = False; arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for b in list(arm.data.edit_bones):
    if b.name in CORE_BONES and b.parent and b.parent.name not in CORE_BONES:
        p = b.parent
        while p and p.name not in CORE_BONES: p = p.parent
        b.parent = p
for b in list(arm.data.edit_bones):
    if b.name not in CORE_BONES: arm.data.edit_bones.remove(b)
bpy.ops.object.mode_set(mode='OBJECT')
for act in bpy.data.actions:
    for fc in list(act.fcurves):
        if fc.data_path.startswith('pose.bones["'):
            bn = fc.data_path.split('pose.bones["')[1].split('"]')[0]
            if bn not in CORE_BONES: act.fcurves.remove(fc)

arm.animation_data.action = act_idle
bpy.context.scene.frame_set(1)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
print("Saved Anarkali master:", out_blend)

# Render Front, Back, Side checks
bpy.context.scene.render.engine = 'BLENDER_EEVEE_NEXT'
bpy.context.scene.render.resolution_x = 512
bpy.context.scene.render.resolution_y = 640
cam = bpy.data.objects.get('Cam_Front')
for fn, loc in [('anarkali_front.png', (0,-3.1,0.85)), ('anarkali_back.png', (0,3.1,0.85)), ('anarkali_side.png', (3.0,0,0.85))]:
    cam.location = loc
    cam.rotation_euler = (Vector((0,0,0.82)) - cam.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = os.path.join(render_dir, fn)
    bpy.ops.render.render(write_still=True)

# Clean empty nodes, join non-hair into 1 mesh, export compact GLB!
for m in bpy.data.materials:
    if not m or not m.use_nodes: continue
    for n in list(m.node_tree.nodes):
        if n.type == 'TEX_IMAGE' and n.image is None: m.node_tree.nodes.remove(n)

for o in meshes:
    if o.data.shape_keys: o.shape_key_clear()
    if o.data.uv_layers: o.data.uv_layers[0].name = 'UVMap'

non_hair = [o for o in meshes if o.name != 'Object_16']
tgt = dress_obj
tgt.name = 'Anarkali_Body_Fast'
bpy.ops.object.select_all(action='DESELECT')
for o in non_hair: o.hide_set(False); o.select_set(True)
bpy.context.view_layer.objects.active = tgt
bpy.ops.object.join()

arm.animation_data.action = None
for tr in arm.animation_data.nla_tracks: tr.mute = False
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True); tgt.select_set(True)
hair_o = bpy.data.objects.get('Object_16')
if hair_o: hair_o.select_set(True)
bpy.context.view_layer.objects.active = arm

bpy.ops.export_scene.gltf(
    filepath=glb_out,
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='AUTO',
    export_skins=True,
    export_animations=True,
    export_animation_mode='NLA_TRACKS',
    export_nla_strips=True,
    export_optimize_animation_size=True,
    export_lights=False,
    export_cameras=False,
)

with open(glb_out, 'rb') as f:
    magic, ver, length = struct.unpack('<III', f.read(12))
    cl, ct = struct.unpack('<II', f.read(8))
    gltf = json.loads(f.read(cl).decode('utf-8'))
imgs = gltf.get('images', []); texs = gltf.get('textures', []); bvs = gltf.get('bufferViews', [])
dang = sum(1 for t in texs if t.get('source') is None or t['source'] >= len(imgs))
dang += sum(1 for im in imgs if im.get('bufferView') is not None and im['bufferView'] >= len(bvs))
tris = sum(gltf['accessors'][p['indices']]['count']//3 for m in gltf.get('meshes',[]) for p in m.get('primitives',[]) if p.get('indices') is not None)
print("=== ANARKALI GLB VALIDATION ===")
print(f"Size: {os.path.getsize(glb_out):,} bytes ({os.path.getsize(glb_out)/1024/1024:.2f} MB)")
print(f"Meshes: {len(gltf.get('meshes',[]))}, Total tris: {tris:,}, Dangling: {dang}")
print(f"Joints: {[len(s.get('joints',[])) for s in gltf.get('skins',[])]}, Anims: {[a.get('name') for a in gltf.get('animations',[])]}")
