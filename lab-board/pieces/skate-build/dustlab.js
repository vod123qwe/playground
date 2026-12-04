// Dust motes, on the real desk. ?tech=dust-motes of the skate piece: the workshop alone (the plant, the leaf shadows on the desk and the wall, the sun
// coming through the window) with a small control panel instead of the build's own interface. Everything here plays with what build.js already has
// (its sun light and the leaf mask, the dust, the key light) through `BUILD.lab`; the normal workshop never loads this file and looks as it did.
//   Dust     the specks (dust.js), and whether they shine only where the sun reaches them (not in a leaf's shadow)
//   Air      the pointer stirs the air (a soft wake in 3D that pushes the near specks and settles), a steady breeze, a hand that sweeps a gust across
//   Sun      time of day (the patch crosses the desk and the wall), azimuth and height, strength, warmth, spread, edge
//   Shadow   leaves (how many, the window frame, how soft, how dark, how they sway), the shadow of things on the desk
//   Rays     light shafts: a soft volume in the air along the sun's beam, cut by the same leaf mask, with slow moving haze
export async function startDustLab({ BUILD, sheet, veil }) {
  const L = BUILD.lab, THREE = L.THREE, { S, sunL, sunCookie, dustFx, world } = L, OPT = sunCookie.userData.opt;
  const Q = new URLSearchParams(location.search), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, RAD = Math.PI / 180;
  const phone = matchMedia("(pointer: coarse)").matches || innerWidth < 700;

  // ---- the sun as numbers: where it is is a direction (azimuth from the room's front, height above the desk) at a fixed distance from the spot it aims at
  const AIM = sunL.target.position.clone(), off0 = sunL.position.clone().sub(AIM), DIST = off0.length();
  const DEF_AZ = Math.atan2(off0.x, off0.z) / RAD, DEF_EL = Math.asin(off0.y / DIST) / RAD, T_DEF = 0.62;
  const KEL = (DEF_EL - 6) / Math.sin(Math.PI * T_DEF);
  const timeAz = (t) => clamp(DEF_AZ + (t - T_DEF) * 150, -80, 85), timeEl = (t) => 6 + KEL * Math.sin(Math.PI * clamp(t, 0, 1));
  const clock = (t) => { const m = Math.round((7 + 12 * t) * 60); return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };

  // ---- the settings. "Workshop" is the room as it has always been (rays off); the others are looks on top of it
  const WORKSHOP = { count: 160, size: 0.0035, speed: 1, drift: 1, opacity: 0.55, soft: 0, shimmer: 0, area: 1, sunlit: false,
    stir: 0.8, wake: 0.22, breeze: 0, breezeDir: 200, settle: 1.4,
    time: T_DEF, az: DEF_AZ, el: DEF_EL, sunI: 4.6, warmth: 0, spread: 0.36, edge: 0.5,
    density: 1, frame: true, leafSoft: 0, leafStrength: 1, swaySpeed: 1, swayAmt: 1, shadowBlur: 4, objShadow: 1,
    rays: false, rayI: 1, rayDensity: 0.5, rayLen: 0.5, rayNoise: 0.5, rayFwd: 0.35 };
  const withTime = (t, o) => ({ time: t, az: timeAz(t), el: timeEl(t), ...o });
  const PRESETS = {
    workshop: { ...WORKSHOP },
    morning: { ...WORKSHOP, ...withTime(0.13, { sunI: 3.9, warmth: -0.15, spread: 0.4, edge: 0.6, leafSoft: 5, count: 280, size: 0.014, soft: 0.45, opacity: 0.9, shimmer: 0.5, area: 1.7, sunlit: true, breeze: 0.25, breezeDir: 20,
      rays: true, rayI: 0.9, rayDensity: 0.55, rayLen: 0.6, rayNoise: 0.55 }) },
    golden: { ...WORKSHOP, ...withTime(0.93, { sunI: 4.8, warmth: 0.75, spread: 0.38, edge: 0.55, leafSoft: 2, count: 320, size: 0.014, soft: 0.5, opacity: 1, shimmer: 0.6, area: 1.7, sunlit: true, breeze: 0.15, breezeDir: 200,
      rays: true, rayI: 0.75, rayDensity: 0.55, rayLen: 0.65, rayNoise: 0.5 }) },
    calm: { ...WORKSHOP, swayAmt: 0, swaySpeed: 1, leafSoft: 7, stir: 0.5, drift: 0.6, speed: 0.6, count: 220, size: 0.010, soft: 0.5, opacity: 0.85, shimmer: 0.3, area: 1.5, sunlit: true, rays: true, rayI: 0.55, rayNoise: 0.25, rayDensity: 0.45 },
    volumetric: { ...WORKSHOP, count: 360, size: 0.014, speed: 1.4, drift: 2, soft: 0.6, opacity: 1, shimmer: 0.55, area: 1.8, sunlit: true, leafSoft: 3, sunI: 4.8,
      rays: true, rayI: 0.95, rayDensity: 0.7, rayLen: 0.55, rayNoise: 0.6, rayFwd: 0.45 },
  };
  const cfg = { ...WORKSHOP }; let cur = "workshop";
  const pr = (Q.get("preset") || "").toLowerCase(); if (PRESETS[pr]) { Object.assign(cfg, PRESETS[pr]); cur = pr; }
  for (const k of Object.keys(WORKSHOP)) if (Q.has(k)) cfg[k] = typeof WORKSHOP[k] === "boolean" ? Q.get(k) !== "0" : +Q.get(k);
  if (Q.has("time") && !Q.has("az")) { cfg.az = timeAz(cfg.time); cfg.el = timeEl(cfg.time); }

  // ---- the light's mask, seen from the dust: a small copy of it, so each speck knows if a leaf shades it
  const MR = 64, mc = document.createElement("canvas"); mc.width = mc.height = MR; const mg = mc.getContext("2d", { willReadFrequently: true }); let mask = new Uint8Array(MR * MR).fill(255);
  OPT.onDraw = (out) => { mg.drawImage(out, 0, 0, MR, MR); const d = mg.getImageData(0, 0, MR, MR).data; for (let i = 0; i < MR * MR; i++) mask[i] = d[i * 4]; };
  const SM = new THREE.Matrix4(), camP = new THREE.Vector3(), sunP = new THREE.Vector3();
  const hg = (cs, g) => (1 - g * g) / Math.pow(Math.max(0.05, 1 + g * g - 2 * g * cs), 1.5);        // how much light a speck sends back to the eye: more when looking toward the sun
  const litFn = (x, y, z) => {
    const e = SM.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (w <= 0.05) return 0.07;
    const u = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w, v = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w, r = Math.hypot(u - 0.5, v - 0.5) * 2; if (r >= 1) return 0.07;
    const edge = 1 - clamp((r - (1 - cfg.edge)) / Math.max(0.05, cfg.edge)), px = Math.min(MR - 1, Math.max(0, Math.floor(u * MR))), py = Math.min(MR - 1, Math.max(0, Math.floor((1 - v) * MR))), c = mask[py * MR + px] / 255;
    let dx = x - sunP.x, dy = y - sunP.y, dz = z - sunP.z, il = 1 / Math.hypot(dx, dy, dz), ex = camP.x - x, ey = camP.y - y, ez = camP.z - z, ie = 1 / Math.hypot(ex, ey, ez);
    const ph = lerp(1, hg((dx * ex + dy * ey + dz * ez) * il * ie, cfg.rayFwd), 0.8);
    return 0.07 + 1.8 * c * c * edge * ph;
  };

  // ---- the shaft: a box of air round the desk, marched along each view ray; every sample is lit by the sun's own mask (so the leaves stripe it),
  // thickened near the desk, stirred by a slow noise, and brighter looking toward the sun. It stops at the desk and the wall (the box is made to).
  const BMIN = new THREE.Vector3(-2.3, L.TOP, L.WALL_Z + 0.004), BMAX = new THREE.Vector3(2.3, L.TOP + 1.8, 1.6);
  const U = { uMap: { value: sunCookie }, uShadowM: { value: SM }, uSunPos: { value: sunP }, uBMin: { value: BMIN }, uBMax: { value: BMAX }, uColor: { value: new THREE.Color("#ffd09a") }, uInt: { value: 1 }, uDensity: { value: 0.5 },
    uK: { value: 0.1 }, uNoise: { value: 0.5 }, uG: { value: 0.35 }, uPen: { value: 0.5 }, uTime: { value: 0 }, uDrift: { value: new THREE.Vector3() }, uSteps: { value: 18 } };
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(BMAX.x - BMIN.x, BMAX.y - BMIN.y, BMAX.z - BMIN.z).translate((BMAX.x + BMIN.x) / 2, (BMAX.y + BMIN.y) / 2, (BMAX.z + BMIN.z) / 2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `precision highp float; varying vec3 vW;
      uniform sampler2D uMap; uniform mat4 uShadowM; uniform vec3 uSunPos, uBMin, uBMax, uColor, uDrift; uniform float uInt, uDensity, uK, uNoise, uG, uPen, uTime; uniform int uSteps;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        vec3 ro = cameraPosition, rd = normalize(vW - ro), inv = 1.0 / rd, t0 = (uBMin - ro) * inv, t1 = (uBMax - ro) * inv, tmn = min(t0, t1), tmx = max(t0, t1);
        float tn = max(max(tmn.x, tmn.y), max(tmn.z, 0.0)), tf = min(min(tmx.x, tmx.y), tmx.z); if (tf <= tn) discard;
        float dts = (tf - tn) / float(uSteps), jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), tc = tn + dts * jit, acc = 0.0;
        for (int i = 0; i < 32; i++) { if (i >= uSteps) break;
          vec3 p = ro + rd * tc; tc += dts;
          vec4 sp = uShadowM * vec4(p, 1.0); if (sp.w <= 0.05) continue;
          vec2 uv = sp.xy / sp.w; float r = length(uv - 0.5) * 2.0; if (r >= 1.0) continue;
          float edge = 1.0 - smoothstep(1.0 - uPen, 1.0, r), c = dot(texture2D(uMap, uv).rgb, vec3(0.3333)); c = smoothstep(0.25, 0.95, c); c = c * c * (1.0 - 0.4 * r);
          float fade = exp(-uK * sp.w);
          vec3 q = p * 2.2 + uDrift + vec3(uTime * 0.035, uTime * 0.02, uTime * -0.03);
          float nz = mix(1.0, (vn(q) * 0.65 + vn(q * 2.3 + 7.0) * 0.35) * 2.0, uNoise);
          vec3 d1 = vec3(min(p.x - uBMin.x, uBMax.x - p.x), uBMax.y - p.y, uBMax.z - p.z); float bf = smoothstep(0.0, 0.4, min(d1.x, min(d1.y, d1.z)));
          float haze = 1.0 + 1.1 * exp(-(p.y - uBMin.y) * 2.2);
          vec3 ld = normalize(p - uSunPos); float cs = dot(ld, -rd), ph = mix(1.0, (1.0 - uG * uG) / pow(max(0.05, 1.0 + uG * uG - 2.0 * uG * cs), 1.5), 0.8);
          acc += c * edge * fade * nz * haze * bf * ph; }
        gl_FragColor = vec4(uColor * (acc * dts * uDensity * uInt * 2.4), 1.0);
      }` }));
  shaft.renderOrder = 8; shaft.frustumCulled = false; shaft.visible = false; shaft.name = "sunShaft"; world.add(shaft);

  // ---- apply: from the settings to the room
  const warm = { cool: new THREE.Color("#fff1e2"), base: new THREE.Color("#ffd09a"), hot: new THREE.Color("#ff9a4d") }, sunC = new THREE.Color(), tmpC = new THREE.Color();
  let sunDirty = true, lastObj = null;
  const apply = () => {
    dustFx.set({ count: cfg.count, size: cfg.size, speed: cfg.speed, drift: cfg.drift, opacity: cfg.opacity, soft: cfg.soft, shimmer: cfg.shimmer, drag: cfg.settle, litFn: cfg.sunlit ? litFn : null });
    dustFx.setArea(cfg.area);
    OPT.custom = true; OPT.amp = cfg.swayAmt; OPT.speed = cfg.swaySpeed; OPT.density = cfg.density; OPT.frame = cfg.frame; OPT.blur = cfg.leafSoft; OPT.strength = cfg.leafStrength; OPT.dirty = true;
    const w = cfg.warmth; sunC.copy(warm.base).lerp(w < 0 ? warm.cool : warm.hot, Math.abs(w));
    sunL.color.copy(sunC); sunL.intensity = cfg.sunI; sunL.angle = cfg.spread; sunL.penumbra = cfg.edge; sunL.shadow.radius = cfg.shadowBlur; if ("intensity" in sunL.shadow) sunL.shadow.intensity = cfg.objShadow;
    const az = cfg.az * RAD, el = clamp(cfg.el, 3, 78) * RAD;
    sunL.position.set(AIM.x + DIST * Math.sin(az) * Math.cos(el), AIM.y + DIST * Math.sin(el), AIM.z + DIST * Math.cos(az) * Math.cos(el));
    sunL.updateMatrixWorld(true); sunL.target.updateMatrixWorld(true); sunL.shadow.updateMatrices(sunL); SM.copy(sunL.shadow.matrix); sunP.copy(sunL.position);
    const R = L.getReal && L.getReal(); if (R && R.setMood && lastObj !== cfg.objShadow) { lastObj = cfg.objShadow; R.setMood({ ...L.MOOD, shadowI: L.MOOD.shadowI * cfg.objShadow }); }
    shaft.visible = cfg.rays; U.uColor.value.copy(sunC).lerp(tmpC.set("#ffffff"), 0.25); U.uInt.value = cfg.rayI; U.uDensity.value = cfg.rayDensity; U.uK.value = (1 - cfg.rayLen) * 0.5; U.uNoise.value = cfg.rayNoise; U.uG.value = cfg.rayFwd; U.uPen.value = Math.max(0.08, cfg.edge);
    S.shadowNow = true; sunDirty = false;
  };

  // ---- the air: the pointer's place in the room (at the depth the camera looks at), what it moved this frame, a hand that sweeps across
  const ndc = new THREE.Vector2(0, 0), prev = new THREE.Vector2(0, 0); let moved = false, wave = null, T = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), tgt = new THREE.Vector3();
  const at = (n, cam, d) => { A.set(n.x, n.y, 0.5).unproject(cam).sub(cam.position).normalize(); return A.multiplyScalar(d).add(cam.position); };
  const onMove = (e) => { if (e.target && e.target.closest && e.target.closest(".dl")) return; ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); moved = true; S.look.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5); };
  addEventListener("pointermove", onMove, { passive: true });
  const pad = document.querySelector(".bpad"); if (pad) pad.style.pointerEvents = "none";
  sheet.style.touchAction = "none";
  const wake = (n0, n1, cam, d, r, k) => { const p0 = at(n0, cam, d).clone(), p1 = at(n1, cam, d); const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z, m = Math.hypot(dx, dy, dz); if (m < 1e-5) return;
    const f = Math.min(1, 0.09 / m); dustFx.stir((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2, dx * f, dy * f, dz * f, r, k); };
  const doWave = () => { wave = { t: 0 }; };
  const view = { zoom: Q.has("zoom") ? +Q.get("zoom") : 1.12, px: Q.has("px") ? +Q.get("px") : 0.5, py: Q.has("py") ? +Q.get("py") : 0.1 };
  const tiers = ["fast", "balanced", "full"]; let tier = Q.get("quality") || (phone ? "fast" : (S.tier || "balanced")); if (!tiers.includes(tier)) tier = "balanced";
  const STEPS = { fast: 10, balanced: 18, full: 28 };
  const setTier = (t) => { tier = t; BUILD.setTier(t); U.uSteps.value = STEPS[t]; S.shadowNow = true; sync(); };

  S.hook = (dt) => {
    T += dt; const asp = innerWidth / Math.max(1, innerHeight); view.k = asp < 1 ? 1 : clamp(1.78 / asp, 1, 1.45); view.sx = asp < 1 ? 0.15 : 1; const cam = L.getCam(); dustFx.points.visible = true; steamOn();
    S.zoom = view.zoom * (view.k || 1) * (innerWidth / Math.max(1, innerHeight) < 1 ? 0.62 : 1); S.pan.set(view.px * (view.sx == null ? 1 : view.sx), view.py);
    if (S.step !== "bolts") S.step = "bolts";
    camP.copy(cam.position); tgt.set(L.camG.tx, L.camG.ty, L.camG.tz); const d = camP.distanceTo(tgt);
    if (cfg.stir > 0 && moved) wake(prev, ndc, cam, d, cfg.wake, 3.6 * cfg.stir);
    prev.copy(ndc); moved = false;
    if (wave) { wave.t += dt; const u = wave.t / 1.7; if (u >= 1) wave = null; else { const e = (x) => x * x * (3 - 2 * x), n0 = new THREE.Vector2(lerp(-1.2, 1.2, e(Math.max(0, u - 0.03))), 0.05 + 0.12 * Math.sin(Math.max(0, u - 0.03) * 9)), n1 = new THREE.Vector2(lerp(-1.2, 1.2, e(u)), 0.05 + 0.12 * Math.sin(u * 9));
      wake(n0, n1, cam, d, cfg.wake * 2, 4); } }
    const b = cfg.breezeDir * RAD; dustFx.set({ breeze: cfg.breeze > 0 ? { x: Math.cos(b), y: 0.05, z: Math.sin(b), k: cfg.breeze * 0.1 } : null });
    U.uTime.value = T; U.uDrift.value.set(Math.cos(b) * T * 0.06 * cfg.breeze, 0, Math.sin(b) * T * 0.06 * cfg.breeze);
    if (sunDirty) apply();
  };
  const steamOn = () => { for (const sp of L.steam) sp.visible = tier !== "fast"; };
  BUILD.setTier(tier); U.uSteps.value = STEPS[tier];

  // ---- the panel
  const css = document.createElement("style"); css.textContent = `
    body.tech-dust-motes .bmsg, body.tech-dust-motes .bfx, body.tech-dust-motes .bring, body.tech-dust-motes .bvers, body.tech-dust-motes .ghud { display: none !important; }
    .dl { --paper: #f4f3ef; --ink: #1d1d1b; --ink-2: rgba(29,29,27,.62); --muted: rgba(29,29,27,.42); --line: rgba(29,29,27,.14); --mono: "JetBrains Mono", ui-monospace, Menlo, monospace; --ease: cubic-bezier(.22,.61,.36,1);
      position: fixed; right: 14px; bottom: 14px; z-index: 80; width: 220px; max-height: calc(100% - 28px); display: flex; flex-direction: column; padding: 12px 14px; border-radius: 14px; background: rgba(244,243,239,.92); color: var(--ink);
      backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 1px 0 rgba(255,255,255,.5) inset, 0 8px 30px rgba(0,0,0,.28); transition: transform .35s var(--ease); font-family: Geist, system-ui, sans-serif; }
    .dl * { box-sizing: border-box; } .dl.shut { transform: translateY(calc(100% - 36px)); } .dl.shut .dl-b { opacity: 0; pointer-events: none; } .dl-b { display: flex; flex-direction: column; min-height: 0; transition: opacity .2s; }
    .dl h1 { margin: 0 0 8px; font: 500 10px/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--ink-2); display: flex; justify-content: space-between; align-items: center; }
    .dl h1 button { all: unset; cursor: pointer; font: inherit; color: var(--muted); padding: 4px 0 4px 8px; } .dl h1 button:hover { color: var(--ink); }
    .dl-tabs { display: flex; gap: 2px; margin: 0 0 6px; padding: 2px; border-radius: 9px; background: rgba(29,29,27,.07); }
    .dl-tabs button { all: unset; cursor: pointer; flex: 1; text-align: center; padding: 6px 0; border-radius: 7px; font: 500 9px/1 var(--mono); letter-spacing: .06em; text-transform: uppercase; color: var(--ink-2); }
    .dl-tabs button[aria-selected=true] { background: var(--paper); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,.14); }
    .dl-rows { overflow: auto; min-height: 0; margin: 0 -6px; padding: 0 6px; scrollbar-width: thin; }
    .dl-r { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 0 8px; padding: 2px 0; }
    .dl-r label { font: 400 10px/1 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--ink-2); }
    .dl-r output { font: 400 10px/1 var(--mono); color: var(--muted); min-width: 34px; text-align: right; }
    .dl-r input[type=range] { grid-column: 1 / -1; width: 100%; margin: 3px 0 0; height: 14px; -webkit-appearance: none; appearance: none; background: none; }
    .dl-r input[type=range]::-webkit-slider-runnable-track { height: 2px; background: var(--line); border-radius: 2px; } .dl-r input[type=range]::-moz-range-track { height: 2px; background: var(--line); border-radius: 2px; }
    .dl-r input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; margin-top: -5px; border-radius: 50%; background: var(--ink); border: 0; }
    .dl-r input[type=range]::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; background: var(--ink); border: 0; }
    .dl input:focus-visible, .dl button:focus-visible { outline: 2px solid #f07d2c; outline-offset: 2px; border-radius: 4px; }
    .dl-s { display: flex; align-items: center; justify-content: space-between; padding: 7px 0 3px; } .dl-s label { font: 400 10px/1 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--ink-2); }
    .dl-s button { all: unset; cursor: pointer; width: 30px; height: 17px; border-radius: 9px; background: var(--line); position: relative; transition: background .2s; }
    .dl-s button::after { content: ""; position: absolute; left: 2px; top: 2px; width: 13px; height: 13px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: transform .2s var(--ease); }
    .dl-s button[aria-pressed=true] { background: var(--ink); } .dl-s button[aria-pressed=true]::after { transform: translateX(13px); }
    .dl-g { display: flex; gap: 4px; padding: 6px 0 2px; flex-wrap: wrap; }
    .dl-g button, .dl-acts button { all: unset; cursor: pointer; text-align: center; white-space: nowrap; padding: 7px 8px; border-radius: 8px; font: 500 9px/1 var(--mono); letter-spacing: .07em; text-transform: uppercase; color: var(--ink); background: rgba(29,29,27,.07); transition: background .15s; }
    .dl-g button:hover, .dl-acts button:hover { background: rgba(29,29,27,.13); } .dl-g button[aria-pressed=true] { background: var(--ink); color: var(--paper); }
    .dl-q { padding: 6px 0 0; } .dl-q > label { font: 400 10px/1 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--ink-2); }
    .dl-pre { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
    .dl-acts { display: flex; gap: 6px; margin-top: 8px; } .dl-acts button { flex: 1; } .dl-acts .pri { flex: 1.7; background: var(--ink); color: var(--paper); } .dl-acts .pri:hover { background: #000; }
    .dl-json { display: none; margin-top: 8px; width: 100%; height: 86px; resize: none; border: 1px solid var(--line); border-radius: 8px; background: #fff; padding: 6px; font: 400 9px/1.3 var(--mono); color: var(--ink); } .dl-json.on { display: block; }
    .dl-toast { position: fixed; left: 50%; bottom: 22px; z-index: 81; transform: translate(-50%, 12px); padding: 8px 12px; border-radius: 8px; background: rgba(244,243,239,.94); font: 500 10px/1 "JetBrains Mono", monospace; letter-spacing: .08em; text-transform: uppercase; color: #1d1d1b; opacity: 0; pointer-events: none; transition: opacity .25s, transform .25s; }
    .dl-toast.on { opacity: 1; transform: translate(-50%, 0); }
    .dl-hint { position: fixed; left: 16px; top: 14px; z-index: 70; margin: 0; font: 400 10px/1 "JetBrains Mono", monospace; letter-spacing: .1em; text-transform: uppercase; color: rgba(255,238,214,.55); pointer-events: none; text-shadow: 0 1px 6px rgba(0,0,0,.5); }
    body.bare .dl, body.bare .dl-hint, body.bare .dl-toast { display: none; }
    @media (max-width: 640px) { .dl { left: 10px; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom)); width: auto; max-height: 58%; } .dl-hint { left: 12px; top: 12px; } }
    @media (prefers-reduced-motion: reduce) { .dl, .dl-toast, .dl-s button::after { transition: none; } }`;
  document.head.appendChild(css); if (Q.has("bare")) document.body.classList.add("bare");

  const f2 = (d, u = "") => (v) => (+v).toFixed(d) + u;
  const TABS = {
    dust: ["Dust", [["count", "Count", 20, 600, 1, (v) => String(Math.round(v))], ["size", "Size", 0.002, 0.03, 0.0005, f2(4)], ["speed", "Rise", 0, 4, 0.05, f2(2, "×")], ["drift", "Drift", 0, 6, 0.1, f2(1, "×")],
      ["opacity", "Brightness", 0.1, 1.5, 0.02, f2(2)], ["soft", "Softness", 0, 1, 0.01, f2(2)], ["shimmer", "Shimmer", 0, 1, 0.01, f2(2)], ["area", "Area", 0.6, 2.4, 0.05, f2(2, "×")], ["sunlit", "Lit by the sun", "switch"], ["quality", "Quality"]]],
    air: ["Air", [["stir", "Stir", 0, 2, 0.05, f2(2)], ["wake", "Wake size", 0.08, 0.5, 0.01, f2(2)], ["breeze", "Breeze", 0, 1, 0.01, f2(2)], ["breezeDir", "Direction", 0, 360, 1, (v) => Math.round(v) + "°"], ["settle", "Settle", 0.3, 4, 0.05, f2(2)], ["wave", "Wave hand"]]],
    sun: ["Sun", [["time", "Time of day", 0, 1, 0.005, clock], ["az", "Azimuth", -80, 85, 1, (v) => Math.round(v) + "°"], ["el", "Height", 4, 76, 1, (v) => Math.round(v) + "°"], ["sunI", "Strength", 0, 9, 0.1, f2(1)],
      ["warmth", "Warmth", -1, 1, 0.01, (v) => (v > 0 ? "+" : "") + (+v).toFixed(2)], ["spread", "Spread", 0.15, 0.6, 0.01, f2(2)], ["edge", "Edge", 0.05, 1, 0.01, f2(2)]]],
    shadow: ["Shadow", [["density", "Leaves", 0, 1.4, 0.02, f2(2)], ["frame", "Window frame", "switch"], ["leafSoft", "Softness", 0, 16, 0.5, f2(1, "px")], ["leafStrength", "Darkness", 0, 1, 0.01, f2(2)], ["swaySpeed", "Sway speed", 0, 3, 0.05, f2(2, "×")],
      ["swayAmt", "Sway amount", 0, 2.5, 0.05, f2(2, "×")], ["shadowBlur", "Object blur", 0, 14, 0.5, f2(1)], ["objShadow", "Object shadows", 0, 1, 0.02, f2(2)]]],
    rays: ["Rays", [["rays", "Light shafts", "switch"], ["rayI", "Intensity", 0, 3, 0.05, f2(2)], ["rayDensity", "Density", 0.05, 1.5, 0.01, f2(2)], ["rayLen", "Length", 0, 1, 0.01, f2(2)], ["rayNoise", "Noise", 0, 1, 0.01, f2(2)], ["rayFwd", "Forward glow", 0, 0.8, 0.01, f2(2)]]],
  };
  const hint = document.createElement("p"); hint.className = "dl-hint"; hint.textContent = "Dust motes · move the pointer"; document.body.appendChild(hint);
  const panel = document.createElement("aside"); panel.className = "dl"; panel.setAttribute("aria-label", "Dust motes controls");
  panel.innerHTML = `<h1><span>Dust motes</span><button type="button" class="dl-shut" aria-expanded="true">Hide</button></h1><div class="dl-b"><div class="dl-tabs" role="tablist"></div><div class="dl-rows"></div>
    <div class="dl-pre"><div class="dl-g" role="group" aria-label="Presets"></div></div><div class="dl-acts"><button type="button" data-a="reset">Reset</button><button type="button" class="pri" data-a="copy">Copy config</button></div>
    <textarea class="dl-json" readonly aria-label="Config JSON: select and copy"></textarea></div>`;
  document.body.appendChild(panel);
  const toastEl = document.createElement("div"); toastEl.className = "dl-toast"; toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite"); document.body.appendChild(toastEl);
  let tt = 0; const say = (m) => { toastEl.textContent = m; toastEl.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove("on"), 1700); };
  const tabsEl = panel.querySelector(".dl-tabs"), rowsEl = panel.querySelector(".dl-rows"), jsonEl = panel.querySelector(".dl-json"), gEl = panel.querySelector(".dl-g");
  let tab = Q.get("tab") && TABS[Q.get("tab")] ? Q.get("tab") : "dust";
  tabsEl.innerHTML = Object.entries(TABS).map(([k, [n]]) => `<button type="button" role="tab" data-t="${k}" aria-selected="${k === tab}">${n}</button>`).join("");
  gEl.innerHTML = [["workshop", "Workshop"], ["morning", "Morning"], ["golden", "Golden hour"], ["calm", "Calm"], ["volumetric", "Volumetric"]].map(([k, n]) => `<button type="button" data-p="${k}" aria-pressed="false">${n}</button>`).join("");
  const build = () => {
    rowsEl.innerHTML = TABS[tab][1].map((r) => { const [k, n, a, b, s] = r;
      if (k === "quality") return `<div class="dl-q"><label>Quality</label><div class="dl-g">${tiers.map((t) => `<button type="button" data-q="${t}" aria-pressed="${t === tier}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}</div></div>`;
      if (k === "wave") return `<div class="dl-g"><button type="button" data-w="1">${n}</button></div>`;
      if (a === "switch") return `<div class="dl-s"><label for="dl_${k}">${n}</label><button type="button" id="dl_${k}" role="switch" aria-pressed="${!!cfg[k]}" data-sw="${k}"></button></div>`;
      return `<div class="dl-r"><label for="dl_${k}">${n}</label><output id="dlo_${k}"></output><input type="range" id="dl_${k}" min="${a}" max="${b}" step="${s}" data-k="${k}"></div>`; }).join("");
    sync();
  };
  const sync = () => {
    for (const r of TABS[tab][1]) { const [k, , a, , , f] = r; if (a === "switch" || k === "quality" || k === "wave") continue; const el = document.getElementById("dl_" + k); if (el) { el.value = cfg[k]; document.getElementById("dlo_" + k).textContent = f(+cfg[k]); } }
    rowsEl.querySelectorAll("[data-sw]").forEach((b) => b.setAttribute("aria-pressed", String(!!cfg[b.dataset.sw]))); rowsEl.querySelectorAll("[data-q]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.q === tier)));
    gEl.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === cur)));
  };
  const fmtOf = (k) => { for (const t of Object.values(TABS)) for (const r of t[1]) if (r[0] === k) return r[5]; };
  tabsEl.addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (!b) return; tab = b.dataset.t; tabsEl.querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", String(x === b))); build(); });
  rowsEl.addEventListener("input", (e) => { const k = e.target.dataset.k; if (!k) return; cfg[k] = +e.target.value; document.getElementById("dlo_" + k).textContent = fmtOf(k)(cfg[k]); cur = "";
    if (k === "time") { cfg.az = timeAz(cfg.time); cfg.el = timeEl(cfg.time); }
    apply(); gEl.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", "false")); });
  rowsEl.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.sw) { cfg[b.dataset.sw] = !cfg[b.dataset.sw]; cur = ""; apply(); sync(); } else if (b.dataset.q) setTier(b.dataset.q); else if (b.dataset.w) doWave(); });
  const preset = (k) => { Object.assign(cfg, PRESETS[k]); cur = k; lastObj = null; apply(); sync(); jsonEl.classList.remove("on"); };
  gEl.addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) preset(b.dataset.p); });
  const configText = () => { const r = (v) => (typeof v === "number" ? +v.toFixed(4) : v), o = {}; for (const k of Object.keys(WORKSHOP)) o[k] = r(cfg[k]);
    return JSON.stringify({ preset: cur || "custom", quality: tier, ...o, sunPosition: sunL.position.toArray().map((v) => +v.toFixed(3)), sunTarget: AIM.toArray().map((v) => +v.toFixed(3)) }, null, 2); };
  panel.querySelector(".dl-acts").addEventListener("click", async (e) => { const b = e.target.closest("[data-a]"); if (!b) return;
    if (b.dataset.a === "reset") { preset("workshop"); say("Back to the workshop"); return; }
    const t = configText(); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (_) {}
    if (!ok) { const ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0;left:0;top:0"; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand("copy"); } catch (_) {} ta.remove(); }
    if (ok) { say("Config copied"); jsonEl.classList.remove("on"); } else { jsonEl.value = t; jsonEl.classList.add("on"); jsonEl.focus(); jsonEl.select(); say("Copy blocked: select the text"); } });
  const shut = panel.querySelector(".dl-shut");
  shut.addEventListener("click", () => { const s = panel.classList.toggle("shut"); shut.textContent = s ? "Show" : "Hide"; shut.setAttribute("aria-expanded", String(!s)); });
  if (phone || Q.has("shut")) shut.click();
  build(); apply(); setTier(tier);

  // ---- ready: let the dust have been rising a while, then lift the veil
  for (let i = 0; i < 90; i++) { dustFx.update(1 / 30, -3 + i / 30); }
  for (let k = 0; k < 20; k++) BUILD.update(1 / 30);
  await new Promise((r) => setTimeout(r, 80));
  veil.classList.add("gone"); setTimeout(() => veil.remove(), 500);
  window.__dustLab = { dust: dustFx, cfg, apply, preset, setTier, wave: doWave, PRESETS, view, uniforms: U, shaft, tab: (k) => { tab = k; tabsEl.querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", String(x.dataset.t === k))); build(); }, configText };
  window.__techReady = true; window.__techMs = Math.round(performance.now());
}
