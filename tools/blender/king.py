# The king -> assets/models/king.glb. Blender Z-up, front = -Y. Game units before the king's 1.18 scale.
# Named parts the game moves: 'cape' (origin at the shoulders, swings) and 'xbow' (origin at the grip, recoils).
import sys, os, math; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
R = math.radians
reset()
robe = mat('robe', '#1d4ed8', 0.6); fur = mat('fur', '#f8fafc', 0.9); gold = mat('gold', None, 0.35, 0.3)
ruby = mat('ruby', '#e11d48', 0.2, 0.2, emit=0.4); beard = mat('beard', '#e5e7eb', 0.85)
body = []
for x in (-0.17, 0.17): body.append(box((0.22, 0.26, 0.14), (x, -0.04, 0.07), 'oakDark', bevel=0.05))      # boots
body += [cyl(0.55, 0.42, 0.75, (0, 0, 0.5), robe, v=16, bevel=0.04),            # robe skirt
         cyl(0.56, 0.56, 0.09, (0, 0, 0.14), fur, v=16, bevel=0.03),            # fur hem
         cyl(0.42, 0.4, 0.45, (0, 0, 1.0), robe, v=16, bevel=0.05),             # chest
         cyl(0.44, 0.44, 0.1, (0, 0, 0.86), gold, v=16, bevel=0.02),            # belt
         box((0.14, 0.06, 0.12), (0, -0.44, 0.86), ruby, bevel=0.02),
         sphere(0.2, (-0.44, 0, 1.12), fur, seg=12, scale=(1, 1, 0.8)), sphere(0.2, (0.44, 0, 1.12), fur, seg=12, scale=(1, 1, 0.8)),
         cyl(0.11, 0.09, 0.42, (-0.46, -0.12, 0.88), robe, v=10, rot=(R(30), 0, 0), bevel=0.02),        # arms reaching forward
         cyl(0.11, 0.09, 0.42, (0.46, -0.12, 0.88), robe, v=10, rot=(R(30), 0, 0), bevel=0.02),
         sphere(0.36, (0, 0, 1.5), 'skin', seg=16),                                # head
         sphere(0.045, (-0.12, -0.33, 1.55), 'black', seg=8), sphere(0.045, (0.12, -0.33, 1.55), 'black', seg=8),
         sphere(0.07, (0, -0.37, 1.47), 'skin', seg=8)]                            # nose
bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.3, depth=0.5, location=(0, -0.24, 1.25), rotation=(R(195), 0, 0))
body.append(fin(bpy.context.object, beard, 0.02))                                  # beard
body += [cyl(0.38, 0.33, 0.28, (0, 0, 1.86), gold, v=10, bevel=0.02)]              # crown band
for i in range(5):
    a = i / 5 * 2 * math.pi + R(90)
    body.append(cyl(0.08, 0.0, 0.2, (0.33 * math.cos(a), 0.33 * math.sin(a), 2.08), gold, v=4, bevel=0))
    body.append(sphere(0.05, (0.37 * math.cos(a), 0.37 * math.sin(a), 1.88), ruby, seg=8))
join(body, 'body', (0, 0, 0))
cape = [box((0.86, 0.08, 1.15), (0, 0.42, 0.72), mat('capeRed', '#b91c1c', 0.7), bevel=0.03),
        box((0.9, 0.12, 0.12), (0, 0.4, 1.27), fur, bevel=0.04)]
join(cape, 'cape', (0, 0.4, 1.27))
xb = [box((0.16, 0.85, 0.14), (0.48, -0.4, 0.85), 'oak', bevel=0.03),
      box((0.92, 0.1, 0.1), (0.48, -0.75, 0.88), gold, bevel=0.03),
      cyl(0.012, 0.012, 0.9, (0.48, -0.68, 0.88), 'white', v=4, rot=(0, R(90), 0), bevel=0)]
join(xb, 'xbow', (0.48, -0.4, 0.85))
export(sys.argv[sys.argv.index('--') + 1])
