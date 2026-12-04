// RAGDOLL: a rigged human (a three.js skinned model with Unreal-style bone names) turned into 14 rigid bodies joined together, and the bones driven by them.
//   createRagdoll(pw, model, { sex, mass, material })  ->  rd { asm, bodies, joints, sync(), setPose(), setMotion(), applyImpulse(), setStiffness(), measure(), dispose() }
// No three.js inside: `model` is any object with traverse(), and bones with .isBone, .name, .parent, .position, .quaternion (scale must be 1).
// The model must be in its rest pose (a fresh clone) when this is called. The first non-bone parent of the root bone is the "physics frame":
// the model's container has to sit where the physics world's origin is (the sketch adds it to the same group as the floor).
//
// WHAT IT BUILDS (details and sources in README.md):
//   14 bodies: pelvis, abdomen, chest, head (with the neck), upper arm x2, forearm+hand x2, thigh x2, shin x2, foot x2.
//   Every body has the identity rotation at the rest pose and its origin at its proximal joint, so a joint angle of 0 is the rest pose and the
//   bone pose is  Q = q_body * Q_rest,  P = t_body + q_body * (P_rest - O_body).
//   Masses: de Leva (1996) segment fractions, scaled to the total mass.
//   Joints: knees, elbows, ankles are REVOLUTE (a hinge, hard limits from the engine). Hips, shoulders, neck and the two spine joints are SPHERICAL
//   (a ball, 3 rotations). Rapier 0.19 has no limits on a ball joint, so the limits are a soft spring-damper in this file (swing about two axes and
//   twist about the bone, a box of angles), scaled by the real inertia like the PD servo in assist.js. Light "muscle tone" damping on every joint.
import { qMul, qConj, qRot, qAxisAngle } from "./math.js";

const D = Math.PI / 180;
// ---- small vector helpers (arrays)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const Q = (a) => ({ x: a[0], y: a[1], z: a[2] }), A3 = (v) => [v.x, v.y, v.z];
const qId = { x: 0, y: 0, z: 0, w: 1 };
// the rotation that takes unit a to unit b
function qBetween(a, b) {
  const d = dot(a, b); if (d > 0.999999) return { ...qId };
  if (d < -0.999999) { const ax = Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]), n = norm(ax); return { x: n[0], y: n[1], z: n[2], w: 0 }; }
  const c = cross(a, b), w = 1 + d, l = Math.hypot(c[0], c[1], c[2], w); return { x: c[0] / l, y: c[1] / l, z: c[2] / l, w: w / l };
}
// quaternion of the frame whose columns are x, y, z (right handed)
function qFromBasis(x, y, z) {
  const m00 = x[0], m01 = y[0], m02 = z[0], m10 = x[1], m11 = y[1], m12 = z[1], m20 = x[2], m21 = y[2], m22 = z[2], tr = m00 + m11 + m22; let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = { w: s / 4, x: (m21 - m12) / s, y: (m02 - m20) / s, z: (m10 - m01) / s }; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = { w: (m21 - m12) / s, x: s / 4, y: (m01 + m10) / s, z: (m02 + m20) / s }; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = { w: (m02 - m20) / s, x: (m01 + m10) / s, y: s / 4, z: (m12 + m21) / s }; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: s / 4 }; }
  return q;
}
const rotVec = (q) => { if (q.w < 0) q = { x: -q.x, y: -q.y, z: -q.z, w: -q.w }; const s = Math.hypot(q.x, q.y, q.z), a = 2 * Math.atan2(s, q.w), k = s > 1e-9 ? a / s : 2; return [q.x * k, q.y * k, q.z * k]; };

// ---- masses: de Leva (1996), "Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters", J Biomech 29(9):1223-1230, as fractions of body mass.
// thigh, shank, foot were re-read on 03.12.2026 (Healthcare 10(11):2054 table, "Zatsiorsky as modified by de Leva": male .1416 .0433 .0137, female .1478 .0481 .0129).
// head, trunk parts, upper arm, forearm, hand are from memory of the same table and were NOT re-checked. Lower, middle, upper trunk = pelvis, abdomen, chest.
// The hand's share goes with the forearm (the hand is not a separate body).
export const MASS_FRACTION = {
  male:   { pelvis: 0.1117, abdomen: 0.1633, chest: 0.1596, head: 0.0694, upperarm: 0.0271, forearm: 0.0162 + 0.0061, thigh: 0.1416, shin: 0.0433, foot: 0.0137 },
  female: { pelvis: 0.1247, abdomen: 0.1457, chest: 0.1545, head: 0.0668, upperarm: 0.0255, forearm: 0.0138 + 0.0056, thigh: 0.1478, shin: 0.0481, foot: 0.0129 },
};
// ---- range of motion, degrees relative to the rest pose, typical adult textbook values (E: round numbers chosen for a believable fall, not a measurement).
// For a ball joint: x = swing about the lateral axis, z = swing about the front-back axis, tw = twist about the bone. Signs are for the LEFT side in the joint frame
// (frame: Y along the bone to the child, X = world X made square to Y, Z = X x Y); the right side is mirrored (z and tw change sign).
//   hip      x - flexion (forward) / + extension; z - abduction / + adduction; tw - outward / + inward
//   shoulder x - flexion / + extension; z - abduction (arm up, from the A-pose of the model) / + adduction; tw both ways
//   spine, neck: x + bends forward, - backward; z side; tw turn
export const ROM = {
  hip:      { x: [-120, 20], z: [-45, 25], tw: [-45, 35] },
  shoulder: { x: [-170, 60], z: [-135, 55], tw: [-75, 75] },
  neck:     { x: [-60, 50], z: [-35, 35], tw: [-60, 60] },
  lumbar:   { x: [-20, 30], z: [-20, 20], tw: [-20, 20] },
  thoracic: { x: [-20, 30], z: [-20, 20], tw: [-25, 25] },
  knee: [0, 140], elbow: [0, 145], ankle: [-20, 45],       // absolute hinge angles (knee, elbow: flexion from straight; ankle: - toes up, + toes down)
};
export const BODY_NAMES = ["pelvis", "abdomen", "chest", "head", "upperarm_l", "upperarm_r", "forearm_l", "forearm_r", "thigh_l", "thigh_r", "shin_l", "shin_r", "foot_l", "foot_r"];
const KIND = (n) => n.replace(/_[lr]$/, "");

// which bones a body carries (every other bone follows the nearest ancestor that is listed)
const BONE_BODY = { pelvis: "pelvis", spine_01: "abdomen", spine_03: "chest", neck_01: "head",
  upperarm_l: "upperarm_l", upperarm_r: "upperarm_r", lowerarm_l: "forearm_l", lowerarm_r: "forearm_r", thigh_l: "thigh_l", thigh_r: "thigh_r", calf_l: "shin_l", calf_r: "shin_r", foot_l: "foot_l", foot_r: "foot_r" };

export function createRagdoll(pw, model, opts = {}) {
  const { R, world } = pw, sex = opts.sex || "male", material = opts.material || "human", mass = opts.mass ?? (sex === "male" ? 75 : 60);
  // ---------------------------------------------------------------- 1. the skeleton at rest
  const boneList = [], bones = {}; model.traverse((o) => { if (o.isBone) { boneList.push(o); bones[o.name] = o; } });
  for (const n of ["pelvis", "spine_01", "spine_03", "neck_01", "head", "upperarm_l", "lowerarm_l", "hand_l", "thigh_l", "calf_l", "foot_l", "ball_l", "upperarm_r", "lowerarm_r", "hand_r", "thigh_r", "calf_r", "foot_r", "ball_r"])
    if (!bones[n]) throw new Error("ragdoll: the model has no bone " + n);
  const isBone = (o) => !!(o && o.isBone), rest = new Map();
  const restOf = (b) => { let r = rest.get(b); if (r) return r;
    const s = b.scale; if (Math.abs(s.x - 1) > 0.02 || Math.abs(s.y - 1) > 0.02 || Math.abs(s.z - 1) > 0.02) throw new Error("ragdoll: bone " + b.name + " is scaled; scale must be 1");
    const lq = { x: b.quaternion.x, y: b.quaternion.y, z: b.quaternion.z, w: b.quaternion.w }, lp = [b.position.x, b.position.y, b.position.z];
    if (isBone(b.parent)) { const p = restOf(b.parent); r = { P: add(p.P, A3(qRot(p.Q, Q(lp)))), Q: qMul(p.Q, lq) }; } else r = { P: lp, Q: lq };
    rest.set(b, r); return r; };
  for (const b of boneList) restOf(b);
  const P = {}; for (const n of Object.keys(bones)) P[n] = restOf(bones[n]).P;
  const S = P.head[1] / 1.625;                      // size relative to the reference man (head bone at 1.625 m)

  // ---------------------------------------------------------------- 2. the bodies: shapes from bone lengths, masses from de Leva
  const capsule = (A, B, r, O) => { const d = sub(B, A), L = vlen(d); return { shape: { type: "capsule", halfHeight: Math.max(0.01, L / 2 - r), r }, offset: sub(mul(add(A, B), 0.5), O), rot: qBetween([0, 1, 0], norm(d)), vol: Math.PI * r * r * (L - 2 * r + 4 / 3 * r) }; };
  const box = (c, half, O) => ({ shape: { type: "box", half }, offset: sub(c, O), vol: 8 * half[0] * half[1] * half[2] });
  const spec = {};      // name -> { O, parts:[{id, shape, offset, rot, vol}], frac }
  const F = MASS_FRACTION[sex];
  { const O = P.pelvis; spec.pelvis = { O, frac: F.pelvis, parts: [{ id: "pelvis", shape: { type: "capsule", halfHeight: 0.075 * S, r: 0.095 * S }, offset: [0, 0.035 * S, -0.01 * S], rot: qAxisAngle(0, 0, 1, Math.PI / 2), vol: 1 }] }; }
  { const O = P.spine_01, y1 = P.spine_01[1], y3 = P.spine_03[1], c = [0, (y1 + y3) / 2, (P.spine_01[2] + P.spine_03[2]) / 2]; spec.abdomen = { O, frac: F.abdomen, parts: [{ id: "abdomen", ...box(c, [0.14 * S, Math.max(0.05, (y3 - y1) / 2), 0.095 * S], O) }] }; }
  { const O = P.spine_03, y3 = P.spine_03[1], yn = P.neck_01[1], c = [0, (y3 + yn) / 2, P.spine_03[2] * 0.5 + P.neck_01[2] * 0.5 + 0.005]; spec.chest = { O, frac: F.chest, parts: [{ id: "chest", ...box(c, [0.165 * S, (yn - y3) / 2, 0.105 * S], O) }] }; }
  { const O = P.neck_01, r = 0.095 * S, hc = [0, P.head[1] + 0.065 * S, P.head[2] + 0.005], neck = capsule(P.neck_01, P.head, 0.05 * S, O), ball = { shape: { type: "ball", r }, offset: sub(hc, O), vol: 4 / 3 * Math.PI * r ** 3 };
    spec.head = { O, frac: F.head, parts: [{ id: "neck", ...neck }, { id: "head", ...ball }] }; }
  for (const s of ["l", "r"]) {
    { const O = P["upperarm_" + s]; spec["upperarm_" + s] = { O, frac: F.upperarm, parts: [{ id: "upperarm_" + s, ...capsule(O, P["lowerarm_" + s], 0.045 * S, O) }] }; }
    { const O = P["lowerarm_" + s], d = norm(sub(P["hand_" + s], O)), tip = add(P["hand_" + s], mul(d, 0.085 * S)); spec["forearm_" + s] = { O, frac: F.forearm, parts: [{ id: "forearm_" + s, ...capsule(O, tip, 0.038 * S, O) }] }; }
    { const O = P["thigh_" + s]; spec["thigh_" + s] = { O, frac: F.thigh, parts: [{ id: "thigh_" + s, ...capsule(O, P["calf_" + s], 0.075 * S, O) }] }; }
    { const O = P["calf_" + s]; spec["shin_" + s] = { O, frac: F.shin, parts: [{ id: "shin_" + s, ...capsule(O, P["foot_" + s], 0.05 * S, O) }] }; }
    { const O = P["foot_" + s], b = P["ball_" + s], heel = O[2] - 0.075 * S, toe = b[2] + 0.07 * S, sole = Math.max(0, b[1] - 0.01), top = O[1] + 0.03 * S, c = [O[0], (sole + top) / 2, (heel + toe) / 2];
      spec["foot_" + s] = { O, frac: F.foot, parts: [{ id: "foot_" + s, ...box(c, [0.05 * S, (top - sole) / 2, (toe - heel) / 2], O) }] }; }
  }
  // explicit part masses: the body's share, split by volume between its parts
  const totalFrac = BODY_NAMES.reduce((a, n) => a + spec[n].frac, 0);
  // the gimbal bodies of the universal joints (see below) weigh a share of the child they carry; that mass is taken out of the segments so that the whole figure weighs `mass`
  const universal = opts.universal ?? true, gimbalMass = opts.gimbalMass ?? 0.3, gimbalInertia = opts.gimbalInertia ?? 2;
  const gimbalKids = ["abdomen", "chest", "head", "upperarm_l", "upperarm_r", "thigh_l", "thigh_r"], gSum = universal ? gimbalMass * gimbalKids.reduce((a, n) => a + spec[n].frac, 0) / totalFrac : 0, bodyMass = mass / (1 + gSum);
  const bodySpecs = BODY_NAMES.map((n) => { const sp = spec[n], vs = sp.parts.reduce((a, p) => a + p.vol, 0);
    return { id: n, pos: sp.O, angularDamping: opts.angularDamping ?? 0.2, linearDamping: 0.02, ccd: opts.ccd ?? true, canSleep: true,
      parts: sp.parts.map((p) => ({ id: p.id, label: n, shape: p.shape, offset: p.offset, rot: p.rot, material, mass: bodyMass * (sp.frac / totalFrac) * (p.vol / vs) })) }; });
  const asm = pw.addAssembly({ id: "ragdoll", pos: [0, 0, 0], bodies: bodySpecs, totalMass: bodyMass });
  asm.bodyMass = bodyMass; asm.mass = mass;          // asm.mass = the whole figure including the gimbals (what the person weighs); asm.bodyMass = the 14 bodies
  const body = (n) => asm.byId[n];
  world.propagateModifiedBodyPositionsToColliders();

  // ---------------------------------------------------------------- 3. joints
  const hinge = (name, parent, child, A, axis, lo, hi) => {     // lo/hi: hinge angle relative to the rest pose, in radians
    const pb = body(parent), cb = body(child), data = R.JointData.revolute(Q(sub(A, spec[parent].O)), Q(sub(A, spec[child].O)), Q(axis));
    const joint = world.createImpulseJoint(data, pb.rb, cb.rb, true); joint.setContactsEnabled(false); joint.setLimits(lo, hi);
    return { name, kind: "hinge", parent, child, joint, axis, lo, hi, A };
  };
  const ball = (name, parent, child, A, distal, side, rom, hint) => {
    const Y = norm(sub(distal, A));
    if (universal) return gimbalJoint(name, parent, child, A, Y, side, rom, hint);
    // a "generic" joint with the three positions and the twist about the bone locked: swing is free (two rotations), the twist is held by the solver itself
    const pb = body(parent), cb = body(child), data = R.JointData.generic(Q(sub(A, spec[parent].O)), Q(sub(A, spec[child].O)), Q(Y), R.JointAxesMask.LinX | R.JointAxesMask.LinY | R.JointAxesMask.LinZ | R.JointAxesMask.AngX);
    const joint = world.createImpulseJoint(data, pb.rb, cb.rb, true); joint.setContactsEnabled(false);
    const h = hint || [1, 0, 0], X = norm(sub(h, mul(Y, dot(h, Y)))), Z = cross(X, Y), Fq = qFromBasis(X, Y, Z), mir = side === "r" ? -1 : 1;
    const lim = (r, sgn) => (sgn < 0 ? [-r[1] * D, -r[0] * D] : [r[0] * D, r[1] * D]);
    return { name, kind: "ball", parent, child, joint, A, F: Fq, Fc: qConj(Fq), lim: { x: lim(rom.x, 1), z: lim(rom.z, mir), tw: [0, 0] } };
  };
  // The default ball joint ("universal"): two hinges in a row through a small body without a shape (the "gimbal"): first about the lateral axis (flexion), then about
  // the front-back axis of the gimbal (side bend). Both are real Rapier hinges, so the engine itself enforces their limits against contacts, the twist about the bone is
  // not possible, and the limits are a box in (flexion, side) angles. The gimbal weighs 30% of the child and has twice its biggest inertia: found by test (the lighter, the more the joints stretch and the
  // slower the figure settles); its mass is taken out of the segments, so the total is right.
  const gimbalJoint = (name, parent, child, A, Y, side, rom, hint) => {
    const pb = body(parent), cb = body(child), h = hint || [1, 0, 0], X = norm(sub(h, mul(Y, dot(h, Y)))), Z = cross(X, Y), Fq = qFromBasis(X, Y, Z), mir = side === "r" ? -1 : 1;
    const lim = (r, sgn) => (sgn < 0 ? [-r[1] * D, -r[0] * D] : [r[0] * D, r[1] * D]), lx = lim(rom.x, 1), lz = lim(rom.z, mir);
    const I = cb.rb.principalInertia(), Ig = gimbalInertia * Math.max(I.x, I.y, I.z), mg = gimbalMass * cb.rb.mass();
    const g = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(A[0], A[1], A[2]).setAdditionalMassProperties(mg, { x: 0, y: 0, z: 0 }, { x: Ig, y: Ig, z: Ig }, qId).setAngularDamping(0.2).setLinearDamping(0.02).setCcdEnabled(false));
    const j1 = world.createImpulseJoint(R.JointData.revolute(Q(sub(A, spec[parent].O)), Q([0, 0, 0]), Q(X)), pb.rb, g, true); j1.setLimits(lx[0], lx[1]);
    const j2 = world.createImpulseJoint(R.JointData.revolute(Q([0, 0, 0]), Q(sub(A, spec[child].O)), Q(Z)), g, cb.rb, true); j2.setLimits(lz[0], lz[1]);
    return { name, kind: "ball", parent, child, joint: j1, all: [j1, j2], gimbal: g, A, F: Fq, Fc: qConj(Fq), lim: { x: lx, z: lz, tw: [0, 0] } };
  };
  const joints = [];
  joints.push(ball("lumbar", "pelvis", "abdomen", P.spine_01, P.spine_03, "c", ROM.lumbar));
  joints.push(ball("thoracic", "abdomen", "chest", P.spine_03, P.neck_01, "c", ROM.thoracic));
  joints.push(ball("neck", "chest", "head", P.neck_01, P.head, "c", ROM.neck));
  for (const s of ["l", "r"]) {
    joints.push(ball("shoulder_" + s, "chest", "upperarm_" + s, P["upperarm_" + s], P["lowerarm_" + s], s, ROM.shoulder));
    joints.push(ball("hip_" + s, "pelvis", "thigh_" + s, P["thigh_" + s], P["calf_" + s], s, ROM.hip));
    // elbow: the hinge axis is square to the bent arm; positive = more bent. rest bend theta0 is the angle the model already has.
    { const u = norm(sub(P["lowerarm_" + s], P["upperarm_" + s])), f = norm(sub(P["hand_" + s], P["lowerarm_" + s])), c = cross(u, f); let ax = vlen(c) > 0.05 ? norm(c) : [1, 0, 0];
      const th0 = Math.atan2(dot(cross(u, f), ax), dot(u, f));
      joints.push(hinge("elbow_" + s, "upperarm_" + s, "forearm_" + s, P["lowerarm_" + s], ax, -th0 - 3 * D, ROM.elbow[1] * D - th0)); }
    // knee: hinge about X, positive = the shin goes backward (bends). the model has a few degrees of bend at rest.
    { const u = norm(sub(P["calf_" + s], P["thigh_" + s])), f = norm(sub(P["foot_" + s], P["calf_" + s])), th0 = Math.atan2(dot(cross(u, f), [1, 0, 0]), dot(u, f));
      joints.push(hinge("knee_" + s, "thigh_" + s, "shin_" + s, P["calf_" + s], [1, 0, 0], -th0 - 2 * D, ROM.knee[1] * D - th0)); }
    // ankle: hinge about X, positive = toes down; the rest pose is the neutral foot
    joints.push(hinge("ankle_" + s, "shin_" + s, "foot_" + s, P["foot_" + s], [1, 0, 0], ROM.ankle[0] * D, ROM.ankle[1] * D));
  }
  // for the hinge: absolute angle for reports = relative + rest offset
  for (const j of joints) if (j.kind === "hinge") { j.rest = j.name.startsWith("ankle") ? 0 : (j.name.startsWith("knee") ? -(j.lo + 2 * D) : -(j.lo + 3 * D)); }
  joints.forEach((j) => asm.joints.push(...(j.all || [j.joint])));
  const gimbals = joints.filter((j) => j.gimbal);

  // ---------------------------------------------------------------- 4. self collision: off between joined bodies and between bodies that overlap at rest
  const idx = (n) => BODY_NAMES.indexOf(n), off = new Set(), key = (a, b) => (a < b ? a + "," + b : b + "," + a);
  for (const j of joints) off.add(key(idx(j.parent), idx(j.child)));
  off.add(key(idx("pelvis"), idx("chest"))); for (const s of ["l", "r"]) { off.add(key(idx("abdomen"), idx("thigh_" + s))); off.add(key(idx("head"), idx("upperarm_" + s))); }
  for (let i = 0; i < BODY_NAMES.length; i++) for (let k = i + 1; k < BODY_NAMES.length; k++) {
    if (off.has(key(i, k))) continue; let hit = false;
    for (const pa of asm.bodies[i].parts) for (const pbp of asm.bodies[k].parts) { const c = pa.collider.contactCollider(pbp.collider, 0); if (c && c.distance < 0.005) hit = true; }
    if (hit) off.add(key(i, k));
  }
  BODY_NAMES.forEach((n, i) => { let filter = 0xffff; for (let k = 0; k < BODY_NAMES.length; k++) if (k !== i && off.has(key(i, k))) filter &= ~(1 << k); filter &= ~(1 << i);   // own parts never meet anyway
    for (const p of asm.bodies[i].parts) p.collider.setCollisionGroups(((1 << i) << 16) | filter | 0); });

  // ---------------------------------------------------------------- 5. the bones follow the bodies
  const bodyOfBone = new Map(), bIndex = new Map(); BODY_NAMES.forEach((n, i) => bIndex.set(n, i));
  for (const b of boneList) { let name = BONE_BODY[b.name]; if (!name) { const pn = isBone(b.parent) ? bodyOfBone.get(b.parent) : null; name = pn || "pelvis"; } bodyOfBone.set(b, name); }
  const cur = new Map();
  function sync() {
    for (const b of boneList) {
      const bn = bodyOfBone.get(b), rb = body(bn).rb, t = rb.translation(), q = rb.rotation(), r = rest.get(b), O = spec[bn].O;
      const wp = add(A3(t), A3(qRot(q, Q(sub(r.P, O))))), wq = qMul(q, r.Q);
      cur.set(b, { P: wp, Q: wq });
      if (isBone(b.parent)) { const p = cur.get(b.parent), ci = qConj(p.Q), lp = qRot(ci, Q(sub(wp, p.P))), lq = qMul(ci, wq); b.position.set(lp.x, lp.y, lp.z); b.quaternion.set(lq.x, lq.y, lq.z, lq.w); }
      else { b.position.set(wp[0], wp[1], wp[2]); b.quaternion.set(wq.x, wq.y, wq.z, wq.w); }
    }
    if (model.updateMatrixWorld) model.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------- 6. per step: soft limits, muscle tone, optional stiffness
  const cfg = { tone: opts.tone ?? 4, limitBeta: opts.limitBeta ?? 0.35, limitRate: opts.limitRate ?? 4, stiffWn: opts.stiffWn ?? 16, stiffCap: opts.stiffCap ?? 8, stiffness: 0 };   // tone 1/s; cap N*m per kg of body mass
  const inertiaAbout = (rb, axis) => { const q = rb.rotation(), f = rb.principalInertiaLocalFrame ? rb.principalInertiaLocalFrame() : qId, I = rb.principalInertia(), a = qRot(qConj(qMul(q, f)), Q(axis));
    return Math.max(1e-4, I.x * a.x * a.x + I.y * a.y * a.y + I.z * a.z * a.z); };
  const torqueOn = (pb, cb, axis, alpha, h) => {     // an angular acceleration `alpha` about world `axis` on the child, the opposite on the parent, as torque (alpha x effective inertia)
    const Ip = inertiaAbout(pb.rb, axis), Ic = inertiaAbout(cb.rb, axis), Ie = Ip * Ic / (Ip + Ic), T = Ie * alpha * h;
    cb.rb.applyTorqueImpulse({ x: axis[0] * T, y: axis[1] * T, z: axis[2] * T }, true); pb.rb.applyTorqueImpulse({ x: -axis[0] * T, y: -axis[1] * T, z: -axis[2] * T }, true);
  };
  const state = (j) => {            // the joint's relative rotation in its frame, and the axes in world coordinates
    const pb = body(j.parent), cb = body(j.child), qP = pb.rb.rotation(), qC = cb.rb.rotation(), rel = qMul(qConj(qP), qC);
    const wP = pb.rb.angvel(), wC = cb.rb.angvel(), wr = [wC.x - wP.x, wC.y - wP.y, wC.z - wP.z];
    return { pb, cb, qP, qC, rel, wr };
  };
  function update(h) {
    const wn = cfg.limitBeta, st = cfg.stiffness;
    for (const j of joints) {
      const s = state(j);
      if (j.kind === "hinge") {
        const ax = j.axis, wa = dot(s.wr, A3(qRot(s.qP, Q(ax))));
        torqueOn(s.pb, s.cb, A3(qRot(s.qP, Q(ax))), -cfg.tone * wa, h);
        if (st > 0) { const ang = dot(rotVec(s.rel), ax), al = st * (-(cfg.stiffWn ** 2) * ang - 2 * cfg.stiffWn * wa), cap = cfg.stiffCap * st * asm.mass; const I = Math.min(inertiaAbout(s.pb.rb, ax), inertiaAbout(s.cb.rb, ax)); torqueOn(s.pb, s.cb, A3(qRot(s.qP, Q(ax))), Math.max(-cap / I, Math.min(cap / I, al)), h); }
        continue;
      }
      if (j.gimbal) { const wm = vlen(s.wr); if (wm > 1e-6) torqueOn(s.pb, s.cb, mul(s.wr, 1 / wm), -cfg.tone * wm, h); if (st > 0) pdBall(j, s, h); continue; }
      // ball joint (the soft-limit variant, opts.universal = false): rotation in the joint frame
      let r = qMul(qMul(j.Fc, s.rel), j.F); if (r.w < 0) r = { x: -r.x, y: -r.y, z: -r.z, w: -r.w };
      const tw = 2 * Math.atan2(r.y, r.w), qt = { x: 0, y: r.y, z: 0, w: r.w }, tl = Math.hypot(qt.y, qt.w) || 1; qt.y /= tl; qt.w /= tl;
      const sw = qMul(r, qConj(qt)), sl = Math.hypot(sw.x, sw.z), sang = 2 * Math.atan2(sl, Math.abs(sw.w)) * (sw.w < 0 ? -1 : 1), sx = sl > 1e-9 ? sw.x / sl * sang : 0, sz = sl > 1e-9 ? sw.z / sl * sang : 0;
      const base = qMul(s.qP, j.F), axX = A3(qRot(base, Q([1, 0, 0]))), axY = A3(qRot(base, Q([0, 1, 0]))), axZ = A3(qRot(base, Q([0, 0, 1])));
      const lim = (ang, [lo, hi], ax) => {
        const wa = dot(s.wr, ax); let ex = 0; if (ang > hi) ex = ang - hi; else if (ang < lo) ex = ang - lo;
        let al = -cfg.tone * wa;                                    // muscle tone: damping of the relative spin
        // the limit is a one-sided velocity constraint: past the limit, the relative spin is changed so that the angle comes back by a share (beta)
        // of the overshoot per step, never pushing the other way. Stable for any inertia, unlike a spring.
        if (ex !== 0) { const wt = Math.max(-cfg.limitRate, Math.min(cfg.limitRate, -wn * ex / h)), wnew = wa + al * h; if (ex > 0 ? wnew > wt : wnew < wt) al += (wt - wnew) / h; }
        if (al !== 0) torqueOn(s.pb, s.cb, ax, al, h);
      };
      lim(sx, j.lim.x, axX); lim(sz, j.lim.z, axZ);     // the twist is locked by the joint itself, nothing to do here
      if (st > 0) pdBall(j, s, h);
    }
  }
  function pdBall(j, s, h) {       // stiffness: a PD toward the rest pose of the joint, with a torque cap
    const st = cfg.stiffness, r0 = qMul(qMul(j.Fc, s.rel), j.F), base = qMul(s.qP, j.F), ev = rotVec(r0), ew = A3(qRot(base, Q(ev)));
    const al = [0, 1, 2].map((k) => st * (-(cfg.stiffWn ** 2) * ew[k] - 2 * cfg.stiffWn * s.wr[k])), am = vlen(al);
    if (am > 1e-6) { const ax = mul(al, 1 / am), I = Math.min(inertiaAbout(s.pb.rb, ax), inertiaAbout(s.cb.rb, ax)), cap = cfg.stiffCap * st * asm.mass / I; torqueOn(s.pb, s.cb, ax, Math.min(am, cap), h); }
  }
  function decomp(j) {            // swing x, swing z, twist of a ball joint (radians), for reports
    const s = state(j); let r = qMul(qMul(j.Fc, s.rel), j.F); if (r.w < 0) r = { x: -r.x, y: -r.y, z: -r.z, w: -r.w };
    const tw = 2 * Math.atan2(r.y, r.w), qt = { x: 0, y: r.y, z: 0, w: r.w }, tl = Math.hypot(qt.y, qt.w) || 1; qt.y /= tl; qt.w /= tl;
    const sw = qMul(r, qConj(qt)), sl = Math.hypot(sw.x, sw.z), sang = 2 * Math.atan2(sl, Math.abs(sw.w)) * (sw.w < 0 ? -1 : 1);
    return { x: sl > 1e-9 ? sw.x / sl * sang : 0, z: sl > 1e-9 ? sw.z / sl * sang : 0, tw };
  }
  const hook = pw.onPre((h) => update(h));
  // the gimbals are not part of the assembly: they follow their parent body whenever the assembly is placed or thrown
  const followGimbals = (motion) => { for (const j of gimbals) { const pb = body(j.parent).rb, t = pb.translation(), q = pb.rotation(), o = qRot(q, Q(sub(j.A, spec[j.parent].O))), lv = pb.linvel(), av = pb.angvel();
    j.gimbal.setTranslation({ x: t.x + o.x, y: t.y + o.y, z: t.z + o.z }, true); j.gimbal.setRotation(q, true);
    j.gimbal.setLinvel(motion ? { x: lv.x + av.y * o.z - av.z * o.y, y: lv.y + av.z * o.x - av.x * o.z, z: lv.z + av.x * o.y - av.y * o.x } : { x: 0, y: 0, z: 0 }, true); j.gimbal.setAngvel(motion ? av : { x: 0, y: 0, z: 0 }, true); } };
  const _setPose = asm.setPose, _setMotion = asm.setMotion, _remove = asm.remove;
  asm.setPose = (pos, rot) => { _setPose(pos, rot); followGimbals(false); };
  asm.setMotion = (lin, ang) => { _setMotion(lin, ang); followGimbals(true); };
  asm.remove = () => { for (const j of gimbals) world.removeRigidBody(j.gimbal); _remove(); };

  // ---------------------------------------------------------------- 7. the API
  const rd = { asm, pw, bodies: asm.byId, joints, spec, sex, mass: asm.mass, size: S, cfg, boneList, update, sync,
    // put the rest pose (standing) in the world: `pelvis` = where the pelvis origin goes, `rot` = how the whole body is turned about it. Stops everything.
    setPose(pelvis, rot) { const q = rot || qId, c0 = spec.pelvis.O, w = qRot(q, Q(c0)); asm.setPose([pelvis[0] - w.x, pelvis[1] - w.y, pelvis[2] - w.z], q); sync(); },
    setMotion(lin, ang) { asm.setMotion(lin, ang); },
    applyImpulse(name, imp, point) { const rb = body(name).rb; if (point) rb.applyImpulseAtPoint({ x: imp[0], y: imp[1], z: imp[2] }, { x: point[0], y: point[1], z: point[2] }, true); else rb.applyImpulse({ x: imp[0], y: imp[1], z: imp[2] }, true); },
    // a shove like a hand on the chest: the impulse is shared through the whole body as one stiff thing (every body gets the same velocity change plus the turning
    // the lever (point - centre of mass) gives), instead of launching one segment. Use applyImpulse for a hit on one segment.
    shove(imp, point) {
      const c = rd.com(), M = c.mass, all = [...asm.bodies.map((b) => b.rb), ...gimbals.map((j) => j.gimbal)], rp = [point[0] - c.x, point[1] - c.y, point[2] - c.z], L = cross(rp, imp), Lm = vlen(L), dv = mul(imp, 1 / M);
      let dw = [0, 0, 0]; if (Lm > 1e-9) { const ax = mul(L, 1 / Lm); let I = 0;
        for (const rb of all) { const t = rb.worldCom(), r = [t.x - c.x, t.y - c.y, t.z - c.z], rr = sub(r, mul(ax, dot(r, ax))); I += inertiaAbout(rb, ax) + rb.mass() * dot(rr, rr); }
        dw = mul(ax, Lm / I); }
      for (const rb of all) { const t = rb.worldCom(), r = [t.x - c.x, t.y - c.y, t.z - c.z], v = rb.linvel(), w = rb.angvel(), wr = cross(dw, r);
        rb.setLinvel({ x: v.x + dv[0] + wr[0], y: v.y + dv[1] + wr[1], z: v.z + dv[2] + wr[2] }, true); rb.setAngvel({ x: w.x + dw[0], y: w.y + dw[1], z: w.z + dw[2] }, true); }
    },
    setStiffness(s) { cfg.stiffness = Math.max(0, Math.min(1, s)); },
    // numbers for the tests and the readouts
    motion() { let v = 0, w = 0; for (const b of asm.bodies) { const lv = b.rb.linvel(), av = b.rb.angvel(); v = Math.max(v, Math.hypot(lv.x, lv.y, lv.z)); w = Math.max(w, Math.hypot(av.x, av.y, av.z)); } return { v, w }; },
    com() { let m = 0, x = 0, y = 0, z = 0; for (const b of [...asm.bodies, ...gimbals.map((j) => ({ rb: j.gimbal }))]) { const c = b.rb.worldCom(), k = b.rb.mass(); m += k; x += c.x * k; y += c.y * k; z += c.z * k; } return { x: x / m, y: y / m, z: z / m, mass: m }; },
    measure() {       // joint stretch (m) and every limit's state
      let sep = 0; const angles = {};
      for (const j of joints) { const pb = body(j.parent), cb = body(j.child), a = pb.rb.translation(), b = cb.rb.translation(), qa = pb.rb.rotation(), qb = cb.rb.rotation();
        const pa = add(A3(a), A3(qRot(qa, Q(sub(j.A, spec[j.parent].O))))), pc = add(A3(b), A3(qRot(qb, Q(sub(j.A, spec[j.child].O))))); sep = Math.max(sep, vlen(sub(pa, pc)));
        if (j.kind === "hinge") { const rel = qMul(qConj(qa), qb), ang = dot(rotVec(rel), j.axis); angles[j.name] = { deg: ang / D, lo: j.lo / D, hi: j.hi / D, abs: (ang + j.rest) / D }; }
        else { const q = decomp(j); angles[j.name] = { x: q.x / D, z: q.z / D, tw: q.tw / D, lim: { x: j.lim.x.map((v) => v / D), z: j.lim.z.map((v) => v / D), tw: j.lim.tw.map((v) => v / D) } }; } }
      return { separation: sep, angles };
    },
    dispose() { const i = pw.hooks.pre.indexOf(hook); if (i >= 0) pw.hooks.pre.splice(i, 1); asm.remove(); },
  };
  rd.sync();
  return rd;
}
