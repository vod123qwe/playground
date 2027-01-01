/* Tufts of forest grass between the leaves. Every blade is one bent strip worked out in the vertex step; every tuft is one damped spring, so the hand can lay it down.
   The wind is the same one that moves the strawberries and the tips of the dry leaves (shared/techniques/wind.js). Leaves slide between the blades. */
import { spring } from '../../shared/techniques/wind.js?v=1';
export const TUFTS = 96, ROWS = 7;
const mix = (a, b, k) => a + (b - a) * k, smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const random = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class Grass {
  /* moss: [[x, z], …], soil(x, z) the height of the ground, free(x, z) false on stones, box: [x0, x1, z0, z1] */
  constructor({ moss, soil, free, box }) {
    const R = random(4127), j = (a, b) => mix(a, b, R()), T = this.list = [], blades = []; const put = (x, z, big) => {
      if (T.length >= TUFTS || x < box[0] || x > box[1] || z < box[2] || z > box[3] || !free(x, z)) return; if (((x - 0.1) / 2.7) ** 2 + ((z + 0.35) / 1.75) ** 2 < 1) return;   // (the clearing in the middle stays open, for sweeping and sowing)
      if (T.some((t) => Math.hypot(t.x - x, t.z - z) < 0.42)) return; const h = big * (z > 1.4 ? 0.72 : 1) * j(0.62, 1.16), n = Math.round(mix(20, 62, smooth((h - 0.4) / 0.8)) * j(0.75, 1.2)), i = T.length; T.push({ x, z, y: soil(x, z), h, n, f: j(0.85, 1.15), ph: R() * 9, o: [0, 0, 0], v: [0, 0, 0] });
      const az0 = R() * 6.283, tint = R(); for (let b = 0; b < n; b++) { const k = Math.sqrt(R()), a = R() * 6.283, r = k * (0.05 + 0.11 * h), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, out = Math.atan2(Math.sin(a) * k + 0.35 * Math.sin(az0), Math.cos(a) * k + 0.35 * Math.cos(az0)) + j(-0.6, 0.6); blades.push(px, soil(px, pz) - 0.03, pz, h * j(0.55, 1.1) * (1 - 0.25 * k), out, 0.10 + 0.42 * k * R(), (Math.floor(R() * 999) + tint * 0.98) , i); } };
    for (let i = 0; i < 900 && T.length < 58; i++) { const m = moss[Math.floor(R() * moss.length)], a = R() * 6.283, d = j(0.18, 0.62); put(m[0] + Math.cos(a) * d, m[1] + Math.sin(a) * d, j(0.75, 1.1)); }
    for (let i = 0; i < 400 && T.length < 88; i++) { const x = j(box[0], box[1]), z = j(box[2], box[3]); put(x, z, j(0.6, 1.05)); if (R() < 0.6) put(x + j(-0.8, 0.8), z + j(-0.7, 0.7), j(0.45, 0.8)); }
    this.blades = new Float32Array(blades); this.n = blades.length / 8; this.state = new Float32Array(TUFTS * 4); this.still = true;
  }
  step(dt, hand) {   // (only what the hand does to a tuft; the wind is added for every blade on the graphics card)
    this.still = true; const S = this.state; for (let i = 0; i < this.list.length; i++) { const t = this.list[i]; S[i * 4 + 2] = S[i * 4]; S[i * 4 + 3] = S[i * 4 + 1]; const goal = [0, 0, 0];
      if (hand) { const d = Math.hypot(t.x - hand.p[0], t.z - hand.p[2]), c = 1 - smooth((d / hand.r - 0.35) / 0.75), sp = Math.hypot(hand.v[0], hand.v[2]); if (c > 0 && sp > 0.2) { const u = Math.min(sp, 12) / sp * (hand.down ? 0.13 : 0.035) * c; goal[0] = hand.v[0] * u; goal[2] = hand.v[2] * u; } }
      if (goal[0] || goal[2] || Math.abs(t.o[0]) + Math.abs(t.o[2]) + Math.abs(t.v[0]) * 0.1 + Math.abs(t.v[2]) * 0.1 > 0.002) { spring(t, goal, 1.9 * t.f / Math.sqrt(0.5 + t.h * 0.6), 0.13, dt); const l = Math.hypot(t.o[0], t.o[2]); if (l > 1.25) { t.o[0] *= 1.25 / l; t.o[2] *= 1.25 / l; } this.still = false; } else { t.o[0] = t.o[2] = t.v[0] = t.v[2] = 0; } if (S[i * 4] !== t.o[0] || S[i * 4 + 1] !== t.o[2]) this.still = false; S[i * 4] = t.o[0]; S[i * 4 + 1] = t.o[2]; }
  }
  near(x, z, r) { return this.list.some((t) => Math.hypot(t.x - x, t.z - z) < r); }
}
