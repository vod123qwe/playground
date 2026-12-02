"""Hover frames for the skate tiles that are not a plain ?demo loop.
  explode <rawDir>   e_0..e_16 (the board coming apart, frames.mjs explode): keyed onto the tile colour, one crop
                     (the whole board up high, room under the parts for the caption); e_0 (put together) is the cover
  tricks  <rawDir>   a 10 s shot of skate-tricks ?demo=1 at 700 px (frames.mjs loop, LOOPW=700 LOOPMS=10400): only the trick,
                     pop, flip, landing, cut where the street repeats (the scene barely moves for the other 4 s of its loop)
Writes ../covers/frames/<slug>/<i>.webp and updates ../covers/covers.json."""
import sys, os, json
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); COV = os.path.join(HERE, '..', 'covers'); MAN = os.path.join(COV, 'covers.json')
mode, raw = sys.argv[1], sys.argv[2]
man = json.load(open(MAN))
def outdir(slug):
    o = os.path.join(COV, 'frames', slug); os.makedirs(o, exist_ok=True)
    for f in os.listdir(o): os.remove(os.path.join(o, f))
    return o
arr = lambda p: np.asarray(Image.open(p).convert('RGB')).astype(np.float32)

if mode == 'explode':
    out = outdir('skate-explode'); bg = np.array([226, 223, 220.]); tile = np.array([243, 242, 238.])
    y0, y1, x0, x1 = 340, 1940, 0, 2000
    NE = len([f for f in os.listdir(raw) if f.startswith('e_')])
    for k in range(NE):
        im = arr(os.path.join(raw, f'e_{k}.png'))
        a = np.clip((np.abs(im - bg).max(2) - 3.5) / 18.5, 0, 1)[..., None]
        fg = np.where(a > 1e-3, (im - (1 - a) * bg) / np.maximum(a, 1e-3), bg)
        c = (fg * a + tile * (1 - a))[y0:y1, x0:x1]
        Hc, Wc = c.shape[:2]   # the shadow runs off the shot: it fades into the tile at the bottom and on the right, no hard edge
        fy = np.clip((np.arange(Hc) - Hc * .8) / (Hc * .2), 0, 1)[:, None, None]; fx = np.clip((np.arange(Wc) - Wc * .9) / (Wc * .1), 0, 1)[None, :, None]
        t = 1 - (1 - fy * fy * (3 - 2 * fy)) * (1 - fx * fx * (3 - 2 * fx)); c = c * (1 - t) + tile * t
        img = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))
        img.resize((750, 600), Image.LANCZOS).save(os.path.join(out, f'{k}.webp'), 'WEBP', quality=80, method=6)
        if k == 0: img.resize((1250, 1000), Image.LANCZOS).save(os.path.join(COV, 'skate-explode.webp'), 'WEBP', quality=88, method=6)
    man['skate-explode'] = {'from': 'pieces/skate-explode ?thumb=1, camera half x.55, put together (e_0 of frames.mjs explode), keyed onto the tile colour, high in the tile',
                            'frames': {'n': NE, 'scrub': 1, 'v': 2}, 'v': 3}
    print('explode', NE, 'frames')
else:
    out = outdir('skate-tricks')
    times = json.load(open(os.path.join(raw, 'times.json')))
    small = lambda k: np.asarray(Image.open(os.path.join(raw, f'raw_{k}.png')).convert('L').resize((140, 140))).astype(np.float32)
    # the seam: a frame on the street before the pop, and the one 1.67 s later (the street has moved 2 m, four whole tiles) most like it
    best = None
    for k, tm in times:
        if not 4150 < tm < 4300: continue
        for k2, tm2 in times:
            if abs(tm2 - tm - 1667) > 60: continue
            d = float(np.abs(small(k) - small(k2)).mean())
            if best is None or d < best[0]: best = (d, k, k2, tm, tm2)
    _, ka, kb, ta, tb = best
    seg = [k for k, tm in times if ta <= tm < tb]
    # start on the trick's top (the still on the cover): the frame where the board stops moving up and turns
    mv = {k: float(np.abs(small(k) - small(k - 1)).mean()) for k in seg[1:]}
    peak = min((k for k in seg if 4900 < dict(times)[k] < 5100), key=lambda k: mv.get(k, 99))
    i = seg.index(peak); seg = seg[i:] + seg[:i]
    for n, k in enumerate(seg):
        im = Image.open(os.path.join(raw, f'raw_{k}.png')).convert('RGB')
        im.crop((67, 67, 633, 633)).resize((600, 600), Image.LANCZOS).save(os.path.join(out, f'{n}.webp'), 'WEBP', quality=80, method=6)
    e = man['skate-tricks']; e.pop('live', None); e['frames'] = {'n': len(seg), 'fps': round(len(seg) / ((tb - ta) / 1000), 2), 'v': 1}
    print('tricks', len(seg), 'frames over', round(tb - ta), 'ms, seam diff', round(best[0], 3), 'start', peak)
json.dump(man, open(MAN, 'w'), indent=1)
