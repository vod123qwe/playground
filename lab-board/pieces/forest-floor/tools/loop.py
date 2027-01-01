"""The loop and the thumb of one technique from tools/loop.js. usage: python tools/loop.py <folder> <stage> <id> [thumb frame]"""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
d, stage, tid = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
T = Path(__file__).resolve().parents[3] / 'v2' / 'tech'
a = np.frombuffer((d / f'loop_{stage}.png').read_bytes(), np.uint8).reshape(-1, 390, 520, 3)
dark = [i for i, f in enumerate(a) if f.mean() < 6]
assert not dark, f'empty frames: {dark[:5]}…'
k = int(sys.argv[4]) if len(sys.argv) > 4 else len(a) // 2
Image.fromarray(a[k]).save(T / 'thumbs' / f'{tid}.webp', quality=84, method=6)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '520x390', '-r', '30', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', '-preset', 'slow', '-movflags', '+faststart', '-an', str(T / 'loops' / f'{tid}.mp4')], input=a.tobytes(), check=True)
s = a[::max(1, len(a) // 12)][:12]
Image.fromarray(np.concatenate([np.concatenate(list(s[i:i + 4]), 1) for i in (0, 4, 8)])).save(d / f'sheet_{stage}.jpg', quality=86)
print(tid, len(a), 'frames', round((T / 'loops' / f'{tid}.mp4').stat().st_size / 1024), 'KB')
