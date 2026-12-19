# Rigged + animated sword soldier -> assets/models/enemy_soldier_rig.glb
# One skinned mesh on an armature; actions Walk (loop), Hit, Death. Blender Z-up, front = -Y.
# Rigid skinning: every body piece follows one bone (chunky toy look, no joint tearing because pieces overlap).
import sys, os, math; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import bpy
R = math.radians
reset()
scn = bpy.context.scene; scn.render.fps = 30

# ---------- armature ----------
bpy.ops.object.armature_add(location=(0, 0, 0)); arm = bpy.context.object; arm.name = 'rig'
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones; eb.remove(eb[0])
def bone(name, head, tail, parent=None):
    b = eb.new(name); b.head = head; b.tail = tail; b.roll = 0
    if parent: b.parent = eb[parent]; b.use_connect = False
    return b
bone('root', (0, 0, 0), (0, 0.3, 0))
bone('hips', (0, 0, 0.5), (0, 0, 0.62), 'root')
bone('spine', (0, 0, 0.62), (0, 0, 0.95), 'hips')
bone('head', (0, 0, 1.02), (0, 0, 1.5), 'spine')
bone('plume', (0, 0.05, 1.55), (0, 0.18, 1.85), 'head')
bone('cape', (0, 0.3, 0.98), (0, 0.34, 0.45), 'spine')
for s, n in ((-1, 'L'), (1, 'R')):
    bone(f'thigh.{n}', (0.15 * s, 0, 0.48), (0.15 * s, 0, 0.27), 'hips')
    bone(f'shin.{n}', (0.15 * s, 0, 0.27), (0.15 * s, 0, 0.07), f'thigh.{n}')
    bone(f'arm.{n}', (0.42 * s, 0, 0.95), (0.42 * s, 0, 0.72), 'spine')
    bone(f'fore.{n}', (0.42 * s, 0, 0.72), (0.42 * s, 0, 0.52), f'arm.{n}')
bone('sword', (0.42, -0.05, 0.52), (0.42, -0.6, 0.85), 'fore.R')
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- body pieces, each tagged with its bone ----------
STEEL = mat('steelBright', '#c3ccd8', 0.35, 0.25); TUNIC = mat('crimson'); DARK = mat('crimsonDark')
pieces = []
def piece(o, b): pieces.append((o, b)); return o
for s, n in ((-1, 'L'), (1, 'R')):
    x = 0.15 * s
    piece(box((0.2, 0.22, 0.24), (x, 0, 0.36), 'leather', bevel=0.05), f'thigh.{n}')
    piece(box((0.19, 0.21, 0.2), (x, 0, 0.17), 'iron', bevel=0.05), f'shin.{n}')
    piece(box((0.24, 0.32, 0.12), (x, -0.05, 0.06), 'oakDark', bevel=0.05), f'shin.{n}')
    piece(cyl(0.1, 0.09, 0.24, (0.42 * s, 0, 0.84), TUNIC, v=10, bevel=0.02), f'arm.{n}')
    piece(cyl(0.085, 0.08, 0.2, (0.42 * s, 0, 0.63), 'leather', v=10, bevel=0.02), f'fore.{n}')
    piece(sphere(0.09, (0.42 * s, 0, 0.51), 'skin', seg=10), f'fore.{n}')
    piece(sphere(0.16, (0.4 * s, 0, 0.99), STEEL, seg=12, scale=(1, 1, 0.72)), 'spine')      # pauldrons
piece(cyl(0.31, 0.35, 0.18, (0, 0, 0.56), TUNIC, v=14, bevel=0.04), 'hips')                 # skirt
piece(cyl(0.34, 0.34, 0.08, (0, 0, 0.64), 'oakDark', v=14, bevel=0.02), 'hips')              # belt
piece(box((0.1, 0.06, 0.08), (0, -0.34, 0.64), 'gold', bevel=0.01), 'hips')
piece(cyl(0.3, 0.33, 0.34, (0, 0, 0.82), TUNIC, v=14, bevel=0.05), 'spine')                 # chest
piece(sphere(0.3, (0, -0.12, 0.84), STEEL, seg=14, scale=(1.05, 0.75, 0.62)), 'spine')                # breastplate
piece(box((0.5, 0.06, 0.55), (0, 0.3, 0.7), DARK, rot=(R(8), 0, 0), bevel=0.02), 'cape')              # cape
piece(sphere(0.27, (0, 0, 1.25), 'skin', seg=14), 'head')
piece(sphere(0.035, (-0.09, -0.245, 1.27), 'black', seg=8), 'head'); piece(sphere(0.035, (0.09, -0.245, 1.27), 'black', seg=8), 'head')
piece(box((0.16, 0.05, 0.03), (0, -0.25, 1.17), 'crimsonDark', bevel=0.01), 'head')          # stern mouth
piece(sphere(0.29, (0, 0, 1.31), STEEL, seg=14, scale=(1, 1, 0.72)), 'head')                  # helmet
piece(box((0.5, 0.06, 0.06), (0, -0.25, 1.3), STEEL, bevel=0.02), 'head')                    # visor brim
piece(box((0.06, 0.3, 0.32), (0, 0.12, 1.7), TUNIC, bevel=0.03), 'plume')
piece(box((0.06, 0.06, 0.75), (0.42, -0.32, 0.7), STEEL, rot=(R(-58), 0, 0), bevel=0.01), 'sword')   # blade
piece(box((0.26, 0.07, 0.05), (0.42, -0.08, 0.55), 'gold', bevel=0.01), 'sword')                     # guard
piece(cyl(0.19, 0.19, 0.05, (-0.53, -0.04, 0.68), STEEL, v=16, rot=(0, R(90), 0), bevel=0.01), 'fore.L')  # buckler
piece(sphere(0.05, (-0.56, -0.04, 0.68), 'gold', seg=8), 'fore.L')

for o, b in pieces:
    bpy.context.view_layer.objects.active = o
    if o.modifiers: bpy.ops.object.modifier_apply(modifier="bv")
    vg = o.vertex_groups.new(name=b); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
bpy.ops.object.select_all(action='DESELECT')
for o, _ in pieces: o.select_set(True)
bpy.context.view_layer.objects.active = pieces[0][0]; bpy.ops.object.join()
body = bpy.context.object; body.name = 'soldier_body'
body.parent = arm; md = body.modifiers.new('rig', 'ARMATURE'); md.object = arm

# ---------- animation ----------
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='POSE')
for pb in arm.pose.bones: pb.rotation_mode = 'XYZ'
P = arm.pose.bones
def key(f, pose):
    for b, v in pose.items():
        pb = P[b]
        if 'r' in v: pb.rotation_euler = [R(a) for a in v['r']]; pb.keyframe_insert('rotation_euler', frame=f)
        if 'l' in v: pb.location = v['l']; pb.keyframe_insert('location', frame=f)
def clear_pose():
    for pb in P: pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)
def new_action(name):
    clear_pose(); act = bpy.data.actions.new(name); arm.animation_data_create(); arm.animation_data.action = act; return act

def walk_pose(t):  # t in [0,1)
    s = math.sin(t * 2 * math.pi); c = math.cos(t * 2 * math.pi); s2 = math.sin(t * 4 * math.pi)
    return {
        'root': {'l': (0, 0, 0.0)},
        'hips': {'l': (0, 0.05 * abs(s2) - 0.03, 0), 'r': (0, 6 * s, 0)},
        'spine': {'r': (8, -9 * s, 0)},                                   # lean forward, twist against hips
        'head': {'r': (-4 + 3 * s2, 5 * s, 0)},
        'plume': {'r': (-10 - 14 * math.sin(t * 4 * math.pi - 1.2), 0, -8 * math.sin(t * 2 * math.pi - 1.0))},  # lagging sway
        'thigh.L': {'r': (38 * s, 0, 0)}, 'thigh.R': {'r': (-38 * s, 0, 0)},
        'shin.L': {'r': (-max(0, -c) * 45, 0, 0)}, 'shin.R': {'r': (-max(0, c) * 45, 0, 0)},
        'arm.L': {'r': (-34 * s, 0, -6)}, 'arm.R': {'r': (30 * s - 10, 0, 6)},
        'fore.L': {'r': (-25, 0, 0)}, 'fore.R': {'r': (-30 - 10 * s, 0, 0)},
        'sword': {'r': (6 * s, 0, 0)},
        'cape': {'r': (-6 - 10 * abs(math.sin(t * 2 * math.pi - 0.9)), 0, 0)},
    }
walk = new_action('Walk'); N = 24
for i in range(0, N + 1, 2): key(i, walk_pose((i % N) / N))
hit = new_action('Hit')
key(0, walk_pose(0)); key(3, {'spine': {'r': (-18, 0, 8)}, 'head': {'r': (-22, 0, -10)}, 'arm.L': {'r': (-40, 0, -25)}, 'arm.R': {'r': (-30, 0, 25)}, 'plume': {'r': (35, 0, 10)}, 'hips': {'l': (0, 0, 0.06)}})
key(10, walk_pose(0))
death = new_action('Death')
key(0, walk_pose(0))
key(6, {'spine': {'r': (-25, 0, 10)}, 'head': {'r': (-25, 0, 0)}, 'arm.L': {'r': (-70, 0, -40)}, 'arm.R': {'r': (-80, 0, 40)}, 'thigh.L': {'r': (-20, 0, 0)}, 'thigh.R': {'r': (25, 0, 0)}, 'plume': {'r': (40, 0, 0)}})
key(14, {'root': {'r': (0, 0, 0), 'l': (0, 0, 0)}, 'hips': {'l': (0, -0.2, 0)}, 'thigh.L': {'r': (70, 0, 0)}, 'thigh.R': {'r': (60, 0, 0)}, 'shin.L': {'r': (-110, 0, 0)}, 'shin.R': {'r': (-100, 0, 0)}, 'spine': {'r': (-10, 0, 0)}, 'head': {'r': (15, 0, 0)}, 'sword': {'r': (40, 0, 0)}})
key(24, {'root': {'r': (-88, 0, 0), 'l': (0, 0.0, 0)}, 'hips': {'l': (0, -0.05, 0)}, 'thigh.L': {'r': (10, 0, 0)}, 'thigh.R': {'r': (5, 0, 0)}, 'shin.L': {'r': (-15, 0, 0)}, 'shin.R': {'r': (-10, 0, 0)}, 'arm.L': {'r': (-150, 0, -30)}, 'arm.R': {'r': (-150, 0, 30)}, 'head': {'r': (-20, 0, 15)}, 'plume': {'r': (-30, 0, 0)}, 'sword': {'r': (60, 0, 0)}})
key(30, {'root': {'r': (-90, 0, 0)}, 'head': {'r': (-25, 0, 18)}, 'arm.L': {'r': (-160, 0, -35)}, 'arm.R': {'r': (-155, 0, 35)}})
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
out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.export_scene.gltf(filepath=out, export_apply=False, export_yup=True, export_animations=True, export_animation_mode='ACTIONS', export_skins=True)
print("exported", out)
