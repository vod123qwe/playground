"""Difference matte: <prefix>-w.png (on white) + <prefix>-b.png (on black) -> trimmed RGBA WebP.
usage: python matte.py <prefix> <out.webp> [maxSide=1000] [pad=0.06]"""
import sys
import numpy as np
from PIL import Image

pre, out = sys.argv[1], sys.argv[2]
max_side = int(sys.argv[3]) if len(sys.argv) > 3 else 1000
pad = float(sys.argv[4]) if len(sys.argv) > 4 else 0.06

w = np.asarray(Image.open(pre + '-w.png').convert('RGB')).astype(np.float32) / 255
b = np.asarray(Image.open(pre + '-b.png').convert('RGB')).astype(np.float32) / 255
a = 1.0 - (w - b).mean(axis=2)
a = np.clip(a, 0, 1)
a[a < 0.012] = 0                                  # noise floor
rgb = np.where(a[..., None] > 1e-4, b / np.maximum(a[..., None], 1e-4), 0)
rgb = np.clip(rgb, 0, 1)

ys, xs = np.nonzero(a > 0.03)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
p = int(max(y1 - y0, x1 - x0) * pad)
H, W = a.shape
y0, y1, x0, x1 = max(0, y0 - p), min(H, y1 + p), max(0, x0 - p), min(W, x1 + p)

img = np.dstack([rgb, a])[y0:y1, x0:x1]
im = Image.fromarray((img * 255 + .5).astype(np.uint8), 'RGBA')
s = max_side / max(im.size)
if s < 1:
    im = im.resize((round(im.size[0] * s), round(im.size[1] * s)), Image.LANCZOS)
im.save(out, 'WEBP', quality=88, method=6)
print(out, im.size, 'bbox', (x0, y0, x1, y1), 'of', (W, H))
