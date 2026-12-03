"""A technique's thumb and loop from a sketch's ?demo recording (loops.mjs), for the Techniques page.
usage: python tech_demo.py <rawDir> <id> [from_ms=800] [to_ms=5800] [cx cy] [zoom=1]
  rawDir: raw_<i>.png + times.json from loops.mjs (the piece's ?demo, 900 x 700)
  the crop: 4:3 round the content (what differs from the page's ground), or round cx, cy (0-1 of the shot) when given; zoom > 1 comes in closer
Writes ../tech/thumbs/<id>.webp (520 x 390, the middle frame) and ../tech/loops/<id>.mp4 (520 x 390, 30 fps, the stretch from_ms to to_ms)."""
import sys, os, json, subprocess, tempfile, shutil
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); TECH = os.path.join(HERE, '..', 'tech')
raw, tid = sys.argv[1], sys.argv[2]
t0 = float(sys.argv[3]) if len(sys.argv) > 3 else 800; t1 = float(sys.argv[4]) if len(sys.argv) > 4 else 5800
centre = (float(sys.argv[5]), float(sys.argv[6])) if len(sys.argv) > 6 else None
zoom = float(sys.argv[7]) if len(sys.argv) > 7 else 1.0
W, H, FPS = 520, 390, 30

times = json.load(open(os.path.join(raw, 'times.json')))          # [[i, ms], ...]
pick = []
for k in range(int((t1 - t0) / 1000 * FPS)):
    t = t0 + k * 1000 / FPS
    pick.append(min(times, key=lambda x: abs(x[1] - t))[0])
frames = [Image.open(os.path.join(raw, f'raw_{i}.png')).convert('RGB') for i in pick]
fw, fh = frames[0].size

# the crop: round what is not the ground, over the whole stretch (a 4:3 box with a margin), unless a centre is given
if centre:
    bw = fw / zoom; bh = bw * 3 / 4
    if bh > fh / zoom: bh = fh / zoom; bw = bh * 4 / 3
    cx, cy = centre[0] * fw, centre[1] * fh
else:
    a = np.asarray(frames[0]).astype(np.int16); bg = a[3, 3]
    mask = np.zeros(a.shape[:2], bool)
    for f in frames[::max(1, len(frames) // 12)]:
        mask |= np.abs(np.asarray(f).astype(np.int16) - bg).max(2) > 14
    ys, xs = np.nonzero(mask)
    if len(xs) == 0: xs, ys = np.array([0, fw - 1]), np.array([0, fh - 1])
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    bw = max(x1 - x0, (y1 - y0) * 4 / 3) * 1.24 / zoom; bh = bw * 3 / 4
    if bw > fw: bw = fw; bh = bw * 3 / 4
    if bh > fh: bh = fh; bw = bh * 4 / 3
left = int(round(min(max(cx - bw / 2, 0), fw - bw))); top = int(round(min(max(cy - bh / 2, 0), fh - bh)))
box = (left, top, left + int(round(bw)), top + int(round(bh)))

tmp = tempfile.mkdtemp(prefix='techdemo_')
try:
    for k, f in enumerate(frames): f.crop(box).resize((W, H), Image.LANCZOS).save(os.path.join(tmp, f'f_{k:04d}.png'))
    frames[len(frames) // 2].crop(box).resize((W, H), Image.LANCZOS).save(os.path.join(TECH, 'thumbs', f'{tid}.webp'), quality=84, method=6)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, 'f_%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                    '-crf', '25', '-preset', 'slow', '-movflags', '+faststart', '-an', os.path.join(TECH, 'loops', f'{tid}.mp4')], check=True)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print(tid, 'frames', len(frames), 'crop', box)
