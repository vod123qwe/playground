// Forest Floor: the hand, the camera and the panel. The leaves are in physics.js, the picture in engine.js and shaders.js.
import { createEngine } from './engine.js?v=9';

const Q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), canvas = $('view'), THUMB = Q.has('thumb'), DEMO = Q.has('demo'), BARE = THUMB || DEMO || Q.has('bare');   // thumb: the board's tile (the hand sweeps without pressing), demo: it sweeps by itself, bare: no controls
if (BARE) document.body.classList.add('bare'); if (THUMB) document.body.classList.add('thumb');
const AMOUNT = [3000, 4500, 6000, 9000], DEF = { leaves: 2, brush: 100, blur: 100, haze: 100, detail: 'auto' }, KEY = 'lab.forest-floor', P = { ...DEF };
if (!BARE) try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEF) if (typeof s[k] === typeof DEF[k] && (typeof s[k] !== 'number' || Number.isFinite(s[k]))) P[k] = s[k]; if (!AMOUNT[P.leaves]) P.leaves = DEF.leaves; if (!['auto', 'full', 'light'].includes(P.detail)) P.detail = 'auto'; } catch { }
if (Q.has('leaves')) P.leaves = Math.max(0, AMOUNT.indexOf(+Q.get('leaves'))); const save = () => { if (!BARE) try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { } };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k, dt) => 1 - Math.exp(-k * dt), RING = 1.25, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let steps = 0, E = null; const bar = () => $('wait').style.setProperty('--k', Math.min(1, ++steps / 10));

/* ---- what the hand and the camera are doing ---- */
const cam = THUMB || DEMO ? { az: 0.06, el: 0.62, d: 7.6 } : { az: 0, el: 0.66, d: 12.6 }, want = { ...cam }, HOME = { ...cam }, AT = [0, 0.15, -0.6]; let aspect = 1.6, moved = true, post = true, focus = 12.6;
const hand = { x: 0, y: 0, in: false, down: false, p: [0, 0, 0], v: [0, 0, 0], on: false, k: 0 }, touches = new Map(); let swept = THUMB || DEMO, turn = null, T = 0, left = 0;
const ground = (x, z) => E.at(E.ground, x, z), S = { AX: 13, ZT: -11, ZP: 8.5 };
function aim() { const c = Math.cos(cam.el), fov = 2 * Math.atan(Math.tan(15.5 * Math.PI / 180) * clamp(1.45 / aspect, 1, 1.9)) * 180 / Math.PI; E.aim([AT[0] + cam.d * Math.sin(cam.az) * c, AT[1] + cam.d * Math.sin(cam.el), AT[2] + cam.d * Math.cos(cam.az) * c], AT, fov, aspect); }
function hit(x, y) { const d = E.ray(x, y), e = E.v.eye; let t = 0.5; for (let i = 0; i < 160; i++) { const q = [e[0] + d[0] * t, e[1] + d[1] * t, e[2] + d[2] * t], h = q[1] - ground(q[0], q[2]) - 0.12; if (h < 0.004) return q; t += Math.max(h * 0.55, 0.004); if (t > 60) break; } return null; }
function auto(t) { const a = t * 1.15; hand.in = true; hand.down = true; hand.x = 0.52 * Math.sin(a) * (0.75 + 0.25 * Math.sin(a * 0.31)); hand.y = -0.12 + 0.42 * Math.sin(a * 0.63 + 0.6); }

/* ---- size and quality: the picture is drawn a little smaller when the card cannot keep up ---- */
const LEVEL = [1, 0.85, 0.72, 0.6, 0.5]; let level = 0, slow = 0, seen = 0, easy = 0, tries = 2;
function fitSize() { const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), w = (r.width || innerWidth) * dpr, h = (r.height || innerHeight) * dpr, most = P.detail === 'full' ? 8.5e6 : P.detail === 'light' ? 1.1e6 : 2.9e6, k = Math.min(1, Math.sqrt(most / (w * h))) * (P.detail === 'auto' ? LEVEL[level] : 1);
  aspect = w / h; const L = E.look; L.shadow = P.detail === 'light' || (P.detail === 'auto' && level > 2) ? 2048 : 4096; L.steps = P.detail === 'light' || (P.detail === 'auto' && level > 1) ? 4 : 6; L.near = L.steps < 6 ? 130 : 84; L.mid = L.steps < 6 ? 62 : 38; E.resize(w, h, k); moved = true; }
function pace(dt) {   // (down when frames come late because of the card, and back up, twice at most, when the card turns out to have time)
  if (P.detail !== 'auto') return; seen++; slow += dt; if (seen < 45) return; const ms = slow / seen * 1000, card = E.q ? E.gpuMs : ms; seen = slow = 0;
  if (ms > 21 && card > 13 && level < LEVEL.length - 1) { level++; easy = 0; fitSize(); } else if (level && tries && E.q && card < 5 && ++easy > 3) { level--; tries--; easy = 0; fitSize(); } }

/* ---- one frame ---- */
let was = 0;
function tick(now) {
  requestAnimationFrame(tick); const real = Math.min((now - was) / 1000 || 0.016, 0.25); was = now; if (document.hidden || window.__halt) return; step(Math.min(real, 0.05), real); }
function step(dt, real = dt) {
  T += dt; if (DEMO || window.__auto) auto(T);
  const k = ease(9, dt); for (const a of ['az', 'el', 'd']) { const d = want[a] - cam[a]; if (Math.abs(d) > 2e-4) { cam[a] += d * k; moved = true; } }
  if (moved) aim(); const q = hand.in && !turn ? hit(hand.x, hand.y) : null, here = !!q && Math.abs(q[0]) < S.AX - 0.5 && q[2] > S.ZT + 0.5 && q[2] < S.ZP + 1, from = hand.p.slice(), v = [0, 0, 0];
  if (here) { if (hand.on) { v[0] = (q[0] - hand.p[0]) / Math.max(dt, 1e-3); v[2] = (q[2] - hand.p[2]) / Math.max(dt, 1e-3); } else from.splice(0, 3, ...q); if (q.some((a, i) => Math.abs(a - hand.p[i]) > 1e-4)) post = true; hand.p = q; } hand.on = here;
  const n = Math.hypot(v[0], v[2]), c = n > 38 ? 38 / n : 1, kv = ease(30, dt); hand.v[0] += (v[0] * c - hand.v[0]) * kv; hand.v[2] += (v[2] * c - hand.v[2]) * kv;
  const on = here && hand.down, go = Math.hypot(hand.v[0], hand.v[2]); if (on && go > 1 && !swept) { swept = true; $('hint').classList.remove('on'); }
  const kk = hand.k + ((here ? (hand.down ? 0.95 : 0.62) : 0) * (THUMB ? 0.9 : 1) - hand.k) * ease(14, dt); if (Math.abs(kk - hand.k) > 1e-3) post = true; hand.k = kk;
  const e = E.v.eye, f = E.v.f, to = clamp(here ? (hand.p[0] - e[0]) * f[0] + (hand.p[1] - e[1]) * f[1] + (hand.p[2] - e[2]) * f[2] : cam.d, 2, 30), df = (to - focus) * ease(6, dt); if (Math.abs(df) > 1e-3) { focus += df; post = true; }
  left += dt * 420; const sub = Math.min(Math.floor(left), 21); left = Math.min(left - sub, 1); const s = 0.6, [x, , z] = hand.p; let nr = [-(ground(x + s, z) - ground(x - s, z)) / (2 * s), 1, -(ground(x, z + s) - ground(x, z - s)) / (2 * s)]; const l = Math.hypot(...nr); nr = nr.map((a) => a / l);
  const R = RING * P.brush / 100, drew = E.frame(window.__ff.last = { dt, sub, moved, post, focus, broom: { a: from, b: hand.p, v: hand.v, r: R * 1.45, on: on && go > 0.3 }, ring: { p: hand.p, n: nr, r: R * (hand.down ? 0.94 : 1), k: hand.k } });
  if (drew && E.still <= 1) pace(real); moved = post = false; window.__drew = drew;
}

/* ---- pointer, wheel, keys ---- */
const spot = (e) => { const r = canvas.getBoundingClientRect(); hand.x = (e.clientX - r.left) / r.width * 2 - 1; hand.y = 1 - (e.clientY - r.top) / r.height * 2; }, spin = (dx, dy) => { want.az = clamp(want.az - dx * 0.0042, -0.8, 0.8); want.el = clamp(want.el + dy * 0.0036, 0.17, 1.3); }, zoom = (k) => { want.d = clamp(want.d * k, 4, 15); };
addEventListener('keydown', () => document.body.classList.add('keys'), true); addEventListener('pointerdown', () => document.body.classList.remove('keys'), true);   // (the focus ring is for the keyboard only)
canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { } canvas.focus({ preventScroll: true }); if (e.pointerType === 'touch') { touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { hand.down = hand.in = false; turn = 'two'; return; } } if (e.button === 2 || e.button === 1 || e.altKey) { turn = [e.clientX, e.clientY]; canvas.classList.add('turn'); return; } spot(e); hand.on = false; hand.in = hand.down = true; });
canvas.addEventListener('pointermove', (e) => { if (turn === 'two') { if (!touches.has(e.pointerId)) return; const a = [...touches.values()], m0 = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2], d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); touches.set(e.pointerId, [e.clientX, e.clientY]); const b = [...touches.values()], m1 = [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2]; spin(m1[0] - m0[0], m1[1] - m0[1]); zoom(d0 / Math.max(20, Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]))); return; }
  if (turn) { spin(e.clientX - turn[0], e.clientY - turn[1]); turn = [e.clientX, e.clientY]; return; } spot(e); hand.in = true; if (THUMB) hand.down = true; });
const up = (e) => { touches.delete(e.pointerId); if (turn && (turn !== 'two' || !touches.size)) { turn = null; canvas.classList.remove('turn'); } if (!THUMB) hand.down = false; if (e.pointerType === 'touch') hand.in = false; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!hand.down || THUMB) hand.in = hand.down = false; }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
if (!THUMB) canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0011)); }, { passive: false });
addEventListener('keydown', (e) => { if (BARE || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const K = { ArrowLeft: () => spin(34, 0), ArrowRight: () => spin(-34, 0), ArrowUp: () => spin(0, 34), ArrowDown: () => spin(0, -34), '+': () => zoom(0.88), '=': () => zoom(0.88), '-': () => zoom(1.14), 0: () => Object.assign(want, HOME), r: again, R: again }[e.key]; if (!K || (e.target !== canvas && e.target !== document.body && e.key !== 'r' && e.key !== 'R')) return; e.preventDefault(); K(); });
function again() { E.scatter(); }

/* ---- panel: every control is the lab's own ---- */
const ctl = {}; let HOST = null; if (!BARE && window.parent !== window) try { HOST = parent.LabHost ? parent.LabHost.panel(window) : null; } catch { } if (HOST) document.body.classList.add('hosted');
function apply() { E.look.lens = 0.055 * P.blur / 100; E.look.haze = P.haze / 100; E.wake(); moved = post = true; }
function openPanel(on) { document.body.classList.toggle('tuning', on); $('tune').setAttribute('aria-expanded', String(on)); $('panel').inert = !on; (on ? $('panel').querySelector('.lab-close') : $('tune')).focus({ preventScroll: true }); }
function buildPanel() {
  const UI = HOST ? parent.LabUI : window.LabUI, panel = HOST || $('panel'), set = (k, then = apply) => (v) => { P[k] = v; then(); save(); };
  if (!HOST) { const h = document.createElement('header'); h.className = 'lab-ph'; h.innerHTML = `<div><h2>Customize</h2><p>${matchMedia('(pointer: coarse)').matches ? 'One finger sweeps, two fingers turn the view and zoom.' : 'Hold and drag to sweep. Right drag turns the view, the wheel zooms.'}</p></div><button type="button" class="lab-close" aria-label="Close the panel">${UI.icon('close')}</button>`; h.querySelector('button').onclick = () => openPanel(false); panel.append(h); }
  let g = UI.group(panel, 'Sweeping', { open: true, key: 'forest-floor.sweeping' });
  ctl.leaves = UI.slider(g, { label: 'Leaves', min: 0, max: 3, step: 1, value: P.leaves, def: DEF.leaves, format: (v) => AMOUNT[v].toLocaleString('en'), onInput: set('leaves', () => { if (E.n !== AMOUNT[P.leaves]) E.setLeaves(AMOUNT[P.leaves]); }) });
  ctl.brush = UI.slider(g, { label: 'Broom', min: 50, max: 170, step: 5, unit: '%', value: P.brush, def: DEF.brush, onInput: set('brush') });
  g = UI.group(panel, 'Picture', { open: true, key: 'forest-floor.picture' });
  ctl.blur = UI.slider(g, { label: 'Lens blur', min: 0, max: 250, step: 5, unit: '%', value: P.blur, def: DEF.blur, onInput: set('blur') });
  ctl.haze = UI.slider(g, { label: 'Haze', min: 0, max: 300, step: 10, unit: '%', value: P.haze, def: DEF.haze, onInput: set('haze') });
  ctl.detail = UI.seg(g, { label: 'Detail', options: [['auto', 'Auto'], ['full', 'Full'], ['light', 'Light']], value: P.detail, onChange: set('detail', () => { level = 0; fitSize(); }) });
  let foot = HOST && parent.LabHost.footer ? parent.LabHost.footer(window) : null; if (!foot) { foot = document.createElement('div'); foot.className = 'lab-pfoot'; panel.append(foot); }
  UI.actions(foot, [{ label: 'Reset all', onClick: () => { const n = P.leaves, d = P.detail; Object.assign(P, DEF); for (const k in ctl) ctl[k].set(P[k]); if (n !== P.leaves) E.setLeaves(AMOUNT[P.leaves]); if (d !== P.detail) fitSize(); Object.assign(want, HOME); apply(); save(); } }, { label: 'Scatter again', onClick: again }]).row.style.flex = '1';
}

/* ---- start ---- */
try {
  E = await createEngine(canvas, new URL('assets/', import.meta.url).href, bar); window.__ff = { E, P, step, hand, want, cam, LEVEL, get level() { return level; } }; bar(); await E.ready; bar();
  if (Q.has('cam')) { const [a, b, c] = Q.get('cam').split(',').map(Number); Object.assign(want, { az: a, el: b, d: c }); Object.assign(cam, want); }
  aim(); fitSize(); aim(); E.setLeaves(AMOUNT[P.leaves]); apply(); new ResizeObserver(() => fitSize()).observe(canvas);
  if (!BARE) { buildPanel(); if (!HOST) $('tune').onclick = () => openPanel(true); } requestAnimationFrame((t) => { was = t; tick(t); });
  await sleep(BARE ? 500 : 250); canvas.classList.add('on'); $('wait').classList.add('off'); if (!swept) $('hint').classList.add('on'); window.__ready = true;
} catch (err) {
  console.error(err); $('wait').remove(); const d = document.createElement('div'); d.className = 'sorry'; d.style.backgroundImage = 'url(assets/still.jpg)'; d.innerHTML = '<p></p>'; d.firstChild.textContent = err.message === 'no-webgpu' ? 'This forest needs WebGPU. Open it in a current Chrome, Edge or Safari.' : 'The leaves did not load. Reload the page to try again.'; document.body.append(d); $('tune').style.display = 'none'; window.__ready = true;
}
