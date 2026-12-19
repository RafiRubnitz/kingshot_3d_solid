# Enemy models -> assets/models/enemy_<id>.glb (all five). Blender Z-up, front = -Y (glTF +Z).
# Animated parts are separate objects named legL, legR, armL, armR, head, torso (origin at the joint);
# the sapper also has 'fuse'. Height ~1.55 before the game's per-enemy scale.
# usage: python3 enemies.py -- <outDir> [id ...]
import sys, os, math; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
R = math.radians

def biped(c):
    """c: dict of material names: tunic, legs, arms, skin, boots. Returns dict part -> list of objects."""
    P = {k: [] for k in ('legL', 'legR', 'armL', 'armR', 'head', 'torso', 'body')}
    for side, key in ((-1, 'legL'), (1, 'legR')):
        x = 0.15 * side
        P[key] += [box((0.2, 0.22, 0.36), (x, 0, 0.27), c['legs'], bevel=0.05),
                   box((0.24, 0.32, 0.14), (x, -0.04, 0.07), c['boots'], bevel=0.05)]
    P['torso'] += [cyl(0.3, 0.36, 0.5, (0, 0, 0.74), c['tunic'], v=10, bevel=0.06),
                   cyl(0.33, 0.33, 0.1, (0, 0, 0.5), 'oakDark', v=10, bevel=0.02),
                   box((0.1, 0.06, 0.08), (0, -0.33, 0.5), 'gold', bevel=0.01)]
    for side, key in ((-1, 'armL'), (1, 'armR')):
        x = 0.42 * side
        P[key] += [cyl(0.1, 0.085, 0.38, (x, 0, 0.78), c['arms'], v=10, bevel=0.02),
                   sphere(0.09, (x, 0, 0.56), c['skin'], seg=10)]
        P['body'].append(sphere(0.15, (x * 0.95, 0, 0.98), c.get('pauldron', c['tunic']), seg=12, scale=(1, 1, 0.75)))
    P['head'] += [sphere(0.27, (0, 0, 1.25), c['skin'], seg=12),
                  sphere(0.035, (-0.09, -0.245, 1.27), 'black', seg=8), sphere(0.035, (0.09, -0.245, 1.27), 'black', seg=8)]
    return P

def finish(P, path, extra_joints=None):
    joints = {'legL': (-0.15, 0, 0.45), 'legR': (0.15, 0, 0.45), 'armL': (-0.42, 0, 0.96), 'armR': (0.42, 0, 0.96),
              'head': (0, 0, 1.08), 'torso': (0, 0, 0.74), 'body': (0, 0, 0)}
    joints.update(extra_joints or {})
    for name, objs in P.items():
        if objs: join(objs, name, joints[name])
    export(path)

def shield(out):
    reset(); P = biped({'tunic': 'crimson', 'legs': 'iron', 'arms': 'crimson', 'skin': 'skin', 'boots': 'oakDark', 'pauldron': 'steel'})
    P['head'] += [sphere(0.29, (0, 0, 1.32), mat('steel', None, 0.35, 0.7), seg=12, scale=(1, 1, 0.8)),
                  box((0.06, 0.34, 0.24), (0, 0.04, 1.62), 'crimson', bevel=0.02)]
    # kite shield carried in front of the body
    sh = [cyl(0.36, 0.0, 0.8, (0, 0, 0), 'orange', v=4, bevel=0.0)]
    o = sh[0]; o.scale = (1, 0.12, 1); o.rotation_euler = (R(180), 0, R(45)); o.location = (0, -0.52, 0.72)
    o2 = box((0.32, 0.05, 0.42), (0, -0.53, 0.9), 'orange', bevel=0.03)
    P['body'] += [o, o2, box((0.12, 0.04, 0.2), (0, -0.57, 0.85), 'gold', bevel=0.01)]
    P['armR'] += [cyl(0.03, 0.03, 1.3, (0.44, -0.2, 0.7), 'oak', v=6, rot=(R(-30), 0, 0), bevel=0),
                  cyl(0.06, 0.0, 0.2, (0.44, -0.53, 1.27), 'steel', v=6, rot=(R(-30), 0, 0), bevel=0)]
    finish(P, out)

def soldier(out):
    reset(); P = biped({'tunic': 'crimson', 'legs': 'leather', 'arms': 'crimson', 'skin': 'skin', 'boots': 'oakDark', 'pauldron': 'crimsonDark'})
    P['torso'] += [box((0.42, 0.08, 0.34), (0, -0.3, 0.8), mat('steel', None, 0.35, 0.7), bevel=0.04)]
    P['head'] += [sphere(0.28, (0, 0, 1.3), mat('steel', None, 0.35, 0.7), seg=12, scale=(1, 1, 0.7)),
                  box((0.62, 0.62, 0.04), (0, 0, 1.24), mat('steel', None, 0.35, 0.7), bevel=0.02)]
    P['armR'] += [box((0.06, 0.06, 0.8), (0.42, -0.2, 0.85), 'steel', rot=(R(-35), 0, 0), bevel=0.01),
                  box((0.24, 0.07, 0.05), (0.42, -0.06, 0.62), 'gold', bevel=0.01)]
    P['armL'] += [cyl(0.2, 0.2, 0.05, (-0.52, -0.05, 0.72), 'steel', v=10, rot=(0, R(90), 0), bevel=0.01)]
    finish(P, out)

def runner(out):
    reset(); P = biped({'tunic': 'leather', 'legs': 'oakDark', 'arms': 'leather', 'skin': 'skin', 'boots': 'black'})
    P['head'] += [sphere(0.28, (0, 0, 1.3), mat('gold', None, 0.3, 0.8), seg=12, scale=(1, 1, 0.72))]
    for s in (-1, 1):
        P['head'].append(box((0.04, 0.3, 0.14), (0.28 * s, 0.1, 1.4), 'white', rot=(R(25), 0, R(-15 * s)), bevel=0.01))
        k = 'armL' if s < 0 else 'armR'
        P[k].append(box((0.04, 0.05, 0.36), (0.42 * s, -0.12, 0.46), 'steel', rot=(R(-40), 0, 0), bevel=0.005))
    P['torso'].append(box((0.5, 0.1, 0.12), (0, -0.05, 1.0), 'crimson', rot=(0, 0, 0), bevel=0.03))   # scarf
    finish(P, out)

def sapper(out):
    reset(); P = biped({'tunic': 'leather', 'legs': 'oakDark', 'arms': 'leather', 'skin': 'skin', 'boots': 'black', 'pauldron': 'crimsonDark'})
    hood = mat('hood', '#6b2135', 0.8)
    P['head'] += [sphere(0.31, (0, 0.04, 1.3), hood, seg=12, scale=(1, 1, 0.95)),
                  cyl(0.08, 0.08, 0.06, (-0.1, -0.27, 1.28), mat('goggle', '#4ade80', 0.15, 0.3, emit=0.5), v=12, rot=(R(90), 0, 0), bevel=0),
                  cyl(0.08, 0.08, 0.06, (0.1, -0.27, 1.28), mat('goggle'), v=12, rot=(R(90), 0, 0), bevel=0)]
    P['body'] += [sphere(0.26, (0, 0.38, 0.85), mat('bomb', '#1f2937', 0.4, 0.6), seg=14),
                  cyl(0.05, 0.05, 0.12, (0, 0.4, 1.13), 'oakDark', v=8, bevel=0)]
    P['fuse'] = [sphere(0.07, (0, 0.4, 1.22), mat('spark', '#fb923c', 0.5, 0, emit=3.0), seg=8)]
    finish(P, out, {'fuse': (0, 0.4, 1.22)})

def boss(out):
    reset()
    dark = mat('bossIron', '#334155', 0.35, 0.75)
    P = biped({'tunic': dark, 'legs': dark, 'arms': 'crimsonDark', 'skin': 'skin', 'boots': 'black', 'pauldron': dark})
    P['head'] += [cyl(0.24, 0.27, 0.14, (0, 0, 1.5), mat('gold', None, 0.3, 0.8), v=10, bevel=0.01)]
    for i in range(5):
        a = i / 5 * 2 * math.pi
        P['head'].append(cyl(0.05, 0.0, 0.16, (0.23 * math.cos(a), 0.23 * math.sin(a), 1.64), 'gold', v=4, bevel=0))
    for s in (-1, 1):
        P['body'] += [cyl(0.07, 0.0, 0.3, (0.42 * s, 0, 1.15), 'white', v=6, rot=(0, R(25 * s), 0), bevel=0)]
    rune = mat('rune', '#a3ff1a', 0.4, 0, emit=1.2)
    P['armL'] += [box((0.06, 0.55, 0.75), (-0.58, -0.1, 0.62), dark, bevel=0.03),
                  box((0.07, 0.16, 0.4), (-0.62, -0.1, 0.62), rune, bevel=0.01)]
    P['armR'] += [cyl(0.035, 0.035, 1.3, (0.44, -0.15, 0.62), 'oakDark', v=6, bevel=0),
                  box((0.05, 0.32, 0.3), (0.44, -0.15, 1.22), 'steel', bevel=0.02)]
    P['body'].append(box((0.62, 0.06, 0.85), (0, 0.33, 0.65), 'crimsonDark', rot=(R(-8), 0, 0), bevel=0.02))   # cape
    finish(P, out)

out = sys.argv[sys.argv.index('--') + 1]
ids = sys.argv[sys.argv.index('--') + 2:] or ['shield', 'soldier', 'runner', 'sapper', 'boss']
for i in ids: globals()[i](os.path.join(out, f'enemy_{i}.glb'))
