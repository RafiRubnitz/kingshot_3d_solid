# Blender: clean + decimate the AI mesh, stand it on the ground at game height, UV unwrap, export OBJ.
import bpy, sys, bmesh, math
from mathutils import Vector
src, dst, target = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.object.mode_set(mode='OBJECT')
d = ob.modifiers.new('dec', 'DECIMATE'); d.ratio = int(target) / len(ob.data.polygons); bpy.ops.object.modifier_apply(modifier='dec')
# stand on ground (Blender Z up), centre in X/Y, height 1.85
vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))); mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
s = 1.85 / (mx.z - mn.z)
for v in ob.data.vertices:
    v.co = Vector(((v.co.x - (mn.x + mx.x) / 2) * s, (v.co.y - (mn.y + mx.y) / 2) * s, (v.co.z - mn.z) * s))
bpy.ops.object.shade_smooth()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.wm.obj_export(filepath=dst, export_selected_objects=True, export_materials=False, forward_axis='Y', up_axis='Z', export_normals=True, export_uv=True)
print('prep', len(ob.data.polygons), 'faces', [round(x, 3) for x in (mx - mn) * s])
