# Put an AI-made boss mesh on the KayKit barbarian rig and keep its Walk / Hit / Death clips.
# usage: python3 tools/blender/boss_ai_rig.py -- boss.obj tex.jpg emis.png joints.json assets/models/enemy_boss_ai.glb
#   boss.obj   prepped mesh (tools/ai/prep.py): feet on z=0, front = -Y, UVs
#   tex.jpg    projected colour texture (tools/ai/bake.py); emis.png: glow mask (green eyes / axe runes) as an emissive map
#   joints.json  joint positions read off the concept image, as fractions of the silhouette box (see docs/AI_ASSETS.md)
# Steps: 1) sample every clip in armature space, 2) pose the rig in Walk frame 0 and make that the rest pose,
# 3) move the joints onto the AI body, 4) re-key every clip from the samples (so the motion survives the new rest),
# 5) distance skinning, the axe held rigidly by hand.l, 6) export GLB with the three clips.
import bpy, sys, json, math
from mathutils import Vector, Matrix, Quaternion
obj_p, tex_p, emis_p, joints_p, out_p = sys.argv[sys.argv.index('--') + 1:][:5]
J = json.load(open(joints_p))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='assets/models/enemy_boss_kk.glb')
arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']: bpy.data.objects.remove(o, do_unlink=True)
DEF = ['hips', 'spine', 'chest', 'head', 'upperarm.l', 'lowerarm.l', 'wrist.l', 'hand.l', 'handslot.l', 'upperarm.r', 'lowerarm.r',
       'wrist.r', 'hand.r', 'handslot.r', 'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l', 'upperleg.r', 'lowerleg.r', 'foot.r', 'toes.r']
scene = bpy.context.scene
ad = arm.animation_data
clips = {a.name: a for a in bpy.data.actions}
order = [b.name for b in arm.data.bones]  # parents come before children

# 1) sample every clip, armature space
samples = {}
for name, act in clips.items():
    ad.action = act
    f0, f1 = int(act.frame_range[0]), int(math.ceil(act.frame_range[1]))
    frames = []
    for f in range(f0, f1 + 1):
        scene.frame_set(f)
        frames.append({b: arm.pose.bones[b].matrix.copy() for b in order})
    samples[name] = (f0, frames)

# 2) Walk frame 0 becomes the rest pose
ad.action = clips['Walk']; scene.frame_set(int(clips['Walk'].frame_range[0]))
bpy.context.view_layer.objects.active = arm; arm.select_set(True)
bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
ad.action = None
for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
rest_old = {b: arm.data.bones[b].matrix_local.copy() for b in order}

# 3) move joints onto the AI body (Blender: Z up, front -Y)
bpy.ops.wm.obj_import(filepath=obj_p, forward_axis='Y', up_axis='Z')
body = [o for o in scene.objects if o.type == 'MESH'][0]; body.name = 'Boss'
vs = [body.matrix_world @ v.co for v in body.data.vertices]
mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
def at(fx, fz):  # silhouette fractions -> point inside the body (mid depth of nearby vertices)
    x = mn.x + fx * (mx.x - mn.x); z = mx.z - fz * (mx.z - mn.z)
    near = [v.y for v in vs if abs(v.x - x) < 0.06 and abs(v.z - z) < 0.06]
    y = (min(near) + max(near)) / 2 if near else (mn.y + mx.y) / 2
    return Vector((x, y, z))
P = {k: at(*v) for k, v in J['points'].items()}
chains = J['chains']   # bone -> [head point, tail point]
bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.objects.active = arm
# scale rig to the body first so the control bones end up in a sensible place
eb_h = max(rest_old[b].translation.z for b in order) - min(rest_old[b].translation.z for b in order)
s = (mx.z - mn.z) * 0.8 / max(eb_h, 1e-3)
arm.scale = (s, s, s); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
for b, (h, t) in chains.items():
    if b not in eb: continue
    roll = eb[b].roll
    eb[b].use_connect = False
    eb[b].head = P[h]; eb[b].tail = P[t]; eb[b].roll = roll
for b, pt in J.get('feet', {}).items():  # feet keep their own direction (forward), only move to the ankle
    if b in eb:
        d = eb[b].tail - eb[b].head; eb[b].use_connect = False; eb[b].head = P[pt].copy(); eb[b].head.z = max(P[pt].z, 0.06)
        eb[b].tail = eb[b].head + d
for b in ['handslot.l', 'handslot.r', 'toes.l', 'toes.r']:  # follow their parents
    if b in eb and eb[b].parent:
        p = eb[b].parent; d = eb[b].tail - eb[b].head
        eb[b].head = p.tail.copy(); eb[b].tail = p.tail + d.normalized() * 0.08
bpy.ops.object.mode_set(mode='OBJECT')
rest_new = {b: arm.data.bones[b].matrix_local.copy() for b in order}

# 4) re-key every clip: each bone's local motion (relative to its parent, from the reference pose) is replayed
#    on the new rest. Bones point a little differently now, so the motion is approximate but keeps its rhythm.
AMP = J.get('amplitude', {'upperleg': 0.5, 'lowerleg': 0.6, 'foot': 0.6, 'upperarm': 0.6, 'lowerarm': 0.7})
parent = {b: (arm.data.bones[b].parent.name if arm.data.bones[b].parent else None) for b in order}
new_acts = {}
for name, (f0, frames) in samples.items():
    act = bpy.data.actions.new(name + '_rt'); act.use_fake_user = True
    ad.action = act
    for i, fr in enumerate(frames):
        f = f0 + i
        for b in order:
            pb = arm.pose.bones[b]; p = parent[b]
            if p: d = (rest_old[p].inverted() @ rest_old[b]).inverted() @ (fr[p].inverted() @ fr[b])
            else: d = rest_old[b].inverted() @ fr[b]
            loc, rot, sc = d.decompose()
            k = AMP.get(b.split('.')[0], 1.0)  # bones point a bit differently now: soften the swing so limbs don't over-reach
            pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = Quaternion().slerp(rot, k) if k < 1 else rot
            pb.location = loc * s * (0.6 if b == 'hips' else 1.0) if b in ('root', 'hips') else Vector((0, 0, 0))
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if b in ('root', 'hips'): pb.keyframe_insert('location', frame=f)
    new_acts[name] = act
for a in list(clips.values()): bpy.data.actions.remove(a)
for name, act in new_acts.items(): act.name = name
ad.action = None
for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)

# 5) skinning
for o in scene.objects: o.select_set(False)
body.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
for b in arm.data.bones: b.use_deform = b.name in DEF and not b.name.startswith('handslot')
bpy.ops.object.parent_set(type='ARMATURE_NAME')   # empty groups; weights below
# Bone-heat skinning fails on these AI meshes (not watertight), so weight by distance to each bone segment:
# w = 1/d^4 over the 3 nearest bones. Everything above the neck belongs to the head (horns, helmet).
segs = {}
for bn in arm.data.bones:
    if bn.use_deform: segs[bn.name] = (arm.matrix_world @ bn.head_local, arm.matrix_world @ bn.tail_local)
neck_z = segs['head'][0].z
def seg_d(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9))); return (p - (a + ab * t)).length
vg = {n: body.vertex_groups.get(n) or body.vertex_groups.new(name=n) for n in segs}
for v in body.data.vertices:
    p = body.matrix_world @ v.co
    if p.z > neck_z + 0.02:
        vg['head'].add([v.index], 1.0, 'REPLACE'); continue
    ds = sorted((seg_d(p, *ab), n) for n, ab in segs.items())[:3]
    ws = [(1.0 / max(d, 0.02) ** 4, n) for d, n in ds]; tot = sum(w for w, _ in ws)
    for w, n in ws:
        if w / tot > 0.02: vg[n].add([v.index], w / tot, 'REPLACE')
print('weighted groups', len({max(v.groups, key=lambda g: g.weight).group for v in body.data.vertices if len(v.groups)}))
# axe: rigid on hand.l
ax = J.get('axe')
if ax:
    hg = body.vertex_groups.get('hand.l') or body.vertex_groups.new(name='hand.l')
    poly = [(mn.x + px * (mx.x - mn.x), mx.z - pz * (mx.z - mn.z)) for px, pz in ax['poly']]
    def inside(x, z):
        c = False; n = len(poly)
        for i in range(n):
            x1, z1 = poly[i]; x2, z2 = poly[(i + 1) % n]
            if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1 + 1e-9) + x1: c = not c
        return c
    shaft = [Vector((mn.x + a * (mx.x - mn.x), 0, mx.z - b * (mx.z - mn.z))) for a, b in ax['shaft']]
    def on_shaft(x, z):
        a, b = shaft; ab = b - a; p = Vector((x, 0, z)) - a
        t = max(0, min(1, p.dot(ab) / ab.length_squared))
        return (p - ab * t).length < ax['shaft_r'] * (mx.x - mn.x)
    def seg2(x, z, a, b):  # 2D (x, z) distance to a joint segment
        p = Vector((x, 0, z)); a = Vector((a.x, 0, a.z)); b = Vector((b.x, 0, b.z)); ab = b - a
        t = max(0, min(1, (p - a).dot(ab) / max(ab.length_squared, 1e-9))); return (p - (a + ab * t)).length
    if 'pommel' in ax:
        px_, pz_, pr_ = ax['pommel']; pm = (mn.x + px_ * (mx.x - mn.x), mx.z - pz_ * (mx.z - mn.z), pr_ * (mx.x - mn.x))
    front = {}
    for v in body.data.vertices:
        k = (round(v.co.x / 0.03), round(v.co.z / 0.03)); front[k] = min(front.get(k, 9), v.co.y)
    n = 0
    for v in body.data.vertices:
        x, z = v.co.x, v.co.z
        near_leg = any(seg2(x, z, P[a], P[b]) < ax.get('leg_r', 0.05) * (mx.x - mn.x) for a, b in ax.get('legs', []))
        in_pommel = 'pommel' in ax and math.hypot(x - pm[0], z - pm[1]) < pm[2]
        if inside(x, z) or in_pommel or (on_shaft(x, z) and (not near_leg or v.co.y < front[(round(x / 0.03), round(z / 0.03))] + ax['depth'])):
            for g in body.vertex_groups: g.remove([v.index])
            hg.add([v.index], 1.0, 'REPLACE'); n += 1
    print('axe verts', n)

import os
if os.environ.get('RIG_DEBUG'):  # dump each vertex's main bone for a 2D check (tools/ai/rig_debug.py)
    names = {g.index: g.name for g in body.vertex_groups}
    dump = []
    for v in body.data.vertices:
        best = max(v.groups, key=lambda g: g.weight, default=None)
        dump.append([round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4), names[best.group] if best else ''])
    json.dump(dump, open(os.environ['RIG_DEBUG'], 'w'))
# material: colour map + emissive glow map
mat = bpy.data.materials.new('BossMat'); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load(tex_p)
nt.links.new(ti.outputs['Color'], bsdf.inputs['Base Color'])
te = nt.nodes.new('ShaderNodeTexImage'); te.image = bpy.data.images.load(emis_p)
nt.links.new(te.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1.0
bsdf.inputs['Roughness'].default_value = 1.0; bsdf.inputs['Specular IOR Level'].default_value = 0.2
body.data.materials.clear(); body.data.materials.append(mat)
# NLA tracks so the exporter writes every clip
ad = arm.animation_data or arm.animation_data_create()
for a in bpy.data.actions:
    tr = ad.nla_tracks.new(); tr.name = a.name; tr.strips.new(a.name, int(a.frame_range[0]), a)
for o in list(scene.objects):
    if o not in (arm, body): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=out_p, export_format='GLB', export_animations=True, export_nla_strips=True,
                          export_image_format='JPEG', export_jpeg_quality=82, export_apply=False)
print('exported', out_p, [a.name for a in bpy.data.actions])
