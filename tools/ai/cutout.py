# Background removal for a plain-background render: flood fill from the borders by color distance.
import sys, numpy as np, cv2
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
im = np.array(Image.open(src).convert('RGB'))
h, w = im.shape[:2]
lab = cv2.cvtColor(im, cv2.COLOR_RGB2LAB).astype(np.int16)
mask = np.zeros((h + 2, w + 2), np.uint8)
flags = 4 | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE * 0 | (255 << 8)
lab8 = cv2.cvtColor(im, cv2.COLOR_RGB2LAB)
for (x, y) in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (0, h // 2), (w - 1, h // 2), (w // 2, h - 1)]:
    if mask[y + 1, x + 1] == 0:
        cv2.floodFill(lab8, mask, (x, y), 0, (6, 4, 4), (6, 4, 4), flags)
bg = mask[1:-1, 1:-1] > 0
fg = (~bg).astype(np.uint8) * 255
n, lbl, stats, _ = cv2.connectedComponentsWithStats(fg)
keep = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]); fg = np.where(lbl == keep, 255, 0).astype(np.uint8)
fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
# fill holes
ff = fg.copy(); m2 = np.zeros((h + 2, w + 2), np.uint8); cv2.floodFill(ff, m2, (0, 0), 255); fg = fg | cv2.bitwise_not(ff)
alpha = cv2.GaussianBlur(fg, (3, 3), 0)
ys, xs = np.where(fg > 0); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
rgba = np.dstack([im, alpha])[y0:y1 + 1, x0:x1 + 1]
side = int(max(rgba.shape[:2]) * 1.15); out = np.zeros((side, side, 4), np.uint8)
oy, ox = (side - rgba.shape[0]) // 2, (side - rgba.shape[1]) // 2
out[oy:oy + rgba.shape[0], ox:ox + rgba.shape[1]] = rgba
Image.fromarray(out).resize((768, 768), Image.LANCZOS).save(dst)
print('cut', fg.mean() / 255)
