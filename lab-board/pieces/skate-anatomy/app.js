// Skate Anatomy · a complete skateboard drawn as a technical sheet. Levels: the board (assembled or exploded) → a unit (a truck,
// the hardware, the deck) exploded into its parts with callouts → one part with its card. A wheel unscrews and slides off to be changed.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createReal } from "./real.js?v=45";
import { createConfigurator } from "./config.js?v=53";

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const THUMB = Q.has("thumb"), DEMO = Q.has("demo");
if (THUMB || DEMO) document.body.classList.add("bare");
// ?tech=<id>: one technique alone, for the lab's Techniques page (in an iframe): the canvas and only the controls that technique needs
const TECH = ["step-explode", "right-click-ring"].includes(Q.get("tech")) ? Q.get("tech") : null;
if (TECH) document.body.classList.add("tech", "tech-" + TECH);
if (TECH) {
  const h = document.createElement("p"); h.className = "techhint"; h.textContent = TECH === "right-click-ring" ? "Right-click a wheel or a truck" : "Scroll or drag the scale · click the board";
  document.querySelector("main.sheet").appendChild(h);
  addEventListener("pointerdown", (e) => { if (TECH !== "right-click-ring" || e.button === 2) h.classList.add("gone"); }, true);
  addEventListener("wheel", () => h.classList.add("gone"), { capture: true, passive: true });
}
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

// ---------------------------------------------------------------- what each part is
const SPEC = {
  deck: { name: "Deck", text: "Seven plies of hard rock maple, glued and pressed in a mould that gives it the concave and the two kicks.", specs: [["Width", "8.25 in"], ["Length", "32.1 in"], ["Wheelbase", "14.25 in"], ["Plies", "7 maple"], ["Concave", "8 mm"], ["Kick", "19°"]] },
  grip: { name: "Grip tape", text: "A sheet coated in silicon carbide with an adhesive back. It gives your shoes their hold on the deck.", specs: [["Grit", "80"], ["Thickness", "0.7 mm"], ["Backing", "Adhesive"]] },
  bolt: { name: "Mounting bolt", text: "Eight countersunk bolts hold both trucks through the deck. The head sits flush with the grip.", specs: [["Thread", "10-32"], ["Length", "1 in"], ["Drive", "Allen"]] },
  nut: { name: "Lock nut", text: "A nylon insert grips the thread so the nut cannot shake loose.", specs: [["Thread", "10-32"], ["Across flats", "3/8 in"], ["Insert", "Nylon"]] },
  riser: { name: "Riser pad", text: "A thin pad between deck and truck. It softens impacts and lifts the deck a little higher over the wheels.", specs: [["Thickness", "1/8 in"], ["Material", "Hard plastic"]] },
  baseplate: { name: "Baseplate", text: "Bolted to the deck. It holds the kingpin and the pivot cup, and sets the angle the truck turns on.", specs: [["Material", "Cast aluminium"], ["Holes", "New school"], ["Pattern", "2.125 × 1.625 in"]] },
  pivot_cup: { name: "Pivot cup", text: "The hanger's pivot rests in this urethane cup, so it can rock without metal on metal.", specs: [["Material", "Urethane"]] },
  kingpin: { name: "Kingpin", text: "The bolt that holds the truck together. Tightening its nut squeezes the bushings and makes turning stiffer.", specs: [["Thread", "3/8-24"], ["Material", "Steel"]] },
  bushing_top: { name: "Bushings", text: "Two urethane cushions around the kingpin. Softer bushings turn easier, harder ones feel more stable.", specs: [["Hardness", "90A"], ["Shape", "Barrel"]] },
  bushing_bottom: { name: "Bushings", text: "Two urethane cushions around the kingpin. Softer bushings turn easier, harder ones feel more stable.", specs: [["Hardness", "90A"], ["Shape", "Barrel"]] },
  washer_top: { name: "Cup washer", text: "Cupped washers hold the bushings in shape and spread the load from the nut.", specs: [["Material", "Steel"]] },
  washer_bottom: { name: "Cup washer", text: "Cupped washers hold the bushings in shape and spread the load from the nut.", specs: [["Material", "Steel"]] },
  kingpin_nut: { name: "Kingpin nut", text: "Sets how loose or tight the truck turns. A quarter turn already changes the feel.", specs: [["Thread", "3/8-24"], ["Across flats", "14 mm"]] },
  hanger: { name: "Hanger", text: "The T-shaped casting the wheels ride on. It turns around the kingpin when you lean.", specs: [["Width", "137 mm"], ["Height", "55 mm"], ["Material", "Cast aluminium"]] },
  axle: { name: "Axle", text: "A steel rod pressed through the hanger, threaded at both ends for the axle nuts.", specs: [["Width", "8.0 in"], ["Diameter", "8 mm"], ["Thread", "5/16-24"]] },
  wheel: { name: "Wheel", text: "Poured urethane. Harder wheels roll faster on smooth ground, softer ones grip and soak up rough ground.", specs: [["Diameter", "54 mm"], ["Width", "31 mm"], ["Hardness", "99A"]] },
  bearing_in: { name: "Bearings", text: "Two 608 bearings per wheel, pressed into the core, with a spacer between them.", specs: [["Size", "608"], ["Dimensions", "22 × 8 × 7 mm"], ["Shields", "Rubber"]] },
  bearing_out: { name: "Bearings", text: "Two 608 bearings per wheel, pressed into the core, with a spacer between them.", specs: [["Size", "608"], ["Dimensions", "22 × 8 × 7 mm"], ["Shields", "Rubber"]] },
  spacer: { name: "Spacer", text: "A short steel tube between the bearings. It keeps them straight when the axle nut is tightened.", specs: [["Length", "10 mm"], ["Bore", "8 mm"]] },
  washer_in: { name: "Speed rings", text: "Thin washers on both sides of the wheel, so the bearings spin free of the hanger and the nut.", specs: [["Bore", "8 mm"], ["Thickness", "1 mm"]] },
  washer_out: { name: "Speed rings", text: "Thin washers on both sides of the wheel, so the bearings spin free of the hanger and the nut.", specs: [["Bore", "8 mm"], ["Thickness", "1 mm"]] },
  axle_nut: { name: "Axle nut", text: "A nylon lock nut that holds the wheel on. Snug it, then back it off a touch so the wheel spins.", specs: [["Thread", "5/16-24"], ["Across flats", "14 mm"]] },
};
SPEC.wheel_conical = SPEC.wheel;
const UNITS = {
  truck: { name: "Truck", text: "A truck turns when you lean: the hanger rocks on its pivot and squeezes the bushings around the kingpin.",
    specs: [["Size", "139"], ["Axle", "8.0 in"], ["Height", "55 mm"], ["Parts", "11"]] },
  hardware: { name: "Hardware", text: "Eight bolts and eight lock nuts hold the trucks on. One set, taken apart.", specs: [["Bolts", "1 in"], ["Thread", "10-32"], ["Head", "Countersunk"]] },
  deckunit: { name: "Deck and grip", text: "The grip is cut to the outline of the deck and pressed on before the trucks go on.", specs: [["Width", "8.25 in"], ["Length", "32.1 in"], ["Plies", "7"]] },
};

// ---------------------------------------------------------------- renderer
const sheet = $("sheet"), canvas = $("cv");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: THUMB });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setClearColor(0, 0);
// display settings (the panel bottom-left): the focus effect, how smoothly the camera follows, how sharp the picture is
const QKEY = "skate.quality.v4", QS = { mode: "visual", focus: true, smooth: 0.35, sharp: 2, grain: true, fps: false, ws: "balanced" };
const QMODES = { visual: { focus: true, sharp: 2, grain: true }, optimized: { focus: false, sharp: 1, grain: false } };
// a phone starts in the light mode (Optimized) until its own choice is saved
{ let saved = null; try { saved = localStorage.getItem(QKEY); } catch (_) {}
  if (!saved && matchMedia("(max-width: 760px), (pointer: coarse)").matches) Object.assign(QS, { mode: "optimized", ws: "fast" }, QMODES.optimized);
  try { Object.assign(QS, JSON.parse(saved || "{}")); } catch (_) {} }
const saveQ = () => { try { localStorage.setItem(QKEY, JSON.stringify(QS)); } catch (_) {} };
let buildCap = null;      /* the workshop's tier may hold the drawing density down */
const applySharp = () => { const base = Math.min(devicePixelRatio || 1, 2); let pr = base * QS.sharp; if (buildCap) pr = Math.min(pr, base * buildCap); renderer.setPixelRatio(Math.min(3, pr)); };   /* above 1×: drawn denser than the screen, then scaled down: smoother edges */
applySharp();
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 20);
scene.add(new THREE.HemisphereLight("#ffffff", "#bdb9ae", 1.6));
const sun = new THREE.DirectionalLight("#ffffff", 1.9); sun.position.set(-0.6, 1, 0.45); scene.add(sun);
const env = new THREE.PMREMGenerator(renderer);
let W = 1, H = 1;
function resize() { W = sheet.clientWidth; H = sheet.clientHeight; renderer.setSize(W, H, false); }
new ResizeObserver(resize).observe(sheet); resize();

// the drawing style: flat paper-grey toon fill, a silhouette (inverted hull of constant width) and crease lines
const grad = new THREE.DataTexture(new Uint8Array([150, 205, 238, 255]), 4, 1, THREE.RedFormat); grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const PAPER = new THREE.Color("#f1f0eb"), HOVER = new THREE.Color("#d3d0c8"), PICK = new THREE.Color("#bfbcb3");
// two sheets for the drawing: warm paper with black ink, or a blueprint (blue ground, white lines)
const SHEETS = {
  paper: { fill: "#f1f0eb", hover: "#d3d0c8", pick: "#bfbcb3", ink: "#1d1d1b" },
  blueprint: { fill: "#2a5c9f", hover: "#3b70b6", pick: "#4c82c8", ink: "#eaf2ff" },
};
// both can "draw on": uDraw 0 … 1, each part in its turn (uOrder), the crease lines stroke by stroke, the silhouette like pencil grain
const outlineMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uW: { value: 0.001 }, uInk: { value: new THREE.Color("#1d1d1b") }, uDraw: { value: 1 }, uOrder: { value: 0 } },
  vertexShader: "uniform float uW; void main() { vec3 n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); mv.xyz += n * uW; gl_Position = projectionMatrix * mv; }",
  fragmentShader: `uniform vec3 uInk; uniform float uDraw, uOrder;
    void main() {
      if (uDraw < .999) { float k = clamp((uDraw - uOrder * .55 - .12) / .25, 0., 1.); if (fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > k) discard; }
      gl_FragColor = vec4(uInk, 1.);
      #include <colorspace_fragment>
    }` });
const lineMat = new THREE.ShaderMaterial({ transparent: true, uniforms: { uColor: { value: new THREE.Color("#1d1d1b") }, uDraw: { value: 1 }, uOrder: { value: 0 } },
  vertexShader: "attribute vec2 aDraw; varying vec2 vD; void main() { vD = aDraw; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform vec3 uColor; uniform float uDraw, uOrder; varying vec2 vD;
    void main() {
      float k = clamp((uDraw - uOrder * .55 - vD.y * .25) / .2, 0., 1.);
      if (vD.x > k + 1e-4) discard;                      // the stroke runs from its start to k
      gl_FragColor = vec4(uColor, .85);
      #include <colorspace_fragment>
    }` });
for (const m of [outlineMat, lineMat]) m.onBeforeRender = function (r, sc, c, g, obj) { const o = (obj.parent && obj.parent.userData.rv) || 0; if (this.uniforms.uOrder.value !== o) { this.uniforms.uOrder.value = o; this.uniformsNeedUpdate = true; } };
// per stroke: where along it (0 → 1) and where it sits along the part (so a part draws from one end to the other)
function strokeAttr(geo) {
  const p = geo.attributes.position, n = p.count, a = new Float32Array(n * 2);
  geo.computeBoundingBox(); const bb = geo.boundingBox, sz = bb.getSize(new THREE.Vector3());
  const ax = sz.x >= sz.y && sz.x >= sz.z ? "x" : sz.y >= sz.z ? "y" : "z", lo = bb.min[ax], span = sz[ax] || 1;
  for (let i = 0; i < n; i += 2) {
    const m = ((p.getComponent(i, "xyz".indexOf(ax)) + p.getComponent(i + 1, "xyz".indexOf(ax))) / 2 - lo) / span;
    a[i * 2] = 0; a[i * 2 + 1] = m; a[i * 2 + 2] = 1; a[i * 2 + 3] = m;
  }
  geo.setAttribute("aDraw", new THREE.BufferAttribute(a, 2)); return geo;
}

if (new URLSearchParams(location.search).get("side") !== "dock") document.body.classList.add("side-float");   /* the floating editor; ?side=dock brings back the docked panel */   /* preview: the floating editor */
const fx = new THREE.Group(); scene.add(fx);          // the kickflip moves this
const root = new THREE.Group(); fx.add(root);       // the rig: turns the model over in the truck view
const P = {}, LIST = [];
const parseName = (n) => { const m = n.match(/^([FB])_(?:([LR])_)?(.+?)(?:_(\d))?$/); return m ? { truck: m[1], side: m[2] || null, key: m[3], idx: m[4] ? +m[4] : 0 } : { truck: null, side: null, key: n, idx: 0 }; };
const WHEELSET = ["washer_in", "bearing_in", "wheel", "wheel_conical", "spacer", "bearing_out", "washer_out", "axle_nut"];
const STACK = ["washer_top", "bushing_top", "hanger", "axle", "bushing_bottom", "washer_bottom", "kingpin_nut"];

// the loader's line and number (the file's progress; if its size is not known, an easing guess that stops short of the end)
let loadK = 0; const setLoad = (k) => { loadK = Math.max(loadK, k); $("bar").style.setProperty("--lp", `${(loadK * 100).toFixed(1)}%`); $("pct").textContent = `${Math.round(loadK * 100)}%`; };
const loader = new GLTFLoader();
loader.load("../../shared/skate-assets/skateboard.glb?v=10", (g) => {
  root.add(g.scene); g.scene.updateMatrixWorld(true);
  const meshes = []; g.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const n = parseName(o.name);
    o.geometry.computeBoundingBox(); const cLocal = o.geometry.boundingBox.getCenter(new THREE.Vector3());
    const mat = new THREE.MeshToonMaterial({ color: PAPER.clone(), gradientMap: grad, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });   // faces step back so the lines on their edges never flicker
    const info = { obj: o, name: o.name, ...n, mat, cLocal, basePos: o.position.clone(), baseQuat: o.quaternion.clone(), baseScale: o.scale.clone() };
    o.material = mat; o.userData.info = info;
    const hull = new THREE.Mesh(o.geometry, outlineMat); hull.raycast = () => {}; o.add(hull);
    const cast = /hanger|baseplate/.test(o.name);
    // castings: only their real edges, not the facets of the cast surface
    const edges = new THREE.LineSegments(strokeAttr(new THREE.EdgesGeometry(o.geometry, cast ? 58 : 33)), lineMat);
    edges.raycast = () => {}; o.add(edges);
    info.world = o.localToWorld(cLocal.clone());
    if (info.key === "wheel_conical") o.visible = false;
    P[o.name] = info; LIST.push(info);
  }
  // per truck: the kingpin direction (down and inwards) and the axle's outward side for each wheelset
  for (const T of ["F", "B"]) {
    const a = P[`${T}_washer_top`].world, b = P[`${T}_kingpin_nut`].world;
    const d = b.clone().sub(a).normalize();
    for (const i of LIST) if (i.truck === T) { i.kd = d; i.out = Math.sign(i.world.z) || 1; }
  }
  for (const i of LIST) if (WHEELSET.includes(i.key)) i.set = `${i.truck}_${i.out > 0 ? "P" : "N"}`;
  ready = true;
  setLoad(1);
  { const el = $("loading"), wait = Math.max(0, 500 - performance.now()); setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add("gone"); setTimeout(() => { el.style.display = "none"; }, 700); })), wait); } setView("board"); buildWheelMats();
  REAL = createReal({ renderer, scene, fx, root, techCam: cam, LIST, wheelMats, sheet });
  if (REAL.setGrain) REAL.setGrain(QS.grain);
  try { const g = JSON.parse(localStorage.getItem(SKEY) || "null"); if (g && REAL.setGrainValue) for (const k in g) g[k].forEach((v, i) => REAL.setGrainValue(k, i, v)); } catch (_) {}
  CONF = createConfigurator({ REAL, LIST, sheet, app: { setDeckShape, setDeckWidth, setWheels, focus: focusOn, snapshot: () => { snapReq = true; }, explore: (i) => { if (CONF.isOpen()) CONF.close(); clickPart(i); } } });
  CONF.apply();
  if (Q.get("debug") != null) window.__skateConf = CONF;
  REAL.setDraw = (v) => { lineMat.uniforms.uDraw.value = v; outlineMat.uniforms.uDraw.value = v; lineMat.uniformsNeedUpdate = outlineMat.uniformsNeedUpdate = true; };
  setupLooks();
}, (e) => { const k = e.total ? e.loaded / e.total : 1 - Math.exp(-e.loaded / 3e6); setLoad(Math.min(e.total ? 1 : 0.9, k)); });
let workMode = "custom";
const toLab = () => { location.href = (document.querySelector(".labback") || {}).href || "../../"; };
let GAME = null, BUILD = null;
// ---- on a phone: a start menu: look around, build the board, or do tricks (and a button to come back to it)
const PHONE = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
const mmenu = document.createElement("div"); mmenu.className = "mmenu"; mmenu.setAttribute("role", "dialog"); mmenu.setAttribute("aria-label", "What to do");
mmenu.innerHTML = `<div class="mm-card"><div class="pop-h"><b>Skate anatomy</b></div>
  <button type="button" data-mm="explore"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg><span><b>Explore</b><em>Turn it, zoom in, take it apart</em></span></button>
  <button type="button" data-mm="customize"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg><span><b>Customize</b><em>Build your own board</em></span></button>
  <button type="button" data-mm="build"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5a3.5 3.5 0 0 0 4.9 4.4l-8.6 8.6a2 2 0 1 1-2.8-2.8l8.6-8.6a3.5 3.5 0 0 0-2.1-1.6z"/><circle cx="8.2" cy="17.2" r=".6"/></svg><span><b>Build</b><em>Put a board together on the desk</em></span></button>
  <button type="button" data-mm="tricks"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 10c1 1.8 2.4 2.4 4.4 2.4h10.2c2 0 3.4-.6 4.4-2.4"/><circle cx="7.6" cy="16.2" r="1.7"/><circle cx="16.4" cy="16.2" r="1.7"/></svg><span><b>Tricks</b><em>Draw them with your finger</em></span></button></div>`;
const mbtn = document.createElement("button"); mbtn.type = "button"; mbtn.className = "mbtn"; mbtn.setAttribute("aria-label", "Menu"); mbtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>`;
function showMenu(on) { mmenu.classList.toggle("on", on); }
if (PHONE) { document.body.classList.add("phone"); }
queueMicrotask(() => {
  /* (one piece, one mode: no start menu) */
  mbtn.onclick = () => showMenu(true);
  mmenu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mm]"); if (!b) { if (e.target === mmenu) showMenu(false); return; }
    showMenu(false); const k = b.dataset.mm;
    if (k === "customize" && CONF) CONF.openSide();
    if (k === "tricks" && GAME) GAME.enter();
    if (k === "build" && BUILD) BUILD.enter();
  });
});
let ready = false, REAL = null, CONF = null, lastUp = { x: 0, y: 0 }, snapReq = false;
const viewCam = () => (REAL ? REAL.viewCam() : cam);

// ---------------------------------------------------------------- explode: where each part goes, per level
const BOARD = { grip: [0, 0.07], bolt: [0, 0.15], riser: [0, -0.045], baseplate: [0, -0.085], pivot_cup: [0, -0.085], kingpin: [0, -0.085], nut: [0, -0.135],
  washer_top: [0.03], bushing_top: [0.05], hanger: [0.085], axle: [0.085], bushing_bottom: [0.125], washer_bottom: [0.145], kingpin_nut: [0.165],
  washer_in: [0.025], bearing_in: [0.045], wheel: [0.075], wheel_conical: [0.075], spacer: [0.075], bearing_out: [0.105], washer_out: [0.125], axle_nut: [0.145] };
// the riser sits between deck and baseplate: in the truck view it moves away on the deck side
const TRUCK = { riser: [0, 0.022], baseplate: [0, 0], pivot_cup: [0, 0], kingpin: [0, 0], nut: [0, 0],
  washer_top: [0.035], bushing_top: [0.06], hanger: [0.1], axle: [0.1], bushing_bottom: [0.145], washer_bottom: [0.172], kingpin_nut: [0.198],
  washer_in: [0.035], washer_out: [0.05], axle_nut: [0.07], wheel: [0.12], wheel_conical: [0.12], bearing_in: [0.09], bearing_out: [0.15], spacer: [0.12] };
const _v = new THREE.Vector3();
// the board in stages (goalExplode 0..1 spans them): each group starts when the one before it is done
const NB = 5;
const BOARD_STAGES = TECH === "step-explode";   /* backup: true takes the board apart in 5 stages (grip, bolts, trucks off, trucks apart, wheels off); false = all at once */
function boardOffset(i, S, out) {
  out.set(0, 0, 0); const t = BOARD[i.key]; if (!t) return out;
  const e = (a) => ease(clamp(S - a));
  if (i.key === "grip") return out.set(0, t[1] * e(0), 0);                                   // 1 · the grip lifts off
  if (i.key === "bolt" || i.key === "nut") return out.set(0, t[1] * e(1), 0);                // 2 · bolts up, nuts down
  const drop = BOARD.baseplate[1] * e(2);                                                     // 3 · the trucks come off the deck
  if (STACK.includes(i.key)) return out.set(0, drop, 0).addScaledVector(i.kd, t[0] * e(3)); // 4 · each truck comes apart
  if (WHEELSET.includes(i.key)) { out.set(0, drop, 0).addScaledVector(i.kd, BOARD.hanger[0] * e(3)); out.z += i.out * t[0] * e(4); return out; }   // 5 · wheels off
  return out.set(0, t[1] * e(2), 0);                                                          // baseplate, pivot cup, kingpin, riser go with the truck
}
function offset(i, table, e, out) {
  out.set(0, 0, 0); if (!e) return out;
  const t = table[i.key];
  if (!t) return out;
  if (STACK.includes(i.key)) { const base = table.baseplate || [0, 0]; out.set(0, base[1], 0).addScaledVector(i.kd, t[0]); }
  else if (WHEELSET.includes(i.key)) { const h = table.hanger, base = table.baseplate || [0, 0]; out.set(0, base[1], 0).addScaledVector(i.kd, h[0]); out.z += i.out * t[0]; }
  else out.set(0, t[1], 0);
  return out.multiplyScalar(e);
}

// ---------------------------------------------------------------- views
// board: everything · unit: one truck / the hardware / the deck, exploded · part: one part's card inside a unit or the board
const view = { level: "board", unit: null, truck: null, part: null, explode: 0, goalExplode: 0, flip: 0, goalFlip: 0 };
const camS = { tx: 0, ty: -0.03, tz: 0, half: 0.52, az: 0.78, el: 0.52 }, camG = { ...camS };
function visibleIn(i) {
  if (i.key === "wheel" && (i.shape || "classic") !== "classic") return false;
  if (i.key === "wheel_conical" && (i.shape || "classic") !== "conical") return false;
  if (view.level === "board" || view.level === "wheel") return true;
  if (view.unit === "truck") return i.truck === view.truck && !["bolt", "nut", "wheel", "wheel_conical", "bearing_in", "bearing_out", "spacer"].includes(i.key);
  if (view.unit === "hardware") return (i.key === "bolt" || i.key === "nut") && i.truck === "B" && i.idx === 1;
  if (view.unit === "deckunit") return i.key === "deck" || i.key === "grip";
  return true;
}
function setView(level, opts = {}) {
  Object.assign(view, { level, part: null, ...opts });
  if (level === "board") { view.unit = null; view.part = null; view.goalFlip = 0; }
  for (const i of LIST) i.obj.visible = visibleIn(i);
  const far = BOARD_STAGES ? view.goalExplode * NB > 2.5 : view.goalExplode > 0.001;
  if (level === "board") Object.assign(camG, { tx: 0, ty: far ? -0.06 : -0.03, tz: 0, half: far ? 0.6 : 0.52 });
  if (level === "unit") {
    view.goalFlip = view.unit === "truck" ? 1 : 0;
    const half = view.unit === "truck" ? 0.16 : view.unit === "hardware" ? 0.05 : 0.36;
    Object.assign(camG, { half, el: view.unit === "deckunit" ? 0.55 : 0.42 });
  }
  renderCard(); updateHint(); updateModes();
}
function unitCenter() {
  const box = new THREE.Box3();
  for (const i of LIST) if (i.obj.visible) box.expandByObject(i.obj);
  return box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
}
function updateModes() {
  const m = $("modes"); m.style.display = view.level === "board" ? "" : "none";
  m.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.v === (view.goalExplode > 0.001 ? 1 : 0))));
}
$("modes").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { view.goalExplode = +b.dataset.v; setView("board"); }));
function updateHint() {
  const h = $("hint");
  h.innerHTML = view.level === "board" ? (view.goalExplode ? "Drag to turn · Scroll to zoom<br>Point at a part for its name · Click to open it" : "Drag to turn · Scroll to zoom<br>Click a part to open it")
    : view.level === "wheel" ? "Drag to turn · Esc to put it back" : "Drag to turn · Click a part · Esc to go back";
}
const trail = [];
const snapshot = () => ({ level: view.level === "wheel" ? "board" : view.level, unit: view.unit, truck: view.truck, goalExplode: view.goalExplode, cam: { ...camG } });
function pushState() { trail.push(snapshot()); }
function restore(st) {
  for (const T in tsets) tsets[T].goal = 0;
  if (!st) st = { level: "board", goalExplode: 0, cam: null };
  view.goalExplode = st.goalExplode;
  if (st.level === "unit") setView("unit", { unit: st.unit, truck: st.truck }); else setView("board");
  if (st.cam) Object.assign(camG, st.cam);
}
// ---- the slide back: whenever there is a step to go back, a slide sits at the bottom centre. Drag it and that step plays
// back under the hand (the parts fold together, the wheel goes back on, the card fades); let go past half and it finishes,
// before half it springs back. A tap does the whole thing by itself. Esc does the same at once.
const dock = $("dock"), slide = $("slide"), slideT = $("slideT");
function backKind() {
  if (view.part) return "part";
  if (view.level === "wheel") return "wheel";
  if (view.level === "unit") return "unit";
  if (view.level === "board" && (BOARD_STAGES ? view.goalExplode * NB > 1.001 : view.goalExplode > 0.5)) return "explode";
  if (view.level === "board" && (BOARD_STAGES ? view.goalExplode > 0.001 : gripOffK > 0.5)) return "grip";
  return null;
}
const BACK_TEXT = { part: "Close", wheel: "Put it back", unit: "Back", explode: "Assemble", grip: "Put it back" };
let hold = null, backShown = "";
function holdStart() {
  const kind = backKind(); if (!kind) return null;
  const h = { kind, u: 0, e0: view.goalExplode };
  if (kind === "wheel" && activeSet) h.g0 = setState(activeSet).goal;
  return h;
}
function holdSet(h, u) {
  h.u = clamp(u); slide.style.setProperty("--u", h.u.toFixed(4)); slide.setAttribute("aria-valuenow", h.u.toFixed(2));
  if (h.kind === "unit" || h.kind === "explode") view.goalExplode = h.e0 * (1 - h.u);
  else if (h.kind === "wheel" && activeSet) setState(activeSet).goal = h.g0 * (1 - h.u);
  else if (h.kind === "part") card.style.opacity = String(1 - h.u);
}
function holdEnd(h, done) {
  card.style.opacity = "";
  if (!done) { holdSet(h, 0); slide.style.setProperty("--u", 0); return; }      // springs back
  slide.style.setProperty("--u", 0);
  if (h.kind === "explode") { view.goalExplode = 0; setView("board"); return; }
  if (h.kind === "wheel") { if (view.level === "wheel") { putBack(); leaveWheel(); } return; }
  back();
}
function holdAuto(h) {                         // a tap: the step plays back by itself
  const t0 = performance.now(), dur = h.kind === "part" ? 260 : 620;
  const step = (now) => { const k = clamp((now - t0) / dur); holdSet(h, k * k * (3 - 2 * k)); if (k < 1) requestAnimationFrame(step); else { hold = null; holdEnd(h, true); } };
  requestAnimationFrame(step);
}
slide.addEventListener("pointerdown", (e) => {
  if (hold || !ready || (REAL && REAL.busy)) return;
  const h = holdStart(); if (!h) return;
  try { slide.setPointerCapture(e.pointerId); } catch (_) {}
  slide.classList.add("drag"); hold = h; h.x0 = e.clientX; h.moved = 0;
});
slide.addEventListener("pointermove", (e) => {
  const h = hold; if (!h || h.auto) return;
  h.moved = Math.max(h.moved, Math.abs(e.clientX - h.x0)); if (h.moved < 4) return;
  const r = slide.getBoundingClientRect(); holdSet(h, (h.x0 - e.clientX) / (r.width - 42));    // back is to the left
});
function slideUp() {
  const h = hold; if (!h || h.auto) return; slide.classList.remove("drag");
  if (h.moved < 4) { h.auto = true; holdAuto(h); return; }
  hold = null; holdEnd(h, h.u > 0.5);
}
slide.addEventListener("pointerup", slideUp); slide.addEventListener("pointercancel", slideUp);
slide.addEventListener("keydown", (e) => {
  if (["Enter", " ", "ArrowLeft", "Home"].includes(e.key) && !hold) { e.preventDefault(); const h = holdStart(); if (h) { hold = h; h.auto = true; holdAuto(h); } }
});
function placeBack() {
  const k = backKind(), text = k ? BACK_TEXT[k] : "";
  if (text !== backShown) { backShown = text; if (text) { slideT.textContent = text; slide.setAttribute("aria-valuetext", text); slide.setAttribute("aria-label", text); } }
  dock.classList.toggle("on", !!k || !!hold);
}
function back() {
  if (view.part) { view.part = null; renderCard(); return; }
  if (view.level === "board" && view.goalExplode > 0.001) { view.goalExplode = 0; gripOffK = 0; setView("board"); return; }
  if (view.level === "board" && gripOffK > 0.5) { gripOffK = 0; return; }
  if (view.level === "wheel") { putBack(); return leaveWheel(); }
  if (view.level === "unit") return restore(trail.pop());
}
addEventListener("keydown", (e) => {
  if (BUILD && BUILD.active) { return; }      /* the build may have used it (the ring, the tool) */
  if (GAME && GAME.active) { if (e.key === " ") { e.preventDefault(); GAME.catchNow(); } return; }
  if (e.key === "Escape") back(); if (e.key.toLowerCase() === "e" && view.level === "board") { view.goalExplode = view.goalExplode ? 0 : 1; setView("board"); } });

// ---------------------------------------------------------------- the timeline on the left: every step of taking apart what is
// in front of you, as dots on a line. Drag the knob, or click a dot, to take it apart or put it together up to there; the
// Back under it leaves (it puts everything together first).
const TL_LABELS = {
  board: ["Assembled", "Lift the grip", "Take it all apart"],
  boardStages: ["Assembled", "Lift off the grip", "Take out the bolts", "Take the trucks off", "Take the trucks apart", "Slide off the wheels"],
  truck: ["Assembled", "Unscrew the kingpin nut", "Lift off the cup washer", "Lift off the bushing", "Lift off the hanger", "Lift off the bushing", "Lift off the cup washer"],
  wheel: ["On the truck", "Unscrew the axle nut", "Slide off the speed ring", "Pull off the wheel", "Press out the outer bearing", "Press out the inner bearing"],
};
const TL_BOTTOM = true;   /* the scale lies along the bottom with the back step at its start; false = the first version, upright on the left */
const tl = document.createElement("div"); tl.className = "tml off" + (TL_BOTTOM ? " h" : "");
tl.innerHTML = `<div class="tml-rail" role="slider" aria-label="Take apart" tabindex="0"><i class="tml-fill"></i><div class="tml-dots"></div><b class="tml-knob" aria-hidden="true"></b><span class="tml-tip"></span></div><span class="tml-count" aria-hidden="true"><span class="tml-dg"><i>0</i></span><span class="tml-dg"><i>0</i></span><em>/ 00</em></span>
  <button type="button" class="tml-back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg><span></span></button>`;
sheet.appendChild(tl);
const tlRail = tl.querySelector(".tml-rail"), tlDots = tl.querySelector(".tml-dots"), tlTip = tl.querySelector(".tml-tip"), tlBack = tl.querySelector(".tml-back");
let tlKey = "", tlDrag = null, tlC = null, tlBars = [], tlPrev = 0, tlNow = -1;
const tlCount = tl.querySelector(".tml-count"), tlDigits = [...tl.querySelectorAll(".tml-dg")];
// the step counter: each digit rolls on its own, the way the number went (an odometer)
function tlCountTo(now, n) {
  const txt = String(now).padStart(2, "0"), up = tlNow < 0 || now >= tlNow;
  tlCount.lastElementChild.textContent = "/ " + String(n).padStart(2, "0");
  tlDigits.forEach((dg, k) => {
    const cur = dg.lastElementChild; if (cur && cur.textContent === txt[k] && !cur.classList.contains("out")) return;
    if (tlNow < 0) { dg.innerHTML = `<i>${txt[k]}</i>`; return; }
    dg.querySelectorAll("i").forEach((o) => { o.classList.remove("in"); o.classList.add("out"); setTimeout(() => o.remove(), 400); });
    const ni = document.createElement("i"); ni.className = "in"; ni.textContent = txt[k]; dg.style.setProperty("--d", up ? "1" : "-1"); dg.appendChild(ni);
  });
  tlNow = now;
}
function tlContext() {
  if (!ready || (CONF && CONF.isOpen()) || view.part) return null;
  if (view.level === "wheel" && activeSet) { const st = setState(activeSet); return { key: "wheel:" + activeSet, labels: TL_LABELS.wheel, get: () => st.goal, shown: () => st.P, set: (v) => { st.goal = v; } }; }
  if (truckSteps()) { const st = tset(view.truck); return { key: "truck:" + view.truck, labels: TL_LABELS.truck, get: () => st.goal, shown: () => st.P, set: (v) => { st.goal = v; } }; }
  if (view.level === "board" && BOARD_STAGES) return { key: "board", labels: TL_LABELS.boardStages, get: () => view.goalExplode * NB, shown: () => view.explode * NB, set: (v) => { view.goalExplode = clamp(v / NB); } };
  if (view.level === "board") return { key: "board", labels: TL_LABELS.board,
    get: () => (view.goalExplode > 0.001 ? 1 + view.goalExplode : gripOffK), shown: () => (view.explode > 0.001 ? 1 + view.explode : gripLift),
    set: (v) => { view.goalExplode = clamp(v - 1); gripOffK = v <= 1 ? clamp(v) : 1 - clamp(v - 1); } };
  return null;
}
const tlTipAt = (k) => { if (!tlC) return; tlTip.textContent = tlC.labels[k]; tlTip.style.setProperty("--tk", (k / (tlC.labels.length - 1)).toFixed(4)); tlTip.classList.add("on"); };
const tlTipOff = () => tlTip.classList.remove("on");
const tlValueAt = (e) => { const r = tlRail.getBoundingClientRect(), n = tlC.labels.length - 1;
  return (TL_BOTTOM ? clamp((e.clientX - r.left) / Math.max(1, r.width)) : clamp((e.clientY - r.top) / Math.max(1, r.height))) * n; };
let tlDrag0 = 0;
tlRail.addEventListener("pointerdown", (e) => { if (!tlC) return; e.preventDefault(); tlDrag0 = Math.round(tlC.get()); tlRail.setPointerCapture(e.pointerId); const v = tlValueAt(e); tlDrag = { v }; tlC.set(v); tlTipAt(Math.round(v)); tl.classList.add("drag"); });
tlRail.addEventListener("pointermove", (e) => {
  if (!tlC) return;
  if (!tlDrag) { const v = tlValueAt(e), k = Math.round(v); if (Math.abs(v - k) < 0.3) tlTipAt(k); else tlTipOff(); return; }
  const v = tlValueAt(e); tlDrag.v = v; tlC.set(v); tlTipAt(Math.round(v));
});
const tlFrame = (before) => { const th = BOARD_STAGES ? 2.5 : 1.5; if (tlC && tlC.key === "board" && (before > th) !== (tlC.get() > th)) setView("board"); };
const tlUp = () => { if (!tlDrag) return; const v = Math.round(tlDrag.v); tlDrag = null; tl.classList.remove("drag"); if (tlC) { const b = tlDrag0; tlC.set(v); tlFrame(b); } tlTipOff(); updateModes(); };
tlRail.addEventListener("pointerup", tlUp); tlRail.addEventListener("pointercancel", tlUp); tlRail.addEventListener("pointerleave", () => { if (!tlDrag) tlTipOff(); });
tlRail.addEventListener("keydown", (e) => { if (!tlC) return; const n = tlC.labels.length - 1, g = Math.round(tlC.get());
  if (["ArrowDown", "ArrowRight"].includes(e.key)) { e.preventDefault(); tlC.set(Math.min(n, g + 1)); } if (["ArrowUp", "ArrowLeft"].includes(e.key)) { e.preventDefault(); tlC.set(Math.max(0, g - 1)); } });
tlBack.onclick = () => back();
// a scroll over the line takes apart (down) or puts together (up), as far as you scroll; when the wheel rests it settles on a step
let tlWheelT = 0, tlWheelBusy = false, tlWheel0 = 0;
tl.addEventListener("wheel", (e) => {
  if (!tlC) return; e.preventDefault();
  const n = tlC.labels.length - 1, d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, v = clamp(tlC.get() + d / 320, 0, n);
  if (!tlWheelBusy) tlWheel0 = Math.round(tlC.get());
  tlWheelBusy = true; tlC.set(v); tlTipAt(Math.round(v));
  clearTimeout(tlWheelT); tlWheelT = setTimeout(() => {
    tlWheelBusy = false; if (!tlC) return;
    const g = tlC.get(); let k = Math.round(g);
    if (k === tlWheel0 && Math.abs(g - tlWheel0) > 0.08) k = tlWheel0 + Math.sign(g - tlWheel0);     /* even a small scroll moves one whole step */
    tlC.set(clamp(k, 0, tlC.labels.length - 1)); tlFrame(tlWheel0); tlTipOff(); updateModes();
  }, 260);
}, { passive: false });
function placeTimeline(dt = 0.016) {
  const c = tlContext(), kind = ready ? backKind() : null;
  tl.classList.toggle("off", !c && !kind); tlRail.style.display = c ? "" : "none"; tlBack.style.display = kind ? "" : "none";
  if (kind) { const t = BACK_TEXT[kind]; if (tlBack.lastElementChild.textContent !== t) tlBack.lastElementChild.textContent = t; }
  tlC = c; if (!c) { tlKey = ""; return; }
  const n = c.labels.length - 1;
  if (c.key !== tlKey) {
    tlKey = c.key; tlRail.style.setProperty("--h", n * 40 + "px");
    let html = "";
    for (let k = 0; k <= n; k++) {
      html += `<i class="tml-dot" data-k="${k}" style="--k:${(k / n).toFixed(4)}"></i>`;
      if (k < n) for (let m = 1; m <= 7; m++) html += `<i class="tml-mini" style="--k:${((k + m / 8) / n).toFixed(4)}"></i>`;   /* finer marks between the steps */
    }
    tlDots.innerHTML = html;
    tlBars = [...tlDots.children].map((el) => ({ el, pos: parseFloat(el.style.getPropertyValue("--k")) * n, step: el.classList.contains("tml-dot"), h: 0 }));
    tlNow = -1; tlPrev = c.shown();
  }
  const g = c.get(), now = Math.round(g);
  tlRail.style.setProperty("--tp", clamp(c.shown() / n).toFixed(4)); tlRail.setAttribute("aria-valuenow", String(now)); tlRail.setAttribute("aria-valuemax", String(n)); tlRail.setAttribute("aria-valuetext", c.labels[now] || "");
  for (const d of tlDots.children) { if (d.dataset.k == null) continue; const k = +d.dataset.k; d.classList.toggle("done", k <= g + 1e-3); d.classList.toggle("now", k === now); }
  if (TL_BOTTOM) {
    // one even line of marks; only where you are it rises into a small hump
    const sh = c.shown(); tlPrev = sh;
    for (const b of tlBars) {
      const d = b.pos - sh, hump = Math.exp(-(d * d) / (2 * 0.22 * 0.22));
      const target = 13 * hump, rate = target > b.h ? 22 : 9;
      b.h += (target - b.h) * (1 - Math.exp(-dt * rate));
      b.el.style.height = (5 + b.h).toFixed(1) + "px";
      b.el.classList.toggle("past", b.pos <= sh + 0.02);
    }
    if (now !== tlNow) tlCountTo(now, n);
  }
}

// ---------------------------------------------------------------- the display panel: a quiet button bottom-left, a small table above it
const qbtn = document.createElement("button"); qbtn.type = "button"; qbtn.className = "qbtn"; qbtn.setAttribute("aria-label", "Display"); qbtn.setAttribute("aria-expanded", "false"); qbtn.title = "Display";
qbtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
const bbtn = document.createElement("button"); bbtn.type = "button"; bbtn.className = "qbtn gbtn bbtn"; bbtn.setAttribute("aria-label", "Build a board");
bbtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5a3.5 3.5 0 0 0 4.9 4.4l-8.6 8.6a2 2 0 1 1-2.8-2.8l8.6-8.6a3.5 3.5 0 0 0-2.1-1.6z"/><circle cx="8.2" cy="17.2" r=".6"/></svg><span class="gtip">Build a board</span>`;
bbtn.onclick = () => { if (BUILD) BUILD.enter(); };
const gbtn = document.createElement("button"); gbtn.type = "button"; gbtn.className = "qbtn gbtn"; gbtn.setAttribute("aria-label", "Trick mode");
gbtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 10c1 1.8 2.4 2.4 4.4 2.4h10.2c2 0 3.4-.6 4.4-2.4"/><circle cx="7.6" cy="16.2" r="1.7"/><circle cx="16.4" cy="16.2" r="1.7"/></svg><span class="gtip">Tricks</span>`;
const qp = document.createElement("div"); qp.className = "qpanel"; qp.setAttribute("role", "dialog"); qp.setAttribute("aria-label", "Display");
qp.innerHTML = `<div class="pop-h qh" title="Drag to move"><i class="grip" aria-hidden="true"></i><b>Display</b><button type="button" class="ix" id="qX" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="qrow qws"><span>Workshop</span><div class="qseg" data-qk="ws"><i class="qseg-hl"></i><button type="button" data-v="fast">Fast</button><button type="button" data-v="balanced">Balanced</button><button type="button" data-v="full">Full</button></div></div>
  <div class="qrow"><span>Mode</span><div class="qseg" data-qk="mode"><i class="qseg-hl"></i><button type="button" data-v="optimized">Optimized</button><button type="button" data-v="visual">Visual</button></div></div>
  <div class="qrow"><span>Focus effect</span><button type="button" class="qsw" data-qk="focus" role="switch" aria-checked="true" aria-label="Focus effect"><i></i></button></div>
  <div class="qrow"><span>Surface detail</span><span class="qend"><button type="button" class="qtune" id="qTune">Tune</button><button type="button" class="qsw" data-qk="grain" role="switch" aria-checked="true" aria-label="Surface detail"><i></i></button></span></div>
  <div class="qrow"><span>FPS meter</span><button type="button" class="qsw" data-qk="fps" role="switch" aria-checked="false" aria-label="FPS meter"><i></i></button></div>
  <div class="qrow"><span>Smooth motion</span><div class="qwake" role="slider" tabindex="0" aria-label="Smooth motion" aria-valuemin="0" aria-valuemax="100"></div></div>
  <div class="qrow"><span>Edge smoothing</span><div class="qseg" data-qk="sharp"><i class="qseg-hl"></i><button type="button" data-v="1">1×</button><button type="button" data-v="1.5">1.5×</button><button type="button" data-v="2">2×</button></div></div>`;
sheet.append(qbtn, qp);
const qw = qp.querySelector(".qwake"), QB = 22;
const applyQ = () => { applySharp(); if (REAL && REAL.setGrain) REAL.setGrain(QS.grain); };
qw.innerHTML = Array.from({ length: QB }, () => "<i></i>").join("");
const qbars = [...qw.children].map((el) => ({ el, h: 0 }));
let qwDrag = false, qwPrev = QS.smooth;
function qUI() {
  qp.querySelectorAll(".qsw").forEach((sw) => sw.setAttribute("aria-checked", String(!!QS[sw.dataset.qk])));
  qw.setAttribute("aria-valuenow", String(Math.round(QS.smooth * 100)));
  qp.querySelectorAll(".qseg").forEach((sg) => {
    const k = sg.dataset.qk, bs = [...sg.querySelectorAll("button")], on = bs.find((b) => String(b.dataset.v) === String(QS[k])) || bs[bs.length - 1];
    bs.forEach((b) => b.classList.toggle("on", b === on)); sg.style.setProperty("--hx", on.offsetLeft + "px"); sg.style.setProperty("--hw", on.offsetWidth + "px");
  });
}
const qOpen = (open) => { qp.classList.toggle("on", open); qbtn.setAttribute("aria-expanded", String(open)); if (open) requestAnimationFrame(qUI); };
qbtn.onclick = () => qOpen(!qp.classList.contains("on"));
gbtn.onclick = () => { if (GAME) GAME.enter(); };
qp.querySelector("#qX").onclick = () => qOpen(false);
// the panel moves by its header, like the customise card; it stays where you leave it
{ const hd = qp.querySelector(".qh");
  hd.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return; e.preventDefault();
    const r = sheet.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, l0 = qp.offsetLeft, t0 = qp.offsetTop;
    try { hd.setPointerCapture(e.pointerId); } catch (_) {} qp.classList.add("drag");
    hd.onpointermove = (m) => { qp.style.bottom = "auto";
      qp.style.left = Math.min(r.width - qp.offsetWidth - 8, Math.max(8, l0 + m.clientX - x0)) + "px";
      qp.style.top = Math.min(r.height - qp.offsetHeight - 8, Math.max(8, t0 + m.clientY - y0)) + "px"; };
    hd.onpointerup = () => { hd.onpointermove = null; qp.classList.remove("drag"); };
  }); }
addEventListener("pointerdown", (e) => { if (qp.classList.contains("on") && !qp.contains(e.target) && !qbtn.contains(e.target) && !sp.contains(e.target)) qOpen(false); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && qp.classList.contains("on")) qOpen(false); });
qp.querySelectorAll(".qsw").forEach((sw) => sw.onclick = () => { QS[sw.dataset.qk] = !QS[sw.dataset.qk]; applyQ(); saveQ(); qUI(); });
qp.querySelectorAll(".qseg").forEach((sg) => sg.querySelectorAll("button").forEach((b) => b.onclick = () => {
  const k = sg.dataset.qk;
  if (k === "mode") { QS.mode = b.dataset.v; Object.assign(QS, QMODES[QS.mode]); } else if (k === "ws") { QS.ws = b.dataset.v; if (BUILD && BUILD.active && BUILD.setTier) BUILD.setTier(QS.ws); } else QS[k] = +b.dataset.v;
  applyQ(); saveQ(); qUI();
}));
const qwSet = (x) => { const r = qw.getBoundingClientRect(); QS.smooth = clamp((x - r.left) / Math.max(1, r.width)); saveQ(); qUI(); };
qw.addEventListener("pointerdown", (e) => { qwDrag = true; qw.setPointerCapture(e.pointerId); qwSet(e.clientX); });
qw.addEventListener("pointermove", (e) => { if (qwDrag) qwSet(e.clientX); });
qw.addEventListener("pointerup", () => { qwDrag = false; }); qw.addEventListener("pointercancel", () => { qwDrag = false; });
qw.addEventListener("keydown", (e) => { const d = ["ArrowRight", "ArrowUp"].includes(e.key) ? 0.1 : ["ArrowLeft", "ArrowDown"].includes(e.key) ? -0.1 : 0; if (d) { e.preventDefault(); QS.smooth = clamp(QS.smooth + d); saveQ(); qUI(); } });
// ---- the Surface tuner: per kind of surface (wheel rubber, cast truck, steel) its grain size, its roughness swing, its relief;
// live, remembered here, and the numbers can be copied out to become the defaults
const SKEY = "skate.grain.v1";
const SURF = [["rubber", "Rubber · wheels"], ["cast", "Cast · hanger, baseplate"], ["steel", "Steel · axle, kingpin, bearings"]];
const SPARAM = [["Grain", 300, 4000, 10, "/m"], ["Roughness", 0, 0.3, 0.005, ""], ["Relief", 0, 0.6, 0.01, ""]];
const sp = document.createElement("div"); sp.className = "qpanel surfp"; sp.setAttribute("role", "dialog"); sp.setAttribute("aria-label", "Surface");
sp.innerHTML = `<div class="pop-h sh" title="Drag to move"><i class="grip" aria-hidden="true"></i><b>Surface</b><button type="button" class="ix" id="sX" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  ${SURF.map(([k, n]) => `<div class="sgrp"><p class="sgt">${n}</p>${SPARAM.map(([pn, lo, hi, st], i) => `<label class="srow"><span>${pn}</span><input type="range" min="${lo}" max="${hi}" step="${st}" data-k="${k}" data-i="${i}"><output data-o="${k}.${i}"></output></label>`).join("")}</div>`).join("")}
  <div class="sfoot"><button type="button" class="stbtn" id="sReset">Reset</button><button type="button" class="stbtn solid" id="sCopy">Copy values</button></div>`;
sheet.appendChild(sp);
function sUI() {
  if (!REAL || !REAL.getGrain) return; const g = REAL.getGrain();
  sp.querySelectorAll("input[type=range]").forEach((r) => { const v = g[r.dataset.k][+r.dataset.i]; r.value = v; sp.querySelector(`[data-o="${r.dataset.k}.${r.dataset.i}"]`).textContent = +r.dataset.i === 0 ? Math.round(v) : v.toFixed(3); });
}
const sSave = () => { try { localStorage.setItem(SKEY, JSON.stringify(REAL.getGrain())); } catch (_) {} };
sp.querySelectorAll("input[type=range]").forEach((r) => r.addEventListener("input", () => { REAL.setGrainValue(r.dataset.k, +r.dataset.i, +r.value); sSave(); sUI(); }));
const sOpen = (open) => { sp.classList.toggle("on", open); if (open) sUI(); };
qp.querySelector("#qTune").onclick = () => sOpen(!sp.classList.contains("on"));
sp.querySelector("#sX").onclick = () => sOpen(false);
sp.querySelector("#sReset").onclick = () => { const d = REAL.grainDefaults; for (const k in d) d[k].forEach((v, i) => REAL.setGrainValue(k, i, v)); try { localStorage.removeItem(SKEY); } catch (_) {} sUI(); };
sp.querySelector("#sCopy").onclick = async (e) => {
  const txt = JSON.stringify(REAL.getGrain()); let ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (_) {}
  const b = e.currentTarget; b.textContent = ok ? "Copied" : txt; setTimeout(() => { b.textContent = "Copy values"; }, ok ? 1400 : 6000);
};
// both panels move by their headers and stay where you leave them
function dragPanel(panel, hd) {
  hd.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return; e.preventDefault();
    const r = sheet.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, l0 = panel.offsetLeft, t0 = panel.offsetTop;
    try { hd.setPointerCapture(e.pointerId); } catch (_) {} panel.classList.add("drag");
    hd.onpointermove = (m) => { panel.style.bottom = "auto";
      panel.style.left = Math.min(r.width - panel.offsetWidth - 8, Math.max(8, l0 + m.clientX - x0)) + "px";
      panel.style.top = Math.min(r.height - panel.offsetHeight - 8, Math.max(8, t0 + m.clientY - y0)) + "px"; };
    hd.onpointerup = () => { hd.onpointermove = null; panel.classList.remove("drag"); };
  });
}
dragPanel(sp, sp.querySelector(".sh"));
// ---- the FPS meter (top left, when switched on): frames a second, with the last dozen seconds as bars
const fpsEl = document.createElement("div"); fpsEl.className = "fpsm"; fpsEl.setAttribute("aria-hidden", "true");
fpsEl.innerHTML = `<b>--</b><span>FPS</span><i class="fpsb">${"<em></em>".repeat(24)}</i>`; sheet.appendChild(fpsEl);
const fpsBars = [...fpsEl.querySelectorAll("em")], fpsHist = []; let fpsN = 0, fpsT = performance.now();
function placeFps() {
  fpsEl.classList.toggle("on", !!QS.fps); if (!QS.fps) return;
  fpsN++; const now = performance.now(); if (now - fpsT < 500) return;
  const f = (fpsN * 1000) / (now - fpsT); fpsN = 0; fpsT = now; fpsEl.firstElementChild.textContent = Math.round(f);
  fpsHist.push(f); if (fpsHist.length > 24) fpsHist.shift();
  fpsBars.forEach((e, k) => { const v = fpsHist[k - (24 - fpsHist.length)]; e.style.height = (v ? Math.max(2, Math.min(16, (v / 60) * 14)) : 2) + "px"; e.classList.toggle("low", !!v && v < 45); });
}
// the smooth-motion bars: a hump where the value is, and a wake behind a fast drag (as the scale at the bottom)
function placeQ(dt) {
  if (!qp.classList.contains("on")) return;
  const sp = Math.min(1, Math.abs((QS.smooth - qwPrev) / Math.max(dt, 1e-3)) * 0.5); qwPrev = QS.smooth;
  qbars.forEach((b, k) => { const p = (k + 0.5) / QB, d = p - QS.smooth, t = 9 * Math.exp(-(d * d) / (2 * 0.045 * 0.045)) + 9 * sp * Math.exp(-(d * d) / (2 * 0.16 * 0.16));
    b.h += (t - b.h) * (1 - Math.exp(-dt * (t > b.h ? 22 : 6))); b.el.style.height = (6 + b.h).toFixed(1) + "px"; b.el.classList.toggle("on", p <= QS.smooth + 1e-3); });
}
// the top switch: a soft block slides under the chosen look
const segHl = document.createElement("i"); segHl.className = "seg-hl"; $("looks").prepend(segHl);
let segKey = "";
function placeSeg() {
  const on = $("looks").querySelector('[aria-selected="true"]'); if (!on) return;
  const k = on.offsetLeft + ":" + on.offsetWidth; if (k === segKey) return; segKey = k;
  segHl.style.setProperty("--hx", on.offsetLeft + "px"); segHl.style.setProperty("--hw", on.offsetWidth + "px");
}

// ---------------------------------------------------------------- the card
const card = $("card");
function specGrid(specs) { return `<dl class="specs">${specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`; }
function renderCard() {
  if (view.level === "wheel") { card.innerHTML = wheelPanel(); bindWheelPanel(); card.classList.add("on"); $("hint").style.opacity = 0; return; }
  const s = view.part ? SPEC[view.part] : view.level === "unit" ? UNITS[view.unit] : null;
  $("hint").style.opacity = s ? 0 : 1;
  if (!s) { card.classList.remove("on"); return; }
  const list = view.level === "unit" ? CALLOUTS[view.unit] || [] : [], idx = view.part ? list.findIndex((c) => c[0] === view.part) : -1;
  const no = idx >= 0 ? String(idx + 1).padStart(2, "0") : view.part ? "—" : "UNIT";
  card.innerHTML = `<div class="card-h"><span class="no">${no}</span><b>${s.name}</b><button class="x" type="button" id="cBack">${view.part ? "Close" : "Back"} ✕</button></div><p>${s.text}</p>${specGrid(s.specs)}`;
  $("cBack").onclick = back; card.classList.add("on");
}

// ---------------------------------------------------------------- the wheel: unscrew, slide off, change, put back
const COLORS = [["#f3efe4", "Natural"], ["#ffffff", "White"], ["#1f1f1f", "Black"], ["#d9412b", "Red"], ["#f2c230", "Yellow"], ["#7fd3b0", "Mint"], ["#f39ab8", "Pink"], ["#3f63d6", "Blue"]];
let wheelColor = "#f3efe4", wheelSize = 54, wheelShape = "classic", wheelHard = "99A", wheelScope = "all", wheelReal = false, activeSet = null;
const wheelMats = {};
const HARD = { "83B": 0.62, "99A": 0.42, "101A": 0.32 };
function buildWheelMats() { for (const i of LIST) if (i.key === "wheel" || i.key === "wheel_conical") wheelMats[i.name] = new THREE.MeshPhysicalMaterial({ color: wheelColor, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color("#ffffff"), polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }); }

function setsOf(id) { return LIST.filter((i) => i.set === id); }
function applyWheel(target) {
  const ids = wheelScope === "all" || !activeSet ? [...new Set(LIST.filter((i) => i.set).map((i) => i.set))] : [activeSet];
  for (const i of LIST) {
    if ((i.key !== "wheel" && i.key !== "wheel_conical") || !ids.includes(i.set)) continue;
    const m = wheelMats[i.name]; m.color.set(wheelColor); m.roughness = HARD[wheelHard];
    i.obj.material = m; i.real = true;
    i.size = wheelSize; i.shape = wheelShape;
  }
  for (const i of LIST) if (i.key === "wheel" || i.key === "wheel_conical") i.obj.visible = visibleIn(i);
}
function stepsList() {
  const P = activeSet ? setState(activeSet).goal : 0;
  return `<ol class="steps">${STEPS.map(([n], k) => `<li class="${P >= k + 1 - 1e-3 ? "off" : P > k ? "now" : ""}"><i>${k + 1}</i>${n}<span>${P >= k + 1 - 1e-3 ? "off" : P > k ? "…" : "on"}</span></li>`).join("")}</ol>`;
}
function wheelPanel() {
  if (!activeSet || setState(activeSet).goal < 3 - 1e-3) return `<div class="card-h"><span class="no">UNIT</span><b>Wheel</b><button class="x" type="button" id="cBack">Back ✕</button></div>
    <p>Click the wheel to take it apart, one part at a time. Scroll to look closer. The slide at the bottom puts it back together.</p>${stepsList()}`;
  const sw = COLORS.map(([c, n]) => `<button type="button" data-c="${c}" aria-label="${n}" title="${n}" aria-pressed="${c === wheelColor}" style="background:${c}"></button>`).join("");
  const seg = (name, opts, cur) => `<div class="seg" data-k="${name}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join("")}</div>`;
  return `<div class="card-h"><span class="no">UNIT</span><b>Wheel</b><button class="x" type="button" id="cBack">Back ✕</button></div>
    <div class="row"><span>Change</span>${seg("scope", [["all", "All four"], ["one", "This one"]], wheelScope)}</div>
    <div class="row"><span>Colour</span><div class="sw" id="sw">${sw}</div></div>
    <div class="row"><span>Diameter</span>${seg("size", [[52, "52"], [54, "54"], [56, "56"], [58, "58 mm"]], wheelSize)}</div>
    <div class="row"><span>Shape</span>${seg("shape", [["classic", "Classic"], ["conical", "Conical"]], wheelShape)}</div>
    <div class="row"><span>Hardness</span>${seg("hard", [["83B", "83B"], ["99A", "99A"], ["101A", "101A"]], wheelHard)}</div>
    ${stepsList()}`;
}
function bindWheelPanel() {
  const cb = $("cBack"); if (cb) cb.onclick = back;
  card.querySelectorAll("#sw button").forEach((b) => b.onclick = () => { wheelColor = b.dataset.c; applyWheel(); renderCard(); });
  card.querySelectorAll(".seg").forEach((sg) => sg.querySelectorAll("button").forEach((b) => b.onclick = () => {
    const k = sg.dataset.k, v = b.dataset.v;
    if (k === "scope") wheelScope = v; if (k === "size") wheelSize = +v; if (k === "shape") wheelShape = v; if (k === "hard") wheelHard = v;
    applyWheel(); renderCard();
  }));
}
// ---- taking a wheel apart: scroll down over it to unscrew, part by part, in the real order; drag a part back onto the axle to
// put it on (it snaps and screws itself in). Order on the axle, from the hanger out: inner speed ring, wheel (bearings + spacer),
// outer speed ring, axle nut. It comes apart in reverse, and the bearings are pressed out of the wheel last.
const STEPS = [["axle nut", "Click to unscrew"], ["speed ring", "Click to slide it off"], ["wheel", "Click to pull it off"], ["outer bearing", "Click to press it out"], ["inner bearing", "Click to press it out"]];
const NSTEP = STEPS.length;
const PARK = [0.13, 0.115, 0.07, 0.03, 0.026];           // how far each step travels along the axle once off
const stepOf = (key) => key === "axle_nut" ? 0 : key === "washer_out" ? 1 : ["wheel", "wheel_conical", "spacer"].includes(key) ? 2 : key === "bearing_out" ? 3 : key === "bearing_in" ? 4 : -1;
const sets = {};
const setState = (id) => (sets[id] ||= { P: 0, goal: 0 });
let lastStepShown = -1;
function enterWheel(setId) {
  if (view.level === "wheel" && activeSet === setId) return;
  if (view.level !== "wheel") pushState();          // remember the view first (exploded or not), then close the board up
  view.goalExplode = 0;
  for (const id in sets) if (id !== setId) sets[id].goal = 0;
  activeSet = setId; setState(setId); view.level = "wheel"; view.part = null;
  const w = LIST.find((i) => i.set === setId && i.key === "wheel");
  Object.assign(camG, { half: 0.13, az: w.out > 0 ? 0.55 : Math.PI - 0.55, el: 0.32 });
  wheelReal = true; applyWheel(); lastStepShown = -1; renderCard(); updateHint(); updateModes();
}
function takeOff(setId) { enterWheel(setId); setState(setId).goal = 3; }
function putBack() { if (activeSet) setState(activeSet).goal = 0; }
function leaveWheel() { if (view.level !== "wheel") return; activeSet = null; restore(trail.pop()); }
function scrollSet(setId, dy) { enterWheel(setId); const st = setState(setId); st.goal = clamp(st.goal + dy / 420, 0, NSTEP); }
function wheelAnim(i, out, quat) {
  const s = sets[i.set]; if (!s || s.P <= 1e-4) return;
  const P = s.P, dir = i.out, st = (n) => clamp(P - n);
  let d = 0, spin = 0;
  if (i.key === "axle_nut") {
    const a = st(0), thread = clamp(a / 0.75), lift = smooth((a - 0.75) / 0.25);
    d = 0.0062 * thread + (PARK[0] - 0.0062) * lift; spin = -dir * thread * Math.PI * 2 * 5.8;      // 24 tpi: ~6 turns off the thread
  } else if (i.key === "washer_out") d = PARK[1] * smooth(st(1));
  else if (stepOf(i.key) >= 2) {
    d = PARK[2] * smooth(st(2)); spin = dir * smooth(st(2)) * Math.PI * 0.6;
    if (i.key === "bearing_out") d += PARK[3] * smooth(st(3));
    if (i.key === "bearing_in") d -= PARK[4] * smooth(st(4));
  } else return;
  out.z += dir * d;
  if (spin) quat.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin));
}
// ---- taking a truck apart, the same way: from the road side in. The kingpin nut turns off its thread, then the cup washer,
// the road-side bushing, the hanger (it slides off the kingpin and out of the pivot cup, the axle with it), the board-side
// bushing and its washer. Each part parks where the exploded drawing has it; dragged back towards the kingpin, it snaps on.
const TSTEPS = [["kingpin nut", "Click to unscrew"], ["cup washer", "Click to lift it off"], ["bushing", "Click to lift it off"], ["hanger", "Click to lift it off"], ["bushing", "Click to lift it off"], ["cup washer", "Click to lift it off"]];
const NT = TSTEPS.length;
const TSTEP_OF = { kingpin_nut: 0, washer_bottom: 1, bushing_bottom: 2, hanger: 3, axle: 3, washer_in: 3, washer_out: 3, axle_nut: 3, bushing_top: 4, washer_top: 5 };
const TSTEP_KEY = ["kingpin_nut", "washer_bottom", "bushing_bottom", "hanger", "bushing_top", "washer_top"];
const tsets = {}, tset = (T) => (tsets[T] ||= { P: 0, goal: 0 });
const truckDist = (key) => (TRUCK[TSTEP_OF[key] === 3 ? "hanger" : key] || [0])[0] * 0.55;     /* parked close by, not as far as in the drawing */
function truckStep(i, out, quat) {
  const s = tsets[i.truck], k = TSTEP_OF[i.key]; if (!s || k == null || s.P <= 1e-4) return false;
  const a = clamp(s.P - k), T = truckDist(i.key); let d, spin = 0;
  if (i.key === "kingpin_nut") { const thread = clamp(a / 0.7), lift = smooth((a - 0.7) / 0.3); d = 0.006 * thread + (T - 0.006) * lift; spin = thread * Math.PI * 2 * 5; }
  else d = T * smooth(a);
  out.addScaledVector(i.kd, d);
  if (spin) quat.premultiply(new THREE.Quaternion().setFromAxisAngle(i.kd, spin));
  return true;
}
const truckSteps = () => view.level === "unit" && view.unit === "truck";
// the chip that tells what the next move is, beside the part it is about
const chip = document.createElement("div"); chip.className = "chip"; sheet.appendChild(chip);
function placeChip() {
  if (truckSteps() && ready) {
    const ts = tset(view.truck), next = Math.min(NT - 1, Math.floor(ts.goal + 1e-3)), done = ts.goal >= NT - 1e-3;
    const i = LIST.find((x) => x.truck === view.truck && x.key === TSTEP_KEY[done ? 0 : next]); if (!i) { chip.style.opacity = 0; return; }
    const w = i.obj.localToWorld(i.cLocal.clone()).project(viewCam());
    chip.innerHTML = done ? "Click a part to put it back" : `${TSTEPS[next][1]}<b>${TSTEPS[next][0]}</b>`;
    chip.style.left = ((w.x * 0.5 + 0.5) * W) + "px"; chip.style.top = ((-w.y * 0.5 + 0.5) * H) + "px"; chip.style.opacity = 1; return;
  }
  const s = activeSet && sets[activeSet];
  if (view.level !== "wheel" || !s) { chip.style.opacity = 0; return; }
  const next = Math.min(NSTEP - 1, Math.floor(s.goal + 1e-3)), done = s.goal >= NSTEP - 1e-3;
  const key = ["axle_nut", "washer_out", "wheel", "bearing_out", "bearing_in"][done ? 0 : next];
  const i = LIST.find((x) => x.set === activeSet && x.key === key); if (!i) return;
  const w = i.obj.localToWorld(i.cLocal.clone()).project(viewCam());
  chip.innerHTML = done ? "Click a part to put it back" : `${STEPS[next][1]}<b>${STEPS[next][0]}</b>`;
  chip.style.left = ((w.x * 0.5 + 0.5) * W) + "px"; chip.style.top = ((-w.y * 0.5 + 0.5) * H) + "px"; chip.style.opacity = 1;
}

// ---------------------------------------------------------------- callouts
const leaders = $("leaders"), labels = $("labels");
const CALLOUTS = {
  board: [["grip", "Grip tape"], ["bolt", "Bolts"], ["deck", "Deck"], ["riser", "Riser pad"], ["baseplate", "Baseplate"], ["bushing_top", "Bushings"], ["hanger", "Hanger"],
    ["kingpin_nut", "Kingpin nut"], ["nut", "Lock nuts"], ["bearing_in", "Bearings"], ["wheel", "Wheel"], ["axle_nut", "Axle nut"], ["washer_out", "Speed ring"]],
  truck: [["baseplate", "Baseplate"], ["pivot_cup", "Pivot cup"], ["kingpin", "Kingpin"], ["washer_top", "Cup washer"], ["bushing_top", "Bushing"], ["hanger", "Hanger"], ["axle", "Axle"],
    ["bushing_bottom", "Bushing"], ["washer_bottom", "Cup washer"], ["kingpin_nut", "Kingpin nut"], ["washer_in", "Speed ring"], ["axle_nut", "Axle nut"], ["riser", "Riser pad"]],
  hardware: [["bolt", "Countersunk bolt"], ["nut", "Nylon lock nut"]],
  deckunit: [["grip", "Grip tape"], ["deck", "Deck · 7 ply maple"]],
};
const labEls = new Map(), labA = new Map();
// on the exploded board the names stay quiet: only the part under the pointer (or the open one) gets its callout
const ALIAS = { bushing_bottom: "bushing_top", washer_top: "bushing_top", washer_bottom: "bushing_top", bearing_out: "bearing_in", spacer: "bearing_in", wheel_conical: "wheel",
  washer_in: "washer_out", axle: "hanger", pivot_cup: "hanger", kingpin: "kingpin_nut" };
const calloutKey = (k) => (k && ALIAS[k]) || k;
function anchorFor(key) {
  const cand = LIST.filter((i) => i.key === key && i.obj.visible);
  if (!cand.length) return null;
  if (view.level === "board") { const pick = cand.find((i) => i.truck === "B" && (i.out == null || i.out > 0) && (i.idx === 0 || i.idx === 1)) || cand[0]; return pick; }
  if (view.unit === "truck") return cand.find((i) => i.out == null || i.out > 0) || cand[0];
  return cand[0];
}
function drawCallouts(k) {
  const list = view.level === "board" ? CALLOUTS.board : view.level === "unit" ? CALLOUTS[view.unit] : [];
  const show = (view.level === "board" ? view.explode : view.level === "unit" ? view.explode : 0) > 0.75 && !THUMB ? 1 : 0;
  const items = [];
  for (const [key, text] of list) {
    const i = view.level === "board" && hoverInfo && calloutKey(hoverInfo.key) === key ? hoverInfo : anchorFor(key); if (!i) continue;   // point at the one under the pointer
    const w = i.obj.localToWorld(i.cLocal.clone()).project(viewCam());
    items.push({ key, text, x: (w.x * 0.5 + 0.5) * W, y: (-w.y * 0.5 + 0.5) * H, i });
  }
  const mid = items.length ? (Math.min(...items.map((i) => i.x)) + Math.max(...items.map((i) => i.x))) / 2 : W / 2;
  const left = items.filter((it) => it.x < mid).sort((a, b) => a.y - b.y), right = items.filter((it) => it.x >= mid).sort((a, b) => a.y - b.y);
  const spread = (arr) => { const gap = 22, top = 70, bot = H - 140; for (let n = 0; n < arr.length; n++) arr[n].ly = Math.max(arr[n].y, n ? arr[n - 1].ly + gap : top); for (let n = arr.length - 1; n >= 0; n--) arr[n].ly = Math.min(arr[n].ly, n < arr.length - 1 ? arr[n + 1].ly - gap : bot); };
  spread(left); spread(right);
  const xs = items.map((it) => it.x), panelL = card.classList.contains("on") && W > 700 ? W - card.offsetWidth - 48 : W - 28;
  const colL = Math.max(28, Math.min(...xs, W / 2) - 200), colR = Math.min(panelL, Math.max(...xs, W / 2) + 200);
  let svg = "";
  const seen = new Set();
  for (const it of [...left, ...right]) {
    const isL = it.x < mid, lx = isL ? colL : colR, elbow = isL ? colL + 110 : colR - 110;
    seen.add(it.key);
    let el = labEls.get(it.key); if (!el) { el = document.createElement("div"); el.className = "lab"; el.dataset.key = it.key; labels.appendChild(el); labEls.set(it.key, el);
      el.addEventListener("mouseenter", () => { hoverKey = it.key; }); el.addEventListener("mouseleave", () => { hoverKey = null; }); el.addEventListener("click", () => clickPart(anchorFor(it.key))); }
    const focus = calloutKey(hoverKey) === it.key || calloutKey(view.part) === it.key;
    const want = show * (view.level === "board" ? (focus ? 1 : 0) : 1);
    const a = (labA.get(it.key) || 0) + (want - (labA.get(it.key) || 0)) * 0.22; labA.set(it.key, a < 0.01 && !want ? 0 : a);
    const html = `<i>${String(list.findIndex((c) => c[0] === it.key) + 1).padStart(2, "0")}</i><span>${it.text}</span>`;
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
    el.classList.toggle("r", !isL); el.style.left = lx + "px"; el.style.top = it.ly + "px";
    el.style.opacity = a; el.style.translate = `${isL ? "0" : "-100%"} calc(-50% + ${(1 - a) * 6}px)`; el.style.pointerEvents = a > 0.5 ? "auto" : "none";
    el.classList.toggle("on", focus);
    if (a > 0.01) {                           // the leader draws itself out from the part towards its name
      const ex = it.x + (elbow - it.x) * Math.min(1, a * 1.6), ey = it.y + (it.ly - it.y) * Math.min(1, a * 1.6);
      const lx2 = isL ? lx + el.offsetWidth : lx - el.offsetWidth, hx = elbow + (lx2 - elbow) * Math.max(0, a * 1.6 - 0.6) / 1;
      svg += `<polyline points="${a > 0.62 ? `${hx},${it.ly} ` : ""}${ex},${ey} ${it.x},${it.y}" opacity="${Math.min(1, a * 1.4)}"/><circle cx="${it.x}" cy="${it.y}" r="${2 * Math.min(1, a * 2)}"/>`;
    }
  }
  for (const [key, el] of labEls) if (!seen.has(key)) { el.style.opacity = 0; labA.set(key, 0); }
  leaders.innerHTML = svg;
}

// ---------------------------------------------------------------- pointer: turn, zoom, hover, click
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let drag = null, hoverKey = null, hoverInfo = null;
function pick(e) { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, viewCam());
  const hits = ray.intersectObjects(LIST.filter((i) => i.obj.visible && !i.hidden).map((i) => i.obj), false); if (hits.length) return hits[0].object.userData.info;
  if (view.level !== "wheel" && !truckSteps()) return null;
  let best = null, bd = 40 * 40; const c = new THREE.Vector3();
  for (const i of LIST) { if (!i.obj.visible || i.hidden) continue; if (view.level === "wheel" ? i.set !== activeSet : i.truck !== view.truck) continue;
    i.obj.localToWorld(c.copy(i.cLocal)).project(viewCam()); const dx = (c.x * 0.5 + 0.5) * W - (e.clientX - r.left), dy = (-c.y * 0.5 + 0.5) * H - (e.clientY - r.top), d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = i; } }
  return best; }
// pan as in a 3D program: hold the wheel (or the right button, or Shift with the left) and drag; the view slides, it does not turn
const panOff = new THREE.Vector3(); let panLevel = null;
function panBy(dx, dy) {
  const hh = camS.half * Math.max(1, 1.15 / (W / H)) * (W > 700 ? 1 : 1.25), k = (2 * hh) / H;
  const rx = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), uy = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
  const off = rx.multiplyScalar(-dx * k).add(uy.multiplyScalar(dy * k));
  if (view.level === "unit" || view.level === "wheel") panOff.add(off);
  camG.tx += off.x; camG.ty += off.y; camG.tz += off.z; camS.tx += off.x; camS.ty += off.y; camS.tz += off.z;
}
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  if (BUILD && BUILD.active) return;
  if (GAME && GAME.active) { GAME.canvasDown(e); return; }        /* in the trick mode the board is the game's: a click picks it up (or catches it) */
  if (e.button === 1) e.preventDefault();                    /* no autoscroll on the wheel */
  canvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, moved: 0, btn: e.button, pan: e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey) }; canvas.classList.add("drag");
  if (drag.pan) { canvas.classList.add("panning"); return; }
  if (e.button === 0 && ready) pressStart(drag, e);
  if (truckSteps() && ready && e.button === 0) {
    const i = pick(e), ts = tset(view.truck), k = i && i.truck === view.truck ? TSTEP_OF[i.key] : null;
    if (k != null && ts.goal > k + 0.02) {
      const c = i.obj.localToWorld(i.cLocal.clone()), dw = i.kd.clone().applyQuaternion(root.quaternion);
      const a = c.clone().project(viewCam()), b = c.clone().addScaledVector(dw, truckDist(i.key)).project(viewCam());
      const vx = (b.x - a.x) * 0.5 * W, vy = -(b.y - a.y) * 0.5 * H, len = Math.hypot(vx, vy) || 1;
      drag.tpart = { k, t0: clamp(ts.goal - k), ux: vx / len, uy: vy / len, len, x0: e.clientX, y0: e.clientY };
    }
  }
  // grabbing a part that is off: drag it along the axle (towards it puts it back)
  if (view.level === "wheel" && ready) {
    const i = pick(e), st = activeSet && sets[activeSet];
    if (i && i.set === activeSet && stepOf(i.key) >= 0 && st && st.goal > stepOf(i.key) + 0.02) {
      const k = stepOf(i.key), c = i.obj.localToWorld(i.cLocal.clone()), a = c.clone().project(viewCam()), b = c.clone().add(new THREE.Vector3(0, 0, i.out * PARK[k])).project(viewCam());
      const vx = (b.x - a.x) * 0.5 * W, vy = -(b.y - a.y) * 0.5 * H, len = Math.hypot(vx, vy) || 1;
      drag.part = { k, t0: clamp(st.goal - k), ux: vx / len, uy: vy / len, len, x0: e.clientX, y0: e.clientY };
    }
  }
});
canvas.addEventListener("pointermove", (e) => {
  if (drag && drag.tpart) { const dp = drag.tpart, along = (e.clientX - dp.x0) * dp.ux + (e.clientY - dp.y0) * dp.uy; drag.moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) + 1;
    pressCancel(drag); tset(view.truck).goal = dp.k + clamp(dp.t0 + along / dp.len); canvas.classList.add("drag"); return; }
  if (drag && drag.part) { const dp = drag.part, along = (e.clientX - dp.x0) * dp.ux + (e.clientY - dp.y0) * dp.uy; drag.moved += 1;
    setState(activeSet).goal = dp.k + clamp(dp.t0 + along / dp.len); canvas.classList.add("drag"); return; }
  if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 4) pressCancel(drag);
    if (drag.pan) { panBy(dx, dy); return; }
    camG.az -= dx * 0.008; camG.el = clamp(camG.el + dy * 0.006, -1.3, 1.3); camS.az = camG.az; camS.el = camG.el; return; }
  if (!ready) return; const i = pick(e); hoverInfo = i; hoverKey = i ? i.key : null; canvas.classList.toggle("hover", !!i);
  if (CONF) CONF.hover(REAL && REAL.mode === "real" && !REAL.busy ? i : null);
  if (REAL && REAL.setHover) REAL.setHover(REAL.mode === "real" && !REAL.busy && camS.half > 0.16 && !(GAME && GAME.active) && !(BUILD && BUILD.active) && i && i.obj ? [i.obj] : null);
});
canvas.addEventListener("pointerup", (e) => {
  canvas.classList.remove("drag", "panning"); const d = drag; drag = null;
  if (d) pressCancel(d);
  if (d && d.tpart) { const ts = tset(view.truck), t = ts.goal - d.tpart.k; ts.goal = t < 0.55 ? d.tpart.k : Math.max(d.tpart.k + 1, d.tpart.k + d.tpart.t0); return; }   /* it snaps: on, or back off */
  if (d && d.long) return;                                                  /* the hold already took it apart */
  if (d && d.pan) { if (d.btn === 2 && d.moved < 5 && ready) { lastUp = { x: e.clientX, y: e.clientY }; customise(pick(e)); } return; }
  if (d && d.part) { const st = setState(activeSet), t = st.goal - d.part.k; st.goal = t < 0.55 ? d.part.k : Math.max(d.part.k + 1, d.part.k + d.part.t0); return; }   // it snaps: on, or back off
  if (d && d.moved < 5 && ready) { lastUp = { x: e.clientX, y: e.clientY }; tap(pick(e)); }
});
// ---- customising: a right click (or a hold) on a part opens the ring of its versions round the pointer, as in the workshop;
// the deck (and what has no ring) gets the card beside it
const vw = document.createElement("div"); vw.className = "bvers"; vw.setAttribute("role", "menu"); queueMicrotask(() => sheet.append(vw));
let V = null; const TAU2 = Math.PI * 2;
const ringKind = (i) => { const k = (i && i.key) || ""; return /wheel/.test(k) ? "wheel" : /bushing/.test(k) ? "bushing" : /hanger|baseplate|kingpin$|axle$|pivot/.test(k) ? "truck" : /bolt|nut|washer/.test(k) ? "nut" : /^grip/.test(k) ? "deck" : null; };
function versClose() { if (!V) return; V = null; vw.classList.remove("in"); vw.classList.add("out"); clearTimeout(vw._t); vw._t = setTimeout(() => { if (!V) vw.classList.remove("on", "out"); }, 420 + vw.querySelectorAll(".bv-s").length * 28); }
let thumbR = null; const thumbCache = {};
function thumb(kind, color) {
  const key = kind + color; if (thumbCache[key]) return thumbCache[key];
  const src = LIST.find((i) => i.key === (kind === "wheel" ? "wheel" : "bushing_top")); if (!src) return "";
  if (!thumbR) { const cv = document.createElement("canvas"); cv.width = cv.height = 112;
    thumbR = { r: new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }), scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(30, 1, 0.0005, 10) };
    thumbR.r.setPixelRatio(1); thumbR.r.outputColorSpace = THREE.SRGBColorSpace; thumbR.r.toneMapping = THREE.ACESFilmicToneMapping;
    const hl = new THREE.HemisphereLight("#fff6ea", "#5a4a3c", 1.5), dl = new THREE.DirectionalLight("#ffffff", 2.4); dl.position.set(1, 2, 1.6); thumbR.scene.add(hl, dl); }
  const g = src.obj.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const bs = g.boundingSphere;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: kind === "wheel" ? 0.5 : 0.62 })); m.position.copy(bs.center).negate();
  const grp = new THREE.Group(); grp.add(m); grp.rotation.set(kind === "wheel" ? 0.45 : -0.55, kind === "wheel" ? 0.75 : 0.35, 0); thumbR.scene.add(grp);
  thumbR.cam.position.set(0, 0, (bs.radius / Math.sin(THREE.MathUtils.degToRad(15))) * 1.02); thumbR.cam.lookAt(0, 0, 0);
  thumbR.r.setClearColor(0, 0); thumbR.r.render(thumbR.scene, thumbR.cam); const url = thumbR.r.domElement.toDataURL("image/png");
  thumbR.scene.remove(grp); m.material.dispose(); return (thumbCache[key] = url);
}
function versOpen(x, y, kind) {
  const o = kind && CONF && CONF.options && CONF.options(kind); if (!o || !o.list.length) return false;
  const r = sheet.getBoundingClientRect(), n = o.list.length, R = o.preview ? (n > 6 ? 96 : 84) : n > 6 ? 74 : 62;
  vw.style.left = x - r.left + "px"; vw.style.top = y - r.top + "px";
  vw.innerHTML = (o.preview ? "" : `<b class="bv-t">${o.title}</b>`) + o.list.map((it, i) => { const a = -Math.PI / 2 + (i / n) * TAU2;
    return `<button type="button" role="menuitem" class="bv-s${String(it.v) === String(o.now) ? " on" : ""}" data-i="${i}" style="--x:${(Math.cos(a) * R).toFixed(1)}px;--y:${(Math.sin(a) * R).toFixed(1)}px;--c:${it.c}${o.preview ? `;--im:url(${thumb(o.preview, it.c)})` : ""}" aria-label="${it.name}" title="${it.name}"><i></i>${o.preview ? `<em class="bd">${it.badge || it.name}</em>` : `<span>${it.name}</span>`}</button>`; }).join("");
  vw.querySelectorAll(".bv-s").forEach((bt, i) => { bt.style.setProperty("--d", `${i * 38}ms`); bt.style.setProperty("--do", `${(n - 1 - i) * 26}ms`); });
  vw.classList.toggle("prev", !!o.preview); if (o.preview) vw.querySelectorAll(".bv-s").forEach((bt) => bt.classList.add("img"));
  vw.querySelectorAll(".bv-s").forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); versPick(+b.dataset.i); }; });
  clearTimeout(vw._t); vw.classList.remove("in", "out"); vw.classList.add("on"); void vw.offsetWidth; requestAnimationFrame(() => vw.classList.add("in")); V = { o, x, y, n, hi: -1 };
  return true;
}
function versHi(e) { if (!V) return; const dx = e.clientX - V.x, dy = e.clientY - V.y; V.hi = Math.hypot(dx, dy) < 24 ? -1 : (Math.round(((Math.atan2(dy, dx) + Math.PI / 2) / TAU2) * V.n) % V.n + V.n) % V.n; vw.querySelectorAll(".bv-s").forEach((b, i) => b.classList.toggle("hi", i === V.hi)); }
function versPick(i) { if (!V) return; const it = V.o.list[i]; for (const [g, k] of V.o.keys) CONF.choose(g, k, it.v); versClose(); }
addEventListener("pointermove", versHi);
addEventListener("pointerdown", (e) => { if (V && !vw.contains(e.target)) versClose(); }, true);
addEventListener("keydown", (e) => { if (e.key === "Escape" && V) { e.preventDefault(); versClose(); } }, true);
vw.addEventListener("contextmenu", (e) => e.preventDefault());
// ---- customising, apart from taking apart: a right click, or holding a press (a ring fills round the pointer)
const holdRing = document.createElement("div"); holdRing.className = "hold-ring"; holdRing.innerHTML = "<i></i>"; document.body.appendChild(holdRing);
const HOLD_MS = 560;
function pressStart(d, e) {
  d.hx = e.clientX; d.hy = e.clientY; d.hev = { clientX: e.clientX, clientY: e.clientY };
  holdRing.style.left = e.clientX + "px"; holdRing.style.top = e.clientY + "px"; holdRing.classList.remove("on"); void holdRing.offsetWidth; holdRing.classList.add("on");
  d.ht = setTimeout(() => { if (drag !== d || d.moved > 4) return; d.long = true; holdRing.classList.remove("on"); lastUp = { x: d.hx, y: d.hy }; customise(pick(d.hev)); }, HOLD_MS);
}
function pressCancel(d) { if (d.ht) { clearTimeout(d.ht); d.ht = 0; } holdRing.classList.remove("on"); }
// a right click (or a hold) customises: the card beside the part; in the drawing there is nothing to customise, so it takes apart
function customise(i) {
  if (REAL && REAL.mode === "real" && CONF && !REAL.busy) { if (versOpen(lastUp.x, lastUp.y, ringKind(i))) return; CONF.pick(i, lastUp.x, lastUp.y); return; }
  clickPart(i);
}
function takeApart(i) {
  if (CONF && CONF.hidePop) CONF.hidePop();
  clickPart(i);
}
let tapT = null, tapInfo;
function tap(i) {
  // the real look: a click customises (inside a wheel being taken apart, a click still takes the next part off)
  if (REAL && REAL.mode === "real" && CONF && !REAL.busy) { takeApart(i); return; }
  /* real look: a click takes apart (or lifts); customising is the right click or a hold */
  if (view.level === "wheel") return clickPart(i);                 // no double-click in the wheel: every click counts
  if (tapT && tapInfo === i) { clearTimeout(tapT); tapT = null; return view.level === "wheel" && i && i.set === activeSet ? dbl(i) : clickPart(i); }   // a double-click only means something on a wheel that is open
  clearTimeout(tapT); tapInfo = i; tapT = setTimeout(() => { tapT = null; clickPart(i); }, 230);
}
function dbl(i) {
  if (!i) { if (hiddenCount()) showAll(); return; }
  const k = stepOf(i.key);
  if (i.set && k >= 0) {                                   // wheel parts come off in order, and back on the same way
    enterWheel(i.set); const st = setState(i.set);
    st.goal = st.goal > k + 0.5 ? k : Math.max(st.goal, k + 1); return;
  }
  i.hidden = !i.hidden; updateHidden();
}
const hiddenCount = () => LIST.filter((i) => i.hidden).length;
function showAll() { for (const i of LIST) i.hidden = false; updateHidden(); }
const hidBox = document.createElement("div"); hidBox.className = "hidden-parts"; sheet.appendChild(hidBox);
function updateHidden() {
  const n = hiddenCount();
  hidBox.innerHTML = n ? `${n} hidden<button type="button">Show all</button>` : ""; hidBox.classList.toggle("on", n > 0);
  const b = hidBox.querySelector("button"); if (b) b.onclick = showAll;
}
canvas.addEventListener("pointerleave", () => { hoverKey = null; hoverInfo = null; if (CONF) CONF.hover(null); if (REAL && REAL.setHover) REAL.setHover(null); });
canvas.addEventListener("wheel", (e) => {
  e.preventDefault(); if (!ready || (GAME && GAME.active)) return;
  if (!e.ctrlKey) {
  }
  // zoom towards the pointer: the point under it stays under it (as in the apartment walk)
  const r = canvas.getBoundingClientRect(), nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -((e.clientY - r.top) / r.height) * 2 + 1;
  ptr.nx = nx; ptr.ny = ny; ptr.t = performance.now();
  const h0 = camG.half, h1 = clamp(h0 * Math.exp(e.deltaY * 0.0012), 0.03, 0.9), f = 1 - h1 / h0;
  if (view.level === "board" && Math.abs(f) > 1e-4) {
    const hh = h0 * Math.max(1, 1.15 / (W / H)) * (W > 700 ? 1 : 1.25), rx = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), uy = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const off = rx.multiplyScalar(nx * hh * (W / H)).add(uy.multiplyScalar(ny * hh)).multiplyScalar(f);
    camG.tx += off.x; camG.ty += off.y; camG.tz += off.z;
  }
  camG.half = h1;
}, { passive: false });
const ptr = { nx: 0, ny: 0, t: 0, pick: 0, inside: false };
canvas.addEventListener("pointermove", (e) => { const r = canvas.getBoundingClientRect(); ptr.nx = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.ny = -((e.clientY - r.top) / r.height) * 2 + 1; ptr.t = performance.now(); ptr.inside = true; });
canvas.addEventListener("pointerleave", () => { ptr.inside = false; });
function clickPart(i) {
  if (!i) { if (view.part) { view.part = null; renderCard(); } return; }
  if (view.level === "board") {
    if (i.key === "grip" && REAL && REAL.mode === "real") {
      if (BOARD_STAGES) { if (view.goalExplode * NB <= 1.001) { view.goalExplode = view.goalExplode > 0.001 ? 0 : 1 / NB; updateModes(); } }
      else gripOffK = gripOffK > 0.5 ? 0 : 1;
      return;
    }     /* the grip lifts off in place; nothing else changes */
    if (WHEELSET.includes(i.key) && i.key !== "washer_in") return enterWheel(i.set);
    if (i.truck && !["bolt", "nut"].includes(i.key)) { pushState(); view.goalExplode = 1; return setView("unit", { unit: "truck", truck: i.truck }); }
    if (i.key === "bolt" || i.key === "nut") { pushState(); view.goalExplode = 1; return setView("unit", { unit: "hardware" }); }
    if (i.key === "deck" || i.key === "grip") { pushState(); view.goalExplode = 1; return setView("unit", { unit: "deckunit" }); }
  }
  if (view.level === "wheel") {                  // a click on the wheel takes the next part off, in order
    if (i.set && i.set !== activeSet) return enterWheel(i.set);
    if (activeSet) { const st = setState(activeSet), k = i.set === activeSet ? stepOf(i.key) : -1;
      if (k >= 0 && st.goal > k + 1e-3) st.goal = k; else st.goal = Math.min(NSTEP, Math.floor(st.goal + 1e-3) + 1); }
    return;
  }
  if (truckSteps()) {
    const k = i.truck === view.truck ? TSTEP_OF[i.key] : null, ts = tset(view.truck);
    if (k != null) { ts.goal = ts.goal > k + 1e-3 ? k : Math.min(NT, Math.floor(ts.goal + 1e-3) + 1); if (view.part) { view.part = null; renderCard(); } return; }
  }
  if (view.level === "unit") { view.part = i.key; renderCard(); }
}

// ---------------------------------------------------------------- loop
let shiftS = 0;
const clock = new THREE.Clock(), tmpQ = new THREE.Quaternion(), flipQ = new THREE.Quaternion();
if (THUMB) { view.goalExplode = 1; view.explode = 1; Object.assign(camG, { ty: -0.06, half: 0.6 }); Object.assign(camS, camG); }
let demoT = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!ready) { renderer.render(scene, cam); return; }
  view.explode += (view.goalExplode - view.explode) * (1 - Math.exp(-dt * 5));
  view.flip += (view.goalFlip - view.flip) * (1 - Math.exp(-dt * 4));
  for (const id in sets) { const s = sets[id]; s.P += (s.goal - s.P) * (1 - Math.exp(-dt * 7)); if (Math.abs(s.goal - s.P) < 1e-4) s.P = s.goal; }
  for (const id in tsets) { const s = tsets[id]; s.P += (s.goal - s.P) * (1 - Math.exp(-dt * 7)); if (Math.abs(s.goal - s.P) < 1e-4) s.P = s.goal; }
  if (view.level === "wheel" && activeSet) {
    const st = sets[activeSet], shown = Math.round(st.goal * 4) / 4;
    if (shown !== lastStepShown && !card.contains(document.activeElement)) { lastStepShown = shown; renderCard(); }
    if (st.goal === 0 && st.P < 0.002 && !(drag && drag.part) && !hold && !tlDrag && !tlWheelBusy && st.wasOpen) { st.wasOpen = false; leaveWheel(); }
    if (st.goal > 0.05) st.wasOpen = true;
  }
  // the rig turns the model over (truck view), around the truck's centre
  root.quaternion.copy(flipQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * ease(view.flip)));
  const table = view.level === "unit" && view.unit === "truck" ? TRUCK : view.level === "unit" && view.unit === "hardware" ? { bolt: [0, 0.03], nut: [0, -0.035] } : view.level === "unit" ? { grip: [0, 0.06] } : BOARD;
  for (const i of LIST) {
    const inSteps = TSTEP_OF[i.key] != null && i.truck && (truckSteps() ? i.truck === view.truck : tsets[i.truck] && tsets[i.truck].P > 1e-4);
    if (inSteps && truckSteps()) _v.set(0, 0, 0); else if (table === BOARD && BOARD_STAGES) boardOffset(i, view.explode * NB, _v); else offset(i, table, ease(view.explode), _v);
    tmpQ.copy(i.baseQuat);
    if (inSteps) truckStep(i, _v, tmpQ);
    else if (i.set) wheelAnim(i, _v, tmpQ);
    i.obj.position.copy(i.basePos).add(_v); i.obj.quaternion.copy(tmpQ);
    if (i.key === "grip" && gripLift > 0.001) {        // lifted off the deck, one rail first, like grip being peeled
      const l = smooth(gripLift); i.obj.position.y += 0.12 * l; i.obj.position.z += 0.13 * l; i.obj.quaternion.premultiply(_liftQ.setFromAxisAngle(_X, -0.42 * l));
    }
    i.hideK = (i.hideK || 0) + ((i.hidden ? 1 : 0) - (i.hideK || 0)) * (1 - Math.exp(-dt * 10));
    const hk = 1 - smooth(i.hideK);
    i.obj.scale.copy(i.baseScale).multiplyScalar(Math.max(hk, 1e-4));
    if (i.key === "wheel" || i.key === "wheel_conical") { const k = (i.size || 54) / 54; i.obj.scale.x *= k; i.obj.scale.y *= k; }
    const hl = (hoverInfo && hoverInfo.key === i.key && (view.level !== "board" || hoverInfo.truck === i.truck)) || (hoverKey && hoverKey === i.key && !hoverInfo) || view.part === i.key;
    if (!i.real) i.mat.color.lerp(view.part === i.key ? PICK : hl ? HOVER : PAPER, 1 - Math.exp(-dt * 14));
  }
  if (BUILD && BUILD.active) BUILD.update(dt);
  if (!(CONF && CONF.isOpen())) { gripLiftGoal = gripOffK; lastFocus = null; }
  gripLift += (gripLiftGoal - gripLift) * (1 - Math.exp(-dt * 4));
  root.updateMatrixWorld(true);
  if (GAME && GAME.active) GAME.update(dt);
  // camera follows the target (unit centre, the active wheel, or the board)
  if (view.level !== panLevel) { panLevel = view.level; panOff.set(0, 0, 0); }     /* a new view starts unpanned */
  if (view.level === "unit") { const c = unitCenter(); camG.tx = c.x; camG.ty = c.y - (W > 700 ? 0 : camG.half * 0.32); camG.tz = c.z; }
  if (view.level === "wheel" && activeSet) { const w = LIST.find((i) => i.set === activeSet && i.key === "wheel"); const c = w.obj.localToWorld(w.cLocal.clone()); camG.tx = c.x + (w.out > 0 ? 0.0 : 0); camG.ty = c.y - (W > 700 ? 0 : camG.half * 0.42); camG.tz = c.z + w.out * 0.03; }
  if ((view.level === "unit" || view.level === "wheel") && panOff.lengthSq() > 0) { camG.tx += panOff.x; camG.ty += panOff.y; camG.tz += panOff.z; }
  const k = 1 - Math.exp(-dt * (9 - 6.8 * QS.smooth)); for (const key in camG) camS[key] += (camG[key] - camS[key]) * k;     /* smoother = the camera eases in longer */
  const aspect = W / H, panelOn = card.classList.contains("on") && W > 700 && !(REAL && REAL.mode === "real"), sideW = CONF ? CONF.sideWidth() : 0;
  const hh = camS.half * Math.max(1, 1.15 / aspect) * (W > 700 ? 1 : 1.25);
  cam.left = -hh * aspect; cam.right = hh * aspect; cam.top = hh; cam.bottom = -hh; cam.updateProjectionMatrix();
  cam.position.set(camS.tx + Math.cos(camS.el) * Math.sin(camS.az) * 5, camS.ty + Math.sin(camS.el) * 5, camS.tz + Math.cos(camS.el) * Math.cos(camS.az) * 5);
  cam.up.set(0, 1, 0); cam.lookAt(camS.tx, camS.ty, camS.tz);
  // the panel covers the right side: shift the view so the model sits in the space left of it
  shiftS += ((panelOn ? (card.offsetWidth + 24) / 2 : sideW && W > 700 ? (sideW + 16) / 2 : 0) - shiftS) * k;
  const wpp = (hh * 2) / H; cam.position.addScaledVector(new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0), shiftS * wpp); cam.updateMatrixWorld();
  outlineMat.uniforms.uW.value = (hh * 2 / H) * 1.1;
  if (DEMO) { demoT += dt; if (demoT > 4) { demoT = 0; view.goalExplode = view.goalExplode ? 0 : 1; } }
  if (REAL) {
    const box = new THREE.Box3(); for (const i of LIST) if (i.obj.visible && !i.hidden) box.expandByObject(i.obj, false);
    REAL.render(dt, { W, H, hh, target: new THREE.Vector3(camS.tx, camS.ty, camS.tz), floorY: BUILD && BUILD.active ? BUILD.floorY : GAME && GAME.active ? GAME.floorY : (box.isEmpty() ? -0.0956 : box.min.y) - 0.0004 });
    REAL.onFrame && REAL.onFrame();
    if (snapReq) {                                   // the picture as it is drawn right now, saved as a PNG
      snapReq = false;
      renderer.domElement.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "skateboard.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); });
    }
  } else renderer.render(scene, cam);
  drawCallouts(); placeChip(); placeBack(); placeTimeline(dt); placeQ(dt); placeSeg(); placeFps();
  // the lens: in the real look, the closer you zoom, the shallower the focus; it falls on what is under the pointer
  if (REAL) {
    const BD = BUILD && BUILD.active && typeof BUILD.dofAmount === "function";      /* (an older build module, still cached, may not have these: then no lens rather than a broken frame) */
    const amt = BUILD && BUILD.active ? (QS.focus && BD ? BUILD.dofAmount() : 0) : QS.focus && REAL.mode === "real" && !REAL.busy ? smooth((0.2 - camS.half) / 0.13) : 0;     // only once you are really close (the build mode sets its own)
    REAL.dof.range = BD ? BUILD.dofRange() : 0.2;
    if (BD) { const fd = BUILD.focusDist(); if (fd != null) { ptr.focusT = fd; ptr.pick = performance.now(); } }
    REAL.dof.amount += (amt - REAL.dof.amount) * (1 - Math.exp(-dt * 6));
    if (amt > 0 && performance.now() - ptr.pick > 60) {
      ptr.pick = performance.now();
      const fwd = cam.getWorldDirection(new THREE.Vector3()); let d = null;
      if (ptr.inside) { ndc.set(ptr.nx, ptr.ny); ray.setFromCamera(ndc, cam); const h = ray.intersectObjects(LIST.filter((i) => i.obj.visible && !i.hidden).map((i) => i.obj), false)[0];
        if (h) d = h.point.clone().sub(cam.position).dot(fwd); }
      if (d == null && (!ptr.inside || ptr.focusT == null)) d = new THREE.Vector3(camS.tx, camS.ty, camS.tz).sub(cam.position).dot(fwd);   // off the scene: the middle of the view
      if (d != null) ptr.focusT = d;                    // over the background: the focus stays where it was
    }
    if (ptr.focusT != null) REAL.dof.focus += (ptr.focusT - REAL.dof.focus) * (1 - Math.exp(-dt * 11));
  }
});
const focusEl = $("focus"); let focusK = -1;
// ---- the configurator's handles on the model
const deckLoader = new GLTFLoader(); let deckNow = "popsicle";
function setDeckShape(shape, wells) {                // measured deck shapes, prebuilt in Blender (../../shared/skate-assets/decks)
  const name = shape + (wells ? "_wells" : ""); if (name === deckNow) return; deckNow = name;
  deckLoader.load(`../../shared/skate-assets/decks/${name}.glb?v=1`, (g) => {
    const meshes = {}; g.scene.traverse((o) => { if (o.isMesh) meshes[o.name] = o; });
    for (const key of ["deck", "grip"]) {
      const i = P[key], m = meshes[key]; if (!i || !m) continue;
      const geo = m.geometry; i.obj.geometry.dispose(); i.obj.geometry = geo;
      for (const c of i.obj.children) {
        if (c.isLineSegments) { c.geometry.dispose(); c.geometry = strokeAttr(new THREE.EdgesGeometry(geo, 33)); }
        else if (c.isMesh) c.geometry = geo;
      }
      geo.computeBoundingBox(); i.cLocal = geo.boundingBox.getCenter(new THREE.Vector3());
      REAL && REAL.prepDeckGeo(i);
    }
  });
}
function setDeckWidth(w, axleK) {                    // across the board only; the trucks follow (129 / 139 / 144)
  const k = w / 8.25;
  for (const i of LIST) {
    i.baseScale0 ||= i.baseScale.clone(); i.basePos0 ||= i.basePos.clone();
    if (i.key === "deck" || i.key === "grip") { i.baseScale.copy(i.baseScale0); i.baseScale.z *= k; }
    if (i.key === "hanger" || i.key === "axle") { i.baseScale.copy(i.baseScale0); i.baseScale.z *= axleK; }
    if (i.set) { i.basePos.copy(i.basePos0); i.basePos.z += (i.out || 1) * (axleK - 1) * 0.1016; }
  }
}
// the view turns to what the editor is changing: the wheel, the truck, the grip from above, the graphic from below, the rail
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let gripLift = 0, gripLiftGoal = 0, gripOffK = 0;   /* gripOff: lifted by a click in the real look, the board stays as it is */ const _liftQ = new THREE.Quaternion(), _X = new THREE.Vector3(1, 0, 0);
let lastFocus = null;
function focusOn(g, k) {
  /* another option of the same thing: the camera stays where you put it */
  const key = g + "/" + k;
  gripOffK = 0;   /* the editor drives the grip: a grip lifted by hand goes back down; only Deck → Wood lifts it (Jarek 03.12) */
  if (key === lastFocus && view.level === "board" && !view.goalExplode) { gripLiftGoal = Math.max(g === "deck" && k === "wood" ? 1 : 0, gripOffK); return; }
  lastFocus = key;
  if (view.level !== "board" || view.goalExplode) { trail.length = 0; activeSet = null; view.part = null; view.goalExplode = 0; setView("board"); }
  const at = (name) => { const i = P[name]; return i ? i.obj.localToWorld(i.cLocal.clone()) : new THREE.Vector3(0, -0.03, 0); };
  let t = at("deck"), o = { half: 0.5, el: 0.52, az: 0.78 };
  if (g === "wheels") { t = at("F_L_wheel"); o = { half: 0.13, el: 0.16, az: 0.55 }; }
  else if (g === "trucks" || g === "bushings") { t = at("B_hanger"); o = { half: 0.17, el: -0.3, az: 0.95 }; }
  else if (g === "bearings") { t = at("F_L_wheel"); o = { half: 0.1, el: 0.1, az: 0.4 }; }
  else if (g === "hardware") { t = at("F_baseplate"); o = { half: 0.16, el: 0.6, az: 0.8 }; }
  else if (g === "grip") o = { half: 0.5, el: 1.15, az: 0.1 };
  else if (g === "deck" && k === "graphic") o = { half: 0.5, el: -1.0, az: 0.35 };
  else if (g === "deck" && k === "wood") { t.y += 0.03; o = { half: 0.4, el: 0.95, az: 0.85 }; }
  else if (g === "deck" && k === "plies") { t = at("deck"); t.z += 0.104; t.x += 0.12; o = { half: 0.1, el: 0.08, az: 0.12 }; }
  gripLiftGoal = Math.max(g === "deck" && k === "wood" ? 1 : 0, gripOffK);           // the grip comes up so the wood shows
  camG.tx = t.x; camG.ty = t.y; camG.tz = t.z; camG.half = o.half; camG.el = o.el;
  camG.az = camG.az + wrapAngle(o.az - camG.az);
}
function setWheels(w) { wheelColor = w.color; wheelSize = w.size; wheelShape = w.shape; wheelHard = w.hard; wheelScope = "all"; applyWheel(); }

// the sheet: paper or blueprint, remembered in this browser
let sheetName = "paper";
const BLUEPRINT_ON = false;                       /* the blueprint is put away for now: always paper, the switch is hidden */
if (BLUEPRINT_ON) { try { const v = localStorage.getItem("skate.sheet.v2"); if (v && SHEETS[v]) sheetName = v; } catch (_) {} }
function applySheet(name) {
  sheetName = name; const S = SHEETS[name];
  PAPER.set(S.fill); HOVER.set(S.hover); PICK.set(S.pick); lineMat.uniforms.uColor.value.set(S.ink); outlineMat.uniforms.uInk.value.set(S.ink);
  document.body.classList.toggle("blueprint", name === "blueprint");
  REAL && REAL.setSheet && REAL.setSheet(name === "blueprint");
  document.querySelectorAll("#sheets button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === name)));
  try { localStorage.setItem("skate.sheet.v2", name); } catch (_) {}
}
document.querySelectorAll("#sheets button").forEach((b) => b.onclick = () => applySheet(b.dataset.v));
applySheet(sheetName);
function setupLooks() {
  applySheet(sheetName);
  const lk = $("looks");
  const paint = () => {
    lk.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.v === REAL.mode)));
    document.body.classList.toggle("real", REAL.mode === "real");
  };
  $("custBtn").onclick = () => CONF && (CONF.isOpen() ? CONF.close() : CONF.openSide());
  let techView = null;
  lk.querySelectorAll("button").forEach((b) => b.onclick = () => {
    if (REAL.busy || b.dataset.v === REAL.mode) return;
    if (b.dataset.v === "tech" && CONF) CONF.close();
    // the view stays exactly where it is: the switch changes what the board is made of, never its size or shape
    REAL.toggle(b.dataset.v);
    lk.querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
  });
  let lastReal = -1;
  REAL.onFrame = () => {                          // the sheet's colours follow how real the picture is (the blueprint fades to paper)
    const r = REAL.realness;
    if (Math.abs(r - lastReal) > 1e-3) { document.documentElement.style.setProperty("--real", r.toFixed(3)); lastReal = r; }
  };
  REAL.onDone = paint;
  REAL.setModeInstant("real");                     // we work in the real look: the page opens in it
  paint();
}
window.__skate = { get REAL() { return REAL; }, P, LIST, view, setView, takeOff, putBack, camG, clickPart, dbl, back, sets, trail };
