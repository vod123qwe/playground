// Sigil · the shapes to draw and how a drawn stroke is matched to them.
// A stroke is resampled to N points spaced evenly along its length, put in a unit box (its own width and height, so a wide
// circle still counts) and compared point by point with each shape's ideal. A closed shape may start anywhere and run either
// way, so every start point and both directions are tried; an open one is tried both ways. The stroke is right when the shape
// asked for is the nearest of all and near enough.
export const N = 64;
export const PASS = 0.2;            // the mean distance (in the unit box) a stroke may be off and still count

export function resample(P, n = N) {
  const pts = P.map((p) => [p[0], p[1]]);
  let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (!(L > 0)) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]]);
  const I = L / (n - 1), out = [[pts[0][0], pts[0][1]]]; let D = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (D + d >= I && d > 0) { const t = (I - D) / d, q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; out.push(q); pts.splice(i, 0, q); D = 0; }
    else D += d;
  }
  while (out.length < n) out.push([pts[pts.length - 1][0], pts[pts.length - 1][1]]);
  return out.slice(0, n);
}
export function box(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
// into a unit box centred on 0; a thin stroke (a near straight line) keeps its proportions instead of being blown up across
export function norm(P) {
  const b = box(P), s = Math.max(b.w, b.h) || 1, sx = b.w > s * 0.3 ? b.w : s, sy = b.h > s * 0.3 ? b.h : s;
  return P.map((p) => [(p[0] - b.cx) / sx, (p[1] - b.cy) / sy]);
}
const loop = (pts) => resample([...pts, pts[0]], N + 1).slice(0, N);
const line = (pts) => resample(pts, N);
const circle = () => Array.from({ length: N }, (_, i) => { const a = -Math.PI / 2 + (i / N) * Math.PI * 2; return [Math.cos(a) * 0.5, Math.sin(a) * 0.5]; });
const heart = () => { const P = []; for (let i = 0; i < 200; i++) { const t = (i / 200) * Math.PI * 2, s = Math.sin(t); P.push([16 * s * s * s, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); } return loop(P); };

export const SHAPES = [
  { id: 'circle', name: 'circle', closed: true, pts: norm(circle()) },
  { id: 'triangle', name: 'triangle', closed: true, pts: norm(loop([[0, -0.5], [0.5, 0.43], [-0.5, 0.43]])) },
  { id: 'square', name: 'square', closed: true, pts: norm(loop([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]])) },
  { id: 'heart', name: 'heart', closed: true, pts: norm(heart()) },
  { id: 'zigzag', name: 'zigzag', closed: false, pts: norm(line([[-0.5, 0.25], [-0.25, -0.25], [0, 0.25], [0.25, -0.25], [0.5, 0.25]])) },
];

// how far a stroke (already resampled and in the unit box) is from a shape, and which of its points answers which of the shape's
export function score(S, T, closed) {
  let best = Infinity, k0 = 0, dir0 = 1;
  for (const dir of [1, -1]) {
    const shifts = closed ? N : 1;
    for (let k = 0; k < shifts; k++) {
      let d = 0;
      for (let i = 0; i < N; i++) {
        const j = closed ? (dir === 1 ? (i + k) % N : (k - i + 2 * N) % N) : (dir === 1 ? i : N - 1 - i);
        d += Math.hypot(S[j][0] - T[i][0], S[j][1] - T[i][1]);
        if (d > best * N) break;
      }
      d /= N; if (d < best) { best = d; k0 = k; dir0 = dir; }
    }
  }
  return { d: best, k: k0, dir: dir0 };
}
export const idx = (r, closed, i) => closed ? (r.dir === 1 ? (i + r.k) % N : (r.k - i + 2 * N) % N) : (r.dir === 1 ? i : N - 1 - i);

const TURNS = Array.from({ length: 15 }, (_, i) => (i - 7) * 0.06), FILL_W = 0.35;
export const fill = (P) => { let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; } return Math.abs(A) / 2; };
for (const sh of SHAPES) sh.fill = fill(sh.pts);
// a loop drawn by hand rarely ends where it began: it runs on over its start or stops short. Cut it where it comes back nearest
// its start (in its last 40%), then join the ends, so it is one round like the ideal
function closeLoop(P) {
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const T = cum[cum.length - 1], s = P[0]; let j = P.length - 1, dj = Infinity;
  for (let i = 0; i < P.length; i++) if (cum[i] > T * 0.6) { const d = Math.hypot(P[i][0] - s[0], P[i][1] - s[1]); if (d < dj) { dj = d; j = i; } }
  return [...P.slice(0, j + 1), s];
}
const turned = (R) => TURNS.map((a) => { const c = Math.cos(a), s = Math.sin(a); return { a, S: norm(R.map((p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c])) }; });
// pts: the stroke as drawn (screen points). Returns null for a tap or a scribble too short to judge.
export function recognize(pts, targetId) {
  if (!pts || pts.length < 6) return null;
  const b = box(pts); if (Math.max(b.w, b.h) < 40) return null;
  const Ro = resample(pts), Rc = resample(closeLoop(pts), N + 1).slice(0, N);
  // a hand tilts its drawing a little: the stroke is also tried turned back by up to 24 degrees, in small steps (a square a few
  // degrees off fills its box like a circle), and the nearest counts
  const To = turned(Ro), Tc = turned(Rc), F = Math.max(...Tc.map((t) => fill(t.S)));
  // and a closed shape is judged by how much of its box it fills too: a rough square and a circle pass close point by point,
  // but a square fills its box (1) and a circle about 0.79 of it. (Measured once, turned upright, so that no shape can
  // pick a tilt that makes the stroke fill its box the way it would like)
  const all = SHAPES.map((sh) => {
    let m = null;
    for (const t of sh.closed ? Tc : To) { const r = score(t.S, sh.pts, sh.closed); if (sh.closed) r.d += FILL_W * Math.abs(F - sh.fill); if (!m || r.d < m.d) m = { ...r, turn: t.a }; }
    return { sh, ...m, R: sh.closed ? Rc : Ro };
  }).sort((a, b2) => a.d - b2.d);
  const best = all[0], hit = all.find((a) => a.sh.id === targetId);
  return { ok: !!hit && best.sh.id === targetId && hit.d < PASS, d: hit ? hit.d : 1, best: best.sh.id, hit, box: b };
}
