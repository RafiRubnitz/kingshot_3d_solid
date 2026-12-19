# Project front/back concept images onto the UV-unwrapped AI mesh (orthographic, with occlusion), fill gaps.
import sys, numpy as np, cv2
from PIL import Image
obj, front_p, back_p, out_p = sys.argv[1:5]
flip_y = len(sys.argv) > 5 and sys.argv[5] == 'flip'
V, VT, VN, F = [], [], [], []
for line in open(obj):
    t = line.split()
    if not t: continue
    if t[0] == 'v': V.append([float(x) for x in t[1:4]])
    elif t[0] == 'vt': VT.append([float(x) for x in t[1:3]])
    elif t[0] == 'vn': VN.append([float(x) for x in t[1:4]])
    elif t[0] == 'f':
        idx = [[int(i) - 1 for i in c.split('/')] for c in t[1:]]
        for k in range(1, len(idx) - 1): F.append([idx[0], idx[k], idx[k + 1]])
V, VT, VN, F = np.array(V), np.array(VT), np.array(VN), np.array(F)  # F: (n,3,3) v/vt/vn
if flip_y: V[:, 1] *= -1; VN[:, 1] *= -1
T = 1024

def load_view(p):
    im = np.array(Image.open(p).convert('RGBA')).astype(np.float32)
    a = im[..., 3] > 128; ys, xs = np.where(a)
    y0, y1 = ys.min(), ys.max(); r0, r1 = int(y1 - 0.75 * (y1 - y0)), int(y1 - 0.55 * (y1 - y0))
    bx = np.where(a[r0:r1].any(0))[0]
    return im[..., :3], a, (xs.min(), xs.max(), y0, y1, (bx.min() + bx.max()) / 2)
mnX, mxX, mnZ, mxZ = V[:, 0].min(), V[:, 0].max(), V[:, 2].min(), V[:, 2].max()
band = (V[:, 2] > mnZ + 0.55 * (mxZ - mnZ)) & (V[:, 2] < mnZ + 0.75 * (mxZ - mnZ))
cxm = (V[band, 0].min() + V[band, 0].max()) / 2
def proj(P, bbox, back):
    x0, x1, y0, y1, cxi = bbox
    s = (y1 - y0) / (mxZ - mnZ)
    dx = (P[:, 0] - cxm) * s
    return np.stack([cxi + (-dx if back else dx), y0 + (mxZ - P[:, 2]) * s], 1)

def depth_map(img_shape, bbox, back):
    D = np.full(img_shape, np.inf if not back else -np.inf, np.float32)
    P2 = proj(V, bbox, back)
    for f in F[:, :, 0]:
        p = P2[f]; z = V[f, 1]
        x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, img_shape[1] - 1), min(y1, img_shape[0] - 1)
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9: continue
        l0 = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d
        l1 = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d
        l2 = 1 - l0 - l1; m = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        zz = l0 * z[0] + l1 * z[1] + l2 * z[2]
        sub = D[y0:y1 + 1, x0:x1 + 1]
        upd = m & ((zz < sub) if not back else (zz > sub)); sub[upd] = zz[upd]
    return D

# texel positions / normals
POS = np.zeros((T, T, 3), np.float32); NOR = np.zeros((T, T, 3), np.float32); HAS = np.zeros((T, T), bool)
for f in F:
    uv = VT[f[:, 1]] * [T, T]; uv[:, 1] = T - uv[:, 1]
    x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
    x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, T - 1), min(y1, T - 1)
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    p = uv; d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
    if abs(d) < 1e-12: continue
    l0 = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d
    l1 = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d
    l2 = 1 - l0 - l1; m = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
    L = np.stack([l0, l1, l2], -1)[m]
    ys, xs = (gy[m] - 0.5).astype(int), (gx[m] - 0.5).astype(int)
    POS[ys, xs] = L @ V[f[:, 0]]; n = L @ VN[f[:, 2]]; NOR[ys, xs] = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9); HAS[ys, xs] = True

acc = np.zeros((T, T, 3), np.float32); wsum = np.zeros((T, T), np.float32)
P = POS[HAS]; N = NOR[HAS]
for path, back in ((front_p, False), (back_p, True)):
    if path == 'none': continue
    img, alpha, bbox = load_view(path)
    D = depth_map(alpha.shape, bbox, back)
    q = proj(P, bbox, back); qi = np.clip(q.astype(int), 0, [alpha.shape[1] - 1, alpha.shape[0] - 1])
    dz = D[qi[:, 1], qi[:, 0]]
    vis = (P[:, 1] <= dz + 0.03) if not back else (P[:, 1] >= dz - 0.03)
    facing = np.clip((-N[:, 1]) if not back else N[:, 1], 0, 1)
    w = (facing ** 1.5 + 0.03) * vis * alpha[qi[:, 1], qi[:, 0]]
    x = np.clip(q[:, 0] - 0.5, 0, img.shape[1] - 2); y = np.clip(q[:, 1] - 0.5, 0, img.shape[0] - 2)
    xi, yi = x.astype(int), y.astype(int); fx, fy = (x - xi)[:, None], (y - yi)[:, None]
    col = (img[yi, xi] * (1 - fx) * (1 - fy) + img[yi, xi + 1] * fx * (1 - fy) + img[yi + 1, xi] * (1 - fx) * fy + img[yi + 1, xi + 1] * fx * fy)
    a2 = acc[HAS]; a2 += col * w[:, None]; acc[HAS] = a2
    ws = wsum[HAS]; ws += w; wsum[HAS] = ws
tex = np.zeros((T, T, 3), np.uint8); ok = wsum > 1e-4
tex[ok] = np.clip(acc[ok] / wsum[ok][:, None], 0, 255).astype(np.uint8)
# unseen texels (tops, undersides, deep sides): colour of the nearest seen point in 3D, not in UV space
from scipy.spatial import cKDTree
good = ok & HAS & (wsum > 0.05); miss = HAS & ~good
tree = cKDTree(POS[good]); _, idx = tree.query(POS[miss], k=6)
tex[miss] = tex[good][idx].astype(np.float32).mean(1).astype(np.uint8)
# pad UV islands so mip-mapping doesn't bleed background into seams
hole = (~HAS).astype(np.uint8) * 255
tex = cv2.inpaint(tex, hole, 3, cv2.INPAINT_TELEA)
Image.fromarray(tex).save(out_p, quality=90)
print('baked', round(ok.sum() / HAS.sum(), 3), 'covered', HAS.sum())
