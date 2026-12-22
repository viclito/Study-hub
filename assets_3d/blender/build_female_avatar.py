"""
Native Blender 4.5 LTS Python (bpy) builder — Refined Pass 2.
Fixes from Pass 1 visual audit:
  1. Rounded soft layered bob silhouette (no pointy crown peak, wide curtain bangs exposing eyes/brows).
  2. Face features seated cleanly ON the outer face contour (eyes, brows, lashes, nose, rose lips #C97B72).
  3. Balanced AgX studio lighting (warm peach skin #F0CBB4, zero blown-out white clipping).
  4. Flush jacket waist/yoke seam, tucked brass zippers, larger sleeve utility pocket on outer arm.
  5. Seamless pelvis->thigh blend & flush stacked sneaker sole/midsole/upper.
  6. Slightly fuller cheeks & shorter natural neck matching the turnaround sheet.
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector

BASE_DIR = r"d:\Berglin\Websites\study-hub\assets_3d\blender"
REFS_DIR = os.path.join(BASE_DIR, "refs")
RENDERS_DIR = os.path.join(BASE_DIR, "renders")
MODELS_DIR = r"d:\Berglin\Websites\study-hub\client-3d\public\models"
os.makedirs(RENDERS_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h: str, alpha: float = 1.0):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def make_pbr_mat(name: str, hex_color: str, roughness: float = 0.55,
                 metallic: float = 0.0, coat: float = 0.0,
                 subsurface: float = 0.0, specular: float = 0.45,
                 sheen: float = 0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_rgba(hex_color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if "Coat Weight" in bsdf.inputs and coat > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.28
    if "Subsurface Weight" in bsdf.inputs and subsurface > 0.0:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.006
    if "Sheen Weight" in bsdf.inputs and sheen > 0.0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    mat.diffuse_color = hex_rgba(hex_color)
    return mat


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    def new_col(name):
        c = bpy.data.collections.new(name)
        scene.collection.children.link(c)
        return c

    return (
        scene,
        new_col("References"),
        new_col("Avatar_Geometry"),
        new_col("Rig"),
        new_col("Studio"),
    )


def link_only(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def smooth_shade(obj):
    if obj.type != "MESH":
        return
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()


def add_subsurf(obj, levels=2, render_levels=2):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = render_levels
    return mod


def assign_mat_and_vgroup(obj, mat, vgroup_name=None):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    if vgroup_name:
        vg = obj.vertex_groups.get(vgroup_name) or obj.vertex_groups.new(name=vgroup_name)
        vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")


def setup_references(col):
    specs = [
        ("Ref_Front", "front.png", (0.0, 0.9, 0.825), (math.pi / 2, 0.0, 0.0), 1.68),
        ("Ref_Side",  "side.png",  (0.9, 0.0, 0.825), (math.pi / 2, 0.0, math.pi / 2), 1.68),
        ("Ref_Back",  "back.png",  (0.0, -0.9, 0.825), (math.pi / 2, 0.0, math.pi), 1.68),
    ]
    for name, fname, loc, rot, size in specs:
        fpath = os.path.join(REFS_DIR, fname)
        if not os.path.exists(fpath):
            continue
        empty = bpy.data.objects.new(name, None)
        empty.empty_display_type = "IMAGE"
        empty.data = bpy.data.images.load(fpath)
        empty.empty_display_size = size
        empty.location = loc
        empty.rotation_euler = rot
        empty.color = (1.0, 1.0, 1.0, 0.35)
        empty.use_empty_image_alpha = True
        empty.hide_render = True
        link_only(empty, col)


def create_loft_mesh(name, rings_spec, mat, col, closed_top=True, closed_bottom=True,
                     subsurf=1, vgroup=None):
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in rpts] for rpts in rings_spec]
    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    if closed_bottom:
        c = sum((v.co for v in rings[0]), Vector()) / n
        cv = bm.verts.new(c)
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((rings[0][jn], rings[0][j], cv))
    if closed_top:
        c = sum((v.co for v in rings[-1]), Vector()) / n
        cv = bm.verts.new(c)
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((rings[-1][j], rings[-1][jn], cv))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    link_only(obj, col)
    smooth_shade(obj)
    assign_mat_and_vgroup(obj, mat, vgroup)
    if subsurf > 0:
        add_subsurf(obj, levels=subsurf, render_levels=subsurf)
    return obj


def ellipse_ring(z, rx, ry, cx=0.0, cy=0.0, n=32, front_pinch=0.0, front_bulge=0.0):
    pts = []
    for i in range(n):
        a = 2.0 * math.pi * i / n
        ca, sa = math.cos(a), math.sin(a)
        x = cx + rx * ca
        y = cy + ry * sa
        if sa < 0:
            x *= (1.0 - front_pinch * (-sa))
            y -= front_bulge * ((-sa) ** 2)
        pts.append((x, y, z))
    return pts


def rrect_ring(z, hx, hy, cx=0.0, cy=0.0, n=28, p=0.48):
    pts = []
    for i in range(n):
        a = 2.0 * math.pi * i / n
        ca, sa = math.cos(a), math.sin(a)
        sx = 1.0 if ca >= 0 else -1.0
        sy = 1.0 if sa >= 0 else -1.0
        pts.append((cx + sx * hx * (abs(ca) ** p), cy + sy * hy * (abs(sa) ** p), z))
    return pts


def arc_strip_ring(z, r_in, r_out, a0, a1, cx=0.0, cy=0.0, n=24,
                   wave_amp=0.0, wave_freq=5.0, wave_phase=0.0):
    pts = []
    for i in range(n + 1):
        t = i / n
        a = a0 + (a1 - a0) * t
        w = wave_amp * math.sin(wave_freq * math.pi * t + wave_phase)
        pts.append((cx + (r_out + w) * math.sin(a), cy + (r_out + w) * math.cos(a), z))
    for i in range(n, -1, -1):
        t = i / n
        a = a0 + (a1 - a0) * t
        pts.append((cx + r_in * math.sin(a), cy + r_in * math.cos(a), z))
    return pts


def create_sweep_tube(name, center_pts, radii, mat, col, segs=18, scale_y=1.0,
                      closed_ends=True, subsurf=1, vgroup=None):
    rings = []
    n_pts = len(center_pts)
    prev_n = Vector((0.0, 1.0, 0.0))
    for idx, p in enumerate(center_pts):
        pv = Vector(p)
        if idx == 0:
            tangent = (Vector(center_pts[1]) - pv).normalized()
        elif idx == n_pts - 1:
            tangent = (pv - Vector(center_pts[-2])).normalized()
        else:
            tangent = (Vector(center_pts[idx + 1]) - Vector(center_pts[idx - 1])).normalized()
        ref = prev_n - tangent * prev_n.dot(tangent)
        if ref.length < 1e-4:
            alt = Vector((1.0, 0.0, 0.0)) if abs(tangent.x) < 0.8 else Vector((0.0, 0.0, 1.0))
            ref = alt - tangent * alt.dot(tangent)
        ref.normalize()
        binorm = tangent.cross(ref).normalized()
        prev_n = ref
        rx, ry = (radii[idx], radii[idx] * scale_y) if isinstance(radii[idx], (int, float)) else radii[idx]
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            offset = binorm * (rx * math.cos(ang)) + ref * (ry * math.sin(ang))
            ring.append(tuple(pv + offset))
        rings.append(ring)
    return create_loft_mesh(name, rings, mat, col, closed_top=closed_ends,
                            closed_bottom=closed_ends, subsurf=subsurf, vgroup=vgroup)


def create_beveled_panel(name, size, loc, rot_deg, mat, col, bevel_width=0.004,
                         bevel_segs=2, subsurf=1, vgroup=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel_width > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_width, segments=bevel_segs,
                        profile=0.5, affect="EDGES", clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    link_only(obj, col)
    smooth_shade(obj)
    assign_mat_and_vgroup(obj, mat, vgroup)
    if subsurf > 0:
        add_subsurf(obj, levels=subsurf, render_levels=subsurf)
    return obj


# Exact head surface Y helper so eyes, brows, lashes, nose & lips hug the face FLUSH!
def face_surface_y(x, z):
    # Linear interpolation of our head loft stations (front = -Y)
    # stations: (z, rx, ry, cy)
    stations = [
        (1.425, 0.022, 0.022, -0.044),
        (1.440, 0.044, 0.048, -0.032),
        (1.460, 0.062, 0.068, -0.018),
        (1.488, 0.075, 0.082, -0.009),
        (1.520, 0.083, 0.090, -0.003),
        (1.552, 0.086, 0.095,  0.001),
        (1.585, 0.085, 0.096,  0.004),
        (1.618, 0.079, 0.091,  0.006),
        (1.645, 0.062, 0.074,  0.008),
    ]
    for i in range(len(stations) - 1):
        z0, rx0, ry0, cy0 = stations[i]
        z1, rx1, ry1, cy1 = stations[i + 1]
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            rx = rx0 + (rx1 - rx0) * t
            ry = ry0 + (ry1 - ry0) * t
            cy = cy0 + (cy1 - cy0) * t
            frac = min(0.98, abs(x) / max(rx, 1e-4))
            return cy - ry * math.sqrt(max(0.0, 1.0 - frac * frac))
    return -0.085


# ---------------------------------------------------------------------------
# 2. Stylized Organic Face, Head & Neck
# ---------------------------------------------------------------------------
def build_head_and_face(col, mats):
    # Neck — shorter, graceful natural female proportions matching turnaround
    neck_rings = [
        ellipse_ring(1.315, 0.060, 0.055, 0.0, 0.008, 28),
        ellipse_ring(1.355, 0.048, 0.045, 0.0, 0.006, 28),
        ellipse_ring(1.395, 0.044, 0.043, 0.0, 0.002, 28),
        ellipse_ring(1.432, 0.046, 0.045, 0.0, -0.002, 28),
        ellipse_ring(1.462, 0.050, 0.048, 0.0, -0.004, 28),
    ]
    create_loft_mesh("Body_Neck", neck_rings, mats["skin"], col, subsurf=2, vgroup="Neck")

    # Soft, appealing oval head matching turnaround front & side close-ups
    head_rings = [
        ellipse_ring(1.425, 0.022, 0.022, 0.0, -0.044, 36),
        ellipse_ring(1.440, 0.044, 0.048, 0.0, -0.032, 36, front_pinch=0.14),
        ellipse_ring(1.460, 0.062, 0.068, 0.0, -0.018, 36, front_pinch=0.10),
        ellipse_ring(1.488, 0.075, 0.082, 0.0, -0.009, 36, front_pinch=0.04),
        ellipse_ring(1.520, 0.083, 0.090, 0.0, -0.003, 36),
        ellipse_ring(1.552, 0.086, 0.095, 0.0,  0.001, 36),
        ellipse_ring(1.585, 0.085, 0.096, 0.0,  0.004, 36),
        ellipse_ring(1.618, 0.079, 0.091, 0.0,  0.006, 36),
        ellipse_ring(1.645, 0.062, 0.074, 0.0,  0.008, 36),
        ellipse_ring(1.662, 0.038, 0.045, 0.0,  0.008, 36),
        ellipse_ring(1.668, 0.016, 0.020, 0.0,  0.008, 36),
    ]
    create_loft_mesh("Body_Head", head_rings, mats["skin"], col, subsurf=2, vgroup="Head")

    # Delicate sculpted nose positioned right on face_surface_y
    ny_tip = face_surface_y(0.0, 1.500)
    nose_rings = [
        ellipse_ring(1.494, 0.009, 0.010, 0.0, ny_tip + 0.003, 18),
        ellipse_ring(1.502, 0.011, 0.015, 0.0, ny_tip - 0.005, 18, front_bulge=0.003),
        ellipse_ring(1.512, 0.008, 0.013, 0.0, ny_tip - 0.003, 18),
        ellipse_ring(1.528, 0.006, 0.008, 0.0, face_surface_y(0.0, 1.528) + 0.002, 18),
        ellipse_ring(1.542, 0.005, 0.006, 0.0, face_surface_y(0.0, 1.542) + 0.004, 18),
    ]
    create_loft_mesh("Face_Nose", nose_rings, mats["skin"], col, subsurf=2, vgroup="Head")

    # Ears
    for side, s in (("L", -1.0), ("R", 1.0)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.018,
                                             location=(s * 0.084, 0.008, 1.522))
        ear = bpy.context.active_object
        ear.name = f"Face_Ear_{side}"
        ear.scale = (0.42, 0.72, 1.15)
        ear.rotation_euler = (math.radians(-6), 0.0, math.radians(s * 12))
        link_only(ear, col)
        smooth_shade(ear)
        assign_mat_and_vgroup(ear, mats["skin"], "Head")
        add_subsurf(ear, 1, 1)

    # Almond eyes (#3B2A22) seated precisely ON face_surface_y!
    for side, s in (("L", -1.0), ("R", 1.0)):
        ex = s * 0.032
        ez = 1.530
        sy = face_surface_y(ex, ez)

        # Crisp almond sclera sitting cleanly on face curve
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.0175,
                                             location=(ex, sy - 0.001, ez))
        sclera = bpy.context.active_object
        sclera.name = f"Face_Eye_Sclera_{side}"
        sclera.scale = (1.22, 0.30, 0.56)
        sclera.rotation_euler = (0.0, math.radians(s * -4), math.radians(s * -18))
        link_only(sclera, col)
        smooth_shade(sclera)
        assign_mat_and_vgroup(sclera, mats["sclera"], "Head")

        # Warm dark brown iris (#3B2A22)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.0098,
                                             location=(ex, sy - 0.0056, ez - 0.0005))
        iris = bpy.context.active_object
        iris.name = f"Face_Eye_Iris_{side}"
        iris.scale = (1.02, 0.28, 0.92)
        iris.rotation_euler = (0.0, 0.0, math.radians(s * -18))
        link_only(iris, col)
        smooth_shade(iris)
        assign_mat_and_vgroup(iris, mats["eye_brown"], "Head")

        # Pupil
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.0050,
                                             location=(ex, sy - 0.0074, ez - 0.0005))
        pupil = bpy.context.active_object
        pupil.name = f"Face_Eye_Pupil_{side}"
        pupil.scale = (0.95, 0.22, 0.95)
        pupil.rotation_euler = (0.0, 0.0, math.radians(s * -18))
        link_only(pupil, col)
        smooth_shade(pupil)
        assign_mat_and_vgroup(pupil, mats["pupil"], "Head")

        # Bright catchlight dot
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.0022,
                                             location=(ex + s * 0.0022 + 0.001, sy - 0.0085, ez + 0.0028))
        catch = bpy.context.active_object
        catch.name = f"Face_Eye_Catchlight_{side}"
        link_only(catch, col)
        smooth_shade(catch)
        assign_mat_and_vgroup(catch, mats["catchlight"], "Head")

        # Curved dark upper lash line & winged outer corner
        lash_pts = [
            (s * 0.015, face_surface_y(s * 0.015, ez - 0.001) - 0.0025, ez - 0.001),
            (s * 0.025, face_surface_y(s * 0.025, ez + 0.007) - 0.0050, ez + 0.0075),
            (s * 0.038, face_surface_y(s * 0.038, ez + 0.008) - 0.0050, ez + 0.0080),
            (s * 0.052, face_surface_y(s * 0.052, ez + 0.002) - 0.0020, ez + 0.0025),
        ]
        create_sweep_tube(f"Face_Eyelash_{side}", lash_pts,
                          [0.0014, 0.0028, 0.0030, 0.0018], mats["lash"], col,
                          segs=10, scale_y=0.75, subsurf=1, vgroup="Head")

        # Soft crease above eye
        crease_pts = [
            (s * 0.018, face_surface_y(s * 0.018, ez + 0.012) - 0.002, ez + 0.012),
            (s * 0.033, face_surface_y(s * 0.033, ez + 0.016) - 0.003, ez + 0.016),
            (s * 0.048, face_surface_y(s * 0.048, ez + 0.012) - 0.002, ez + 0.012),
        ]
        create_sweep_tube(f"Face_Eyelid_Crease_{side}", crease_pts,
                          [0.0008, 0.0011, 0.0008], mats["lip_shadow"], col,
                          segs=8, scale_y=0.65, subsurf=1, vgroup="Head")

        # Softly arched warm brunette eyebrows
        brow_pts = [
            (s * 0.013, face_surface_y(s * 0.013, 1.560) - 0.0025, 1.560),
            (s * 0.029, face_surface_y(s * 0.029, 1.566) - 0.0030, 1.566),
            (s * 0.043, face_surface_y(s * 0.043, 1.565) - 0.0028, 1.565),
            (s * 0.055, face_surface_y(s * 0.055, 1.558) - 0.0020, 1.558),
        ]
        create_sweep_tube(f"Face_Eyebrow_{side}", brow_pts,
                          [0.0028, 0.0036, 0.0030, 0.0014], mats["hair"], col,
                          segs=10, scale_y=0.60, subsurf=1, vgroup="Head")

    # Clean soft cheeks (no sticking-out pink oval discs!)

    # Soft muted rose lips (#C97B72) clearly seated ON outer face surface!
    ly_c = face_surface_y(0.0, 1.468)
    upper_lip_pts = [
        (-0.022, face_surface_y(-0.022, 1.468) - 0.0015, 1.4685),
        (-0.009, face_surface_y(-0.009, 1.471) - 0.0030, 1.4715),
        (0.000, ly_c - 0.0034, 1.4700),
        (0.009, face_surface_y(0.009, 1.471) - 0.0030, 1.4715),
        (0.022, face_surface_y(0.022, 1.468) - 0.0015, 1.4685),
    ]
    create_sweep_tube("Face_Lip_Upper", upper_lip_pts,
                      [0.0018, 0.0040, 0.0036, 0.0040, 0.0018], mats["lips"], col,
                      segs=14, scale_y=0.65, subsurf=2, vgroup="Head")

    lower_lip_pts = [
        (-0.018, face_surface_y(-0.018, 1.466) - 0.0015, 1.466),
        (-0.007, face_surface_y(-0.007, 1.463) - 0.0032, 1.4635),
        (0.000, face_surface_y(0.0, 1.462) - 0.0038, 1.4628),
        (0.007, face_surface_y(0.007, 1.463) - 0.0032, 1.4635),
        (0.018, face_surface_y(0.018, 1.466) - 0.0015, 1.466),
    ]
    create_sweep_tube("Face_Lip_Lower", lower_lip_pts,
                      [0.0016, 0.0042, 0.0048, 0.0042, 0.0016], mats["lips"], col,
                      segs=14, scale_y=0.72, subsurf=2, vgroup="Head")

    part_pts = [
        (-0.020, face_surface_y(-0.020, 1.4675) - 0.0022, 1.4678),
        (0.000, ly_c - 0.0046, 1.4668),
        (0.020, face_surface_y(0.020, 1.4675) - 0.0022, 1.4678),
    ]
    create_sweep_tube("Face_Lip_Line", part_pts, [0.0008, 0.0012, 0.0008],
                      mats["lip_shadow"], col, segs=8, scale_y=0.55, subsurf=1, vgroup="Head")


# ---------------------------------------------------------------------------
# 3. Smooth Layered Shoulder-Length Bob Hair (#4A352A) — ZERO peaks or horns!
# ---------------------------------------------------------------------------
def build_hair(col, mats):
    # Rounded plush hair crown dome hugging the skull closely (high enough to show parted curtain forehead!)
    crown_rings = [
        ellipse_ring(1.592, 0.090, 0.102, 0.0, 0.016, 36),
        ellipse_ring(1.618, 0.096, 0.106, 0.0, 0.012, 36),
        ellipse_ring(1.642, 0.094, 0.104, 0.0, 0.010, 36),
        ellipse_ring(1.662, 0.082, 0.092, 0.0, 0.008, 36),
        ellipse_ring(1.678, 0.058, 0.068, 0.0, 0.008, 36),
        ellipse_ring(1.688, 0.028, 0.034, 0.0, 0.008, 36),
    ]
    create_loft_mesh("Hair_Crown_Dome", crown_rings, mats["hair"], col, subsurf=2, vgroup="Head")

    # Continuous flowing layered bob shell wrapping sides + back down to collar (with soft wavy bottom!)
    back_rings = [
        arc_strip_ring(1.364, 0.044, 0.090, -math.pi * 0.44, math.pi * 0.44, 0.0, 0.026, 26, wave_amp=0.008, wave_freq=5),
        arc_strip_ring(1.400, 0.056, 0.114, -math.pi * 0.56, math.pi * 0.56, 0.0, 0.022, 28, wave_amp=0.010, wave_freq=6),
        arc_strip_ring(1.448, 0.066, 0.120, -math.pi * 0.63, math.pi * 0.63, 0.0, 0.018, 28, wave_amp=0.007, wave_freq=6),
        arc_strip_ring(1.500, 0.074, 0.118, -math.pi * 0.67, math.pi * 0.67, 0.0, 0.014, 28, wave_amp=0.005, wave_freq=5),
        arc_strip_ring(1.554, 0.080, 0.112, -math.pi * 0.70, math.pi * 0.70, 0.0, 0.012, 28, wave_amp=0.004, wave_freq=4),
        arc_strip_ring(1.606, 0.078, 0.106, -math.pi * 0.74, math.pi * 0.74, 0.0, 0.010, 28, wave_amp=0.003, wave_freq=3),
        arc_strip_ring(1.646, 0.064, 0.096, -math.pi * 0.78, math.pi * 0.78, 0.0, 0.008, 26),
    ]
    create_loft_mesh("Hair_Back_Bob", back_rings, mats["hair"], col, subsurf=1, vgroup="Head")

    # Dark inner shadow nape layer for realistic hair depth
    nape_rings = [
        arc_strip_ring(1.352, 0.040, 0.078, -math.pi * 0.36, math.pi * 0.36, 0.0, 0.032, 20, wave_amp=0.006, wave_freq=4),
        arc_strip_ring(1.392, 0.050, 0.098, -math.pi * 0.46, math.pi * 0.46, 0.0, 0.026, 20, wave_amp=0.007, wave_freq=5),
        arc_strip_ring(1.448, 0.062, 0.106, -math.pi * 0.52, math.pi * 0.52, 0.0, 0.020, 20),
    ]
    create_loft_mesh("Hair_Under_Nape", nape_rings, mats["hair_dark"], col, subsurf=1, vgroup="Head")

    # Smooth wide cheek-framing side curtains (tapered ribbon lofts — ZERO spikes, full clear eyes/brows!)
    for side, s in (("L", -1.0), ("R", 1.0)):
        a_inner = -math.pi * 0.80 if s < 0 else math.pi * 0.52
        a_outer = -math.pi * 0.52 if s < 0 else math.pi * 0.80
        side_rings = [
            arc_strip_ring(1.382, 0.074, 0.104, a_inner + s * -0.04, a_outer, s * 0.008, 0.006, 12),
            arc_strip_ring(1.430, 0.078, 0.114, a_inner, a_outer, s * 0.008, 0.004, 12),
            arc_strip_ring(1.488, 0.082, 0.116, a_inner, a_outer, s * 0.004, 0.002, 12),
            arc_strip_ring(1.545, 0.084, 0.112, a_inner, a_outer, s * 0.002, 0.002, 12),
            arc_strip_ring(1.598, 0.082, 0.106, a_inner - s * 0.06, a_outer, 0.0, 0.004, 12),
            arc_strip_ring(1.640, 0.068, 0.096, a_inner - s * 0.14, a_outer, 0.0, 0.006, 12),
        ]
        create_loft_mesh(f"Hair_Side_Frame_{side}", side_rings, mats["hair"], col, subsurf=1, vgroup="Head")

        # Soft parted curtain bang sweeping smoothly from crown part around temple
        bang_pts = [
            (s * 0.008, -0.058, 1.646),
            (s * 0.038, -0.080, 1.612),
            (s * 0.068, -0.074, 1.572),
            (s * 0.088, -0.052, 1.520),
            (s * 0.098, -0.032, 1.466),
        ]
        create_sweep_tube(f"Hair_Curtain_Bang_{side}", bang_pts,
                          [0.010, 0.015, 0.015, 0.013, 0.006], mats["hair"], col,
                          segs=12, scale_y=0.40, subsurf=1, vgroup="Head")

        # Outer layered side flick lock sitting gracefully behind ear/jaw
        flick_pts = [
            (s * 0.086, 0.022, 1.596),
            (s * 0.112, 0.024, 1.515),
            (s * 0.120, 0.032, 1.440),
            (s * 0.118, 0.038, 1.384),
        ]
        create_sweep_tube(f"Hair_Side_Layer_{side}", flick_pts,
                          [0.015, 0.018, 0.016, 0.007], mats["hair_dark"], col,
                          segs=12, scale_y=0.55, subsurf=1, vgroup="Head")

    # Gentle layered rear wave locks (flat ribbon sweeps, strictly tucked below z=1.62 -> NO crown peak!)
    for idx, frac in enumerate((-0.72, -0.42, -0.14, 0.14, 0.42, 0.72)):
        ang = frac * math.pi * 0.40
        sin_a, cos_a = math.sin(ang), math.cos(ang)
        tip_z = 1.348 + abs(frac) * 0.024
        pts = [
            (0.084 * sin_a, 0.092 * cos_a + 0.016, 1.608),
            (0.108 * sin_a, 0.114 * cos_a + 0.020, 1.515),
            (0.110 * sin_a, 0.122 * cos_a + 0.024, 1.430),
            (0.102 * sin_a, 0.120 * cos_a + 0.024, tip_z),
        ]
        create_sweep_tube(f"Hair_Back_Wave_{idx}", pts,
                          [0.016, 0.020, 0.018, 0.007],
                          mats["hair"] if idx % 2 == 0 else mats["hair_dark"],
                          col, segs=12, scale_y=0.50, subsurf=1, vgroup="Head")


# ---------------------------------------------------------------------------
# 4. Exposed Skin Limbs (Open A-Pose Hands + Ankles)
# ---------------------------------------------------------------------------
def build_exposed_skin(col, mats):
    for side, s in (("L", -1.0), ("R", 1.0)):
        ankle_rings = [
            ellipse_ring(0.116, 0.035, 0.040, s * 0.104, 0.012, 22),
            ellipse_ring(0.150, 0.033, 0.038, s * 0.104, 0.012, 22),
            ellipse_ring(0.184, 0.036, 0.040, s * 0.104, 0.012, 22),
        ]
        create_loft_mesh(f"Skin_Ankle_{side}", ankle_rings, mats["skin"], col, subsurf=1,
                         vgroup=f"Shin.{side}")

        wrist_pts = [
            (s * 0.376, -0.004, 0.985),
            (s * 0.398, -0.012, 0.946),
        ]
        create_sweep_tube(f"Skin_Wrist_{side}", wrist_pts, [0.025, 0.022],
                          mats["skin"], col, segs=16, scale_y=1.18, subsurf=1,
                          vgroup=f"Hand.{side}")

        palm_rings = [
            ellipse_ring(0.000, 0.021, 0.028, 0.0, 0.0, 18),
            ellipse_ring(-0.026, 0.018, 0.034, 0.0, -0.002, 18),
            ellipse_ring(-0.056, 0.015, 0.037, 0.0, -0.002, 18),
            ellipse_ring(-0.078, 0.011, 0.033, 0.0, 0.000, 18),
        ]
        palm = create_loft_mesh(f"Skin_Palm_{side}", palm_rings, mats["skin"], col, subsurf=1,
                                vgroup=f"Hand.{side}")
        palm.location = (s * 0.400, -0.012, 0.948)
        palm.rotation_euler = (math.radians(-6), math.radians(s * -24), math.radians(s * 12))

        thumb_pts = [
            (s * 0.396, -0.036, 0.922),
            (s * 0.389, -0.062, 0.890),
            (s * 0.385, -0.074, 0.864),
        ]
        create_sweep_tube(f"Skin_Thumb_{side}", thumb_pts, [0.010, 0.0088, 0.0065],
                          mats["skin"], col, segs=12, subsurf=1, vgroup=f"Hand.{side}")

        for fn, dy, flen, curl in (
            ("Index",  -0.026, 0.060, -0.008),
            ("Middle", -0.008, 0.068, -0.009),
            ("Ring",    0.010, 0.062, -0.009),
            ("Pinky",   0.026, 0.048, -0.007),
        ):
            bx, by, bz = s * 0.428, -0.014 + dy, 0.876
            fpts = [
                (bx, by, bz),
                (bx + s * 0.006, by, bz - flen * 0.48),
                (bx + s * (0.002 + curl), by, bz - flen),
            ]
            create_sweep_tube(f"Skin_Finger_{fn}_{side}", fpts, [0.0078, 0.0068, 0.0050],
                              mats["skin"], col, segs=10, subsurf=1, vgroup=f"Hand.{side}")


# ---------------------------------------------------------------------------
# 5. White Crew-Neck Undershirt (#F5F5F5)
# ---------------------------------------------------------------------------
def build_shirt(col, mats):
    shirt_rings = [
        ellipse_ring(0.972, 0.130, 0.088, 0.0, 0.008, 32),
        ellipse_ring(1.015, 0.126, 0.088, 0.0, 0.006, 32),
        ellipse_ring(1.080, 0.132, 0.094, 0.0, 0.002, 32),
        ellipse_ring(1.160, 0.144, 0.104, 0.0, -0.008, 32, front_bulge=0.006),
        ellipse_ring(1.235, 0.142, 0.098, 0.0, -0.006, 32, front_bulge=0.004),
        ellipse_ring(1.298, 0.132, 0.086, 0.0, 0.000, 32),
        ellipse_ring(1.335, 0.082, 0.068, 0.0, 0.002, 32),
    ]
    create_loft_mesh("Shirt_White_Body", shirt_rings, mats["shirt"], col, subsurf=2, vgroup="Chest")

    bpy.ops.mesh.primitive_torus_add(
        major_segments=32, minor_segments=14,
        major_radius=0.056, minor_radius=0.008,
        location=(0.0, 0.003, 1.336),
    )
    collar = bpy.context.active_object
    collar.name = "Shirt_Crew_Collar"
    collar.rotation_euler = (math.radians(10), 0.0, 0.0)
    link_only(collar, col)
    smooth_shade(collar)
    assign_mat_and_vgroup(collar, mats["shirt"], "Chest")
    add_subsurf(collar, 1, 1)


# ---------------------------------------------------------------------------
# 6. Two-Tone Cropped Utility Bomber Jacket (#4B8E99, #3B4347, #C8A24A)
# ---------------------------------------------------------------------------
def build_jacket(col, mats):
    def apply_open_front_cut(obj, half_width=0.048, z_min=0.98, z_max=1.42):
        cutter = create_beveled_panel("_tmp_cut", (half_width * 2, 0.24, z_max - z_min),
                                      (0.0, -0.14, (z_min + z_max) * 0.5), (0, 0, 0),
                                      mats["jacket_charcoal"], col, bevel_width=0.0, subsurf=0)
        mod = obj.modifiers.new("BoolOpen", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.solver = "EXACT"
        mod.object = cutter
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter, do_unlink=True)

    # Ribbed dark charcoal waistband hem (overlaps slightly upward to avoid ANY white gap!)
    hem_rings = [
        ellipse_ring(1.012, 0.146, 0.104, 0.0, 0.008, 36),
        ellipse_ring(1.044, 0.158, 0.114, 0.0, 0.006, 36),
        ellipse_ring(1.076, 0.160, 0.114, 0.0, 0.006, 36),
    ]
    hem = create_loft_mesh("Jacket_Waistband_Rib", hem_rings, mats["jacket_rib"], col, subsurf=0)
    apply_open_front_cut(hem, 0.045)
    assign_mat_and_vgroup(hem, mats["jacket_rib"], "Spine")
    add_subsurf(hem, 1, 1)

    # Lower charcoal body shell (overlaps cleanly with hem & upper yoke!)
    lower_rings = [
        ellipse_ring(1.058, 0.160, 0.115, 0.0, 0.006, 36),
        ellipse_ring(1.122, 0.166, 0.120, 0.0, 0.002, 36),
        ellipse_ring(1.186, 0.172, 0.125, 0.0, -0.004, 36, front_bulge=0.008),
        ellipse_ring(1.258, 0.175, 0.123, 0.0, -0.002, 36, front_bulge=0.006),
    ]
    lower = create_loft_mesh("Jacket_Body_Charcoal", lower_rings, mats["jacket_charcoal"], col, subsurf=0)
    apply_open_front_cut(lower, 0.046)
    assign_mat_and_vgroup(lower, mats["jacket_charcoal"], "Chest")
    add_subsurf(lower, 1, 1)

    # Upper teal yoke, shoulders & upper back (overlaps cleanly with lower shell!)
    yoke_rings = [
        ellipse_ring(1.246, 0.177, 0.125, 0.0, -0.002, 36, front_bulge=0.006),
        ellipse_ring(1.288, 0.180, 0.115, 0.0, 0.004, 36),
        ellipse_ring(1.330, 0.182, 0.098, 0.0, 0.008, 36),
        ellipse_ring(1.358, 0.092, 0.072, 0.0, 0.008, 36),
    ]
    yoke = create_loft_mesh("Jacket_Yoke_Teal", yoke_rings, mats["jacket_teal"], col, subsurf=0)
    apply_open_front_cut(yoke, 0.056)
    assign_mat_and_vgroup(yoke, mats["jacket_teal"], "Chest")
    add_subsurf(yoke, 1, 1)

    # Stand-up bomber collar (teal outer, open front V)
    collar_rings = [
        ellipse_ring(1.342, 0.088, 0.078, 0.0, 0.008, 32),
        ellipse_ring(1.374, 0.084, 0.074, 0.0, 0.008, 32),
        ellipse_ring(1.398, 0.081, 0.071, 0.0, 0.008, 32),
    ]
    collar = create_loft_mesh("Jacket_Collar_Teal", collar_rings, mats["jacket_teal"], col, subsurf=0)
    neck_cut = create_loft_mesh("_neck_hole", [
        ellipse_ring(1.33, 0.068, 0.062, 0.0, 0.006, 28),
        ellipse_ring(1.42, 0.066, 0.060, 0.0, 0.006, 28),
    ], mats["jacket_charcoal"], col, subsurf=0)
    mod_h = collar.modifiers.new("Hollow", "BOOLEAN")
    mod_h.operation = "DIFFERENCE"
    mod_h.solver = "EXACT"
    mod_h.object = neck_cut
    bpy.ops.object.select_all(action="DESELECT")
    collar.select_set(True)
    bpy.context.view_layer.objects.active = collar
    bpy.ops.object.modifier_apply(modifier=mod_h.name)
    bpy.data.objects.remove(neck_cut, do_unlink=True)
    apply_open_front_cut(collar, 0.048, 1.32, 1.44)
    assign_mat_and_vgroup(collar, mats["jacket_teal"], "Neck")
    add_subsurf(collar, 1, 1)

    for side, s in (("L", -1.0), ("R", 1.0)):
        # Brass front zippers tucked FLUSH against the open jacket edge!
        zpts = [
            (s * 0.046, -0.095, 1.016),
            (s * 0.047, -0.106, 1.120),
            (s * 0.049, -0.110, 1.225),
            (s * 0.055, -0.090, 1.308),
            (s * 0.055, -0.056, 1.352),
        ]
        create_sweep_tube(f"Jacket_Front_Zip_Brass_{side}", zpts,
                          [0.0048, 0.0048, 0.0048, 0.0046, 0.0044], mats["brass"], col,
                          segs=10, scale_y=1.25, subsurf=1, vgroup="Chest")
        create_beveled_panel(f"Jacket_Zip_Pull_{side}", (0.008, 0.009, 0.022),
                             (s * 0.048, -0.098, 1.010), (6, 0, 0), mats["brass"], col,
                             bevel_width=0.002, bevel_segs=1, subsurf=0, vgroup="Spine")

        # Chest flap pockets + brass zips flush on jacket front
        create_beveled_panel(f"Jacket_Chest_Pocket_{side}", (0.070, 0.020, 0.088),
                             (s * 0.106, -0.100, 1.196), (-6, 0, s * -22),
                             mats["jacket_rib"], col, bevel_width=0.004, bevel_segs=2, vgroup="Chest")
        create_beveled_panel(f"Jacket_Chest_Flap_{side}", (0.074, 0.024, 0.026),
                             (s * 0.108, -0.104, 1.232), (-6, 0, s * -22),
                             mats["jacket_charcoal"], col, bevel_width=0.004, bevel_segs=2, vgroup="Chest")
        create_beveled_panel(f"Jacket_Chest_Zip_Brass_{side}", (0.008, 0.010, 0.056),
                             (s * 0.090, -0.114, 1.190), (-6, 0, s * -22),
                             mats["brass"], col, bevel_width=0.002, bevel_segs=1, vgroup="Chest")

        # Diagonal lower welt hand pockets (teal trim matching turnaround!)
        create_beveled_panel(f"Jacket_Welt_Pocket_{side}", (0.068, 0.016, 0.014),
                             (s * 0.118, -0.092, 1.106), (0, s * -42, s * -26),
                             mats["jacket_teal"], col, bevel_width=0.003, bevel_segs=2, vgroup="Chest")

        # Full smooth rounded teal bomber sleeves
        sleeve_pts = [
            (s * 0.156, 0.008, 1.298),
            (s * 0.214, 0.010, 1.224),
            (s * 0.280, 0.012, 1.132),
            (s * 0.340, 0.004, 1.044),
            (s * 0.370, -0.002, 0.996),
        ]
        create_sweep_tube(f"Jacket_Sleeve_Teal_{side}", sleeve_pts,
                          [0.058, 0.054, 0.052, 0.048, 0.042], mats["jacket_teal"], col,
                          segs=24, scale_y=1.02, subsurf=1, vgroup=f"UpperArm.{side}")

        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.056,
                                             location=(s * 0.160, 0.008, 1.298))
        cap = bpy.context.active_object
        cap.name = f"Jacket_Shoulder_Cap_{side}"
        cap.scale = (1.02, 0.94, 0.96)
        link_only(cap, col)
        smooth_shade(cap)
        assign_mat_and_vgroup(cap, mats["jacket_teal"], f"UpperArm.{side}")
        add_subsurf(cap, 1, 1)

        # Dark charcoal inner-back sleeve panel matching Back turnaround view
        back_slv_pts = [
            (s * 0.172, 0.028, 1.262),
            (s * 0.236, 0.030, 1.186),
            (s * 0.300, 0.026, 1.102),
            (s * 0.348, 0.016, 1.030),
        ]
        create_sweep_tube(f"Jacket_Sleeve_Back_Charcoal_{side}", back_slv_pts,
                          [0.036, 0.034, 0.032, 0.028], mats["jacket_charcoal"], col,
                          segs=16, scale_y=0.82, subsurf=1, vgroup=f"Forearm.{side}")

        # Ribbed dark charcoal cuff
        cuff_pts = [
            (s * 0.362, 0.000, 1.010),
            (s * 0.386, -0.006, 0.970),
        ]
        create_sweep_tube(f"Jacket_Cuff_Rib_{side}", cuff_pts, [0.042, 0.037],
                          mats["jacket_rib"], col, segs=22, subsurf=1, vgroup=f"Forearm.{side}")

        # Upper-arm utility pocket + flap flush along outer arm
        create_beveled_panel(f"Jacket_Sleeve_Pocket_{side}", (0.024, 0.058, 0.086),
                             (s * 0.256, 0.010, 1.216), (0, s * -36, 0),
                             mats["jacket_rib"], col, bevel_width=0.004, bevel_segs=2,
                             vgroup=f"UpperArm.{side}")
        create_beveled_panel(f"Jacket_Sleeve_Pocket_Flap_{side}", (0.028, 0.062, 0.026),
                             (s * 0.240, 0.010, 1.244), (0, s * -36, 0),
                             mats["jacket_charcoal"], col, bevel_width=0.003, bevel_segs=2,
                             vgroup=f"UpperArm.{side}")


# ---------------------------------------------------------------------------
# 7. Tapered Cargo Jogger Pants (#46484A)
# ---------------------------------------------------------------------------
def build_pants(col, mats):
    pelvis_rings = [
        ellipse_ring(0.768, 0.118, 0.102, 0.0, 0.018, 32),
        ellipse_ring(0.832, 0.166, 0.120, 0.0, 0.026, 32),
        ellipse_ring(0.892, 0.162, 0.114, 0.0, 0.018, 32),
        ellipse_ring(0.946, 0.142, 0.099, 0.0, 0.012, 32),
        ellipse_ring(0.986, 0.132, 0.090, 0.0, 0.008, 32),
    ]
    create_loft_mesh("Pants_Pelvis", pelvis_rings, mats["pants"], col, subsurf=2, vgroup="Hips")

    wb_rings = [
        ellipse_ring(0.958, 0.138, 0.095, 0.0, 0.010, 32),
        ellipse_ring(0.988, 0.134, 0.092, 0.0, 0.008, 32),
    ]
    create_loft_mesh("Pants_Waistband", wb_rings, mats["pants_trim"], col, subsurf=1, vgroup="Hips")

    for side, s in (("L", -1.0), ("R", 1.0)):
        leg_rings = [
            ellipse_ring(0.184, 0.044, 0.048, s * 0.104, 0.012, 28),
            ellipse_ring(0.220, 0.058, 0.064, s * 0.104, 0.012, 28),
            ellipse_ring(0.305, 0.065, 0.072, s * 0.103, 0.015, 28),
            ellipse_ring(0.388, 0.062, 0.068, s * 0.101, 0.012, 28),
            ellipse_ring(0.456, 0.066, 0.072, s * 0.098, 0.003, 28),
            ellipse_ring(0.545, 0.080, 0.085, s * 0.094, 0.004, 28),
            ellipse_ring(0.660, 0.093, 0.097, s * 0.089, 0.010, 28),
            ellipse_ring(0.785, 0.097, 0.102, s * 0.084, 0.018, 28),
            ellipse_ring(0.875, 0.090, 0.096, s * 0.076, 0.022, 28),
        ]
        create_loft_mesh(f"Pants_Leg_{side}", leg_rings, mats["pants"], col, subsurf=2,
                         vgroup=f"Thigh.{side}")

        cuff_rings = [
            ellipse_ring(0.172, 0.044, 0.048, s * 0.104, 0.012, 28),
            ellipse_ring(0.208, 0.048, 0.052, s * 0.104, 0.012, 28),
        ]
        create_loft_mesh(f"Pants_Ankle_Cuff_{side}", cuff_rings, mats["pants_trim"], col,
                         subsurf=1, vgroup=f"Shin.{side}")

        create_beveled_panel(f"Pants_Cargo_Pocket_{side}", (0.036, 0.116, 0.152),
                             (s * 0.180, 0.008, 0.625), (0, s * -5, 0),
                             mats["pants"], col, bevel_width=0.007, bevel_segs=3,
                             vgroup=f"Thigh.{side}")
        create_beveled_panel(f"Pants_Cargo_Flap_{side}", (0.042, 0.122, 0.034),
                             (s * 0.184, 0.008, 0.692), (0, s * -5, 0),
                             mats["pants_trim"], col, bevel_width=0.005, bevel_segs=2,
                             vgroup=f"Thigh.{side}")
        create_beveled_panel(f"Pants_Back_Pocket_{side}", (0.088, 0.014, 0.012),
                             (s * 0.072, 0.118, 0.892), (0, 0, 0),
                             mats["pants_trim"], col, bevel_width=0.003, bevel_segs=2,
                             vgroup="Hips")


# ---------------------------------------------------------------------------
# 8. Detailed High-Top Sneakers (flush stacked sole -> midsole -> upper)
# ---------------------------------------------------------------------------
def build_sneakers(col, mats):
    for side, s in (("L", -1.0), ("R", 1.0)):
        cx = s * 0.104

        sole_rings = [
            rrect_ring(0.000, 0.049, 0.118, cx, -0.042, 28, p=0.52),
            rrect_ring(0.016, 0.050, 0.119, cx, -0.042, 28, p=0.52),
        ]
        create_loft_mesh(f"Sneaker_Gum_Sole_{side}", sole_rings, mats["shoe_gum"], col,
                         subsurf=1, vgroup=f"Foot.{side}")

        mid_rings = [
            rrect_ring(0.013, 0.048, 0.116, cx, -0.042, 28, p=0.52),
            rrect_ring(0.038, 0.047, 0.114, cx, -0.042, 28, p=0.52),
        ]
        create_loft_mesh(f"Sneaker_White_Midsole_{side}", mid_rings, mats["shoe_white"], col,
                         subsurf=1, vgroup=f"Foot.{side}")

        upper_rings = [
            rrect_ring(0.032, 0.045, 0.110, cx, -0.040, 28, p=0.52),
            rrect_ring(0.068, 0.043, 0.098, cx, -0.030, 28, p=0.52),
            rrect_ring(0.096, 0.041, 0.062, cx, 0.002, 28, p=0.52),
            rrect_ring(0.116, 0.041, 0.048, cx, 0.012, 28, p=0.52),
        ]
        create_loft_mesh(f"Sneaker_White_Upper_{side}", upper_rings, mats["shoe_white"], col,
                         subsurf=1, vgroup=f"Foot.{side}")

        collar_rings = [
            ellipse_ring(0.090, 0.045, 0.052, cx, 0.014, 26),
            ellipse_ring(0.128, 0.045, 0.052, cx, 0.014, 26),
        ]
        create_loft_mesh(f"Sneaker_Teal_Collar_{side}", collar_rings, mats["shoe_teal"], col,
                         subsurf=1, vgroup=f"Foot.{side}")

        heel_rings = [
            rrect_ring(0.032, 0.048, 0.044, cx, 0.032, 24, p=0.50),
            rrect_ring(0.072, 0.046, 0.040, cx, 0.034, 24, p=0.50),
            rrect_ring(0.096, 0.045, 0.038, cx, 0.034, 24, p=0.50),
        ]
        create_loft_mesh(f"Sneaker_Teal_Heel_{side}", heel_rings, mats["shoe_teal"], col,
                         subsurf=1, vgroup=f"Foot.{side}")

        toe_rings = [
            ellipse_ring(0.032, 0.047, 0.048, cx, -0.104, 24),
            ellipse_ring(0.058, 0.044, 0.042, cx, -0.104, 24),
        ]
        create_loft_mesh(f"Sneaker_Teal_Toe_{side}", toe_rings, mats["shoe_teal"], col,
                         subsurf=1, vgroup=f"Foot.{side}")

        for pside, ps in (("Out", s), ("In", -s)):
            create_beveled_panel(f"Sneaker_Teal_Side_{pside}_{side}", (0.008, 0.090, 0.018),
                                 (cx + ps * 0.045, -0.024, 0.056), (-14, 0, 0),
                                 mats["shoe_teal"], col, bevel_width=0.002, bevel_segs=1,
                                 vgroup=f"Foot.{side}")

        create_beveled_panel(f"Sneaker_Tongue_{side}", (0.052, 0.018, 0.078),
                             (cx, -0.028, 0.098), (-28, 0, 0),
                             mats["shoe_white"], col, bevel_width=0.004, bevel_segs=2,
                             vgroup=f"Foot.{side}")

        for i in range(5):
            ly = -0.056 + i * 0.014
            lz = 0.072 + i * 0.0115
            create_beveled_panel(f"Sneaker_Lace_{i}_{side}", (0.054, 0.009, 0.007),
                                 (cx, ly, lz), (36, 0, 6 if i % 2 == 0 else -6),
                                 mats["shoe_white"], col, bevel_width=0.002, bevel_segs=1,
                                 subsurf=0, vgroup=f"Foot.{side}")


def build_armature_and_skin(rig_col, geom_col):
    arm_data = bpy.data.armatures.new("Avatar_Skeleton")
    arm_obj = bpy.data.objects.new("Avatar_Armature", arm_data)
    link_only(arm_obj, rig_col)

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connect=False):
        b = eb.new(name)
        b.head = head
        b.tail = tail
        if parent:
            b.parent = eb[parent]
            b.use_connect = connect
        return b

    add_bone("Root",  (0.0, 0.0, 0.000), (0.0, 0.0, 0.140))
    add_bone("Hips",  (0.0, 0.012, 0.860), (0.0, 0.010, 0.960), "Root")
    add_bone("Spine", (0.0, 0.010, 0.960), (0.0, 0.004, 1.120), "Hips", True)
    add_bone("Chest", (0.0, 0.004, 1.120), (0.0, 0.004, 1.325), "Spine", True)
    add_bone("Neck",  (0.0, 0.004, 1.325), (0.0, 0.000, 1.425), "Chest", True)
    add_bone("Head",  (0.0, 0.000, 1.425), (0.0, 0.000, 1.665), "Neck", True)

    for side, s in (("L", -1.0), ("R", 1.0)):
        add_bone(f"Shoulder.{side}", (s * 0.055, 0.006, 1.305), (s * 0.160, 0.008, 1.298), "Chest")
        add_bone(f"UpperArm.{side}", (s * 0.160, 0.008, 1.298), (s * 0.280, 0.012, 1.132), f"Shoulder.{side}", True)
        add_bone(f"Forearm.{side}",  (s * 0.280, 0.012, 1.132), (s * 0.386, -0.006, 0.970), f"UpperArm.{side}", True)
        add_bone(f"Hand.{side}",     (s * 0.386, -0.006, 0.970), (s * 0.432, -0.014, 0.855), f"Forearm.{side}", True)
        add_bone(f"Thigh.{side}", (s * 0.090, 0.012, 0.850), (s * 0.099, 0.004, 0.456), "Hips")
        add_bone(f"Shin.{side}",  (s * 0.099, 0.004, 0.456), (s * 0.104, 0.012, 0.120), f"Thigh.{side}", True)
        add_bone(f"Foot.{side}",  (s * 0.104, 0.012, 0.120), (s * 0.104, -0.088, 0.024), f"Shin.{side}", True)
        add_bone(f"Toe.{side}",   (s * 0.104, -0.088, 0.024), (s * 0.104, -0.155, 0.018), f"Foot.{side}", True)

    bpy.ops.object.mode_set(mode="OBJECT")
    for obj in list(geom_col.objects):
        if obj.type != "MESH":
            continue
        obj.parent = arm_obj
        mod = obj.modifiers.new("Armature", "ARMATURE")
        mod.object = arm_obj
    return arm_obj


def setup_studio(scene, col):
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE"

    scene.render.resolution_x = 900
    scene.render.resolution_y = 900
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -0.15

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.86, 0.88, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 0.48

    def add_area(name, loc, target, energy, size, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name=name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        link_only(lo, col)

    add_area("Key_Light",  (1.8, -2.8, 2.3), (0.0, 0.0, 0.95), 78, 2.2, (1.0, 0.96, 0.92))
    add_area("Fill_Light", (-2.2, -1.8, 1.6), (0.0, 0.0, 0.90), 42, 2.6, (0.92, 0.96, 1.0))
    add_area("Rim_Light",  (-0.8, 2.8, 2.1), (0.0, 0.0, 1.15), 58, 2.0, (1.0, 0.99, 0.98))

    def add_cam(name, loc, target, ortho_scale=None, lens=55.0):
        cd = bpy.data.cameras.new(name)
        if ortho_scale is not None:
            cd.type = "ORTHO"
            cd.ortho_scale = ortho_scale
        else:
            cd.type = "PERSP"
            cd.lens = lens
        co = bpy.data.objects.new(name, cd)
        co.location = loc
        co.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        link_only(co, col)
        return co

    return {
        "front":  add_cam("Cam_Front", (0.0, -3.5, 0.85), (0.0, 0.0, 0.85), ortho_scale=1.92),
        "side":   add_cam("Cam_Side",  (3.5, 0.0, 0.85),  (0.0, 0.0, 0.85), ortho_scale=1.92),
        "back":   add_cam("Cam_Back",  (0.0, 3.5, 0.85),  (0.0, 0.0, 0.85), ortho_scale=1.92),
        "threeq": add_cam("Cam_3Q",    (1.55, -2.55, 1.10), (0.0, 0.0, 0.85), lens=50.0),
        "face":   add_cam("Cam_Face",  (0.0, -0.92, 1.53), (0.0, 0.0, 1.525), lens=85.0),
    }


def main():
    scene, ref_col, geom_col, rig_col, studio_col = reset_scene()

    mats = {
        "skin":            make_pbr_mat("Mat_Skin", "#F0CBB4", roughness=0.56, subsurface=0.08, specular=0.30),
        "hair":            make_pbr_mat("Mat_Hair", "#4A352A", roughness=0.50, specular=0.40, coat=0.08),
        "hair_dark":       make_pbr_mat("Mat_Hair_Shadow", "#3B2920", roughness=0.56, specular=0.30),
        "jacket_teal":     make_pbr_mat("Mat_Jacket_Teal", "#4B8E99", roughness=0.62, sheen=0.22),
        "jacket_charcoal": make_pbr_mat("Mat_Jacket_Charcoal", "#3B4347", roughness=0.68, sheen=0.18),
        "jacket_rib":      make_pbr_mat("Mat_Jacket_Rib", "#2E3539", roughness=0.80),
        "brass":           make_pbr_mat("Mat_Brass", "#C8A24A", roughness=0.26, metallic=0.92),
        "shirt":           make_pbr_mat("Mat_Shirt_White", "#F5F5F5", roughness=0.80, sheen=0.15),
        "pants":           make_pbr_mat("Mat_Pants_Cargo", "#46484A", roughness=0.76, sheen=0.16),
        "pants_trim":      make_pbr_mat("Mat_Pants_Trim", "#383A3C", roughness=0.84),
        "shoe_white":      make_pbr_mat("Mat_Shoe_White", "#F5F5F5", roughness=0.46),
        "shoe_teal":       make_pbr_mat("Mat_Shoe_Teal", "#4B8E99", roughness=0.50),
        "shoe_gum":        make_pbr_mat("Mat_Shoe_Gum", "#B88B58", roughness=0.84),
        "sclera":          make_pbr_mat("Mat_Eye_Sclera", "#F7F5F2", roughness=0.20),
        "eye_brown":       make_pbr_mat("Mat_Eye_Iris", "#3B2A22", roughness=0.12, coat=0.85),
        "pupil":           make_pbr_mat("Mat_Eye_Pupil", "#140F0C", roughness=0.08, coat=0.95),
        "catchlight":      make_pbr_mat("Mat_Eye_Catchlight", "#FFFFFF", roughness=0.05),
        "lash":            make_pbr_mat("Mat_Eyelash", "#241914", roughness=0.58),
        "lips":            make_pbr_mat("Mat_Lips", "#C97B72", roughness=0.44, coat=0.14),
        "lip_shadow":      make_pbr_mat("Mat_Lip_Shadow", "#9E665D", roughness=0.58),
        "blush":           make_pbr_mat("Mat_Blush", "#E3A795", roughness=0.78),
    }

    setup_references(ref_col)
    build_head_and_face(geom_col, mats)
    build_hair(geom_col, mats)
    build_exposed_skin(geom_col, mats)
    build_shirt(geom_col, mats)
    build_jacket(geom_col, mats)
    build_pants(geom_col, mats)
    build_sneakers(geom_col, mats)
    arm_obj = build_armature_and_skin(rig_col, geom_col)
    cams = setup_studio(scene, studio_col)

    blend_path = os.path.join(BASE_DIR, "avatar.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"SAVED_BLEND: {blend_path}")

    for key in ("front", "side", "back", "threeq", "face"):
        scene.camera = cams[key]
        out_png = os.path.join(RENDERS_DIR, f"avatar_{key}.png")
        scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED: {out_png}")

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for o in geom_col.objects:
        if o.type == "MESH":
            o.select_set(True)

    for glb_path in (
        os.path.join(BASE_DIR, "avatar.glb"),
        os.path.join(MODELS_DIR, "avatar.glb"),
    ):
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_yup=True,
            export_materials="EXPORT",
            export_skins=True,
            export_normals=True,
        )
        print(f"EXPORTED_GLB: {glb_path}")

    print("BLENDER_BUILD_DONE: OK")


if __name__ == "__main__":
    main()
