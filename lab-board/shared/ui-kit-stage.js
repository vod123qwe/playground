// The storybook's "Everything together" stage in 3D (03.12.2026, Jarek: a real ball, seen a little from above, and boxes to throw it at).
// three.js draws; the lab's physics module (shared/physics: Rapier, materials with sources) moves it, so the panel's friction and bounce
// are the real pair values. The page keeps its panel; it hands this module its setups and gets the readouts back.
//   const stage = await createStage(host, { setups, theme, reads, status })
//     setups(): [{ key, cfg, friction, bounce }]  (friction / bounce: null = from the material pair, a number = set by hand)
//     theme(): 'light' | 'dark';  reads(key, value);  status(text)
//   stage.paint()  (a setup changed: rebuild the still scene)   stage.reset()   stage.throw()
import * as THREE from 'three';
import { createWorld } from './physics/world.js';
import { pairProps } from './physics/materials.js';
export { pairProps };

const FLOOR = { concrete: ['#d9d6cf', '#3a3b40', .92, 0], wood: ['#d3b58a', '#5a4632', .7, 0], ice: ['#d7ebf3', '#2c4a58', .12, .05] };
const BOX = { half: .13, mass: .45, cols: [4, 3, 2, 1] };   // a pyramid of light crates (wood, 0.45 kg each: empty), a wall across the throw
const START_X = -2.0, STACK_X = 1.5;

export async function createStage(host, api) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 16 / 10, .05, 60);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.1); sun.position.set(-2.5, 6, 3.5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: .5, far: 20 }); sun.shadow.bias = -.0004; sun.shadow.radius = 4;
  scene.add(sun);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: .12 })); base.rotation.x = -Math.PI / 2; base.position.y = -.002; base.receiveShadow = true; scene.add(base);

  let pw = null, items = [], meshes = [], running = false, last = 0, t0 = 0, built = false, building = null;
  const lanesOf = () => { const s = api.setups(); return s.map((x, i) => ({ ...x, z: s.length > 1 ? (i ? .9 : -.9) : 0, half: s.length > 1 ? .85 : 14, two: s.length > 1 })); };

  function size() { const w = host.clientWidth || 800, h = Math.round(w * 10 / 16); renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = 'auto'; cam.aspect = w / h; cam.updateProjectionMatrix(); }
  new ResizeObserver(() => { size(); draw(); }).observe(host);

  // a ball with one band, so its turning shows
  const bandTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 56, 256, 16); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const texCache = {};
  function surfTex(kind, dark) {
    const k = kind + dark; if (texCache[k]) return texCache[k];
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (kind === 'wood') { for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(0,0,0,${.03 + rnd() * .05})`; g.fillRect(0, i * 64, 256, 64); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, i * 64, 256, 1.5); g.fillRect((rnd() * 256) | 0, i * 64, 1.5, 64); }
      for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(0,0,0,${.02 + rnd() * .04})`; g.beginPath(); const y = rnd() * 256; g.moveTo(0, y); g.bezierCurveTo(80, y + rnd() * 6 - 3, 170, y + rnd() * 6 - 3, 256, y); g.stroke(); } }
    else if (kind === 'ice') { for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(255,255,255,${.4 + rnd() * .4})`; g.lineWidth = .6 + rnd(); g.beginPath(); const x = rnd() * 256, y = rnd() * 256; g.moveTo(x, y); g.lineTo(x + rnd() * 120 - 60, y + rnd() * 30 - 15); g.stroke(); } g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,40,60,${rnd() * .04})`; g.fillRect(rnd() * 256, rnd() * 256, 3, 3); } }
    else { for (let i = 0; i < 2600; i++) { const v = rnd(); g.fillStyle = v > .5 ? `rgba(0,0,0,${rnd() * .07})` : `rgba(255,255,255,${rnd() * .3})`; g.fillRect(rnd() * 256, rnd() * 256, 1.5, 1.5); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return (texCache[k] = t);
  }
  const crateMat = new THREE.MeshStandardMaterial({ color: '#c9a77c', roughness: .85 }), crateEdge = new THREE.LineBasicMaterial({ color: '#8d6f4c', transparent: true, opacity: .55 });

  function clear() { for (const m of meshes) { scene.remove(m); m.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } meshes = []; items = []; if (pw) pw.dispose(); pw = null; }

  // the scene for the setups as they are now: a floor strip per setup, its crates, its object at the start
  async function build() {
    const token = {}; building = token; running = false;
    const lanes = lanesOf(), dark = api.theme() === 'dark';
    const w = await createWorld(); if (building !== token) { w.dispose(); return; }
    clear(); pw = w;
    const bg = dark ? '#1d1e22' : '#f6f5f1'; scene.background = new THREE.Color(bg); scene.fog = new THREE.Fog(bg, 7.5, 15);   // (the floor fades into the page: no hard horizon) base.material.opacity = dark ? .35 : .12; hemi.groundColor.set(dark ? '#222' : '#8a8478');
    for (const L of lanes) {
      const c = L.cfg, [lc, dc, rough, metal] = FLOOR[c.surface] || FLOOR.concrete;
      const FX = L.two ? 14 : 20;
      pw.addBox({ material: c.surface, pos: [0, -.25, L.z], half: [FX, .25, L.half] });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(FX * 2, .5, L.half * 2), new THREE.MeshStandardMaterial({ color: dark ? dc : lc, roughness: rough, metalness: metal, map: surfTex(c.surface, dark) }));
      floor.material.map.repeat.set(FX * 2 / 2, L.half * 2 / 2); floor.position.set(0, -.25, L.z); floor.receiveShadow = true; scene.add(floor); meshes.push(floor);
      // the crates
      const h = BOX.half; let y = h;
      BOX.cols.forEach((n, row) => { for (let i = 0; i < n; i++) {
        const z = L.z + (i - (n - 1) / 2) * (2 * h + .01), x = STACK_X + (row % 2 ? .015 : 0);
        const b = pw.addBody({ id: `crate${row}${i}`, pos: [x, y + row * (2 * h + .002), z], parts: [{ id: 'c', shape: { type: 'box', half: [h, h, h] }, material: 'wood', mass: BOX.mass }], canSleep: true });
        const m = new THREE.Mesh(new THREE.BoxGeometry(2 * h, 2 * h, 2 * h), crateMat); m.castShadow = m.receiveShadow = true;
        m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), crateEdge)); scene.add(m); meshes.push(m); items.push({ asm: b, mesh: m });
      } });
      // the object
      const r = c.size / 2, mass = c.mass, start = [START_X, Math.max(c.height, r + .01), L.z];
      let shape, mesh, rot;
      if (c.object === 'box') { shape = { type: 'box', half: [r, r, r] }; mesh = new THREE.Mesh(new THREE.BoxGeometry(2 * r, 2 * r, 2 * r), new THREE.MeshStandardMaterial({ color: c.color, roughness: .5 })); }
      else if (c.object === 'wheel') { shape = { type: 'cylinder', halfHeight: r * .36, r, border: Math.min(r * .25, .03) }; rot = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
        mesh = new THREE.Group(); const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * .72, 40), new THREE.MeshStandardMaterial({ color: '#26272b', roughness: .9 }));
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .5, r * .5, r * .74, 32), new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: .4, metalness: .3 })); mesh.add(tyre, hub); }
      else { shape = { type: 'ball', r }; mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshStandardMaterial({ color: c.color, map: bandTex, roughness: c.material === 'steel' ? .25 : .55, metalness: c.material === 'steel' ? .6 : 0 })); }
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = !!c.shadow; o.receiveShadow = true; } });
      const obj = pw.addBody({ id: 'obj' + L.key, pos: start, rot, parts: [{ id: 'o', shape, material: c.object === 'wheel' ? 'rubber' : c.material, mass, rolls: c.object !== 'box', rollAxis: c.object === 'wheel' ? [0, 1, 0] : undefined }], ccd: true, canSleep: true });
      obj.override = { friction: L.friction ?? null, restitution: L.bounce ?? null };
      scene.add(mesh); meshes.push(mesh); items.push({ asm: obj, mesh, lane: L, obj: true, start, bounces: 0, wasDown: false, firstX: null });
    }
    // the camera: a little from above and from the side, the whole way from the start to the crates in view
    const far = lanes.length > 1 ? 1.15 : 1;   // (from behind the thrower's shoulder, a little above: the path and the face of the crate wall in view)
    cam.position.set(-4.4 * far, 2.3 * far, 4.3 * far); cam.lookAt(.05, .38, 0);
    sync(); size(); built = true; building = null; draw();
    api.status('Ready'); for (const k of ['speed', 'bounces', 'slid']) api.reads(k, null);
  }
  function sync() { for (const it of items) { const rb = it.asm.root.rb, t = rb.translation(), q = rb.rotation(); it.mesh.position.set(t.x, t.y, t.z); it.mesh.quaternion.set(q.x, q.y, q.z, q.w); } }
  function draw() { renderer.render(scene, cam); }

  function frame(now) {
    if (!running || !pw) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now; pw.update(dt); sync(); draw();
    const cur = items.find(it => it.obj && it.lane.key === api.current()) || items.find(it => it.obj);
    let awake = false;
    for (const it of items) { const rb = it.asm.root.rb; if (!rb.isSleeping() && rb.translation().y > -3) awake = true;
      if (!it.obj) continue;
      const v = rb.linvel(), low = it.asm.lowest ? it.asm.lowest() : rb.translation().y - .1;
      if (low < .02) { if (it.firstX == null) it.firstX = rb.translation().x; if (it.wasDown === false && v.y > .25) { it.bounces++; it.wasDown = true; } }
      if (v.y < -.25) it.wasDown = false;
      if (it === cur) { api.reads('speed', Math.hypot(v.x, v.y, v.z)); api.reads('bounces', it.bounces); api.reads('slid', it.firstX == null ? 0 : rb.translation().x - it.firstX); } }
    if (awake && now - t0 < 12000) requestAnimationFrame(frame); else { running = false; api.status('At rest'); }
  }
  async function throwIt() {
    await build();
    for (const it of items) if (it.obj) { it.asm.root.rb.setLinvel({ x: it.lane.cfg.speed, y: 0, z: 0 }, true); it.asm.root.rb.wakeUp(); }
    running = true; last = t0 = performance.now(); api.status('Thrown'); requestAnimationFrame(frame);
  }
  host.addEventListener('click', () => throwIt());   // (a press on the stage throws too)
  await build();
  return { paint: () => build(), reset: () => build(), throw: throwIt, get running() { return running; } };
}
