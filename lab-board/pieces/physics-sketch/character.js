// The character for the sketch: a rigged human (shared/physics/assets, MakeHuman output with CC0 parts only, see the README there) as a ragdoll
// (shared/physics/ragdoll.js) plus its picture. A fresh clone of the model for every use, so every ragdoll starts from the rest pose.
// The picture (Jarek, 03.12): a CRASH-TEST DUMMY. Its body is the CC0 "Prototyping Mannequin" by burning_barb (shared/physics/assets/
// mannequin.gltf, see LICENSE.md there): a segmented figure with no rig. At load its pieces are split into islands; each island is fitted
// to one ragdoll segment (limb lengths, shoulder and hip width of the skeleton) and rides that segment's rigid body, so it never bends
// or stretches. Matt yellow vinyl, dark steel joint rings, black-and-yellow quadrant targets on the head, the chest and the hips.
// The skinned model only gives the skeleton. Fallback (?look=shapes, or the mannequin fails to load): the collider shapes themselves.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import { createRagdoll } from "../../shared/physics/ragdoll.js";

export const MODELS = { man: { file: "gardener.glb", sex: "male", mass: 75, label: "Man" }, woman: { file: "lady.glb", sex: "female", mass: 60, label: "Woman" } };
const loaded = {};
let MQ = null;               // the mannequin, split into islands (null = not loaded, the shapes look is used)
const LOOK = new URLSearchParams(location.search).get("look");
export async function loadCharacters(base) {
  const loader = new GLTFLoader();
  await Promise.all([
    ...Object.entries(MODELS).map(async ([k, m]) => { loaded[k] = await loader.loadAsync(base + m.file); }),
    LOOK === "shapes" ? null : loader.loadAsync(base + "mannequin.gltf").then((g) => { MQ = splitMannequin(g.scene); }).catch((e) => { console.warn("mannequin: not loaded, using the shapes", e); }),
  ]);
}

// ---- the mannequin: islands -> segments
// The source stands in a T-pose, 1.71 m, facing +z, its left on +x (like our skeleton). Landmarks measured on its joint rings (+x side):
const MQL = { shoulder: [0.178, 1.338, 0.036], elbow: [0.340, 1.341, 0.037], wrist: [0.585, 1.344, 0.068],
  hip: [0.084, 0.841, 0.034], knee: [0.128, 0.455, 0.019], ankle: [0.158, 0.077, 0.013], head: [0, 1.592, 0.052],
  yHip: 0.841, yWaist: 1.113, yShoulder: 1.338, z: { chest: 0.054, abdomen: 0.063, pelvis: 0.041 } };
function segOf(c) {          // which segment an island belongs to, by its centre (the thresholds sit between the pieces)
  const ax = Math.abs(c[0]), y = c[1];
  if (ax > 0.57) return "hand";
  if (y > 1.2 && ax > 0.30) return "forearm";
  if (y > 1.2 && ax > 0.15) return "upperarm";
  if (y > 1.37) return "head";
  if (y > 1.14) return "chest";
  if (y > 1.05) return "abdomen";
  if (y > 0.78 && ax < 0.05) return "pelvis";
  if (y > 0.5) return "thigh";
  if (y > 0.1) return "shin";
  return "foot";
}
function splitMannequin(root) {
  const out = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
    const kind = /joint/i.test(o.name + (o.material?.name || "")) ? "joint" : "body";
    const P = geo.attributes.position.array, N = geo.attributes.normal.array, I = geo.index.array, n = P.length / 3;
    const weld = new Int32Array(n), key = new Map();       // vertices on the same spot belong together (uv seams split them)
    for (let i = 0; i < n; i++) { const k = Math.round(P[3 * i] * 1e4) + "," + Math.round(P[3 * i + 1] * 1e4) + "," + Math.round(P[3 * i + 2] * 1e4); let w = key.get(k); if (w === undefined) key.set(k, (w = i)); weld[i] = w; }
    const par = Int32Array.from({ length: n }, (_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let t = 0; t < I.length; t += 3) { const a = find(weld[I[t]]); par[find(weld[I[t + 1]])] = a; par[find(weld[I[t + 2]])] = a; }
    const groups = new Map();
    for (let t = 0; t < I.length; t += 3) { const r = find(weld[I[t]]); let g = groups.get(r); if (!g) groups.set(r, (g = [])); g.push(I[t], I[t + 1], I[t + 2]); }
    for (const tris of groups.values()) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const v of tris) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[3 * v + k]); hi[k] = Math.max(hi[k], P[3 * v + k]); }
      const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
      out.push({ kind, seg: segOf(c), side: Math.abs(c[0]) < 0.02 ? 0 : Math.sign(c[0]), tris, P, N });
    }
  });
  return out;
}
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const lerpPW = (x, xs, ys) => { const i = x < xs[1] ? 0 : 1; return ys[i] + (x - xs[i]) * (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]); };   // piecewise, extrapolates
// the fitted pieces for one skeleton: { bodyName: { body: BufferGeometry, joint: BufferGeometry } }, in each body's own frame
function fitMannequin(rd) {
  const sp = rd.spec, S = rd.size || 1, sideL = Math.sign(sp.upperarm_l.O[0]) || 1;
  const nm = (seg, s) => seg + "_" + (s === sideL ? "l" : "r");
  const centre = (body, i = 0) => V(sp[body].O).add(V(sp[body].parts[i].offset));
  const capTip = (body) => { const p = sp[body].parts[0], q = new THREE.Quaternion(p.rot.x, p.rot.y, p.rot.z, p.rot.w), ax = new THREE.Vector3(0, 1, 0).applyQuaternion(q); return centre(body).addScaledVector(ax, p.shape.halfHeight + p.shape.r); };
  const mir = (a, s) => V([a[0] * s, a[1], a[2]]);
  // a limb: the source axis a->b goes onto ours A->B; the length stretches to fit, the thickness scales with the figure
  const limb = (a, b, A, B) => { const u = b.clone().sub(a), U = B.clone().sub(A), k = U.length() / u.length(); u.normalize(); const q = new THREE.Quaternion().setFromUnitVectors(u, U.clone().normalize());
    return { p: (v) => { const d = v.clone().sub(a), ax = d.dot(u); d.addScaledVector(u, -ax).multiplyScalar(S).addScaledVector(u, ax * k); return d.applyQuaternion(q).add(A); }, n: (v) => v.applyQuaternion(q), q }; };
  const rigid = (a, A, q = new THREE.Quaternion()) => ({ p: (v) => v.clone().sub(a).multiplyScalar(S).applyQuaternion(q).add(A), n: (v) => v.applyQuaternion(q) });
  const yR = [(sp.thigh_l.O[1] + sp.thigh_r.O[1]) / 2, centre("abdomen").y, (sp.upperarm_l.O[1] + sp.upperarm_r.O[1]) / 2], yM = [MQL.yHip, MQL.yWaist, MQL.yShoulder];
  const clampS = (x) => Math.min(1.3 * S, Math.max(0.8 * S, x));
  const sxChest = clampS(Math.abs(sp.upperarm_l.O[0] - sp.upperarm_r.O[0]) / 2 / MQL.shoulder[0]), sxHip = clampS(Math.abs(sp.thigh_l.O[0] - sp.thigh_r.O[0]) / 2 / MQL.hip[0]);
  const torso = (body, sx) => { const zm = MQL.z[body], zr = centre(body).z; return { p: (v) => new THREE.Vector3(v.x * sx, lerpPW(v.y, yM, yR), (v.z - zm) * S + zr), n: (v) => v }; };
  const maps = {};
  const mapFor = (seg, s) => {
    const key = seg + s; if (maps[key]) return maps[key];
    let m, body;
    if (seg === "head") { body = "head"; m = rigid(V(MQL.head), centre("head", 1)); }
    else if (seg === "chest" || seg === "abdomen") { body = seg; m = torso(seg, sxChest); }
    else if (seg === "pelvis") { body = "pelvis"; m = torso("pelvis", sxHip); }
    else {
      const n = (x) => nm(x, s);
      if (seg === "upperarm") { body = n("upperarm"); m = limb(mir(MQL.shoulder, s), mir(MQL.elbow, s), V(sp[n("upperarm")].O), V(sp[n("forearm")].O)); }
      else if (seg === "forearm" || seg === "hand") {
        body = n("forearm"); const tip = capTip(n("forearm")), E = V(sp[n("forearm")].O), dir = tip.clone().sub(E).normalize(), H = tip.clone().addScaledVector(dir, -0.085 * S);
        const f = limb(mir(MQL.elbow, s), mir(MQL.wrist, s), E, H); m = seg === "forearm" ? f : rigid(mir(MQL.wrist, s), H, f.q);
      }
      else if (seg === "thigh") { body = n("thigh"); m = limb(mir(MQL.hip, s), mir(MQL.knee, s), V(sp[n("thigh")].O), V(sp[n("shin")].O)); }
      else if (seg === "shin") { body = n("shin"); m = limb(mir(MQL.knee, s), mir(MQL.ankle, s), V(sp[n("shin")].O), V(sp[n("foot")].O)); }
      else { body = n("foot"); m = rigid(mir(MQL.ankle, s), V(sp[n("foot")].O)); }
    }
    return (maps[key] = { ...m, body });
  };
  const acc = {};
  const v = new THREE.Vector3(), nv = new THREE.Vector3();
  for (const isl of MQ) {
    const s = isl.side || 1, m = mapFor(isl.seg, s), O = sp[m.body].O, slot = ((acc[m.body] ||= {})[isl.kind] ||= { p: [], n: [] });
    for (const i of isl.tris) {
      v.set(isl.P[3 * i], isl.P[3 * i + 1], isl.P[3 * i + 2]); const w = m.p(v); slot.p.push(w.x - O[0], w.y - O[1], w.z - O[2]);
      nv.set(isl.N[3 * i], isl.N[3 * i + 1], isl.N[3 * i + 2]); m.n(nv).normalize(); slot.n.push(nv.x, nv.y, nv.z);
    }
  }
  const res = {};
  for (const [body, kinds] of Object.entries(acc)) { res[body] = {}; for (const [kind, a] of Object.entries(kinds)) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(a.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(a.n, 3)); g.computeBoundingBox(); res[body][kind] = g; } }
  return res;
}
const fitted = new Map();       // per skeleton model: the fit depends only on the rest pose

// ---- the dummy's look
const SKIN = new THREE.MeshStandardMaterial({ color: "#e3b33f", roughness: 0.62, metalness: 0.05 });          // the dummy's vinyl skin
const LIMB = new THREE.MeshStandardMaterial({ color: "#d7a935", roughness: 0.66, metalness: 0.05 });
const JOINT = new THREE.MeshStandardMaterial({ color: "#2b2b2d", roughness: 0.45, metalness: 0.6 });            // the steel of the joints
let targetTex = null;
function target() {        // the calibration target: a circle cut in four, black and yellow
  if (targetTex) return targetTex;
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.fillStyle = "#f2c230"; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#141414"; for (const a of [0, Math.PI]) { g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 60, a, a + Math.PI / 2); g.closePath(); g.fill(); }
  g.strokeStyle = "#141414"; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.stroke();
  targetTex = new THREE.CanvasTexture(c); targetTex.colorSpace = THREE.SRGBColorSpace; return targetTex;
}
const TARGET = () => new THREE.MeshStandardMaterial({ map: target(), roughness: 0.5, transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
function meshOf(part) {
  const s = part.shape, torso = /pelvis|abdomen|chest|head|neck/.test(part.id), mat = torso ? SKIN : LIMB;
  if (s.type === "capsule") return new THREE.Mesh(new THREE.CapsuleGeometry(s.r, s.halfHeight * 2, 6, 16), mat);
  if (s.type === "ball") return new THREE.Mesh(new THREE.SphereGeometry(s.r, 24, 16), mat);
  if (s.type === "box") { const g = new THREE.BoxGeometry(s.half[0] * 2, s.half[1] * 2, s.half[2] * 2); return new THREE.Mesh(g, mat); }
  return new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat);
}
// a target stuck on a part's surface: at a local direction from its centre, facing out
function addTarget(mesh, r, dir, size) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(size, 24), TARGET()), d = new THREE.Vector3(...dir).normalize();
  m.position.copy(d).multiplyScalar(r + 0.002); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); mesh.add(m);
}
function buildDummy(rd) {
  const group = new THREE.Group(), items = [];
  for (const p of rd.asm.parts) {
    const m = meshOf(p); m.castShadow = m.receiveShadow = true; group.add(m); items.push({ m, c: p.collider });
    const s = p.shape;
    if (p.id === "head" && s.type === "ball") { addTarget(m, s.r, [1, 0, 0], s.r * 0.42); addTarget(m, s.r, [-1, 0, 0], s.r * 0.42); }   // both sides of the head
    if (p.id === "chest" && s.type === "capsule") addTarget(m, s.r, [0, 0, 1], s.r * 0.38);
    if (p.id === "pelvis" && s.type === "capsule") { addTarget(m, s.r, [0, 0, 1], s.r * 0.36); }
  }
  // the joints: a dark steel ball at every joint's anchor, carried by the child body
  const J = [];
  for (const j of rd.joints) {
    const cb = rd.bodies[j.child], O = rd.spec[j.child].O; if (!cb) continue;
    const off = new THREE.Vector3(j.A[0] - O[0], j.A[1] - O[1], j.A[2] - O[2]), r = /knee|elbow|ankle|calf|lowerarm|foot/.test(j.name) ? 0.032 : 0.042;
    const m = new THREE.Mesh(new THREE.SphereGeometry(r * (rd.size || 1), 16, 12), JOINT); m.castShadow = true; group.add(m); J.push({ m, rb: cb.rb, off });
  }
  const q = new THREE.Quaternion(), v = new THREE.Vector3();
  function follow() {
    for (const it of items) { const t = it.c.translation(), r = it.c.rotation(); it.m.position.set(t.x, t.y, t.z); it.m.quaternion.set(r.x, r.y, r.z, r.w); }
    for (const it of J) { const t = it.rb.translation(), r = it.rb.rotation(); q.set(r.x, r.y, r.z, r.w); v.copy(it.off).applyQuaternion(q); it.m.position.set(t.x + v.x, t.y + v.y, t.z + v.z); }
  }
  follow(); return { group, follow };
}

// a quadrant target projected onto a piece's surface (pos and facing in the piece's frame)
function decal(mesh, pos, euler, size) {
  mesh.updateMatrixWorld(true);
  const d = new THREE.Mesh(new DecalGeometry(mesh, pos, euler, new THREE.Vector3(size, size, size * 1.5)), TARGET());
  d.receiveShadow = true; return d;
}
function buildMannequin(rd, key) {
  let fit = fitted.get(key); if (!fit) fitted.set(key, (fit = fitMannequin(rd)));
  const group = new THREE.Group(), items = [];
  for (const [body, kinds] of Object.entries(fit)) {
    const b = rd.bodies[body]; if (!b) continue;
    const holder = new THREE.Group(); group.add(holder); items.push({ m: holder, rb: b.rb });
    const torso = /pelvis|abdomen|chest|head/.test(body);
    if (kinds.body) { const m = new THREE.Mesh(kinds.body, torso ? SKIN : LIMB); m.castShadow = m.receiveShadow = true; holder.add(m);
      const bb = kinds.body.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      if (body === "head") for (const sx of [1, -1]) holder.add(decal(m, new THREE.Vector3(sx > 0 ? bb.max.x : bb.min.x, c.y, c.z), new THREE.Euler(0, sx * Math.PI / 2, 0), sz.y * 0.36));
      if (body === "chest") holder.add(decal(m, new THREE.Vector3(c.x, c.y + sz.y * 0.08, bb.max.z), new THREE.Euler(0, 0, 0), sz.x * 0.22));
      if (body === "pelvis") for (const sx of [1, -1]) holder.add(decal(m, new THREE.Vector3(sx > 0 ? bb.max.x : bb.min.x, c.y + sz.y * 0.12, c.z), new THREE.Euler(0, sx * Math.PI / 2, 0), sz.y * 0.34));   // the hip targets, on the sides
    }
    if (kinds.joint) { const m = new THREE.Mesh(kinds.joint, JOINT); m.castShadow = true; holder.add(m); }
  }
  function follow() { for (const it of items) { const t = it.rb.translation(), r = it.rb.rotation(); it.m.position.set(t.x, t.y, t.z); it.m.quaternion.set(r.x, r.y, r.z, r.w); } }
  follow(); return { group, follow };
}

// build the ragdoll and the picture. pw = the physics world; mass = kg or null (the model's default)
export function makeCharacter(pw, key, mass) {
  const m = MODELS[key] || MODELS.man, scene = cloneSkinned(loaded[key].scene);
  const rd = createRagdoll(pw, scene, { sex: m.sex, mass: mass || m.mass });
  const dummy = MQ ? buildMannequin(rd, key in MODELS ? key : "man") : buildDummy(rd);
  return { rd, vis: { group: dummy.group, follow: () => { rd.sync(); dummy.follow(); } }, defaultMass: m.mass };
}
