/* All of the drawing, in WGSL. Order of a frame: cull, sun shadow map, surfaces (colour, normal, motion), light bounced between the leaves, light, frames gathered into one,
   motion blur, depth of field, screen. Distances in the scene: 1 unit = 10 cm, y up, the camera looks along fwd. Depth is reversed: near / distance. */
import { GUST } from '../../shared/techniques/wind.js?v=1';
import { MAP } from './earth.js?v=11';
export const MAXDYN = 9000;

export const COMMON = /* wgsl */`
struct Cam {
  vp: mat4x4f, vp0: mat4x4f, pvp: mat4x4f, lvp: mat4x4f,
  eye: vec4f, fwd: vec4f, right: vec4f, up: vec4f,        // eye.w near, fwd.w frame; right and up are as long as the half screen at distance 1, their w is that length
  sun: vec4f, lbox: vec4f, res: vec4f, jit: vec4f,        // sun.w width of the sun; lbox: world size of the shadow map, its depth, its texel
  dof: vec4f, misc: vec4f, lum: vec4f, haze: vec4f,       // dof: lens, focus, px, most; misc: still frames, has history, shutter, leaves drawn
  ring: vec4f, ringN: vec4f, tone: vec4f, lod: vec4f,     // ring.w radius, ringN.w strength; tone: exposure contrast saturation; lod: px limits, light steps
  wind: vec4f,                                            // time, strength, and both a frame ago
  tech: vec4f,                                            // what the Techniques page points at: 1 who is awake, 2 one frame beside all of them (split at y pixels), 3 the wind
};
const PI = 3.14159265;
fn qrot(q: vec4f, v: vec3f) -> vec3f { let t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
fn hash(a: u32) -> u32 { let s = a * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn rnd(a: u32) -> f32 { return f32(hash(a) >> 8u) / 16777216.0; }
fn octE(n: vec3f) -> vec2f { let p = n.xy / (abs(n.x) + abs(n.y) + abs(n.z)); let o = select((1.0 - abs(p.yx)) * select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0)), p, n.z >= 0.0); return o * 0.5 + 0.5; }
fn octD(e: vec2f) -> vec3f { let p = e * 2.0 - 1.0; var n = vec3f(p, 1.0 - abs(p.x) - abs(p.y)); let t = max(-n.z, 0.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }
fn ign(p: vec2f, f: f32) -> f32 { let q = p + 5.588238 * f; return fract(52.9829189 * fract(dot(q, vec2f(0.06711056, 0.00583715)))); }
fn lin(c: vec3f) -> vec3f { return pow(c / 255.0, vec3f(2.2)); }
fn dugAt(p: vec2f) -> vec2f { return ((p - vec2f(${MAP.x0.toFixed(1)}, ${MAP.z0.toFixed(1)})) / ${MAP.d} + 0.5) / vec2f(${MAP.w}.0, ${MAP.h}.0); }   // (where a place is on the map of dug soil: how much higher or lower, wet, loose, which layer)
${GUST}
fn vnoise(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); let k = vec2u(vec2i(i) + 32768); let h = k.x + k.y * 65537u;
  return mix(mix(rnd(h), rnd(h + 1u), u.x), mix(rnd(h + 65537u), rnd(h + 65538u), u.x), u.y); }
`;

/* ---------- which leaves are seen, and how finely ---------- */
export const CULL = COMMON + /* wgsl */`
struct Leaf { c: vec4f, q: vec4f, v: vec4f, w: vec4f, c0: vec4f, q0: vec4f, ck: vec4f }
struct Pose { c: vec4f, q: vec4f }
@group(0) @binding(0) var<uniform> C: Cam;
@group(0) @binding(1) var<storage, read> inst: array<u32>;
@group(0) @binding(2) var<storage, read> leaf: array<Leaf>;
@group(0) @binding(3) var<storage, read_write> list: array<u32>;
@group(0) @binding(4) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(5) var<uniform> R: vec4u;       // dynamic leaves, where the others end, room in a list
@group(0) @binding(6) var<storage, read_write> prev: array<Pose>;
@group(0) @binding(7) var dug: texture_2d<f32>;
fn add(l: u32, id: u32) { let n = atomicAdd(&args[l * 5u + 1u], 1u); list[l * R.z + n] = id; }
@compute @workgroup_size(64) fn cull(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= R.y || (i >= R.x && i < ${MAXDYN}u)) { return; }
  let b = i * 6u; var c = vec3f(bitcast<f32>(inst[b]), bitcast<f32>(inst[b + 1u]), bitcast<f32>(inst[b + 2u])); if (i < R.x) { c = leaf[i].c.xyz; }
  let s = f32((inst[b + 5u] >> 16u) & 255u) / 255.0 * 1.25; let r = 0.60 * s; let d = c - C.eye.xyz; let z = dot(d, C.fwd.xyz);
  let old = ((inst[b + 5u] >> 15u) & 1u) == 1u;
  if (i >= ${MAXDYN}u) { let u = dugAt(c.xz); if (all(u > vec2f(0.0)) && all(u < vec2f(1.0))) { let e = textureLoad(dug, vec2i(u * vec2f(textureDimensions(dug))), 0); if (abs(e.r) > 0.05 || e.b > 0.6) { return; } } }   // (the old leaves went away with the soil they lay in)
  let x = abs(dot(d, C.right.xyz)) / C.right.w; let y = abs(dot(d, C.up.xyz)) / C.up.w;
  if (z > -r && x < z * C.right.w + r * 1.2 && y < z * C.up.w + r * 1.2) {
    let px = 0.73 * s * C.res.y * 0.5 / (C.up.w * max(z, 0.1));
    if (px > C.lod.x && !old) { add(0u, i); } else if (px > C.lod.y) { add(1u, i); } else { add(2u, i); }
  }
  if (!old) { let l = (C.lvp * vec4f(c, 1.0)).xyz; let m = r * 2.0 / C.lbox.xy; if (abs(l.x) < 1.0 + m.x && abs(l.y) < 1.0 + m.y) { if (i < R.x && z < 22.0) { add(3u, i); } else { add(4u, i); } } }
}
@compute @workgroup_size(64) fn keep(@builtin(global_invocation_id) g: vec3u) { if (g.x < R.x) { prev[g.x] = Pose(leaf[g.x].c, leaf[g.x].q); } }   // (where every leaf was a frame ago, for motion)
`;

/* ---------- surfaces ---------- */
export const SURFACE = COMMON + /* wgsl */`
struct Leaf { c: vec4f, q: vec4f, v: vec4f, w: vec4f, c0: vec4f, q0: vec4f, ck: vec4f }
struct Pose { c: vec4f, q: vec4f }
@group(0) @binding(0) var<uniform> C: Cam;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var leafCol: texture_2d_array<f32>;
@group(0) @binding(3) var leafNor: texture_2d_array<f32>;
@group(0) @binding(4) var soilCol: texture_2d<f32>;
@group(0) @binding(5) var soilNor: texture_2d<f32>;
@group(0) @binding(6) var soilHgt: texture_2d<f32>;
@group(0) @binding(7) var stoneCol: texture_2d<f32>;
@group(0) @binding(8) var stoneNor: texture_2d<f32>;
@group(0) @binding(9) var dug: texture_2d<f32>;
@group(0) @binding(10) var even: sampler;
@group(1) @binding(0) var<storage, read> inst: array<u32>;
@group(1) @binding(1) var<storage, read> leaf: array<Leaf>;
@group(1) @binding(2) var<storage, read> prev: array<Pose>;
@group(1) @binding(3) var<storage, read> vert: array<u32>;
@group(1) @binding(4) var<storage, read> luv: array<u32>;
@group(1) @binding(5) var<storage, read> list: array<u32>;
override LV: u32 = 444u; override LO: u32 = 0u; override LU: u32 = 0u;     // points in this level, where its shapes and its uv start

struct G { @location(0) col: vec4f, @location(1) nr: vec4f, @location(2) vel: vec2f }
struct VL { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) a: vec3f, @location(4) b: vec3f, @location(5) @interpolate(flat) m: u32, @location(6) @interpolate(flat) id: u32 }
fn vel(a: vec3f, b: vec3f) -> vec2f { return (a.xy / a.z - b.xy / b.z) * vec2f(0.5, -0.5); }
fn pack(n: vec3f, r: f32, kind: f32) -> vec4f { return vec4f(octE(n), r, kind / 3.0); }

struct P { c: vec3f, q: vec4f, s: vec3f, m: u32 }
fn pose(id: u32) -> P {
  let b = id * 6u; let m = inst[b + 5u]; let s = f32((m >> 16u) & 255u) / 255.0 * 1.25; var o: P; o.m = m; o.s = vec3f(s, s * select(1.0, 0.3, ((m >> 15u) & 1u) == 1u), s);
  if (id < ${MAXDYN}u) { o.c = leaf[id].c.xyz; o.q = leaf[id].q; } else { o.c = vec3f(bitcast<f32>(inst[b]), bitcast<f32>(inst[b + 1u]), bitcast<f32>(inst[b + 2u])); o.q = normalize(vec4f(unpack2x16snorm(inst[b + 3u]), unpack2x16snorm(inst[b + 4u]))); }
  return o;
}
fn point(v: u32, m: u32) -> vec3f { let k = (LO + (m & 255u) * LV + v) * 3u; return vec3f(unpack2x16snorm(vert[k]), unpack2x16snorm(vert[k + 1u]).x); }
fn lift(l: vec3f, id: u32, o: P, t: f32, k: f32) -> vec3f {   // (in a gust the free tip of some dry leaves lifts and trembles; the foot stays where it lies)
  let h = rnd(id * 53u + 9u); if (k <= 0.0 || h > 0.34) { return l; } let n = qrot(o.q, vec3f(0.0, 1.0, 0.0)); if (abs(n.y) < 0.55) { return l; }
  let g = gust(o.c.xz, t) * k; let a = g * g * (0.5 + 0.9 * h) * (0.16 + 0.10 * sin(t * (11.0 + 9.0 * h) + h * 400.0)) * sign(n.y); let f = vec3f(0.0, 0.0, -0.40 * o.s.z); let d = l - f; let s = sin(a); let c = cos(a); return f + vec3f(d.x, d.y * c + d.z * s, d.z * c - d.y * s);
}
@vertex fn leafV(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> VL {
  let id = list[i]; let o = pose(id); let l = point(v, o.m) * o.s; let n = unpack4x8snorm(vert[(LO + (o.m & 255u) * LV + v) * 3u + 2u]).xyz;
  var w = o.c + qrot(o.q, l); var was = w; if (id < ${MAXDYN}u) { w = o.c + qrot(o.q, lift(l, id, o, C.wind.x, C.wind.y)); was = prev[id].c.xyz + qrot(prev[id].q, lift(l, id, o, C.wind.z, C.wind.w)); }
  var r: VL; r.pos = C.vp * vec4f(w, 1.0); r.p = w; r.n = qrot(o.q, normalize(n / o.s)); r.uv = unpack2x16unorm(luv[LU + v]); r.a = (C.vp0 * vec4f(w, 1.0)).xyw; r.b = (C.pvp * vec4f(was, 1.0)).xyw; r.m = o.m & 0xffffffu; r.id = id; if (id < ${MAXDYN}u && leaf[id].v.w > 0.5) { r.m |= 1u << 24u; } return r;
}
@vertex fn leafS(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { let id = list[i]; let o = pose(id); var l = point(v, o.m) * o.s; if (id < ${MAXDYN}u) { l = lift(l, id, o, C.wind.x, C.wind.y); } return C.lvp * vec4f(o.c + qrot(o.q, l), 1.0); }
fn bump(n0: vec3f, p: vec3f, uv: vec2f, t: vec3f) -> vec3f {
  let px = dpdx(p); let py = dpdy(p); let ux = dpdx(uv); let uy = dpdy(uv); let a = cross(py, n0); let b = cross(n0, px);
  let T = a * ux.x + b * uy.x; let B = a * ux.y + b * uy.y; let k = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  return normalize(T * k * t.x + B * k * t.y + n0 * t.z);
}
@fragment fn leafF(v: VL) -> G {
  let layer = (v.m >> 8u) & 15u; let odd = (v.m >> 12u) & 7u; let old = ((v.m >> 15u) & 1u) == 1u;
  var c = textureSample(leafCol, samp, v.uv, layer).rgb; let t = textureSample(leafNor, samp, v.uv, layer).rgb;
  var n = normalize(v.n); let eye = normalize(C.eye.xyz - v.p); let g = normalize(cross(dpdx(v.p), dpdy(v.p))); let gs = g * sign(dot(g, eye));
  if (dot(n, gs) < 0.0) { n = -n; }
  let e = (t.xy * 2.0 - 1.0) * C.jit.z; n = bump(n, v.p, v.uv, vec3f(e, sqrt(max(1.0 - dot(e, e), 0.05)))); if (dot(n, eye) < 0.02) { n = normalize(n + eye * (0.03 - dot(n, eye))); }
  c *= select(select(vec3f(1.10, 1.05, 0.98), vec3f(0.80, 0.77, 0.75), odd == 1u), vec3f(1.0), odd == 0u) * (0.90 + 0.2 * rnd(v.id * 31u)) * vec3f(0.98, 1.08, 1.18);
  if (old) { c *= vec3f(0.36, 0.31, 0.28); }
  var through = select(1.0, 0.12, old); if (C.tech.x == 1.0) { through = select(through * 0.94, 1.0, (v.m >> 24u) == 1u); } return G(vec4f(c, through), pack(n, t.z, 1.0), vel(v.a, v.b));
}

/* ground: crumbs of soil baked from above, given their height back with a short walk along the eye */
struct VT { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) a: vec3f, @location(3) b: vec3f }
fn high(p: vec2f) -> f32 { let e = textureSampleLevel(dug, even, dugAt(p), 0.0); return e.r + select(0.0, e.b * ((vnoise(p * 4.1 + 300.0) - 0.5) * 0.085 + (vnoise(p * 9.7 + 200.0) - 0.5) * 0.050), e.b > 0.0); }      // (loose soil is lumpy)
fn sunk(p: vec3f) -> vec3f { return p + vec3f(0.0, high(p.xz), 0.0); }
fn deepIn(p: vec3f) -> f32 { return 1.0 - 0.42 * smoothstep(0.1, 1.2, -textureSampleLevel(dug, even, dugAt(p.xz), 0.0).r); }      // (less of the sky down in a hole)
fn earthy(kind: f32) -> vec3f { return mix(lin(vec3f(72.0, 54.0, 41.0)), lin(vec3f(119.0, 92.0, 66.0)), kind); }      // dark soil of the forest, and the brown one under it
@vertex fn soilV(@location(0) p0: vec3f, @location(1) n: vec4f) -> VT { let p = sunk(p0); var r: VT; r.pos = C.vp * vec4f(p, 1.0); r.p = p; r.n = n.xyz; r.a = (C.vp0 * vec4f(p, 1.0)).xyw; r.b = (C.pvp * vec4f(p, 1.0)).xyw; return r; }
@vertex fn soilS(@location(0) p: vec3f) -> @builtin(position) vec4f { return C.lvp * vec4f(sunk(p), 1.0); }
@fragment fn soilF(v: VT) -> G {
  let uv0 = v.p.xz * 0.5; let gx = dpdx(uv0); let gy = dpdy(uv0); let px = dpdx(v.p); let py = dpdy(v.p); let eye = normalize(C.eye.xyz - v.p); let foot = length(gx) + length(gy); var H = 0.0375;
  let at = dugAt(v.p.xz); let e0 = textureSampleLevel(dug, even, at, 0.0); let was = smoothstep(0.012, 0.05, abs(e0.r)); let mine = max(e0.b, was);
  var b = normalize(v.n); var open = 1.0;
  if (mine > 0.0) {
    let s = vec2f(0.04, 0.0); let l = high(v.p.xz - s.xy); let r = high(v.p.xz + s.xy); let u = high(v.p.xz - s.yx); let d = high(v.p.xz + s.yx);
    b = normalize(vec3f(b.x / b.y + (l - r) / 0.08, 1.0, b.z / b.y + (u - d) / 0.08));
    var hid = 0.0; let tw = ign(v.pos.xy, C.fwd.w % 64.0) * 6.2831853; for (var i = 0; i < 8; i++) { let a = f32(i) * 0.7853982 + tw; let way = vec2f(cos(a), sin(a)); let h1 = (textureSampleLevel(dug, even, dugAt(v.p.xz + way * 0.22), 0.0).r - e0.r) / 0.22; let h2 = (textureSampleLevel(dug, even, dugAt(v.p.xz + way * 0.62), 0.0).r - e0.r) / 0.62; let h = max(max(h1, h2), 0.0); hid += h * inverseSqrt(1.0 + h * h); } open = 1.0 - 0.52 * hid / 8.0;   // (how much of the sky the walls of the hole leave)
  }
  let steep = smoothstep(0.17, 0.40, 1.0 - b.y);
  H *= 1.0 - mine * smoothstep(0.05, 0.22, 1.0 - b.y);
  var uv = uv0; var lit = 1.0;
  if (foot < 0.012 && H > 0.004) {
    let dir = -eye.xz / max(eye.y, 0.18) * H; var wasH = 0.0; var d = 0.0; var h = 1.0 - textureSampleGrad(soilHgt, samp, uv, gx, gy).r; var hw = h; let st = 1.0 / 12.0;
    for (var i = 0; i < 12 && d < h; i++) { wasH = d; hw = h; d += st; h = 1.0 - textureSampleGrad(soilHgt, samp, uv0 + dir * d, gx, gy).r; }
    let k = (hw - wasH) / max((hw - wasH) + (d - h), 1e-4); d = mix(wasH, d, clamp(k, 0.0, 1.0)); uv = uv0 + dir * d;
    let to = C.sun.xz / C.sun.y * H; var block = 0.0; let j = ign(v.pos.xy, C.fwd.w);
    for (var i = 0; i < 6; i++) { let t = (f32(i) + 0.3 + j) / 6.0; let hh = 1.0 - textureSampleGrad(soilHgt, samp, uv + to * (d * t), gx, gy).r; block = max(block, (d * (1.0 - t) - hh) * 9.0 * (1.0 - 0.5 * t)); }
    lit = 1.0 - clamp(block, 0.0, 0.92);
  }
  var c = textureSampleGrad(soilCol, samp, uv, gx, gy).rgb; var t = textureSampleGrad(soilNor, samp, uv, gx, gy).rgb;
  let big = vnoise(v.p.xz * 0.7) * 0.6 + vnoise(v.p.xz * 2.3 + 40.0) * 0.4;
  if (mine <= 0.0) { let e = t.xy * 2.0 - 1.0; let m = vec3f(e.x, sqrt(max(1.0 - dot(e, e), 0.04)), e.y); let n = normalize(vec3f(m.x + b.x * m.y, m.y * b.y, m.z + b.z * m.y)); c *= mix(vec3f(0.50, 0.50, 0.50), vec3f(1.02, 1.00, 0.97), big); return G(vec4f(c, t.z), pack(n, lit, 0.0), vel(v.a, v.b)); }
  // dug or strewn soil: the same crumbs, in the colour of the layer they come from, seen from the side on a wall, with lumps where it is loose
  c *= mix(vec3f(0.50, 0.50, 0.50), vec3f(1.02, 1.00, 0.97), mix(big, 0.72, mine));
  let up = abs(b.x) > abs(b.z); let w0 = select(v.p.xy, v.p.zy, up) * 0.5 + 0.31; let wx = select(px.xy, px.zy, up) * 0.5; let wy = select(py.xy, py.zy, up) * 0.5; let wc = textureSampleGrad(soilCol, samp, w0, wx, wy).rgb; let wt = textureSampleGrad(soilNor, samp, w0, wx, wy).rgb;
  let lc = textureSampleGrad(soilCol, samp, uv * 0.47 + 0.13, gx * 0.47, gy * 0.47).rgb; let lt = textureSampleGrad(soilNor, samp, uv * 0.47 + 0.13, gx * 0.47, gy * 0.47).rgb;
  let loose = e0.b * (1.0 - steep); var tex = mix(c, lc, loose * 0.55); tex = mix(tex, wc, steep); t = mix(mix(t, lt, loose * 0.6), wt, steep); lit = mix(lit, 1.0, max(steep, loose * 0.5));
  let mean = textureSampleLevel(soilCol, samp, vec2f(0.5), 9.0).rgb; let grain = clamp(dot(tex, vec3f(0.33)) / max(dot(mean, vec3f(0.33)), 1e-3), 0.25, 2.3);
  let q = v.p * 15.0; let n1 = vnoise(q.xz + q.y * 0.7); let n2 = vnoise(q.zx * 2.3 + q.y * 1.9 + 9.0); var layer = clamp(e0.a + (n1 - 0.5) * 0.35 * smoothstep(0.02, 0.3, e0.a) * smoothstep(1.0, 0.7, e0.a), 0.0, 1.0);
  c = mix(tex, earthy(layer) * mix(1.0, grain, 0.72) * (0.80 + 0.40 * n2), mine); c *= mix(1.0, 0.60, clamp(e0.g * mine, 0.0, 1.0));
  let e = t.xy * 2.0 - 1.0; let m = vec3f(e.x, sqrt(max(1.0 - dot(e, e), 0.04)), e.y); let lump = vec2f(vnoise(q.xz + vec2f(0.35, 0.0)) - vnoise(q.xz - vec2f(0.35, 0.0)), vnoise(q.xz + vec2f(0.0, 0.35)) - vnoise(q.xz - vec2f(0.0, 0.35))) * 1.1 * e0.b;
  let flat_ = vec3f(m.x + b.x * m.y - lump.x, m.y * b.y, m.z + b.z * m.y - lump.y); let side = b * m.y + select(vec3f(e.x, e.y, 0.0), vec3f(0.0, e.y, e.x), up) * 1.1; let n = normalize(mix(flat_, side, steep));
  return G(vec4f(c, t.z * open), pack(n, lit, 0.0), vel(v.a, v.b));
}

/* crumbs, twigs, stones, moss */
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) c: vec3f, @location(4) s: vec3f, @location(5) q: vec4f, @location(6) m: u32 }
struct VO { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) a: vec3f, @location(4) b: vec3f, @location(5) @interpolate(flat) m: u32, @location(6) l: vec3f }
fn lies(i: VI) -> vec3f { return select(i.c, sunk(i.c), (i.m & 255u) == 0u); }      // (the crumbs that lie around go down and up with the soil)
@vertex fn thingV(i: VI) -> VO { let q = normalize(i.q); let w = lies(i) + qrot(q, i.p * i.s); var r: VO; r.pos = C.vp * vec4f(w, 1.0); r.p = w; r.n = qrot(q, i.n.xyz / i.s); if ((i.m & 255u) == 3u) { r.n = qrot(q, normalize(i.n.xyz) * 0.55 + normalize(vec3f(i.p.x, 0.16, i.p.z)) * 0.75); } r.uv = i.uv; r.a = (C.vp0 * vec4f(w, 1.0)).xyw; r.b = (C.pvp * vec4f(w, 1.0)).xyw; r.m = i.m; r.l = i.p; return r; }
@vertex fn thingS(i: VI) -> @builtin(position) vec4f { return C.lvp * vec4f(i.c + qrot(normalize(i.q), i.p * i.s), 1.0); }
@fragment fn thingF(v: VO, @builtin(front_facing) front: bool) -> G {
  let kind = v.m & 255u; let odd = (v.m >> 8u) & 255u; let r = f32(odd) / 255.0; var n = normalize(v.n); let eye = normalize(C.eye.xyz - v.p); if (kind < 3u && dot(n, eye) < 0.0) { n = -n; }
  let sc = textureSample(stoneCol, samp, v.uv).rgb; let sn = textureSample(stoneNor, samp, v.uv).rgb * 2.0 - 1.0; let bn = bump(n, v.p, v.uv, normalize(vec3f(sn.xy * 1.2, sn.z)));
  if (kind == 0u) {
    let p = (odd >> 4u) & 15u; var c = lin(vec3f(43.0, 32.0, 24.0)); if (p > 6u) { c = lin(vec3f(57.0, 42.0, 30.0)); } if (p > 11u) { c = lin(vec3f(76.0, 57.0, 41.0)); } if (p > 14u) { c = lin(vec3f(104.0, 84.0, 64.0)); }
    let e = textureSampleLevel(dug, even, dugAt(v.p.xz), 0.0); let mine = max(e.b, smoothstep(0.012, 0.05, abs(e.r))); c = mix(c * 0.95, earthy(e.a) * (0.62 + 0.62 * r) * mix(1.0, 0.60, e.g), mine);
    return G(vec4f(c, 0.9 * deepIn(v.p)), pack(n, 0.95, 3.0), vel(v.a, v.b));
  }
  if (kind == 1u) {
    var c = lin(mix(vec3f(70.0, 54.0, 42.0), vec3f(122.0, 105.0, 86.0), r)); let k = vnoise(vec2f(v.l.x * 90.0, atan2(v.l.y, v.l.z) * 5.0) + r * 50.0); c *= 0.72 + 0.56 * k;
    return G(vec4f(c, 1.0), pack(n, 0.9, 3.0), vel(v.a, v.b));
  }
  if (kind == 2u) { return G(vec4f(sc * 1.25, 1.0), pack(bn, 0.9, 3.0), vel(v.a, v.b)); }
  // moss: dark at the foot of a shoot, yellow green at its tip
  let h = rnd(u32(v.uv.x * 255.0) + odd * 7u); let t = clamp(v.uv.y, 0.0, 1.0); let lo = lin(vec3f(26.0, 28.0, 12.0)); let mi = lin(vec3f(82.0, 86.0, 34.0)); let hi = lin(vec3f(150.0, 146.0, 66.0));
  var c = select(mix(mi, hi, (t - 0.55) / 0.45), mix(lo, mi, pow(t / 0.55, 1.3)), t < 0.55) * (0.38 + 0.14 * h) * vec3f(0.90, 0.92, 0.66);
  c *= select(vec3f(1.12, 1.02, 0.86), vec3f(0.84, 0.92, 0.80), r < 0.5); if (fract(h * 17.0) < 0.10) { c = mix(c, vec3f(dot(c, vec3f(0.34))) * vec3f(1.5, 1.0, 0.5), 0.6); }
  if (dot(n, eye) < 0.0) { n = normalize(n - eye * dot(n, eye) * 1.3); }
  return G(vec4f(c, 0.50 + 0.50 * smoothstep(0.10, 0.62, t)), pack(n, 0.85, 2.0), vel(v.a, v.b));
}
/* clods in the air and on the ground, pebbles and roots that came out of it. They know where they were a frame ago */
struct CI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) c: vec3f, @location(4) s: vec3f, @location(5) q: vec4f, @location(6) m: u32, @location(7) c0: vec3f }
@vertex fn clodV(i: CI) -> VO { let q = normalize(i.q); let o = qrot(q, i.p * i.s); let w = i.c + o; var r: VO; r.pos = C.vp * vec4f(w, 1.0); r.p = w; r.n = qrot(q, i.n.xyz / i.s); r.uv = i.uv; r.a = (C.vp0 * vec4f(w, 1.0)).xyw; r.b = (C.pvp * vec4f(i.c0 + o, 1.0)).xyw; r.m = i.m; r.l = i.p; return r; }
@vertex fn clodS(i: CI) -> @builtin(position) vec4f { return C.lvp * vec4f(i.c + qrot(normalize(i.q), i.p * i.s), 1.0); }
@fragment fn clodF(v: VO) -> G {
  let kind = v.m & 255u; let r = f32((v.m >> 8u) & 255u) / 255.0; var n = normalize(v.n); let eye = normalize(C.eye.xyz - v.p); if (dot(n, eye) < 0.0) { n = -n; } let wide_ = length(dpdx(v.l)) + length(dpdy(v.l));
  let sc = textureSample(stoneCol, samp, v.uv + r).rgb; let sn = textureSample(stoneNor, samp, v.uv + r).rgb * 2.0 - 1.0;
  let bn = bump(n, v.p, v.uv, normalize(vec3f(sn.xy * 0.8, sn.z)));
  if (kind == 2u) { let c = sc * mix(vec3f(0.85, 0.78, 0.70), vec3f(1.45, 1.40, 1.32), r) * mix(vec3f(1.0), vec3f(0.72, 0.60, 0.48), 0.55 * vnoise(v.l.xy * 3.0 + r * 40.0)); return G(vec4f(c, deepIn(v.p)), pack(bn, 0.9, 3.0), vel(v.a, v.b)); }
  if (kind == 1u) { var c = lin(mix(vec3f(96.0, 62.0, 40.0), vec3f(168.0, 128.0, 90.0), r)); c *= 0.70 + 0.55 * vnoise(vec2f(v.l.x * 60.0, r * 90.0)); return G(vec4f(c, deepIn(v.p)), pack(n, 0.9, 3.0), vel(v.a, v.b)); }
  // the clod is cut from the same soil: its crumbs, seen from the nearest side
  let layer = f32((v.m >> 16u) & 255u) / 255.0; let wet = f32(v.m >> 24u) / 255.0; let w = abs(normalize(v.l)); let side = select(select(v.l.xy, v.l.xz, w.y > w.z), v.l.zy, w.x > max(w.y, w.z)) * 0.055 + vec2f(r * 7.3, r * 3.1); let lod = log2(max(wide_, 1e-6) * 0.055 * f32(textureDimensions(soilCol).x));
  let g = dot(textureSampleLevel(soilCol, samp, side, lod).rgb, vec3f(0.33)) / max(dot(textureSampleLevel(soilCol, samp, side, 9.0).rgb, vec3f(0.33)), 1e-3); let gn = textureSampleLevel(soilNor, samp, side, lod).xyz; let e = gn.xy * 2.0 - 1.0;
  let q = v.l * 4.5 + r * 60.0; let a = vnoise(q.xy + q.z); let b = vnoise(q.yz * 2.1 + q.x); n = normalize(n + (vec3f(a, b, vnoise(q.zx * 1.7 + 5.0)) - 0.5) * 0.7 + C.right.xyz / C.right.w * e.x * 0.55 + C.up.xyz / C.up.w * e.y * 0.55);
  return G(vec4f(earthy(layer) * clamp(mix(1.0, g, 0.75), 0.25, 2.0) * (0.66 + 0.30 * a + 0.30 * b) * (0.80 + 0.4 * r) * mix(1.0, 0.60, wet), 0.9 * deepIn(v.p) * mix(1.0, gn.z, 0.8)), pack(n, 0.95, 3.0), vel(v.a, v.b));
}
`;

/* ---------- strawberries: flat parts folded along the midrib and bent along their length, fruit, and stalks drawn along a curve ---------- */
export const PLANT = SURFACE + /* wgsl */`
@group(1) @binding(6) var greenCol: texture_2d<f32>;
@group(1) @binding(7) var greenNor: texture_2d<f32>;
@group(1) @binding(8) var skinNor: texture_2d<f32>;
struct PI_ { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) c: vec4f, @location(4) q: vec4f, @location(5) a: vec4f, @location(6) b: vec4f, @location(7) c0: vec4f, @location(8) q0: vec4f, @location(9) d: vec4f }
struct PO { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) a: vec3f, @location(4) b: vec3f, @location(5) @interpolate(flat) k: vec4f, @location(6) @interpolate(flat) e: vec4f, @location(7) l: vec4f }
fn bent(p0: vec3f, bend: f32, fold: f32, wide: f32) -> vec3f { let k = select(bend, 0.01, abs(bend) < 0.01); let x = p0.x * wide; let h = p0.y + abs(x) * sin(fold); let t = k * p0.z; return vec3f(x * cos(fold), (cos(t) - 1.0) / k + h * cos(t), sin(t) / k + h * sin(t)); }
fn bentN(n: vec3f, x: f32, z: f32, bend: f32, fold: f32) -> vec3f { let s = sign(x) * sin(fold); let c = cos(fold); let m = vec3f(n.x * c - n.y * s, n.x * s + n.y * c, n.z); let t = bend * z; return vec3f(m.x, m.y * cos(t) - m.z * sin(t), m.y * sin(t) + m.z * cos(t)); }
@vertex fn plantV(i: PI_) -> PO {
  let flat_ = i.a.x < 2.5 || i.a.x > 5.5; var l = i.p * vec3f(i.b.y, i.b.y, 1.0); var n = i.n.xyz; var l0 = l; if (flat_) { l = bent(i.p, i.a.w, i.b.x, i.b.y); n = bentN(n, i.p.x, i.p.z, i.a.w, i.b.x); l0 = bent(i.p, i.d.x, i.d.y, i.b.y); }
  let w = i.c.xyz + qrot(i.q, l * i.c.w); let was = i.c0.xyz + qrot(i.q0, l0 * i.c0.w); var r: PO; r.pos = C.vp * vec4f(w, 1.0); r.p = w; r.n = qrot(i.q, n); r.uv = i.uv; r.a = (C.vp0 * vec4f(w, 1.0)).xyw; r.b = (C.pvp * vec4f(was, 1.0)).xyw; r.k = i.a; r.e = i.b; r.l = vec4f(i.p, i.n.w); return r;
}
@vertex fn plantS(i: PI_) -> @builtin(position) vec4f { let flat_ = i.a.x < 2.5 || i.a.x > 5.5; var l = i.p * vec3f(i.b.y, i.b.y, 1.0); if (flat_) { l = bent(i.p, i.a.w, i.b.x, i.b.y); } return C.lvp * vec4f(i.c.xyz + qrot(i.q, l * i.c.w), 1.0); }
fn curve(a: vec3f, b: vec3f, c: vec3f, t: f32) -> vec3f { let u = 1.0 - t; return a * (u * u) + b * (2.0 * u * t) + c * (t * t); }
struct SI_ { @location(0) p: vec3f, @location(3) a: vec4f, @location(4) b: vec4f, @location(5) c: vec4f, @location(6) a0: vec4f, @location(7) b0: vec4f, @location(8) c0: vec4f }
fn round_(i: SI_, a: vec3f, b: vec3f, c: vec3f) -> array<vec3f, 2> { let t = i.p.z; let T = normalize((b - a) * (1.0 - t) + (c - b) * t + vec3f(1e-5, 2e-5, 0.0)); let u = normalize(cross(T, vec3f(0.36, 0.11, 0.93))); let n = u * i.p.x + cross(T, u) * i.p.y; return array<vec3f, 2>(curve(a, b, c, t) + n * mix(i.a.w, i.b.w, t), n); }
@vertex fn stalkV(i: SI_) -> PO { let w = round_(i, i.a.xyz, i.b.xyz, i.c.xyz); let o = round_(i, i.a0.xyz, i.b0.xyz, i.c0.xyz); var r: PO; r.pos = C.vp * vec4f(w[0], 1.0); r.p = w[0]; r.n = w[1]; r.uv = vec2f(0.0, i.p.z); r.a = (C.vp0 * vec4f(w[0], 1.0)).xyw; r.b = (C.pvp * vec4f(o[0], 1.0)).xyw; r.k = vec4f(9.0, i.c.w, i.a0.w, 0.0); r.e = vec4f(0.0, 0.0, mix(i.b0.w, i.c0.w, smoothstep(0.0, 0.5, i.p.z)), 0.0); r.l = vec4f(i.p, 0.0); return r; }
@vertex fn stalkS(i: SI_) -> @builtin(position) vec4f { return C.lvp * vec4f(round_(i, i.a.xyz, i.b.xyz, i.c.xyz)[0], 1.0); }
fn tilt(n0: vec3f, px: vec3f, py: vec3f, ux: vec2f, uy: vec2f, t: vec3f) -> vec3f { let a = cross(py, n0); let b = cross(n0, px); let T = a * ux.x + b * uy.x; let B = a * ux.y + b * uy.y; let k = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); return normalize(T * k * t.x + B * k * t.y + n0 * t.z); }
fn ripe(x: f32) -> vec3f {   // green, pale, blushing, red, deep red
  let a = vec3f(0.150, 0.235, 0.050); let b = vec3f(0.560, 0.560, 0.260); let c = vec3f(0.720, 0.200, 0.085); let d = vec3f(0.560, 0.022, 0.012); let e = vec3f(0.370, 0.006, 0.007);
  return mix(mix(mix(mix(a, b, smoothstep(0.0, 0.34, x)), c, smoothstep(0.34, 0.54, x)), d, smoothstep(0.52, 0.76, x)), e, smoothstep(0.80, 1.06, x));
}
@fragment fn plantF(v: PO) -> G {
  let kind = i32(v.k.x + 0.5); let old = v.k.y; let r = v.k.z; var n = normalize(v.n); let eye = normalize(C.eye.xyz - v.p); let back = dot(n, eye) < 0.0; let uvx = dpdx(v.uv); let uvy = dpdy(v.uv); let px = dpdx(v.p); let py = dpdy(v.p);
  let gc = textureSampleGrad(greenCol, samp, v.uv, uvx, uvy).rgb; let gn = textureSampleGrad(greenNor, samp, v.uv, uvx, uvy).rgb; let sk = textureSampleGrad(skinNor, samp, v.uv, uvx, uvy).rgb; var c = vec3f(0.1); var ao = v.e.z; var rough = 0.62; var type_ = 2.0;
  if (kind == 0) {          // leaflet: bright and folded when young, grey silk below
    let t = vec2f(gn.x * 2.0 - 1.0, gn.y * 2.0 - 1.0) * select(1.0, -0.8, back); if (back) { n = -n; } n = tilt(n, px, py, uvx, uvy, vec3f(t * 0.95, sqrt(max(1.0 - dot(t, t), 0.05)))); c = mix(vec3f(dot(gc, vec3f(0.3, 0.6, 0.1))), gc, 0.80) * vec3f(0.88, 0.74, 0.62);
    c = mix(c * vec3f(1.75, 1.50, 1.05) + vec3f(0.012, 0.016, 0.0), c * (0.86 + 0.28 * r), old); if (back) { let g = dot(c, vec3f(0.3, 0.6, 0.1)); c = mix(c, vec3f(g * 1.02, g * 1.18, g * 0.86), 0.62) * 1.35; rough = 0.74; } else { ao *= gn.z; rough = 0.50 + 0.10 * (1.0 - old); }
  } else if (kind == 1) {   // petal: white, thin, with faint veins; brown at the edge once it lies on the ground
    if (back) { n = -n; } let w = abs(fract(v.uv.x * 7.0 + 0.5) - 0.5) * 2.0; c = vec3f(0.66, 0.655, 0.61) * (0.90 + 0.10 * smoothstep(0.0, 0.35, w)); c = mix(vec3f(0.56, 0.62, 0.30), c, smoothstep(0.02, 0.22, v.uv.y)); c = mix(c, vec3f(0.34, 0.20, 0.09), old * smoothstep(0.1, 1.0, v.l.w + old * 0.5) * 0.8); rough = 0.72;
  } else if (kind == 2) {   // sepal
    if (back) { n = -n; } let w = abs(fract(v.uv.x * 3.0) - 0.5) * 2.0; c = mix(vec3f(0.115, 0.205, 0.045), vec3f(0.190, 0.300, 0.080), w * 0.6 + 0.3 * r) * 0.92; c = mix(c, vec3f(0.26, 0.10, 0.05), smoothstep(0.80, 1.0, v.uv.y) * 0.5); c = mix(vec3f(0.16, 0.095, 0.045), c, old); if (back) { c *= 1.15; } rough = 0.70;
  } else if (kind == 3) {   // fruit: the sunny side is first to turn, the seeds stand on the skin
    let x = old + (dot(n, C.sun.xyz) * 0.11 + 0.05 * (vnoise(v.uv * vec2f(9.0, 7.0) + r * 40.0) - 0.5) - 0.13 * smoothstep(0.30, 0.0, v.l.z)) * smoothstep(0.06, 0.4, old) * (1.0 - 0.6 * smoothstep(0.85, 1.0, old)); type_ = 3.0; if (back) { n = -n; }
    if (v.l.w > 0.4) { c = mix(vec3f(0.300, 0.360, 0.090), mix(vec3f(0.560, 0.370, 0.095), vec3f(0.420, 0.170, 0.035), r * 0.6 + v.l.w * 0.3), smoothstep(0.25, 0.75, x)) * (0.72 + 0.35 * v.l.w); rough = 0.44; }
    else { let t = sk.xy * 2.0 - 1.0; n = tilt(n, px, py, uvx, uvy, vec3f(t * 1.1, sqrt(max(1.0 - dot(t, t), 0.05)))); c = ripe(x) * mix(0.72, 1.0, sk.z); ao *= 0.55 + 0.45 * sk.z; rough = mix(0.46, 0.29, smoothstep(0.3, 0.9, x)) + 0.05 * r; }
  } else if (kind == 4) { c = mix(vec3f(0.66, 0.66, 0.34), vec3f(0.74, 0.42, 0.035), step(0.5, v.l.w)); c = mix(c, vec3f(0.22, 0.13, 0.05), old); rough = 0.72;
  } else if (kind == 5) { c = vec3f(0.30, 0.165, 0.060) * (0.8 + 0.4 * r); type_ = 3.0; rough = 0.58;
  } else if (kind == 6) { if (back) { n = -n; } c = vec3f(0.17, 0.30, 0.055); rough = 0.58;
  } else { c = mix(vec3f(0.150, 0.235, 0.055), vec3f(0.255, 0.085, 0.045), old * (0.55 + 0.45 * sin(v.p.y * 7.0 + r * 9.0) * 0.4)) * 0.95; rough = 0.72; }
  if (kind != 3 && kind != 5 && kind != 1) { c += vec3f(0.050, 0.056, 0.036) * pow(1.0 - clamp(dot(normalize(v.n) * select(1.0, -1.0, back), eye), 0.0, 1.0), 3.0); }   // (short silky hair catches the light at the edge)
  if (dot(n, eye) < 0.02) { n = normalize(n + eye * (0.03 - dot(n, eye))); } return G(vec4f(c, clamp(ao, 0.0, 1.0)), pack(n, rough, type_), vel(v.a, v.b));
}
`;

/* ---------- grass: one strip for each blade, an arc that leans out of its tuft, then the wind and the hand ---------- */
export const GRASS = SURFACE + /* wgsl */`
@group(1) @binding(6) var<uniform> tuft: array<vec4f, 96>;      // how far the hand has laid each tuft down: now, and a frame ago
const ROWS = 7.0;
struct BI { @location(0) a: vec4f, @location(1) b: vec4f }      // root and length; direction, lean, random and tint, tuft
struct BO { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) a: vec3f, @location(4) b: vec3f, @location(5) @interpolate(flat) r: vec2f }
struct Bl { p: vec3f, t: vec3f }
fn blade(i: BI, k: f32, laid: vec2f, t: f32, w: f32) -> Bl {
  let r = fract(floor(i.b.z) * 0.61803); let h = i.a.w; let lean = i.b.y; let c = 0.55 + 1.15 * r; let th = lean + c * k; let d = vec3f(cos(i.b.x), 0.0, sin(i.b.x));
  var p = d * (h * (cos(lean) - cos(th)) / c) + vec3f(0.0, h * (sin(th) - sin(lean)) / c, 0.0); var T = d * sin(th) + vec3f(0.0, cos(th), 0.0);
  let g = gust(i.a.xz, t) * w; let fl = sin(t * (5.5 + 5.0 * r) + r * 90.0) * (0.04 + 0.10 * g) * min(w * 3.0, 1.0); let push = vec2f(0.83, -0.56) * (0.42 * g) + vec2f(-d.z, d.x) * fl + laid * (0.85 + 0.3 * r);
  let o = push * k * k * h; let m = length(push) * k; p += vec3f(o.x, 0.0, o.y); p.y *= 1.0 / sqrt(1.0 + m * m * 0.9); T = normalize(T + vec3f(push.x, 0.0, push.y) * (2.0 * k)); return Bl(i.a.xyz + p, T);
}
fn strip(v: u32) -> vec2f { return vec2f(f32(v & 1u) * 2.0 - 1.0, f32(v >> 1u) / (ROWS - 1.0)); }
fn wide(i: BI, k: f32) -> f32 { let r = fract(floor(i.b.z) * 0.7549); return (0.0085 + 0.0075 * r) * (0.7 + 0.5 * i.a.w) * (1.0 - pow(k, 2.4)) * (0.65 + 0.35 * smoothstep(0.0, 0.25, k)); }
@vertex fn grassV(@builtin(vertex_index) v: u32, i: BI) -> BO {
  let s = strip(v); let u = tuft[u32(i.b.w)]; let now = blade(i, s.y, u.xy, C.wind.x, C.wind.y); let was = blade(i, s.y, u.zw, C.wind.z, C.wind.w); let tw = (fract(floor(i.b.z) * 0.37) - 0.5) * 1.6 * s.y; let side0 = vec3f(-sin(i.b.x + tw), 0.0, cos(i.b.x + tw)); let side = normalize(side0 - now.t * dot(side0, now.t));
  var w = wide(i, s.y); let px = dot(now.p - C.eye.xyz, normalize(C.fwd.xyz)) * 2.0 * C.up.w / C.res.y; w = max(w, px * 0.55 * (1.0 - s.y * 0.7));   // (never thinner than a pixel, so that it does not flicker)
  let p = now.p + side * (w * s.x); let q = was.p + side * (w * s.x); var o: BO; o.pos = C.vp * vec4f(p, 1.0); o.p = p; o.n = normalize(cross(side, now.t)) + side * (s.x * 0.55); o.uv = s; o.a = (C.vp0 * vec4f(p, 1.0)).xyw; o.b = (C.pvp * vec4f(q, 1.0)).xyw; o.r = vec2f(fract(floor(i.b.z) * 0.1373), fract(i.b.z)); return o;
}
@vertex fn grassS(@builtin(vertex_index) v: u32, i: BI) -> @builtin(position) vec4f { let s = strip(v); let b = blade(i, s.y, tuft[u32(i.b.w)].xy, C.wind.x, C.wind.y); let side = vec3f(-sin(i.b.x), 0.0, cos(i.b.x)); return C.lvp * vec4f(b.p + side * (wide(i, s.y) * s.x * 1.2), 1.0); }
@fragment fn grassF(v: BO) -> G {
  var n = normalize(v.n); let eye = normalize(C.eye.xyz - v.p); if (dot(n, eye) < 0.0) { n = -n; } n = normalize(n + vec3f(0.0, 0.45, 0.0)); if (dot(n, eye) < 0.02) { n = normalize(n + eye * (0.03 - dot(n, eye))); }
  let k = v.uv.y; var c = mix(vec3f(0.060, 0.105, 0.022), vec3f(0.165, 0.235, 0.055), smoothstep(0.0, 0.85, k)); c *= mix(vec3f(0.86, 0.92, 0.95), vec3f(1.22, 1.08, 0.90), v.r.y) * (0.80 + 0.40 * v.r.x); c = mix(c, vec3f(0.330, 0.245, 0.105), smoothstep(0.80, 1.0, k) * 0.55);
  if (v.r.x > 0.90) { c = mix(vec3f(0.210, 0.155, 0.075), vec3f(0.420, 0.330, 0.170), k); } c *= 0.90 + 0.14 * smoothstep(0.1, 0.5, abs(v.uv.x));   // (a few dry ones, and the groove along the middle)
  return G(vec4f(c, mix(0.30, 1.0, smoothstep(0.0, 0.45, k))), pack(n, 0.56, 2.0), vel(v.a, v.b));
}
`;

const SCREEN = COMMON + /* wgsl */`
@group(0) @binding(0) var<uniform> C: Cam;
fn zof(d: f32) -> f32 { return C.eye.w / max(d, 1e-7); }
fn ray(px: vec2f) -> vec3f { let n = px * C.res.zw * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0) - C.jit.xy; return C.fwd.xyz + C.right.xyz * n.x + C.up.xyz * n.y; }
`;

/* ---------- light between the leaves: what every point sees around it on the screen, as sky left open and as colour it gets from its neighbours.
   Per direction the half circle over the surface is 32 slots; a neighbour closes the slots it covers and lights the point through the ones it closed first.
   A leaf is thin, so it closes only its own thickness and light still comes from under it. ---------- */
export const BOUNCE = SCREEN + /* wgsl */`
@group(0) @binding(1) var depth: texture_depth_2d;
@group(0) @binding(2) var nr: texture_2d<f32>;
@group(0) @binding(3) var last: texture_2d<f32>;
@group(0) @binding(4) var velo: texture_2d<f32>;
@group(0) @binding(5) var samp: sampler;
@group(0) @binding(6) var outp: texture_storage_2d<rgba16float, write>;
fn view(px: vec2f, z: f32) -> vec3f { return ray(px) * z; }   // (world axes, the eye in the middle)
@compute @workgroup_size(8, 8) fn bounce(@builtin(global_invocation_id) g: vec3u) {
  let size = vec2i(C.res.xy); let f = u32(C.fwd.w); let pi = min(vec2i(g.xy) * 2 + vec2i(i32(f & 1u), i32((f >> 1u) & 1u)), size - 1); let px = vec2f(pi) + 0.5;
  let d = textureLoad(depth, pi, 0); if (d <= 0.0) { textureStore(outp, g.xy, vec4f(0.0, 0.0, 0.0, 1.0)); return; }
  let z = zof(d); let N = octD(textureLoad(nr, pi, 0).xy); let P = view(px, z) + N * 0.004; let V = -normalize(P);
  let R = clamp(C.lod.w * C.res.y * 0.5 / (C.up.w * z), 6.0, C.res.y * 0.22); let steps = i32(C.lod.z); let SL = 2;
  let n1 = ign(vec2f(g.xy), f32(f % 64u)); let n2 = ign(vec2f(g.yx) + 17.0, f32((f * 7u) % 64u)); var open = 0.0; var wsum = 0.0; var col = vec3f(0.0);
  let rx = C.right.xyz / C.right.w; let uy = C.up.xyz / C.up.w;
  for (var s = 0; s < SL; s++) {
    let phi = PI * (f32(s) + n1) / f32(SL); let dir = vec2f(cos(phi), sin(phi)); let D = rx * dir.x + uy * dir.y; let O = D - V * dot(D, V); let ax = normalize(cross(D, V));
    let pn = N - ax * dot(N, ax); let len = max(length(pn), 1e-4); let n = sign(dot(O, pn)) * acos(clamp(dot(pn, V) / len, -1.0, 1.0)); var bits = 0u;
    for (var sd = -1.0; sd < 2.0; sd += 2.0) { for (var k = 0; k < steps; k++) {
      let t = (f32(k) + n2) / f32(steps); let q = px + vec2f(dir.x, -dir.y) * sd * (t * t * R + 1.5 + f32(k)); let qi = vec2i(floor(q)); if (any(qi < vec2i(0)) || any(qi >= size)) { break; }
      let ds = textureLoad(depth, qi, 0); if (ds <= 0.0) { continue; }
      let e = view(q, zof(ds)) - P; let l = length(e); let u = e / l; let a0 = acos(clamp(dot(u, V), -1.0, 1.0)); let a1 = acos(clamp(dot(normalize(e - V * (0.05 + 0.10 * l)), V), -1.0, 1.0));
      let h = clamp((vec2f(a0, a1) * sd - n + PI * 0.5) / PI, vec2f(0.0), vec2f(1.0)); let lo = min(h.x, h.y); let hi = max(h.x, h.y);
      let b0 = u32(lo * 32.0); let cnt = u32(ceil((hi - lo) * 32.0)); if (cnt == 0u || b0 > 31u) { continue; } var m = select((1u << min(cnt, 31u)) - 1u, 0xffffffffu, cnt > 31u) << b0; m = m & ~bits; if (m == 0u) { continue; }
      bits |= m; let w = f32(countOneBits(m)) / 32.0; let sn = octD(textureLoad(nr, qi, 0).xy); let uvp = q * C.res.zw - textureLoad(velo, qi, 0).xy;
      let L = min(textureSampleLevel(last, samp, uvp, 0.0).rgb, vec3f(3.0)); col += L * (w * len * max(dot(N, u), 0.0) * (0.35 + 0.65 * max(dot(sn, -u), 0.0)));
    } }
    open += len * (1.0 - f32(countOneBits(bits)) / 32.0); wsum += len;
  }
  textureStore(outp, g.xy, vec4f(col / wsum * 2.0 * C.misc.y, open / wsum));
}`;

/* ---------- light ---------- */
export const LIGHT = SCREEN + /* wgsl */`
@group(0) @binding(1) var depth: texture_depth_2d;
@group(0) @binding(2) var col: texture_2d<f32>;
@group(0) @binding(3) var nr: texture_2d<f32>;
@group(0) @binding(4) var gi: texture_2d<f32>;
@group(0) @binding(5) var smap: texture_depth_2d;
@group(0) @binding(6) var scmp: sampler_comparison;
@group(0) @binding(7) var outp: texture_storage_2d<rgba16float, write>;
fn shadow(p: vec3f, n: vec3f, j: f32) -> f32 {
  let c = (C.lvp * vec4f(p + n * (0.006 + C.lbox.w * 1.2), 1.0)).xyz; if (any(abs(c.xy) > vec2f(0.995)) || c.z > 1.0) { return 0.62; }
  let uv = c.xy * vec2f(0.5, -0.5) + 0.5; let sz = vec2f(textureDimensions(smap)); let toUv = 1.0 / C.lbox.xy; let bias = 0.006 / C.lbox.z; let ref_ = c.z - bias;
  // how far above is the thing that casts it: the further, the softer
  var sum = 0.0; var cnt = 0.0; let rs = 0.055;
  for (var i = 0; i < 6; i++) { let a = (f32(i) + j) * 2.3999632; let r = sqrt((f32(i) + 0.5) / 6.0) * rs; let s = textureLoad(smap, vec2i((uv + vec2f(cos(a), sin(a)) * r * toUv) * sz), 0); if (s < ref_) { sum += s; cnt += 1.0; } }
  if (cnt == 0.0) { return 1.0; }
  let w = clamp((ref_ - sum / cnt) * C.lbox.z * C.sun.w, C.lbox.w * 0.9, 0.11); var l = 0.0;
  for (var i = 0; i < 9; i++) { let a = (f32(i) + j * 1.7) * 2.3999632; let r = sqrt((f32(i) + 0.5) / 9.0) * w; l += textureSampleCompareLevel(smap, scmp, uv + vec2f(cos(a), sin(a)) * r * toUv, ref_); }
  return l / 9.0;
}
fn contact(p: vec3f, j: f32) -> f32 {   // (the small dark line right where two things touch, too fine for the shadow map)
  let L = C.sun.xyz; for (var i = 0; i < 7; i++) { let q = p + L * (0.13 * (f32(i) + 0.2 + j) / 7.0); let c = C.vp * vec4f(q, 1.0); let uv = c.xy / c.w * vec2f(0.5, -0.5) + 0.5; if (any(uv < vec2f(0.0)) || any(uv >= vec2f(1.0))) { return 1.0; }
    let z = zof(textureLoad(depth, vec2i(uv * C.res.xy), 0)); let dz = c.w - z; if (dz > 0.006 && dz < 0.07) { return 0.25; } } return 1.0;
}
fn ridge(a: f32, n: f32) -> f32 { var s = 0.0; var am = 1.0; var fr = 1.0; for (var i = 0; i < 6; i++) { s += am * (vnoise(vec2f(a * fr + n * 31.7 + f32(i) * 7.3 + 200.0, n * 3.0 + 0.5)) * 2.0 - 1.0) * 0.75; am *= 0.52; fr *= 2.07; } return s; }
@compute @workgroup_size(8, 8) fn light(@builtin(global_invocation_id) g: vec3u) {
  let pi = vec2i(g.xy); if (any(vec2f(pi) >= C.res.xy)) { return; } let px = vec2f(pi) + 0.5; let d = textureLoad(depth, pi, 0); let r = ray(px); let u = normalize(r); let L = C.sun.xyz;
  let glow = pow(max(dot(u, L), 0.0), 4.0); let fog = C.haze.rgb * (vec3f(1.0) + vec3f(0.55, 0.36, 0.14) * glow); var c = vec3f(0.0);
  if (d <= 0.0) {
    // four ranges of hills, each paler than the one before
    let e = r.y / length(r.xz); let az = atan2(r.x, -r.z); c = mix(vec3f(0.62, 0.72, 0.86), fog, 0.65);
    for (var i = 0; i < 4; i++) { let f = f32(i); let mid = 0.235 - 0.052 * f; let gr = mid + (0.050 - 0.004 * f) * ridge(az * (2.1 + 1.1 * f), f); let k = smoothstep(-0.0015, 0.0015, gr - e); let t = (0.20 + 0.135 * f) * clamp(0.30 + (e - (mix(mid, gr, 0.35) - 0.13)) * 6.5, 0.12, 1.0); c = mix(c, fog * (vec3f(1.0) - t * vec3f(1.02, 0.96, 0.90)), k); }
    textureStore(outp, g.xy, vec4f(c, 1.0)); return;
  }
  let z = zof(d); let p = C.eye.xyz + r * z; let a = textureLoad(col, pi, 0); let b = textureLoad(nr, pi, 0); let N = octD(b.xy); let kind = i32(b.w * 3.0 + 0.5);
  // the light from around, kept apart where the depth or the slope changes
  var around = vec4f(0.0); var ws = 0.0; let h = (px - 0.5) * 0.5; let hb = vec2i(floor(h)); let hs = vec2i(textureDimensions(gi)); let off = vec2i(i32(C.fwd.w) & 1, (i32(C.fwd.w) >> 1) & 1);
  for (var y = -1; y <= 2; y++) { for (var x = -1; x <= 2; x++) { let q = clamp(hb + vec2i(x, y), vec2i(0), hs - 1); let qf = min(q * 2 + off, vec2i(C.res.xy) - 1); let zq = zof(textureLoad(depth, qf, 0)); let nq = octD(textureLoad(nr, qf, 0).xy);
    let w = exp(-abs(zq - z) * 9.0) * pow(max(dot(nq, N), 0.0), 3.0) + 1e-4; around += textureLoad(gi, q, 0) * w; ws += w; } } around /= ws;
  let j = ign(px, C.fwd.w % 64.0) * 6.2831853; let nl = dot(N, L); var ao = pow(around.w, 1.25); var thin = 0.0; var rough = b.z; var own = 1.0;
  if (kind == 0) { ao *= a.w; own = b.z; rough = 0.95; } else if (kind == 1) { thin = 0.24 * a.w; } else if (kind == 2) { ao *= a.w; thin = 0.30; } else { ao *= a.w; }
  let green = kind == 2 && rough < 0.8; let flesh = kind == 3 && rough < 0.6; if (green) { thin = 0.36; }   // (living leaves and petals, and the fruit: told apart by how smooth they are)
  let side = select(-N, N, nl >= 0.0); var sh = 0.0; if (nl > 0.0 || thin > 0.0) { sh = shadow(p, side, j); if (sh > 0.01 && z < 26.0) { sh *= contact(p + side * 0.004, fract(j)); } }
  let E = vec3f(1.0, 0.92, 0.82) * C.lum.x; let sky = mix(vec3f(0.34, 0.31, 0.28), vec3f(0.86, 0.95, 1.10), smoothstep(-0.7, 0.9, N.y)) + vec3f(0.55, 0.42, 0.26) * pow(max(dot(N, normalize(L * vec3f(1.0, 0.4, 1.0))), 0.0), 2.0);
  let wrap = select(max(nl, 0.0), max((nl + 0.25) / 1.25, 0.0), kind == 2 && !green);
  var light = E * (wrap * sh * own * (1.0 - thin)) + sky * (C.lum.y * ao) + around.rgb * C.lum.z;
  if (thin > 0.0) { var tc = select(vec3f(0.95, 0.62, 0.34), vec3f(0.80, 0.86, 0.38), kind == 2); if (green) { let hi = max(a.r, max(a.g, a.b)); tc = mix(vec3f(1.0), vec3f(1.20, 1.14, 0.36), clamp((1.0 - min(a.r, min(a.g, a.b)) / max(hi, 1e-4)) * 1.3, 0.0, 1.0)) * 1.25; } light += E * tc * (thin * max(-nl, 0.0) * sh * 1.25) + tc * sky * (thin * C.lum.y * ao * 0.5); }
  if (flesh) { let soft = vec3f(0.55, 0.16, 0.10); let wr = max((vec3f(nl) + soft) / (1.0 + soft), vec3f(0.0)) - vec3f(max(nl, 0.0)); light += E * wr * mix(0.25, 1.0, sh) * 0.55; }   // (light goes into the flesh and comes out red a little further on)
  c = a.rgb * light;
  if (green || flesh) { let R = reflect(u, N); let f = 0.04 + 0.96 * pow(1.0 - max(dot(N, -u), 0.0), 5.0); c += mix(vec3f(0.10, 0.08, 0.06), vec3f(0.95, 1.02, 1.12), smoothstep(-0.05, 0.75, R.y)) * (C.lum.y * f * ao * select(0.7, 2.6, flesh) * (1.0 - rough)); }
  let H = normalize(L - u); let al = rough * rough; let nh = max(dot(N, H), 0.0); let dd = nh * nh * (al * al - 1.0) + 1.0; let D = al * al / (PI * dd * dd); let fr = 0.03 + 0.97 * pow(1.0 - max(dot(L, H), 0.0), 5.0); c += E * (D * fr * 0.25 * max(nl, 0.0) * sh * own * select(1.0, 0.35, kind != 1 && !green && !flesh));
  if (C.tech.x == 1.0) { let k = dot(c, vec3f(0.3, 0.6, 0.1)); c = select(vec3f(k) * vec3f(0.52, 0.55, 0.60), c * vec3f(1.45, 1.22, 1.0), kind == 1 && a.w > 0.97); } else if (C.tech.x == 3.0) { let g = smoothstep(0.10, 0.62, gust(p.xz, C.wind.x)); c = mix(c * vec3f(0.24, 0.27, 0.33), c * 1.75, g); }
  let t = z * length(r); c = mix(c, fog, 1.0 - exp(-max(t - 15.0, 0.0) * 0.016 * C.haze.w));
  textureStore(outp, g.xy, vec4f(max(c, vec3f(0.0)), 1.0));
}`;

/* ---------- frames gathered into one: smooth edges, soft shadows, and at rest a picture that keeps getting cleaner ---------- */
export const GATHER = SCREEN + /* wgsl */`
@group(0) @binding(1) var depth: texture_depth_2d;
@group(0) @binding(2) var now: texture_2d<f32>;
@group(0) @binding(3) var last: texture_2d<f32>;
@group(0) @binding(4) var velo: texture_2d<f32>;
@group(0) @binding(5) var samp: sampler;
@group(0) @binding(6) var outp: texture_storage_2d<rgba16float, write>;
fn sq(c: vec3f) -> vec3f { let v = c / (1.0 + max(c.r, max(c.g, c.b))); return vec3f(dot(v, vec3f(0.25, 0.5, 0.25)), v.r - v.b, dot(v, vec3f(-0.25, 0.5, -0.25))); }
fn un(y: vec3f) -> vec3f { let t = y.x - y.z; let v = max(vec3f(t + y.y * 0.5, y.x + y.z, t - y.y * 0.5), vec3f(0.0)); return v / max(1.0 - max(v.r, max(v.g, v.b)), 0.004); }
fn old(uv: vec2f) -> vec4f {   // (a sharp read: five linear taps of a Catmull-Rom)
  let s = C.res.xy; let p = uv * s; let c = floor(p - 0.5) + 0.5; let f = p - c; let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f); let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f); let w12 = w1 + w2; let t0 = (c - 1.0) / s; let t3 = (c + 2.0) / s; let t12 = (c + w2 / w12) / s;
  let a = textureSampleLevel(last, samp, vec2f(t12.x, t0.y), 0.0) * (w12.x * w0.y) + textureSampleLevel(last, samp, vec2f(t0.x, t12.y), 0.0) * (w0.x * w12.y) + textureSampleLevel(last, samp, t12, 0.0) * (w12.x * w12.y) + textureSampleLevel(last, samp, vec2f(t3.x, t12.y), 0.0) * (w3.x * w12.y) + textureSampleLevel(last, samp, vec2f(t12.x, t3.y), 0.0) * (w12.x * w3.y);
  let w = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y; return max(a / w, vec4f(0.0));
}
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) g: vec3u) {
  let pi = vec2i(g.xy); let size = vec2i(C.res.xy); if (any(pi >= size)) { return; } let uv = (vec2f(pi) + 0.5) * C.res.zw; let cur = textureLoad(now, pi, 0).rgb;
  var near = -1.0; var at = pi; var m1 = vec3f(0.0); var m2 = vec3f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let q = clamp(pi + vec2i(x, y), vec2i(0), size - 1); let d = textureLoad(depth, q, 0); if (d > near) { near = d; at = q; } let c = sq(textureLoad(now, q, 0).rgb); m1 += c; m2 += c * c; } }
  m1 /= 9.0; let sd = sqrt(max(m2 / 9.0 - m1 * m1, vec3f(0.0)));
  var v = textureLoad(velo, at, 0).xy; if (near <= 0.0) { let p = C.pvp * vec4f(C.eye.xyz + ray(vec2f(pi) + 0.5) * 9000.0, 1.0); let n = C.vp0 * vec4f(C.eye.xyz + ray(vec2f(pi) + 0.5) * 9000.0, 1.0); v = (n.xy / n.w - p.xy / p.w) * vec2f(0.5, -0.5); }
  let was = uv - v; if (C.misc.y < 0.5 || (C.tech.x == 2.0 && f32(pi.x) < C.tech.y) || any(was < vec2f(0.0)) || any(was > vec2f(1.0))) { textureStore(outp, pi, vec4f(cur, 1.0)); return; }
  let moved = length(v * C.res.xy); var h = old(was); var n = h.w;
  if (moved < 0.02) { h = textureLoad(last, pi, 0); n = h.w; }
  let y = sq(h.rgb); var k = y;
  if (C.misc.x < 1.0) { let wide = mix(2.2, 1.1, clamp(moved * 0.5, 0.0, 1.0)); k = clamp(y, m1 - sd * wide - 0.002, m1 + sd * wide + 0.002); let off = length(k - y); n = min(n, mix(64.0, 3.0, clamp(off * 30.0, 0.0, 1.0))); n = min(n, mix(24.0, 9.0, clamp(moved, 0.0, 1.0))); }
  n = min(n + 1.0, 64.0); textureStore(outp, pi, vec4f(un(mix(k, sq(cur), 1.0 / n)), n));
}`;

/* ---------- lens ---------- */
export const LENS = SCREEN + /* wgsl */`
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_depth_2d;
@group(0) @binding(3) var velo: texture_2d<f32>;
@group(0) @binding(4) var outp: texture_storage_2d<rgba16float, write>;
override TAPS: i32 = 40;
@compute @workgroup_size(8, 8) fn smear(@builtin(global_invocation_id) g: vec3u) {
  let pi = vec2i(g.xy); let size = vec2i(C.res.xy); if (any(pi >= size)) { return; } let c = textureLoad(src, pi, 0).rgb; let px = vec2f(pi) + 0.5;
  // the fastest thing nearby: the streak also leaves the edge of a leaf
  let me = textureLoad(velo, pi, 0).xy * C.res.xy; var m = me; var b = dot(m, m);
  for (var i = 0; i < 12; i++) { let a = f32(i) * 2.39996; let r = 4.0 + 2.2 * f32(i); let q = textureLoad(velo, clamp(pi + vec2i(vec2f(cos(a), sin(a)) * r), vec2i(0), size - 1), 0).xy * C.res.xy; let l = dot(q, q); if (l > b) { b = l; m = q; } }
  var v = m * C.misc.z; var d = length(v); if (d < 0.8) { textureStore(outp, pi, vec4f(c, 1.0)); return; } if (d > 56.0) { v *= 56.0 / d; d = 56.0; }
  let n = i32(clamp(d * 0.7, 4.0, 22.0)); var s = c; var w = 1.0; let j = ign(px, C.fwd.w % 64.0); let mo = length(me) * C.misc.z;
  for (var i = 0; i < n; i++) { let q = vec2i(floor(px + v * ((f32(i) + j) / f32(n) - 0.5))); if (any(q < vec2i(0)) || any(q >= size)) { continue; } let k = clamp(max(length(textureLoad(velo, q, 0).xy * C.res.xy) * C.misc.z, mo) / d, 0.0, 1.0); s += textureLoad(src, q, 0).rgb * k; w += k; }
  textureStore(outp, pi, vec4f(s / w, 1.0));
}
fn disc(z0: f32) -> f32 { let z = clamp(z0, 0.05, 400.0); return min(C.dof.x * abs(z - C.dof.y) / (z * C.dof.y) * C.dof.z, C.dof.w); }
fn zat(p: vec2i) -> f32 { return min(zof(textureLoad(depth, p, 0)), 400.0); }
@compute @workgroup_size(8, 8) fn blur(@builtin(global_invocation_id) g: vec3u) {
  let pi = vec2i(g.xy); let size = vec2i(C.res.xy); if (any(pi >= size)) { return; } let c = textureLoad(src, pi, 0).rgb; let px = vec2f(pi) + 0.5; let z = zat(pi); let cs = disc(z); var R = cs;
  for (var i = 0; i < 12; i++) { let r = sqrt((f32(i) + 0.5) / 12.0) * C.dof.w; let a = f32(i) * 2.39996323 + 0.7; let zs = zat(clamp(vec2i(px + vec2f(cos(a), sin(a)) * r), vec2i(0), size - 1)); let k = disc(zs); if (zs < z && k > r) { R = max(R, k); } }
  if (R < 0.7) { textureStore(outp, pi, vec4f(c, 0.0)); return; }
  var s = c; var n = 1.0; let taps = i32(clamp(R * R * 1.6, 8.0, f32(TAPS)));
  for (var i = 0; i < taps; i++) { let r = sqrt((f32(i) + 0.5) / f32(taps)) * R; let a = f32(i) * 2.39996323; let q = clamp(vec2i(floor(px + vec2f(cos(a), sin(a)) * r)), vec2i(0), size - 1); let zs = zat(q); var k = disc(zs); if (zs > z) { k = min(k, cs * 2.0); }
    let m = smoothstep(r - 1.0, r + 1.0, k); s += (s / n) * (1.0 - m) + textureLoad(src, q, 0).rgb * m; n += 1.0; }
  textureStore(outp, pi, vec4f(s / n, R));
}
@compute @workgroup_size(8, 8) fn fill(@builtin(global_invocation_id) g: vec3u) {
  let pi = vec2i(g.xy); let size = vec2i(C.res.xy); if (any(pi >= size)) { return; } let c = textureLoad(src, pi, 0); let p = c.w * 0.2; if (p < 0.35) { textureStore(outp, pi, vec4f(c.rgb, 1.0)); return; }
  var s = c.rgb; var w = 1.0; for (var i = 0; i < 10; i++) { let r = sqrt((f32(i) + 0.5) / 10.0) * p * 1.5; let a = f32(i) * 2.39996323; let k = textureLoad(src, clamp(vec2i(floor(vec2f(pi) + 0.5 + vec2f(cos(a), sin(a)) * r)), vec2i(0), size - 1), 0); let m = clamp(k.w / c.w, 0.0, 1.0); s += k.rgb * m; w += m; }
  textureStore(outp, pi, vec4f(s / w, 1.0));
}`;

/* ---------- screen: tone, the ring under the hand, a grain finer than one step of grey ---------- */
export const SHOW = COMMON + /* wgsl */`
@group(0) @binding(0) var<uniform> C: Cam;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn full(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var r: V; r.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); r.uv = vec2f(p.x, 1.0 - p.y); return r; }
@fragment fn show(v: V) -> @location(0) vec4f {
  var c = textureSampleLevel(src, samp, v.uv, 0.0).rgb * C.tone.x; c = c / (1.0 + max(c.r, max(c.g, c.b))); c = select(pow(c, vec3f(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, c <= vec3f(0.0031308));
  c = clamp(0.5 + (c - 0.5) * C.tone.y, vec3f(0.0), vec3f(1.0)); let l = dot(c, vec3f(0.299, 0.587, 0.114)); c = mix(vec3f(l), c, C.tone.z);
  if (C.ringN.w > 0.0) {
    let n = v.uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0); let d = C.fwd.xyz + C.right.xyz * n.x + C.up.xyz * n.y; let m = dot(d, C.ringN.xyz);
    if (m < -1e-4) { let t = dot(C.ring.xyz - C.eye.xyz, C.ringN.xyz) / m; let q = C.eye.xyz + d * t - C.ring.xyz; let ro = length(q); if (ro < C.ring.w * 1.3 && ro > C.ring.w * 0.5) {
      let px = t * 2.0 * C.up.w / C.tone.w; let k = q / ro; let w = d / length(d); let cl = dot(k, w); let o = abs(ro - C.ring.w) / px * sqrt(max(1.0 - cl * cl, 0.02)); let s = C.tone.w / 1080.0;
      c *= 1.0 - (1.0 - smoothstep(1.0 * s, 5.0 * s, o)) * 0.30 * C.ringN.w; c = mix(c, vec3f(1.0), (1.0 - smoothstep(0.7 * s, 1.8 * s, o)) * C.ringN.w); } }
  }
  if (C.tech.x == 2.0) { c = mix(c, vec3f(1.0), 1.0 - smoothstep(0.6, 1.6, abs(v.uv.x * C.res.x - C.tech.y) * C.tone.w / C.res.y)); }
  return vec4f(c + (rnd(u32(v.pos.x) + u32(v.pos.y) * 8192u) - 0.5) * 1.6 / 255.0, 1.0);
}`;

export const MIPS = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>; @group(0) @binding(1) var samp: sampler;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn v(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var r: V; r.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); r.uv = vec2f(p.x, 1.0 - p.y); return r; }
@fragment fn f(v: V) -> @location(0) vec4f { return textureSample(src, samp, v.uv); }`;
