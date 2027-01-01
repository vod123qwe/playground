/* Wild strawberries: sown on bare soil, they come up, flower and bear fruit that can be pulled off. And the wind that moves them.
   Every stalk is a damped spring, so wind, hand and pull all go through the same movement. Worked out on the processor (a few hundred parts), drawn from instances.
   Times are in seconds of growth, lengths in the scene's unit (10 cm). A berry is about twice its natural size, so that it can be caught with a finger. */
import { gust, spring, WIND as WD } from '../../shared/techniques/wind.js?v=1';
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], lerp = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const random = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function quat(x, y, z) { const t = x[0] + y[1] + z[2]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
const along = (z, x) => { const y = unit(cross(z, x)); return quat(unit(cross(y, z)), y, z); };   // (a part running along z, its width as near to x as it can be)
const qmul = (a, b) => [a[3] * b[0] + b[3] * a[0] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] + b[3] * a[1] + a[2] * b[0] - a[0] * b[2], a[3] * b[2] + b[3] * a[2] + a[0] * b[1] - a[1] * b[0], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], turn = (q, w, dt) => { const l = len(w), a = l * dt / 2; if (a < 1e-6) return q; const s = Math.sin(a) / l; return qmul([w[0] * s, w[1] * s, w[2] * s, Math.cos(a)], q); };

export const MOST = 14, KIND = { leaf: 0, petal: 1, sepal: 2, fruit: 3, stamens: 4, seed: 5, seedling: 6 };
const F = 28, MESH = ['leaf', 'leafS', 'fruit', 'fruitS', 'petal', 'sepal', 'bract', 'stamens', 'seed', 'stalk'];

export class Plants {
  constructor({ soil, feel }) { this.soil = soil; this.feel = feel; this.list = []; this.loose = []; this.fallen = []; this.t = 0; this.tw = [0, 0, 0, 0]; this.wind = 1; this.blow = 0; this.pace = 1; this.held = null; this.picked = 0; this.out = Object.fromEntries(MESH.map((m) => [m, { a: new Float32Array(F * 64), n: 0 }])); }
  get alive() { return this.list.length > 0 || this.loose.some((b) => !b.rest) || this.fallen.length > 0; }
  /* is anything about to look different? (with the wind off and everything grown the picture may rest again) */
  get busy() {
    if (this.meadow && (this.blow > 0.004 || this.wind > 0 || !this.meadow.still)) return true; if (!this.alive) return false; if (this.blow > 0.004 || this.wind > 0 || this.held || this.fallen.length || this.loose.some((b) => !b.rest)) return true; const q = (s) => Math.abs(s.v[0]) + Math.abs(s.v[1]) + Math.abs(s.v[2]) > 0.004 || Math.abs(s.o[0]) + Math.abs(s.o[1]) + Math.abs(s.o[2]) > 0.004;
    return this.list.some((p) => p.going || p.age < 9 || Math.abs(p.lv[0]) + Math.abs(p.lv[2]) > 0.004 || p.leaves.some(q) || p.trusses.some((t) => p.age < t.flowers[t.flowers.length - 1].t0 + 10 || q(t) || t.flowers.some((f) => f.gone || q(f))));
  }
  get growing() { return this.list.some((p) => p.age < 7 || p.going); }
  get ripe() { return this.list.some((p) => p.trusses.some((t) => t.flowers.some((f) => !f.gone && f.ripe > 0.75))); }
  clear() { this.list = []; this.loose = []; this.fallen = []; this.held = null; if (!this.meadow) this.blow = 0; }

  /* may a seed be put here? (far enough from the others) */
  room(x, z) { return !this.list.some((p) => !p.going && Math.hypot(p.x - x, p.z - z) < 0.62); }
  sow(x, z, from) {
    const fit = this.list.filter((p) => !p.going); if (fit.length >= MOST) fit[0].going = 1e-3; const R = random((Math.abs(x * 7919 + z * 104729) * 1000 + this.list.length * 77 + 5) | 0), j = (a, b) => mix(a, b, R()), n = 9 + Math.floor(R() * 3), p = { x, z, y: this.soil(x, z), age: 0, going: 0, az: R() * TAU, lean: [0, 0, 0], lv: [0, 0, 0], big: j(0.9, 1.1), leaves: [], trusses: [], seeds: [] };
    for (let i = 0; i < 6; i++) { const a = R() * TAU, r = 0.16 * Math.sqrt(R()); p.seeds.push({ p: [x + Math.cos(a) * r * 0.5, p.y + j(1.0, 1.5), z + Math.sin(a) * r * 0.5], to: [Math.cos(a) * r, Math.sin(a) * r], v: -j(0, 2), q: unit4([R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5]), w: [j(-9, 9), j(-9, 9), j(-9, 9)], wait: i * 0.05, s: j(0.030, 0.040), on: false, mem: [] }); }
    for (let i = 0; i < n; i++) { const k = i / (n - 1); p.leaves.push({ az: p.az + i * 2.39996 + j(-0.25, 0.25), t0: 1.7 + i * 0.60, dur: j(3.2, 4.0), len: mix(0.42, 1.02, Math.sin(Math.PI * Math.min(0.5, 0.12 + k * 0.55))) * j(0.88, 1.12), lean: mix(1.22, 0.36, k ** 0.8) + j(-0.1, 0.1), size: mix(0.36, 0.56, Math.sin(Math.PI * (0.2 + 0.6 * k))) * j(0.9, 1.1), droop: j(0.12, 0.42), roll: j(-0.22, 0.22), bend: j(0.25, 0.70), fold: j(0.10, 0.34), r: R(), f: j(0.85, 1.15), ph: R() * 99, o: [0, 0, 0], v: [0, 0, 0], fl: [0, 1, 2].map(() => ({ a: 0, v: 0, r: R(), s: j(0.92, 1.06), b: j(-0.12, 0.12) })), mem: [] }); }
    // the fruit leans towards the clearing in front, where the light and the hand come from
    const m = 2 + (R() < 0.6 ? 1 : 0), first = R() < 0.5 ? 1 : -1; for (let k = 0; k < m; k++) p.trusses.push(this.truss(R, first * (k - (m - 1) / 2) * 1.45 + j(-0.3, 0.3), 6.0 + k * 1.3)); this.list.push(p); return p;
  }
  truss(R, az, t0) { const j = (a, b) => mix(a, b, R()), t = { R, az, t0, len: j(1.06, 1.32), lean: j(0.58, 0.82), f: j(0.9, 1.1), ph: R() * 99, o: [0, 0, 0], v: [0, 0, 0], flowers: [], empty: 0, r: R(), mem: [] }, n = 3 + (R() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) t.flowers.push({ az: az + i * 2.1 + j(-0.35, 0.35), t0: t0 + 1.0 + i * 1.05 + j(0, 0.3), len: j(0.24, 0.40), size: j(0.205, 0.25) * (1 - 0.06 * i), o: [0, 0, 0], v: [0, 0, 0], r: R(), ph: R() * 99, f: j(0.9, 1.1), tw: R() * TAU, left: 5, ripe: 0, swell: 0, gone: false, mem: [] }); return t; }

  /* ---- one step. hand: {p, v, r, down} while it is over the ground; pull: where the held berry should be ---- */
  step(dt, hand, pull) {
    const grow = dt * this.pace; this.tw[2] = this.tw[0]; this.tw[3] = this.tw[1]; if (!this.alive && !this.meadow) { this.tw[3] = this.tw[1] = 0; return; }
    this.blow += (this.wind - this.blow) * (1 - Math.exp(-dt * 0.9)); this.t += dt; const t = this.t, W = this.blow; this.tw[0] = t; this.tw[1] = W; if (this.meadow) this.meadow.step(dt, hand);
    const H = this.held, sway = (s, at, amp, hz, damp, grip = 1) => {   // (a damped spring towards where the wind would lean it)
      const g = gust(at[0], at[2], t) * W, q = t * hz * 0.9 + s.ph, k = amp * g, goal = [WD[0] * k + amp * W * (0.16 + 0.5 * g) * 0.55 * Math.sin(q * 2.1), -0.15 * k, WD[1] * k + amp * W * (0.16 + 0.5 * g) * 0.55 * Math.sin(q * 1.7 + 2)];
      if (hand) { const d = Math.hypot(at[0] - hand.p[0], at[2] - hand.p[2]), c = 1 - ease((d / hand.r - 0.35) / 0.75), sp = Math.hypot(hand.v[0], hand.v[2]); if (c > 0 && sp > 0.2) { const u = Math.min(sp, 14) / sp * (hand.down ? 0.075 : 0.022) * c * grip; goal[0] += hand.v[0] * u; goal[2] += hand.v[2] * u; } }
      spring(s, goal, hz * s.f, damp, dt); const l = len(s.o); if (l > 1.3) { s.o = s.o.map((v) => v * 1.3 / l); s.v = s.v.map((v) => v * 0.5); } };
    for (const p of this.list) { p.age += grow; if (p.going) p.going += dt / 2.2; const top = this.soil(p.x, p.z); if (Math.abs(top - p.y) > 0.002) p.y += clamp(top - p.y, -dt * 1.5, dt * 0.16 * Math.max(0.5, this.pace));   // (soil that fell on it: it comes up through it)
     
      for (const s of p.seeds) if (!s.on) { s.wait -= dt; if (s.wait > 0) continue; s.v -= 98 * dt; s.p[1] += s.v * dt; s.q = turn(s.q, s.w, dt); const k = Math.min(1, dt * 9); s.p[0] += (p.x + s.to[0] - s.p[0]) * k; s.p[2] += (p.z + s.to[1] - s.p[2]) * k; const y = this.soil(s.p[0], s.p[2]) + 0.035; if (s.p[1] < y) { s.p[1] = y; if (s.v < -6) s.v *= -0.22; else s.on = true; } }
      for (let a = 0; a < 3; a++) { p.lv[a] += (-180 * p.lean[a] - 7 * p.lv[a]) * dt; p.lean[a] += p.lv[a] * dt; }
      for (const l of p.leaves) { if (p.age < l.t0) continue; const tip = l.tip || [p.x, p.y, p.z]; sway(l, tip, 0.15, 1.75 / Math.sqrt(0.5 + l.len), 0.17); const g = gust(tip[0], tip[2], t) * W; for (const f of l.fl) { const goal = g * (0.10 + 0.15 * Math.sin(t * (7 + 5 * f.r) + f.r * 50)) + (l.v[0] * WD[0] + l.v[2] * WD[1]) * 0.10; const w = 24; f.v += (w * w * (goal - f.a) - 2 * 0.22 * w * f.v) * Math.min(dt, 0.018); f.a = clamp(f.a + f.v * Math.min(dt, 0.018), -0.6, 0.6); } }
      for (const tr of p.trusses) { if (p.age < tr.t0) continue; const at = tr.node || [p.x, p.y, p.z]; if (!H || H.tr !== tr) sway(tr, at, 0.13, 1.35, 0.11); let full = 0;
        for (const f of tr.flowers) { const fa = p.age - f.t0; if (fa < 0) { full++; continue; } if (!f.gone) { full++; f.swell = ease((fa - 4.1) / 4.4); f.ripe = clamp((fa - 6.6) / 3.2); } if (!H || H.f !== f) sway(f, f.tip || at, mix(0.24, 0.34, f.swell), mix(2.6, 1.9, f.swell), 0.10);
          if (f.left && fa > 4.0 + (5 - f.left) * 0.24 * (0.6 + f.r) - 0.25 * gust(at[0], at[2], t) * W && f.tip) { f.left--; this.drop(f, tr.R); } }
        if (!full) { tr.empty += grow; if (tr.empty > 9 && !p.going) { const n = this.truss(tr.R, clamp(-tr.az, -1.6, 1.6) + 0.3, p.age + 0.8); p.trusses[p.trusses.indexOf(tr)] = n; } } } }
    this.list = this.list.filter((p) => p.going < 1); if (H) this.pull(H, pull, dt); this.berries(dt, hand, pull); this.petals(dt);
  }

  /* ---- where a part is ---- */
  stem(p, tr) { const g = ease((p.age - tr.t0) / 3.0) * (1 - ease((tr.empty - 5.5) / 3)) * (1 - ease(p.going)), load = tr.flowers.reduce((s, f) => s + (f.gone ? 0 : f.swell), 0), th = tr.lean * (0.3 + 0.7 * g) + 0.10 * load, h = [Math.sin(tr.az), 0, Math.cos(tr.az)], L = tr.len * g * p.big, a = [p.x + h[0] * 0.03, p.y, p.z + h[2] * 0.03], d = [h[0] * Math.sin(th), Math.cos(th), h[2] * Math.sin(th)]; return { g, L, a, d, h }; }
  twig(s, f, fa) { const g = ease(fa / 2.3), k = f.gone ? 0 : f.swell, h = [Math.sin(f.az), 0, Math.cos(f.az)], L = f.len * g * s.g, d = unit([mix(h[0] * 0.55, h[0] * 0.85, k), mix(0.85, -0.42, k), mix(h[2] * 0.55, h[2] * 0.85, k)]), b = unit([h[0] * 0.55, mix(0.9, 0.55, k), h[2] * 0.55]); return { L, d, b }; }
  place(p, tr) { const s = this.stem(p, tr), d = unit(add(add(s.d, tr.o), p.lean, 0.5)), node = add(s.a, d, s.L); tr.node = node; return { ...s, node, b: add(s.a, unit([s.h[0] * 0.28 + tr.o[0] * 0.25, 1, s.h[2] * 0.28 + tr.o[2] * 0.25]), s.L * 0.52) }; }
  end(s, f, fa) { const t = this.twig(s, f, fa); let d = add(t.d, f.o); const l = len(d); if (l > 1.12) d = d.map((v) => v * 1.12 / l); return { ...t, tip: add(s.node, d, t.L), mid: add(s.node, add(t.b, f.o, 0.35), t.L * 0.5) }; }

  /* ---- pulling: the stalk follows, straightens, and when it can go no further a ripe berry lets go ---- */
  pull(H, to, dt) {
    if (H.loose) return; const { p, tr, f } = H, s = this.stem(p, tr), t = this.twig(s, f, p.age - f.t0); if (!to) { this.letGo(); return; }
    const rest = add(add(s.a, s.d, s.L), t.d, t.L), by = sub(to, rest), node = add(add(s.a, s.d, s.L), by, Math.min(0.5, 0.26 / Math.max(len(by), 1e-3))), d = unit(sub(node, s.a)), was = tr.o.slice(), wf = f.o.slice(), k = 1 - Math.exp(-dt * 26);
    tr.o = lerp(tr.o, sub(d, s.d), k); const nn = add(s.a, unit(add(s.d, tr.o)), s.L), go = sub(to, nn), over = Math.max(0, len(go) - t.L * 1.05), want = unit(go).map((v) => v * Math.min(len(go) / Math.max(t.L, 1e-3), 1.10)); f.o = lerp(f.o, sub(want, t.d), k);
    for (let a = 0; a < 3; a++) { tr.v[a] = (tr.o[a] - was[a]) / Math.max(dt, 1e-3) * 0.25; f.v[a] = (f.o[a] - wf[a]) / Math.max(dt, 1e-3) * 0.25; p.lv[a] += unit(go)[a] * Math.min(over, 0.6) * 60 * dt; } H.over = over;
    if (over > 0.26 && f.ripe > 0.6) { const e = this.end(this.place(p, tr), f, p.age - f.t0), b = { p: e.tip.slice(), v: [0, 0, 0], q: f.q || [0, 0, 0, 1], w: [0, 0, 0], s: f.size, ripe: f.ripe, r: f.r, held: true, rest: false, floor: null, mem: [] }; f.gone = true; f.goneAt = p.age; this.loose.push(b); this.held = { loose: b }; this.picked++; if (this.loose.length > 48) this.loose.shift(); for (let a = 0; a < 3; a++) p.lv[a] += unit(go)[a] * 2.2; }
    else if (over > 0.62) this.letGo();   // (an unripe one slips out of the fingers)
  }
  letGo() { const H = this.held; if (H && H.loose) { H.loose.held = false; H.loose.rest = false; H.loose.ask = true; } this.held = null; }

  berries(dt, hand, pull) {
    for (const b of this.loose) { const r = b.s * 0.36;
      if (b.held) { if (!pull) { this.letGo(); continue; } const n = 3, h = dt / n; for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { b.v[a] += (620 * (pull[a] - b.p[a]) - 34 * b.v[a]) * h; b.p[a] += b.v[a] * h; } const up = [0, -1, 0], lag = unit(add(up, b.v, -0.035)), q = along(lag, unit(cross(lag, [0.3, 0.2, 1]))), d = q.reduce((s, v, i) => s + v * b.q[i], 0), k = 1 - Math.exp(-dt * 10); b.q = unit4(b.q.map((v, i) => mix(v, d < 0 ? -q[i] : q[i], k))); continue; }
      if (hand && hand.down) { const x = b.p[0] - hand.p[0], z = b.p[2] - hand.p[2], d = Math.hypot(x, z), sp = Math.hypot(hand.v[0], hand.v[2]); if (d < hand.r && sp > 0.5 && b.p[1] - hand.p[1] < 1) { const k = 1 - Math.exp(-dt * 16); b.v[0] += (hand.v[0] * 0.8 + x / (d || 1) * sp * 0.25 - b.v[0]) * k; b.v[2] += (hand.v[2] * 0.8 + z / (d || 1) * sp * 0.25 - b.v[2]) * k; b.rest = false; b.floor = null; b.ask = true; } }
      if (b.rest) { if (this.shaken) { const g = this.feel(b.p[0], b.p[2]) + r * 0.92; if (g < b.p[1] - 0.05 && !b.floor || g < b.p[1] - 0.5) { b.rest = false; b.floor = null; b.ask = true; } } if (b.rest) continue; } const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let i = 0; i < n; i++) { b.v[1] -= 98 * h; for (let a = 0; a < 3; a++) b.p[a] += b.v[a] * h; const g = this.feel(b.p[0], b.p[2]), y = Math.max(g, b.floor ?? g) + r * 0.92;
        if (b.p[1] < y) { b.p[1] = y; if (b.v[1] < 0) b.v[1] *= b.v[1] < -5 ? -0.24 : 0; const e = 0.12, sx = (this.feel(b.p[0] + e, b.p[2]) - this.feel(b.p[0] - e, b.p[2])) / (2 * e), sz = (this.feel(b.p[0], b.p[2] + e) - this.feel(b.p[0], b.p[2] - e)) / (2 * e); b.v[0] -= 98 * clamp(sx, -0.6, 0.6) * h * 0.5; b.v[2] -= 98 * clamp(sz, -0.6, 0.6) * h * 0.5; const k = Math.exp(-h * (Math.hypot(b.v[0], b.v[2]) < 0.9 && Math.hypot(sx, sz) < 0.45 ? 60 : 5.5)); b.v[0] *= k; b.v[2] *= k; b.w = [b.v[2] / r, b.w[1] * k, -b.v[0] / r]; if (Math.hypot(b.v[0], b.v[2]) < 0.16 && Math.abs(b.v[1]) < 0.9) { b.still = (b.still || 0) + h; if (b.still > 0.12) { b.v = [0, 0, 0]; b.rest = true; break; } } else b.still = 0; } } b.q = turn(b.q, b.w, dt); }
  }

  drop(f, R) { const a = f.tw + (4 - f.left) * TAU / 5, o = [Math.cos(a), 0, Math.sin(a)]; this.fallen.push({ p: add(f.tip, o, 0.07), v: [o[0] * 0.6, 0.3, o[2] * 0.6], q: along(unit([o[0], 0.2, o[2]]), [-o[2], 0, o[0]]), w: [R() * 6 - 3, R() * 5 - 2.5, R() * 6 - 3], s: 0.118, t: 0, on: 0, ph: R() * 9, r: R(), floor: null, ask: true, mem: [] }); if (this.fallen.length > 90) this.fallen.shift(); }
  petals(dt) {
    for (const f of this.fallen) { f.t += dt; const g = this.soil(f.p[0], f.p[2]) + 0.02, y = Math.max(g, f.floor ?? g) + 0.02; if (f.on) { f.on += dt; continue; } const w = gust(f.p[0], f.p[2], this.t) * this.blow; f.v[0] += (WD[0] * w * 5 + Math.sin(f.t * 5 + f.ph) * 1.1 - f.v[0]) * Math.min(1, dt * 2.5); f.v[2] += (WD[1] * w * 5 + Math.cos(f.t * 4.3 + f.ph) * 1.1 - f.v[2]) * Math.min(1, dt * 2.5); f.v[1] += (-3.6 - f.v[1]) * Math.min(1, dt * 5); for (let a = 0; a < 3; a++) f.p[a] += f.v[a] * dt; f.q = turn(f.q, f.w, dt);
      if (f.p[1] < y) { f.p[1] = y; f.on = 1e-3; const a = f.ph * 3; f.q = along([Math.cos(a), 0.06, Math.sin(a)], [Math.sin(a), 0, -Math.cos(a)]); } }
    this.fallen = this.fallen.filter((f) => f.on < 16);
  }

  /* ---- what is under the pointer: the berry nearest to it on the screen. see: {eye, f, r, u, tx, ty, h}, x and y from -1 to 1, tol in pixels ---- */
  find(see, x, y, tol) {
    let best = null, near = 1e9; const on = (c, size, hit) => { const d = sub(c, see.eye), w = dot(d, see.f); if (w < 0.2) return; const px = see.h / 2 / (see.ty * w), q = Math.hypot((dot(d, see.r) / w / see.tx - x) * see.tx / see.ty, dot(d, see.u) / w / see.ty - y) * see.h / 2, r = size * px; if (q < Math.max(r * 0.62, tol) && q - r * 0.3 < near) { near = q - r * 0.3; best = { ...hit, c, w, size }; } };
    for (const p of this.list) for (const tr of p.trusses) for (const f of tr.flowers) if (!f.gone && f.swell > 0.55 && f.mid) on(f.mid, f.size, { p, tr, f }); for (const b of this.loose) if (!b.held) on(b.p, b.s, { loose: b }); return best;
  }
  grab(h) { this.held = h.loose ? { loose: h.loose } : { p: h.p, tr: h.tr, f: h.f, over: 0 }; if (h.loose) { h.loose.held = true; h.loose.rest = false; } }
  get heldAt() { const H = this.held; return H ? (H.loose ? H.loose.p : H.f.mid) : null; }

  /* ---- what is drawn ---- */
  part(m, o, i, c, q, s, kind, a = 1, r = 0, bend = 0, fold = 0, wide = 1, ao = 1, b = 0) {
    const B = this.out[m]; if ((B.n + 1) * F > B.a.length) { const n = new Float32Array(B.a.length * 2); n.set(B.a); B.a = n; } const A = B.a, k = B.n++ * F, was = o.mem[i] ||= { c, s, q, bend, fold }; A[k] = c[0]; A[k + 1] = c[1]; A[k + 2] = c[2]; A[k + 3] = s; A[k + 4] = q[0]; A[k + 5] = q[1]; A[k + 6] = q[2]; A[k + 7] = q[3]; A[k + 8] = kind; A[k + 9] = a; A[k + 10] = r; A[k + 11] = bend; A[k + 12] = fold; A[k + 13] = wide; A[k + 14] = ao; A[k + 15] = b; A[k + 16] = was.c[0]; A[k + 17] = was.c[1]; A[k + 18] = was.c[2]; A[k + 19] = was.s; A[k + 20] = was.q[0]; A[k + 21] = was.q[1]; A[k + 22] = was.q[2]; A[k + 23] = was.q[3]; A[k + 24] = was.bend; A[k + 25] = was.fold; o.mem[i] = { c, s, q, bend, fold };
  }
  stalk(o, i, a, b, c, r0, r1, red, r, ao0, ao1) {
    const B = this.out.stalk; if ((B.n + 1) * F > B.a.length) { const n = new Float32Array(B.a.length * 2); n.set(B.a); B.a = n; } const k = B.n++ * F, w = o.mem[i] ||= [a, b, c]; B.a.set([...a, r0, ...b, r1, ...c, red, ...w[0], r, ...w[1], ao0, ...w[2], ao1, 0, 0, 0, 0], k); o.mem[i] = [a, b, c];
  }
  write(far) {   // (fills the lists for this frame; far(c, size) says whether the coarse leaf will do)
    for (const m of MESH) this.out[m].n = 0; const K = KIND;
    for (const p of this.list) { const gone = 1 - ease(p.going), A = p.age;
      if (A < 9) for (const s of p.seeds) if (s.wait <= 0) this.part('seed', s, 0, [s.p[0], s.p[1] - 0.05 * ease((A - 1.2) / 1.5), s.p[2]], s.q, s.s, K.seed, 1, s.w[0] / 18 + 0.5);
      const sp = ease((A - 0.9) / 1.3) * (1 - ease((A - 5.5) / 2)) * gone; if (sp > 0.01) { const up = 0.20 * sp, hook = 1 - ease((A - 1.3) / 0.9), top = [p.x + 0.05 * hook, p.y + 0.02 + up, p.z + 0.03 * hook]; this.stalk(p, (p.mem ||= [], 0), [p.x, p.y - 0.03, p.z], [p.x, p.y + up * 0.8, p.z], top, 0.010, 0.008, 0.45, 0.5, 0.5, 1); for (let i = 0; i < 2; i++) { const a = p.az + i * Math.PI, e = mix(1.35, 0.12, 1 - hook), o = [Math.sin(a), 0, Math.cos(a)]; this.part('petal', p, 1 + i, top, along(unit([o[0] * Math.cos(e), Math.sin(e), o[2] * Math.cos(e)]), [o[2], 0, -o[0]]), 0.11 * sp, K.seedling, 0, 0.5, 0.3, 0.1, 0.9); } }
      for (const l of p.leaves) { const g = ease((A - l.t0) / l.dur) * gone; if (g < 0.004) { l.tip = null; continue; } const L = l.len * p.big * g ** 0.9, th = l.lean * (0.22 + 0.78 * g), h = [Math.sin(l.az), 0, Math.cos(l.az)], X0 = [h[2], 0, -h[0]], a = [p.x + h[0] * 0.035, p.y - 0.02, p.z + h[2] * 0.035], off = add(l.o, p.lean, 0.6), d = unit([h[0] * Math.sin(th) + off[0], Math.cos(th) + off[1], h[2] * Math.sin(th) + off[2]]), c = add(a, d, L), b = add(a, unit([h[0] * Math.sin(th) * 0.42 + off[0] * 0.3, 1, h[2] * Math.sin(th) * 0.42 + off[2] * 0.3]), L * 0.54);
        l.tip = c; const T = unit(sub(c, b)), u = ease((A - l.t0 - l.dur * 0.34) / (l.dur * 0.60)), un = ease((A - l.t0 - l.dur * 0.42) / (l.dur * 0.62)), pitch = l.droop + off[1] * 0.5 - dot(off, h) * 0.5, Fo = [h[0] * Math.cos(pitch), -Math.sin(pitch), h[2] * Math.cos(pitch)], Z = unit(lerp(T, Fo, u)), ro = l.roll * u + dot(off, X0) * 0.5, X = unit([X0[0] * Math.cos(ro), Math.sin(ro), X0[2] * Math.cos(ro)]), Y = unit(cross(Z, X)), size = l.size * p.big * mix(0.20, 1, g), low = ease(1.2 - L * 1.3);
        this.stalk(l, 9, a, b, c, mix(0.012, 0.021, g), mix(0.009, 0.013, g), 0.25 + 0.5 * l.r * (1 - 0.4 * g), l.r, 0.35, 1); const coarse = far(c, size);
        for (let i = 0; i < 3; i++) { const f = l.fl[i], side = i - 1, be = side * mix(0.10, 1.22 + f.b, u), pi = f.a + (side ? 0.10 : 0) * u, z1 = unit(add(Z.map((v) => v * Math.cos(be)), X, Math.sin(be))), x1 = unit(add(X.map((v) => v * Math.cos(be)), Z, -Math.sin(be))), y1 = unit(cross(z1, x1)), z = unit(add(z1.map((v) => v * Math.cos(pi)), y1, -Math.sin(pi))), rr = f.a * 0.6 * (side || 0.4), xx = unit(add(x1.map((v) => v * Math.cos(rr)), y1, Math.sin(rr)));
          this.part(coarse ? 'leafS' : 'leaf', l, i, add(c, z, side ? 0.004 : 0.045 * size / 0.5), along(z, xx), size * (side ? 0.93 : 1.04) * f.s, K.leaf, mix(0.15, 1, ease(g * 1.1 - 0.1)) * (1 - 0.25 * (l.t0 < 2.4 ? 1 : 0)), f.r, mix(-0.25, l.bend, u) + f.a * 0.9, mix(1.42, l.fold, un), side ? 0.96 : 1, mix(1, 0.72, low), l.r); } }
      for (const tr of p.trusses) { if (A < tr.t0 + 0.02) continue; const s = this.place(p, tr); if (s.g < 0.01) continue; this.stalk(tr, 0, s.a, s.b, s.node, mix(0.011, 0.019, s.g), 0.013, 0.35 + 0.4 * tr.r, tr.r, 0.35, 1);
        for (const [i, f] of tr.flowers.entries()) { const fa = A - f.t0; if (fa < 0.02) continue; const e = this.end(s, f, fa), T = unit(sub(e.tip, e.mid)), k = f.gone ? 0.25 : f.swell, ax = unit(add(add(T.map((v) => v * (1 - 0.45 * k)), [0, -1, 0], 0.62 * k), f.o, 0.25)), ref = Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], U = unit(cross(ref, ax)), V = cross(ax, U), up = ease(fa / 2.0) * s.g; f.tip = e.tip; this.stalk(f, 0, s.node, e.mid, e.tip, 0.010, 0.0085, 0.25 + 0.4 * f.r, f.r, 1, 1);
          const open = ease((fa - 1.5) / 1.1), back = ease((f.ripe - 0.35) / 0.5) * (f.gone ? 1 : 1), ring = (j, tilt, r0) => { const a = f.tw + j * TAU / 5, o = add(U.map((v) => v * Math.cos(a)), V, Math.sin(a)), z = unit(add(ax.map((v) => v * Math.cos(tilt)), o, Math.sin(tilt))), x = unit(add(U.map((v) => -v * Math.sin(a)), V, Math.cos(a))); return [add(e.tip, o, r0), along(z, x.map((v) => -v))]; }, wilt = f.gone ? ease((A - f.goneAt) / 9) : 0;
          for (let j = 0; j < 5; j++) { const [c, q] = ring(j, mix(mix(0.16, 1.42, open), 1.95 + 0.25 * f.r, back) + 0.06 * Math.sin(j * 7 + f.r * 9), 0.012); this.part('sepal', f, 1 + j, c, q, mix(0.05, 0.135, up) * (1 + 0.15 * k), K.sepal, 1 - wilt, f.r + j * 0.13, mix(-1.1, 0.15, open) + back * 0.5, 0.15, 1, 1); const [c2, q2] = ring(j + 0.5, mix(mix(0.24, 1.50, open), 2.1 + 0.2 * f.r, back), 0.014); this.part('bract', f, 6 + j, c2, q2, mix(0.045, 0.112, up) * (1 + 0.12 * k), K.sepal, 1 - wilt, f.r + j * 0.17, back * 0.4, 0.1, 1, 1); }
          const pe = ease((fa - 1.1) / 1.3); if (pe > 0.02) for (let j = 5 - f.left; j < 5; j++) { const [c, q] = ring(j + 0.5, mix(0.20, 1.34, open) + 0.05 * Math.sin(j * 5 + f.ph), 0.018); this.part('petal', f, 11 + j, c, q, 0.118 * pe, K.petal, 0, f.r + j * 0.1, mix(-1.2, -0.25, open), 0.06, 1, 1); }
          if (!f.gone) { const sz = f.size * mix(0.16, 1, f.swell) * mix(0.4, 1, up), st = pe * (1 - ease((f.swell - 0.35) / 0.4)); if (st > 0.02) this.part('stamens', f, 17, add(e.tip, ax, 0.004), along(ax, U), 0.125 * st, K.stamens, f.swell, f.r); f.q = along(ax, U); f.mid = add(e.tip, ax, sz * 0.5); if (up > 0.05) this.part('fruit', f, 16, add(e.tip, ax, 0.006), f.q, sz, K.fruit, f.ripe, f.r, 0, 0, mix(0.96, 1.04, f.r), 1, f.swell); }
          else this.part('fruit', f, 18, add(e.tip, ax, 0.002), along(ax, U), 0.055, K.fruit, 0.42, f.r, 0, 0, 1, 1, 0); } } }
    for (const b of this.loose) { const z = [2 * (b.q[0] * b.q[2] + b.q[3] * b.q[1]), 2 * (b.q[1] * b.q[2] - b.q[3] * b.q[0]), 1 - 2 * (b.q[0] ** 2 + b.q[1] ** 2)]; this.part('fruit', b, 0, add(b.p, z, -b.s * 0.47), b.q, b.s, K.fruit, b.ripe, b.r, 0, 0, mix(0.96, 1.04, b.r), 1, 1); }
    for (const f of this.fallen) this.part('petal', f, 0, f.p, f.q, f.s * (1 - ease((f.on - 13) / 3)), K.petal, ease((f.on - 3) / 10), f.r, f.on ? -0.25 : -0.5, 0.05);
    return this.out;
  }
  /* what the dry leaves feel: a cone that grows out of the ground */
  cones() { return this.list.map((p) => { const g = 1 - ease(p.going); return [p.x, p.y, p.z, 0.05 + 0.33 * ease((p.age - 0.6) / 5.5) * g, 0.10 + 0.55 * ease((p.age - 0.6) / 4.5) * g]; }); }
}
function unit4(q) { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); }
