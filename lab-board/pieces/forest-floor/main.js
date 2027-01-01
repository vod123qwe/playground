// Forest Floor: the hand, the camera and the panel. The leaves are in physics.js, the soil in earth.js, the strawberries and the wind in plants.js, the picture in engine.js and shaders.js.
import { createEngine } from './engine.js?v=35';

const Q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), canvas = $('view'), THUMB = Q.has('thumb'), DEMO = Q.has('demo'), TECH = ['sleep', 'rest', 'wind'].indexOf(Q.get('tech')) + 1, BARE = THUMB || DEMO || TECH > 0 || Q.has('bare');   // thumb: the board's tile (the hand sweeps without pressing), demo: it sweeps by itself, bare: no controls
if (BARE) document.body.classList.add(TECH ? 'tech' : 'bare'); if (THUMB) document.body.classList.add('thumb');
const AMOUNT = [3000, 4500, 6000, 9000], CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, DEF = { leaves: 2, brush: 100, wind: CALM ? 0 : 100, grow: 100, scoop: 100, firm: 100, blur: 100, haze: 100, detail: 'auto' }, KEY = 'lab.forest-floor', P = { ...DEF };
if (!BARE) try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEF) if (typeof s[k] === typeof DEF[k] && (typeof s[k] !== 'number' || Number.isFinite(s[k]))) P[k] = s[k]; if (!AMOUNT[P.leaves]) P.leaves = DEF.leaves; if (!['auto', 'full', 'light'].includes(P.detail)) P.detail = 'auto'; } catch { }
if (Q.has('leaves')) P.leaves = Math.max(0, AMOUNT.indexOf(+Q.get('leaves'))); const save = () => { if (!BARE) try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { } };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k, dt) => 1 - Math.exp(-k * dt), RING = 1.25, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let steps = 0, E = null; const bar = () => $('wait').style.setProperty('--k', Math.min(1, ++steps / 15));

/* ---- what the hand and the camera are doing ---- */
const cam = THUMB || DEMO ? { az: 0.06, el: 0.62, d: 7.6, x: 0, z: -0.6 } : TECH ? { az: 0.06, el: 0.62, d: [0, 9.6, 5.2, 8.8][TECH], x: 0, z: -0.6 } : { az: 0, el: 0.66, d: 12.6, x: 0, z: -0.6 }, want = { ...cam }, HOME = { ...cam }, AT = [0, 0.15, -0.6]; let aspect = 1.6, moved = true, post = true, focus = 12.6;
const hand = { x: 0, y: 0, in: false, down: false, p: [0, 0, 0], v: [0, 0, 0], on: false, k: 0, px: [0, 0], far: 0, still: 0, sown: false, over: null, o: 0, op: [0, 0, 0], or: 0.3, bare: false, work: 0, asked: 0, tol: 20 }, spots = [], touches = new Map(); let swept = THUMB || DEMO, turn = null, T = 0, left = 0;
let tool = 'sweep';   // what the hand does: sweep, dig or fill
const ground = (x, z) => E.at(E.ground, x, z), plain = (x, z) => E.at(tool === 'sweep' ? E.ground : E.earth.ground0, x, z), S = { AX: 13, ZT: -11, ZP: 8.5 };   // (plain: while the hand digs it stays over the place it points at, though the soil under it goes down)
function aim() { AT[0] = cam.x; AT[2] = cam.z; AT[1] = 0.15 + 0.45 * clamp((9 - cam.d) / 6, 0, 1); const c = Math.cos(cam.el), fov = 2 * Math.atan(Math.tan(15.5 * Math.PI / 180) * clamp(1.45 / aspect, 1, 1.9)) * 180 / Math.PI; E.aim([AT[0] + cam.d * Math.sin(cam.az) * c, AT[1] + cam.d * Math.sin(cam.el), AT[2] + cam.d * Math.cos(cam.az) * c], AT, fov, aspect); }
function hit(x, y) { const d = E.ray(x, y), e = E.v.eye; let t = 0.5; for (let i = 0; i < 160; i++) { const q = [e[0] + d[0] * t, e[1] + d[1] * t, e[2] + d[2] * t], h = q[1] - plain(q[0], q[2]) - 0.12; if (h < 0.004) return q; t += Math.max(h * 0.55, 0.004); if (t > 60) break; } return null; }
function auto(t) { const a = t * 1.15; hand.in = true; hand.down = true; hand.x = 0.52 * Math.sin(a) * (0.75 + 0.25 * Math.sin(a * 0.31)); hand.y = -0.12 + 0.42 * Math.sin(a * 0.63 + 0.6); }

/* ---- ?tech=sleep | rest | wind: one technique made visible, for the Techniques page. The hand shows it once by itself, then it is yours ---- */
let mine = false, said = '', calm = 0, touched = true;
function note(a, b) { if (said === a + b) return; said = a + b; const h = $('hint'); h.textContent = a; if (b) { const i = document.createElement('span'); i.textContent = b; h.append(i); } h.classList.toggle('two', !!b); h.classList.add('on'); }
function show() {
  if (TECH < 3 && !mine) { const k = (T - 1.2) % 9; if (T > 1.2 && k < (TECH === 1 ? 4.4 : 1.7)) { auto(k + 0.35); hand.far = 99; } else hand.in = hand.down = false; }
  const n = E.phys.awake, m = Math.min(E.still, 48); if (TECH === 1) note(n ? n.toLocaleString('en') + ' of ' + E.n.toLocaleString('en') + ' leaves awake' : 'All ' + E.n.toLocaleString('en') + ' asleep'); else if (TECH === 2) note('One frame', E.asleep ? 'At rest, nothing is drawn' : m < 2 ? 'Moving' : m + ' of 48 frames'); else note('Light is where the wind is');
}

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
  T += dt; if (DEMO || window.__auto) auto(T); if (TECH) show();
  const k = ease(9, dt); for (const a of ['az', 'el', 'd', 'x', 'z']) { const d = want[a] - cam[a]; if (Math.abs(d) > 2e-4) { cam[a] += d * k; moved = true; } }
  if (moved) aim(); const q = hand.in && !turn ? hit(hand.x, hand.y) : null, here = !!q && Math.abs(q[0]) < S.AX - 0.5 && q[2] > S.ZT + 0.5 && q[2] < S.ZP + 1, from = hand.p.slice(), v = [0, 0, 0];
  if (here) { if (hand.on) { v[0] = (q[0] - hand.p[0]) / Math.max(dt, 1e-3); v[2] = (q[2] - hand.p[2]) / Math.max(dt, 1e-3); } else from.splice(0, 3, ...q); if (q.some((a, i) => Math.abs(a - hand.p[i]) > 1e-4)) post = true; hand.p = q; } hand.on = here;
  const n = Math.hypot(v[0], v[2]), c = n > 38 ? 38 / n : 1, kv = ease(30, dt); hand.v[0] += (v[0] * c - hand.v[0]) * kv; hand.v[2] += (v[2] * c - hand.v[2]) * kv;
  const FL = E.flora, held = FL.held, go = Math.hypot(hand.v[0], hand.v[2]), soil = tool !== 'sweep', R = soil ? (tool === 'dig' ? 0.60 : 0.52) * P.scoop / 100 : RING * P.brush / 100, on = !soil && here && hand.down && !held && (hand.far > 5 || THUMB || DEMO || window.__auto);
  // a berry under the pointer, or in the hand
  const see = { ...E.v, h: canvas.clientHeight || innerHeight }; if (!THUMB && !DEMO) hand.over = held || soil ? null : hand.in && !turn && !hand.down ? FL.find(see, hand.x, hand.y, hand.tol) : null;
  let pull = null; if (held && hand.in) { const d = E.ray(hand.x, hand.y), ey = E.v.eye; pull = [0, 1, 2].map((i) => ey[i] + d[i] * hand.w); pull[1] = Math.max(pull[1], ground(pull[0], pull[2]) + 0.14); }
  // digging and filling: along the whole way the hand went, so a quick move leaves no gaps
  const Y = E.earth; if (soil && here && hand.down && !held) { const way = Math.hypot(hand.p[0] - from[0], hand.p[2] - from[2]), n = Math.min(8, Math.max(1, Math.ceil(way / (R * 0.45)))); for (let i = 1; i <= n; i++) { const x = from[0] + (hand.p[0] - from[0]) * i / n, z = from[2] + (hand.p[2] - from[2]) * i / n; if (tool === 'dig') Y.dig(x, z, R, dt / n, hand.v[0], hand.v[2]); else Y.pour(x, z, R, dt / n); }
    hand.work += dt; if (hand.work > 0.7) told(tool); if (tool === 'dig') for (const p of FL.list) if (!p.going && Math.hypot(p.x - hand.p[0], p.z - hand.p[2]) < R * 0.55 && (p.dug = (p.dug || 0) + dt) > 0.45) p.going = 1e-3; E.wake(true); }   // (a plant comes out when the hand digs right under it)
  Y.hold(FL.list.filter((p) => !p.going).map((p) => [p.x, p.z])); Y.firm = P.firm / 100; if (Y.busy || soil && hand.down) Y.step(dt); FL.shaken = Y.moving;
  // holding still on bare soil sows
  if (!soil && here && hand.down && !held && !hand.sown && hand.far <= 5 && !THUMB && !DEMO) { if (T - hand.asked > 0.12) { hand.asked = T; const [sx, , sz] = hand.p; spots.push({ x: sx, z: sz, r: 0.27, done: (n) => { hand.bare = n === 0 && ground(sx, sz) - E.at(E.near, sx, sz) < 0.16 && !Y.moving && FL.room(sx, sz) && !E.grass.near(sx, sz, 0.24); } }); } hand.still = hand.bare ? hand.still + dt : 0; if (hand.still > 0.55) { hand.sown = true; FL.sow(hand.p[0], hand.p[2]); E.wake(true); told('sow'); } } else if (!hand.down) { hand.still = 0; hand.bare = false; }
  for (const b of [...FL.loose, ...FL.fallen]) if (b.ask && spots.length < 12) { b.ask = false; const at = [b.p[0] + (b.v[0] || 0) * 0.12, b.p[2] + (b.v[2] || 0) * 0.12]; spots.push({ x: at[0], z: at[1], r: 0.3, done: (n, top) => { if (n) b.floor = top + 0.03; } }); }
  if (touched || hand.down || turn || T < 4 || TECH === 3) calm = T; touched = false; FL.wind = T - calm < (THUMB ? 2.5 : 30) || FL.list.some((p) => p.age < 24) ? P.wind / 100 : 0;   // (when nobody is here the wind drops, and the picture may rest)
  FL.pace = P.grow / 100; FL.step(dt, here && !held && !soil ? { p: hand.p, v: hand.v, r: R * 1.2, down: hand.down } : null, pull); if (held && !FL.held) { hand.down = false; hand.held = false; } if (FL.held && FL.held.loose) told('pick'); hints(dt, on && go > 1); if (on && go > 1 && !swept) { swept = true; told('sweep'); }
  const mark = FL.heldAt || hand.over?.c || null, oo = hand.o + ((mark ? 1 : 0) - hand.o) * ease(16, dt); if (Math.abs(oo - hand.o) > 1e-3) post = true; hand.o = oo; if (mark) { const kq = hand.o < 0.3 ? 1 : ease(30, dt); hand.op = hand.op.map((a, i) => a + (mark[i] - a) * kq); hand.or += ((FL.held ? (FL.held.loose || FL.held.f).s || FL.held.f?.size : hand.over.size) * 0.5 * 1.5 - hand.or) * kq; }
  const kk = hand.k + (((here || mark) ? (hand.down ? 0.95 : 0.62) : 0) * (THUMB ? 0.9 : 1) - hand.k) * ease(14, dt); if (Math.abs(kk - hand.k) > 1e-3) post = true; hand.k = kk;
  const e = E.v.eye, f = E.v.f, fp = mark || hand.p, to = clamp(here || mark ? (fp[0] - e[0]) * f[0] + (fp[1] - e[1]) * f[1] + (fp[2] - e[2]) * f[2] : cam.d, 2, 30), df = (to - focus) * ease(6, dt); if (Math.abs(df) > 1e-3) { focus += df; post = true; }
  left += dt * 420; const sub = Math.min(Math.floor(left), 21); left = Math.min(left - sub, 1); const s = 0.6, [x, , z] = hand.p; let nr = [-(plain(x + s, z) - plain(x - s, z)) / (2 * s), 1, -(plain(x, z + s) - plain(x, z - s)) / (2 * s)]; const l = Math.hypot(...nr); nr = nr.map((a) => a / l);
  const so = hand.sown && hand.down ? 1 : clamp(hand.still / 0.55, 0, 1), br = mix3(R * (hand.down ? 0.94 : 1), 0.24, so * so * (3 - 2 * so)), toEye = [0, 1, 2].map((i) => e[i] - hand.op[i]), te = Math.hypot(...toEye), o = hand.o, rn = nr.map((a, i) => a * (1 - o) + toEye[i] / te * o), rl = Math.hypot(...rn); if (so > 0) post = true;
  const drew = E.frame(window.__ff.last = { dt, sub, moved, post, focus, broom: { a: from, b: hand.p, v: hand.v, r: R * 1.45, on: on && go > 0.3 }, ring: { p: hand.p.map((a, i) => a * (1 - o) + hand.op[i] * o), n: rn.map((a) => a / rl), r: mix3(br, hand.or, o), k: hand.k }, spots });
  if (drew && E.still <= 1) pace(real); moved = post = false; window.__drew = drew;
}

const mix3 = (a, b, k) => a + (b - a) * k;
/* one short line at a time, and each is gone for good once the hand has done it */
const SAY = { sweep: 'Hold and drag to sweep the leaves', sow: 'Hold still on bare soil to sow a wild strawberry', pick: 'Pull a red berry to pick it', dig: 'Hold and drag to dig', fill: 'Hold to pour fresh soil' }, done = {}; let brushed = 0, line = '';
function told(k) { done[k] = true; if (line === k) say(''); }
function say(k) { if (line === k) return; line = k; const h = $('hint'); h.classList.toggle('on', !!k && !BARE); if (k) h.textContent = SAY[k]; }
function hints(dt, sweeping) { if (BARE || !window.__ready) return; if (sweeping) brushed += dt; if (tool !== 'sweep') { say(done[tool] ? '' : tool); return; } say(!done.sweep ? 'sweep' : !done.sow ? (brushed > 1.4 ? 'sow' : '') : !done.pick && E.flora.ripe ? 'pick' : ''); }

/* ---- pointer, wheel, keys ---- */
const spot = (e) => { const r = canvas.getBoundingClientRect(); hand.x = (e.clientX - r.left) / r.width * 2 - 1; hand.y = 1 - (e.clientY - r.top) / r.height * 2; }, spin = (dx, dy) => { want.az = clamp(want.az - dx * 0.0042, -0.8, 0.8); want.el = clamp(want.el + dy * 0.0036, 0.17, 1.3); }, zoom = (k, x = hand.x, y = hand.y) => {   // (closer means closer to what is under the pointer, further means back to the middle)
  const d = clamp(want.d * k, 2.6, 15), q = d < want.d ? hit(x, y) : null, m = d < want.d ? 1 - d / want.d : clamp((d - want.d) / Math.max(HOME.d - want.d, 0.01), 0, 1), to = d < want.d ? q && [q[0], q[2]] : [HOME.x, HOME.z]; if (to) { want.x = clamp(want.x + (to[0] - want.x) * m, -5, 5); want.z = clamp(want.z + (to[1] - want.z) * m, -5, 3.2); } want.d = d; };
addEventListener('keydown', () => document.body.classList.add('keys'), true); addEventListener('pointerdown', () => document.body.classList.remove('keys'), true);   // (the focus ring is for the keyboard only)
for (const n of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(n, () => { touched = true; }, { passive: true, capture: true });   // (any sign of a person brings the wind back)
canvas.addEventListener('pointerdown', (e) => { mine = true; try { canvas.setPointerCapture(e.pointerId); } catch { } canvas.focus({ preventScroll: true }); if (e.pointerType === 'touch') { touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { hand.down = hand.in = false; if (E.flora.held) E.flora.letGo(); turn = 'two'; return; } } if (e.button === 2 || e.button === 1 || e.altKey) { turn = [e.clientX, e.clientY]; canvas.classList.add('turn'); return; } spot(e); hand.on = false; hand.in = hand.down = true; hand.px = [e.clientX, e.clientY]; hand.far = hand.still = 0; hand.sown = hand.bare = false; hand.asked = -1; hand.tol = e.pointerType === 'touch' ? 34 : 20;
  const b = THUMB || tool !== 'sweep' ? null : E.flora.find({ ...E.v, h: canvas.clientHeight || innerHeight }, hand.x, hand.y, hand.tol); if (b) { E.flora.grab(b); hand.w = b.w; hand.op = b.c.slice(); hand.or = b.size * 0.75; canvas.classList.add('hold'); } });
canvas.addEventListener('pointermove', (e) => { if (turn === 'two') { if (!touches.has(e.pointerId)) return; const a = [...touches.values()], m0 = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2], d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); touches.set(e.pointerId, [e.clientX, e.clientY]); const b = [...touches.values()], m1 = [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2]; spin(m1[0] - m0[0], m1[1] - m0[1]); const r = canvas.getBoundingClientRect(); zoom(d0 / Math.max(20, Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1])), (m1[0] - r.left) / r.width * 2 - 1, 1 - (m1[1] - r.top) / r.height * 2); return; }
  if (turn) { spin(e.clientX - turn[0], e.clientY - turn[1]); turn = [e.clientX, e.clientY]; return; } spot(e); hand.in = true; if (hand.down) hand.far = Math.max(hand.far, Math.hypot(e.clientX - hand.px[0], e.clientY - hand.px[1])); if (THUMB) hand.down = true; });
const up = (e) => { touches.delete(e.pointerId); if (turn && (turn !== 'two' || !touches.size)) { turn = null; canvas.classList.remove('turn'); } if (!THUMB) hand.down = false; canvas.classList.remove('hold'); if (E.flora.held) E.flora.letGo(); if (e.pointerType === 'touch') hand.in = false; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!hand.down || THUMB) hand.in = hand.down = false; }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
if (!THUMB) canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0011)); }, { passive: false });
addEventListener('keydown', (e) => { if (BARE || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const K = { ArrowLeft: () => spin(34, 0), ArrowRight: () => spin(-34, 0), ArrowUp: () => spin(0, 34), ArrowDown: () => spin(0, -34), '+': () => zoom(0.88, 0, 0), '=': () => zoom(0.88, 0, 0), '-': () => zoom(1.14), 0: () => Object.assign(want, HOME), r: again, R: again, 1: () => take('sweep'), 2: () => take('dig'), 3: () => take('fill') }[e.key]; if (!K || (e.target !== canvas && e.target !== document.body && !/^[rR123]$/.test(e.key))) return; e.preventDefault(); K(); });
function again() { E.scatter(); }
function take(t) { if (hand.down) return; tool = t; hand.work = 0; for (const b of $('tool').children) { const on = b.dataset.v === t; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; } post = true; }
function buildTools() { const box = $('tool'), all = [...box.children]; (window.LabUI || {}).segThumb?.(box); for (const b of all) b.onclick = () => take(b.dataset.v); box.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; take(b.dataset.v); b.focus(); }; take('sweep'); }

/* ---- panel: every control is the lab's own ---- */
const ctl = {}; let HOST = null; if (!BARE && window.parent !== window) try { HOST = parent.LabHost ? parent.LabHost.panel(window) : null; } catch { } if (HOST) document.body.classList.add('hosted');
function apply() { E.look.lens = 0.055 * P.blur / 100; E.look.haze = P.haze / 100; E.wake(); moved = post = true; }
function openPanel(on) { document.body.classList.toggle('tuning', on); $('tune').setAttribute('aria-expanded', String(on)); $('panel').inert = !on; (on ? $('panel').querySelector('.lab-close') : $('tune')).focus({ preventScroll: true }); }
function buildPanel() {
  const UI = HOST ? parent.LabUI : window.LabUI, panel = HOST || $('panel'), set = (k, then = apply) => (v) => { P[k] = v; then(); save(); };
  if (!HOST) { const h = document.createElement('header'); h.className = 'lab-ph'; h.innerHTML = `<div><h2>Customize</h2><p>${matchMedia('(pointer: coarse)').matches ? 'One finger sweeps, digs or fills, two fingers turn the view and zoom. In Sweep, hold still on bare soil to sow.' : 'Hold and drag to sweep, dig or fill. In Sweep, hold still on bare soil to sow. Right drag turns the view, the wheel zooms.'}</p></div><button type="button" class="lab-close" aria-label="Close the panel">${UI.icon('close')}</button>`; h.querySelector('button').onclick = () => openPanel(false); panel.append(h); }
  let g = UI.group(panel, 'Sweeping', { open: true, key: 'forest-floor.sweeping' });
  ctl.leaves = UI.slider(g, { label: 'Leaves', min: 0, max: 3, step: 1, value: P.leaves, def: DEF.leaves, format: (v) => AMOUNT[v].toLocaleString('en'), onInput: set('leaves', () => { if (E.n !== AMOUNT[P.leaves]) E.setLeaves(AMOUNT[P.leaves]); }) });
  ctl.brush = UI.slider(g, { label: 'Broom', min: 50, max: 170, step: 5, unit: '%', value: P.brush, def: DEF.brush, onInput: set('brush') });
  g = UI.group(panel, 'Soil', { open: true, key: 'forest-floor.soil' });
  ctl.scoop = UI.slider(g, { label: 'Hand size', min: 60, max: 180, step: 5, unit: '%', value: P.scoop, def: DEF.scoop, onInput: set('scoop') });
  ctl.firm = UI.slider(g, { label: 'Firmness', min: 40, max: 200, step: 5, unit: '%', value: P.firm, def: DEF.firm, onInput: set('firm', () => { E.earth.settle(); apply(); }) });
  g = UI.group(panel, 'Plants', { open: true, key: 'forest-floor.strawberries' });
  ctl.wind = UI.slider(g, { label: 'Wind', min: 0, max: 200, step: 5, unit: '%', value: P.wind, def: DEF.wind, onInput: set('wind') });
  ctl.grow = UI.slider(g, { label: 'Growth speed', min: 25, max: 400, step: 25, unit: '%', value: P.grow, def: DEF.grow, onInput: set('grow') });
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
  aim(); fitSize(); aim(); E.tech = TECH; if (TECH === 1 || TECH === 2) P.wind = 0; E.setLeaves(AMOUNT[P.leaves]); apply(); new ResizeObserver(() => fitSize()).observe(canvas);
  if (!BARE) { buildTools(); buildPanel(); if (!HOST) $('tune').onclick = () => openPanel(true); } requestAnimationFrame((t) => { was = t; tick(t); });
  if (TECH === 3) { for (const [x, z] of [[-1.7, -0.7], [0.1, -0.2], [1.8, -0.9], [-0.6, -2.1], [1.0, 1.1]]) E.flora.sow(x, z); P.grow = 2400; for (let i = 0; i < 66; i++) { step(1 / 30); if (i % 6 === 5) await E.dev.queue.onSubmittedWorkDone(); } P.grow = 100; E.flora.fallen = []; }   // (grown before the curtain goes up)
  await sleep(BARE ? 500 : 250); canvas.classList.add('on'); $('wait').classList.add('off'); window.__ready = true; if (TECH || swept) done.sweep = true; else say('sweep');
} catch (err) {
  console.error(err); $('wait').remove(); const d = document.createElement('div'); d.className = 'sorry'; d.style.backgroundImage = 'url(assets/still.jpg)'; d.innerHTML = '<p></p>'; d.firstChild.textContent = err.message === 'no-webgpu' ? 'This forest needs WebGPU. Open it in a current Chrome, Edge or Safari.' : 'The leaves did not load. Reload the page to try again.'; document.body.append(d); $('tune').style.display = 'none'; window.__ready = true;
}
