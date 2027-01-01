/* All of the drawing, in WGSL. Order of a frame: cull, sun shadow map, surfaces (colour, normal, motion), light bounced between the leaves, light, frames gathered into one,
   motion blur, depth of field, screen. Distances in the scene: 1 unit = 10 cm, y up, the camera looks along fwd. Depth is reversed: near / distance. */
export const MAXDYN = 9000;

export const COMMON = /* wgsl */`
struct Cam {
  vp: mat4x4f, vp0: mat4x4f, pvp: mat4x4f, lvp: mat4x4f,
  eye: vec4f, fwd: vec4f, right: vec4f, up: vec4f,        // eye.w near, fwd.w frame; right and up are as long as the half screen at distance 1, their w is that length
  sun: vec4f, lbox: vec4f, res: vec4f, jit: vec4f,        // sun.w width of the sun; lbox: world size of the shadow map, its depth, its texel
  dof: vec4f, misc: vec4f, lum: vec4f, haze: vec4f,       // dof: lens, focus, px, most; misc: still frames, has history, shutter, leaves drawn
  ring: vec4f, ringN: vec4f, tone: vec4f, lod: vec4f,     // ring.w radius, ringN.w strength; tone: exposure contrast saturation; lod: px limits, light steps
};
const PI = 3.14159265;
fn qrot(q: vec4f, v: vec3f) -> vec3f { let t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
fn hash(a: u32) -> u32 { let s = a * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn rnd(a: u32) -> f32 { return f32(hash(a) >> 8u) / 16777216.0; }
fn octE(n: vec3f) -> vec2f { let p = n.xy / (abs(n.x) + abs(n.y) + abs(n.z)); let o = select((1.0 - abs(p.yx)) * select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0)), p, n.z >= 0.0); return o * 0.5 + 0.5; }
fn octD(e: vec2f) -> vec3f { let p = e * 2.0 - 1.0; var n = vec3f(p, 1.0 - abs(p.x) - abs(p.y)); let t = max(-n.z, 0.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }
fn ign(p: vec2f, f: f32) -> f32 { let q = p + 5.588238 * f; return fract(52.9829189 * fract(dot(q, vec2f(0.06711056, 0.00583715)))); }
fn lin(c: vec3f) -> vec3f { return pow(c / 255.0, vec3f(2.2)); }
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
fn add(l: u32, id: u32) { let n = atomicAdd(&args[l * 5u + 1u], 1u); list[l * R.z + n] = id; }
@compute @workgroup_size(64) fn cull(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= R.y || (i >= R.x && i < ${MAXDYN}u)) { return; }
  let b = i * 6u; var c = vec3f(bitcast<f32>(inst[b]), bitcast<f32>(inst[b + 1u]), bitcast<f32>(inst[b + 2u])); if (i < R.x) { c = leaf[i].c.xyz; }
  let s = f32((inst[b + 5u] >> 16u) & 255u) / 255.0 * 1.25; let r = 0.60 * s; let d = c - C.eye.xyz; let z = dot(d, C.fwd.xyz);
  let old = ((inst[b + 5u] >> 15u) & 1u) == 1u;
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
@vertex fn leafV(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> VL {
  let id = list[i]; let o = pose(id); let l = point(v, o.m) * o.s; let n = unpack4x8snorm(vert[(LO + (o.m & 255u) * LV + v) * 3u + 2u]).xyz;
  let w = o.c + qrot(o.q, l); var was = w; if (id < ${MAXDYN}u) { was = prev[id].c.xyz + qrot(prev[id].q, l); }
  var r: VL; r.pos = C.vp * vec4f(w, 1.0); r.p = w; r.n = qrot(o.q, normalize(n / o.s)); r.uv = unpack2x16unorm(luv[LU + v]); r.a = (C.vp0 * vec4f(w, 1.0)).xyw; r.b = (C.pvp * vec4f(was, 1.0)).xyw; r.m = o.m; r.id = id; return r;
}
@vertex fn leafS(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { let o = pose(list[i]); return C.lvp * vec4f(o.c + qrot(o.q, point(v, o.m) * o.s), 1.0); }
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
  return G(vec4f(c, select(1.0, 0.12, old)), pack(n, t.z, 1.0), vel(v.a, v.b));
}

/* ground: crumbs of soil baked from above, given their height back with a short walk along the eye */
struct VT { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) a: vec3f, @location(3) b: vec3f }
@vertex fn soilV(@location(0) p: vec3f, @location(1) n: vec4f) -> VT { var r: VT; r.pos = C.vp * vec4f(p, 1.0); r.p = p; r.n = n.xyz; r.a = (C.vp0 * vec4f(p, 1.0)).xyw; r.b = (C.pvp * vec4f(p, 1.0)).xyw; return r; }
@vertex fn soilS(@location(0) p: vec3f) -> @builtin(position) vec4f { return C.lvp * vec4f(p, 1.0); }
@fragment fn soilF(v: VT) -> G {
  let uv0 = v.p.xz * 0.5; let gx = dpdx(uv0); let gy = dpdy(uv0); let eye = normalize(C.eye.xyz - v.p); let foot = length(gx) + length(gy); let H = 0.0375;
  var uv = uv0; var lit = 1.0;
  if (foot < 0.012) {
    let dir = -eye.xz / max(eye.y, 0.18) * H; var was = 0.0; var d = 0.0; var h = 1.0 - textureSampleGrad(soilHgt, samp, uv, gx, gy).r; var hw = h; let st = 1.0 / 12.0;
    for (var i = 0; i < 12 && d < h; i++) { was = d; hw = h; d += st; h = 1.0 - textureSampleGrad(soilHgt, samp, uv0 + dir * d, gx, gy).r; }
    let k = (hw - was) / max((hw - was) + (d - h), 1e-4); d = mix(was, d, clamp(k, 0.0, 1.0)); uv = uv0 + dir * d;
    let to = C.sun.xz / C.sun.y * H; var block = 0.0; let j = ign(v.pos.xy, C.fwd.w);
    for (var i = 0; i < 6; i++) { let t = (f32(i) + 0.3 + j) / 6.0; let hh = 1.0 - textureSampleGrad(soilHgt, samp, uv + to * (d * t), gx, gy).r; block = max(block, (d * (1.0 - t) - hh) * 9.0 * (1.0 - 0.5 * t)); }
    lit = 1.0 - clamp(block, 0.0, 0.92);
  }
  var c = textureSampleGrad(soilCol, samp, uv, gx, gy).rgb; let t = textureSampleGrad(soilNor, samp, uv, gx, gy).rgb; let e = t.xy * 2.0 - 1.0;
  let b = normalize(v.n); let m = vec3f(e.x, sqrt(max(1.0 - dot(e, e), 0.04)), e.y); let n = normalize(vec3f(m.x + b.x * m.y, m.y * b.y, m.z + b.z * m.y));
  let big = vnoise(v.p.xz * 0.7) * 0.6 + vnoise(v.p.xz * 2.3 + 40.0) * 0.4; c *= mix(vec3f(0.50, 0.50, 0.50), vec3f(1.02, 1.00, 0.97), big);
  return G(vec4f(c, t.z), pack(n, lit, 0.0), vel(v.a, v.b));
}

/* crumbs, twigs, stones, moss */
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) c: vec3f, @location(4) s: vec3f, @location(5) q: vec4f, @location(6) m: u32 }
struct VO { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) a: vec3f, @location(4) b: vec3f, @location(5) @interpolate(flat) m: u32, @location(6) l: vec3f }
@vertex fn thingV(i: VI) -> VO { let q = normalize(i.q); let w = i.c + qrot(q, i.p * i.s); var r: VO; r.pos = C.vp * vec4f(w, 1.0); r.p = w; r.n = qrot(q, i.n.xyz / i.s); if ((i.m & 255u) == 3u) { r.n = qrot(q, normalize(i.n.xyz) * 0.55 + normalize(vec3f(i.p.x, 0.16, i.p.z)) * 0.75); } r.uv = i.uv; r.a = (C.vp0 * vec4f(w, 1.0)).xyw; r.b = (C.pvp * vec4f(w, 1.0)).xyw; r.m = i.m; r.l = i.p; return r; }
@vertex fn thingS(i: VI) -> @builtin(position) vec4f { return C.lvp * vec4f(i.c + qrot(normalize(i.q), i.p * i.s), 1.0); }
@fragment fn thingF(v: VO, @builtin(front_facing) front: bool) -> G {
  let kind = v.m & 255u; let odd = (v.m >> 8u) & 255u; let r = f32(odd) / 255.0; var n = normalize(v.n); let eye = normalize(C.eye.xyz - v.p); if (kind < 3u && dot(n, eye) < 0.0) { n = -n; }
  let sc = textureSample(stoneCol, samp, v.uv).rgb; let sn = textureSample(stoneNor, samp, v.uv).rgb * 2.0 - 1.0; let bn = bump(n, v.p, v.uv, normalize(vec3f(sn.xy * 1.2, sn.z)));
  if (kind == 0u) {
    let p = (odd >> 4u) & 15u; var c = lin(vec3f(43.0, 32.0, 24.0)); if (p > 6u) { c = lin(vec3f(57.0, 42.0, 30.0)); } if (p > 11u) { c = lin(vec3f(76.0, 57.0, 41.0)); } if (p > 14u) { c = lin(vec3f(104.0, 84.0, 64.0)); }
    return G(vec4f(c * 0.95, 0.9), pack(n, 0.95, 3.0), vel(v.a, v.b));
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
  let side = select(-N, N, nl >= 0.0); var sh = 0.0; if (nl > 0.0 || thin > 0.0) { sh = shadow(p, side, j); if (sh > 0.01 && z < 26.0) { sh *= contact(p + side * 0.004, fract(j)); } }
  let E = vec3f(1.0, 0.92, 0.82) * C.lum.x; let sky = mix(vec3f(0.34, 0.31, 0.28), vec3f(0.86, 0.95, 1.10), smoothstep(-0.7, 0.9, N.y)) + vec3f(0.55, 0.42, 0.26) * pow(max(dot(N, normalize(L * vec3f(1.0, 0.4, 1.0))), 0.0), 2.0);
  let wrap = select(max(nl, 0.0), max((nl + 0.25) / 1.25, 0.0), kind == 2);
  var light = E * (wrap * sh * own * (1.0 - thin)) + sky * (C.lum.y * ao) + around.rgb * C.lum.z;
  if (thin > 0.0) { let tc = select(vec3f(0.95, 0.62, 0.34), vec3f(0.80, 0.86, 0.38), kind == 2); light += E * tc * (thin * max(-nl, 0.0) * sh * 1.25) + tc * sky * (thin * C.lum.y * ao * 0.5); }
  c = a.rgb * light;
  let H = normalize(L - u); let al = rough * rough; let nh = max(dot(N, H), 0.0); let dd = nh * nh * (al * al - 1.0) + 1.0; let D = al * al / (PI * dd * dd); let fr = 0.03 + 0.97 * pow(1.0 - max(dot(L, H), 0.0), 5.0); c += E * (D * fr * 0.25 * max(nl, 0.0) * sh * own * select(1.0, 0.35, kind != 1));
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
  let was = uv - v; if (C.misc.y < 0.5 || any(was < vec2f(0.0)) || any(was > vec2f(1.0))) { textureStore(outp, pi, vec4f(cur, 1.0)); return; }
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
  return vec4f(c + (rnd(u32(v.pos.x) + u32(v.pos.y) * 8192u) - 0.5) * 1.6 / 255.0, 1.0);
}`;

export const MIPS = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>; @group(0) @binding(1) var samp: sampler;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn v(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var r: V; r.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); r.uv = vec2f(p.x, 1.0 - p.y); return r; }
@fragment fn f(v: V) -> @location(0) vec4f { return textureSample(src, samp, v.uv); }`;
