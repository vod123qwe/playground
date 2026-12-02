"""Old lab covers (an object on the flat tile colour #f3f2ee) -> trimmed RGBA WebP + how much of its box the object really fills.
On the same tile colour the result is identical to the source (alpha from the distance to the ground, colour un-mixed from it).
usage: python key_covers.py <slug> [<slug> ...]   (reads ../../thumbs/grid/<slug>.jpg, writes ../covers/<slug>.webp, updates ../covers/covers.json)"""
import sys, json, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'thumbs', 'grid')
OUT = os.path.join(HERE, '..', 'covers')
MAN = os.path.join(OUT, 'covers.json')
BG = np.array([243, 242, 238], np.float32)
T, FLOOR = 26.0, 3.5          # distance that counts as fully the object; below FLOOR it is the ground (jpeg noise)

man = json.load(open(MAN)) if os.path.exists(MAN) else {}
for slug in sys.argv[1:]:
    im = np.asarray(Image.open(os.path.join(SRC, slug + '.jpg')).convert('RGB')).astype(np.float32)
    d = np.abs(im - BG).max(axis=2)
    a = np.clip((d - FLOOR) / (T - FLOOR), 0, 1)
    fg = np.where(a[..., None] > 1e-3, (im - (1 - a[..., None]) * BG) / np.maximum(a[..., None], 1e-3), BG)
    fg = np.clip(fg, 0, 255)
    ys, xs = np.nonzero(a > .04)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    p = int(max(y1 - y0, x1 - x0) * .03)
    H, W = a.shape
    y0, y1, x0, x1 = max(0, y0 - p), min(H, y1 + p), max(0, x0 - p), min(W, x1 + p)
    rgba = np.dstack([fg, a * 255])[y0:y1, x0:x1].round().astype(np.uint8)
    out = Image.fromarray(rgba, 'RGBA')
    out.save(os.path.join(OUT, slug + '.webp'), 'WEBP', quality=88, method=6)
    fill = float(a[y0:y1, x0:x1].mean())
    man[slug] = {'w': out.size[0], 'h': out.size[1], 'fill': round(fill, 3), 'from': 'thumbs/grid/%s.jpg' % slug}
    print(f'{slug:24s} {out.size} fill {fill:.2f}  cut {(x0, y0, x1, y1)} of {(W, H)}')
json.dump(man, open(MAN, 'w'), indent=1)
