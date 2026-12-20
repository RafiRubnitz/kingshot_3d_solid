# Find how far the AI mesh is turned from the concept image: try every yaw (5° steps), compare the mesh's
# front silhouette with the image's alpha, print the best. Pass that yaw to prep.py as its 4th argument.
# usage: python3 fit_yaw.py mesh.obj front_rgba.png
import sys, numpy as np
from PIL import Image, ImageDraw
V, F = [], []
for l in open(sys.argv[1]):
    t = l.split()
    if not t: continue
    if t[0] == 'v': V.append([float(x) for x in t[1:4]])
    elif t[0] == 'f': F.append([int(x.split('/')[0]) - 1 for x in t[1:4]])
V, F = np.array(V), np.array(F)
a = np.array(Image.open(sys.argv[2]))[:, :, 3] > 20
ys, xs = np.where(a); R = 256
ref = np.array(Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype(np.uint8) * 255).resize((R, R))) > 127
res = []
for deg in range(-60, 61, 5):
    th = np.radians(deg); X = V[:, 0] * np.cos(th) - V[:, 1] * np.sin(th); Z = V[:, 2]
    px = (X - X.min()) / (X.max() - X.min()) * (R - 1); py = (Z.max() - Z) / (Z.max() - Z.min()) * (R - 1)
    im = Image.new('L', (R, R), 0); d = ImageDraw.Draw(im)
    for f in F: d.polygon([(px[i], py[i]) for i in f], fill=255)
    m = np.array(im) > 127; res.append(((m & ref).sum() / (m | ref).sum(), deg))
res.sort(reverse=True); print('best yaw', res[0][1], 'iou', round(res[0][0], 3), '| yaw 0 iou', round(dict((d, i) for i, d in res)[0], 3))
