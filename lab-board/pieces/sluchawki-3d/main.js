// Słuchawki nauszne, modelowane od zera, z widokiem rozstrzelonym.
// Jednostki: centymetry. Oś uszu = X (prawa muszla po +X), góra = Y. Prawa strona jest budowana raz, lewa to jej lustro (bez baterii).
// Każda część zna swoje miejsce po złożeniu i przesunięcie po rozłożeniu; suwak 0..1 przesuwa je z lekkim opóźnieniem od zewnątrz.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const rnd = (() => { let a = 7; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const OVAL = 1.18, PHONE = matchMedia('(pointer: coarse)').matches || innerWidth < 700;

// ---------- renderer, scena, kamera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, PHONE ? 1.5 : 2)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, innerWidth / innerHeight, 1, 800);
const fit = () => { const a = innerWidth / innerHeight, d = Math.max(150, 235 / Math.max(.5, a)); camera.position.set(d * .3, d * .28, d * .91); };
fit();
const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, 4, 0); controls.enableDamping = true; controls.minDistance = 2.2; controls.maxDistance = 260; controls.maxPolarAngle = 1.62; controls.update();

// światło studyjne: HDRI studia (Poly Haven, CC0) jako otoczenie i odbicia + jedno miękkie światło z góry na cień
const roomEnv = () => { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .9; };
new RGBELoader().load('assets/studio-1k.hdr', (h) => { h.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(h).texture; scene.environmentIntensity = 1.0; h.dispose(); pm.dispose(); }, undefined, roomEnv);
const key = new THREE.DirectionalLight('#fff6ec', 1.6); key.position.set(-30, 60, 40); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 160 }); key.shadow.radius = 14; key.shadow.blurSamples = 20; key.shadow.bias = -.0005; scene.add(key);
const rim = new THREE.DirectionalLight('#dfe8ff', .7); rim.position.set(40, 25, -50); scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: .16 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -9.5; floor.receiveShadow = true; scene.add(floor);

// ---------- tekstury z kodu: ziarno skóry, splot tkaniny, szczotkowane aluminium, płytka drukowana, uzwojenie ----------
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const tex = (c, rep = [1, 1], srgb = false) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
// mapa normalnych z mapy wysokości (różnice sąsiednich pikseli)
function normalFrom(hc, k = 2) { const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, out = document.createElement('canvas'); out.width = w; out.height = h; const o = out.getContext('2d'), img = o.createImageData(w, h), H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; img.data[i] = (-dx / l * .5 + .5) * 255; img.data[i + 1] = (dy / l * .5 + .5) * 255; img.data[i + 2] = (1 / l * .5 + .5) * 255; img.data[i + 3] = 255; }
  o.putImageData(img, 0, 0); return out; }
// pole komórek (Worley, kafelkowe): odległość do najbliższego i drugiego najbliższego punktu; z tego są ziarno skóry, pianka i zagniecenia
function worley(n, cells) { const pts = new Float32Array(cells * cells * 2).map(() => rnd()), cs = n / cells, f1 = new Float32Array(n * n), f2 = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const cx = Math.floor(x / cs), cy = Math.floor(y / cs); let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const gx = cx + i, gy = cy + j, k = (((gy + cells) % cells) * cells + ((gx + cells) % cells)) * 2, d = Math.hypot((gx + pts[k]) * cs - x, (gy + pts[k + 1]) * cs - y) / cs; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    f1[y * n + x] = a; f2[y * n + x] = b; } return { f1, f2 }; }
// kanwa w odcieniach szarości z funkcji (x, y, i) → 0..1
const field = (n, fn) => canvas(n, n, (g, w) => { const img = g.createImageData(n, n); for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const v = Math.max(0, Math.min(255, fn(x, y, i) * 255)); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; } g.putImageData(img, 0, 0); });
const sst = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise = (n, blur) => canvas(n, n, (g, w, h) => { const img = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = rnd() * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; } g.putImageData(img, 0, 0); if (blur) { g.filter = `blur(${blur}px)`; g.drawImage(g.canvas, 0, 0); g.filter = 'none'; } });
// skóra: wypukłe „kamyki” ziarna rozdzielone rowkami, drobne pory, rzadkie głębsze zagniecenia; chropowatość wyższa w rowkach
const LEATHER = (() => { const n = 1024, A = worley(n, 72), C = worley(n, 31), B = worley(n, 6), pore = noise(n, 0).getContext('2d').getImageData(0, 0, n, n).data, soft = noise(n, 6).getContext('2d').getImageData(0, 0, n, n).data;
  const h = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { const pebble = sst(0, .55, A.f2[i] - A.f1[i]) * .4 + sst(0, .5, C.f2[i] - C.f1[i]) * .22 + (1 - A.f1[i]) * .1, crease = 1 - sst(0, .035, B.f2[i] - B.f1[i]), p = pore[i * 4] > 250 ? -.18 : 0; h[i] = .3 + pebble - crease * .22 + p + (soft[i * 4] / 255 - .5) * .25; }
  const H = field(n, (x, y, i) => h[i] * .8), R = field(n, (x, y, i) => .6 + (1 - h[i]) * .3); return { n: normalFrom(H, 4), r: R }; })();
const LEATHER_N = tex(LEATHER.n, [14, 2]), LEATHER_R = tex(LEATHER.r, [14, 2]), LEATHER_BN = tex(LEATHER.n, [2, 2.2]), LEATHER_BR = tex(LEATHER.r, [2, 2.2]);
// tkanina: splot płócienny (nitka nad, nitka pod), przekrój nitki zaokrąglony, włókna wzdłuż nitki; prześwity między nitkami
const WEAVE = (() => { const n = 512, k = 16, p = n / k, fib = noise(n, 0).getContext('2d').getImageData(0, 0, n, n).data, h = new Float32Array(n * n);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const iu = Math.floor(x / p), iv = Math.floor(y / p), fu = x / p - iu, fv = y / p - iv, warpUp = (iu + iv) % 2 === 0, cu = Math.sqrt(Math.max(0, 1 - (2 * fu - 1) ** 2 / .8)), cv = Math.sqrt(Math.max(0, 1 - (2 * fv - 1) ** 2 / .8)), bu = .5 + .5 * Math.cos((fv - .5) * Math.PI), bv = .5 + .5 * Math.cos((fu - .5) * Math.PI);
    const warp = cu * (warpUp ? .75 + .25 * bu : .45) + (fib[(x * n + (y >> 3)) % (n * n) * 4] / 255 - .5) * .12 * cu, weft = cv * (warpUp ? .45 : .75 + .25 * bv) + (fib[((y * n + (x >> 3)) % (n * n)) * 4] / 255 - .5) * .12 * cv; h[i] = Math.max(warp, weft); }
  return { n: normalFrom(field(n, (x, y, i) => h[i]), 4), a: field(n, (x, y, i) => (h[i] > .12 ? 1 : 0)) }; })();
const WEAVE_N = tex(WEAVE.n, [6, 6]), MESH_N = tex(WEAVE.n, [26, 26]), MESH_A = tex(WEAVE.a, [26, 26]);
// szczotkowane aluminium w wysokiej rozdzielczości: tysiące rys o różnej jasności i grubości wzdłuż jednej osi
const brushedC = (vertical) => (canvas(vertical ? 2048 : 32, vertical ? 32 : 2048, (g, w, h) => { g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const p = rnd() * (vertical ? w : h), v = 40 + rnd() * 140; g.fillStyle = `rgba(${v},${v},${v},${.05 + rnd() * .16})`; vertical ? g.fillRect(p, 0, .3 + rnd() * .7, h) : g.fillRect(0, p, w, .3 + rnd() * .7); } }));
// rysy jako mapa normalnych (gładka przy zbliżeniu), nie mapa wypukłości: ta liczy nachylenie z sąsiednich tekseli i po zbliżeniu rozpada się na kwadraciki
const RINGS_C = brushedC(false), LINE_C = brushedC(true), BRUSH_RINGS = tex(RINGS_C), BRUSH_LINE = tex(LINE_C), RINGS_N = tex(normalFrom(RINGS_C, 1.4)), LINE_N = tex(normalFrom(LINE_C, 1.4));
// pianka z otwartymi komórkami: cienkie ścianki na granicach komórek, ciemne wnętrza (głębia przez mapę cieni)
const FOAM = (() => { const n = 1024, A = worley(n, 58), B = worley(n, 130); const h = (i) => Math.max(1 - sst(0, .14, A.f2[i] - A.f1[i]), Math.min(1, A.f1[i] * 1.5) * .7, (1 - sst(0, .1, B.f2[i] - B.f1[i])) * .45 * A.f1[i] * 2); return { n: normalFrom(field(n, (x, y, i) => h(i)), 6), ao: field(n, (x, y, i) => .08 + h(i) * .92) }; })();
const FOAM_N = tex(FOAM.n, [10, 3]), FOAM_AO = tex(FOAM.ao, [10, 3]);
// tworzywo soft-touch: drobne, równomierne ziarno (jak matowa faktura formy wtryskowej)
const GRAIN = noise(512, .8), GRAIN_N = tex(normalFrom(GRAIN, 1.6), [26, 3]), GRAIN_R = tex(field(512, (() => { const d = GRAIN.getContext('2d').getImageData(0, 0, 512, 512).data; return (x, y, i) => .72 + (d[i * 4] / 255 - .5) * .25; })()), [26, 3]);
// uzwojenie cewki: kolejne zwoje drutu w emalii
const coilC = canvas(64, 512, (g, w, h) => { for (let y = 0; y < h; y += 4) { const gr = g.createLinearGradient(0, y, 0, y + 4); gr.addColorStop(0, '#202020'); gr.addColorStop(.5, '#f0f0f0'); gr.addColorStop(1, '#202020'); g.fillStyle = gr; g.fillRect(0, y, w, 4); } });
// nić szwu: skręcone włókna (ukośne prążki wokół nici)
const THREAD_N = tex(normalFrom(canvas(128, 128, (g, w, h) => { for (let y = -h; y < h * 2; y += 16) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#222'); gr.addColorStop(.5, '#eee'); gr.addColorStop(1, '#222'); g.save(); g.translate(0, y); g.transform(1, .5, 0, 1, 0, 0); g.fillStyle = gr; g.fillRect(-w, 0, w * 3, 16); g.restore(); } }), 3), [3, 2]);
const COIL_N = tex(normalFrom(coilC, 2), [1, 1.5]);
// płytka drukowana 2048 px: cztery warstwy rysowane jednocześnie (kolor, metaliczność, wysokość pod mapę normalnych, chropowatość)
// jeden plan (LAYOUT, w cm na płytce: z, y, szer., wys.) rysuje teksturę i stawia elementy 3D dokładnie na ich polach lutowniczych
const PCB_S = 6.4, PCB_W = 2048, PU = PCB_W / PCB_S, PUY = PCB_W / (PCB_S * OVAL), PX = (z) => (-z / PCB_S + .5) * PCB_W, PY = (y) => (1 - (y / (PCB_S * OVAL) + .5)) * PCB_W;
const LAYOUT = [
  { id: 'U1', kind: 'qfn', z: .2, y: .7, w: 1.3, h: 1.3, t: .1, mark: ['HX5340', 'QFN73 BT5.4', '2648A3'] }, { id: 'U2', kind: 'soic', z: -1.75, y: .95, w: .62, h: .5, t: .14, mark: ['FQ64B', '2638'] },
  { id: 'SH1', kind: 'can', z: 1.6, y: -.65, w: .9, h: 1.25, t: .16 }, { id: 'U4', kind: 'qfn', z: -1.3, y: -1.05, w: .55, h: .55, t: .08, mark: ['PM62', 'K7'] },
  { id: 'Y1', kind: 'xtal', z: .45, y: -.95, w: .5, h: .32, t: .1, mark: ['32.000', 'M7'] }, { id: 'L1', kind: 'ind', z: -2.0, y: -.15, w: .45, h: .45, t: .2, mark: ['4R7'] },
  { id: 'ANT1', kind: 'ant', z: 1.75, y: 2.35, w: .75, h: .22, t: .1 }, { id: 'J1', kind: 'jst', z: -.55, y: -2.45, w: .75, h: .36, t: .3 },
  { id: 'J2', kind: 'fpc', z: 1.25, y: -1.85, w: .9, h: .3, t: .1 }, { id: 'J3', kind: 'usb', z: 0, y: -3.25, w: .95, h: .38, t: .4 },
];
// drobne rezystory i kondensatory 0402 (r: 1 = ułożone pionowo)
// st: w którą stronę od elementu idzie ścieżka do przelotki (0 = bez)
const PASS = []; for (let i = 0; i < 9; i++) PASS.push({ z: -.75 + i * .2, y: 1.65, r: 0, st: 1 }, { z: -.75 + i * .2, y: -.25, r: 0, st: -1 }); for (let i = 0; i < 6; i++) PASS.push({ z: 1.15, y: .1 + i * .2, r: 1, st: 1 }, { z: 2.25, y: -1.25 + i * .2, r: 1, st: 1 }, { z: -2.45, y: .5 + i * .2, r: 1, st: -1 });
PASS.push({ z: -.75, y: -1.55, r: 1, st: 0 }, { z: -.6, y: -1.55, r: 1, st: 0 }, { z: -1.9, y: 1.65, r: 0, st: 1 }, { z: -1.6, y: 1.65, r: 0, st: 1 }); PASS.forEach((p, i) => { p.res = (i * 7) % 3 === 0; });
const HOLES = [[2.35, -1.95], [-2.45, 1.85], [0, 3.05]], TPS = [[.55, -1.45], [.75, -1.45], [.95, -1.45], [-2.2, -1.4], [2.5, .9], [1.1, -2.45], [1.5, -2.45]], FIDS = [[-2.2, -1.0], [2.5, 1.6], [-.7, 2.5]];
const LAY = { lam: ['#0a0b0c', 0, .30, .55], cu: ['#161a1a', 0, .54, .32], pad: ['#d6ae58', 255, .44, .18], silk: ['#e3e3de', 0, .68, .86], hole: ['#030303', 0, 0, 1] };
const pcbC = [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = c.height = PCB_W; return c; });
// wszystkie ścieżki i przelotki: trafiają też do listy przeszkód, żeby przelotki masy nie wchodziły na nie
const SEGS = [], VIAS = [];
{ const cs = pcbC.map((c) => c.getContext('2d')), gray = (v) => `rgb(${v},${v},${v})`;
  const each = (kind, fn) => { const [c, m, h, r] = LAY[kind]; [c, gray(m), gray(Math.round(h * 255)), gray(Math.round(r * 255))].forEach((st, i) => { const g = cs[i]; g.fillStyle = g.strokeStyle = st; fn(g); }); };
  const rect = (kind, z, y, w, h) => each(kind, (g) => g.fillRect(PX(z) - w * PU / 2, PY(y) - h * PUY / 2, w * PU, h * PUY));
  const frame = (kind, z, y, w, h, lw) => each(kind, (g) => { g.lineWidth = lw * PU; g.strokeRect(PX(z) - w * PU / 2, PY(y) - h * PUY / 2, w * PU, h * PUY); });
  const disc = (kind, z, y, r) => each(kind, (g) => { g.beginPath(); g.ellipse(PX(z), PY(y), r * PU, r * PUY, 0, 0, 7); g.fill(); });
  const line = (kind, pts, w) => each(kind, (g) => { g.lineWidth = w * PU; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([z, y], i) => (i ? g.lineTo(PX(z), PY(y)) : g.moveTo(PX(z), PY(y)))); g.stroke(); });
  const heightDisc = (z, y, r, h) => { const g = cs[2]; g.fillStyle = gray(Math.round(h * 255)); g.beginPath(); g.ellipse(PX(z), PY(y), r * PU, r * PUY, 0, 0, 7); g.fill(); };
  // trasa 45°: najpierw prosto, potem skos, potem prosto (jak w programach do projektowania płytek)
  const r45 = (a, b, yFirst) => { const dz = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.abs(dz), Math.abs(dy)); return yFirst ? [a, [a[0], a[1] + Math.sign(dy) * (Math.abs(dy) - d)], [a[0] + Math.sign(dz) * d, b[1] - 0], b] : [a, [a[0] + Math.sign(dz) * (Math.abs(dz) - d), a[1]], [b[0], a[1] + Math.sign(dy) * d], b]; };
  const T = (pts, w = .016) => SEGS.push({ pts, w }), V = (z, y) => VIAS.push([z, y]);
  const PADS = [];
  const pad = (z, y, w, h) => PADS.push([z, y, w, h]);
  // pola lutownicze i wyprowadzenia (fanout) każdego elementu
  for (const c of LAYOUT) {
    if (c.kind === 'qfn') { const n = Math.round(c.w / .1); for (let i = 0; i < n; i++) { const o = -c.w / 2 + (i + .5) * (c.w / n), L = i % 2 ? .07 : .14;
        for (const [sz, sy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const pz = sz ? c.z + sz * (c.w / 2 + .04) : c.z + o, py = sy ? c.y + sy * (c.h / 2 + .04) : c.y + o; pad(pz, py, sz ? .1 : .05, sz ? .05 : .1); if (i === 0 || i === n - 1) continue; const ez = pz + sz * (.05 + L), ey = py + sy * (.05 + L); T([[pz + sz * .05, py + sy * .05], [ez, ey]], .014); V(ez, ey); } } }
    else if (c.kind === 'soic') for (let i = 0; i < 4; i++) { const o = -c.w / 2 + (i + .5) * (c.w / 4); pad(c.z + o, c.y + c.h / 2 + .1, .08, .16); pad(c.z + o, c.y - c.h / 2 - .1, .08, .16); }
    else if (c.kind === 'fpc') { for (let i = 0; i < 10; i++) { const z = c.z - .36 + i * .08; pad(z, c.y - c.h / 2 - .05, .035, .1); const L = i % 2 ? .18 : .3; T([[z, c.y - c.h / 2 - .1], [z, c.y - c.h / 2 - .1 - L]], .014); V(z, c.y - c.h / 2 - .1 - L); } pad(c.z - c.w / 2 - .06, c.y, .1, .2); pad(c.z + c.w / 2 + .06, c.y, .1, .2); }
    else if (c.kind === 'usb') { for (let i = 0; i < 12; i++) pad(-.275 + i * .05, -2.98, .025, .09); for (const s of [-1, 1]) { pad(s * .53, -3.15, .08, .2); pad(s * .53, -3.45, .08, .14); } }
    else { pad(c.z - c.w / 2, c.y, .14, c.h * .85); pad(c.z + c.w / 2, c.y, .14, c.h * .85); } }
  for (const p of PASS) { const dz = p.r ? 0 : .055, dy = p.r ? .055 : 0; pad(p.z - dz, p.y - dy, p.r ? .06 : .05, p.r ? .05 : .06); pad(p.z + dz, p.y + dy, p.r ? .06 : .05, p.r ? .05 : .06);
    // jeden koniec każdego elementu idzie krótką ścieżką do przelotki
    const s = p.st; if (!s) continue; const ez = p.r ? p.z + s * .12 : p.z, ey = p.r ? p.y : p.y + s * .14; T([[p.z + (p.r ? s * .04 : 0), p.y + (p.r ? 0 : s * .04)], [ez, ey]], .014); V(ez, ey); }
  // magistrale i zasilanie: pamięć ↔ procesor, akumulator ↔ układ zasilania, para różnicowa USB, linia anteny 50 Ω
  for (const [a, b] of [[[-1.5175, 1.3], [-.61, 1.2]], [[-1.6725, 1.3], [-.68, 1.1]], [[-1.5175, .6], [-.68, .5]], [[-1.6725, .6], [-.61, .4]]]) T(r45(a, b, true), .014);
  T(r45([-.925, -2.45], [-1.25, -1.6]), .045); T(r45([-.175, -2.45], [-.75, -1.62], true), .035); V(-1.25, -1.6);
  for (const s of [-1, 1]) { T([[s * .025, -2.94], [s * .025, -2.6], [s * .045, -2.56], [s * .045, -2.18]], .016); V(s * .055, -2.15); }
  T(r45([1.6, -.02], [1.375, 2.24]), .05); for (let y = .45; y < 2.15; y += .16) { V(1.48, y); if (y > 1.3) V(1.27, y); }
  T(r45([.55, -1.45], [.2, -.2], true), .014); T(r45([.95, -1.45], [.7, -.3], true), .014);
  // przelotki łączące wylewkę masy po obu stronach (siatka + pierścień przy krawędzi), tylko tam, gdzie nic nie leży
  const near = (z, y, m) => { for (const c of LAYOUT) if (Math.abs(z - c.z) < c.w / 2 + .2 + m && Math.abs(y - c.y) < c.h / 2 + .2 + m) return true;
    for (const [pz, py, w, h] of PADS) if (Math.abs(z - pz) < w / 2 + m && Math.abs(y - py) < h / 2 + m) return true;
    for (const [vz, vy] of VIAS) if (Math.hypot(z - vz, y - vy) < .08 + m) return true; for (const [hz, hy] of [...HOLES, ...TPS, ...FIDS]) if (Math.hypot(z - hz, y - hy) < .4 + m) return true;
    for (const s of SEGS) for (let k = 1; k < s.pts.length; k++) { const [az, ay] = s.pts[k - 1], [bz, by] = s.pts[k], L2 = (bz - az) ** 2 + (by - ay) ** 2 || 1e-9, t = Math.max(0, Math.min(1, ((z - az) * (bz - az) + (y - ay) * (by - ay)) / L2)); if (Math.hypot(z - az - t * (bz - az), y - ay - t * (by - ay)) < s.w / 2 + .05 + m) return true; }
    return (z > -.4 && y > 2.1) || (z / 3.1) ** 2 + (y / 3.66) ** 2 > .86; };
  const STITCH = []; for (let a = 0; a < Math.PI * 2; a += .062) { const z = Math.cos(a) * 2.9, y = Math.sin(a) * 3.42; if (!near(z, y, -.02)) STITCH.push([z, y]); }
  for (let z = -2.9; z < 2.9; z += .36) for (let y = -3.4; y < 3.4; y += .36) { const jz = z + ((Math.round(y / .36) % 2) * .18); if (!near(jz, y, .04)) STITCH.push([jz, y]); }

  // 1. laminat, 2. wylewka miedzi (odsunięta od krawędzi, bez strefy pod anteną)
  each('lam', (g) => g.fillRect(0, 0, PCB_W, PCB_W));
  each('cu', (g) => { g.beginPath(); g.ellipse(PCB_W / 2, PCB_W / 2, 3.03 * PU, 3.03 * OVAL * PUY, 0, 0, 7); g.fill(); });
  rect('lam', 1.0, 2.9, 2.8, 1.6);
  // 3. odstępy izolacyjne wokół ścieżek, pól i przelotek, potem miedź ścieżek
  for (const s of SEGS) line('lam', s.pts, s.w + .03); for (const [z, y, w, h] of PADS) rect('lam', z, y, w + .03, h + .03); for (const [z, y] of VIAS) disc('lam', z, y, .042);
  for (const c of LAYOUT) if (c.kind === 'can') frame('lam', c.z, c.y, c.w, c.h, .075);
  for (const s of SEGS) line('cu', s.pts, s.w);
  // 4. przelotki zakryte maską: miedziany pierścień i wgłębienie po otworze
  for (const [z, y] of [...VIAS, ...STITCH]) { disc('cu', z, y, .026); heightDisc(z, y, .011, .36); }
  // 5. odsłonięte, złocone pola lutownicze, ramka ekranu RF, punkty testowe, otwory montażowe, znaczniki pozycjonujące
  for (const [z, y, w, h] of PADS) rect('pad', z, y, w, h);
  for (const c of LAYOUT) if (c.kind === 'can') frame('pad', c.z, c.y, c.w, c.h, .045);
  for (const [z, y] of TPS) disc('pad', z, y, .07);
  for (const [z, y] of HOLES) { disc('lam', z, y, .3); disc('pad', z, y, .25); disc('hole', z, y, .15); }
  for (const [z, y] of FIDS) { disc('lam', z, y, .1); disc('pad', z, y, .045); }
  // 6. meander anteny w strefie bez miedzi
  line('pad', (() => { const p = []; let z = .9; for (let i = 0; i < 8; i++) { const y = i % 2 ? 2.85 : 2.55; p.push([z, i % 2 ? 2.55 : 2.85], [z, y]); z -= .13; } return p; })(), .03);
  // 7. nadruk: obrysy, oznaczenia, znacznik pinu 1, biegunowość, kod 2D, oznaczenia płytki
  each('silk', (g) => { g.lineWidth = .012 * PU; g.font = `600 ${Math.round(.075 * PU)}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const c of LAYOUT) { if (c.kind === 'usb') continue; const x0 = PX(c.z) - (c.w / 2 + .1) * PU, y0 = PY(c.y) - (c.h / 2 + .1) * PUY, w = (c.w + .2) * PU, h = (c.h + .2) * PUY;
      if (c.kind === 'qfn' || c.kind === 'soic') { const k = .12 * PU; g.beginPath(); for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0, y0 + h, 1, -1], [x0 + w, y0 + h, -1, -1]]) { g.moveTo(cx + sx * k, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * k); } g.stroke(); g.beginPath(); g.arc(x0 - .05 * PU, y0 - .05 * PUY, .025 * PU, 0, 7); g.fill(); }
      else g.strokeRect(x0, y0, w, h);
      g.fillText(c.id, PX(c.z), PY(c.y - c.h / 2 - (c.kind === 'fpc' ? .55 : .22))); }
    g.font = `600 ${Math.round(.045 * PU)}px monospace`; TPS.forEach(([z, y], i) => g.fillText('TP' + (i + 1), PX(z), PY(y - .13)));
    PASS.forEach((p, i) => { if (i % 3) return; g.fillText((p.res ? 'R' : 'C') + (i + 1), PX(p.z + (p.r ? -.11 : 0)), PY(p.y + (p.r ? 0 : .1))); });
    g.font = `700 ${Math.round(.09 * PU)}px monospace`; g.fillText('+', PX(-1.05), PY(-2.45)); g.fillText('HP-01  REV B', PX(-1.95), PY(-2.15)); g.font = `500 ${Math.round(.06 * PU)}px monospace`; g.fillText('2026-48  94V-0', PX(-1.95), PY(-2.33)); g.fillText('BT', PX(2.1), PY(.75));
    // kod 2D (data matrix 14×14): stała ramka w kształcie L i losowe moduły
    const dz = -1.55, dy = 2.3, n = 14, s = .022; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const on = j === n - 1 || i === 0 || (i === n - 1 && j % 2 === 0) || (j === 0 && i % 2 === 1) || (i > 0 && j < n - 1 && rnd() < .5); if (on) g.fillRect(PX(dz + (i - n / 2) * s), PY(dy - (j - n / 2) * s), s * PU + 1, s * PUY + 1); } });
}
const PCB_MAP = tex(pcbC[0], [1, 1], true), PCB_METAL = tex(pcbC[1]), PCB_N = tex(normalFrom(pcbC[2], 7)), PCB_ROUGH = tex(pcbC[3]);
// krawędź laminatu FR4: maska, miedź, rdzeń z włókna szklanego, miedź, maska
const FR4_MAP = (() => { const t = tex(canvas(4, 128, (g, w, h) => { [[0, .07, '#101212'], [.07, .1, '#a8743c'], [.1, .9, '#b9ae86'], [.9, .93, '#a8743c'], [.93, 1, '#101212']].forEach(([a, b, c]) => { g.fillStyle = c; g.fillRect(0, a * h, w, (b - a) * h); }); for (let y = 14; y < 114; y += 4) { g.fillStyle = 'rgba(120,110,80,.35)'; g.fillRect(0, y, w, 1); } }), [1, 1], true); t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(1, 1 / .12); t.offset.set(0, -.88 / .12); return t; })();
// laserowe oznaczenia na układach: ciemny grawer na czarnej obudowie albo na metalowej pokrywie kwarcu
const markTex = (lines, w, h, bg = '#161718', ink = '#3d3f42') => tex(canvas(512, Math.round(512 * h / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; const fs = Math.min(H / (lines.length + 3.5), W / 11); g.font = `600 ${fs}px monospace`; lines.forEach((s, i) => g.fillText(s, W / 2, H / 2 + (i - (lines.length - 1) / 2) * fs * 1.15)); g.beginPath(); g.arc(W * .1, W * .1, W * .03, 0, 7); g.fill(); }), [1, 1], true);
// pokrywa ekranu RF: cynowana blacha z siatką otworów wentylacyjnych i gładkim polem do chwytaka maszyny
const CAN_MAP = tex(canvas(512, 712, (g, W, H) => { g.fillStyle = '#d2d4d6'; g.fillRect(0, 0, W, H); g.fillStyle = '#1a1a1a'; for (let x = 30; x < W - 20; x += 34) for (let y = 30; y < H - 20; y += 34) { if (Math.abs(x - W / 2) < 120 && Math.abs(y - H / 2) < 140) continue; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); } g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 6; g.strokeRect(10, 10, W - 20, H - 20); }), [1, 1], true);
// taśma FPC: poliimid z prześwitującymi miedzianymi ścieżkami
const FLEX_MAP = tex(canvas(256, 64, (g, W, H) => { g.fillStyle = '#b8741f'; g.fillRect(0, 0, W, H); g.fillStyle = '#d08f3e'; for (let x = 14; x < W / 2 - 8; x += 7) g.fillRect(x, 0, 2.5, H); for (let x = W / 2 + 14; x < W - 8; x += 7) g.fillRect(x, 0, 2.5, H); }), [1, 1], true);
const batC = canvas(512, 256, (g, w, h) => { g.fillStyle = '#b8bec6'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d2430'; g.fillRect(40, 50, 432, 156); g.fillStyle = '#e9ecef'; g.font = '600 38px Inter, sans-serif'; g.fillText('Li-Po 3.7 V', 70, 110); g.font = '400 26px monospace'; g.fillText('800 mAh · 2.96 Wh', 70, 160); g.fillStyle = '#c9a24a'; g.fillRect(400, 70, 46, 18); });
const BAT_MAP = tex(batC, [1, 1], true);

// ---------- materiały ----------
const M = {
  alu: new THREE.MeshPhysicalMaterial({ color: '#bfc2c6', metalness: 1, roughness: .48, roughnessMap: BRUSH_RINGS, normalMap: RINGS_N, normalScale: new THREE.Vector2(.25, .25), anisotropy: .28, anisotropyRotation: 0 }),
  aluLine: new THREE.MeshPhysicalMaterial({ color: '#c9cbce', metalness: 1, roughness: .3, roughnessMap: BRUSH_LINE, normalMap: LINE_N, normalScale: new THREE.Vector2(.2, .2) }),
  aluDark: new THREE.MeshPhysicalMaterial({ color: '#3c3f44', metalness: .9, roughness: .36, roughnessMap: BRUSH_LINE }),
  steel: new THREE.MeshPhysicalMaterial({ color: '#d4d6d9', metalness: 1, roughness: .18 }),
  screw: new THREE.MeshPhysicalMaterial({ color: '#8f9297', metalness: 1, roughness: .28 }),
  leather: new THREE.MeshPhysicalMaterial({ color: '#23211f', roughness: 1, roughnessMap: LEATHER_R, normalMap: LEATHER_N, normalScale: new THREE.Vector2(.55, .55), sheen: .55, sheenColor: '#5c524b', sheenRoughness: .6, specularIntensity: .6 }),
  stitch: new THREE.MeshPhysicalMaterial({ color: '#3f3a35', roughness: .85, normalMap: THREAD_N, normalScale: new THREE.Vector2(.8, .8), sheen: .4, sheenColor: '#6e665e' }),
  fabric: new THREE.MeshPhysicalMaterial({ color: '#303235', roughness: .95, normalMap: WEAVE_N, normalScale: new THREE.Vector2(.8, .8), sheen: 1, sheenColor: '#7d8188', sheenRoughness: .7 }),
  plastic: new THREE.MeshPhysicalMaterial({ color: '#2c2d30', roughness: 1, roughnessMap: GRAIN_R, normalMap: GRAIN_N, normalScale: new THREE.Vector2(.35, .35), metalness: 0, specularIntensity: .7 }),
  plasticBlack: new THREE.MeshPhysicalMaterial({ color: '#17181a', roughness: .45 }),
  pcb: new THREE.MeshPhysicalMaterial({ map: PCB_MAP, metalnessMap: PCB_METAL, metalness: 1, roughnessMap: PCB_ROUGH, roughness: 1, normalMap: PCB_N, normalScale: new THREE.Vector2(.8, .8) }),
  fr4: new THREE.MeshPhysicalMaterial({ map: FR4_MAP, roughness: .7 }), tin: new THREE.MeshPhysicalMaterial({ color: '#c8cbcd', metalness: 1, roughness: .3 }), canLid: new THREE.MeshPhysicalMaterial({ map: CAN_MAP, metalness: 1, roughness: .34 }),
  flex: new THREE.MeshPhysicalMaterial({ map: FLEX_MAP, roughness: .3, clearcoat: .6, clearcoatRoughness: .2, side: THREE.DoubleSide }), ferrite: new THREE.MeshPhysicalMaterial({ color: '#3b3c3e', roughness: .75 }), housing: new THREE.MeshPhysicalMaterial({ color: '#ebe5d6', roughness: .6 }),
  resBody: new THREE.MeshPhysicalMaterial({ color: '#141414', roughness: .55 }), capBody: new THREE.MeshPhysicalMaterial({ color: '#8f6c49', roughness: .5 }),
  mesh: new THREE.MeshPhysicalMaterial({ color: '#2a2c2f', roughness: .9, normalMap: MESH_N, normalScale: new THREE.Vector2(.9, .9), alphaMap: MESH_A, alphaTest: .5, side: THREE.DoubleSide, sheen: .8, sheenColor: '#6d7178', sheenRoughness: .6 }),
  chip: new THREE.MeshPhysicalMaterial({ color: '#141516', roughness: .4 }),
  copper: new THREE.MeshPhysicalMaterial({ color: '#c07a40', metalness: 1, roughness: .3, normalMap: COIL_N, clearcoat: .7, clearcoatRoughness: .12 }),
  nickel: new THREE.MeshPhysicalMaterial({ color: '#c3c4c1', metalness: 1, roughness: .2 }),
  diaphragm: new THREE.MeshPhysicalMaterial({ color: '#d6cdbb', roughness: .32, transparent: true, opacity: .88, clearcoat: .6, side: THREE.DoubleSide }),
  surround: new THREE.MeshPhysicalMaterial({ color: '#1f2022', roughness: .7, sheen: .3 }),
  dome: new THREE.MeshPhysicalMaterial({ color: '#a7abb0', metalness: .85, roughness: .22 }),
  battery: new THREE.MeshPhysicalMaterial({ map: BAT_MAP, metalness: .55, roughness: .38 }),
  wireR: new THREE.MeshPhysicalMaterial({ color: '#b3261e', roughness: .5 }), wireK: new THREE.MeshPhysicalMaterial({ color: '#151515', roughness: .5 }),
  gold: new THREE.MeshPhysicalMaterial({ color: '#d6b25c', metalness: 1, roughness: .25 }),
  ceramic: new THREE.MeshPhysicalMaterial({ color: '#eae7df', roughness: .5 }), cap0603: new THREE.MeshPhysicalMaterial({ color: '#a8835a', roughness: .55 }),
  foam: new THREE.MeshPhysicalMaterial({ color: '#d2c4a0', roughness: 1, normalMap: FOAM_N, normalScale: new THREE.Vector2(1, 1), aoMap: FOAM_AO, aoMapIntensity: 1 }), led: new THREE.MeshPhysicalMaterial({ color: '#e9f6ff', emissive: '#9fd8ff', emissiveIntensity: 1.6, roughness: .2 }), polish: new THREE.MeshPhysicalMaterial({ color: '#e4e6e8', metalness: 1, roughness: .06 }),
};
M.leatherBand = M.leather.clone(); M.leatherBand.normalMap = LEATHER_BN; M.leatherBand.roughnessMap = LEATHER_BR;

// ---------- geometria pomocnicza ----------
// bryła obrotowa wokół osi X z profilu [promień, x]; owal w pionie
function lathe(profile, segs = 128, oval = OVAL) { const g = new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), segs); g.rotateZ(-Math.PI / 2); g.scale(1, oval, 1); g.computeVertexNormals(); return g; }
// zamknięty przekrój (superelipsa) obrócony wokół osi X: poduszki, wałki
function ringProfile(rc, xc, a, b, n = 2.6, steps = 64) { const p = []; for (let i = 0; i <= steps; i++) { const t = (i / steps) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); p.push([rc + a * Math.sign(c) * Math.abs(c) ** (2 / n), xc + b * Math.sign(s) * Math.abs(s) ** (2 / n)]); } return p; }
// przeciągnięcie przekroju po krzywej (pałąk, widły): przekrój w płaszczyźnie (wzdłuż normalnej krzywej, wzdłuż osi Z)
// scaleAt(t) → [skala szerokości, skala grubości]: przekrój może się zwężać wzdłuż krzywej (np. końce poduszki)
function sweep(curve, section, steps = 160, up = new THREE.Vector3(0, 0, 1), scaleAt = null) { const P = [], UV = [], idx = [], n = section.length, L = curve.getLength();
  for (let i = 0; i <= steps; i++) { const t = i / steps, p = curve.getPointAt(t), tg = curve.getTangentAt(t), nr = new THREE.Vector3().crossVectors(up, tg).normalize(); const [su, sv] = scaleAt ? scaleAt(t) : [1, 1]; for (let k = 0; k <= n; k++) { const [u, v] = section[k % n], q = p.clone().addScaledVector(nr, u * su).addScaledVector(up, v * sv); P.push(q.x, q.y, q.z); UV.push((k / n) * 2, t * L / 4); } }
  for (let i = 0; i < steps; i++) for (let k = 0; k < n; k++) { const a = i * (n + 1) + k, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const rrect = (w, t, r = .35, s = 10) => { const pts = []; const hw = w / 2 - r, ht = t / 2 - Math.min(r, t / 2 - .001); const rr = Math.min(r, t / 2 - .001); for (const [cx, cy, a0] of [[hw, ht, 0], [-hw, ht, Math.PI / 2], [-hw, -ht, Math.PI], [hw, -ht, Math.PI * 1.5]]) for (let i = 0; i <= s; i++) { const a = a0 + (i / s) * Math.PI / 2; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } return pts; };
const puff = (w, t, steps = 40) => Array.from({ length: steps }, (_, i) => { const a = (i / steps) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [w / 2 * Math.sign(c) * Math.abs(c) ** .45, t / 2 * Math.sign(s) * Math.abs(s) ** .8]; });
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
// szwy: rząd krótkich ściegów po elipsie (poduszka) albo po krzywej (pałąk)
function stitchesEllipse(x, r, count) { const g = new THREE.CapsuleGeometry(.035, .16, 2, 6), list = []; for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2, s = g.clone(); s.rotateX(a + Math.PI / 2); s.translate(x, Math.sin(a) * r * OVAL, Math.cos(a) * r); list.push(s); } return mesh(mergeGeometries(list), M.stitch); }
function stitchesCurve(curve, off, count, up = new THREE.Vector3(0, 0, 1), lift = 0) { const g = new THREE.CapsuleGeometry(.035, .18, 2, 6), list = [], q = new THREE.Quaternion(); for (let i = 1; i < count; i++) { const t = i / count, p = curve.getPointAt(t), tg = curve.getTangentAt(t), nr = new THREE.Vector3().crossVectors(up, tg).normalize(), s = g.clone(); q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tg); s.applyQuaternion(q); const at = p.clone().addScaledVector(up, off).addScaledVector(nr, lift); s.translate(at.x, at.y, at.z); list.push(s); } return mesh(mergeGeometries(list), M.stitch); }

// ---------- części ----------
const parts = [];
// part: nazwa, obiekt, wektor przesunięcia po rozłożeniu, opóźnienie (0..1)
function part(name, obj, off, delay = 0, side = 1) { const g = new THREE.Group(); g.add(obj); g.userData = { name, off: new THREE.Vector3(...off), delay, side }; parts.push(g); return g; }
const right = new THREE.Group(), left = new THREE.Group(), band = new THREE.Group(); scene.add(right, left, band);

function buildCup(withBattery) {
  const P = [];
  // 1. poduszka nauszna: skóra ekologiczna na piance, puchata, z szwem po obwodzie
  { const g = new THREE.Group(); g.add(mesh(lathe(ringProfile(3.55, 9.15, .98, 1.16, 2.7)), M.leather)); g.add(stitchesEllipse(9.55, 4.5, 150)); P.push(['Poduszka', g, [-5.6, 0, 0], .9]); }
  // 1b. pianka z pamięcią kształtu: wypełnienie poduszki, po rozłożeniu wysuwa się spod skóry
  P.push(['Pianka', mesh(lathe(ringProfile(3.55, 9.2, .8, .98, 2.4)), M.foam), [-3.9, 0, 0], .86]);
  // 2. maskownica akustyczna: tkanina na przetworniku
  { const q = lathe([[0, 10.3], [3.95, 10.3], [3.95, 10.38], [0, 10.38]]), uv = q.attributes.uv, pos = q.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getZ(i) / 8 + .5, pos.getY(i) / 8 + .5); P.push(['Maskownica', mesh(q, M.mesh), [-2.4, 0, 0], .8]); }
  // 3. przegroda z otworami: płyta, w której siedzi przetwornik
  { const s = new THREE.Shape(); s.absellipse(0, 0, 4.35, 4.35 * OVAL, 0, Math.PI * 2); const hole = new THREE.Path(); hole.absellipse(0, 0, 2.25, 2.25, 0, Math.PI * 2, true); s.holes.push(hole); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, h = new THREE.Path(); h.absarc(Math.cos(a) * 3.25, Math.sin(a) * 3.25 * OVAL, .24, 0, Math.PI * 2, true); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth: .26, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2, curveSegments: 48 }); g.rotateY(Math.PI / 2); const plate = mesh(g, M.plasticBlack); plate.position.x = 10.42; P.push(['Przegroda', plate, [.8, 0, 0], .7]); }
  // 4. śruby przegrody (4 szt.)
  { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, y = Math.sin(a) * 3.9 * OVAL, z = Math.cos(a) * 3.9, head = new THREE.CylinderGeometry(.22, .22, .12, 20); head.rotateZ(Math.PI / 2); head.translate(10.33, y, z); const shaft = new THREE.CylinderGeometry(.09, .09, .7, 10); shaft.rotateZ(Math.PI / 2); shaft.translate(10.7, y, z); const cross = new THREE.BoxGeometry(.02, .26, .05); cross.translate(10.27, y, z); const cross2 = cross.clone(); cross2.rotateX(Math.PI / 2); cross2.translate(0, 0, 0); g.add(mesh(mergeGeometries([head, shaft]), M.screw)); }
    P.push(['Śruby', g, [1.6, 0, 0], .75]); }
  // 5. membrana: stożek z kopułką i zawieszeniem
  { const g = new THREE.Group(), prof = []; for (let i = 0; i <= 48; i++) { const rr = .76 + (1.24 * i) / 48; prof.push([rr, 10.62 + (rr - .76) * .245 + Math.sin(i * .9) * .012 * Math.min(1, i / 6)]); } g.add(mesh(lathe(prof, 128, 1), M.diaphragm)); g.add(mesh(lathe([[0, 10.5], [.35, 10.53], [.62, 10.58], [.78, 10.63]], 64, 1), M.dome)); g.add(mesh(lathe(ringProfile(2.16, 10.92, .17, .1, 2, 32).slice(0, 17), 96, 1), M.surround));
    for (const a of [1.25, 1.9]) { const c = new THREE.CatmullRomCurve3([[10.72, .8], [10.62, 1.4], [10.8, 2.05], [10.98, 2.38]].map(([x, rr]) => new THREE.Vector3(x, Math.sin(a) * rr, Math.cos(a) * rr))); g.add(mesh(new THREE.TubeGeometry(c, 24, .022, 6), M.gold)); }
    P.push(['Membrana', g, [4.4, 0, 0], .55]); }
  // 6. kosz przetwornika: pierścień, szprychy, tylna obejma
  { const list = [new THREE.TorusGeometry(2.32, .09, 10, 96).rotateY(Math.PI / 2).translate(10.95, 0, 0), new THREE.TorusGeometry(1.32, .08, 10, 64).rotateY(Math.PI / 2).translate(11.75, 0, 0)]; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, b = new THREE.BoxGeometry(1.05, .12, .26); b.rotateZ(-.95); b.translate(11.35, 1.82, 0); b.rotateX(a); list.push(b); } const g = new THREE.Group(); g.add(mesh(mergeGeometries(list), M.aluDark)); for (const a of [1.25, 1.9]) { const t = new THREE.BoxGeometry(.06, .22, .34); t.translate(10.98, 0, 0); const tm = mesh(t, M.gold); tm.position.set(0, Math.sin(a) * 2.46, Math.cos(a) * 2.46); tm.position.x = 0; tm.rotation.x = -a + Math.PI / 2; g.add(tm); } P.push(['Kosz', g, [7.0, 0, 0], .45]); }
  // 7. cewka drgająca: miedziane uzwojenie na karkasie
  P.push(['Cewka', mesh(lathe([[.72, 10.95], [.72, 11.5], [.66, 11.5], [.66, 10.95]], 64, 1), M.copper), [9.4, 0, 0], .4]);
  // 8. magnes neodymowy z nabiegunnikiem
  { const g = new THREE.Group(); g.add(mesh(lathe([[.6, 11.25], [1.18, 11.25], [1.2, 11.3], [1.2, 12.0], [1.15, 12.05], [0, 12.05], [0, 11.9], [.6, 11.9]], 96, 1), M.nickel)); g.add(mesh(lathe([[0, 11.05], [.6, 11.05], [.6, 11.9], [0, 11.9]], 48, 1), M.steel)); g.add(mesh(lathe([[0, 12.06], [.95, 12.06], [.95, 12.12], [0, 12.12]], 48, 1), M.fabric)); P.push(['Magnes', g, [11.6, 0, 0], .35]); }
  // 9. płytka elektroniki: laminat z krawędzią FR4, elementy na swoich polach (ten sam LAYOUT co tekstura), części tego samego materiału scalone w jedną siatkę
  { const g = new THREE.Group(), s = new THREE.Shape(); s.absellipse(0, 0, 3.1, 3.1 * OVAL, 0, Math.PI * 2); for (const [z, y] of HOLES) { const h = new THREE.Path(); h.absarc(-z, y, .15, 0, Math.PI * 2, true); s.holes.push(h); }
    const b = new THREE.ExtrudeGeometry(s, { depth: .12, bevelEnabled: false, curveSegments: 96 }); b.rotateY(Math.PI / 2); const uv = b.attributes.uv, pos = b.attributes.position; for (let i = 0; i < b.groups[0].count; i++) uv.setXY(i, -pos.getZ(i) / PCB_S + .5, pos.getY(i) / (PCB_S * OVAL) + .5);
    const board = mesh(b, [M.pcb, M.fr4]); board.position.x = 12.45; g.add(board); const X0 = 12.57, bins = new Map(), put = (geo, mat) => { if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(geo.index ? geo.toNonIndexed() : geo); };
    const box = (t, h, w, x, y, z, mat, r = .01) => { const q = new RoundedBoxGeometry(t, h, w, 2, Math.min(r, t / 2.2, h / 2.2, w / 2.2)); q.translate(x + t / 2, y, z); put(q, mat); };
    const top = (c, w, h, x, mat) => { const p = new THREE.PlaneGeometry(w, h); p.rotateY(Math.PI / 2); p.translate(x, c.y, c.z); put(p, mat); };
    for (const c of LAYOUT) {
      if (c.kind === 'qfn') { box(c.t, c.h, c.w, X0, c.y, c.z, M.chip, .02); top(c, c.w - .04, c.h - .04, X0 + c.t + .001, new THREE.MeshPhysicalMaterial({ map: markTex(c.mark, c.w, c.h), roughness: .55 }));
        // cynowe połączenia lutowane wzdłuż boków
        const n = Math.round(c.w / .1); for (let i = 0; i < n; i++) { const o = -c.w / 2 + (i + .5) * (c.w / n); box(.018, .05, .07, X0, c.y + o, c.z + c.w / 2 + .03, M.tin, .008); box(.018, .05, .07, X0, c.y + o, c.z - c.w / 2 - .03, M.tin, .008); box(.018, .07, .05, X0, c.y + c.h / 2 + .03, c.z + o, M.tin, .008); box(.018, .07, .05, X0, c.y - c.h / 2 - .03, c.z + o, M.tin, .008); } }
      else if (c.kind === 'soic') { box(c.t, c.h, c.w, X0 + .03, c.y, c.z, M.chip, .02); top(c, c.w - .04, c.h - .04, X0 + .03 + c.t + .001, new THREE.MeshPhysicalMaterial({ map: markTex(c.mark, c.w, c.h), roughness: .55 }));
        // nóżki w kształcie mewiego skrzydła: wyjście z boku obudowy, zagięcie w dół, stopka na polu
        for (let i = 0; i < 4; i++) for (const sy of [1, -1]) { const o = -c.w / 2 + (i + .5) * (c.w / 4); box(.025, .08, .045, X0 + .08, c.y + sy * (c.h / 2 + .04), c.z + o, M.tin, .006); box(.07, .025, .045, X0 + .02, c.y + sy * (c.h / 2 + .085), c.z + o, M.tin, .006); box(.02, .09, .05, X0, c.y + sy * (c.h / 2 + .13), c.z + o, M.tin, .006); } }
      else if (c.kind === 'can') { box(c.t, c.h, c.w, X0, c.y, c.z, M.tin, .015); top(c, c.w - .03, c.h - .03, X0 + c.t + .001, M.canLid); }
      else if (c.kind === 'xtal') { box(.03, c.h, c.w, X0, c.y, c.z, M.ceramic, .01); box(c.t - .03, c.h - .04, c.w - .04, X0 + .03, c.y, c.z, M.steel, .015); top(c, c.w - .08, c.h - .08, X0 + c.t + .001, new THREE.MeshPhysicalMaterial({ map: markTex(c.mark, c.w, c.h, '#c4c7ca', '#8a8d90'), metalness: .9, roughness: .3 })); }
      else if (c.kind === 'ind') { box(c.t, c.h, c.w, X0, c.y, c.z, M.ferrite, .04); top(c, c.w - .08, c.h - .08, X0 + c.t + .001, new THREE.MeshPhysicalMaterial({ map: markTex(c.mark, c.w, c.h, '#3b3c3e', '#8b8d90'), roughness: .75 })); }
      else if (c.kind === 'ant') { box(c.t, c.h, c.w - .16, X0, c.y, c.z, M.ceramic, .01); for (const sz of [-1, 1]) box(c.t + .005, c.h + .005, .09, X0, c.y, c.z + sz * (c.w / 2 - .05), M.tin, .01); }
      else if (c.kind === 'jst') { box(c.t, c.h, c.w, X0, c.y, c.z, M.housing, .02); box(.2, c.h - .12, c.w - .14, X0 + .12, c.y - .02, c.z, M.plasticBlack, .01); for (const sz of [-1, 1]) box(.03, .12, .14, X0, c.y, c.z + sz * c.w / 2, M.tin, .008); }
      else if (c.kind === 'fpc') { box(c.t, c.h, c.w, X0, c.y, c.z, M.plasticBlack, .015); box(.04, .12, c.w + .04, X0 + c.t, c.y + .06, c.z, M.housing, .01); for (const sz of [-1, 1]) box(.03, .2, .08, X0, c.y, c.z + sz * (c.w / 2 + .05), M.tin, .008);
        // taśma: wchodzi do złącza od dołu, biegnie po płytce i zawija do muszli (przyciski)
        const cv = new THREE.CatmullRomCurve3([[X0 + .05, c.y - .05], [X0 + .05, -2.6], [X0 + .1, -3.05], [X0 + .45, -3.34], [X0 + 1.0, -3.42], [X0 + 1.4, -3.35]].map(([x, y]) => new THREE.Vector3(x, y, c.z))); g.add(mesh(sweep(cv, rrect(.014, .52, .005, 3), 90), M.flex)); }
      else if (c.kind === 'usb') { box(c.t, c.h, c.w, X0, c.y, c.z, M.steel, .12); box(.2, .2, c.w - .2, X0 + .1, c.y - .19, c.z, M.plasticBlack, .06); for (const sz of [-1, 1]) { box(.025, .2, .08, X0, -3.15, sz * .53, M.tin, .008); box(.025, .14, .08, X0, -3.45, sz * .53, M.tin, .008); } for (let i = 0; i < 12; i++) box(.015, .06, .022, X0, -2.97, -.275 + i * .05, M.tin, .006); } }
    // rezystory (czarne) i kondensatory (brązowe) 0402 z cynowymi końcówkami
    for (const p of PASS) { const L = .1, W = .05, T2 = .035, along = (d) => (p.r ? [p.y + d, p.z] : [p.y, p.z + d]); const [by, bz] = along(0); const bw = p.r ? [L - .04, W] : [W, L - .04]; box(T2, bw[0], bw[1], X0, by, bz, p.res ? M.resBody : M.capBody, .006); for (const d of [-1, 1]) { const [ey, ez] = along(d * (L / 2 - .01)); box(T2 + .003, p.r ? .022 : W + .004, p.r ? W + .004 : .022, X0, ey, ez, M.tin, .006); } }
    for (const [mat, list] of bins) g.add(mesh(mergeGeometries(list.map((q) => { q.deleteAttribute('uv1'); return q; })), mat));
    P.push(['Płytka elektroniki', g, [14.6, 0, 0], .25]); }
  // 10. akumulator (tylko prawa muszla), z przewodami
  if (withBattery) { const g = new THREE.Group(), b = new RoundedBoxGeometry(.55, 2.2, 3.4, 3, .1), uv = b.attributes.uv; const o = mesh(b, [M.battery, M.battery, M.battery, M.battery, M.battery, M.battery][0]); o.position.set(13.0, .9, 0); g.add(o);
    const w1 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(13.0, -.25, .4), new THREE.Vector3(12.9, -.9, .7), new THREE.Vector3(12.75, -1.3, 1.2)]), 16, .05, 8); g.add(mesh(w1, M.wireR)); const w2 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(13.0, -.25, .1), new THREE.Vector3(12.9, -.95, .3), new THREE.Vector3(12.75, -1.35, .8)]), 16, .05, 8); g.add(mesh(w2, M.wireK));
    P.push(['Akumulator', g, [17.6, 0, 0], .18]); }
  // 11. muszla: obudowa z tworzywa w dotyku miękkiego
  { const outer = [[4.55, 10.45], [4.64, 11.2], [4.62, 12.2], [4.42, 13.15], [4.18, 13.62]], inner = outer.slice().reverse().map(([r, x]) => [r - .22, x]); const g = new THREE.Group(); g.add(mesh(lathe([...outer, ...inner, outer[0]], 160), M.plastic));
    // przedmiot na powierzchni muszli: kąt a wokół osi, x wzdłuż osi; lokalna oś Y wzdłuż osi muszli, Z na zewnątrz
    const onShell = (geo, mat, a, x, rr = 4.63) => { const o = mesh(geo, mat), n = new THREE.Vector3(0, Math.sin(a) / OVAL, Math.cos(a)).normalize(); o.position.set(x, Math.sin(a) * rr * OVAL, Math.cos(a) * rr); o.up.set(1, 0, 0); o.lookAt(o.position.clone().add(n)); g.add(o); return o; };
    if (withBattery) { [-2.05, -2.32, -2.59].forEach((a, i) => onShell(new RoundedBoxGeometry(.32, i === 1 ? .55 : .75, .2, 3, .09), M.aluLine, a, 12.0)); onShell(new THREE.SphereGeometry(.06, 16, 12), M.led, -1.8, 11.95, 4.66); onShell(new RoundedBoxGeometry(.24, .92, .3, 2, .1), M.plasticBlack, -Math.PI / 2, 12.55, 4.58); }
    for (const a of [.55, .62]) onShell(new THREE.CylinderGeometry(.05, .05, .1, 12).rotateX(Math.PI / 2), M.plasticBlack, a, 12.9, 4.5);
    for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i * Math.PI * 2) / 3, sc = new THREE.CylinderGeometry(.13, .13, .08, 16); sc.rotateZ(Math.PI / 2); sc.translate(13.54, Math.sin(a) * 3.75 * OVAL, Math.cos(a) * 3.75); g.add(mesh(sc, M.screw)); }
    P.push(['Muszla', g, [21.0, 0, 0], .12]); }
  // 12. pierścień ozdobny z aluminium na krawędzi muszli
  P.push(['Pierścień', mesh(new THREE.TorusGeometry(4.16, .07, 12, 160).rotateY(Math.PI / 2).scale(1, OVAL, 1).translate(13.63, 0, 0), M.steel), [23.2, 0, 0], .08]);
  // 13. pokrywa: szczotkowane aluminium, lekko wypukła, z fazą na krawędzi
  { const g = new THREE.Group(); const dome = []; for (let i = 0; i <= 40; i++) { const r = .002 + 3.848 * i / 40; dome.push([r, 14.08 - .22 * (r / 3.85) ** 2]); }
    // gładkie wektory styczne zapisane w geometrii: kierunek rys liczony z nich, a nie osobno na każdym trójkącie (inaczej środek rozpada się na kratkę)
    const cg = lathe([...dome, [4.06, 13.74], [4.1, 13.64], [.002, 13.64]], 320); cg.computeTangents(); g.add(mesh(cg, M.alu)); g.add(mesh(lathe([[3.86, 13.866], [4.065, 13.746]], 160), M.polish)); P.push(['Pokrywa', g, [25.6, 0, 0], 0]); }
  // 14. widły: aluminiowy łuk nad muszlą z przegubami po bokach
  { const g = new THREE.Group(), c = new THREE.CatmullRomCurve3([[-4.9, 0], [-4.95, 2.6], [-4.0, 5.2], [-1.9, 6.55], [0, 6.85], [1.9, 6.55], [4.0, 5.2], [4.95, 2.6], [4.9, 0]].map(([z, y]) => new THREE.Vector3(12.05, y, z))); g.add(mesh(sweep(c, rrect(.62, .32, .14), 140, new THREE.Vector3(1, 0, 0)), M.aluLine));
    // przeguby: zaokrąglona piasta na końcu widły, polerowany kapsel z gniazdem sześciokątnym, ciemna podkładka ślizgowa między widłą a muszlą
    for (const sz of [-1, 1]) { const axis = (geo) => { geo.rotateX(sz * Math.PI / 2); return geo; };
      const boss = axis(new THREE.LatheGeometry([[.001, -.2], [.36, -.2], [.42, -.15], [.43, 0], [.42, .15], [.36, .2], [.001, .2]].map(([a, b]) => new THREE.Vector2(a, b)), 48)); boss.computeVertexNormals(); boss.translate(12.05, 0, sz * 4.98); g.add(mesh(boss, M.aluLine));
      const cap = axis(new THREE.LatheGeometry([[.001, .202], [.2, .202], [.235, .19], [.25, .17]].map(([a, b]) => new THREE.Vector2(a, b)), 48)); cap.translate(12.05, 0, sz * 4.98); g.add(mesh(cap, M.polish));
      const hex = axis(new THREE.CylinderGeometry(.075, .075, .03, 6)); hex.translate(12.05, 0, sz * 5.19); g.add(mesh(hex, M.plasticBlack));
      const washer = axis(new THREE.CylinderGeometry(.47, .47, .1, 48)); washer.translate(12.05, 0, sz * 4.72); g.add(mesh(washer, M.plasticBlack)); }
    // piasta na szczycie widły: tu wchodzi trzpień suwaka, ciemna tuleja prowadząca na wierzchu
    { const hub = new RoundedBoxGeometry(.56, .62, 1.3, 3, .16); hub.translate(12.05, 6.92, 0); g.add(mesh(hub, M.aluLine)); const sleeve = new RoundedBoxGeometry(.34, .12, 1.12, 2, .04); sleeve.translate(12.05, 7.27, 0); g.add(mesh(sleeve, M.plasticBlack)); }
    P.push(['Widły', g, [12.0, 5.0, 0], .3]); }
  return P;
}
const R = buildCup(true), L = buildCup(false);
for (const [n, o, off, d] of R) right.add(part(n, o, off, d, 1));
for (const [n, o, off, d] of L) left.add(part(n, o, off, d, -1));
left.scale.x = -1;

// ---------- pałąk: stalowa sprężyna, wierzch w skórze, poduszka pod spodem, suwaki z regulacją ----------
const arc = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * Math.PI; return new THREE.Vector3(12.05 * Math.cos(t), 10.6 + 9.4 * Math.sin(t), 0); }));
const arcIn = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const t = .42 + (i / 24) * (Math.PI - .84); return new THREE.Vector3(11.2 * Math.cos(t), 10.6 + 8.55 * Math.sin(t), 0); }));
band.add(part('Pałąk: obicie', (() => { const g = new THREE.Group(); g.add(mesh(sweep(arc, puff(3.3, .62).map(([a, b]) => [b, a]), 220), M.leatherBand)); g.add(stitchesCurve(arc, 1.5, 120, new THREE.Vector3(0, 0, 1), -.12), stitchesCurve(arc, -1.5, 120, new THREE.Vector3(0, 0, 1), -.12)); return g; })(), [0, 7.5, 0], .2, 0));
band.add(part('Przewód wewnętrzny', (() => { const pts = [new THREE.Vector3(12.05, 6.9, .45), new THREE.Vector3(12.05, 9.2, .85)]; for (let i = 1; i < 24; i++) { const t = (i / 24) * Math.PI; pts.push(new THREE.Vector3(12.05 * Math.cos(t), 10.6 + 9.4 * Math.sin(t), .85)); } pts.push(new THREE.Vector3(-12.05, 9.2, .85), new THREE.Vector3(-12.05, 6.9, .45)); return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 300, .09, 10), M.wireK); })(), [0, 5.85, 0], .25, 0));
band.add(part('Pałąk: sprężyna', mesh(sweep(arc, rrect(.13, 2.7, .05).map(([a, b]) => [a, b]), 220), M.steel), [0, 4.2, 0], .3, 0));
band.add(part('Pałąk: poduszka', (() => { const g = new THREE.Group(); const taper = (t) => { const e = Math.sqrt(Math.max(0, 1 - (Math.max(0, .1 - Math.min(t, 1 - t)) / .1) ** 2)); return [.12 + .88 * e, .1 + .9 * e]; }; g.add(mesh(sweep(arcIn, puff(2.5, .95).map(([a, b]) => [b, a]), 240, new THREE.Vector3(0, 0, 1), taper), M.fabric)); return g; })(), [0, -2.6, 0], .4, 0));
for (const s of [1, -1]) {
  const g = new THREE.Group(), steel = new THREE.BoxGeometry(.16, 4.1, .95); steel.translate(12.05 * s, 8.75, 0); g.add(mesh(steel, M.steel));
  for (let i = 0; i < 8; i++) { const tick = new THREE.BoxGeometry(.03, .03, .45); tick.translate(12.05 * s + .085 * s, 7.4 + i * .42, 0); g.add(mesh(tick, M.screw)); }
  const block = new RoundedBoxGeometry(1.05, 1.25, 1.5, 3, .22); block.translate(12.05 * s, 10.65, 0); g.add(mesh(block, M.aluDark));
  band.add(part(s > 0 ? 'Suwak regulacji' : 'Suwak regulacji (L)', g, [7 * s, 2.2, 0], .35, s));
}

// ---------- rozkładanie: sprężyste dojście do celu, części z zewnątrz ruszają pierwsze ----------
let want = 0, cur = 0, vel = 0;
const setWant = (v) => { want = Math.max(0, Math.min(1, v)); };
const ease = (x) => (x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
function place() { for (const p of parts) { const { off, delay } = p.userData, k = ease(Math.min(1, Math.max(0, (cur * 1.35 - delay * .35)))); p.position.copy(off).multiplyScalar(k); } }

// ---------- podziałka na dole (jak w Skate explode): kreski z jednej linii bazowej, garb w miejscu, gdzie jesteś; licznik jak drogomierz ----------
const STEPS = ['Złożone', 'Rozłożone'], tml = document.querySelector('.tml'), tRail = tml.querySelector('.tml-rail'), tDots = tml.querySelector('.tml-dots'), tTip = tml.querySelector('.tml-tip'), tBack = tml.querySelector('.tml-back'), tCount = tml.querySelector('.tml-count'), tDigits = [...tml.querySelectorAll('.tml-dg')];
const NS = STEPS.length - 1; let tBars = [], tNow = -1, tDrag = null;
{ let html = ''; for (let k = 0; k <= NS; k++) { html += `<i class="step" style="--k:${(k / NS).toFixed(4)}"></i>`; if (k < NS) for (let m = 1; m < 16; m++) html += `<i style="--k:${((k + m / 16) / NS).toFixed(4)}"></i>`; } tDots.innerHTML = html; tBars = [...tDots.children].map((el) => ({ el, pos: parseFloat(el.style.getPropertyValue('--k')) * NS, h: 0 })); }
function countTo(now) { const txt = String(now).padStart(2, '0'), up = tNow < 0 || now >= tNow;
  tDigits.forEach((dg, k) => { const c = dg.lastElementChild; if (c && c.textContent === txt[k] && !c.classList.contains('out')) return; if (tNow < 0) { dg.innerHTML = `<i>${txt[k]}</i>`; return; }
    dg.querySelectorAll('i').forEach((o) => { o.classList.remove('in'); o.classList.add('out'); setTimeout(() => o.remove(), 400); }); const ni = document.createElement('i'); ni.className = 'in'; ni.textContent = txt[k]; dg.style.setProperty('--d', up ? '1' : '-1'); dg.appendChild(ni); });
  tNow = now; }
const tipAt = (k) => { tTip.textContent = STEPS[k]; tTip.style.setProperty('--tk', (k / NS).toFixed(4)); tTip.classList.add('on'); }, tipOff = () => tTip.classList.remove('on');
const railAt = (e) => { const r = tRail.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))) * NS; };
tRail.addEventListener('pointerdown', (e) => { e.preventDefault(); tRail.setPointerCapture(e.pointerId); tDrag = { v: railAt(e) }; setWant(tDrag.v / NS); tipAt(Math.round(tDrag.v)); });
tRail.addEventListener('pointermove', (e) => { const v = railAt(e); if (tDrag) { tDrag.v = v; setWant(v / NS); tipAt(Math.round(v)); return; } const k = Math.round(v); if (Math.abs(v - k) < .3) tipAt(k); else tipOff(); });
const railUp = () => { if (!tDrag) return; setWant(Math.round(tDrag.v) / NS); tDrag = null; tipOff(); };
tRail.addEventListener('pointerup', railUp); tRail.addEventListener('pointercancel', railUp); tRail.addEventListener('pointerleave', () => { if (!tDrag) tipOff(); });
tRail.addEventListener('keydown', (e) => { if (['ArrowRight', 'ArrowDown'].includes(e.key)) { e.preventDefault(); setWant(1); } if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); setWant(0); } });
tBack.addEventListener('click', () => setWant(0));
// przewinięcie nad podziałką rozkłada (w dół) albo składa (w górę); gdy kółko stanie, dosuwa do najbliższego kroku
let wheelT = 0; tml.addEventListener('wheel', (e) => { e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; setWant(want + d / (320 * NS)); tipAt(Math.round(want * NS)); clearTimeout(wheelT); wheelT = setTimeout(() => { setWant(Math.round(want * NS + (want * NS % 1 > .08 && want > cur ? .42 : 0)) / NS); tipOff(); }, 260); }, { passive: false });
function placeTimeline(dt) { const sh = cur * NS, now = Math.round(want * NS);
  for (const b of tBars) { const d = b.pos - sh, target = 13 * Math.exp(-(d * d) / (2 * .22 * .22)); b.h += (target - b.h) * (1 - Math.exp(-dt * (target > b.h ? 22 : 9))); b.el.style.height = (5 + b.h).toFixed(1) + 'px'; b.el.classList.toggle('past', b.pos <= sh + .02); }
  if (now !== tNow) { countTo(now); tRail.setAttribute('aria-valuenow', String(now)); tRail.setAttribute('aria-valuetext', STEPS[now]); }
  tBack.classList.toggle('off', want < .5); }
tml.querySelector('.tml-count em').textContent = '/ ' + String(NS).padStart(2, '0');

// ---------- podpisy jak w Skate explode: wszystkie ukryte, pokazuje się tylko część pod kursorem ----------
// linia odniesienia wyrasta z punktu, w który trafił kursor, łamie się i biegnie poziomo do nazwy w kolumnie z boku; nazwa wsuwa się lekko od dołu
const tagged = parts.filter((p) => p.userData.side >= 0 && !p.userData.name.includes('(L)')), labelsEl = document.getElementById('labels'), leaders = document.getElementById('leaders');
const labs = new Map(tagged.map((p, i) => { const el = document.createElement('div'); el.className = 'lab'; el.innerHTML = `<i>${String(i + 1).padStart(2, '0')}</i><span>${p.userData.name}</span>`; labelsEl.appendChild(el); return [p, { el, a: 0, x: 0, y: 0, ax: 0, ay: 0, left: true }]; }));
const hotAt = new THREE.Vector3(), allBox = new THREE.Box3(), partBox = new THREE.Box3(), corner = new THREE.Vector3();
// obrys całych słuchawek na ekranie: kolumny podpisów leżą poza nim, więc nazwa nigdy nie zasłania modelu
function modelSpan(W) { allBox.makeEmpty(); for (const p of parts) allBox.union(partBox.setFromObject(p)); let a = W, b = 0; for (let i = 0; i < 8; i++) { corner.set(i & 1 ? allBox.max.x : allBox.min.x, i & 2 ? allBox.max.y : allBox.min.y, i & 4 ? allBox.max.z : allBox.min.z).project(camera); if (corner.z > 1) continue; const x = (corner.x * .5 + .5) * W; a = Math.min(a, x); b = Math.max(b, x); } return [a, b]; }
function drawTags(dt) { let svg = '', span = null; const W = innerWidth, H = innerHeight;
  for (const [p, L] of labs) { const on = hot === p && !focusOn ? 1 : 0; L.a += (on - L.a) * (1 - Math.exp(-dt * (on ? 14 : 18))); if (L.a < .01 && !on) { L.a = 0; if (L.el.style.opacity !== '0') L.el.style.opacity = 0; continue; }
    if (on) { span = span || modelSpan(W); const w = hotObj.localToWorld(hotAt.clone()).project(camera); if (w.z < 1) { L.ax = (w.x * .5 + .5) * W; L.ay = (-w.y * .5 + .5) * H; L.left = L.ax < (span[0] + span[1]) / 2; L.span = span; } }
    const isL = L.left, lw = L.el.offsetWidth, sp = L.span || [W * .3, W * .7], near = isL ? Math.max(20 + lw, Math.min(L.ax - 60, sp[0] - 24)) : Math.min(W - 20 - lw, Math.max(L.ax + 60, sp[1] + 24));
    const colX = isL ? near - lw : near, ly = Math.max(70, Math.min(H - 120, L.ay - 46)), elbow = isL ? near + 36 : near - 36, a = L.a;
    L.el.classList.toggle('r', !isL); L.el.style.left = colX + 'px'; L.el.style.top = ly + 'px'; L.el.style.opacity = Math.min(1, a * 1.3);
    L.el.style.translate = `0 calc(-50% + ${(1 - a) * 6}px)`;
    const k = Math.min(1, a * 1.6), ex = L.ax + (elbow - L.ax) * k, ey = L.ay + (ly - L.ay) * k, edge = near, hx = elbow + (edge - elbow) * Math.max(0, a * 1.6 - .6);
    svg += `<polyline points="${a > .62 ? `${hx.toFixed(1)},${ly.toFixed(1)} ` : ''}${ex.toFixed(1)},${ey.toFixed(1)} ${L.ax.toFixed(1)},${L.ay.toFixed(1)}" opacity="${Math.min(1, a * 1.4).toFixed(3)}"/><circle cx="${L.ax.toFixed(1)}" cy="${L.ay.toFixed(1)}" r="${(2 * Math.min(1, a * 2)).toFixed(2)}"/>`; }
  if (leaders._s !== svg) { leaders.innerHTML = svg; leaders._s = svg; } }

// ---------- najechanie: część pod kursorem (lewa muszla wskazuje swój odpowiednik z prawej), punkt trafienia zapamiętany w układzie części ----------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hot = null, hotObj = null;
renderer.domElement.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera); const hit = ray.intersectObjects(parts, true)[0]; let p = hit ? hit.object : null; while (p && !parts.includes(p)) p = p.parent;
  const twin = p ? (p.userData.side >= 0 && !p.userData.name.includes('(L)') ? p : tagged.find((t) => t.userData.name === p.userData.name.replace(' (L)', '')) || null) : null;
  if (twin && hit) { hotObj = p; hotAt.copy(p.worldToLocal(hit.point.clone())); } hot = twin; renderer.domElement.style.cursor = hot ? 'pointer' : ''; });
renderer.domElement.addEventListener('pointerleave', () => { hot = null; });

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); dofSize(); });
// ---------- ostrość pod prawym przyciskiem: przytrzymanie ustawia płaszczyznę ostrości w punkcie pod kursorem, reszta rozmywa się jak w obiektywie ----------
// scena idzie do bufora z głębią; shader zbiera próbki po spirali, promień rozmycia rośnie z odległością od płaszczyzny ostrości (z bliska płytka głębia, z daleka szersza)
const dofRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
const dofSize = () => { const v = renderer.getDrawingBufferSize(new THREE.Vector2()); dofRT.setSize(v.x, v.y); dofMat.uniforms.res.value.copy(v); };
const dofMat = new THREE.ShaderMaterial({ blending: THREE.NoBlending, depthTest: false, depthWrite: false,
  uniforms: { tColor: { value: dofRT.texture }, tDepth: { value: dofRT.depthTexture }, res: { value: new THREE.Vector2(1, 1) }, near: { value: 1 }, far: { value: 800 }, focus: { value: 50 }, amount: { value: 0 }, maxR: { value: 14 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `#include <packing>
    uniform sampler2D tColor, tDepth; uniform vec2 res; uniform float near, far, focus, amount, maxR; varying vec2 vUv;
    float dist(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }
    float coc(float d) { return clamp(abs(d - focus) / d * 2.6 * amount, 0., 1.) * maxR; }
    void main() { float dC = dist(vUv), cC = coc(dC); vec4 sum = texture2D(tColor, vUv); float wsum = 1.;
      for (int i = 1; i < 56; i++) { float fi = float(i), r = maxR * sqrt(fi / 56.), a = fi * 2.39996; vec2 uv = vUv + vec2(cos(a), sin(a)) * r / res; float dS = dist(uv), cS = coc(dS);
        // próbka liczy się, gdy jej własne rozmycie sięga środka, albo gdy leży za rozmytym środkiem (ostre krawędzie nie rozlewają się na tło)
        float w = clamp(max(cS, dS > dC ? cC : 0.) - r + 1., 0., 1.); sum += texture2D(tColor, uv) * w; wsum += w; }
      vec4 c = sum / wsum; float al = c.a; gl_FragColor = vec4(c.rgb / max(al, 1e-4), al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb *= al; }` });
const dofQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dofMat), dofScene = new THREE.Scene(), dofCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); dofQuad.frustumCulled = false; dofScene.add(dofQuad); dofSize();
let focusOn = false, focusAmt = 0, focusWant = 50, focusCur = 50; const reticle = document.querySelector('.focus');
controls.mouseButtons.RIGHT = null; renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
// głębia punktu pod kursorem (odległość wzdłuż osi kamery, jak w buforze głębi)
const aimFocus = (e) => { const m = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(m, camera); const hit = ray.intersectObjects(parts, true)[0]; if (hit) focusWant = hit.point.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
  reticle.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; };
renderer.domElement.addEventListener('pointerdown', (e) => { if (e.button !== 2) return; focusOn = true; aimFocus(e); if (focusAmt < .05) focusCur = focusWant; reticle.classList.add('on'); renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', (e) => { if (focusOn) aimFocus(e); });
const focusOff = (e) => { if (e.button !== 2 && e.type !== 'pointercancel') return; focusOn = false; reticle.classList.remove('on'); };
renderer.domElement.addEventListener('pointerup', focusOff); renderer.domElement.addEventListener('pointercancel', focusOff);
// ---------- zoom kółkiem w punkt pod kursorem: kamera i środek obrotu zbliżają się do trafionej powierzchni, ten punkt zostaje pod kursorem ----------
// (OrbitControls dostaje tylko obrót i gest szczypania; kółko przejmujemy wcześniej, w fazie przechwytywania)
let zoomLeft = 0; const zoomAt = new THREE.Vector3();
addEventListener('wheel', (e) => { if (e.target !== renderer.domElement) return; e.preventDefault(); e.stopPropagation(); const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  if (dy < 0) { const m = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(m, camera); const hit = ray.intersectObjects(parts, true)[0]; zoomAt.copy(hit ? hit.point : controls.target); } else zoomAt.copy(controls.target);
  zoomLeft += dy * .0016; }, { capture: true, passive: false });
function zoomStep(dt) { if (Math.abs(zoomLeft) < 1e-4) { zoomLeft = 0; return; } const d = camera.position.distanceTo(controls.target); let k = zoomLeft * (1 - Math.exp(-dt * 14)); zoomLeft -= k;
  const s = Math.min(controls.maxDistance / d, Math.max(controls.minDistance / d, Math.exp(k))); if (Math.abs(s - 1) < 1e-5) { zoomLeft = 0; return; }
  camera.position.sub(zoomAt).multiplyScalar(s).add(zoomAt); controls.target.sub(zoomAt).multiplyScalar(s).add(zoomAt); }
// klatka: bez ostrości zwykły render; z ostrością scena do bufora i rozmycie na ekran
function renderFrame(dt) { zoomStep(dt); focusAmt += ((focusOn ? 1 : 0) - focusAmt) * (1 - Math.exp(-dt * 7)); if (focusAmt < .002 && !focusOn) focusAmt = 0; focusCur += (focusWant - focusCur) * (1 - Math.exp(-dt * 9));
  if (!focusAmt) { renderer.render(scene, camera); return; }
  const u = dofMat.uniforms; u.near.value = camera.near; u.far.value = camera.far; u.focus.value = focusCur; u.amount.value = focusAmt; u.maxR.value = 14 * renderer.getPixelRatio();
  renderer.setRenderTarget(dofRT); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(dofScene, dofCam); }
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => { const dt = Math.min(.05, clock.getDelta());
  // bliska płaszczyzna cięcia skaluje się z odległością: z bliska widać detal, z daleka nie migocze
  { const near = Math.max(.02, Math.min(1, camera.position.distanceTo(controls.target) * .008)); if (Math.abs(camera.near - near) > near * .1) { camera.near = near; camera.updateProjectionMatrix(); } } vel += (want - cur) * 38 * dt; vel *= Math.exp(-9 * dt); cur += vel * dt; if (Math.abs(want - cur) < .0005 && Math.abs(vel) < .001) { cur = want; vel = 0; } place(); controls.update(); renderFrame(dt); drawTags(dt); placeTimeline(dt); });
document.documentElement.classList.add('ready');
// pierwszy pokaz: chwilę złożone, potem rozkładają się same (bez ruchu kamery)
const q = new URLSearchParams(location.search);
// ?thumb=1: okładka kafla w labie (470×330): bez kontrolek, złożone słuchawki z bliska, muszla z pokrywą i skórą
if (q.has('thumb')) { document.body.classList.add('bare'); setWant(0); camera.position.set(36, 11, 40); controls.target.set(2.5, 4.2, 0); controls.update(); }
else if (q.has('ex')) setWant(+q.get('ex')); else setTimeout(() => setWant(1), 1400);
window.VIEW = { camera, controls, scene, renderer, parts, setWant, ray, focus: (x, y, on = true) => { if (on) { focusOn = true; aimFocus({ clientX: x, clientY: y }); focusCur = focusWant; focusAmt = .999; } else focusOn = false; }, get cur() { return cur; } };
