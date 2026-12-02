"""A technique's recorded demo (tech_loops.mjs) into the row's loop: evenly timed frames, the stage cut to 4:3, an mp4.
  python tech_pack.py <recDir> <id> [slug=furniture-configurator] [fps=30]
Writes ../tech/loops/<slug>-<id>.mp4 and its first frame as ../tech/thumbs/<slug>-<id>.webp (the still the hover starts from)."""
import sys, os, json, subprocess, tempfile, shutil
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); TECH = os.path.join(HERE, '..', 'tech')
rec, tid = sys.argv[1], sys.argv[2]; slug = sys.argv[3] if len(sys.argv) > 3 else 'furniture-configurator'; fps = float(sys.argv[4]) if len(sys.argv) > 4 else 30
d = os.path.join(rec, tid); log = json.load(open(os.path.join(d, 'log.json')))
fr = sorted(log['frames'], key=lambda f: f[1]); t0, t1 = log['t0'], log['t1']; x, y, w, h = log['rect']
FIT = os.environ.get('FIT', 'cover')   # cover: the middle of the stage, 4:3 (a 3D room); contain: the whole stage on its own ground (a flat stage)
cw = h * 4 / 3; box = (round(x + (w - cw) / 2), round(y), round(x + (w + cw) / 2), round(y + h)) if FIT == 'cover' else (round(x), round(y), round(x + w), round(y + h))
def fit(im):
    if FIT == 'cover': return im.resize((520, 390), Image.LANCZOS)
    k = min(520 / im.width, 390 / im.height); s = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    c = Image.new('RGB', (520, 390), im.getpixel((im.width // 2, 2))); c.paste(s, ((520 - s.width) // 2, (390 - s.height) // 2)); return c
n = int(round((t1 - t0) * fps)); tmp = tempfile.mkdtemp()
for i in range(n):
    t = t0 + i / fps; pick = fr[0][0]
    for f, ts in fr:   # the last frame shown at that moment
        if ts <= t: pick = f
        else: break
    im = fit(Image.open(os.path.join(d, pick)).convert('RGB').crop(box))
    im.save(os.path.join(tmp, f'{i:04d}.png'))
    if i == 0: im.save(os.path.join(TECH, 'thumbs', f'{slug}-{tid}.webp'), 'WEBP', quality=82, method=6)
os.makedirs(os.path.join(TECH, 'loops'), exist_ok=True); out = os.path.join(TECH, 'loops', f'{slug}-{tid}.mp4')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps), '-i', os.path.join(tmp, '%04d.png'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
                '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out], check=True)
shutil.rmtree(tmp)
print(tid, n, 'frames,', round(os.path.getsize(out) / 1024), 'KB')
