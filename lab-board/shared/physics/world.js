// WORLD: a Rapier world with a fixed step, surfaces made of materials, and the pair rule for friction, bounce and rolling resistance.
//
// Why a pair rule: the engine keeps ONE friction number and ONE restitution number per collider and combines two with a fixed rule.
// But "urethane on concrete" and "urethane on ice" are different pairs. So: surfaces carry friction 0 / restitution 0, every moving part
// carries the Max combine rule, and BEFORE EVERY STEP each moving part looks up what it is about to touch (the nearest collider within
// reach, by contactCollider) and gets that pair's numbers from materials.js. Limits (also in the README):
//   - a part touching two different materials at once takes the pair of the nearest one;
//   - between two moving bodies both parts take the same pair value only if they see each other as nearest;
//   - the first step of a contact uses the numbers set one step earlier (we look ahead by speed x step, so a bounce is right).
// Rolling resistance (a rolling ball or wheel): a torque against its spin, Crr x load x radius, never more than it takes to stop the spin.
import { pairProps, MATERIALS } from "./materials.js";
import { buildAssembly, buildBody } from "./bodies.js";
import { qMul, qAxisAngle, qRot, upRow } from "./math.js";

export const PHYS_LIB = "@dimforge/rapier3d-compat@0.19.3";
let RP = null;
export function loadRapier() {
  if (!RP) RP = import("https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.19.3/rapier.mjs").then(async (m) => { const R = m.default && m.default.init ? m.default : m; await R.init(); return R; });
  return RP;
}

export const DEFAULTS = {
  gravity: 9.81,        // m/s2
  step: 1 / 120,        // s, the fixed physics step
  iterations: 8,        // contact solver iterations per step
  maxSubsteps: 14,      // steps a frame may catch up
  maxFrame: 0.1,        // s, the longest frame the physics will catch up with
  lookAhead: 2,         // steps: how far ahead (speed x step x this) a part looks for what it will touch
  reach: 0.02,          // m, plus this: how close a collider has to be to count as "about to touch"
  touchDist: 0.003,     // m, closer than this counts as touching (rolling resistance)
};

const qFromTo = (d) => {     // rotation taking local Y to the direction d (unit)
  const dot = d[1];
  if (dot > 0.99999) return { x: 0, y: 0, z: 0, w: 1 };
  if (dot < -0.99999) return { x: 1, y: 0, z: 0, w: 0 };
  // axis = Y x d = (dz, 0, -dx)
  return qAxisAngle(d[2], 0, -d[0], Math.acos(dot));
};

export class PhysWorld {
  constructor(R, opts = {}) {
    this.R = R; this.o = { ...DEFAULTS, ...opts };
    this.world = new R.World({ x: 0, y: -this.o.gravity, z: 0 }); this.world.timestep = this.o.step;
    try { this.world.integrationParameters.numSolverIterations = this.o.iterations; } catch (_) { }
    this.surfaces = []; this.surfaceByHandle = new Map(); this.parts = []; this.assemblies = []; this.hooks = { pre: [], post: [] };
    this.acc = 0; this.time = 0; this.steps = 0;
  }
  dispose() { try { this.world.free(); } catch (_) { } }

  // ---- surfaces: static things made of one material. Every one is added with its bounding box (for the quick "is it near" test).
  _addSurface(desc, material, aabb, extra) {
    if (!MATERIALS[material]) throw new Error("unknown material " + material);
    desc.setFriction(0).setRestitution(0);
    const collider = this.world.createCollider(desc), s = { collider, material, aabb, ...extra };
    this.surfaces.push(s); this.surfaceByHandle.set(collider.handle, s); return s;
  }
  // a big flat floor with its top at y = 0
  addGround({ material, half = [30, 3], center = [0, 0], thickness = 0.5 }) {
    return this._addSurface(this.R.ColliderDesc.cuboid(half[0], thickness, half[1]).setTranslation(center[0], -thickness, center[1]), material,
      { min: [center[0] - half[0], -2 * thickness, center[1] - half[1]], max: [center[0] + half[0], 0, center[1] + half[1]] }, { kind: "ground", half, center });
  }
  addBox({ material, pos, half, rot }) {
    const d = this.R.ColliderDesc.cuboid(half[0], half[1], half[2]).setTranslation(pos[0], pos[1], pos[2]); if (rot) d.setRotation(rot);
    const r = Math.hypot(...half); return this._addSurface(d, material, { min: [pos[0] - r, pos[1] - r, pos[2] - r], max: [pos[0] + r, pos[1] + r, pos[2] + r] }, { kind: "box", pos, half });
  }
  // a wedge (a ramp): rises from y = 0 at x0 to y = height at x1 (a flat end wall at x1), across z in [-halfWidth, halfWidth]
  addRamp({ material, x0, x1, height, halfWidth }) {
    const pts = [x0, 0, -halfWidth, x1, 0, -halfWidth, x1, height, -halfWidth, x0, 0, halfWidth, x1, 0, halfWidth, x1, height, halfWidth];
    const d = this.R.ColliderDesc.convexHull(new Float32Array(pts));
    return this._addSurface(d, material, { min: [x0, 0, -halfWidth], max: [x1, height, halfWidth] }, { kind: "ramp", x0, x1, height, halfWidth });
  }
  // a round bar between two points (a rail)
  addBar({ material, from, to, r }) {
    const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], L = Math.hypot(dx, dy, dz), c = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    const d = this.R.ColliderDesc.cylinder(L / 2, r).setTranslation(c[0], c[1], c[2]).setRotation(qFromTo([dx / L, dy / L, dz / L]));
    return this._addSurface(d, material, { min: [Math.min(from[0], to[0]) - r, Math.min(from[1], to[1]) - r, Math.min(from[2], to[2]) - r], max: [Math.max(from[0], to[0]) + r, Math.max(from[1], to[1]) + r, Math.max(from[2], to[2]) + r] }, { kind: "bar", from, to, r });
  }

  // ---- moving things
  addAssembly(spec) { return buildAssembly(this, spec); }
  addBody(spec) { return buildBody(this, spec); }
  _registerPart(p) {
    p.collider.setFrictionCombineRule(this.R.CoefficientCombineRule.Max); p.collider.setRestitutionCombineRule(this.R.CoefficientCombineRule.Max);
    p.collider.setFriction(MATERIALS[p.material].friction); p.collider.setRestitution(MATERIALS[p.material].restitution);
    p.near = null; this.parts.push(p);
  }
  _unregisterPart(p) { const i = this.parts.indexOf(p); if (i >= 0) this.parts.splice(i, 1); }
  // the material of any collider of this world (a surface, or a moving part)
  matOf(collider) { const s = this.surfaceByHandle.get(collider.handle); if (s) return s.material; const p = this.parts.find((q) => q.collider.handle === collider.handle); return p ? this.effMat(p) : null; }
  effMat(p) { return p.altMaterial && upRow(p.body.rb.rotation()).y < -0.3 ? p.altMaterial : p.material; }

  // what is each moving part about to touch? set its numbers from the pair table
  _applyPairs(h) {
    const { reach, lookAhead, touchDist } = this.o;
    for (const p of this.parts) {
      const t = p.collider.translation(), lv = p.body.rb.linvel(), margin = Math.hypot(lv.x, lv.y, lv.z) * h * lookAhead + reach;
      let bestD = Infinity, bestMat = null;
      for (const s of this.surfaces) {
        const a = s.aabb, m = p.boundR + margin;
        if (t.x < a.min[0] - m || t.x > a.max[0] + m || t.y < a.min[1] - m || t.y > a.max[1] + m || t.z < a.min[2] - m || t.z > a.max[2] + m) continue;
        const c = p.collider.contactCollider(s.collider, margin); if (c && c.distance < bestD) { bestD = c.distance; bestMat = s.material; }
      }
      for (const q of this.parts) {
        if (q.body === p.body) continue;
        const u = q.collider.translation(); if (Math.hypot(u.x - t.x, u.y - t.y, u.z - t.z) > p.boundR + q.boundR + margin) continue;
        const c = p.collider.contactCollider(q.collider, margin); if (c && c.distance < bestD) { bestD = c.distance; bestMat = this.effMat(q); }
      }
      p.near = bestMat ? { mat: bestMat, dist: bestD, touching: bestD <= touchDist } : null;
      if (!bestMat) continue;
      const pr = pairProps(this.effMat(p), bestMat), ov = p.asm.override;
      const f = ov && ov.friction != null ? ov.friction : pr.friction * (p.frictionMul ?? 1), e = ov && ov.restitution != null ? ov.restitution : pr.restitution;
      if (f !== p._f) { p.collider.setFriction(f); p._f = f; }
      if (e !== p._e) { p.collider.setRestitution(e); p._e = e; }
      p.pair = pr;
    }
  }
  // rolling resistance: a torque against the spin of a rolling part that touches something
  _rolling(h) {
    const g = this.o.gravity;
    for (const p of this.parts) {
      if (!p.rolls || !p.near || !p.near.touching) continue;
      const rb = p.body.rb, w = rb.angvel(); let ax;
      if (p.rollAxis) { const a = qRot(rb.rotation(), { x: p.rollAxis[0], y: p.rollAxis[1], z: p.rollAxis[2] }), d = w.x * a.x + w.y * a.y + w.z * a.z; ax = { x: a.x * d, y: a.y * d, z: a.z * d, m: Math.abs(d) }; }
      else ax = { x: w.x, y: w.y, z: w.z, m: Math.hypot(w.x, w.y, w.z) };
      if (ax.m < 1e-3) continue;
      const ov = p.asm.override, crr = ov && ov.rolling != null ? ov.rolling : pairProps(this.effMat(p), p.near.mat).rolling;
      const r = p.shape.r, N = (p.load ?? rb.mass()) * g, I = Math.max(...Object.values(rb.principalInertia()).filter((x) => typeof x === "number"));
      const tau = Math.min(crr * N * r * h, ax.m * I);        // angular impulse, never more than stops the spin
      const k = -tau / ax.m; rb.applyTorqueImpulse({ x: ax.x * k, y: ax.y * k, z: ax.z * k }, true);
    }
  }
  onPre(fn) { this.hooks.pre.push(fn); return fn; }
  onPost(fn) { this.hooks.post.push(fn); return fn; }
  stepOnce() {
    const h = this.o.step;
    this._applyPairs(h); this._rolling(h);
    for (const f of this.hooks.pre) f(h, this);
    this.world.step();
    for (const f of this.hooks.post) f(h, this);
    this.time += h; this.steps++;
  }
  // call once per frame with the frame time; runs as many fixed steps as fit
  update(dt) {
    this.acc += Math.min(dt, this.o.maxFrame); let n = 0;
    while (this.acc >= this.o.step && n < this.o.maxSubsteps) { this.stepOnce(); this.acc -= this.o.step; n++; }
    if (n === this.o.maxSubsteps) this.acc = 0;
    return n;
  }
  // run a number of seconds at once (tests, fast-forward)
  simulate(seconds, each) { const n = Math.round(seconds / this.o.step); for (let i = 0; i < n; i++) { this.stepOnce(); if (each && each(this) === false) break; } }
}
export async function createWorld(opts) { const R = await loadRapier(); return new PhysWorld(R, opts); }
