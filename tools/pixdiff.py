# usage: python3 tools/pixdiff.py before.png after.png [diff.png]
# Prints how many pixels differ and by how much (0-255 per channel). Same frame, same seed: should be ~0.
import sys
from PIL import Image
import numpy as np
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
b = np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(int)
d = np.abs(a - b).max(axis=2)
print(f"{sys.argv[2]}: differ {int((d > 0).sum())} px ({(d > 0).mean() * 100:.3f}%), >8: {int((d > 8).sum())} px, max {int(d.max())}, mean {d.mean():.4f}")
if len(sys.argv) > 3:
    Image.fromarray(np.where(d[..., None] > 0, [255, 0, 0], a // 3).astype('uint8')).save(sys.argv[3])
