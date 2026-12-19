# Rig an AI-generated, textured soldier mesh (OBJ + texture) with the soldier skeleton and clips Walk/Hit/Death.
# usage: python3 soldier_ai_rig.py -- mesh.obj texture.jpg out.glb
# Joints are placed from the mesh itself (height bands), so any humanoid in A-pose, feet at z=0, facing -Y works.
import bpy, sys, math
from mathutils import Vector
R = math.radians
obj, tex, out = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene; scn.render.fps = 30
bpy.ops.wm.obj_import(filepath=obj, forward_axis='Y', up_axis='Z')
body = bpy.context.selected_objects[0]; body.name = 'soldier_body'
m = bpy.data.materials.new('ai_soldier'); m.use_nodes = True
bsdf = m.node_tree.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = 0.55; bsdf.inputs['Metallic'].default_value = 0.0
t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tex)
m.node_tree.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
body.data.materials.clear(); body.data.materials.append(m)
bpy.ops.object.shade_smooth()

V = [v.co.copy() for v in body.data.vertices]
H = max(v.z for v in V)
def band(z0, z1, side=0):
    return [v for v in V if z0 * H <= v.z <= z1 * H and (side == 0 or v.x * side > 0)]
def mean(vs): return sum(vs, Vector()) / max(1, len(vs))
J = {}
for s, n in ((-1, 'L'), (1, 'R')):
    leg = band(0.12, 0.32, s); lx = mean(leg).x if leg else 0.12 * s
    J['hip' + n] = Vector((lx, 0, 0.50 * H)); J['knee' + n] = Vector((lx, -0.01, 0.27 * H)); J['ankle' + n] = Vector((lx, 0, 0.06 * H))
    arm = band(0.38, 0.62, s); hand = max(arm, key=lambda v: v.x * s) if arm else Vector((0.35 * s, 0, 0.48 * H))
    sh = Vector((max((v.x * s for v in band(0.74, 0.80, s)), default=0.25) * s * 0.78, 0, 0.79 * H))
    J['sh' + n] = sh; J['hand' + n] = Vector((hand.x, mean(arm).y if arm else 0, hand.z)); J['elb' + n] = sh.lerp(J['hand' + n], 0.5) + Vector((0, 0.02, 0))
top = max(V, key=lambda v: v.z)

bpy.ops.object.armature_add(location=(0, 0, 0)); arm = bpy.context.object; arm.name = 'rig'
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones; eb.remove(eb[0])
def bone(name, head, tail, parent=None):
    b = eb.new(name); b.head = head; b.tail = tail; b.roll = 0
    if parent: b.parent = eb[parent]; b.use_connect = False
    return b
bone('root', (0, 0, 0), (0, 0.3, 0))
bone('hips', (0, 0, 0.50 * H), (0, 0, 0.60 * H), 'root')
bone('spine', (0, 0, 0.60 * H), (0, 0, 0.82 * H), 'hips')
bone('head', (0, 0, 0.83 * H), (0, 0, 0.95 * H), 'spine')
bone('plume', (0, 0, 0.95 * H), (top.x, top.y, top.z + 0.01), 'head')
for n in ('L', 'R'):
    bone(f'thigh.{n}', J['hip' + n], J['knee' + n], 'hips')
    bone(f'shin.{n}', J['knee' + n], J['ankle' + n] + Vector((0, 0, 0.0001)), f'thigh.{n}')
    bone(f'arm.{n}', J['sh' + n], J['elb' + n], 'spine')
    bone(f'fore.{n}', J['elb' + n], J['hand' + n], f'arm.{n}')
bone('sword', J['handR'], J['handR'] + Vector((0, -0.15, -0.3)), 'fore.R')
bpy.ops.object.mode_set(mode='OBJECT')

# skin: automatic (heat) weights, with a nearest-bone fallback for vertices heat could not reach
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
deform = [b.name for b in arm.data.bones if b.name not in ('root', 'sword')]
def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9))); return (a + ab * t - p).length
unweighted = 0
for v in body.data.vertices:
    if sum(g.weight for g in v.groups) < 1e-3:
        unweighted += 1
        ds = sorted((seg_dist(v.co, arm.data.bones[n].head_local, arm.data.bones[n].tail_local), n) for n in deform)
        pick = [ds[0]] + ([ds[1]] if ds[1][0] < ds[0][0] * 1.6 + 0.02 else [])
        ws = [1.0 / (d + 0.01) ** 4 for d, _ in pick]; tot = sum(ws)
        for (d, n), w in zip(pick, ws):
            vg = body.vertex_groups.get(n) or body.vertex_groups.new(name=n); vg.add([v.index], w / tot, 'REPLACE')
print('unweighted fixed', unweighted, 'of', len(body.data.vertices))

# ---------- animation (same clips as the toy soldier; tuned for real proportions) ----------
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='POSE')
for pb in arm.pose.bones: pb.rotation_mode = 'XYZ'
P = arm.pose.bones
def key(f, pose):
    for b, v in pose.items():
        if b not in P: continue
        pb = P[b]
        if 'r' in v: pb.rotation_euler = [R(a) for a in v['r']]; pb.keyframe_insert('rotation_euler', frame=f)
        if 'l' in v: pb.location = v['l']; pb.keyframe_insert('location', frame=f)
def clear_pose():
    for pb in P: pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)
def new_action(name):
    clear_pose(); act = bpy.data.actions.new(name); arm.animation_data_create(); arm.animation_data.action = act; return act
# Bone sign conventions (checked in Blender for these downward bones): thigh/arm +X = swing BACK,
# shin +X = foot back (knee bends the natural way), fore -X = forearm forward.
def walk_pose(t):
    c, sn = math.cos(2 * math.pi * t), math.sin(2 * math.pi * t)
    c2 = math.cos(4 * math.pi * t)
    def knee(sn_):  # big bend while the leg swings through, small give at heel strike
        return 58 * max(0.0, -sn_) ** 1.3 + 7 * max(0.0, sn_)
    thL, thR = -28 * c, 28 * c                    # left leg forward at t=0 (heel strike), back at t=0.5
    return {
        'hips': {'l': (0, 0.035 * (1 - c2) / 2 - 0.03, 0), 'r': (0, 6 * c, 0)},   # lowest at contact, highest at passing
        'spine': {'r': (5, -8 * c, 0)},                                            # chest twists against the hips
        'head': {'r': (-2 + 2 * c2, 3 * c, 0)},
        'plume': {'r': (-6 - 12 * math.cos(4 * math.pi * t - 1.3), 0, -5 * math.sin(2 * math.pi * t - 1.0))},
        'thigh.L': {'r': (thL, 0, 0)}, 'thigh.R': {'r': (thR, 0, 0)},
        'shin.L': {'r': (knee(sn), 0, 0)}, 'shin.R': {'r': (knee(-sn), 0, 0)},
        'arm.L': {'r': (-0.75 * thL, 0, 0)}, 'arm.R': {'r': (-0.75 * thR, 0, 0)},  # each arm opposite its own leg
        'fore.L': {'r': (-10 - 14 * max(0.0, thL / 28), 0, 0)}, 'fore.R': {'r': (-10 - 14 * max(0.0, thR / 28), 0, 0)},
    }
walk = new_action('Walk')
for i in range(0, 25, 1): key(i, walk_pose((i % 24) / 24))
hit = new_action('Hit')
key(0, walk_pose(0)); key(3, {'spine': {'r': (-16, 0, 7)}, 'head': {'r': (-18, 0, -8)}, 'arm.L': {'r': (-30, 0, 0)}, 'arm.R': {'r': (-25, 0, 0)}, 'plume': {'r': (30, 0, 8)}, 'hips': {'l': (0, 0, 0.05)}})
key(10, walk_pose(0))
death = new_action('Death')
key(0, walk_pose(0))
key(6, {'spine': {'r': (-22, 0, 9)}, 'head': {'r': (-22, 0, 0)}, 'arm.L': {'r': (-60, 0, 0)}, 'arm.R': {'r': (-70, 0, 0)}, 'thigh.L': {'r': (-18, 0, 0)}, 'thigh.R': {'r': (22, 0, 0)}, 'plume': {'r': (35, 0, 0)}})
key(14, {'root': {'r': (0, 0, 0)}, 'hips': {'l': (0, -0.25, 0)}, 'thigh.L': {'r': (65, 0, 0)}, 'thigh.R': {'r': (55, 0, 0)}, 'shin.L': {'r': (-100, 0, 0)}, 'shin.R': {'r': (-90, 0, 0)}, 'spine': {'r': (-8, 0, 0)}, 'head': {'r': (12, 0, 0)}})
key(24, {'root': {'r': (-88, 0, 0)}, 'hips': {'l': (0, -0.05, 0)}, 'thigh.L': {'r': (8, 0, 0)}, 'thigh.R': {'r': (4, 0, 0)}, 'shin.L': {'r': (-12, 0, 0)}, 'shin.R': {'r': (-8, 0, 0)}, 'arm.L': {'r': (-140, 0, 0)}, 'arm.R': {'r': (-140, 0, 0)}, 'head': {'r': (-18, 0, 14)}, 'plume': {'r': (-25, 0, 0)}})
key(30, {'root': {'r': (-90, 0, 0)}, 'head': {'r': (-22, 0, 16)}, 'arm.L': {'r': (-150, 0, 0)}, 'arm.R': {'r': (-148, 0, 0)}})
def fcurves_of(act):
    if hasattr(act, 'fcurves'): return list(act.fcurves)
    out = []
    for layer in act.layers:
        for st in layer.strips:
            for cb in st.channelbags: out += list(cb.fcurves)
    return out
for act in (walk, hit, death):
    act.use_fake_user = True
    for fc in fcurves_of(act):
        for kp in fc.keyframe_points: kp.interpolation = 'BEZIER'
arm.animation_data.action = walk
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.export_scene.gltf(filepath=out, export_apply=False, export_yup=True, export_animations=True, export_animation_mode='ACTIONS', export_skins=True, export_image_format='JPEG', export_jpeg_quality=85)
print('exported', out)
