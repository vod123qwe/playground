/* Forest Floor's own small renderer on WebGPU, no library. It draws only while something changes: at rest it gathers up to 48 frames into one clean picture, then stops. */
import { COMMON, CULL, SURFACE, PLANT, GRASS, BOUNCE, LIGHT, GATHER, LENS, SHOW, MIPS, MAXDYN } from './shaders.js?v=26';
import { Physics, K } from './physics.js?v=14';
import { Plants } from './plants.js?v=19';
import { Grass, ROWS } from './grass.js?v=1';
import { Earth, lumps, MAP } from './earth.js?v=11';

const ROOM = 46080, REST = 48, FAR = 24;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a, k) => a.map((v) => v * k), norm = (a) => mul(a, 1 / Math.hypot(...a)), add = (a, b) => a.map((v, i) => v + b[i]);
const SUN = norm([-0.62, 0.46, -0.50]), halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const HDR = 'rgba16float';

export async function createEngine(canvas, base, onStep = () => {}) {
  if (!navigator.gpu) throw new Error('no-webgpu');
  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) throw new Error('no-webgpu');
  const has = (f) => ad.features.has(f), dev = await ad.requestDevice({ requiredFeatures: ['timestamp-query'].filter(has), requiredLimits: { maxStorageBufferBindingSize: Math.min(ad.limits.maxStorageBufferBindingSize, 1 << 27) } });
  const once = async (f, k) => { const r = await fetch(base + f + '?v=4'); if (!r.ok) throw new Error(f); return r[k](); }, get = async (f, k) => { for (let i = 0; ; i++) { try { const v = await once(f, k); onStep(); return v; } catch (x) { if (i > 2) throw x; await new Promise((ok) => setTimeout(ok, 250 * 2 ** i)); } } };   // (one dropped file should not cost the whole picture)
  const img = async (f) => createImageBitmap(await get(f, 'blob'), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const [head, bin, berry, berryBin, ...pics] = await Promise.all([get('data.json', 'json'), get('data.bin', 'arrayBuffer'), get('berry.json', 'json'), get('berry.bin', 'arrayBuffer'), ...['leaf-color', 'leaf-normal', 'soil-color', 'soil-normal', 'soil-height', 'stone-color', 'stone-normal', 'berry-leaf-color', 'berry-leaf-normal', 'berry-skin'].map((n) => img(n + '.jpg'))]);
  return new Engine(canvas, dev, head, bin, pics, berry, berryBin);
}

class Engine {
  constructor(canvas, dev, head, bin, pics, berry, berryBin) {
    Object.assign(this, { canvas, dev, head, bin, frameNo: 0, still: 0, scale: 1, lost: false });
    this.look = { sun: 10.2, sky: 0.62, bounce: 0.85, haze: 1.0, lens: 0.055, shutter: 0.5, exposure: 0.92, contrast: 1.16, saturation: 0.92, far: 1, shadow: 4096, steps: 6, taps: 40, pleat: 1.25, near: 84, mid: 38 };
    dev.lost.then(() => { this.lost = true; }); dev.onuncapturederror = (e) => { if (!this.err) { this.err = e.error.message; console.error('WebGPU:', e.error.message); } };
    this.fmt = navigator.gpu.getPreferredCanvasFormat(); this.ctx = canvas.getContext('webgpu'); this.ctx.configure({ device: dev, format: this.fmt, alphaMode: 'opaque' });
    this.cam = new Float32Array(136); this.camB = this.buf(544, GPUBufferUsage.UNIFORM); this.room = this.buf(16, GPUBufferUsage.UNIFORM);
    this.textures(pics); this.geometry(); this.flora = new Plants({ soil: (x, z) => this.at(this.near, x, z) + 0.03, feel: (x, z) => this.at(this.ground, x, z) }); this.berryParts(berry, berryBin); this.meadow(); this.soil(); this.pipelines();
  }
  arr(n) { const h = this.head[n], T = { uint32: Uint32Array, uint16: Uint16Array, float32: Float32Array }[h.t]; return new T(this.bin, h.o, h.n); }
  buf(size, usage, data) { const b = this.dev.createBuffer({ size: Math.ceil(size / 4) * 4, usage: usage | GPUBufferUsage.COPY_DST }); if (data) { const d = data.byteLength % 4 ? new Uint8Array(Math.ceil(data.byteLength / 4) * 4) : data; if (d !== data) d.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)); this.dev.queue.writeBuffer(b, 0, d); } return b; }

  textures([lc, ln, sc, sn, sh, kc, kn, gc, gn, bn]) {
    const { dev } = this, U = GPUTextureUsage, samp = dev.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' }), mod = dev.createShaderModule({ code: MIPS }), pipes = {};
    const make = (im, format, layers) => {
      const n = layers ? im.width / 4 : im.width, mips = Math.log2(n) + 1, t = dev.createTexture({ size: [n, n, layers || 1], format, mipLevelCount: mips, usage: U.TEXTURE_BINDING | U.COPY_DST | U.RENDER_ATTACHMENT });
      for (let l = 0; l < (layers || 1); l++) dev.queue.copyExternalImageToTexture({ source: im, origin: [(l % 4) * n * (layers ? 1 : 0), Math.floor(l / 4) * n] }, { texture: t, origin: [0, 0, l] }, [n, n]);
      const p = pipes[format] ||= dev.createRenderPipeline({ layout: 'auto', vertex: { module: mod, entryPoint: 'v' }, fragment: { module: mod, entryPoint: 'f', targets: [{ format }] } }), e = dev.createCommandEncoder();
      for (let l = 0; l < (layers || 1); l++) for (let m = 1; m < mips; m++) { const v = (k) => t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: k, mipLevelCount: 1 }), q = e.beginRenderPass({ colorAttachments: [{ view: v(m), loadOp: 'clear', storeOp: 'store' }] });
        q.setPipeline(p); q.setBindGroup(0, dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: v(m - 1) }, { binding: 1, resource: samp }] })); q.draw(3); q.end(); }
      dev.queue.submit([e.finish()]); im.close(); return t.createView({ dimension: layers ? '2d-array' : '2d' });
    };
    const S = 'rgba8unorm-srgb', L = 'rgba8unorm'; this.tex = { leafCol: make(lc, S, 12), leafNor: make(ln, L, 12), soilCol: make(sc, S), soilNor: make(sn, L), soilHgt: make(sh, L), stoneCol: make(kc, S), stoneNor: make(kn, L), greenCol: make(gc, S), greenNor: make(gn, L), skinNor: make(bn, L) };
    this.sWrap = dev.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 }); this.sLin = dev.createSampler({ minFilter: 'linear', magFilter: 'linear' }); this.sCmp = dev.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' });
  }

  field(name) { const h = this.head[name], a = this.arr(name), f = new Float32Array(a.length), k = (h.hi - h.lo) / 65535; for (let i = 0; i < a.length; i++) f[i] = h.lo + a[i] * k; return { ...h, f }; }
  at(F, x, z) { const u = Math.min(Math.max((x - F.x0) / F.d, 0), F.w - 1.001), v = Math.min(Math.max((z - F.z0) / F.d, 0), F.h - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * F.w + i, f = F.f; return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + F.w] * (1 - a) + f[o + F.w + 1] * a) * b; }

  geometry() {
    const { dev, head } = this, B = GPUBufferUsage, join = (list, T) => { const o = []; let n = 0; for (const a of list) { o.push(n); n += a.length; } const r = new T(n); list.forEach((a, i) => r.set(a, o[i])); return [r, o]; };
    // the ground the leaves and the hand feel
    const G = this.ground = this.field('zderzenia'); G.tex = dev.createTexture({ size: [G.w, G.h], format: 'r32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); dev.queue.writeTexture({ texture: G.tex }, G.f, { bytesPerRow: G.w * 4 }, [G.w, G.h]);
    // leaves, three levels
    const lod = [0, 1, 2], [v] = join(lod.map((l) => this.arr(`lisc${l}_v`)), Uint32Array), [uv] = join(lod.map((l) => this.arr(`lisc${l}_uv`)), Uint32Array), [ix, io] = join(lod.map((l) => this.arr(`lisc${l}_i`)), Uint16Array);
    this.lods = head._lody.map((l, i) => ({ ...l, first: io[i], LV: l.v, LO: 0, LU: 0 })); let a = 0, b = 0; for (const l of this.lods) { l.LO = a; l.LU = b; a += l.v * head._stale.warianty; b += l.v; }
    this.vert = this.buf(v.byteLength, B.STORAGE, v); this.luv = this.buf(uv.byteLength, B.STORAGE, uv); this.leafIx = this.buf(ix.byteLength, B.INDEX, ix);
    const old = this.arr('stare'), far = this.arr('dalekie'); this.nOld = old.length / 6; this.nFar = far.length / 6;
    this.inst = this.buf((MAXDYN + this.nOld + this.nFar) * 24, B.STORAGE); dev.queue.writeBuffer(this.inst, MAXDYN * 24, old); dev.queue.writeBuffer(this.inst, (MAXDYN + this.nOld) * 24, far);
    this.prev = this.buf(MAXDYN * 32, B.STORAGE); this.list = this.buf(ROOM * 5 * 4, B.STORAGE); this.draw = this.buf(5 * 20, B.STORAGE | B.INDIRECT);
    const r0 = this.arr('r0'), n0 = this.arr('n0'), W = head._stale.warianty, pts = new Float32Array(W * K * 8); for (let w = 0; w < W; w++) { pts.set(r0.subarray(w * K * 4, (w + 1) * K * 4), w * K * 8); pts.set(n0.subarray(w * K * 4, (w + 1) * K * 4), w * K * 8 + K * 4); }
    this.phys = new Physics(dev, { inst: this.inst, pts, ground: G });
    // ground seen: a fine patch and the country around it
    const N = this.near = this.field('blisko'), D = this.field('daleko'), vs = [], is = []; let o = 0;
    for (const [F, up] of [[N, 0.03], [D, 0.0]]) {
      const q = new ArrayBuffer(F.w * F.h * 16), f = new Float32Array(q), c = new Int8Array(q), h = F.f, g = (x, y) => h[Math.min(Math.max(y, 0), F.h - 1) * F.w + Math.min(Math.max(x, 0), F.w - 1)];
      const under = (px, pz) => F === D && px > N.x0 + 0.6 && px < N.x0 + (N.w - 1) * N.d - 0.6 && pz > N.z0 + 0.6 && pz < N.z0 + (N.h - 1) * N.d - 0.6 ? 3 : 0;   // (the coarse ground stays out of the way of a hole)
      for (let y = 0, k = 0; y < F.h; y++) for (let x = 0; x < F.w; x++, k++) { f.set([F.x0 + x * F.d, h[k] + up - under(F.x0 + x * F.d, F.z0 + y * F.d), F.z0 + y * F.d], k * 4); const n = norm([g(x - 1, y) - g(x + 1, y), 2 * F.d, g(x, y - 1) - g(x, y + 1)]); for (let j = 0; j < 3; j++) c[k * 16 + 12 + j] = n[j] * 127; }
      const ii = new Uint32Array((F.w - 1) * (F.h - 1) * 6); for (let y = 0, k = 0; y < F.h - 1; y++) for (let x = 0; x < F.w - 1; x++) { const p = o + y * F.w + x; ii[k++] = p; ii[k++] = p + F.w; ii[k++] = p + 1; ii[k++] = p + 1; ii[k++] = p + F.w; ii[k++] = p + F.w + 1; }
      vs.push(new Uint8Array(q)); is.push(ii); o += F.w * F.h; }
    const [sv] = join(vs, Uint8Array), [si] = join(is, Uint32Array); this.soilV = this.buf(sv.byteLength, B.VERTEX, sv); this.soilI = this.buf(si.byteLength, B.INDEX, si); this.soilN = si.length;
    // things: twigs, stones, moss from the file; the biggest crumbs are strewn here
    const sV = this.arr('siatki_v'), sI = this.arr('siatki_i'); this.thingV = this.buf(sV.byteLength, B.VERTEX, sV); this.thingI = this.buf(sI.byteLength, B.INDEX, sI);
    const T = this.things = this.arr('rzeczy'); this.thingAll = this.buf(T.byteLength, B.VERTEX, T); this.thingSeen = this.buf(T.byteLength, B.VERTEX); this.seenU = new Uint32Array(T.length); this.thingF = new Float32Array(T.buffer, T.byteOffset, T.length);
    const S = head._stale, per = 42, list = []; let seed = 7; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; this.chunks = [];
    for (let z = S.ZT; z < S.ZP; z++) for (let x = -S.AX; x < S.AX; x++) { this.chunks.push({ x: x + 0.5, z: z + 0.5, o: list.length * per, m: (R() * 5) | 0 }); const q = new ArrayBuffer(36 * per), f = new Float32Array(q), w = new Int16Array(q), u = new Uint32Array(q);
      for (let i = 0; i < per; i++) { const px = x + R(), pz = z + R(), s = 0.024 + 0.022 * R() ** 2.5, o4 = norm([R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5]); f.set([px, this.at(N, px, pz) + 0.026 + s * 0.15, pz, s, s * (0.7 + 0.4 * R()), s], i * 9); o4.forEach((v4, j) => { w[i * 18 + 12 + j] = v4 * 32767; }); u[i * 9 + 8] = ((R() * 256) | 0) << 8; } list.push(new Uint8Array(q)); }
    const [cr] = join(list, Uint8Array); this.crumbs = this.buf(cr.byteLength, B.VERTEX, cr); this.per = per;
  }

  meadow() {   // (grass grows mostly beside the moss)
    const S = this.head._stale, F = this.thingF, T = this.things, moss = []; for (let i = 0; i < T.length; i += 9) if ((T[i + 8] & 255) === 3 && F[i + 2] > S.ZT + 0.4 && F[i + 2] < S.ZP - 3 && Math.abs(F[i]) < S.AX - 0.5) moss.push([F[i], F[i + 2]]);
    const g = this.grass = this.flora.meadow = new Grass({ moss, soil: (x, z) => this.at(this.near, x, z) + 0.03, free: (x, z) => this.at(this.ground, x, z) - this.at(this.near, x, z) < 0.24, box: [-S.AX + 0.6, S.AX - 0.6, S.ZT + 0.5, 3.6] }); this.bladeB = this.buf(g.blades.byteLength, GPUBufferUsage.VERTEX, g.blades); this.tuftB = this.buf(g.state.byteLength, GPUBufferUsage.UNIFORM);
  }
  soil() {   // (what can be dug; the map of it is a small texture that the ground, the crumbs and the old leaves look at)
    const B = GPUBufferUsage, g = this.grass, L = lumps(), gr = this.head._grudy, M = this.head._siatki; this.earth = new Earth({ near: this.near, ground: this.ground, at: this.at.bind(this), tufts: g.list.map((t) => [t.x, t.z, 0.10 + 0.14 * t.h]), things: this.things, thingF: this.thingF });
    this.dugT = this.dev.createTexture({ size: [MAP.w, MAP.h], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); this.tex.dug = this.dugT.createView(); this.lumpV = this.buf(L.v.byteLength, B.VERTEX, L.v); this.lumpI = this.buf(L.i.byteLength, B.INDEX, L.i); this.clodMesh = { crumb: gr.map((i) => M[i]), lump: L.list, twig: [5, 6, 7, 8].map((i) => M[i]) }; this.clodB = this.buf(this.earth.out.byteLength, B.VERTEX); this.clodN = 0;
  }
  clods() { const e = this.earth; this.clodN = e.write(this.clodMesh); if (this.clodN) this.dev.queue.writeBuffer(this.clodB, 0, e.out, 0, this.clodN * 48); }
  drawClods(pass, shadow) { if (!this.clodN) return; pass.setPipeline(shadow ? this.p.clodS : this.p.clod); pass.setVertexBuffer(1, this.clodB); let at = -1; for (const [b, m, n, o] of this.earth.parts) { if (b !== at) { at = b; pass.setVertexBuffer(0, b ? this.lumpV : this.thingV); pass.setIndexBuffer(b ? this.lumpI : this.thingI, 'uint16'); } pass.drawIndexed(m.n, n, m.i, m.v, o); } }
  drawGrass(pass, shadow) { pass.setPipeline(shadow ? this.p.grassS : this.p.grass); pass.setBindGroup(1, this.bg3); pass.setVertexBuffer(0, this.bladeB); pass.draw(ROWS * 2, this.grass.n); }
  berryParts(J, bin) { const B = GPUBufferUsage; this.berry = J.parts; this.berryV = this.buf(J.iv, B.VERTEX, new Uint8Array(bin, 0, J.iv)); this.berryI = this.buf(bin.byteLength - J.iv, B.INDEX, new Uint8Array(bin, J.iv)); this.berryRoom = 0; }
  strawberries() {   // (this frame's parts of all plants, one list for each shape)
    const e = this.v.eye, px = this.H / 2 / this.v.ty, far = (c, s) => s * px / Math.hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]) < 34, out = this.flora.write(far), names = Object.keys(out); let n = 0; for (const k of names) n += out[k].n;
    if (n > this.berryRoom) { this.berryInst?.destroy(); this.berryRoom = Math.ceil(n * 1.5) + 256; this.berryInst = this.buf(this.berryRoom * 112, GPUBufferUsage.VERTEX); } let o = 0; this.grown = {}; for (const k of names) { const q = out[k]; if (!q.n) continue; this.dev.queue.writeBuffer(this.berryInst, o * 112, q.a, 0, q.n * 28); this.grown[k] = [this.berry[k], q.n, o]; o += q.n; }
  }
  drawBerries(pass, shadow) {
    const G = this.grown, p = this.p; if (!G || !Object.keys(G).length) return; pass.setVertexBuffer(0, this.berryV); pass.setVertexBuffer(1, this.berryInst); pass.setIndexBuffer(this.berryI, 'uint16'); if (!shadow) pass.setBindGroup(1, this.bg2);
    const put = (k, as) => { if (G[k]) { const m = this.berry[as || k]; pass.drawIndexed(m.n, G[k][1], m.i, m.v, G[k][2]); } }; pass.setPipeline(shadow ? p.plantS : p.plant); put('leaf', shadow && 'leafS'); put('leafS'); put('fruit', shadow && 'fruitS'); for (const k of ['petal', 'sepal', 'bract', 'seed']) put(k); if (!shadow) put('stamens'); pass.setPipeline(shadow ? p.stalkS : p.stalk); put('stalk');
  }

  pipelines() {
    const { dev } = this, V = GPUShaderStage.VERTEX, F = GPUShaderStage.FRAGMENT, C = GPUShaderStage.COMPUTE, mod = (code, label) => dev.createShaderModule({ code, label });
    const rd = (binding, visibility, x = {}) => ({ binding, visibility, buffer: { type: 'read-only-storage', ...x } }), tx = (binding, x = {}) => ({ binding, visibility: F, texture: x });
    const l0 = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | F, buffer: {} }, { binding: 1, visibility: F, sampler: {} }, tx(2, { viewDimension: '2d-array' }), tx(3, { viewDimension: '2d-array' }), tx(4), tx(5), tx(6), tx(7), tx(8), { binding: 9, visibility: V | F, texture: {} }, { binding: 10, visibility: V | F, sampler: {} }] }), l1 = dev.createBindGroupLayout({ entries: [rd(0, V), rd(1, V), rd(2, V), rd(3, V), rd(4, V), rd(5, V, { hasDynamicOffset: true })] });
    const T = this.tex; this.bg0 = dev.createBindGroup({ layout: l0, entries: [{ buffer: this.camB }, this.sWrap, T.leafCol, T.leafNor, T.soilCol, T.soilNor, T.soilHgt, T.stoneCol, T.stoneNor, T.dug, this.sLin].map((resource, binding) => ({ binding, resource })) });
    this.bg1 = dev.createBindGroup({ layout: l1, entries: [this.inst, this.phys.leaf, this.prev, this.vert, this.luv].map((buffer, binding) => ({ binding, resource: { buffer } })).concat({ binding: 5, resource: { buffer: this.list, size: ROOM * 4 } }) });
    const lay1 = dev.createPipelineLayout({ bindGroupLayouts: [l0, l1] }), lay0 = dev.createPipelineLayout({ bindGroupLayouts: [l0] }), sm = mod(SURFACE, 'surface'), targets = [{ format: 'rgba8unorm-srgb' }, { format: 'rgb10a2unorm' }, { format: 'rg16float' }], ds = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' }, dsS = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 1, depthBiasSlopeScale: 1.6 };
    const thingB = [{ arrayStride: 20, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'float16x2' }] }, { arrayStride: 36, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x3' }, { shaderLocation: 4, offset: 12, format: 'float32x3' }, { shaderLocation: 5, offset: 24, format: 'snorm16x4' }, { shaderLocation: 6, offset: 32, format: 'uint32' }] }], soilB = [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }] }];
    const P = this.p = {}, jobs = [], ren = (k, layout, vs, fs, buffers, constants) => jobs.push(dev.createRenderPipelineAsync({ label: k, layout, vertex: { module: sm, entryPoint: vs, buffers, constants }, ...(fs ? { fragment: { module: sm, entryPoint: fs, targets } } : {}), primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: fs ? ds : dsS }).then((p) => { P[k] = p; }));
    this.lods.forEach((l, i) => { const c = { LV: l.LV, LO: l.LO, LU: l.LU }; ren('leaf' + i, lay1, 'leafV', 'leafF', [], c); if (i) ren('leafS' + i, lay1, 'leafS', null, [], c); });
    ren('soil', lay0, 'soilV', 'soilF', soilB); ren('soilS', lay0, 'soilS', null, soilB.map((b) => ({ ...b, attributes: b.attributes.slice(0, 1) }))); ren('thing', lay0, 'thingV', 'thingF', thingB); ren('thingS', lay0, 'thingS', null, thingB);
    const clodBuf = [thingB[0], { arrayStride: 48, stepMode: 'instance', attributes: [...thingB[1].attributes, { shaderLocation: 7, offset: 36, format: 'float32x3' }] }]; ren('clod', lay0, 'clodV', 'clodF', clodBuf); ren('clodS', lay0, 'clodS', null, clodBuf);
    const l2 = dev.createBindGroupLayout({ entries: [tx(6), tx(7), tx(8)] }), lay2 = dev.createPipelineLayout({ bindGroupLayouts: [l0, l2] }), pm = mod(PLANT, 'plant'), f4 = (shaderLocation, i) => ({ shaderLocation, offset: i * 16, format: 'float32x4' }), partB = [thingB[0], { arrayStride: 112, stepMode: 'instance', attributes: [f4(3, 0), f4(4, 1), f4(5, 2), f4(6, 3), f4(7, 4), f4(8, 5), f4(9, 6)] }], stalkB = [thingB[0], { arrayStride: 112, stepMode: 'instance', attributes: [f4(3, 0), f4(4, 1), f4(5, 2), f4(6, 3), f4(7, 4), f4(8, 5)] }];
    this.bg2 = dev.createBindGroup({ layout: l2, entries: [T.greenCol, T.greenNor, T.skinNor].map((resource, i) => ({ binding: 6 + i, resource })) });
    for (const [k, vs, fs, buffers] of [['plant', 'plantV', 1, partB], ['plantS', 'plantS', 0, partB], ['stalk', 'stalkV', 1, stalkB], ['stalkS', 'stalkS', 0, stalkB]]) jobs.push(dev.createRenderPipelineAsync({ label: k, layout: fs ? lay2 : lay0, vertex: { module: pm, entryPoint: vs, buffers }, ...(fs ? { fragment: { module: pm, entryPoint: 'plantF', targets } } : {}), primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: fs ? ds : dsS }).then((p) => { P[k] = p; }));
    const l3 = dev.createBindGroupLayout({ entries: [{ binding: 6, visibility: GPUShaderStage.VERTEX, buffer: {} }] }), lay3 = dev.createPipelineLayout({ bindGroupLayouts: [l0, l3] }), gm = mod(GRASS, 'grass'), bladeL = [{ arrayStride: 32, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x4' }] }]; this.bg3 = dev.createBindGroup({ layout: l3, entries: [{ binding: 6, resource: { buffer: this.tuftB } }] });
    for (const [k, vs, fs] of [['grass', 'grassV', 1], ['grassS', 'grassS', 0]]) jobs.push(dev.createRenderPipelineAsync({ label: k, layout: lay3, vertex: { module: gm, entryPoint: vs, buffers: bladeL }, ...(fs ? { fragment: { module: gm, entryPoint: 'grassF', targets } } : {}), primitive: { topology: 'triangle-strip', cullMode: 'none' }, depthStencil: fs ? ds : dsS }).then((p) => { P[k] = p; }));
    const com = (k, code, constants) => { const m = typeof code === 'string' ? mod(code, k) : code; jobs.push(dev.createComputePipelineAsync({ label: k, layout: 'auto', compute: { module: m, entryPoint: k, constants } }).then((p) => { P[k] = p; })); return m; };
    const lc = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: C, buffer: {} }, rd(1, C), rd(2, C), { binding: 3, visibility: C, buffer: { type: 'storage' } }, { binding: 4, visibility: C, buffer: { type: 'storage' } }, { binding: 5, visibility: C, buffer: {} }, { binding: 6, visibility: C, buffer: { type: 'storage' } }, { binding: 7, visibility: C, texture: {} }] }), cm = mod(CULL, 'cull');
    for (const k of ['cull', 'keep']) jobs.push(dev.createComputePipelineAsync({ label: k, layout: dev.createPipelineLayout({ bindGroupLayouts: [lc] }), compute: { module: cm, entryPoint: k } }).then((p) => { P[k] = p; }));
    this.bgC = dev.createBindGroup({ layout: lc, entries: [this.camB, this.inst, this.phys.leaf, this.list, this.draw, this.room, this.prev].map((buffer, binding) => ({ binding, resource: { buffer } })).concat({ binding: 7, resource: T.dug }) });
    com('bounce', BOUNCE); com('light', LIGHT); com('gather', GATHER); const lm = com('smear', LENS); com('blur', lm, { TAPS: 40 }); com('fill', lm);
    const sh = mod(SHOW, 'show'); jobs.push(dev.createRenderPipelineAsync({ label: 'show', layout: 'auto', vertex: { module: sh, entryPoint: 'full' }, fragment: { module: sh, entryPoint: 'show', targets: [{ format: this.fmt }] } }).then((p) => { P.show = p; }));
    this.ready = Promise.all([...jobs, this.phys.ready]);
    if (dev.features.has('timestamp-query')) { this.q = dev.createQuerySet({ type: 'timestamp', count: 16 }); this.qb = dev.createBuffer({ size: 128, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }); this.qr = dev.createBuffer({ size: 128, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); this.gpuMs = 0; }
  }

  /* how many leaves lie here: each amount is its own litter that settled by itself, so nothing hangs in the air */
  setLeaves(n) { const a = this.arr('liscie_' + n); this.n = n; this.dev.queue.writeBuffer(this.inst, 0, a); this.flora.clear(); this.earth.reset(); this.phys.reset(a); this.fresh = true; this.wake(true); }
  scatter() { this.flora.clear(); this.earth.reset(); this.phys.reset(this.arr('liscie_' + this.n)); this.fresh = true; this.wake(true); }
  wake(shadow) { this.still = 0; this.asleep = false; if (shadow) this.shadowOld = true; }

  resize(w, h, scale) {
    const c = this.canvas; w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h)); const W = Math.max(64, Math.round(w * scale)), H = Math.max(64, Math.round(h * scale)); if (c.width === w && c.height === h && this.W === W && this.H === H) return;
    c.width = w; c.height = h; this.W = W; this.H = H; const { dev } = this, U = GPUTextureUsage; for (const t of this.rt || []) t.destroy(); this.rt = [];
    const t = (format, x = 1, usage = U.TEXTURE_BINDING | U.STORAGE_BINDING) => { const r = dev.createTexture({ size: [Math.ceil(W / x), Math.ceil(H / x)], format, usage }); this.rt.push(r); return r.createView(); }, A = U.TEXTURE_BINDING | U.RENDER_ATTACHMENT;
    const r = this.r = { col: t('rgba8unorm-srgb', 1, A), nr: t('rgb10a2unorm', 1, A), vel: t('rg16float', 1, A), depth: t('depth32float', 1, A), gi: t(HDR, 2), lit: t(HDR), h: [t(HDR), t(HDR)], a: t(HDR), b: t(HDR), c: t(HDR) };
    this.shadowMap(); this.groups(); this.hist = false; this.wake(true);
  }
  shadowMap() { const n = this.look.shadow; if (this.sm?.n === n) return; this.sm?.t.destroy(); const t = this.dev.createTexture({ size: [n, n], format: 'depth32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }); this.sm = { n, t, v: t.createView() }; }
  groups() {
    const { dev, r, p } = this, g = (k, list) => dev.createBindGroup({ layout: p[k].getBindGroupLayout(0), entries: Object.entries(list).map(([b, v]) => ({ binding: +b, resource: v })) }), cam = { buffer: this.camB }, L = this.sLin;
    this.g = { bounce: [0, 1].map((i) => g('bounce', { 0: cam, 1: r.depth, 2: r.nr, 3: r.h[i], 4: r.vel, 5: L, 6: r.gi })), light: g('light', { 0: cam, 1: r.depth, 2: r.col, 3: r.nr, 4: r.gi, 5: this.sm.v, 6: this.sCmp, 7: r.lit }), gather: [0, 1].map((i) => g('gather', { 0: cam, 1: r.depth, 2: r.lit, 3: r.h[i], 4: r.vel, 5: L, 6: r.h[1 - i] })),
      smear: [0, 1].map((i) => g('smear', { 0: cam, 1: r.h[i], 3: r.vel, 4: r.a })), blur: [r.h[0], r.h[1], r.a].map((s) => g('blur', { 0: cam, 1: s, 2: r.depth, 4: r.b })), fill: g('fill', { 0: cam, 1: r.b, 4: r.c }), show: [r.h[0], r.h[1], r.a, r.c].map((s) => g('show', { 0: cam, 1: s, 2: L })) };
  }

  /* where the camera stands; also answers the ray under a point of the screen */
  aim(eye, at, fov, aspect) { const f = norm(sub(at, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), ty = Math.tan(fov * Math.PI / 360), tx = ty * aspect; this.v = { eye, f, r, u, tx, ty }; }
  ray(x, y) { const { f, r, u, tx, ty } = this.v; return add(f, add(mul(r, x * tx), mul(u, y * ty))); }
  proj(v, jx, jy) { const n = 0.05, { eye, f, r, u, tx, ty } = v, row = [[...mul(r, 1 / tx)], [...mul(u, 1 / ty)]].map((a, i) => [a[0] + f[0] * (i ? jy : jx), a[1] + f[1] * (i ? jy : jx), a[2] + f[2] * (i ? jy : jx)]), m = new Float32Array(16), w = -dot(f, eye); for (let k = 0; k < 3; k++) { m[k * 4] = row[0][k]; m[k * 4 + 1] = row[1][k]; m[k * 4 + 3] = f[k]; } m[12] = -dot(row[0], eye); m[13] = -dot(row[1], eye); m[14] = n; m[15] = w; return m; }

  sunBox() {
    const { v, sm } = this, U = norm(cross([0, 1, 0], SUN)), W = cross(SUN, U), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const x of [-1.06, 1.06]) for (const y of [-1.06, 1.06]) for (const pl of [this.earth.ever.b < 0 ? -0.5 : -1.7, 1.7]) { const d = this.ray(x, y); let t = (pl - v.eye[1]) / d[1]; if (!(t > 0) || t > FAR) t = FAR; if (pl > v.eye[1]) t = 0.5; const p = add(v.eye, mul(d, t)); [U, W, SUN].forEach((a, i) => { const k = dot(a, p); lo[i] = Math.min(lo[i], k); hi[i] = Math.max(hi[i], k); }); }
    const sx = hi[0] - lo[0] + 0.8, sy = hi[1] - lo[1] + 0.8, tx = sx / sm.n, ty = sy / sm.n, cx = Math.round((lo[0] + hi[0]) / 2 / tx) * tx, cy = Math.round((lo[1] + hi[1]) / 2 / ty) * ty, top = hi[2] + 6, dz = top - lo[2] + 2, m = new Float32Array(16);
    for (let k = 0; k < 3; k++) { m[k * 4] = U[k] * 2 / sx; m[k * 4 + 1] = W[k] * 2 / sy; m[k * 4 + 2] = -SUN[k] / dz; } m[12] = -cx * 2 / sx; m[13] = -cy * 2 / sy; m[14] = top / dz; m[15] = 1; this.light = { m, box: [sx, sy, dz, Math.max(tx, ty)] };
  }

  seen() {   // (things the camera sees, sorted out on the processor: there are few)
    const { v, head, things: T, thingF: F, seenU } = this, q = Math.hypot(1, v.tx), qy = Math.hypot(1, v.ty), inside = (x, y, z, r) => { const d = [x - v.eye[0], y - v.eye[1], z - v.eye[2]], w = dot(d, v.f); return w > -r && Math.abs(dot(d, v.r)) < w * v.tx + r * q && Math.abs(dot(d, v.u)) < w * v.ty + r * qy; };
    let o = 0; this.parts = []; const near = head._mech.blisko, mid = head._mech.srednio, fine = this.H / 2 / v.ty, big = (k) => 0.34 * F[k + 3] * fine > 58 * dot([F[k] - v.eye[0], F[k + 1] - v.eye[1], F[k + 2] - v.eye[2]], v.f);
    const put = (g, mesh, want) => { const a = o; for (let i = g.o; i < g.o + g.n; i++) { const k = i * 9; if ((want && !want(k)) || !inside(F[k], F[k + 1], F[k + 2], Math.max(F[k + 3], F[k + 5]) * ((T[k + 8] & 255) === 3 ? 0.42 : 1))) continue; for (let j = 0; j < 9; j++) seenU[o * 9 + j] = T[k + j]; o++; } if (o > a) this.parts.push([head._siatki[mesh], o - a, a]); };
    for (const g of head._rzeczy) { const m = near.indexOf(g.s); if (m < 0) put(g, g.s); else { put(g, g.s, big); put(g, mid[m], (k) => !big(k)); } }   // (moss gets its finest mesh only from close up)
    if (o) this.dev.queue.writeBuffer(this.thingSeen, 0, seenU, 0, o * 9); this.strewn = this.chunks.filter((c) => inside(c.x, 0, c.z, 1.1));
  }

  /* one frame. s: dt, sub (sub-steps of physics), broom {a, b, v, r, on}, focus, ring {p, n, r, k}, moved (the camera did), post (only the lens or the ring changed) */
  frame(s) {
    const earth = this.earth, alive = earth.busy || this.flora.busy || this.grown && Object.keys(this.grown).length > 0 && !this.flora.list.length && !this.flora.loose.length; if (this.lost || !this.r || this.asleep && !s.post && !s.moved && !s.broom.on && !alive && !(s.spots && s.spots.length && !this.phys.probing)) return false;
    const { dev, r, p, g, look } = this, enc = dev.createCommandEncoder(), q = dev.queue, cones = this.flora.growing ? this.flora.cones() : null, run = this.phys.awake > 0 || s.broom.on || !!cones || !!earth.stir; earth.send(q, this.dugT, this.ground.tex); if (earth.laid) { for (const k of earth.laid) q.writeBuffer(this.thingAll, k * 4, this.things, k, 9); earth.laid = null; this.shadowOld = true; }
    if (s.moved || run || alive || this.fresh) { this.still = 0; this.asleep = false; } const resting = this.still >= REST;
    const time = this.q && !this.qBusy && !resting; const names = []; const ts = (name) => { if (!time || (!this.prof && names.length)) return {}; const i = names.push(name); return { timestampWrites: { querySet: this.q, beginningOfPassWriteIndex: i === 1 ? 0 : undefined, ...(this.prof ? { endOfPassWriteIndex: i + 1 } : {}) } }; };   // (how long the card takes: the whole frame, or every pass when prof is on)
    if (!resting) this.frameNo++; const f = this.frameNo, j = (f % 64) + 1, jx = (halton(j, 2) - 0.5) * 2 / this.W, jy = (halton(j, 3) - 0.5) * 2 / this.H, cam = this.cam;
    if (s.moved || !this.light || this.shadowOld) { this.sunBox(); this.seen(); }
    if (!resting) { cam.set(this.proj(this.v, jx, jy), 0); const now = this.proj(this.v, 0, 0); cam.set(now, 16); cam.set(this.was && !this.fresh ? this.was : now, 32); this.was = now; cam.set(this.light.m, 48); const { eye, f: fw, r: ri, u, tx, ty } = this.v; cam.set([...eye, 0.05, ...fw, f % 4096, ...mul(ri, tx), tx, ...mul(u, ty), ty, ...SUN, 0.030, ...this.light.box], 64); cam.set([this.W, this.H, 1 / this.W, 1 / this.H, jx, jy, look.pleat, 0], 88); }
    cam.set([look.lens, s.focus, this.H / (2 * this.v.ty), this.H / 1080 * 22], 96); cam.set([this.still, this.hist ? 1 : 0, look.shutter * Math.min(1, (1 / 60) / Math.max(s.dt, 1e-3) * 1.2), 0], 100); cam.set([look.sun, look.sky, look.bounce, 0, 0.62, 0.60, 0.58, look.haze], 104);
    cam.set([...s.ring.p, s.ring.r, ...s.ring.n, s.ring.k, look.exposure, look.contrast, look.saturation, this.canvas.height, look.near, look.mid, look.steps, 1.5], 112); cam.set(this.flora.tw, 128); cam[132] = this.tech || 0; cam[133] = Math.round(this.W / 2); q.writeBuffer(this.camB, 0, cam);

    this.phys.probe(enc, s.spots);
    if (!resting) {
      this.strawberries(); this.clods(); q.writeBuffer(this.tuftB, 0, this.grass.state); q.writeBuffer(this.room, 0, new Uint32Array([this.n, MAXDYN + this.nOld + Math.round(this.nFar * look.far), ROOM, 0])); q.writeBuffer(this.draw, 0, new Uint32Array([0, 1, 2, 1, 2].flatMap((l) => [this.lods[l].i, 0, this.lods[l].first, 0, 0])));
      let c = enc.beginComputePass(ts('start')); c.setBindGroup(0, this.bgC); c.setPipeline(p.keep); c.dispatchWorkgroups(Math.ceil(this.n / 64)); c.end();
      if (run && s.sub) this.phys.step(enc, s.sub, s.broom.a, s.broom.b, s.broom.v, s.broom.r, s.broom.on ? 1 : 0, cones || this.flora.cones(), !!cones, earth.stir); earth.stir = null;
      c = enc.beginComputePass(ts('cull')); c.setBindGroup(0, this.bgC); c.setPipeline(p.cull); c.dispatchWorkgroups(Math.ceil((MAXDYN + this.nOld + this.nFar) / 64)); c.end();
      const leaf = (pass, list, lod, pipe) => { pass.setPipeline(pipe); pass.setBindGroup(1, this.bg1, [list * ROOM * 4]); pass.setIndexBuffer(this.leafIx, 'uint16'); pass.drawIndexedIndirect(this.draw, list * 20); }, things = (pass, inst, parts) => { pass.setVertexBuffer(0, this.thingV); pass.setVertexBuffer(1, inst); pass.setIndexBuffer(this.thingI, 'uint16'); for (const [m, n, o] of parts) pass.drawIndexed(m.n, n, m.i, m.v, o); };
      if (s.moved || run || alive || this.shadowOld || this.still < 2) {
        const d = enc.beginRenderPass({ ...ts('shadow'), colorAttachments: [], depthStencilAttachment: { view: this.sm.v, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); d.setBindGroup(0, this.bg0); leaf(d, 3, 1, p.leafS1); leaf(d, 4, 2, p.leafS2);
        d.setPipeline(p.thingS); const M = this.head._siatki, moss = M[M.length - 1]; things(d, this.thingAll, this.head._rzeczy.map((e) => [e.s >= 22 ? moss : M[e.s], e.n, e.o])); d.setPipeline(p.soilS); d.setVertexBuffer(0, this.soilV); d.setIndexBuffer(this.soilI, 'uint32'); d.drawIndexed(this.soilN); this.drawClods(d, true); this.drawBerries(d, true); this.drawGrass(d, true); d.end(); this.shadowOld = false; }
      const at = (view) => ({ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }), m = enc.beginRenderPass({ ...ts('surface'), colorAttachments: [at(r.col), at(r.nr), at(r.vel)], depthStencilAttachment: { view: r.depth, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } }); m.setBindGroup(0, this.bg0);
      for (let l = 0; l < 3; l++) leaf(m, l, l, p['leaf' + l]); this.drawBerries(m, false); this.drawGrass(m, false); m.setPipeline(p.thing); things(m, this.thingSeen, this.parts); m.setVertexBuffer(1, this.crumbs); const gr = this.head._grudy; for (const k of this.strewn) { const b = this.head._siatki[gr[k.m]]; m.drawIndexed(b.n, this.per, b.i, b.v, k.o); } this.drawClods(m, false);
      m.setPipeline(p.soil); m.setVertexBuffer(0, this.soilV); m.setIndexBuffer(this.soilI, 'uint32'); m.drawIndexed(this.soilN); m.end();
      c = enc.beginComputePass(ts('bounce')); const go = (k, b, x = 8) => { c.setPipeline(p[k]); c.setBindGroup(0, b); c.dispatchWorkgroups(Math.ceil(this.W / x), Math.ceil(this.H / x)); }; go('bounce', g.bounce[this.hi || 0], 16); if (this.prof) { c.end(); c = enc.beginComputePass(ts('light')); } go('light', g.light); if (this.prof) { c.end(); c = enc.beginComputePass(ts('gather')); } go('gather', g.gather[this.hi || 0]); c.end(); this.hi = 1 - (this.hi || 0); this.hist = true; this.fresh = false; }
    const c = enc.beginComputePass(ts('lens')), go = (k, b) => { c.setPipeline(p[k]); c.setBindGroup(0, b); c.dispatchWorkgroups(Math.ceil(this.W / 8), Math.ceil(this.H / 8)); }; let src = this.hi;
    if (look.shutter > 0 && this.still < 1 && !this.noSmear) { go('smear', g.smear[src]); src = 2; } if (look.lens > 0) { go('blur', g.blur[src]); go('fill', g.fill); src = 3; } c.end();
    const e = enc.beginRenderPass({ colorAttachments: [{ view: this.ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }], ...(time ? { timestampWrites: { querySet: this.q, endOfPassWriteIndex: 1 } } : {}) }); e.setPipeline(p.show); e.setBindGroup(0, g.show[src]); e.draw(3); e.end();
    if (time) { enc.resolveQuerySet(this.q, 0, 16, this.qb, 0); enc.copyBufferToBuffer(this.qb, 0, this.qr, 0, 128); } q.submit([enc.finish()]); this.phys.listen();
    if (time) { this.qBusy = true; this.qr.mapAsync(GPUMapMode.READ).then(() => { const t = new BigUint64Array(this.qr.getMappedRange().slice(0)), ms = Number(t[1] - t[0]) / 1e6; this.qr.unmap(); this.qBusy = false; if (ms > 0 && ms < 1000) this.gpuMs = ms; if (this.prof) { let a = t[0]; this.passes = Object.fromEntries(names.map((n, i) => { const v = Number(t[i + 2] - a) / 1e6; a = t[i + 2]; return [n, +v.toFixed(2)]; })); } }, () => { this.qBusy = false; }); }
    if (!resting) { this.still++; if (this.still >= REST) this.asleep = true; } return true;
  }
}
