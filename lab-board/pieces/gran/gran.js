// Grań, first playable: a board on the sides of ridges over a sea of clouds.
// Movement in the Quake/Source surf spirit, our own and small (no physics engine): on a ridge the board lives in the plane of
// the face (along the crest a, down the face b); gravity pulls it down the face and along the falling crest, the press turns
// its line (too little = it dives toward the drop, too much = it climbs and brakes, the gold middle = it speeds up), and
// turning keeps the speed (a carve trades height for speed, it never makes it). Off the end: a free flight; smooth arcs of
// the thumb add speed (air strafe), jerks take it. Gaps are cut in beats: at the design speed a flight lasts whole beats, and
// a light time-warp in the air snaps a close landing onto the beat you hear.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAudio, BEAT } from './audio.js?v=1';

const Q = new URLSearchParams(location.search);
const BOTB = Q.get('bot') === 'beat', THUMB = Q.has('thumb'), DEMO = Q.has('demo'), BOT = Q.has('bot') || DEMO || THUMB, FPS = Q.has('fps');
if (THUMB) document.body.classList.add('thumb');
const G = 9.81, VIS = 1.5;                  // gravity; the rider and board are drawn half as big again, to read at this distance
const SLOPE = 0.13;                         // the whole range falls away at ~7.4°: the endless line the ridges follow
const Y0 = x => -SLOPE * x, CLOUD = -24;    // the line, and the cloud sea under it
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let seed = THUMB ? 11 : (Date.now() % 100000) + 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * rnd();

// ---- colours: cool dawn at flow 1, warm at flow 5 ----------------------------------------------------------------------------
const C = c => new THREE.Color(c);
const COOL = { zen: C('#8ea0c8'), hor: C('#ecd5d6'), sun: C('#fff2dc'), fog: C('#e3cfd6'), cLit: C('#f6eeeb'), cShade: C('#bfb2cf'),
  hemiS: C('#e4e4f2'), hemiG: C('#8d85a6'), key: C('#fff0e3'), far: [C('#d8c4d2'), C('#c7b2c8'), C('#b29fbb')] };
const WARM = { zen: C('#e39e8c'), hor: C('#ffdcae'), sun: C('#fff4cc'), fog: C('#f5d2b6'), cLit: C('#fff3e2'), cShade: C('#e2ad9f'),
  hemiS: C('#ffe6cd'), hemiG: C('#b48389'), key: C('#ffe0b8'), far: [C('#f0c6b4'), C('#e0aea6'), C('#c99597')] };
const PAL = { zen: C(0), hor: C(0), sun: C(0), fog: C(0), cLit: C(0), cShade: C(0), hemiS: C(0), hemiG: C(0), key: C(0), far: [C(0), C(0), C(0)] };
function palette(k) { for (const key in PAL) { if (key === 'far') PAL.far.forEach((c, i) => c.copy(COOL.far[i]).lerp(WARM.far[i], k)); else PAL[key].copy(COOL[key]).lerp(WARM[key], k); } }
palette(0);

// ---- renderer, scene, camera ------------------------------------------------------------------------------------------------
const cv = document.getElementById('gl'), fxc = document.getElementById('fx'), fx = fxc.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
let dpr = Math.min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(dpr);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(PAL.fog, 80, 760);
const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 2400); let baseFov = 38;
const hemi = new THREE.HemisphereLight(PAL.hemiS, PAL.hemiG, 1.35); scene.add(hemi);
const key = new THREE.DirectionalLight(PAL.key, 1.55); key.position.set(-0.35, 0.8, 0.6); scene.add(key); scene.add(key.target);
const SUN = V3(0.78, 0.1, -0.62).normalize();

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  fxc.width = Math.round(w * Math.min(2, devicePixelRatio)); fxc.height = Math.round(h * Math.min(2, devicePixelRatio));
  camera.aspect = w / h; baseFov = camera.fov = w / h > 1.5 ? 36 : w / h > 1.1 ? 42 : 58; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---- the sky: a dome that follows the camera ----------------------------------------------------------------------------------
const skyU = { zen: { value: PAL.zen }, hor: { value: PAL.hor }, sunC: { value: PAL.sun }, sunD: { value: SUN } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
  fragmentShader: `uniform vec3 zen, hor, sunC, sunD; varying vec3 vD;
    void main(){ float h = vD.y; vec3 c = mix(hor, zen, smoothstep(-0.02, 0.5, h));
      float s = max(dot(normalize(vD), sunD), 0.); c += sunC * (pow(s, 900.) * 1.4 + pow(s, 40.) * 0.22 + pow(s, 5.) * 0.12);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }` }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

// ---- far ranges: three flat silhouettes at the horizon, sliding slower the farther they are --------------------------------
function rangeTex(seedR, rough) {
  const W = 2048, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  let s = seedR; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const waves = []; for (let k = 1; k <= 48; k++) waves.push([k, (r() * 2 - 1) / Math.pow(k, rough), r() * 6.283]);
  const ys = []; let mn = 1e9, mx = -1e9;
  for (let x = 0; x <= W; x += 4) { let y = 0; for (const [k, a, p] of waves) y += a * Math.sin(6.2832 * k * x / W + p); y = -Math.abs(y) * 0.6 + y * 0.4; ys.push(y); mn = Math.min(mn, y); mx = Math.max(mx, y); }
  const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#fff'); grad.addColorStop(0.55, '#ddd'); grad.addColorStop(1, '#3a3a3a');
  g.fillStyle = grad; g.beginPath(); g.moveTo(0, H);
  ys.forEach((y, i) => g.lineTo(i * 4, 14 + (1 - (y - mn) / (mx - mn)) * (H * 0.62)));
  g.lineTo(W, H); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}
const FAR = [{ D: 1500, Dv: 5200, h: 0.085, s: 101 }, { D: 1450, Dv: 3200, h: 0.07, s: 202 }, { D: 1400, Dv: 1900, h: 0.055, s: 303 }].map((L, i) => {
  const mat = new THREE.MeshBasicMaterial({ color: PAL.far[i], alphaMap: rangeTex(L.s, 1.15 - i * 0.12), transparent: true, depthWrite: false, fog: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.renderOrder = -9 + i; m.frustumCulled = false; scene.add(m); return { ...L, m, mat };
});

// ---- the sea of clouds: two tilted sheets that follow the line, painted with noise in world space ---------------------------
const cloudU = { lit: { value: PAL.cLit }, shade: { value: PAL.cShade }, fogC: { value: PAL.fog }, time: { value: 0 }, camP: { value: V3() } };
const NOISE = `float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }`;
function cloudMat(alpha, off) {
  return new THREE.ShaderMaterial({ uniforms: { ...cloudU, off: { value: off } }, transparent: alpha, depthWrite: !alpha, fog: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 lit, shade, fogC, camP; uniform float time, off; varying vec3 vW; ${NOISE}
      void main(){ vec2 p = vW.xz * 0.014 + vec2(time * 0.012 + off, off * 0.7);
        float n = fbm(p), m = fbm(p * 0.33 - vec2(0., time * 0.004));
        float k = smoothstep(0.25, 0.85, n * 0.65 + m * 0.55);
        vec3 c = mix(shade, lit, k);
        float d = distance(vW, camP); c = mix(c, fogC, smoothstep(90., 900., d));
        float a = ${alpha ? 'smoothstep(0.52, 0.75, n * 0.7 + m * 0.5) * (1. - smoothstep(500., 900., d))' : '1.'};
        gl_FragColor = vec4(c, a);
      #include <colorspace_fragment>
    }` });
}
const cloudN = V3(SLOPE, 1, 0).normalize(), cloudQ = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), cloudN);
const clouds = [cloudMat(false, 0), cloudMat(true, 3.3)].map((mat, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), mat); m.quaternion.copy(cloudQ); m.renderOrder = i ? 2 : -1; m.frustumCulled = false; scene.add(m); return m; });

// soft puffs where the ridges go into the clouds
const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const puffMat = new THREE.SpriteMaterial({ map: puffTex, color: PAL.cLit, transparent: true, depthWrite: false, fog: true, opacity: 0.85 });

// ---- distant peaks standing out of the clouds, recycled along the way ---------------------------------------------------------
const peakMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const peaks = [];
function makePeak() {
  const g = new THREE.ConeGeometry(1, 1, 5 + Math.floor(rnd() * 3), 3).toNonIndexed(); const p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.49) { p.setX(i, p.getX(i) * (1 + (rnd() - 0.5) * 0.35)); p.setZ(i, p.getZ(i) * (1 + (rnd() - 0.5) * 0.35)); p.setY(i, y + (rnd() - 0.5) * 0.08); } }
  for (let i = 0; i < p.count; i += 3) { const b = 0.82 + rnd() * 0.14, top = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 > 0.2; const c = top ? [0.95 * b, 0.9 * b, 0.9 * b] : [0.74 * b, 0.69 * b, 0.78 * b]; for (let j = 0; j < 3; j++) col.push(...c); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, peakMat); scene.add(m); return m;
}
function placePeak(m, x) { const s = rr(30, 75), h = rr(55, 150); m.scale.set(s, h, s * rr(0.7, 1.2)); m.rotation.y = rnd() * 6.28; m.position.set(x, Y0(x) + CLOUD - 12 + h * 0.5, -rr(160, 560)); }
for (let i = 0; i < 14; i++) { const m = makePeak(); placePeak(m, -200 + i * 75 + rr(-20, 20)); peaks.push(m); }

// ---- ridges ----------------------------------------------------------------------------------------------------------------
const ridgeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
ridgeMat.onBeforeCompile = sh => {   // a faint grain and long strata in world space: the wall streams past, so you feel the speed
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\n' + NOISE)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float gq = vn(vWp.xz * vec2(0.9, 2.2) + vWp.y * 0.7) * 0.6 + vn(vWp.xz * 0.11 + vWp.y * 0.05) * 0.4;
      float strata = smoothstep(0.82, 1., sin(vWp.y * 1.7 + vWp.z * 0.9 + vn(vWp.xz * 0.05) * 6.) * 0.5 + 0.5);
      diffuseColor.rgb *= 0.95 + gq * 0.09 - strata * 0.035;`);
};
const ridges = []; let ridgeN = 0;
const rockG = new THREE.IcosahedronGeometry(1, 0), rockMat = new THREE.MeshLambertMaterial({ color: '#d4c8d2', flatShading: true });
const EXT = 16, BM = 0.42;    // a ridge's nose and tail run on past its rideable length; landing aims at 42% down the face
function frameOf(alpha, theta) {
  const d = V3(Math.cos(alpha), -Math.sin(alpha), 0);
  const f0 = V3(0, -Math.sin(theta), Math.cos(theta)); const f = f0.sub(d.clone().multiplyScalar(f0.dot(d))).normalize();
  const N = f.clone().cross(d).normalize();   // up and toward the camera
  return { d, f, N, ga: -G * d.y, gb: -G * f.y };
}
function difficulty(dist) { return clamp(dist / 3500, 0, 1); }
function newRidge(prev, opt = {}) {
  const dist = prev ? prev.C0.x : 0, k = difficulty(dist);
  const theta = (opt.theta ?? rr(lerp(33, 38, k), lerp(39, 46, k))) * Math.PI / 180;
  const Ls = opt.Ls ?? rr(lerp(12, 9.5, k), lerp(14, 11, k));
  const nr = opt.nr ?? Math.round(rr(lerp(9, 6, k), lerp(14, 10, k)));
  const vd = designSpeed();
  const La = vd * nr * BEAT;
  let C0, nb = 0;
  if (!prev) C0 = V3(0, 0, 0);
  else {
    nb = opt.nb ?? (ridgeN < 3 ? 1 : rnd() < lerp(0.55, 0.15, k) ? 1 : rnd() < lerp(0.85, 0.55, k) ? 2 : 3);
    const t = nb * BEAT, E = prev.C0.clone().addScaledVector(prev.d, prev.La), T = E.addScaledVector(prev.f, BM * prev.Ls);
    const P = T.clone().addScaledVector(prev.d, vd * t); P.y -= 0.5 * G * t * t;
    // the new ridge's fall along its crest aims its end back at the line
    const xEnd = P.x + La, yEndT = Y0(xEnd) + rr(-3, 3);
    const alpha = clamp(Math.atan2(P.y - yEndT, La), 3 * Math.PI / 180, 15 * Math.PI / 180);
    const fr = frameOf(alpha, theta);
    C0 = P.addScaledVector(fr.d, -2.2).addScaledVector(fr.f, -BM * Ls);
    return build({ C0, alpha, theta, Ls, La, nb, nr, vd, ...fr });
  }
  const alpha = 6 * Math.PI / 180;
  return build({ C0, alpha, theta, Ls, La, nb, nr, vd, ...frameOf(alpha, theta) });
}
function build(R) {
  R.i = ridgeN++;
  const pos = [], col = [];
  const crest = [1, 0.97, 0.95], face = [0.93, 0.87, 0.87], faceLo = [0.82, 0.75, 0.8], rock = [0.62, 0.56, 0.68], rockLo = [0.5, 0.46, 0.6], back = [0.6, 0.56, 0.68];
  const secs = [];
  const step = 4.5, n = Math.ceil((R.La + 2 * EXT) / step);
  for (let i = 0; i <= n; i++) {
    let a = -EXT + (R.La + 2 * EXT) * i / n;
    if (Math.abs(a) < step * 0.5) a = 0; if (Math.abs(a - R.La) < step * 0.5) a = R.La;
    const u = a < 0 ? -a : a > R.La ? a - R.La : 0, drop = 0.26 * u * u + (u > 0 ? u * 0.6 : 0), shrink = 1 - 0.45 * clamp(u / EXT, 0, 1);
    const Cc = R.C0.clone().addScaledVector(R.d, a); Cc.y -= drop;
    const j = () => (rnd() - 0.5);
    const pBack = Cc.clone().add(V3(j() * 2, -34 + j() * 6, -26 + j() * 4));
    const pMid = Cc.clone().addScaledVector(R.f, R.Ls * 0.18 * shrink), pMid2 = Cc.clone().addScaledVector(R.f, R.Ls * 0.6 * shrink);
    const pLow = Cc.clone().addScaledVector(R.f, R.Ls * shrink);
    const pCl = pLow.clone().add(V3(j() * 2.5, -3.5 - rnd() * 3, 1.2 + j() * 2.4));
    const pCl2 = pLow.clone().add(V3(j() * 3, -12 - rnd() * 6, 4 + j() * 4));
    const pBase = pLow.clone().add(V3(j() * 3, -42, 10 + j() * 6));
    secs.push([pBack, Cc, pMid, pMid2, pLow, pCl, pCl2, pBase]);
  }
  const cols = [back, crest, face, faceLo, rock, rock, rockLo];
  for (let i = 0; i < secs.length - 1; i++) for (let s = 0; s < 7; s++) {
    const a0 = secs[i][s], a1 = secs[i][s + 1], b0 = secs[i + 1][s], b1 = secs[i + 1][s + 1];
    const base = cols[s], v = 1 + (rnd() - 0.5) * (s >= 4 ? 0.12 : s === 0 ? 0.08 : 0.025);
    const c2 = s === 1 ? face : s === 2 ? faceLo : s === 3 ? rock : s === 5 ? rockLo : base;   // (each band fades into the next, down the wall)
    pos.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b0.x, b0.y, b0.z, b0.x, b0.y, b0.z, a1.x, a1.y, a1.z, b1.x, b1.y, b1.z);
    for (let t = 0; t < 6; t++) { const c = (t === 1 || t === 4 || t === 5) ? c2 : base; col.push(c[0] * v, c[1] * v, c[2] * v); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  R.mesh = new THREE.Mesh(g, ridgeMat); scene.add(R.mesh);
  // puffs along the foot
  R.puffs = [];
  for (let i = 0, m = 3 + Math.floor(rnd() * 3); i < m; i++) {
    const a = rr(-EXT * 0.5, R.La + EXT * 0.5), x = R.C0.x + a * R.d.x, s = rr(26, 50);
    const sp = new THREE.Sprite(puffMat); sp.scale.set(s * 1.6, s * 0.7, 1);
    sp.position.set(x, Y0(x) + CLOUD + rr(1, 5), R.C0.z + R.Ls * Math.cos(R.theta) + rr(4, 22)); scene.add(sp); R.puffs.push(sp);
  }
  // a few stones lying on the wall, near its foot and along the crest: something to pass
  const nS = 5 + Math.floor(R.La / 18); R.rocks = new THREE.InstancedMesh(rockG, rockMat, nS); const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), ss = V3();
  for (let i = 0; i < nS; i++) {
    const low = rnd() < 0.65, a = rr(4, R.La - 4), b = low ? rr(R.Ls * 0.78, R.Ls * 0.98) : rr(0.1, 0.9), sc = low ? rr(0.35, 1.1) : rr(0.25, 0.6);
    const pp = facePoint(R, a, b).addScaledVector(R.N, sc * 0.25);
    qq.setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)); ss.set(sc * rr(1, 1.6), sc * rr(0.5, 0.8), sc * rr(0.9, 1.3)); mm.compose(pp, qq, ss); R.rocks.setMatrixAt(i, mm);
  }
  scene.add(R.rocks);
  R.xEnd = R.C0.x + R.La * R.d.x;
  placeFlagOn(R);
  return R;
}
function dropRidge(R) { scene.remove(R.mesh); R.mesh.geometry.dispose(); scene.remove(R.rocks); R.rocks.dispose(); for (const p of R.puffs) scene.remove(p); }
const onFace = (R, P) => { const rel = P.clone().sub(R.C0); return { a: rel.dot(R.d), b: rel.dot(R.f), n: rel.dot(R.N) }; };
const facePoint = (R, a, b) => R.C0.clone().addScaledVector(R.d, a).addScaledVector(R.f, b);

// ---- the record: a flag on the crest where your best run ended ----------------------------------------------------------------
let best = +(localStorage.getItem('gran.best.v1') || 0);
const flag = new THREE.Group(); scene.add(flag); flag.visible = false;
{
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6), new THREE.MeshLambertMaterial({ color: '#3a3b47' })); pole.position.y = 2.1; flag.add(pole);
  const cl = new THREE.PlaneGeometry(1.5, 0.95, 8, 1); cl.translate(0.75, 0, 0);
  const cloth = new THREE.Mesh(cl, new THREE.MeshLambertMaterial({ color: '#e8743b', side: THREE.DoubleSide })); cloth.position.y = 3.65; flag.add(cloth); flag.userData.cloth = cloth;
  flag.userData.base = cl.attributes.position.array.slice();
}
function placeFlagOn(R) {
  if (!best || flag.userData.placed) return;
  const x = best;   // distance counts from x = 0
  if (x < R.C0.x - 1 || x > R.xEnd + 30) return;
  const a = clamp((x - R.C0.x) / R.d.x, 1, R.La - 1); flag.position.copy(facePoint(R, a, 0.2)); flag.visible = true; flag.userData.placed = true;
}

// ---- the board and the rider ----------------------------------------------------------------------------------------------------
const rig = new THREE.Group(); scene.add(rig);
const body = new THREE.Group(); rig.add(body);
const boardG = new THREE.Group(); rig.add(boardG);
rig.scale.setScalar(VIS);
const M = c => new THREE.MeshLambertMaterial({ color: c });
const mJacket = M('#30364a'), mPants = M('#4a5068'), mSkin = M('#e9c2a6'), mHat = M('#e8743b'), mShoe = M('#f3eee6');
const capG = new THREE.CapsuleGeometry(1, 1, 4, 10);   // unit capsule, scaled per limb
function limb(mat, r) { const m = new THREE.Mesh(capG, mat); m.userData.r = r; body.add(m); return m; }
const UP = V3(0, 1, 0), _v = V3(), _q = new THREE.Quaternion();
function setLimb(m, a, b) { const r = m.userData.r; _v.subVectors(b, a); const L = _v.length(); m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, _v.normalize()); m.scale.set(r, Math.max(0.01, L) / 3, r); }
// (CapsuleGeometry(1,1) is 3 tall, so y is scaled by L/3: joint to joint, the round ends a little stretched; fine at this size)
const R_ = {
  thighL: limb(mPants, 0.075), thighR: limb(mPants, 0.075), shinL: limb(mPants, 0.065), shinR: limb(mPants, 0.065),
  torso: limb(mJacket, 0.15), armL: limb(mJacket, 0.055), armR: limb(mJacket, 0.055), foreL: limb(mJacket, 0.05), foreR: limb(mJacket, 0.05),
};
const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), mSkin); body.add(head);
const hat = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mHat); body.add(hat);
const pom = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mHat); body.add(pom);
const shoes = [0, 1].map(() => { const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.27), mShoe); body.add(s); return s; });
const DECK_Y = 0.115;
function pose(crouch, armsUp, t, wobble) {
  // feet across the board, the rider facing down the face (+z, toward the camera)
  const fx = 0.21, hipY = lerp(0.9, 0.62, crouch), lean = lerp(0.02, 0.12, crouch);
  const fL = V3(-fx, DECK_Y + 0.03, 0), fR = V3(fx, DECK_Y + 0.03, 0);
  const hip = V3(Math.sin(t * 9) * 0.02 * wobble, hipY, -0.02), hL = hip.clone().add(V3(-0.1, 0, 0)), hR = hip.clone().add(V3(0.1, 0, 0));
  const knee = (h, f) => { const m = h.clone().add(f).multiplyScalar(0.5); const L = 0.46, half = h.distanceTo(f) / 2; m.z += Math.sqrt(Math.max(0, L * L - half * half)) * 0.9; return m; };
  const kL = knee(hL, fL), kR = knee(hR, fR);
  setLimb(R_.thighL, hL, kL); setLimb(R_.shinL, kL, fL); setLimb(R_.thighR, hR, kR); setLimb(R_.shinR, kR, fR);
  shoes[0].position.copy(fL).add(V3(0, -0.01, 0.02)); shoes[1].position.copy(fR).add(V3(0, -0.01, 0.02));
  const chest = hip.clone().add(V3(0, 0.5 - crouch * 0.06, lean));
  setLimb(R_.torso, hip.clone().add(V3(0, 0.12, 0)), chest);
  head.position.copy(chest).add(V3(0, 0.25, lean * 0.4)); hat.position.copy(head.position).add(V3(0, 0.02, 0)); pom.position.copy(head.position).add(V3(0, 0.14, 0));
  const sL = chest.clone().add(V3(-0.19, 0.04, 0)), sR = chest.clone().add(V3(0.19, 0.04, 0));
  const up = lerp(-0.18, 0.12, armsUp), sw = Math.sin(t * 2.1) * 0.04;
  const eL = sL.clone().add(V3(-0.24, up * 0.5 - 0.06, 0.05 + sw)), eR = sR.clone().add(V3(0.24, up * 0.5 - 0.06, 0.05 - sw));
  const wL = eL.clone().add(V3(-0.24, up, 0.08)), wR = eR.clone().add(V3(0.24, up, 0.08));
  setLimb(R_.armL, sL, eL); setLimb(R_.foreL, eL, wL); setLimb(R_.armR, sR, eR); setLimb(R_.foreR, eR, wR);
}
pose(0.3, 0, 0, 0);
let boardReady = false;
function stubBoard() {
  const g = new THREE.Group(); const d = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.02, 0.21), M('#2a2a2e')); d.position.y = 0.1; g.add(d);
  for (const x of [-0.27, 0.27]) for (const z of [-0.08, 0.08]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.032, 10), mShoe); w.rotation.x = Math.PI / 2; w.position.set(x, 0.027, z); g.add(w); }
  return g;
}
const loadNote = document.getElementById('note');
function loadBoard() {
  return new Promise(res => {
    const done = g => { boardG.clear(); boardG.add(g); boardReady = true; res(); };
    const timer = setTimeout(() => { loadNote.textContent = 'The board is taking long: riding a simple one.'; done(stubBoard()); }, 15000);
    new GLTFLoader().load('../../shared/skate-assets/skateboard.glb', gl => {
      clearTimeout(timer); if (boardReady) return;
      gl.scene.updateMatrixWorld(true);
      const COL = { wood: '#c98f5c', grip: '#2b2b30', urethane: '#f4efe6', alu: '#cfd2d8', steel: '#a3a8b2', bushing: '#e8743b', pivot: '#e8743b', riser: '#2b2b30' };
      const by = {};
      gl.scene.traverse(o => {
        if (!o.isMesh || /conical|bearing|spacer|washer|bolt|_nut|axle_nut/i.test(o.name)) return;
        const name = (o.material?.name || 'steel').toLowerCase(); const g = new THREE.BufferGeometry();
        const src = o.geometry; g.setAttribute('position', src.attributes.position.clone()); if (src.attributes.normal) g.setAttribute('normal', src.attributes.normal.clone()); if (src.index) g.setIndex(src.index.clone());
        g.applyMatrix4(o.matrixWorld); (by[name] ||= []).push(g.index ? g.toNonIndexed() : g);
      });
      const grp = new THREE.Group();
      for (const [name, list] of Object.entries(by)) { const g = mergeGeometries(list, false); if (!g) continue; const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: COL[name] || '#a3a8b2' })); grp.add(m); }
      grp.position.y = 0.066; done(grp);
    }, ev => { if (ev.total) goT.textContent = `Loading the board ${Math.round(ev.loaded / ev.total * 100)}%`; },
    () => { clearTimeout(timer); loadNote.textContent = 'No board model here: riding a simple one.'; done(stubBoard()); });
  });
}

// a soft shadow under the board, on whatever face is below
const shTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(40,30,60,.5)'); r.addColorStop(1, 'rgba(40,30,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
scene.add(shadow);

// wheel marks on the face: a ribbon that fades with age
const TR = 180, trPos = new Float32Array(TR * 2 * 3), trCol = new Float32Array(TR * 2 * 4), trIdx = [];
for (let i = 0; i < TR - 1; i++) { const a = i * 2; trIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
const trG = new THREE.BufferGeometry(); trG.setAttribute('position', new THREE.BufferAttribute(trPos, 3)); trG.setAttribute('color', new THREE.BufferAttribute(trCol, 4)); trG.setIndex(trIdx);
const trail = new THREE.Mesh(trG, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, fog: true }));
trail.frustumCulled = false; scene.add(trail);
const trPts = [];   // {p, s(side), t, gap}
function trailPush(p, side, gap) { trPts.push({ p: p.clone(), s: side.clone(), t: simT, gap }); if (trPts.length > TR) trPts.shift(); }
function trailDraw() {
  const n = trPts.length;
  for (let i = 0; i < TR; i++) {
    const q = trPts[Math.min(i, n - 1)]; if (!q) break;
    const k = i < n ? clamp(1 - (simT - q.t) / 3.2, 0, 1) * (q.gap ? 0 : 1) : 0;
    trPos.set([q.p.x - q.s.x, q.p.y - q.s.y, q.p.z - q.s.z, q.p.x + q.s.x, q.p.y + q.s.y, q.p.z + q.s.z], i * 6);
    trCol.set([0.55, 0.45, 0.55, 0.22 * k, 0.55, 0.45, 0.55, 0.22 * k], i * 8);
  }
  trG.attributes.position.needsUpdate = true; trG.attributes.color.needsUpdate = true;
}

// landing dust and the perfect ring
const DN = 48, dPos = new Float32Array(DN * 3), dVel = [], dLife = new Float32Array(DN);
const dustG = new THREE.BufferGeometry(); dustG.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
const dust = new THREE.Points(dustG, new THREE.PointsMaterial({ map: puffTex, color: '#fff7f0', size: 0.9, transparent: true, depthWrite: false, opacity: 0.8 }));
dust.frustumCulled = false; scene.add(dust); for (let i = 0; i < DN; i++) { dVel.push(V3()); dPos[i * 3 + 1] = -1e5; }
function dustBurst(p, N, n) { for (let i = 0; i < n; i++) { const j = Math.floor(rnd() * DN); dPos.set([p.x, p.y, p.z], j * 3); dVel[j].set(rr(-3, 3), 0, rr(-3, 3)).addScaledVector(N, rr(1, 3.5)); dLife[j] = rr(0.5, 1.1); } }
const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: '#fff8ea', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
ring.visible = false; scene.add(ring); let ringT = 9;

// ---- the run ---------------------------------------------------------------------------------------------------------------
const audio = createAudio();
const S = { mode: 'menu', R: null, a: 0, b: 0, va: 0, vb: 0, P: V3(), Vw: V3(), p: 0.5, pz: 0.5, wz: 0.16, level: 1, pts: 0, grace: 0, fallT: 0, slow: 1, warp: 1, tb: null,
  wobble: 0, pending: null, lastLand: -9, armsUp: 0, crouch: 0.3, upN: V3(0, 1, 0), fwd: V3(1, 0, 0), landed: 0, flagged: false, runs: 0 };
let simT = 0, airT0 = 0;
const vmax = () => 18.5 + 2.4 * (S.level - 1);
function designSpeed() { return 0.8 * (18.5 + 2.4 * ((S?.level || 1) - 1)) + Math.min(2, ((S?.P?.x) || 0) / 2000); }
function zoneHalf() { return lerp(0.16, 0.11, difficulty(S.P.x)); }

function startRun() {
  for (const R of ridges) dropRidge(R); ridges.length = 0; ridgeN = 0; flag.visible = false; flag.userData.placed = false;
  trPts.length = 0; S.P.set(0, 0, 0);
  ridges.push(newRidge(null, { nr: 14, theta: 36, Ls: 13 }));
  while (ridges.length < 4) ridges.push(newRidge(ridges[ridges.length - 1]));
  const R = ridges[0]; S.R = R; S.a = 6; S.b = BM * R.Ls; S.va = 14; S.vb = 0; S.p = 0.5; S.grace = 1.4; S.mode = 'ride'; S.wobble = 0; S.pending = null; S.tb = null; S.warp = 1; S.slow = 1;
  S.P.copy(facePoint(R, S.a, S.b)); S.Vw.copy(R.d).multiplyScalar(S.va); S.fwd.copy(R.d); S.upN.copy(R.N); S.flagged = false; S.runs++;
  camInit = true; inp.tilt.pitch0 = null;
}

// ---- input: hold-to-press, arcs in the air, taps for landings; or tilt ----------------------------------------------------------
const inp = { down: false, downT: -9, mode: localStorage.getItem('gran.mode') || 'thumb', vx: 0, vy: 0, lx: 0, ly: 0, lt: 0, sp: 0, jerk: 0, arcQ: 0, jerkP: 0, evT: 0,
  pts: [], hist: [], tilt: { ok: false, pitch0: null, pitch: 0, roll: 0, lt: 0 } };
const stage = document.getElementById('stage');
function feedMove(x, y, ts) {   // x, y in screen heights; ts in ms
  const dt = (ts - inp.lt) / 1000;
  if (inp.lt && dt > 0.002 && dt < 0.2) {
    const k = 1 - Math.exp(-dt / 0.06);   // (smoothed, so uneven touch sampling does not read as a jerk)
    inp.vx = lerp(inp.vx, (x - inp.lx) / dt, k); inp.vy = lerp(inp.vy, (y - inp.ly) / dt, k);
  } else if (dt >= 0.2) { inp.vx = inp.vy = 0; }
  inp.lx = x; inp.ly = y; inp.lt = ts; inp.evT = performance.now();
}
function press(on) {
  if (on === inp.down) return; inp.down = on;
  if (on) { inp.downT = audio.time(); inp.lt = 0; inp.vx = inp.vy = 0; inp.jerk = 0; inp.hist.length = 0; if (S.pending && !S.pending.done) resolve(true); }
}
stage.addEventListener('pointerdown', e => {
  if (document.body.classList.contains('menu')) return; try { stage.setPointerCapture(e.pointerId); } catch {} press(true);
  const H = innerHeight; feedMove(e.clientX / H, e.clientY / H, e.timeStamp); inp.pts.push({ x: e.clientX, y: e.clientY, t: performance.now(), q: 0 });
});
stage.addEventListener('pointermove', e => {
  if (!inp.down) return; const H = innerHeight;
  const co = e.getCoalescedEvents?.(); for (const c of (co && co.length ? co : [e])) feedMove(c.clientX / H, c.clientY / H, c.timeStamp);
  inp.pts.push({ x: e.clientX, y: e.clientY, t: performance.now(), q: inp.arcQ - inp.jerkP }); if (inp.pts.length > 90) inp.pts.shift();
});
const up = () => press(false);
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); if (document.body.classList.contains('menu')) begin(); else press(true); } });
addEventListener('keyup', e => { if (e.code === 'Space') press(false); });
// tilt: the phone tipped toward you presses; rocking it smoothly in the air carves arcs
function onOrient(e) {
  if (e.beta == null) return; const T = inp.tilt; T.ok = true;
  const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, ang = ((screen.orientation?.angle ?? window.orientation) || 0) * Math.PI / 180;
  const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(g);     // "up" in the phone's frame
  const sx = ux * Math.cos(ang) - uy * Math.sin(ang), sy = ux * Math.sin(ang) + uy * Math.cos(ang);  // and on the screen
  T.pitch = Math.atan2(sy, uz) * 180 / Math.PI; T.roll = Math.atan2(sx, Math.hypot(sy, uz)) * 180 / Math.PI;
  if (T.pitch0 == null) T.pitch0 = T.pitch;
  if (inp.mode === 'tilt') feedMove(T.roll / 40, 0, performance.now());
}
let tiltOn = false;
async function enableTilt() {
  if (tiltOn) return true;
  try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') throw 0; } addEventListener('deviceorientation', onOrient); tiltOn = true; return true; }
  catch { return false; }
}

// ---- the HUD -----------------------------------------------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const hud = { dist: $('dist'), spd: $('spd'), lvl: $('lvl'), best: $('best'), flow: $('flow'), pips: [...$('flow').querySelectorAll('i')], zone: $('zone'), dot: $('pdot'), press: $('press'), plab: $('plab'), grade: $('grade'), hint: $('hint') };
const fmt = n => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');
function showGrade(txt, sub, cls) { const g = hud.grade; g.className = 'grade'; void g.offsetWidth; g.className = 'grade show ' + (cls || ''); g.innerHTML = txt + (sub ? `<small>${sub}</small>` : ''); }
function flashOnce() { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
let hintStage = 0;
function hint(t) { if (THUMB) return; hud.hint.textContent = t; hud.hint.classList.toggle('off', !t); }

// ---- landing ----------------------------------------------------------------------------------------------------------------
function land(Rn, a, b) {
  const V = S.Vw, va = V.dot(Rn.d), vb = V.dot(Rn.f);
  S.R = Rn; S.a = a; S.b = Math.max(0.5, b); S.va = Math.max(4, va); S.vb = vb; S.mode = 'ride'; S.tb = null; S.warp = 1;
  const heldTilt = inp.mode === 'tilt' && Math.abs(S.p - S.pz) < S.wz; if (inp.mode !== 'tilt') S.p = S.pz; S.landed++;
  const t = audio.time(), off = t - Math.round(t / BEAT) * BEAT, onBeat = Math.abs(off) < 0.085, edge = S.b > Rn.Ls - 1.1;
  const early = (inp.down && t - inp.downT < 0.16) || (AUTO && botTap);
  S.pending = { t, onBeat, edge, held: inp.down || heldTilt, done: false, until: performance.now() + 130 };
  dustBurst(S.P, Rn.N, 16);
  if (early) resolve(true);
  ensureAhead();
}
function resolve(tapped) {
  const P = S.pending; if (!P || P.done) return; P.done = true;
  let g = P.edge ? 'sketchy' : tapped && P.onBeat ? 'perfect' : (tapped || P.held) ? 'clean' : 'sketchy';
  audio.land(g); stats.landings[g]++;
  if (g === 'perfect') { S.pts += 2; S.slow = 0.42; flashOnce(); ring.visible = true; ringT = 0; ring.position.copy(S.P).addScaledVector(S.R.N, 0.05); ring.quaternion.setFromUnitVectors(V3(0, 0, 1), S.R.N); dustBurst(S.P, S.R.N, 20); showGrade('Perfect', 'on the beat', 'perfect'); }
  else if (g === 'clean') { S.pts += 1; showGrade('Clean', P.onBeat ? 'tap as you land for perfect' : 'a little off the beat'); }
  else { S.level = Math.max(1, S.level - 1); S.pts = 0; S.va *= 0.74; S.vb *= 0.5; S.wobble = 0.8; audio.setLevel(S.level); showGrade('Sketchy', P.edge ? 'too low on the wall' : 'press as you land'); }
  if (S.pts >= 3 && S.level < 5) { S.level++; S.pts = 0; audio.setLevel(S.level); audio.levelUp(); setTimeout(() => showGrade('Flow ' + S.level, ['', '', 'the beat', 'the bass', 'the melody', 'the choir'][S.level]), 380); }
  if (S.level === 5) S.pts = Math.min(S.pts, 2.99);
  if (hintStage < 3 && g !== 'sketchy') { hintStage = 3; hint(''); }
}
function fall() {
  if (S.mode === 'fall') return; S.mode = 'fall'; S.fallT = 0; audio.fall();
  S.level = Math.max(1, S.level - 1); S.pts = 0; audio.setLevel(S.level);
  const d = S.P.x; if (d > best + 1 && !AUTO) { best = Math.round(d); localStorage.setItem('gran.best.v1', best); }
}
function ensureAhead() {
  while (ridges.length && ridges[0] !== S.R && ridges[0].xEnd + EXT < camera.position.x - 120) dropRidge(ridges.shift());
  const i = ridges.indexOf(S.R); while (ridges.length - i < 4) ridges.push(newRidge(ridges[ridges.length - 1]));
}

// ---- the flight: where will this land, and how fast must time run to land it on the beat -------------------------------------
function predict(P0, V0, Rn) {
  const P = P0.clone(), V = V0.clone(), h = 1 / 60;
  for (let t = 0; t < 4; t += h) {
    V.y -= G * h; P.addScaledVector(V, h);
    const o = onFace(Rn, P);
    if (o.n <= 0) return o.a >= 0 && o.b <= Rn.Ls ? t + h : -1;
    if (P.y < Y0(P.x) + CLOUD) return -1;
  }
  return -1;
}
function rhythm(dt) {
  const Rn = ridges[ridges.indexOf(S.R) + 1]; if (!Rn) return;
  const tr = predict(S.P, S.Vw, Rn), now = audio.time();
  if (tr < 0) { S.tb = null; S.warp = lerp(S.warp, 1, 1 - Math.exp(-dt * 6)); return; }
  const tl = now + tr;
  if (S.tb == null || Math.abs(S.tb - tl) > BEAT * 0.55 || S.tb - now < 0.04) {
    let tb = Math.round(tl / BEAT) * BEAT; if (tb - now < 0.12) tb += BEAT; S.tb = tb;
  }
  const want = clamp(tr / Math.max(0.03, S.tb - now), 0.68, 1.4);
  S.warp = lerp(S.warp, want, 1 - Math.exp(-dt * 10));
  return tr;
}

// ---- one step of the ride -----------------------------------------------------------------------------------------------------
function rideStep(h) {
  const R = S.R; S.wz = zoneHalf();
  const v0 = Math.hypot(S.va, S.vb);
  S.pz = 0.46 + 0.12 * clamp(v0 / vmax(), 0, 1.2) + 0.06 * Math.sin(simT * 0.7) * difficulty(S.P.x);
  const p = S.grace > 0 ? S.pz : S.p, e = p - S.pz;
  // the carve holds the line: the press sets the line's angle on the wall (more press = up the wall, less = down it),
  // and gravity only speeds you up or slows you down along that line (down the wall gains, up the wall costs)
  let v = Math.hypot(S.va, S.vb), ph = Math.atan2(S.vb, S.va);
  const phT = clamp(-e * 1.05, -0.42, 0.95);
  ph += clamp((phT - ph) * 5, -2.5, 2.5) * h;
  ph = clamp(ph, -0.8, 1.2);
  let acc = R.ga * Math.cos(ph) + R.gb * Math.sin(ph) - 0.1 - 0.0016 * v * v;
  if (Math.abs(e) < S.wz) acc += 2.4 * (1 - 0.6 * Math.abs(e) / S.wz);   // the gold middle: you pump speed out of the wall
  if (e > S.wz) acc -= 15 * (e - S.wz);                                    // too hard: the wheels dig in, you brake
  if (v > vmax()) acc -= (v - vmax()) * 1.6;
  v = Math.max(4, v + acc * h);
  S.va = Math.max(3, v * Math.cos(ph)); S.vb = v * Math.sin(ph);
  S.a += S.va * h; S.b += S.vb * h;
  if (S.b < 0.5) { S.b = 0.5; if (S.vb < 0) S.vb = 0; }
  S.P.copy(facePoint(R, S.a, S.b)); S.Vw.copy(R.d).multiplyScalar(S.va).addScaledVector(R.f, S.vb);
  if (S.b > R.Ls) { S.mode = 'air'; fall(); return; }                 // slid off the bottom of the wall
  if (S.a > R.La) { S.mode = 'air'; S.pending = null; airT0 = simT; return; }        // off the end: fly
}
function airStep(h, arcA) {
  const V = S.Vw; V.y -= G * h;
  if (arcA) { const hx = Math.hypot(V.x, V.z) || 1; const cap = vmax() + 3, sp = Math.hypot(V.x, V.z);
    if (arcA < 0 || sp < cap) { V.x += arcA * h * V.x / hx; V.z += arcA * h * V.z / hx; } }
  S.P.addScaledVector(V, h);
  if (S.mode === 'fall') return;
  const Rn = ridges[ridges.indexOf(S.R) + 1]; if (!Rn) return;
  const o = onFace(Rn, S.P);
  if (o.n <= 0.02) {
    if (o.a < 0) { V.x *= -0.25; fall(); return; }                     // into the front of the next ridge
    if (o.b > Rn.Ls) { fall(); return; }                               // under its wall
    S.P.copy(facePoint(Rn, o.a, Math.max(0.5, o.b)));
    land(Rn, o.a, o.b);
  } else if (S.P.y < Y0(S.P.x) + CLOUD + 6) fall();
}

// ---- the camera --------------------------------------------------------------------------------------------------------------
const camT = V3(), camV = V3(); let camInit = true;
const CAMO = { bx: -18, up: 2, out: 14, ax: 10, ay: 0.5, az: -4, look: 0.2 };   // camera offset from the rider, and where it looks
function cameraFollow(dt) {
  const look = clamp(S.Vw.x * CAMO.look, 0, 9);
  const tgt = V3(S.P.x + look, S.P.y, S.P.z);
  if (S.mode === 'fall') { tgt.copy(camT); tgt.y = Math.max(S.P.y, camT.y - 2.5 * dt * 60); }
  if (camInit) { camT.copy(tgt); camInit = false; }
  const kx = 1 - Math.exp(-dt / 0.16), ky = 1 - Math.exp(-dt / (S.mode === 'air' ? 0.42 : 0.24)), kz = 1 - Math.exp(-dt / 0.5);
  camT.x = lerp(camT.x, tgt.x, kx); camT.y = lerp(camT.y, tgt.y, ky); camT.z = lerp(camT.z, tgt.z, kz);
  const sp = clamp(Math.hypot(S.Vw.x, S.Vw.z) / 28, 0, 1), zoom = 1 + 0.18 * sp, asp = camera.aspect < 1.2 ? 1.25 : 1;
  const wide = clamp(camera.aspect / 2.1, 0.62, 1.1);   // (a narrower screen looks less far ahead, so the rider stays a third in from the left)
  camera.position.set(camT.x + CAMO.bx * zoom, camT.y + CAMO.up * zoom, camT.z + CAMO.out * zoom * asp);
  camera.lookAt(camT.x + CAMO.ax * wide, camT.y + CAMO.ay, camT.z + CAMO.az);
  const fov = baseFov + 7 * sp * sp; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, 1 - Math.exp(-dt / 0.4)); camera.updateProjectionMatrix(); }
}

// ---- the frame ---------------------------------------------------------------------------------------------------------------
let AUTO = BOT; const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, botTap = false, botArc = 0, hudT = 0;
const stats = { arcGain: 0, arcLoss: 0, fps: 0, ms: 0, frames: 0, landings: { perfect: 0, clean: 0, sketchy: 0 }, falls: 0 };
const fpsEl = FPS ? Object.assign(document.body.appendChild(document.createElement('div')), { style: 'position:fixed;left:14px;bottom:10px;z-index:9;font:11px monospace;color:#2a2b36' }) : null;
let palK = 0, lastBeat = -1;
function frame(now) {
  requestAnimationFrame(frame);
  const t0 = performance.now();
  let dt = Math.min(0.05, (now - last) / 1000); last = now; const rawDt = dt;
  if (portrait.matches && !THUMB) dt = 0;   // portrait on a phone: wait
  if (THUMB && S.mode === 'air' && S.landed >= 1 && simT - airT0 > 0.32) { dt = 0; window.__shot = true; }   // (?thumb: hold the second flight for the cover)
  AUTO = BOT || document.body.classList.contains('menu');   // (the menu rides itself under the title)

  // the press: holding raises it, letting go lets it fall (thumb); or the tilt
  if (inp.mode === 'tilt' && inp.tilt.ok && !AUTO) { const tp = clamp(0.5 + (inp.tilt.pitch - (inp.tilt.pitch0 ?? 0)) / 26, 0, 1); S.p = lerp(S.p, tp, 1 - Math.exp(-dt / 0.08)); }
  else { const tau = 0.7; S.p += inp.down ? (1 - S.p) * dt / tau : -S.p * dt / tau; }
  // arcs: a thumb that keeps its speed while it turns draws arcs; one whose speed swings (stop, reverse, jab) jerks.
  // The swing is read over the last ~150 ms of the smoothed speed, never from one sample to the next.
  if (performance.now() - inp.evT > 70) { const k = Math.exp(-dt / 0.08); inp.vx *= k; inp.vy *= k; }
  inp.sp = Math.hypot(inp.vx, inp.vy); const nowP = performance.now(); inp.hist.push([nowP, inp.sp]);
  while (inp.hist.length > 2 && nowP - inp.hist[1][0] > 150) inp.hist.shift();
  const sw = inp.hist.length > 1 && nowP - inp.hist[0][0] > 60 ? Math.abs(inp.sp - inp.hist[0][1]) / ((nowP - inp.hist[0][0]) / 1000) : 0;
  inp.jerk = lerp(inp.jerk, sw, 1 - Math.exp(-dt / 0.1));
  const tiltK = inp.mode === 'tilt' ? 1.6 : 1;
  inp.arcQ = clamp(inp.sp / (1.05 * (inp.mode === 'tilt' ? 0.8 : 1)), 0, 1) * (1 - sstep(3 * tiltK, 8 * tiltK, inp.jerk));
  inp.jerkP = sstep(6 * tiltK, 13 * tiltK, inp.jerk);

  if (AUTO && (S.mode === 'ride' || S.mode === 'air')) botDrive(dt);

  let simDt = dt;
  if (S.mode === 'air') { rhythm(dt); simDt *= S.warp; }
  S.slow = lerp(S.slow, 1, 1 - Math.exp(-dt / 0.28)); simDt *= S.slow;
  // fixed small steps
  let left = simDt;
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 120); left -= h; simT += h;
    if (S.grace > 0) S.grace -= h;
    if (S.mode === 'ride') rideStep(h);
    else if (S.mode === 'air' || S.mode === 'fall') {
      const arcA = S.mode === 'air' && (inp.down || AUTO || inp.mode === 'tilt') ? (AUTO ? botArc : 4.6 * inp.arcQ - 4 * inp.jerkP) : 0;
      if (arcA) stats[arcA > 0 ? 'arcGain' : 'arcLoss'] += arcA * h;
      airStep(h, arcA);
    }
  }
  if (S.pending && !S.pending.done && performance.now() > S.pending.until) resolve(false);
  if (S.mode === 'fall') { S.fallT += dt; if (S.fallT > 0.5 || S.P.y < Y0(S.P.x) + CLOUD - 2) restartSoon(); }

  // speed and sound
  const sp = Math.hypot(S.Vw.x, S.Vw.y, S.Vw.z);
  audio.update(sp, S.mode === 'ride', S.mode === 'air' ? inp.arcQ : 0, vmax());

  // the rider: board in the plane of the face, pointed along the line; in the air it eases toward the next wall
  if (S.mode === 'ride') {
    S.upN.copy(S.R.N); const f = S.Vw.clone(); f.addScaledVector(S.upN, -f.dot(S.upN)); if (f.lengthSq() > 1e-4) S.fwd.lerp(f.normalize(), 1 - Math.exp(-dt / 0.05)).normalize();
  } else {
    const Rn = ridges[ridges.indexOf(S.R) + 1]; const k = 1 - Math.exp(-dt / 0.35);
    if (Rn && S.mode === 'air') S.upN.lerp(Rn.N, k).normalize();
    if (S.mode === 'fall') { S.upN.applyAxisAngle(V3(1, 0, 0), dt * 5).normalize(); }
    const hf = V3(S.Vw.x, 0, S.Vw.z); if (hf.lengthSq() > 0.1) S.fwd.lerp(hf.normalize(), k).normalize();
  }
  const x = S.fwd.clone(); x.addScaledVector(S.upN, -x.dot(S.upN)).normalize(); const z = x.clone().cross(S.upN).normalize();
  rig.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, S.upN, z));
  rig.position.copy(S.P);
  // lean the body toward the sky, crouch with the press, arms up in the air
  const upL = V3(0, 1, 0).applyQuaternion(rig.quaternion.clone().invert());
  body.rotation.x = Math.atan2(upL.z, upL.y) * 0.5;
  S.crouch = lerp(S.crouch, S.mode === 'ride' ? 0.15 + 0.75 * S.p : 0.55, 1 - Math.exp(-dt / 0.08));
  S.armsUp = lerp(S.armsUp, S.mode === 'ride' ? 0.1 : 0.4 + 0.5 * inp.arcQ, 1 - Math.exp(-dt / 0.15));
  S.wobble = Math.max(0, S.wobble - dt);
  pose(S.crouch, S.armsUp, simT, S.wobble);
  if (S.wobble > 0) rig.rotateY(Math.sin(simT * 22) * 0.12 * S.wobble);

  // shadow: on the face under you, or on the wall you will land on
  {
    let R = S.mode === 'ride' ? S.R : ridges[ridges.indexOf(S.R) + 1], o = R && onFace(R, S.P);
    if (R && o.a > -2 && o.b > -1 && o.b < R.Ls + 1 && o.n > -0.5 && o.n < 14) {
      shadow.visible = true; shadow.position.copy(facePoint(R, o.a, o.b)).addScaledVector(R.N, 0.04); shadow.quaternion.setFromUnitVectors(V3(0, 0, 1), R.N);
      const s = (1.5 + o.n * 0.15) * VIS; shadow.scale.set(s * 1.3, s * 0.7, 1); shadow.material.opacity = clamp(1 - o.n / 12, 0, 1);
    } else shadow.visible = false;
  }
  // wheel marks
  if (S.mode === 'ride') { const lp = trPts[trPts.length - 1]; if (!lp || lp.gap || lp.p.distanceTo(S.P) > 0.6) { const side = S.fwd.clone().cross(S.R.N).normalize().multiplyScalar(0.16 * VIS); trailPush(S.P.clone().addScaledVector(S.R.N, 0.03), side, false); } }
  else if (trPts.length && !trPts[trPts.length - 1].gap) trailPush(trPts[trPts.length - 1].p, trPts[trPts.length - 1].s, true);
  trailDraw();
  for (let i = 0; i < DN; i++) { if (dLife[i] <= 0) continue; dLife[i] -= dt; dVel[i].y -= 3 * dt; dVel[i].multiplyScalar(Math.exp(-dt * 2)); dPos[i * 3] += dVel[i].x * dt; dPos[i * 3 + 1] += dVel[i].y * dt; dPos[i * 3 + 2] += dVel[i].z * dt; if (dLife[i] <= 0) dPos[i * 3 + 1] = -1e5; }
  dustG.attributes.position.needsUpdate = true;
  if (ring.visible) { ringT += dt; const s = 1 + ringT * 14; ring.scale.set(s, s, s); ring.material.opacity = clamp(1 - ringT / 0.7, 0, 1) * 0.9; if (ringT > 0.7) ring.visible = false; }
  if (flag.visible) { const a = flag.userData.cloth.geometry.attributes.position, b = flag.userData.base; for (let i = 0; i < a.count; i++) { const xx = b[i * 3]; a.setZ(i, Math.sin(simT * 5 - xx * 4) * 0.12 * xx); } a.needsUpdate = true; }
  if (flag.visible && !S.flagged && !AUTO && S.P.x > flag.position.x && best > 50) { S.flagged = true; audio.flag(); showGrade('Your best', 'keep going'); }

  // colour: the sky warms with the flow
  palK = lerp(palK, (S.level - 1) / 4, 1 - Math.exp(-dt / 1.8)); palette(palK);
  scene.fog.color.copy(PAL.fog); hemi.color.copy(PAL.hemiS); hemi.groundColor.copy(PAL.hemiG); key.color.copy(PAL.key); puffMat.color.copy(PAL.cLit);
  FAR.forEach((L, i) => L.mat.color.copy(PAL.far[i]));

  cameraFollow(THUMB ? rawDt : dt);
  // the world that follows the camera: sky, far ranges, clouds, peaks
  sky.position.copy(camera.position);
  const fwd = V3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const hfov = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
  FAR.forEach(L => { const W = 2 * L.D * Math.tan(hfov / 2) * 1.5, H = W / 8 * 1.2; L.m.scale.set(W, H, 1);
    L.m.position.copy(camera.position).addScaledVector(fwd, L.D); L.m.position.y = camera.position.y + L.D * L.h - H * 0.5; L.m.lookAt(camera.position.x, L.m.position.y, camera.position.z);
    L.mat.alphaMap.offset.x = (camera.position.x * L.D / L.Dv) / W * 1.5; });
  clouds.forEach((m, i) => { m.position.set(camera.position.x + 600, Y0(camera.position.x + 600) + CLOUD + i * 4.5, camera.position.z - 400); });
  cloudU.time.value = simT + now / 1000 * 0.2; cloudU.camP.value.copy(camera.position);
  for (const m of peaks) if (m.position.x < camera.position.x - 300) placePeak(m, camera.position.x + rr(760, 900));
  key.target.position.copy(S.P); key.position.copy(S.P).add(V3(-0.35, 0.8, 0.6).multiplyScalar(50));
  if (S.mode === 'ride' && ridges.length) ensureAhead();

  renderer.render(scene, camera);
  drawFx(dt);

  // the HUD, a few times a second; the beat pulse every beat
  const bt = audio.time(), bi = Math.floor(bt / BEAT);
  if (bi !== lastBeat) { lastBeat = bi; hud.flow.classList.add('beat'); hud.zone.classList.add('beat'); setTimeout(() => { hud.flow.classList.remove('beat'); hud.zone.classList.remove('beat'); }, 90); }
  hudT -= dt;
  if (hudT <= 0 && S.mode !== 'menu') {
    hudT = 0.06;
    hud.dist.innerHTML = `${fmt(Math.max(0, S.P.x))}<small>m</small>`; hud.spd.textContent = `${Math.round(sp * 3.6)} km/h`;
    hud.lvl.textContent = `Flow ${S.level}`; hud.best.textContent = best ? `Best ${fmt(best)}` : 'Best —';
    hud.pips.forEach((p, i) => { p.classList.toggle('on', i < S.level); p.classList.toggle('next', i === S.level); if (i === S.level) p.style.setProperty('--k', S.pts / 3); });
  }
  const bar = hud.press.clientHeight || 200;
  hud.zone.style.top = `${(1 - S.pz - S.wz) * bar}px`; hud.zone.style.height = `${2 * S.wz * bar}px`; hud.dot.style.top = `${(1 - (S.grace > 0 ? S.pz : S.p)) * bar}px`;
  hud.press.classList.toggle('air', S.mode !== 'ride');
  if (!AUTO && S.mode === 'ride' && hintStage === 0 && simT > 3) { hintStage = 1; hint('Keep the dot in the gold'); }
  if (!AUTO && S.mode === 'air' && hintStage <= 1) { hintStage = 2; hint('Draw smooth arcs · tap as you land'); }

  // timing
  const ms = performance.now() - t0; fpsAcc += dt; fpsN++; stats.ms = lerp(stats.ms, ms, 0.05); stats.frames++;
  if (fpsAcc > 1) { stats.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; adapt(); if (fpsEl) fpsEl.textContent = `${stats.fps.toFixed(0)} fps · ${stats.ms.toFixed(1)} ms cpu · dpr ${dpr}`; }
}
let slowSecs = 0;
function adapt() {   // a phone that cannot keep up gets fewer pixels, step by step
  if (stats.fps < 50 && dpr > 1) { slowSecs++; if (slowSecs >= 2) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); resize(); slowSecs = 0; } } else slowSecs = 0;
}

// the arcs you draw in the air, on a thin layer over the scene
function drawFx() {
  const W = fxc.width, H = fxc.height, k = W / innerWidth; fx.clearRect(0, 0, W, H);
  const nowp = performance.now(); while (inp.pts.length && nowp - inp.pts[0].t > 520) inp.pts.shift();
  if (S.mode !== 'air' || inp.mode !== 'thumb' || inp.pts.length < 2) return;
  fx.lineCap = 'round'; fx.lineJoin = 'round';
  for (let i = 1; i < inp.pts.length; i++) {
    const a = inp.pts[i - 1], b = inp.pts[i], age = 1 - (nowp - b.t) / 520, q = clamp(b.q, -1, 1);
    fx.strokeStyle = q >= 0 ? `rgba(255,${Math.round(236 - 50 * q)},${Math.round(210 - 120 * q)},${0.75 * age})` : `rgba(90,90,110,${0.5 * age})`;
    fx.lineWidth = (2 + 5 * Math.max(0, q)) * k * age;
    fx.beginPath(); fx.moveTo(a.x * k, a.y * k); fx.lineTo(b.x * k, b.y * k); fx.stroke();
  }
}

let restarting = false;
function restartSoon() {
  if (restarting) return; restarting = true; stats.falls++;
  const w = $('wipe'); w.classList.add('on');
  setTimeout(() => { startRun(); w.classList.remove('on'); restarting = false; }, 190);
}

// ---- the autopilot (?bot, ?demo, ?thumb): pumps the press, draws arcs, taps on landing -------------------------------------
function botDrive(dt) {
  botTap = false;
  if (S.mode === 'ride') { inp.down = BOTB ? ((audio.time() / BEAT) % 1 + 1) % 1 < S.pz : S.p < S.pz - 0.005; botArc = 0; }   // (?bot=beat pumps like a person: hold part of every beat)
  else if (S.mode === 'air') {
    const Rn = ridges[ridges.indexOf(S.R) + 1]; const tr = Rn ? predict(S.P, S.Vw, Rn) : -1;
    botArc = 3.2; inp.arcQ = 0.8;
    inp.down = tr > 0.25; if (tr >= 0 && tr < 0.03 / Math.max(0.5, S.warp) && !(BOTB && rnd() < 0.3)) botTap = true;
  }
}

// ---- start --------------------------------------------------------------------------------------------------------------------
const goT = $('goT'), goEl = $('go');
function setMode(m) { inp.mode = m; localStorage.setItem('gran.mode', m); $('mThumb').classList.toggle('on', m === 'thumb'); $('mTilt').classList.toggle('on', m === 'tilt');
  $('mThumb').setAttribute('aria-pressed', m === 'thumb'); $('mTilt').setAttribute('aria-pressed', m === 'tilt'); inp.tilt.pitch0 = null;
  $('plab').textContent = m === 'tilt' ? 'Tilt' : 'Press'; }
$('mThumb').onclick = e => { e.stopPropagation(); setMode('thumb'); };
$('mTilt').onclick = async e => { e.stopPropagation(); if (await enableTilt()) setMode('tilt'); else { setMode('thumb'); loadNote.textContent = 'Tilt is not available here.'; } };
$('snd').onclick = e => { e.stopPropagation(); audio.setMuted(!audio.muted); $('snd').classList.toggle('mute', audio.muted); };
setMode(inp.mode);
if (best) $('best0').textContent = `Best ${fmt(best)} m`;
let ready = false;
async function begin() {
  if (!ready || !document.body.classList.contains('menu')) return;
  audio.start(); audio.setLevel(S.level);
  if (inp.mode === 'tilt') await enableTilt();
  if (matchMedia('(pointer: coarse)').matches && document.documentElement.requestFullscreen && !document.fullscreenElement) { try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch {} }
  inp.down = false; S.level = 1; S.pts = 0; audio.setLevel(1); palK = 0;
  document.body.classList.remove('menu'); startRun(); hint('Hold to press · let go to ease off');
}
$('start').addEventListener('click', begin);
$('start').addEventListener('keydown', e => { if (e.key === 'Enter') begin(); });

// the menu shows the ridges going by under the title: the autopilot rides there quietly
startRun();
requestAnimationFrame(frame);
loadBoard().then(() => {
  ready = true; goEl.classList.remove('wait'); goT.textContent = matchMedia('(pointer: coarse)').matches ? 'Tap to ride' : 'Click or press Space to ride';
  if (BOT) { document.body.classList.remove('menu'); startRun(); if (THUMB) { S.level = 4; palK = 0.75; } }
  window.__ready = true;
});

window.__gran = { CAMO, camera, rig, scene, S, stats, ridges, audio, inp, get best() { return best; }, setLevel(n) { S.level = n; audio.setLevel(n); } };
