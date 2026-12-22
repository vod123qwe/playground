// Relief: a photo raised by a grey picture. One rule everywhere, on the graphics card and here: height = grey.
// The grey picture lives in this file as numbers (0 black … 1 white), so what you read, cut or paint is exactly what is drawn.
import * as THREE from 'three';

export const N = 512, GAP = 1.36;          // the picture's size; how high over the map the dish hangs (the dish's radius is 1)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;

// ---------- the outline: a rectangle with round corners [half width, half depth, corner]. A dish is the one that is all corner ----------
export const ROUND = [1, 1, 1];
export const outside = (x, z, [a, b, r]) => { const u = Math.abs(x) - a + r, v = Math.abs(z) - b + r; return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - r; };   // (how far past the edge; below 0 inside)
export const edge = (c, s, [a, b, r]) => { c = Math.abs(c); s = Math.abs(s); const A = a - r, B = b - r; if (s * a <= c * B) return a / c; if (c * b <= s * A) return b / s; const m = c * A + s * B; return m + Math.sqrt(Math.max(0, m * m - A * A - B * B + r * r)); };   // (from the middle to the edge, that way)
export const reach = (c, s, [a, b, r]) => (a - r) * Math.abs(c) + (b - r) * Math.abs(s) + r;   // (how far the shape goes along a direction)
export const formOf = (w, h) => { const m = Math.max(w, h), a = w / m, b = h / m, k = Math.min(1, 1.02 / (a * .314 + b * .949)); return [a * k, b * k, Math.min(.05, a * k * .5, b * k * .5)]; };   // (a photo takes about the room a dish does)
export function lay(w, h, get, [a, b], to = new Float32Array(N * N)) {   // numbers of any size into the grey picture, inside the outline; past the edge the last ones go on
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = clamp((((x + .5) / N * 2 - 1) / a + 1) / 2 * w - .5, 0, w - 1), v = clamp((((y + .5) / N * 2 - 1) / b + 1) / 2 * h - .5, 0, h - 1), i = Math.min(u | 0, w - 2), j = Math.min(v | 0, h - 2), p = u - i, q = v - j, o = j * w + i;
    to[y * N + x] = (get(o) * (1 - p) + get(o + 1) * p) * (1 - q) + (get(o + w) * (1 - p) + get(o + w + 1) * p) * q; }
  return to;
}

// ---------- the grey picture ----------
export class Grey {
  constructor() {
    this.raw = new Float32Array(N * N);    // the picture as it came, with the paint on it
    this.soft = new Float32Array(N * N);   // softened
    this.now = new Float32Array(N * N);    // what stands: contrast, bits, inverted
    this.shown = new Float32Array(N * N);  // on screen (while one dish turns into another, in between)
    this.half = new Uint16Array(N * N);
    this.rule = { contrast: 1, bits: 8, soften: 0, invert: false };
    this.tex = new THREE.DataTexture(this.half, N, N, THREE.RedFormat, THREE.HalfFloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  one(v) { const { contrast, bits, invert } = this.rule; v = clamp((v - .5) * contrast + .5, 0, 1); if (bits < 8) { const n = 2 ** bits - 1; v = Math.round(v * n) / n; } return invert ? 1 - v : v; }
  back(v) { const { contrast, invert } = this.rule; if (invert) v = 1 - v; return clamp((v - .5) / Math.max(contrast, .05) + .5, 0, 1); }   // (the grey to lay on the raw picture, so that this one comes out)
  blur() { const r = Math.round(this.rule.soften / 100 * 34); this.soft.set(r ? this.box(this.raw, r) : this.raw); }
  take(raw, round = true) {   // a picture has only 256 greys, so a smooth slope in it is a staircase: the steps of one grey are melted, real edges stay
    const b = this.box(raw, 5, 2), a = 1.1 / 255, z = 2.6 / 255; for (let i = 0; i < raw.length; i++) { const d = b[i] - raw[i], k = clamp((z - Math.abs(d)) / (z - a), 0, 1); raw[i] += d * k; } if (!round) return raw;
    // the rim: at the very edge of a cut-out photo the greys are ragged; there each angle takes its height from just inside, evened out along the rim
    const A = 1440, px = (r, t) => { const x = clamp((Math.cos(t) * r + 1) / 2 * N - .5, 0, N - 1), y = clamp((Math.sin(t) * r + 1) / 2 * N - .5, 0, N - 1); return raw[Math.round(y) * N + Math.round(x)]; };
    let rim = Float32Array.from({ length: A }, (_, i) => { const t = i / A * Math.PI * 2; return (px(.925, t) + px(.935, t) + px(.945, t)) / 3; });
    for (let n = 0; n < 3; n++) rim = rim.map((_, i) => { let q = 0; for (let j = -7; j <= 7; j++) q += rim[(i + j + A) % A]; return q / 15; });
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x + .5) / N * 2 - 1, v = (y + .5) / N * 2 - 1, r = Math.hypot(u, v); if (r < .925) continue; const k = clamp((r - .925) / .03, 0, 1), t = ((Math.atan2(v, u) / (Math.PI * 2) + 1) % 1) * A, i = t | 0; raw[y * N + x] += (lerp(rim[i % A], rim[(i + 1) % A], t - i) - raw[y * N + x]) * k; }
    return raw;
  }
  box(raw, r, passes = 3) {   // passes of a box: close to a Gaussian, the same time for any radius
    let a = Float32Array.from(raw), b = new Float32Array(N * N); const w = 1 / (2 * r + 1);
    for (let pass = 0; pass < passes; pass++) for (const [step, line] of [[1, N], [N, 1]]) {
      for (let j = 0; j < N; j++) { const o = j * line, at = (i) => a[o + clamp(i, 0, N - 1) * step]; let s = 0; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < N; i++) { b[o + i * step] = s * w; s += at(i + r + 1) - at(i - r); } }
      [a, b] = [b, a];
    }
    return a;
  }
  work(box) {   // box: only this part (while painting)
    if (!box || this.rule.soften) { this.blur(); box = [0, 0, N - 1, N - 1]; } else for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) this.soft[y * N + x] = this.raw[y * N + x];
    for (let y = box[1]; y <= box[3]; y++) for (let i = y * N + box[0], e = y * N + box[2]; i <= e; i++) this.now[i] = this.one(this.soft[i]);
    this.show(null, 1, box);
  }
  show(from, k, box = [0, 0, N - 1, N - 1]) {
    const { now, shown, half } = this, h = THREE.DataUtils.toHalfFloat;
    for (let y = box[1]; y <= box[3]; y++) for (let i = y * N + box[0], e = y * N + box[2]; i <= e; i++) { const v = from ? from[i] + (now[i] - from[i]) * k : now[i]; shown[i] = v; half[i] = h(v); }
    this.tex.needsUpdate = true;
  }
  at(x, z) {   // the grey at a place on the dish (x, z from -1 to 1), read between the pixels like the graphics card does
    const u = clamp((x + 1) / 2 * N - .5, 0, N - 1.001), v = clamp((z + 1) / 2 * N - .5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i, s = this.shown;
    return (s[o] * (1 - a) + s[o + 1] * a) * (1 - b) + (s[o + N] * (1 - a) + s[o + N + 1] * a) * b;
  }
  paint(x, z, r, grey, flow) {   // one touch of a soft brush; returns the part it changed
    const cx = (x + 1) / 2 * N, cy = (z + 1) / 2 * N, R = r / 2 * N, g = this.back(grey), b = [cx - R, cy - R, cx + R, cy + R].map((v, i) => clamp(i < 2 ? Math.floor(v) : Math.ceil(v), 0, N - 1));
    for (let y = b[1]; y <= b[3]; y++) for (let q = b[0]; q <= b[2]; q++) { const d = Math.hypot(q + .5 - cx, y + .5 - cy) / R; if (d >= 1) continue; const f = d < .45 ? 1 : (1 + Math.cos((d - .45) / .55 * Math.PI)) / 2, i = y * N + q; this.raw[i] += (g - this.raw[i]) * f * flow; }
    return b;
  }
}

// ---------- shapes ----------
function disc(n) {   // a square grid pressed into a circle: even all the way to the rim
  const pos = new Float32Array((n + 1) ** 2 * 3), idx = []; let p = 0;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const a = i / n * 2 - 1, b = j / n * 2 - 1; let r = 0, t = 0;
    if (a || b) { if (Math.abs(a) > Math.abs(b)) { r = a; t = Math.PI / 4 * (b / a); } else { r = b; t = Math.PI / 2 - Math.PI / 4 * (a / b); } }
    pos[p++] = r * Math.cos(t); pos[p++] = 0; pos[p++] = r * Math.sin(t);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); return g;
}
export const wallOf = (kind) => { if (kind === 'block') return { f: 1, w: () => 1 }; const bowl = kind === 'bowl', f = bowl ? .46 : .6; return { f, w: (r) => { const k = clamp((r - f) / (1 - f), 0, 1); return bowl ? 1 - Math.sqrt(1 - k * k) : k ** 1.35; } }; };
function wall({ f, w }) {
  if (f === 1) { const S = 1024, pos = [], nor = [], aw = [], idx = []; for (let j = 0; j <= S; j++) { const t = j / S * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); for (const y of [0, 1]) { pos.push(c, 0, s); nor.push(c, 0, s); aw.push(y); } if (j < S) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }   // (a photo: straight sides)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 1)); g.setIndex(idx); return g; }
   // the outside of the dish, from its foot up to the rim (aW: how much of the rim's height a ring takes)
  const R = 26, S = 160, pos = [], nor = [], aw = [], idx = [];
  for (let i = 0; i <= R; i++) { const k = Math.sin(i / R * Math.PI / 2), r = f + (1 - f) * k, e = .004, sl = (w(Math.min(1, r + e)) - w(r - e)) / (2 * e) * .55, l = Math.hypot(1, sl);
    for (let j = 0; j <= S; j++) { const t = j / S * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pos.push(c * r, 0, s * r); nor.push(c * sl / l, -1 / l, s * sl / l); aw.push(w(r)); } }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 1)); g.setIndex(idx); return g;
}
function pillars(n, form) {   // one column for one grey: a box over every cell of an n x n grid that falls on the dish
  const cell = 2 / n, b = new THREE.BoxGeometry(cell * .9, 1, cell * .9).translate(0, .5, 0), g = new THREE.InstancedBufferGeometry(), c = [];
  for (const k of ['position', 'normal']) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) * cell - 1, z = (j + .5) * cell - 1; if (outside(x, z, form) < -cell * .35) c.push(x, z); }
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(c), 2)); g.instanceCount = c.length / 2; return g;
}

// ---------- the dish in the scene ----------
const FORM = `uniform vec3 uE;
  float edge(vec2 d) { d = abs(d); vec2 k = uE.xy - uE.z; if (d.y * uE.x <= d.x * k.y) return uE.x / d.x; if (d.x * uE.y <= d.y * k.x) return uE.y / d.y; float m = dot(d, k); return m + sqrt(max(0., m * m - dot(k, k) + uE.z * uE.z)); }
  vec2 form(vec2 p) { float l = length(p); return l < 1e-5 ? p : p * edge(p / l); }`;   // (every shape here is made as a disc and pulled out to the outline)
const HEAD = `uniform sampler2D uH; uniform float uS, uGap, uEd; varying vec2 vP; varying float vG;
  ${FORM}
  float grey(vec2 p) { return texture2D(uH, p * .5 + .5).r; }`;
const PLACE = {
  top: 'vP = form(position.xz); vG = grey(vP); transformed = vec3(vP.x, uGap + uS * vG, vP.y);',
  side: 'float rr = length(position.xz); vec2 rim = form(position.xz / rr); vP = rim * rr; vG = min(aW * grey(rim * uEd), grey(rim * min(rr, uEd))); transformed = vec3(vP.x, uGap + uS * vG, vP.y);',
  pillar: 'vP = aC; float gc = grey(aC); vG = position.y * gc; float on = step(dot(aC, uCut.xy), uCut.z); transformed = vec3(aC.x + position.x * on, uGap + uS * vG * on, aC.y + position.z * on);',
};
const LINE = `
  vec2 lq = vP * .5 + .5; const float le = 2.6 / 512.; const float ld = 1.9 / 512.;   // (a calm line: it follows the greys a little blurred, not every pixel)
  float lg = (vG * 2. + texture2D(uH, lq + vec2(le, 0.)).r + texture2D(uH, lq - vec2(le, 0.)).r + texture2D(uH, lq + vec2(0., le)).r + texture2D(uH, lq - vec2(0., le)).r
    + texture2D(uH, lq + vec2(ld, ld)).r + texture2D(uH, lq - vec2(ld, ld)).r + texture2D(uH, lq + vec2(ld, -ld)).r + texture2D(uH, lq - vec2(ld, -ld)).r) / 10.;
  float gd = abs(lg - uIso.x), gw = max(fwidth(lg), .0022);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uPin, uIso.y * mix(.5, 1., smoothstep(.0004, .003, fwidth(lg))) * (1. - smoothstep(gw * .9, gw * 1.9, gd)));   // (a whole field of one grey is tinted, not painted over)`;

export class Relief {
  constructor(scene, grey, coarse) {
    this.u = { uH: { value: grey.tex }, uS: { value: 0 }, uGap: { value: GAP }, uE: { value: new THREE.Vector3(1, 1, 1) }, uEd: { value: .985 }, uCut: { value: new THREE.Vector3(0, 1, 2) }, uIso: { value: new THREE.Vector2(0, 0) }, uPin: { value: new THREE.Color(0x2457ff).convertLinearToSRGB() },
      uA: { value: null }, uB: { value: null }, uX: { value: 1 }, uSkin: { value: 0 }, uLod: { value: 4 }, uRimA: { value: new THREE.Color() }, uRimB: { value: new THREE.Color() }, uBg: { value: new THREE.Color(0xdededc).convertLinearToSRGB() } };
    this.form = ROUND; this.grey = grey; this.g = new THREE.Group(); scene.add(this.g);
    this.top = this.mesh(disc(coarse ? 190 : 256), 'top'); this.side = null; this.pillar = null; this.view = 'photo';
    this.map = this.floorMap(scene); this.face = this.section(scene);
  }
  material(kind) {
    const m = new THREE.MeshStandardMaterial({ roughness: kind === 'top' ? .52 : .6, metalness: 0 });
    m.shadowSide = THREE.DoubleSide;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\nuniform vec3 uCut; ${kind === 'side' ? 'attribute float aW;' : kind === 'pillar' ? 'attribute vec2 aC; varying float vTop;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${PLACE[kind]}${kind === 'pillar' ? ' vTop = step(.5, normal.y);' : ''}`);
      if (kind === 'side') s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec2 e = form(normalize(position.xz)), n = max(abs(e) - uE.xy + uE.z, 0.) * sign(e); objectNormal.xz = normalize(n + 1e-6) * length(normal.xz); }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\nuniform mat3 normalMatrix; uniform vec3 uCut, uPin, uRimA, uRimB; uniform vec2 uIso; uniform sampler2D uA, uB; uniform float uX, uSkin, uLod; ${kind === 'pillar' ? 'varying float vTop;' : ''}
          vec3 lin(float v) { return pow(vec3(max(v, 0.)), vec3(2.2)); }`)
        .replace('#include <map_fragment>', {
          top: `if (dot(vP, uCut.xy) > uCut.z) discard; vec2 uvp = vec2(vP.x, -vP.y) * .5 + .5;
            diffuseColor.rgb = mix(mix(texture2D(uA, uvp).rgb, texture2D(uB, uvp).rgb, uX), lin(vG), uSkin);`,
          side: 'if (dot(vP, uCut.xy) > uCut.z) discard; diffuseColor.rgb = mix(mix(uRimA, uRimB, uX), lin(vG), uSkin);',
          pillar: `vec2 uvp = vec2(vP.x, -vP.y) * .5 + .5; vec3 cap = mix(textureLod(uA, uvp, uLod).rgb, textureLod(uB, uvp, uLod).rgb, uX); diffuseColor.rgb = mix(lin(vG), cap, vTop);`,
        }[kind])
        .replace('#include <normal_fragment_maps>', kind !== 'top' ? '#include <normal_fragment_maps>' : `
          { float e = 1.4 / ${N}.; vec2 q = vP * .5 + .5;
            float dx = texture2D(uH, q + vec2(e, 0.)).r - texture2D(uH, q - vec2(e, 0.)).r, dz = texture2D(uH, q + vec2(0., e)).r - texture2D(uH, q - vec2(0., e)).r;
            normal = normalize(normalMatrix * normalize(vec3(-uS * dx / (4. * e), 1., -uS * dz / (4. * e)))); }`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${kind === 'top' ? LINE : kind === 'pillar' ? 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uPin, uIso.y * vTop * (1. - smoothstep(.006, .016, abs(vG - uIso.x))));' : ''}`);
    };
    m.customProgramCacheKey = () => 'relief-' + kind; return m;
  }
  mesh(geo, kind) {
    const m = new THREE.Mesh(geo, this.material(kind)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.side = THREE.DoubleSide;
    d.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\nuniform vec3 uCut; ${kind === 'side' ? 'attribute float aW;' : kind === 'pillar' ? 'attribute vec2 aC;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${PLACE[kind]}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform vec3 uCut;').replace('#include <map_fragment>', kind === 'pillar' ? '' : 'if (dot(vP, uCut.xy) > uCut.z) discard;');
    };
    d.customProgramCacheKey = () => 'relief-depth-' + kind; m.customDepthMaterial = d; this.g.add(m); return m;
  }
  setForm(f, last = true) {   // the outline, for everything at once (last: not on the way to another one)
    this.form = f; this.u.uE.value.set(...f); this.shade(); if (last && this.pillar) { this.pillar.geometry.dispose(); this.pillar.geometry = pillars(this.n, f); }
  }
  setWall(kind) { if (this.kind === kind) return; this.kind = kind; this.wall = wallOf(kind); this.u.uEd.value = kind === 'block' ? 1 : .985; const g = wall(this.wall); if (this.side) { this.side.geometry.dispose(); this.side.geometry = g; } else this.side = this.mesh(g, 'side'); this.setView(this.view); }
  setView(v, n) {   // photo, grey, columns
    this.view = v; const col = v === 'columns'; this.u.uSkin.value = v === 'grey' ? 1 : 0;
    if (col && (!this.pillar || (n && n !== this.n))) { this.n = n || this.n || 56; const g = pillars(this.n, this.form); if (this.pillar) { this.pillar.geometry.dispose(); this.pillar.geometry = g; } else this.pillar = this.mesh(g, 'pillar'); this.u.uLod.value = Math.max(0, Math.log2((this.wide || 1024) / this.n)); }
    this.top.visible = !col; if (this.side) this.side.visible = !col; if (this.pillar) this.pillar.visible = col;
  }
  floorMap(scene) {   // the grey picture on the floor: its true greys, no light and no shadow on it
    const g = new THREE.Group(), card = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .022, 720), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 })); card.position.y = -.0125; card.frustumCulled = false;
    card.material.onBeforeCompile = (s) => { s.uniforms.uE = this.u.uE; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + FORM).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz = form(position.xz); transformed.xz += normalize(position.xz + 1e-6) * .012 * step(.5, length(position.xz));'); };
    const m = new THREE.Mesh(disc(160), new THREE.ShaderMaterial({ uniforms: this.u,
      vertexShader: FORM + 'varying vec2 vP; void main() { vP = form(position.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, 0., vP.y, 1.); }',
      fragmentShader: `uniform sampler2D uH; uniform vec3 uCut, uPin, uBg; uniform vec2 uIso; varying vec2 vP;
        void main() { float vG = texture2D(uH, vP * .5 + .5).r; gl_FragColor = vec4(vec3(vG), 1.); ${LINE}
          float d = dot(vP, uCut.xy) - uCut.z, w = fwidth(d); gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, .62 * smoothstep(0., w, d)); gl_FragColor.rgb = mix(gl_FragColor.rgb, uPin, 1. - smoothstep(w * .9, w * 1.9, abs(d))); }` }));
    m.position.y = .0005; m.frustumCulled = false;
    this.soft = new THREE.DataTexture(new Uint8Array(96 * 96 * 4).fill(20), 96, 96); this.soft.minFilter = this.soft.magFilter = THREE.LinearFilter; this.soft.colorSpace = THREE.SRGBColorSpace;
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.soft, transparent: true, depthWrite: false })); sh.position.set(0, -.026, .05);
    g.add(sh, card, m); this.halo = sh; scene.add(g); this.shade(); return g;
  }
  shade() {   // the soft shadow round the map: how dark, by how far from the edge
    const d = this.soft.image.data, K = [[-.055, .34], [.13, .13], [.34, .04], [.55, 0]];
    for (let j = 0; j < 96; j++) for (let i = 0; i < 96; i++) { const x = ((i + .5) / 96 * 2 - 1) * 1.55, z = -((j + .5) / 96 * 2 - 1) * 1.55, o = outside(x, z, this.form); let v = o < K[0][0] ? K[0][1] : 0; for (let n = 0; n < 3; n++) if (o >= K[n][0] && o < K[n + 1][0]) v = lerp(K[n][1], K[n + 1][1], (o - K[n][0]) / (K[n + 1][0] - K[n][0])); d[(j * 96 + i) * 4 + 3] = v * 255; }
    this.soft.needsUpdate = true;
  }
  section(scene) {   // the open side of a cut: filled with the scale itself, black at the foot, the point's own grey at the top
    const K = 300, geo = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < K; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((K + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: 'uniform float uS, uGap; varying float vG; void main() { vG = uS > 1e-4 ? (position.y - uGap) / uS : 0.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying float vG; void main() { vec3 c = vec3(clamp(vG, 0., 1.)); float q = vG * 4., f = abs(fract(q + .5) - .5) / fwidth(q); c = mix(c, vec3(vG > .5 ? 0. : 1.), .26 * (1. - smoothstep(.4, 1.1, f)) * step(.2, q)); gl_FragColor = vec4(c, 1.); }` }));
    m.frustumCulled = false; m.visible = false; m.K = K; scene.add(m); return m;
  }
  cut(nx, nz, c) {
    this.u.uCut.value.set(nx, nz, c); const f = this.face, on = c < reach(nx, nz, this.form) - .001 && this.view !== 'columns' && this.u.uS.value > .002; f.visible = on; if (!on) return;
    const F = this.form, inside = (t) => outside(nx * c - nz * t, nz * c + nx * t, F) <= 0; let best = 0, low0 = 9; for (let t = -1.5; t <= 1.5; t += .02) { const o = outside(nx * c - nz * t, nz * c + nx * t, F); if (o < low0) { low0 = o; best = t; } }
    const end = (d) => { let a = best, b = best + d * 3; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; inside(m) ? a = m : b = m; } return a; }, l = end(-1), r1 = end(1);   // (where the cut enters the outline and leaves it)
    const p = f.geometry.attributes.position, a = p.array, S = this.u.uS.value, { f: foot, w } = this.wall; let o = 0;
    for (let i = 0; i <= f.K; i++) {
      const t = lerp(l, r1, (1 - Math.cos(i / f.K * Math.PI)) / 2), x = nx * c - nz * t, z = nz * c + nx * t, q = Math.hypot(x, z), B = q > 1e-6 ? edge(x / q, z / q, F) : 1, r = q / B, top = this.grey.at(x, z), Ed = this.u.uEd.value, lim = Math.min(r, Ed) / Math.max(r, 1e-6);
      const low = r <= foot || foot === 1 ? 0 : Math.min(w(r) * this.grey.at(x / r * Ed, z / r * Ed), this.grey.at(x * lim, z * lim));
      a[o++] = x; a[o++] = GAP + S * low; a[o++] = z; a[o++] = x; a[o++] = GAP + S * Math.max(top, low); a[o++] = z;
    }
    p.needsUpdate = true;
  }
  // where a ray meets the dish, or the map under it
  hit(o, d) {
    const S = this.u.uS.value, C = this.u.uCut.value, G = this.grey, gone = (x, z) => x * C.x + z * C.y > C.z, F = this.form; if (d.y > -1e-4) return null;
    const at = (t) => [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t], t0 = (GAP + S - o.y) / d.y, t1 = (GAP - o.y) / d.y, n = S > .002 ? 140 : 0; let was = t0;
    for (let i = 0; i <= n; i++) {
      const t = n ? t0 + (t1 - t0) * i / n : t1, [x, y, z] = at(t);
      if (outside(x, z, F) <= 0 && !gone(x, z) && y <= GAP + S * G.at(x, z) + 1e-4) { let a = was, b = t; for (let k = 0; k < 8 && n; k++) { const m = (a + b) / 2, [mx, my, mz] = at(m); if (outside(mx, mz, F) <= 0 && !gone(mx, mz) && my <= GAP + S * G.at(mx, mz)) b = m; else a = m; } const q = at(b); return { x: q[0], z: q[2], on: 'dish' }; }
      was = t;
    }
    const [x, , z] = at(-o.y / d.y); return outside(x, z, F) <= 0 ? { x, z, on: 'map' } : null;
  }
}
