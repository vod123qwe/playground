// Skate Anatomy · the realistic look and the switch between looks.
// Real: PBR materials (dyed maple plies on the rails, a printed graphic under a gloss coat, grip with grit, polished aluminium,
// urethane), a seamless studio (HDRI light + a key light that casts soft shadows on an endless floor), a perspective camera.
// The switch: both looks rendered at once and composited. "form" (default): the lines light up and, part by part, the drawing
// materialises into the real thing while the flat drawing deepens into perspective. "lens": a liquid lens grows from the board.
// "burn" (to the real look only): a kickflip while the drawing burns away.
import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);

export function createReal({ renderer, scene, fx, root, techCam, LIST, wheelMats, sheet }) {
  const R = { mode: "tech", busy: false, variant: "form", cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 60) };
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // ---- the studio: an endless floor that fades into the backdrop, soft HDRI light, one key light with soft shadows
  const BG = new THREE.Color("#e7e4de");
  const studio = new THREE.Group(); studio.visible = false; scene.add(studio);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: BG, roughness: 0.92 }));
  floor.position.y = -0.0956; floor.receiveShadow = true; studio.add(floor);
  const key = new THREE.DirectionalLight("#fff6ea", 2.4); key.position.set(-0.9, 1.6, 0.8); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.002;
  Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 0.1, far: 5 }); studio.add(key, key.target);
  const keyBase = key.position.clone();
  // the key light's shadow: in the studio a 1.4 m square round the board (x only, as before); with ext (the game) it follows x, y and z and
  // covers 2 x ext metres, the light 30 m off along its own direction (it covered 1.4 m at z = 0: in the City and on the Hill nothing cast a shadow)
  const keyDir = keyBase.clone().normalize(); let shExt = 0;
  R.followShadow = (x, z = 0, y = 0, ext = 0) => {
    if (ext) { key.position.set(x + keyDir.x * 30, y + keyDir.y * 30, z + keyDir.z * 30); key.target.position.set(x, y, z); }
    else { key.position.set(keyBase.x + x, keyBase.y, keyBase.z); key.target.position.set(x, 0, 0); }
    key.target.updateMatrixWorld();
    if (ext !== shExt) { shExt = ext; const e = ext || 0.7; Object.assign(key.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: ext ? 1 : 0.1, far: ext ? 70 : 5 }); key.shadow.camera.updateProjectionMatrix();
      key.shadow.bias = ext ? -0.0006 : -0.0004; key.shadow.normalBias = ext ? 0.03 : 0.002; key.shadow.radius = ext ? 3 : 6; }
  };
  const fill = new THREE.DirectionalLight("#dfe8ff", 0.5); fill.position.set(1, 0.6, -0.6); studio.add(fill);
  const fog = new THREE.Fog(BG, 2.2, 7.5);
  let envTex = null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  new RGBELoader().load("../../shared/skate-assets/hdri/studio_small_09_2k.hdr", (t) => { envTex = pmrem.fromEquirectangular(t).texture; t.dispose(); });

  // ---- textures: plywood (CC0 Poly Haven), grip grit (generated), the deck graphic (generated, or the user's image later)
  const tl = new THREE.TextureLoader();
  const ply = tl.load("../../shared/skate-assets/tex/plywood_diff_2k.jpg"); ply.colorSpace = THREE.SRGBColorSpace;
  const plyN = tl.load("../../shared/skate-assets/tex/plywood_nor_gl_2k.jpg"), plyR = tl.load("../../shared/skate-assets/tex/plywood_rough_2k.jpg");
  for (const t of [ply, plyN, plyR]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  function gritTex() {
    const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"), d = g.createImageData(512, 512);
    for (let i = 0; i < d.data.length; i += 4) { const h = Math.random(); const nx = 128 + (Math.random() - 0.5) * 230 * h, ny = 128 + (Math.random() - 0.5) * 230 * h; d.data.set([nx, ny, 255, 255], i); }
    g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function gritRough() {
    const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"), d = g.createImageData(512, 512);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() < 0.035 ? 60 : 225 + Math.random() * 30; d.data.set([v, v, v, 255], i); }
    g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  const grit = gritTex(), gritR = gritRough();
  function defaultGraphic() {   // a neutral print: colour blocks and the drawing's own title, nothing branded
    const c = document.createElement("canvas"); c.width = 2048; c.height = 540; const g = c.getContext("2d");
    g.fillStyle = "#efe9dc"; g.fillRect(0, 0, 2048, 540);
    g.fillStyle = "#d9412b"; g.beginPath(); g.moveTo(0, 540); g.lineTo(900, 0); g.lineTo(1300, 0); g.lineTo(400, 540); g.fill();
    g.fillStyle = "#1d1d1b"; g.beginPath(); g.moveTo(1180, 540); g.lineTo(2048, 60); g.lineTo(2048, 330); g.lineTo(1600, 540); g.fill();
    g.fillStyle = "#f2c230"; g.beginPath(); g.arc(1560, 210, 120, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#1d1d1b"; g.font = "600 150px 'JetBrains Mono', monospace"; g.textBaseline = "middle"; g.fillText("FIG 004", 230, 270);
    g.font = "500 34px 'JetBrains Mono', monospace"; g.fillText("SKATE ANATOMY · 8.25 × 32.1", 238, 380);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  R.graphic = defaultGraphic();

  // ---- materials
  const PLIES = ["#ead3ae", "#c9452c", "#e7cda4", "#2b2a28", "#e3c89c", "#d9583a", "#efd9b6"].map((c) => new THREE.Color(c));
  const mats = {};
  function planarUV(geo, sx, sz, ox, oz) {   // the deck and the grip have no UVs: project them from above (length → u, width → v)
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + ox) / sx; uv[i * 2 + 1] = (p.getZ(i) + oz) / sz; }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  function deckMat() {
    const m = new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: ply, normalMap: plyN, roughnessMap: plyR, roughness: 0.62, clearcoat: 0.0, normalScale: new THREE.Vector2(0.6, 0.6) });
    m.userData.u = { uGraphic: { value: R.graphic }, uPlies: { value: PLIES } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, m.userData.u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vPly; varying vec3 vObjN; varying vec2 vDeckUv;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPly = color.r; vObjN = normal; vDeckUv = vec2((position.x + 0.4033) / 0.8166, (position.z + 0.1048) / 0.2096);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vPly; varying vec3 vObjN; varying vec2 vDeckUv; uniform sampler2D uGraphic; uniform vec3 uPlies[7];\nfloat qBottom;")
        .replace("#include <map_fragment>", /* glsl */`#include <map_fragment>
          qBottom = smoothstep(.75, .95, vPly) * smoothstep(-.35, -.7, vObjN.y);
          float qp = clamp(vPly, 0., .999) * 7.; int qi = int(floor(qp));
          vec3 plyCol = uPlies[qi] * (.82 + .18 * diffuseColor.r / max(diffuseColor.g, .01) * .6);
          float seam = smoothstep(.0, .08, fract(qp)) * smoothstep(1., .92, fract(qp));
          vec3 rail = plyCol * (.75 + .25 * seam) * (.85 + .3 * diffuseColor.rgb) * mix(vec3(1.), diffuse, .85);
          vec4 art = texture2D(uGraphic, vec2(1. - vDeckUv.x, 1. - vDeckUv.y));   // read from below: mirrored back
          vec3 woodFace = diffuseColor.rgb * vec3(1.12, 1.05, .92);
          vec3 bottom = mix(woodFace, art.rgb, art.a * .96);
          float qTop = smoothstep(.25, .08, vPly) * smoothstep(.35, .7, vObjN.y);
          vec3 top = clamp(woodFace * (uPlies[0] / vec3(.925, .84, .69)), 0., 1.);
          diffuseColor.rgb = mix(mix(rail, top, qTop), bottom, qBottom);`)
        .replace("#include <color_fragment>", "")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .32, qBottom);");
    };
    m.vertexColors = true;    // the ply depth rides in the colour attribute; it is read above, never multiplied in
    return m;
  }
  function std(o) { return new THREE.MeshPhysicalMaterial(o); }
  const GRAIN = { rubber: [1400, 0.05, 0.12], cast: [2310, 0.06, 0.4], steel: [3280, 0.12, 0.23] };     /* tuned by Jarek in the Surface panel, 01.12 */     /* quiet: a soft grain, no glitter */
  const grainK = { value: 1 }; R.setGrain = (on) => { grainK.value = on ? 1 : 0; };
  const GRAINU = {}; for (const k in GRAIN) GRAINU[k] = { value: new THREE.Vector3(...GRAIN[k]) };
  R.grainDefaults = JSON.parse(JSON.stringify(GRAIN));
  R.getGrain = () => Object.fromEntries(Object.entries(GRAINU).map(([k, u]) => [k, u.value.toArray().map((v) => +v.toFixed(4))]));
  R.setGrainValue = (kind, i, v) => { if (GRAINU[kind]) GRAINU[kind].value.setComponent(i, v); };     /* the surface detail switch in the display panel */     /* frequency per metre, roughness swing, bump */
  function addGrain(m, kind) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGrain = GRAINU[kind]; sh.uniforms.uGrainK = grainK;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrainP;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGrainP = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vGrainP; uniform vec3 uGrain; uniform float uGrainK; float gH = .5; float gFade = 0.;
        float gHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float gNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(gHash(i), gHash(i + vec3(1., 0., 0.)), f.x), mix(gHash(i + vec3(0., 1., 0.)), gHash(i + vec3(1., 1., 0.)), f.x), f.y),
                     mix(mix(gHash(i + vec3(0., 0., 1.)), gHash(i + vec3(1., 0., 1.)), f.x), mix(gHash(i + vec3(0., 1., 1.)), gHash(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        {
          vec3 gp = vGrainP * uGrain.x;
          gH = gNoise(gp) * .65 + gNoise(gp * 2.3 + 7.1) * .35;
          gFade = (1. - smoothstep(.1, .4, length(fwidth(gp)))) * uGrainK;
          roughnessFactor = clamp(roughnessFactor + (gH - .5) * uGrain.y * gFade, .03, 1.);
        }`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        if (gFade > .001) {
          vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition));
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec2 dh = vec2(dFdx(gH), dFdy(gH)) * uGrain.z * gFade;
          vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
          normal = normalize(abs(det) * normal - grad);
        }`);
    };
    m.customProgramCacheKey = () => "grain-" + kind;
    m.needsUpdate = true;
    return m;
  }
  function build() {
    mats.grip = std({ color: "#141415", roughness: 0.95, normalMap: grit, normalScale: new THREE.Vector2(1.4, 1.4), roughnessMap: gritR, sheen: 0.4, sheenColor: new THREE.Color("#3a3a3c"), sheenRoughness: 0.6 });
    mats.alu = std({ color: "#c9ccd1", metalness: 1, roughness: 0.3, clearcoat: 0.2 });
    mats.steel = std({ color: "#b9bcc1", metalness: 1, roughness: 0.25 });
    mats.blackSteel = std({ color: "#232326", metalness: 0.8, roughness: 0.38 });
    mats.bushing = std({ color: "#e9a93a", roughness: 0.55, sheen: 0.3 });
    mats.pivot = std({ color: "#d8582f", roughness: 0.5 });
    mats.riser = std({ color: "#151516", roughness: 0.7 });
    mats.bearing = std({ color: "#9fa3a8", metalness: 1, roughness: 0.22 });
    mats.deck = deckMat();
    mats.hanger = mats.alu.clone(); mats.baseplate = mats.alu.clone();
    addGrain(mats.hanger, "cast"); addGrain(mats.baseplate, "cast"); addGrain(mats.steel, "steel"); addGrain(mats.bearing, "steel");      // each can take its own finish
    const REAL = { deck: mats.deck, grip: mats.grip, hanger: mats.hanger, baseplate: mats.baseplate, axle: mats.steel, kingpin: mats.steel, kingpin_nut: mats.steel,
      washer_top: mats.steel, washer_bottom: mats.steel, bushing_top: mats.bushing, bushing_bottom: mats.bushing, pivot_cup: mats.pivot, riser: mats.riser,
      bolt: mats.blackSteel, nut: mats.steel, axle_nut: mats.steel, washer_in: mats.steel, washer_out: mats.steel, bearing_in: mats.bearing, bearing_out: mats.bearing, spacer: mats.steel };
    for (const i of LIST) {
      i.realMat = REAL[i.key] || null;
      i.obj.castShadow = true; i.obj.receiveShadow = true;
      if (i.key === "deck") planarUV(i.obj.geometry, 0.27, 0.07, 0.4033, 0.1048);
      if (i.key === "grip") planarUV(i.obj.geometry, 0.06, 0.06, 0.4033, 0.1048);
    }
    R.mats = mats;
  }
  R.setGraphic = (tex) => { R.graphic = tex; mats.deck.userData.u.uGraphic.value = tex; };
  R.deckMatFor = (tex) => { const m = deckMat(); m.userData.u.uGraphic.value = tex; m.userData.u.uPlies.value = mats.deck.userData.u.uPlies.value; m.color.copy(mats.deck.color); return m; };
  // the configurator's handles
  R.setPlies = (cs) => { mats.deck.userData.u.uPlies.value = cs.map((c) => new THREE.Color(c)); };
  R.setWood = (tint) => mats.deck.color.set(tint);
  R.setGrip = (c) => mats.grip.color.set(c);
  // the grip's pattern is drawn over the whole top (its UVs run in 6 cm tiles for the grit, so the picture is stretched back to the deck)
  R.setGripTex = (tex) => {
    if (tex) { tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.repeat.set(0.06 / 0.8166, 0.06 / 0.2096); tex.offset.set(0, 0); }
    if (mats.grip.map !== (tex || null)) { mats.grip.map = tex || null; mats.grip.needsUpdate = true; }
  };
  R.setBearing = (c, metal, rough) => { mats.bearing.color.set(c); mats.bearing.metalness = metal; mats.bearing.roughness = rough; };
  R.setHardware = (c, metal, rough) => { mats.blackSteel.color.set(c); mats.blackSteel.metalness = metal; mats.blackSteel.roughness = rough; };
  let noseMat = null;
  R.setNoseBolt = (c) => {     /* one bolt in another colour, on the nose side: how skaters tell nose from tail */
    const i = LIST.find((x) => x.key === "bolt" && x.truck === "F" && x.idx === 1) || LIST.find((x) => x.key === "bolt"); if (!i) return;
    if (c) { if (!noseMat) noseMat = std({ metalness: 0.5, roughness: 0.35 }); noseMat.color.set(c); i.realMat = noseMat; } else i.realMat = mats.blackSteel;
  };
  R.setBushing = (c) => mats.bushing.color.set(c);
  R.setFinish = (part, f) => { const m = mats[part]; m.color.set(f.color); m.metalness = f.metal; m.roughness = f.rough; };
  R.prepDeckGeo = (i) => { if (i.key === "deck") planarUV(i.obj.geometry, 0.27, 0.07, 0.4033, 0.1048); if (i.key === "grip") planarUV(i.obj.geometry, 0.06, 0.06, 0.4033, 0.1048); };

  // ---- two looks of one scene: swap materials, lines, lights and background for each pass
  const helpers = [];
  function look(which) {
    const real = which === "real";
    for (const i of LIST) {
      if (real) {
        i._tm = i.obj.material;
        if (i.key === "wheel" || i.key === "wheel_conical") {
          // its own copy for the real look: one material used in both looks would recompile its shader every frame (fog, env)
          const src = wheelMats[i.name]; if (!i.realWheel) i.realWheel = addGrain(src.clone(), "rubber");
          i.realWheel.color.copy(src.color); i.realWheel.roughness = src.roughness; i.obj.material = i.realWheel;
        } else i.obj.material = i.realMat || i._tm;
      }
      else if (i._tm) { i.obj.material = i._tm; i._tm = null; }
      for (const c of i.obj.children) c.visible = !real;          // the outline hull and the crease lines are the drawing
    }
    studio.visible = real;
    scene.background = real ? BG : null; scene.fog = real ? fog : null; scene.environment = real ? envTex : null;
    scene.traverse((o) => { if (o.isLight && !studio.children.includes(o) && !o.userData.keep) o.visible = !real; });      /* a light marked keep (the workshop's sun) is the room's own */
    renderer.toneMapping = real ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; renderer.toneMappingExposure = real ? 1.0 : 1;
  }

  // ---- the real look is seen through exactly the drawing's camera (the same flat projection): switching looks never changes
  // the board's size or proportions, only what it is made of
  // (a mode may ask for a camera with perspective instead: the same view, from as far as shows the same height at the target)
  R.orthoCam = R.cam; R.persp = new THREE.PerspectiveCamera(30, 1, 0.02, 40);
  R.setPerspective = (on) => { R.cam = on ? R.persp : R.orthoCam; };
  function syncCam() {
    const c = R.cam;
    if (c.isPerspectiveCamera) {
      const hh = (techCam.top - techCam.bottom) / 2 / (techCam.zoom || 1), dir = techCam.position.clone().sub(R.target).normalize();
      c.aspect = (techCam.right - techCam.left) / Math.max(1e-6, techCam.top - techCam.bottom); c.near = R.camNear || 0.02; c.far = R.camFar || 40;
      c.position.copy(R.target).addScaledVector(dir, hh / Math.tan(THREE.MathUtils.degToRad(c.fov / 2))); c.quaternion.copy(techCam.quaternion); c.updateProjectionMatrix(); c.updateMatrixWorld();
    } else {
      for (const k of ["left", "right", "top", "bottom", "near", "far", "zoom"]) c[k] = techCam[k];
      if (R.orthoNear != null) { c.near = R.orthoNear; c.far = R.orthoFar; }      // a wide map seen from high up (the game's map picker): deeper than the studio's 40 m
      c.updateProjectionMatrix(); c.position.copy(techCam.position); c.quaternion.copy(techCam.quaternion); c.updateMatrixWorld();
    }
    const d = techCam.position.distanceTo(R.target); fog.near = d + (R.fogNear || 0.6); fog.far = d + (R.fogFar || 4.5);   // the fog only fades the far floor
  }
  const mood0 = { key: key.color.clone(), ki: key.intensity, fill: fill.color.clone(), fi: fill.intensity, bg: BG.clone(), floor: floor.material.color.clone() };
  R.mood = null;
  R.setMood = (m) => {
    R.mood = m || null;
    key.color.copy(m && m.key ? new THREE.Color(m.key) : mood0.key); key.intensity = m && m.ki != null ? m.ki : mood0.ki;
    fill.color.copy(m && m.fill ? new THREE.Color(m.fill) : mood0.fill); fill.intensity = m && m.fi != null ? m.fi : mood0.fi;
    floor.material.color.copy(m && m.floor ? new THREE.Color(m.floor) : mood0.floor);
    if (scene.background && scene.background.isColor) scene.background.copy(m && m.bg ? new THREE.Color(m.bg) : mood0.bg); fog.color.copy(m && m.bg ? new THREE.Color(m.bg) : mood0.bg);
    scene.environmentIntensity = m && m.env != null ? m.env : 1;
    const ext = m && m.shadow ? m.shadow : 0.7; Object.assign(key.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, far: m && m.shadow ? 8 : 5 }); key.shadow.camera.updateProjectionMatrix();
    key.shadow.radius = m && m.shadowSoft != null ? m.shadowSoft : 6;
    if ("intensity" in key.shadow) key.shadow.intensity = m && m.shadowI != null ? m.shadowI : 1;
  };
  R.target = new THREE.Vector3();
  R.setKeyShadowSize = (n) => { if (key.shadow.mapSize.x === n) return; key.shadow.mapSize.set(n, n); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } };
  R.shadowFrame = (draw) => { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = !!draw; };      /* the shadows only when something moved */
  R.shadowAuto = () => { renderer.shadowMap.autoUpdate = true; };
  R.viewCam = () => (R.mode === "real" ? R.cam : techCam);

  // ---- render targets and the compositing pass for the switch
  const rtOpts = { type: THREE.HalfFloatType, samples: 4 };
  let rtA = new THREE.WebGLRenderTarget(4, 4, rtOpts), rtB = new THREE.WebGLRenderTarget(4, 4, rtOpts);
  const comp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
    uniforms: { tA: { value: rtA.texture }, tB: { value: rtB.texture }, tM: { value: null }, uBlue: { value: 0 }, uInkC: { value: new THREE.Vector3(.114, .114, .106) }, uBeam: { value: new THREE.Vector3(.2, .38, 1.) }, uP: { value: 0 }, uKind: { value: 0 }, uO: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) },
      uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uToReal: { value: 1 }, uTime: { value: 0 }, uR: { value: 40 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: /* glsl */`
      uniform sampler2D tA, tB, tM; uniform float uBlue; uniform vec3 uInkC, uBeam; uniform float uP, uKind, uDpr, uToReal, uTime, uR; uniform vec2 uO, uDir, uRes; varying vec2 vUv;
      vec3 RRT(vec3 v) { vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .4329510) + .238081; return a / b; }
      vec3 aces(vec3 c) { const mat3 I = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777));
        const mat3 O = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602)); c *= 1. / .6; return clamp(O * RRT(I * c), 0., 1.); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p *= 2.03; a *= .5; } return s; }
      vec2 uvOf(vec2 px) { return vec2(px.x / uRes.x, 1. - px.y / uRes.y); }
      vec3 paperAt(vec2 px) {                    // the sheet with its 16 / 80 px grid, as the page draws it
        float g1 = step(fract(px.x / 16.), 1. / 16.) + step(fract(px.y / 16.), 1. / 16.), g2 = step(fract(px.x / 80.), 1. / 80.) + step(fract(px.y / 80.), 1. / 80.);
        if (uBlue > .5) return vec3(.11, .29, .54) + vec3(.05, .06, .08) * min(g1, 1.) + vec3(.05, .06, .08) * min(g2, 1.);
        return vec3(.957, .953, .937) * (1. - .05 * min(g1, 1.) - .035 * min(g2, 1.));
      }
      vec3 techAt(vec2 px) { vec4 a = texture2D(tA, uvOf(px)); return mix(paperAt(px), srgb(a.rgb / max(a.a, 1e-4)), a.a); }
      vec3 realAt(vec2 px) { return srgb(aces(texture2D(tB, uvOf(px)).rgb)); }
      vec3 lookAt(vec2 px, float isReal) { return isReal > .5 ? realAt(px) : techAt(px); }
      float inkAt(vec2 px) { vec4 a = texture2D(tA, uvOf(px)); vec3 c = srgb(a.rgb / max(a.a, 1e-4)); float l = dot(c, vec3(.299, .587, .114));
        return a.a * clamp((uBlue > .5 ? l - .72 : .62 - l) * 3., 0., 1.); }
      #define INK uInkC
      #define BEAM uBeam
      void main() {
        vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;            // css pixels from the top-left, like the page grid
        vec3 tech = techAt(px), real = realAt(px);
        float fromReal = 1. - uToReal;
        vec3 from = uToReal > .5 ? tech : real, to = uToReal > .5 ? real : tech;
        float L = length(uRes);
        float k; vec3 col;
        if (uKind < .5) {                       // burn: a front from the landing point, ragged with noise, a glowing edge, char before it
          float d = distance(px, uO) / L + (fbm(px / 46.) - .5) * .16 + (fbm(px / 9.) - .5) * .03;
          float f = uP * 1.25 - .05;
          k = 1. - smoothstep(f - .004, f + .004, d);
          float edge = 1. - smoothstep(0., .012, abs(d - f));
          float char = smoothstep(f + .05, f, d) * (1. - k);
          col = mix(mix(from, from * vec3(.36, .27, .2), char * .85), to, k);
          col += edge * (.6 + .4 * fbm(px / 5. + uTime * 3.)) * vec3(1., .45, .1) * 1.4 * (1. - k * .5);
        } else if (uKind < 3.5) {               // lens: a liquid lens grows from the board; its rim bends and splits the light
          float dist = distance(px, uO), r = uR, e = (dist - r) / 28.;
          vec2 nr = (px - uO) / max(dist, 1.), off = -nr * exp(-e * e * 2.) * 24.;
          vec3 F = vec3(lookAt(px + off * 1.2, fromReal).r, lookAt(px + off, fromReal).g, lookAt(px + off * .8, fromReal).b);
          vec3 N = vec3(lookAt(px + off * 1.2, uToReal).r, lookAt(px + off, uToReal).g, lookAt(px + off * .8, uToReal).b);
          k = 1. - smoothstep(r - 1., r + 1., dist);
          col = mix(F, N, k);
          col = mix(col, vec3(1.), .35 * exp(-pow((dist - r) / 1.4, 2.)));
          col *= 1. - .1 * exp(-pow((dist - r - 9.) / 9., 2.));
        } else {                                // form: one camera for both looks; part by part the drawing materialises
          vec4 M = texture2D(tM, vUv); float cov = M.a, m = M.r, r = uP;    // m: how real this bit of a part is; r: how far the switch is
          // the drawn lines (they draw on, or wear off, in the drawing pass) always sit on top, in the sheet's own ink
          float ink = inkAt(px);
          vec3 bg = mix(paperAt(px), real, smoothstep(.45, .9, r));
          if (cov < .5) col = mix(bg, INK, ink);
          else {
            float fr = 4. * m * (1. - m);                               // the front that crawls over each part
            col = mix(tech, real, m);
            col = mix(col, INK, fr * .22 * step(.5, fract(px.y / 3.)));   // hatching on the front, in ink
            col = mix(col, INK, ink);
          }
        }
        gl_FragColor = vec4(col, 1.);
      }` });
  // ---- the lens (as in the apartment walk): zoomed in, the focus falls on what is under the pointer; nearer and farther
  // things go soft by how far they are from it, the edges darken a little and fringe. One pass, its own depth.
  R.dof = { focus: 5, amount: 0 };
  const rtD = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });     // no MSAA: its depth must be readable
  rtD.depthTexture = new THREE.DepthTexture(4, 4);
  const dofMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
    uniforms: { tColor: { value: rtD.texture }, tDepth: { value: rtD.depthTexture }, uFocus: { value: 5 }, uNear: { value: 0.01 }, uFar: { value: 60 }, uPersp: { value: 0 },
      uAmount: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uRange: { value: 0.2 }, uMax: { value: 12 },
      tMask: { value: null }, tGlow: { value: null }, uGlow: { value: 0 }, uTime: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: /* glsl */`
      uniform sampler2D tColor, tDepth, tMask, tGlow; uniform float uFocus, uNear, uFar, uAmount, uRange, uMax, uGlow, uTime, uPersp; uniform vec2 uRes; varying vec2 vUv;
      float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * nn(p); p *= 2.07; a *= .5; } return s; }
      vec3 RRT(vec3 v) { vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .4329510) + .238081; return a / b; }
      vec3 aces(vec3 c) { const mat3 I = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777));
        const mat3 O = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602)); c *= 1. / .6; return clamp(O * RRT(I * c), 0., 1.); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      float dist(vec2 uv) { float d = texture2D(tDepth, uv).r;                     /* orthographic: depth is linear; with perspective it is not */
        if (uPersp > .5) { float z = d * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        return uNear + d * (uFar - uNear); }
      float coc(vec2 uv) { return clamp(abs(dist(uv) - uFocus) / uRange, 0., 1.); }
      void main() {
        vec2 px = 1. / uRes; float c0 = coc(vUv) * uAmount, r = c0 * uMax;
        vec3 acc = texture2D(tColor, vUv).rgb; float w = 1.;
        if (r > .5) {
          for (int i = 1; i < 28; i++) {                                    /* a golden-angle disc of samples */
            float fi = float(i), a = fi * 2.39996, rr = sqrt(fi / 28.) * r;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * rr * px;
            float cs = coc(uv) * uAmount * uMax;                            /* a sharp thing in front does not smear over its neighbours */
            float k = smoothstep(rr - 1., rr + 1., cs + 1.);
            acc += texture2D(tColor, uv).rgb * k; w += k;
          }
        }
        vec3 col = acc / w;
        vec2 cc = vUv - .5, d = cc * vec2(uRes.x / uRes.y, 1.); float r2 = dot(d, d);
        vec2 o = cc * r2 * .022 * uAmount;                                  /* a fringe that grows towards the edges */
        col = vec3(mix(col.r, texture2D(tColor, vUv + o).r, uAmount * .35), col.g, mix(col.b, texture2D(tColor, vUv - o).b, uAmount * .35));
        col = srgb(aces(col));
        col *= mix(1., smoothstep(1.25, .25, length(d)), .45 * uAmount);   /* a soft vignette */
        if (uGlow > .001) {                                                 /* the chosen part: a warm haze lit from behind it */
          float m = texture2D(tMask, vUv).r, g = texture2D(tGlow, vUv).r;
          vec2 q = d * 4.5 + vec2(.0, -uTime * .16);
          float smoke = .45 + .9 * fb(q + vec2(fb(q * 1.7 + uTime * .05), 0.));
          float halo = clamp(g * 1.6 - m * .9, 0., 1.) * smoke;
          col = mix(col, vec3(1., .84, .62), clamp(halo * uGlow * .75, 0., .6));
          col += vec3(.05, .035, .015) * m * uGlow;
        }
        gl_FragColor = vec4(col, 1.);
      }` });
  const dofScene = new THREE.Scene(); dofScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dofMat));
  R.glow = { objs: [], amount: 0, goal: 0 };
  // ---- the part under the pointer: about a tenth brighter, coming in softly and breathing slowly, so you know it does something
  R.hover = { objs: [], k: 0, goal: 0, t: 0 };
  R.setHover = (objs) => { if (objs && objs.length) { R.hover.objs = objs; R.hover.goal = 1; } else R.hover.goal = 0; };
  const hoverMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false, toneMapped: false });
  function hoverPass(cam) {
    const H = R.hover; if (H.k < 0.01 || !H.objs.length) return;
    const keep = new Set(H.objs), vis = LIST.map((i) => i.obj.visible);
    LIST.forEach((i) => { if (!keep.has(i.obj)) i.obj.visible = false; });
    const bg = scene.background, fg = scene.fog, sv = studio.visible, ac = renderer.autoClear;
    scene.background = null; scene.fog = null; studio.visible = false; scene.overrideMaterial = hoverMat; renderer.autoClear = false;
    hoverMat.opacity = 0.1 * H.k * (0.72 + 0.28 * Math.sin(H.t * 3.4));
    renderer.render(scene, cam);
    renderer.autoClear = ac; scene.overrideMaterial = null; scene.background = bg; scene.fog = fg; studio.visible = sv; LIST.forEach((i, k) => { i.obj.visible = vis[k]; });
  }
  R.setGlow = (objs) => { if (objs && objs.length) { R.glow.objs = objs; R.glow.goal = 1; } else R.glow.goal = 0; };
  const rtMask = new THREE.WebGLRenderTarget(4, 4), rtG1 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), rtG2 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const blurMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tSrc: { value: null }, uStep: { value: new THREE.Vector2() } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `uniform sampler2D tSrc; uniform vec2 uStep; varying vec2 vUv;
      void main() { float s = 0., w = 0.; for (int i = -8; i <= 8; i++) { float fi = float(i), k = exp(-fi * fi / 18.); s += texture2D(tSrc, vUv + uStep * fi).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.); }` });
  const blurScene = new THREE.Scene(); blurScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat));
  function glowPass(w, h) {             // the chosen parts alone, white; then blurred wide, twice
    const gw = Math.max(4, Math.round(w / 2)), gh = Math.max(4, Math.round(h / 2));
    if (rtMask.width !== gw || rtMask.height !== gh) { rtMask.setSize(gw, gh); rtG1.setSize(gw, gh); rtG2.setSize(gw, gh); }
    const keep = new Set(R.glow.objs), vis = LIST.map((i) => i.obj.visible);
    LIST.forEach((i) => { if (!keep.has(i.obj)) i.obj.visible = false; });
    const bg = scene.background, fg = scene.fog, sv = studio.visible; scene.background = null; scene.fog = null; studio.visible = false; scene.overrideMaterial = whiteMat;
    renderer.setRenderTarget(rtMask); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, R.cam);
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fg; studio.visible = sv; LIST.forEach((i, k) => { i.obj.visible = vis[k]; });
    const pass = (src, dst, x, y) => { blurMat.uniforms.tSrc.value = src.texture; blurMat.uniforms.uStep.value.set(x / gw, y / gh); renderer.setRenderTarget(dst); renderer.render(blurScene, quadCam); };
    pass(rtMask, rtG1, 2.2, 0); pass(rtG1, rtG2, 0, 2.2); pass(rtG2, rtG1, 4.5, 0); pass(rtG1, rtG2, 0, 4.5);
    dofMat.uniforms.tMask.value = rtMask.texture; dofMat.uniforms.tGlow.value = rtG2.texture;
  }
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), comp));

  // ---- sparks, embers and dust: a 2D layer over the canvas
  const spark = document.createElement("canvas"); spark.className = "fxlayer"; sheet.appendChild(spark);
  const sg = spark.getContext("2d"); const P = [];
  function emit(x, y, n, kind) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, s = kind === "ember" ? 30 + Math.random() * 120 : 40 + Math.random() * 160;
      P.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (kind === "ember" ? 60 : 20), life: 0, max: kind === "ember" ? 0.6 + Math.random() * 0.9 : 0.8 + Math.random() * 1, kind, r: kind === "ember" ? 1 + Math.random() * 2.2 : 6 + Math.random() * 18 });
    }
  }
  function drawFx(dt, W, H) {
    if (spark.width !== Math.round(W * devicePixelRatio)) { spark.width = Math.round(W * devicePixelRatio); spark.height = Math.round(H * devicePixelRatio); }
    sg.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); sg.clearRect(0, 0, W, H);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.life += dt; if (p.life > p.max) { P.splice(i, 1); continue; }
      const u = p.life / p.max; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-dt * 2); p.vy = p.vy * Math.exp(-dt * 2) + (p.kind === "ember" ? -30 : 8) * dt;
      if (p.kind === "ember") { sg.globalCompositeOperation = "lighter"; sg.fillStyle = `rgba(255,${140 + 80 * (1 - u) | 0},60,${(1 - u) * 0.9})`; sg.beginPath(); sg.arc(p.x, p.y, p.r * (1 - u * 0.5), 0, 7); sg.fill(); }
      else { sg.globalCompositeOperation = "source-over"; const r = p.r * (1 + u * 2.2); const gr = sg.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        gr.addColorStop(0, `rgba(150,140,125,${0.22 * (1 - u)})`); gr.addColorStop(1, "rgba(150,140,125,0)"); sg.fillStyle = gr; sg.beginPath(); sg.arc(p.x, p.y, r, 0, 7); sg.fill(); }
    }
    sg.globalCompositeOperation = "source-over";
  }

  // ---- the switch. Both looks are rendered each frame and composited:
  // "form" (default): the drawing's lines light up, then part by part the drawing materialises into the real thing.
  // "lens": a liquid lens grows from the board, its rim bending the light. "burn" (to the real look): a kickflip, the paper burns.
  let T = null;
  const deckInfo = LIST.find((i) => i.key === "deck");
  const KIND = { burn: 0, lens: 3, form: 4 }, DUR = { 3: 1.25, 4: 2.6 };
  // form: a mask pass tells, per pixel, how far each part has turned real (3D noise on the part's own surface + a delay per part)
  const rtM = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  comp.uniforms.tM.value = rtM.texture;
  const maskMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uP: { value: 0 }, uDelay: { value: 0 } },
    vertexShader: "varying vec3 vO; void main() { vO = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */`uniform float uP, uDelay; varying vec3 vO;
      float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      void main() { float n = n3(vO * 38.) * .7 + n3(vO * 160.) * .3; gl_FragColor = vec4(clamp((uP * 1.5 - .15 - uDelay - n * .4) / .07, 0., 1.), 0., 0., 1.); }   /* spread over ~15–85 % of uP */` });
  maskMat.onBeforeRender = function (r, sc, c, g, obj) { this.uniforms.uDelay.value = obj.userData.rv || 0; this.uniformsNeedUpdate = true; };
  const camX = new THREE.PerspectiveCamera(), _po = new THREE.Matrix4();
  function formDelays() {                        // tail to nose, with a little chance in it
    const xs = LIST.map((i) => i.obj.localToWorld(i.cLocal.clone()).x), x0 = Math.min(...xs), x1 = Math.max(...xs);
    LIST.forEach((i, k) => { const r = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1; i.obj.userData.rv = 0.28 * (xs[k] - x0) / (x1 - x0 || 1) + 0.22 * r; });
  }
  R.toggle = (want, onStart) => {
    if (R.busy) return;
    const to = want || (R.mode === "tech" ? "real" : "tech"); if (to === R.mode) return;
    let kind = KIND[R.variant] ?? 4; if (kind === 0 && to !== "real") kind = 4;
    R.busy = true; T = { t: 0, to, kind }; if (kind === 4) formDelays();
    onStart && onStart();
    document.body.classList.add("switching");
  };
  // driven by hand (the slider): the switch is held at realness u (0 the drawing, 1 the real thing) until it is let go
  R.realness = 0;
  R.setModeInstant = (m) => { if (R.busy) return; R.mode = m; R.realness = m === "real" ? 1 : 0; R.onDone && R.onDone(m); };
  R.setSheet = (blue) => { const U = comp.uniforms; U.uBlue.value = blue ? 1 : 0;
    U.uInkC.value.set(...(blue ? [.92, .95, 1] : [.114, .114, .106])); U.uBeam.value.set(...(blue ? [.55, .88, 1] : [.2, .38, 1])); };
  R.setDraw = null;                              // set by the page: how much of the drawing's lines is drawn (0 … 1)
  R.canScrub = () => (KIND[R.variant] ?? 4) !== 0;
  R.scrubStart = () => {
    if (R.busy || !R.canScrub()) return false;
    const kind = KIND[R.variant] ?? 4, from = R.mode;
    R.busy = true; T = { t: 0, kind, from, to: from, manual: true, u: from === "real" ? 1 : 0 }; if (kind === 4) formDelays();
    document.body.classList.add("switching"); return true;
  };
  R.scrub = (u) => { if (T && T.manual) T.u = clamp(u); };
  R.release = (target) => {                     // target 1: real, 0: the drawing; it eases there from wherever the hand left it
    if (!T || !T.manual) return;
    T.manual = false; T.to = target ? "real" : "tech";
    T.anim = { from: T.u, to: target, t: 0, dur: 0.2 + Math.abs(target - T.u) * DUR[T.kind] * 0.55 };
  };
  function kickflip(t) {   // in place: pop, a full flip around the long axis, a soft landing
    const u = clamp(t / 1.05);
    const air = clamp((u - 0.12) / 0.72), y = Math.sin(Math.PI * air) * 0.3 * (air > 0 ? 1 : 0);
    const pop = u < 0.12 ? Math.sin((u / 0.12) * Math.PI) * 0.35 : 0;
    const land = u > 0.84 ? Math.sin(((u - 0.84) / 0.16) * Math.PI) * -0.012 : 0;
    fx.position.y = y + land; fx.rotation.set(-Math.PI * 2 * easeOut(air), 0, pop * 0.6 + Math.sin(Math.PI * air) * 0.15);
    if (u >= 1) { fx.rotation.set(0, 0, 0); fx.position.y = 0; }
    return u;
  }
  const _v = new THREE.Vector3();
  function screenOf(v, camera, W, H) { _v.copy(v).project(camera); return new THREE.Vector2((_v.x * 0.5 + 0.5) * W, (-_v.y * 0.5 + 0.5) * H); }
  function deckEnds(W, H) {                     // the deck's tail and nose on screen
    const bb = deckInfo.obj.geometry.boundingBox, c = deckInfo.cLocal;
    const tail = deckInfo.obj.localToWorld(new THREE.Vector3(bb.min.x, c.y, c.z)), nose = deckInfo.obj.localToWorld(new THREE.Vector3(bb.max.x, c.y, c.z));
    return [screenOf(tail, techCam, W, H), screenOf(nose, techCam, W, H), screenOf(deckInfo.obj.localToWorld(c.clone()), techCam, W, H)];
  }
  const inOut = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const canvasEl = renderer.domElement;
  function finish() { R.mode = T.to; T = null; R.busy = false; fx.rotation.set(0, 0, 0); fx.position.set(0, 0, 0); document.body.classList.remove("switching"); R.onDone && R.onDone(R.mode); }

  R.render = (dt, { W, H, hh, target, floorY }) => {
    const aspect = W / H; R.target.copy(target); syncCam();
    if (T) { if (T.floorY == null) T.floorY = floorY; floorY = T.floorY; }        // a flip must not drag the floor along
    floor.position.y = floorY; floor.visible = R.cam.position.y > floorY + 0.01;   // seen from below, the floor would hide the board
    const ko = R.mood && R.mood.keyAt ? R.mood.keyAt : [-0.9, 1.7, 0.8];
    const kc = R.mood && R.mood.keyFix ? { x: R.mood.keyFix[0], z: R.mood.keyFix[1] } : target;      /* a room's light stays put (its shadows then need no redrawing while nothing moves) */
    key.target.position.set(kc.x, floorY, kc.z); key.position.set(kc.x + ko[0], floorY + ko[1], kc.z + ko[2]);
    comp.uniforms.uTime.value += dt;
    if (!T) {                                   // steady: one look, straight to the screen
      R.realness = R.mode === "real" ? 1 : 0;
      R.glow.amount += (R.glow.goal - R.glow.amount) * (1 - Math.exp(-dt * 6));
      R.hover.k += (R.hover.goal - R.hover.k) * (1 - Math.exp(-dt * 9)); R.hover.t += dt;
      if (R.hover.goal === 0 && R.hover.k < 0.01) { R.hover.k = 0; R.hover.objs = []; }
      if (R.glow.goal === 0 && R.glow.amount < 0.005) { R.glow.amount = 0; R.glow.objs = []; }
      if (R.mode === "real" && (R.dof.amount > 0.01 || R.glow.amount > 0.005)) {
        const dpr = renderer.getPixelRatio(), w = Math.round(W * dpr), h = Math.round(H * dpr);
        if (rtD.width !== w || rtD.height !== h) rtD.setSize(w, h);
        look("real"); renderer.setRenderTarget(rtD); renderer.render(scene, R.cam); hoverPass(R.cam); look("tech"); renderer.setRenderTarget(null);
        const U = dofMat.uniforms; U.uFocus.value = R.dof.focus; U.uNear.value = R.cam.near; U.uFar.value = R.cam.far; U.uAmount.value = R.dof.amount; U.uPersp.value = R.cam.isPerspectiveCamera ? 1 : 0; U.uRange.value = R.dof.range || 0.2;
        U.uRes.value.set(w, h); U.uMax.value = 8 * dpr; U.uGlow.value = R.glow.amount; U.uTime.value += dt;
        if (R.glow.amount > 0.005) { look("real"); glowPass(w, h); look("tech"); renderer.setRenderTarget(null); }
        renderer.toneMapping = THREE.NoToneMapping; renderer.render(dofScene, quadCam);
        drawFx(dt, W, H); return;
      }
      look(R.mode); renderer.setRenderTarget(null); renderer.render(scene, R.mode === "real" ? R.cam : techCam); if (R.mode === "real") hoverPass(R.cam); look("tech");
      drawFx(dt, W, H); return;
    }
    T.t += dt;
    let done, flipK = 1, pm = null;                // pm: realness set by hand (or easing on from where the hand let go)
    if (T.manual) pm = T.u;
    else if (T.anim) { const a = T.anim; a.t += dt; const k = clamp(a.t / a.dur); pm = a.from + (a.to - a.from) * (1 - Math.pow(1 - k, 3)); T.animDone = k >= 1; }
    const U = comp.uniforms, toReal = T.from ? T.from === "tech" : T.to === "real";
    if (T.kind === 0) {                          // burn
      flipK = kickflip(T.t); const p = clamp((T.t - 0.55) / 1.15);
      const o = screenOf(new THREE.Vector3(0, -0.09, 0).applyMatrix4(fx.matrixWorld), techCam, W, H);
      if (T.t > 0.5 && T.t < 1.9) { const L = Math.hypot(W, H), r = (p * 1.25 - 0.05) * L;
        for (let e = 0; e < 5; e++) { const an = Math.random() * 7; emit(o.x + Math.cos(an) * r, o.y + Math.sin(an) * r, 1, "ember"); } }
      U.uP.value = smooth(p); U.uO.value.copy(o); done = p >= 1 && flipK >= 1 && T.t > 1.9; R.realness = smooth(p);
    } else {
      const p = pm != null ? (toReal ? pm : 1 - pm) : clamp(T.t / DUR[T.kind]); done = pm != null ? !!T.animDone : p >= 1;
      const corners = [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => new THREE.Vector2(x, y));
      if (T.kind === 4) {                        // form: realness r, the projection flattens or deepens with it
        const q = 0.5 * p + 0.5 * smooth(p); T.r = pm != null ? pm : toReal ? q : 1 - q;   // near-linear: the parts turn one after another, not all at once
      } else {                                   // lens: from the middle of the board
        const c = deckEnds(W, H)[2], rMax = Math.max(...corners.map((k) => k.distanceTo(c))) + 40;
        U.uO.value.copy(c); U.uR.value = rMax * inOut(p) * (1 + 0.04 * Math.sin(Math.PI * p));
      }
      if (T.kind !== 4) U.uP.value = p;
      R.realness = T.kind === 4 ? T.r : toReal ? p : 1 - p;
    }
    const dpr = renderer.getPixelRatio(), w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (rtA.width !== w || rtA.height !== h) { rtA.setSize(w, h); rtB.setSize(w, h); rtM.setSize(w, h); }
    let camT = techCam, camR = R.cam; const saved = [];
    if (T.kind === 4) {
      const r = T.r;                             // one camera for both looks: nothing is scaled, nothing changes shape
      // the timeline, by realness r: the parts turn real over 0 → .6, the lines wear off over .5 → 1 (and back the other way)
      maskMat.uniforms.uP.value = clamp(r / 0.6);
      R.setDraw && R.setDraw(1 - smooth((r - 0.5) / 0.5));
      look("real"); studio.visible = false; scene.background = null; scene.fog = null; scene.overrideMaterial = maskMat;
      renderer.setRenderTarget(rtM); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, techCam);
      scene.overrideMaterial = null; look("tech");
      U.uP.value = r;
    }
    look("tech"); renderer.setRenderTarget(rtA); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camT);
    look("real"); renderer.setRenderTarget(rtB); renderer.render(scene, camR);
    look("tech"); renderer.setRenderTarget(null);
    for (const [o, sc] of saved) o.scale.copy(sc);
    if (T.kind === 4 && R.setDraw) R.setDraw(1);
    U.uKind.value = T.kind; U.uRes.value.set(W, H); U.uDpr.value = dpr; U.uToReal.value = toReal ? 1 : 0;
    renderer.toneMapping = THREE.NoToneMapping; renderer.render(quadScene, quadCam);
    drawFx(dt, W, H);
    if (done) finish();
  };
  build();
  return R;
}
