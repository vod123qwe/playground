/* Dissolve: one technique, used by the pieces themselves (Wing Dust). Change it here and every piece gets it. An ES module; three.js comes from the piece.
   A surface turns into loose grains under the pointer, the grains can be pushed about, and they find their way home.
   Works on any surface you can (1) sample points on and (2) describe with a GLSL `vec3 deform(vec3 rest)`.

   const d = createDissolve(THREE, renderer, { side, homes, deform, uniforms, radius, hand });
     side       the grains live in a side × side texture
     homes      Float32Array(side * side * 4): a grain's place on the resting surface + its seed 0..1 (seed < 0: not used)
     deform     GLSL: how the resting surface is bent right now (same function for the solid, the grains and the shadow)
   d.glsl       put it in the solid's shader: `openAt(rest)` > 0 means the surface is gone here and the grains have it
   d.uniforms   give them to every material that uses d.glsl
   d.grain      textures for drawing the grains: tPos.w is 0 at home, .5 landed but still showing, 1..2 loose (how long: 1 just let go, 2 fully changed)
   d.touch(rest | null, live, dt, whole)   where the pointer is on the resting surface, and the same point on the bent one.
                whole: the change runs out from there over the entire surface; otherwise only what is under the brush changes
   d.update(dt)
   d.warm()     optional: await it before the first update, so the graphics card gets ready without holding the page
   d.cfg        may be changed at any time:
                radius the brush, hand how far the hand reaches the grains, scale 1 seen whole, less from close up
                wind how strongly a moving hand takes them along, flow how much they swirl, spread how far they scatter
                speed how fast the change runs over the surface, hold how long they stay loose after the hand leaves (s), back how fast they come home

   One rule keeps the solid and the grains together: both ask openAt() at the RESTING place, so the hole and the grains always match.
   Going back, the grains are called home first and the solid closes over them a moment later. */
export const STROKES = 40;

export function createDissolve(THREE, renderer, opt) {
  const { side, homes, deform, floor = -1e3 } = opt;
  const A = Array.from({ length: STROKES }, () => new THREE.Vector4()), B = Array.from({ length: STROKES }, () => new THREE.Vector4());
  const cfg = { radius: opt.radius ?? .95, wind: 1, flow: 1, spread: 1, speed: 1, hold: .42, back: 1.2, hand: opt.hand ?? .8, reach: opt.reach ?? 13 };
  const uniforms = {
    uA: { value: A }, uB: { value: B }, uN: { value: 0 }, uR: { value: cfg.radius }, uW: { value: new THREE.Vector4(0, 0, 0, -9) }, uWg: { value: -9 },
    ...opt.uniforms,
  };
  const glsl = /* glsl */`
    #define STROKES ${STROKES}
    uniform vec4 uA[STROKES]; uniform vec4 uB[STROKES]; uniform int uN; uniform float uR, uWg; uniform vec4 uW;
    float dhash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float dnoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(mix(dhash(i), dhash(i + vec3(1,0,0)), f.x), mix(dhash(i + vec3(0,1,0)), dhash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(dhash(i + vec3(0,0,1)), dhash(i + vec3(1,0,1)), f.x), mix(dhash(i + vec3(0,1,1)), dhash(i + vec3(1,1,1)), f.x), f.y), f.z); }
    // how much the brush has of this place: x for the solid, y for the grains (theirs lets go first)
    vec2 brushAt(vec3 p) {
      vec2 e = vec2(0.);
      for (int i = 0; i < STROKES; i++) { if (i >= uN) break;
        vec3 a = uA[i].xyz, b = uB[i].xyz - a; float h = clamp(dot(p - a, b) / max(dot(b, b), 1e-6), 0., 1.);
        float f = 1. - length(p - a - b * h) / uR; if (f > 0.) e = max(e, f * vec2(uA[i].w, uB[i].w)); }
      return e; }
    // the edge is not a circle: slow noise bites into it, and single scales hold on a little longer than their neighbours
    float holdAt(vec3 p) { vec3 c = floor(p * 90. + .5), k = floor(p * 26. + .5);
      return .05 + .22 * dnoise(p * 1.5 + 7.) + .09 * dnoise(p * 5.3) + .19 * dhash(c + 41.) + .06 * dhash(k + 17.); }
    // the wave that turns the whole of it: everything nearer to its start than its front is changed
    vec2 openAt(vec3 p) { return max(brushAt(p), clamp((vec2(uW.w, uWg) - length(p - uW.xyz)) / 1.6, 0., 1.)) - holdAt(p); }`;

  /* ---- the grains' own physics, on the graphics card ---- */
  const tex = (data) => { const t = new THREE.DataTexture(data, side, side, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const tHome = tex(homes);
  const rt = () => new THREE.WebGLRenderTarget(side, side, { count: 2, type: opt.half ? THREE.HalfFloatType : THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  let now = rt(), next = rt();
  const sim = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { ...uniforms, tHome: { value: tHome }, tPos: { value: null }, tVel: { value: null }, uDt: { value: 0 }, uT: { value: 0 }, uFirst: { value: 1 }, uFloor: { value: floor },
      uAt: { value: new THREE.Vector3(0, 0, 99) }, uK: { value: 1 }, uHand: { value: .8 }, uGust: { value: new THREE.Vector3() }, uOn: { value: 0 }, uWind: { value: 1 }, uFlow: { value: 1 }, uSpread: { value: 1 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
      precision highp float; precision highp sampler2D;
      layout(location = 0) out vec4 oPos; layout(location = 1) out vec4 oVel;
      uniform sampler2D tHome, tPos, tVel; uniform float uDt, uT, uFirst, uOn, uWind, uFlow, uSpread, uFloor, uK, uHand; uniform vec3 uAt, uGust;
      ${glsl} ${deform}
      vec3 h3(float n) { return fract(sin(vec3(n, n + 1.7, n + 4.1) * vec3(12.9898, 78.233, 37.719)) * 43758.5453); }
      vec3 swirl(vec3 p, float t) {   // a flow with no sources or sinks: dust turns in it instead of piling up
        vec3 q = p * 1.35 + vec3(0., t * .5, t * .3), r = p * 3.1 - vec3(t * .7, 0., t * .4);
        return vec3(sin(q.z) + cos(q.y), sin(q.x) + cos(q.z), sin(q.y) + cos(q.x)) + .5 * vec3(sin(r.z) + cos(r.y), sin(r.x) + cos(r.z), sin(r.y) + cos(r.x)); }
      void main() {
        ivec2 c = ivec2(gl_FragCoord.xy); vec4 H = texelFetch(tHome, c, 0); vec3 home = deform(H.xyz);
        if (uFirst > .5 || H.w < 0.) { oPos = vec4(home, 0.); oVel = vec4(0.); return; }
        vec4 P = texelFetch(tPos, c, 0), V = texelFetch(tVel, c, 0); vec2 open = openAt(H.xyz); vec3 r = h3(H.w * 917.3 + 3.);
        vec3 nrm = normalize(cross(deform(H.xyz + vec3(.02, 0., 0.)) - home, deform(H.xyz + vec3(0., .02, 0.)) - home));
        vec3 p = P.xyz, v = V.xyz; float ph = V.w; bool loose = P.w > .75, want = open.y > 0.;
        if (!loose && want) { loose = true; p = home + nrm * .004; ph = 0.; P.w = 1.;                // it lets go: a small hop and a share of the hand's push
          v = (nrm * (.3 + 1.5 * r.x * r.x) + (r - .5) * .5) * uK * uSpread + uGust * uWind * .12 * r.y; }
        if (!loose) { oPos = vec4(home, open.x > 0. ? .5 : 0.); oVel = vec4(0.); return; }
        // most grains hold the shape, some hang around it, a few float off
        float far = r.z < .84 ? 0. : r.z < .97 ? 1. : 2., age = P.w - 1.;
        vec3 q = p - uAt; float near = exp(-dot(q, q) / (uHand * uHand * .6)) * uOn;
        vec3 air = (swirl(p / uK, uT) * uFlow * (.07 + .09 * far) + vec3(0., 0., .05 * far)) * uK;
        air += uGust * uWind * near * (.55 + .6 * r.x);                                              // the hand takes them along,
        air += (normalize(vec3(q.xy, abs(q.z) * .5 + .1 * uK)) * (.55 + .9 * r.z * r.z) + vec3(-q.y, q.x, 0.) / uHand * 2.6 * uFlow) * near * uHand * uSpread;   // parts them, and they circle it while it rests
        if (want) {
          float drag = mix(3.8, 2.4, r.y), tie = far < .5 ? mix(11., 7., r.x) : far < 1.5 ? 3.2 : .9;   // loose springs: pushed grains swing back past their place
          vec3 rest = home + nrm * (far < .5 ? .07 * r.x * r.x : far < 1.5 ? .06 + .42 * r.x : .3 + 1.5 * r.x) * uSpread * uK;
          v += ((air - v) * drag + (rest - p) * tie) * uDt; age = min(age + uDt * (1.5 + r.y), 1.);
          ph += (2. + 7. * r.x) * min(length(v) * 1.6 + .25, 3.) * uDt * (r.y < .5 ? -1. : 1.);
        } else {                                                                                      // called home: slow start, soft landing
          age = max(age - uDt * (1.3 + .5 * r.y), 0.); vec3 to = home - p; float d = length(to), k = mix(15., 34., r.x);
          v += (to * k - v * 2. * sqrt(k) * .92 + swirl(p, uT) * uFlow * min(d, 1.) * 2.2) * uDt;
          ph = mod(ph + 3.14159, 6.28318) - 3.14159; ph *= exp(-uDt * mix(3.2, 7., clamp(1. - d, 0., 1.)));
          p += to * (1. - exp(-uDt * 11. * clamp(1. - d / .25, 0., 1.)));                              // the surface may be moving: close to home it pulls the grain along
          if (d < .014) { oPos = vec4(home, open.x > 0. ? .5 : 0.); oVel = vec4(0.); return; }
        }
        float sp = length(v); if (sp > 9.) v *= 9. / sp;
        p += v * uDt; if (p.z < uFloor) { p.z = uFloor; v.z = 0.; v.xy *= .9; }
        oPos = vec4(p, 1. + age); oVel = vec4(v, ph);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sim), qScene = new THREE.Scene(), qCam = new THREE.Camera(); quad.frustumCulled = false; qScene.add(quad);
  const grain = { tHome: { value: tHome }, tPos: { value: null }, tVel: { value: null } };
  const step = (dt) => { const s = sim.uniforms; s.tPos.value = now.textures[0]; s.tVel.value = now.textures[1]; s.uDt.value = dt; const old = renderer.getRenderTarget(); renderer.setRenderTarget(next); renderer.render(qScene, qCam); renderer.setRenderTarget(old); [now, next] = [next, now]; s.uFirst.value = 0; };

  /* ---- the strokes ---- */
  let strokes = [], cur = null, T = 0; const at = new THREE.Vector3(), was = new THREE.Vector3(), gust = new THREE.Vector3(), tmp = new THREE.Vector3(); let on = 0, had = false;
  const release = () => { if (cur) { cur.rel = T; cur = null; } };
  const wave = { on: false, solid: -2, grain: -2, left: 0, at: new THREE.Vector3() };
  function touch(rest, live, dt, whole = false) {
    if (!rest) { release(); had = false; wave.on = false; return; }
    if (whole) { release(); if (!wave.on && wave.solid <= -1.9) wave.at.copy(rest); if (!wave.on) wave.grain = Math.max(wave.grain, .1); wave.on = true; wave.left = T; } else wave.on = false;
    if (whole) { /* no brush */ } else if (!cur) { cur = { a: rest.clone(), b: rest.clone(), s: 0, g: 0, born: T, rel: 0 }; strokes.push(cur); }
    else { cur.b.copy(rest); if (cur.a.distanceTo(cur.b) > cfg.radius * .42) { const s = cur.s, g = cur.g; release(); cur = { a: rest.clone(), b: rest.clone(), s: s * .8, g: g * .8, born: T, rel: 0 }; strokes.push(cur); } }
    if (strokes.length > STROKES) strokes.shift();
    if (had && dt > 0) { tmp.copy(live).sub(was).divideScalar(dt); if (tmp.length() > 13) tmp.setLength(13); gust.lerp(tmp, 1 - Math.exp(-dt * 16)); }
    was.copy(live); at.copy(live); had = true;
  }
  const ease = (x, to, k, dt) => to + (x - to) * Math.exp(-k * dt);
  function update(dt) {
    T += dt; if (!had) gust.multiplyScalar(Math.exp(-dt * 5)); else gust.multiplyScalar(Math.exp(-dt * 2.5));
    on = ease(on, had ? 1 : 0, had ? 14 : 5, dt);
    for (const s of strokes) {
      const held = s.rel === 0, age = held ? 0 : T - s.rel, stay = (held ? T : s.rel) - s.born, top = .62 + .38 * Math.min(1, stay / .28);   // a quick swipe leaves a narrower trail than a slow one
      if (held || age < .16) { s.s = ease(s.s, top, 9, dt); s.g = ease(s.g, top, 10, dt); }
      else { if (age > cfg.hold) s.g = Math.max(0, s.g - dt * cfg.back * .8); if (age > cfg.hold + .75) s.s = Math.max(0, s.s - dt * cfg.back * .55); }
    }
    // the wave speeds up as it runs out; on the way back the grains leave first
    const run = (f, k) => k * dt * (6 + 2 * Math.max(f, 0)), home = .8 * cfg.back / 1.2;
    if (wave.on) { wave.grain = Math.min(cfg.reach, wave.grain + run(wave.grain, cfg.speed)); wave.solid = Math.min(cfg.reach, Math.max(wave.solid, wave.grain - .02)); }
    else { if (T - wave.left > cfg.hold * .5) wave.grain = Math.max(-2, wave.grain - run(wave.grain, home)); if (T - wave.left > cfg.hold * .5 + .7) wave.solid = Math.max(-2, wave.solid - run(wave.solid, home)); wave.solid = Math.max(wave.solid, wave.grain); }
    uniforms.uW.value.set(wave.at.x, wave.at.y, wave.at.z, wave.solid); uniforms.uWg.value = wave.grain;
    strokes = strokes.filter((s) => s === cur || s.s > .02);
    strokes.forEach((s, i) => { A[i].set(s.a.x, s.a.y, s.a.z, s.s); B[i].set(s.b.x, s.b.y, s.b.z, s.g); }); uniforms.uN.value = strokes.length; uniforms.uR.value = cfg.radius;
    const u = sim.uniforms; u.uT.value = T; u.uAt.value.copy(at); u.uGust.value.copy(gust); u.uOn.value = on; u.uK.value = cfg.scale ?? 1; u.uHand.value = cfg.hand; u.uWind.value = cfg.wind; u.uFlow.value = cfg.flow; u.uSpread.value = cfg.spread;
    const n = dt > .02 ? 2 : 1; for (let i = 0; i < n; i++) step(dt / n);
    grain.tPos.value = now.textures[0]; grain.tVel.value = now.textures[1];
  }
  // for tests: how many grains are in the air, and how far the farthest one is from its place
  function count() { const n = side * side, p = new Float32Array(n * 4); renderer.readRenderTargetPixels(now, 0, 0, side, side, p, undefined, 0); let air = 0, open = 0, bad = 0; for (let i = 0; i < n; i++) { const w = p[i * 4 + 3]; if (w > .75) air++; else if (w > .25) open++; if (!Number.isFinite(p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2])) bad++; } return { air, open, bad }; }
  // getting the simulation's shader ready without holding the page (await it before the first update)
  const warm = () => { const old = renderer.getRenderTarget(); renderer.setRenderTarget(next); const p = renderer.compileAsync(qScene, qCam); renderer.setRenderTarget(old); return p; };
  return { warm, count, wave, glsl, uniforms, grain, side, cfg, touch, update, get strokes() { return strokes.length; }, gust, dispose() { now.dispose(); next.dispose(); tHome.dispose(); sim.dispose(); } };
}
