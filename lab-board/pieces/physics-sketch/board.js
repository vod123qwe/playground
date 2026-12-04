// The skateboard for the sketch: the real model (shared/skate-assets/skateboard.glb) turned into physics parts, the way the skate game does it:
// the deck in 8 convex slices, one hull per truck, four wheels as round-edged cylinders (all colliders of one body).
// (a tyre model grips them, see assist.js) so urethane hardness changes grip, bounce and rolling the way it does in the game.
// Masses as in the game: deck 1.75 kg (as maple), each truck 0.42 + 0.185 hardware (as aluminium), each wheel 0.11 kg with its bearings.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { density } from "../../shared/physics/materials.js";

const WHEEL_KG = 0.11, DECK_KG = 1.75, TRUCK_KG = 0.42 + 0.185;
const CUTS = [-0.407, -0.34, -0.26, -0.14, 0, 0.14, 0.26, 0.34, 0.417];
const RX90 = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };

const partKey = (o) => { for (let p = o; p; p = p.parent) { if (p.userData && p.userData.part) return { key: p.userData.part, truck: p.userData.truck, name: p.name }; if (!p.parent) break; } return { key: "", name: o.name }; };

export async function loadBoard(url) {
  const gltf = await new GLTFLoader().loadAsync(url), root = gltf.scene; root.updateMatrixWorld(true);
  const infos = [];
  root.traverse((o) => { if (o.isMesh) { const k = partKey(o); infos.push({ obj: o, key: k.key, truck: k.truck, name: k.name || o.name }); } });
  const ptsOf = (list, ded) => {
    const seen = new Set(), out = [], v = new THREE.Vector3();
    for (const i of list) { const p = i.obj.geometry.attributes.position, M = i.obj.matrixWorld;
      for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(M); const key = Math.round(v.x / ded) + "," + Math.round(v.y / ded) + "," + Math.round(v.z / ded); if (!seen.has(key)) { seen.add(key); out.push(v.x, v.y, v.z); } } }
    return out;
  };
  const isWheelMesh = (i) => i.key === "wheel" && !/conical/.test(i.name);
  // deck slices
  const deckPts = ptsOf(infos.filter((i) => i.key === "deck" || i.key === "grip"), 0.006), slices = [];
  for (let s = 0; s < CUTS.length - 1; s++) { const a = CUTS[s], b = CUTS[s + 1], pts = []; for (let i = 0; i < deckPts.length; i += 3) if (deckPts[i] >= a && deckPts[i] <= b) pts.push(deckPts[i], deckPts[i + 1], deckPts[i + 2]); if (pts.length >= 12) slices.push({ a, b, pts: new Float32Array(pts) }); }
  const span = CUTS[CUTS.length - 1] - CUTS[0];
  // truck hulls (hanger + baseplate + riser + kingpin), the axle and the rest ride along as mass
  const trucks = {};
  for (const T of ["F", "B"]) { const pts = ptsOf(infos.filter((i) => i.truck === T && /^(hanger|baseplate|riser|kingpin)$/.test(i.key)), 0.004); let cx = 0, cy = 0, cz = 0, n = pts.length / 3; for (let i = 0; i < pts.length; i += 3) { cx += pts[i]; cy += pts[i + 1]; cz += pts[i + 2]; } trucks[T] = { pts: new Float32Array(pts), center: [cx / n, cy / n, cz / n] }; }
  // wheels: centre and size from the bounding box of the wheel mesh
  const wheels = [];
  for (const i of infos.filter(isWheelMesh)) {
    const bb = new THREE.Box3().setFromObject(i.obj), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const m = /^([FB])_([LR])_/.exec(i.name) || [null, i.truck, "L"];
    wheels.push({ id: "w" + m[1] + m[2], side: m[1], x: c.x, y: c.y, z: c.z, r: sz.y / 2, hw: sz.z / 2 });
  }
  const A = wheels[0], wheelExtra = Math.max(0, WHEEL_KG - density("urethane-87a") * Math.PI * A.r * A.r * 2 * A.hw);     // bearings, spacer, nut: mass the cylinder does not show
  return { root, infos, slices, span, trucks, wheels, wheelExtra, WHEEL_KG, DECK_KG, TRUCK_KG };
}

// the assembly spec of the whole board
export function boardSpec(asset, { deck = "maple", trucks = "aluminium", wheels = "urethane-87a" }, extra = {}) {
  const boardParts = [];
  asset.slices.forEach((s, i) => boardParts.push({ id: "deck" + i, label: "Deck", shape: { type: "hull", points: s.pts }, material: deck, altMaterial: deck === "maple" ? "grip" : undefined, refMass: { kg: DECK_KG * (s.b - s.a) / asset.span, material: "maple" } }));
  for (const T of ["F", "B"]) boardParts.push({ id: "truck" + T, label: "Truck", shape: { type: "hull", points: asset.trucks[T].pts }, material: trucks, refMass: { kg: TRUCK_KG, material: "aluminium" } });
  // the wheels are colliders of the board body, frictionless while a tyre model (assist.js createTyres) grips them: this is what the skate game does.
  // Separate wheel bodies on revolute joints were tried first and rejected: a 0.11 kg wheel on a 3 kg board bounces unevenly on impact (the joint stretches), the board tumbles.
  for (const w of asset.wheels) boardParts.push({ id: w.id, label: "Wheel", shape: { type: "cylinder", halfHeight: w.hw, r: w.r, border: 0.004 }, offset: [w.x, w.y, w.z], rot: RX90, material: wheels, extraMass: asset.wheelExtra });
  return { id: "skateboard", bodies: [{ id: "board", parts: boardParts, ccd: true }], ...extra };
}
// one loose wheel (rolls on its own)
export function wheelSpec(asset, { wheels = "urethane-87a" }, extra = {}) {
  const w = asset.wheels[0];
  return { id: "wheel", bodies: [{ id: "wheel", ccd: true, angularDamping: 0.005, parts: [{ id: "wheel", label: "Wheel", shape: { type: "cylinder", halfHeight: w.hw, r: w.r, border: 0.004 }, rot: RX90, material: wheels, extraMass: asset.wheelExtra, rolls: true, rollAxis: [0, 0, 1] }] }], ...extra };
}
// one loose truck (hull centred on its own middle)
export function truckSpec(asset, { trucks = "aluminium" }, extra = {}) {
  const t = asset.trucks.F, pts = new Float32Array(t.pts.length); for (let i = 0; i < pts.length; i += 3) { pts[i] = t.pts[i] - t.center[0]; pts[i + 1] = t.pts[i + 1] - t.center[1]; pts[i + 2] = t.pts[i + 2] - t.center[2]; }
  return { id: "truck", bodies: [{ id: "truck", ccd: true, parts: [{ id: "truck", label: "Truck", shape: { type: "hull", points: pts }, material: trucks, refMass: { kg: TRUCK_KG, material: "aluminium" } }] }], ...extra };
}

// ---- the picture: a fresh visual group per use. Returns { group, follow(asm) } where follow() copies the bodies' poses onto the meshes.
export function boardVisual(asset, kind, { wheels = "urethane-87a" } = {}) {
  const container = new THREE.Group(), clone = asset.root.clone(true); container.add(clone); container.updateMatrixWorld(true);
  const groups = {}, mk = (id, pos) => { const g = new THREE.Group(); g.position.set(...pos); container.add(g); groups[id] = g; return g; };
  const meshes = []; clone.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const trk = kind === "truck" ? asset.trucks.F.center : [0, 0, 0];
  if (kind === "board") { mk("board", [0, 0, 0]); for (const w of asset.wheels) mk(w.id, [w.x, w.y, w.z]); }   // the wheel groups are posed by follow() from the board pose plus the tyre spin
  else if (kind === "wheel") mk("wheel", [asset.wheels[0].x, asset.wheels[0].y, asset.wheels[0].z]);
  else mk("truck", trk);
  container.updateMatrixWorld(true);
  const wheelId = (n) => { const m = /^([FB])_([LR])_(wheel|bearing|spacer|washer|axle_nut)/.exec(n); return m ? "w" + m[1] + m[2] : null; };
  for (const o of meshes) {
    const n = o.name || (o.parent && o.parent.name) || "", conical = /conical/.test(n);
    if (conical) { o.visible = false; continue; }
    const wid = wheelId(n);
    if (kind === "board") (groups[wid] || groups.board).attach(o);
    else if (kind === "wheel") { if (wid === "wFL") groups.wheel.attach(o); else o.visible = false; }
    else { if (/^F_/.test(n) && !wid) groups.truck.attach(o); else o.visible = false; }
    o.castShadow = true; o.receiveShadow = true;
  }
  clone.visible = true;
  const wheelColor = { "urethane-78a": "#e8c46a", "urethane-83a": "#e2a65a", "urethane-87a": "#d98a54", "urethane-92a": "#cc6e55", "urethane-99a": "#b9575b", "urethane-101a": "#9c4a66" };
  for (const m of meshes) if (/wheel/.test(m.name || "") && !/conical/.test(m.name || "") && m.visible) { m.material = m.material.clone(); m.material.color.set(wheelColor[wheels] || "#d98a54"); }
  const qb = new THREE.Quaternion(), qs = new THREE.Quaternion(), pv = new THREE.Vector3();
  const follow = (asm, tyres) => {
    for (const b of asm.bodies) { const g = groups[b.id]; if (!g) continue; const t = b.rb.translation(), q = b.rb.rotation(); g.position.set(t.x, t.y, t.z); g.quaternion.set(q.x, q.y, q.z, q.w); }
    if (kind === "board" && groups.board) { const t = asm.root.rb.translation(), q = asm.root.rb.rotation(); qb.set(q.x, q.y, q.z, q.w);
      asset.wheels.forEach((w, i) => { const g = groups[w.id]; pv.set(w.x, w.y, w.z).applyQuaternion(qb); g.position.set(t.x + pv.x, t.y + pv.y, t.z + pv.z);
        qs.setFromAxisAngle(new THREE.Vector3(0, 0, 1), tyres ? tyres.state[i].spin : 0); g.quaternion.copy(qb).multiply(qs); }); }
  };
  return { group: container, follow, groups };
}
