// The build mode: put a board together on a desk, by hand, in a small workshop. A wooden desk against a wall with a pegboard
// (a spare deck, a pair of wheels, a helmet, a skate tool hung on it), a mug on a cork coaster, a plant whose leaves throw
// their shadow across the desk, warm light. Seen through a camera with perspective, closer for the fine work.
// A set board, ready to go: every part lies on the desk and goes on one by one, as it would for real:
//   bolts into the deck, turn it over, the trucks (kingpins to the middle: tap a truck to turn it), the nuts (a finger runs
//   them down, circling; the tool tightens them), the wheels onto the axles, the axle nuts (again: finger, then tool).
// Then it stands up on its wheels: ride it, or go back. Parts in the hand float a little and lean the way they move; where
// the next part goes is drawn on the work in orange, like a technical drawing.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createDust } from "./dust.js?v=3";

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const qAxis = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax, a);
const WHEEL_KEYS = ["wheel", "wheel_conical", "bearing_in", "bearing_out", "spacer", "washer_in", "washer_out"];

export function createBuild({ scene, root, LIST, camG, view, setView, sheet, getCam, getReal, getConf, setLookReal, onExit, onRide, setPixelCap, getQS }) {
  const TOP = -0.15;                                   // the desk's surface (world y)
  const MAT = { x: 0, z: 0.27, w: 0.96, d: 0.6 };
  const DESK = { w: 3.2, d: 1.3, z: 0.12 };
  const WALL_Z = -0.5;
  const S = { active: false, step: "bolts", tool: false, t: 0, look: new THREE.Vector2(), lk: new THREE.Vector2(), zoom: 1, pan: new THREE.Vector2() };

  // ------------------------------------------------------------------ the room
  const world = new THREE.Group(); world.visible = false; scene.add(world);
  const canvasTex = (w, h, draw, rep) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const plantStems = [], mugAt = new THREE.Vector3();
  function fernShadow(g, w, h, n, alpha) {
    for (let f = 0; f < n; f++) {
      const x0 = rnd() * w, y0 = rnd() * h, a = rnd() * TAU, L = (0.18 + rnd() * 0.22) * Math.min(w, h), bend = (rnd() - 0.5) * 0.9;
      for (let i = 0; i < 26; i++) {
        const t = i / 26, ang = a + bend * t, px = x0 + Math.cos(a + bend * t * 0.5) * L * t, py = y0 + Math.sin(a + bend * t * 0.5) * L * t, len = L * 0.16 * (1 - t * 0.85) * (0.8 + rnd() * 0.4);
        for (const sd of [-1, 1]) { const la = ang + sd * (1.2 + rnd() * 0.25); g.fillStyle = `rgba(16,20,10,${alpha * (0.6 + rnd() * 0.4)})`; g.beginPath(); g.ellipse(px + Math.cos(la) * len * 0.5, py + Math.sin(la) * len * 0.5, len * 0.5, len * 0.13, la, 0, TAU); g.fill(); }
      }
    }
  }
  const add = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; world.add(m); return m; };
  const std = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  {
    // the desk: oak planks, a solid top with a front edge
    const wood = canvasTex(1024, 1024, (g, w, h) => {
      const planks = 4, ph = h / planks;
      for (let p = 0; p < planks; p++) {
        const base = [168 + rnd() * 16, 118 + rnd() * 12, 76 + rnd() * 10];
        g.fillStyle = `rgb(${base.map((v) => v | 0).join(",")})`; g.fillRect(0, p * ph, w, ph);
        for (let i = 0; i < 150; i++) { const y = p * ph + rnd() * ph, a = 0.04 + rnd() * 0.1; g.strokeStyle = `rgba(${rnd() < 0.5 ? "84,50,26" : "214,170,120"},${a})`; g.lineWidth = 0.6 + rnd() * 2.2;
          g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * 0.006 + p * 3 + i) * (2 + rnd() * 5)); g.stroke(); }
        g.fillStyle = "rgba(56,32,16,.5)"; g.fillRect(0, p * ph, w, 2);
      }
    }, [1.2, 1]);
    const top = new THREE.Mesh(new THREE.BoxGeometry(DESK.w, 0.045, DESK.d), [std("#8a5a36", 0.7), std("#8a5a36", 0.7), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.62 }), std("#6e4527", 0.8), std("#9a6640", 0.7), std("#9a6640", 0.7)]);
    top.position.set(0, TOP - 0.0225, DESK.z); top.name = "deskTop"; add(top);
    // the wall: warm plaster; a pegboard on it
    const plaster = canvasTex(512, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#c9bfb1"); gr.addColorStop(1, "#ddd4c7"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "255,255,255" : "120,100,80"},${0.03 + rnd() * 0.04})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } });
    const wall = add(new THREE.Mesh(new THREE.PlaneGeometry(9, 2.6), new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.95 })), false, true); wall.position.set(0, TOP + 0.55, WALL_Z); wall.name = "wall";
    // the floor: plain warm concrete, a skirting board where it meets the wall
    const conc = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = "#857a6e"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(${rnd() < 0.5 ? "60,52,44" : "170,160,148"},${0.06 + rnd() * 0.06})`); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.save(); g.translate(rnd() * w, rnd() * h); g.scale(60 + rnd() * 160, 40 + rnd() * 120); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "40,34,28" : "205,196,184"},${0.05 + rnd() * 0.1})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
      g.fillStyle = "rgba(40,34,28,.35)"; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); }, [4.5, 1.5]);
    const floorM = add(new THREE.Mesh(new THREE.PlaneGeometry(9, 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: conc, roughness: 0.9 })), false, true); floorM.position.set(0, TOP - 0.749, WALL_Z + 1.5); floorM.name = "floor";
    add(new THREE.Mesh(new THREE.BoxGeometry(9, 0.07, 0.014), std("#e2d9cb", 0.6)), false, true).position.set(0, TOP - 0.749 + 0.035, WALL_Z + 0.007);
    const peg = canvasTex(1300, 700, (g, w, h) => { g.fillStyle = "#e9e3d8"; g.fillRect(0, 0, w, h); g.fillStyle = "#4a443c";
      for (let y = 25; y < h; y += 25.4) for (let x = 25; x < w; x += 25.4) { g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill(); } });
    const board = add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 0.008), [std("#d8d0c3"), std("#d8d0c3"), std("#d8d0c3"), std("#d8d0c3"), new THREE.MeshStandardMaterial({ map: peg, roughness: 0.85 }), std("#d8d0c3")]));
    board.position.set(-0.05, TOP + 0.62, WALL_Z + 0.02);
  }
  {
    // sun through a window, on the wall: a warm slanted patch, the leaves of the plant outside breaking it up
    const sunTex = canvasTex(1024, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.filter = "blur(18px)"; g.fillStyle = "rgba(255,214,150,.95)";
      g.beginPath(); g.moveTo(w * 0.18, h * 0.12); g.lineTo(w * 0.72, h * 0.02); g.lineTo(w * 0.86, h * 0.92); g.lineTo(w * 0.3, h * 0.98); g.closePath(); g.fill();
      g.globalCompositeOperation = "destination-out"; g.filter = "blur(10px)";
      g.fillRect(w * 0.44, 0, w * 0.035, h);                                                 // the window's bar
      g.filter = "blur(5px)"; fernShadow(g, w, h, 9, 0.9);
      g.globalCompositeOperation = "source-over"; g.filter = "none";
    });
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    sun.position.set(0.55, TOP + 0.62, WALL_Z + 0.004); sun.renderOrder = 4; sun.name = "sun"; sun.visible = false; world.add(sun);
    // where the desk meets the wall: a soft dark seam (the light hardly gets in there)
    const seamTex = canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(20,12,6,0)"); gr.addColorStop(1, "rgba(20,12,6,.36)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const seam = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.16), new THREE.MeshBasicMaterial({ map: seamTex, transparent: true, depthWrite: false, toneMapped: false })); seam.position.set(0, TOP + 0.08, WALL_Z + 0.002); seam.renderOrder = 3; world.add(seam);
    const seamD = new THREE.Mesh(new THREE.PlaneGeometry(DESK.w, 0.12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: seamTex, transparent: true, depthWrite: false, toneMapped: false })); seamD.rotation.y = Math.PI; seamD.position.set(0, TOP + 0.0021, WALL_Z + 0.06); seamD.renderOrder = 3; world.add(seamD);
    // the pegboard's frame: four battens, a screw at each corner
    const batten = std("#a77b52", 0.7), screw = std("#b9bcc1", 0.3, 1), bx = -0.05, by = TOP + 0.62, bw = 1.3, bh = 0.7;
    for (const [w, h, x, y] of [[bw + 0.05, 0.03, bx, by + bh / 2], [bw + 0.05, 0.03, bx, by - bh / 2], [0.03, bh, bx - bw / 2, by], [0.03, bh, bx + bw / 2, by]]) add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.018), batten)).position.set(x, y, WALL_Z + 0.03);
    for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.003, 12).rotateX(Math.PI / 2), screw)).position.set(bx + x * bw / 2, by + y * bh / 2, WALL_Z + 0.04);
  }
  const drawerM = std("#9a6640", 0.6), pullM = std("#c4c7cc", 0.3, 1);
  {
    const H = 0.7, Dd = 0.62, zf = DESK.z + DESK.d / 2 - 0.02;
    for (const xc of [-1.12, 1.12]) {
      const body = add(new THREE.Mesh(new THREE.BoxGeometry(0.72, H, Dd), drawerM)); body.position.set(xc, TOP - 0.045 - H / 2, zf - Dd / 2);
      for (let i = 0; i < 3; i++) {
        const fh = (H - 0.04) / 3, y = TOP - 0.045 - 0.02 - fh / 2 - i * fh;
        const front = add(new THREE.Mesh(new THREE.BoxGeometry(0.68, fh - 0.012, 0.02), drawerM)); front.position.set(xc, y, zf + 0.01);
        const pull = add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.016), pullM)); pull.position.set(xc, y + fh * 0.22, zf + 0.028);
      }
    }
    const back = add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.02), drawerM)); back.position.set(0, TOP - 0.105, zf - Dd + 0.05);       // a modesty board between them
  }
  const hookAt = (x, y) => { const h = add(new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.05, 8).rotateX(Math.PI / 2), std("#8b8f95", 0.35, 1))); h.position.set(x, y, WALL_Z + 0.05); return h; };
  // the desk's things: a tray for the hardware, the skate tool, the paper knife, a pencil, a mug on a cork coaster, a plant
  const TRAY = { x: 0.6, z: 0.3, w: 0.2, d: 0.13 };
  const steelM = std("#9a9ea6", 0.35, 1), darkM = std("#2a2b2e", 0.55);
  {
    // (no tray: the hardware lies laid out in rows on a sheet of kraft paper in front of the mat)
    const kraft = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = "#c9a878"; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "120,90,50" : "235,210,170"},${0.06 + rnd() * 0.08})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1); } });
    for (const x of [-0.8, 0.8]) add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.001, 0.52), [std("#b89668"), std("#b89668"), new THREE.MeshStandardMaterial({ map: kraft, roughness: 0.95 }), std("#b89668"), std("#b89668"), std("#b89668")]), false, true).position.set(x, TOP + 0.0006, MAT.z + 0.04);
    // the cutting mat
    const matTex = canvasTex(1920, 1240, (g, w, h) => {
      g.fillStyle = "#2f5a44"; g.fillRect(0, 0, w, h); const px = w / (MAT.w * 100);
      for (let i = 0; i <= MAT.w * 100; i++) { g.fillStyle = i % 5 ? "rgba(225,240,228,.12)" : "rgba(235,248,238,.3)"; g.fillRect(i * px, 0, i % 5 ? 1 : 2, h); }
      for (let j = 0; j <= MAT.d * 100; j++) { g.fillStyle = j % 5 ? "rgba(225,240,228,.12)" : "rgba(235,248,238,.3)"; g.fillRect(0, j * px, w, j % 5 ? 1 : 2); }
      g.fillStyle = "rgba(240,248,240,.75)"; g.font = "600 15px ui-monospace, monospace";
      for (let i = 10; i < MAT.w * 100; i += 10) g.fillText(String(i), i * px - 8, h - 10);
      for (let j = 10; j < MAT.d * 100; j += 10) g.fillText(String(j), 8, h - j * px + 5);
    });
    add(new THREE.Mesh(new THREE.BoxGeometry(MAT.w, 0.002, MAT.d), [std("#264b38"), std("#264b38"), new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.85 }), std("#264b38"), std("#264b38"), std("#264b38")]), false, true).position.set(MAT.x, TOP + 0.001, MAT.z);
    // the paper knife and a pencil
    const knife = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.014, 0.022), std("#e8812c", 0.45));
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.002, 0.016), steelM); blade.position.x = 0.084; const slider = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.01), darkM); slider.position.set(-0.01, 0.009, 0);
    for (const m of [body, blade, slider]) { m.castShadow = true; knife.add(m); } knife.position.set(-1.12, TOP + 0.007, 0.55); knife.rotation.y = 2.5; knife.name = "knifePrim"; world.add(knife);
    const pencil = add(new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.17, 6).rotateZ(Math.PI / 2), std("#e9d7b4", 0.6))); pencil.position.set(-0.58, TOP + 0.0045, -0.24); pencil.rotation.y = 0.5;
    // the mug on its cork coaster
    const cork = canvasTex(256, 256, (g, w, h) => { g.fillStyle = "#b9773f"; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "90,50,20" : "230,170,110"},${0.2 + rnd() * 0.3})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } });
    const coaster = add(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.008, 48), new THREE.MeshStandardMaterial({ map: cork, roughness: 0.95 }))); coaster.position.set(-0.98, TOP + 0.004, -0.22); coaster.name = "coasterPrim";
    const mug = new THREE.Group(); const ceramic = new THREE.MeshPhysicalMaterial({ color: "#efeae2", roughness: 0.25, clearcoat: 0.6 });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.095, 40, 1, true), ceramic); cup.material.side = THREE.DoubleSide; cup.position.y = 0.0475;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.036, 40).rotateX(-Math.PI / 2), ceramic); bottom.position.y = 0.004;
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.038, 40).rotateX(-Math.PI / 2), std("#3b2414", 0.2)); coffee.position.y = 0.08;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 12, 30, Math.PI), ceramic); handle.rotation.z = -Math.PI / 2; handle.position.set(0.042, 0.05, 0);
    for (const m of [cup, bottom, coffee, handle]) { m.castShadow = m.receiveShadow = true; mug.add(m); } mug.position.set(-0.98, TOP + 0.008, -0.22); mug.rotation.y = -2.2; mug.name = "mugPrim"; world.add(mug);
    // the plant: a terracotta pot, broad leaves (their shadow is what lies across the desk)
    const plant = new THREE.Group(); const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.13, 32), std("#b7613d", 0.85)); pot.position.y = 0.065;
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.066, 32).rotateX(-Math.PI / 2), std("#3a2a1e", 1)); soil.position.y = 0.125; plant.add(pot, soil);
    const leafM = new THREE.MeshStandardMaterial({ color: "#4f7a3f", roughness: 0.6, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + rnd() * 0.4, len = 0.16 + rnd() * 0.12; const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), leafM); leaf.scale.set(len * 0.55, 0.004, len * 0.22);
      const stem = new THREE.Group(); leaf.position.x = len * 0.5; stem.add(leaf); stem.position.y = 0.13; stem.rotation.set(0, a, 0.5 + rnd() * 0.5); leaf.castShadow = true; plant.add(stem); }
    pot.castShadow = true; plant.position.set(1.25, TOP, -0.34); plant.name = "plantPrim"; world.add(plant); plantStems.push(...plant.children.filter((c) => c.isGroup));
    mugAt.copy(mug.position).add(new THREE.Vector3(0, 0.09, 0));
  }
  // steam over the mug, dust drifting in the light: a little life
  const steam = (() => { const tex = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const arr = []; for (let i = 0; i < 7; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); sp.userData.t = i / 7; world.add(sp); arr.push(sp); } return arr; })();
  const dustFx = createDust(THREE, { rnd, box: { y0: TOP + 0.05, y1: TOP + 0.85 } }), dust = dustFx.points; world.add(dust);      /* dust.js: the same specks as before */
  // soft contact shadows under what lies on the desk: they are what makes a thing sit on a surface
  const blobTex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(0,0,0,.75)"); gr.addColorStop(0.5, "rgba(0,0,0,.3)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const blobFor = (w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.55, toneMapped: false })); m.scale.set(w, 1, d); m.renderOrder = 2; world.add(m); return m; };
  // the pegboard's things: a spare deck, a pair of wheels, a helmet, a coil of cord, the hooks
  const wallThings = new THREE.Group(); world.add(wallThings);
  function dressWall() {
    while (wallThings.children.length) wallThings.remove(wallThings.children[0]);
    const R = getReal && getReal(), C = getConf && getConf(), cfg = C && C.cfg ? C.cfg() : null, mats = R && R.mats;
    const wheel = LIST.find((i) => i.key === "wheel");
    // spare wheels in a tidy row, a pair on each peg, each pair its own colour
    if (wheel) { const ws = wheel.obj.getWorldScale(new THREE.Vector3());
      ["#f3efe4", "#d9412b", "#7fd3b0", "#1f1f1f", "#f2c230"].forEach((c, i) => { const wm = std(c, 0.55), x = -0.02 + i * 0.115, y = TOP + 0.43;
        for (let k = 0; k < 2; k++) { const w = new THREE.Mesh(wheel.obj.geometry, wm); w.scale.copy(ws); w.position.set(x, y, WALL_Z + 0.035 + k * 0.036); w.castShadow = true; wallThings.add(w); }
        const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 8).rotateX(Math.PI / 2), std("#8b8f95", 0.35, 1)); peg.position.set(x, y + 0.008, WALL_Z + 0.055); wallThings.add(peg); }); }
    // a spare T-tool on two hooks
    { const t = tool.clone(); t.quaternion.copy(qAxis(Z, 0)); t.rotation.set(0, 0, 0); t.position.set(-0.42, TOP + 0.5, WALL_Z + 0.04); t.traverse((m) => { if (m.isMesh) m.castShadow = true; }); wallThings.add(t); wallThings.add(hookAt(-0.46, TOP + 0.6)); wallThings.add(hookAt(-0.38, TOP + 0.6)); }
    for (const [x, y] of [[-0.18, 0.82], [-0.08, 0.82], [0.02, 0.82]]) wallThings.add(hookAt(x, TOP + y));
    // left of the pegboard: a plank with hooks, spare trucks hanging down it, each its own finish
    if (P && mats) {
      const tp = LIST.filter((i) => i.truck === "F" && /^(hanger|baseplate|axle|bushing_top|bushing_bottom|kingpin_nut)$/.test(i.key) && i.obj.visible && !i.hidden && i.A && i.obj.scale.lengthSq() > 1e-6);
      const ctr = P.tBox.F.getCenter(new THREE.Vector3()), qT = qAxis(Z, Math.PI / 2).multiply(qAxis(X, -Math.PI / 2)), px = -1.0;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.86, 0.02), std("#a77b52", 0.7)); plank.position.set(px, TOP + 0.78, WALL_Z + 0.01); plank.castShadow = true; plank.receiveShadow = true; wallThings.add(plank);
      [["#2a2b2e", 0.6, 0.38], ["#ededeb", 0, 0.45], ["#b23a2e", 0.35, 0.4], ["#3a5bb0", 0.35, 0.4]].forEach((f, n) => {
        const g = new THREE.Group(), hm = mats.hanger.clone(); hm.color.set(f[0]); hm.metalness = f[1]; hm.roughness = f[2]; const bm = hm.clone();
        for (const i of tp) { const m = i.key === "hanger" ? hm : i.key === "baseplate" ? bm : (i.realMat || mats.steel); const mesh = new THREE.Mesh(i.obj.geometry, m);
          mesh.position.copy(i.A.p).sub(ctr); mesh.quaternion.copy(i.A.q); mesh.scale.copy(i.obj.getWorldScale(new THREE.Vector3())); mesh.userData.castFull = /hanger|baseplate|bushing/.test(i.key); mesh.userData.castBal = /hanger/.test(i.key); mesh.castShadow = mesh.userData.castFull; g.add(mesh); }
        g.quaternion.copy(qT); g.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(g), y = TOP + 1.1 - n * 0.2;
        g.position.set(px, y, WALL_Z + 0.022 - bb.min.z); wallThings.add(g); wallThings.add(hookAt(px, y + bb.max.y + 0.012));
      });
    }
    // the rack: three finished boards, wheels out, each on two steel arms; each its own graphic, wheels and trucks
    if (P && mats && C && C.graphicTex) {
      const fb = P.fullBox, ctr = fb.getCenter(new THREE.Vector3());
      const VARS = [{ g: "sunset", w: "#d9412b", h: ["#2a2b2e", 0.6, 0.38] }, { g: "checker", w: "#ffffff", h: ["#c9ccd1", 1, 0.3] }, { g: "type", w: "#f2c230", h: ["#d6b36a", 1, 0.26] }];
      const armM = std("#2b2c2f", 0.45, 0.6), qWall = qAxis(X, -Math.PI / 2);
      VARS.forEach((v, n) => {
        const g = new THREE.Group(), deckM = R.deckMatFor ? R.deckMatFor(C.graphicTex(v.g)) : mats.deck, wm = std(v.w, 0.5), hm = mats.hanger.clone();
        hm.color.set(v.h[0]); hm.metalness = v.h[1]; hm.roughness = v.h[2]; const bm = hm.clone();
        for (const i of LIST) {
          if (!i.obj.visible || i.hidden || i.obj.scale.lengthSq() < 1e-6 || !i.A || !/^(deck|grip|hanger|baseplate|wheel|bushing_top|bushing_bottom)$/.test(i.key)) continue;      /* only what shows from the front */
          const m = i.key === "deck" ? deckM : i.key === "grip" ? mats.grip : (i.key === "wheel" || i.key === "wheel_conical") ? wm : i.key === "hanger" ? hm : i.key === "baseplate" ? bm : (i.realMat || mats.steel);
          const mesh = new THREE.Mesh(i.obj.geometry, m); mesh.position.copy(i.A.p).sub(ctr); mesh.quaternion.copy(i.A.q); mesh.scale.copy(i.obj.getWorldScale(new THREE.Vector3()));
          mesh.userData.castFull = /deck|grip|wheel|hanger|baseplate/.test(i.key); mesh.userData.castBal = /deck|grip/.test(i.key); mesh.castShadow = mesh.userData.castFull; mesh.receiveShadow = true; g.add(mesh);
        }
        g.quaternion.copy(qWall); g.scale.set(-1, 1, 1); g.updateMatrixWorld(true);      /* mirrored along its length: the print reads the right way round from the front */
        const bb = new THREE.Box3().setFromObject(g), y = TOP + 0.66 + n * 0.25, x = 1.34;
        g.position.set(x, y, WALL_Z + 0.03 - bb.min.z); wallThings.add(g);
        const lowEdge = y + bb.min.y;
        for (const ax of [-0.2, 0.2]) {            // an arm under the board's edge, a little lip at its end
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.05), armM); arm.position.set(x + ax, lowEdge - 0.006, WALL_Z + 0.025); arm.castShadow = true; wallThings.add(arm);
          const lip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.006), armM); lip.position.set(x + ax, lowEdge + 0.004, WALL_Z + 0.047); wallThings.add(lip);
          const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.004), armM); plate.position.set(x + ax, lowEdge - 0.012, WALL_Z + 0.002); wallThings.add(plate);
        }
      });
    }
  }
  // ---- the real things (CC0 models and a scanned plaster from Poly Haven, in assets/workshop): loaded once, the first time
  let shop = null, fernObj = null, mugProp = null;
  function put(o, { x, z, y = TOP, ry = 0, rx = 0, s = 1, sx, sy, sz, top = false, wall = false }) {
    o.rotation.set(rx, ry, 0, "YXZ"); o.scale.set(sx || s, sy || s, sz || s); o.position.set(0, 0, 0); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3());
    o.position.set(x - c.x, top ? y - b.max.y : wall ? y - c.y : y - b.min.y, z - c.z);
  }
  const SHOP = [
    // (the desk stays our own oak: WoodenTable_03 is downloaded, but the drawn desk read better)
    ["desk_lamp_arm_01", (o) => put(o, { x: -1.32, z: -0.19, ry: 3.02, y: TOP - 0.088 })],      /* the model's y 0 is the desk's surface: its mounting screw and knob (y -0.02..-0.088) go through the top and sit under it */
    ["potted_plant_02", (o) => { const g = new THREE.Group(); g.add(o); put(g, { x: 1.12, z: -0.28, s: 0.6, ry: 0.4 });
      const lv = o.getObjectByName("potted_plant_02_leaves"); if (lv) { lv.userData.r0 = lv.rotation.clone(); fernObj = lv; } return g; }, ["plantPrim"]],
    ["measuring_tape_01", (o) => put(o, { x: 1.26, z: 0.1, ry: 0.6 })],
    ["made/pen", (o) => put(o, { x: -0.62, z: -0.12, ry: 0.35, rx: Math.PI / 2 })],
    ["made/eraser", (o) => put(o, { x: -0.5, z: -0.2, ry: -0.5 })],
    ["made/mug_set", (o) => put(o, { x: -0.98, z: -0.22, ry: -2.2 }), ["mugPrim", "coasterPrim"]],
    ["made/knife", (o) => put(o, { x: -1.12, z: 0.55, ry: 2.5 }), ["knifePrim"]],
    ["screwdriver", (o) => put(o, { x: -0.18, y: TOP + 0.7, z: WALL_Z + 0.04, wall: true })],
    ["pliers", (o) => put(o, { x: -0.08, y: TOP + 0.7, z: WALL_Z + 0.035, wall: true })],
    ["adjustable_wrench", (o) => put(o, { x: 0.02, y: TOP + 0.68, z: WALL_Z + 0.035, wall: true })],
  ];
  function loadWorkshop() {
    if (shop) return; shop = new THREE.Group(); world.add(shop); const L = new GLTFLoader();
    S.wsTotal = SHOP.length; S.wsDone = 0; const done = () => { S.wsDone++; };      /* the models; each scanned texture below adds itself */
    for (const [id, place, hide] of SHOP) L.load(id.startsWith("made/") ? `../../shared/skate-assets/workshop/${id}.glb` : `../../shared/skate-assets/workshop/${id}/${id}_1k.gltf`, (g) => {
      const o = g.scene; o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
      const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); const r = place(o, size) || o; shop.add(r);
      r.userData.prop = true; r.userData.id = id; r.userData.homeP = r.position.clone(); r.userData.homeQ = r.quaternion.clone(); r.userData.homeP0 = r.position.clone(); r.userData.homeQ0 = r.quaternion.clone(); r.userData.baseY = r.position.y; S.focusables = null;
      if (id === "made/mug_set") { const bb = new THREE.Box3().setFromObject(r), c = bb.getCenter(new THREE.Vector3()); r.userData.steamOff = new THREE.Vector3(c.x - r.position.x, bb.max.y - r.position.y, c.z - r.position.z); mugProp = r; }
      if (hide) for (const n of hide) { const h = world.getObjectByName(n); if (h) h.visible = false; }
      done();
    }, undefined, done);
    // scanned textures at their real size (2k): painted plaster on the wall (2 × 2 m a tile), oak planks on the desk (1.2 × 1.2 m)
    const tl = new THREE.TextureLoader(), T = (dir, f, rep, srgb) => { S.wsTotal++; const t = tl.load(`../../shared/skate-assets/workshop/${dir}/${f}.jpg`, done, undefined, done); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
    const wallM = world.getObjectByName("wall").material, wr = [9 / 2, 2.6 / 2];
    wallM.map = T("painted_plaster_wall_2k", "Diffuse", wr, true); wallM.normalMap = T("painted_plaster_wall_2k", "nor_gl", wr); wallM.roughnessMap = T("painted_plaster_wall_2k", "Rough", wr);
    wallM.roughness = 1; wallM.color.set("#fff3e4"); wallM.normalScale.set(1, 1); wallM.needsUpdate = true;
    const deskM = world.getObjectByName("deskTop").material[2], dr = [DESK.w / 1.2, DESK.d / 1.2];
    deskM.map = T("oak_wood_planks_2k", "Diffuse", dr, true); deskM.normalMap = T("oak_wood_planks_2k", "nor_gl", dr); deskM.roughnessMap = T("oak_wood_planks_2k", "Rough", dr);
    deskM.roughness = 1; deskM.color.set("#ffffff"); deskM.needsUpdate = true;
    const edgeM = world.getObjectByName("deskTop").material[4]; edgeM.map = T("oak_wood_planks_2k", "Diffuse", [DESK.w / 1.2, 0.04], true); edgeM.color.set("#e8d2bd"); edgeM.needsUpdate = true;
    drawerM.map = T("oak_wood_planks_2k", "Diffuse", [0.6, 0.6], true); drawerM.roughnessMap = T("oak_wood_planks_2k", "Rough", [0.6, 0.6]); drawerM.color.set("#e6cdb4"); drawerM.roughness = 1; drawerM.needsUpdate = true;
  }
  // the skate tool: a T, a socket at each end; it lies on the desk until taken
  const tool = new THREE.Group(); world.add(tool);
  {
    // the socket at the end of the stem sits on the nut; the bar across the top is what the hand turns
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 6), steelM); socket.position.y = 0.008;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.085, 16), steelM); stem.position.y = 0.058;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.13, 16).rotateZ(Math.PI / 2), steelM); bar.position.y = 0.1;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.075, 18).rotateZ(Math.PI / 2), darkM); grip.position.y = 0.1;
    for (const m of [socket, stem, bar, grip]) { m.castShadow = true; tool.add(m); }
    tool.userData.home = new THREE.Vector3(0.8, TOP + 0.0106, MAT.z + 0.2); tool.userData.homeQ = qAxis(Y, 0.35).multiply(qAxis(X, Math.PI / 2)); tool.position.copy(tool.userData.home); tool.quaternion.copy(tool.userData.homeQ);
  }
  // light through leaves: soft leaf shadows drifting over the desk
  const leaves = (() => {
    const tex = canvasTex(1024, 1024, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      // outside the window's patch it is a little darker; inside, the bars of its lattice cross it (a little skewed: the light comes in at an angle)
      g.fillStyle = "rgba(14,10,6,.32)"; g.fillRect(0, 0, w, h);
      g.save(); g.translate(w * 0.5, h * 0.48); g.transform(1, 0, -0.28, 1, 0, 0); g.filter = "blur(16px)"; g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.fillRect(-w * 0.36, -h * 0.4, w * 0.72, h * 0.8); g.restore();
      g.globalCompositeOperation = "source-over"; g.save(); g.translate(w * 0.5, h * 0.48); g.transform(1, 0, -0.28, 1, 0, 0); g.filter = "blur(5px)"; g.fillStyle = "rgba(14,10,6,.5)";
      for (let i = -2; i <= 2; i++) g.fillRect(i * w * 0.18 - 5, -h * 0.42, 10, h * 0.84);
      for (let j = -1; j <= 1; j++) g.fillRect(-w * 0.38, j * h * 0.27 - 5, w * 0.76, 10);
      g.restore(); g.filter = "blur(6px)"; fernShadow(g, w * 0.7, h, 9, 0.42); g.filter = "none";
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(DESK.w, DESK.d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
    m.position.set(0, TOP + 0.0025, DESK.z); m.renderOrder = 3; m.visible = false; world.add(m); return m;      /* (the flat stand-in, now off: the sun below does it for real) */
  })();
  // ---- the sun: low and warm through a window, broken by the leaves of a plant outside it. A spot light with a mask (the leaves, the
  // window's bars): bright patches with soft-edged leaf shadows on the wall, the pegboard and the desk, and every thing casts its own
  // shadow in it. The leaves stir: the light's aim drifts a little.
  const sunCookie = (() => {
    let sd = 23; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const layer = () => { const c = document.createElement("canvas"); c.width = c.height = 1024; return c; };
    const leaf = (g, x, y, L, a, al) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgba(0,0,0,${al})`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.3, -L * 0.28, L * 0.75, -L * 0.22, L, 0); g.bezierCurveTo(L * 0.75, L * 0.22, L * 0.3, L * 0.28, 0, 0); g.fill(); g.restore(); };
    const branch = (g, x0, y0, x1, y1, n, Lmin, Lmax, blur, al) => {
      g.filter = `blur(${blur}px)`; g.strokeStyle = `rgba(0,0,0,${al * 0.8})`; g.lineWidth = 3 + blur * 0.3; const cx = (x0 + x1) / 2 + (rr() - 0.5) * 160, cy = (y0 + y1) / 2 + (rr() - 0.5) * 160;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
      for (let i = 0; i < n; i++) { const t = 0.15 + (i / n) * 0.85, u = 1 - t, px = u * u * x0 + 2 * u * t * cx + t * t * x1, py = u * u * y0 + 2 * u * t * cy + t * t * y1, dir = Math.atan2(y1 - y0, x1 - x0);
        leaf(g, px, py, Lmin + rr() * (Lmax - Lmin), dir + (i % 2 ? 1 : -1) * (0.6 + rr() * 0.7), al * (0.75 + rr() * 0.25)); }
    };
    const L = [layer(), layer(), layer()], frame = layer(), BL = [16, 8, 3.5], AL = [0.45, 0.7, 0.88];
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + rr() * 0.4, r0 = 560, r1 = 150 + rr() * 260, k = i % 3;
      branch(L[k].getContext("2d"), 512 + Math.cos(a) * r0, 512 + Math.sin(a) * r0, 512 + Math.cos(a + (rr() - 0.5) * 0.8) * r1, 512 + Math.sin(a + (rr() - 0.5) * 0.8) * r1, 10 + (i % 4) * 2, 55, 120, BL[k], AL[k]); }
    { const g = L[0].getContext("2d"); for (let i = 0; i < 26; i++) { g.filter = `blur(${6 + rr() * 10}px)`; leaf(g, 150 + rr() * 724, 150 + rr() * 724, 50 + rr() * 80, rr() * TAU, 0.35 + rr() * 0.35); } }
    { const g = frame.getContext("2d"); g.filter = "blur(22px)"; g.fillStyle = "rgba(0,0,0,.9)"; g.fillRect(-60, -60, 1144, 110); g.fillRect(-60, 974, 1144, 110); g.fillRect(-60, -60, 110, 1144); g.fillRect(974, -60, 110, 1144);
      g.filter = "blur(9px)"; g.save(); g.translate(560, 512); g.rotate(0.12); g.fillRect(-11, -560, 22, 1120); g.restore(); g.filter = "none"; }
    const out = document.createElement("canvas"); out.width = out.height = 768; const o = out.getContext("2d");
    const SW = [[0.011, 0.35, 0.6], [0.018, 0.55, 1.1], [0.026, 0.8, 1.6]];        /* per layer: sway angle, its pace, a gust pace */
    // OPT: what the dust playground (?tech=dust-motes) can change in the mask. At its defaults the mask is drawn exactly as it always was.
    const OPT = { custom: false, amp: 1, density: 1, frame: true, blur: 0, strength: 1, speed: 1, ph: 0, dirty: false, onDraw: null };
    const tmp = document.createElement("canvas"); tmp.width = tmp.height = 768; const tg = tmp.getContext("2d");
    const draw = (t) => {
      o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = "#fff"; o.fillRect(0, 0, 768, 768);
      L.forEach((c, k) => { const [amp0, f1, f2] = SW[k], amp = amp0 * OPT.amp, a = Math.sin(t * f1 + k) * amp + Math.sin(t * f2 + k * 2.3) * amp * 0.35, dx = Math.sin(t * f1 * 0.8 + k * 1.7) * amp * 260;
        for (let pass = 0; pass < (OPT.density > 1 ? 2 : 1); pass++) { o.globalAlpha = pass ? OPT.density - 1 : Math.min(1, OPT.density);
          o.setTransform(0.75, 0, 0, 0.75, 384, 384); o.rotate(a); o.translate(dx, dx * 0.4); o.drawImage(c, -512, -512); } o.globalAlpha = 1; });
      if (OPT.frame) { o.setTransform(0.75, 0, 0, 0.75, 0, 0); o.drawImage(frame, 0, 0); }
      o.setTransform(1, 0, 0, 1, 0, 0);
      if (OPT.strength < 1) { o.globalAlpha = 1 - OPT.strength; o.fillStyle = "#fff"; o.fillRect(0, 0, 768, 768); o.globalAlpha = 1; }
      if (OPT.blur > 0) { tg.clearRect(0, 0, 768, 768); tg.drawImage(out, 0, 0); o.fillStyle = "#fff"; o.fillRect(0, 0, 768, 768); o.filter = `blur(${OPT.blur}px)`; o.drawImage(tmp, 0, 0); o.filter = "none"; }
      if (OPT.onDraw) OPT.onDraw(out);
    };
    draw(0); const t = new THREE.CanvasTexture(out); t.colorSpace = THREE.SRGBColorSpace; t.userData.draw = draw; t.userData.opt = OPT; return t;
  })();
  const sunL = new THREE.SpotLight("#ffd09a", 0, 0, 0.36, 0.5, 0);
  sunL.map = sunCookie; sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048); sunL.shadow.bias = -0.0002; sunL.shadow.normalBias = 0.002; sunL.shadow.radius = 4;
  sunL.shadow.camera.near = 1.5; sunL.shadow.camera.far = 9; sunL.userData.keep = true; sunL.name = "sunLight";
  sunL.position.set(2.6, TOP + 3.0, 2.2); sunL.target.position.set(-0.2, TOP + 0.25, WALL_Z + 0.25); world.add(sunL, sunL.target);
  const sunAim = sunL.target.position.clone();
  const MOOD = { key: "#ffd9b0", ki: 1.15, fill: "#9db0ff", fi: 0.3, bg: "#1f1915", floor: "#1f1915", env: 0.3, keyAt: [1.6, 1.6, 1.4], keyFix: [MAT.x, MAT.z], shadow: 1.75, shadowSoft: 9, shadowI: 0.45 };
  // the orange technical outlines: where the next part goes
  const guides = new THREE.Group(); world.add(guides);
  const guideM = new THREE.LineDashedMaterial({ color: "#f07d2c", dashSize: 0.006, gapSize: 0.004, transparent: true, opacity: 0.95, depthTest: false });
  const ring = (r, axis = "y") => { const pts = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * TAU; pts.push(axis === "y" ? new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r) : new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); } const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), guideM); l.computeLineDistances(); l.renderOrder = 6; return l; };
  const rect = (w, d) => { const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]].map(([x, z]) => new THREE.Vector3(x, 0, z)); const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), guideM); l.computeLineDistances(); l.renderOrder = 6; return l; };

  // ------------------------------------------------------------------ the DOM: the steps, a line for hints, a ring while something is screwed
  const hud = document.createElement("div"); hud.className = "ghud bhud";
  hud.innerHTML = `<div class="bq-row"><button type="button" class="bq-h" aria-expanded="false" aria-label="All the steps"><b>Build</b><em class="bq-n"></em><svg class="bq-c" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></button><button type="button" class="bq-q" aria-pressed="false" aria-label="Controls">?</button></div>
    <ol class="bsteps"></ol><p class="bkeys"><span><b>Drag</b>carry</span><span><b>Wheel · Q E</b>turn it</span><span><b>Double-click</b>look closer</span><span><b>Right-click</b>versions</span><span><b>Tool on a truck</b>take it apart</span><span><b>Knife, card</b>click to take</span></p><div class="bdone"><button type="button" data-ride>Ride it</button><button type="button" data-look>Look at it</button></div>`;
  const msg = document.createElement("div"); msg.className = "gmsg bmsg";
  const pad = document.createElement("div"); pad.className = "bpad";
  const ringEl = document.createElement("div"); ringEl.className = "bring"; ringEl.innerHTML = `<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" class="bt"/><circle cx="22" cy="22" r="18" class="bh"/><circle cx="22" cy="22" r="18" class="bq"/></svg>`;
  const fx = document.createElement("div"); fx.className = "bfx"; fx.setAttribute("aria-hidden", "true");
  const vw = document.createElement("div"); vw.className = "bvers"; vw.setAttribute("role", "menu");
  // a small reset, bottom right: the tools and the things on the desk back to where they started (the work on the board stays)
  const resetBtn = document.createElement("button"); resetBtn.type = "button"; resetBtn.className = "breset"; resetBtn.setAttribute("aria-label", "Put things back"); resetBtn.title = "Put things back (what is on the board stays)";
  resetBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v3.8h3.8"/></svg>`;
  resetBtn.onclick = () => resetTools();
  sheet.append(fx, pad, hud, msg, ringEl, vw, resetBtn);
  const QKEY = "skate.build.steps2";
  const showSteps = (on, keep = true) => { hud.classList.toggle("open", on); hud.querySelector(".bq-h").setAttribute("aria-expanded", String(on)); if (keep) try { localStorage.setItem(QKEY, on ? "1" : "0"); } catch (_) {} };
  hud.querySelector(".bq-h").onclick = () => showSteps(!hud.classList.contains("open"));
  { let o = false; try { o = localStorage.getItem(QKEY) === "1"; } catch (_) {} showSteps(o, false); }
  // the controls: shown for a while on the way in, then they go; the "?" brings them back
  const showKeys = (on) => { clearTimeout(S.keysT); hud.classList.toggle("keys", on); hud.querySelector(".bq-q").setAttribute("aria-pressed", String(on)); };
  hud.querySelector(".bq-q").onclick = () => showKeys(!hud.classList.contains("keys"));
  // the lab's back arrow (top left): in the build it leaves the build, not the page
  document.addEventListener("click", (e) => { if (S.active && e.target.closest && e.target.closest(".labback")) { e.preventDefault(); e.stopPropagation(); exit(); } }, true);
  const setMsg = (t, kind = "hint") => { msg.textContent = t; msg.className = "gmsg bmsg on " + (kind === "hint" ? "tip" : kind); };
  hud.querySelector("[data-look]").onclick = () => exit();
  hud.querySelector("[data-ride]").onclick = () => { exit(); if (onRide) onRide(); };

  // ------------------------------------------------------------------ the parts, as they sit on the finished board (world, unturned)
  let P = null;
  const pose = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() });
  const centerOf = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  const sizeOf = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  function prep() {
    root.quaternion.identity(); root.updateMatrixWorld(true);
    for (const i of LIST) { i.obj.position.copy(i.basePos); i.obj.quaternion.copy(i.baseQuat); }
    root.updateMatrixWorld(true);
    const boxOf = (items) => { const b = new THREE.Box3(); for (const i of items) if (i.obj.visible && !i.hidden && i.obj.scale.lengthSq() > 1e-6) b.expandByObject(i.obj); return b; };
    for (const i of LIST) { const par = i.obj.parent; i.A = { p: par.localToWorld(i.basePos.clone()), q: par.getWorldQuaternion(new THREE.Quaternion()).multiply(i.baseQuat), parInv: par.matrixWorld.clone().invert(), parQi: par.getWorldQuaternion(new THREE.Quaternion()).invert() }; }
    const deck = LIST.filter((i) => i.key === "deck" || i.key === "grip");
    const isWheel = (i) => WHEEL_KEYS.includes(i.key), isAxleNut = (i) => i.key === "axle_nut";
    const trucks = {}; for (const T of ["F", "B"]) trucks[T] = LIST.filter((i) => i.truck === T && i.key !== "bolt" && i.key !== "nut" && !isWheel(i) && !isAxleNut(i));
    const wheelSets = []; for (const T of ["F", "B"]) for (const sd of ["L", "R"]) { const parts = LIST.filter((i) => i.truck === T && i.side === sd && isWheel(i)); const w = parts.find((i) => i.key === "wheel" && i.obj.scale.lengthSq() > 1e-6) || parts.find((i) => i.key === "wheel_conical") || parts[0]; wheelSets.push({ T, sd, parts, c: centerOf(w.obj), size: sizeOf(w.obj) }); }
    const axleNuts = LIST.filter(isAxleNut).map((i) => ({ i, T: i.truck, sd: i.side, c: centerOf(i.obj), size: sizeOf(i.obj) }));
    const bolts = LIST.filter((i) => i.key === "bolt"), nuts = LIST.filter((i) => i.key === "nut");
    const deckBox = boxOf(deck), fullBox = boxOf(LIST), tBox = { F: boxOf(trucks.F), B: boxOf(trucks.B) };
    const bp = (T) => { const b = trucks[T].find((i) => i.key === "baseplate"); return b ? centerOf(b.obj) : tBox[T].getCenter(new THREE.Vector3()); };
    const C = { F: bp("F"), B: bp("B") };
    const holes = bolts.map((b) => ({ c: centerOf(b.obj), size: sizeOf(b.obj) }));
    const nutAt = holes.map((h) => { let best = null, bd = 9; for (const n of nuts) { const c = centerOf(n.obj), d = Math.hypot(c.x - h.c.x, c.z - h.c.z); if (d < bd) { bd = d; best = { c, size: sizeOf(n.obj) }; } } return best; });
    return { deck, trucks, wheelSets, axleNuts, bolts, nuts, deckBox, fullBox, tBox, C, holes, nutAt };
  }
  const items = [];
  function makeItem(kind, parts, pivot, extra = {}) { const it = { kind, parts, pivot: pivot.clone(), cur: pose(), goal: pose(), mount: null, lift: 0, tilt: new THREE.Vector3(), ...extra }; items.push(it); return it; }
  const setPose = (o, p, q) => { o.p.copy(p); o.q.copy(q); };
  const DZ = MAT.z - 0.05;                           // where the deck lies on the mat
  const deckPose = (state) => { const r = deckPose0(state); r.q.premultiply(qAxis(Y, S.deckYaw || 0));
    if (S.deckOff) { r.p.x += S.deckOff.x; r.p.z += S.deckOff.y; } r.p.y += 0.022 * (S.deckLiftK || 0); return r; };      /* nudged by hand; lifted while held */
  const deckPose0 = (state) => {
    if (state === "over") return { p: new THREE.Vector3(MAT.x, TOP + P.deckBox.max.y + 0.0025, DZ), q: qAxis(X, Math.PI) };
    return resting();       /* grip up: it rests on whatever is under each end (wheels, a bare truck, or the tail itself) and leans accordingly */
  };
  function resting() {
    const end = (E) => {
      if (wheelI.some((w) => w.mount && w.mount.T === E) && truckAt(E)) { const ws = P.wheelSets.filter((w) => w.T === E); return [P.C[E].x, Math.min(...ws.map((w) => w.c.y - w.size.y / 2))]; }
      if (truckAt(E)) return [P.C[E].x, P.tBox[E].min.y];
      return [(P.C[E].x > 0 ? P.deckBox.max.x : P.deckBox.min.x) * 0.9, P.deckBox.min.y + 0.012];
    };
    const [xF, yF] = end("F"), [xB, yB] = end("B"), th = Math.atan(-(yF - yB) / (xF - xB)), at = (x, y) => x * Math.sin(th) + y * Math.cos(th);
    // nothing may go below the desk (or the mat on it): the ends, and the middle of the deck's underside, which is its lowest point when it lies flat
    const low = Math.min(at(xF, yF), at(xB, yB), at(0, P.deckBox.min.y), at(P.deckBox.min.x * 0.5, P.deckBox.min.y), at(P.deckBox.max.x * 0.5, P.deckBox.min.y));
    return { p: new THREE.Vector3(MAT.x, TOP - low + 0.0025, DZ), q: qAxis(Z, th) };
  }
  let deckItem = null, trucksI = {}, boltI = [], nutI = [], wheelI = [], axleI = [], deckState = "up", flip = null;
  const truckLooseQ = (yaw) => qAxis(Y, yaw).multiply(qAxis(X, Math.PI));          // baseplate down, axle up, turned by yaw
  const truckRest = (T) => P.tBox[T].max.y - P.C[T].y;
  const inTray = (side) => new THREE.Vector3(TRAY.x + (side < 0 ? -1 : 1) * TRAY.w / 4 + (rnd() - 0.5) * 0.06, 0, TRAY.z + (rnd() - 0.5) * 0.08);
  function layout() {
    items.length = 0; deckState = "up"; flip = null; S.tool = false; S.sw = null; S.toolNut = null; S.swOff = 0; seed = 11; S.deckYaw = 0; S.deckOff = new THREE.Vector2(); S.deckLift = 0; S.deckLiftK = 0;
    deckItem = makeItem("deck", P.deck, new THREE.Vector3()); const dp = deckPose("up"); setPose(deckItem.cur, dp.p, dp.q); setPose(deckItem.goal, dp.p, dp.q);
    // the trucks in front on the mat, baseplates down; one of them turned
    const tp = { F: new THREE.Vector3(0.22, 0, MAT.z + 0.2), B: new THREE.Vector3(-0.22, 0, MAT.z + 0.2) }, yaw0 = { F: 0, B: Math.PI / 2 };
    for (const T of ["F", "B"]) { const it = makeItem("truck", P.trucks[T], P.C[T], { T, yaw: yaw0[T], yaw0: yaw0[T], open: false, slots: null }); trucksI[T] = it; it.cur.p.set(tp[T].x, TOP + truckRest(T), tp[T].z); it.cur.q.copy(truckLooseQ(it.yaw)); setPose(it.goal, it.cur.p, it.cur.q); }
    // bolts lying in the tray's left half, nuts and axle nuts flat in its right half
    // knolled: the bolts side by side (heads to the back), the nuts in a row, then the axle nuts; the wheels in a row above them
    const ROW = 0.47;
    boltI = P.bolts.map((b, k) => { const h = P.holes[k], it = makeItem("bolt", [b], h.c, { k }); it.loose = { q: qAxis(X, -Math.PI / 2), y: TOP + 0.002 + Math.max(h.size.x, h.size.z) / 2 };
      it.cur.p.set(-0.91 + (k % 4) * 0.05, it.loose.y, MAT.z + 0.14 + Math.floor(k / 4) * 0.08); it.cur.q.copy(it.loose.q); setPose(it.goal, it.cur.p, it.cur.q); return it; });
    nutI = P.nuts.map((n, k) => { const it = makeItem("nut", [n], centerOf(n.obj), { k, s: 1, spin: 0, torque: 0 }); it.loose = { q: new THREE.Quaternion(), y: TOP + 0.002 + sizeOf(n.obj).y / 2 };
      it.cur.p.set(0.7 + (k % 4) * 0.05, it.loose.y, MAT.z - 0.14 + Math.floor(k / 4) * 0.06); it.cur.q.copy(it.loose.q); setPose(it.goal, it.cur.p, it.cur.q); return it; });
    // the wheels (bearings in) lying flat on the desk to the left; the axle nuts in the tray
    wheelI = P.wheelSets.map((w, k) => { const it = makeItem("wheel", w.parts, w.c, { k, s: 1 }); it.loose = { q: qAxis(X, Math.PI / 2), y: TOP + w.size.z / 2 + 0.001 };
      it.cur.p.set(-0.88 + (k % 2) * 0.1, it.loose.y, MAT.z - 0.15 + Math.floor(k / 2) * 0.1); it.cur.q.copy(it.loose.q); setPose(it.goal, it.cur.p, it.cur.q); return it; });
    axleI = P.axleNuts.map((a, k) => { const it = makeItem("axlenut", [a.i], a.c, { k, s: 1, spin: 0, torque: 0 }); it.loose = { q: qAxis(X, Math.PI / 2), y: TOP + 0.004 + a.size.z / 2 };
      it.cur.p.set(0.7 + k * 0.05, it.loose.y, MAT.z + 0.05); it.cur.q.copy(it.loose.q); setPose(it.goal, it.cur.p, it.cur.q); return it; });
    spareBushings(); gripInit();
    // a contact shadow under each thing on the desk
    // (the small hardware gets only a faint, tight one: the light's own shadow does the rest)
    for (const it of items) it.home0 = it.cur.p.clone();
    for (const it of items) { it.blob = it === deckItem ? blobFor(0.95, 0.3) : it.kind === "truck" ? blobFor(0.15, 0.09) : it.kind === "wheel" ? blobFor(0.065, 0.065) : blobFor(0.016, 0.016); it.blobK = it === deckItem ? 0.5 : it.kind === "truck" ? 0.4 : it.kind === "wheel" ? 0.32 : 0.16; }
    S.step = "grip"; S.pan.set(0, 0); S.zoom = 1; S.qPrev = null; S.qFlash = null; steps();
  }
  // a mounted item's place: from the deck's frame (and, for the wheel things, the truck that is on that end)
  const _v = new THREE.Vector3();
  const atDeck = (c, out) => out.copy(c).applyQuaternion(deckItem.cur.q).add(deckItem.cur.p);
  function slotOf(T, sd) { return P.wheelSets.find((w) => w.T === T && w.sd === sd); }
  function mountedGoal(it, out) {
    const Dq = deckItem.cur.q, m = it.mount;
    if (it.kind === "tpart") { const tr = trucksI[m.T], sl = tr.slots[m.j], ax = kpAxis(tr); out.p.copy(atTruck(tr, sl.c)).addScaledVector(ax, 0.035 * (it.s || 0)); out.q.copy(tr.cur.q);
      if (it.sub === "nut") { it.axis = ax; out.q.premultiply(qAxis(ax, -it.spin)); } return; }
    if (it.kind === "bolt") { atDeck(P.holes[m.h].c, out.p); out.q.copy(Dq); return; }
    if (it.kind === "truck") { out.q.copy(Dq); if (it.T !== m.E) out.q.multiply(qAxis(Y, Math.PI)); atDeck(P.C[m.E], out.p); return; }
    if (it.kind === "nut") { _v.copy(P.nutAt[m.h].c).add(new THREE.Vector3(0, -0.016 * it.s, 0)); atDeck(_v, out.p); it.axis = new THREE.Vector3(0, -1, 0).applyQuaternion(Dq); out.q.copy(qAxis(it.axis, -it.spin)).multiply(Dq); return; }
    if (it.kind === "wheel") { const sl = slotOf(m.T, m.sd), out1 = Math.sign(sl.c.z) || 1; _v.copy(sl.c).add(new THREE.Vector3(0, 0, out1 * 0.05 * it.s)); atDeck(_v, out.p);
      out.q.copy(Dq).multiply(P.wheelSets[it.k].sd === m.sd ? new THREE.Quaternion() : qAxis(Y, Math.PI)); return; }
    if (it.kind === "axlenut") { const an = P.axleNuts.find((a) => a.T === m.T && a.sd === m.sd), o = Math.sign(an.c.z) || 1; _v.copy(an.c).add(new THREE.Vector3(0, 0, o * 0.012 * it.s)); atDeck(_v, out.p);
      it.axis = new THREE.Vector3(0, 0, o).applyQuaternion(Dq); out.q.copy(qAxis(it.axis, -it.spin)).multiply(Dq).multiply(P.axleNuts[it.k].sd === m.sd ? new THREE.Quaternion() : qAxis(Y, Math.PI)); return; }
  }

  // ------------------------------------------------------------------ the steps
  const tight = (arr) => arr.filter((n) => n.torque >= 1).length;
  const STEPS = [["grip", "Grip on", () => ""], ["cut", "Grip cut", () => ""], ["bolts", "Bolts in", () => `${boltI.filter((b) => b.mount).length}/8`], ["flip", "Turn it over", () => ""], ["trucks", "Trucks on", () => `${["F", "B"].filter((T) => trucksI[T].mount).length}/2`],
    ["nuts", "Nuts, tight", () => `${tight(nutI)}/8`], ["wheels", "Wheels on", () => `${wheelI.filter((w) => w.mount).length}/4`], ["axle", "Axle nuts, snug", () => `${tight(axleI)}/4`], ["done", "Done", () => ""]];
  function steps() {
    const order = STEPS.map((s) => s[0]), now = order.indexOf(S.step);
    // a step just done stays a moment with its tick; then the next one comes in
    if (S.qPrev != null && S.qPrev !== S.step && now > order.indexOf(S.qPrev)) { S.qFlash = { i: order.indexOf(S.qPrev), until: performance.now() + 1100 }; clearTimeout(S.qT); S.qT = setTimeout(() => { S.qEnter = performance.now() + 700; steps(); }, 1150); }
    S.qPrev = S.step;
    const fl = S.qFlash && performance.now() < S.qFlash.until ? S.qFlash.i : -1, entering = performance.now() < (S.qEnter || 0);
    hud.querySelector(".bsteps").innerHTML = STEPS.map(([k, t, n], i) => `<li class="${i < now ? "ok" : i === now ? "on" : ""}${i === fl ? " just" : ""}${i === now && fl >= 0 ? " wait" : ""}${i === now && entering ? " enter" : ""}"><span aria-hidden="true">${i < now ? "✓" : i === now ? "◆" : "◇"}</span><b>${t}</b><em>${n()}</em></li>`).join("");
    hud.querySelector(".bq-n").textContent = `${Math.min(now, STEPS.length - 1)}/${STEPS.length - 1}`;
    hud.classList.toggle("fin", S.step === "done"); if (S.step === "done") showSteps(true, false);
    const screwing = S.step === "nuts" ? nutI : axleI;
    const HINT = { grip: G.stage === "sheet" ? "Peel the backing off the grip sheet: drag it from the sheet" : G.stage === "peeled" ? "Lay the sheet on the deck: hold it over it, let it come down" : (S.card ? "Sweep the bubbles out to the edge with the card" : "Take the card and sweep the bubbles out · or take the tool to go on"),
      cut: G.stage === "score" ? (S.tool ? "Run the tool along the glowing edge to mark the line" : "Take the tool and run it along the deck's edge") : (S.knife ? "Follow the glowing line with the knife · red: off the line, go over it again" : "Take the knife (on the desk, left) and cut along the line"),
      bolts: G.stage === "sand" && gripBad() ? (S.knife ? "Run the knife over the red bits · a click off the deck puts it down" : "Paper sticks out here and there · take the knife or the tool, red shows where · or go on with the bolts") : "Drag the bolts from the tray into the holes", flip: "Turn the deck over: click it, or drag it a little",
      trucks: "Set the trucks on the bolts: they turn kingpin-in by themselves",
      nuts: nutI.every((n) => n.mount) ? (S.tool ? "Circle a nut to tighten it · click anywhere else to put the tool down" : "Circle a nut with a finger to run it down · then take the tool") : "Drop the nuts onto the bolts",
      wheels: "Slide the wheels onto the axles",
      axle: axleI.every((n) => n.mount) ? (S.tool ? "Circle an axle nut: snug, so the wheel still spins · click elsewhere to put the tool down" : "Circle an axle nut with a finger · then take the tool") : "Drop the axle nuts onto the axles",
      done: "Built. It stands on its wheels." };
    setMsg(HINT[S.step], S.step === "done" ? "ok" : "hint");
    drawGuides();
  }
  function drawGuides() {
    while (guides.children.length) guides.remove(guides.children[0]);
    if (G.guide && G.stage !== "off") gripGuideDraw();
    const g0 = deckItem.goal, at = (c) => c.clone().applyQuaternion(g0.q).add(g0.p);
    if (S.step === "bolts") for (let h = 0; h < 8; h++) { if (boltI.some((b) => b.mount && b.mount.h === h)) continue; const r = ring(0.009); r.position.copy(at(P.holes[h].c)); r.position.y = TOP + P.deckBox.max.y - P.deckBox.min.y + 0.002; guides.add(r); }
    if (S.step === "trucks") for (const E of ["F", "B"]) { if (["F", "B"].some((T) => trucksI[T].mount && trucksI[T].mount.E === E)) continue; const g = rect(0.08, 0.06); g.position.copy(at(P.C[E])); g.position.y = TOP + P.deckBox.max.y + 0.03; guides.add(g); }
    if (S.step === "nuts") for (let h = 0; h < 8; h++) { if (nutI.some((n) => n.mount && n.mount.h === h)) continue; const r = ring(0.008); r.position.copy(at(P.nutAt[h].c)); r.position.y += 0.03; guides.add(r); }
    if (S.step === "wheels") for (const w of P.wheelSets) { if (wheelI.some((x) => x.mount && x.mount.T === w.T && x.mount.sd === w.sd)) continue; const r = ring(w.size.y / 2, "z"); r.position.copy(at(w.c)); guides.add(r); }
    if (S.step === "axle") for (const a of P.axleNuts) { if (axleI.some((x) => x.mount && x.mount.T === a.T && x.mount.sd === a.sd)) continue; const r = ring(0.01, "z"); r.position.copy(at(a.c)); guides.add(r); }
  }
  function advance() {
    if (S.step === "done") return;
    const tightN = nutI.every((n) => n.mount && n.torque >= 1), tightA = axleI.every((n) => n.mount && n.torque >= 1);
    const st = ["sheet", "peeled", "smooth"].includes(G.stage) ? "grip" : ["score", "cut"].includes(G.stage) ? "cut" : !boltI.every((b) => b.mount) ? "bolts" : !(trucksI.F.mount && trucksI.B.mount) ? (deckState === "over" ? "trucks" : "flip") : !tightN ? "nuts"
      : !wheelI.every((w) => w.mount) ? "wheels" : !tightA ? "axle" : "done";
    if (st === "done") { S.step = "done"; S.tool = false; if (deckState === "over") { deckState = "wheels"; flip = { t: 0, to: "wheels" }; } else deckState = "wheels"; }
    else S.step = st;
    steps();
  }

  // ------------------------------------------------------------------ grip tape, the first job. The deck starts bare; a sheet of grip lies on the desk with
  // its backing on. Peel the backing (drag it from the sheet), lay the sheet on the deck, press it down from the middle out (bubbles you do
  // not push out stay), run the tool along the deck's edge to mark the line, cut along it with the knife (more than ~2 mm off leaves paper
  // sticking out or a gap; a jerk leaves a notch), sand what sticks out with the tool. The bolts poke their own holes.
  const G = { stage: "off" };
  const GW = 2048, GH = 512, gX0 = -0.4033, gXL = 0.8166, gZ0 = -0.1048, gZL = 0.2096;
  const gripLI = () => LIST.find((i) => i.key === "grip");
  const toCv = (x, z) => [((x - gX0) / gXL) * GW, (1 - (z - gZ0) / gZL) * GH];
  function gripOutline() {     // the deck's top edge, as points round it (deck frame), each with its outward normal and the height there
    if (G.ol) return G.ol;
    const pos = gripLI().obj.geometry.attributes.position, bbm = gripLI().obj.geometry.boundingBox, N = 160, cx = (bbm.min.x + bbm.max.x) / 2, ax = (bbm.max.x - bbm.min.x) / 2, az = bbm.max.z;
    const best = new Array(N).fill(null), K = (u, w) => Math.floor(((Math.atan2(w, u) + Math.PI) / TAU) * N) % N;
    for (let i = 0; i < pos.count; i++) { const u = (pos.getX(i) - cx) / ax, w = pos.getZ(i) / az, r = Math.hypot(u, w), k = K(u, w); if (!best[k] || r > best[k].r) best[k] = { r, x: pos.getX(i), z: pos.getZ(i), y: pos.getY(i) }; }
    for (let i = 0; i < pos.count; i++) { const u = (pos.getX(i) - cx) / ax, w = pos.getZ(i) / az, r = Math.hypot(u, w), bk = best[K(u, w)]; if (bk && r > bk.r - 0.012 && pos.getY(i) > bk.y) bk.y = pos.getY(i); }
    const pts = best.filter(Boolean).map((q) => new THREE.Vector3(q.x, q.y, q.z));
    const n = pts.length, nr = pts.map((q, i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], t = new THREE.Vector3(c.x - a.x, 0, c.z - a.z).normalize(), m = new THREE.Vector3(t.z, 0, -t.x);
      if (m.x * (q.x - cx) + m.z * q.z < 0) m.negate(); return m; });
    return (G.ol = { pts, nr, n, cx });
  }
  // the deck's top as a grid (deck frame): inside the edge, its height; outside, the nearest edge height and how far off it lies (the sheet droops there)
  function gripHeight() {
    if (G.hm) return G.hm;
    const NX = 96, NZ = 28, x0 = -0.47, x1 = 0.47, z0 = -0.15, z1 = 0.15, h = new Float32Array(NX * NZ).fill(NaN), pos = gripLI().obj.geometry.attributes.position, o = gripOutline().pts;
    for (let i = 0; i < pos.count; i++) { const ix = Math.round(((pos.getX(i) - x0) / (x1 - x0)) * (NX - 1)), iz = Math.round(((pos.getZ(i) - z0) / (z1 - z0)) * (NZ - 1)); if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue; const k = iz * NX + ix; if (!(h[k] >= pos.getY(i))) h[k] = pos.getY(i); }
    const inside = (x, z) => { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i].z > z) !== (o[j].z > z) && x < ((o[j].x - o[i].x) * (z - o[i].z)) / (o[j].z - o[i].z) + o[i].x) c = !c; return c; };
    const cx = (i) => x0 + (i / (NX - 1)) * (x1 - x0), cz = (j) => z0 + (j / (NZ - 1)) * (z1 - z0), src = [], In = new Uint8Array(NX * NZ);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; In[k] = inside(cx(i), cz(j)) ? 1 : 0; if (In[k] && !isNaN(h[k])) src.push([cx(i), cz(j), h[k]]); }
    const Y = new Float32Array(NX * NZ), D = new Float32Array(NX * NZ);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (In[k] && !isNaN(h[k])) { Y[k] = h[k]; continue; }
      let bd = 9, by = 0; for (const s of src) { const d = (s[0] - cx(i)) ** 2 + (s[1] - cz(j)) ** 2; if (d < bd) { bd = d; by = s[2]; } } Y[k] = by; D[k] = In[k] ? 0 : Math.sqrt(bd); }
    return (G.hm = { NX, NZ, x0, x1, z0, z1, Y, D });
  }
  const sheetY = (x, z) => { const m = gripHeight(), i = clamp(Math.round(((x - m.x0) / (m.x1 - m.x0)) * (m.NX - 1)), 0, m.NX - 1), j = clamp(Math.round(((z - m.z0) / (m.z1 - m.z0)) * (m.NZ - 1)), 0, m.NZ - 1), k = j * m.NX + i;
    return m.Y[k] + 0.0034 - Math.min(0.012, m.D[k] * 0.25); };      /* a little above the deck's own top, so its edge never shows through */
  const gCanvas = () => { const c = document.createElement("canvas"); c.width = GW; c.height = GH; return c; };
  function gripMaskDraw() {     // white where the grip is: inside the edge, pulled in where the cut went inside it; black holes where the bolts went through
    const o = gripOutline(), g = G.mask.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, GW, GH); g.fillStyle = "#fff"; g.beginPath();
    o.pts.forEach((q, i) => { const d = Math.min(0, G.off[i]), [x, y] = toCv(q.x + o.nr[i].x * d, q.z + o.nr[i].z * d); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill();
    g.fillStyle = "#000"; for (const bt of boltI) if (bt.mount) { const c = P.holes[bt.mount.h].c, [x, y] = toCv(c.x, c.z); g.beginPath(); g.ellipse(x, y, (0.0042 / gXL) * GW, (0.0042 / gZL) * GH, 0, 0, TAU); g.fill(); }
    G.maskTex.needsUpdate = true;
  }
  function gripBubblesDraw() {
    const g = G.bub.getContext("2d"), k = GW / gXL; g.fillStyle = "#000"; g.fillRect(0, 0, GW, GH);
    for (const u of G.bubbles) { if (u.gone) continue; const [x, y] = toCv(u.x, u.z), R = u.r * k, s = u.sq || 0;
      g.save(); g.translate(x, y); g.rotate(u.ang || 0); g.scale(1 - 0.32 * s, 1 + 0.26 * s);
      if (s > 0.04) { g.beginPath(); g.rect(-R * 2, -R * 2, R * 2 + R * (1 - 0.6 * s), R * 4); g.clip(); }       /* flat where the card's edge presses */
      const gr = g.createRadialGradient(R * 0.12 * s, 0, 0, 0, 0, R); gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(0.45, "rgba(255,255,255,.62)"); gr.addColorStop(0.8, "rgba(255,255,255,.18)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.restore(); }
    G.bubTex.needsUpdate = true;
    if (G.bubS) { const s2 = G.bubS.getContext("2d"), W2 = 1024, H2 = 320, k2 = W2 / 0.86; s2.fillStyle = "#000"; s2.fillRect(0, 0, W2, H2);
      for (const u of G.bubbles) { if (u.gone) continue; const x = (u.x / 0.86 + 0.5) * W2, y = (0.5 + u.z / 0.25) * H2, R = u.r * k2, s = u.sq || 0;
        s2.save(); s2.translate(x, y); s2.rotate(u.ang || 0); s2.scale(1 - 0.32 * s, 1 + 0.26 * s);
        if (s > 0.04) { s2.beginPath(); s2.rect(-R * 2, -R * 2, R * 2 + R * (1 - 0.6 * s), R * 4); s2.clip(); }
        const gr = s2.createRadialGradient(R * 0.12 * s, 0, 0, 0, 0, R); gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(0.45, "rgba(255,255,255,.62)"); gr.addColorStop(0.8, "rgba(255,255,255,.18)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        s2.fillStyle = gr; s2.beginPath(); s2.arc(0, 0, R, 0, TAU); s2.fill(); s2.restore(); }
      G.bubSTex.needsUpdate = true; }
  }
  function gripFringe() {      // the paper past the edge: a strip out along each point's normal, as wide as what sticks out there, drooping a little
    const o = gripOutline(), v = [], idx = [];
    o.pts.forEach((q, i) => { const w = Math.max(0, G.off[i]); v.push(q.x, q.y + 0.0009, q.z, q.x + o.nr[i].x * w, q.y + 0.0009 - Math.min(0.012, w * 0.25), q.z + o.nr[i].z * w); });
    for (let i = 0; i < o.n; i++) { const a = i * 2, c = ((i + 1) % o.n) * 2; idx.push(a, a + 1, c + 1, a, c + 1, c); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    if (G.fringe.geometry) G.fringe.geometry.dispose(); G.fringe.geometry = geo;
  }
  function gripScoreDraw() {
    const o = gripOutline(), v = [], uv = [], idx = []; let run = 0, s = 0;
    for (let i = 0; i < o.n; i++) { const i2 = (i + 1) % o.n; if (!G.scored[i] || !G.scored[i2]) { run = 0; continue; }
      const a1 = o.pts[i], a2 = o.pts[i2], n1 = o.nr[i], n2 = o.nr[i2], w1 = 0.0022 + 0.001 * Math.sin(i * 1.7), w2 = 0.0022 + 0.001 * Math.sin(i2 * 1.7), ds = Math.hypot(a2.x - a1.x, a2.z - a1.z);
      const base = v.length / 3;
      v.push(a1.x - n1.x * w1, a1.y + 0.0049, a1.z - n1.z * w1, a1.x + n1.x * w1 * 0.6, a1.y + 0.0049, a1.z + n1.z * w1 * 0.6, a2.x - n2.x * w2, a2.y + 0.0049, a2.z - n2.z * w2, a2.x + n2.x * w2 * 0.6, a2.y + 0.0049, a2.z + n2.z * w2 * 0.6);
      uv.push(s / 0.06, 0, s / 0.06, 1, (s + ds) / 0.06, 0, (s + ds) / 0.06, 1); s += ds; idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3); run++; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    if (G.score.geometry) G.score.geometry.dispose(); G.score.geometry = geo;
  }
  function gripGuideDraw() {      // the line to keep to: glowing where there is still work, red where the cut went wrong (paper out; fainter: a notch)
    if (!G.guide || !G.scored) return; const o = gripOutline(), v = [], uv = [], col = [], idx = [], w = 0.0045;
    const cOf = (k) => { if (G.stage === "score") return [1, 0.86, 0.55, G.scored[k] ? 0 : 1];
      if (!G.cut[k]) return [1, 0.9, 0.62, 1]; const f = G.off[k]; return f > 0.001 ? [1, 0.16, 0.1, 1] : f < -0.002 ? [1, 0.16, 0.1, 0.55] : [0.5, 1, 0.66, G.stage === "sand" ? 0 : 0.3]; };
    for (let i = 0; i < o.n; i++) { const i2 = (i + 1) % o.n, a1 = o.pts[i], a2 = o.pts[i2], n1 = o.nr[i], n2 = o.nr[i2], c1 = cOf(i), c2 = cOf(i2); if (c1[3] === 0 && c2[3] === 0) continue;
      const bs = v.length / 3; v.push(a1.x - n1.x * w, a1.y + 0.0053, a1.z - n1.z * w, a1.x + n1.x * w, a1.y + 0.0053, a1.z + n1.z * w, a2.x - n2.x * w, a2.y + 0.0053, a2.z - n2.z * w, a2.x + n2.x * w, a2.y + 0.0053, a2.z + n2.z * w);
      uv.push(0, 0, 0, 1, 1, 0, 1, 1); col.push(...c1, ...c1, ...c2, ...c2); idx.push(bs, bs + 2, bs + 1, bs + 1, bs + 2, bs + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
    if (G.guide.geometry) G.guide.geometry.dispose(); G.guide.geometry = geo;
  }
  const gripBad = () => !!(G.off && G.off.some((v) => v > 0.001));
  // trimming: the tool or the knife in the hand at the edge work: the view comes in over the deck and holds still
  // the grip is worked on only up to the bolts, with the deck face up: from the trucks on, the tool is for the nuts (a press on the deck must not be taken for sanding)
  const gripLive = () => deckState === "up" && !flip && (S.step === "grip" || S.step === "cut" || S.step === "bolts");
  const trimOn = () => (G.stage === "score" && S.tool) || (G.stage === "cut" && S.knife) || (G.stage === "sand" && gripLive() && (S.knife || (S.tool && gripBad())));
  function gripInit() {
    const o = gripOutline(), R = getReal && getReal(), li = gripLI(); if (!li || !R || !R.mats) { G.stage = "done"; return; }
    G.stage = "sheet"; G.peel = 0; G.cover = new Set(); G.scored = new Array(o.n).fill(false); G.cut = new Array(o.n).fill(false);
    // the sheet's overhang to begin with: from the edge out to the sheet's rectangle (0.86 × 0.25 m), along each normal
    G.off = o.pts.map((q, i) => { const nx = o.nr[i].x, nz = o.nr[i].z, tx = Math.abs(nx) > 1e-4 ? (Math.sign(nx) * 0.43 - q.x) / nx : 9, tz = Math.abs(nz) > 1e-4 ? (Math.sign(nz) * 0.125 - q.z) / nz : 9; return Math.max(0.004, Math.min(tx, tz)); });
    if (!G.mat) {
      G.mask = gCanvas(); G.bub = gCanvas(); const tx = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(0.06 / gXL, 0.06 / gZL); return t; };
      G.maskTex = tx(G.mask); G.bubTex = tx(G.bub);
      G.fringe = new THREE.Mesh(new THREE.BufferGeometry(), null); G.fringe.castShadow = true; G.fringe.receiveShadow = true; world.add(G.fringe);
      G.cutLine = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#d9d2c6", transparent: true, opacity: 0.9 })); world.add(G.cutLine);
      { const c = document.createElement("canvas"); c.width = 256; c.height = 64; const g = c.getContext("2d"); let sd = 9; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
        g.clearRect(0, 0, 256, 64); for (let k = 0; k < 140; k++) { const y = 6 + rr() * 52, x = rr() * 256, L = 20 + rr() * 90, a = 0.15 + rr() * 0.6; g.strokeStyle = `rgba(242,236,226,${a})`; g.lineWidth = 0.6 + rr() * 1.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + L, y + (rr() - 0.5) * 3); g.stroke(); g.moveTo(x - 256, y); g.beginPath(); g.moveTo(x - 256, y); g.lineTo(x - 256 + L, y + (rr() - 0.5) * 3); g.stroke(); }
        for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(250,246,238,${0.2 + rr() * 0.6})`; g.fillRect(rr() * 256, 8 + rr() * 48, 1 + rr() * 2, 1); }
        const fade = g.createLinearGradient(0, 0, 0, 64); fade.addColorStop(0, "rgba(0,0,0,1)"); fade.addColorStop(0.25, "rgba(0,0,0,0)"); fade.addColorStop(0.75, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0,1)");
        g.globalCompositeOperation = "destination-out"; g.fillStyle = fade; g.fillRect(0, 0, 256, 64); g.globalCompositeOperation = "source-over";
        const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        G.score = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
        G.score.renderOrder = 5; world.add(G.score); }
      { const c = document.createElement("canvas"); c.width = 4; c.height = 64; const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 64);
        gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.16, "rgba(0,0,0,.5)"); gr.addColorStop(0.34, "rgba(255,255,255,.95)"); gr.addColorStop(0.66, "rgba(255,255,255,.95)"); gr.addColorStop(0.84, "rgba(0,0,0,.5)"); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr; g.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        G.guide = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        G.guide.renderOrder = 6; G.guide.visible = false; world.add(G.guide); }
      // the sheets of grip: a bendable grid each, the backing (a printed liner, a little bigger) under it
      G.sheets = [0, 1, 2].map(() => { const geo = new THREE.PlaneGeometry(0.86, 0.25, 43, 12).rotateX(-Math.PI / 2), top = new THREE.Mesh(geo, null); top.castShadow = top.receiveShadow = true;
        const bk = new THREE.Mesh(new THREE.PlaneGeometry(0.866, 0.256).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#e2dacb", roughness: 0.85, transparent: true }));
        const g = new THREE.Group(); g.add(top, bk); world.add(g); g.userData = { top, bk, base: geo.attributes.position.array.slice() }; return g; });
    }
    G.mat = R.mats.grip.clone(); G.mat.alphaMap = G.maskTex; G.mat.alphaTest = 0.5; G.mat.emissiveMap = G.bubTex; G.mat.emissive = new THREE.Color("#ffffff"); G.mat.emissiveIntensity = 0.035; G.mat.bumpMap = G.bubTex; G.mat.bumpScale = 6; G.mat.side = THREE.DoubleSide;
    if (R.mats.grip.map) { G.mat.map = R.mats.grip.map; }
    G.saved = li.realMat; li.realMat = G.mat; li.obj.visible = false;
    G.fringeMat = R.mats.grip.clone(); G.fringeMat.side = THREE.DoubleSide; G.fringe.material = G.fringeMat; G.fringe.visible = false;      /* (no mask on the strip: it has no texture coordinates) */ G.score.visible = false;
    // three colours: the grip the board has now, and two others; thrown one over another at the back of the desk
    { const C = getConf && getConf(), opts = (C && C.options && C.options("grip")) ? C.options("grip").list : [{ v: "black", c: "#141415" }], now = C && C.cfg ? C.cfg().grip.color : "black";
      const pick = [opts.find((x) => x.v === now) || opts[0], ...["red", "blue", "green", "white"].map((k) => opts.find((x) => x.v === k)).filter((x) => x && x.v !== now)].slice(0, 3);
      const POSE = [[0.2, -0.33, 0.13], [0.1, -0.27, -0.05], [0.02, -0.31, 0.07]];
      G.sheets.forEach((g, i) => { const u = g.userData, pk = pick[2 - i] || pick[0];      /* the board's own colour on top of the pile */ u.key = pk.v; u.top.material = R.mats.grip.clone(); u.top.material.color.set(pk.c); u.top.material.side = THREE.DoubleSide;
        u.bk.visible = true; u.bk.material.opacity = 1; u.bk.position.set(0, -0.0008, 0); u.bk.rotation.set(0, 0, 0); u.state = "rest"; u.hand = null;
        g.visible = true; g.position.set(POSE[i][0], TOP + 0.0012 + i * 0.0018, POSE[i][1]); g.rotation.set(0, POSE[i][2], 0); u.rest = { p: g.position.clone(), q: g.quaternion.clone() }; u.rest0 = { p: g.position.clone(), q: g.quaternion.clone() };
        const a = u.top.geometry.attributes.position; a.array.set(u.base); a.needsUpdate = true; u.top.geometry.computeVertexNormals(); });
      G.act = null; G.drapeT = 0; }
    // bubbles: a dozen, here and there
    G.bubbles = []; let sd = 5; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 8; i++) G.bubbles.push({ x: -0.3 + rr() * 0.6, z: -0.06 + rr() * 0.12, r: 0.012 + rr() * 0.014, gone: false });
    G.knifeHome = null; S.knife = false; S.card = false;
    if (!G.card) {
      const sh = new THREE.Shape(), w = 0.0856, hh = 0.054, r = 0.0032; sh.moveTo(-w / 2 + r, -hh / 2); sh.lineTo(w / 2 - r, -hh / 2); sh.quadraticCurveTo(w / 2, -hh / 2, w / 2, -hh / 2 + r); sh.lineTo(w / 2, hh / 2 - r);
      sh.quadraticCurveTo(w / 2, hh / 2, w / 2 - r, hh / 2); sh.lineTo(-w / 2 + r, hh / 2); sh.quadraticCurveTo(-w / 2, hh / 2, -w / 2, hh / 2 - r); sh.lineTo(-w / 2, -hh / 2 + r); sh.quadraticCurveTo(-w / 2, -hh / 2, -w / 2 + r, -hh / 2);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0008, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: "#f4f1ea", roughness: 0.32, clearcoat: 0.5 }));
      const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.999, 0.0002, 0.011), new THREE.MeshStandardMaterial({ color: "#f07d2c", roughness: 0.45 })); band.position.set(0, 0.0009, -0.012);
      body.castShadow = body.receiveShadow = true; G.card = new THREE.Group(); G.card.add(body, band); world.add(G.card);
    }
    G.cardRest = { p: new THREE.Vector3(0.6, TOP + 0.0005, -0.1), q: qAxis(Y, -0.35) }; G.cardHome = { p: G.cardRest.p.clone(), q: G.cardRest.q.clone() }; G.card.position.copy(G.cardRest.p); G.card.quaternion.copy(G.cardRest.q); G.card.visible = true;
    gripMaskDraw(); gripBubblesDraw(); gripFringe(); gripScoreDraw();
  }
  function gripExit() {
    const li = gripLI(); if (li) { li.obj.visible = true; if (G.saved !== undefined) li.realMat = G.saved; }
    if (G.sheets) { G.sheets.forEach((g) => { g.visible = false; }); G.fringe.visible = false; G.score.visible = false; G.cutLine.visible = false; G.guide.visible = false; }
    if (G.scrap) { world.remove(G.scrap.mesh); G.scrap = null; } G.laid = null; G.stage = "off"; S.knife = false; S.card = false; if (G.card) G.card.visible = false;
  }
  const gripDone = () => G.stage === "off" || G.stage === "sand" || G.stage === "done";
  // the deck frame point under the pointer, on the deck's top
  const deckTopAt = (x, z) => { const m = gripHeight(), i = clamp(Math.round(((x - m.x0) / (m.x1 - m.x0)) * (m.NX - 1)), 0, m.NX - 1), j = clamp(Math.round(((z - m.z0) / (m.z1 - m.z0)) * (m.NZ - 1)), 0, m.NZ - 1); return m.Y[j * m.NX + i]; };
  function deckPointAt(e) {
    toNdc(e); ray.setFromCamera(ndc, getCam()); const Dq = deckItem.cur.q, Dp = deckItem.cur.p, up = new THREE.Vector3(0, 1, 0).applyQuaternion(Dq), inv = Dq.clone().invert(), w = new THREE.Vector3();
    let h = 0.002, q = null;
    for (let k = 0; k < 6; k++) { const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(up, Dp.clone().addScaledVector(up, h)); if (!ray.ray.intersectPlane(pl, w)) return q;
      q = w.clone().sub(Dp).applyQuaternion(inv); if (G.stage === "off") break; const h2 = deckTopAt(q.x, q.z) + 0.002; if (Math.abs(h2 - h) < 0.0003) break; h = k < 3 ? h2 : (h + h2) / 2; }
    return q;
  }
  const nearestSeg = (q) => { const o = gripOutline(); let bi = 0, bd = 9, bt = 0;
    for (let i = 0; i < o.n; i++) { const a = o.pts[i], c = o.pts[(i + 1) % o.n], ex = c.x - a.x, ez = c.z - a.z, L = ex * ex + ez * ez || 1e-9, t = clamp(((q.x - a.x) * ex + (q.z - a.z) * ez) / L, 0, 1), d0 = Math.hypot(a.x + ex * t - q.x, a.z + ez * t - q.z); if (d0 < bd) { bd = d0; bi = i; bt = t; } }
    return [bt < 0.5 ? bi : (bi + 1) % o.n, bd]; };
  const ringSpan = (a, c, n) => { const fw = (c - a + n) % n; return fw <= n / 2 ? fw : fw - n; };
  const nearestEdge = (q) => { const o = gripOutline(); let bi = 0, bd = 9; o.pts.forEach((p0, i) => { const d = Math.hypot(p0.x - q.x, p0.z - q.z); if (d < bd) { bd = d; bi = i; } }); return [bi, bd]; };
  function gripWork(e, d) {    // a drag on the deck in the grip's stages
    const q = deckPointAt(e); if (!q) return; const o = gripOutline();
    if (G.stage === "smooth") {     // the card sweeps: the bubbles near its edge go along with it; at the deck's edge they are out
      if (!S.card) { setMsg("Take the card (on the desk, by the sheets) to push the bubbles out"); return; }
      if (d.last) { const dx = q.x - d.last.x, dz = q.z - d.last.z;
        for (const u2 of G.bubbles) { if (u2.gone || Math.hypot(u2.x - q.x, u2.z - q.z) > 0.04) continue; u2.x += dx; u2.z += dz; u2.sq = Math.min(1, (u2.sq || 0) + 0.3); u2.ang = Math.atan2(-dz, dx); const [, ed] = nearestEdge(u2);
          if (ed < 0.012 || Math.abs(u2.z) > 0.1 || Math.abs(u2.x - gripOutline().cx) > 0.39) u2.gone = true; }
        if (performance.now() - (G.bubT || 0) > 33) { G.bubT = performance.now(); gripBubblesDraw(); } }
      d.last = q;
      if (G.bubbles.every((u2) => u2.gone)) { gripBubblesDraw(); G.stage = "score"; G.score.visible = true; setMsg("No bubbles left · now take the tool and mark the edge", "ok"); setTimeout(advance, 1400); }
      return;
    }
    const [i, dist] = nearestSeg(q);
    if (G.stage === "score") { if (!S.tool || dist > 0.035) return; G.focusW = o.pts[i].clone().applyQuaternion(deckItem.cur.q).add(deckItem.cur.p); G.focusI = i;
      const mark = (k) => { for (let j = -2; j <= 2; j++) G.scored[(k + j + o.n) % o.n] = true; }; mark(i);
      if (d.lastI != null) { const st = ringSpan(d.lastI, i, o.n); if (Math.abs(st) <= 16) for (let s = 1; s < Math.abs(st); s++) mark((d.lastI + Math.sign(st) * s + o.n) % o.n); }
      d.lastI = i; gripScoreDraw(); gripGuideDraw();
      if (G.scored.filter(Boolean).length / o.n > 0.9) { G.scored.fill(true); gripScoreDraw(); G.stage = "cut"; setMsg("Marked · take the knife and cut along the line", "ok"); S.tool = false; setTimeout(advance, 1600); } return; }
    if (G.stage === "cut" || (G.stage === "sand" && S.knife)) { if (!S.knife || dist > 0.045) return;
      const sp = d.lastXY ? Math.hypot(e.clientX - d.lastXY[0], e.clientY - d.lastXY[1]) : 0; d.lastXY = [e.clientX, e.clientY]; const was = G.stage === "sand" && gripBad();
      let dev = ((q.x - o.pts[i].x) * o.nr[i].x + (q.z - o.pts[i].z) * o.nr[i].z) * 0.5;      /* the blade rides the deck's edge: it pulls the hand halfway to the line */
      dev = Math.abs(dev) < 0.0025 ? 0 : dev - Math.sign(dev) * 0.0025; dev = Math.max(-0.0015, dev);      /* the edge stops it going far inside */
      if (sp > 70) dev += (sp > 120 ? 1 : 0.5) * (0.004 + Math.random() * 0.005) * (Math.random() < 0.5 ? -1 : 1);      /* a real jerk still leaves a notch */
      // a point is cut once; going over it again only takes off paper that still sticks out
      const put = (k, v) => { const nv = Math.max(-0.006, Math.min(0.02, v)); if (G.cut[k] && !(G.off[k] > 0.001 && nv < G.off[k])) return; if (nv < 0 || G.off[k] < 0) G.maskDirty = true; G.off[k] = nv; G.cut[k] = true; };
      put(i, dev); if (d.lastI != null && d.lastI !== i) { const st = ringSpan(d.lastI, i, o.n); if (Math.abs(st) <= 16) for (let s = 1; s < Math.abs(st); s++) put((d.lastI + Math.sign(st) * s + o.n) % o.n, d.lastDev + (dev - d.lastDev) * (s / Math.abs(st))); }
      d.lastI = i; d.lastDev = dev; S.knifeAt = o.pts[i].clone().addScaledVector(o.nr[i], G.off[i]).applyQuaternion(deckItem.cur.q).add(deckItem.cur.p);      /* the knife sits on the cut it makes */
      gripFringe(); if (G.maskDirty) { G.maskDirty = false; gripMaskDraw(); } gripGuideDraw();
      if (G.stage === "sand") { if (was && !gripBad()) { S.knife = false; setMsg("Clean edge now", "ok"); setTimeout(steps, 1600); } return; }
      { const v = []; for (let k = 0; k < o.n; k++) { const k2 = (k + 1) % o.n; if (!G.cut[k] || !G.cut[k2]) continue; const a1 = o.pts[k], a2 = o.pts[k2], n1 = o.nr[k], n2 = o.nr[k2];
          v.push(a1.x + n1.x * G.off[k], a1.y + 0.0048, a1.z + n1.z * G.off[k], a2.x + n2.x * G.off[k2], a2.y + 0.0048, a2.z + n2.z * G.off[k2]); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); if (G.cutLine.geometry) G.cutLine.geometry.dispose(); G.cutLine.geometry = geo; G.cutLine.visible = true; }
      if (G.cut.filter(Boolean).length / o.n > 0.92) { G.stage = "sand";
        // the few points the knife skipped take the cut from their neighbours (no flap of the whole sheet is left there)
        for (let k = 0; k < o.n; k++) if (!G.cut[k]) { let a = 1, c = 1; while (a < o.n && !G.cut[(k - a + o.n) % o.n]) a++; while (c < o.n && !G.cut[(k + c) % o.n]) c++;
          G.off[k] = G.off[(k - a + o.n) % o.n] + (G.off[(k + c) % o.n] - G.off[(k - a + o.n) % o.n]) * (a / (a + c)); }
        G.cut.fill(true); gripFringe(); gripMaskDraw(); trimDone(); gripGuideDraw(); const out = G.off.filter((v) => v > 0.001).length, gap = G.off.filter((v) => v < -0.002).length;
        if (!out) S.knife = false;
        setMsg(out ? "Cut · red: paper still sticks out there · run the knife over it again, or sand it with the tool" : gap ? "Cut · a notch or two, otherwise clean" : "Clean cut", "ok"); setTimeout(steps, 2400); advance(); }
      return; }
    if (G.stage === "sand") { if (!S.tool || dist > 0.035) return; G.focusW = o.pts[i].clone().applyQuaternion(deckItem.cur.q).add(deckItem.cur.p); G.focusI = i; let ch = false; const was = gripBad();
      for (let k = -3; k <= 3; k++) { const j = (i + k + o.n) % o.n; if (G.off[j] > 0) { const nv = G.off[j] - 0.0012; G.off[j] = nv < 0.001 ? 0 : nv; ch = true; } }
      if (ch) { gripFringe(); if (performance.now() - (G.guideT || 0) > 60) { G.guideT = performance.now(); gripGuideDraw(); } if (was && !gripBad()) { gripGuideDraw(); setMsg("Clean edge now", "ok"); setTimeout(steps, 1600); } } }
  }
  function trimDone() {
    const g0 = G.laid, o = gripOutline(); if (!g0) return; const u0 = g0.userData;
    const sc = document.createElement("canvas"); sc.width = 1024; sc.height = 320; const c2 = sc.getContext("2d"); c2.fillStyle = "#fff"; c2.fillRect(0, 0, 1024, 320); c2.fillStyle = "#000"; c2.beginPath();
    o.pts.forEach((q, i) => { const d = G.off[i], x = q.x + o.nr[i].x * d, z = q.z + o.nr[i].z * d, px = (x / 0.86 + 0.5) * 1024, py = (0.5 + z / 0.25) * 320; i ? c2.lineTo(px, py) : c2.moveTo(px, py); }); c2.closePath(); c2.fill();
    const m = u0.top.material.clone(); m.alphaMap = new THREE.CanvasTexture(sc); m.alphaTest = 0.5; m.bumpMap = null; m.emissiveMap = null; m.emissiveIntensity = 0; m.transparent = true; m.needsUpdate = true;
    const mesh = new THREE.Mesh(u0.top.geometry.clone(), m); mesh.castShadow = true; mesh.position.copy(g0.position); mesh.quaternion.copy(g0.quaternion); world.add(mesh);
    if (G.scrap) { world.remove(G.scrap.mesh); } G.scrap = { mesh, t: 0, y0: g0.position.y };
    g0.visible = false; G.laid = null; gripLI().obj.visible = true; G.fringe.visible = true; G.cutLine.visible = false; G.score.visible = false;
  }
  function resetTools() {
    drag = null; versClose(); S.card = false; S.knife = false; S.tool = false; G.knifeHome = null; setCur("base");
    if (G.card && G.cardHome) G.cardRest = { p: G.cardHome.p.clone(), q: G.cardHome.q.clone() };
    if (shop) for (const o of shop.children) if (o.userData.prop && o.userData.homeP0) { o.userData.homeP.copy(o.userData.homeP0); o.userData.homeQ.copy(o.userData.homeQ0); }
    // the parts not on the board yet go back to where they lay at the start (what is mounted or stuck down stays as it is)
    for (const it of items) { if (it === deckItem || it.mount || !it.home0) continue; it.goal.p.x = it.home0.x; it.goal.p.z = it.home0.z; it.ry = 0; it.lift = 0; it.snapY = null; it.tilt.set(0, 0, 0); if (it.kind === "truck" && it.yaw0 != null) it.yaw = it.yaw0; }
    if (G.sheets) G.sheets.forEach((g) => { const u = g.userData; if (u.state === "laid" || !u.rest0) return; u.rest = { p: u.rest0.p.clone(), q: u.rest0.q.clone() }; u.state = "rest"; u.hand = null; if (g !== G.act) { g.position.copy(u.rest.p); g.quaternion.copy(u.rest.q); } });
    G.over = false; S.snapT = null;
    setMsg("Back in their places: the tools and the parts not on the board yet", "ok"); setTimeout(steps, 1600);
  }
  // ---- three settings for the workshop (it has more in it than the board alone): what each costs, what each keeps
  const TIERS = { fast: { cap: 1, key: 1024, sun: 1024, leaves: 0, dof: false, life: false, wall: "none", idle: 12 },
    balanced: { cap: 1.5, key: 2048, sun: 1024, leaves: 8, dof: true, life: true, wall: "bal", idle: 6 },
    full: { cap: null, key: 2048, sun: 2048, leaves: 15, dof: true, life: true, wall: "full", idle: 3 } };
  function applyTier(t) {
    const c = TIERS[t] || TIERS.balanced; S.tier = TIERS[t] ? t : "balanced"; S.tierCfg = c; const R = getReal && getReal();
    if (setPixelCap) setPixelCap(c.cap); if (R && R.setKeyShadowSize) R.setKeyShadowSize(c.key);
    if (sunL.shadow.mapSize.x !== c.sun) { sunL.shadow.mapSize.set(c.sun, c.sun); if (sunL.shadow.map) { sunL.shadow.map.dispose(); sunL.shadow.map = null; } }
    dust.visible = c.life; steam.forEach((sp) => { sp.visible = c.life; });
    wallThings.traverse((m) => { if (m.isMesh && m.userData.castFull !== undefined) m.castShadow = c.wall === "full" ? m.userData.castFull : c.wall === "bal" ? m.userData.castBal : false; });
    S.shadowNow = true;
  }
  function cardDown(e) {        // the card goes down flat where the pointer is (or under the hand); off the deck, never under it
    let p0 = null; if (e) { toNdc(e); ray.setFromCamera(ndc, getCam()); p0 = onPlane(TOP); } if (!p0) p0 = G.card.position.clone();
    const lp = p0.clone().sub(deckItem.cur.p).applyQuaternion(deckItem.cur.q.clone().invert()); if (Math.abs(lp.x) < 0.47 && Math.abs(lp.z) < 0.17) { lp.z = (lp.z >= -0.02 ? 1 : -1) * 0.24; p0 = lp.applyQuaternion(deckItem.cur.q).add(deckItem.cur.p); }
    G.cardRest = { p: new THREE.Vector3(clamp(p0.x, -1.5, 1.5), TOP + 0.0005, clamp(p0.z, -0.45, 0.7)), q: qAxis(Y, new THREE.Euler().setFromQuaternion(G.card.quaternion, "YXZ").y) }; S.card = false; steps();
  }
  function gripPointerDown(e) {     // the sheet (peel it, carry it onto the deck) and the work on the deck; true when it took the press
    if (G.stage === "off" || G.stage === "done" || S.insp) return false;
    if (G.card && G.card.visible) {
      if (S.card) { const q = deckPointAt(e); if (G.stage === "smooth" && q && Math.abs(q.x) < 0.46 && Math.abs(q.z) < 0.15) { drag = { kind: "grip", last: null }; setCur("hold"); gripWork(e, drag); return true; }
        cardDown(e); return true; }
      toNdc(e); ray.setFromCamera(ndc, getCam()); if (ray.intersectObject(G.card, true).length) { S.card = true; S.tool = false; S.knife = false; steps(); return true; }
    }
    if (G.stage === "sheet" || G.stage === "peeled") {
      toNdc(e); ray.setFromCamera(ndc, getCam()); const hit = ray.intersectObjects(G.sheets.filter((g) => g.visible), true)[0]; if (!hit) return false;
      let g = hit.object; while (g.parent && !G.sheets.includes(g)) g = g.parent;
      if (G.stage === "peeled" && g !== G.act) { setMsg("That one still has its backing on: lay the one you peeled"); return true; }
      if (G.stage === "sheet") G.act = g;
      const lp = g.worldToLocal(hit.point.clone());
      drag = { kind: "sheet", x0: e.clientX, y0: e.clientY, moved: false, p0: onPlane(TOP), grab: new THREE.Vector2(lp.x, lp.z) }; setCur("hold"); return true;
    }
    if (["smooth", "score", "cut", "sand"].includes(G.stage)) { const q = deckPointAt(e); if (!q || Math.abs(q.x) > 0.46 || Math.abs(q.z) > 0.15) return false;
      if (G.stage === "score" && !S.tool) return false; if (G.stage === "sand" && (!gripLive() || (!S.tool && !S.knife))) return false; if (G.stage === "cut" && !S.knife) return false;
      drag = { kind: "grip", last: null, lastI: null }; setCur("hold"); gripWork(e, drag); return true; }
    return false;
  }
  function gripMove(e) {        // the sheet in the hand: first the backing comes off, then the sheet itself is carried, bending a little
    const d = drag, g = G.act, u = g.userData; if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6) d.moved = true; toNdc(e); ray.setFromCamera(ndc, getCam()); const p = onPlane(TOP); if (!p || !d.p0) return;
    if (G.stage === "sheet") { const v = p.clone().sub(d.p0).applyQuaternion(g.quaternion.clone().invert()); G.peel = Math.min(1, v.length() / 0.22);
      u.bk.position.set(v.x * 0.9, -0.0008 - G.peel * 0.004, v.z * 0.9); u.bk.rotation.set(0, 0, -G.peel * 0.18); u.bk.material.opacity = 1 - G.peel * 0.8;
      if (G.peel >= 1) { G.stage = "peeled"; u.bk.visible = false; setMsg("Backing off · now lay the sheet on the deck", "ok"); setTimeout(advance, 1400); } return; }
    // over the deck (grip side up, bare), the magnet takes it: it comes down onto the deck's shape (see the frame update)
    d.over = deckState === "up" && !boltI.some((bt) => bt.mount) && Math.hypot(p.x - deckItem.cur.p.x, p.z - deckItem.cur.p.z) < 0.18;
    u.state = "held"; u.hand = p; u.grab = d.grab; G.over = d.over;
  }
  function gripUp(d) {
    const g = G.act; if (!g) return; const u = g.userData;
    if (G.stage === "sheet") { if (G.peel < 1) { G.peel = 0; u.bk.position.set(0, -0.0008, 0); u.bk.rotation.set(0, 0, 0); u.bk.material.opacity = 1; if (!d.moved) setMsg("Peel the backing: drag from the sheet"); } return; }
    if (d.over) { u.state = "settle"; return; }
    // let go elsewhere: it falls flat where it is
    u.state = "rest"; u.rest = { p: new THREE.Vector3(g.position.x, TOP + 0.0016, g.position.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, new THREE.Euler().setFromQuaternion(g.quaternion, "YXZ").y, 0)) }; G.over = false;
  }
  function layDone(g) {
    const u = g.userData; G.stage = "smooth"; u.state = "laid"; G.laid = g;
    if (!G.bubS) { G.bubS = document.createElement("canvas"); G.bubS.width = 1024; G.bubS.height = 320; G.bubSTex = new THREE.CanvasTexture(G.bubS); }
    const m = u.top.material; m.bumpMap = G.bubSTex; m.bumpScale = 6; m.emissiveMap = G.bubSTex; m.emissive = new THREE.Color("#ffffff"); m.emissiveIntensity = 0.035; m.needsUpdate = true;
    gripBubblesDraw();
    const C = getConf && getConf(); if (C && C.choose && u.key) C.choose("grip", "color", u.key);
    setMsg("Stuck down, with a few bubbles · take the card and sweep them out, or take the tool and go on", "ok"); setTimeout(advance, 1800);
  }
  // each frame: the sheet in the hand sags round the hand; over the deck it comes down and takes the deck's shape; let go, it lies flat
  function gripSheets(dt) {
    if (G.laid && G.laid.visible) { G.laid.position.copy(deckItem.cur.p); G.laid.quaternion.copy(deckItem.cur.q); }
    if (!G.sheets || !G.act || G.act.userData.state === "laid") return; const g = G.act, u = g.userData, a = u.top.geometry.attributes.position, B0 = u.base;
    const coming = (u.state === "held" && G.over) || u.state === "settle"; G.drapeT = clamp(G.drapeT + (coming ? dt / 0.5 : -dt / 0.25)); const e = G.drapeT * G.drapeT * (3 - 2 * G.drapeT);
    if (u.state === "settle" && G.drapeT >= 1) { layDone(g); return; }
    if ((u.state === "held" && u.hand) || u.state === "settle") {
      const yaw = new THREE.Euler().setFromQuaternion(u.rest.q, "YXZ").y, freeP = u.hand ? new THREE.Vector3(u.hand.x, TOP + 0.05, u.hand.z) : deckItem.cur.p.clone(), freeQ = qAxis(Y, yaw);
      const em = u.state === "settle" ? 1 : Math.min(1, e * 1.6), tp = freeP.clone().lerp(deckItem.cur.p, em), tq = freeQ.clone().slerp(deckItem.cur.q, em); g.position.lerp(tp, 1 - Math.exp(-dt * 16)); g.quaternion.slerp(tq, 1 - Math.exp(-dt * 16));
      for (let i = 0; i < a.count; i++) { const x = B0[i * 3], z = B0[i * 3 + 2], dd = Math.hypot(x - (u.grab ? u.grab.x : 0), z - (u.grab ? u.grab.y : 0));
        const sag = -0.22 * dd * dd + Math.sin(S.t * 2.2 + x * 6) * 0.0015 * dd, down = sheetY(x, z), hov = 0.03 + sag;
        const sw = clamp(G.drapeT * 1.6 - ((x + 0.43) / 0.86) * 0.6), ev = sw * sw * (3 - 2 * sw);      /* it sticks from the tail along to the nose */
        a.setY(i, hov + (down - hov) * ev); }
      a.needsUpdate = true; u.top.geometry.computeVertexNormals();
    } else if (u.state === "rest") { g.position.lerp(u.rest.p, 1 - Math.exp(-dt * 10)); g.quaternion.slerp(u.rest.q, 1 - Math.exp(-dt * 10));
      let any = false; for (let i = 0; i < a.count; i++) { const y = a.getY(i); if (Math.abs(y) > 1e-5) { a.setY(i, y * Math.exp(-dt * 9)); any = true; } } if (any) { a.needsUpdate = true; u.top.geometry.computeVertexNormals(); } }
  }
  // ------------------------------------------------------------------ a truck taken apart. With the tool on its kingpin nut, turned the undoing way, a loose truck
  // opens: the nut, the washers, the bushings and the hanger (with its axle) come off as parts of their own and lie in a row beside it. They go back on
  // the kingpin in order, from the baseplate out (any bushing fits a bushing's place: a soft and a hard spare pair lie on the desk); the nut, run down
  // with a finger and tightened with the tool, closes it again.
  const STACK_KEYS = ["washer_top", "bushing_top", "hanger", "axle", "bushing_bottom", "washer_bottom", "kingpin_nut"];
  const subOf = (k) => (k === "kingpin_nut" ? "nut" : /washer/.test(k) ? "washer" : /bushing/.test(k) ? "bushing" : "hanger");
  const centerA = (part) => part.obj.geometry.boundingBox.getCenter(new THREE.Vector3()).multiply(part.obj.getWorldScale(new THREE.Vector3())).applyQuaternion(part.A.q).add(part.A.p);
  const atTruck = (tr, c) => c.clone().sub(tr.pivot).applyQuaternion(tr.cur.q).add(tr.cur.p);
  const kpNut = (tr) => centerA(P.trucks[tr.T].find((x) => x.key === "kingpin_nut"));
  function kpAxis(tr) {        // along the kingpin, from the baseplate out to the nut, in the world
    const base = P.trucks[tr.T].find((x) => x.key === "baseplate");
    return kpNut(tr).sub(centerA(base)).normalize().applyQuaternion(tr.cur.q);
  }
  function restY(it, q) {      // how high its pivot sits when it lies on the desk turned by q
    let lo = Infinity; const v = new THREE.Vector3(), s = new THREE.Vector3();
    for (const part of it.parts) { const bb = part.obj.geometry.boundingBox; part.obj.getWorldScale(s); const pq = q.clone().multiply(part.A.q), po = part.A.p.clone().sub(it.pivot).applyQuaternion(q);
      for (let k = 0; k < 8; k++) { v.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).multiply(s).applyQuaternion(pq).add(po); lo = Math.min(lo, v.y); } }
    return TOP - lo + 0.001;
  }
  function openTruck(tr) {
    const stack = P.trucks[tr.T].filter((x) => STACK_KEYS.includes(x.key)), nutC = kpNut(tr);
    tr.parts = P.trucks[tr.T].filter((x) => !STACK_KEYS.includes(x.key)); tr.open = true;
    const groups = [];
    for (const x of stack) { if (x.key === "axle") continue; const g = x.key === "hanger" ? [x, stack.find((y) => y.key === "axle")].filter(Boolean) : [x]; groups.push({ key: x.key, sub: subOf(x.key), parts: g, c: centerA(x) }); }
    groups.sort((a, b2) => b2.c.distanceTo(nutC) - a.c.distanceTo(nutC));        // the place nearest the baseplate first
    tr.slots = groups.map((g) => ({ key: g.key, sub: g.sub, A: g.parts[0].A, c: g.c, it: null }));
    const lq = truckLooseQ(tr.yaw); let n = 0, nutIt = null;
    for (const g of [...groups].reverse()) {     // nothing falls off: the parts stay on the kingpin until taken off, the top one first; only the nut comes away, into the hand
      const it = makeItem("tpart", g.parts, g.c, { sub: g.sub, s: 0, spin: 0, torque: 0, T: tr.T });
      it.cur.p.copy(atTruck(tr, g.c)); it.cur.q.copy(tr.cur.q); it.loose = { q: lq.clone(), y: restY(it, lq) };
      it.home0 = new THREE.Vector3(clamp(tr.cur.p.x + 0.11 + n * 0.065, -1.4, 1.4), it.loose.y, clamp(tr.cur.p.z + (n % 2) * 0.03, -0.4, 0.66)); n++;      /* where a reset lays it */
      it.blob = blobFor(0.03, 0.03); it.blobK = 0.18;
      const j = tr.slots.findIndex((s2) => s2.key === g.key);
      if (g.sub === "nut") { nutIt = it; setPose(it.goal, it.cur.p, it.cur.q); }
      else { it.mount = { T: tr.T, j }; tr.slots[j].it = it; mountedGoal(it, it.goal); }
    }
    setMsg("The nut is off · put it down, then take the parts off the kingpin one by one, the top one first", "ok");
    return nutIt;
  }
  function mountT(it, T, j) { const tr = trucksI[T], sl = tr.slots[j];
    if (it.sub === "bushing" || it.sub === "washer") { it.parts[0].A = sl.A; it.pivot.copy(sl.c); }
    sl.it = it; it.mount = { T, j }; it.s = 1; it.torque = 0; it.spin = 0;
    setMsg(it.sub === "nut" ? "Run the nut down with a finger, then tighten it with the tool" : tr.slots.every((s) => s.it || s.sub === "nut") ? "Now the nut" : "On · the next one", "ok");
  }
  function closeTruck(T) { const tr = trucksI[T]; if (!tr.open || tr.slots.some((s) => !s.it)) return;
    for (const sl of tr.slots) { tr.parts.push(...sl.it.parts); const k = items.indexOf(sl.it); if (k >= 0) items.splice(k, 1); if (sl.it.blob) sl.it.blob.visible = false; }
    tr.open = false; tr.slots = null; setMsg("Together again", "ok"); setTimeout(steps, 1400);
  }
  const spareMeshes = [];
  function spareBushings() {        // a soft and a hard pair, at the front of the desk
    spareMeshes.forEach((m) => m.parent && m.parent.remove(m)); spareMeshes.length = 0;
    const src = P.trucks.F.filter((x) => /bushing/.test(x.key)); if (!src.length) return;
    [["81A", "#7fd3b0"], ["94A", "#d8582f"]].forEach(([hard, col], si) => { const m = std(col, 0.55);
      src.forEach((o, k) => {
        const mesh = new THREE.Mesh(o.obj.geometry, m); mesh.scale.copy(o.obj.scale); mesh.castShadow = mesh.receiveShadow = true; o.obj.parent.add(mesh); spareMeshes.push(mesh);
        const part = { obj: mesh, key: o.key, A: { ...o.A } }, it = makeItem("tpart", [part], centerA(part), { sub: "bushing", s: 0, spin: 0, torque: 0, hard }), lq = truckLooseQ(0);
        it.loose = { q: lq, y: restY(it, lq) }; it.cur.q.copy(lq); it.cur.p.set(0.64 + si * 0.13 + k * 0.05, it.loose.y, 0.66); setPose(it.goal, it.cur.p, it.cur.q);
      }); });
  }
  // ------------------------------------------------------------------ pointer: pick, drag, drop; turn the deck; circle a nut
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const toNdc = (e) => { const r = pad.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  const onPlane = (y) => { const pl = new THREE.Plane(Y, -y), out = new THREE.Vector3(); return ray.ray.intersectPlane(pl, out) ? out : null; };
  const screenOf = (p) => { const c = getCam(), v = p.clone().project(c), r = pad.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };
  const SMALL = ["bolt", "nut", "axlenut"];
  // the tool finds a nut from afar: the mounted nut nearest the pointer on screen (within a generous reach) is the one it fits; the one it is on stays a little longer
  const isNutIt = (it) => !!it.mount && (it.kind === "nut" || it.kind === "axlenut" || (it.kind === "tpart" && it.sub === "nut"));
  // ---- the camera while screwing: it leans in a little toward the nut and stays there for the next ones; eases back when the work stops
  // (soft exponential easing, no overshoot; the wheel zoom is the person's own: it takes over at once and keeps the auto camera off for a while)
  const SW_IN = 0.17, SW_PAN = 0.5;
  const swOf = () => S.sw || (S.sw = { on: false, k: 0, pan: new THREE.Vector2(), tp: new THREE.Vector2(), last: 0, tool: false, putT: null });
  function swStart(it) {
    if (S.t < (S.swOff || 0) || !(S.step === "nuts" || S.step === "axle") || trimOn()) return; const sw = swOf(); const was = sw.on;
    sw.on = true; sw.last = S.t; sw.tool = S.tool; sw.putT = null;
    const c = screenOf(it.cur.p), r = pad.getBoundingClientRect();
    if (!was || Math.abs(c.x - (r.left + r.width / 2)) > r.width * 0.26 || Math.abs(c.y - (r.top + r.height / 2)) > r.height * 0.28) {      /* a nut well off the middle: the view moves on to it; near the middle it stays */
      const { side } = camView(); sw.tp.set(clamp(it.cur.p.x - (MAT.x + side + S.pan.x), -0.5, 0.5) * SW_PAN, clamp(it.cur.p.z - (MAT.z - 0.02 + S.pan.y), -0.3, 0.3) * SW_PAN); }
  }
  function swBake(own) {       // the person zooms by hand: what the auto camera added is made theirs, and the auto camera rests
    const sw = S.sw; if (own) S.swOff = S.t + 25; if (!sw || (sw.k < 0.001 && sw.pan.lengthSq() < 1e-8)) return;
    S.zoom *= 1 - SW_IN * sw.k; S.pan.add(sw.pan); sw.k = 0; sw.pan.set(0, 0); sw.on = false;
  }
  function swUpdate(dt) {
    const sw = S.sw; if (!sw) return; const working = !!(drag && drag.kind === "screw");
    if (working) { sw.last = S.t; sw.tool = S.tool; sw.putT = null; }
    else if (sw.tool && !S.tool && sw.putT == null) sw.putT = S.t;
    else if (S.tool) sw.putT = null;
    const idle = S.t - sw.last, keep = sw.on && (S.step === "nuts" || S.step === "axle") && !trimOn() && !S.insp && !flip && S.t >= (S.swOff || 0)
      && (working || (sw.putT != null ? S.t - sw.putT < 0.9 : idle < (sw.tool ? 6 : 4.5)));
    if (!keep) sw.on = false;
    sw.k += ((keep ? 1 : 0) - sw.k) * (1 - Math.exp(-dt * (keep ? 2.8 : 1.9)));
    const kp = 1 - Math.exp(-dt * (keep ? 2.4 : 1.9)); sw.pan.x += ((keep ? sw.tp.x : 0) - sw.pan.x) * kp; sw.pan.y += ((keep ? sw.tp.y : 0) - sw.pan.y) * kp;
    if (!keep && sw.k < 0.002) { sw.k = 0; sw.pan.set(0, 0); }
  }
  const nutReach = () => clamp(innerHeight * 0.1, 48, 84);
  function nutNear(e, r) { let best = null, bd = r; for (const it of items) { if (!isNutIt(it)) continue; const c = screenOf(it.cur.p), d = Math.hypot(c.x - e.clientX, c.y - e.clientY) - (it === S.toolNut ? 10 : 0); if (d < bd) { bd = d; best = it; } } return best; }
  const svgCur = (w, body, fb) => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${w}' viewBox='0 0 ${w} ${w}'>${body}</svg>`)}") ${w / 2} ${w / 2}, ${fb}`;
  const CUR = {
    base: svgCur(24, "<circle cx='12' cy='12' r='5' fill='none' stroke='rgba(20,12,6,.45)' stroke-width='3.5'/><circle cx='12' cy='12' r='5' fill='none' stroke='white' stroke-width='1.5'/>", "default"),
    grab: svgCur(32, "<circle cx='16' cy='16' r='10' fill='rgba(240,125,44,.16)' stroke='rgba(20,12,6,.45)' stroke-width='3.5'/><circle cx='16' cy='16' r='10' fill='none' stroke='white' stroke-width='1.5'/><circle cx='16' cy='16' r='2.6' fill='%23f07d2c' stroke='white' stroke-width='1'/>".replace("%23", "#"), "grab"),
    hold: svgCur(32, "<circle cx='16' cy='16' r='6.5' fill='%23f07d2c' stroke='rgba(20,12,6,.45)' stroke-width='3'/><circle cx='16' cy='16' r='6.5' fill='%23f07d2c' stroke='white' stroke-width='1.5'/>".replace(/%23/g, "#"), "grabbing") };
  const setCur = (c) => { if (pad.dataset.cur !== c) { pad.dataset.cur = c; pad.style.cursor = CUR[c]; } };
  // a prop on the desk (the mug, the knife, the pen…): the top group in the shop under the pointer
  function propAt(e) {
    if (!shop) return null; toNdc(e); ray.setFromCamera(ndc, getCam()); const hit = ray.intersectObject(shop, true).find((h) => h.object.visible); if (!hit) return null;
    let o = hit.object; while (o.parent && o.parent !== shop) o = o.parent; return o.userData.prop && o.position.z > -0.45 ? o : null;
  }
  function pickAt(e) {
    // the small parts are taken by how close they are on screen: easier for a finger (and some are mirrored in the model, a ray passes through their backs)
    let small = null, sd = 26;
    for (const it of items) { if (!(SMALL.includes(it.kind) || (it.kind === "tpart" && it.sub !== "hanger")) || (it.kind === "bolt" && it.mount)) continue; const c = screenOf(it.cur.p), d = Math.hypot(c.x - e.clientX, c.y - e.clientY); if (d < sd) { sd = d; small = it; } }
    if (small) return { item: small };
    toNdc(e); ray.setFromCamera(ndc, getCam());
    const objs = []; for (const it of items) for (const p of it.parts) if (p.obj.visible) objs.push(p.obj);
    const hits = ray.intersectObjects([...objs, ...tool.children], false); if (!hits.length) return null;
    const hit = hits.find((h) => !deckItem.parts.some((p) => p.obj === h.object)) || hits[0];     // a part on (or over) the deck wins over the deck
    if (tool.children.includes(hit.object)) return { tool: true };
    const it = items.find((x) => x.parts.some((p) => p.obj === hit.object)), pt = it && it.parts.find((p) => p.obj === hit.object); return it ? { item: it, key: pt && pt.key } : null;
  }
  const turnIt = (it, s) => { if (it.kind === "truck") it.yaw += s * Math.PI / 12; else it.ry = (it.ry || 0) + s * Math.PI / 12; };
  const turnProp = (o, s) => { o.userData.homeQ.premultiply(qAxis(Y, s * Math.PI / 12)); };
  const turnHeld = (s) => { if (drag && drag.kind === "move") { turnIt(drag.it, s); return true; } if (drag && drag.kind === "prop") { turnProp(drag.o, s); return true; } if (!drag && S.hover) { turnIt(S.hover, s); return true; } return false; };
  // ---- right-click: the versions of a part, in a ring round the pointer (move toward one and let go, or click one)
  let V = null;
  // the ring opens softly, one after another out from the pointer, and closes the same way back in, the last first
  function versClose() { if (!V) return; V = null; vw.classList.remove("in"); vw.classList.add("out"); clearTimeout(vw._t);
    vw._t = setTimeout(() => { if (!V) vw.classList.remove("on", "out"); }, 420 + vw.querySelectorAll(".bv-s").length * 28); }
  // previews for the ring: the real part, rendered once per version on a small canvas of its own
  let thumbR = null; const thumbCache = {};
  function thumb(kind, color) {
    const key = kind + color; if (thumbCache[key]) return thumbCache[key];
    const src = LIST.find((i) => i.key === (kind === "wheel" ? "wheel" : "bushing_top")); if (!src) return "";
    if (!thumbR) { const cv = document.createElement("canvas"); cv.width = cv.height = 112;
      thumbR = { r: new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }), scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(30, 1, 0.0005, 10) };
      thumbR.r.setPixelRatio(1); thumbR.r.outputColorSpace = THREE.SRGBColorSpace; thumbR.r.toneMapping = THREE.ACESFilmicToneMapping;
      const hl = new THREE.HemisphereLight("#fff6ea", "#5a4a3c", 1.5), dl = new THREE.DirectionalLight("#ffffff", 2.4); dl.position.set(1, 2, 1.6); thumbR.scene.add(hl, dl); }
    const g = src.obj.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const bs = g.boundingSphere;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: kind === "wheel" ? 0.5 : 0.62 })); m.position.copy(bs.center).negate();
    const grp = new THREE.Group(); grp.add(m); grp.rotation.set(kind === "wheel" ? 0.45 : -0.55, kind === "wheel" ? 0.75 : 0.35, 0); thumbR.scene.add(grp);
    thumbR.cam.position.set(0, 0, (bs.radius / Math.sin(THREE.MathUtils.degToRad(15))) * 1.02); thumbR.cam.lookAt(0, 0, 0);
    thumbR.r.setClearColor(0, 0); thumbR.r.render(thumbR.scene, thumbR.cam); const url = thumbR.r.domElement.toDataURL("image/png");
    thumbR.scene.remove(grp); m.material.dispose(); return (thumbCache[key] = url);
  }
  // ================= the deck's graphic: a gallery of all the drawn ones (by category), your own image placed on the board =================
  const ICON = {
    grid: "data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#1d1d1b' stroke-width='1.6'><rect x='4' y='4' width='6.5' height='6.5' rx='1.5'/><rect x='13.5' y='4' width='6.5' height='6.5' rx='1.5'/><rect x='4' y='13.5' width='6.5' height='6.5' rx='1.5'/><rect x='13.5' y='13.5' width='6.5' height='6.5' rx='1.5'/></svg>").replace(/'/g, "%27"),
    up: "data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#1d1d1b' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'><path d='M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15'/></svg>").replace(/'/g, "%27"),
  };
  const gal = document.createElement("div"); gal.className = "bgal"; gal.setAttribute("role", "dialog"); gal.setAttribute("aria-label", "Deck graphics"); sheet.appendChild(gal);
  let galCat = "All";
  function galOpen() {
    const C = getConf(); if (!C || !C.graphicList) return; const L = C.graphicList();
    const tabs = ["All", ...L.cats].map((c) => `<button type="button" class="bg-tab${c === galCat ? " on" : ""}" data-cat="${c}">${c}</button>`).join("");
    const items = L.list.filter((x) => galCat === "All" || x.cat === galCat);
    const tile = (id, name, img, extra = "") => `<button type="button" class="bg-it${id === L.now ? " on" : ""}${extra}" data-id="${id}" title="${name}"><span class="bg-pic"${img ? ` style="--im:url(${img})"` : ""}></span><b>${name}</b></button>`;
    gal.innerHTML = `<div class="bg-card"><header><b>Deck graphic</b><span>The underside of the board · it changes as you pick</span><button type="button" class="bg-x" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
      <nav class="bg-tabs">${tabs}</nav>
      <div class="bg-grid">${tile("__upload", "Upload your image", ICON.up, " up")}${L.upload ? tile("upload", "Your image", C.graphicThumb("upload")) : ""}${items.map((x) => tile(x.id, x.name, C.graphicThumb(x.id))).join("")}</div></div>`;
    gal.classList.add("on");
    gal.querySelector(".bg-x").onclick = galClose;
    gal.querySelectorAll(".bg-tab").forEach((b) => (b.onclick = () => { galCat = b.dataset.cat; galOpen(); }));
    gal.querySelectorAll(".bg-it").forEach((b) => (b.onclick = () => {
      const id = b.dataset.id; if (id === "__upload") { galClose(); pickImage(); return; }
      C.choose("deck", "graphic", id); gal.querySelectorAll(".bg-it").forEach((x) => x.classList.toggle("on", x === b)); setMsg(`Graphic · ${b.title}`, "ok");
    }));
  }
  function galClose() { gal.classList.remove("on"); }
  function gfxStep(k) {
    const C = getConf(); if (!C || !C.graphicList) return; const L = C.graphicList(), ids = [...(L.upload ? ["upload"] : []), ...L.list.map((x) => x.id)];
    const i = Math.max(0, ids.indexOf(L.now)), j = (i + k + ids.length * 4) % ids.length, id = ids[j];
    C.choose("deck", "graphic", id); const nm = id === "upload" ? "Your image" : (L.list.find((x) => x.id === id) || {}).name; setMsg(`Graphic · ${nm} · ${j + 1}/${ids.length}`, "ok");
  }
  gal.addEventListener("pointerdown", (e) => { if (e.target === gal) galClose(); });
  // your own image: chosen from this computer (it stays in this browser), then placed on the underside, held up to the eye
  const fileIn = document.createElement("input"); fileIn.type = "file"; fileIn.accept = "image/*"; fileIn.hidden = true; sheet.appendChild(fileIn);
  function pickImage() { fileIn.value = ""; fileIn.click(); }
  fileIn.onchange = () => { const f = fileIn.files && fileIn.files[0]; if (!f) return; const im = new Image(); im.onload = () => placeStart(im); im.src = URL.createObjectURL(f); };
  const placeBar = document.createElement("div"); placeBar.className = "bplace"; sheet.appendChild(placeBar);
  placeBar.innerHTML = `<span>Drag to move · wheel to scale · Q E or Shift+wheel to turn</span><button type="button" data-p="fit">Fit</button><button type="button" data-p="cancel">Cancel</button><button type="button" class="pri" data-p="done">Done</button>`;
  function placeStart(img) {
    const C = getConf(); if (!C || !C.placeImage) return; galClose(); versClose(); drag = null; S.tool = false; S.knife = false;
    // the deck held up, underside to the eye, turned so the print reads upright
    const cam = getCam(), rt = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), toCam = new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion);
    const y = toCam.clone().negate(), x = rt.clone().negate(), z = new THREE.Vector3().crossVectors(x, y).normalize(); x.crossVectors(y, z).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const asp = Math.min(1.6, Math.max(0.6, pad.clientWidth / Math.max(1, pad.clientHeight))), d = clamp((0.86 * 1.1) / (2 * Math.tan(THREE.MathUtils.degToRad(15)) * asp), 0.16, 1.4);
    S.insp = { it: deckItem, back: null, d, dMin: d * 0.6, dMax: d * 1.6, size: 0.86, q, rot: null };
    S.place = { P: C.placeImage(img), last: null };
    placeBar.classList.add("on"); setMsg("Place your image on the underside", "ok"); setCur("grab");
  }
  function placeEnd(ok) { if (!S.place) return; if (ok) S.place.P.commit(); else S.place.P.cancel(); S.place = null; S.insp = null; placeBar.classList.remove("on"); setCur("base"); setMsg(ok ? "Your image is on the deck" : "Back to the graphic it had", ok ? "ok" : undefined); steps(); }
  placeBar.addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (!b || !S.place) return; if (b.dataset.p === "fit") S.place.P.draw({ x: 0, y: 0, s: 1, r: 0 }); else placeEnd(b.dataset.p === "done"); });
  // the print's axes on the screen (from the deck as it is held): a drag moves the image along them, so it follows the hand
  function placeAxes() { const P0 = deckItem.cur.p, qd = deckItem.cur.q, a = screenOf(P0), bx = screenOf(new THREE.Vector3(0.4, 0, 0).applyQuaternion(qd).add(P0)), bz = screenOf(new THREE.Vector3(0, 0, 0.105).applyQuaternion(qd).add(P0));
    return { ux: { x: (bx.x - a.x) / 0.5, y: (bx.y - a.y) / 0.5 }, uz: { x: (bz.x - a.x) / 0.5, y: (bz.y - a.y) / 0.5 } }; }      /* screen px per half print */
  function placeMove(dx, dy) { const { ux, uz } = placeAxes(), st = S.place.P.get(), sx = PRINT_X, sz = PRINT_Z;
    const lx = ux.x * ux.x + ux.y * ux.y, lz = uz.x * uz.x + uz.y * uz.y;
    S.place.P.draw({ x: st.x + sx * (dx * ux.x + dy * ux.y) / Math.max(1, lx) * 0.5, y: st.y + sz * (dx * uz.x + dy * uz.y) / Math.max(1, lz) * 0.5 }); }
  const PRINT_X = 1, PRINT_Z = 1;     /* which way the print runs on the deck (checked on the board: the image follows the hand) */
  addEventListener("keydown", (e) => { if (!S.place) return; if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); placeEnd(false); return; }
    if (e.key === "Enter") { e.preventDefault(); placeEnd(true); return; }
    if (/^[qe]$/i.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); const st = S.place.P.get(); S.place.P.draw({ r: st.r + (e.key.toLowerCase() === "q" ? -1 : 1) * (Math.PI / 36) }); } }, true);
  function versOpen(e, what) {
    // what: a part (its kind decides the ring; a loose bushing has its own) or a kind
    const kind = typeof what === "string" ? what : what.kind === "tpart" ? (what.sub === "bushing" ? (what.hard ? "spare" : "bushing") : null) : what.kind;
    if (kind === "spare") { setMsg(`A spare: ${what.hard === "81A" ? "81A · Soft" : "94A · Hard"}`); return; }
    const C = getConf && getConf(), o = kind && C && C.options && C.options(kind);
    if (!o || !o.list.length) { setMsg("This part comes in one version"); return; }
    if (o.gfx) o.preview = "gfx";
    const r = sheet.getBoundingClientRect(), n = o.list.length, R = o.preview ? (n > 6 ? 96 : 84) : n > 6 ? 74 : 62;
    vw.style.left = e.clientX - r.left + "px"; vw.style.top = e.clientY - r.top + "px";
    vw.innerHTML = (o.preview ? "" : `<b class="bv-t">${o.title}</b>`) + o.list.map((it, i) => { const a = -Math.PI / 2 + (i / n) * TAU;
      return `<button type="button" role="menuitem" class="bv-s${String(it.v) === String(o.now) ? " on" : ""}" data-i="${i}" style="--x:${(Math.cos(a) * R).toFixed(1)}px;--y:${(Math.sin(a) * R).toFixed(1)}px;--c:${it.c || "#ddd"}${o.preview ? `;--im:url(${o.gfx ? (it.img || ICON[it.icon] || "") : thumb(o.preview, it.c)})` : ""}" aria-label="${it.name}" title="${it.name}"><i></i>${o.preview ? `<em class="bd">${it.badge || it.name}</em>` : `<span>${it.name}</span>`}</button>`; }).join("");
    vw.querySelectorAll(".bv-s").forEach((bt, i) => { bt.style.setProperty("--d", `${i * 38}ms`); bt.style.setProperty("--do", `${(n - 1 - i) * 26}ms`); });
    vw.classList.toggle("prev", !!o.preview); if (o.preview) vw.querySelectorAll(".bv-s").forEach((bt) => bt.classList.add("img"));
    vw.querySelectorAll(".bv-s").forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); versPick(+b.dataset.i); }; });
    clearTimeout(vw._t); vw.classList.remove("in", "out"); vw.classList.add("on"); void vw.offsetWidth; requestAnimationFrame(() => vw.classList.add("in")); V = { o, x: e.clientX, y: e.clientY, n, hi: -1 };
  }
  function versHi(e) {
    if (!V) return; const dx = e.clientX - V.x, dy = e.clientY - V.y;
    V.hi = Math.hypot(dx, dy) < 24 ? -1 : (Math.round(((Math.atan2(dy, dx) + Math.PI / 2) / TAU) * V.n) % V.n + V.n) % V.n;
    vw.querySelectorAll(".bv-s").forEach((b, i) => b.classList.toggle("hi", i === V.hi));
  }
  function versPick(i) { if (!V) return; const it = V.o.list[i], C = getConf();
    if (it.v === "__all") { versClose(); galOpen(); return; }
    if (it.v === "__upload") { versClose(); pickImage(); return; } for (const [g, k] of V.o.keys) C.choose(g, k, it.v); setMsg(`${V.o.title} · ${it.name}`, "ok"); versClose(); setTimeout(steps, 1400); }
  pad.addEventListener("contextmenu", (e) => e.preventDefault());
  vw.addEventListener("contextmenu", (e) => e.preventDefault());
  addEventListener("keydown", (e) => {
    if (!S.active) return;
    if (e.key === "Escape" && V) { e.preventDefault(); e.stopImmediatePropagation(); versClose(); return; }
    if (e.key === "Escape" && S.tool) { e.preventDefault(); e.stopImmediatePropagation(); S.tool = false; steps(); return; }
    if ((e.key === "q" || e.key === "Q" || e.key === "e" || e.key === "E") && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { if (turnHeld(e.key.toLowerCase() === "q" ? -1 : 1)) e.preventDefault(); }
  }, true);
  const canMove = (it) => !it.mount && it !== deckItem && S.step !== "done";
  // which end of the deck a bolt hole is at (the truck that sits there takes that hole's nut)
  const endOfHole = (h) => (Math.abs(P.holes[h].c.x - P.C.F.x) < Math.abs(P.holes[h].c.x - P.C.B.x) ? "F" : "B");
  const truckAt = (E) => ["F", "B"].some((T) => trucksI[T] && trucksI[T].mount && trucksI[T].mount.E === E);      /* (before the layout there are no trucks yet) */
  // a mounted part comes off again if nothing holds it: a truck with no nut on its end, a wheel with no axle nut
  const freeToTake = (it) => (it.kind === "truck" && !nutI.some((n) => n.mount && endOfHole(n.mount.h) === it.mount.E))
    || (it.kind === "wheel" && !axleI.some((a) => a.mount && a.mount.T === it.mount.T && a.mount.sd === it.mount.sd))
    || (it.kind === "tpart" && it.sub !== "nut" && trucksI[it.mount.T].open && !trucksI[it.mount.T].slots.slice(it.mount.j + 1).some((s) => s.it));
  let drag = null;
  pad.addEventListener("pointerdown", (e) => {
    if (!S.active) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (_) {}
    if (S.place) { S.place.last = { x: e.clientX, y: e.clientY }; setCur("hold"); return; }
    if (V) { versClose(); if (e.button !== 2) return; }
    if (e.button === 2 && S.tool && !drag) { S.tool = false; steps(); return; }
    if (e.button === 2 && !drag && ((S.insp && S.insp.it === deckItem) || (!S.insp && (() => { const hv = pickAt(e); return hv && hv.item === deckItem; })()))) {
      drag = { kind: "gswipe", x0: e.clientX, y0: e.clientY, acc: 0, moved: false, ev: { clientX: e.clientX, clientY: e.clientY } }; setCur("hold"); return; }      /* swipe = next graphic, a click = the ring */
    if (e.button === 2) { if (S.insp) { if (S.insp.it) versOpen(e, S.insp.it); return; } if (drag) { if (drag.kind === "move") versOpen(e, drag.it); return; } const hv = pickAt(e); if (hv && hv.item) versOpen(e, hv.item.kind === "truck" && ["baseplate", "kingpin", "pivot_cup", "riser"].includes(hv.key) ? "baseplate" : hv.item); return; }      /* on a truck: the baseplate end changes the baseplate, the hanger end the hanger */
    if (S.insp) { S.insp.rot = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false }; setCur("hold"); return; }
    const hn = S.tool && !trimOn() ? nutNear(e, nutReach()) : null;        /* with the tool in hand, the nearest nut is the one meant */
    if (e.button === 0 && !hn && !(isNutIt((pickAt(e) || {}).item || {})) && gripPointerDown(e)) return;
    const h = hn ? { item: hn } : pickAt(e), prop = h ? null : propAt(e);
    if (S.knife && G.stage === "sand" && !(prop && prop.userData.id === "made/knife")) { S.knife = false; steps(); }
    if (S.tool && !(h && h.item && ((h.item.mount && (h.item.kind === "nut" || h.item.kind === "axlenut" || (h.item.kind === "tpart" && h.item.sub === "nut"))) || (h.item.kind === "truck" && !h.item.mount && !h.item.open)))) {
      S.tool = false; steps(); if (!(h && h.item && canMove(h.item))) return; }
    // turning the deck over: a click on it, or a short drag any way, anywhere on the mat
    if (S.step === "flip" && !flip && (!h || (h.item && (h.item === deckItem || h.item.mount)))) { drag = { kind: "flip", x0: e.clientX, y0: e.clientY, a: 0, moved: false }; setCur("hold"); return; }
    if (prop) { toNdc(e); ray.setFromCamera(ndc, getCam()); const p0 = onPlane(TOP + 0.05) || prop.userData.homeP; drag = { kind: "prop", o: prop, x0: e.clientX, y0: e.clientY, moved: false, ox: prop.userData.homeP.x - p0.x, oz: prop.userData.homeP.z - p0.z }; setCur("hold"); return; }
    if (!h) { drag = null; return; }
    if (h.tool) { if (G.stage === "smooth") { G.stage = "score"; G.score.visible = true; S.tool = true; if (S.card) cardDown(null); advance(); return; }
      { S.tool = !S.tool; if (S.tool) { S.knife = false; if (S.card) cardDown(null); } steps(); } return; }
    if (h.item === deckItem && !flip && !S.tool && !S.knife && !S.card && !trimOn()) {      // the deck itself: hold it and move it a little, the wheel turns it
      toNdc(e); ray.setFromCamera(ndc, getCam()); const p0 = onPlane(TOP + 0.03); if (!p0) return;
      drag = { kind: "deck", x0: e.clientX, y0: e.clientY, moved: false, p0, off0: (S.deckOff || new THREE.Vector2()).clone() }; S.deckLift = 1; setCur("hold"); return; }
    const it = h.item; if (S.step === "done") return;
    if (S.tool && it.kind === "truck" && !it.mount && !it.open) { const sc = screenOf(atTruck(it, kpNut(it))); drag = { kind: "loosen", it, cx: sc.x, cy: sc.y, last: null, turns: 0 }; setMsg("Undo the kingpin nut"); return; }
    if ((it.kind === "nut" || it.kind === "axlenut" || (it.kind === "tpart" && it.sub === "nut")) && it.mount) { const sc = screenOf(it.cur.p); const far = Math.hypot(e.clientX - sc.x, e.clientY - sc.y) > 14; drag = { kind: "screw", it, cx: far ? e.clientX : sc.x, cy: far ? e.clientY : sc.y, last: null }; S.toolNut = null; swStart(it); return; }
    if (it.mount && (it.kind === "truck" || it.kind === "wheel" || it.kind === "tpart")) {
      if (!freeToTake(it)) { setMsg(it.kind === "truck" ? "Its nuts hold it: take them off first" : it.kind === "tpart" ? "The part above it comes off first" : "Its axle nut holds it: take it off first"); return; }
      if (it.kind === "tpart") trucksI[it.mount.T].slots[it.mount.j].it = null;
      it.mount = null; it.goal.p.copy(it.cur.p); advance(); drag = { kind: "move", it, x0: e.clientX, y0: e.clientY, moved: true, last: null, home: (it.home0 || it.cur.p).clone() }; it.lift = 1; setCur("hold"); return; }
    if (!canMove(it)) return;
    drag = { kind: "move", it, x0: e.clientX, y0: e.clientY, moved: false, last: null, home: it.cur.p.clone() }; setCur("hold");
  });
  // a double-click holds a thing up to the eye (drag turns it, the wheel brings it nearer, a click puts it back)
  pad.addEventListener("dblclick", (e) => {
    if (!S.active || S.insp || V) return; const h = pickAt(e), prop = h ? null : propAt(e); if (!prop && !(h && h.item)) return;
    if (h && h.item && h.item.kind === "truck" && !h.item.mount) h.item.yaw -= Math.PI;          /* the two clicks were taken as two taps: undo them */
    const held = prop ? null : h.item.mount ? deckItem : h.item;
    drag = null;
    // held up at a distance that fits its size (a deck further off than a bolt), tipped a little toward the eye; a drag turns it as on the main view
    const bx = new THREE.Box3(); if (prop) bx.setFromObject(prop); else held.parts.forEach((pt) => bx.expandByObject(pt.obj));
    const size = Math.max(0.02, bx.getSize(new THREE.Vector3()).length()), cam = getCam(), asp = Math.min(1.6, Math.max(0.6, pad.clientWidth / Math.max(1, pad.clientHeight)));
    const d0 = clamp((size * 1.15) / (2 * Math.tan(THREE.MathUtils.degToRad(15)) * asp), 0.16, 1.4), right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    S.insp = { ...(prop ? { prop } : { it: held }), back: held && held !== deckItem ? held.goal.p.clone() : null, d: d0, dMin: d0 * 0.5, dMax: d0 * 2, size,
      q: qAxis(right, 0.45).multiply(prop ? new THREE.Quaternion() : held.cur.q.clone()), rot: null };
    setMsg(held === deckItem ? "Turn it: drag · set it down at that angle: a click (upside down turns it over)" : "Turn it: drag · nearer: the wheel · put it back: a click"); setCur("base");
  });
  pad.addEventListener("wheel", (e) => { if (!S.active) return; e.preventDefault(); if (V) return; swBake(true);
    if (S.place) { const st = S.place.P.get(); if (e.shiftKey) S.place.P.draw({ r: st.r + Math.sign(e.deltaY || e.deltaX) * (Math.PI / 72) }); else S.place.P.draw({ s: clamp(st.s * Math.exp(-e.deltaY * 0.0012), 0.15, 6) }); return; }
    if (drag && drag.kind === "deck") { S.deckYaw = (S.deckYaw || 0) + Math.sign(e.deltaY) * THREE.MathUtils.degToRad(Math.min(8, 2 + Math.abs(e.deltaY) * 0.03)); drag.moved = true; return; }      /* a few degrees a notch */
    if (drag && (drag.kind === "move" || drag.kind === "prop")) { S.wAcc = (S.wAcc || 0) + e.deltaY; while (Math.abs(S.wAcc) >= 50) { const sg = Math.sign(S.wAcc); turnHeld(sg); S.wAcc -= sg * 50; } return; }
    if (S.insp) { S.insp.d = clamp(S.insp.d * Math.exp(e.deltaY * 0.0012), S.insp.dMin, S.insp.dMax); return; } zoomAt(e, clamp(S.zoom * Math.exp(e.deltaY * 0.0012), 0.22, 1.9)); }, { passive: false });
  // the wheel zooms toward what is under the pointer (the desk point there stays put); zooming back out drifts home to the middle
  function zoomAt(e, z1) {
    // exact: zooming does not turn the head, so the ray through the pointer keeps its direction; put the eye on that ray, at the new height
    const z0 = S.zoom; if (z1 === z0) return; S.trimEase = 0; S.trimBack = 0; toNdc(e); ray.setFromCamera(ndc, getCam()); const p = onPlane(TOP), d = ray.ray.direction;
    if (z1 < z0 && p && d.y < -0.05) {
      const { v, side } = camView(), dist = (v.half * z1) / Math.tan(THREE.MathUtils.degToRad(15));
      const ey = v.ty + Math.sin(v.el) * dist - S.lk.y * 0.035, t = (p.y - ey) / d.y, ex = p.x - d.x * t, ez = p.z - d.z * t;
      S.pan.set(ex - (MAT.x + side + S.lk.x * 0.08), ez - (MAT.z - 0.02 + Math.cos(v.el) * dist));
    } else if (z1 > z0) S.pan.multiplyScalar(z0 >= 1 ? 0 : clamp((1 - z1) / (1 - z0), 0, 1));
    S.pan.set(clamp(S.pan.x, -1.1, 1.1), clamp(S.pan.y, -0.55, 0.45)); S.zoom = z1;
  }
  pad.addEventListener("pointermove", (e) => {
    if (!S.active) return;
    if (V) { versHi(e); return; }
    if (drag && drag.kind === "gswipe") { const dx = e.clientX - drag.x0; if (Math.abs(dx) > 8 || Math.abs(e.clientY - drag.y0) > 8) drag.moved = true;
      const n = Math.trunc(dx / 70) - drag.acc; if (n) { drag.acc += n; gfxStep(-Math.sign(n) * Math.min(3, Math.abs(n))); } return; }
    if (S.place) { if (S.place.last) { placeMove(e.clientX - S.place.last.x, e.clientY - S.place.last.y); S.place.last = { x: e.clientX, y: e.clientY }; } return; }
    if (e.button === 2 && drag && drag.kind === "move") { versOpen(e, drag.it); return; }
    if (!(drag && (drag.kind === "screw" || drag.kind === "flip")) && !trimOn()) { const r = pad.getBoundingClientRect(); S.look.set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5); }
    // the focus: on whatever is under the pointer (its distance along the view)
    // (only every 80 ms, and only against what can be focused on: the desk, the mat, the parts, the things on the desk)
    if (performance.now() - (S.focusAt || 0) > 80) { S.focusAt = performance.now(); toNdc(e); const c = getCam(); ray.setFromCamera(ndc, c);
      if (!S.focusables) { S.focusables = []; world.traverse((o) => { if (o.isMesh && (o.name === "deskTop" || o.geometry.type === "BoxGeometry" || o.parent === shop || (shop && shop.children.includes(o.parent)))) S.focusables.push(o); }); }
      const hit = ray.intersectObjects([...S.focusables, ...items.flatMap((it) => it.parts.map((p) => p.obj))], false).find((h) => h.object.visible);
      if (hit) S.focusT = hit.point.clone().sub(c.position).dot(c.getWorldDirection(new THREE.Vector3())); }
    if (S.insp) { if (S.insp.rot) { { const cq = getCam().quaternion, up = new THREE.Vector3(0, 1, 0).applyQuaternion(cq), rt = new THREE.Vector3(1, 0, 0).applyQuaternion(cq);
        S.insp.q.premultiply(qAxis(up, (e.clientX - S.insp.rot.x) * 0.009)).premultiply(qAxis(rt, (e.clientY - S.insp.rot.y) * 0.009)).normalize(); } S.insp.rot = { x: e.clientX, y: e.clientY, moved: S.insp.rot.moved || Math.hypot(e.clientX - S.insp.rot.x0, e.clientY - S.insp.rot.y0) > 5, x0: S.insp.rot.x0, y0: S.insp.rot.y0 }; } return; }
    if (S.hold && Math.hypot(e.clientX - S.hold.x, e.clientY - S.hold.y) > 6) { clearTimeout(S.hold.t); S.hold = null; }
    if (S.tool && !drag) { toNdc(e); ray.setFromCamera(ndc, getCam()); const p = onPlane(TOP + 0.06); if (p) tool.userData.at = p; S.toolNut = trimOn() ? null : nutNear(e, nutReach()); } else if (!S.tool) S.toolNut = null;
    if (S.card) { const q = deckPointAt(e); if (q) S.cardAt = q.clone().applyQuaternion(deckItem.cur.q).add(deckItem.cur.p); else { toNdc(e); ray.setFromCamera(ndc, getCam()); S.cardAt = onPlane(TOP); }
      if (S.cardAt) { S.cardAt.x = clamp(S.cardAt.x, -1.5, 1.5); S.cardAt.z = clamp(S.cardAt.z, -0.45, 0.72); } }      /* it never leaves the desk */
    if (S.knife) { const q = deckPointAt(e); if (q) S.knifeAt = q.clone().applyQuaternion(deckItem.cur.q).add(deckItem.cur.p); else { toNdc(e); ray.setFromCamera(ndc, getCam()); S.knifeAt = onPlane(TOP); } }
    if (!drag) { const h = pickAt(e); S.hover = h && h.item && canMove(h.item) ? h.item : null;
      let can = !!(h && (h.tool || (h.item && (canMove(h.item) || (h.item.mount && (h.item.kind === "nut" || h.item.kind === "axlenut")) || (h.item.kind === "deck" && S.step === "flip")))));
      if (!h && performance.now() - (S.propAt || 0) > 70) { S.propAt = performance.now(); S.propHov = !!propAt(e); }
      if (!h && S.propHov) can = true; setCur(can ? "grab" : "base"); return; }
    if (drag.kind === "prop") { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true; if (!drag.moved) return;
      toNdc(e); ray.setFromCamera(ndc, getCam()); const p = onPlane(TOP + 0.05); if (!p) return; const u = drag.o.userData;
      u.homeP.set(clamp(p.x + drag.ox, -1.5, 1.5), u.baseY + 0.05, clamp(p.z + drag.oz, -0.44, 0.7)); return; }
    if (drag.kind === "deck") { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true; if (!drag.moved) return;
      toNdc(e); ray.setFromCamera(ndc, getCam()); const p = onPlane(TOP + 0.03); if (!p) return;
      S.deckOff.set(clamp(drag.off0.x + p.x - drag.p0.x, -0.32, 0.32), clamp(drag.off0.y + p.z - drag.p0.z, -0.2, 0.16)); return; }      /* a little, not off the mat */
    if (drag.kind === "sheet") { gripMove(e); return; }
    if (drag.kind === "grip") { gripWork(e, drag); return; }
    if (drag.kind === "loosen") {
      const dx = e.clientX - drag.cx, dy = e.clientY - drag.cy; if (Math.hypot(dx, dy) < 10) return; const a = Math.atan2(dy, dx); if (drag.last == null) { drag.last = a; return; }
      const da = wrapPi(a - drag.last); drag.last = a; if (Math.abs(da) > 1.2) return;
      if (da < 0) { drag.turns += -da / TAU; if (drag.turns >= 1.1) { const tr = drag.it; ringEl.classList.remove("on"); const nut = openTruck(tr); S.tool = false;
        drag = nut ? { kind: "move", it: nut, x0: e.clientX, y0: e.clientY, moved: true, last: null, home: nut.home0.clone() } : null; if (nut) { nut.lift = 1; setCur("hold"); } } }
      return;
    }
    if (drag.kind === "flip") { const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0; if (Math.hypot(dx, dy) > 6) drag.moved = true; drag.a = clamp((Math.abs(dx) >= Math.abs(dy) ? dx : dy) / 140, -1, 1); return; }
    if (drag.kind === "screw") {
      const dx = e.clientX - drag.cx, dy = e.clientY - drag.cy; if (Math.hypot(dx, dy) < 10) return;      // too near the middle to tell the way it turns
      const a = Math.atan2(dy, dx); if (drag.last == null) { drag.last = a; return; } const da = wrapPi(a - drag.last); drag.last = a; if (Math.abs(da) > 1.2) return;
      const it = drag.it, turn = da / TAU, axle = it.kind === "axlenut", handTurns = axle ? 2 : 3, toolTurns = axle ? 0.5 : 0.9;
      if (turn > 0) {           // clockwise as seen: on
        if (it.s > 0) { it.s = Math.max(0, it.s - turn / (S.tool ? handTurns * 0.4 : handTurns)); it.spin += da; }
        else if (S.tool) {
          if (it.torque >= 1) { S.stuck = 0.3; ringEl.classList.add("stop"); setMsg(axle ? "Snug: that is as far as it goes" : "Tight: that is as far as it goes", "ok"); if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {} }
          else { const hard = 1 - 0.8 * it.torque * it.torque; it.torque = Math.min(1, it.torque + (turn / toolTurns) * (0.35 + 0.65 * hard)); it.spin += da * 0.5 * hard; if (it.torque >= 1) { setMsg(axle ? "Snug" : "Tight", "ok"); if (it.kind === "tpart") closeTruck(it.mount.T); else advance(); } }
        }
        else setMsg("Finger tight · take the tool to tighten it");
      } else { it.s = Math.min(1, it.s - turn / handTurns); it.spin += da; it.torque = Math.max(0, it.torque + turn / toolTurns); }
      return;
    }
    const it = drag.it; if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true; if (!drag.moved) return;
    toNdc(e); ray.setFromCamera(ndc, getCam()); const p = onPlane(TOP + 0.08); if (!p) return;
    if (drag.last) it.tilt.set(p.x - drag.last.x, 0, p.z - drag.last.z); drag.last = p.clone();
    it.lift = 1; it.goal.p.set(p.x, it.goal.p.y, p.z);
    // the magnet: near a free mark the part moves over it (and a word says so); let go and it goes on
    const t = targetOf(it), had = !!S.snapT; S.snapT = t;
    if (t) { it.goal.p.x = t.w.x; it.goal.p.z = t.w.z; it.snapY = t.w.y + t.lift; it.tilt.set(0, 0, 0); if (!had) setMsg("Let go: it fits here", "ok"); }
    else { it.snapY = null; if (had) steps(); }
  });
  // where the carried part would go if let go now (the pointer at the height of each target: the view has perspective)
  function targetOf(it) {
    const near = (c) => { const q = onPlane(c.y) || c; return Math.hypot(c.x - q.x, c.z - q.z); };
    const best = (list, r) => { let b = null, bd = r; for (const t of list) { const dd = near(t.w); if (dd < bd) { bd = dd; b = t; } } return b; };
    const W = (c) => c.clone().applyQuaternion(deckItem.cur.q).add(deckItem.cur.p);
    if (it.kind === "bolt") { if (deckState !== "up" || flip || !gripDone()) return null; const t = best([...Array(8).keys()].filter((h) => !boltI.some((b) => b.mount && b.mount.h === h)).map((h) => ({ h, w: W(P.holes[h].c) })), 0.04);
      return t && { m: { h: t.h }, w: t.w, r: 0.012, ax: "y", lift: 0.05, apply: () => { it.mount = { h: t.h }; if (G.stage === "sand") gripMaskDraw(); advance(); } }; }
    if (it.kind === "tpart") { const opts = [];
      for (const T of ["F", "B"]) { const tr = trucksI[T]; if (!tr || !tr.open || tr.mount) continue; const j = tr.slots.findIndex((s) => !s.it); if (j < 0 || tr.slots[j].sub !== it.sub) continue; opts.push({ T, j, w: atTruck(tr, tr.slots[j].c) }); }
      const t = best(opts, 0.03); return t && { m: { T: t.T, j: t.j }, w: t.w, r: 0.022, ax: "y", lift: 0.05, apply: () => mountT(it, t.T, t.j) }; }
    if (it.kind === "truck") { if (it.open || deckState !== "over" || flip || !boltI.every((b) => b.mount)) return null; const t = best(["F", "B"].filter((E) => !truckAt(E)).map((E) => ({ E, w: W(P.C[E]) })), 0.1);
      return t && { m: { E: t.E }, w: t.w, r: 0.05, ax: "y", lift: 0.09, apply: () => { it.yaw = t.E === it.T ? 0 : Math.PI; it.mount = { E: t.E }; advance(); } }; }      /* it turns itself kingpin-in */
    if (it.kind === "nut") { const t = best([...Array(8).keys()].filter((h) => !nutI.some((n) => n.mount && n.mount.h === h) && truckAt(endOfHole(h))).map((h) => ({ h, w: W(P.nutAt[h].c) })), 0.035);
      return t && { m: { h: t.h }, w: t.w, r: 0.011, ax: "y", lift: 0.05, apply: () => { it.mount = { h: t.h }; it.s = 1; steps(); } }; }
    if (it.kind === "wheel") { const t = best(P.wheelSets.filter((w) => !wheelI.some((x) => x.mount && x.mount.T === w.T && x.mount.sd === w.sd) && truckAt(w.T)).map((w) => ({ T: w.T, sd: w.sd, w: W(w.c), s: w.size })), 0.07);
      return t && { m: { T: t.T, sd: t.sd }, w: t.w, r: t.s.y / 2 + 0.006, ax: "z", lift: 0.07, apply: () => { it.mount = { T: t.T, sd: t.sd }; it.s = 1; it.slide = 0.25; advance(); } }; }
    if (it.kind === "axlenut") { const t = best(P.axleNuts.filter((a) => !axleI.some((x) => x.mount && x.mount.T === a.T && x.mount.sd === a.sd) && wheelI.some((w) => w.mount && w.mount.T === a.T && w.mount.sd === a.sd)).map((a) => ({ T: a.T, sd: a.sd, w: W(a.c) })), 0.04);
      return t && { m: { T: t.T, sd: t.sd }, w: t.w, r: 0.013, ax: "z", lift: 0.05, apply: () => { it.mount = { T: t.T, sd: t.sd }; it.s = 1; steps(); } }; }
    return null;
  }
  // the pose a part takes over its place before it goes on: its mounted pose, held back the way it comes in
  // (a wheel stands on its edge out along the axle, a nut sits on the bolt's end, a bolt and a truck hang just above)
  function hoverPose(it, t, out) {
    const m0 = it.mount, s0 = it.s; it.mount = t.m; if (s0 !== undefined) it.s = 1; mountedGoal(it, out); it.mount = m0; if (s0 !== undefined) it.s = s0;
    if (it.kind === "bolt" || it.kind === "truck") out.p.y += 0.035;
  }
  const snapMark = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 48), new THREE.MeshBasicMaterial({ color: "#f07d2c", transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  snapMark.renderOrder = 8; snapMark.visible = false; world.add(snapMark);
  // the deck put down from the hand: at the angle it was held (pulled to the nearest 15°, to the nearest 90° when close to it);
  // held upside down once its bolts are in, it goes down turned over
  function setDeckDown(q) {
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q), upv = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    let yaw = Math.atan2(-ax.z, ax.x); const q90 = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
    yaw = Math.abs(wrapPi(yaw - q90)) < THREE.MathUtils.degToRad(14) ? q90 : Math.round(yaw / (Math.PI / 12)) * (Math.PI / 12);
    S.deckYaw = yaw;
    const was = deckState; deckState = upv.y < 0 ? "over" : "up"; if (was === "wheels" && deckState === "up") deckState = "wheels";      /* any side, any time: it is remembered */
    if (deckState !== was) advance(); else steps();
  }
  const up = (e) => {
    if (drag && drag.kind === "gswipe") { const d = drag; drag = null; setCur("base"); if (!d.moved) versOpen(d.ev, deckItem); return; }
    if (S.place) { S.place.last = null; setCur("grab"); return; }
    if (S.hold) { clearTimeout(S.hold.t); S.hold = null; }
    if (V) { if (e.button === 2) { if (V.hi >= 0) versPick(V.hi); return; } if (drag) versClose(); else return; }      /* letting go of a carried part closes the ring and puts the part down */
    if (S.insp) { if (S.insp.rot && !S.insp.rot.moved) { if (S.insp.it && S.insp.back) S.insp.it.goal.p.copy(S.insp.back); if (S.insp.it === deckItem) setDeckDown(S.insp.q); S.insp = null; steps(); } else if (S.insp) S.insp.rot = null; setCur("base"); return; }
    if (!drag) return; const d = drag; drag = null; setCur("base");
    if (d.kind === "deck") { S.deckLift = 0; if (!d.moved && S.step === "flip") { deckState = "over"; flip = { t: 0, to: "over" }; } return; }      /* put down where it is (a tap at the turn-over step still turns it) */
    if (d.kind === "sheet") { gripUp(d); return; }
    if (d.kind === "grip") { G.focusW = null; steps(); return; }
    if (d.kind === "prop") { d.o.userData.homeP.y = d.o.userData.baseY;
      if (!d.moved && d.o.userData.id === "made/knife") { S.knife = !S.knife; if (S.knife) { G.knifeHome = { p: d.o.userData.homeP.clone(), q: d.o.userData.homeQ.clone() }; } else if (G.knifeHome) { d.o.userData.homeP.copy(G.knifeHome.p); d.o.userData.homeQ.copy(G.knifeHome.q); } steps(); }
      return; }
    if (d.kind === "flip") { if (Math.abs(d.a) > 0.3 || !d.moved) { deckState = "over"; flip = { t: 0, to: "over" }; } return; }      /* a tap turns it too */
    if (d.kind === "screw") { steps(); return; }
    if (d.kind === "loosen") return;
    const it = d.it; it.lift = 0; it.tilt.set(0, 0, 0); it.snapY = null; const snapT = S.snapT; S.snapT = null;
    if (!d.moved) { if (it.kind === "truck") { it.yaw += Math.PI / 2; } return; }       // a tap turns a truck
    toNdc(e); ray.setFromCamera(ndc, getCam());
    { const t = targetOf(it) || snapT; if (t) { t.apply(); return; } }
    steps();
    // not on a target: it goes down right under the pointer, anywhere on the desk; put on the deck, it slides just clear of it;
    // dropped onto another part, the two ease apart a little (side by side is fine)
    { const land = onPlane(it.kind === "truck" ? TOP + truckRest(it.T) : it.loose ? it.loose.y : TOP); if (land) { it.goal.p.x = land.x; it.goal.p.z = land.z; } }
    const rad = (x) => (x.kind === "truck" ? 0.085 : x.kind === "wheel" ? 0.03 : x.kind === "tpart" ? (x.sub === "hanger" ? 0.09 : 0.015) : 0.01);
    { const lp = it.goal.p.clone().sub(deckItem.cur.p).applyQuaternion(deckItem.cur.q.clone().invert());
      if (Math.abs(lp.x) < 0.44 && Math.abs(lp.z) < 0.13) { lp.z = (lp.z >= 0 ? 1 : -1) * (0.13 + rad(it)); const w2 = lp.applyQuaternion(deckItem.cur.q).add(deckItem.cur.p); it.goal.p.x = w2.x; it.goal.p.z = w2.z; } }
    for (const o of items) { if (o === it || o === deckItem || o.mount) continue; const dx = it.goal.p.x - o.goal.p.x, dz = it.goal.p.z - o.goal.p.z, dd = Math.hypot(dx, dz), need = (rad(it) + rad(o)) * 0.8;
      if (dd < need) { if (dd < 1e-4) it.goal.p.x = o.goal.p.x + need; else { it.goal.p.x = o.goal.p.x + (dx / dd) * need; it.goal.p.z = o.goal.p.z + (dz / dd) * need; } } }
    it.goal.p.x = clamp(it.goal.p.x, -1.5, 1.5); it.goal.p.z = clamp(it.goal.p.z, -0.44, 0.72);
  };
  pad.addEventListener("pointerup", up); pad.addEventListener("pointercancel", up);

  // ------------------------------------------------------------------ each frame (after the app has placed the parts): put them where the build has them
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion();
  function update(dt) {
    if (!S.active || !P) return; S.t += dt; S.deckLiftK = (S.deckLiftK || 0) + ((S.deckLift || 0) - (S.deckLiftK || 0)) * (1 - Math.exp(-dt * 12));
    // turning the deck over (and at the end onto its wheels): it lifts, rolls over in the air, settles
    if (flip) {
      flip.t = Math.min(1, flip.t + dt / 1.0); const k = flip.t, e = k * k * (3 - 2 * k), a = flip.from || (flip.from = { p: deckItem.cur.p.clone(), q: deckItem.cur.q.clone() }), b = deckPose(flip.to);
      deckItem.goal.q.copy(a.q).slerp(b.q, e); deckItem.goal.p.lerpVectors(a.p, b.p, e); deckItem.goal.p.y += Math.sin(k * Math.PI) * 0.22;
      if (k >= 1) { flip = null; if (S.step === "flip") { S.step = "trucks"; steps(); } }
    } else if (drag && drag.kind === "flip") { const a = drag.a * Math.PI * 0.35, u = deckPose("up"); deckItem.goal.q.copy(qAxis(X, a)); deckItem.goal.p.copy(u.p); deckItem.goal.p.y += Math.abs(drag.a) * 0.05; }
    else if (!(S.insp && S.insp.it === deckItem)) { const dp = deckPose(deckState); setPose(deckItem.goal, dp.p, dp.q); }
    const k = 1 - Math.exp(-dt * 14);
    // the thing held up to the eye: in front of the camera, turned by the drag
    const insp = S.insp, cam = getCam(), fwd = cam.getWorldDirection(new THREE.Vector3());
    const inspAt = insp ? cam.position.clone().addScaledVector(fwd, insp.d) : null, inspQ = insp ? insp.q.clone() : null;
    if (shop) for (const o of shop.children) { if (!o.userData.prop) continue; const on = insp && insp.prop === o;
      if (on) { const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()); o.position.add(inspAt.clone().sub(c).multiplyScalar(1 - Math.exp(-dt * 10))); o.quaternion.slerp(inspQ.clone().multiply(o.userData.homeQ), 1 - Math.exp(-dt * 10)); }
      else {
        if (!(drag && drag.kind === "prop" && drag.o === o) && !(S.knife && o.userData.id === "made/knife")) {
          const lp = o.userData.homeP.clone().sub(deckItem.cur.p).applyQuaternion(deckItem.cur.q.clone().invert());
          if (Math.abs(lp.x) < 0.45 && Math.abs(lp.z) < 0.15) { lp.z = (lp.z >= -0.02 ? 1 : -1) * 0.22; const w2 = lp.applyQuaternion(deckItem.cur.q).add(deckItem.cur.p); o.userData.homeP.x = w2.x; o.userData.homeP.z = w2.z; }
        }
        if (o.position.distanceToSquared(o.userData.homeP) > 1e-9 || Math.abs(o.quaternion.dot(o.userData.homeQ)) < 0.9999995) S.moving = true;
        o.position.lerp(o.userData.homeP, 1 - Math.exp(-dt * 8)); o.quaternion.slerp(o.userData.homeQ, 1 - Math.exp(-dt * 8)); } }
    if (insp && insp.it) { insp.it.goal.p.copy(inspAt); insp.it.goal.q.copy(inspQ); }
    for (const it of (items[0] === deckItem ? items : [deckItem, ...items.filter((x) => x !== deckItem)])) {      /* the deck first: what is mounted on it follows where it is now */
      if (insp && insp.it === it) { it.cur.p.lerp(it.goal.p, 1 - Math.exp(-dt * 10)); it.cur.q.slerp(it.goal.q, 1 - Math.exp(-dt * 10)); for (const part of it.parts) { const A = part.A; _p.copy(A.p).sub(it.pivot).applyQuaternion(it.cur.q).add(it.cur.p); _q.copy(it.cur.q).multiply(A.q); part.obj.position.copy(_p).applyMatrix4(A.parInv); part.obj.quaternion.copy(A.parQi).multiply(_q); } continue; }
      if ((it.kind === "wheel" || (it.kind === "tpart" && it.sub !== "nut")) && it.mount && it.s > 0) it.s = Math.max(0, it.s - dt / 0.35);       // it slides on along the axle
      if (it.mount) mountedGoal(it, it.goal);
      else if (drag && drag.kind === "move" && drag.it === it && S.snapT && S.snapT.m) hoverPose(it, S.snapT, it.goal);      /* over its place: turned the way it goes on, just short of it */
      else if (it !== deckItem) {
        const lq = it.kind === "truck" ? truckLooseQ(it.yaw) : it.loose.q;
        const lean = it.tilt.lengthSq() > 1e-8 ? qAxis(new THREE.Vector3(it.tilt.z, 0, -it.tilt.x).normalize(), clamp(it.tilt.length() * 9, 0, 0.35)) : new THREE.Quaternion();
        it.goal.q.copy(lean).multiply(it.kind === "truck" || !it.ry ? lq : qAxis(Y, it.ry).multiply(lq)); it.tilt.multiplyScalar(Math.exp(-dt * 8));
        it.goal.p.y = (it.kind === "truck" ? TOP + truckRest(it.T) : it.loose.y) + (it.lift ? 0.07 : S.hover === it && !drag ? 0.008 : 0);
        if (it.lift && it.snapY != null) it.goal.p.y = Math.max(it.goal.p.y, it.snapY);
      }
      const snap = (it === deckItem && flip) || (it.mount && !(it.s > 0) && it !== deckItem && ((drag && drag.kind === "deck") || (S.deckLiftK || 0) > 0.01));      /* while the deck is carried, what is mounted on it sits on it exactly (no lag) */
      if (it.cur.p.distanceToSquared(it.goal.p) > 1e-9 || Math.abs(it.cur.q.dot(it.goal.q)) < 0.9999995) S.moving = true;
      it.cur.p.lerp(it.goal.p, snap ? 1 : k); it.cur.q.slerp(it.goal.q, snap ? 1 : k);
      for (const part of it.parts) { const A = part.A; _p.copy(A.p).sub(it.pivot).applyQuaternion(it.cur.q).add(it.cur.p); _q.copy(it.cur.q).multiply(A.q); part.obj.position.copy(_p).applyMatrix4(A.parInv); part.obj.quaternion.copy(A.parQi).multiply(_q); }
    }
    // contact shadows: under each thing on the desk, fainter and wider as it lifts; none for what is on the board
    for (const it of items) { if (!it.blob) continue; const on = !it.mount && !(it === deckItem && deckState === "over" && false); const h = Math.max(0, it.cur.p.y - (it === deckItem ? deckItem.goal.p.y : it.kind === "truck" ? TOP + truckRest(it.T) : it.loose ? it.loose.y : it.cur.p.y));
      it.blob.visible = on && (it === deckItem || !it.mount); it.blob.position.set(it.cur.p.x, TOP + 0.0018, it.cur.p.z); it.blob.material.opacity = (it.blobK || 0.4) * Math.max(0, 1 - h * 6); }
    // the tool: lying on the desk, or in the hand (socket down, under the pointer), or on a nut: the socket on it, the stem along its axis, turning with it
    { let tp = tool.userData.home, tq = tool.userData.homeQ;
      if (S.tool && drag && drag.kind === "screw" && drag.it.axis) { const ax = drag.it.axis; tp = drag.it.cur.p.clone().addScaledVector(ax, 0.004); tq = qAxis(ax, -drag.it.spin * 0.5 + 0.6).multiply(new THREE.Quaternion().setFromUnitVectors(Y, ax)); }
      else if (S.tool && drag && drag.kind === "loosen") { const ax = kpAxis(drag.it); tp = atTruck(drag.it, kpNut(drag.it)).addScaledVector(ax, 0.004); tq = qAxis(ax, drag.turns * TAU * 0.5 + 0.6).multiply(new THREE.Quaternion().setFromUnitVectors(Y, ax)); }
      else if (S.tool && drag && drag.kind === "grip" && G.focusW && G.focusI != null) { const o = gripOutline(), i = G.focusI, a1 = o.pts[(i + o.n - 1) % o.n], a2 = o.pts[(i + 1) % o.n];
        const tan = new THREE.Vector3(a2.x - a1.x, 0, a2.z - a1.z).normalize().applyQuaternion(deckItem.cur.q), nrm = o.nr[i].clone().applyQuaternion(deckItem.cur.q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(deckItem.cur.q);
        const xA = nrm.clone().multiplyScalar(0.8).addScaledVector(up, 0.6).normalize(), zA = new THREE.Vector3().crossVectors(xA, tan).normalize(), x2 = new THREE.Vector3().crossVectors(tan, zA).normalize();
        tq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x2, tan, zA)); tp = G.focusW.clone().addScaledVector(up, 0.012).addScaledVector(nrm, 0.003).addScaledVector(tan, -0.05); }
      else if (S.tool && !drag && S.toolNut && S.toolNut.axis) { const nt = S.toolNut, ax = nt.axis; tp = nt.cur.p.clone().addScaledVector(ax, 0.016); tq = qAxis(ax, -nt.spin * 0.5 + 0.6).multiply(new THREE.Quaternion().setFromUnitVectors(Y, ax)); }      /* over the nut it fits: the socket above it, ready */
      else if (S.tool) { tp = (tool.userData.at || tool.userData.home).clone().add(new THREE.Vector3(0, 0.03, 0)); tq = qAxis(X, 0.25).multiply(qAxis(Y, 0.5)); }
      if (tool.position.distanceToSquared(tp) > 1e-9 || Math.abs(tool.quaternion.dot(tq)) < 0.9999995) S.moving = true;
      tool.position.lerp(tp, k); tool.quaternion.slerp(tq, k);
      if (S.stuck > 0) { S.stuck -= dt; const j = Math.sin(S.t * 58) * 0.0006 * Math.min(1, S.stuck / 0.15); tool.position.x += j; tool.position.z -= j * 0.6; } else ringEl.classList.remove("stop"); }
    if (drag && drag.kind === "screw") { const it = drag.it, sc = screenOf(it.cur.p), r = sheet.getBoundingClientRect(); ringEl.style.left = sc.x - r.left + "px"; ringEl.style.top = sc.y - r.top + "px"; ringEl.classList.add("on"); ringEl.style.setProperty("--h", (1 - it.s).toFixed(3)); ringEl.style.setProperty("--q", it.torque.toFixed(3)); }
    else if (S.tool && !drag && S.toolNut) { const it = S.toolNut, sc = screenOf(it.cur.p), r = sheet.getBoundingClientRect(); ringEl.style.left = sc.x - r.left + "px"; ringEl.style.top = sc.y - r.top + "px"; ringEl.classList.add("on", "near"); ringEl.style.setProperty("--h", (1 - it.s).toFixed(3)); ringEl.style.setProperty("--q", it.torque.toFixed(3)); }
    else if (drag && drag.kind === "loosen") { const sc = screenOf(atTruck(drag.it, kpNut(drag.it))), r = sheet.getBoundingClientRect(); ringEl.style.left = sc.x - r.left + "px"; ringEl.style.top = sc.y - r.top + "px"; ringEl.classList.add("on"); ringEl.style.setProperty("--h", "1"); ringEl.style.setProperty("--q", (1 - drag.turns / 1.1).toFixed(3)); }
    else { ringEl.classList.remove("on", "near"); }
    if (drag && drag.kind === "screw") ringEl.classList.remove("near");
    leaves.material.map.offset.set(Math.sin(S.t * 0.13) * 0.03, Math.cos(S.t * 0.09) * 0.025);

    if (S.hook) S.hook(dt);      /* the dust playground's own frame (it is the only one that sets it) */
    { const op = sunCookie.userData.opt; if (op.custom) op.ph += dt * op.speed; const rate = S.tierCfg ? S.tierCfg.leaves || (op.custom ? 6 : 0) : 0;
      if (op.dirty || (rate > 0 && !(op.custom && op.amp === 0) && S.t - (S.cookieT || 0) > 1 / rate)) { S.cookieT = S.t; op.dirty = false; sunCookie.userData.draw(op.custom ? op.ph : S.t); sunCookie.needsUpdate = true; } }      /* the leaves stir, each layer at its own pace */
    { const sun = world.getObjectByName("sun"); if (sun) { sun.material.map.offset.set(Math.sin(S.t * 0.07) * 0.01, Math.cos(S.t * 0.05) * 0.008); sun.material.opacity = 0.32 + Math.sin(S.t * 0.4) * 0.02; } }
    plantStems.forEach((st, i) => { st.rotation.x = Math.sin(S.t * 0.8 + i * 1.7) * 0.025 * sunCookie.userData.opt.amp; });
    if (fernObj) { const r0 = fernObj.userData.r0; fernObj.rotation.set(r0.x + Math.cos(S.t * 0.45) * 0.012, r0.y + Math.sin(S.t * 0.3) * 0.01, r0.z + Math.sin(S.t * 0.6) * 0.014); }
    if (mugProp) mugAt.copy(mugProp.position).add(mugProp.userData.steamOff);
    for (const sp of steam) { sp.userData.t = (sp.userData.t + dt / 3.2) % 1; const t = sp.userData.t; sp.position.set(mugAt.x + Math.sin(t * 6 + sp.id) * 0.012 * t, mugAt.y + t * 0.16, mugAt.z + Math.cos(t * 5 + sp.id) * 0.01 * t); sp.scale.setScalar(0.02 + t * 0.06); sp.material.opacity = Math.sin(t * Math.PI) * 0.22; }
    dustFx.update(dt, S.t);
    S.lk.lerp(S.look, 1 - Math.exp(-dt * 2.5));
    { const R = getReal && getReal(); if (R && R.shadowFrame) { S.fN = (S.fN || 0) + 1;
        const busy = S.moving || S.shadowNow || drag || flip || S.insp || G.scrap || (G.act && ["held", "settle"].includes(G.act.userData.state)) || (G.card && S.card) || S.knife;
        R.shadowFrame(busy || S.fN % ((S.tierCfg && S.tierCfg.idle) || 6) === 0); } S.moving = false; S.shadowNow = false; }
    if (G.mat) { const R0 = getReal && getReal(); if (R0 && R0.mats) { G.mat.color.copy(R0.mats.grip.color); if (G.fringeMat) G.fringeMat.color.copy(R0.mats.grip.color); if (G.sheetTop && G.sheetTop.material) G.sheetTop.material.color.copy(R0.mats.grip.color); } }
    gripSheets(dt);
    { const on = trimOn(); if (on && !S.trimOn) { S.trimSave = { pan: S.pan.clone(), zoom: S.zoom }; S.trimEase = 1.4; S.trimBack = 0; } if (!on && S.trimOn) { S.trimEase = 0; S.trimBack = S.trimSave ? 1.4 : 0; } S.trimOn = on;
      const kk = 1 - Math.exp(-dt * 5);
      if (on && S.trimEase > 0) { S.trimEase -= dt; const { side } = camView(); S.zoom += (1 - S.zoom) * kk; S.pan.x += (clamp(deckItem.cur.p.x - MAT.x - side, -1.1, 1.1) - S.pan.x) * kk; S.pan.y += (clamp(deckItem.cur.p.z - (MAT.z - 0.02), -0.55, 0.45) - S.pan.y) * kk; }
      if (!on && S.trimBack > 0 && S.trimSave) { S.trimBack -= dt; S.zoom += (S.trimSave.zoom - S.zoom) * kk; S.pan.lerp(S.trimSave.pan, kk); }
      if (on) S.look.set(0, 0);
      if (G.guide) { G.guide.visible = on && ["score", "cut", "sand"].includes(G.stage); if (G.guide.visible) { G.guide.position.copy(deckItem.cur.p); G.guide.quaternion.copy(deckItem.cur.q); G.guide.material.opacity = 0.8 + 0.2 * Math.sin(S.t * 3.2); } } }
    if (G.bubbles && G.stage !== "off") { let any = false; for (const u of G.bubbles) if (!u.gone && u.sq > 0.01 && !(drag && drag.kind === "grip")) { u.sq *= Math.exp(-dt * 3); any = true; }
      if (any && performance.now() - (G.bubT || 0) > 40) { G.bubT = performance.now(); gripBubblesDraw(); } }
    if (G.fringe) { G.fringe.position.copy(deckItem.cur.p); G.fringe.quaternion.copy(deckItem.cur.q); G.score.position.copy(deckItem.cur.p); G.score.quaternion.copy(deckItem.cur.q); G.cutLine.position.copy(deckItem.cur.p); G.cutLine.quaternion.copy(deckItem.cur.q); }
    if (G.scrap) { const s = G.scrap; s.t += dt; const k = Math.min(1, s.t / 0.55); s.mesh.position.y = s.y0 - 0.024 * k * k; s.mesh.position.z += dt * 0.02 * (1 - k);
      if (s.t > 2.6) s.mesh.material.opacity = Math.max(0, 1 - (s.t - 2.6)); if (s.t > 3.7) { world.remove(s.mesh); s.mesh.geometry.dispose(); G.scrap = null; } }
    if (G.card && G.card.visible) { const inHand = S.card && S.cardAt, tp = inHand ? S.cardAt.clone().add(new THREE.Vector3(0, 0.024, 0.014)) : G.cardRest.p, tq = inHand ? qAxis(Y, deckItem.cur.q ? new THREE.Euler().setFromQuaternion(deckItem.cur.q, "YXZ").y : 0).multiply(qAxis(X, -1.0)) : G.cardRest.q;
      G.card.position.lerp(tp, 1 - Math.exp(-dt * 18)); G.card.quaternion.slerp(tq, 1 - Math.exp(-dt * 14)); }
    if (shop && G.knifeHome) { const kn = shop.children.find((o) => o.userData.id === "made/knife");
      if (kn) { if (S.knife && S.knifeAt) { kn.userData.homeP.copy(S.knifeAt).add(new THREE.Vector3(0, 0.03, 0)); kn.userData.homeQ.copy(qAxis(Y, 2.2)).multiply(qAxis(Z, 0.5)); }
        else if (!S.knife) { kn.userData.homeP.copy(G.knifeHome.p); kn.userData.homeQ.copy(G.knifeHome.q); G.knifeHome = null; } } }
    // the camera: through a lens with perspective, from the front and above; closer for the fine work, back for the big moves
    // (wide enough to see the room: the wall, the pegboard; only screwing comes in close)
    const { v, side } = camView();
    // like a head, not an orbit: the eye stays about where it is (a small sway with the pointer) and turns a little to look
    swUpdate(dt); const sw = S.sw || { k: 0, pan: new THREE.Vector2() };
    { const half = v.half * S.zoom * (1 - SW_IN * sw.k), dist = half / Math.tan(THREE.MathUtils.degToRad(15)), T0 = new THREE.Vector3(MAT.x + side + S.pan.x + sw.pan.x, v.ty, MAT.z - 0.02 + S.pan.y + sw.pan.y);
      const off = new THREE.Vector3(0, Math.sin(v.el), Math.cos(v.el)), eye = T0.clone().addScaledVector(off, dist);
      const right = new THREE.Vector3(1, 0, 0); eye.addScaledVector(right, S.lk.x * 0.08).y += -S.lk.y * 0.035;            // the head sways a little
      const dir = off.clone().negate().applyAxisAngle(Y, -S.lk.x * 0.36); dir.applyAxisAngle(new THREE.Vector3().crossVectors(dir, Y).normalize(), -S.lk.y * 0.2);   // and turns to look
      const T = eye.clone().addScaledVector(dir, dist), o = dir.clone().negate();
      Object.assign(camG, { tx: T.x, ty: T.y, tz: T.z, half, az: Math.atan2(o.x, o.z), el: Math.asin(clamp(o.y, -1, 1)) }); }
    { const t = drag && drag.kind === "move" ? S.snapT : null; snapMark.visible = !!t;
      if (t) { snapMark.position.copy(t.w); snapMark.rotation.set(t.ax === "y" ? -Math.PI / 2 : 0, 0, 0); snapMark.quaternion.premultiply(t.ax === "y" ? new THREE.Quaternion() : deckItem.cur.q.clone().multiply(new THREE.Quaternion())); snapMark.scale.setScalar(t.r * (1.15 + 0.12 * Math.sin(S.t * 9))); } }
    if (S.step === "nuts" || S.step === "axle") { S.uiT = (S.uiT || 0) + dt; if (S.uiT > 0.25) { S.uiT = 0; const ems = hud.querySelectorAll(".bsteps em"); const i = STEPS.findIndex((x) => x[0] === S.step); if (ems[i]) ems[i].textContent = STEPS[i][2](); } }
  }

  function camView() {
    const fine = (S.step === "nuts" && nutI.every((n) => n.mount)) || (S.step === "axle" && axleI.every((n) => n.mount)), side = innerWidth > 760 ? 0.02 : 0;
    const asp = innerWidth / Math.max(1, innerHeight);
    const v = trimOn() ? { half: clamp(0.5 / asp, 0.28, 0.9), el: 1.0, ty: TOP } : S.step === "done" ? { half: 0.4, el: 0.36, ty: TOP + 0.1 } : S.step === "flip" ? { half: 0.48, el: 0.55, ty: TOP + 0.05 } : fine ? { half: 0.3, el: 0.95, ty: TOP } : { half: 0.62, el: 0.6, ty: TOP + 0.03 };
    return { v, side };
  }
  let savedCam = null;
  function enter() {
    if (S.active) return; const CONF = getConf(); if (CONF && CONF.isOpen && CONF.isOpen()) CONF.close();
    view.goalExplode = 0; view.explode = 0; view.goalFlip = view.flip = 0; setView("board"); if (setLookReal) setLookReal();
    const R = getReal && getReal(); if (R && R.setPerspective) { R.setPerspective(true); R.setMood({ ...MOOD }); }
    sunL.intensity = 4.6; applyTier(getQS ? getQS().ws || "balanced" : "balanced");
    savedCam = { ...camG }; S.active = true; world.visible = true; document.body.classList.add("build");
    P = prep(); layout(); dressWall(); loadWorkshop();
    showKeys(true); S.keysT = setTimeout(() => showKeys(false), 9000);
  }
  function exit() {
    if (!S.active) return; S.active = false; world.visible = false; document.body.classList.remove("build"); spareMeshes.forEach((m) => { m.visible = false; }); gripExit(); drag = null; versClose(); ringEl.classList.remove("on");
    const R = getReal && getReal(); if (R && R.setPerspective) { R.setPerspective(false); R.setMood(null); } if (R && R.shadowAuto) { R.shadowAuto(); R.setKeyShadowSize(2048); } if (setPixelCap) setPixelCap(null);
    msg.className = "gmsg bmsg"; if (savedCam) Object.assign(camG, savedCam); if (onExit) onExit();
  }
  return { get active() { return S.active; }, enter, exit, update, floorY: TOP - 0.75, preload: () => loadWorkshop(),
    // for the dust playground (dustlab.js): the pieces of the room it plays with
    lab: { THREE, world, S, sunL, sunCookie, dustFx, steam, MOOD, TOP, WALL_Z, MAT, camG, getCam, getReal, applyTier, TIERS },
    setTier: (t) => applyTier(t), dofAmount: () => (S.tierCfg && !S.tierCfg.dof ? 0 : S.insp ? 0.6 : 0.5 * (1 - clamp((S.zoom - 0.3) / 0.3))),      /* only when really close (or a thing is held up to the eye) */
    dofRange: () => (S.insp ? Math.max(0.09, S.insp.size * 0.6) : 0.14 + 0.12 * S.zoom),        /* a wide sharp zone round the focus, a gentle fall-off */ focusDist: () => { if (S.insp) return S.insp.d; if (S.focusT == null) return null; S.focusS = S.focusS == null ? S.focusT : S.focusS + (S.focusT - S.focusS) * 0.18; return S.focusS; },
    loadK: () => (S.wsTotal ? Math.min(1, S.wsDone / S.wsTotal) : 0),      /* the workshop's own loading, 0..1 */
    test: { drag: () => drag, V: () => V, G: () => G, pick: (x, y) => { const h = pickAt({ clientX: x, clientY: y }); return h ? (h.tool ? "tool" : h.item.kind + (h.item.mount ? "*" : "")) : null; }, S, items: () => items, P: () => P, deck: () => deckItem,
      trucks: () => trucksI, bolts: () => boltI, nuts: () => nutI, wheels: () => wheelI, axle: () => axleI, screenOf } };
}
