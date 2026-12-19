# Barracks (knights' hall) -> assets/models/tower_barracks.glb. Footprint ~4.2, height ~3.8 (Blender Z-up).
import sys, os, math; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
reset()
box((4.4, 3.6, 0.35), (0, 0, 0.17), 'stone', bevel=0.08)                         # stone plinth
box((3.6, 2.8, 1.5), (0, 0, 1.1), 'sandstone', bevel=0.05)                       # walls
for x in (-1.75, 1.75):                                                          # oak corner posts
    for y in (-1.35, 1.35): box((0.28, 0.28, 1.6), (x, y, 1.15), 'oak', bevel=0.03)
box((3.8, 0.22, 0.2), (0, -1.42, 1.85), 'oak'); box((3.8, 0.22, 0.2), (0, 1.42, 1.85), 'oak')   # top beams
# gabled roof: two slanted slabs + ridge
for s in (-1, 1):
    box((4.2, 1.85, 0.16), (0, s * 0.82, 2.48), 'roofBlue', rot=(math.radians(-32 * s), 0, 0), bevel=0.03)
box((4.3, 0.2, 0.2), (0, 0, 3.0), 'oakDark')
for x in (-1.8, 1.8):                                                            # gable ends (diamond, lower half hidden in the walls)
    box((0.2, 1.7, 1.7), (x, 0, 1.85), 'sandDark', rot=(math.radians(45), 0, 0), bevel=0.02)
# door with arch and lime banners
box((0.9, 0.12, 1.15), (0, -1.43, 0.92), 'oakDark', bevel=0.03)
cyl(0.45, 0.45, 0.12, (0, -1.43, 1.5), 'oakDark', v=16, rot=(math.radians(90), 0, 0), bevel=0)
for x in (-1.05, 1.05):
    box((0.5, 0.06, 0.9), (x, -1.46, 1.25), 'lime', bevel=0.02)
    cyl(0.28, 0.28, 0.08, (x, -1.5, 1.35), 'steel', v=12, rot=(math.radians(90), 0, 0), bevel=0)   # round shields
# windows
for x in (-1.2, 1.2): box((0.35, 0.1, 0.4), (x, 1.43, 1.25), 'black', bevel=0.01)
# flag pole with lime pennant
cyl(0.06, 0.06, 1.6, (1.6, 0, 3.6), 'oakDark', v=8, bevel=0)
box((0.05, 0.75, 0.42), (1.6, 0.4, 4.15), 'lime', bevel=0.01, name='flag')
# weapon rack
box((0.12, 1.0, 0.12), (-2.0, -0.6, 0.85), 'oak')
for y in (-0.95, -0.6, -0.25): cyl(0.04, 0.0, 1.3, (-2.05, y, 1.0), 'steel', v=6, bevel=0)
export(sys.argv[sys.argv.index('--') + 1])
