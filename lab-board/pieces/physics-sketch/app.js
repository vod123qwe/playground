// Physics Sketch: drop and throw things, change what they are made of, compare two setups side by side.
// Uses the lab's shared physics foundation (../../shared/physics: materials, bodies, world, assist). This file is only the sandbox: controls, drawing, readouts.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { loadRapier, PhysWorld } from "../../shared/physics/world.js";
import { MATERIALS, URETHANE, pairProps } from "../../shared/physics/materials.js";
import { createAssist, createTyres, pdOrientation, velocityController } from "../../shared/physics/assist.js";
import { partLowest } from "../../shared/physics/bodies.js";
import { qAxisAngle, qMul, qRot } from "../../shared/physics/math.js";
import { loadBoard, boardSpec, wheelSpec, truckSpec, boardVisual } from "./board.js";
import { loadCharacters, makeCharacter, MODELS } from "./character.js";

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
// ?demo=1: the lab tile's loop (a rubber ball is thrown, bounces once and knocks over a stack of light boxes, again and again); ?thumb=1: its still.
// No panel, no readouts, no floor (only its shadow), on the tile's own grey, rendered at a higher pixel ratio for smoother edges.
const DEMO = Q.has("demo"), THUMB = Q.has("thumb"), BARE = DEMO || THUMB;
if (BARE) document.documentElement.classList.add("bare");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v); } for (const c of kids) if (c != null) e.append(c); return e; };

// ---------------------------------------------------------------- what can be chosen
const OBJECTS = [["skateboard", "Skateboard"], ["ball", "Ball"], ["box", "Box"], ["cylinder", "Cylinder"], ["character", "Character"]];   // (Jarek 04.12: just these five)
const ORIENT_KEYS = ["normal", "edge", "upside", "head"];
const SURFACES = ["concrete", "asphalt", "wood", "grass", "ice", "steel", "glass"];
const BODY_MATS = ["rubber", "steel", "aluminium", "maple", "wood", "abs", "glass", "ice", "concrete", "urethane-87a"];
const WHEEL_MATS = [...URETHANE, "rubber", "abs", "steel"];
const DECK_MATS = ["maple", "wood", "abs", "steel"];
const TRUCK_MATS = ["aluminium", "steel", "abs"];
const ORIENT = {
  skateboard: ["On its wheels", "On its edge", "Upside down"], wheel: ["Standing", "Lying flat", "Lying flat, flipped"], truck: ["Right way up", "On its side", "Upside down"],
  ball: ["As is", "As is", "As is"], box: ["Flat on a face", "On an edge", "On a corner"], cylinder: ["Standing", "On its side", "Tilted"],
  character: ["Standing", "Lying on the back", "Face down", "Head first"],
};
const ORIENT_Q = (obj, o) => {
  const rx = (a) => qAxisAngle(1, 0, 0, a), rz = (a) => qAxisAngle(0, 0, 1, a), I = { x: 0, y: 0, z: 0, w: 1 }, d = Math.PI / 180;
  if (obj === "box") return o === "normal" ? I : o === "edge" ? rz(45 * d) : qMul(rz(45 * d), rx(Math.atan(Math.SQRT1_2) * 1));
  if (obj === "cylinder") return o === "normal" ? I : o === "edge" ? rx(90 * d) : rx(40 * d);
  if (obj === "wheel") return o === "normal" ? I : o === "edge" ? rx(90 * d) : rx(-90 * d);
  if (obj === "ball") return I;
  if (obj === "character") {      // the model faces +x (the way things are thrown); the feet are the pivot. On the back: head toward -x, face up.
    const yaw = qAxisAngle(0, 1, 0, 90 * d); return o === "normal" ? yaw : o === "edge" ? qMul(rz(90 * d), yaw) : o === "upside" ? qMul(rz(-90 * d), yaw) : qMul(rz(180 * d), yaw);
  }
  return o === "normal" ? I : o === "edge" ? rx(90 * d) : rx(180 * d);
};
const DEFAULT_CFG = () => ({ object: "skateboard", material: "rubber", deck: "maple", trucks: "aluminium", wheels: "urethane-87a", surface: "concrete", stage: "road", obstacles: true, boxes: false,
  mass: null, friction: null, restitution: null, height: 1, speed: 0, spin: 0, orientation: "normal", assist: false, model: "man", push: 150, board: false });
const SIMPLE = { ball: { r: 0.08 }, box: { half: [0.1, 0.1, 0.1] }, cylinder: { halfHeight: 0.1, r: 0.06 } };

// ---------------------------------------------------------------- three.js stage
const cv = $("cv"), renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(BARE ? Math.min(3, Math.max(2, (devicePixelRatio || 1) * 1.5)) : Math.min(2, devicePixelRatio || 1)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(BARE ? "#f3f2ee" : "#e9e7e1"); scene.fog = BARE ? null : new THREE.Fog("#e9e7e1", 9, 26);   // (BARE: the board's tile grey, so the cell is one surface)
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 80);
scene.add(new THREE.HemisphereLight("#ffffff", "#c9c4b8", 1.15));
const sun = new THREE.DirectionalLight("#fff4e4", 2.1); sun.position.set(-2.5, 5, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 0.5, far: 20 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
const cam = { tx: 1.5, ty: 0.15, k: 1, az: 0.0, el: 0.62, dist: 5.4 };       // orbit about a target that follows the objects
function resize() { const r = $("stage").getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe($("stage"));
{ let d = null;
  cv.addEventListener("pointerdown", (e) => { d = { x: e.clientX, y: e.clientY, az: cam.az, el: cam.el }; cv.classList.add("drag"); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", (e) => { if (!d) return; cam.az = clamp(d.az - (e.clientX - d.x) * 0.006, -1.1, 1.1); cam.el = clamp(d.el + (e.clientY - d.y) * 0.004, 0.12, 1.2); });
  const up = () => { d = null; cv.classList.remove("drag"); }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 1.6, 12); }, { passive: false }); }

function labelSprite(text) {
  const c = document.createElement("canvas"); c.width = 128; c.height = 48; const g = c.getContext("2d"); g.fillStyle = "rgba(29,29,27,.55)"; g.font = "500 26px 'JetBrains Mono', monospace"; g.textAlign = "center"; g.fillText(text, 64, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(0.34, 0.13, 1); return s;
}
function floorTexture(color) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64; const g = c.getContext("2d"), base = new THREE.Color(color);
  g.fillStyle = "#" + base.getHexString(); g.fillRect(0, 0, 256, 64); g.fillStyle = "rgba(0,0,0,.045)"; g.fillRect(128, 0, 128, 64);
  g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(0, 0, 2, 64); g.fillRect(128, 0, 1, 12);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// the picture of one lane: floor, ramp, rail
const LANE_Z = { A: 0, B: 0 };
function buildLane(S) {
  const c = S.cfg, g = new THREE.Group(), W = 1.9;
  const tex = floorTexture(MATERIALS[c.surface].color); tex.repeat.set(28, 1);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(BARE ? 80 : 56, BARE ? 60 : W).rotateX(-Math.PI / 2), BARE ? new THREE.ShadowMaterial({ color: "#3a352c", opacity: 0.16 }) : new THREE.MeshStandardMaterial({ map: tex, roughness: c.surface === "ice" || c.surface === "glass" ? 0.18 : 0.9, metalness: c.surface === "steel" ? 0.6 : 0 }));
  floor.position.set(20, 0, 0); floor.receiveShadow = true; g.add(floor);
  if (BARE) return g;          // the tile: only the shadow of the floor
  for (let x = 0; x <= 40; x += 5) { const s = labelSprite(x + " m"); s.position.set(x, 0.07, -W / 2 + 0.02); g.add(s); }
  if (c.obstacles) {
    const wood = new THREE.MeshStandardMaterial({ color: MATERIALS.wood.color, roughness: 0.7 }), steel = new THREE.MeshStandardMaterial({ color: MATERIALS.steel.color, roughness: 0.3, metalness: 0.85 });
    const sh = new THREE.Shape(); sh.moveTo(OBST.rampX0, 0); sh.lineTo(OBST.rampX1, 0); sh.lineTo(OBST.rampX1, OBST.rampH); sh.closePath();
    const ramp = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: W - 0.1, bevelEnabled: false }).translate(0, 0, -(W - 0.1) / 2), wood); ramp.castShadow = ramp.receiveShadow = true; g.add(ramp);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, W - 0.1, 24).rotateX(Math.PI / 2), steel); bar.position.set(OBST.railX, OBST.railY, 0); bar.castShadow = true; g.add(bar);
    for (const z of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.03, OBST.railY, 0.03), steel); p.position.set(OBST.railX, OBST.railY / 2, z * (W / 2 - 0.1)); p.castShadow = true; g.add(p); }
  }
  return g;
}
const OBST = { railX: 1.6, railY: 0.06, rampX0: 3.2, rampX1: 4.3, rampH: 0.4, halfW: 0.9 };
const STAGES = [["road", "Skate road (ramp and rail)"], ["boxes", "Boxes on the road"], ["flat", "Open floor"]];
const setStage = (c, v) => { c.stage = v; c.obstacles = v === "road"; c.boxes = v === "boxes"; };
// (the boxes stage: two piles of empty cardboard boxes on the road, a big 3-2-1 and a smaller 4-3-2-1 further on; give it a throw speed and ride in)
const PILES = [{ x: 2.2, size: 0.3, mass: 0.35, rows: 3 }, { x: 4.6, size: 0.22, mass: 0.2, rows: 4 }];   // (empty cardboard: about 0.35 and 0.2 kg)

function simpleVisual(c) {
  const col = MATERIALS[c.material].color, mat = new THREE.MeshStandardMaterial({ color: col, roughness: c.material === "ice" || c.material === "glass" ? 0.15 : 0.55, metalness: c.material === "steel" || c.material === "aluminium" ? 0.8 : 0, transparent: c.material === "ice" || c.material === "glass", opacity: c.material === "ice" || c.material === "glass" ? 0.85 : 1 });
  const cc = document.createElement("canvas"); cc.width = 128; cc.height = 64; const g = cc.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 64); g.fillStyle = "#777"; g.fillRect(0, 0, 32, 64); g.fillRect(64, 0, 32, 64); const stripes = new THREE.CanvasTexture(cc); stripes.colorSpace = THREE.SRGBColorSpace; mat.map = stripes;
  let geo; if (c.object === "ball") geo = new THREE.SphereGeometry(SIMPLE.ball.r, 40, 28); else if (c.object === "box") geo = new THREE.BoxGeometry(...SIMPLE.box.half.map((h) => h * 2)); else geo = new THREE.CylinderGeometry(SIMPLE.cylinder.r, SIMPLE.cylinder.r, SIMPLE.cylinder.halfHeight * 2, 40);
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; const group = new THREE.Group(); group.add(m);
  return { group, follow: (asm) => { const b = asm.root.rb, t = b.translation(), q = b.rotation(); group.position.set(t.x, t.y, t.z); group.quaternion.set(q.x, q.y, q.z, q.w); } };
}

// ---------------------------------------------------------------- the two setups
let R = null, ASSET = null, running = false, timeScale = 1, current = "A", compare = false;
const SETUPS = { A: mkSetup("A"), B: mkSetup("B") };
function mkSetup(id) { return { id, cfg: DEFAULT_CFG(), pw: null, asm: null, vis: null, lane: null, r: null, assist: null, root: new THREE.Group() }; }
SETUPS.B.cfg = { ...DEFAULT_CFG(), surface: "ice" }; SETUPS.B.untouched = true;
scene.add(SETUPS.A.root, SETUPS.B.root);

function mainMaterial(c) { return c.object === "character" ? "human" : c.object === "skateboard" ? c.wheels : c.object === "wheel" ? c.wheels : c.object === "truck" ? c.trucks : c.material; }
function specFor(S) {
  const c = S.cfg, extra = c.mass ? { totalMass: c.mass } : {};
  switch (c.object) {
    case "skateboard": return boardSpec(ASSET, c, extra);
    case "wheel": return wheelSpec(ASSET, c, extra);
    case "truck": return truckSpec(ASSET, c, extra);
    case "ball": return { id: "ball", bodies: [{ id: "ball", ccd: true, parts: [{ id: "ball", shape: { type: "ball", r: SIMPLE.ball.r }, material: c.material, rolls: true }] }], ...extra };
    case "box": return { id: "box", bodies: [{ id: "box", ccd: true, parts: [{ id: "box", shape: { type: "box", half: SIMPLE.box.half }, material: c.material }] }], ...extra };
    case "cylinder": return { id: "cylinder", bodies: [{ id: "cyl", ccd: true, parts: [{ id: "cyl", shape: { type: "cylinder", halfHeight: SIMPLE.cylinder.halfHeight, r: SIMPLE.cylinder.r }, material: c.material, rolls: true, rollAxis: [0, 1, 0] }] }], ...extra };
  }
}
function visualFor(S) {
  const c = S.cfg;
  if (c.object === "skateboard") return boardVisual(ASSET, "board", c);
  if (c.object === "wheel") return boardVisual(ASSET, "wheel", c);
  if (c.object === "truck") return boardVisual(ASSET, "truck", c);
  return simpleVisual(c);
}
function dispose(S) { if (S.pw) { S.pw.dispose(); S.pw = null; } S.root.clear(); S.asm = null; S.assist = null; S.rd = null; S.board = null; S.hold = null; S.holdInfo = null; S.obst = []; }
function build(S) {
  dispose(S);
  const c = S.cfg, pw = new PhysWorld(R, c.object === "character" ? { iterations: 12, step: 1 / 240, maxSubsteps: 20 } : {});
  pw.addGround({ material: c.surface, half: [30, 3], center: [20, 0] });
  S.obst = [];
  if (c.obstacles) {
    S.obst.push(pw.addRamp({ material: "wood", x0: OBST.rampX0, x1: OBST.rampX1, height: OBST.rampH, halfWidth: OBST.halfW }));
    S.obst.push(pw.addBar({ material: "steel", from: [OBST.railX, OBST.railY, -OBST.halfW], to: [OBST.railX, OBST.railY, OBST.halfW], r: 0.02 }));
    for (const z of [-1, 1]) S.obst.push(pw.addBox({ material: "steel", pos: [OBST.railX, OBST.railY / 2, z * (OBST.halfW - 0.05)], half: [0.015, OBST.railY / 2, 0.015] }));
  }
  let asm, vis; S.rd = null;
  if (c.object === "character") { const ch = makeCharacter(pw, c.model, c.mass); S.rd = ch.rd; asm = ch.rd.asm; vis = ch.vis; S.defaultMass = ch.defaultMass; }
  else { asm = pw.addAssembly(specFor(S)); vis = visualFor(S); }
  asm.override = { friction: c.friction, restitution: c.restitution };
  S.board = null;
  if (S.rd && c.board) {          // the character stands on the real board (the rider's feet are across the deck: the model faces +z, the board rolls along +x)
    const basm = pw.addAssembly(boardSpec(ASSET, c, {})), bvis = boardVisual(ASSET, "board", c), rvis = vis;
    const tyres = createTyres(pw, basm, ASSET.wheels.map((w) => ({ part: basm.parts.find((p) => p.id === w.id), center: [w.x, w.y, w.z], radius: w.r }))); pw.onPre((h) => tyres.update(h));
    let top = -1e9, wb = 1e9; for (const s of ASSET.slices) for (let i = 1; i < s.pts.length; i += 3) top = Math.max(top, s.pts[i]); for (const w of ASSET.wheels) wb = Math.min(wb, w.y - w.r);
    S.board = { asm: basm, tyres, topRel: top - wb };
    const g = new THREE.Group(); g.add(rvis.group, bvis.group); vis = { group: g, follow: () => { rvis.follow(); bvis.follow(basm, tyres); } };
  }
  S.pw = pw; S.asm = asm; S.vis = vis; S.lane = buildLane(S); if (c.mass == null) S.autoMass = asm.mass; else if (S.autoMass == null || S.autoObj !== c.object) S.autoMass = null;
  S.autoObj = c.object;
  S.root.add(S.lane, S.vis.group); S.root.position.z = compare ? (S.id === "A" ? -1.05 : 1.05) : 0;
  S.tyres = null;
  if (c.object === "skateboard") { S.tyres = createTyres(pw, asm, ASSET.wheels.map((w) => ({ part: asm.parts.find((p) => p.id === w.id), center: [w.x, w.y, w.z], radius: w.r }))); pw.onPre((h) => S.tyres.update(h)); }
  S.assist = createAssist((w, h) => {
    const rb = asm.root.rb, x = qRot(rb.rotation(), { x: 1, y: 0, z: 0 }), yaw = Math.atan2(-x.z, x.x);
    pdOrientation(rb, qAxisAngle(0, 1, 0, yaw), { wn: 18, cap: 25 * w }, h);
  }, { fade: 0.1 });
  pw.onPre((h) => S.assist.update(h));
  // the character's "stand stiff" assist: every body is held at its placed orientation (so the whole figure stays upright), optionally driven forward.
  // It only pushes, it has a torque cap, and letting go = the figure is a ragdoll again (assist.js rules).
  S.hold = null; S.holdInfo = null;
  if (S.rd) { S.hold = createAssist((w, h) => holdStep(S, w, h), { fade: 0.12 }); pw.onPre((h) => { S.hold.update(h); holdWatch(S, h); }); }
  S.extras = BARE ? stackFor(S, pw) : c.boxes ? PILES.reduce((o, P, k) => stackFor(S, pw, P, o, "p" + k), []) : [];
  S.r = { t: 0, hit: false, hitX: 0, hitZ: 0, phase: 0, apexY: 0, bounce: null, restAcc: 0, restT: null, slid: 0, speed: 0 };
  pw.onPost((h) => track(S, h));
  placeReady(S);
}
// the tile's target: a little pyramid of light cardboard-ish boxes (3, 2, 1) that the ball knocks over
const STACK = { x: 1.7, size: 0.13, gap: 0.004, mass: 0.07 };
const boxMat = new THREE.MeshStandardMaterial({ color: "#d9c3a0", roughness: 0.82 }), tapeMat = new THREE.MeshStandardMaterial({ color: "#c7ab80", roughness: 0.7 });
function stackFor(S, pw, P = { x: STACK.x, size: STACK.size, mass: STACK.mass, rows: 3 }, out = [], tag = "") {
  const a = P.size, h = a / 2, n = P.rows;
  for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) {
    const x = P.x + (i - (n - 1 - row) / 2) * (a + STACK.gap * 4), y = h + row * (a + STACK.gap) + 0.0005, z = (row % 2 ? 0.008 : 0);   // (the pyramid faces the camera)
    const asm = pw.addAssembly({ id: "box" + tag + row + i, totalMass: P.mass, bodies: [{ id: "b", ccd: true, parts: [{ id: "b", shape: { type: "box", half: [h, h, h] }, material: "wood" }] }] });
    const g = new THREE.Group(), m = new THREE.Mesh(new RoundedBoxGeometry(a, a, a, 3, 0.012), boxMat); m.castShadow = m.receiveShadow = true; g.add(m);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(a * 0.22, 0.002, a * 1.002), tapeMat); tape.position.y = h + 0.0005; g.add(tape);    // a strip of tape over the top
    S.root.add(g); out.push({ asm, g, pos: [x, y, z] });
  }
  return out;
}
// the tile's direction (Jarek: "nicely dynamic, like explode or the skate tricks loop"): a hard throw, one bounce, a short slow motion
// at the hit, the camera easing in and following the boxes; then the whole thing REWINDS (the boxes fly back into the pyramid, the ball
// back to the start), so the loop has no cut. Driven by the frame clock, so a recorder that steps the clock gets it too.
const director = { t: 0, hitAt: null, phase: "fwd", rec: [], rw: 0 };
const FWD = 1.6, REW = 0.9;          // s: the forward run, the rewind
const moved = (e) => { const t = e.asm.root.rb.translation(); return Math.hypot(t.x - e.pos[0], t.y - e.pos[1], t.z - e.pos[2]); };
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function directCam(p, keepX) { const e = smooth(p); Object.assign(cam, { ty: 0.22, el: 0.3 - 0.06 * e, az: -0.05 + 0.3 * e }); if (!keepX) { cam.tx = 1.82 + 0.06 * e; cam.dist = 2.3 - 0.25 * e; } }
function directBare(dt) {
  const S = SETUPS.A; director.t += dt;
  if (director.hitAt == null && S.extras && S.extras.some((e) => moved(e) > 0.03)) director.hitAt = director.t;
  const k = director.hitAt == null ? -1 : director.t - director.hitAt;
  timeScale = k < 0 ? 1 : k < 0.06 ? 1 - (k / 0.06) * 0.72 : k < 0.55 ? 0.28 : Math.min(1, 0.28 + ((k - 0.55) / 0.35) * 0.72);
  directCam(director.t / (FWD + 0.4), k >= 0);
  if (k >= 0) {      // follow the burst: its middle, and back off a little as it spreads
    const xs = [...S.extras.map((e) => e.asm.root.rb.translation().x), S.asm.root.rb.translation().x], lo = Math.min(...xs), hi = Math.max(...xs), a = Math.min(1, dt * 2.4);
    cam.tx += (clamp((lo + hi) / 2, 1.8, 3.0) - cam.tx) * a; cam.dist += (clamp(1.75 + 0.5 * (hi - lo), 2.05, 3.0) - cam.dist) * a; }
  if (DEMO && director.t >= FWD) { director.phase = "rew"; director.rw = 0; timeScale = 1; }
}
// a snapshot of everything that moves, and the camera, for the rewind
function snap() { const S = SETUPS.A, g = (o) => [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w];
  director.rec.push({ objs: [g(S.vis.group), ...(S.extras || []).map((e) => g(e.g))], cam: [cam.tx, cam.el, cam.dist, cam.az] }); }
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function rewindStep(dt) {
  const S = SETUPS.A, RC = director.rec; director.rw += dt; const p = Math.min(1, director.rw / REW), e = 0.5 - 0.5 * Math.cos(Math.PI * p);   // ease in-out sine (little dwell at the ends)
  const f = (1 - e) * (RC.length - 1), i = Math.floor(f), u = f - i, A = RC[i], B = RC[Math.min(RC.length - 1, i + 1)];
  const objs = [S.vis.group, ...(S.extras || []).map((x) => x.g)];
  objs.forEach((o, n) => { const a = A.objs[n], b = B.objs[n]; o.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
    _qa.set(a[3], a[4], a[5], a[6]); _qb.set(b[3], b[4], b[5], b[6]); o.quaternion.slerpQuaternions(_qa, _qb, u); });
  const lc = (k) => A.cam[k] + (B.cam[k] - A.cam[k]) * u; Object.assign(cam, { tx: lc(0), el: lc(1), dist: lc(2), az: lc(3) });
  if (p >= 1) { reset(); drop(); }
}
function followExtras(S) { for (const e of S.extras || []) { const b = e.asm.root.rb, t = b.translation(), q = b.rotation(); e.g.position.set(t.x, t.y, t.z); e.g.quaternion.set(q.x, q.y, q.z, q.w); } }
function placeReady(S, height, orient) {
  for (const e of S.extras || []) { e.asm.setPose(e.pos, { x: 0, y: 0, z: 0, w: 1 }); e.asm.setMotion([0, 0, 0], [0, 0, 0]); }
  followExtras(S);
  const c = S.cfg, hh = height ?? c.height, q = S.board ? { x: 0, y: 0, z: 0, w: 1 } : ORIENT_Q(c.object, orient || c.orientation);
  if (S.hold) S.hold.release(); S.holdInfo = null; if (S.rd) S.rd.setStiffness(0);
  if (S.board) { const I = { x: 0, y: 0, z: 0, w: 1 }, b = S.board.asm; b.setPose([0, 100, 0], I); const bl = b.lowest(); b.setPose([0, 100 + hh - bl, 0], I); S.board.tyres.reset && S.board.tyres.reset();
    S.asm.setPose([0, 100, 0], q); const low = S.asm.lowest(); S.asm.setPose([0, 100 + hh + S.board.topRel + 0.004 - low, 0], q); }
  else { S.asm.setPose([0, 100, 0], q); const low = S.asm.lowest(); S.asm.setPose([0, 100 + hh - low, 0], q); }
  S.vis.follow(S.asm, S.tyres);
  S.r = { t: 0, hit: false, hitX: 0, hitZ: 0, phase: 0, apexY: 0, bounce: null, restAcc: 0, restT: null, slid: 0, speed: 0, impact: null }; S.state = "ready"; S.restShown = false;
}
function track(S, h) {
  const r = S.r, a = S.asm, rb = a.root.rb, v = rb.linvel(), w = rb.angvel(), p = rb.translation(), mv = S.rd ? S.rd.motion() : null, sp = mv ? mv.v : Math.hypot(v.x, v.y, v.z), wm = mv ? mv.w : Math.hypot(w.x, w.y, w.z);
  const prev = r.speed; r.t += h; r.speed = sp;
  // the character in a hold mode (push, trip) stands on its feet at the start, so its "first touch" is the first part above the ankle
  const y = S.rd && S.holdInfo ? Math.min(...a.parts.filter((q) => !/^foot/.test(q.id)).map(partLowest)) : a.lowest();
  if (!r.hit && y < 0.006) { r.hit = true; r.hitX = p.x; r.hitZ = p.z; r.phase = 1; r.impact = prev; }
  if (r.phase === 1 && v.y > 0.2) r.phase = 2;
  if (r.phase === 2) { r.apexY = Math.max(r.apexY, y); if (v.y <= 0) { r.bounce = r.apexY; r.phase = 3; } }
  if (r.hit && r.restT == null) r.slid = Math.hypot(p.x - r.hitX, p.z - r.hitZ);
  if (sp < 0.03 && wm < 0.25) r.restAcc += h; else r.restAcc = 0;
  if (r.restT == null && r.restAcc >= 0.5 && r.hit) { r.restT = r.t - 0.5; if (r.phase < 3 && r.bounce == null) r.bounce = r.apexY; }
}
const active = () => (compare ? ["A", "B"] : ["A"]).map((k) => SETUPS[k]);

// ---------------------------------------------------------------- actions
function drop() {
  if (BARE) { director.t = 0; director.hitAt = null; director.phase = "fwd"; director.rec = []; timeScale = 1; directCam(0); }
  for (const S of active()) {
    if (S.state === "running") placeReady(S);
    placeReady(S);
    const c = S.cfg; S.asm.setMotion([c.speed, 0, 0], [0, 0, -c.spin]); S.state = "running"; if (c.assist && !S.rd) S.assist.engage();
    if (S.board) rideStart(S, "ride", c.speed);
  }
  running = true; setStatus(); if (BARE) snap();
}
function reset() { for (const S of active()) { placeReady(S); } running = false; setStatus(); }
// ---- the character's hold, and the two actions (Push, Trip)
function holdStep(S, w, h) {
  const hi = S.holdInfo; if (!hi) return;
  for (const b of S.asm.bodies) { pdOrientation(b.rb, hi.q, { wn: 14, cap: 25 * b.rb.mass() * w }, h); if (hi.drive != null) velocityController(b.rb, { x: hi.drive }, { maxAccel: 9 * w, axes: "x" }, h); }
}
function touchesObstacle(S) {
  for (const p of S.board ? [...S.asm.parts, ...S.board.asm.parts] : S.asm.parts) { const t = p.collider.translation();
    for (const s of S.obst) { const a = s.aabb, m = p.boundR + 0.01; if (t.x < a.min[0] - m || t.x > a.max[0] + m || t.y < a.min[1] - m || t.y > a.max[1] + m || t.z < a.min[2] - m || t.z > a.max[2] + m) continue;
      const c = p.collider.contactCollider(s.collider, 0.004); if (c) return true; } }
  return false;
}
function holdWatch(S, h) {
  const hi = S.holdInfo; if (!hi || !S.hold.on) return; hi.t += h;
  if (hi.mode === "push" && hi.t >= hi.dur) S.hold.fadeOut();
  if ((hi.mode === "trip" || hi.mode === "ride") && (touchesObstacle(S) || hi.t > hi.maxT)) S.hold.release();
}
function rideStart(S, mode, speed) {      // the rider stands stiff on the board while it rolls; let go when the board (or the rider) hits something
  S.board.asm.setMotion([speed, 0, 0], [0, 0, 0]); S.holdInfo = { mode, t: 0, dur: 0.18, q: { x: 0, y: 0, z: 0, w: 1 }, drive: null, maxT: 8 }; S.hold.engage();
}
function charAction(S, mode) {
  const c = S.cfg; if (!S.rd) return;
  if (mode === "trip" && c.stage === "flat") { setStage(c, "road"); touch(S); build(S); }   // (on the boxes stage the trip runs into the boxes)
  const orient = mode === "trip" ? "normal" : c.orientation, standing = orient === "normal", speed = mode === "trip" ? Math.max(c.speed, S.board ? 4 : 3) : c.speed;
  placeReady(S, S.board ? c.height : mode === "trip" || (mode === "push" && standing) ? 0.01 : c.height, orient);
  S.asm.setMotion([speed, 0, 0], [0, 0, -c.spin]); S.state = "running";
  if (S.board) { rideStart(S, mode === "push" ? "push" : mode === "trip" ? "trip" : "ride", speed); }
  else if (standing) { S.holdInfo = { mode, t: 0, dur: 0.18, q: ORIENT_Q("character", "normal"), drive: mode === "trip" ? speed : null, maxT: 4 }; S.hold.engage(); }
  if (mode === "push") { const cb = S.rd.bodies.chest.rb.worldCom(); S.rd.shove([c.push, c.push * 0.08, 0], [cb.x, cb.y + 0.08, cb.z]); }
}
function action(mode) { for (const S of active()) if (S.rd) charAction(S, mode); running = true; syncPanel(); setStatus(); }
function rebuildAll() { for (const S of active()) build(S); running = false; syncPanel(); setStatus(); }
function rebuild(S) { build(S); running = false; for (const o of active()) if (o !== S) placeReady(o); syncPanel(); setStatus(); }

// ---------------------------------------------------------------- readouts and status
function fmt(v, d = 1) { return v == null || !isFinite(v) ? "-" : v.toFixed(d); }
function renderReadouts() {
  const box = $("readouts"); box.textContent = ""; box.hidden = !compare;
  if (compare) for (const S of active()) {
    const r = S.r; if (!r) continue;
    const mk = (l, v, u) => el("div", { class: "v" }, el("span", { text: l }), el("em", {}, document.createTextNode(v), u ? el("u", { text: u }) : null));
    const done = r.restT != null;
    box.append(el("div", { class: "ro " + S.id.toLowerCase() }, el("div", { class: "tag mono" }, el("i"), document.createTextNode("Setup " + S.id + " · " + S.cfg.object + " on " + S.cfg.surface)),
      el("div", { class: "vals" }, mk(S.rd ? "Fastest part" : "Speed", fmt(r.speed, 2), "m/s"), S.rd ? mk("Impact", r.impact == null ? "-" : fmt(r.impact, 1), r.impact == null ? "" : "m/s") : mk("Bounce", r.bounce == null ? (r.hit && S.state === "running" ? "…" : "-") : fmt(r.bounce * 100, 1), r.bounce == null ? "" : "cm"), mk("Time to rest", done ? fmt(r.restT, 1) : "-", done ? "s" : ""), mk("Slid", r.hit ? fmt(r.slid, 2) : "-", r.hit ? "m" : ""))));
  }
  const S = cur(), r = S.r; if (!r || !ui.readsObj) return;
  const out = S.rd ? ui.readsChar : ui.readsObj, ok = (v) => (v == null || !isFinite(v) ? null : v);
  out.set("speed", ok(r.speed));
  if (S.rd) out.set("impact", ok(r.impact)); else out.set("bounce", r.bounce == null ? null : ok(r.bounce * 100));
  out.set("rest", r.restT != null ? ok(r.restT) : null); out.set("slid", r.hit ? ok(r.slid) : null);
}
function setStatus() {
  const parts = active().map((S) => (S.state === "running" ? (S.r && S.r.restT != null ? "at rest" : "running") : "ready"));
  const all = parts.every((p) => p === parts[0]) ? parts[0] : parts.join(" / ");
  $("status").innerHTML = "Physics sketch · <b>" + all + "</b>" + (timeScale !== 1 ? " · slow motion" : "");
  renderReadouts();
}

// ---------------------------------------------------------------- the panel
// Built with the lab's shared controls (shared/lab-ui.js, LabUI). Opened in the board's popup, the board lends its left column
// (LabHost contract, shared/README.md): the panel is built there with the board's own LabUI and this page's #panel is hidden,
// so the stage gets the whole width. Full screen (or in a tile): the panel is a card beside the stage.
const HOST = (() => { try { return (window.parent !== window && parent.LabHost && parent.LabHost.panel(window)) || null; } catch (_) { return null; } })();
const UI = HOST ? parent.LabUI : window.LabUI;
if (HOST) { document.documentElement.classList.add("hosted"); HOST.classList.remove("compact"); }   // (the default soft look: Jarek 03.12 preferred it to compact and bars)
const ui = {};
const cur = () => SETUPS[current], cfg = () => SETUPS[current].cfg;
function touch(S) { if (S.id === "B") S.untouched = false; }
let syncing = false;                                   // (a value set by syncPanel is not a change by hand)
const on = (fn) => (v) => { if (!syncing) fn(v); };
const matOpts = (list) => list.map((k) => [k, MATERIALS[k] ? MATERIALS[k].name : k]);
const setLabel = (ctl, t) => { const l = ctl.row.querySelector(".ui-label"); if (l) l.textContent = t; };
function build_panel() {
  let P;
  if (HOST) P = HOST;
  else { const box = $("panel"); box.textContent = ""; P = el("div", { class: "lab-ui soft lab-card", id: "card" }); box.append(P);
    P.append(el("div", { class: "phead" }, el("h1", { text: "Physics sketch" }), el("span", { text: "Rapier 0.19" }))); }
  // Compare at the top (the A / B tabs show only while comparing, so there is one row of tabs at a time); the actions are a bar stuck to the bottom
  ui.compare = UI.check(P, { label: "Compare two setups", value: false, onChange: on((v) => setCompare(v)) });
  ui.tabs = UI.tabs(P, { options: [["A", "Setup A"], ["B", "Setup B"]], value: "A", onChange: on((v) => pick(v)) });
  // a line under the main section (Compare, Setup A / B), edge to edge (Jarek 03.12)
  P.append(el("div", { role: "separator", style: "flex:none; height:1px; background:rgba(20,20,20,.09); margin:14px calc(-1 * var(--ui-pad, 24px)) 14px" }));

  // the settings in three small tabs (Jarek 03.12: "catalogue it into smaller pieces")
  let sec = "object"; try { sec = sessionStorage.getItem("ps.tab") || "object"; } catch (_) {}
  const pane = (k) => { const d = el("div", { "data-pane": k, style: "padding:14px 0 18px" }); P.append(d); return d; };
  ui.sec = UI.tabs(P, { options: [["object", "Object"], ["body", "Body"], ["drop", "Drop"]], value: sec, onChange: (v) => showPane(v) });
  const g1 = pane("object"), g3 = pane("body"), g4 = pane("drop");
  ui.panes = { object: g1, body: g3, drop: g4 };

  ui.object = UI.select(g1, { label: "Object", options: OBJECTS, value: "skateboard", onChange: on((v) => { const c = cfg(); c.object = v; c.orientation = "normal"; c.mass = c.friction = c.restitution = null; if (v === "ball" && !BODY_MATS.includes(c.material)) c.material = "rubber"; touch(cur()); rebuild(cur()); }) });
  ui.model = UI.select(g1, { label: "Model", options: Object.entries(MODELS).map(([k, m]) => [k, m.label]), value: "man", onChange: on((v) => { const c = cfg(); c.model = v; c.mass = null; touch(cur()); rebuild(cur()); }) });
  ui.board = UI.check(g1, { label: "Standing on a skateboard", value: false, onChange: on((v) => { const S = cur(); S.cfg.board = v; S.cfg.mass = null; touch(S); rebuild(S); }) });
  ui.material = UI.select(g1, { label: "Material", options: matOpts(BODY_MATS), value: "rubber", onChange: on((v) => { const c = cfg(); c.material = v; c.mass = c.friction = c.restitution = null; touch(cur()); rebuild(cur()); }) });
  ui.deck = UI.select(g1, { label: "Deck", options: matOpts(DECK_MATS), value: "maple", onChange: on((v) => { const c = cfg(); c.deck = v; c.mass = null; touch(cur()); rebuild(cur()); }) });
  ui.trucks = UI.select(g1, { label: "Trucks", options: matOpts(TRUCK_MATS), value: "aluminium", onChange: on((v) => { const c = cfg(); c.trucks = v; c.mass = null; touch(cur()); rebuild(cur()); }) });
  ui.wheels = UI.select(g1, { label: "Wheels", options: matOpts(WHEEL_MATS), value: "urethane-87a", onChange: on((v) => { const c = cfg(); c.wheels = v; c.mass = c.friction = c.restitution = null; touch(cur()); rebuild(cur()); }) });
  ui.surface = UI.select(g1, { label: "Surface", options: matOpts(SURFACES), value: "concrete", onChange: on((v) => { const c = cfg(); c.surface = v; c.friction = c.restitution = null; touch(cur()); rebuild(cur()); }) });
  ui.stage = UI.select(g1, { label: "Stage", options: STAGES, value: "road", onChange: on((v) => { const c = cfg(); setStage(c, v); if (v === "boxes") { if (c.speed < 3) c.speed = 4; c.height = 0.05; } touch(cur()); rebuild(cur()); }) });   // (boxes: it rolls in from the floor at a speed that reaches them; dropped from higher, a board loses most of its speed landing)

  // the body: mass, friction and restitution follow the materials (Auto) until moved by hand
  const massOpts = (min, max, step) => ({ label: "Mass", min, max, step, unit: "kg", auto: Math.min(max, Math.max(min, 1)),
    onInput: on((v) => { cfg().mass = v; touch(cur()); rebuild(cur()); }), onAuto: on(() => { cfg().mass = null; rebuild(cur()); }) });
  ui.massObj = UI.slider(g3, massOpts(0.05, 25, 0.05)); ui.massChar = UI.slider(g3, massOpts(20, 150, 1));
  ui.friction = UI.slider(g3, { label: "Friction", min: 0, max: 1.5, step: 0.01, auto: 0.5,
    onInput: on((v) => { cfg().friction = v; liveOverride(cur()); touch(cur()); }), onAuto: on(() => { cfg().friction = null; liveOverride(cur()); }) });
  ui.restitution = UI.slider(g3, { label: "Restitution", min: 0, max: 1, step: 0.01, auto: 0.5,
    onInput: on((v) => { cfg().restitution = v; liveOverride(cur()); touch(cur()); }), onAuto: on(() => { cfg().restitution = null; liveOverride(cur()); }) });
  ui.pair = UI.note(g3, "");

  const placeIfReady = () => { if (cur().state !== "running") placeReady(cur()); };
  ui.height = UI.slider(g4, { label: "Drop height", min: 0.05, max: 3, step: 0.05, unit: "m", value: 1, def: 1, reset: true, onInput: on((v) => { cfg().height = v; touch(cur()); placeIfReady(); }) });
  ui.speed = UI.slider(g4, { label: "Throw speed", min: 0, max: 10, step: 0.1, unit: "m/s", value: 0, def: 0, reset: true, onInput: on((v) => { cfg().speed = v; touch(cur()); }) });
  ui.spin = UI.slider(g4, { label: "Spin", min: -30, max: 30, step: 0.5, unit: "rad/s", value: 0, def: 0, reset: true, onInput: on((v) => { cfg().spin = v; touch(cur()); }) });
  ui.orientation = UI.select(g4, { label: "Orientation", options: ORIENT.skateboard.map((l, i) => [ORIENT_KEYS[i], l]), value: "normal", onChange: on((v) => { cfg().orientation = v; touch(cur()); placeIfReady(); }) });
  ui.assist = UI.check(g4, { label: "Assist: keep it level in the air", value: false, onChange: on((v) => { const S = cur(); S.cfg.assist = v; touch(S); if (S.state === "running") { if (v) S.assist.engage(); else S.assist.release(); } }) });
  ui.push = UI.slider(g4, { label: "Push", min: 50, max: 600, step: 10, unit: "N·s", value: 150, def: 150, reset: true, onInput: on((v) => { cfg().push = v; touch(cur()); }) });
  ui.tryActs = UI.actions(g4, [{ label: "Push", title: "Stand still, then a shove to the chest", onClick: () => action("push") }, { label: "Trip", title: "Run at the low rail and trip over it", onClick: () => action("trip") }]);
  ui.time = UI.select(g4, { label: "Time", options: [["1", "Real time"], ["0.25", "Slow motion (x0.25)"]], value: "1", onChange: (v) => { timeScale = +v; setStatus(); } });

  // the three resets (Jarek 03.12), each named for what it resets: one setting (its own Reset or Auto chip, or a double-click),
  // all settings (here, with Undo), the scene (Back to start, in the bar: the object goes back up, ready for another throw)
  // the readouts: under the tabs, in view whichever tab is open
  const g5 = UI.group(P, "Readouts", { open: true, key: "ps.g.reads" });
  ui.readsObj = UI.readouts(g5, [{ key: "speed", label: "Speed", unit: "m/s", decimals: 2 }, { key: "bounce", label: "Bounce", unit: "cm", decimals: 1 }, { key: "rest", label: "Time to rest", unit: "s", decimals: 1 }, { key: "slid", label: "Slid", unit: "m", decimals: 2 }]);
  ui.readsChar = UI.readouts(g5, [{ key: "speed", label: "Fastest part", unit: "m/s", decimals: 2 }, { key: "impact", label: "Impact", unit: "m/s", decimals: 1 }, { key: "rest", label: "Time to rest", unit: "s", decimals: 1 }, { key: "slid", label: "Slid", unit: "m", decimals: 2 }]);
  for (const r of [ui.readsObj, ui.readsChar]) r.row.style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";   // (four readouts as 2 x 2, not 3 + 1)
  // the actions (Jarek 03.12): a bar stuck to the bottom of the panel while it scrolls, the main one on the right; Space drops, R resets.
  // Styled inline: in the board's popup the panel lives in the board's page, where this page's CSS does not reach.
  // Reset all settings and Copy config: plain soft buttons side by side, at the end of the scrolling part, right above the bar (Jarek 03.12)
  ui.more = UI.actions(P, [{ label: "Reset all settings", title: "Every setting of this setup back to its default (the object stays)", onClick: () => resetSettings() }, { label: "Copy config", title: "Copy this setup as code", onClick: () => copyConfig() }]);
  ui.more.row.style.margin = "14px 0 4px";
  // the main actions: in the board's popup they go into the column's foot (LabHost.footer: outside the scrolling part, always at the bottom);
  // full screen, a bar stuck to the bottom of the card while it scrolls
  const FOOT = (() => { try { return (HOST && parent.LabHost.footer && parent.LabHost.footer(window)) || null; } catch (_) { return null; } })();
  ui.acts = UI.actions(FOOT || P, [{ label: "Back to start", title: "The object back up, ready for another throw (R)", onClick: () => reset() }, { label: "Drop", primary: true, title: "Drop from the start (Space)", onClick: () => drop() }]);
  ui.acts.row.style.flexWrap = "nowrap"; ui.acts.buttons[1].style.flex = "1.6 1 0";
  if (!FOOT) {
    Object.assign(ui.acts.row.style, { position: "sticky", bottom: "0", zIndex: "6", margin: "auto calc(-1 * var(--ui-pad, 24px)) 0", padding: "12px var(--ui-pad, 24px) 16px",
      background: "var(--ui-bg, #fff)", boxShadow: "0 -1px 0 var(--ui-line, rgba(20,20,20,.08))" });
    if (!HOST) { Object.assign(P.style, { display: "flex", flexDirection: "column" }); ui.acts.row.before(el("div", { style: "height:10px; flex:none" })); }   // (the card is a flex column: the bar takes the space left above it)
  }
  const keys = (e) => { const t = e.target, tag = t && t.tagName; if (e.ctrlKey || e.metaKey || e.altKey || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
    if (e.code === "Space" && !(t && t.closest && t.closest("button"))) { e.preventDefault(); drop(); } else if (e.key === "r" || e.key === "R") reset(); };
  window.addEventListener("keydown", keys); if (HOST) HOST.addEventListener("keydown", keys);   // (in the popup: keys pressed with the focus in the panel too)
  showPane(sec);
}
// every setting of the current setup back to its default; the object (and the model) stay. Undo in the toast.
function resetSettings() {
  const S = cur(), before = { ...S.cfg }, d = DEFAULT_CFG();
  S.cfg = { ...d, object: before.object, model: before.model, material: ["ball", "box", "cylinder"].includes(before.object) ? d.material : before.material };
  if (S.id === "B") S.cfg.surface = "ice";
  touch(S); rebuild(S);
  toast("Settings reset", "Undo", () => { S.cfg = before; rebuild(S); });
}
// the tabs swap their panes with the board's filter motion (LabUI.swap: the new pane slides in a little from the side of the tab, 0.42 s)
const PANES = ["object", "body", "drop"]; let paneNow = null;
function showPane(k) {
  const all = Object.values(ui.panes), dir = paneNow ? Math.sign(PANES.indexOf(k) - PANES.indexOf(paneNow)) || 1 : 1;
  if (UI.swap && paneNow) UI.swap(ui.panes[k], all, dir); else for (const [n, d] of Object.entries(ui.panes)) d.hidden = n !== k;
  paneNow = k; try { sessionStorage.setItem("ps.tab", k); } catch (_) {}
}
function liveOverride(S) { if (S.asm) S.asm.override = { friction: S.cfg.friction, restitution: S.cfg.restitution }; }
function pairFor(c) { return pairProps(mainMaterial(c), c.surface); }
// a slider that follows a value from the materials: shows it (Auto) or the value set by hand (override)
function autoVal(ctl, auto, over) { ctl.setAuto(auto); if (over != null) ctl.override(over); else if (!ctl.isAuto()) ctl.toAuto(); }
function syncPanel() {
  syncing = true;
  try {
    const S = cur(), c = S.cfg, o = c.object, isChar = o === "character";
    ui.tabs.set(current); UI.show(ui.tabs, compare); ui.compare.set(compare);
    ui.object.set(o);
    UI.show(ui.model, isChar); ui.model.set(c.model); UI.show(ui.board, isChar); ui.board.set(!!c.board);
    UI.show(ui.material, ["ball", "box", "cylinder"].includes(o)); ui.material.set(c.material);
    UI.show(ui.deck, o === "skateboard"); ui.deck.set(c.deck);
    UI.show(ui.trucks, o === "skateboard" || o === "truck"); setLabel(ui.trucks, o === "truck" ? "Material" : "Trucks"); ui.trucks.set(c.trucks);
    UI.show(ui.wheels, o === "skateboard" || o === "wheel"); setLabel(ui.wheels, o === "wheel" ? "Material" : "Wheels"); ui.wheels.set(c.wheels);
    ui.surface.set(c.surface); ui.stage.set(c.stage);
    const pr = pairFor(c), m = isChar ? ui.massChar : ui.massObj;
    UI.show(ui.massChar, isChar); UI.show(ui.massObj, !isChar);
    autoVal(m, S.autoMass ?? (S.asm ? S.asm.mass : 1), c.mass);
    autoVal(ui.friction, pr.friction, c.friction); autoVal(ui.restitution, pr.restitution, c.restitution);
    ui.height.set(c.height); ui.speed.set(c.speed); ui.spin.set(c.spin); ui.push.set(c.push);
    UI.show(ui.push, isChar); UI.show(ui.tryActs, isChar); UI.show(ui.assist, !isChar); ui.assist.set(c.assist);
    ui.orientation.options(ORIENT[o].map((l, i) => [ORIENT_KEYS[i], l])); ui.orientation.set(c.orientation);
    { const b = ui.orientation.row.querySelector("button"); if (b) b.disabled = isChar && !!c.board; }
    UI.show(ui.readsObj, !isChar); UI.show(ui.readsChar, isChar);   // (Jarek 03.12: nothing pops in, everything unfolds: always through UI.show)
    const src = pr.note.length > 120 ? pr.note.slice(0, 117) + "…" : pr.note;
    ui.pair.set(`<b>${MATERIALS[mainMaterial(c)].name}</b> on <b>${MATERIALS[c.surface].name}</b>: friction <b>${pr.friction.toFixed(2)}</b>, restitution <b>${pr.restitution.toFixed(2)}</b>, rolling <b>${pr.rolling.toFixed(4)}</b><br>${src}`);
  } finally { syncing = false; }
  renderReadouts();
}
function pick(id) { current = id; syncPanel(); }
function setCompare(on) {
  compare = on;
  if (on) { if (SETUPS.B.untouched) { SETUPS.B.cfg = { ...SETUPS.A.cfg, surface: SETUPS.A.cfg.surface === "ice" ? "concrete" : "ice" }; } build(SETUPS.B); current = "B"; } else { current = "A"; SETUPS.B.root.visible = false; }
  SETUPS.B.root.visible = on;
  for (const k of ["A", "B"]) SETUPS[k].root.position.z = compare ? (k === "A" ? -1.05 : 1.05) : 0;
  cam.dist = compare ? 7.2 : 5.4; running = false; for (const S of active()) placeReady(S); syncPanel(); setStatus();
}

// ---------------------------------------------------------------- copy config
function configText(id = current) {
  const S = SETUPS[id], c = S.cfg, pr = pairFor(c), mass = S.asm ? S.asm.mass : null, f = (v, d) => +(+v).toFixed(d);
  const mats = c.object === "character" ? `{ body: "human (${MODELS[c.model].label.toLowerCase()}, ragdoll)", surface: "${c.surface}" }` : c.object === "skateboard" ? `{ deck: "${c.deck}", trucks: "${c.trucks}", wheels: "${c.wheels}", surface: "${c.surface}" }` : c.object === "wheel" ? `{ wheel: "${c.wheels}", surface: "${c.surface}" }` : c.object === "truck" ? `{ truck: "${c.trucks}", surface: "${c.surface}" }` : `{ body: "${c.material}", surface: "${c.surface}" }`;
  return `// physics-sketch setup ${id}  (shared/physics, Rapier 0.19.3)
const setup = {
  object: "${c.object}",
  materials: ${mats},
  mass: ${f(mass, 3)},                  // kg${c.mass != null ? ", overridden" : c.object === "character" ? ", de Leva segment fractions" : ", from density x volume of the parts"}
  friction: ${f(c.friction ?? pr.friction, 3)},               // ${c.friction != null ? "overridden" : "pair " + MATERIALS[mainMaterial(c)].name + " on " + MATERIALS[c.surface].name + " (" + pr.from.friction + ")"}
  restitution: ${f(c.restitution ?? pr.restitution, 3)},
  rolling: ${f(pr.rolling, 4)},
  drop: { height: ${f(c.height, 2)}, speed: ${f(c.speed, 2)}, spin: ${f(c.spin, 2)}, orientation: "${c.orientation}" },   // m, m/s, rad/s${c.object === "character" ? "\n  push: " + f(c.push, 0) + ",                  // N*s on the chest (Push button)\n  onSkateboard: " + c.board + "," : ""}
  stage: "${c.stage}",                // road: ramp and rail; boxes: two piles of cardboard boxes; flat: open floor
  assist: ${c.assist},
};`;
}
function toast(t, act, fn) { const e = $("toast"); e.textContent = t; e.classList.toggle("act", !!act);
  if (act) { const b = el("button", { type: "button", text: act, onclick: () => { e.classList.remove("on"); fn(); } }); e.append(b); }
  e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), act ? 5000 : 1600); }
async function copyConfig() {
  const text = (compare ? configText("A") + "\n\n" + configText("B") : configText()); window.__lastCopy = text;
  try { await navigator.clipboard.writeText(text); toast("Config copied"); }
  catch (_) { const t = el("textarea", { style: "position:fixed;opacity:0" }); t.value = text; document.body.append(t); t.select(); try { document.execCommand("copy"); toast("Config copied"); } catch (e) { toast("Could not copy"); } t.remove(); }
  return text;
}

// ---------------------------------------------------------------- frame loop
let last = performance.now(), roTick = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (R && BARE && director.phase === "rew") rewindStep(dt);
  else {
    if (R && running && BARE) directBare(dt);
    if (R && running && director.phase !== "rew") for (const S of active()) if (S.state === "running") { S.pw.update(dt * timeScale); S.vis.follow(S.asm, S.tyres); followExtras(S); }
    if (R && running && DEMO && director.phase === "fwd") snap();
  }
  if (R) { const xs = active().map((S) => S.asm.root.rb.translation().x); const tx = xs.reduce((a, b) => a + b, 0) / xs.length; if (!cam.fixed) cam.tx += (tx - cam.tx) * Math.min(1, dt * 3);
    const ch = active().some((S) => S.rd), wantY = ch ? 0.75 : 0.15, k = ch ? 1.25 : 1; if (!cam.fixed) { cam.ty += (wantY - cam.ty) * Math.min(1, dt * 3); cam.k += (k - cam.k) * Math.min(1, dt * 3); }
    const fit = BARE ? 1 : Math.pow(Math.max(1, 1.6 / camera.aspect), 0.85);   // a narrow or portrait stage backs the camera off, so the lane still fits across
    const D = cam.dist * cam.k * fit, dxz = D * Math.cos(cam.el);
    camera.position.set(cam.tx + Math.sin(cam.az) * dxz * 0.6, cam.ty + 0.1 + D * Math.sin(cam.el), Math.cos(cam.az) * dxz); camera.lookAt(cam.tx, cam.ty, 0); guardLabels();
    sun.position.set(cam.tx - 2.5, 5, 3); sun.target.position.set(cam.tx, 0, 0); sun.target.updateMatrixWorld();
    if (now - roTick > 100) { roTick = now; setStatusLight(); } }
  renderer.render(scene, camera);
}
// the "0 m / 5 m" labels on the floor are hidden where they would sit under the readouts bar (compare mode puts a lane close to the camera)
const _lv = new THREE.Vector3();
function guardLabels() {
  const st = $("stage").getBoundingClientRect(), ro = $("readouts").getBoundingClientRect(), limit = (ro.height ? ro.top - st.top : st.height) - 8;
  for (const S of active()) if (S.lane) for (const o of S.lane.children) if (o.isSprite) { o.getWorldPosition(_lv); _lv.project(camera); o.visible = !BARE && (1 - _lv.y) / 2 * st.height < limit && Math.abs(_lv.x) < 1.2 && _lv.z < 1; }
}
function setStatusLight() { for (const S of active()) if (S.state === "running" && S.r && S.r.restT != null && S.restShown !== true) { S.restShown = true; setStatus(); } renderReadouts(); }

// ---------------------------------------------------------------- start
(async function start() {
  try {
    [R, ASSET] = await Promise.all([loadRapier(), loadBoard("../../shared/skate-assets/skateboard.glb"), loadCharacters("../../shared/physics/assets/")]);
    if (Q.has("surface")) SETUPS.A.cfg.surface = Q.get("surface"); if (Q.has("object")) SETUPS.A.cfg.object = Q.get("object");
    if (BARE) Object.assign(SETUPS.A.cfg, { object: "ball", material: "rubber", surface: "concrete", stage: "flat", obstacles: false, boxes: false, height: 0.5, speed: 4.5, spin: 6 });
    build_panel(); build(SETUPS.A); SETUPS.B.root.visible = false; syncPanel(); setStatus(); resize(); $("boot").remove();
  } catch (e) { $("boot").textContent = "Could not start: " + e.message; console.error(e); return; }
  requestAnimationFrame(frame); window.__psReady = true;
  if (BARE) {      // the camera is placed by the director; the loop: throw, one bounce, the stack bursts in slow motion, settle, again
    cam.fixed = true; drop();
    if (THUMB) { running = false; const S = SETUPS.A; S.pw.simulate(0.5); S.vis.follow(S.asm, S.tyres); followExtras(S); directCam(0.45); window.__ready = true; }   /* the still: the moment the stack bursts */
  }
})();

// test hooks (also handy in the console): deterministic, no rAF needed
window.__ps = {
  get ready() { return !!window.__psReady; }, SETUPS, cfg: (id = current) => SETUPS[id].cfg,
  set(id, patch) { Object.assign(SETUPS[id].cfg, patch); const S = SETUPS[id]; if (id === "B" && !compare) setCompare(true); build(S); syncPanel(); setStatus(); return S.cfg; },
  compare: (on) => setCompare(on), drop, reset, copyConfig, configText,
  sim(seconds) { for (const S of active()) if (S.state === "running") { S.pw.simulate(seconds); S.vis.follow(S.asm, S.tyres); followExtras(S); } setStatus(); renderReadouts(); },
  readouts() { const o = {}; for (const S of active()) { const r = S.r, p = S.asm.root.rb.translation(); o[S.id] = { speed: r.speed, bounce_cm: r.bounce == null ? null : r.bounce * 100, rest_s: r.restT, slid_m: r.hit ? r.slid : null, x: p.x, y: p.y, mass: S.asm.mass, upsideDown: S.asm.isUpsideDown(), lowest: S.asm.lowest() }; } return o; },
  pair: (id = current) => pairFor(SETUPS[id].cfg), cam, camera, action, stack: STACK, director, directCam, guardLabels, pause(on) { running = !on; },
};
