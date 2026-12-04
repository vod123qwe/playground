// BODIES: build a rigid body (or a few bodies joined together) from PARTS. Each part = a shape + a material + a size.
// Mass is never typed in by hand unless you want it: mass = density x volume of the part (+ extraMass for things the shape does not show,
// e.g. the bearings inside a wheel). The engine then derives the total mass, the centre of mass and the inertia from the colliders.
//
// Part fields:
//   id, label          names (free text)
//   shape              { type:"box", half:[hx,hy,hz] } | { type:"ball", r } | { type:"cylinder", halfHeight, r, border? } (axis = local Y)
//                      | { type:"capsule", halfHeight, r } | { type:"hull", points: Float32Array|number[] (x,y,z,...) }
//   offset, rot        where the part sits in the body: [x,y,z] and {x,y,z,w}
//   material           id from materials.js (sets density, friction, restitution, rolling resistance)
//   altMaterial        material used while the body is upside down (e.g. "grip" on a deck: the grip tape faces the ground)
//   mass               explicit kg (wins over everything; use when the shape is not the true volume, e.g. a hull that fills a concave deck)
//   refMass            { kg, material }: "this part weighs kg when made of material"; for another material the mass scales with the density ratio
//   extraMass          kg added on top (bearings in a wheel, hardware in a truck)
//   rolls, rollAxis    the part rolls (a ball, a wheel): rolling resistance is applied; rollAxis = local axis it spins about (omit for a ball)
//   load               kg that press on it for rolling resistance (a wheel carries a quarter of the board); default = the body's mass
// Body fields: id, pos [x,y,z], rot {x,y,z,w} (both RELATIVE to the assembly), parts, linearDamping, angularDamping, ccd, canSleep.
// Assembly: { id, bodies:[body...], joints:[{ type:"revolute", a:bodyId, b:bodyId, anchorA:[..], anchorB:[..], axis:[..] }], totalMass? }
//   totalMass: rescale every part so the whole assembly weighs this much (the "mass slider").
import { MATERIALS, density } from "./materials.js";
import { qRot, qMul, upRow, Q_ID } from "./math.js";

const V = (a) => ({ x: a[0], y: a[1], z: a[2] });
const ZERO = [0, 0, 0];

function descOf(R, s) {
  switch (s.type) {
    case "box": return R.ColliderDesc.cuboid(s.half[0], s.half[1], s.half[2]);
    case "ball": return R.ColliderDesc.ball(s.r);
    case "capsule": return R.ColliderDesc.capsule(s.halfHeight, s.r);
    case "cylinder": return s.border ? R.ColliderDesc.roundCylinder(s.halfHeight - s.border, s.r - s.border, s.border) : R.ColliderDesc.cylinder(s.halfHeight, s.r);
    case "hull": { const d = R.ColliderDesc.convexHull(s.points instanceof Float32Array ? s.points : new Float32Array(s.points)); if (!d) throw new Error("convex hull failed"); return d; }
  }
  throw new Error("unknown shape " + s.type);
}
// analytic volume (m3) for the primitives; a hull is measured by the engine
export function shapeVolume(R, world, s) {
  switch (s.type) {
    case "box": return 8 * s.half[0] * s.half[1] * s.half[2];
    case "ball": return 4 / 3 * Math.PI * s.r ** 3;
    case "cylinder": return 2 * Math.PI * s.r * s.r * s.halfHeight;
    case "capsule": return Math.PI * s.r * s.r * (2 * s.halfHeight + 4 / 3 * s.r);
    case "hull": { const c = world.createCollider(descOf(R, s).setDensity(1)); const v = c.mass(); world.removeCollider(c, false); return v; }
  }
}
export function boundRadius(s) {
  switch (s.type) {
    case "box": return Math.hypot(...s.half);
    case "ball": return s.r;
    case "cylinder": return Math.hypot(s.halfHeight, s.r);
    case "capsule": return s.halfHeight + s.r;
    case "hull": { let m = 0; for (let i = 0; i < s.points.length; i += 3) m = Math.max(m, Math.hypot(s.points[i], s.points[i + 1], s.points[i + 2])); return m; }
  }
}
// the part's mass in kg and how it was decided (for the README table and for reports)
export function partMass(pw, p) {
  let m, how;
  if (p.mass != null) { m = p.mass; how = "explicit"; }
  else if (p.refMass) { m = p.refMass.kg * density(p.material) / density(p.refMass.material); how = `${p.refMass.kg} kg as ${p.refMass.material}, scaled by density`; }
  else { const d = density(p.material); if (!(d > 0)) throw new Error(`material ${p.material} has no density (surface only)`); const v = shapeVolume(pw.R, pw.world, p.shape); m = d * v; how = "density x volume"; }
  return { kg: m + (p.extraMass || 0), how };
}

// the lowest point of a part in the world (m): used to place things on the floor and to measure bounce
export function partLowest(part) {
  const c = part.collider, t = c.translation(), q = c.rotation(), s = part.shape, u = upRow(q);   // u = how local x,y,z lie against world up
  switch (s.type) {
    case "ball": return t.y - s.r;
    case "box": return t.y - (Math.abs(u.x) * s.half[0] + Math.abs(u.y) * s.half[1] + Math.abs(u.z) * s.half[2]);
    case "cylinder": return t.y - (Math.abs(u.y) * s.halfHeight + s.r * Math.sqrt(Math.max(0, 1 - u.y * u.y)));
    case "capsule": return t.y - (Math.abs(u.y) * s.halfHeight + s.r);
    case "hull": { let m = Infinity; const p = s.points; for (let i = 0; i < p.length; i += 3) m = Math.min(m, u.x * p[i] + u.y * p[i + 1] + u.z * p[i + 2]); return t.y + m; }
  }
}

export function buildAssembly(pw, spec) {
  const { R, world } = pw;
  // 1. decide every part's mass (then rescale to totalMass if asked)
  const all = []; for (const b of spec.bodies) for (const p of b.parts) { p._m = partMass(pw, p); all.push(p); }
  const sum = all.reduce((a, p) => a + p._m.kg, 0), scale = spec.totalMass ? spec.totalMass / sum : 1;
  const P = V(spec.pos || ZERO), Rq = spec.rot || Q_ID;
  const asm = { id: spec.id, spec, bodies: [], byId: {}, parts: [], mass: sum * scale, scale, joints: [], override: null, pw };
  // 2. bodies and colliders
  for (const b of spec.bodies) {
    const rel = V(b.pos || ZERO), rq = b.rot || Q_ID, w = qRot(Rq, rel), wq = qMul(Rq, rq);
    const rd = R.RigidBodyDesc.dynamic().setTranslation(P.x + w.x, P.y + w.y, P.z + w.z).setRotation(wq)
      .setLinearDamping(b.linearDamping ?? 0.01).setAngularDamping(b.angularDamping ?? 0.03).setCanSleep(b.canSleep ?? true).setCcdEnabled(b.ccd ?? true);
    const rb = world.createRigidBody(rd);
    const body = { id: b.id, rb, parts: [], asm, rel, rq };
    for (const p of b.parts) {
      const d = descOf(R, p.shape).setMass(p._m.kg * scale);
      if (p.offset) d.setTranslation(p.offset[0], p.offset[1], p.offset[2]);
      if (p.rot) d.setRotation(p.rot);
      const collider = world.createCollider(d, rb);
      const part = { id: p.id, label: p.label || p.id, collider, shape: p.shape, material: p.material, altMaterial: p.altMaterial, rolls: !!p.rolls, rollAxis: p.rollAxis, load: p.load, boundR: boundRadius(p.shape) + (p.offset ? Math.hypot(...p.offset) * 0 : 0), mass: p._m.kg * scale, massHow: p._m.how, body, asm, _f: -1, _e: -1 };
      body.parts.push(part); asm.parts.push(part); pw._registerPart(part);
    }
    asm.bodies.push(body); asm.byId[b.id] = body;
  }
  asm.root = asm.bodies[0];
  // 3. joints
  for (const j of spec.joints || []) {
    if (j.type !== "revolute") throw new Error("only revolute joints for now");
    const data = R.JointData.revolute(V(j.anchorA), V(j.anchorB || ZERO), V(j.axis));
    const joint = world.createImpulseJoint(data, asm.byId[j.a].rb, asm.byId[j.b].rb, true); joint.setContactsEnabled(false); asm.joints.push(joint);
  }
  pw.assemblies.push(asm);

  asm.com = () => { const c = asm.root.rb.worldCom(); return { x: c.x, y: c.y, z: c.z }; };
  asm.inertia = () => { const i = asm.root.rb.principalInertia(); return [i.x, i.y, i.z]; };      // of the root body only (the wheels are their own bodies)
  asm.lowest = () => { let m = Infinity; for (const p of asm.parts) m = Math.min(m, partLowest(p)); return m; };
  asm.setPose = (pos, rot) => {      // move the whole assembly rigidly to pos/rot (stops it)
    const Pp = V(pos), rr = rot || Q_ID;
    for (const b of asm.bodies) { const w = qRot(rr, b.rel), wq = qMul(rr, b.rq); b.rb.setTranslation({ x: Pp.x + w.x, y: Pp.y + w.y, z: Pp.z + w.z }, true); b.rb.setRotation(wq, true); b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    world.propagateModifiedBodyPositionsToColliders();
  };
  asm.setMotion = (lin, ang) => {    // every body moves as one rigid thing: v + w x (r - root)
    const r0 = asm.root.rb.translation();
    for (const b of asm.bodies) { const r = b.rb.translation(), d = { x: r.x - r0.x, y: r.y - r0.y, z: r.z - r0.z };
      b.rb.setLinvel({ x: lin[0] + ang[1] * d.z - ang[2] * d.y, y: lin[1] + ang[2] * d.x - ang[0] * d.z, z: lin[2] + ang[0] * d.y - ang[1] * d.x }, true); b.rb.setAngvel({ x: ang[0], y: ang[1], z: ang[2] }, true); }
  };
  asm.speed = () => { const v = asm.root.rb.linvel(); return Math.hypot(v.x, v.y, v.z); };
  asm.remove = () => { for (const b of asm.bodies) { for (const p of b.parts) pw._unregisterPart(p); world.removeRigidBody(b.rb); } pw.assemblies.splice(pw.assemblies.indexOf(asm), 1); };
  asm.isUpsideDown = () => upRow(asm.root.rb.rotation()).y < -0.3;
  return asm;
}
// one body only
export function buildBody(pw, spec) { return buildAssembly(pw, { id: spec.id, pos: spec.pos, rot: spec.rot, totalMass: spec.totalMass, bodies: [{ ...spec, pos: [0, 0, 0], rot: Q_ID }] }); }
export { MATERIALS };
