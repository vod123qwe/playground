"""Turn shot frames into the lab's hover frames.
  loop  <rawDir> <slug> [fps=15] [maxSide=480] [key=1]   a sketch's ?demo loop: find where it comes back to its start, resample evenly,
                                                         key the flat ground off (alpha), one crop for all frames; frame 0 becomes the cover
  grid  <rawDir> <slug> <recipe>                          11 x 3 frames shot at angles: processed exactly like that project's cover
Writes ../covers/frames/<slug>/<i>.webp and updates ../covers/covers.json (frames: {n, fps | grid}, and w/h/fill for a keyed cover)."""
import sys, os, json
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); COV = os.path.join(HERE, '..', 'covers'); MAN = os.path.join(COV, 'covers.json')
mode, raw, slug = sys.argv[1], sys.argv[2], sys.argv[3]
out = os.path.join(COV, 'frames', slug); os.makedirs(out, exist_ok=True)
for f in os.listdir(out): os.remove(os.path.join(out, f))
man = json.load(open(MAN))
arr = lambda p: np.asarray(Image.open(p).convert('RGB')).astype(np.float32)

if mode == 'loop':
    fps = float(sys.argv[4]) if len(sys.argv) > 4 else 15; side = int(sys.argv[5]) if len(sys.argv) > 5 else 480; key = (sys.argv[6] if len(sys.argv) > 6 else '1') == '1'
    times = json.load(open(os.path.join(raw, 'times.json')))
    small = lambda k: np.asarray(Image.open(os.path.join(raw, f'raw_{k}.png')).convert('L').resize((96, 72))).astype(np.float32)
    f0 = small(times[0][0]); D = [(k, tm, float(np.abs(small(k) - f0).mean())) for k, tm in times]; top = max(d for _, _, d in D) or 1
    best = None; far = False
    for k, tm, d in D:   # the loop: the scene first moves well away from the first frame, then the first frame it comes back to
        if d > .5 * top: far = True
        if far and tm > 1200 and d < .12 * top: best = (d, tm); break
    period = best[1] if best else times[-1][1]
    n = max(2, int(round(period / 1000 * fps)))
    pick = [min(times, key=lambda x: abs(x[1] - i * period / n))[0] for i in range(n)]
    frames = [arr(os.path.join(raw, f'raw_{k}.png')) for k in pick]
    if not best: frames = frames[:max(2, n // 2)]; frames = frames + frames[-2:0:-1]; n = len(frames)   # (the first half of the shot, then back: same rate, same weight)
    f = frames[0]; bg = np.median(np.concatenate([f[:12].reshape(-1, 3), f[:, :12].reshape(-1, 3), f[:, -12:].reshape(-1, 3), f[-12:].reshape(-1, 3)]), axis=0)
    def alpha(im): d = np.abs(im - bg).max(2); return np.clip((d - 4) / 22, 0, 1)
    al = [alpha(x) for x in frames] if key else [np.ones(frames[0].shape[:2]) for _ in frames]
    m = np.max(np.stack(al), axis=0); ys, xs = np.nonzero(m > .05)
    H, W = m.shape; p = int(max(np.ptp(ys), np.ptp(xs)) * .04)
    y0, y1, x0, x1 = max(0, ys.min() - p), min(H, ys.max() + 1 + p), max(0, xs.min() - p), min(W, xs.max() + 1 + p)
    k = min(1, side / max(y1 - y0, x1 - x0)); size = (round((x1 - x0) * k), round((y1 - y0) * k))
    # the loop starts on the frame most like the cover we have (covers/_prev), so the picture on the board stays as it was
    prev = os.path.join(COV, '_prev', slug + '.webp')
    if key and os.path.exists(prev):
        def look(rgba):
            A = rgba[..., 3:] / 255.; ys_, xs_ = np.nonzero(A[..., 0] > .1)
            c = rgba[ys_.min():ys_.max() + 1, xs_.min():xs_.max() + 1]; A = c[..., 3:] / 255.
            g = Image.fromarray((c[..., :3] * A + 240 * (1 - A)).astype(np.uint8)).convert('L')
            return np.asarray(g.resize((64, 40))).astype(np.float32), c.shape[1] / c.shape[0]
        P0, ar0 = look(np.asarray(Image.open(prev).convert('RGBA')).astype(np.float32))
        def score(i):
            a_ = al[i]; fg_ = np.where(a_[..., None] > 1e-3, (frames[i] - (1 - a_[..., None]) * bg) / np.maximum(a_[..., None], 1e-3), bg)
            Q, ar = look(np.dstack([np.clip(fg_, 0, 255), a_ * 255])); return float(np.abs(Q - P0).mean()) * (1 + 2 * abs(np.log(ar / ar0)))
        sc = [score(i) for i in range(n)]; s0 = int(np.argmin(sc))
        frames = frames[s0:] + frames[:s0]; al = al[s0:] + al[:s0]
        print('  start on frame', s0, 'of', n, 'score', round(sc[s0], 1), '(frame 0 was', round(sc[0], 1), ')')
    for i, (im, a) in enumerate(zip(frames, al)):
        if key:
            fg = np.where(a[..., None] > 1e-3, (im - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3), bg)
            img = Image.fromarray(np.dstack([np.clip(fg, 0, 255), a * 255])[y0:y1, x0:x1].round().astype(np.uint8), 'RGBA')
        else: img = Image.fromarray(im[y0:y1, x0:x1].astype(np.uint8))
        img.resize(size, Image.LANCZOS).save(os.path.join(out, f'{i}.webp'), 'WEBP', quality=76, method=6)
    # frame 0 at full size is the cover: the hover starts exactly from the picture
    if key:
        a0 = al[0]; fg = np.where(a0[..., None] > 1e-3, (frames[0] - (1 - a0[..., None]) * bg) / np.maximum(a0[..., None], 1e-3), bg)
        c = Image.fromarray(np.dstack([np.clip(fg, 0, 255), a0 * 255])[y0:y1, x0:x1].round().astype(np.uint8), 'RGBA')
        c.save(os.path.join(COV, slug + '.webp'), 'WEBP', quality=88, method=6)
        e = man.get(slug, {}); e.update({'w': c.size[0], 'h': c.size[1], 'fill': round(float(np.asarray(c)[..., 3].mean() / 255), 3)})
    else: e = man.get(slug, {})
    e['frames'] = {'n': n, 'fps': fps, 'v': 1}; e['v'] = e.get('v', 1) + 1; e['from'] = f'?demo loop, {n} frames' + (f' over {period:.0f} ms' if best else ' (boomerang: no return in the shot)') + ' (pack.py loop); the cover is its first frame'; man[slug] = e
    print(slug, 'period', round(period), 'ms, frames', n, 'match', round(best[0], 2) if best else None, 'size', size)
else:
    recipe = sys.argv[4]; NX, NY = 11, 3
    for j in range(NY):
        for i in range(NX):
            im = arr(os.path.join(raw, f'f_{j}_{i}.png'))
            if recipe == 'truck':
                img = Image.fromarray(im.astype(np.uint8)).resize((600, 600), Image.LANCZOS)
            else:   # bench: the cover's crop and its fade into the wood under the desk
                wood = im[1120:1155, 300:1400].reshape(-1, 3).mean(0) * .8
                y0, Hc, x0, Wc = 178, 1180, 110, 1480; c = im[y0:y0 + Hc, x0:x0 + Wc].copy()
                fs = 1158 - y0 - 30; ys = np.arange(Hc)[:, None, None]; t = np.clip((ys - fs) / 70, 0, 1); c = c * (1 - t) + wood * t
                img = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((740, 590), Image.LANCZOS)
            img.save(os.path.join(out, f'{j * NX + i}.webp'), 'WEBP', quality=80, method=6)
    e = man.get(slug, {}); e['frames'] = {'grid': [NX, NY], 'v': 1}; e.pop('live', None); man[slug] = e
    print(slug, 'grid frames', NX * NY)
json.dump(man, open(MAN, 'w'), indent=1)
