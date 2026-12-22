// Depth Map: read a grey, cut the dish, paint with greys. The relief itself is in relief.js; this file is the hand and the page.
import * as THREE from 'three';
import { Relief, Grey, N, GAP, ROUND, outside, edge, reach } from './relief.js';
import { open as openFile, asPhoto, asGrey, depth } from './own.js';

const $ = (id) => document.getElementById(id), LabUI = window.LabUI, q = new URLSearchParams(location.search);
const DEMO = q.has('demo'), BARE = DEMO || q.has('thumb'), CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, COARSE = matchMedia('(pointer: coarse)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, out = (t) => 1 - (1 - t) ** 3, inOut = (t) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
window.__ready = false; if (BARE) document.body.classList.add('bare'); if (q.has('clear')) document.documentElement.classList.add('clear');
const fail = (text) => { const s = $('skeleton'); s.querySelector('i')?.remove(); if (s.querySelector('p')) return; const p = document.createElement('p'); p.textContent = text; s.append(p); };

// name: file, a bowl or a plate, the colour of its outside, where the pin stands at the start
const DISHES = {
  Poke: ['poke', 1, [175, 182, 180], [-.34, -.06]], Ramen: ['ramen', 1, [63, 61, 59], [.3, .24]], Pierogi: ['pierogi', 0, [216, 221, 225], [.02, .02]], Burger: ['burger', 0, [215, 219, 223], [-.36, -.2]],
  Pizza: ['pizza', 0, [212, 210, 206], [.66, .1]], Pho: ['pho', 1, [216, 217, 216], [.02, -.05]], Tacos: ['tacos', 0, [131, 155, 146], [.08, .42]], Curry: ['curry', 1, [222, 221, 216], [.46, .12]],
  Beetroot: ['beetroot', 0, [209, 204, 191], [.1, .3]], Falafel: ['falafel', 0, [160, 132, 97], [-.3, .32]], Bibimbap: ['bibimbap', 1, [60, 60, 61], [0, 0]], 'Pad thai': ['padthai', 0, [177, 178, 159], [-.06, -.02]],
  'Empty plate': ['empty', 0, [214, 210, 199], [0, 0]],
};
const NAMES = Object.keys(DISHES), OWN = {}, TALL = { bowl: .8, plate: .48, block: .62 }, PAPER = [246, 245, 242];   // (OWN: the visitor's pictures, name: { form, at })
const about = (n) => OWN[n] ? { kind: 'block', rim: PAPER, at: OWN[n].at, form: OWN[n].form } : { kind: DISHES[n][1] ? 'bowl' : 'plate', rim: DISHES[n][2], at: DISHES[n][3], form: ROUND };   // (how high white stands at a depth of 100%)

// ---------- the scene ----------
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { fail('This browser does not show 3D graphics (WebGL 2).'); throw e; }
renderer.setClearColor(0, 0); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(8, 1, 4, 200), canvas = $('view');
const sky = new THREE.HemisphereLight(0xffffff, 0xbdbab5, 1.6), sun = new THREE.DirectionalLight(0xfff6ea, 2.5), front = new THREE.DirectionalLight(0xeaf1ff, .75); front.position.set(-3, 2.6, 6); scene.add(sky, sun, sun.target, front); sun.target.position.set(0, .7, 0);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -2.3, right: 2.3, top: 2.3, bottom: -2.3, near: 1, far: 14 }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .012; sun.shadow.radius = 5;
const grey = new Grey(), dish = new Relief(scene, grey, COARSE), U = dish.u; dish.halo.visible = !q.has('clear');

// ---------- what is on now ----------
const DEF = { depth: 100, contrast: 1, bits: 8, soften: 0, invert: false, view: 'photo', columns: 56, light: -40, size: 16, brush: 255 };
const P = { ...DEF }, eye = { az: -.32, el: .6, zoom: 1, dist: 9, ox: 0, oy: 0 };
let name = NAMES[0], tool = 'read', rise = CALM || BARE ? 1 : 0, tall = .8, cutAt = 1.05, fitH = 1, painted = false, busy = true;
const probe = { x: .3, z: .24, on: true, k: 0, grey: null };   // (grey: a grey pointed at on the scale, instead of a place on the dish)
let brush = null, wander = !CALM, lastTouch = -1e9, dirty = 2; const touch = (n = 2) => { dirty = Math.max(dirty, n); };
const anims = new Map();   // one motion per name; a new one takes over
const settle = () => { const a = anims.get('dish'); if (a) { anims.delete('dish'); a.step(a.to); } };   // (a dish on its way is there at once)
function go(key, from, to, ms, step, done, e = inOut) { if (CALM || !ms) { anims.delete(key); step(to); done?.(); return touch(); } anims.set(key, { from, to, ms, step, done, e, at: performance.now() }); touch(); }

// ---------- dishes ----------
const files = {}, loader = new THREE.TextureLoader(), px = Object.assign(document.createElement('canvas'), { width: N, height: N }).getContext('2d', { willReadFrequently: true });
function load(n) {
  return files[n] ??= (async () => {
    const f = DISHES[n][0], get = (u) => loader.loadAsync(u).catch(() => new Promise((r) => setTimeout(r, 500)).then(() => loader.loadAsync(u))), [photo, img] = await Promise.all([get(`assets/${f}.webp`), get(`assets/${f}-d.webp`)]);   // (a file that slipped is asked for once more)
    photo.colorSpace = THREE.SRGBColorSpace; photo.anisotropy = 8; renderer.initTexture(photo);
    px.drawImage(img.image, 0, 0, N, N); const d = px.getImageData(0, 0, N, N).data, raw = new Float32Array(N * N); for (let i = 0; i < raw.length; i++) raw[i] = d[i * 4] / 255; img.dispose(); return { photo, raw: grey.take(raw) };
  })().catch((e) => { delete files[n]; throw e; });
}
let turn = 0; const past = [];
async function setDish(n, first) {
  const id = ++turn, was = name; name = n; marks(); let f; try { f = await load(n); } catch { if (id === turn) { name = was; marks(); say('That dish did not load. Try again.', true); } return; } if (id !== turn) return;
  settle(); const { kind, rim, at, form } = about(n), from = grey.shown.slice(), tall0 = tall, form0 = dish.form, big = TALL[kind]; past.length = 0; painted = false; undoMark();
  grey.raw.set(f.raw); grey.work(); dish.wide = f.wide; dish.setWall(kind);
  const c = new THREE.Color().setRGB(...rim.map((v) => v / 255 * (OWN[n] ? 1 : .9)), THREE.SRGBColorSpace);
  if (first) { U.uA.value = U.uB.value = f.photo; U.uRimA.value.copy(c); U.uRimB.value.copy(c); tall = big; dish.setForm(form); fit(); [probe.x, probe.z] = at; }
  else {
    U.uA.value = U.uB.value; U.uRimA.value.copy(U.uRimB.value); U.uB.value = f.photo; U.uRimB.value.copy(c); U.uX.value = 0; const x0 = probe.x, z0 = probe.z; grey.show(from, 0);
    go('dish', 0, 1, form0 !== form ? 760 : 620, (k) => { grey.show(from, k); U.uX.value = k; tall = lerp(tall0, big, k); if (form0 !== form) { dish.setForm(k < 1 ? form0.map((v, i) => lerp(v, form[i], k)) : form, k === 1); fit(); } if (!wander && tool === 'read') { probe.x = lerp(x0, at[0], k); probe.z = lerp(z0, at[1], k); } });
  }
  for (const d of [1, -1]) load(NAMES[(NAMES.indexOf(n) + d + NAMES.length) % NAMES.length]).catch(() => {});
  touch();
}
const rule = () => { Object.assign(grey.rule, { contrast: P.contrast, bits: P.bits, soften: P.soften, invert: P.invert }); settle(); grey.work(); touch(); };

// ---------- the camera: the whole stack always fits the part of the window that is free ----------
const free = { l: 0, r: 0, t: 0, b: 0 }; let W = 1, H = 1;
function freeNow() {
  const on = document.body.classList.contains('tuning'); if (BARE) return { l: 10, r: 10, t: 14, b: 14 };
  if (W <= 520) return on ? { l: 12, r: 12, t: 122, b: H * .56 + 20 } : { l: 14, r: 14, t: 126, b: 168 };
  return !on ? { l: 24, r: 24, t: 74, b: 112 } : W > 760 ? { l: 40, r: 388, t: 86, b: 128 } : { l: 16, r: 16, t: 72, b: H * .56 + 20 };
}
const v = new THREE.Vector3();
const rimPts = () => { const f = dish.form, s = Math.sin(eye.az), c = Math.cos(eye.az), l = [], add = (x, z) => l.push([x * c - z * s, x * s + z * c]); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), e = edge(x, z, f); add(x * e, z * e); }
  if (f[2] < 1) for (const x of [1, -1]) for (const z of [1, -1]) add(x * (f[0] - f[2] * .293), z * (f[1] - f[2] * .293)); return l; };   // (the outline as the camera has it: right, and towards the eye)
function fit() {
  const w = W - free.l - free.r, h = H - free.t - free.b, tan = Math.tan(cam.fov / 2 * Math.PI / 180), se = Math.sin(eye.el), ce = Math.cos(eye.el), my = (GAP + .5) / 2, rim = rimPts(), RULE = reach(Math.cos(eye.az), Math.sin(eye.az), dish.form) + .3;
  const box = (d) => { const b = [1e9, 1e9, -1e9, -1e9], add = (x, y, z) => { const up = (y - my) * ce - z * se, dz = d - (y - my) * se - z * ce, k = H / 2 / tan / dz; b[0] = Math.min(b[0], x * k); b[2] = Math.max(b[2], x * k); b[1] = Math.min(b[1], -up * k); b[3] = Math.max(b[3], -up * k); };
    for (const [x, z] of rim) { add(x, 0, z); add(x, GAP, z); add(x, GAP + .72 * fitH, z); } add(RULE, GAP, 0); add(RULE, GAP + .8 * fitH, 0); b[2] += DEMO ? 74 : BARE ? 34 : W <= 520 ? 68 : 100; b[1] -= BARE ? 0 : 8; return b; };
  let lo = 6, hi = 190; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, b = box(m); if (b[2] - b[0] > w || b[3] - b[1] > h) lo = m; else hi = m; }
  const b = box(hi); eye.dist = hi / eye.zoom; eye.ox = (b[0] + b[2]) / 2 - (free.l - free.r) / 2; eye.oy = (b[1] + b[3]) / 2 - (free.t - free.b) / 2;
  const s = Math.sin(eye.az), c = Math.cos(eye.az); cam.position.set(s * ce * eye.dist, my + se * eye.dist, c * ce * eye.dist); cam.lookAt(0, my, 0); cam.setViewOffset(W, H, eye.ox, eye.oy, W, H); cam.updateMatrixWorld(); touch();
}
function room(ms) { const a = { ...free }, b = freeNow(); go('room', 0, 1, ms, (k) => { for (const n in free) free[n] = lerp(a[n], b[n], k); fit(); }, null, out); }
function resize() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false); cam.aspect = W / H; $('over').setAttribute('viewBox', `0 0 ${W} ${H}`); room(0); }
const screen = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const under = (x, y) => { ray.setFromCamera(ndc.set(x / W * 2 - 1, 1 - y / H * 2), cam); return dish.hit(ray.ray.origin, ray.ray.direction); };
const lift = () => tall * P.depth / 100 * rise;   // how high white stands now

// ---------- the light ----------
function light() { const a = P.light * Math.PI / 180; sun.position.set(Math.sin(a) * 4.2, 5.4, Math.cos(a) * -4.2); touch(); }

// ---------- tools ----------
const HINT = { get read() { const w = OWN[name] ? 'photo' : 'dish'; return COARSE ? `Slide a finger over the ${w}` : `Point at the ${w}, the map or the scale`; }, get cut() { return `Drag the ${OWN[name] ? 'photo' : 'dish'} to move the cut`; }, paint: 'Pick a grey on the scale, then paint' }, seen = {};
let hintT, job = null; function say(text, force, mine) { if (job && !mine) return; const h = $('hint'); clearTimeout(hintT); if (!text) return h.classList.add('off'); h.textContent = text; h.classList.remove('off'); if (force) hintT = setTimeout(() => h.classList.add('off'), +force > 1 ? +force : 3200); }
const learned = () => { if (!seen[tool]) { seen[tool] = 1; say(''); } };
const press = (box, val) => { for (const b of box.children) { const on = String(b.dataset.v === String(val)); if (b.getAttribute('aria-checked') !== on) b.setAttribute('aria-checked', on); b.tabIndex = on === 'true' ? 0 : -1; } };
function setTool(t) {
  if (t === 'cut' && P.view === 'columns') setView('photo');
  tool = t; press($('tool'), t); say(seen[t] ? '' : HINT[t]); brush = null; probe.grey = null; if (t !== 'read') wander = false;
  go('cut', cutAt, t === 'cut' ? .12 : 1.05, 700, (k) => { cutAt = k; }); if (t !== 'read' && rise < 1) setRise(1);
  canvas.className = t === 'read' ? '' : t; undoMark(); touch();
}
function setRise(to) { press($('rise'), to); go('rise', rise, to, 900, (k) => { rise = k; }); if (to && P.depth < 5) { P.depth = 100; ctl.depth?.set(100); } }
function setView(val) { P.view = val; ctl.view?.set(val); LabUI.show && ctl.columns && ctl.columns.row.toggleAttribute('hidden', val !== 'columns'); if (val === 'columns' && tool === 'cut') setTool('read'); dish.setView(val, P.columns); touch(); }
function setDepth(d, refit) { P.depth = clamp(d, 0, 160); ctl.depth?.set(P.depth); if (rise < 1) { anims.delete('rise'); rise = 1; } press($('rise'), P.depth > 0 ? 1 : 0); if (refit) go('fit', fitH, Math.max(1, P.depth / 100), 500, (k) => { fitH = k; fit(); }, null, out); touch(); }
const keep = () => { past.push(grey.raw.slice()); if (past.length > 12) past.shift(); };
function undo() { if (!past.length) return; grey.raw.set(past.pop()); painted = past.length > 0; grey.work(); undoMark(); touch(); }
function clearPaint() { const f = files[name]; if (!f || !painted) return; keep(); f.then(({ raw }) => { grey.raw.set(raw); painted = false; grey.work(); undoMark(); touch(); }); }

// ---------- the hand ----------
const fingers = new Map(); let act = null, pinch = null;
const cutDir = () => [Math.sin(eye.az), Math.cos(eye.az)], far = () => reach(...cutDir(), dish.form);   // (far: how deep the shape goes along the cut; the cut's place is a part of it)
const onPlane = (x, y) => { ray.setFromCamera(ndc.set(x / W * 2 - 1, 1 - y / H * 2), cam); const { origin: o, direction: d } = ray.ray, t = (GAP + lift() * .6 - o.y) / d.y, [nx, nz] = cutDir(); return (o.x + d.x * t) * nx + (o.z + d.z * t) * nz; };
function stroke(h) {
  const r = P.size / 100, from = act.at || h, n = Math.max(1, Math.ceil(Math.hypot(h.x - from.x, h.z - from.z) / (r * .22))); let b = null;
  for (let i = act.at ? 1 : 0; i <= n; i++) { const c = grey.paint(lerp(from.x, h.x, i / n), lerp(from.z, h.z, i / n), r, P.brush / 255, .34); b = b ? [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[2]), Math.max(b[3], c[3])] : c; }
  act.at = h; grey.work(b); if (!painted) { painted = true; undoMark(); } touch();
}
function point(h) { wander = false; probe.on = true; probe.grey = null; probe.x = h.x; probe.z = h.z; touch(); }
canvas.addEventListener('pointerdown', (e) => {
  if (busy || (e.pointerType === 'mouse' && e.button > 0 && e.button !== 2)) return; try { canvas.setPointerCapture(e.pointerId); } catch { }
  fingers.set(e.pointerId, [e.clientX, e.clientY]); lastTouch = performance.now();
  if (fingers.size === 2) { if (act?.kind === 'paint' && act.fresh) undo(); act = null; brush = null; const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: eye.zoom, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, az: eye.az, el: eye.el }; return; }
  if (fingers.size > 2) return; const h = e.button === 2 ? null : under(e.clientX, e.clientY), mouse = e.pointerType === 'mouse';
  if (h && tool === 'paint') { keep(); act = { kind: 'paint', fresh: true }; setTimeout(() => { if (act) act.fresh = false; }, 160); settle(); stroke(h); brush = h; learned(); }
  else if (h && tool === 'cut') { act = { kind: 'cut', c: cutAt, p: onPlane(e.clientX, e.clientY) }; anims.delete('cut'); learned(); }
  else if (h && tool === 'read' && !mouse) { act = { kind: 'read' }; point(h); learned(); }
  else act = { kind: 'turn', x: e.clientX, y: e.clientY, az: eye.az, el: eye.el };
});
canvas.addEventListener('pointermove', (e) => {
  if (busy) return; const x = e.clientX, y = e.clientY; if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]); lastTouch = performance.now();
  if (pinch && fingers.size >= 2) { const [a, b] = [...fingers.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; eye.zoom = clamp(pinch.zoom * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(20, pinch.d), .7, 3); eye.az = pinch.az - (mx - pinch.x) * .006; eye.el = clamp(pinch.el + (my - pinch.y) * .005, .2, 1.35); return fit(); }
  if (act?.kind === 'turn') { eye.az = act.az - (x - act.x) * .006; eye.el = clamp(act.el + (y - act.y) * .005, .2, 1.35); return fit(); }
  if (act?.kind === 'cut') { cutAt = clamp(act.c + (onPlane(x, y) - act.p) / far(), -.96, .99); return touch(); }
  const h = under(x, y);
  if (act?.kind === 'paint') { if (h) { stroke(h); brush = h; } else act.at = null; return; }
  if (act?.kind === 'read') { if (h) point(h); return; }
  if (e.pointerType !== 'mouse') return;
  if (tool === 'read') { canvas.classList.toggle('point', !!h); if (h) { point(h); learned(); } }
  if (tool === 'paint') { canvas.classList.toggle('paint', !!h); brush = h; touch(); }
  if (tool === 'cut') canvas.classList.toggle('cut', !!h);
});
const up = (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; if (!fingers.size) { act = null; if (e.pointerType !== 'mouse') { brush = null; touch(); } } };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !act) { brush = null; touch(); } });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) { eye.zoom = clamp(eye.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0012)), .7, 3); fit(); } }, { passive: false });

// the scale: its handle pulls the depth, its greys can be pointed at (Read) or picked (Paint)
let len = 1; const scaleAt = (e) => { const [x0, y0] = screen(...rulePt(0)), [x1, y1] = screen(...rulePt(1)), dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy; return L < 4 ? 1 : clamp(((e.clientX - x0) * dx + (e.clientY - y0) * dy) / L, 0, 1); };
const rulePt = (k) => { const [nx, nz] = cutDir(), R = reach(nz, nx, dish.form) + .3; return [nz * R, GAP + lift() * k, -nx * R]; };
$('grip').addEventListener('pointerdown', (e) => { e.preventDefault(); $('grip').focus({ preventScroll: true }); $('grip').setPointerCapture(e.pointerId); wander = false; const [, a] = screen(...rulePt(0)), [cx, cy, cz] = rulePt(0), [, b] = screen(cx, GAP + 1, cz), unit = Math.max(20, a - b), y0 = e.clientY, d0 = P.depth * rise;
  const move = (ev) => setDepth(d0 + (y0 - ev.clientY) / unit / tall * 100), end = () => { $('grip').removeEventListener('pointermove', move); $('grip').removeEventListener('lostpointercapture', end); setDepth(P.depth, true); }; $('grip').addEventListener('pointermove', move); $('grip').addEventListener('lostpointercapture', end); });
$('grip').addEventListener('keydown', (e) => { const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20, Home: -999, End: 999 }[e.key]; if (d) { e.preventDefault(); setDepth(P.depth * rise + d, true); } });
const onBar = (e) => { const g = scaleAt(e); if (tool === 'paint') { P.brush = Math.round(g * 255); ctl.brush?.set(P.brush); learned(); } else if (tool === 'read') { wander = false; probe.grey = g; learned(); } touch(); };
$('bar').addEventListener('pointerdown', (e) => { e.preventDefault(); try { $('bar').setPointerCapture(e.pointerId); } catch { } onBar(e); });
$('bar').addEventListener('pointermove', (e) => { if (e.buttons || (e.pointerType === 'mouse' && tool === 'read')) onBar(e); });

// ---------- drawn over the picture ----------
const set = (el, o) => { for (const k in o) el.setAttribute(k, o[k]); }, line = (el, a, b) => set(el, { x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
function ring(el, h, map) { const r = P.size / 100, s = [], S = lift(); for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r, q = Math.hypot(x, z), l = q > 1e-6 ? Math.max(1, q / edge(x / q, z / q, dish.form)) : 1; s.push(screen(x / l, map ? 0 : GAP + S * grey.at(x / l, z / l), z / l).map((n) => n.toFixed(1)).join()); } for (const n of el) n.setAttribute('points', s.join(' ')); }
let gripPos = -1;
function overlay() {
  const S = lift(), reading = tool === 'read' || DEMO, g = probe.grey ?? grey.at(probe.x, probe.z), blank = job && name === job, pin = reading && probe.grey == null && !busy && !blank;   // (blank: a photo still without its greys)
  $('gPin').style.display = pin ? '' : 'none'; $('tag').hidden = !pin; const [bx, by] = screen(...rulePt(0)), [tx, ty] = screen(...rulePt(1)); len = Math.hypot(tx - bx, ty - by);
  if (pin) {
    const a = screen(probe.x, 0, probe.z), b = screen(probe.x, GAP, probe.z), c = screen(probe.x, GAP + S * g, probe.z), m = [lerp(bx, tx, g), lerp(by, ty, g)];
    line($('lFall'), a, b); line($('lPin'), b, c); line($('lLink'), c, m); set($('cMap'), { cx: a[0], cy: a[1] }); set($('cTop'), { cx: c[0], cy: c[1] });
    const n = Math.round(g * 255), w = $('tag').offsetWidth || 96, side = a[0] + 16 + w > W - 12 ? -16 - w : 16; $('tagSw').style.background = `rgb(${n},${n},${n})`; const t = 'Grey ' + n; if ($('tagTx').textContent !== t) $('tagTx').textContent = t; $('tag').style.transform = `translate(${(a[0] + side).toFixed(1)}px,${(a[1] - 15).toFixed(1)}px)`;
  }
  const tilt = len > 3 ? Math.atan2(tx - bx, by - ty) : 0; $('scale').style.transform = `translate(${bx.toFixed(1)}px,${by.toFixed(1)}px) rotate(${tilt.toFixed(4)}rad)`;
  $('bar').style.height = Math.max(3, len).toFixed(1) + 'px'; $('e1').style.bottom = len.toFixed(1) + 'px'; $('grip').style.bottom = (len + 7).toFixed(1) + 'px';
  const mk = tool === 'paint' && !DEMO ? P.brush / 255 : tool === 'cut' || blank ? null : g; $('mark').hidden = mk == null; $('e0').hidden = len < 34 || (mk != null && mk * len < 20); $('e1').hidden = len < 34 || (mk != null && (1 - mk) * len < 20);
  if (mk != null) { $('mark').style.bottom = (mk * len).toFixed(1) + 'px'; const slim = W <= 520 || BARE, n = tool === 'paint' && !DEMO ? P.brush : probe.grey != null ? Math.round(g * 255) : null, t = n != null ? (slim ? '' : 'Grey ') + n : Math.round(g * P.depth * rise) + (slim ? '%' : '% high');   // (height = grey x depth, so a flat dish reads 0)
    if ($('markTx').textContent !== t) $('markTx').textContent = t; }
  const d = Math.round(P.depth * rise); if (d !== gripPos) { gripPos = d; set($('grip'), { 'aria-valuenow': d, 'aria-valuetext': d + '%' }); }
  const br = tool === 'paint' && brush; $('gRing').style.display = br ? '' : 'none'; if (br) { ring([$('rTopO'), $('rTop')], brush); ring([$('rMapO'), $('rMap')], brush, true); }
  U.uIso.value.set(g, reading && !blank ? probe.k : 0);
}

// ---------- the panel (in the board's popup it stands in the popup's own column) ----------
const ctl = {}; let HOST = null; if (!BARE && window.parent !== window) try { HOST = parent.LabHost ? parent.LabHost.panel(window) : null; } catch { }
if (HOST || q.has('tech')) document.body.classList.add('hosted');   // (?tech: in the Techniques window, which has its own way out)
const UI = HOST ? parent.LabUI : LabUI, panel = HOST || $('panel');
function buildPanel() {
  if (!HOST) { const h = document.createElement('header'); h.className = 'lab-ph'; h.innerHTML = '<div><h2>Customize</h2><p>Black lies at the foot, white stands at the top. Change the greys and the dish follows.</p></div>'; const x = document.createElement('button'); x.type = 'button'; x.className = 'lab-close'; x.setAttribute('aria-label', 'Close the panel'); x.innerHTML = LabUI.icon('close'); x.onclick = () => openPanel(false); h.append(x); panel.append(h); }
  const sl = (g, k, label, min, max, step, unit, on) => { ctl[k] = UI.slider(g, { label, min, max, step, unit, value: P[k], def: DEF[k], onInput: (n) => { P[k] = n; on(n); } }); return ctl[k]; };
  let g = UI.group(panel, 'Grey picture', { open: true, key: 'dm.grey' });
  sl(g, 'contrast', 'Contrast', 0, 2.5, .05, '×', rule); sl(g, 'bits', 'Bits', 1, 8, 1, '', (n) => { note(n); rule(); });
  ctl.note = UI.note(g, ''); const note = (n) => ctl.note.set(`${2 ** n} greys, so ${2 ** n} heights.`); ctl.noteOf = note; note(P.bits);
  sl(g, 'soften', 'Soften', 0, 100, 1, '%', rule); ctl.invert = UI.check(g, { label: 'Invert', value: P.invert, onChange: (on) => { P.invert = on; rule(); } });
  g = UI.group(panel, 'Dish', { open: true, key: 'dm.dish' });
  sl(g, 'depth', 'Depth', 0, 160, 1, '%', (n) => setDepth(n, true)); sl(g, 'light', 'Light', -180, 180, 1, '°', light);
  ctl.view = UI.seg(g, { label: 'Surface', options: [['photo', 'Photo'], ['grey', 'Grey'], ['columns', 'Columns']], value: P.view, onChange: setView });
  sl(g, 'columns', 'Columns across', 10, 110, 1, '', (n) => { dish.setView(P.view, n); touch(); }); ctl.columns.row.hidden = true;
  g = UI.group(panel, 'Brush', { open: true, key: 'dm.brush' });
  sl(g, 'brush', 'Grey', 0, 255, 1, '', () => { if (tool !== 'paint') setTool('paint'); touch(); }); sl(g, 'size', 'Size', 4, 45, 1, '%', () => touch());
  let foot = HOST && parent.LabHost.footer ? parent.LabHost.footer(window) : null; if (!foot) { foot = document.createElement('div'); foot.className = 'lab-pfoot'; panel.append(foot); }
  UI.actions(foot, [{ label: 'Clear paint', onClick: clearPaint }, { label: 'Reset all', onClick: reset }]).row.style.flex = '1';
}
function reset() { Object.assign(P, DEF); for (const k in DEF) ctl[k]?.set(DEF[k]); ctl.noteOf(P.bits); clearPaint(); past.length = 0; setView('photo'); light(); rule(); setTool('read'); setDepth(100, true); const a = { ...eye }; go('eye', 0, 1, 600, (k) => { eye.az = lerp(a.az, -.32, k); eye.el = lerp(a.el, .6, k); eye.zoom = lerp(a.zoom, 1, k); fit(); }); }
const openPanel = (on) => { document.body.classList.toggle('tuning', on); $('tune').setAttribute('aria-expanded', String(on)); room(550); if (!on) $('tune').focus({ preventScroll: true }); };
$('tune').onclick = () => openPanel(true);

// ---------- the pills ----------
const undoB = LabUI.iconButton($('dock'), { icon: 'reset', variant: 'surface', size: 'lg', label: 'Undo the last stroke', onClick: undo }); LabUI.tip(undoB.el, 'Undo the last stroke');
function undoMark() { undoB.el.hidden = !(tool === 'paint' && past.length); }
LabUI.variants($('vars'), { prev: $('prev'), next: $('next'), name: $('nm'), onStep: (d) => setDish(NAMES[(NAMES.indexOf(name) + d + NAMES.length) % NAMES.length]), items: () => NAMES, current: () => name, onPick: (n) => setDish(n) });
function marks() { if ($('nm').textContent !== name) $('nm').textContent = name; }
for (const [box, on] of [[$('tool'), setTool], [$('rise'), (n) => { if (+n && P.depth < 5) setDepth(100); setRise(+n); }]]) {
  LabUI.segThumb(box); for (const b of box.children) b.onclick = () => on(b.dataset.v);
  box.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...box.children], b = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; b.focus(); b.click(); });
}
addEventListener('keydown', (e) => {
  if (BARE) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.closest('input')) { e.preventDefault(); return undo(); }
  if (e.key === 'Escape' && !e.defaultPrevented && document.body.classList.contains('tuning')) return openPanel(false);
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || e.target !== canvas) return; e.preventDefault();
  if (tool === 'cut') { cutAt = clamp(cutAt - d[1] * -.04 + d[0] * .04, -.96, .99); return touch(); }
  const [s, c] = cutDir(), k = e.shiftKey ? .1 : .03, x = probe.x + (d[0] * c + d[1] * s) * k, z = probe.z + (d[1] * c - d[0] * s) * k; if (outside(x, z, dish.form) < -.01) point({ x, z });
});
addEventListener('resize', resize); canvas.addEventListener('webglcontextrestored', () => location.reload());

// ---------- a picture of your own: a photo (its greys come from the depth model, on this device) or a ready grey map ----------
const card = $('own'), addB = $('add'), pick = { photo: $('filePhoto'), map: $('fileMap') };
const cardOpen = (on, back) => { if (card.hidden === !on) return; card.hidden = !on; addB.setAttribute('aria-expanded', String(on)); if (on) { say(''); card.querySelector('button').focus({ preventScroll: true }); } else { if (!seen[tool]) say(HINT[tool]); if (back) addB.focus({ preventScroll: true }); } };
LabUI.actions(card, [{ label: 'Choose a photo', primary: true, onClick: () => pick.photo.click() }, { label: 'Choose a grey map', onClick: () => pick.map.click() }]); card.insertBefore(card.lastChild, $('ownFoot'));
addB.onclick = () => cardOpen(card.hidden, true);
document.addEventListener('pointerdown', (e) => { if (!card.hidden && !card.contains(e.target) && !addB.contains(e.target)) cardOpen(false); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !card.hidden) { e.preventDefault(); e.stopPropagation(); cardOpen(false, true); } }, true);
for (const k in pick) pick[k].onchange = () => { const f = pick[k].files[0]; pick[k].value = ''; if (f) (k === 'photo' ? addPhoto : addMap)(f); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), fresh = (base) => { let n = base, i = 1; while (NAMES.includes(n)) n = `${base} ${++i}`; return n; };
const looks = () => { try { HOST && parent.LabHost.looks?.(window); } catch { } };   // (in the board's window the list of looks stands outside this page)
async function read(file) { try { return await openFile(file); } catch { say('That file did not open. Try a JPG, PNG or WebP.', 6000, true); return null; } }
function hang(name, img, raw) { const { photo, form, wide } = asPhoto(img, COARSE ? 1400 : 2048); renderer.initTexture(photo); OWN[name] = { form, at: [0, form[1] * .1] }; files[name] = Promise.resolve({ photo, raw, wide }); NAMES.unshift(name); if (P.depth < 5) setDepth(100); setRise(1); return form; }
async function swell(n, raw, ms = 1500) {   // new greys under the same photo: it rises (or changes) in place
  const f = await files[n]; files[n] = Promise.resolve({ ...f, raw }); if (name !== n) return; settle(); past.length = 0; painted = false; undoMark();
  const from = grey.shown.slice(); grey.raw.set(raw); grey.work(); grey.show(from, 0); go('dish', 0, 1, ms, (k) => grey.show(from, k));
}
async function addPhoto(file) {
  if (job) return; cardOpen(false); const img = await read(file); if (!img) return; const was = name, n = fresh('Your photo'), t = performance.now();
  job = n; addB.disabled = true; const form = hang(n, img, new Float32Array(N * N)); say('Looking at your photo', 0, true); setDish(n).then(looks); let step = -1;
  try {
    const { raw, on, ms } = await depth(img, form, (m) => { const p = m.step === 'model' ? Math.floor(m.part * 20) * 5 : 100; if (p === step) return; step = p; say(m.step === 'model' ? `Fetching the depth model, ${p}%` : 'Working out the depth', 0, true); });
    await wait(1300 - (performance.now() - t)); while (anims.has('dish')) await wait(40); job = null; window.__own = { on, ms }; await swell(n, raw); say(name === n ? 'Light is near, so it stands high' : 'Your photo is ready', 5000);
  } catch (e) {
    console.warn('depth:', e.message); job = null; NAMES.splice(NAMES.indexOf(n), 1); if (name === n) await setDish(was); looks(); say('The depth model did not load. Check the connection and try again.', 7000);
  } finally { addB.disabled = false; img.close(); }
}
async function addMap(file) {   // on a photo of yours: its new greys; otherwise the map stands up by itself
  if (job) return; cardOpen(false); const img = await read(file); if (!img) return;
  if (OWN[name] && !OWN[name].map) await swell(name, grey.take(asGrey(img, OWN[name].form), false), 900);
  else { const n = fresh('Your map'), form = hang(n, img, null); OWN[n].map = true; const f = await files[n]; files[n] = Promise.resolve({ ...f, raw: grey.take(asGrey(img, form), false) }); await setDish(n); looks(); }
  say('Light is high, dark is low', 5000); img.close();
}
let over = 0; const has = (e) => !BARE && [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (!has(e)) return; e.preventDefault(); if (!over++) { document.body.classList.add('drop'); say('Drop the photo here'); } });
addEventListener('dragover', (e) => { if (has(e)) e.preventDefault(); });
addEventListener('dragleave', (e) => { if (has(e) && !--over) { document.body.classList.remove('drop'); say(seen[tool] ? '' : HINT[tool]); } });
addEventListener('drop', (e) => { if (!has(e)) return; e.preventDefault(); over = 0; document.body.classList.remove('drop'); say(''); const f = e.dataTransfer.files[0]; if (f) addPhoto(f); });
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f && !BARE) { e.preventDefault(); addPhoto(f); } });

// ---------- left alone, the pin walks over the dish by itself; the board's preview also lays the dish flat and raises it ----------
const t0 = performance.now(), LOOP = 6.4;
function walk(now) { const t = (now - t0) / 1000 * (DEMO ? Math.PI * 2 / LOOP : .42), r = .56 + .2 * Math.sin(t * 2 + 1); probe.x = Math.cos(t + .6) * r * dish.form[0]; probe.z = Math.sin(t + .6) * r * .92 * dish.form[1]; touch(); }

function frame(now) {
  for (const [key, a] of [...anims]) { const k = clamp((now - a.at) / a.ms, 0, 1); a.step(lerp(a.from, a.to, a.e(k))); if (k >= 1 && anims.get(key) === a) { anims.delete(key); a.done?.(); } touch(); }
  if (DEMO && !CALM) { const s = ((now - t0) / 1000) % LOOP; rise = smooth(.35, 1.7, s) - smooth(LOOP - 1.1, LOOP - .05, s); walk(now); } else if (wander && !busy && tool === 'read') walk(now);
  if (!dirty) return; dirty--;
  probe.k = lerp(probe.k, 1, .2); if (probe.k < .99) touch(1);
  U.uS.value = lift(); dish.cut(...cutDir(), cutAt > 1.04 ? 9 : cutAt * far()); overlay(); renderer.render(scene, cam);
}
const loop = (now) => { requestAnimationFrame(loop); frame(now); };

// ---------- start ----------
buildPanel(); light(); undoMark(); resize(); press($('tool'), 'read'); press($('rise'), 1); say(HINT.read);
setDish(q.get('dish') && DISHES[q.get('dish')] ? q.get('dish') : NAMES[0], true)   // (the first dish is the one it opens with)
 .then(() => {
  if (!U.uA.value) return fail('The dish did not load. Check that the page runs from a server.');
  busy = false; document.body.classList.add('on'); $('skeleton').classList.add('gone'); setTimeout(() => $('skeleton').remove(), 600);
  if (q.has('thumb')) { tool = 'cut'; cutAt = .12; $('mark').hidden = true; }   // (the still: the dish cut open, filled with the scale)
  if (!BARE && !CALM) go('rise', 0, 1, 1600, (k) => { rise = k; }); touch(); requestAnimationFrame(loop); requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = true; }));
});
window.__lab = { addPhoto, addMap, OWN, NAMES, P, eye, grey, dish, probe, renderer, setDish, setTool, setRise, setDepth, setView, openPanel, reset, undo, under, screen, rule, frame, touch, fit, set wander(on) { wander = on; }, get state() { return { name, tool, rise, tall, cutAt, painted, past: past.length, busy, wander, W, H, free: { ...free }, info: { ...renderer.info.render } }; }, set cutAt(c) { anims.delete('cut'); cutAt = c; touch(); }, set rise(k) { anims.delete('rise'); rise = k; touch(); } };
