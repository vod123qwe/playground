"""The parts of a wild strawberry (Fragaria vesca), drawn by code: leaflet, petal, sepal, stamens, fruit, seed, stalk.
   python tools/strawberry.py      writes assets/berry.bin, berry.json and three textures
Every flat part starts at 0 and runs along +z, its upper face looks to +y. The fruit hangs from 0 along +z. Length is 1, the page gives the size.
Vertex: position 3 x f32, normal 3 x snorm8 + one value (mask), uv 2 x f16."""
import json
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets"
rng = np.random.default_rng(11)
TEETH = 9          # on each side of a leaflet
FREE = 0.20        # the foot of a leaflet has no teeth
parts, blob_v, blob_i = {}, [], []


def soft(a, k, wrap=False):
    """Gaussian blur, k points wide (one number, or one for each axis)."""
    for ax, q in enumerate(k if isinstance(k, tuple) else (k, k)):
        n = int(q * 3 + 1); g = np.exp(-0.5 * (np.arange(-n, n + 1) / q) ** 2); g /= g.sum(); pad = [(0, 0), (0, 0)]; pad[ax] = (n, n); b = np.pad(a, pad, mode="wrap" if wrap and ax == 1 else "edge")
        a = sum(w * (b[i:i + a.shape[0]] if ax == 0 else b[:, i:i + a.shape[1]]) for i, w in enumerate(g))
    return a


def cells(X, Y, size):
    """Jittered cells: how far the nearest two points are, and a number for the cell."""
    i, j = np.floor(X / size).astype(int), np.floor(Y / size).astype(int); m = 400; J = rng.random((m, m, 3)); d1 = np.full(X.shape, 9.0); d2 = d1.copy(); who = np.zeros(X.shape)
    for a in range(-2, 3):
        for b in range(-2, 3):
            q = J[(i + a) % m, (j + b) % m]; d = np.hypot((i + a + q[..., 0]) * size - X, (j + b + q[..., 1]) * size - Y); n = d < d1; d2 = np.where(n, d1, np.minimum(d2, d)); who = np.where(n, q[..., 2], who); d1 = np.where(n, d, d1)
    return d2 - d1, who


def normals(p, tri):
    n = np.zeros_like(p); a, b, c = (p[tri[:, k]] for k in range(3)); f = np.cross(b - a, c - a)
    for k in range(3): np.add.at(n, tri[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def put(name, p, n, mask, uv, tri):
    v = np.zeros(len(p), dtype=[("p", "<f4", 3), ("n", "i1", 4), ("uv", "<f2", 2)])
    v["p"] = p; v["n"][:, :3] = np.round(n * 127); v["n"][:, 3] = np.round(np.clip(mask, 0, 1) * 127); v["uv"] = uv
    parts[name] = dict(v=sum(len(b) for b in blob_v), i=sum(len(b) for b in blob_i), n=int(tri.size), c=len(p)); blob_v.append(v); blob_i.append(tri.astype("<u2").ravel())
    print(f"{name:10} {len(p):5} points {len(tri):5} triangles")


def grid(w, h, off=0, flip=False):
    a = (np.arange(h - 1)[:, None] * w + np.arange(w - 1)[None]).ravel() + off
    t = np.concatenate([np.stack([a, a + w, a + 1], 1), np.stack([a + 1, a + w, a + w + 1], 1)])
    return t[:, ::-1] if flip else t


# ---------- leaflet: every row follows a side vein, from the midrib out to the edge ----------
def phase(m):
    """Where between two teeth a row is: 0 in the notch, 0.66 at the point."""
    return np.where(m > FREE, ((m - FREE) / (1 - FREE) * (TEETH + 0.66)) % 1.0, 0.0)


def edge(m):
    """Half outline, widest above the middle, with forward pointing teeth."""
    w = 0.375 * np.sin(np.pi * np.clip(m, 0, 1) ** 1.12) ** 0.80; z = m ** 0.96 * 0.985
    f = phase(m); up = np.where(f < 0.66, (f / 0.66) ** 1.25, 1 - (np.clip(f - 0.66, 0, 1) / 0.34) ** 0.8); big = np.clip((m - FREE) / 0.12, 0, 1) * (0.75 + 0.35 * np.sin(np.pi * m))
    t = up * big * 0.060
    return w + t * (0.95 - 0.75 * m), z + t * 0.80


def leaflet(per, cols):
    k = np.arange(TEETH + 1)[:, None] + (np.array([0.0, 0.22, 0.45, 0.66, 0.84]) if per == 5 else np.array([0.0, 0.66]))[None]
    m = np.concatenate([np.linspace(0, FREE, 6 if per == 5 else 3)[:-1], FREE + (1 - FREE) * k.ravel() / (TEETH + 0.66)]); m = m[m <= 1.0 + 1e-9]; m[-1] = 1.0
    x, z = edge(m); z0 = np.clip(m * 1.02 - 0.165 * np.sin(np.pi * np.clip(m * 1.02, 0, 1)) ** 0.7, 0, None); z0[-1] = z[-1]; x[-1] = 0; P, UV, M, T = [], [], [], []
    s = np.linspace(0, 1, cols + 1); f = phase(m)
    for side in (-1, 1):
        S, _ = np.meshgrid(s, m); X = side * S * x[:, None]; Z = z0[:, None] + (z - z0)[:, None] * S ** 1.18
        ridge = -np.cos(2 * np.pi * (f[:, None] - 0.16)) * np.clip((m[:, None] - 0.06) * 6, 0, 1) * np.clip((1 - m[:, None]) * 5, 0, 1)
        Y = 0.017 * ridge * np.sin(np.pi * np.clip(S, 0, 1) ** 0.7) ** 0.8 + 0.055 * S ** 1.5 * np.sin(np.pi * m[:, None]) ** 0.5 - 0.055 * S ** 3.5
        T.append(grid(cols + 1, len(m), sum(len(q) for q in P), side < 0)); P.append(np.stack([X, Y, Z], -1).reshape(-1, 3)); UV.append(np.stack([0.5 + side * 0.5 * S, np.repeat(m[:, None], cols + 1, 1)], -1).reshape(-1, 2)); M.append((S * 1.0).ravel())
    p = np.concatenate(P); t = np.concatenate(T); n = normals(p, t); h = len(p) // 2; mid = np.arange(0, h, cols + 1); a = n[mid] + n[mid + h] + [0, 1e-6, 0]; a /= np.linalg.norm(a, axis=1, keepdims=True); n[mid] = n[mid + h] = a
    a, b, c = (p[t[:, k]] for k in range(3)); ok = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9
    return p, n, np.concatenate(M), np.concatenate(UV), t[ok]


def leaf_maps(N=1024):
    u, v = np.meshgrid((np.arange(N) + 0.5) / N, (np.arange(N) + 0.5) / N); s = np.abs(u - 0.5) * 2; side = np.sign(u - 0.5); w = edge(v)[0] + 0.02; X = (u - 0.5) * 2 * w; Y = v - 0.16 * (1 - s)
    teeth = (v - FREE) / (1 - FREE) * (TEETH + 0.66) - 0.66; near = np.round(teeth); d2 = np.abs(teeth - near) / TEETH * 0.8; d2 = np.where(near < -2, 1, d2); d1 = np.abs(X)
    # the net of fine veins: edges of cells, longer across than along
    net, cell = cells(X, Y * 1.15, 0.0215); net2, _ = cells(X * 0.8, Y * 1.2, 0.056)
    line = lambda d, k: np.exp(-(d / k) ** 2)
    v1 = line(d1, 0.0052 * (1.25 - v)); v2 = line(d2, 0.0036 * (1.15 - 0.55 * s)); v3 = line(net2, 0.0032) * 0.55; v4 = line(net, 0.0022) * 0.30; veins = np.maximum.reduce([v1, v2, v3, v4])
    puff = np.clip(d2 / 0.030, 0, 1) ** 0.6 * np.clip(d1 / 0.03, 0, 1) ** 0.5; h = 0.55 * puff + 0.30 * np.clip(net2 / 0.022, 0, 1) ** 0.6 + 0.15 * np.clip(net / 0.011, 0, 1) ** 0.7 - 0.5 * np.maximum(v1, v2); h = soft(h, 1.3) + 0.035 * soft(rng.standard_normal((N, N)), 1.0)
    sx = (2 * w)[:, :]; gx = np.gradient(h, axis=1) * N / sx * 0.0075; gy = np.gradient(h, axis=0) * N * 0.0075
    nn = np.stack([-gx, -gy, np.ones_like(gx)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    cloud = lambda k: np.asarray(Image.fromarray(rng.random((k, k)).astype(np.float32)).resize((N, N), Image.BICUBIC)); c1, c2 = cloud(5), cloud(22)
    deep, mid, pale, red = (np.array(c, float) for c in ((52, 84, 30), (80, 118, 42), (146, 168, 88), (122, 62, 38)))
    t = np.clip(0.30 + 0.38 * c1 + 0.26 * c2 + 0.22 * (cell - 0.5) + 0.20 * (1 - s), 0, 1)[..., None]; col = deep * (1 - t) + mid * t
    col = col * (1 - 0.72 * veins[..., None]) + pale * 0.72 * veins[..., None]; col *= (0.84 + 0.16 * np.clip(h, 0, 1))[..., None]
    f = phase(v); rim = np.clip((s - 0.945) / 0.05, 0, 1) * np.clip(1 - np.abs(f - 0.62) / 0.28, 0, 1) * (v > FREE); col = col * (1 - 0.75 * rim[..., None]) + red * 0.75 * rim[..., None]
    for _ in range(26):   # (small marks of a life outdoors)
        a, b = rng.random(2); r = 0.003 + 0.007 * rng.random() ** 2; m = np.clip(1.4 - np.hypot((u - a), (v - b)) / r, 0, 1)[..., None] * 0.6; col = col * (1 - m) + np.array((96, 66, 34.0)) * m
    Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(OUT / "berry-leaf-color.jpg", quality=90)
    ao = np.clip(0.62 + 0.42 * soft(h, 3), 0, 1); Image.fromarray(np.clip(np.stack([nn[..., 0] * 127.5 + 127.5, nn[..., 1] * 127.5 + 127.5, ao * 255], -1), 0, 255).astype(np.uint8)).save(OUT / "berry-leaf-normal.jpg", quality=92, subsampling=0)


# ---------- fruit: an egg with a neck; the seeds sit on the skin, each in a shallow dish ----------
def belly(t):
    return 0.405 * np.sin(np.pi * np.clip(t, 0, 1) ** 0.80) ** 0.60 * (1 - 0.10 * np.exp(-((t - 0.05) / 0.05) ** 2))


def seeds(n=92):
    t = np.linspace(0, 1, 4000); r = belly(t); ds = np.hypot(np.gradient(t), np.gradient(r)); a = np.cumsum(r * ds); a /= a[-1]; k = (np.arange(n) + 0.6) / n; tt = np.interp(0.05 + 0.945 * k, a, t)
    return tt + rng.normal(0, 0.006, n), np.arange(n) * 2.39996323 + rng.normal(0, 0.09, n)


def skin(t, a):
    r = belly(t); e = 1e-3; dr = (belly(np.clip(t + e, 0, 1)) - belly(np.clip(t - e, 0, 1))) / (2 * e); p = np.stack([r * np.cos(a), r * np.sin(a), t], -1); ta = np.stack([dr * np.cos(a), dr * np.sin(a), np.ones_like(t)], -1); ta /= np.linalg.norm(ta, axis=-1, keepdims=True)
    tu = np.stack([-np.sin(a), np.cos(a), np.zeros_like(a)], -1); return p, ta, tu, np.cross(tu, ta)


def fruit(w, h, sw, sh, S):
    T, A = np.meshgrid(0.5 - 0.5 * np.cos(np.pi * np.linspace(0.004, 0.999, h)), np.linspace(0, 2 * np.pi, w), indexing="ij"); p = skin(T.ravel(), A.ravel())[0]; lump = 0.012 * np.sin(2 * A.ravel() + 1.3) * np.sin(np.pi * T.ravel()) + 0.008 * np.sin(3 * A.ravel() + 5 * T.ravel()); p[:, :2] *= (1 + lump[:, None] * 2)
    tri = grid(w, h); n = normals(p, tri); q = n.reshape(h, w, 3); q[:, 0] = q[:, -1] = (q[:, 0] + q[:, -1]) / np.linalg.norm(q[:, 0] + q[:, -1], axis=-1, keepdims=True); n = q.reshape(-1, 3); n *= np.sign(np.sum(n * np.stack([p[:, 0], p[:, 1], (T.ravel() - 0.45) * 0.4], -1), 1, keepdims=True))
    uv = np.stack([A.ravel() / (2 * np.pi), T.ravel()], -1); P, N, M, U, F = [p], [n], [np.zeros(len(p))], [uv], [tri]
    for t, a in zip(*S):
        c, ta, tu, no = (q[0] for q in skin(np.array([min(t, 0.985)]), np.array([a]))); L = 0.036 * (1 - 0.25 * t) * rng.uniform(0.9, 1.1); th, ph = np.meshgrid(np.linspace(0, np.pi / 2, sh), np.linspace(0, 2 * np.pi, sw), indexing="ij"); cx = np.sin(th) * np.cos(ph); cy = np.sin(th) * np.sin(ph); cz = np.cos(th)
        taper = 1 - 0.30 * cx; loc = np.stack([cx * L, cy * L * 0.60 * taper, cz * L * 0.50 - 0.004], -1).reshape(-1, 3); nl = np.stack([cx / 1.0, cy / 0.6, cz / 0.5], -1).reshape(-1, 3); nl /= np.linalg.norm(nl, axis=1, keepdims=True); B = np.stack([ta, tu, no])
        F.append(grid(sw, sh) + sum(len(x) for x in P)); P.append(c + loc @ B); N.append(nl @ B); M.append(np.ones(len(loc)) * (0.75 + 0.25 * rng.random())); U.append(np.stack([cx.ravel() * 0.5 + 0.5, cy.ravel() * 0.5 + 0.5], -1))
    return np.concatenate(P), np.concatenate(N), np.concatenate(M), np.concatenate(U), np.concatenate(F)


def fruit_maps(S, N=1024):
    v, u = np.meshgrid((np.arange(N) + 0.5) / N, (np.arange(N) + 0.5) / N, indexing="ij"); r = np.maximum(belly(v), 0.02); P = skin(v.ravel(), u.ravel() * 2 * np.pi)[0]; C = skin(np.clip(S[0], 0, 0.985), S[1])[0]; P = P.reshape(N, N, 3).astype(np.float32); D = np.stack([np.partition(np.linalg.norm(row[:, None] - C[None].astype(np.float32), axis=-1), 1, axis=1)[:, :2] for row in P])
    dish = -np.exp(-(D[..., 0] / 0.040) ** 2) * 1.0; seam = np.clip((D[..., 1] - D[..., 0]) / 0.05, 0, 1) ** 0.7 * 0.35; pore = soft(rng.standard_normal((N, N)), (2.2, 3.5), True); h = dish * 0.75 + seam + pore * 0.16
    h = soft(h, 2.0, True); gx = np.gradient(h, axis=1) * N / (2 * np.pi * r) * 0.020; gy = np.gradient(h, axis=0) * N * 0.020; nn = np.stack([-gx, -gy, np.ones_like(gx)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True); ao = np.clip(0.90 + 0.5 * h, 0.35, 1)
    Image.fromarray(np.clip(np.stack([nn[..., 0] * 127.5 + 127.5, nn[..., 1] * 127.5 + 127.5, ao * 255], -1), 0, 255).astype(np.uint8)).save(OUT / "berry-skin.jpg", quality=92, subsampling=0)


# ---------- small parts ----------
def blade(w, h, width, curl, cup, point=1.0, wave=0.0, round_=False):
    s, m = np.meshgrid(np.linspace(-1, 1, w), np.sin(np.linspace(0, np.pi / 2, h)) if round_ else np.linspace(0, 1, h)); x = s * width(m); y = cup * s ** 2 * np.sin(np.pi * m) ** 0.6 + curl * m ** 2 + wave * np.sin(m * 9 + s * 4) * m * np.abs(s); z = m * (1 - point * 0.10 * s ** 2 * m); p = np.stack([x, y, z], -1).reshape(-1, 3); t = grid(w, h)
    n = normals(p, t); n *= np.where(n[:, 1:2] < 0, -1, 1); return p, n, np.abs(s).ravel(), np.stack([s.ravel() * 0.5 + 0.5, m.ravel()], -1), t


def ball(c, r, axis, w=7, h=5, mask=1.0):
    th, ph = np.meshgrid(np.linspace(0, np.pi, h), np.linspace(0, 2 * np.pi, w), indexing="ij"); d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1).reshape(-1, 3); a = axis / np.linalg.norm(axis); b = np.cross(a, [0.3, 0.9, 0.2]); b /= np.linalg.norm(b); B = np.stack([b, np.cross(a, b), a]); n = d / r; n /= np.linalg.norm(n, axis=1, keepdims=True)
    return c + (d * r) @ B, n @ B, np.full(len(d), mask), d[:, :2] * 0.5 + 0.5, grid(w, h)


def stamens(n=20):
    P, N, M, U, F = [], [], [], [], []; add = lambda q: (F.append(q[4] + sum(len(x) for x in P)), P.append(q[0]), N.append(q[1]), M.append(q[2]), U.append(q[3]))
    for k in range(n):
        a = k / n * 2 * np.pi + rng.normal(0, 0.10); lean = rng.uniform(0.35, 0.85); L = rng.uniform(0.34, 0.50); o = np.array([np.cos(a), np.sin(a), 0]); foot = o * 0.30; d = o * np.sin(lean) + np.array([0, 0, np.cos(lean)]); tip = foot + d * L; side = np.cross(d, o); side /= max(np.linalg.norm(side), 1e-6); up = np.cross(side, d)
        ang = np.linspace(0, 2 * np.pi, 5); ring = np.cos(ang)[:, None] * side + np.sin(ang)[:, None] * up; p = np.concatenate([foot + ring * 0.016, tip + ring * 0.010]); add((p, np.concatenate([ring, ring]), np.zeros(10), np.zeros((10, 2)), grid(5, 2))); add(ball(tip, np.array([0.040, 0.028, 0.055]), d + side * 0.5))
    return tuple(np.concatenate(x) for x in (P, N, M, U, F))


def stalk(w=8, h=13):
    a, t = np.meshgrid(np.linspace(0, 2 * np.pi, w), np.linspace(0, 1, h)); p = np.stack([np.cos(a), np.sin(a), t], -1).reshape(-1, 3); return p, np.stack([p[:, 0], p[:, 1], 0 * p[:, 0]], -1), np.zeros(len(p)), np.stack([a.ravel() / (2 * np.pi), t.ravel()], -1), grid(w, h)


put("leaf", *leaflet(5, 6)); put("leafS", *leaflet(2, 2))
S = seeds(); put("fruit", *fruit(41, 29, 8, 4, S)); put("fruitS", *fruit(17, 12, 5, 2, (S[0][:0], S[1][:0])))
put("petal", *blade(9, 11, lambda m: np.where(m > 0.56, 0.47 * np.sqrt(np.clip(1 - ((m - 0.56) / 0.44) ** 2, 0, 1)), 0.05 + 0.42 * np.sin(np.pi / 2 * np.clip(m / 0.56, 0, 1)) ** 1.15), 0.02, 0.10, 0.4, 0.02, True)); put("sepal", *blade(5, 8, lambda m: 0.185 * np.clip(1 - m, 0, 1) ** 0.62 * (0.75 + 0.9 * m), 0.0, 0.05)); put("bract", *blade(3, 6, lambda m: 0.085 * np.clip(1 - m, 0, 1) ** 0.5 * (0.8 + 0.5 * m), 0.0, 0.03))
put("stamens", *stamens()); put("seed", *ball(np.zeros(3), np.array([0.34, 0.26, 0.5]), np.array([0, 0, 1.0]), 9, 7)); put("stalk", *stalk()); leaf_maps(); fruit_maps(S)
v, i = b"".join(b.tobytes() for b in blob_v), np.concatenate(blob_i); (OUT / "berry.bin").write_bytes(v + i.tobytes()); (OUT / "berry.json").write_text(json.dumps(dict(iv=len(v), parts=parts), separators=(",", ":")))
print("berry.bin", round((len(v) + i.nbytes) / 1024), "KB;", ", ".join(f"{f.name} {f.stat().st_size // 1024} KB" for f in sorted(OUT.glob("berry-*.jpg"))))
