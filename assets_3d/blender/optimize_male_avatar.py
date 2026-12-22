import bpy, json, os, struct
from mathutils import Vector

base_dir = r"d:\Berglin\Websites\study-hub\assets_3d\blender"
render_dir = os.path.join(base_dir, "renders")
os.makedirs(render_dir, exist_ok=True)
glb_out = r"d:\Berglin\Websites\study-hub\client-3d\public\models\male_avatar.glb"
fast_blend = os.path.join(base_dir, "male_avatar_fast.blend")

arm = bpy.data.objects.get("Object_4")
if arm is None:
    raise RuntimeError("Object_4 armature not found")

# Switch back to Idle f1 for clean edit/rest
arm.animation_data.action = bpy.data.actions['Idle']
bpy.context.scene.frame_set(1)
bpy.context.view_layer.update()

meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in ('Icosphere',)]
print("Source meshes:", [(o.name, len(o.data.polygons)) for o in meshes])

CORE_BONES = {
    'mixamorig_Hips_01', 'mixamorig_Spine_02', 'mixamorig_Spine1_03', 'mixamorig_Spine2_04',
    'mixamorig_Neck_05', 'mixamorig_Head_06',
    'mixamorig_LeftShoulder_010', 'mixamorig_LeftArm_011', 'mixamorig_LeftForeArm_012', 'mixamorig_LeftHand_013',
    'mixamorig_RightShoulder_034', 'mixamorig_RightArm_035', 'mixamorig_RightForeArm_036', 'mixamorig_RightHand_037',
    'mixamorig_LeftUpLeg_062', 'mixamorig_LeftLeg_063', 'mixamorig_LeftFoot_064',
    'mixamorig_RightUpLeg_058', 'mixamorig_RightLeg_00', 'mixamorig_RightFoot_059',
}

def find_core_ancestor(bone_name):
    b = arm.data.bones.get(bone_name)
    while b is not None:
        if b.name in CORE_BONES:
            return b.name
        b = b.parent
    return 'mixamorig_Hips_01'

# Fold non-core vertex groups into core ancestors
for obj in meshes:
    vgroups = obj.vertex_groups
    remaps = {vg.index: find_core_ancestor(vg.name) for vg in vgroups if vg.name not in CORE_BONES}
    if remaps:
        for tgt in set(remaps.values()):
            if tgt not in vgroups:
                vgroups.new(name=tgt)
        accum = {}
        for v in obj.data.vertices:
            for g in v.groups:
                if g.group in remaps and g.weight > 1e-4:
                    k = (v.index, remaps[g.group])
                    accum[k] = accum.get(k, 0.0) + g.weight
        for (vi, tgt), w in accum.items():
            vg = vgroups[tgt]
            old_w = sum(g.weight for g in obj.data.vertices[vi].groups if g.group == vg.index)
            vg.add([vi], min(1.0, old_w + w), 'REPLACE')
        for vg in [g for g in list(vgroups) if g.name not in CORE_BONES]:
            vgroups.remove(vg)

# Clear shape keys & decimate heavy meshes cleanly using explicit active selection
DECIMATE_RATIOS = {
    'Object_7': 0.65,
    'Object_11': 0.88,
    'Object_13': 0.68,
    'Object_19': 0.82,
}
for name, ratio in DECIMATE_RATIOS.items():
    o = bpy.data.objects.get(name)
    if not o or o.type != 'MESH':
        continue
    if o.data.shape_keys:
        o.shape_key_clear()
    bpy.ops.object.select_all(action='DESELECT')
    o.hide_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new('DecOpt', 'DECIMATE')
    mod.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=mod.name)
    print(f"Decimated {name} -> {len(o.data.polygons)} polys")

# Prune armature cleanly down to 20 CORE_BONES
bpy.ops.object.select_all(action='DESELECT')
arm.hide_set(False)
arm.hide_viewport = False
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for b in list(arm.data.edit_bones):
    if b.name in CORE_BONES and b.parent and b.parent.name not in CORE_BONES:
        p = b.parent
        while p and p.name not in CORE_BONES:
            p = p.parent
        b.parent = p
for b in list(arm.data.edit_bones):
    if b.name not in CORE_BONES:
        arm.data.edit_bones.remove(b)
bpy.ops.object.mode_set(mode='OBJECT')
print("Pruned bones:", len(arm.data.bones), sorted(b.name for b in arm.data.bones))

# Drop unused bone fcurves
for act in bpy.data.actions:
    for fc in list(act.fcurves):
        if fc.data_path.startswith('pose.bones["'):
            bn = fc.data_path.split('pose.bones["')[1].split('"]')[0]
            if bn not in CORE_BONES:
                act.fcurves.remove(fc)

# Join all meshes into ONE merged skinned mesh (`Male_Avatar_Fast`)
for o in meshes:
    if o.data.shape_keys:
        o.shape_key_clear()
    if o.data.uv_layers:
        o.data.uv_layers[0].name = 'UVMap'

target = bpy.data.objects['Object_7']
target.name = 'Male_Avatar_Fast'
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.hide_set(False)
    o.select_set(True)
bpy.context.view_layer.objects.active = target
bpy.ops.object.join()
bpy.context.view_layer.update()
print(f"Merged mesh: {target.name}, verts={len(target.data.vertices)}, polys={len(target.data.polygons)}, mats={len(target.data.materials)}")

if not any(m.type == 'ARMATURE' and m.object == arm for m in target.modifiers):
    mod = target.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm

# Clean empty TEX_IMAGE nodes
for m in target.data.materials:
    if not m or not m.use_nodes:
        continue
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == 'TEX_IMAGE' and n.image is None:
            nt.nodes.remove(n)

# Clear active action & ensure NLA tracks export cleanly
for tr in arm.animation_data.nla_tracks:
    tr.mute = False
arm.animation_data.action = None

bpy.ops.wm.save_as_mainfile(filepath=fast_blend)
print("Saved optimized blend:", fast_blend)

# Export GLB
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
target.select_set(True)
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
    export_image_format='JPEG',
    export_jpeg_quality=84,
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

imgs = gltf.get('images', [])
texs = gltf.get('textures', [])
bvs  = gltf.get('bufferViews', [])
dangling = sum(1 for t in texs if t.get('source') is None or t['source'] >= len(imgs))
dangling += sum(1 for im in imgs if im.get('bufferView') is not None and im['bufferView'] >= len(bvs))
total_tris = sum(
    gltf['accessors'][p['indices']]['count'] // 3
    for m in gltf.get('meshes', [])
    for p in m.get('primitives', [])
    if p.get('indices') is not None
)

print("=== GLB VALIDATION ===")
print(f"Path: {glb_out}")
print(f"Size: {os.path.getsize(glb_out):,} bytes ({os.path.getsize(glb_out)/1024/1024:.2f} MB)")
print(f"Meshes: {len(gltf.get('meshes', []))}, Total tris: {total_tris:,}")
print(f"Materials: {len(gltf.get('materials', []))} -> {[m.get('name') for m in gltf.get('materials', [])]}")
print(f"Images: {len(imgs)}, Textures: {len(texs)}, Dangling: {dangling}")
print(f"Skins/Joints: {[len(s.get('joints', [])) for s in gltf.get('skins', [])]}")
print(f"Animations: {[a.get('name') for a in gltf.get('animations', [])]}")

# Final front + back render check of the optimized merged Idle mesh!
bpy.context.scene.render.engine = 'BLENDER_EEVEE_NEXT'
bpy.context.scene.render.resolution_x = 512
bpy.context.scene.render.resolution_y = 640
arm.animation_data.action = bpy.data.actions['Idle']
bpy.context.scene.frame_set(1)
bpy.context.view_layer.update()
for cname, loc in [('Cam_Front', (0.0, -3.15, 0.90)), ('Cam_Back', (0.0, 3.15, 0.90))]:
    c = bpy.data.objects.get(cname)
    if c:
        c.location = loc
        c.rotation_euler = (Vector((0, 0, 0.88)) - c.location).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.camera = c
        bpy.context.scene.render.filepath = os.path.join(render_dir, f"male_final_{cname.lower()}.png")
        bpy.ops.render.render(write_still=True)
print("DONE!")
