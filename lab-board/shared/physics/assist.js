// ASSIST: the "assisted physics" patterns from the skate game, in a generic form.
// Idea: real physics does the work (collisions, friction, tumbling); an assist is a small, explicit, limited force that plays a person
// (a rider, a pilot, a hand). Rules that keep it honest:
//   1. An assist only pushes, through impulses on the real body. It never sets positions or velocities of the thing it assists
//      (the one exception, unsink, is a repair, and says so).
//   2. Every assist has a limit (a torque cap, an acceleration cap): a rider's feet are not infinitely strong, so a hard knock wins against it.
//   3. Letting go = switching the assist off. Nothing else is holding the body, so the next step is pure physics (a "bail").
// All of them take the Rapier rigid body `rb` and the step h (s), and are meant to be called from world.onPre(...).
import { qMul, qConj, qRot, clamp } from "./math.js";
import { pairProps } from "./materials.js";

// 1. PD ORIENTATION SERVO: turns the body toward the target orientation qT (a critically damped spring on the angle, with the
//    target's own turning wT as feed-forward), limited to `cap` N*m per axis. Scales by the real inertia, so a heavy body turns slower.
//    wn: natural frequency (rad/s): 40 is firm (the game's flips and the catch); 10 is soft. cap: 25 N*m in the game.
export function pdOrientation(rb, qT, { wn = 40, cap = 25, wT = { x: 0, y: 0, z: 0 } } = {}, h) {
  const q = rb.rotation(), w = rb.angvel();
  let dq = qMul(qT, qConj(q)); if (dq.w < 0) dq = { x: -dq.x, y: -dq.y, z: -dq.z, w: -dq.w };
  const s = Math.hypot(dq.x, dq.y, dq.z), ang = 2 * Math.atan2(s, dq.w), k = s > 1e-6 ? ang / s : 2;
  const e = { x: dq.x * k, y: dq.y * k, z: dq.z * k };                                      // the angle error as a rotation vector (world frame)
  const a = { x: e.x * wn * wn + (wT.x - w.x) * 2 * wn, y: e.y * wn * wn + (wT.y - w.y) * 2 * wn, z: e.z * wn * wn + (wT.z - w.z) * 2 * wn };   // wanted angular acceleration
  // into the frame of the principal axes (where the inertia is a plain number per axis), clamp the torque there, and back
  const f = rb.principalInertiaLocalFrame ? rb.principalInertiaLocalFrame() : { x: 0, y: 0, z: 0, w: 1 }, I = rb.principalInertia();
  const toP = qConj(qMul(q, f)), al = qRot(toP, a);
  const t = { x: clamp(al.x * I.x, -cap, cap), y: clamp(al.y * I.y, -cap, cap), z: clamp(al.z * I.z, -cap, cap) };
  const tw = qRot(qMul(q, f), t);
  rb.applyTorqueImpulse({ x: tw.x * h, y: tw.y * h, z: tw.z * h }, true);
}

// 2. FORCE-LIMITED VELOCITY CONTROLLER: pushes the velocity toward a target, but never harder than maxAccel (m/s2). axes: which of x,y,z
//    it controls (leave the others to physics: a controller on x and z only, gravity keeps y). Lower gain = a gentler approach.
export function velocityController(rb, target, { maxAccel = 6, gain = 1, axes = "xyz" } = {}, h) {
  const v = rb.linvel(), m = rb.mass(), imp = { x: 0, y: 0, z: 0 };
  for (const k of axes) if (target[k] != null) imp[k] = m * clamp((target[k] - v[k]) / h * gain, -maxAccel, maxAccel) * h;
  rb.applyImpulse(imp, true);
}

// 3. ASSIST THAT LETS GO: wraps a controller so it can be engaged, faded and released. release() is instant (a bail): weight 0, and
//    the function is not called again. fadeOut(s) lets go smoothly. Nothing else holds the body afterwards.
export function createAssist(fn, { fade = 0.15 } = {}) {
  const a = { weight: 0, target: 0, on: false, fn };
  a.engage = () => { a.on = true; a.target = 1; };
  a.release = () => { a.on = false; a.target = 0; a.weight = 0; };            // instant
  a.fadeOut = () => { a.on = false; a.target = 0; };                          // smooth
  a.update = (h, ...args) => {
    a.weight += clamp(a.target - a.weight, -h / Math.max(fade, 1e-6), h / Math.max(fade, 1e-6)); if (a.weight <= 0) return false;
    fn(a.weight, h, ...args); return true;
  };
  return a;
}

// 4. UN-SINK: after a step, a body part that is deeper than `tol` inside a static collider is moved straight out along the contact
//    (point2 - point1 from contactCollider, which is the displacement that separates them). `soft` is the share of the way per step
//    (1 = all at once, 0.3 = gently over a few steps; a hard move can add energy when it pushes up, so keep it for deep overlaps only).
//    This is a REPAIR, not an assist: it changes position. The engine's own push-out is soft and lags; with fast bodies and thin
//    shapes a part can be 2 cm deep before the engine reacts. For an assembly (joined bodies) the whole assembly is moved.
export function createUnsink(pw, { tol = 0.004, max = 0.08, soft = 1 } = {}) {
  return function unsink() {
    let moved = 0; const done = new Set();
    for (const asm of pw.assemblies) {
      let worst = null, wd = 0;
      for (const p of asm.parts) {
        const t = p.collider.translation();
        for (const s of pw.surfaces) {
          const a = s.aabb, m = p.boundR + 0.01;
          if (t.x < a.min[0] - m || t.x > a.max[0] + m || t.y < a.min[1] - m || t.y > a.max[1] + m || t.z < a.min[2] - m || t.z > a.max[2] + m) continue;
          const c = p.collider.contactCollider(s.collider, 0); if (!c || c.distance > -tol) continue;
          if (c.distance < wd) { wd = c.distance; worst = { x: c.point2.x - c.point1.x, y: c.point2.y - c.point1.y, z: c.point2.z - c.point1.z }; }
        }
      }
      if (!worst) continue;
      const l = Math.hypot(worst.x, worst.y, worst.z), k = l > max ? max / l : 1, f = soft * k;
      for (const b of asm.bodies) { const r = b.rb.translation(); b.rb.setTranslation({ x: r.x + worst.x * f, y: r.y + worst.y * f, z: r.z + worst.z * f }, true); }
      moved++; done.add(asm);
    }
    if (moved) pw.world.propagateModifiedBodyPositionsToColliders();
    return moved;
  };
}

// 5. TYRES: wheels that are plain colliders of one body (no joints, no spinning bodies) rolled and gripped by an assist.
//    Along its heading a wheel rolls free (only rolling resistance, Crr x load); across it, it grips up to what friction allows
//    (an impulse against the sideways slip, never more than mu x load x h). While a wheel has ground under it (a short ray down from its
//    centre) its collider is made frictionless (part.frictionMul = 0), so the collider does not also grip; a wheel without ground
//    (the board tumbling, a wheel hitting a wall) keeps its collider friction.
//    mu and Crr come from the material pair of the wheel and what is under it (materials.js), or from asm.override.
//    wheels: [{ part, center:[x,y,z] in the body, radius, axis? }]; state[i] = { grounded, spin (rad, for drawing), mat }.
//    Why not separate wheel bodies on joints: a 0.11 kg wheel on a 3 kg board bounces unevenly on impact (the joint stretches) and the board tumbles.
export function createTyres(pw, asm, wheels, { relax = 0.8, margin = 0.012, minNormalUp = 0.2, minLoad = 0.3 } = {}) {
  const R = pw.R, rb = asm.root.rb, g = pw.o.gravity, state = wheels.map(() => ({ grounded: false, spin: 0, mat: null, mu: 0, crr: 0 }));
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const unit = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
  function update(h) {
    const q = rb.rotation(), pos = rb.translation(), lin = rb.linvel(), ang = rb.angvel(), cm = rb.worldCom(), m = rb.mass();
    const up = qRot(q, { x: 0, y: 1, z: 0 }), dn = { x: -up.x, y: -up.y, z: -up.z }, fwd = qRot(q, { x: 1, y: 0, z: 0 });
    const I = rb.principalInertia(), fr = rb.principalInertiaLocalFrame ? rb.principalInertiaLocalFrame() : { x: 0, y: 0, z: 0, w: 1 }, qpi = qConj(qMul(q, fr));
    const invM = (r, a) => { const l = qRot(qpi, cross(r, a)); return 1 / m + l.x * l.x / I.x + l.y * l.y / I.y + l.z * l.z / I.z; };
    const hits = [];
    wheels.forEach((w, i) => {
      const c = qRot(q, { x: w.center[0], y: w.center[1], z: w.center[2] }), wc = { x: pos.x + c.x, y: pos.y + c.y, z: pos.z + c.z }, s = state[i]; s.grounded = false; w.part.frictionMul = 1;
      const hit = pw.world.castRayAndGetNormal(new R.Ray(wc, dn), w.radius + margin, true, undefined, undefined, undefined, rb);
      if (!hit) return; const n = hit.normal; if (n.x * up.x + n.y * up.y + n.z * up.z < minNormalUp) return;
      s.grounded = true; s.mat = pw.matOf(hit.collider); hits.push({ w, i, n, p: { x: wc.x + dn.x * hit.timeOfImpact, y: wc.y + dn.y * hit.timeOfImpact, z: wc.z + dn.z * hit.timeOfImpact } }); w.part.frictionMul = 0;
    });
    for (const t of hits) {
      const s = state[t.i], pr = s.mat ? pairProps(pw.effMat(t.w.part), s.mat) : null, ov = asm.override;
      const mu = ov && ov.friction != null ? ov.friction : pr ? pr.friction : 0.8, crr = ov && ov.rolling != null ? ov.rolling : pr ? pr.rolling : 0.01; s.mu = mu; s.crr = crr;
      const N = m * g * Math.max(minLoad, t.n.y) / hits.length;
      const d = fwd.x * t.n.x + fwd.y * t.n.y + fwd.z * t.n.z, f0 = unit({ x: fwd.x - t.n.x * d, y: fwd.y - t.n.y * d, z: fwd.z - t.n.z * d }), a = unit(cross(t.n, f0));
      const r = { x: t.p.x - cm.x, y: t.p.y - cm.y, z: t.p.z - cm.z }, vp = cross(ang, r); vp.x += lin.x; vp.y += lin.y; vp.z += lin.z;
      const vl = dot(vp, a), vf = dot(vp, f0);
      const jl = clamp(-vl / invM(r, a) * relax, -mu * N * h, mu * N * h), jf = clamp(-vf / invM(r, f0), -crr * N * h, crr * N * h);
      rb.applyImpulseAtPoint({ x: a.x * jl + f0.x * jf, y: a.y * jl + f0.y * jf, z: a.z * jl + f0.z * jf }, t.p, true);
      s.spin += vf / t.w.radius * h;
    }
  }
  return { update, state };
}
