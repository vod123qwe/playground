// Seat Map · an A320 cabin as a phone app. From above it is a plan lit by its own reading lights; tap a seat for the essentials,
// then "Sit here" (or zoom all the way in) to sit in it and look around: the seat ahead, the bins, the window, the wing, day or night.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const THUMB = Q.has("thumb"), DEMO = Q.has("demo");
if (THUMB || DEMO) document.body.classList.add("bare");
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const hash = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- the cabin, in metres: x across (A side is −x), y up, z from the nose (−) to the tail (+)
const COLS = ["A", "B", "C", "D", "E", "F"], COLX = [-1.42, -0.95, -0.48, 0.48, 0.95, 1.42];
const ROWS = 30, EXIT_ROWS = [12, 13];
const pitchCm = (r) => (r === 1 ? 86 : EXIT_ROWS.includes(r) ? 86 : r <= 5 ? 79 : r <= 11 ? 76 : 74);
const rowZ = []; { let z = 2.45; for (let r = 1; r <= ROWS; r++) { rowZ[r] = z; z += pitchCm(r) / 100; } }
const CAB0 = -1.2, CAB1 = rowZ[ROWS] + 3.6, HALF = 1.98, WALL = 0.13, FUSE_CY = 0.95, EYE_Y = 1.17;
const NOSE = CAB0 - 5.6, TAIL = CAB1 + 10.5;
const ENGINE = [6.0, 10.4], ENGX = 5.75, WING = [8.6, 15.0], WINGTIP = 17.4, SPAN = 17.05;
const LAV_F = 0.75, LAV_R = rowZ[ROWS] + 1.55, DOORS = [1.5, rowZ[ROWS] + 2.8];
const lineX = (y) => Math.sqrt(Math.max(0, HALF * HALF - (y - FUSE_CY) ** 2)) - 0.14;   // the inner lining's half-width at height y
const WINDOWS = []; for (let z = 0.9; z < CAB1 - 1.4; z += 0.533) WINDOWS.push(z);
{ const z11 = rowZ[11] + 0.12; let k = 0; WINDOWS.forEach((w, i) => { if (Math.abs(w - z11) < Math.abs(WINDOWS[k] - z11)) k = i; }); WINDOWS.splice(k, 1); }

// ---------------------------------------------------------------- the seats and what each one is like
const SEATS = [];
for (let r = 1; r <= ROWS; r++) for (let c = 0; c < 6; c++) {
  const col = COLS[c], z = rowZ[r], x = COLX[c], win = c === 0 || c === 5, mid = c === 1 || c === 4;
  const extra = EXIT_ROWS.includes(r), front = r <= 3;
  let taken = hash(r * 7.31 + c * 1.77) < (extra ? 0.3 : front ? 0.5 : 0.44);
  if (r === 12 && c === 0) taken = false;
  const price = extra ? 29 : front ? 24 : mid ? 8 : r >= 27 ? 9 : 12;
  const head = z + 0.12;
  let near = 99; for (const w of WINDOWS) if (Math.abs(w - head) < Math.abs(near)) near = w - head;
  const window = !win ? null : Math.abs(near) < 0.15 ? "aligned" : Math.abs(near) < 0.3 ? (near < 0 ? "ahead" : "behind") : "none";
  const zone = z >= ENGINE[0] && z <= ENGINE[1] ? "engine" : z > ENGINE[1] && z <= WINGTIP - 0.6 ? "wing" : z > WINGTIP - 0.6 && z <= WINGTIP + 2 ? "behind" : "clear";
  const noise = z >= 5 && z <= 17 ? "loud" : z > rowZ[26] ? "busy" : z < 5 ? "quiet" : "calm";
  SEATS.push({ i: SEATS.length, r, c, col, id: `${r}${col}`, x, z, win, mid, extra, front, taken, price, pitch: pitchCm(r), width: mid ? 46.5 : 45.7,
    recline: r === 11 || r === 12 ? 0 : r === ROWS ? 5 : 10, window, zone, noise });
}
const FILTERS = { all: () => true, window: (s) => s.win && s.window !== "none", legroom: (s) => s.pitch >= 79, quiet: (s) => s.noise === "quiet" || s.noise === "calm" };
const FREE = SEATS.filter((s) => !s.taken).length;

// ---------------------------------------------------------------- renderer
const screen = $("screen"), canvas = $("cv");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: THUMB });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const BG = new THREE.Color("#0c0d10"); scene.background = BG.clone();
const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.55, 0.7); composer.addPass(bloom);
composer.addPass(new OutputPass());
let W = 1, H = 1;
function resize() { W = screen.clientWidth; H = screen.clientHeight; renderer.setSize(W, H, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(screen); resize();

const hemi = new THREE.HemisphereLight("#8c93a6", "#0a0a0c", 0.5); scene.add(hemi);
const moon = new THREE.DirectionalLight("#9fb2d6", 0.3); moon.position.set(-6, 14, -4); scene.add(moon);
const sun = new THREE.DirectionalLight("#fff4e2", 0); sun.position.set(-8, 6, 3); scene.add(sun);

const PLAN = new THREE.Group(), INSIDE = new THREE.Group(), OUTSIDE = new THREE.Group();   // plan-only; seat view only (cabin); seat view only (sky)
scene.add(PLAN, INSIDE, OUTSIDE); INSIDE.visible = OUTSIDE.visible = false;

// ---------------------------------------------------------------- helpers
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
function radialTex(stops, size = 128, noise = 0) {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d");
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  if (noise) { const d = g.getImageData(0, 0, size, size); for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] *= 1 - noise + Math.random() * noise; g.putImageData(d, 0, 0); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const GLOW = radialTex([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]], 64);
function label(text, { size = 0.3, color = "rgba(244,244,245,.4)", weight = 500 } = {}) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), px = 64, font = `${weight} ${px}px "Geist Mono", ui-monospace, Menlo, Consolas, monospace`;
  g.font = font; const w = Math.ceil(g.measureText(text).width) + 16; c.width = w; c.height = px + 16; g.font = font; g.fillStyle = color; g.textBaseline = "middle"; g.fillText(text, 8, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set((size * c.width) / c.height, size, 1); return s;
}
const flat = (shape, depth, bevel = 0) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 24 });
const shapeXZ = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); return s; };   // plan shapes in (x, z), extruded upwards
const up = (g) => g.rotateX(-Math.PI / 2);
const STROBES = [], NAVGLOW = [];

// ---------------------------------------------------------------- the airframe
// the fuselage seen from above: a blunt round nose, a long even cabin, a tail narrowing to the APU cone
const halfW = (z) => {
  if (z < CAB0) { const t = clamp((CAB0 - z) / (CAB0 - NOSE)); return HALF * Math.pow(1 - Math.pow(t, 2.4), 1 / 2.1); }
  if (z > CAB1) { const t = clamp((z - CAB1) / (TAIL - CAB1)); return 0.22 * t + HALF * Math.pow(Math.cos((t * Math.PI) / 2), 0.85) * (1 - 0.11 * t); }
  return HALF;
};
function outline(inset, z0 = NOSE, z1 = TAIL, n = 220) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const z = z0 + ((z1 - z0) * i) / n; pts.push([Math.max(0.02, halfW(z) - inset), z]); }
  for (let i = n; i >= 0; i--) { const z = z0 + ((z1 - z0) * i) / n; pts.push([-Math.max(0.02, halfW(z) - inset), z]); }
  return pts;
}
const SKIN_LIGHT = new THREE.Color("#c9ccd2"), SKIN = std("#c9ccd2", { roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide }), SKIN_DARK = std("#2a2c32", { roughness: 0.6, metalness: 0.3 });
{
  // plan: the cut-open shell (a ring to window height) and two clean outlines
  const outer = shapeXZ(outline(0)); outer.holes.push(new THREE.Path(outline(WALL, NOSE + 0.7, TAIL - 1.8).map(([x, z]) => new THREE.Vector2(x, -z))));
  PLAN.add(new THREE.Mesh(up(flat(outer, 1.15)), std("#1a1c21", { roughness: 0.6 })));
  const loop = (pts, y, op) => { const g = new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, y, z)));
    PLAN.add(new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: op }))); };
  loop(outline(0), 1.16, 0.16); loop(outline(WALL, NOSE + 0.7, TAIL - 1.8), 1.16, 0.07);
  // the floor and the aisle carpet
  scene.add(new THREE.Mesh(up(flat(shapeXZ(outline(WALL - 0.01, NOSE + 0.7, TAIL - 1.8)), 0.02)), std("#111216", { roughness: 0.95 })));
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(0.52, rowZ[ROWS] - 1.2).rotateX(-Math.PI / 2), std("#18191e", { roughness: 1 })); carpet.position.set(0, 0.025, (rowZ[ROWS] + 1.2) / 2 + 0.2); scene.add(carpet);

  // wings: A320 planform (straight inboard trailing edge, swept outboard), dihedral, sharklets, flap-track fairings, nav lights, engines
  const wingPts = [[1.7, WING[0]], [SPAN, WING[0] + (SPAN - HALF) * 0.47], [SPAN, WINGTIP], [6.3, WING[1]], [1.7, WING[1]]];
  for (const sd of [-1, 1]) {
    const g = new THREE.Group(); g.position.y = -0.72; g.rotation.z = sd * 0.085; scene.add(g);
    const pts = wingPts.map(([x, z]) => [sd * x, z]); if (sd < 0) pts.reverse();
    const wg = up(flat(shapeXZ(pts), 0.16, 0.05)); g.add(new THREE.Mesh(wg, SKIN));
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(wg, 35), new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.1 })));
    const tipLE = wingPts[1][1], sh = new THREE.Shape();
    [[tipLE + 0.2, 0], [WINGTIP, 0], [WINGTIP + 0.15, 2.3], [WINGTIP - 0.45, 2.35]].forEach(([z, y], i) => (i ? sh.lineTo(-z, y) : sh.moveTo(-z, y)));
    const shm = new THREE.Mesh(flat(sh, 0.06, 0.015).rotateY(Math.PI / 2), SKIN); shm.position.set(sd * (SPAN - 0.03), 0.16, 0); g.add(shm);
    for (const fx of [4.2, 8.6, 12.4]) { const z1 = WING[1] + (fx > 6.3 ? (fx - 6.3) * 0.37 : 0); const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 1.6, 4, 10).rotateX(Math.PI / 2), SKIN); c.position.set(sd * fx, -0.08, z1 - 0.2); g.add(c); }
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: sd < 0 ? "#ff3b3b" : "#3bff7a" })); nav.position.set(sd * (SPAN + 0.02), 0.12, WINGTIP - 1.0); g.add(nav);
    const ng = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: sd < 0 ? "#ff4a4a" : "#4aff8a", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
    ng.scale.setScalar(1.6); ng.position.copy(nav.position); g.add(ng); NAVGLOW.push(ng);
    const strobe = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    strobe.scale.setScalar(3); strobe.position.set(sd * (SPAN + 0.02), 0.12, WINGTIP - 0.6); g.add(strobe); STROBES.push(strobe);
    const prof = [[0.78, 0.02], [0.9, -0.02], [0.99, 0.12], [1.02, 0.6], [1.0, 1.8], [0.93, 3.0], [0.8, 3.7], [0.7, 4.0], [0.64, 3.98]].map(([r, y]) => new THREE.Vector2(r, y));
    const en = new THREE.Group(); en.position.set(sd * ENGX, -0.95, ENGINE[0]); g.add(en);
    en.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48).rotateX(Math.PI / 2), SKIN));
    const fan = new THREE.Mesh(new THREE.CircleGeometry(0.8, 40).rotateY(Math.PI), std("#0d0e11", { roughness: 0.5, metalness: 0.6 })); fan.position.z = 0.35; en.add(fan);
    const spin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 24).rotateX(-Math.PI / 2), SKIN_DARK); spin.position.z = 0.15; en.add(spin);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 32).rotateX(Math.PI / 2), SKIN_DARK); cone.position.z = 4.5; en.add(cone);
    const pyl = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.85, 3.6, 2, 0.08), SKIN); pyl.position.set(0, 0.95, 2.6); en.add(pyl);
  }
  // tail: swept horizontal stabilisers and the fin (thin and tall, it shows when the plan is tilted)
  const stab = [[0.2, CAB1 + 4.6], [6.2, CAB1 + 8.0], [6.2, CAB1 + 9.2], [0.2, CAB1 + 8.4]];
  for (const sd of [-1, 1]) { const p = stab.map(([x, z]) => [sd * x, z]); if (sd < 0) p.reverse(); const m = new THREE.Mesh(up(flat(shapeXZ(p), 0.1, 0.04)), SKIN); m.position.y = 0.6; scene.add(m); }
  const fin = new THREE.Shape(); [[CAB1 + 3.0, 0], [CAB1 + 8.9, 0], [CAB1 + 10.0, 6.0], [CAB1 + 8.3, 6.0]].forEach(([z, y], i) => (i ? fin.lineTo(-z, y) : fin.moveTo(-z, y)));
  const fm = new THREE.Mesh(flat(fin, 0.28, 0.06).rotateY(Math.PI / 2), SKIN); fm.position.set(-0.14, 2.5, 0); scene.add(fm);
  // cockpit: two seats, a glare shield, the screens
  for (const sd of [-1, 1]) {
    const s = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.5, 0.56, 3, 0.1), std("#2a2c32")); s.position.set(sd * 0.52, 0.35, CAB0 - 2.3); scene.add(s);
    for (const k of [0, 1]) { const scr = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.2), new THREE.MeshBasicMaterial({ color: k ? "#9fd0ff" : "#ffd29a" })); scr.position.set(sd * (0.32 + k * 0.32), 0.95, CAB0 - 3.15); scene.add(scr); }
  }
  const shield = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.1, 0.36, 3, 0.04), std("#1c1d22")); shield.position.set(0, 1.05, CAB0 - 3.35); scene.add(shield);
  // galleys and lavatories, full height (labelled on the plan)
  const blk = std("#25272c", { roughness: 0.7 });
  const box = (w, d, x, z, txt) => { const b = new THREE.Mesh(new RoundedBoxGeometry(w, 2.0, d, 3, 0.06), blk); b.position.set(x, 1.0, z); scene.add(b);
    if (txt) { const l = label(txt, { size: 0.24 }); l.position.set(x, 2.15, z); PLAN.add(l); } };
  box(1.15, 1.0, -1.2, LAV_F, "WC"); box(1.3, 1.2, 1.15, LAV_F - 0.1, "GALLEY");
  box(1.0, 1.0, -1.25, LAV_R, "WC"); box(1.0, 1.0, 1.25, LAV_R, "WC"); box(3.4, 1.0, 0, LAV_R + 2.6, "GALLEY");
  const mark = (z, txt, col) => { for (const sd of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.8), new THREE.MeshBasicMaterial({ color: col, transparent: true })); b.position.set(sd * (HALF + 0.01), 1.17, z); PLAN.add(b);
    const l = label(txt, { size: 0.2, color: col }); l.position.set(sd * (HALF + 0.72), 1.2, z); PLAN.add(l); } };
  for (const z of DOORS) mark(z, "DOOR", "rgba(244,244,245,.38)");
  for (const r of EXIT_ROWS) mark(rowZ[r] - 0.25, "EXIT", "#7fe3b9");
}

// ---------------------------------------------------------------- the inside, for the seat view: lining with windows, bins, ceiling, cove light
const LINING = std("#d7d8dc", { roughness: 0.75, side: THREE.DoubleSide });
const BINMAT = std("#e2e3e6", { roughness: 0.55, transparent: true, side: THREE.DoubleSide });
const CEIL = std("#d9dadd", { roughness: 0.8, side: THREE.DoubleSide, transparent: true });
let coveMat;
{
  const z0 = CAB0 + 0.5, z1 = CAB1 - 0.8, L = z1 - z0;
  const bend = (g, sd, toZ) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), y = p.getY(i); p.setXYZ(i, sd * lineX(y), y, toZ(u)); } g.computeVertexNormals(); return g; };
  for (const sd of [-1, 1]) {
    const parts = [];
    const strip = (ya, yb, n) => { const g = new THREE.PlaneGeometry(L, yb - ya, 1, n); g.translate(L / 2, (ya + yb) / 2, 0); return bend(g, sd, (u) => z0 + u); };
    parts.push(strip(0.04, 0.84, 8));
    const band = new THREE.Shape([new THREE.Vector2(0, 0.84), new THREE.Vector2(L, 0.84), new THREE.Vector2(L, 1.32), new THREE.Vector2(0, 1.32)]);
    for (const wz of WINDOWS) { if (wz < z0 + 0.2 || wz > z1 - 0.2) continue; const h = new THREE.Path(), u = wz - z0, w = 0.12, hh = 0.17, r = 0.1;
      h.moveTo(u - w + r, 1.07 - hh); h.lineTo(u + w - r, 1.07 - hh); h.quadraticCurveTo(u + w, 1.07 - hh, u + w, 1.07 - hh + r); h.lineTo(u + w, 1.07 + hh - r); h.quadraticCurveTo(u + w, 1.07 + hh, u + w - r, 1.07 + hh);
      h.lineTo(u - w + r, 1.07 + hh); h.quadraticCurveTo(u - w, 1.07 + hh, u - w, 1.07 + hh - r); h.lineTo(u - w, 1.07 - hh + r); h.quadraticCurveTo(u - w, 1.07 - hh, u - w + r, 1.07 - hh); band.holes.push(h); }
    parts.push(bend(new THREE.ShapeGeometry(band, 6), sd, (u) => z0 + u));
    parts.push(strip(1.32, 1.82, 5));
    INSIDE.add(new THREE.Mesh(mergeGeometries(parts.map((g) => g.toNonIndexed())), LINING));
    // overhead bins: an extruded profile, with a seam every 1.5 m
    const prof = new THREE.Shape(); [[0.9, 1.62], [1.64, 1.6], [1.68, 1.76], [1.5, 2.06], [1.06, 2.09], [0.86, 1.92]].forEach(([x, y], i) => (i ? prof.lineTo(sd * x, y) : prof.moveTo(sd * x, y)));
    const bins = new THREE.Mesh(flat(prof, L, 0.015), BINMAT); bins.position.z = z0; INSIDE.add(bins);
    const seam = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.3, 0.012), std("#9fa2a8"), Math.ceil(L / 1.52));
    for (let k = 0; k < seam.count; k++) seam.setMatrixAt(k, new THREE.Matrix4().makeTranslation(sd * 0.87, 1.77, z0 + k * 1.52)); INSIDE.add(seam);
    // passenger service unit under the bins
    const psu = new THREE.Mesh(new THREE.PlaneGeometry(0.72, L).rotateX(Math.PI / 2), std("#bfc1c6", { roughness: 0.7, side: THREE.DoubleSide })); psu.position.set(sd * 1.27, 1.6, z0 + L / 2); INSIDE.add(psu);
  }
  // the ceiling, gently curved, and a cove of light along each edge
  const cg = new THREE.PlaneGeometry(2.2, L, 14, 1).rotateX(-Math.PI / 2); const p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, 2.2 - x * x * 0.06); } cg.computeVertexNormals();
  const ceil = new THREE.Mesh(cg, CEIL); ceil.position.set(0, 0, z0 + L / 2); INSIDE.add(ceil);
  coveMat = new THREE.MeshBasicMaterial({ color: "#6f78ff" });
  for (const sd of [-1, 1]) { const cv = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, L), coveMat); cv.position.set(sd * 1.1, 2.09, z0 + L / 2); INSIDE.add(cv); }
  // window frames (one instanced reveal per window) and the bulkhead panels
  const fr = new THREE.Shape(); fr.absarc(0, 0.06, 0.17, 0, Math.PI, false); fr.absarc(0, -0.06, 0.17, Math.PI, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0.05, 0.12, 0, Math.PI, false); hole.absarc(0, -0.05, 0.12, Math.PI, Math.PI * 2, false); fr.holes.push(hole);
  const frG = flat(fr, 0.07, 0.012);
  const frames = new THREE.InstancedMesh(frG, std("#c7c9ce", { roughness: 0.6 }), WINDOWS.length * 2); let k = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (const wz of WINDOWS) for (const sd of [-1, 1]) { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sd * Math.PI / 2); m.compose(new THREE.Vector3(sd * (lineX(1.07) - 0.01), 1.07, wz), q, new THREE.Vector3(1, 1, 1)); frames.setMatrixAt(k++, m); }
  INSIDE.add(frames);
  for (const [z, face] of [[rowZ[1] - 0.5, 1], [LAV_R - 0.6, -1]]) for (const sd of [-1, 1]) {
    const b = new THREE.Mesh(new RoundedBoxGeometry(1.25, 1.95, 0.06, 2, 0.02), LINING); b.position.set(sd * 1.05, 0.98, z); INSIDE.add(b);
  }
}

// ---------------------------------------------------------------- outside, for the seat view: sky, clouds or the lights of a city far below
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uDay: { value: 0 }, uSun: { value: new THREE.Vector3(-0.7, 0.35, 0.25).normalize() } },
  vertexShader: "varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: /* glsl */`uniform float uDay; uniform vec3 uSun; varying vec3 vD;
    float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    void main() { float y = vD.y;
      vec3 dTop = vec3(.1, .3, .7), dHor = vec3(.58, .73, .9), nTop = vec3(.008, .012, .03), nHor = vec3(.06, .08, .16);
      vec3 c = mix(mix(nHor, nTop, smoothstep(0., .5, y)), mix(dHor, dTop, smoothstep(0., .6, y)), uDay);
      float s = max(dot(vD, uSun), 0.); c += uDay * (pow(s, 600.) * 8. + pow(s, 8.) * .25) * vec3(1., .95, .85);
      vec3 q = floor(vD * 420.); float st = step(.9975, h(q)) * smoothstep(0., .15, y) * (1. - uDay);
      c += st * (.5 + .5 * h(q + 3.));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), skyMat); sky.renderOrder = -10; OUTSIDE.add(sky);
const deckMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uDay: { value: 0 }, uTime: { value: 0 } },
  vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: /* glsl */`uniform float uDay, uTime; varying vec2 vP;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p *= 2.03; a *= .5; } return s; }
    void main() { vec2 p = vP / 2600. + vec2(0., uTime * .004); float d = length(vP) / 30000.;
      float cl = smoothstep(.45, .75, fbm(p * 1.4));
      vec3 ground = vec3(.32, .38, .45); vec3 day = mix(ground, vec3(1.), cl);
      vec2 g = vP / 140.; vec2 gi = floor(g); float town = smoothstep(.62, .8, fbm(gi / 40.)); float dots = step(.86 - town * .25, h(gi)) * town;
      vec3 night = vec3(1., .72, .38) * dots * 1.6 + vec3(.01, .015, .03) + vec3(.05) * cl * .3;
      vec3 c = mix(night, day, uDay);
      float fade = 1. - smoothstep(.25, .95, d);
      gl_FragColor = vec4(c, fade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const deck = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), deckMat); deck.position.y = -2600; deck.renderOrder = -9; OUTSIDE.add(deck);

// ---------------------------------------------------------------- seats: frame, headrest cover, armrests; passengers in the taken ones
const seatGeo = (() => {
  const pan = new RoundedBoxGeometry(0.44, 0.12, 0.46, 3, 0.05).translate(0, 0.42, -0.03);
  const back = new RoundedBoxGeometry(0.44, 0.76, 0.1, 3, 0.045).rotateX(-0.17).translate(0, 0.83, 0.24);
  const tray = new RoundedBoxGeometry(0.36, 0.3, 0.02, 2, 0.008).rotateX(-0.17).translate(0, 0.84, 0.305);
  const legs = [-0.16, 0.16].map((x) => new THREE.BoxGeometry(0.035, 0.36, 0.34).translate(x, 0.18, 0).toNonIndexed());
  return mergeGeometries([pan, back, tray, ...legs]);
})();
const headGeo = new RoundedBoxGeometry(0.38, 0.2, 0.035, 2, 0.012).rotateX(-0.17).translate(0, 1.08, 0.185);
const seats = new THREE.InstancedMesh(seatGeo, std("#ffffff", { roughness: 0.62 }), SEATS.length);
const covers = new THREE.InstancedMesh(headGeo, std("#a9aeb6", { roughness: 0.9 }), SEATS.length);
const M = new THREE.Matrix4(), C = new THREE.Color();
SEATS.forEach((s) => { M.makeTranslation(s.x, 0, s.z); seats.setMatrixAt(s.i, M); covers.setMatrixAt(s.i, M); });
scene.add(seats, covers);
const arms = new THREE.InstancedMesh(new RoundedBoxGeometry(0.05, 0.06, 0.42, 2, 0.02), std("#3a3d44", { roughness: 0.6 }), ROWS * 8); { let k = 0;
  for (let r = 1; r <= ROWS; r++) for (const sd of [-1, 1]) for (let j = 0; j < 4; j++) { M.makeTranslation(sd * (0.25 + j * 0.47 - 0.005), 0.6, rowZ[r] + 0.01); arms.setMatrixAt(k++, M); } }
scene.add(arms);
const takenSeats = SEATS.filter((s) => s.taken);
const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 18, 14).scale(1, 1.12, 1.15), std("#2c2e34", { roughness: 0.7 }), takenSeats.length);
const bodies = new THREE.InstancedMesh(new RoundedBoxGeometry(0.42, 0.34, 0.24, 3, 0.1), std("#ffffff", { roughness: 0.9 }), takenSeats.length);
const CLOTH = ["#2d3038", "#3b2f2f", "#26313a", "#3a3a30", "#4a4f58", "#2a2a2e"];
takenSeats.forEach((s, k) => {
  M.makeTranslation(s.x + (hash(s.i) - 0.5) * 0.05, 1.14, s.z + 0.1); heads.setMatrixAt(k, M);
  M.makeTranslation(s.x, 0.86, s.z + 0.1); bodies.setMatrixAt(k, M); bodies.setColorAt(k, C.set(CLOTH[Math.floor(hash(s.i * 3) * CLOTH.length)]));
});
scene.add(heads, bodies);
const selSeat = new THREE.Mesh(seatGeo, std("#7fe3b9", { emissive: "#3fbf8c", emissiveIntensity: 0.55, roughness: 0.4 })); selSeat.visible = false; scene.add(selSeat);
for (let r = 1; r <= ROWS; r++) { const l = label(String(r), { size: 0.2 }); l.position.set(0, 0.35, rowZ[r]); PLAN.add(l); }
COLS.forEach((c, i) => { const l = label(c, { size: 0.24 }); l.position.set(COLX[i], 1.2, rowZ[1] - 0.75); PLAN.add(l); });

const COL = { free: new THREE.Color("#5d626d"), taken: new THREE.Color("#25272c"), extra: new THREE.Color("#7a3540"), hover: new THREE.Color("#8a909c"), dim: new THREE.Color("#18191d"), cabin: new THREE.Color("#454b57") };
let filter = "all", hovered = -1, selected = -1, seatView = 0;
function paintSeats() {
  for (const s of SEATS) {
    let c = s.taken ? COL.taken : s.extra ? COL.extra : COL.free;
    if (paintSeats.inside) c = s.extra ? COL.extra : COL.cabin;
    else if (!s.taken && filter !== "all" && !FILTERS[filter](s)) c = COL.dim;
    C.copy(c); if (s.i === hovered && !s.taken && !paintSeats.inside) C.lerp(COL.hover, 0.6); seats.setColorAt(s.i, C);
  }
  seats.instanceColor.needsUpdate = true;
}
paintSeats();

// ---------------------------------------------------------------- the lights: reading lamps down the cabin, a haze around each, dust floating in them
const LAMP_Z = []; for (let r = 1; r <= ROWS; r += 2) LAMP_Z.push(rowZ[r] + 0.1);
const lampDot = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffe2b8" }), LAMP_Z.length * 2);
{ let k = 0; for (const z of LAMP_Z) for (const sd of [-1, 1]) { M.makeTranslation(sd * 0.95, 1.59, z); lampDot.setMatrixAt(k++, M); } }
scene.add(lampDot);
const cabinLights = []; for (let i = 0; i < LAMP_Z.length; i += 2) { const p = new THREE.PointLight("#ffd29a", 3.2, 5.5, 1.6); p.position.set(0, 1.85, LAMP_Z[i]); scene.add(p); cabinLights.push(p); }
const pathG = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.01, 0.1), new THREE.MeshBasicMaterial({ color: "#ffcf8a" }), Math.floor(CAB1 / 0.6) * 2);
{ let k = 0; for (let z = 0.4; z < CAB1 - 0.2 && k < pathG.count - 1; z += 0.6) for (const sd of [-1, 1]) { M.makeTranslation(sd * 0.27, 0.04, z); pathG.setMatrixAt(k++, M); } }
scene.add(pathG);
const hazeTex = radialTex([[0, "rgba(255,214,160,.55)"], [0.35, "rgba(255,200,140,.18)"], [1, "rgba(255,190,130,0)"]], 128, 0.35);
const hazes = [];
for (const z of LAMP_Z) for (const sd of [-1, 1]) {
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: hazeTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.2 }));
  h.position.set(sd * 0.95, 1.4, z); h.scale.setScalar(1.15 + hash(z * sd) * 0.3); h.userData.ph = hash(z * 3 + sd) * 9; scene.add(h); hazes.push(h);
}
const DUST = 1000, dpos = new Float32Array(DUST * 3), dseed = new Float32Array(DUST);
for (let i = 0; i < DUST; i++) { dpos[i * 3] = (Math.random() - 0.5) * 3.4; dpos[i * 3 + 1] = 0.5 + Math.random() * 1.3; dpos[i * 3 + 2] = Math.random() * (CAB1 - 0.5); dseed[i] = Math.random(); }
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3)); dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(dseed, 1));
const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uPx: { value: H }, uZ0: { value: LAMP_Z[0] }, uP: { value: LAMP_Z[1] - LAMP_Z[0] }, uK: { value: 1 } },
  vertexShader: /* glsl */`attribute float aSeed; uniform float uTime, uPx, uZ0, uP, uK; varying float vA;
    void main() { vec3 p = position;
      p.x += sin(uTime * .21 + aSeed * 40.) * .12; p.y += sin(uTime * .17 + aSeed * 23.) * .09; p.z += sin(uTime * .13 + aSeed * 31.) * .15;
      float lz = pow(.5 + .5 * cos(6.2832 * (p.z - uZ0) / uP), 5.);
      float lx = exp(-pow(abs(p.x) - .95, 2.) * 3.);
      vA = uK * lz * lx * (.35 + .65 * fract(aSeed * 7.3)) * (.6 + .4 * sin(uTime * 1.3 + aSeed * 50.));
      vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = min((.018 + .02 * aSeed) * uPx / -mv.z * 1.8, 5.); }`,
  fragmentShader: /* glsl */`varying float vA; void main() { float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., 0., r) * vA; if (a < .004) discard; gl_FragColor = vec4(1., .86, .66, a); }` });
scene.add(new THREE.Points(dustGeo, dustMat));
const spot = new THREE.SpotLight("#ffe1b0", 0, 4, 0.42, 0.6, 1.2); scene.add(spot, spot.target);
const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uTime: { value: 0 } },
  vertexShader: "varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: /* glsl */`uniform float uK, uTime; varying vec2 vUv; varying vec3 vP;
    void main() { float edge = 1. - abs(fract(vUv.x * 2.) - .5) * 2.; float n = .75 + .25 * sin(vP.y * 9. + uTime * .8 + vUv.x * 20.);
      gl_FragColor = vec4(1., .86, .62, uK * .16 * pow(vUv.y, 1.2) * (.4 + .6 * edge) * n); }` });
const beam = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 32, 1, true), beamMat); beam.visible = false; scene.add(beam);

// ---------------------------------------------------------------- day and night (the plan is always night; the seat view can switch)
const ENV = { k: 0, goal: 0 };
function applyEnv() {
  const k = ENV.k, inside = seatView > 0.5;
  skyMat.uniforms.uDay.value = k; deckMat.uniforms.uDay.value = k;
  hemi.intensity = inside ? lerp(0.6, 1.25, k) : 0.5; hemi.color.set(k > 0.5 && inside ? "#cfe0ff" : "#8c93a6"); hemi.groundColor.set(inside ? "#3b3e45" : "#0a0a0c");
  sun.intensity = inside ? 3.2 * k : 0; moon.intensity = inside ? 0.35 * (1 - k) : 0.3;
  cabinLights.forEach((l) => { l.intensity = inside ? lerp(2.6, 0.6, k) : 3.2; });
  coveMat.color.set("#6f78ff").lerp(new THREE.Color("#f2f2f2"), k).multiplyScalar(lerp(0.75, 0.55, k));
  hazes.forEach((h) => { h.visible = !inside || k < 0.5; });
  dustMat.uniforms.uK.value = inside ? lerp(0.7, 0.25, k) : 1;
  bloom.strength = inside ? lerp(0.45, 0.18, k) : 0.6; bloom.threshold = inside ? lerp(0.75, 0.9, k) : 0.7;
  renderer.toneMappingExposure = inside ? lerp(1.15, 0.95, k) : 1.05;
  NAVGLOW.forEach((g) => { g.material.opacity = 0.7 * (1 - k * 0.8); });
  SKIN.color.set("#1e2025").lerp(SKIN_LIGHT, clamp(seatView * 1.4 - 0.2)); SKIN.roughness = lerp(0.6, 0.42, seatView);
}

// ---------------------------------------------------------------- the plan camera: target on the floor, distance, tilt (0 = straight down), turn
const VIEW0 = { x: 0, z: 6.5, d: 36, tilt: 0.22, yaw: 0 };
const goal = { ...VIEW0 }, cur = { ...VIEW0 }; let overview = { ...VIEW0 };
const LIM = { x: [-9, 9], z: [NOSE, TAIL], d: [5, 80], tilt: [0, 0.8], yaw: [-0.7, 0.7] };
const lim = (o) => { for (const k in LIM) o[k] = clamp(o[k], LIM[k][0], LIM[k][1]); };
const visH = (d) => 2 * d * Math.tan(THREE.MathUtils.degToRad(15));
const Y = new THREE.Vector3(0, 1, 0);
function planPose(s, out) {
  const off = new THREE.Vector3(0, s.d * Math.cos(s.tilt), s.d * Math.sin(s.tilt)).applyAxisAngle(Y, s.yaw);
  out.position.set(s.x + off.x, off.y, s.z + off.z); out.up.set(0, 0, -1).applyAxisAngle(Y, s.yaw); out.lookAt(s.x, 0, s.z);
}
// the seat view: yaw (+ = left), pitch (+ = up), field of view
const fp = { seat: null, yaw: 0, pitch: -0.05, fov: 70, gy: 0, gp: -0.05, gf: 70 };
function fpvPose(out) {
  const s = fp.seat, dir = new THREE.Vector3(-Math.sin(fp.yaw) * Math.cos(fp.pitch), Math.sin(fp.pitch), -Math.cos(fp.yaw) * Math.cos(fp.pitch));
  out.position.set(s.x * 0.93, EYE_Y, s.z + 0.1); out.up.set(0, 1, 0); out.lookAt(out.position.clone().add(dir));
}
const ghost = new THREE.PerspectiveCamera();
let mode = "plan", tw = null;   // mode: plan | in (flying in) | seat | out (flying out)

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(Y, 0);
function toNdc(e) { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
function pickSeat(e) { toNdc(e); ray.setFromCamera(ndc, cam); const h = ray.intersectObject(seats, false)[0]; return h ? h.instanceId : -1; }
function groundAt(e) { if (e) toNdc(e); else ndc.set(0, 0); ray.setFromCamera(ndc, cam); const p = new THREE.Vector3(); return ray.ray.intersectPlane(ground, p) ? p : null; }

// ---------------------------------------------------------------- gestures
const pts = new Map(); let gest = null, vel = { x: 0, z: 0 }, lastTap = 0, sitPush = 0, standPush = 0, hintT = 0;
function panBy(dx, dy) {
  const k = visH(cur.d) / H, c = Math.cos(cur.yaw), s = Math.sin(cur.yaw), fy = 1 / Math.max(0.55, Math.cos(cur.tilt));
  const wx = -dx * k, wz = -dy * k * fy, mx = wx * c + wz * s, mz = -wx * s + wz * c;
  goal.x += mx; goal.z += mz; cur.x += mx; cur.z += mz; lim(goal); vel = { x: mx, z: mz };
}
function zoomAt(f, e) {
  if (mode === "seat") { fp.gf = clamp(fp.gf * f, 45, 104); if (f > 1 && fp.gf >= 104) { standPush += f - 1; if (standPush > 0.25) stand(); } else standPush = 0; return; }
  if (mode !== "plan") return;
  const atMin = goal.d <= LIM.d[0] + 0.01;
  if (f < 1 && atMin) { sitPush += 1 - f; showZoomHint(); if (sitPush > 0.3) { sitPush = 0; sitNearest(); } return; }
  sitPush = 0;
  const p = e ? groundAt(e) : null, d0 = goal.d; goal.d = clamp(goal.d * f, LIM.d[0], LIM.d[1]);
  if (p) { const k = goal.d / d0; goal.x = p.x + (goal.x - p.x) * k; goal.z = p.z + (goal.z - p.z) * k; }
  lim(goal); if (selected < 0) overview = { ...goal };
  if (goal.d <= LIM.d[0] + 0.01) showZoomHint();
}
function showZoomHint() { $("zoomhint").classList.add("on"); clearTimeout(hintT); hintT = setTimeout(() => $("zoomhint").classList.remove("on"), 1400); }
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  if (pts.size === 1) gest = { mode: mode === "seat" ? "look" : e.shiftKey || e.button === 2 ? "orbit" : "pan", moved: 0 };
  else if (pts.size === 2) { const [a, b] = [...pts.values()]; gest = { mode: "pinch", moved: 99, dist: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
  vel = { x: 0, z: 0 }; canvas.classList.add("drag"); closeTip();
});
canvas.addEventListener("pointermove", (e) => {
  const p = pts.get(e.pointerId);
  if (!p) { if (e.pointerType === "mouse" && mode === "plan") { const i = pickSeat(e); const ok = i >= 0 && !SEATS[i].taken ? i : -1; if (ok !== hovered) { hovered = ok; paintSeats(); } canvas.classList.toggle("hover", ok >= 0); } return; }
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (!gest) return;
  gest.moved += Math.abs(dx) + Math.abs(dy);
  if (gest.mode === "look") { const k = 0.0042 * (fp.fov / 92); fp.gy = clamp(fp.gy + dx * k, -2.5, 2.5); fp.gp = clamp(fp.gp + dy * k, -1.05, 0.75); if (gest.moved > 6) $("fpvHint").classList.add("gone"); }
  else if (mode !== "plan") return;
  else if (gest.mode === "pan" && gest.moved > 4) panBy(dx, dy);
  else if (gest.mode === "orbit") { goal.yaw -= dx * 0.005; goal.tilt -= dy * 0.004; lim(goal); if (selected < 0) overview = { ...goal }; }
  else if (gest.mode === "pinch" && pts.size >= 2) {
    const [a, b] = [...pts.values()], dist = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    zoomAt(gest.dist / dist);
    let da = ang - gest.ang; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
    goal.yaw += da; const dyc = cy - gest.cy;
    if (Math.abs(dist - gest.dist) < 2) goal.tilt -= dyc * 0.004; else panBy(cx - gest.cx, dyc);
    Object.assign(gest, { dist, ang, cx, cy }); lim(goal); if (selected < 0) overview = { ...goal };
  }
  if (mode === "seat" && gest.mode === "pinch" && pts.size >= 2) { const [a, b] = [...pts.values()], dist = Math.hypot(a.x - b.x, a.y - b.y); zoomAt(gest.dist / dist); gest.dist = dist; }
});
const lift = (e) => {
  const p = pts.get(e.pointerId); pts.delete(e.pointerId); canvas.classList.remove("drag");
  if (!p || !gest) return;
  const tap = gest.mode !== "pinch" && gest.moved < 6 && performance.now() - p.t < 450;
  if (pts.size === 0) { if (gest.mode === "pan" && !tap && selected < 0) overview = { ...goal }; gest = null; }
  if (!tap || mode !== "plan") return;
  const now = performance.now(), i = pickSeat(e);
  if (i >= 0) { select(i); return; }
  if (now - lastTap < 320) { deselect(); Object.assign(goal, VIEW0); overview = { ...VIEW0 }; } else if (selected >= 0) deselect();
  lastTap = now;
};
canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
canvas.addEventListener("pointerleave", () => { if (hovered >= 0) { hovered = -1; paintSeats(); } });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : 0.0013)), e); }, { passive: false });

// ---------------------------------------------------------------- selecting: fly to the seat, light it, open the sheet
const tag = $("tag"), sheet = $("sheet"), bottom = $("bottom"), recenter = $("recenter");
let selT = 0;
function select(i) {
  const s = SEATS[i];
  if (s.taken) { nudge(s); return; }
  if (selected < 0) overview = { ...goal };
  selected = i; selT = performance.now() / 1000;
  selSeat.position.set(s.x, 0, s.z); selSeat.visible = true;
  spot.position.set(s.x, 2.1, s.z + 0.05); spot.target.position.set(s.x, 0.4, s.z); beam.position.set(s.x, 1.45, s.z + 0.02);
  fillSheet(s);
  sheet.classList.add("open"); sheet.setAttribute("aria-hidden", "false"); bottom.classList.add("away"); recenter.classList.add("off");
  $("shBody").scrollTop = 0;
  const D = 16, topH = 150, sh = sheet.offsetHeight, freeMid = (topH + (H - sh)) / 2, push = ((H / 2 - freeMid) / H) * visH(D);
  Object.assign(goal, { x: s.x + Math.sin(goal.yaw) * push, z: s.z + Math.cos(goal.yaw) * push, d: D, tilt: 0.55 }); lim(goal);
  tag.textContent = s.id; tag.classList.add("on");
  setBar(s); hovered = -1; paintSeats();
}
function deselect(keepBar) {
  if (selected < 0) return;
  selected = -1; selSeat.visible = false; tag.classList.remove("on");
  sheet.classList.remove("open"); sheet.setAttribute("aria-hidden", "true"); bottom.classList.remove("away"); recenter.classList.remove("off");
  Object.assign(goal, overview);
  if (!keepBar) setBar(null);
}
function setBar(s) {
  $("barSeat").textContent = s ? `Row ${s.r} · Seat ${s.col}` : "Choose a seat";
  $("barPrice").textContent = s ? `€${s.price}` : `${FREE} free`; $("cta").disabled = !s;
}
let nudgeT = -9, nudgeS = null;
function nudge(s) { nudgeS = s; nudgeT = performance.now() / 1000; toast(`${s.id} is taken`); }
$("recenter").addEventListener("click", () => { Object.assign(goal, VIEW0); overview = { ...VIEW0 }; });
$("cta").addEventListener("click", () => { toast(`Seat ${$("barSeat").textContent.replace("Row ", "").replace(" · Seat ", "")} held for 15 minutes`); });
$("book").addEventListener("click", () => { if (selected < 0) return; const s = SEATS[selected]; toast(`Seat ${s.id} held for 15 minutes`); deselect(true); setBar(s); });
$("sit").addEventListener("click", () => { if (selected >= 0) sit(SEATS[selected]); });
$("stand").addEventListener("click", () => stand());
let toastT = 0; function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 1800); }
{ // swipe the sheet down by its handle to close it
  const g = $("grab"); let y0 = null;
  g.addEventListener("pointerdown", (e) => { y0 = e.clientY; g.setPointerCapture(e.pointerId); sheet.style.transition = "none"; });
  g.addEventListener("pointermove", (e) => { if (y0 != null) sheet.style.translate = `0 ${Math.max(0, e.clientY - y0)}px`; });
  const end = (e) => { if (y0 == null) return; const d = e.clientY - y0; y0 = null; sheet.style.transition = ""; sheet.style.translate = ""; if (d > 60 || d < 3) deselect(); };
  g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
}
addEventListener("keydown", (e) => { if (e.key === "Escape") { if (mode === "seat") stand(); else if (selected >= 0) deselect(); closeTip(); } });

// segmented controls: one behaviour for both (the thumb slides to the pressed option)
function segment(el, onPick) {
  const btns = [...el.querySelectorAll("button")], th = el.querySelector(".thumb");
  const place = () => { const b = btns.find((x) => x.getAttribute("aria-pressed") === "true"); if (b && b.offsetWidth) { th.style.left = b.offsetLeft + "px"; th.style.width = b.offsetWidth + "px"; } };
  btns.forEach((b) => b.addEventListener("click", () => { btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); place(); onPick(b.dataset.v); }));
  document.fonts?.ready.then(place); new ResizeObserver(place).observe(el); place(); return place;
}
segment($("filters"), (v) => { filter = v; paintSeats(); });
const placeDN = segment($("daynight"), (v) => { ENV.goal = v === "day" ? 1 : 0; });
const tip = $("tip"), info = $("info");
function closeTip() { tip.classList.remove("on"); info.setAttribute("aria-expanded", "false"); }
info.addEventListener("click", () => { const on = !tip.classList.contains("on"); tip.classList.toggle("on", on); info.setAttribute("aria-expanded", String(on)); });

// ---------------------------------------------------------------- the sheet: the essentials, the rest a scroll away
const ICON = {
  near: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.4-6-10a6 6 0 1 1 12 0c0 4.6-6 10-6 10z"/><circle cx="12" cy="11" r="2"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h4l5 4V6L8 10H4zM16.5 9a4 4 0 0 1 0 6"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></svg>',
};
const VIEW = { engine: "Next to the engine", wing: "Over the wing", behind: "Just behind the wing", clear: "A clear view down" };
const PLACE = (s) => (s.win ? "Window" : s.mid ? "Middle" : "Aisle");
function viewLine(s) {
  if (!s.win) return s.mid ? "Middle seat. The window is one seat away." : "Aisle seat. Easy to get up without waking anyone.";
  if (s.window === "none") return "No window at eye level, a wall panel instead.";
  return `${VIEW[s.zone]}. ${s.window === "aligned" ? "The window is right beside you." : `The window is slightly ${s.window} of you.`}`;
}
function fillSheet(s) {
  $("shId").textContent = s.id;
  $("shSub").textContent = `${s.extra ? "Exit row" : s.front ? "Front rows" : "Standard"} · ${PLACE(s)}`;
  $("shPrice").textContent = `€${s.price}`;
  $("shView").textContent = viewLine(s);
  $("nums").innerHTML = `<div><dt>Legroom</dt><dd>${s.pitch}<span>cm</span></dd></div><div><dt>Width</dt><dd>${s.width.toFixed(1)}<span>cm</span></dd></div>`
    + `<div><dt>Recline</dt><dd class="${s.recline ? "" : "no"}">${s.recline ? `${s.recline}<span>cm</span>` : "None"}</dd></div>`;
  const exitRows = Math.min(...EXIT_ROWS.map((r) => Math.abs(r - s.r))), lavF = s.z - LAV_F, lavR = LAV_R - s.z;
  const lav = lavF < lavR ? `${Math.round(lavF)} m ahead` : `${Math.round(lavR)} m behind`;
  const near = s.extra ? `At the over-wing exit<em>Lavatory ${lav}</em>` : `Exit ${exitRows} row${exitRows > 1 ? "s" : ""} ${s.r < EXIT_ROWS[0] ? "behind" : "ahead"}<em>Lavatory ${lav}</em>`;
  const sound = { loud: "Louder, by the engines<em>A steady hum</em>", busy: "Busier, near the galley<em>People pass often</em>", quiet: "The quietest part of the cabin<em>Ahead of the engines</em>", calm: "Calm, behind the wing<em>The engines fade here</em>" }[s.noise];
  const note = s.extra ? "Exit row rules apply<em>16 or older, no bags at your feet</em>" : s.r === 1 ? "Bulkhead row<em>Tray in the armrest, bags overhead</em>"
    : s.r === 11 || s.r === 12 ? "Does not recline<em>It sits in front of an exit</em>" : s.front ? "Off the plane first<em>Good for a short connection</em>" : s.r >= 27 ? "Among the last off<em>But you board early</em>" : "Room for a small bag<em>Under the seat in front</em>";
  $("more").innerHTML = [["near", near], ["sound", sound], ["note", note]].map(([k, t]) => `<li>${ICON[k]}<span>${t}</span></li>`).join("");
  $("book").textContent = `Continue · €${s.price}`;
}

// ---------------------------------------------------------------- sitting down and standing up
function sitNearest() {
  let s = selected >= 0 ? SEATS[selected] : null;
  if (!s) { const p = groundAt(null) || new THREE.Vector3(goal.x, 0, goal.z); let best = 1e9; for (const q of SEATS) { if (q.taken) continue; const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < best) { best = d; s = q; } } }
  if (s) sit(s);
}
function sit(s) {
  if (mode !== "plan") return;
  if (selected !== s.i) select(s.i);
  fp.seat = s; fp.gy = fp.yaw = s.win ? (s.c < 3 ? 0.62 : -0.62) : s.c < 3 ? 0.3 : -0.3; fp.gp = fp.pitch = -0.12; fp.gf = fp.fov = 92;
  planPose(cur, ghost); const from = { p: ghost.position.clone(), q: ghost.quaternion.clone(), f: cam.fov };
  fpvPose(ghost); const to = { p: ghost.position.clone(), q: ghost.quaternion.clone(), f: fp.fov };
  tw = { t: 0, dur: 1.5, from, to, dir: "in" }; mode = "in";
  INSIDE.visible = OUTSIDE.visible = true; BINMAT.opacity = CEIL.opacity = 0;
  sheet.classList.remove("open"); document.body.classList.add("seated");
  $("fpvSeat").innerHTML = `${s.id}<span>${PLACE(s)}${s.win ? (s.window === "none" ? " · no window" : ` · ${VIEW[s.zone].toLowerCase()}`) : ""}</span>`;
  $("fpvHint").classList.remove("gone");
  placeDN();
}
function stand() {
  if (mode !== "seat" && mode !== "in") return;
  standPush = 0;
  const from = { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov };
  planPose(goal, ghost); const to = { p: ghost.position.clone(), q: ghost.quaternion.clone(), f: 30 };
  Object.assign(cur, goal);
  tw = { t: 0, dur: 1.3, from, to, dir: "out" }; mode = "out";
  $("fpv").classList.remove("on"); $("fpv").setAttribute("aria-hidden", "true"); ENV.goal = 0;
}
function arrive() {
  if (tw.dir === "in") { mode = "seat"; $("fpv").classList.add("on"); $("fpv").setAttribute("aria-hidden", "false"); PLAN.visible = false; }
  else {
    mode = "plan"; INSIDE.visible = OUTSIDE.visible = false; PLAN.visible = true; document.body.classList.remove("seated");
    if (selected >= 0) sheet.classList.add("open");
  }
  tw = null;
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock(); let t = 0;
const V3 = new THREE.Vector3();
if (THUMB) { Object.assign(goal, { x: 0, z: 9, d: 30, tilt: 0.42, yaw: -0.32 }); Object.assign(cur, goal); }
let demoNext = 2, demoK = 0;
applyEnv();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); t += dt;
  // the seat view fades in its world: bins and ceiling appear as the camera drops below them
  seatView += ((mode === "seat" || mode === "in" ? 1 : 0) - seatView) * (1 - Math.exp(-dt * 6));
  ENV.k += (ENV.goal - ENV.k) * (1 - Math.exp(-dt * 3));
  applyEnv();
  if (mode === "plan" && !pts.size && (Math.abs(vel.x) + Math.abs(vel.z) > 1e-4)) { goal.x += vel.x; goal.z += vel.z; cur.x += vel.x; cur.z += vel.z; vel.x *= Math.exp(-dt * 7); vel.z *= Math.exp(-dt * 7); lim(goal); if (selected < 0) overview = { ...goal }; }
  if (mode === "plan") {
    const k = 1 - Math.exp(-dt * 7.5); for (const key in goal) cur[key] += (goal[key] - cur[key]) * k;
    planPose(cur, cam); if (cam.fov !== 30) { cam.fov = 30; cam.updateProjectionMatrix(); }
  } else if (tw) {
    tw.t += dt; const u = ease(tw.t / tw.dur);
    cam.position.lerpVectors(tw.from.p, tw.to.p, u);
    if (tw.dir === "in") cam.position.y = lerp(tw.from.p.y, tw.to.p.y, ease(Math.min(1, tw.t / tw.dur * 1.05)));
    cam.quaternion.slerpQuaternions(tw.from.q, tw.to.q, u); cam.fov = lerp(tw.from.f, tw.to.f, u); cam.near = lerp(tw.dir === "in" ? 0.5 : 0.05, tw.dir === "in" ? 0.05 : 0.5, u);
    cam.far = tw.dir === "in" ? 20000 : lerp(20000, 400, u); cam.updateProjectionMatrix();
    const fade = tw.dir === "in" ? smooth((u - 0.55) / 0.35) : 1 - smooth(u / 0.3); BINMAT.opacity = CEIL.opacity = fade;
    PLAN.visible = tw.dir === "in" ? u < 0.35 : u > 0.6;
    if (tw.t >= tw.dur) arrive();
  } else if (mode === "seat") {
    const k = 1 - Math.exp(-dt * 9); fp.yaw += (fp.gy - fp.yaw) * k; fp.pitch += (fp.gp - fp.pitch) * k; fp.fov += (fp.gf - fp.fov) * k;
    fpvPose(cam); cam.fov = fp.fov; cam.near = 0.05; cam.far = 20000; cam.updateProjectionMatrix();
  }
  sky.position.copy(cam.position); deck.position.x = cam.position.x; deck.position.z = cam.position.z; deckMat.uniforms.uTime.value = t;
  const inside = seatView > 0.5;
  scene.background = inside ? null : BG; heads.visible = bodies.visible = true;
  if (paintSeats.inside !== inside) { paintSeats.inside = inside; paintSeats(); }
  selSeat.visible = selected >= 0 && !inside;
  // strobes blink, the lights breathe, the haze drifts
  const sp = (t % 1.4); STROBES.forEach((s) => { s.material.opacity = sp < 0.06 || (sp > 0.16 && sp < 0.22) ? 1 : 0; });
  hazes.forEach((h) => { h.material.opacity = (0.15 + 0.05 * Math.sin(t * 0.7 + h.userData.ph)) * (inside ? 0.4 : 1); h.material.rotation = t * 0.04 + h.userData.ph; });
  dustMat.uniforms.uTime.value = t; dustMat.uniforms.uPx.value = H * renderer.getPixelRatio();
  // the selected seat pops in and its reading light warms up
  const st = performance.now() / 1000 - selT, on = selected >= 0;
  if (on) { const p = 1 - Math.exp(-6 * st) * Math.cos(9 * st); selSeat.scale.setScalar(0.9 + 0.1 * Math.min(p, 1.06)); }
  spot.intensity += ((on ? 9 : 0) - spot.intensity) * (1 - Math.exp(-dt * 5));
  beamMat.uniforms.uK.value = (spot.intensity / 9) * (1 - seatView); beamMat.uniforms.uTime.value = t; beam.visible = spot.intensity > 0.05 && !inside;
  if (on && mode === "plan") { const s = SEATS[selected]; V3.set(s.x, 1.25, s.z).project(cam); tag.style.transform = `translate(${(V3.x * 0.5 + 0.5) * W}px, ${(-V3.y * 0.5 + 0.5) * H}px)`; }
  if (nudgeS) { const a = performance.now() / 1000 - nudgeT, s = nudgeS; M.makeTranslation(s.x + Math.sin(a * 40) * 0.04 * Math.exp(-a * 6), 0, s.z); seats.setMatrixAt(s.i, M); seats.instanceMatrix.needsUpdate = true;
    if (a > 0.8) { M.makeTranslation(s.x, 0, s.z); seats.setMatrixAt(s.i, M); nudgeS = null; } }
  if (DEMO && mode === "plan" && t > demoNext) { const free = SEATS.filter((s) => !s.taken); if (selected >= 0 && demoK % 2) { deselect(); demoNext = t + 2.2; } else { select(free[Math.floor(hash(demoK) * free.length)].i); demoNext = t + 3.5; } demoK++; }
  composer.render();
});
window.__seat = { SEATS, select, deselect, sit, stand, goal, cur, fp, ENV, get mode() { return mode; } };
