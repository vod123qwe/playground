// Dragon Brush · engine. Paint with a soft brush; the stroke turns out to be a dragon. Scales grow just behind the brush tip;
// let go and a head forms at the end (seen in three-quarter profile), then the tail draws itself out of the start.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const THUMB = Q.has("thumb"), DEMO = Q.has("demo"), BARE = THUMB || DEMO;
if (BARE) document.body.classList.add("bare");
const KEY = "lab.dragon-brush.v2";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const popS = (x) => (x <= 0 ? 0 : 1 - Math.exp(-7 * x) * Math.cos(8 * x));
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const backOut = (x) => { x = clamp(x); const c = 1.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const hash = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const T0 = performance.now() / 1000;
const clock = () => performance.now() / 1000 - T0;

// ---------------------------------------------------------------- palettes: cols = the body's mosaic; main / bone / accent = the head
const PALETTES = [
  { id: "ember", name: "Ember", bg1: "#f8f5ef", bg2: "#e8e0d3", shadow: "#3b2418", shadowOp: 0.22,
    cols: ["#8f2a1c", "#b8452a", "#dccfb9", "#9fb0b6", "#6f8790", "#a8321f", "#e8dfcf", "#7a2418"],
    main: "#a3311f", bone: "#e2d6c1", accent: "#8fa6ae", iris: ["#f6cb63", "#b4671c"], sclera: "#3a1d14", rough: 0.55, coat: 0.3 },
  { id: "obsidian", name: "Obsidian", bg1: "#1d1916", bg2: "#090706", dark: true, shadow: "#000000", shadowOp: 0.55,
    cols: ["#151312", "#211c1a", "#2d2623", "#3a302b", "#191615", "#4a1d14"],
    main: "#2a221e", bone: "#5d4f46", accent: "#3e2b25", iris: ["#ffb347", "#e0390f"], sclera: "#140806", crack: "#ff4a12", crackK: 0.5, eyeGlow: 0.9, rough: 0.36, coat: 0.7 },
  { id: "ash", name: "Ash", bg1: "#f3f2ef", bg2: "#dad8d2", shadow: "#1f1f22", shadowOp: 0.2,
    cols: ["#3d3f42", "#5e6266", "#8c9196", "#c4c6c4", "#e6e3dc", "#2a2c2f"],
    main: "#55595e", bone: "#dbd8d0", accent: "#8a949b", iris: ["#dfeaf0", "#6f8da0"], sclera: "#1d2226", rough: 0.6, coat: 0.25 },
  { id: "verdigris", name: "Verdigris", bg1: "#eff2ed", bg2: "#d5dcd2", shadow: "#132520", shadowOp: 0.2,
    cols: ["#1f4a44", "#2f6f62", "#5f9e88", "#b08a52", "#7a5a2e", "#d6c7a0"],
    main: "#2f6a5d", bone: "#d6c69f", accent: "#a7763c", iris: ["#efd77e", "#9a7a22"], sclera: "#13241f", rough: 0.42, metal: 0.3, coat: 0.5 },
  { id: "bloodmoon", name: "Blood moon", bg1: "#2b100d", bg2: "#0d0504", dark: true, shadow: "#000000", shadowOp: 0.55,
    cols: ["#4a0f0b", "#6e1610", "#2a0907", "#8a2a1c", "#1a0705", "#a8341e"],
    main: "#5a120c", bone: "#8c6c5c", accent: "#2a0a08", iris: ["#ffe08a", "#ff8a1a"], sclera: "#1a0503", crack: "#ff2a10", crackK: 0.45, eyeGlow: 0.7, rough: 0.4, coat: 0.6 },
  { id: "wood", name: "Painted wood", bg1: "#f5f0e6", bg2: "#e6ddcc", shadow: "#4a3b2c", shadowOp: 0.2,
    cols: ["#f4b8d0", "#cfa6ea", "#8796e6", "#2a3a8e", "#2db3a2", "#9fe6cf", "#f5e2c4", "#f6b49c"],
    main: "#9a8fe0", bone: "#e8f6f1", accent: "#f4b8d0", iris: ["#8ff7d6", "#2db3a2"], sclera: "#24324a", rough: 0.42, coat: 0.7 },
];

const S0 = { palette: "ember", thick: 26, scale: 1, smooth: 10, dyn: 0.5, bands: 170, shimmer: 0.1, breathe: true, breath: 0.45, react: false, pop: true, tail: 0.6, max: 4 };
let S = load();
if (Q.has("palette")) S.palette = Q.get("palette");
function load() {
  try { const v2 = localStorage.getItem(KEY); if (v2) return fix({ ...S0, ...JSON.parse(v2) });
    const v1 = JSON.parse(localStorage.getItem("lab.dragon-brush.v1") || "{}"); return fix({ ...S0, ...v1, react: false, palette: S0.palette, shimmer: S0.shimmer, bands: S0.bands });
  } catch (e) { return { ...S0 }; }
}
function fix(s) { if (!PALETTES.some((p) => p.id === s.palette)) s.palette = S0.palette; return s; }
function save() { if (BARE) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
const pal = () => PALETTES.find((p) => p.id === S.palette) || PALETTES[0];
let PALC = [];
const palJS = (b, out = new THREE.Color()) => { const n = PALC.length, i = Math.floor(b), f = smooth((b - i - 0.25) / 0.5), a = ((i % n) + n) % n; return out.copy(PALC[a]).lerp(PALC[(a + 1) % n], f); };

// ---------------------------------------------------------------- renderer: a flat canvas seen straight from above (1 unit = 1 css px)
const stage = $("stage"), canvas = $("cv");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: THUMB });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 40000);
cam.position.set(0, 0, 20000); cam.lookAt(0, 0, 0);
if (Q.has("zoom")) { cam.zoom = +Q.get("zoom") || 1; cam.position.x = +(Q.get("cx") || 0); cam.position.y = +(Q.get("cy") || 0); }
const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(-0.6, 0.7, 0.85); scene.add(key);
const hemi = new THREE.HemisphereLight(0xffffff, 0xc9b9a0, 0.45); scene.add(hemi);
const fill = new THREE.DirectionalLight(0xb9cde0, 0.55); fill.position.set(0.7, -0.6, 0.45); scene.add(fill);   // a cool fill from the far side: volume
// the ground: a soft pool of light under the key, a vignette towards the edges and a fine grain, so the canvas has depth
const bgMat = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uRes: { value: new THREE.Vector2(1, 1) }, uDark: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: /* glsl */`uniform vec3 uA, uB; uniform vec2 uRes; uniform float uDark; varying vec2 vUv;
    void main() { vec2 p = (vUv - .5) * uRes / max(uRes.x, uRes.y);
      float pool = exp(-dot(p - vec2(-.16, .14), p - vec2(-.16, .14)) * 3.2);
      vec3 c = mix(uB, uA, clamp(pool * 1.15, 0., 1.));
      c *= 1. - .22 * smoothstep(.25, .85, length(p * vec2(1., 1.15)));
      float g = fract(sin(dot(floor(vUv * uRes), vec2(12.9898, 78.233))) * 43758.5453);
      c += (g - .5) * mix(.022, .03, uDark);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }` });
const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bgMat); bg.position.z = -100; bg.renderOrder = -10; scene.add(bg);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.82); composer.addPass(bloom);
composer.addPass(new OutputPass());
let W = 1, H = 1;
function resize() { W = stage.clientWidth || 1; H = stage.clientHeight || 1; renderer.setSize(W, H, false);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, H);
  cam.left = -W / 2; cam.right = W / 2; cam.top = H / 2; cam.bottom = -H / 2; cam.updateProjectionMatrix();
  bg.scale.set(W / cam.zoom, H / cam.zoom, 1); bg.position.x = cam.position.x; bg.position.y = cam.position.y; bgMat.uniforms.uRes.value.set(W, H); }
new ResizeObserver(resize).observe(stage); resize();

const G = {
  uTime: { value: 0 }, uBandLen: { value: 170 }, uDrift: { value: 0.004 }, uBreath: { value: 0.45 }, uReact: { value: 0 }, uPopOn: { value: 1 },
  uPalN: { value: 8 }, uPal: { value: Array.from({ length: 8 }, () => new THREE.Color()) }, uTrail: { value: Array.from({ length: 10 }, () => new THREE.Vector3()) },
  uGlow: { value: 0 }, uCrack: { value: new THREE.Color(0, 0, 0) }, uCrackK: { value: 0 },
};

// ---------------------------------------------------------------- one scale: a flat plate with a soft keel; aR = 0 centre .. 1 rim
function scaleGeo(point, h, keel) {
  const SEG = 16, K = 4, pos = [0, 0.5, h + keel], ys = [0.5], rs = [0];
  for (let k = 1; k <= K; k++) { const t = k / K;
    for (let a = 0; a < SEG; a++) { const ang = (a / SEG) * Math.PI * 2, by = 0.5 - 0.5 * Math.cos(ang), bx = 0.5 * Math.sin(ang) * (1 - point * by * (point > 0.5 ? by : 1));
      const x = bx * t, y = 0.5 + (by - 0.5) * t;
      pos.push(x, y, h * (1 - t * t) + keel * Math.max(0, 1 - Math.abs(x) / 0.14) * (1 - t * 0.5)); ys.push(y); rs.push(t); } }
  const idx = [];
  for (let a = 0; a < SEG; a++) idx.push(0, 1 + a, 1 + ((a + 1) % SEG));
  for (let k = 1; k < K; k++) { const o = 1 + (k - 1) * SEG, p = 1 + k * SEG;
    for (let a = 0; a < SEG; a++) { const a1 = (a + 1) % SEG; idx.push(o + a, p + a, p + a1, o + a, p + a1, o + a1); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aY", new THREE.Float32BufferAttribute(ys, 1)); g.setAttribute("aR", new THREE.Float32BufferAttribute(rs, 1));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const SG = scaleGeo(0.35, 0.08, 0.045), FG = scaleGeo(0.9, 0.22, 0.05);
const SPHERE = new THREE.SphereGeometry(1, 48, 32);
const LID = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
const TOOTH = new THREE.ConeGeometry(0.032, 0.11, 8).translate(0, 0.055, 0).rotateX(-Math.PI / 2);
const PLANE = new THREE.PlaneGeometry(1, 1);

// ---------------------------------------------------------------- the head: a signed-distance sculpture turned into a mesh once
const sdE = (px, py, pz, cx, cy, cz, rx, ry, rz) => { const X = (px - cx) / rx, Y = (py - cy) / ry, Z = (pz - cz) / rz, k0 = Math.hypot(X, Y, Z), k1 = Math.hypot(X / rx, Y / ry, Z / rz); return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz); };
const sdS = (px, py, pz, cx, cy, cz, r) => Math.hypot(px - cx, py - cy, pz - cz) - r;
const sdCap = (px, py, pz, ax, ay, az, bx, by, bz, r) => { const pax = px - ax, pay = py - ay, paz = pz - az, bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)); return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - r; };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const EYE = [0.6, 0.4, 0.35];
function sdHead(x, y, z) {
  const Y = Math.abs(y);
  let d = sdE(x, y, z, -1.35, 0, -0.06, 0.9, 0.44, 0.5);                                  // neck
  d = smin(d, sdE(x, y, z, -0.1, 0, 0.25, 0.95, 0.6, 0.6), 0.45);                         // skull
  d = smin(d, sdE(x, y, z, 0.85, 0, 0.12, 0.8, 0.42, 0.38), 0.35);                        // snout
  d = smin(d, sdE(x, y, z, 1.55, 0, 0.03, 0.55, 0.33, 0.29), 0.25);                       // muzzle
  d = smin(d, sdE(x, y, z, 1.97, 0, 0.04, 0.24, 0.27, 0.23), 0.16);                       // nose
  d = smin(d, sdS(x, Y, z, 1.93, 0.12, 0.17, 0.09), 0.08);                                // nostril rims
  d = smin(d, sdCap(x, Y, z, 0.3, 0.29, -0.12, 1.85, 0.2, -0.13, 0.14), 0.15);           // upper lip
  d = smin(d, sdE(x, y, z, 0.65, 0, -0.33, 0.95, 0.35, 0.19), 0.2);                       // lower jaw
  d = smin(d, sdE(x, y, z, 1.5, 0, -0.3, 0.4, 0.24, 0.15), 0.15);                         // chin
  d = smin(d, sdE(x, Y, z, 0.15, 0.4, 0.04, 0.5, 0.22, 0.3), 0.2);                        // cheekbone
  d = smin(d, sdE(x, Y, z, -0.4, 0.24, -0.2, 0.45, 0.3, 0.36), 0.25);                     // jaw hinge
  d = smin(d, sdCap(x, Y, z, 0.2, 0.36, 0.56, 0.95, 0.29, 0.47, 0.12), 0.12);            // brow ridge
  d = smax(d, -sdS(x, Y, z, EYE[0], EYE[1], EYE[2], 0.16), 0.06);                         // eye socket
  d = smax(d, -sdS(x, Y, z, 1.98, 0.16, 0.13, 0.06), 0.04);                               // nostril
  d = smax(d, -sdCap(x, Y, z, 1.97, 0, -0.21, 0.4, 0.31, -0.2, 0.035), 0.03);            // mouth line
  return d;
}
let HEAD_GEO = null;
function headGeo() {
  if (HEAD_GEO) return HEAD_GEO;
  const RES = 96, HALF = 2.1, OX = 0.2, OZ = 0.15, h = RES / 2;
  const mc = new MarchingCubes(RES, new THREE.MeshBasicMaterial(), false, false, 400000);
  mc.isolation = 0;
  const f = mc.field;
  for (let z = 0; z < RES; z++) { const pz = ((z - h) / h) * HALF + OZ;
    for (let y = 0; y < RES; y++) { const py = ((y - h) / h) * HALF;
      for (let x = 0; x < RES; x++) f[z * RES * RES + y * RES + x] = -sdHead(((x - h) / h) * HALF + OX, py, pz); } }
  mc.update();
  const n = mc.count, src = mc.geometry.attributes.position.array, e = 0.004;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = src[i * 3] * HALF + OX, y = src[i * 3 + 1] * HALF, z = src[i * 3 + 2] * HALF + OZ;
    let gx = sdHead(x + e, y, z) - sdHead(x - e, y, z), gy = sdHead(x, y + e, z) - sdHead(x, y - e, z), gz = sdHead(x, y, z + e) - sdHead(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    pos.set([x, y, z], i * 3); nor.set([gx, gy, gz], i * 3);
    const belly = smooth((-gz + 0.15) / 0.75);
    const ao = 0.5 * clamp(sdHead(x + gx * 0.08, y + gy * 0.08, z + gz * 0.08) / 0.08) + 0.5 * clamp(sdHead(x + gx * 0.22, y + gy * 0.22, z + gz * 0.22) / 0.22);
    const Y = Math.abs(y), dm = sdCap(x, Y, z, 1.97, 0, -0.21, 0.4, 0.31, -0.2, 0), dn = Math.hypot(x - 1.98, Y - 0.16, z - 0.13) - 0.06;
    w.set([belly, ao, smooth((dm - 0.02) / 0.05) * smooth(dn / 0.05), 0], i * 4);
  }
  // make the winding agree with the outward normals
  for (let t = 0; t < n; t += 3) {
    const ax = pos[t * 3], ay = pos[t * 3 + 1], az = pos[t * 3 + 2];
    const ux = pos[t * 3 + 3] - ax, uy = pos[t * 3 + 4] - ay, uz = pos[t * 3 + 5] - az, vx = pos[t * 3 + 6] - ax, vy = pos[t * 3 + 7] - ay, vz = pos[t * 3 + 8] - az;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (Math.hypot(cx, cy, cz) < 1e-10) continue;
    if (cx * nor[t * 3] + cy * nor[t * 3 + 1] + cz * nor[t * 3 + 2] < 0) {
      for (let i = 0; i < n; i += 3) for (const [A, k] of [[pos, 3], [nor, 3], [w, 4]]) for (let c = 0; c < k; c++) { const tmp = A[(i + 1) * k + c]; A[(i + 1) * k + c] = A[(i + 2) * k + c]; A[(i + 2) * k + c] = tmp; }
    }
    break;
  }
  mc.geometry.dispose(); mc.material.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("aW", new THREE.BufferAttribute(w, 4));
  return (HEAD_GEO = g);
}
// spikes and horns: tapered, curved, ridged near the base; aH = 0 base .. 1 tip
function spikeGeo(pts, r0, r1, ridges = 0) {
  const o = pts[0], curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0] - o[0], p[1] - o[1], p[2] - o[2])));
  const seg = 28, rad = 10, g = new THREE.TubeGeometry(curve, seg, 1, rad, false), pos = g.attributes.position, hh = new Float32Array(pos.count), v = new THREE.Vector3(), c = new THREE.Vector3(), flat = Math.abs(o[1]) < 0.01 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= seg; i++) { const t = i / seg; curve.getPointAt(t, c);
    const r = (r0 + (r1 - r0) * Math.pow(t, 0.7)) * (1 + ridges * 0.16 * Math.pow(Math.abs(Math.sin(t * Math.PI * 7)), 4) * (1 - t));
    for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r); v.addScaledVector(flat, -v.dot(flat) * 0.55); v.add(c); pos.setXYZ(k, v.x, v.y, v.z); hh[k] = t; } }
  g.setAttribute("aH", new THREE.BufferAttribute(hh, 1)); g.computeVertexNormals(); return g;
}
// frills: spines fanned from one point with scalloped membrane between; aH = radial t (+2 on a spine)
function fanGeo(lens, spread) {
  const SP = lens.length, A = (SP - 1) * 6, R = 10, pos = [], hh = [], idx = [];
  for (let a = 0; a <= A; a++) {
    const ang = -spread + (2 * spread * a) / A, si = a / 6, i0 = Math.floor(si), fr = si - i0;
    const base = lens[Math.min(i0, SP - 1)] * (1 - fr) + lens[Math.min(i0 + 1, SP - 1)] * fr, L = base * (1 - 0.3 * Math.pow(Math.sin(Math.PI * fr), 2)), spine = a % 6 === 0;
    for (let r = 0; r <= R; r++) { const t = r / R;
      pos.push(Math.sin(ang) * L * t, Math.cos(ang) * L * t, 0.08 * t * t + (spine ? 0.03 * (1 - t * 0.5) : -0.035 * Math.sin(Math.PI * fr) * t)); hh.push(t + (spine ? 2 : 0)); }
  }
  for (let a = 0; a < A; a++) for (let r = 0; r < R; r++) { const v = a * (R + 1) + r; idx.push(v, v + R + 1, v + R + 2, v, v + R + 2, v + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aH", new THREE.Float32BufferAttribute(hh, 1));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// [points from the root, base radius, tip radius, ridges, mirrored, birth]
const SPIKES = [
  [[[-0.1, 0.3, 0.72], [-0.6, 0.36, 0.9], [-1.2, 0.4, 1.02], [-1.75, 0.36, 1.2]], 0.17, 0.02, 1, true, 0.45],
  [[[0.25, 0, 0.82], [-0.1, 0, 1.12], [-0.42, 0, 1.32]], 0.1, 0.015, 0.5, false, 0.5],
  [[[-0.25, 0, 0.85], [-0.65, 0, 1.12], [-1.0, 0, 1.26]], 0.1, 0.015, 0.5, false, 0.56],
  [[[-0.78, 0, 0.74], [-1.15, 0, 0.96], [-1.52, 0, 1.04]], 0.09, 0.014, 0.5, false, 0.62],
  [[[0.55, 0.36, 0.62], [0.3, 0.42, 0.84], [0.05, 0.45, 0.97]], 0.07, 0.012, 0, true, 0.5],
  [[[-0.25, 0.42, 0.05], [-0.7, 0.5, 0.0], [-1.2, 0.55, -0.12]], 0.1, 0.015, 0.5, true, 0.6],
  [[[-0.1, 0.38, -0.28], [-0.5, 0.45, -0.42], [-0.95, 0.48, -0.6]], 0.09, 0.014, 0.5, true, 0.66],
].flatMap(([pts, r0, r1, rd, mir, b]) => (mir ? [1, -1] : [1]).map((sd) => { const P = pts.map((p) => [p[0], p[1] * sd, p[2]]); return { geo: spikeGeo(P, r0, r1, rd), at: P[0], birth: b }; }));
const FRILLS = [
  ...[1, -1].map((sd) => ({ geo: fanGeo([1.05, 1.2, 1.0, 0.8], 0.75), at: [-0.2, sd * 0.44, -0.1], dir: [-1, 0, -0.15], out: [0, sd, 0], birth: 0.6 })),
  { geo: fanGeo([0.7, 0.85, 0.72, 0.5], 0.62), at: [-0.55, 0, 0.88], dir: [-1, 0, 0.45], out: [0, 1, 0], birth: 0.68 },
];
const TEETH = [[1.85, 0.2, -0.24], [1.62, 0.24, -0.25], [1.36, 0.27, -0.25], [1.08, 0.29, -0.24]].flatMap((p) => [[p[0], p[1], p[2]], [p[0], -p[1], p[2]]]);
const irisCache = {};
function irisTex(p) {
  if (irisCache[p.id]) return irisCache[p.id];
  const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d");
  g.fillStyle = p.sclera; g.fillRect(0, 0, 512, 256);
  const cx = 128, cy = 128, R = 54, gr = g.createRadialGradient(cx, cy, 6, cx, cy, R);
  gr.addColorStop(0, p.iris[0]); gr.addColorStop(0.65, p.iris[1]); gr.addColorStop(1, "#140904");
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 220; i++) { const a = (i / 220) * Math.PI * 2 + hash(i) * 0.05, r0 = 9 + hash(i * 3) * 10, r1 = R * (0.75 + hash(i * 7) * 0.22);
    g.strokeStyle = hash(i * 5) > 0.5 ? "rgba(0,0,0,.22)" : "rgba(255,240,200,.16)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke(); }
  g.fillStyle = "#050302"; g.beginPath(); g.ellipse(cx, cy, 6.5, R * 0.84, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (irisCache[p.id] = t);
}

// ---------------------------------------------------------------- shaders
const UNI = /* glsl */`
uniform float uSizeK, uBandOff, uRise;
uniform float uTime, uR, uLen, uTip, uTailL, uTailK, uHeadOn, uDie, uScale, uZ, uBandLen, uDrift, uBreath, uReact, uPopOn, uPalN;
uniform vec3 uPal[8]; uniform vec3 uTrail[10];
float prof(float s) {
  if (s < uTip - .001) return 0.;
  float x = clamp((s - uTip) / max(uTailL, 1.), 0., 1.);
  float tail = mix(sqrt(max(1. - (1. - x) * (1. - x), 0.)), .04 + .96 * pow(x, .85), uTailK);
  float d = uLen - s;
  float e = clamp(d / uR, 0., 1.);
  float head = mix(sqrt(max(1. - (1. - e) * (1. - e), 0.)), 1., uHeadOn * .6);
  float neck = 1. + .42 * uHeadOn * smoothstep(uR * 9., uR * 1.5, d);
  return tail * head * neck;
}
vec3 palette(float b) { float i = floor(b); float f = smoothstep(.25, .75, b - i); int a = int(mod(i, uPalN)); int c = int(mod(i + 1., uPalN)); return mix(uPal[a], uPal[c], f); }
vec3 mosaic(float s, float th, float seed) {           // patches of colour, not stripes: the body reads like a worn hide
  float b = s / uBandLen + .55 * sin(s * .009 + th * 1.4) + .35 * sin(s * .023 - th * 2.3) + (seed - .5) * 1.25 + uTime * uDrift + uBandOff;
  return palette(b) * (.78 + fract(seed * 3.7) * .34);
}
`;
const FRAG_BODY = "varying vec3 vCol; varying float vY; varying float vR; varying float vX; varying float vSeed; uniform float uGlow, uCrackK, uKind; uniform vec3 uCrack;\n";
function patchBody(shader) {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\n" + FRAG_BODY)
    .replace("vec4 diffuseColor = vec4( diffuse, opacity );", /* glsl */`
      vec3 bc = vCol * mix(mix(.5, 1.1, smoothstep(0., .85, vY)), mix(.74, 1.05, clamp(vY, -1., 1.)), 1. - uKind);   // tucked base dark, the exposed tip light
      float rim = smoothstep(.74, .95, vR) * uKind;                                       // the drawn outline
      float lit = smoothstep(.45, .7, vR) * (1. - smoothstep(.74, .84, vR)) * uKind;      // a light band just inside it
      float keel = (1. - smoothstep(0., .07, abs(vX))) * (1. - vR) * uKind;
      float sd = vSeed * 40.;
      float mott = .5 + .25 * sin(vX * 21. + sd) * sin(vY * 17. - sd * 1.3) + .25 * sin((vX + vY) * 43. + sd * 2.1) * sin((vX - vY) * 37. - sd);
      float grain = fract(sin(dot(floor(vec2(vX, vY) * 30.), vec2(12.9898, 78.233)) + sd) * 43758.5453);
      bc *= 1. + lit * .22; bc *= mix(1., .17, rim); bc *= 1. + keel * .14;
      bc *= mix(1., .82 + mott * .3, uKind); bc *= .94 + grain * .1 * uKind;
      vec4 diffuseColor = vec4(bc, opacity);`)
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vCol * uGlow + uCrack * uCrackK * mix(.3, rim * 1.1, uKind);");
}
function scaleCompile(shader) {
  Object.assign(shader.uniforms, G, this.userData.U);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec3 aC; attribute vec2 aT; attribute vec4 aA; attribute float aY; attribute float aR;\nvarying vec3 vCol; varying float vY; varying float vR; varying float vX; varying float vSeed;\n" + UNI)
    .replace("#include <beginnormal_vertex>", /* glsl */`
      float qs = aA.y, qth = aA.x, qbirth = aA.z, qseed = aA.w; vSeed = qseed;
      float qw = length(aT); vec2 qt2 = aT / max(qw, 1e-4);
      vec3 qT = vec3(qt2, 0.), qB = vec3(-qt2.y, qt2.x, 0.);
      float qf = prof(qs) * qw;
      float qbr = sin(uTime * 1.7 - qs * .018);
      float qdk = clamp((uTime - uDie - qseed * .45) / .8, 0., 1.);
      float qr = uR * qf * (1. + uBreath * .03 * qbr);
      vec3 qN = cos(qth) * vec3(0., 0., 1.) + sin(qth) * qB;
      vec3 qC = vec3(aC.xy, aC.z + uZ + uR * qf);
      vec3 qbase = qC + qN * qr * .97 * uRise;
      float qpt = (uTime - qbirth) / .42;
      float qpop = qpt <= 0. ? 0. : (uPopOn > .5 ? 1. - exp(-7. * qpt) * cos(8. * qpt) : 1.);
      float qin = 0.;
      for (int i = 0; i < 10; i++) { vec2 dd = qbase.xy - uTrail[i].xy; qin += uTrail[i].z * exp(-dot(dd, dd) / 6050.); }
      qin = min(qin, 1.) * uReact;
      float qset = uPopOn > .5 ? clamp(1. - qpt, 0., 1.) : 0.;
      float qlift = .12 + uBreath * .14 * (.5 + .5 * qbr) + qin * .3 + qset * qset * .6 + qdk * 1.6;
      float qyaw = (qseed - .5) * .3 * qin;
      vec3 qal = -qT, qac = cross(qN, qal);
      vec3 qal2 = qal * cos(qyaw) + qac * sin(qyaw);
      vec3 qal3 = qal2 * cos(qlift) + qN * sin(qlift);
      vec3 qup3 = qN * cos(qlift) - qal2 * sin(qlift);
      mat3 qRm = mat3(cross(qal3, qup3), qal3, qup3);
      float qsz = uScale * qf * (.86 + fract(qseed * 7.13) * .28) * max(qpop, 0.) * (1. - qdk) * uSizeK * (uSizeK > 1.05 ? mix(1., smoothstep(uR * 1.5, uR * 8., uLen - qs), uHeadOn) : 1.);
      vec3 objectNormal = qRm * normal;
      vCol = mosaic(qs, qth, qseed) * (1. + qin * .05);
      vY = aY; vR = aR; vX = position.x;`)
    .replace("#include <begin_vertex>", /* glsl */`
      vec3 transformed = qbase + qRm * (position * qsz) - qal2 * qsz * .22
        + (qN * (30. + qseed * 70.) + vec3(cos(qseed * 40.), sin(qseed * 40.), 0.) * 60.) * qdk * qdk;`);
  patchBody(shader);
}
function tubeCompile(shader) {
  Object.assign(shader.uniforms, G, this.userData.U);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec3 aC; attribute vec2 aT; attribute vec4 aA;\nvarying vec3 vCol; varying float vY; varying float vR; varying float vX; varying float vSeed;\n" + UNI)
    .replace("#include <beginnormal_vertex>", /* glsl */`
      float qs = aA.y, qth = aA.x; vSeed = .5;
      float qw = length(aT); vec2 qt2 = aT / max(qw, 1e-4);
      vec3 qB = vec3(-qt2.y, qt2.x, 0.);
      float qf = prof(qs) * qw;
      float qbr = sin(uTime * 1.7 - qs * .018);
      float qdk = clamp((uTime - uDie) / .7, 0., 1.);
      float qr = uR * qf * (1. + uBreath * .03 * qbr) * (1. - qdk);
      vec3 qN = cos(qth) * vec3(0., 0., 1.) + sin(qth) * qB;
      vec3 objectNormal = qN;
      float qg = clamp((uTime - aA.z) / .45, 0., 1.);
      vCol = mosaic(qs, 0., .5);
      vY = mix(1., -1.1, qg); vR = 0.; vX = 0.;`)
    .replace("#include <begin_vertex>", "vec3 transformed = vec3(aC.xy, aC.z + uZ + uR * qf) + qN * qr;");
  patchBody(shader);
}
const SHADOW_VS = /* glsl */`
attribute vec3 aC; attribute vec2 aT; attribute vec2 aS;
uniform float uSpread; uniform vec2 uOff;
${UNI}
varying float vA;
void main() {
  float qw = length(aT); vec2 t2 = aT / max(qw, 1e-4);
  float f = prof(aS.y) * qw;
  vec2 B = vec2(-t2.y, t2.x);
  float dk = clamp((uTime - uDie) / .7, 0., 1.);
  vec2 p = aC.xy + B * aS.x * uR * f * uSpread + uOff * uR;
  vA = exp(-aS.x * aS.x * 2.4) * smoothstep(0., .35, f) * (1. - dk);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, aC.z + uZ - 1., 1.);
}`;
const SHADOW_FS = /* glsl */`
uniform vec3 uCol; uniform float uOp; varying float vA;
void main() { gl_FragColor = vec4(uCol, vA * uOp);
  #include <colorspace_fragment>
}`;
const BLOB_VS = "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";
const BLOB_FS = /* glsl */`
uniform vec3 uCol; uniform float uOp; varying vec2 vUv;
void main() { vec2 d = (vUv - .5) * 2.; gl_FragColor = vec4(uCol, exp(-dot(d, d) * 3.) * uOp);
  #include <colorspace_fragment>
}`;
// the head's skin: a mosaic of small scales (3D Voronoi in the head's own space), larger towards the neck, each tile domed,
// the cracks dark (or glowing on the dark palettes); uForm grows the scales from the neck to the nose
function headCompile(shader) {
  Object.assign(shader.uniforms, this.userData.HU, { uCrack: G.uCrack, uCrackK: G.uCrackK });
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec4 aW; varying vec4 vW; varying vec3 vOP; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n vW = aW; vOP = position; vM0 = normalMatrix[0]; vM1 = normalMatrix[1]; vM2 = normalMatrix[2];");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", /* glsl */`#include <common>
      varying vec4 vW; varying vec3 vOP; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;
      uniform vec3 uMain, uBone, uAccent, uCrack, uLObj; uniform float uForm, uCrackK;
      float vh(vec3 i) { return fract(sin(dot(i, vec3(7.1, 157.3, 113.7))) * 43758.5); }
      float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(vh(i), vh(i + vec3(1, 0, 0)), f.x), mix(vh(i + vec3(0, 1, 0)), vh(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(vh(i + vec3(0, 0, 1)), vh(i + vec3(1, 0, 1)), f.x), mix(vh(i + vec3(0, 1, 1)), vh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      vec3 hh3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
      void voro(vec3 x, out float f1, out float f2, out vec3 id, out vec3 rv) {
        vec3 p = floor(x), f = fract(x); f1 = 9.; f2 = 9.; id = p; rv = vec3(0.);
        for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec3 b = vec3(float(i), float(j), float(k)); vec3 r = b - f + hh3(p + b) * .9; float d = dot(r, r);
          if (d < f1) { f2 = f1; f1 = d; id = p + b; rv = r; } else if (d < f2) { f2 = d; } }
        f1 = sqrt(f1); f2 = sqrt(f2);
      }`)
    .replace("vec4 diffuseColor = vec4( diffuse, opacity );", /* glsl */`
      float qfq = mix(11., 4.6, smoothstep(.9, -1.5, vOP.x));
      float qf1, qf2; vec3 qid, qrv; voro(vOP * qfq, qf1, qf2, qid, qrv);
      vec3 qh = hh3(qid + 3.1);
      float qedge = smoothstep(.03, .2, qf2 - qf1);
      float qt0 = (qid.x / qfq + 1.9) / 4.4;
      float qrev = smoothstep(qt0, qt0 + .1, uForm * 1.15 - qh.z * .06);
      vec3 qcc = (qid + hh3(qid) * .9) / qfq;
      float qred = smoothstep(.35, .65, qcc.z * 1.1 + qcc.x * .18 + (vn3(qcc * 1.7) - .5) * 1.1 + .25 - vW.x * 1.4);
      vec3 qhc = mix(uBone, uMain, qred);
      qhc = mix(qhc, uAccent, smoothstep(.62, .8, vn3(qcc * 2.6 + 7.)) * (1. - abs(qred - .5) * 1.2) * .85);
      qhc *= .84 + qh.z * .26;
      float qgap = qf2 - qf1;
      qhc *= 1.08 - .3 * smoothstep(.15, .62, qf1);
      qhc *= 1. + .14 * smoothstep(.12, .2, qgap) * (1. - smoothstep(.2, .32, qgap));
      qhc *= 1. + .5 * dot(-qrv, uLObj) * qedge * qrev;            // each tile lit on the side facing the key light
      qhc = mix(mix(uMain, uBone, vW.x) * .9, qhc, qrev);
      qhc *= mix(.2, 1., mix(1., qedge, qrev));
      qhc *= .42 + .58 * vW.y;
      qhc *= mix(.18, 1., vW.z);
      vec4 diffuseColor = vec4(qhc, opacity);`)
    .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(normal - mat3(vM0, vM1, vM2) * qrv * (1.15 * qedge * qrev));")
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += uCrack * uCrackK * (1. - qedge) * qrev;");
}
// horns, spikes and frills: bone at the root, the palette's colour at the tip; a frill's spines a little darker
function gradCompile(shader) {
  Object.assign(shader.uniforms, this.userData.GU);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute float aH; varying float vH;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n vH = aH;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vH; uniform vec3 uC0, uC1;")
    .replace("vec4 diffuseColor = vec4( diffuse, opacity );", /* glsl */`
      float hs = step(1.5, vH), ht = vH - 2. * hs;
      vec3 gc = mix(uC0, uC1, smoothstep(.15, 1., ht)) * (1. - .4 * hs) * (.92 + .08 * sin(ht * 60.));
      vec4 diffuseColor = vec4(gc, opacity);`);
}
function tuneMat(m) { const p = pal();
  m.roughness = p.rough ?? 0.5; m.metalness = p.metal ?? 0; m.clearcoat = (p.coat ?? 0.4) * (m.userData.matte ? 0.25 : 1); m.clearcoatRoughness = 0.35;
  m.sheen = 0.3; m.sheenRoughness = 0.5; m.sheenColor.set(p.bone); m.iridescence = S.shimmer * 0.6; m.iridescenceIOR = 1.35; m.iridescenceThicknessRange = [180, 520]; }
function bodyMat(compile, U, side) { const m = new THREE.MeshPhysicalMaterial({ side }); m.userData.U = U; m.onBeforeCompile = compile; tuneMat(m); return m; }

// ---------------------------------------------------------------- a dragon
const HEADK = 2.7, LEAD = 0.16, TAIL_DUR = 1.8, SP = 3, ZK = 0.22, TUBE_M = 16;
const V = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), q: new THREE.Quaternion() };
const M4 = new THREE.Matrix4();
const dragons = [];

class Dragon {
  constructor(opts = {}) {
    this.R = S.thick; this.sw = this.R * 0.9 * S.scale; this.step = this.sw * 0.55;
    this.nAround = Math.max(5, Math.ceil((3.6 * this.R) / (this.sw * 0.8)));
    this.raw = []; this.tip = null; this.target = null; this.vx = 0; this.vy = 0; this.w = 1; this.pressure = null;
    this.ring = new Map(); this.instant = !!opts.instant; this.finishing = false; this.finT = 0;
    this.state = "drawing"; this.tRel = 0; this.ext = null; this.extLen = 0; this.tailInto = 0; this.body = null;
    this.X = []; this.Y = []; this.Sa = [0]; this.TX = []; this.TY = []; this.Wd = []; this.sMin = 0; this.sMax = 0; this.len = 0;
    this.U = { uR: { value: this.R }, uLen: { value: 0 }, uTip: { value: 0 }, uTailL: { value: this.R }, uTailK: { value: 0 }, uHeadOn: { value: 0 },
      uDie: { value: 1e6 }, uScale: { value: this.sw }, uZ: { value: 400 }, uSizeK: { value: 1 }, uBandOff: { value: 0 }, uRise: { value: 1 } };
    this.group = new THREE.Group(); scene.add(this.group);
    this.scaleMat = bodyMat(scaleCompile, { ...this.U, uKind: { value: 1 } }, THREE.DoubleSide);
    this.tubeMat = bodyMat(tubeCompile, { ...this.U, uKind: { value: 0 } }, THREE.FrontSide);
    this.finMat = bodyMat(scaleCompile, { ...this.U, uSizeK: { value: 1.3 }, uBandOff: { value: 3.3 }, uRise: { value: 1.08 }, uKind: { value: 1 } }, THREE.DoubleSide);
    const p = pal();
    this.shadowMat = new THREE.ShaderMaterial({ vertexShader: SHADOW_VS, fragmentShader: SHADOW_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...G, ...this.U, uCol: { value: new THREE.Color(p.shadow) }, uOp: { value: p.shadowOp }, uSpread: { value: 1.7 }, uOff: { value: new THREE.Vector2(0.32, -0.6) } } });
    this.contactMat = new THREE.ShaderMaterial({ vertexShader: SHADOW_VS, fragmentShader: SHADOW_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...G, ...this.U, uCol: this.shadowMat.uniforms.uCol, uOp: { value: p.shadowOp * 1.6 }, uSpread: { value: 1.0 }, uOff: { value: new THREE.Vector2(0.08, -0.16) } } });
    this.capI = 0; this.capS = 0; this.capF = 0; this.ensure(1024, 512, 256);
  }
  ensure(nI, nS, nF = 0) {
    const inst = (base, cap) => { const g = new THREE.InstancedBufferGeometry();
      g.index = base.index.clone(); for (const a of ["position", "normal", "aY", "aR"]) g.setAttribute(a, base.attributes[a].clone());
      const A = (n) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("aC", A(3)); g.setAttribute("aT", A(2)); g.setAttribute("aA", A(4)); g.instanceCount = 0; return g; };
    if (nI > this.capI) { const cap = Math.max(nI, this.capI * 2, 1024), g = inst(SG, cap);
      if (this.scales) { this.scales.geometry.dispose(); this.scales.geometry = g; } else { this.scales = new THREE.Mesh(g, this.scaleMat); this.scales.frustumCulled = false; this.group.add(this.scales); }
      this.capI = cap; }
    if (nF > this.capF) { const cap = Math.max(nF, this.capF * 2, 256), g = inst(FG, cap);
      if (this.fins) { this.fins.geometry.dispose(); this.fins.geometry = g; } else { this.fins = new THREE.Mesh(g, this.finMat); this.fins.frustumCulled = false; this.group.add(this.fins); }
      this.capF = cap; }
    if (nS > this.capS) {
      const cap = Math.max(nS, this.capS * 2, 512), M = TUBE_M, nv = cap * (M + 1);
      const tg = new THREE.BufferGeometry(), A = (n, k) => new THREE.BufferAttribute(new Float32Array(k * n), n).setUsage(THREE.DynamicDrawUsage);
      const tc = A(3, nv); tg.setAttribute("aC", tc); tg.setAttribute("position", tc); tg.setAttribute("aT", A(2, nv)); tg.setAttribute("aA", A(4, nv));
      const ti = new Uint32Array((cap - 1) * M * 6); let q = 0;
      for (let i = 0; i < cap - 1; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; ti.set([a, b, b + 1, a, b + 1, a + 1], q); q += 6; }
      tg.setIndex(new THREE.BufferAttribute(ti, 1)); tg.setDrawRange(0, 0);
      const sg = new THREE.BufferGeometry(), ns = cap * 5;
      const sc = A(3, ns); sg.setAttribute("aC", sc); sg.setAttribute("position", sc); sg.setAttribute("aT", A(2, ns)); sg.setAttribute("aS", A(2, ns));
      const si = new Uint32Array((cap - 1) * 4 * 6); q = 0;
      for (let i = 0; i < cap - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j, b = a + 5; si.set([a, b, b + 1, a, b + 1, a + 1], q); q += 6; }
      sg.setIndex(new THREE.BufferAttribute(si, 1)); sg.setDrawRange(0, 0);
      if (this.tube) { this.tube.geometry.dispose(); this.tube.geometry = tg; this.shadow.geometry.dispose(); this.shadow.geometry = sg; this.contact.geometry = sg; }
      else { this.tube = new THREE.Mesh(tg, this.tubeMat); this.shadow = new THREE.Mesh(sg, this.shadowMat); this.contact = new THREE.Mesh(sg, this.contactMat);
        this.tube.frustumCulled = this.shadow.frustumCulled = this.contact.frustumCulled = false; this.group.add(this.tube, this.shadow, this.contact); }
      this.capS = cap;
    }
  }
  // ---- the brush. The pointer only sets a target; every frame the tip follows it on a critically damped spring, behind a short
  // string (a dead zone), so jittery input turns into a calm, even line. Speed (or a pen's pressure) breathes the width.
  move(x, y, pressure) {
    if (this.state !== "drawing" || this.finishing) return;
    if (pressure != null) this.pressure = pressure;
    if (!this.tip) { this.tip = { x, y }; this.target = { x, y }; this.raw.push({ x, y, w: this.width(0) }); this.w = this.raw[0].w; this.dirty = this.dirtyBody = true; return; }
    this.target.x = x; this.target.y = y;
  }
  addRaw(x, y) { if (!this.tip) { this.tip = { x, y }; this.target = { x, y }; } this.raw.push({ x, y, w: 1 }); this.dirty = this.dirtyBody = true; }
  width(speed) { let w = 1.1 - 0.32 * smooth(speed / 1400); if (this.pressure != null && this.pressure > 0) w *= 0.6 + 0.7 * this.pressure; return 1 + (w - 1) * S.dyn; }
  finish() { if (this.state !== "drawing") return; if (!this.tip) { this.release(); return; } this.finishing = true; this.finT = 0; }
  follow(dt) {
    if (this.state !== "drawing" || !this.tip || !this.target) return;
    const rope = this.finishing ? 0 : S.smooth * 0.6, om = 40 - S.smooth * 0.95, n = 4, h = dt / n;
    for (let k = 0; k < n; k++) {
      let gx = this.target.x, gy = this.target.y; const dx = gx - this.tip.x, dy = gy - this.tip.y, d = Math.hypot(dx, dy);
      if (d > rope) { gx -= (dx / d) * rope; gy -= (dy / d) * rope; } else { gx = this.tip.x; gy = this.tip.y; }
      this.vx += (om * om * (gx - this.tip.x) - 2 * om * this.vx) * h; this.vy += (om * om * (gy - this.tip.y) - 2 * om * this.vy) * h;
      this.tip.x += this.vx * h; this.tip.y += this.vy * h;
      this.w += (this.width(Math.hypot(this.vx, this.vy)) - this.w) * (1 - Math.exp(-h * 7));
      const last = this.raw[this.raw.length - 1];
      if (Math.hypot(this.tip.x - last.x, this.tip.y - last.y) >= 2 && this.len < 6000) { this.raw.push({ x: this.tip.x, y: this.tip.y, w: this.w }); this.dirty = this.dirtyBody = true; }
    }
    const spd = Math.hypot(this.vx, this.vy);
    if (spd > 80 && Math.random() < Math.min(0.9, spd / 900)) PARTS.emit(this.tip.x, this.tip.y, 1, { spread: this.R * 0.7, speed: 25, vx: -this.vx * 0.05, vy: -this.vy * 0.05, life: 1.2, size: 3, alpha: 0.55 });
    if (this.finishing) { this.finT += dt;
      if ((Math.hypot(this.target.x - this.tip.x, this.target.y - this.tip.y) < 1.5 && Math.hypot(this.vx, this.vy) < 40) || this.finT > 0.4) this.release(); }
  }
  buildBody() {
    const P = this.raw, dense = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, P.length - 1)];
      const n = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 1.5));
      for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t;
        const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        dense.push([cr(p0.x, p1.x, p2.x, p3.x), cr(p0.y, p1.y, p2.y, p3.y), p1.w + (p2.w - p1.w) * t]); }
    }
    const L0 = P[P.length - 1]; dense.push([L0.x, L0.y, L0.w]);
    const out = [dense[0].slice()]; let acc = 0;
    for (let i = 1; i < dense.length; i++) {
      let [ax, ay, aw] = dense[i - 1]; const [bx, by, bw] = dense[i]; let seg = Math.hypot(bx - ax, by - ay);
      while (acc + seg >= SP && seg > 1e-9) { const t = (SP - acc) / seg; ax += (bx - ax) * t; ay += (by - ay) * t; aw += (bw - aw) * t; out.push([ax, ay, aw]); seg = Math.hypot(bx - ax, by - ay); acc = 0; }
      acc += seg;
    }
    const L = dense[dense.length - 1], o = out[out.length - 1];
    if (Math.hypot(L[0] - o[0], L[1] - o[1]) > 0.5) out.push(L.slice());
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < out.length - 1; i++) for (let c = 0; c < 2; c++) out[i][c] = 0.25 * out[i - 1][c] + 0.5 * out[i][c] + 0.25 * out[i + 1][c];
    for (let pass = 0; pass < 8; pass++) for (let i = 1; i < out.length - 1; i++) out[i][2] = 0.25 * out[i - 1][2] + 0.5 * out[i][2] + 0.25 * out[i + 1][2];
    return out;
  }
  computeSpine() {
    if (this.dirtyBody || !this.body) { this.body = this.buildBody(); this.dirtyBody = false; }
    const body = this.body, ext = this.ext || [], n = ext.length + body.length;
    const X = (this.X = new Float32Array(n)), Y = (this.Y = new Float32Array(n)), Sa = (this.Sa = new Float32Array(n)), TX = (this.TX = new Float32Array(n)), TY = (this.TY = new Float32Array(n)), Wd = (this.Wd = new Float32Array(n));
    let i = 0;
    for (const e of ext) { X[i] = e[0]; Y[i] = e[1]; Sa[i] = e[2]; Wd[i] = body[0][2]; i++; }
    let s = 0;
    for (let k = 0; k < body.length; k++) { if (k) s += Math.hypot(body[k][0] - body[k - 1][0], body[k][1] - body[k - 1][1]); X[i] = body[k][0]; Y[i] = body[k][1]; Sa[i] = s; Wd[i] = body[k][2]; i++; }
    let px = 1, py = 0;
    for (let j = 0; j < n; j++) { const a = Math.max(j - 1, 0), b = Math.min(j + 1, n - 1); let dx = X[b] - X[a], dy = Y[b] - Y[a]; const l = Math.hypot(dx, dy);
      if (l > 1e-6) { dx /= l; dy /= l; px = dx; py = dy; } else { dx = px; dy = py; } TX[j] = dx; TY[j] = dy; }
    this.sMin = Sa[0]; this.sMax = Sa[n - 1]; this.len = s;
  }
  sampleAt(s, o = {}) {
    const Sa = this.Sa, n = Sa.length;
    s = Math.min(this.sMax, Math.max(this.sMin, s));
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Sa[m] <= s) lo = m; else hi = m; }
    const span = Sa[hi] - Sa[lo], t = span > 1e-6 ? (s - Sa[lo]) / span : 0;
    o.x = this.X[lo] + (this.X[hi] - this.X[lo]) * t; o.y = this.Y[lo] + (this.Y[hi] - this.Y[lo]) * t; o.w = this.Wd[lo] + (this.Wd[hi] - this.Wd[lo]) * t;
    const tx = this.TX[lo] + (this.TX[hi] - this.TX[lo]) * t, ty = this.TY[lo] + (this.TY[hi] - this.TY[lo]) * t, l = Math.hypot(tx, ty) || 1;
    o.tx = tx / l; o.ty = ty / l; return o;
  }
  ringBirth(k, s) {
    if (s < 0) return this.tRel + 0.2 + (-s / Math.max(this.extLen, 1)) * TAIL_DUR * 0.92;
    let b = this.ring.get(k);
    if (b === undefined) { b = this.instant ? -99 : clock() + LEAD; this.ring.set(k, b); }
    return b;
  }
  rebuild() {
    this.computeSpine();
    const step = this.step, nA = this.nAround, kMin = Math.ceil(this.sMin / step), kMax = Math.floor(this.sMax / step);
    const rings = Math.max(0, kMax - kMin + 1), nS = this.X.length;
    this.ensure(rings * nA + 1, nS + 1, Math.ceil(rings / 3) + 2);
    const g = this.scales.geometry, C = g.attributes.aC.array, Tt = g.attributes.aT.array, A = g.attributes.aA.array, p = {};
    let n = 0;
    for (let k = kMin; k <= kMax; k++) {
      const s = k * step; this.sampleAt(s, p); const b = this.ringBirth(k, s), off = k & 1 ? 0.75 : 0.25;
      for (let j = 0; j < nA; j++) {
        const th = -1.8 + (3.6 * (j + off)) / nA, seed = hash(k * 131.7 + j * 7.3 + 0.5);
        C[n * 3] = p.x; C[n * 3 + 1] = p.y; C[n * 3 + 2] = s * ZK; Tt[n * 2] = p.tx * p.w; Tt[n * 2 + 1] = p.ty * p.w;
        A[n * 4] = th; A[n * 4 + 1] = s; A[n * 4 + 2] = b + seed * 0.06 + Math.abs(th) * 0.035; A[n * 4 + 3] = seed; n++;
      }
    }
    g.instanceCount = n; for (const a of ["aC", "aT", "aA"]) g.attributes[a].needsUpdate = true;
    const fg = this.fins.geometry, FC = fg.attributes.aC.array, FT = fg.attributes.aT.array, FA = fg.attributes.aA.array;
    let m = 0;
    for (let k = kMin; k <= kMax; k++) {
      if (k % 3) continue;
      const s = k * step; this.sampleAt(s, p);
      FC[m * 3] = p.x; FC[m * 3 + 1] = p.y; FC[m * 3 + 2] = s * ZK; FT[m * 2] = p.tx * p.w; FT[m * 2 + 1] = p.ty * p.w;
      FA[m * 4] = (k / 3) & 1 ? 0.14 : -0.14; FA[m * 4 + 1] = s; FA[m * 4 + 2] = this.ringBirth(k, s) + 0.12; FA[m * 4 + 3] = hash(k * 17.3 + 4.1); m++;
    }
    fg.instanceCount = m; for (const a of ["aC", "aT", "aA"]) fg.attributes[a].needsUpdate = true;
    const M = TUBE_M, tg = this.tube.geometry, tc = tg.attributes.aC.array, tt = tg.attributes.aT.array, ta = tg.attributes.aA.array;
    const sg = this.shadow.geometry, sc = sg.attributes.aC.array, st = sg.attributes.aT.array, ss = sg.attributes.aS.array;
    for (let i = 0; i < nS; i++) {
      const s = this.Sa[i], b = this.ringBirth(Math.round(s / step), s), x = this.X[i], y = this.Y[i], tx = this.TX[i] * this.Wd[i], ty = this.TY[i] * this.Wd[i];
      for (let j = 0; j <= M; j++) { const v = i * (M + 1) + j;
        tc[v * 3] = x; tc[v * 3 + 1] = y; tc[v * 3 + 2] = s * ZK; tt[v * 2] = tx; tt[v * 2 + 1] = ty;
        ta[v * 4] = -Math.PI + (j / M) * 2 * Math.PI; ta[v * 4 + 1] = s; ta[v * 4 + 2] = b; ta[v * 4 + 3] = 0; }
      for (let j = 0; j < 5; j++) { const v = i * 5 + j;
        sc[v * 3] = x; sc[v * 3 + 1] = y; sc[v * 3 + 2] = s * ZK; st[v * 2] = tx; st[v * 2 + 1] = ty; ss[v * 2] = -1 + j * 0.5; ss[v * 2 + 1] = s; }
    }
    tg.setDrawRange(0, Math.max(0, nS - 1) * M * 6); sg.setDrawRange(0, Math.max(0, nS - 1) * 4 * 6);
    for (const a of ["aC", "aT", "aA"]) tg.attributes[a].needsUpdate = true;
    for (const a of ["aC", "aT", "aS"]) sg.attributes[a].needsUpdate = true;
  }
  release(at) {
    if (this.state !== "drawing") return;
    this.finishing = false; this.tRel = at ?? clock();
    if (this.dirty || !this.body) { this.dirty = false; this.computeSpine(); }
    if (this.len < 40) { this.state = "formed"; this.die(); return; }
    this.state = "formed";
    this.makeTail(); this.rebuild(); this.dirty = false;
    this.buildHead(); this.buildTuft();
  }
  makeTail() {
    const L = S.tail * clamp(this.len * 0.45, 50, 380);
    this.tailInto = Math.min(this.len * 0.35, this.R * 7);
    if (L < 6) { this.ext = null; this.extLen = 0; return; }
    const a = this.sampleAt(0), b = this.sampleAt(Math.min(this.len, 90)), cr = a.tx * b.ty - a.ty * b.tx;
    const sign = Math.abs(cr) < 0.05 ? (hash(this.len) > 0.5 ? 1 : -1) : cr > 0 ? -1 : 1;
    let phi = Math.atan2(-a.ty, -a.tx), x = a.x, y = a.y; const pts = [];
    for (let i = 1; i * SP <= L; i++) { const t = (i * SP) / L; phi += sign * (SP / L) * (0.4 + 8 * t * t * t); x += Math.cos(phi) * SP; y += Math.sin(phi) * SP; pts.push([x, y, -i * SP]); }
    this.ext = pts.reverse(); this.extLen = L;
  }
  // ---- the head, seen in three-quarter profile, its crown turned towards the top of the screen
  buildHead() {
    const root = new THREE.Group(); scene.add(root);
    const phys = (o = {}) => { const m = new THREE.MeshPhysicalMaterial(o); tuneMat(m); return m; };
    const HU = { uMain: { value: new THREE.Color() }, uBone: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() }, uForm: { value: 0 }, uLObj: { value: new THREE.Vector3() } };
    const skin = phys(); skin.userData.HU = HU; skin.userData.matte = true; skin.onBeforeCompile = headCompile;
    const grad = (side) => { const m = phys({ side }); m.userData.GU = { uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() } }; m.onBeforeCompile = gradCompile; return m; };
    const M = { skin, spike: grad(THREE.FrontSide), frill: grad(THREE.DoubleSide), lid: phys(), tooth: phys(),
      eye: new THREE.MeshPhysicalMaterial({ roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffffff }),
      shine: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
      blob: new THREE.ShaderMaterial({ vertexShader: BLOB_VS, fragmentShader: BLOB_FS, transparent: true, depthWrite: false, uniforms: { uCol: { value: new THREE.Color() }, uOp: { value: 0 } } }) };
    root.add(new THREE.Mesh(headGeo(), M.skin));
    const spikes = SPIKES.map((s) => { const m = new THREE.Mesh(s.geo, M.spike); m.position.set(...s.at); root.add(m); return { m, birth: s.birth }; });
    const frills = FRILLS.map((f) => { const m = new THREE.Mesh(f.geo, M.frill), y = V.a.set(...f.dir).normalize(), z = V.b.set(...f.out).addScaledVector(y, -V.b.set(...f.out).dot(y)).normalize(), x = V.c.crossVectors(y, z);
      m.quaternion.setFromRotationMatrix(M4.makeBasis(x, y, z)); m.position.set(...f.at); root.add(m); return { m, birth: f.birth }; });
    for (const t of TEETH) { const m = new THREE.Mesh(TOOTH, M.tooth); m.position.set(...t); root.add(m); }
    const eyes = [1, -1].map((sd) => {
      const eg = new THREE.Group(), d = V.a.set(0.35, sd * 0.92, 0.12).normalize(), up = V.b.set(0, 0, 1).addScaledVector(d, -d.z).normalize(), x = V.c.crossVectors(up, d);
      eg.quaternion.setFromRotationMatrix(M4.makeBasis(x, up, d)); eg.position.set(EYE[0] - 0.02, sd * (EYE[1] - 0.07), EYE[2] - 0.01); root.add(eg);
      const ball = new THREE.Mesh(SPHERE, M.eye); ball.scale.setScalar(0.135); eg.add(ball);
      const shine = new THREE.Mesh(SPHERE, M.shine); shine.scale.setScalar(0.02); shine.position.set(-0.035, 0.045, 0.115); eg.add(shine);
      const up1 = new THREE.Group(), lo1 = new THREE.Group(); eg.add(up1, lo1);
      const lu = new THREE.Mesh(LID, M.lid), ll = new THREE.Mesh(LID, M.lid); lu.scale.setScalar(0.148); ll.scale.setScalar(0.146); up1.add(lu); lo1.add(ll);
      lo1.rotation.x = Math.PI + 0.9;
      return { eg, ball, up: up1, look: { x: 0, y: 0, tx: 0, ty: 0, next: 0 } };
    });
    const blob = new THREE.Mesh(PLANE, M.blob); scene.add(blob);
    this.head = { root, M, HU, spikes, frills, eyes, blob, nextBlink: clock() + 2 + Math.random() * 2, blinkAt: -9, nextPuff: clock() + 3 + Math.random() * 3 };
    if (!this.instant) { const e = this.sampleAt(this.sMax, {}); PARTS.emit(e.x + e.tx * this.R * 2, e.y + e.ty * this.R * 2, 40, { spread: this.R * 2.2, speed: 70, life: 1.5, size: 3.4, alpha: 0.6 }); }
    this.paintHead();
  }
  buildTuft() {
    const mat = new THREE.MeshPhysicalMaterial(); tuneMat(mat);
    const t = new THREE.InstancedMesh(FG, mat, 5); t.instanceMatrix.setUsage(THREE.DynamicDrawUsage); t.frustumCulled = false;
    const g = new THREE.Group(); g.add(t); scene.add(g);
    this.tuft = { g, mesh: t, mat };
    this.paintHead();
  }
  paintHead() {
    const p = pal(), h = this.head;
    if (h) {
      h.HU.uMain.value.set(p.main); h.HU.uBone.value.set(p.bone); h.HU.uAccent.value.set(p.accent);
      h.M.spike.userData.GU.uC0.value.set(p.main).multiplyScalar(0.8); h.M.spike.userData.GU.uC1.value.set(p.bone);
      h.M.frill.userData.GU.uC0.value.set(p.main); h.M.frill.userData.GU.uC1.value.set(p.main).lerp(new THREE.Color(p.accent), 0.35).multiplyScalar(0.8);
      h.M.lid.color.set(p.main).multiplyScalar(0.8); h.M.tooth.color.set(p.bone).lerp(new THREE.Color(0xffffff), 0.4);
      h.M.eye.map = irisTex(p); h.M.eye.emissiveMap = irisTex(p); h.M.eye.emissiveIntensity = p.eyeGlow ?? 0.25; h.M.eye.needsUpdate = true;
      h.M.blob.uniforms.uCol.value.set(p.shadow);
      for (const k of ["skin", "spike", "frill", "lid", "tooth"]) tuneMat(h.M[k]);
    }
    if (this.tuft) { const c = new THREE.Color(); for (let i = 0; i < 5; i++) this.tuft.mesh.setColorAt(i, i % 2 ? c.set(p.bone) : c.set(p.main));
      this.tuft.mesh.instanceColor.needsUpdate = true; tuneMat(this.tuft.mat); }
  }
  repaint() {
    const p = pal();
    tuneMat(this.scaleMat); tuneMat(this.tubeMat); tuneMat(this.finMat);
    this.shadowMat.uniforms.uCol.value.set(p.shadow); this.shadowMat.uniforms.uOp.value = p.shadowOp; this.contactMat.uniforms.uOp.value = p.shadowOp * 1.6;
    this.paintHead();
  }
  die() {
    if (this.state === "dying") return;
    if (this.state === "drawing") this.release();
    this.state = "dying"; this.tDie = clock(); this.U.uDie.value = this.tDie;
    if (this.X.length > 1) for (let i = 0; i < 36; i++) { const q = this.sampleAt(this.sMin + Math.random() * (this.sMax - this.sMin), {}); PARTS.emit(q.x, q.y, 1, { spread: this.R, speed: 50, life: 1.4, size: 3.2, alpha: 0.6 }); }
  }
  update(now, dt) {
    if (this.state === "drawing") this.follow(dt);
    if (this.dirty) { this.dirty = false; this.rebuild(); }
    const U = this.U, R = this.R;
    U.uLen.value = this.sMax;
    if (this.state === "drawing" || !this.head) { U.uTip.value = 0; U.uTailL.value = R; U.uTailK.value = 0; U.uHeadOn.value = 0; return; }
    const t = now - this.tRel, tau = clamp((t - 0.2) / TAIL_DUR), e = easeOut(tau);
    U.uTip.value = -this.extLen * e; U.uTailL.value = R + (this.extLen + this.tailInto - R) * e; U.uTailK.value = smooth(tau); U.uHeadOn.value = clamp(t / 0.4);
    this.animHead(now, t, dt); this.animTuft(now, t);
  }
  animHead(now, t, dt) {
    const h = this.head, R = this.R, die = this.state === "dying" ? clamp((now - this.tDie) / 0.6) : 0;
    const end = this.sampleAt(this.sMax, {}), back = this.sampleAt(Math.max(this.sMin, this.sMax - R * 2.2), {});
    const ang = Math.atan2(end.y - back.y, end.x - back.x), br = Math.sin(now * 1.7 - this.sMax * 0.018) * G.uBreath.value;
    const hx = Math.cos(ang), hy = Math.sin(ang); let ux = -hy, uy = hx; if (uy < 0 || (Math.abs(uy) < 1e-3 && ux < 0)) { ux = -ux; uy = -uy; }
    const tilt = 0.5 + br * 0.03, xl = V.a.set(hx, hy, 0), zl = V.b.set(ux * Math.cos(tilt), uy * Math.cos(tilt), Math.sin(tilt)), yl = V.c.crossVectors(zl, xl);
    h.root.quaternion.setFromRotationMatrix(M4.makeBasis(xl, yl, zl));
    const zb = this.U.uZ.value + this.sMax * ZK;
    h.root.position.set(end.x - ux * R * 0.15, end.y - uy * R * 0.15, zb + R * (1.1 + 0.05 * br));
    h.root.scale.setScalar(R * HEADK * Math.max(0.001, (0.35 + 0.65 * popS(t / 0.55)) * (1 - die)));
    h.HU.uForm.value = clamp((t - 0.15) / 1.3);
    h.HU.uLObj.value.copy(key.position).normalize().applyQuaternion(V.q.copy(h.root.quaternion).invert());
    for (const s of h.spikes) s.m.scale.setScalar(Math.max(0.001, backOut((t - s.birth) / 0.45)));
    for (const f of h.frills) { const k = Math.max(0.001, backOut((t - f.birth) / 0.5)); f.m.scale.set(k, k, k); }
    // the eyes: heavy-lidded, a slow blink now and then, small glances
    if (now > h.nextBlink) { h.blinkAt = now; h.nextBlink = now + 3 + Math.random() * 4.5; }
    const bt = (now - h.blinkAt) / 0.3, closed = bt > 0 && bt < 1 ? Math.sin(bt * Math.PI) : 0, open = smooth((t - 0.9) / 0.35);
    const lidA = -0.55 + (0.5 + 0.55) * Math.max(1 - open, closed);
    for (const e of h.eyes) {
      e.up.rotation.x = lidA;
      const L = e.look; if (now > L.next) { L.tx = (Math.random() - 0.5) * 0.35; L.ty = (Math.random() - 0.5) * 0.18; L.next = now + 1.5 + Math.random() * 3; }
      const k = 1 - Math.exp(-dt * 14); L.x += (L.tx - L.x) * k; L.y += (L.ty - L.y) * k; e.ball.rotation.set(-L.y, L.x, 0);
    }
    if (pal().dark && now > h.nextPuff && this.state !== "dying") { h.nextPuff = now + 3 + Math.random() * 4; h.root.updateMatrixWorld();
      const n = h.root.localToWorld(V.d.set(2.2, 0, 0.05)); PARTS.emit(n.x, n.y, 10, { spread: R * 0.3, speed: 30, vx: hx * 70, vy: hy * 70, life: 1.3, size: 3, alpha: 0.8 }); }
    h.blob.position.set(end.x + hx * R * HEADK * 0.55 + R * 0.3, end.y + hy * R * HEADK * 0.55 - R * 0.6, zb - 1);
    h.blob.rotation.z = ang; h.blob.scale.set(R * HEADK * 3.4, R * HEADK * 1.7, 1);
    h.M.blob.uniforms.uOp.value = pal().shadowOp * 1.3 * smooth(t / 0.5) * (1 - die);
  }
  animTuft(now, t) {
    const tf = this.tuft, R = this.R; if (!tf) return;
    const die = this.state === "dying" ? clamp((now - this.tDie) / 0.6) : 0;
    const grow = popS((t - 0.2 - TAIL_DUR * 0.8) / 0.5) * (1 - die);
    tf.g.visible = grow > 0.002;
    if (!tf.g.visible) return;
    const s0 = this.U.uTip.value + 1, p = this.sampleAt(s0, {});
    tf.g.position.set(p.x, p.y, this.U.uZ.value + s0 * ZK + R * 0.25);
    tf.g.rotation.z = Math.atan2(-p.ty, -p.tx) - Math.PI / 2;
    tf.g.scale.setScalar(R * 0.95 * grow);
    const angs = [-0.6, -0.3, 0, 0.3, 0.6], lens = [0.7, 0.95, 1.2, 0.95, 0.7], q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
    for (let i = 0; i < 5; i++) {
      e.set(0.18 + Math.sin(now * 1.6 + i) * 0.05 * G.uBreath.value * 2, 0, angs[i] + Math.sin(now * 1.9 + i * 1.3) * 0.04, "ZXY");
      q.setFromEuler(e); sc.set(0.7, 2.8 * lens[i], 1.1);
      M4.compose(V.a.set(0, -0.15, 0), q, sc); tf.mesh.setMatrixAt(i, M4);
    }
    tf.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    scene.remove(this.group);
    for (const m of [this.scales, this.fins, this.tube, this.shadow]) m.geometry.dispose();
    for (const m of [this.scaleMat, this.finMat, this.tubeMat, this.shadowMat, this.contactMat]) m.dispose();
    if (this.head) { const h = this.head; scene.remove(h.root, h.blob); for (const m of Object.values(h.M)) m.dispose(); }
    if (this.tuft) { scene.remove(this.tuft.g); this.tuft.mat.dispose(); this.tuft.mesh.dispose(); }
  }
}

function restack() { dragons.forEach((d, i) => { d.U.uZ.value = 400 + i * 1500; }); syncChrome(); }
function alive() { return dragons.filter((d) => d.state !== "dying"); }
function spawn(opts) {
  let live = alive();
  while (live.length >= S.max) { live[0].die(); live = alive(); }
  const d = new Dragon(opts); dragons.push(d); restack(); return d;
}
function clearAll() { for (const d of alive()) d.die(); syncChrome(); }

// ---------------------------------------------------------------- the pointer: the brush ring sits on the brush tip, the dot on the pointer
const cur = $("cur"), dot = $("pt"), hintEl = $("hint");
const trail = []; let drawing = null, pid = null, lastMove = -9;
function toWorld(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)]; }
function trailAdd(x, y) {
  lastMove = clock();
  const last = trail[trail.length - 1];
  if (last && Math.hypot(x - last.x, y - last.y) < 18) return;
  trail.push({ x, y, s: 0 }); if (trail.length > 10) trail.shift();
}
const place = (el, x, y) => { el.style.transform = `translate(${x}px, ${y}px)`; };
function ringSize() { const d = S.thick * 2; cur.style.width = cur.style.height = d + "px"; cur.style.margin = `${-d / 2}px 0 0 ${-d / 2}px`; }
canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || BARE) return;
  e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  pid = e.pointerId; const [x, y] = toWorld(e);
  drawing = spawn(); drawing.move(x, y, e.pointerType === "pen" ? e.pressure : null); cur.classList.add("down"); syncChrome();
});
canvas.addEventListener("pointermove", (e) => {
  const r = stage.getBoundingClientRect();
  if (e.pointerType === "mouse") { cur.classList.add("on"); dot.classList.add("on"); }
  place(dot, e.clientX - r.left, e.clientY - r.top);
  if (!drawing) place(cur, e.clientX - r.left, e.clientY - r.top);
  const [x, y] = toWorld(e);
  if (drawing && e.pointerId === pid) drawing.move(x, y, e.pointerType === "pen" ? e.pressure : null);
  trailAdd(x, y);
});
const lift = (e) => { if (e.pointerId !== pid) return; pid = null; cur.classList.remove("down"); if (drawing) { drawing.finish(); drawing = null; } syncChrome(); };
canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
canvas.addEventListener("pointerleave", () => { cur.classList.remove("on"); dot.classList.remove("on"); });
function syncChrome() {
  const any = dragons.some((d) => d.state !== "dying") || !!drawing;
  hintEl.classList.toggle("gone", any); $("clear").disabled = !alive().length;
}

// ---------------------------------------------------------------- the board's box: ?thumb draws one finished dragon, ?demo keeps drawing
function demoPath(i) {
  const pts = [], w = Math.min(W * 0.36, 520), h = Math.min(H * 0.24, 230);
  for (let t = 0; t <= 1.0001; t += 0.004) {
    if (i % 3 === 0) pts.push([-w + 2 * w * t, Math.sin(t * Math.PI * 2.1 + 0.3) * h * 0.75 - h * 0.1]);
    else if (i % 3 === 1) { const a = t * Math.PI * 2; pts.push([-w + 2 * w * t - Math.sin(a) * w * 0.38, -Math.cos(a) * h * 0.7 + h * 0.15]); }
    else { const a = t * Math.PI * 2.6 + 1, r = h * 1.25 * (1 - 0.62 * t); pts.push([Math.cos(a) * r * 1.35, Math.sin(a) * r - h * 0.05]); }
  }
  return pts;
}
const demo = { i: 0, pts: null, at: 0, wait: 0.6, d: null };
function demoStep(dt) {
  if (demo.pts) {
    demo.at += dt * 650;
    let acc = 0, k = 1;
    for (; k < demo.pts.length; k++) { acc += Math.hypot(demo.pts[k][0] - demo.pts[k - 1][0], demo.pts[k][1] - demo.pts[k - 1][1]); if (acc > demo.at) break; }
    demo.d.move(...demo.pts[Math.min(k, demo.pts.length - 1)]);
    if (k >= demo.pts.length) { demo.d.finish(); demo.pts = null; demo.d = null; demo.wait = 3.4; demo.i++; }
    return;
  }
  demo.wait -= dt;
  if (demo.wait <= 0) { demo.pts = demoPath(demo.i); demo.at = 0; demo.d = spawn(); demo.d.move(...demo.pts[0]); }
}

// ---------------------------------------------------------------- particles: dust motes and falling ash on the light palettes, rising embers
// on the dark ones; the brush sheds a few as it moves, a head forms in a puff, a dark dragon breathes sparks now and then
const PARTS = (() => {
  const N = 1400, AMB = 160, Z = 15000;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N), al = new Float32Array(N);
  const vx = new Float32Array(N), vy = new Float32Array(N), life = new Float32Array(N), max = new Float32Array(N), base = new Float32Array(N), ph = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  const A = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", A(pos, 3)); geo.setAttribute("aCol", A(col, 3)); geo.setAttribute("aSize", A(sz, 1)); geo.setAttribute("aAlpha", A(al, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uDpr: { value: renderer.getPixelRatio() } },
    vertexShader: "attribute vec3 aCol; attribute float aSize; attribute float aAlpha; varying vec3 vC; varying float vA; uniform float uDpr; void main() { vC = aCol; vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = aSize * uDpr; }",
    fragmentShader: "varying vec3 vC; varying float vA; void main() { float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .15, r) * vA; if (a < .003) discard; gl_FragColor = vec4(vC, a);\n#include <colorspace_fragment>\n}" });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const look = { dark: false, a: new THREE.Color(), b: new THREE.Color() }, c = new THREE.Color();
  let next = AMB;
  const rnd = Math.random;
  function seedAmb(i) { pos[i * 3] = (rnd() - 0.5) * W; pos[i * 3 + 1] = (rnd() - 0.5) * H; pos[i * 3 + 2] = Z;
    vx[i] = (rnd() - 0.5) * 6; vy[i] = look.dark ? 6 + rnd() * 16 : (rnd() - 0.5) * 5; sz[i] = 1.2 + rnd() * rnd() * 4; base[i] = look.dark ? 0.25 + rnd() * 0.5 : 0.12 + rnd() * 0.25; ph[i] = rnd() * 9;
    c.copy(look.a).lerp(look.b, rnd()); col.set([c.r, c.g, c.b], i * 3); }
  function setLook(p) {
    look.dark = !!p.dark; mat.blending = p.dark ? THREE.AdditiveBlending : THREE.NormalBlending; mat.needsUpdate = true;
    look.a.set(p.dark ? p.crack || "#ff7a2a" : p.bone).multiplyScalar(p.dark ? 1 : 0.85); look.b.set(p.dark ? "#ffd38a" : p.shadow);
    for (let i = 0; i < AMB; i++) seedAmb(i);
  }
  function emit(x, y, n, o = {}) {
    for (let k = 0; k < n; k++) {
      const i = next; next = next + 1 >= N ? AMB : next + 1;
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (o.spread || 0), sp = (o.speed || 30) * (0.4 + rnd() * 0.8);
      pos[i * 3] = x + Math.cos(a) * r; pos[i * 3 + 1] = y + Math.sin(a) * r; pos[i * 3 + 2] = Z;
      vx[i] = Math.cos(a) * sp + (o.vx || 0); vy[i] = Math.sin(a) * sp + (o.vy || 0);
      life[i] = 0; max[i] = (o.life || 1) * (0.6 + rnd() * 0.8); sz[i] = (o.size || 3) * (0.5 + rnd() * 0.9); base[i] = o.alpha || 0.6; ph[i] = rnd() * 9;
      c.copy(o.col || look.a).lerp(look.b, rnd() * 0.6); col.set([c.r, c.g, c.b], i * 3);
    }
  }
  function step(now, dt) {
    const hw = W / 2 / cam.zoom + 20, hh = H / 2 / cam.zoom + 20, cx = cam.position.x, cy = cam.position.y;
    for (let i = 0; i < AMB; i++) {
      pos[i * 3] += (vx[i] + Math.sin(now * 0.3 + ph[i]) * 4) * dt; pos[i * 3 + 1] += vy[i] * dt;
      if (pos[i * 3] < cx - hw) pos[i * 3] += hw * 2; if (pos[i * 3] > cx + hw) pos[i * 3] -= hw * 2;
      if (pos[i * 3 + 1] < cy - hh) pos[i * 3 + 1] += hh * 2; if (pos[i * 3 + 1] > cy + hh) pos[i * 3 + 1] -= hh * 2;
      al[i] = base[i] * (0.55 + 0.45 * Math.sin(now * 1.3 + ph[i] * 1.7));
    }
    const drag = Math.exp(-dt * 1.6), g = look.dark ? 34 : -14;
    for (let i = AMB; i < N; i++) {
      if (life[i] >= max[i]) { al[i] = 0; continue; }
      life[i] += dt; vx[i] *= drag; vy[i] = vy[i] * drag + g * dt;
      pos[i * 3] += (vx[i] + Math.sin(now * 2 + ph[i]) * 6) * dt; pos[i * 3 + 1] += vy[i] * dt;
      const u = life[i] / max[i]; al[i] = base[i] * Math.pow(1 - clamp(u), 1.5) * smooth(life[i] / 0.08);
    }
    for (const k of ["position", "aCol", "aAlpha", "aSize"]) geo.attributes[k].needsUpdate = true;
    mat.uniforms.uDpr.value = renderer.getPixelRatio();
  }
  return { emit, step, setLook };
})();

// ---------------------------------------------------------------- the card (the lab's shared controls, soft look)
const ctl = {};
const set = (k, after) => (v) => { S[k] = v; save(); (after || apply)(); };
function buildPanel() {
  const panel = $("panel");
  panel.innerHTML = `<div class="ph"><div><h2>Customize</h2><p>Paint with a soft brush and the stroke turns out to be a dragon. Let go: a head forms at the end, then the tail draws itself.</p></div>
    <button type="button" class="pc" id="pClose" aria-label="Close the panel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  $("pClose").addEventListener("click", () => openPanel(false));
  let g = LabUI.group(panel, "Brush", { open: true, key: "drb.brush" });
  ctl.thick = LabUI.slider(g, { label: "Thickness", min: 12, max: 56, step: 1, unit: "px", value: S.thick, def: S0.thick, onInput: set("thick", ringSize), hint: "for the next dragon you draw" });
  ctl.scale = LabUI.slider(g, { label: "Scale size", min: 0.6, max: 1.6, step: 0.05, unit: "×", value: S.scale, def: S0.scale, onInput: set("scale", () => {}) });
  ctl.smooth = LabUI.slider(g, { label: "Smoothing", min: 0, max: 30, step: 1, unit: "px", value: S.smooth, def: S0.smooth, onInput: set("smooth", () => {}), hint: "the tip trails your hand on a soft spring, so a wobble comes out as a curve" });
  ctl.dyn = LabUI.slider(g, { label: "Stroke dynamics", min: 0, max: 1, step: 0.01, value: S.dyn, def: S0.dyn, onInput: set("dyn", () => {}), hint: "fast strokes come out leaner, slow ones fuller; a pen's pressure counts too" });
  g = LabUI.group(panel, "Colour", { open: true, key: "drb.colour" });
  ctl.palette = LabUI.swatches(g, { label: "Palette", options: PALETTES.map((p) => ({ v: p.id, name: p.name, css: `conic-gradient(${p.cols.join(", ")}, ${p.cols[0]})` })), value: S.palette, onChange: set("palette") });
  ctl.bands = LabUI.slider(g, { label: "Patch size", min: 40, max: 400, step: 5, unit: "px", value: S.bands, def: S0.bands, onInput: set("bands") });
  ctl.shimmer = LabUI.slider(g, { label: "Shimmer", min: 0, max: 1, step: 0.01, value: S.shimmer, def: S0.shimmer, onInput: set("shimmer"), hint: "the colours drift slowly and the scales catch a faint rainbow" });
  g = LabUI.group(panel, "Life", { key: "drb.life" });
  ctl.breathe = LabUI.check(g, { label: "Breathing", value: S.breathe, hint: "a slow wave lifts the scales from tail to head", onChange: set("breathe") });
  ctl.breath = LabUI.slider(g, { label: "Breath", min: 0.1, max: 1, step: 0.01, value: S.breath, def: S0.breath, onInput: set("breath") });
  ctl.react = LabUI.check(g, { label: "Scales follow the cursor", value: S.react, hint: "a gentle lift where you pass, then they settle", onChange: set("react") });
  ctl.pop = LabUI.check(g, { label: "Pop as they grow", value: S.pop, onChange: set("pop") });
  g = LabUI.group(panel, "Dragon", { key: "drb.dragon" });
  ctl.tail = LabUI.slider(g, { label: "Tail", min: 0, max: 1, step: 0.01, value: S.tail, def: S0.tail, onInput: set("tail", () => {}), hint: "how far the tail draws itself after you let go" });
  ctl.max = LabUI.slider(g, { label: "Dragons at once", min: 1, max: 6, step: 1, value: S.max, def: S0.max, onInput: set("max", () => {}), hint: "the oldest one falls apart into scales" });
  const b = document.createElement("div"); b.className = "btns";
  b.innerHTML = `<button type="button" id="bClear">Clear the canvas</button><button type="button" id="bReset">Reset</button>`; panel.appendChild(b);
  $("bClear").onclick = clearAll;
  $("bReset").onclick = () => { S = { ...S0 }; save(); for (const [k, c] of Object.entries(ctl)) if (k in S) c.set(S[k]); ringSize(); apply(); };
  const f = document.createElement("p"); f.className = "foot"; f.textContent = "Ctrl + Z takes back the last dragon. Arrow keys change the palette.";
  panel.appendChild(f);
}
function vis() { if (ctl.breath) LabUI.show(ctl.breath, S.breathe); }
function openPanel(on) { document.body.classList.toggle("tuning", on); $("tune").setAttribute("aria-expanded", String(on)); }
$("tune").addEventListener("click", () => openPanel(!document.body.classList.contains("tuning")));
$("clear").addEventListener("click", clearAll);

function apply() {
  const p = pal();
  PALC = p.cols.map((c) => new THREE.Color(c));
  G.uPalN.value = PALC.length; PALC.forEach((c, i) => G.uPal.value[i].copy(c));
  G.uBandLen.value = S.bands; G.uDrift.value = S.shimmer * 0.03; G.uBreath.value = S.breathe ? S.breath : 0;
  G.uReact.value = S.react ? 1 : 0; G.uPopOn.value = S.pop ? 1 : 0; G.uGlow.value = p.glow || 0;
  G.uCrack.value.set(p.crack || "#000000"); G.uCrackK.value = p.crackK || 0;
  hemi.groundColor.set(p.dark ? "#2a1a14" : "#c9b9a0"); key.intensity = p.dark ? 2.6 : 2.1;
  bgMat.uniforms.uA.value.set(p.bg1); bgMat.uniforms.uB.value.set(p.bg2); bgMat.uniforms.uDark.value = p.dark ? 1 : 0;
  bloom.strength = p.dark ? 0.75 : 0.18; bloom.threshold = p.dark ? 0.55 : 0.9; fill.color.set(p.dark ? "#ff8a5a" : "#b9cde0"); fill.intensity = p.dark ? 0.35 : 0.55;
  PARTS.setLook(p);
  const root = document.documentElement.style; root.setProperty("--bg1", p.bg1); root.setProperty("--bg2", p.bg2);
  document.body.classList.toggle("dark", !!p.dark); $("vars").classList.toggle("dark", !!p.dark);
  document.querySelector("meta[name=theme-color]").content = p.bg2;
  $("nm").textContent = p.name; if (ctl.palette) ctl.palette.set(S.palette);
  for (const d of dragons) d.repaint();
  vis();
}
const stepPal = (d) => { const i = PALETTES.findIndex((p) => p.id === S.palette); S.palette = PALETTES[(i + d + PALETTES.length) % PALETTES.length].id; save(); apply(); };
LabUI.variants($("vars"), { prev: $("prev"), next: $("next"), name: $("nm"), onStep: stepPal, items: () => PALETTES.map((p) => p.name), current: () => pal().name,
  onPick: (n) => { S.palette = PALETTES.find((p) => p.name === n).id; save(); apply(); } });
addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea, .panel")) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); const l = alive(); if (l.length) l[l.length - 1].die(); syncChrome(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") openPanel(false); else if (e.key === "ArrowRight") stepPal(1); else if (e.key === "ArrowLeft") stepPal(-1);
});
if (!BARE) buildPanel();
apply(); ringSize(); syncChrome();
if (THUMB) { S = { ...S, max: 1 }; const d = spawn({ instant: true }); for (const q of demoPath(0)) d.addRaw(...q); d.release(clock() - 30); }
else setTimeout(headGeo, 400);                       // sculpt the head while nobody is looking (a few hundred ms, once)
if (DEMO) S = { ...S, max: 3 };

// ---------------------------------------------------------------- loop
let last = clock();
renderer.setAnimationLoop(() => {
  const now = clock(), dt = Math.min(now - last, 0.05); last = now;
  G.uTime.value = now;
  const soft = pid != null ? 0.3 : 1, hot = now - lastMove < 0.12;
  for (let i = 0; i < 10; i++) { const t = trail[i];
    if (t) { if (i === trail.length - 1 && hot) t.s += (1 - t.s) * (1 - Math.exp(-dt * 5)); else t.s *= Math.exp(-dt * 1.3); G.uTrail.value[i].set(t.x, t.y, t.s * soft); }
    else G.uTrail.value[i].set(0, 0, 0); }
  if (DEMO) demoStep(dt);
  for (const d of dragons) d.update(now, dt);
  if (drawing && drawing.tip) place(cur, drawing.tip.x + W / 2, H / 2 - drawing.tip.y);
  for (let i = dragons.length - 1; i >= 0; i--) if (dragons[i].state === "dying" && now - dragons[i].tDie > 1.8) { dragons[i].dispose(); dragons.splice(i, 1); restack(); }
  PARTS.step(now, dt);
  composer.render();
});
window.__drb = { dragons, get S() { return S; }, spawn, clock, headGeo };
