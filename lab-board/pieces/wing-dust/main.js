// Wing Dust: a butterfly of real matter that turns into a butterfly of small lights under the hand. The turning itself lives in shared/techniques/dissolve.js.
import * as THREE from 'three';
import { createDissolve } from '../../shared/techniques/dissolve.js?v=1';

const Q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), canvas = $('view');
const THUMB = Q.has('thumb'), DEMO = Q.has('demo'), BARE = THUMB || DEMO || Q.has('bare');   // thumb: the board's tile (no zoom, still until it is touched), demo: a hand of its own shows it, bare: the piece alone
if (BARE) document.body.classList.add('bare');

/* ---- what the panel can change; kept for the next visit, except in the tile ---- */
const PAL = {   // the lights: from the black, from the orange, from the white, along the veins, the few that differ, and the hot edge of the wave
  Natural: [[.16, .40, 1], [1, .36, .07], [.86, .93, 1], [.52, .80, 1], [.80, .92, 1], [1.2, .62, .24]],
  Ice: [[.12, .34, 1], [.26, .58, 1], [.90, .96, 1], [.66, .88, 1], [1, .66, .30], [.40, .80, 1.35]],
  Ember: [[.80, .13, .04], [1, .46, .08], [1, .88, .66], [1, .62, .24], [1, .92, .78], [1.3, .48, .10]],
  Aurora: [[.08, .72, .56], [.56, .26, 1], [.84, 1, .95], [.34, 1, .76], [1, .72, .95], [.45, 1.15, .85]],
};
const DEF = { colour: 'Natural', gain: 100, size: 100, brush: 100, push: 100, swirl: 100, scatter: 100, turns: 'all', speed: 100, hold: .4 }, KEY = 'lab.wing-dust', P = { ...DEF };
if (!BARE) try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEF) if (typeof s[k] === typeof DEF[k] && (typeof s[k] !== 'number' || Number.isFinite(s[k]))) P[k] = s[k]; if (!PAL[P.colour]) P.colour = DEF.colour; if (P.turns !== 'hand') P.turns = 'all'; } catch { }
const save = () => { if (!BARE) try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { } };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches && !Q.has('motion'), coarse = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x05080c); renderer.autoClear = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, .2, 120);

/* the picture's own measures, as in tools/prep.py: pixels of the scan's view → units (the butterfly is 10 across) */
const PX = 139, CX = 957.5, CY = 520, BOX = [244, 256, 1668, 884];
const X0 = (BOX[0] - CX) / PX, X1 = (BOX[2] - CX) / PX, Y0 = (CY - BOX[3]) / PX, Y1 = (CY - BOX[1]) / PX, LIFT = 1.15;


const load = (u, srgb) => new THREE.TextureLoader().loadAsync('assets/' + u).then((t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; });
const [tColor, tMaps, tBody] = await Promise.all([load('color.webp', 1), load('maps.png'), load('body.webp', 1)]);

/* ---- how a wing is bent right now: one function for the wing, its grains and its shadow ---- */
const wing = { value: new THREE.Vector2(.2, .2) };
const DEFORM = /* glsl */`
  uniform vec2 uWing;
  vec3 deform(vec3 p) {
    if (abs(p.z) > 1e-5) return p;                    // the body and the feelers stand still, only the flat wings bend
    float s = p.x < 0. ? -1. : 1., t = max(abs(p.x) - .28, 0.), a = p.x < 0. ? uWing.x : uWing.y, k = smoothstep(0., 4.6, t);
    return vec3(t > 0. ? s * (.28 + t * cos(a)) : p.x, p.y, p.z + t * sin(a) * (1. - .052 * t) + k * (.16 * sin(p.y * .62 + .2) + .05 * sin(p.y * 1.7 + t * .8)));
  }`;
const deformJS = (x, y, o) => { const s = x < 0 ? -1 : 1, t = Math.max(Math.abs(x) - .28, 0), a = x < 0 ? wing.value.x : wing.value.y, q = Math.min(1, t / 4.6), k = q * q * (3 - 2 * q); return o.set(t > 0 ? s * (.28 + t * Math.cos(a)) : x, y, t * Math.sin(a) * (1 - .052 * t) + k * (.16 * Math.sin(y * .62 + .2) + .05 * Math.sin(y * 1.7 + t * .8))); };

/* ---- the body's shape: rings along its axis (stand-in until the full scan is in) ---- */
const RING = [[322, 5, 5, .10], [330, 15, 13, .12], [342, 23, 20, .14], [356, 25, 22, .14], [368, 24, 21, .14], [378, 31, 27, .15], [394, 44, 38, .17], [420, 49, 44, .18], [446, 49, 45, .18], [468, 42, 39, .16], [482, 29, 30, .13], [496, 26, 27, .11], [540, 26, 26, .09], [600, 27, 26, .07], [660, 28, 26, .05], [705, 27, 25, .03], [730, 21, 19, .02], [743, 11, 10, .01], [748, 2, 2, .01]];
const bg = new THREE.BufferGeometry(); { const N = 40, seg = 90, pos = [], uv = [], ix = []; const at = (y, k) => { let i = 0; while (i < RING.length - 2 && RING[i + 1][0] < y) i++; const a = RING[i], b = RING[i + 1], f = (y - a[0]) / (b[0] - a[0]), g = f * f * (3 - 2 * f); return a[k] + (b[k] - a[k]) * (k === 3 ? f : g); };
  for (let j = 0; j <= seg; j++) { const y = 322 + (748 - 322) * j / seg, w = at(y, 1), h = at(y, 2), z = at(y, 3); for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), X = 959 + c * w; pos.push((X - CX) / PX, (CY - y) / PX, z + s * h / PX); uv.push((959 + c * w * .93 - 890) / 135, 1 - (y - 300) / 470); if (i < N && j < seg) { const q = j * (N + 1) + i; ix.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); } } }
  bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(ix); bg.computeVertexNormals(); }
const onBody = (x, y) => Math.abs(x - .01) < .34 && y > -1.64 && y < 1.44;

/* ---- where the grains live. On the wings: rows around the root, each tip over the foot of the next row, like tiles on a roof;
   the wing's own shader counts the same rows, so the scale that turns into a light is the one that is missing. On the body and the feelers: anywhere. ---- */
const mc = document.createElement('canvas'); mc.width = tMaps.image.width; mc.height = tMaps.image.height; const mx = mc.getContext('2d', { willReadFrequently: true }); mx.drawImage(tMaps.image, 0, 0); const MD = mx.getImageData(0, 0, mc.width, mc.height).data;
const onWing = (x, y) => { const u = (x - X0) / (X1 - X0), v = (Y1 - y) / (Y1 - Y0); if (u <= 0 || v <= 0 || u >= 1 || v >= 1) return 0; return MD[((v * mc.height | 0) * mc.width + (u * mc.width | 0)) * 4]; };
const grid = +Q.get('side') || (coarse ? 300 : THUMB ? 400 : 512), more = Math.round(grid * grid * .06), side = Math.ceil(Math.sqrt(grid * grid + more)), homes = new Float32Array(side * side * 4).fill(-1), F = 512 / grid, LA = .0096 * F, WA = .01175 * F, LEN = .0258 * F, WID = .0150 * F, TAU = 6.2831853;
const FEEL = [[[948, 322], [925, 292], [893, 255], [856, 213], [828, 190], [797, 179]], [[974, 325], [1004, 291], [1040, 250], [1075, 213], [1106, 187], [1138, 178]]].map((pts) => new THREE.CatmullRomCurve3(pts.map(([x, y], i) => new THREE.Vector3((x - CX) / PX, (CY - y) / PX, .16 + .34 * Math.sin(i / 5 * 1.9)))));
const bodyPoint = (() => { let out = 0; const p = bg.attributes.position, n = bg.attributes.normal, u = bg.attributes.uv, ix = bg.index, sum = []; let s = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2)); s += b.sub(a).cross(c.sub(a)).length(); sum.push(s); } for (let i = 0; i < p.count; i++) out += p.getX(i) * n.getX(i); out = Math.sign(out);
  return () => { const t = Math.random() * s; let lo = 0, hi = sum.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (sum[m] < t) lo = m + 1; else hi = m; } let q = Math.random(), w = Math.random(); if (q + w > 1) { q = 1 - q; w = 1 - w; } const id = [0, 1, 2].map((k) => ix.getX(lo * 3 + k)), W = [1 - q - w, q, w], mix = (at, k) => id.reduce((e, v, i) => e + at.array[v * at.itemSize + k] * W[i], 0); return { p: [0, 1, 2].map((k) => mix(p, k)), n: [0, 1, 2].map((k) => out * mix(n, k)), u: [mix(u, 0), mix(u, 1)] }; }; })();
{ let n = 0, all = 0; const cap = side * side - more; for (let k = 0; k * LA < 7; k++) { const r = k * LA + LEN / 2, m = Math.max(1, Math.floor(TAU * r / WA)), off = (k * .618034) % 1; for (let c = 0; c <= m; c++) { const a = ((c + .5 - off) / m - .5) * TAU, x = .2 + Math.cos(a) * r, y = .55 + Math.sin(a) * r; if (x < 0) continue;
    for (const s of [-1, 1]) if (onWing(s * x, y) > 120) { all++; if (n < cap) homes.set([s * x, y, 0, Math.random()], n++ * 4); } } }
  const o = new THREE.Vector3(), feel = Math.round(more * .12); for (let i = 0; i < more - 8; i++) { if (i < feel) { FEEL[i & 1].getPointAt(Math.random(), o); homes.set([o.x + (Math.random() - .5) * .02, o.y + (Math.random() - .5) * .02, o.z, Math.random()], n++ * 4); } else { const { p } = bodyPoint(); homes.set([p[0], p[1], p[2] || .001, Math.random()], n++ * 4); } }
  console.info('scales', all, 'room for', cap, 'and', more, 'for the body'); }
const ROWS = /* glsl */`
  #define LA ${LA.toFixed(6)}
  #define WA ${WA.toFixed(6)}
  #define LEN ${LEN.toFixed(6)}
  float rows(float k) { return max(1., floor(${TAU} * (k * LA + LEN * .5) / WA)); }
  // one scale: b.x across (-1..1), b.y along (0 at its foot, 1 at its tip); the tip has teeth, as real ones do
  float tip(float x) { return 1. - .24 * x * x - .085 * abs(sin(x * 6.6 + .4)); }
  vec2 placeOf(float s, float k, float c) { float m = rows(k), a = ((c + .5 - fract(k * .618034)) / m - .5) * ${TAU}, r = k * LA + LEN * .5; return vec2(s * (.2 + cos(a) * r), .55 + sin(a) * r); }
  // which scale lies on top here: its place, and where on it we are
  vec2 scaleAt(vec2 p, out vec2 b, out float id) {
    float s = p.x < 0. ? -1. : 1.; vec2 q = vec2(abs(p.x) - .2, p.y - .55); float r = length(q), th = atan(q.y, q.x) / ${TAU} + .5, k0 = floor(r / LA), k = k0, c = 0.; b = vec2(0.);
    for (int i = 2; i >= 0; i--) { k = max(k0 - float(i), 0.); b.y = (r - k * LA) / LEN; float u = th * rows(k) + fract(k * .618034); c = floor(u); b.x = (u - c) * 2. - 1.; if (b.y < tip(b.x)) break; }
    id = fract(sin(k * 12.9898 + c * 78.233 + s) * 43758.5453); return placeOf(s, k, c); }`;

const pal = PAL[P.colour].map((c) => ({ value: new THREE.Vector3(...c) })), HAND = coarse ? 1.9 : 1.75;
const dust = createDissolve(THREE, renderer, { side, homes, deform: DEFORM, uniforms: { uWing: wing, uHot: pal[5] }, radius: HAND, floor: -LIFT + .02 });

/* ---- the light on the real butterfly: a warm lamp up on the left, a cold edge from behind, the rest is night ---- */
const SUN = new THREE.Vector3(-.50, 1, -.30).normalize();
{ const room = new THREE.Scene(), box = (w, h, x, y, z, v, c = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(v), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(30), new THREE.MeshBasicMaterial({ color: new THREE.Color(.10, .13, .19), side: THREE.BackSide })));
  box(10, 8, -9, 13, -7, 10, 0xffe9cf); box(3, 14, 13, 7, -9, 9, 0x9cc4ff); box(18, 2.5, 0, 6, -16, 8, 0x8fb8ff); box(9, 5, 7, 14, 8, 1.6, 0xfff4e6); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(room, .03).texture; scene.environmentIntensity = .62; }
const sun = new THREE.PointLight(0xffe4c4, 330, 0, 2); sun.position.set(-7.2, 6.4, -5.2);   // low and near: it slides over the veins and leaves the far wing darker
 const rim = new THREE.DirectionalLight(0x86b4ff, 1.5); rim.position.set(9, 5, -13); scene.add(sun, rim);

const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; const stand = new THREE.Group(); stand.position.y = LIFT; stand.add(root); scene.add(stand);
const maps = { uColor: { value: tColor }, uMaps: { value: tMaps }, uBox: { value: new THREE.Vector4(X0, Y0, X1 - X0, Y1 - Y0) } };
const SHARE = /* glsl */`uniform sampler2D uColor, uMaps; uniform vec4 uBox; vec2 wuv(vec3 p) { return (p.xy - uBox.xy) / uBox.zw; }`;

const SILK = /* glsl */`float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); } float silk(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1., 0.)), f.x), mix(hs(i + vec2(0., 1.)), hs(i + vec2(1., 1.)), f.x), f.y); }`;

/* ---- the wings ---- */
const sheet = new THREE.PlaneGeometry(X1 - X0, Y1 - Y0, 200, 88); sheet.translate((X0 + X1) / 2, (Y0 + Y1) / 2, 0);
const VHEAD = `${DEFORM}\n varying vec3 vRest, vTx, vTy;`, VNORM = `vRest = position; vec3 dH = deform(position), dX = deform(position + vec3(.03, 0., 0.)) - dH, dY = deform(position + vec3(0., .03, 0.)) - dH; vTx = normalize(normalMatrix * dX); vTy = normalize(normalMatrix * dY); vec3 objectNormal = normalize(cross(dX, dY));`;
const relief = (ch, e, k) => `{ vec2 e = vec2(${e}, 0.); float h0 = texture2D(uMaps, wuv(vRest)).${ch}, hx = texture2D(uMaps, wuv(vRest + e.xyy)).${ch}, hy = texture2D(uMaps, wuv(vRest + e.yxy)).${ch}; normal = normalize(normal - (${k}) * faceDirection * ((hx - h0) * vTx + (hy - h0) * vTy)); }`;
const wingM = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: .55, specularIntensity: .32, alphaToCoverage: true, sheen: 1, sheenRoughness: .42, sheenColor: new THREE.Color(.07, .10, .24) });
wingM.onBeforeCompile = (s) => { Object.assign(s.uniforms, dust.uniforms, maps);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VHEAD).replace('#include <beginnormal_vertex>', VNORM).replace('#include <begin_vertex>', 'vec3 transformed = dH;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vRest, vTx, vTy; uniform vec3 uHot;\n' + SHARE + SILK + dust.glsl + ROWS)
    .replace('#include <map_fragment>', `vec4 mk = texture2D(uMaps, wuv(vRest)); float ed = (mk.r - .5) / max(fwidth(mk.r), 1e-4) + .5; if (ed <= 0.) discard; diffuseColor.a = clamp(ed, 0., 1.);
      float px = length(vec2(dFdx(vRest.x), dFdy(vRest.y))) * .7; vec2 b; float id; vec2 sp = scaleAt(vRest.xy, b, id); float gone = openAt(vec3(sp, 0.)).x; if (gone > 0.) discard;
      float fine = 1. - smoothstep(WA * .10, WA * .62, px), hair = 1. - smoothstep(WA * .02, WA * .07, px); vec3 tx = texture2D(uColor, wuv(vRest)).rgb, one = textureLod(uColor, wuv(vec3(sp, 0.)), 0.).rgb;
      float under = smoothstep(0., .30, tip(b.x) - b.y), foot = smoothstep(.98, .2, b.y), rib = .5 + .5 * sin(b.x * 25.);
      vec3 near = mix(tx, one, .45 + .4 * hair) * (.80 + .42 * id) * mix(1., .92 + .15 * rib, hair) * mix(1.18, 1., under) * (1. - .42 * foot * smoothstep(.75, .25, b.y)) + .004; vec3 wc = mix(tx, near, fine); diffuseColor.rgb = wc;`)
    .replace('#include <normal_fragment_maps>', relief('b', '.012', '.95') + relief('b', '.05', '.55') + `{ vec2 e = vec2(.011, 0.); vec3 lw = vec3(.5, .4, .1); float h0 = dot(tx, lw), hx = dot(texture2D(uColor, wuv(vRest + e.xyy)).rgb, lw), hy = dot(texture2D(uColor, wuv(vRest + e.yxy)).rgb, lw); normal = normalize(normal - 1.5 * faceDirection * ((hx - h0) * vTx + (hy - h0) * vTy));
        vec2 fp = vRest.xy - vec2(sign(vRest.x) * .12, .35); float fr = length(fp), fa = atan(fp.y, abs(fp.x)); vec2 fq = vec2(fa * 62., fr * 5.); float f0 = silk(fq), f1 = silk(vec2(fa * 150., fr * 13.) + 7.); normal = normalize(normal + (1. - fine * .7) * faceDirection * (vTx * -sin(fa) * sign(vRest.x) + vTy * cos(fa)) * ((f0 - .5) * .42 + (f1 - .5) * .40)); }
        normal = normalize(normal + fine * faceDirection * (vTx * (id - .5) * .36 + vTy * (fract(id * 57.3) - .5) * .36));`)
    // thin as they are, the orange cells let the lamp through; and the front of the wave is hot
    .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += wc * wc * vec3(.62, .40, .26) * smoothstep(.02, .3, wc.r); totalEmissiveRadiance += uHot * smoothstep(-.16, 0., gone) * step(-.5, uW.w);`); };
const solid = new THREE.Mesh(sheet, wingM); solid.renderOrder = 1;

/* ---- the body, its fur and the feelers: they go the same way as the wings ---- */
const goes = (m, extra = {}) => { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, dust.uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n varying vec3 vR; ${extra.vh || ''}`).replace('#include <begin_vertex>', extra.vb || 'vec3 transformed = position; vR = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vR; uniform vec3 uHot; ${extra.fh || ''} ${dust.glsl}`).replace('#include <map_fragment>', `float gone = openAt(vR).x; if (gone > 0.) discard;\n ${extra.fm || '#include <map_fragment>'}`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uHot * smoothstep(-.16, 0., gone) * step(-.5, uW.w);');
  if (extra.flat) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'); }; return m; };   // a hair has no back: it takes the light of the skin it grows from
const body = new THREE.Mesh(bg, goes(new THREE.MeshPhysicalMaterial({ map: tBody, roughness: .62, specularIntensity: .4, side: THREE.DoubleSide, bumpMap: tBody, bumpScale: .9 })));
const bits = [body]; { const black = goes(new THREE.MeshPhysicalMaterial({ color: 0x15110f, roughness: .42 })); for (const c of FEEL) { const g = new THREE.TubeGeometry(c, 60, .011, 8), p = g.attributes.position, v = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 9) / 60, k = t > .8 ? 1 + 1.7 * Math.sin((t - .8) / .2 * Math.PI * .86) : 1.15 - .15 * t; c.getPointAt(t, o); v.fromBufferAttribute(p, i).sub(o).multiplyScalar(k).add(o); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); bits.push(new THREE.Mesh(g, black)); } }
{ const N = coarse ? 9000 : 26000, pos = new Float32Array(N * 15), nor = new Float32Array(N * 15), dir = new Float32Array(N * 15), k = new Float32Array(N * 10), uv = new Float32Array(N * 10), ix = new Uint32Array(N * 9), d = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < N; i++) { const q = bodyPoint(), y = q.p[1], chest = y > .28 && y < 1.02, head = y >= 1.02, len = (chest ? .085 : head ? .05 : .034) * (.55 + .9 * Math.random()); nn.set(...q.n); d.copy(nn).multiplyScalar(chest ? .75 : .42).add(new THREE.Vector3((Math.random() - .5) * .7, -.85 + (Math.random() - .5) * .5, (Math.random() - .5) * .4)).normalize().multiplyScalar(len); const w = (chest ? .0042 : .0032) * (.7 + .6 * Math.random()), tone = .7 + .6 * Math.random();
    for (let j = 0; j < 5; j++) { const t = [0, 0, .55, .55, 1][j], sd = [-1, 1, -.7, .7, 0][j], o = i * 5 + j; pos.set(q.p, o * 3); nor.set(q.n, o * 3); dir.set([d.x, d.y, d.z], o * 3); k.set([t, sd * w], o * 2); uv.set(q.u, o * 2); } nor[i * 15 + 1] += (tone - 1) * .4; ix.set([0, 1, 2, 2, 1, 3, 2, 3, 4].map((e) => e + i * 5), i * 9); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aK', new THREE.BufferAttribute(k, 2)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const fur = new THREE.Mesh(g, goes(new THREE.MeshPhysicalMaterial({ map: tBody, roughness: .5, specularIntensity: .5, side: THREE.DoubleSide }), { vh: 'attribute vec3 aDir; attribute vec2 aK; varying float vK;', vb: `vR = position; vK = aK.x; vec3 eye = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz; vec3 sd = normalize(cross(aDir, eye - position)); vec3 transformed = position + aDir * aK.x + vec3(0., -.012, -.01) * aK.x * aK.x + sd * aK.y;`, fh: 'varying float vK;', fm: 'diffuseColor.rgb = texture2D(map, vMapUv).rgb * mix(.7, 1.45, vK) + vec3(.012, .011, .012) * vK;', flat: true })); fur.frustumCulled = false; bits.push(fur); }

/* ---- one grain: a scale when it leaves, a light a moment later ---- */
const scale = new THREE.InstancedBufferGeometry(); scale.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); scale.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); scale.setIndex([0, 1, 2, 0, 2, 3]); scale.instanceCount = side * side;
const FETCH = `uniform sampler2D tHome, tPos, tVel, uColor, uMaps; uniform vec4 uBox; ${DEFORM} ivec2 cell() { return ivec2(gl_InstanceID % ${side}, gl_InstanceID / ${side}); }`;
const GRAIN = /* glsl */`
  ${FETCH} uniform vec2 uSize; flat varying vec3 vCol; flat varying vec3 vB; varying vec2 vQ; vec3 gN;
  vec3 grainAt(vec2 q) {
    ivec2 c = cell(); vec4 H = texelFetch(tHome, c, 0), P = texelFetch(tPos, c, 0), V = texelFetch(tVel, c, 0); vQ = q * 2.; float lit = clamp((P.w - 1.) / .5, 0., 1.);
    if (H.w < 0. || P.w < .25 || lit >= 1.) { gN = vec3(0., 0., 1.); vCol = vB = vec3(0.); return vec3(0., 0., -99.); }
    vec3 h = deform(H.xyz), tx = normalize(deform(H.xyz + vec3(.02, 0., 0.)) - h), ty = normalize(deform(H.xyz + vec3(0., .02, 0.)) - h), n = normalize(cross(tx, ty));
    vec2 out2 = normalize(H.xy - vec2(sign(H.x) * .2, .55)); vec3 t = normalize(tx * out2.x + ty * out2.y), b = cross(t, n); float r = fract(H.w * 71.7), r2 = fract(H.w * 313.1);
    vec3 ax = normalize(t * (r - .5) + b * (r2 - .5) + n * .25 * (r - r2)); float cs = cos(V.w), sn = sin(V.w);
    #define ROT(v) (v * cs + cross(ax, v) * sn + ax * dot(ax, v) * (1. - cs))
    vec3 T = ROT(t), B = ROT(b); gN = ROT(n); vB = normalize(normalMatrix * B); float big = 1. - lit * lit;
    vCol = textureLod(uColor, (H.xy - uBox.xy) / uBox.zw, 0.).rgb * (.86 + .34 * r);
    return P.xyz + n * (.002 + .004 * r) + (B * q.x * uSize.x + T * q.y * uSize.y) * big;
  }`;
const gu = { ...dust.grain, ...maps, uWing: wing, uSize: { value: new THREE.Vector2(WID, LEN) } }, SHAPE = `float gy = vQ.y * .5 + .5, ge = min(tip(vQ.x) - gy, (.55 + .45 * smoothstep(0., .42, gy) - abs(vQ.x)) * .5), gw = max(fwidth(ge), 1e-4), ga = clamp(ge / gw + mix(.5, 1., smoothstep(.12, .4, gw)), 0., 1.); if (ga <= 0.) discard;`;
const gm = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: .5, specularIntensity: .3, alphaToCoverage: true }); gm.onBeforeCompile = (s) => { Object.assign(s.uniforms, gu);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GRAIN).replace('#include <beginnormal_vertex>', 'vec3 gP = grainAt(position.xy); vec3 objectNormal = gN;').replace('#include <begin_vertex>', 'vec3 transformed = gP;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n flat varying vec3 vCol; flat varying vec3 vB; varying vec2 vQ;\n' + ROWS).replace('#include <map_fragment>', SHAPE + ' diffuseColor.rgb = vCol * mix(1., mix(.70, 1.06, smoothstep(0., .8, gy)), 1. - smoothstep(.12, .4, gw)); diffuseColor.a = ga;').replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vB * faceDirection * vQ.x * .55);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vCol * vCol * .4;'); };
const grains = new THREE.Mesh(scale, gm); grains.frustumCulled = false; grains.renderOrder = 2;

/* The lights. Orange cells burn amber, the black turns into cold blue, white into white; veins and edges carry more of it, so the drawing of the wing stays readable.
   Never smaller than a pixel: a light that should be is dimmed instead, so nothing flickers. */
const lu = { ...dust.grain, ...maps, uWing: wing, uPx: { value: 1 }, uMin: { value: 1.2 }, uNear: { value: 0 }, uT: { value: 0 }, uAt: { value: new THREE.Vector3(0, 0, 99) }, uOn: { value: 0 }, uHand: dust.uniforms.uR, uGain: { value: 1 }, uFat: { value: 1 }, uCool: pal[0], uWarm: pal[1], uPale: pal[2], uVein: pal[3], uOdd: pal[4] };
const LIGHT = /* glsl */`
  ${FETCH} uniform float uPx, uMin, uNear, uT, uOn, uHand, uGain, uFat; uniform vec3 uAt, uCool, uWarm, uPale, uVein, uOdd; flat varying vec3 vC; varying vec2 vQ;
  void main() {
    ivec2 c = cell(); vec4 H = texelFetch(tHome, c, 0), P = texelFetch(tPos, c, 0), V = texelFetch(tVel, c, 0); vQ = position.xy * 2.; float lit = smoothstep(.02, .5, P.w - 1.);
    if (H.w < 0. || lit <= 0.) { gl_Position = vec4(9., 9., 9., 1.); vC = vec3(0.); return; }
    vec2 uv = (H.xy - uBox.xy) / uBox.zw; vec3 k = textureLod(uColor, uv, 0.).rgb, m = textureLod(uMaps, uv, 0.).rgb; float r = fract(H.w * 171.7), r2 = fract(H.w * 613.1), r3 = fract(H.w * 37.3), top = max(k.r, max(k.g, k.b)); bool wing = abs(H.z) < 1e-5;
    vec3 hue = mix(uCool, uWarm, smoothstep(.04, .26, k.r - k.b)); hue = mix(hue, uPale, smoothstep(.22, .5, k.b)); hue = mix(hue, uOdd, step(.93, r3)); hue = mix(hue, uVein, wing ? smoothstep(.15, .7, m.g) * .75 : 0.);
    float line = wing ? max(smoothstep(.15, .7, m.g), 1. - smoothstep(.55, .97, m.r)) : .16, tail = pow(r, mix(15., 5., uNear));                  // a few are bright, most only glow
    float I = (mix(.045, .20, uNear) + 1.25 * tail + line * (.16 + 1.15 * pow(r2, 2.5))) * mix(.75, 1.15, smoothstep(.02, .3, top)); float star = step(.9990, r2); I += star * 1.3;
    float sp = length(V.xyz), heat = smoothstep(.5, 6., sp); vec3 q = P.xyz - uAt; float hand = exp(-dot(q, q) / (uHand * uHand * .16)) * uOn;
    I *= (.72 + .28 * sin(uT * (1.2 + 2.6 * r3) + H.w * 91.)) * (1. + 1.5 * heat + 1.1 * hand) * lit * uGain; hue = mix(hue, vec3(1., .95, .86), .45 * heat + .25 * hand);
    vec4 mv = modelViewMatrix * vec4(P.xyz, 1.); float s = (.0098 + .008 * r3 * r3 + .021 * star) * uFat, a = projectionMatrix[2][3] < 0. ? uPx / -mv.z : uPx, pr = s * a, big = max(pr, uMin); I *= min(1., pr * pr / (big * big) * 1.6);
    vC = hue * I; mv.xy += position.xy * 2. * big / a; gl_Position = projectionMatrix * mv;
  }`;
const LFRAG = `flat varying vec3 vC; varying vec2 vQ; void main() { float d = dot(vQ, vQ); if (d > 1.) discard; float g = exp(-d * 7.) * (1. - d) + .10 * (1. - d) * (1. - d); gl_FragColor = vec4(vC * g * 1.7, 1.); }`;
const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
const lights = new THREE.Mesh(scale, new THREE.ShaderMaterial({ uniforms: lu, vertexShader: LIGHT, fragmentShader: LFRAG, ...add })); lights.frustumCulled = false; lights.renderOrder = 6;
root.add(solid, grains, ...bits, lights);

/* ---- what reaches the ground: the lamp's light that the butterfly lets through (a shadow with colour in it), and the glow of the small lights ---- */
const mk = (n, h = n) => new THREE.WebGLRenderTarget(n, h, { type: THREE.HalfFloatType, depthBuffer: false });
const sCam = new THREE.OrthographicCamera(-7, 7, 7, -7, 1, 60); sCam.position.copy(SUN).multiplyScalar(25); sCam.lookAt(0, 0, 0); sCam.updateMatrixWorld(); const gCam = new THREE.OrthographicCamera(-8, 8, 8, -8, 1, 60); gCam.position.set(0, 25, 0); gCam.up.set(0, 0, -1); gCam.lookAt(0, 0, 0); gCam.updateMatrixWorld();
const sRT = mk(768), b1 = mk(384), b2 = mk(384), g0 = mk(256), g1 = mk(128), g2 = mk(128);
const twin = () => { const s = new THREE.Scene(), st = new THREE.Group(), ro = new THREE.Group(); st.add(ro); s.add(st); return { s, st, ro }; }, SH = twin(), GL = twin(); SH.s.background = new THREE.Color(1, 1, 1);
const through = (vs, fs, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
SH.ro.add(new THREE.Mesh(sheet, through(`${DEFORM} varying vec3 vRest; void main() { vRest = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(deform(position), 1.); }`, `varying vec3 vRest; ${SHARE} ${dust.glsl} void main() { if (texture2D(uMaps, wuv(vRest)).r < .5 || openAt(vRest).x > 0.) discard; vec3 c = texture2D(uColor, wuv(vRest)).rgb; gl_FragColor = vec4(.05 + c * vec3(.62, .46, .34), 1.); }`, { ...dust.uniforms, ...maps })),
  new THREE.Mesh(bg, through('varying vec3 vR; void main() { vR = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', `varying vec3 vR; ${dust.glsl} void main() { if (openAt(vR).x > 0.) discard; gl_FragColor = vec4(vec3(.05), 1.); }`, dust.uniforms)));
const gu2 = { ...lu, uPx: { value: 256 / 16 }, uMin: { value: 1.3 }, uGain: { value: 3 }, uFat: { value: 2.4 } }, gl = new THREE.Mesh(scale, new THREE.ShaderMaterial({ uniforms: gu2, vertexShader: LIGHT, fragmentShader: LFRAG, ...add, depthTest: false })); gl.frustumCulled = false; GL.ro.add(gl);
const VQ = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', blurM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VQ,
  fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main() { vec3 s = vec3(0.); float w = 0.; for (int i = -8; i <= 8; i++) { float f = float(i) / 8., g = exp(-f * f * 3.); s += min(texture2D(t, u + d * f).rgb, vec3(40.)) * g; w += g; } gl_FragColor = vec4(s / w, 1.); }' });
const bScene = new THREE.Scene(), bCam = new THREE.Camera(), bq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurM); bq.frustumCulled = false; bScene.add(bq);
const pass = (m, to) => { bq.material = m; renderer.setRenderTarget(to); renderer.render(bScene, bCam); }, blur = (from, to, x, y) => { blurM.uniforms.t.value = from.texture; blurM.uniforms.d.value.set(x, y); pass(blurM, to); };
const draw = (s, c, to) => { renderer.setRenderTarget(to); renderer.clear(); renderer.render(s, c); };
function ground() { for (const t of [SH, GL]) { t.st.position.copy(stand.position); t.st.rotation.copy(stand.rotation); t.ro.rotation.copy(root.rotation); }
  renderer.setClearColor(0, 1); draw(SH.s, sCam, sRT); blur(sRT, b1, .022, 0); blur(b1, b2, 0, .022); draw(GL.s, gCam, g0); blur(g0, g1, .10, 0); blur(g1, g2, 0, .10); }

const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { sh: { value: b2.texture }, gl: { value: g2.texture }, sm: { value: new THREE.Matrix4().multiplyMatrices(sCam.projectionMatrix, sCam.matrixWorldInverse) }, eye: { value: camera.position } },
  vertexShader: 'uniform mat4 sm; varying vec3 w; varying vec2 s; void main() { w = position; s = (sm * vec4(position, 1.)).xy * .5 + .5; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`uniform sampler2D sh, gl; uniform vec3 eye; varying vec3 w; varying vec2 s;
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() { vec2 e = smoothstep(vec2(0.), vec2(.08), s) * smoothstep(vec2(0.), vec2(.08), 1. - s); vec3 T = mix(vec3(1.), texture2D(sh, s).rgb, e.x * e.y); vec2 q = w.xz / vec2(16., -16.) + .5; vec2 f = smoothstep(vec2(0.), vec2(.12), q) * smoothstep(vec2(0.), vec2(.12), 1. - q); vec3 G = texture2D(gl, q).rgb * f.x * f.y;
      float stone = .86 + .20 * n(w.xz * 1.3) + .10 * (n(w.xz * 7.) - .5) + .10 * (n(w.xz * 34.) - .5), pool = exp(-dot(w.xz - vec2(-.6, -.4), w.xz - vec2(-.6, -.4)) / 46.);
      G = 1. - exp(-max(G * 1.7 - .7 * dot(G, vec3(.33)), 0.) * .085); vec3 c = (vec3(.0020, .0032, .0055) + vec3(.019, .024, .032) * pool * mix(vec3(.10, .12, .16), vec3(1.), T)) * stone + G * stone * vec3(.30, .30, .34);
      c = pow(c, vec3(1. / 1.9)); c += (h(gl_FragCoord.xy) + h(gl_FragCoord.yx + 9.) - 1.) / 255.; gl_FragColor = vec4(c, 1.); }` })); floor.renderOrder = -1; scene.add(floor);

/* ---- a soft bloom, for the lights alone ---- */
const LS = twin(), lu3 = { ...lu, uPx: { value: 1 }, uMin: { value: 1 }, uGain: { value: 1 } }, lb = new THREE.Mesh(scale, new THREE.ShaderMaterial({ uniforms: lu3, vertexShader: LIGHT, fragmentShader: LFRAG, ...add, depthTest: false })); lb.frustumCulled = false; LS.ro.add(lb);
let B0, B1, B2, B3, B4; const glowM = new THREE.ShaderMaterial({ ...add, depthTest: false, uniforms: { a: { value: null }, b: { value: null } }, vertexShader: VQ, fragmentShader: 'uniform sampler2D a, b; varying vec2 u; void main() { vec3 c = max(texture2D(a, u).rgb - .02, 0.) * .30 + texture2D(b, u).rgb * .16; gl_FragColor = vec4(1. - exp(-c), 1.); }' });
const bloomSize = (w, h) => { for (const t of [B0, B1, B2, B3, B4]) t?.dispose(); const a = Math.round(w / 3), b = Math.round(h / 3); B0 = mk(a, b); B1 = mk(a >> 1, b >> 1); B2 = mk(a >> 1, b >> 1); B3 = mk(a >> 2, b >> 2); B4 = mk(a >> 2, b >> 2); glowM.uniforms.a.value = B2.texture; glowM.uniforms.b.value = B4.texture; };
function bloom() { LS.st.position.copy(stand.position); LS.st.rotation.copy(stand.rotation); LS.ro.rotation.copy(root.rotation); const k = innerHeight / innerWidth; draw(LS.s, camera, B0); blur(B0, B1, .008 * k, 0); blur(B1, B2, 0, .008); blur(B2, B3, .05 * k, 0); blur(B3, B4, 0, .05); }

/* ---- a little air ---- */
const motes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 220 * 3 }, (_, i) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); }), 3)), new THREE.ShaderMaterial({ ...add, uniforms: { uT: lu.uT, uDpr: { value: 1 } }, vertexShader: `uniform float uT, uDpr; varying float a; void main() { vec3 p = position, r = fract(p.zxy * 37.7); p = fract(p + uT * (r - .5) * .012); a = (.05 + .16 * r.x * r.x) * (.6 + .4 * sin(uT * (.4 + r.y) + r.z * 40.)); p = (p - .5) * vec3(16., 5., 11.) + vec3(0., 3., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = (1.4 + 2.2 * r.z) * uDpr; }`, fragmentShader: 'varying float a; void main() { vec2 q = gl_PointCoord * 2. - 1.; float d = dot(q, q); if (d > 1.) discard; gl_FragColor = vec4(vec3(.62, .76, 1.) * a * (1. - d), 1.); }' })); motes.frustumCulled = false; motes.renderOrder = 7; if (!reduce) scene.add(motes);

/* ---- the view: the wheel (or a pinch) zooms to what is under the hand, a drag moves it, and at the start the whole butterfly fits ---- */
const ZMAX = 9; let BRUSH = HAND; const view = { z: 1, zt: 1, x: 0, y: 0, vx: 0, vy: 0, at: null, d: 20 }, HOME = new THREE.Vector3(0, .3, .1), PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LIFT - .25), eye = new THREE.Raycaster(), nd = new THREE.Vector2();
const flat = (cx, cy, o = new THREE.Vector3()) => { nd.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2); eye.setFromCamera(nd, camera); return eye.ray.intersectPlane(PLANE, o); };
function look() { const lx = 4.9 * (1 - 1 / view.z), ly = 2.7 * (1 - 1 / view.z); view.x = Math.max(-lx, Math.min(lx, view.x)); view.y = Math.max(-ly, Math.min(ly, view.y));
  const k = Math.log(view.z) / Math.log(ZMAX), el = (64 - 12 * k) * Math.PI / 180, d = view.d / view.z, tx = HOME.x + view.x, ty = HOME.y + .55 * k, tz = HOME.z + view.y; camera.position.set(tx, ty + Math.sin(el) * d, tz + Math.cos(el) * d); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld();
  const q = Math.pow(view.z, -.72); dust.cfg.radius = BRUSH * q; dust.cfg.hand = BRUSH * .62 * q; dust.cfg.scale = q; }                                           // closer up the brush covers less of the wing, a little more of the screen
function zoomTo(z, cx, cy) { view.zt = Math.max(1, Math.min(ZMAX, z)); view.at = { cx, cy, p: flat(cx, cy) }; view.vx = view.vy = 0; }
function pan(dx, dy) { const a = flat(innerWidth / 2, innerHeight / 2), b = flat(innerWidth / 2 + dx, innerHeight / 2 + dy); if (!a || !b) return; view.x -= b.x - a.x; view.y -= b.z - a.z; view.at = null; look(); }
function drift(dt) {
  if (Math.abs(Math.log(view.zt / view.z)) > .0005) { view.z *= Math.pow(view.zt / view.z, reduce ? 1 : 1 - Math.exp(-dt * 11)); look(); if (view.at?.p) { const q = flat(view.at.cx, view.at.cy); if (q) { view.x += view.at.p.x - q.x; view.y += view.at.p.z - q.z; look(); } } }
  else if (Math.hypot(view.vx, view.vy) > 4 && !drag) { pan(view.vx * dt, view.vy * dt); const f = Math.exp(-dt * 5); view.vx *= f; view.vy *= f; } }
const free = { l: 0, r: 0, t: 0, b: 0 }; let glide = null, W = 1, H = 1;   // W, H: the whole picture (the window; in the tile 470 x 465 cut like object-fit: cover, so the live piece lies on its still to the pixel)
// what the panel takes of the window: the butterfly keeps to the rest, and glides there with it
const roomNow = () => THUMB ? { l: 0, r: 0, t: 24, b: 62 } : BARE || !document.body.classList.contains('tuning') ? { l: 0, r: 0, t: 0, b: 0 } : innerWidth > 760 ? { l: 16, r: 368, t: 16, b: 16 } : { l: 8, r: 8, t: 8, b: innerHeight * .56 + 16 };
function centre() { const w = innerWidth, h = innerHeight, s = THUMB ? W / 470 : 1, l = free.l * s, r = free.r * s, t = free.t * s, b = free.b * s, half = Math.tan(camera.fov * Math.PI / 360);
  view.d = Math.max((THUMB ? 5.75 : 5.7) / (half * (W - l - r) / H), 3.45 / (half * (H - t - b) / H)); camera.setViewOffset(W, H, (W - w + r - l) / 2, (H - h + b - t) / 2, w, h); look(); }
function room(ms) { const to = roomNow(); if (reduce || !ms) { glide = null; Object.assign(free, to); centre(); } else glide = { from: { ...free }, to, t: 0, ms }; }
function fit() { const w = innerWidth, h = innerHeight; { const s = Math.max(w / 470, h / 465); W = THUMB ? 470 * s : w; H = THUMB ? 465 * s : h; } renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = W / H; const half = Math.tan(camera.fov * Math.PI / 360); const dpr = renderer.getPixelRatio(), pw = w * dpr, ph = h * dpr; lu.uPx.value = H * dpr / (2 * half); lu.uMin.value = 1.05 * Math.max(1, dpr * .8); lu3.uPx.value = H * dpr / 3 / (2 * half); motes.material.uniforms.uDpr.value = dpr; bloomSize(pw, ph); room(0); }
let drag = null; addEventListener('resize', fit); fit();

/* ---- the hand: a ray onto the bent wing, read back as a place on the resting one ---- */
const NX = 56, NY = 26, pick = []; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) pick.push({ x: X0 + (X1 - X0) * i / NX, y: Y0 + (Y1 - Y0) * j / NY, w: new THREE.Vector3() });
const ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), A = new THREE.Vector3(), hit = new THREE.Vector3(), R = new THREE.Ray(), ndc = new THREE.Vector2();
function restAt(cx, cy) {
  ndc.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2); ray.setFromCamera(ndc, camera); root.updateWorldMatrix(true, false); R.copy(ray.ray).applyMatrix4(inv.copy(root.matrixWorld).invert());
  let best = 1e9, out = null; const tri = (a, b, c) => { if (!R.intersectTriangle(a.w, b.w, c.w, false, hit)) return; const d = hit.distanceTo(R.origin); if (d > best) return; const q = THREE.Triangle.getBarycoord(hit, a.w, b.w, c.w, A); if (!q) return; const x = a.x * q.x + b.x * q.y + c.x * q.z, y = a.y * q.x + b.y * q.y + c.y * q.z; best = d; out = { x, y }; };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * (NX + 1) + i; tri(pick[k], pick[k + 1], pick[k + NX + 2]); tri(pick[k], pick[k + NX + 2], pick[k + NX + 1]); }
  if (!out) return null; const on = (x, y) => onWing(x, y) > 100 || onBody(x, y); if (on(out.x, out.y)) return out;
  if (dust.wave.on) for (let i = 0; i < 8; i++) if (on(out.x + Math.cos(i * .785) * .5, out.y + Math.sin(i * .785) * .5)) return out;   // once it is light, the hand may reach a little past the edge
  return null; }
let px = null, brush = null; const live = new THREE.Vector3(), rest = new THREE.Vector3(), tilt = { x: 0, y: 0 }; const flap = { l: 0, r: 0, vl: 0, vr: 0 };
// a mouse: moving brushes, dragging moves the view. A finger brushes, two fingers move and zoom.
const fingers = new Map(); let pinch = null;
const spread = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
canvas.addEventListener('pointerdown', (e) => { const p = { x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch {} view.vx = view.vy = 0;
  if (e.pointerType === 'mouse') { if (e.button < 2) { drag = { ...p, t: performance.now() }; if (view.z > 1.01) canvas.classList.add('drag'); } return; }
  fingers.set(e.pointerId, p); if (fingers.size === 2) { px = null; pinch = { ...spread(), z: view.z }; } else if (fingers.size === 1) px = p; });
canvas.addEventListener('pointermove', (e) => { const p = { x: e.clientX, y: e.clientY };
  if (e.pointerType === 'mouse') { if (drag && !(e.buttons & 5)) endDrag(); if (drag) { const now = performance.now(), dt = Math.max(now - drag.t, 1) / 1000, dx = p.x - drag.x, dy = p.y - drag.y; pan(dx, dy); view.vx += (dx / dt - view.vx) * .4; view.vy += (dy / dt - view.vy) * .4; drag = { ...p, t: now }; } px = p; return; }
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, p); if (pinch && fingers.size === 2) { const s = spread(); pan(s.x - pinch.x, s.y - pinch.y); zoomTo(pinch.z * s.d / pinch.d, s.x, s.y); pinch.x = s.x; pinch.y = s.y; } else if (!pinch) px = p; });
const endDrag = () => { if (drag && performance.now() - drag.t > 60) view.vx = view.vy = 0; drag = null; canvas.classList.remove('drag'); }, leave = () => { px = null; };
const lift = (e) => { if (e.pointerType === 'mouse') { endDrag(); return; } fingers.delete(e.pointerId); if (!fingers.size) pinch = null; leave(); };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !drag) leave(); }); addEventListener('blur', () => { endDrag(); fingers.clear(); pinch = null; leave(); });
canvas.addEventListener('wheel', (e) => { if (THUMB || DEMO) return; e.preventDefault(); const u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1, dx = e.deltaX * u, dy = e.deltaY * u; if (Math.abs(dx) > Math.abs(dy)) { pan(-dx, 0); return; } zoomTo(view.zt * Math.exp(-Math.max(-240, Math.min(240, dy)) * (e.ctrlKey ? .012 : .0024)), e.clientX, e.clientY); }, { passive: false });
canvas.addEventListener('dblclick', (e) => !THUMB && !DEMO && zoomTo(view.zt > 1.2 ? 1 : 4, e.clientX, e.clientY));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('tuning') && !e.defaultPrevented) { openPanel(false); return; } if (THUMB || DEMO || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, button, [role=listbox], .panel')) return; const c = [innerWidth / 2, innerHeight / 2], s = 90, go = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (go) pan(...go); else if (e.key === '+' || e.key === '=') zoomTo(view.zt * 1.5, ...c); else if (e.key === '-') zoomTo(view.zt / 1.5, ...c); else if (e.key === '0') zoomTo(1, ...c); else if (e.key === '[' || e.key === ']') { P.brush = Math.max(40, Math.min(200, Math.round(P.brush * (e.key === ']' ? 1.15 : 1 / 1.15)))); ctl.brush?.set(P.brush); apply(); save(); } else return; e.preventDefault(); });

/* ---- the panel (in the board's window it is built in that window's own column: LabHost, shared/README.md) ---- */
const ctl = {}; let HOST = null; if (!BARE && window.parent !== window) try { HOST = parent.LabHost ? parent.LabHost.panel(window) : null; } catch { }
if (HOST) document.body.classList.add('hosted');
function apply() {
  const calm = reduce ? .25 : 1; Object.assign(dust.cfg, { wind: P.push / 100 * calm, flow: P.swirl / 100 * (reduce ? .15 : 1), spread: P.scatter / 100 * calm, speed: P.speed / 100, back: 1.2 * Math.sqrt(P.speed / 100), hold: P.hold });
  BRUSH = HAND * P.brush / 100; const gain = P.gain / 100 / Math.max(1, P.size / 100);   /* (bigger lights overlap: each gives a little less, or the wing burns out to white) */ lu.uGain.value = lu3.uGain.value = gain; gu2.uGain.value = 3 * gain; lu.uFat.value = P.size / 100; look(); }
function openPanel(on) { document.body.classList.toggle('tuning', on); $('tune').setAttribute('aria-expanded', String(on)); $('panel').inert = !on; room(550); (on ? $('panel').querySelector('.lab-close') : $('tune')).focus({ preventScroll: true }); }
function buildPanel() {
  const UI = HOST ? parent.LabUI : window.LabUI, panel = HOST || $('panel'), set = (k) => (v) => { P[k] = v; apply(); save(); };
  if (!HOST) { const h = document.createElement('header'); h.className = 'lab-ph'; h.innerHTML = `<div><h2>Customize</h2><p>Touch the butterfly and it turns into small lights. Here is how they look, and how they answer your hand.</p></div><button type="button" class="lab-close" aria-label="Close the panel">${UI.icon('close')}</button>`; h.querySelector('button').onclick = () => openPanel(false); panel.append(h); }
  const pc = (k, g, label, min, max) => { ctl[k] = UI.slider(g, { label, min, max, step: 5, unit: '%', value: P[k], def: DEF[k], onInput: set(k) }); };
  const css = (a) => a.map((c) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, v) ** (1 / 1.6))).join(' ')})`);
  let g = UI.group(panel, 'Lights', { open: true, key: 'wing-dust.lights' });
  ctl.colour = UI.swatches(g, { label: 'Colour', options: Object.keys(PAL).map((n) => { const c = css(PAL[n]); return { v: n, name: n, css: `linear-gradient(135deg, ${c[1]} 0 34%, ${c[3]} 50%, ${c[0]} 66%)` }; }), value: P.colour, onChange: set('colour') });
  pc('gain', g, 'Brightness', 40, 200); pc('size', g, 'Size', 60, 240);
  g = UI.group(panel, 'Hand', { open: true, key: 'wing-dust.hand' });
  pc('brush', g, 'Brush', 40, 200); pc('push', g, 'Push', 0, 250); pc('swirl', g, 'Swirl', 0, 250); pc('scatter', g, 'Scatter', 0, 300);
  g = UI.group(panel, 'Turning', { open: true, key: 'wing-dust.turning' });
  ctl.turns = UI.seg(g, { label: 'What turns', options: [['all', 'All of it'], ['hand', 'Under the hand']], value: P.turns, onChange: set('turns') });
  pc('speed', g, 'Speed', 30, 250);
  ctl.hold = UI.slider(g, { label: 'Stays light', min: 0, max: 5, step: .1, unit: 's', value: P.hold, def: DEF.hold, onInput: set('hold') });
  let foot = HOST && parent.LabHost.footer ? parent.LabHost.footer(window) : null; if (!foot) { foot = document.createElement('div'); foot.className = 'lab-pfoot'; panel.append(foot); }
  UI.actions(foot, [{ label: 'Reset all', onClick: () => { Object.assign(P, DEF); for (const k in ctl) ctl[k].set(P[k]); apply(); save(); } }]).row.style.flex = '1';
}
if (!BARE) { buildPanel(); if (!HOST) $('tune').onclick = () => openPanel(true); }
apply();

/* the tile: still as its picture until the hand comes, and still again once every light is home (window.__still, read by the board) */
let alive = THUMB ? 0 : 1, gone = -9; window.__still = true;
/* the demo's own hand: it wanders over the wings, leaves, and comes back; the visitor's hand takes over at once */
let mine = -9; if (DEMO) for (const n of ['pointermove', 'pointerdown']) canvas.addEventListener(n, (e) => { if (e.isTrusted) mine = T; });
function hand() { if (!DEMO || reduce || T - mine < 2.5) return; const s = (T + .6) % 7.4; if (s < .8 || s > 4.6) { px = null; return; } const k = (s - .8) / 3.8, w = innerWidth, h = innerHeight, r = Math.min(w, h * 1.5) * .24; px = { x: w / 2 - r * Math.cos(k * 5.2) * (1 - .25 * k), y: h * .44 + r * .34 * Math.sin(k * 9.5) }; }

let last = performance.now(), T = 0, glow = 0; const stat = { fps: 0 };
function frame(dt) {
  T += dt; drift(dt); hand(); const calm = reduce ? 0 : 1; if (px) gone = T; if (THUMB) { alive += ((px ? 1 : 0) - alive) * (1 - Math.exp(-dt * (px ? 1.2 : 2))); window.__still = T - gone > 2.9; }
  if (glide) { const g = glide; g.t += dt * 1000; const k = Math.min(1, g.t / g.ms), e = 1 - (1 - k) ** 3; for (const n in free) free[n] = g.from[n] + (g.to[n] - g.from[n]) * e; if (k >= 1) glide = null; centre(); }
  { const k = 1 - Math.exp(-dt * 7); pal.forEach((u, i) => { const c = PAL[P.colour][i]; u.value.x += (c[0] - u.value.x) * k; u.value.y += (c[1] - u.value.y) * k; u.value.z += (c[2] - u.value.z) * k; }); }
  // the wings breathe, and shiver a little under the hand
  const kick = (s, v) => { const g = brush && Math.sign(brush.x) === s ? Math.min(dust.gust.length(), 10) : 0; return (-60 * v[0] - 7 * v[1] - g * .05) * dt; };
  flap.vl += kick(-1, [flap.l, flap.vl]); flap.vr += kick(1, [flap.r, flap.vr]); flap.l += flap.vl * dt; flap.r += flap.vr * dt; const br = calm * alive * (.045 * Math.sin(T * 1.1) + .015 * Math.sin(T * 2.3)); wing.value.set(.22 + br + flap.l * calm, .22 + br * .94 + flap.r * calm);
  const k = 1 - Math.exp(-dt * 3); tilt.x += ((px ? (px.y / innerHeight - .5) : 0) * .10 * calm - tilt.x) * k; tilt.y += ((px ? (px.x / innerWidth - .5) : 0) * .10 * calm - tilt.y) * k; stand.rotation.set(tilt.x, 0, -tilt.y); stand.updateMatrixWorld(true);
  for (const p of pick) deformJS(p.x, p.y, p.w);
  // seen whole, all of it turns; close up, only what is under the hand, so the rest can be looked at
  const h = px && !drag && restAt(px.x, px.y), whole = P.turns === 'all' && view.z < 1.6;
  if (h) { if (!brush) brush = { ...h }; else { const e = 1 - Math.exp(-dt * 24); brush.x += (h.x - brush.x) * e; brush.y += (h.y - brush.y) * e; } deformJS(brush.x, brush.y, live); if (onBody(brush.x, brush.y)) live.z += .3; dust.touch(rest.set(brush.x, brush.y, 0), live, dt, whole); lu.uAt.value.copy(live); } else { brush = null; dust.touch(null); }
  glow += ((h ? 1 : 0) - glow) * (1 - Math.exp(-dt * (h ? 10 : 4))); lu.uOn.value = glow * calm; lu.uT.value = reduce ? 0 : T; lu.uNear.value = Math.min(1, Math.max(0, Math.log(view.z) / Math.log(5)));
  dust.update(dt); ground(); bloom(); renderer.setRenderTarget(null); renderer.setClearColor(0x05080c, 1); renderer.clear(); renderer.render(scene, camera); pass(glowM, null);
}
function loop(now) { const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now; stat.fps += (1 / dt - stat.fps) * .05; if (!window.WD.hold) frame(dt); requestAnimationFrame(loop); }
window.WD = { P, apply, lights, glowM, floor, lu, view, zoomTo, pan, under: (x, y) => { const p = flat(x, y); return { x: p.x, z: p.z }; }, dust, frame, stat, renderer, camera, stand, hold: Q.has('hold'), at: (x, y) => { px = x == null ? null : { x, y }; } };
/* the graphics card gets every shader ready first, beside the page: on the board nothing freezes under the hand */
{ const ready = (s, c, to) => { renderer.setRenderTarget(to); const p = renderer.compileAsync(s, c); renderer.setRenderTarget(null); return p; };
  await Promise.all([dust.warm(), ready(scene, camera, null), ready(SH.s, sCam, sRT), ready(GL.s, gCam, g0), ready(LS.s, camera, B0)]); last = performance.now(); }
frame(.016); canvas.classList.add('on'); requestAnimationFrame(loop); window.__ready = true;
