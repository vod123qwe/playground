// Relief: a photo raised by a grey picture. One rule everywhere, on the graphics card and here: height = grey.
// The grey picture lives in this file as numbers (0 black … 1 white), so what you read, cut or paint is exactly what is drawn.
import * as THREE from 'three';

export const N = 512, GAP = 1.36;          // the picture's size; how high over the map the dish hangs (the dish's radius is 1)
const EDGE = .985, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;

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
  take(raw) {   // a picture has only 256 greys, so a smooth slope in it is a staircase: the steps of one grey are melted, real edges stay
    const b = this.box(raw, 5, 2), a = 1.1 / 255, z = 2.6 / 255; for (let i = 0; i < raw.length; i++) { const d = b[i] - raw[i], k = clamp((z - Math.abs(d)) / (z - a), 0, 1); raw[i] += d * k; }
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
export const wallOf = (bowl) => { const f = bowl ? .46 : .6; return { f, w: (r) => { const k = clamp((r - f) / (1 - f), 0, 1); return bowl ? 1 - Math.sqrt(1 - k * k) : k ** 1.35; } }; };
function wall({ f, w }) {   // the outside of the dish, from its foot up to the rim (aW: how much of the rim's height a ring takes)
  const R = 26, S = 160, pos = [], nor = [], aw = [], idx = [];
  for (let i = 0; i <= R; i++) { const k = Math.sin(i / R * Math.PI / 2), r = f + (1 - f) * k, e = .004, sl = (w(Math.min(1, r + e)) - w(r - e)) / (2 * e) * .55, l = Math.hypot(1, sl);
    for (let j = 0; j <= S; j++) { const t = j / S * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pos.push(c * r, 0, s * r); nor.push(c * sl / l, -1 / l, s * sl / l); aw.push(w(r)); } }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 1)); g.setIndex(idx); return g;
}
function pillars(n) {   // one column for one grey: a box over every cell of an n x n grid that falls on the dish
  const cell = 2 / n, b = new THREE.BoxGeometry(cell * .9, 1, cell * .9).translate(0, .5, 0), g = new THREE.InstancedBufferGeometry(), c = [];
  for (const k of ['position', 'normal']) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) * cell - 1, z = (j + .5) * cell - 1; if (Math.hypot(x, z) < 1 - cell * .35) c.push(x, z); }
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(c), 2)); g.instanceCount = c.length / 2; return g;
}

// ---------- the dish in the scene ----------
const HEAD = `uniform sampler2D uH; uniform float uS, uGap; varying vec2 vP; varying float vG;
  float grey(vec2 p) { return texture2D(uH, p * .5 + .5).r; }`;
const PLACE = {
  top: 'vP = position.xz; vG = grey(vP); transformed.y = uGap + uS * vG;',
  side: `vP = position.xz; float rr = length(vP); vec2 dir = vP / max(rr, 1e-4); vG = min(aW * grey(dir * ${EDGE}), grey(dir * min(rr, ${EDGE}))); transformed.y = uGap + uS * vG;`,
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
    this.u = { uH: { value: grey.tex }, uS: { value: 0 }, uGap: { value: GAP }, uCut: { value: new THREE.Vector3(0, 1, 2) }, uIso: { value: new THREE.Vector2(0, 0) }, uPin: { value: new THREE.Color(0x2457ff).convertLinearToSRGB() },
      uA: { value: null }, uB: { value: null }, uX: { value: 1 }, uSkin: { value: 0 }, uLod: { value: 4 }, uRimA: { value: new THREE.Color() }, uRimB: { value: new THREE.Color() }, uBg: { value: new THREE.Color(0xdededc).convertLinearToSRGB() } };
    this.grey = grey; this.g = new THREE.Group(); scene.add(this.g);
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
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\nuniform mat3 normalMatrix; uniform vec3 uCut, uPin, uRimA, uRimB; uniform vec2 uIso; uniform sampler2D uA, uB; uniform float uX, uSkin, uLod; ${kind === 'pillar' ? 'varying float vTop;' : ''}
          vec3 lin(float v) { return pow(vec3(v), vec3(2.2)); }`)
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
  setWall(bowl) { if (this.bowl === bowl) return; this.bowl = bowl; this.wall = wallOf(bowl); const g = wall(this.wall); if (this.side) { this.side.geometry.dispose(); this.side.geometry = g; } else this.side = this.mesh(g, 'side'); this.setView(this.view); }
  setView(v, n) {   // photo, grey, columns
    this.view = v; const col = v === 'columns'; this.u.uSkin.value = v === 'grey' ? 1 : 0;
    if (col && (!this.pillar || (n && n !== this.n))) { this.n = n || this.n || 56; const g = pillars(this.n); if (this.pillar) { this.pillar.geometry.dispose(); this.pillar.geometry = g; } else this.pillar = this.mesh(g, 'pillar'); this.u.uLod.value = Math.max(0, Math.log2(1024 / this.n)); }
    this.top.visible = !col; if (this.side) this.side.visible = !col; if (this.pillar) this.pillar.visible = col;
  }
  floorMap(scene) {   // the grey picture on the floor: its true greys, no light and no shadow on it
    const g = new THREE.Group(), card = new THREE.Mesh(new THREE.CylinderGeometry(1.012, 1.012, .022, 128), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 })); card.position.y = -.0125; 
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 128).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.u,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D uH; uniform vec3 uCut, uPin, uBg; uniform vec2 uIso; varying vec2 vP;
        void main() { float vG = texture2D(uH, vP * .5 + .5).r; gl_FragColor = vec4(vec3(vG), 1.); ${LINE}
          float d = dot(vP, uCut.xy) - uCut.z, w = fwidth(d); gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, .62 * smoothstep(0., w, d)); gl_FragColor.rgb = mix(gl_FragColor.rgb, uPin, 1. - smoothstep(w * .9, w * 1.9, abs(d))); }` }));
    m.position.y = .0005;
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = x.createRadialGradient(128, 128, 78, 128, 128, 128); r.addColorStop(0, 'rgba(20,20,22,.34)'); r.addColorStop(.3, 'rgba(20,20,22,.13)'); r.addColorStop(.65, 'rgba(20,20,22,.04)'); r.addColorStop(1, 'rgba(20,20,22,0)'); x.fillStyle = r; x.fillRect(0, 0, 256, 256);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); sh.position.set(0, -.026, .05);
    g.add(sh, card, m); this.halo = sh; scene.add(g); return g;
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
    this.u.uCut.value.set(nx, nz, c); const f = this.face, on = c < 1 && this.view !== 'columns' && this.u.uS.value > .002; f.visible = on; if (!on) return;
    const half = Math.sqrt(Math.max(0, 1 - c * c)), p = f.geometry.attributes.position, a = p.array, S = this.u.uS.value, { f: foot, w } = this.wall; let o = 0;
    for (let i = 0; i <= f.K; i++) {
      const t = -Math.cos(i / f.K * Math.PI) * half, x = nx * c - nz * t, z = nz * c + nx * t, r = Math.hypot(x, z), top = this.grey.at(x, z), lim = Math.min(r, EDGE) / Math.max(r, 1e-6);
      const low = r <= foot ? 0 : Math.min(w(r) * this.grey.at(x / r * EDGE, z / r * EDGE), this.grey.at(x * lim, z * lim));
      a[o++] = x; a[o++] = GAP + S * low; a[o++] = z; a[o++] = x; a[o++] = GAP + S * Math.max(top, low); a[o++] = z;
    }
    p.needsUpdate = true;
  }
  // where a ray meets the dish, or the map under it
  hit(o, d) {
    const S = this.u.uS.value, C = this.u.uCut.value, G = this.grey, gone = (x, z) => x * C.x + z * C.y > C.z; if (d.y > -1e-4) return null;
    const at = (t) => [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t], t0 = (GAP + S - o.y) / d.y, t1 = (GAP - o.y) / d.y, n = S > .002 ? 140 : 0; let was = t0;
    for (let i = 0; i <= n; i++) {
      const t = n ? t0 + (t1 - t0) * i / n : t1, [x, y, z] = at(t);
      if (x * x + z * z <= 1 && !gone(x, z) && y <= GAP + S * G.at(x, z) + 1e-4) { let a = was, b = t; for (let k = 0; k < 8 && n; k++) { const m = (a + b) / 2, [mx, my, mz] = at(m); if (mx * mx + mz * mz <= 1 && !gone(mx, mz) && my <= GAP + S * G.at(mx, mz)) b = m; else a = m; } const q = at(b); return { x: q[0], z: q[2], on: 'dish' }; }
      was = t;
    }
    const [x, , z] = at(-o.y / d.y); return x * x + z * z <= 1 ? { x, z, on: 'map' } : null;
  }
}
