# Shared Blender helpers for Kingshot models (palette + primitives). Import from model scripts.
import bpy, math
PALETTE = {
    'sandstone': '#efe3c2', 'sandDark': '#cbbd98', 'oak': '#7a4a24', 'oakDark': '#5a3418', 'lime': '#a3e635',
    'stone': '#8f8a80', 'iron': '#3f4652', 'gold': '#facc15', 'roofBlue': '#3d6fd6', 'roofRed': '#b91c1c',
    'skin': '#f1c29b', 'crimson': '#dc2626', 'crimsonDark': '#7f1d1d', 'leather': '#5c2020', 'steel': '#94a3b8',
    'royalBlue': '#1d4ed8', 'white': '#f8fafc', 'black': '#111827', 'orange': '#ea580c', 'cream': '#fed7aa',
}
_mats = {}
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _mats.clear()
def mat(name, hexc=None, rough=0.8, metal=0.0, emit=0.0):
    if name in _mats: return _mats[name]
    hexc = hexc or PALETTE[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    c = tuple((int(hexc[i:i+2], 16) / 255) ** 2.2 for i in (1, 3, 5))
    b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*c, 1); b.inputs["Emission Strength"].default_value = emit
    _mats[name] = m; return m
def fin(o, m, bevel=0.04, name=None):
    o.data.materials.append(m if not isinstance(m, str) else mat(m))
    if bevel:
        md = o.modifiers.new("bv", "BEVEL"); md.width = bevel; md.segments = 2; md.limit_method = 'ANGLE'
    if name: o.name = name
    return o
def box(size, loc, m, rot=(0, 0, 0), bevel=0.04, name=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = size
    return fin(o, m, bevel, name)
def cyl(r1, r2, depth, loc, m, v=16, rot=(0, 0, 0), bevel=0.03, name=None):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    return fin(bpy.context.object, m, bevel, name)
def sphere(r, loc, m, seg=12, scale=(1, 1, 1), name=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(6, seg // 2), radius=r, location=loc)
    o = bpy.context.object; o.scale = scale
    for p in o.data.polygons: p.use_smooth = True
    return fin(o, m, 0, name)
def join(objs, name, origin=None):
    """Join objects into one mesh named `name`; origin at `origin` (x, y, z) or keeps first object's."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs:
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier="bv") if o.modifiers else None
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); o = bpy.context.object; o.name = name
    if origin is not None:
        bpy.context.scene.cursor.location = origin; bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    return o
def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_apply=True, export_yup=True)
    print("exported", path)
