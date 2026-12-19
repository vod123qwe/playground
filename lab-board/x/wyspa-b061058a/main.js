// Okolica 3D · prawdziwa okolica z OpenStreetMap jako wysepka w klimacie Townscapera, render cieplejszy jak w Simsach.
// Światło: niebo z HDRI (Poly Haven, CC0) jako otoczenie + złote słońce. Domy: ściana w kolorze, białe ramy okien, okiennice, drzwi na parterze, dach z okapem i dachówką, kominy.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const S = window.SCENE, R = S.radius, rnd = mulberry(11);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (a) => a[Math.floor(rnd() * a.length)];

// ---------- renderer, kamera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
const PHONE = matchMedia('(pointer: coarse)').matches || innerWidth < 700;   // telefon: mniejsza rozdzielczość i mapa cieni, żeby scena szła płynnie
renderer.setPixelRatio(Math.min(devicePixelRatio, PHONE ? 1.5 : 2)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 5, 40000);
const home = S.buildings[S.home], hc = home ? centroid(home.p) : [0, 0];
const SC = Math.max(1, R / 320), RURAL = S.buildings.length / (Math.PI * (R / 1000) ** 2) < 250;   // większa wyspa: kamera, mgła i zasięgi rosną razem z nią; wieś = mało budynków na km²
const AR = innerWidth / innerHeight, FIT = AR < 1.2 ? Math.max(1, 1.45 / Math.max(.45, AR)) : 1;   // pionowy ekran: odsuń kamerę, żeby wyspa mieściła się w szerokości
camera.position.set(-520 * SC * FIT, 520 * SC * FIT, 720 * SC * FIT);
const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, -10, 0); controls.enableDamping = true; controls.maxPolarAngle = 1.32; controls.minDistance = 40; controls.maxDistance = 1800 * SC * FIT;   // limit oddalenia rośnie z FIT, inaczej na telefonie kamera nie odsunie się na tyle, żeby zmieścić wyspę controls.update();

// ---------- niebo: gradient w tle, HDRI tylko jako światło otoczenia i odbicia ----------
const skyTex = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#86bfe4'); gr.addColorStop(.5, '#bcdde8'); gr.addColorStop(.62, '#cfe3e6'); gr.addColorStop(1, '#cfe3e6'); g.fillStyle = gr; g.fillRect(0, 0, 4, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
scene.background = skyTex; scene.fog = new THREE.Fog('#cfe3e6', 1600 * SC * FIT, 5200 * SC * FIT);   // mgła w kolorze nieba przy horyzoncie: morze rozpływa się w niebo bez pasa
// zapas, gdy pliku nieba nie ma (np. w artefakcie Claude, który nie serwuje .hdr): wbudowane, miękkie światło otoczenia z three.js
const roomEnv = () => { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .35; pm.dispose(); window.ENV_READY = 'room'; };
new RGBELoader().load('assets/sky-1k.hdr', (hdr) => { hdr.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; scene.environmentIntensity = .55; hdr.dispose(); pm.dispose(); window.ENV_READY = true; }, undefined, roomEnv);
scene.add(new THREE.HemisphereLight('#cfe4ff', '#e7d6b8', .55));
// złota godzina: słońce nisko z zachodu-południowego zachodu, ciepłe; długie, miękkie cienie
const sun = new THREE.DirectionalLight('#ffd7a3', 3.4); sun.position.set(-520 * SC, 330 * SC, 260 * SC); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(PHONE ? 2048 : 4096, PHONE ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -R - 70, right: R + 70, top: R + 70, bottom: -R - 70, near: 50, far: 1700 * SC }); sun.shadow.bias = -.0003; sun.shadow.normalBias = .5;

// ---------- tekstury rysowane w kodzie ----------
const canvasTex = (w, h, draw, rep = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(rep, rep); return t; };
const noiseFill = (g, w, h, base, amp, n = 2600, rmax = 3) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const v = (rnd() - .5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(60,40,20,${-v})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, .5 + rnd() * rmax, 0, 7); g.fill(); } };
const GRASS = canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#ffffff', .16, 3000, 3), 1 / 18);
const COBBLE = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c9c1b2'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) { const ox = (y % 2) * 16; g.fillStyle = `hsl(36, ${12 + rnd() * 10}%, ${84 + rnd() * 8}%)`; g.beginPath(); g.roundRect(x * 32 + ox - 14, y * 32 + 2, 28, 28, 9); g.fill(); } }, 1 / 3.2);
const PAVE = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d8cfbe'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = `hsl(38, ${18 + rnd() * 10}%, ${88 + rnd() * 6}%)`; g.beginPath(); g.roundRect(x * 64 + 3, y * 64 + 3, 58, 58, 10); g.fill(); } }, 1 / 4);
const QUAY = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#b8ab95'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { const ox = (y % 2) * 26; g.fillStyle = `hsl(35, ${14 + rnd() * 8}%, ${74 + rnd() * 10}%)`; g.beginPath(); g.roundRect(x * 52 + ox - 22, y * 32 + 2, 48, 28, 7); g.fill(); } });
const TILES = canvasTex(64, 64, (g, w, h) => { for (let x = 0; x < 4; x++) { const gr = g.createLinearGradient(x * 16, 0, x * 16 + 16, 0); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.75, '#e1d7cd'); gr.addColorStop(1, '#a08c82'); g.fillStyle = gr; g.fillRect(x * 16, 0, 16, h); } for (let y = 0; y < 2; y++) { g.fillStyle = 'rgba(120,90,80,.35)'; g.fillRect(0, y * 32 + 30, w, 2); } });
// okna i drzwi: atlas 2 × 1 (okno | drzwi); przezroczyste tło = ściana, czerwone pole = okiennice i drzwi (shader podmienia na kolor akcentu)
const ATLAS = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#ff0000'; g.fillRect(18, 30, 16, 62); g.fillRect(94, 30, 16, 62); g.fillStyle = '#ffffff'; g.fillRect(36, 26, 56, 70); g.fillRect(32, 94, 64, 7);
  const gr = g.createLinearGradient(0, 30, 0, 92); gr.addColorStop(0, '#5d7f9c'); gr.addColorStop(1, '#2f4459'); g.fillStyle = gr; g.fillRect(41, 31, 46, 60); g.fillStyle = '#ffffff'; g.fillRect(62, 31, 4, 60); g.fillRect(41, 56, 46, 4); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(44, 34); g.lineTo(58, 34); g.lineTo(44, 52); g.fill();
  g.fillStyle = '#ffffff'; g.fillRect(128 + 38, 30, 52, 98); g.fillStyle = '#ff0000'; g.fillRect(128 + 44, 36, 40, 92); g.fillStyle = '#ffffff'; g.fillRect(128 + 49, 44, 30, 22); g.fillStyle = '#f2d27a'; g.beginPath(); g.arc(128 + 78, 92, 3, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; })();

// ---------- ściany: kolor z atrybutu, okna z atlasu w rytmie komórek (3 m w blokach, 2,8 m w domkach) ----------
const wallMat = new THREE.MeshStandardMaterial({ map: ATLAS, roughness: .88 });
wallMat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 wallColor; attribute vec3 accentColor; attribute vec2 cell; varying vec3 vWall; varying vec3 vAcc; varying vec2 vCell; varying vec2 vW;')
    .replace('#include <uv_vertex>', '#include <uv_vertex>\nvWall = wallColor; vAcc = accentColor; vCell = cell; vW = uv;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWall; varying vec3 vAcc; varying vec2 vCell; varying vec2 vW;')
    .replace('#include <map_fragment>', `
      vec3 base = vWall;
      if (vW.x > -500.0 && vCell.x > 0.0) {
        vec2 q = vW / vCell.x; vec2 f = fract(q); float col = floor(q.x), row = floor(q.y), sd = floor(vCell.y + .5);   // +.5: mod z liczby całkowitej nie może skakać między 0 a 3 (to dawało kropki)
        bool door = vCell.x < 2.9 && row < .5 && mod(col * 7.0 + sd * 13.0 + .5, 5.0) < 1.0;   // drzwi tylko w domkach; w blokach parter ma rzadsze okna
        bool hide = (row < .5 && !door && mod(col + sd + .5, 3.0) < 1.0 && vCell.x > 2.9);
        vec2 t = vec2((door ? .5 : 0.0) + f.x * .5, 1.0 - f.y);
        vec4 tx = textureGrad(map, t, dFdx(q) * vec2(.5, -1.0), dFdy(q) * vec2(.5, -1.0));
        vec3 c = tx.a > .001 ? tx.rgb / tx.a : vec3(0.0); float red = step(.45, c.r - max(c.g, c.b));
        if (!hide) base = mix(base, mix(c, vAcc, red), smoothstep(.1, .9, tx.a));   // płynne mieszanie zamiast progu: bez kropek przy pomniejszeniu
      }
      base *= mix(.86, 1.0, smoothstep(0.0, 1.6, vW.y));
      diffuseColor.rgb *= base;`);
};
const capMat = new THREE.MeshStandardMaterial({ color: '#efe7da', roughness: .95 }), roofMat = new THREE.MeshStandardMaterial({ map: TILES, vertexColors: true, roughness: .78 });
const chimMat = new THREE.MeshStandardMaterial({ color: '#c9765d', roughness: .9 }), shedMat = new THREE.MeshStandardMaterial({ color: '#ede4d3', roughness: .95 });
// paleta jak w Townscaperze: sąsiedzi w podobnej tonacji (rodzina kolorów z siatki 70 m), dom wybiera z rodziny
const PAL = [['#f6b9a0', '#f9d08b', '#f4a69a'], ['#a9d8c6', '#bfe0a5', '#f3e6cf'], ['#a9c9ea', '#c6b7e6', '#f3e6cf'], ['#f7d38d', '#f6b9a0', '#fbe7b8'], ['#f3c4d2', '#c6b7e6', '#a9c9ea']], ACC = ['#5d8a6e', '#4f6f93', '#b55a4b', '#6e5a8f', '#2f7f86', '#c7893c'], ROOF = ['#d76d52', '#c95e4a', '#e0845c', '#d76d52', '#6f8aa3', '#58708a'];
const hue = (x, z) => { const k = Math.floor(x / 70) * 31 + Math.floor(z / 70) * 17; return PAL[((k % PAL.length) + PAL.length) % PAL.length]; };

function centroid(p) { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; }
function obb(p) { let best = null; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(-ang), s = Math.sin(-ang); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { const u = x * c - z * s, v = x * s + z * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); } const A = (x1 - x0) * (z1 - z0); if (!best || A < best.A) best = { A, ang, x0, x1, z0, z1 }; }
  const { ang, x0, x1, z0, z1 } = best, c = Math.cos(ang), s = Math.sin(ang), cu = (x0 + x1) / 2, cv = (z0 + z1) / 2; let L = x1 - x0, W = z1 - z0, a = ang; if (W > L) { [L, W] = [W, L]; a += Math.PI / 2; } return { cx: cu * c - cv * s, cz: cu * s + cv * c, L, W, ang: a }; }

const walls = [], caps = [], roofs = [], chims = [], sheds = [];
function withAttrs(P, U, N, wall, acc, cellW, seed) { const g = new THREE.BufferGeometry(), n = P.length / 3, W = new THREE.Color(wall), A = new THREE.Color(acc), wc = [], ac = [], ce = []; for (let i = 0; i < n; i++) { wc.push(W.r, W.g, W.b); ac.push(A.r, A.g, A.b); ce.push(cellW, seed); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('wallColor', new THREE.Float32BufferAttribute(wc, 3)); g.setAttribute('accentColor', new THREE.Float32BufferAttribute(ac, 3)); g.setAttribute('cell', new THREE.Float32BufferAttribute(ce, 2)); return g; }
// ściany: każdy bok obrysu to prostokąt; UV w metrach, okna wyśrodkowane na ścianie, pionowo od ziemi
function wallGeo(p, h, wall, acc, cellW, seed) { const P = [], U = [], N = [];
  for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length], L = Math.hypot(x2 - x1, z2 - z1); if (L < .05) continue; const nx = (z2 - z1) / L, nz = -(x2 - x1) / L, u0 = -((L / cellW) % 1) * cellW / 2;
    // nawinięcie trójkątów: przód ściany na zewnątrz
    P.push(x1, h, z1, x2, 0, z2, x1, 0, z1, x1, h, z1, x2, h, z2, x2, 0, z2); U.push(u0, h, u0 + L, 0, u0, 0, u0, h, u0 + L, h, u0 + L, 0); for (let k = 0; k < 6; k++) N.push(nx, 0, nz); }
  return withAttrs(P, U, N, wall, acc, cellW, seed); }
// ściany patrzą na zewnątrz, gdy obrys idzie zgodnie z tym, jak liczymy normalne (nx = dz, nz = -dx)
const signedArea = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return a / 2; };
const outward = (p) => (signedArea(p) < 0 ? p.slice().reverse() : p);

// dach dwuspadowy z okapem: przekrój „daszek” wyciągnięty wzdłuż kalenicy, szczyty pod nim w kolorze ściany, czasem komin
function gableRoof(b, wall, acc, roofCol, seed) { const o = obb(b.p), ov = .55, hw = o.W / 2, L = o.L, H = Math.min(4.6, Math.max(1.8, o.W * .45)), t = .32, k = Math.hypot(hw, H) / hw, drop = ov * H / hw;
  // przekrój dachu: górna połać do szczytu + grubość, spód okapu dochodzi dokładnie do ściany na wysokości 0
  const pts = [[-hw - ov, -drop], [-hw - ov, -drop + t * k], [0, H + t * k], [hw + ov, -drop + t * k], [hw + ov, -drop], [0, H]];
  const prof = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(prof, { depth: L + 2 * ov, bevelEnabled: false, UVGenerator: { generateTopUV: (g2, v, a, b2, c) => [a, b2, c].map((i) => new THREE.Vector2(v[i * 3] * 2, v[i * 3 + 1] * 2)), generateSideWallUV: (g2, v, a, b2, c, d) => [a, b2, c, d].map((i) => new THREE.Vector2(Math.hypot(v[i * 3], v[i * 3 + 1] - H) * 2.2, v[i * 3 + 2] * .8)) } });
  g.translate(0, 0, -(L + 2 * ov) / 2); g.rotateY(Math.PI / 2);   // kalenica wzdłuż osi x
  const C = new THREE.Color(roofCol), cols = []; for (let i = 0; i < g.attributes.position.count; i++) cols.push(C.r, C.g, C.b); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.rotateY(-o.ang); g.translate(o.cx, b.h, o.cz); roofs.push(g);
  const c = Math.cos(o.ang), sn = Math.sin(o.ang), px = -sn, pz = c;
  for (const s of [-1, 1]) { const ax = o.cx + c * s * L / 2, az = o.cz + sn * s * L / 2, A = [ax - px * hw, b.h, az - pz * hw], B = [ax + px * hw, b.h, az + pz * hw], T = [ax, b.h + H, az], P = s > 0 ? [...A, ...T, ...B] : [...B, ...T, ...A], nx = c * s, nz = sn * s;
    const tri = withAttrs(P, [-999, 0, -999, 0, -999, 0], [nx, 0, nz, nx, 0, nz, nx, 0, nz], wall, acc, 0, seed); walls.push(tri, withAttrs([...P.slice(6, 9), ...P.slice(3, 6), ...P.slice(0, 3)], [-999, 0, -999, 0, -999, 0], [nx, 0, nz, nx, 0, nz, nx, 0, nz], wall, acc, 0, seed)); }   // obie strony trójkąta, żeby szczyt był widoczny niezależnie od nawinięcia
  if (rnd() < .55) { const along = (rnd() - .5) * L * .6, side = (rnd() < .5 ? -1 : 1) * hw * .35, x = o.cx + c * along + px * side, z = o.cz + sn * along + pz * side, y = b.h + H * (1 - Math.abs(side) / hw); const ch = new THREE.BoxGeometry(.9, 2.4, .9); ch.translate(x, y + .5, z); chims.push(ch); const cap = new THREE.BoxGeometry(1.15, .25, 1.15); cap.translate(x, y + 1.75, z); chims.push(cap); } }
// płaski dach bloku: attyka wzdłuż krawędzi + kilka skrzynek wentylacji
function flatRoof(b) { const sh = new THREE.Shape(b.p.map(([x, z]) => new THREE.Vector2(x, -z))), top = new THREE.ShapeGeometry(sh); top.rotateX(-Math.PI / 2); top.translate(0, b.h, 0); caps.push(top);
  for (let i = 0; i < b.p.length; i++) { const [x1, z1] = b.p[i], [x2, z2] = b.p[(i + 1) % b.p.length], L = Math.hypot(x2 - x1, z2 - z1); if (L < .3) continue; const e = new THREE.BoxGeometry(L + .5, .9, .5); e.rotateY(-Math.atan2(z2 - z1, x2 - x1)); e.translate((x1 + x2) / 2, b.h + .45, (z1 + z2) / 2); caps.push(e); }
  if (b.area > 200) { const o = obb(b.p), c = Math.cos(o.ang), sn = Math.sin(o.ang); for (let k = 0; k < Math.min(4, b.area / 250); k++) { const u = (rnd() - .5) * o.L * .6, v = (rnd() - .5) * o.W * .4, bx = new THREE.BoxGeometry(2 + rnd() * 2, 1.2, 1.6 + rnd()); bx.rotateY(-o.ang); bx.translate(o.cx + c * u - sn * v, b.h + .6, o.cz + sn * u + c * v); caps.push(bx); } } }

S.buildings.forEach((b, i) => { const p = outward(b.p), [cx, cz] = centroid(p), isHome = i === S.home, seed = Math.floor(rnd() * 97);
  if (b.kind === 'shed') { const sh = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(sh, { depth: b.h, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 1 }); g.rotateX(-Math.PI / 2); sheds.push(g); return; }
  const fam = hue(cx, cz), wall = isHome ? '#f29c8a' : pick(fam), acc = pick(ACC), house = b.kind === 'house' && b.roof !== 'flat', h = house ? b.h * (.92 + rnd() * .16) : b.h, cellW = house ? 2.8 : 3;
  const bb = { ...b, p, h }; walls.push(wallGeo(p, h, wall, acc, cellW, seed)); if (house) gableRoof(bb, wall, acc, pick(ROOF), seed); else flatRoof(bb); });
function keep(g, names) { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!names.includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); if (!n.attributes.normal) n.computeVertexNormals(); return n; }
const addMerged = (list, mat, names) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list.map((g) => keep(g, names))), mat); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
const BASIC = ['position', 'normal', 'uv'];
addMerged(walls, wallMat, [...BASIC, 'wallColor', 'accentColor', 'cell']); addMerged(caps, capMat, BASIC); addMerged(roofs, roofMat, [...BASIC, 'color']); addMerged(chims, chimMat, BASIC); addMerged(sheds, shedMat, BASIC);

// ---------- wyspa: nieregularny brzeg, kamienne nabrzeże, piana, płycizna ----------
const SHORE = Array.from({ length: 220 }, (_, i) => { const a = (i / 220) * Math.PI * 2, r = R + 14 + 9 * Math.sin(a * 3 + 1.3) + 6 * Math.sin(a * 7 + .4) + 3 * Math.sin(a * 13 + 2.1); return [Math.cos(a) * r, Math.sin(a) * r]; });
function worldUV(g, k) { const p = g.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * k, p.getZ(i) * k); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
const land = new THREE.ShapeGeometry(new THREE.Shape(SHORE.map(([x, z]) => new THREE.Vector2(x, -z))), 1); land.rotateX(-Math.PI / 2); worldUV(land, 1);
const ground = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ color: '#b9d68c', map: GRASS, roughness: 1 })); ground.receiveShadow = true; scene.add(ground);
const QH = 3.4;
{ const P = [], U = [], N = []; let run = 0; for (let i = 0; i < SHORE.length; i++) { const [x1, z1] = SHORE[i], [x2, z2] = SHORE[(i + 1) % SHORE.length], L = Math.hypot(x2 - x1, z2 - z1), nx = (z2 - z1) / L, nz = -(x2 - x1) / L;
    P.push(x1, 0, z1, x2, -QH, z2, x1, -QH, z1, x1, 0, z1, x2, 0, z2, x2, -QH, z2); U.push(run / 8, 1, (run + L) / 8, 0, run / 8, 0, run / 8, 1, (run + L) / 8, 1, (run + L) / 8, 0); for (let k = 0; k < 6; k++) N.push(nx, 0, nz); run += L; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  const q = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: QUAY, roughness: .95 })); q.receiveShadow = q.castShadow = true; scene.add(q); }
function ribbonLoop(pts, inner, outer) { const P = [], n = pts.length, nor = (i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); return [dz / L, -dx / L]; };   // na zewnątrz wyspy
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, [ax, az] = pts[i], [bx, bz] = pts[j], [anx, anz] = nor(i), [bnx, bnz] = nor(j), a0 = [ax + anx * inner, az + anz * inner], a1 = [ax + anx * outer, az + anz * outer], b0 = [bx + bnx * inner, bz + bnz * inner], b1 = [bx + bnx * outer, bz + bnz * outer];
    P.push(a0[0], 0, a0[1], b0[0], 0, b0[1], b1[0], 0, b1[1], a0[0], 0, a0[1], b1[0], 0, b1[1], a1[0], 0, a1[1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g; }
{ const lip = ribbonLoop(SHORE, -1.5, .15); lip.translate(0, .04, 0); const lm = new THREE.Mesh(lip, new THREE.MeshStandardMaterial({ color: '#efe6d4', roughness: .9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); lm.receiveShadow = true; scene.add(lm); }   // jasna kamienna listwa na krawędzi
// morze: jaśniejsze przy brzegu, głębsze dalej (kolor na wierzchołkach); piana przy murze lekko pulsuje
{ const seaG = new THREE.RingGeometry(R - 10, 9000 * SC, 220, 30), cols = [], c1 = new THREE.Color('#9fdcd0'), c2 = new THREE.Color('#5fb3bd'), c3 = new THREE.Color('#4a97ad'), p = seaG.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)), k = THREE.MathUtils.smoothstep(r, R + 10, R + 120), k2 = THREE.MathUtils.smoothstep(r, R + 120, 1400), c = c1.clone().lerp(c2, k).lerp(c3, k2); cols.push(c.r, c.g, c.b); }
  seaG.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); seaG.rotateX(-Math.PI / 2); const sea = new THREE.Mesh(seaG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, metalness: 0 })); sea.position.y = -QH + .4; sea.receiveShadow = true; scene.add(sea); }
const foamG = ribbonLoop(SHORE, 0, 2.6); foamG.translate(0, -QH + .48, 0); const foamM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .6, transparent: true, opacity: .8, side: THREE.DoubleSide }); scene.add(new THREE.Mesh(foamG, foamM));

// ---------- wieś: wąskie pasy pól (łany) prostopadle do głównej drogi; w OSM pola zwykle nie są narysowane, więc to dorysowany szkic ----------
if (RURAL) { const main = S.roads.filter((r) => ['tertiary', 'unclassified', 'residential'].includes(r.k)).sort((a, b) => b.p.length - a.p.length)[0], dir = main ? Math.atan2(main.p.at(-1)[1] - main.p[0][1], main.p.at(-1)[0] - main.p[0][0]) : 0;
  const ax = [Math.cos(dir), Math.sin(dir)], ay = [-ax[1], ax[0]], FIELD = ['#e8d68a', '#d9cf86', '#bcd38a', '#c8db96', '#d8c08f', '#cfd99a', '#e3cf98', '#b0cf86'].map((c) => new THREE.Color(c)), P = [], C = [];
  const busy = (x, z) => S.buildings.some((b) => { const [cx, cz] = centroid(b.p); return Math.abs(cx - x) < 26 && Math.abs(cz - z) < 26; }) || S.green.some((g) => (g.k === 'forest' || g.k === 'wood') && pip([x, z], g.p));
  for (let u = -R; u < R; u += 14 + rnd() * 10) { const w = 10 + rnd() * 9; let col = pick(FIELD); for (let v = -R; v < R; v += 34) { const cx = ax[0] * (u + w / 2) + ay[0] * (v + 17), cz = ax[1] * (u + w / 2) + ay[1] * (v + 17); if (Math.hypot(cx, cz) > R - 10 || busy(cx, cz)) { col = pick(FIELD); continue; }
      const q = [[u + .6, v], [u + w - .6, v], [u + w - .6, v + 34], [u + .6, v + 34]].map(([a, b]) => [ax[0] * a + ay[0] * b, ax[1] * a + ay[1] * b]); P.push(q[0][0], .02, q[0][1], q[2][0], .02, q[2][1], q[1][0], .02, q[1][1], q[0][0], .02, q[0][1], q[3][0], .02, q[3][1], q[2][0], .02, q[2][1]); for (let k = 0; k < 6; k++) C.push(col.r, col.g, col.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); worldUV(g, 1); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: GRASS, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -1 })); m.receiveShadow = true; scene.add(m); }
// stawy i rozlewiska z OSM
for (const w of S.water || []) { const geo = new THREE.ShapeGeometry(new THREE.Shape(w.map(([x, z]) => new THREE.Vector2(x, -z)))); geo.rotateX(-Math.PI / 2); geo.translate(0, .07, 0); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#7fc9c4', roughness: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; scene.add(m); }
// ---------- powierzchnie: zieleń, bruk wokół domów, uliczki, potok, tory ----------
const flat = (map, color, rough = 1) => new THREE.MeshStandardMaterial({ map, color, roughness: rough, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
const GREEN = { grass: '#b3d585', meadow: '#bcd88a', grassland: '#bcd88a', village_green: '#b9da8a', recreation_ground: '#b9da8a', park: '#b4d886', garden: '#b4d886', wood: '#a6cf7f', forest: '#a6cf7f', scrub: '#b4d38a', allotments: '#cfdc96', pitch: '#9fd27f', playground: '#ecd6ae', cemetery: '#bfd896' };
const byCol = {}; for (const g of S.green) { const c = GREEN[g.k]; if (!c) continue; const geo = new THREE.ShapeGeometry(new THREE.Shape(g.p.map(([x, z]) => new THREE.Vector2(x, -z)))); geo.rotateX(-Math.PI / 2); geo.translate(0, .03, 0); worldUV(geo, 1); (byCol[c] ||= []).push(geo); }
for (const [c, geos] of Object.entries(byCol)) { const m = new THREE.Mesh(mergeGeometries(geos), flat(GRASS, c)); m.receiveShadow = true; scene.add(m); }
// bruk dookoła budynków (obrys powiększony o ~2,4 m od środka) i parkingi
{ const pav = []; for (const g of S.green.filter((x) => x.k === 'parking')) { const geo = new THREE.ShapeGeometry(new THREE.Shape(g.p.map(([x, z]) => new THREE.Vector2(x, -z)))); geo.rotateX(-Math.PI / 2); pav.push(geo); }
  for (const b of S.buildings) { const [cx, cz] = centroid(b.p), o = obb(b.p), k = 1 + 2.4 / Math.max(4, o.W / 2); const geo = new THREE.ShapeGeometry(new THREE.Shape(b.p.map(([x, z]) => new THREE.Vector2(cx + (x - cx) * k, -(cz + (z - cz) * k))))); geo.rotateX(-Math.PI / 2); pav.push(geo); }
  const g = mergeGeometries(pav); g.translate(0, .05, 0); worldUV(g, 1); const m = new THREE.Mesh(g, flat(PAVE, '#ffffff')); m.receiveShadow = true; scene.add(m); }
function ribbon(list, y) { const geos = []; for (const { p, w } of list) { for (let i = 0; i < p.length - 1; i++) { const [x1, z1] = p[i], [x2, z2] = p[i + 1], dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz); if (L < .01) continue; const g = new THREE.PlaneGeometry(L, w); g.rotateX(-Math.PI / 2); g.rotateY(-Math.atan2(dz, dx)); g.translate((x1 + x2) / 2, y, (z1 + z2) / 2); geos.push(g); } for (const [x, z] of p) { const c = new THREE.CircleGeometry(w / 2, 14); c.rotateX(-Math.PI / 2); c.translate(x, y, z); geos.push(c); } } if (!geos.length) return null; const g = mergeGeometries(geos); worldUV(g, 1); return g; }
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service']);
const lay = (geo, mat) => { if (!geo) return; const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; scene.add(m); };
lay(ribbon(S.streams.map((s) => ({ p: s.p, w: s.w + 3.5 })), .06), flat(QUAY, '#ffffff'));
lay(ribbon(S.streams, .08), flat(null, '#7fc9c4', .3));
lay(ribbon(S.roads.filter((r) => MAJOR.has(r.k)).map((r) => ({ p: r.p, w: r.w * .8 + 1.4 })), .07), flat(PAVE, '#f2ead9'));   // chodnik
lay(ribbon(S.roads.filter((r) => MAJOR.has(r.k)).map((r) => ({ p: r.p, w: r.w * .8 })), .09), flat(COBBLE, '#ffffff'));
lay(ribbon(S.roads.filter((r) => !MAJOR.has(r.k)), .08), flat(PAVE, '#fff6e6'));
lay(ribbon(S.rails.map((p) => ({ p, w: 6 })), .1), flat(QUAY, '#e0d6c6'));
for (const off of [-.75, .75]) lay(ribbon(S.rails.map((p) => ({ p: shift(p, off), w: .24 })), .28), new THREE.MeshStandardMaterial({ color: '#8b7f73', roughness: .5, metalness: .3 }));
function shift(p, d) { return p.map(([x, z], i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; return [x - (dz / L) * d, z + (dx / L) * d]; }); }

// ---------- drzewa (dwie kule korony, pień) i krzaki przy domkach ----------
function pip(pt, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
const near = (x, z, m) => S.buildings.some((b) => { const [cx, cz] = centroid(b.p); return Math.hypot(cx - x, cz - z) < 40 && (pip([x, z], b.p) || b.p.some(([a, c]) => Math.hypot(a - x, c - z) < m)); }) || S.roads.some((r) => r.p.some(([a, c]) => Math.hypot(a - x, c - z) < r.w * .6 + m * .5));
const trees = [], bushes = [];
for (const g of S.green) { const dens = { wood: RURAL ? 110 : 60, forest: RURAL ? 110 : 60, scrub: 120, park: 220, grass: 650, meadow: 1100, grassland: 900, village_green: 400, recreation_ground: 600 }[g.k]; if (!dens) continue; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of g.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const n = Math.round(((x1 - x0) * (z1 - z0)) / dens); for (let k = 0; k < n; k++) { const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); if (Math.hypot(x, z) < R - 4 && pip([x, z], g.p) && !near(x, z, 3)) trees.push([x, z, g.k === 'wood' || g.k === 'forest' ? 1.2 : 1]); } }
for (const b of S.buildings) if (b.kind === 'house') for (let k = 0; k < 3; k++) { const [cx, cz] = centroid(b.p), o = obb(b.p), a = rnd() * 6.28, r = Math.max(o.L, o.W) / 2 + 2.2 + rnd() * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (!near(x, z, 1.2) && Math.hypot(x, z) < R) bushes.push([x, z]); }
const crownG = new THREE.IcosahedronGeometry(1, 3), trunkG = new THREE.CylinderGeometry(.2, .3, 1, 8); trunkG.translate(0, .5, 0);
const crowns = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ roughness: .85 }), trees.length * 2 + bushes.length), trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: '#9a7458', roughness: 1 }), Math.max(1, trees.length));
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = (x, y, z) => new THREE.Vector3(x, y, z), TC = ['#86c46a', '#79b962', '#97cf74', '#6aae5a', '#a6d47c'].map((c) => new THREE.Color(c)), BC = ['#7cbc66', '#8fca70', '#e9a3b8', '#f2c46d'].map((c) => new THREE.Color(c)); let ci = 0;
trees.forEach(([x, z, k], i) => { const s = (2.1 + rnd() * 1.6) * k, th = 2 + rnd() * 1.3, col = pick(TC); M4.compose(V(x, th + s * .8, z), Q, V(s, s * 1.05, s)); crowns.setMatrixAt(ci, M4); crowns.setColorAt(ci++, col); M4.compose(V(x + s * .25, th + s * 1.45, z - s * .15), Q, V(s * .62, s * .62, s * .62)); crowns.setMatrixAt(ci, M4); crowns.setColorAt(ci++, col.clone().offsetHSL(0, 0, .05)); M4.compose(V(x, 0, z), Q, V(1, th + s * .3, 1)); trunks.setMatrixAt(i, M4); });
bushes.forEach(([x, z]) => { const s = .9 + rnd() * .7; M4.compose(V(x, s * .7, z), Q, V(s * 1.2, s * .9, s * 1.2)); crowns.setMatrixAt(ci, M4); crowns.setColorAt(ci++, rnd() < .8 ? BC[Math.floor(rnd() * 2)] : pick(BC)); });
crowns.castShadow = crowns.receiveShadow = trunks.castShadow = true; scene.add(crowns, trunks);

// ---------- dom: chorągiewka ----------
if (home) { const top = home.h + 9, pole = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 12, 8), new THREE.MeshStandardMaterial({ color: '#f7f3ec' })); pole.position.set(hc[0], top - 6, hc[1]); const flag = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 3.4), new THREE.MeshStandardMaterial({ color: '#e8574a', side: THREE.DoubleSide })); flag.position.set(hc[0] + 2.75, top - 1.2, hc[1]); pole.castShadow = flag.castShadow = true; scene.add(pole, flag); window.FLAG = flag; }

// ---------- obraz: miękkie zacienienie (AO), efekt miniatury (rozmyta góra i dół kadru), ciepła korekcja ----------
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, innerWidth, innerHeight); ao.updateGtaoMaterial({ radius: 5, distanceExponent: 1.3, thickness: 2.2, scale: 1 }); ao.blendIntensity = .7; composer.addPass(ao); composer.addPass(new OutputPass());
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const tilt = (dir) => new ShaderPass({ uniforms: { tDiffuse: { value: null }, uDir: { value: dir }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uFocus: { value: .52 }, uBand: { value: .2 }, uMax: { value: 2.4 } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDir; uniform vec2 uRes; uniform float uFocus, uBand, uMax; varying vec2 vUv;
    void main() { float d = max(0.0, abs(vUv.y - uFocus) - uBand) / (1.0 - uBand); float r = uMax * smoothstep(0.0, .7, d); vec4 s = vec4(0.0); float w = 0.0;
      for (int i = -6; i <= 6; i++) { float k = exp(-float(i * i) / 18.0); s += texture2D(tDiffuse, vUv + uDir * float(i) * r / uRes) * k; w += k; } gl_FragColor = s / w; }` });
const tx = tilt(new THREE.Vector2(1, 0)), ty = tilt(new THREE.Vector2(0, 1)); composer.addPass(tx); composer.addPass(ty);
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, 1.16); c = (c - .5) * 1.06 + .5; c *= vec3(1.02, 1.0, .97); float v = smoothstep(1.1, .35, length(vUv - .5)); c *= mix(.9, 1.0, v); gl_FragColor = vec4(c, 1.0); }` }); composer.addPass(grade);
window.TILT = (on) => { tx.enabled = ty.enabled = on; }; window.AO = ao;

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); for (const p of [tx, ty]) p.uniforms.uRes.value.set(innerWidth, innerHeight); });
const clock = new THREE.Clock(); renderer.setAnimationLoop(() => { const t = clock.getElapsedTime(); if (window.FLAG) window.FLAG.rotation.y = Math.sin(t * 1.6) * .18; foamM.opacity = .62 + Math.sin(t * 1.3) * .18; controls.update(); composer.render(); });
document.documentElement.classList.add('ready');
window.VIEW = { camera, controls, scene, renderer, stats: { buildings: S.buildings.length, trees: trees.length, bushes: bushes.length } };
