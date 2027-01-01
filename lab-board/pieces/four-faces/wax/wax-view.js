// The technique's own stage: a piece of the Dusk face as a relief, wax from shared/techniques/wax.js, one WebGL2 picture. Hold to pour.
import { createWax } from '../../../shared/techniques/wax.js?v=1';
const q = new URLSearchParams(location.search), HOLD = q.has('hold'), cv = document.getElementById('view'), $ = id => document.getElementById(id);
if (q.has('bare')) document.body.classList.add('bare');
const img = new Image(); img.src = 'relief.png'; await img.decode();
const BW = img.width, BH = img.height, c2 = new OffscreenCanvas(BW, BH).getContext('2d', { willReadFrequently: true }); c2.drawImage(img, 0, 0);
const px = c2.getImageData(0, 0, BW, BH).data, B = new Float32Array(BW * BH); for (let i = 0; i < B.length; i++) B[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / 65535 * 64;   // (mm towards the viewer)
const W = BW / 2, H = BH / 2, MM = 136 / W, base = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * 2 * BW + x * 2; base[y * W + x] = (B[i] + B[i + 1] + B[i + BW] + B[i + BW + 1]) / 4; }
const wax = createWax({ w: W, h: H, cell: MM, base });
// hollows are darker: how far a place lies under its surroundings (two sizes)
const AO = new Float32Array(BW * BH); { const box = (f, r) => { const o = new Float32Array(f.length), t = new Float32Array(f.length); for (let y = 0; y < BH; y++) { let s = 0; for (let x = -r; x <= r; x++) s += f[y * BW + Math.max(0, x)]; for (let x = 0; x < BW; x++) { t[y * BW + x] = s / (2 * r + 1); s += f[y * BW + Math.min(BW - 1, x + r + 1)] - f[y * BW + Math.max(0, x - r)]; } } for (let x = 0; x < BW; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.max(0, y) * BW + x]; for (let y = 0; y < BH; y++) { o[y * BW + x] = s / (2 * r + 1); s += t[Math.min(BH - 1, y + r + 1) * BW + x] - t[Math.max(0, y - r) * BW + x]; } } return o; }; const a = box(box(B, 7), 7), b = box(box(B, 26), 26); for (let i = 0; i < B.length; i++) AO[i] = Math.exp(-Math.max(0, a[i] - B[i]) * .42 - Math.max(0, b[i] - B[i]) * .085); }

const gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, `#version 300 es
in vec2 a; out vec2 v; void main(){ v = a; gl_Position = vec4(a * 2. - 1., 0., 1.); }`)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; precision highp sampler2D; in vec2 v; out vec4 o; uniform sampler2D R, X; uniform vec2 res, hand; uniform float on;
const vec2 MM = vec2(136., 102.);   // the picture in mm
vec4 cub(sampler2D s, vec2 uv){ vec2 n = vec2(textureSize(s, 0)), p = uv * n - .5, i = floor(p), f = p - i, g = 1. - f;   // (smooth between the cells, or every cell would show as a facet)
  vec2 a = g * g * g / 6., b = (4. - 6. * f * f + 3. * f * f * f) / 6., c = (4. - 6. * g * g + 3. * g * g * g) / 6., d = f * f * f / 6., s0 = a + b, s1 = c + d, t0 = (i - .5 + b / s0 + .0) / n, t1 = (i + 1.5 + d / s1) / n;
  return s0.y * (s0.x * texture(s, t0) + s1.x * texture(s, vec2(t1.x, t0.y))) + s1.y * (s0.x * texture(s, vec2(t0.x, t1.y)) + s1.x * texture(s, t1)); }
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ns(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * ns(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.; a *= .5; } return s; }
float body(vec2 x){ float r = clamp(x.y / (x.x + .05), 0., 1.15), e = smoothstep(.16, .44, x.y); return e * (.18 + (x.x + .45) * 1.25 * sqrt(max(0., 1. - pow(1. - smoothstep(.30, 1.02, r), 2.)))); }   // (rounded across: x.y is the thickness around, smaller near an edge)
float grain(vec2 m){ return (fb(m * 1.5) - .5) * .15 + (fb(m * .35 + 9.) - .5) * .5; }
float top(vec2 uv, out float t){ vec2 m = uv * MM; vec2 x = cub(X, uv).rb; t = x.x; float w = body(x), k = smoothstep(.16, .44, x.y); return cub(R, uv).r + w + mix(grain(m), (fb(m * .55) - .5) * .10, k); }
float low(vec2 uv){ return texture(R, uv).r + body(texture(X, uv).rb); }
void main(){
  float ar = res.x / res.y, br = MM.x / MM.y; vec2 uv = vec2(v.x, 1. - v.y); uv = (uv - .5) * (ar > br ? vec2(1., br / ar) : vec2(ar / br, 1.)) + .5;
  vec2 m = uv * MM, e = max(vec2(.16), 1.2 * vec2(MM.x / res.x)) / MM; float t, a, b, z = top(uv, t), zx = top(uv + vec2(e.x, 0), a), zy = top(uv + vec2(0, e.y), b);
  vec3 N = normalize(vec3(-(zx - z) / (e.x * MM.x), (zy - z) / (e.y * MM.y), 1.)), V = vec3(0, 0, 1); vec3 xt = cub(X, uv).rgb; float k = smoothstep(.20, .32, xt.b), hot = clamp(xt.g, 0., 1.), ao = texture(R, uv).g;
  vec3 L = normalize(vec3(-.72, .50, .62)), L2 = normalize(vec3(.85, .25, .30));
  float sd = 1., z0 = low(uv); for (int i = 1; i < 18; i++) { float s = float(i * i) * .16 + .6 * h1(gl_FragCoord.xy) * float(i) * .2; vec2 p = uv + vec2(L.x, -L.y) * s / MM; if (p.x < 0. || p.y < 0.) break; sd = min(sd, 1. - smoothstep(.0, .5 + s * .07, low(p) - z0 - s * L.z - .12)); }
  float nl = dot(N, L), f = pow(1. - max(0., N.z), 4.);
  // marble: old, a little dirty in the hollows, with veins
  float vn = abs(fb(m * .045 + .6 * fb(m * .11)) - .5), g = fb(m * .9 + 3.); vec3 mar = mix(vec3(.37, .32, .31), vec3(.53, .48, .46), g); mar = mix(mar, vec3(.27, .22, .23), (1. - smoothstep(.0, .022, vn)) * .55); mar *= mix(.62, 1., ao);
  // wax: thin it lets the stone through, warm it is darker and wetter
  float thin = exp(-t * 1.15); vec3 wx = mix(vec3(.74, .33, .065), vec3(.80, .42, .13), 1. - hot); wx = mix(wx, mar * vec3(1., .66, .34), thin * .75);
  vec3 alb = mix(mar, wx, k); float wrap = mix(0., .38, k); float dif = max(0., (nl + wrap) / (1. + wrap)) * mix(sd, .35 + .65 * sd, k * .55);
  vec3 c = alb * (vec3(1., .69, .42) * 1.35 * dif + vec3(.34, .42, .95) * .42 * max(0., dot(N, L2)) * ao + vec3(.17, .12, .17) * ao * (.75 + .5 * N.y));
  c += k * wx * vec3(.42, .15, .03) * (.35 * smoothstep(.3, 3., t) + .25 * hot);   // (light that goes in and comes out again)
  vec3 Hv = normalize(L + V), H2 = normalize(L2 + V); float gl1 = mix(26., mix(120., 260., hot), k), am = mix(.05, mix(.20, .50, hot), k); c += am * sd * vec3(1., .86, .66) * pow(max(0., dot(N, Hv)), gl1) * (gl1 * .016 + .3) + k * .10 * vec3(.55, .62, 1.) * pow(max(0., dot(N, H2)), 40.) + k * f * vec3(.20, .16, .22);
  c = mix(c, vec3(.010, .006, .012), (1. - smoothstep(2., 9., texture(R, uv).r)) * (1. - k));
  float d = length(v - vec2(.47, .54)); c *= 1. - .55 * smoothstep(.35, .85, d);
  float r = length((uv - hand) * MM); c += on * vec3(1., .66, .3) * .10 * exp(-r * r / 30.);
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); o = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)) + (h1(gl_FragCoord.xy + 9.) - .5) / 255., 1.); }`));
gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P)); gl.useProgram(P);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.bindAttribLocation(P, 0, 'a'); const la = gl.getAttribLocation(P, 'a'); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
const F32 = gl.getExtension('OES_texture_float_linear') ? gl.RG32F : gl.RG16F, R32 = F32 === gl.RG32F ? gl.RGBA32F : gl.RGBA16F;   // (half floats show as steps on a 58 mm deep relief)
const tex = u => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; }, U = n => gl.getUniformLocation(P, n);
tex(0); { const d = new Float32Array(BW * BH * 2); for (let i = 0; i < B.length; i++) { d[i * 2] = B[i]; d[i * 2 + 1] = AO[i]; } gl.texImage2D(gl.TEXTURE_2D, 0, F32, BW, BH, 0, gl.RG, gl.FLOAT, d); } tex(1); gl.uniform1i(U('R'), 0); gl.uniform1i(U('X'), 1);
const uRes = U('res'), uHand = U('hand'), uOn = U('on'), hand = { x: .5, y: .2, on: false, k: 0 };
const PX = new Float32Array(W * H * 4), b1 = new Float32Array(W * H), b2 = new Float32Array(W * H);
function around() {   // thickness, heat, and the thickness around each cell (two soft passes), which rounds the edges
  const D = wax.data, r = 3, k = 1 / (2 * r + 1); for (let i = 0; i < b1.length; i++) b1[i] = D[i * 2];
  for (let n = 0; n < 2; n++) { for (let y = 0; y < H; y++) { const o = y * W; let s = 0; for (let x = -r; x <= r; x++) s += b1[o + Math.max(0, x)]; for (let x = 0; x < W; x++) { b2[o + x] = s * k; s += b1[o + Math.min(W - 1, x + r + 1)] - b1[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b2[Math.max(0, y) * W + x]; for (let y = 0; y < H; y++) { b1[y * W + x] = s * k; s += b2[Math.min(H - 1, y + r + 1) * W + x] - b2[Math.max(0, y - r) * W + x]; } } }
  for (let i = 0; i < b1.length; i++) { PX[i * 4] = D[i * 2]; PX[i * 4 + 1] = D[i * 2 + 1]; PX[i * 4 + 2] = b1[i]; } return PX; }
function draw() { const d = Math.min(devicePixelRatio, 2), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, R32, W, H, 0, gl.RGBA, gl.FLOAT, around()); gl.uniform2f(uRes, w, h); gl.uniform2f(uHand, hand.x, hand.y); gl.uniform1f(uOn, hand.k); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

// by itself: three pours along the brow, each a little later; the first touch takes over
const SELF = [[.33, .02, .1, 2.6, 1.2], [.455, .02, .7, 2.3, 1.1], [.57, .02, 2.2, 1.1, .8], [.235, .02, 2.5, 2.2, 1.1]]; let self = 0, clock = 0;
const spill = (from, dt) => { for (const [x, y, t0, len, k] of SELF) { const u = (clock - from - t0) / len; if (u > 0 && u < 1) wax.pour((x + .012 * Math.sin(u * 9 + x * 40)) * W, y * H, 4.6, k * dt * 22. * Math.sin(Math.PI * u) ** .5); } };
function frame(dt) { clock += dt; if (self !== null) { spill(self, dt); if (clock - self > 6) self = null; }
  if (hand.on) wax.pour(hand.x * W, hand.y * H, 4.8, dt * 15); hand.k += ((hand.on ? 1 : 0) - hand.k) * Math.min(1, dt * 10); const m = wax.step(dt); draw(); return m; }
const at = e => { const r = cv.getBoundingClientRect(), ar = r.width / r.height, br = 136 / 102; let x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; if (ar > br) y *= br / ar; else x *= ar / br; hand.x = x + .5; hand.y = y + .5; };
cv.addEventListener('pointerdown', e => { if (e.button) return; self = null; at(e); hand.on = true; try { cv.setPointerCapture(e.pointerId); } catch (er) {} }); cv.addEventListener('pointermove', at); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { hand.on = false; });
const pour = () => { self = clock; }; cv.addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pour(); } });
$('pour').onclick = pour; $('warm').onclick = () => wax.warm(.95); $('clean').onclick = () => { self = null; wax.clear(); };
if (matchMedia('(prefers-reduced-motion: reduce)').matches) { for (let i = 0; i < 700; i++) { clock += 1 / 60; spill(0, 1 / 60); wax.step(1 / 60); } self = null; }   // (already poured and set)
window.WAX = { wax, frame, draw, hand, restart() { wax.clear(); clock = 0; self = 0; } };
if (!HOLD) { let last = 0; requestAnimationFrame(function go(ms) { requestAnimationFrame(go); const dt = Math.min(.033, (ms - last) / 1000 || .016); last = ms; frame(dt); }); } else draw();
window.__ready = true;
