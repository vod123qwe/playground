/* The leaves as thin plates, on the graphics card. Port of sciolka/fizyka.py (Warp) to WebGPU.
   Each leaf is a rigid plate with 32 points. Every sub-step: predict, push the points out of the ground and out of other leaves, fit the plate back.
   A point knows which way its plate faces, so leaves can lie flat on each other. A leaf that has come to rest sleeps; the broom or a moving neighbour wakes it.
   Only leaves near something that moves are computed: litter at rest costs nothing. 1 unit = 10 cm. */
export const K = 32, HZ = 420;
const HEAD = 256 * 256 * 8, ACT = 80, BASE = 16;

const WGSL = /* wgsl */`
struct Sim { mp: vec4f, mv: vec4f, ter: vec4f, dims: vec4u, h: f32, rest: f32, seed: u32, pad: u32 }   // mp.w radius, mv.w strength, ter: x0 z0 cell, dims: N, awake limit, grid w, grid h
struct Leaf { c: vec4f, q: vec4f, v: vec4f, w: vec4f, c0: vec4f, q0: vec4f, ck: vec4f }
@group(0) @binding(0) var<uniform> S: Sim;
@group(0) @binding(1) var<storage, read_write> leaf: array<Leaf>;
@group(0) @binding(2) var<storage, read_write> st: array<atomic<i32>>;      // 0 active, 1 awake, then a rest counter per leaf, then the map of what moves
@group(0) @binding(3) var<storage, read_write> idx: array<u32>;
@group(0) @binding(4) var<storage, read> pts: array<vec4f>;                 // per shape: 32 points, then 32 normals
@group(0) @binding(5) var<storage, read> inst: array<u32>;
@group(0) @binding(6) var<storage, read_write> node: array<vec4f>;          // where a point is, and the next one in its cell
@group(0) @binding(7) var<storage, read_write> head: array<atomic<u32>>;
@group(0) @binding(8) var<storage, read_write> dx: array<vec4f>;            // push, and whether it touches something
@group(0) @binding(9) var ground: texture_2d<f32>;
@group(0) @binding(10) var<uniform> plant: array<vec4f, 35>;                  // 0: how many, still growing; then two for each: foot and radius, height  33: where the soil went down (x, z, how wide, on), 34: the digging hand (x, z, how wide, strength)

const K = ${K}u; const GR = 0.030; const REACH = 0.064; const CELL = 0.128; const WEIGHT = 24.0; const ACT = ${ACT}; const BASE = ${BASE}u;
fn qrot(q: vec4f, v: vec3f) -> vec3f { let t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
fn qmul(a: vec4f, b: vec4f) -> vec4f { return vec4f(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
fn qaxis(a: vec3f, r: f32) -> vec4f { return vec4f(a * sin(r * 0.5), cos(r * 0.5)); }
fn ht(i: i32, j: i32) -> f32 { return textureLoad(ground, vec2i(i, j), 0).r; }
fn height(x: f32, z: f32) -> f32 {
  let fx = clamp((x - S.ter.x) / S.ter.z, 0.0, f32(S.dims.z) - 1.001); let fz = clamp((z - S.ter.y) / S.ter.z, 0.0, f32(S.dims.w) - 1.001);
  let i = i32(fx); let j = i32(fz); let a = fx - f32(i); let b = fz - f32(j);
  return mix(mix(ht(i, j), ht(i + 1, j), a), mix(ht(i, j + 1), ht(i + 1, j + 1), a), b);
}
fn slope(x: f32, z: f32) -> vec3f { let e = S.ter.z; return normalize(vec3f(height(x - e, z) - height(x + e, z), 2.0 * e, height(x, z - e) - height(x, z + e))); }
fn hash(a: u32) -> u32 { let s = a * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn rnd(a: u32) -> f32 { return f32(hash(a) >> 8u) / 16777216.0; }
fn shape(l: u32) -> u32 { return inst[l * 6u + 5u] & 255u; }
fn size(l: u32) -> f32 { return f32((inst[l * 6u + 5u] >> 16u) & 255u) / 255.0 * 1.25; }
fn rest(l: u32) -> i32 { return atomicLoad(&st[BASE + l]); }
fn cellOf(x: vec3f) -> vec2i { return clamp(vec2i(floor((x.xz - S.ter.xy) / 0.95)), vec2i(1), vec2i(ACT - 2)); }
fn act(c: vec2i) -> u32 { return BASE + S.dims.x + u32(clamp(c.y, 0, ACT - 1) * ACT + clamp(c.x, 0, ACT - 1)); }
fn key(c: vec3i) -> u32 { return u32(c.x & 255) + u32(c.z & 255) * 256u + u32(c.y & 7) * 65536u; }
fn count() -> u32 { return u32(atomicLoad(&st[0])); }

@compute @workgroup_size(64) fn wipe(@builtin(global_invocation_id) g: vec3u) {
  if (g.x == 0u) { atomicStore(&st[0], 0); atomicStore(&st[1], 0); }
  if (g.x < u32(ACT * ACT)) { atomicStore(&st[BASE + S.dims.x + g.x], 0); }
}
@compute @workgroup_size(64) fn mark(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= S.dims.x || rest(i) > i32(S.dims.y)) { return; }
  atomicAdd(&st[1], 1);
  let c = cellOf(leaf[i].c.xyz);
  for (var a = -2; a <= 2; a++) { for (var b = -2; b <= 2; b++) { atomicStore(&st[act(c + vec2i(a, b))], 1); } }
}
@compute @workgroup_size(64) fn pick(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= S.dims.x) { return; }
  let c = leaf[i].c.xyz; leaf[i].ck = vec4f(c, 0.0);
  var near = S.mv.w > 0.0 && distance(c.xz, S.mp.xz) < S.mp.w + 2.0;
  if (plant[0].y > 0.0) { for (var k = 0u; k < u32(plant[0].x); k++) { near = near || distance(c.xz, plant[1u + k * 2u].xz) < plant[1u + k * 2u].w + 1.0; } }
  if (plant[33].w > 0.0) { near = near || distance(c.xz, plant[33].xy) < plant[33].z + 1.2; }
  if (near || atomicLoad(&st[act(cellOf(c))]) != 0) { let n = atomicAdd(&st[0], 1); idx[n] = i; }
}

@compute @workgroup_size(64) fn predict(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= count()) { return; }
  let i = idx[g.x]; let h = S.h; var L = leaf[i];
  L.c0 = L.c; L.q0 = L.q;
  let d = vec3f(L.c.x - S.mp.x, 0.0, L.c.z - S.mp.z); let off = length(d); let speed = length(S.mv.xyz);
  var wm = 0.0;
  if (S.mv.w > 0.0 && off < S.mp.w && speed > 0.5) {
    wm = 1.0 - smoothstep(0.55, 1.0, off / S.mp.w);
    let over = L.c.y - height(L.c.x, L.c.z); if (over > 3.0 || over < -0.28) { wm = 0.0; }   // (nor what is buried)
    if (wm > 0.0) { atomicStore(&st[BASE + i], 0); }
  }
  // the soil under it went down: it wakes, unless soil still covers it
  if (plant[33].w > 0.0 && distance(L.c.xz, plant[33].xy) < plant[33].z && height(L.c.x, L.c.z) - L.c.y < 0.07) { atomicStore(&st[BASE + i], 0); }
  if (rest(i) > i32(S.dims.y)) { L.v = vec4f(0.0); L.w = vec4f(0.0); leaf[i] = L; return; }
  var v = L.v.xyz + vec3f(0.0, -98.1 * h, 0.0); var w = L.w.xyz;
  // air: strong across the plate, weak along it, and it turns the plate, so a leaf rocks as it falls
  let n = qrot(L.q, vec3f(0.0, 1.0, 0.0)); let vn = dot(v, n) * n; let vt = v - vn;
  v = vn * exp(-7.5 * h) + vt * exp(-1.2 * h);
  w = (w + cross(n, vt) * (0.9 * h)) * exp(-3.5 * h);
  if (wm > 0.0) {
    let s = i * 7919u + S.seed * 104729u; let r = vec3f(rnd(s) - 0.5, rnd(s + 1u), rnd(s + 2u) - 0.5);
    var side = vec3f(0.0); if (off > 1e-3) { side = d / off; }
    let goal = S.mv.xyz * (0.85 + 0.60 * r.y) + side * (speed * 0.34) + vec3f(0.0, speed * (0.16 + 0.40 * r.y), 0.0) + vec3f(r.x, 0.0, r.z) * (speed * 0.35);
    let a = 1.0 - exp(-34.0 * wm * S.mv.w * h);
    v += (goal - v) * a;
    w += (cross(vec3f(0.0, 1.0, 0.0), S.mv.xyz) * 1.4 + vec3f(r.x, r.y - 0.5, r.z) * (speed * 2.5) - w * 0.5) * (a * 0.5);
  }
  if (plant[34].w > 0.0) {   // (the digging hand throws the leaves off the hole)
    let e = L.c.xz - plant[34].xy; let r = length(e); if (r < plant[34].z) { let s = i * 7919u + S.seed * 104729u; let out = e / max(r, 0.02); let a = (1.0 - exp(-16.0 * plant[34].w * h)) * (1.0 - smoothstep(0.7, 1.0, r / plant[34].z)); v += (vec3f(out.x, 0.0, out.y) * (5.0 + 5.0 * rnd(s)) + vec3f(0.0, 5.0 + 5.0 * rnd(s + 1u), 0.0) - v) * a; w += vec3f(rnd(s + 2u) - 0.5, rnd(s + 3u) - 0.5, rnd(s + 4u) - 0.5) * (26.0 * a); } }
  let lv = length(v); if (lv > 70.0) { v *= 70.0 / lv; }
  var lw = length(w); if (lw > 45.0) { w *= 45.0 / lw; lw = 45.0; }
  L.v = vec4f(v, 1.0); L.w = vec4f(w, 0.0); L.c = vec4f(L.c.xyz + v * h, 0.0);
  if (lw > 1e-5) { L.q = normalize(qmul(qaxis(w / lw, lw * h), L.q)); }
  leaf[i] = L;
}
@compute @workgroup_size(64) fn place(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= count() * K) { return; }
  let l = idx[i / K]; let x = leaf[l].c.xyz + qrot(leaf[l].q, pts[shape(l) * 2u * K + i % K].xyz * size(l));
  let old = atomicExchange(&head[key(vec3i(floor(x / CELL)))], i + 1u);
  node[i] = vec4f(x, bitcast<f32>(old));
}
@compute @workgroup_size(64) fn free(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= count() * K) { return; }
  atomicStore(&head[key(vec3i(floor(node[i].xyz / CELL)))], 0u);
}
@compute @workgroup_size(64) fn collide(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= count() * K) { return; }
  let li = idx[i / K]; let pi = shape(li) * 2u * K + i % K; let asleep = rest(li) > i32(S.dims.y);
  let xi = node[i].xyz; let ni = qrot(leaf[li].q, pts[pi + K].xyz); let xi0 = leaf[li].c0.xyz + qrot(leaf[li].q0, pts[pi].xyz * size(li));
  var sum = vec3f(0.0); var cnt = 0.0; let z2 = REACH * REACH; let base = vec3i(floor((xi - REACH) / CELL));
  for (var c = 0; c < 8; c++) {
    var j = atomicLoad(&head[key(base + vec3i(c & 1, (c >> 1) & 1, c >> 2))]);
    for (var guard = 0; guard < 80 && j != 0u; guard++) {
      let o = node[j - 1u]; let jj = j - 1u; j = bitcast<u32>(o.w);
      let d = xi - o.xyz; let d2 = dot(d, d); if (d2 > z2) { continue; }
      let lj = idx[jj / K]; if (lj == li) { continue; }
      let asleepJ = rest(lj) > i32(S.dims.y); if (asleep && asleepJ) { continue; }
      let pj = shape(lj) * 2u * K + jj % K; let nj = qrot(leaf[lj].q, pts[pj + K].xyz);
      let hj = dot(d, nj); let hi = dot(d, ni); var p = vec3f(0.0);
      if (abs(hj) < GR) { p += nj * (select(-1.0, 1.0, hj >= 0.0) * (GR - abs(hj)) * (1.0 - (d2 - hj * hj) / z2)); }
      if (abs(hi) < GR) { p += ni * (select(-1.0, 1.0, hi >= 0.0) * (GR - abs(hi)) * (1.0 - (d2 - hi * hi) / z2)); }
      let gl = length(p); if (gl < 1e-6) { continue; }
      if (asleep) { if (length(leaf[lj].v.xyz) > 1.1) { atomicStore(&st[BASE + li], 0); } continue; }   // (a sleeping leaf only listens for a knock)
      let part = select(0.5, 1.0, asleepJ); p *= 0.7 * part;
      let xj0 = leaf[lj].c0.xyz + qrot(leaf[lj].q0, pts[pj].xyz * size(lj)); let dp = (xi - xi0) - (o.xyz - xj0); let nn = normalize(p); let t = dp - nn * dot(dp, nn); let lt = length(t);
      if (lt > 1e-7) { p -= t * (min(0.55 * gl * 0.5, lt) / lt * part); }
      sum += p; cnt += 1.0;
    }
  }
  if (asleep) { dx[i] = vec4f(0.0); if (plant[0].y > 0.0) { for (var m = 0u; m < u32(plant[0].x); m++) { let f = plant[1u + m * 2u]; let r = distance(xi.xz, f.xz); if (r < f.w && xi.y < f.y + plant[2u + m * 2u].x * (1.0 - r / f.w) - 0.012) { atomicStore(&st[BASE + li], 0); } } } return; }
  var k = vec3f(0.0); var touch = 0.0;
  if (cnt > 0.0) { k = sum / (0.6 + 0.4 * cnt); touch = 1.0; }
  // a plant is a cone that grows out of the ground: it lifts what lies on it, and the leaf slides off its side
  for (var m = 0u; m < u32(plant[0].x); m++) { let f = plant[1u + m * 2u]; let d = xi.xz - f.xz; let r = length(d); if (r >= f.w) { continue; } let top = f.y + plant[2u + m * 2u].x * (1.0 - r / f.w); let deep = top - xi.y; if (deep <= 0.0) { continue; }
    let o = normalize(vec3f(d.x / max(r, 1e-3) * 0.8, 0.7, d.y / max(r, 1e-3) * 0.8)); k += o * min(deep * 0.45, 0.020); touch = 1.0; }
  var gl = height(xi.x + k.x, xi.z + k.z) + 0.012 - (xi.y + k.y);
  if (gl > 0.0) {
    if (gl > 0.05 && height(xi0.x, xi0.z) + 0.012 - xi0.y > 0.035) { gl = 0.009; }   // (half buried: it comes out slowly, it does not shoot out)
    let n = slope(xi.x, xi.z); gl *= n.y; k += n * gl;
    let dp = xi + k - xi0; let t = dp - n * dot(dp, n); let lt = length(t);
    if (lt > 1e-7) { k -= t * (min(0.75 * (gl + 0.0015), lt) / lt); }
    touch = 1.0;
  }
  dx[i] = vec4f(k, touch);
}
@compute @workgroup_size(64) fn fit(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= count()) { return; }
  let l = idx[g.x]; if (rest(l) > i32(S.dims.y)) { return; }
  let b = g.x * K; let br = shape(l) * 2u * K; let sz = size(l); let h = S.h; var L = leaf[l];
  // a touching point weighs far more: three of them would be lost in the average of 32
  var s = vec3f(0.0); var sr = vec3f(0.0); var t = 0.0; var sw = 0.0;
  for (var k = 0u; k < K; k++) { let e = dx[b + k]; let wg = 1.0 + WEIGHT * e.w; s += (node[b + k].xyz + e.xyz) * wg; sr += pts[br + k].xyz * (sz * wg); t += e.w; sw += wg; }
  s /= sw; sr /= sw;
  if (t > 0.0) {
    var A = mat3x3f();
    for (var k = 0u; k < K; k++) { let e = dx[b + k]; let p = (node[b + k].xyz + e.xyz - s) * (1.0 + WEIGHT * e.w); let r = pts[br + k].xyz * sz - sr; A[0] += p * r.x; A[1] += p * r.y; A[2] += p * r.z; }
    var q = L.q;
    for (var it = 0; it < 4; it++) {
      let r1 = qrot(q, vec3f(1.0, 0.0, 0.0)); let r2 = qrot(q, vec3f(0.0, 1.0, 0.0)); let r3 = qrot(q, vec3f(0.0, 0.0, 1.0));
      let om = (cross(r1, A[0]) + cross(r2, A[1]) + cross(r3, A[2])) / (abs(dot(r1, A[0]) + dot(r2, A[1]) + dot(r3, A[2])) + 1e-9); let lo = length(om);
      if (lo > 1e-7) { q = normalize(qmul(qaxis(om / lo, lo), q)); }
    }
    L.q = q; L.c = vec4f(s - qrot(q, sr), 0.0);
  }
  let v = (L.c.xyz - L.c0.xyz) / h; let dq = qmul(L.q, vec4f(-L.q0.xyz, L.q0.w)); var w = dq.xyz * (2.0 / h); if (dq.w < 0.0) { w = -w; }
  let keep = exp(-(0.3 + 9.0 * min(t / f32(K) * 2.0, 1.0)) * h);   // (a dry leaf does not bounce)
  L.v = vec4f(v * keep, 1.0); L.w = vec4f(w * keep, 0.0);
  if (!(dot(L.c.xyz, L.c.xyz) < 1e6) || !(dot(L.q, L.q) > 0.5)) { L.c = L.ck; L.q = vec4f(0.0, 0.0, 0.0, 1.0); L.v = vec4f(0.0); L.w = vec4f(0.0); }
  leaf[l] = L;
}
@compute @workgroup_size(64) fn settle(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= count()) { return; }
  let i = idx[g.x]; if (rest(i) > i32(S.dims.y)) { return; }
  // how far it really went this frame, not the tremble of one sub-step
  if (distance(leaf[i].c.xyz, leaf[i].ck.xyz) / S.rest < 0.30 && length(leaf[i].w.xyz) < 2.2) { let more = i32(round(S.rest * ${HZ}.0)); if (atomicAdd(&st[BASE + i], more) + more > i32(S.dims.y)) { leaf[i].v.w = 0.0; } }   // (v.w: awake)
  else { atomicStore(&st[BASE + i], 0); }
}`;

const ARGS = /* wgsl */`
@group(0) @binding(0) var<storage, read_write> st: array<atomic<i32>>;
@group(0) @binding(1) var<storage, read_write> a: array<u32>;
@compute @workgroup_size(1) fn args() { let n = u32(atomicLoad(&st[0])); a[0] = (n + 63u) / 64u; a[1] = 1u; a[2] = 1u; a[4] = (n * ${K}u + 63u) / 64u; a[5] = 1u; a[6] = 1u; }`;

const PROBE = /* wgsl */`
struct Leaf { c: vec4f, q: vec4f, v: vec4f, w: vec4f, c0: vec4f, q0: vec4f, ck: vec4f }
@group(0) @binding(0) var<uniform> at: array<vec4f, 17>;     // 0: leaves, points; then the points
@group(0) @binding(1) var<storage, read> leaf: array<Leaf>;
@group(0) @binding(2) var<storage, read_write> o: array<atomic<i32>>;   // per point: leaves on it, height of the topmost in 1/1000
@compute @workgroup_size(64) fn probe(@builtin(global_invocation_id) g: vec3u) { if (g.x >= u32(at[0].x)) { return; } let c = leaf[g.x].c.xyz; for (var k = 0u; k < u32(at[0].y); k++) { let d = distance(c.xz, at[1u + k].xy); if (d < at[1u + k].z) { atomicAdd(&o[k * 2u], 1); } if (d < 0.30) { atomicMax(&o[k * 2u + 1u], i32(c.y * 1000.0)); } } }`;
const SPOTS = 16;

export class Physics {
  constructor(dev, { inst, pts, ground }) {
    this.dev = dev; this.ground = ground; this.inst = inst; this.awake = 0; this.seed = 1; this.busy = false;
    const B = GPUBufferUsage, C = GPUShaderStage.COMPUTE, buf = (size, usage) => dev.createBuffer({ size, usage });
    const N = this.max = 9000;
    this.leaf = buf(N * 112, B.STORAGE | B.COPY_DST | B.COPY_SRC); this.st = buf((BASE + N + ACT * ACT) * 4, B.STORAGE | B.COPY_DST | B.COPY_SRC); this.args = buf(32, B.STORAGE | B.INDIRECT);
    this.uni = buf(256 * 24, B.UNIFORM | B.COPY_DST); this.back = buf(8, B.MAP_READ | B.COPY_DST);
    const idx = buf(N * 4, B.STORAGE), node = buf(N * K * 16, B.STORAGE), head = buf(HEAD * 4, B.STORAGE), dx = buf(N * K * 16, B.STORAGE), P = buf(pts.byteLength, B.STORAGE | B.COPY_DST);
    dev.queue.writeBuffer(P, 0, pts);
    const s = (binding, type) => ({ binding, visibility: C, buffer: { type } });
    const lay = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: C, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 80 } }, s(1, 'storage'), s(2, 'storage'), s(3, 'storage'), s(4, 'read-only-storage'), s(5, 'read-only-storage'), s(6, 'storage'), s(7, 'storage'), s(8, 'storage'), { binding: 9, visibility: C, texture: { sampleType: 'unfilterable-float' } }, { binding: 10, visibility: C, buffer: {} }] }); this.cone = buf(35 * 16, B.UNIFORM | B.COPY_DST); this.coneF = new Float32Array(140);
    const layA = dev.createBindGroupLayout({ entries: [s(0, 'storage'), s(1, 'storage')] });
    const r = (binding, buffer, size) => ({ binding, resource: size ? { buffer, size } : { buffer } });
    this.bg = dev.createBindGroup({ layout: lay, entries: [r(0, this.uni, 80), r(1, this.leaf), r(2, this.st), r(3, idx), r(4, P), r(5, inst), r(6, node), r(7, head), r(8, dx), { binding: 9, resource: ground.tex.createView() }, r(10, this.cone)] });
    this.pu = buf(17 * 16, B.UNIFORM | B.COPY_DST); this.po = buf(SPOTS * 8, B.STORAGE | B.COPY_SRC | B.COPY_DST); this.pb = buf(SPOTS * 8, B.MAP_READ | B.COPY_DST); this.pf = new Float32Array(68); this.clean = new Int32Array(SPOTS * 2).map((_, i) => (i & 1 ? -1e6 : 0));
    this.bgA = dev.createBindGroup({ layout: layA, entries: [r(0, this.st), r(1, this.args)] });
    const module = dev.createShaderModule({ code: WGSL, label: 'physics' }), layout = dev.createPipelineLayout({ bindGroupLayouts: [lay] });
    this.k = {}; this.ready = Promise.all([...['wipe', 'mark', 'pick', 'predict', 'place', 'free', 'collide', 'fit', 'settle'].map(async (e) => { this.k[e] = await dev.createComputePipelineAsync({ label: e, layout, compute: { module, entryPoint: e } }); }),
      (async () => { this.kA = await dev.createComputePipelineAsync({ layout: dev.createPipelineLayout({ bindGroupLayouts: [layA] }), compute: { module: dev.createShaderModule({ code: ARGS }), entryPoint: 'args' } }); })(),
      (async () => { this.kP = await dev.createComputePipelineAsync({ layout: 'auto', compute: { module: dev.createShaderModule({ code: PROBE, label: 'probe' }), entryPoint: 'probe' } }); this.bgP = dev.createBindGroup({ layout: this.kP.getBindGroupLayout(0), entries: [r(0, this.pu), r(1, this.leaf), r(2, this.po)] }); })()]);
    this.u = new ArrayBuffer(256 * 24); this.f = new Float32Array(this.u); this.i = new Uint32Array(this.u);
  }
  /* a fresh, settled litter: poses out of the packed file, everybody asleep */
  reset(packed) {
    const n = this.N = packed.length / 6, L = new Float32Array(n * 28), s = new Int32Array(BASE + n + ACT * ACT), f = new Float32Array(packed.buffer, packed.byteOffset, packed.length), q = new Int16Array(packed.buffer, packed.byteOffset, packed.length * 2);
    for (let i = 0; i < n; i++) { const o = i * 28; for (const k of [0, 16, 24]) L.set(f.subarray(i * 6, i * 6 + 3), o + k); const w = [0, 1, 2, 3].map((j) => q[i * 12 + 6 + j] / 32767), l = Math.hypot(...w); for (let j = 0; j < 4; j++) L[o + 4 + j] = L[o + 20 + j] = w[j] / l; }
    s.fill(9999, BASE, BASE + n); this.dev.queue.writeBuffer(this.leaf, 0, L); this.dev.queue.writeBuffer(this.st, 0, s); this.awake = 0;
  }
  /* n sub-steps of 1/420 s while the broom goes from a to b (world points) at speed v */
  step(enc, n, a, b, v, radius, force, cones = [], growing = false, stir = null) {
    if (!n || (!force && !this.awake && !growing && !stir)) return false; const P = this.coneF, m = Math.min(cones.length, 16); P[0] = m; P[1] = growing ? 1 : 0; for (let k = 0; k < m; k++) { const c = cones[k]; P.set([c[0], c[1], c[2], c[3], c[4], 0, 0, 0], 4 + k * 8); } P.fill(0, 132); if (stir) { P.set([stir.x, stir.z, stir.r, 1], 132); if (stir.push) P.set(stir.push, 136); } this.dev.queue.writeBuffer(this.cone, 0, P);
    n = Math.min(n, 23); const { f, i, ground: g } = this;
    for (let s = 0; s < n; s++) { const o = s * 64, t = (s + 1) / n;
      f.set([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, radius, v[0], 0, v[2], force, g.x0, g.z0, g.d, 0], o); i.set([this.N, HZ / 3, g.w, g.h], o + 12); f[o + 16] = 1 / HZ; f[o + 17] = n / HZ; i[o + 18] = this.seed++; }
    this.dev.queue.writeBuffer(this.uni, 0, this.u, 0, n * 256);
    const p = enc.beginComputePass({ label: 'physics' }), all = Math.ceil(this.N / 64), use = (k, o = 0) => { p.setPipeline(this.k[k]); p.setBindGroup(0, this.bg, [o]); };
    use('wipe'); p.dispatchWorkgroups(Math.ceil(ACT * ACT / 64)); use('mark'); p.dispatchWorkgroups(all); use('pick'); p.dispatchWorkgroups(all);
    p.setPipeline(this.kA); p.setBindGroup(0, this.bgA); p.dispatchWorkgroups(1);
    for (let s = 0; s < n; s++) for (const k of ['predict', 'place', 'collide', 'fit', 'free']) { use(k, s * 256); p.dispatchWorkgroupsIndirect(this.args, k === 'predict' || k === 'fit' ? 0 : 16); }
    use('settle'); p.dispatchWorkgroupsIndirect(this.args, 0); p.end();
    if (!this.busy) { enc.copyBufferToBuffer(this.st, 0, this.back, 0, 8); this.ask = true; }
    this.awake = Math.max(this.awake, 1); return true;
  }
  /* what lies at some points: how many leaves over each and how high the topmost is. spots: [{x, z, r, done(count, top)}], the answer comes a few frames later */
  probe(enc, spots) {
    if (!spots || !spots.length || this.probing) return; const S = spots.splice(0, SPOTS); this.pf.fill(0); this.pf[0] = this.N; this.pf[1] = S.length; S.forEach((s, i) => this.pf.set([s.x, s.z, s.r || 0.34, 0], 4 + i * 4)); this.dev.queue.writeBuffer(this.pu, 0, this.pf); this.dev.queue.writeBuffer(this.po, 0, this.clean);
    const p = enc.beginComputePass({ label: 'probe' }); p.setPipeline(this.kP); p.setBindGroup(0, this.bgP); p.dispatchWorkgroups(Math.ceil(this.N / 64)); p.end(); enc.copyBufferToBuffer(this.po, 0, this.pb, 0, SPOTS * 8); this.probing = S; this.probeNew = true;
  }
  /* after the submit: how many leaves are still awake (answers a few frames later) */
  listen() {
    if (this.probeNew) { this.probeNew = false; const S = this.probing; this.pb.mapAsync(GPUMapMode.READ).then(() => { const r = new Int32Array(this.pb.getMappedRange().slice(0)); this.pb.unmap(); this.probing = null; S.forEach((s, i) => s.done(r[i * 2], r[i * 2 + 1] / 1000)); }, () => { this.probing = null; }); }
    if (!this.ask) return; this.ask = false; this.busy = true; const n = this.N;
    this.back.mapAsync(GPUMapMode.READ).then(() => { const r = new Int32Array(this.back.getMappedRange()); this.active = r[0]; if (n === this.N) this.awake = r[1]; this.back.unmap(); this.busy = false; }, () => { this.busy = false; });
  }
}
