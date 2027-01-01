/* Wax: one technique, used by Four Faces (its Dusk was poured by the same rules, in Python on the mesh). An ES module, no dependencies, no drawing.
   A thin layer of hot liquid on a relief seen from the front. Nobody draws where it goes: it finds its own way and sets where it cools.

   const wax = createWax({ w, h, cell, base })
     w, h       the grid; cell = the size of one cell in mm; base = Float32Array(w * h), the relief's height towards the viewer in mm (row 0 is the top)
   wax.pour(x, y, r, mm)   add hot wax round a cell: r in cells, mm at the middle
   wax.step(dt)            run it on; returns how much still moves (0 = it has set)
   wax.warm(k)             heat what is there again, 0..1
   wax.clear()
   wax.data                Float32Array(w * h * 2): thickness in mm and heat 0..1 for every cell, ready for an RG texture
   wax.cfg                 flow how thin it is, cool how fast it sets, hold how thick a cold layer may hang, fill how strongly it seeks hollows

   Four rules do all the work:
   1. Weight pulls along the surface, not straight down: a brow or a nose turns the stream aside.
   2. The surface pulls wax off ridges and into hollows, so wrinkles fill up and edges stay thin.
   3. A layer moves only when its weight beats its own stiffness. Cold wax is stiff, so a stream slows, thickens at its end and stops as a drip.
   4. Nothing is lost: what leaves one cell arrives in the next, so a long run gets thin and a stopped one gets fat. */
export function createWax({ w, h, cell, base }) {
  const n = w * h, data = new Float32Array(n * 2), T = new Float32Array(n), A = new Float32Array(n), gx = new Float32Array(n), gy = new Float32Array(n), up = new Float32Array(n), thick = new Float32Array(n), qx = new Float32Array(n), qy = new Float32Array(n), dh = new Float32Array(n), dq = new Float32Array(n);
  const cfg = { flow: 1, cool: 1, hold: 1, fill: 1 };
  const box = { x0: w, y0: h, x1: 0, y1: 0 };   // (only the part with wax is worked out)

  // the relief, once: the pull of weight along it, its hollows, how far it faces up
  { const s = Float32Array.from(base), t = new Float32Array(n), K = new Float32Array(n), at = (f, x, y) => f[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
    const blur = (f, k) => { for (let r = 0; r < k; r++) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) t[y * w + x] = (at(f, x - 1, y) + at(f, x + 1, y) + at(f, x, y - 1) + at(f, x, y + 1) + 2 * at(f, x, y)) / 6; f.set(t); } };
    blur(s, 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) K[y * w + x] = Math.max(-.14, Math.min(.14, (at(s, x - 2, y) + at(s, x + 2, y) + at(s, x, y - 2) + at(s, x, y + 2) - 4 * at(s, x, y)) / (4 * cell * cell)));
    blur(K, 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, bx = (at(s, x + 1, y) - at(s, x - 1, y)) / 2 / cell, bd = (at(s, x, y + 1) - at(s, x, y - 1)) / 2 / cell, N = 1 + bx * bx + bd * bd;
      gx[i] = -bx * bd / N; gy[i] = 1 - bd * bd / N; up[i] = Math.max(0, bd / Math.sqrt(N));
      A[i] = K[i]; }
    // streaks: where it likes to run
    const r = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }, line = (x, f, k) => { const q = x * f, i = Math.floor(q), u = q - i, e = u * u * (3 - 2 * u); return r(i + k) * (1 - e) + r(i + 1 + k) * e; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = (x + 5 * Math.sin(y * cell * .07)) * cell; thick[y * w + x] = .62 + .76 * (line(X, .21, 3) * .65 + line(X + y * cell * .1, .55, 90) * .35); } }

  const grow = (x0, y0, x1, y1) => { box.x0 = Math.max(1, Math.min(box.x0, Math.floor(x0))); box.y0 = Math.max(1, Math.min(box.y0, Math.floor(y0))); box.x1 = Math.min(w - 2, Math.max(box.x1, Math.ceil(x1))); box.y1 = Math.min(h - 1, Math.max(box.y1, Math.ceil(y1))); };
  const pour = (x, y, r, mm) => { const R = Math.ceil(r * 2); grow(x - R, y - R, x + R, y + R);
    for (let j = Math.max(1, Math.floor(y - R)); j <= Math.min(h - 2, y + R); j++) for (let i = Math.max(1, Math.floor(x - R)); i <= Math.min(w - 2, x + R); i++) { const k = j * w + i, d = ((i - x) ** 2 + (j - y) ** 2) / (r * r), a = mm * Math.exp(-d * 1.6); if (a < .002) continue; const t = data[k * 2]; T[k] = (T[k] * t + a) / (t + a); data[k * 2] = t + a; } };

  function one(dt) {
    const H = data, { x0, y0, x1, y1 } = box, S = dt * 900 * cfg.flow; let moved = 0;
    // flow through every cell's middle
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x, t = H[i * 2]; if (t < .01) { qx[i] = qy[i] = 0; continue; }
      const l = H[i * 2 - 2], r = H[i * 2 + 2], u = H[(i - w) * 2], d = y < h - 1 ? H[(i + w) * 2] : t, c = .30 + up[i] * .9, f = 2.6 * cfg.fill;
      const fx = gx[i] - c * (r - l) / 2 / cell + f * (A[i + 1] - A[i - 1]) / 2 / cell, fy = gy[i] - c * (d - u) / 2 / cell + f * (y < h - 1 ? A[i + w] - A[i - w] : 0) / 2 / cell;
      const F = Math.hypot(fx, fy), cold = 1 - T[i], stiff = (.16 + 2.3 * cold * cold) * cfg.hold * thick[i], go = 1 - stiff / (F * t + 1e-6);
      if (go <= 0) { qx[i] = qy[i] = 0; continue; }
      const m = Math.min(t, 4), v = S * m * m * go * go * (.06 + .94 * T[i] * T[i]) * .09, k = Math.min(1, .34 * t / (v * F + 1e-6)); qx[i] = v * fx * k; qy[i] = v * fy * k; moved += Math.abs(qy[i]) + Math.abs(qx[i]); }
    // hand it on, heat and all; what runs off the bottom is gone
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x, a = qx[i], b = qy[i]; if (!a && !b) continue; const s = Math.abs(a) + Math.abs(b), e = T[i], ix = a > 0 ? i + 1 : i - 1; dh[i] -= s; dq[i] -= s * e;
      dh[ix] += Math.abs(a); dq[ix] += Math.abs(a) * e; if (b > 0) { if (y < h - 1) { dh[i + w] += b; dq[i + w] += b * e; } } else if (b < 0) { dh[i - w] -= b; dq[i - w] -= b * e; } }
    let X0 = w, Y0 = h, X1 = 0, Y1 = 0; const c = dt * .065 * cfg.cool;
    for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y1 + 1); y++) for (let x = x0 - 1; x <= x1 + 1; x++) { const i = y * w + x, t = H[i * 2]; if (!dh[i] && t <= 0) continue; const q = t * T[i] + dq[i], t1 = Math.max(0, t + dh[i]); dh[i] = dq[i] = 0;
      H[i * 2] = t1; T[i] = t1 > 1e-4 ? Math.max(0, Math.min(1, q / t1)) * (1 - c / (.35 + .5 * t1)) : 0; H[i * 2 + 1] = T[i]; if (t1 > .004) { if (x < X0) X0 = x; if (x > X1) X1 = x; if (y < Y0) Y0 = y; if (y > Y1) Y1 = y; } }
    if (X1 >= X0) { box.x0 = Math.max(1, X0 - 2); box.x1 = Math.min(w - 2, X1 + 2); box.y0 = Math.max(1, Y0 - 2); box.y1 = Math.min(h - 1, Y1 + 2); }
    return moved;
  }
  // a slow evening-out, as liquid does (warm wax only)
  function even(dt) { const H = data, k0 = Math.min(.2, dt * 5); for (let y = box.y0; y <= Math.min(h - 2, box.y1); y++) for (let x = box.x0; x <= box.x1; x++) { const i = y * w + x, t = H[i * 2]; if (t < .12) continue; const a = k0 * T[i]; let s = 0; for (const j of [i - 1, i + 1, i - w, i + w]) { const q = H[j * 2]; if (q > .12) s += q - t; } dh[i] = a * s * .25; }
    for (let y = box.y0; y <= Math.min(h - 2, box.y1); y++) for (let x = box.x0; x <= box.x1; x++) { const i = y * w + x; H[i * 2] += dh[i]; dh[i] = 0; } }
  return { data, cfg, pour,
    step(dt) { dt = Math.min(dt, 1 / 30); let m = 0; if (box.x1 < box.x0) return 0; for (let k = 0; k < 6; k++) m += one(dt / 6); even(dt); return m; },
    warm(k = 1) { for (let i = 0; i < n; i++) if (data[i * 2] > .01) { T[i] = Math.max(T[i], k); data[i * 2 + 1] = T[i]; } },
    clear() { data.fill(0); T.fill(0); Object.assign(box, { x0: w, y0: h, x1: 0, y1: 0 }); } };
}
