// The trick mode, played live with a finger (or the mouse), anywhere on the screen, like casting with a fingertip.
// Flick up fast: the board pops. Lean that flick left or right: it flips, and keeps flipping while you hold on. Circle your finger:
// it spins, exactly as far as you turn. Drag back down: it wraps (an impossible). Lift your finger: you catch it. Catch it early or
// late and it is not round; hold on too long and it lands still turning. The trick's name comes from what the board really did.
// Two spots: Flat, and Rail (roll up to a rail; land straight for a 50-50, across for a boardslide, anything between is a bail).
// Two hands (the default), like a pad with two sticks: the right thumb (or the mouse, or the right stick) is the board: flick, flip, wrap,
// and grind lean (up: the leading truck, down: the trailing one). The left thumb (A / D keys, or the left stick) is the body: it steers
// before the pop and spins the board in the air for as long as it is held. The catch is when both let go. The grind is not picked from
// a list: it is whatever touches the rail, from the board's angle, its lean and how far it is from the rail.
// A gesture mechanic of our own: names, look and rules are this lab's.
import * as THREE from "three";
import { createPark } from "./park.js?v=14";
import { createGameUI, pointsFor, STEPS } from "./gameui.js?v=11";
import { levelById, nextLevel } from "./levels.js?v=10";
import { UIS, settings, gtext } from "./kit.js?v=1";      // UI: the game's own settings, the device, the glyph text

const G = 9.81;                                  // the earth's: the board is 82 cm long, everything is in metres and seconds
// the physics engine for what touches the world (bails, the board hitting the rail or a post). Loaded on demand; without it the old bail animation plays.
// PHYS: ?phys=old runs the old kinematic code (and the cannon bail); otherwise the board is a Rapier rigid body all the time (phys.js)
import { loadRapier, createPhys } from "./phys.js?v=2";
const PHYS_ON = new URLSearchParams(location.search).get("phys") !== "old";
let RAPIER = null, PH = null, physErr = null; if (PHYS_ON) loadRapier().then((r) => { RAPIER = r; }).catch((e) => { physErr = e; console.error(e); });
let CANNON = null; if (!PHYS_ON) import("https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js").then((m) => { CANNON = m; }).catch(() => {});
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// the name of what the board did: flips (+ kickflip), half turns about the vertical (+ anticlockwise from above = frontside for a
// regular rider, chest to +z; backside is clockwise, h < 0), impossibles
export function trickName(r, h, p) {
  if (p) return (Math.abs(p) > 1 ? "Double " : "") + "Impossible";
  const flips = Math.abs(r), ah = Math.abs(h), kick = r > 0, bs = h < 0;
  const mult = flips === 2 ? "Double " : flips === 3 ? "Triple " : flips > 3 ? flips + "× " : "";
  if (!flips) return ah === 0 ? "Ollie" : ah === 1 ? (bs ? "Pop shove-it" : "FS shove-it") : ah === 2 ? (bs ? "360 shove-it" : "FS 360 shove-it") : `${ah * 180} shove-it`;
  if (ah === 0) { const s = mult + (kick ? "kickflip" : "heelflip"); return s[0].toUpperCase() + s.slice(1); }
  if (ah === 1) return mult + (kick ? (bs ? "Varial flip" : "Hardflip") : (bs ? "Inward heelflip" : "Varial heelflip"));
  if (ah === 2) return mult + (kick ? (bs ? "360 flip" : "360 hardflip") : (bs ? "360 inward heel" : "Laser flip"));
  return mult + `${ah * 180} ${kick ? "flip" : "heelflip"}`;
}

export function createGame({ scene, fx, root, LIST, camG, camS, view, setView, sheet, getReal, getConf, setLookReal, onExit }) {
    const S = { off: new THREE.Vector3(), v: 0, dir: 0, h: 0, lean: 0, active: false, mode: "park", hard: settings.get("diff") === "hard", ctl: "two", state: "idle", streak: 0, best: 0, cam: null,
    dev: UIS.dev };      // UI: the device lives in the shared hub
  const groundY = -0.0956, SPEED = 2.4;
  // ?thumb=1: a still for the lab's cover (no screens; the board caught mid kickflip on the street, seen from three quarters; window.__ready when set)
  // ?demo=1: the same still, alive: a loop of 5 s (from that very frame) for the hover on the lab's tile; no screens, nothing saved
  const DEMO = new URLSearchParams(location.search).get("demo") != null, THUMB = DEMO || new URLSearchParams(location.search).get("thumb") != null; let thumbN = 0, demoT0 = 0;
  const railTop = groundY + 0.32;              // a reference rail: the grind heights are measured against it, then used as offsets above any rail
  let geo = null;

  // ---- the spot: a concrete strip with joints, a rail, a soft contact shadow under the board
  const world = new THREE.Group(); world.visible = false; scene.add(world);
  const PARK = createPark({ groundY }); world.add(PARK.group);
  {
    const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d");
    g.fillStyle = "#d6d3cd"; g.fillRect(0, 0, 512, 512);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 9000; i++) { const v = 150 + r() * 80; g.fillStyle = `rgba(${v},${v - 3},${v - 8},${0.08 + r() * 0.12})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
    g.fillStyle = "rgba(90,86,80,.35)"; g.fillRect(0, 0, 512, 3); g.fillRect(0, 0, 3, 512);      // the joints, one per tile
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(100 / 0.5, 100 / 0.5); tex.anisotropy = 8;
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(100, 100).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    slab.position.set(8, groundY + 0.0008, 0); slab.receiveShadow = true; world.add(slab);
  }
  const blob = (() => {      // a soft dark patch under the board: wider and fainter the higher it flies
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.55, "rgba(0,0,0,.45)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: "#1d1d1b", transparent: true, opacity: 0.3, depthWrite: false }));
    m.renderOrder = 2; world.add(m); return m;
  })();

  // UI: ---- DOM: the drawing layer over the whole view, the line of messages, the top buttons. The old side panel (.ghud: spot, levels, control,
  // UI: catch, streak, how to) is gone: its functions live in the shell (main menu, settings, pause) and in the pad / key handling below.
  const draw = document.createElement("canvas"); draw.className = "gdraw";
  const msg = document.createElement("div"); msg.className = "gmsg";
  const PHONE = (matchMedia && matchMedia("(pointer: coarse)").matches) || innerWidth <= 760;
  const mbar = document.createElement("div"); mbar.className = "gmb";
  const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  mbar.innerHTML = `<button type="button" data-m="menu" aria-label="Pause menu">${ico("M5 8h14M5 12h14M5 16h14")}</button>
    <button type="button" data-m="cam" aria-label="Next view">${ico("M4 8.5h3l1.6-2h6.8l1.6 2h3V18H4zM12 15.6a2.9 2.9 0 1 0 0-5.8 2.9 2.9 0 0 0 0 5.8")}<span class="gmb-cam">Behind</span></button>
    <button type="button" data-m="reset" aria-label="Back to the start">${ico("M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.6h3.6")}</button>
    <button type="button" data-m="help" aria-label="How to ride">${ico("M9.2 9.3a2.9 2.9 0 1 1 4.1 2.6c-.8.4-1.3 1-1.3 1.9v.6M12 17.6v.1")}</button>`;
  const topr = document.createElement("div"); topr.className = "gtopr";      // desktop: three quiet buttons, top right
  topr.innerHTML = `<button type="button" class="ix" data-t="pause" aria-label="Pause menu" title="Pause menu">${ico("M7 5.5v13M17 5.5v13")}</button>
    <button type="button" class="ix" data-t="reset" aria-label="Start over" title="Start over">${ico("M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.6h3.6")}</button>
    <button type="button" class="ix" data-t="help" aria-label="How to ride" title="How to ride">${ico("M9.2 9.3a2.9 2.9 0 1 1 4.1 2.6c-.8.4-1.3 1-1.3 1.9v.6M12 17.6v.1")}</button>`;
  const zones = document.createElement("div"); zones.className = "gzones"; zones.setAttribute("aria-hidden", "true");
  zones.innerHTML = `<div class="gz l"><i></i><span>Steer · push up · spin in the air</span></div><div class="gz r"><i></i><span>Pull down, flick up: pop · lean it: flip</span></div>`;
  sheet.append(draw, msg, topr, mbar, zones);
  if (PHONE) document.body.classList.add("gphone");
  const goPause = () => { if (UIS.hooks.pause) UIS.hooks.pause(); };
  mbar.querySelector("[data-m=menu]").onclick = goPause;
  mbar.querySelector("[data-m=cam]").onclick = () => nextCam();
  mbar.querySelector("[data-m=reset]").onclick = () => startOver();
  mbar.querySelector("[data-m=help]").onclick = () => ui.tut(0);
  topr.querySelector("[data-t=pause]").onclick = goPause;
  topr.querySelector("[data-t=reset]").onclick = () => startOver();
  topr.querySelector("[data-t=help]").onclick = () => ui.tut(0);
  // the device in the hand: the shell's glyphs, prompts and the diagram follow it. The settings can pin it (Controls: Auto · Pad · Mouse + keys · Touch 1 hand · Touch 2 hands).
  const pinnedCtl = () => settings.get("ctl") !== "auto";
  const setDev = (d, why) => { if (S.dev === d || pinnedCtl()) return; S.dev = d; UIS.setDev(d, why); };
  function applyCtl() {
    const c = settings.get("ctl");
    if (c === "auto") S.ctl = "two";
    else { S.ctl = c === "t1" ? "one" : "two"; S.dev = c === "pad" ? "pad" : c === "mk" ? "kb" : "touch"; UIS.setDev(S.dev, "pin"); }
  }
  UIS.dev = S.dev; UIS.hooks.setDev = setDev;
  const camNow = () => S.cam || "behind";
  const CAMS = ["behind", "follow", "side", "wide"];
  const nextCam = () => { S.cam = CAMS[(CAMS.indexOf(camNow()) + 1) % CAMS.length]; camUI(); };
  const setCam = (c) => { if (CAMS.includes(c)) { S.cam = c; camUI(); } };
  function camUI() { const n = mbar.querySelector(".gmb-cam"); if (n) n.textContent = camNow()[0].toUpperCase() + camNow().slice(1); UIS.emit("cam", camNow()); }
  const dctx = draw.getContext("2d");
  // a message at the bottom: {tokens} turn into the glyphs of the device in the hand ({camera} {restart} {push} {key:W} {pad:a}…)
  const setMsg = (t, kind = "") => { gtext(msg, String(t).replace(/R or Start/g, "{restart}")); msg.className = "gmsg on " + (kind === "hint" ? "tip" : kind); };
  const segUI = () => {};      // (the old panel's repaint: nothing to repaint now)
  const startHint = () => { const go = UIS.dev === "touch" ? "Push the left thumb up" : "Hold {push} to push off";
    return S.mode === "park" ? `${go} and ride the park` : S.mode === "street" ? `${go} and ride the street` : S.mode === "vert" ? `${go}, roll off the deck to drop in; crouch going down, stand up going up` : S.mode === "city" ? `${go}: the whole city is yours` : S.mode === "estate" ? `${go}: the line runs along this lane and back the other side` : `${go} and ride, or flick up to pop`; };

  // ---- the screens (callouts, the round's strip, the how-to, the trick list, the levels)
  const ui = createGameUI({ sheet, getDev: () => ({ dev: S.dev, ctl: S.ctl }), getBoard: () => ({ root, LIST }), onPickLevel: (id) => { if (UIS.hooks.leaveMenu) UIS.hooks.leaveMenu(); S.cam = settings.get("cam"); camUI(); startLevel(id); }, onFreeRide: () => { if (UIS.hooks.leaveMenu) UIS.hooks.leaveMenu(); S.cam = settings.get("cam"); camUI(); endRun(true); reset(); } });
  // ---- the combo: each trick and grind adds its points; landing banks them times how many there were, a bail loses them
  const combo = { pts: 0, list: [], cur: null, tickT: 0 };
  const comboReset = () => { combo.pts = 0; combo.list = []; combo.cur = null; };
  function addChain(name, kind, on) {
    chain.push(name); const pp = pointsFor(name), it = { kind, name, on, p: pp }; combo.list.push(it); combo.pts += pp; combo.cur = it;
    ui.trick(name, pp, combo.pts, combo.list.length, kind === "grind");
  }
  function bankCombo(sketchy, cm) {
    if (!combo.list.length) return; const n = combo.list.length, bonus = cm > 15 ? cm * 2 : 0, got = Math.round((combo.pts + bonus) * n * (sketchy ? 0.75 : 1));
    ui.bank(got, !sketchy, cm > 15 ? cm : 0); combo.list.forEach((x) => ui.markLanded(x.name));
    if (run.on) { run.score += got; run.count += n; if (got > run.best.pts) run.best = { pts: got, list: combo.list.map((x) => x.name) };
      combo.list.forEach((x) => emit({ type: x.kind, name: x.name.replace(/ out$/, ""), on: x.on })); emit({ type: "combo", list: combo.list.slice(), pts: got }); emit({ type: "score" }); }
    comboReset();
  }
  function loseCombo(why) { if (combo.list.length) ui.bail(why); comboReset(); }
  const gates = new THREE.Group(); world.add(gates);
  const gateMat = { next: new THREE.MeshBasicMaterial({ color: "#f07d2c" }), later: new THREE.MeshBasicMaterial({ color: "#1d1d1b", transparent: true, opacity: 0.22 }) };
  function gatesBuild(line) {
    while (gates.children.length) gates.remove(gates.children[0]); if (!line) return;
    line.forEach(([x, z, along], i) => {
      const g = new THREE.Group(), w = along === "x" ? 1.5 : 2.2, H = 1.15, post = new THREE.CylinderGeometry(0.022, 0.022, H, 8), bar = new THREE.BoxGeometry(0.03, 0.03, w * 2);
      for (const s of [-1, 1]) { const m = new THREE.Mesh(post, gateMat.later); m.position.set(0, H / 2, s * w); g.add(m); }
      const t = new THREE.Mesh(bar, gateMat.later); t.position.y = H; g.add(t);
      g.position.set(x, groundY + ter(x, z).h, z); if (along === "z") g.rotation.y = Math.PI / 2; g.userData.i = i; gates.add(g);
    });
    gatesPaint();
  }
  function gatesPaint() { const L = run.line; gates.children.forEach((g) => { const i = g.userData.i; g.visible = !L || i >= L.i; g.children.forEach((m) => { m.material = L && i === L.i ? gateMat.next : gateMat.later; }); }); }
  function gatesCheck() {
    const L = run.line; if (!L || L.i >= L.g.length) return; const [x, z, along] = L.g[L.i];
    const da = along === "x" ? Math.abs(B.x - x) : Math.abs(B.z - z), dc = along === "x" ? Math.abs(B.z - z) : Math.abs(B.x - x);
    if (da < 0.55 && dc < (along === "x" ? 1.6 : 2.3)) { L.i++; ui.lineTick(L.i, L.g.length); gatesPaint(); emit({ type: "gate", i: L.i });
      if (L.i >= L.g.length) { emit({ type: "line" }); setMsg("Line done", "ok"); } }
  }
  // ---- a round: its time, its score, its goals; the end shows what you did
  const run = { on: false, id: null, spot: null, lv: null, t: 0, score: 0, done: [], best: { pts: 0, list: [] }, count: 0, wait: 0, allT: 0 };
  function emit(e) {
    if (!run.on) return;
    run.lv.goals.forEach((g, i) => { if (run.done[i]) return; if ((g.score && run.score >= g.score) || (g.test && g.test(e))) { run.done[i] = true; ui.goal(i, true); } });
    if (run.done.every(Boolean) && !run.allT) { run.allT = 1.3; setMsg("All three goals · round done", "ok"); }
  }
  function startLevel(id) {
    const L = levelById(id); if (!L || L.spot.soon) return; endRun(true);
    S.mode = L.spot.layout; reset(); segUI();
    Object.assign(run, { on: false, id, spot: L.spot, lv: L.level, t: L.level.time, score: 0, done: L.level.goals.map(() => false), best: { pts: 0, list: [] }, count: 0, wait: 0, allT: 0, line: L.spot.line ? { g: L.spot.line, i: 0 } : null });
    ui.runShow(L.spot, L.level); ui.runTick(run.t, 0); gatesBuild(L.spot.line); if (run.line) ui.lineTick(0, run.line.g.length);
    ui.intro(L.spot, L.level).then((ok) => { if (ok && run.id === id) { run.on = true; setMsg("Go", "hint"); } else if (run.id === id && !run.on) endRun(true); });
  }
  function endRun(quiet) {
    if (!run.id) return; const was = run.on; run.on = false; ui.runHide(); gatesBuild(null);
    if (quiet || !was) { run.id = null; return; }
    const d = { id: run.id, spot: run.spot.name, name: run.lv.name, score: run.score, best: run.best, count: run.count, stars: run.done.filter(Boolean).length,
      goals: run.lv.goals.map((g, i) => ({ t: g.t, ok: run.done[i] })), next: nextLevel(run.id) };
    const id = run.id; run.id = null; ui.summary(d, { again: () => startLevel(id), next: () => d.next && startLevel(d.next) });
  }
  function startOver() { ui.close(); if (run.on) { reset(); if (run.line) { run.line.i = 0; ui.lineTick(0, run.line.g.length); gatesPaint(); } return; } if (run.id) startLevel(run.id); else reset(); }
  function restartRound() { if (run.id) startLevel(run.id); }      // UI: (the panel's fold is gone)

  // ---- the board
  const B = { x: 0, y: 0, z: 0, q: new THREE.Quaternion() };
  let air = null, settle = null, grind = null, squash = 0, chain = [], runDone = false, phys = null;
  // the bushings: a spring under the deck. It dips when you crouch (load the pop) and when the board lands, by how hard it lands
  const susp = { y: 0, v: 0, load: 0 };
  // how it moved over the last frame: where the physics picks it up from when it bails
  const mo = { p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), ok: false };
  const qAxis = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax, a);
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  function olliePitch(p) { return p < 0.16 ? 0.34 * smoothstep(0, 0.16, p) : p < 0.46 ? 0.34 * (1 - smoothstep(0.16, 0.46, p)) : p < 0.82 ? 0 : -0.06 * Math.sin(((p - 0.82) / 0.18) * Math.PI); }
  const poseOf = (a, p) => qAxis(Y, a.yaw + (a.yaw0 || 0) * (1 - smoothstep(0, 0.7, p))).multiply(qAxis(X, a.roll)).multiply(qAxis(Z, a.pitch)).multiply(qAxis(Z, olliePitch(p)));
  function measure() {
    const save = { p: fx.position.clone(), q: fx.quaternion.clone() }, box = new THREE.Box3();
    const restFor = (q) => { fx.position.set(0, 0, 0); fx.quaternion.copy(q); fx.updateMatrixWorld(true); box.setFromObject(root); return groundY - box.min.y; };
    const g = { rest: restFor(new THREE.Quaternion()), upside: restFor(qAxis(X, Math.PI)), sideA: restFor(qAxis(X, Math.PI / 2)), sideB: restFor(qAxis(X, -Math.PI / 2)) };
    fx.position.set(0, 0, 0); fx.quaternion.identity(); fx.updateMatrixWorld(true);
    const axle = LIST.find((i) => i.key === "axle" && i.obj.visible), deck = LIST.find((i) => i.key === "deck");
    const av = axle ? axle.obj.localToWorld(axle.cLocal.clone()).y : -0.068;
    box.setFromObject(deck.obj); const deckMin = box.min.y; g.deckHalf = (box.max.x - box.min.x) / 2;
    g.truckX = Math.max(0.12, ...LIST.filter((i) => i.key === "axle" && i.obj.visible).map((i) => Math.abs(i.obj.localToWorld(i.cLocal.clone()).x)));
    g.lock50 = railTop + 0.012 - av; g.lockSlide = railTop + 0.004 - deckMin;
    g.lockDark = railTop + 0.004 + (deckMin + 0.0125); g.lockDarkAlong = railTop + 0.004 + box.max.y;      // upside down: the grip on the rail
    g.o50 = g.lock50 - railTop; g.oSlide = g.lockSlide - railTop; g.oDark = g.lockDark - railTop; g.oDarkAlong = g.lockDarkAlong - railTop;
    fx.position.copy(save.p); fx.quaternion.copy(save.q); fx.updateMatrixWorld(true);
    return g;
  }
  let runT = 0, pushCD = 0;
  // ---- the ground under the board (the park's shapes), its normal, and a rail's own frame (along u, across lat, its top height)
  const ter = (x, z) => PARK.heightAt(x, z, S.mode);
  const nrm = (g) => new THREE.Vector3(-g.gx, 1, -g.gz).normalize();
  const tilt = (n) => new THREE.Quaternion().setFromUnitVectors(Y, n);
  const rails = () => PARK.rails.filter((r) => r.layout === S.mode);
  const railAt = (r, x, z) => { const dx = x - r.A.x, dz2 = z - r.A.z, u = dx * r.dh.x + dz2 * r.dh.z; return { u, lat: dx * r.nh.x + dz2 * r.nh.z, top: r.A.y + u * r.tanA }; };
  const dVec = () => new THREE.Vector3(Math.cos(S.dir), 0, -Math.sin(S.dir));
  function reset() {
    clearTimeout(runT);
    PARK.setLayout(S.mode); const st = PARK.starts[S.mode] || [0, 0];
    air = null; settle = null; grind = null; phys = null; chain = []; runDone = false; comboReset(); ui.clear(); B.q.identity(); B.x = st[0]; B.z = st[1]; B.y = geo ? geo.rest + ter(B.x, B.z).h : 0;
    S.v = S.mode === "rail" ? SPEED : 0; S.dir = S.h = S.lean = S.wob = S.turnW = 0; mo.ok = false; susp.y = susp.v = 0;
    if (PH) PH.reset();   // PHYS: the body goes to the start
    if (S.mode === "rail") { S.state = "roll"; setMsg("Ollie onto the rail", "hint"); } else { S.state = "idle"; setMsg(startHint(), "hint"); }      // UI: the hint holds the key for the device in hand
  }

  // ---- the pop: from the flick; from then on the finger drives the board until it lets go
  function pop(t, fromGrind, two) {
    // the height: how deep the crouch and how fast the flick (strength 0..1) → 20 to 75 cm, a little more off a rail
    const H = (fromGrind ? 0.14 : 0) + 0.22 + 0.55 * clamp(t.strength), v0 = Math.sqrt(2 * G * H);
    const lean = t.lean, flipDir = lean < -0.38 ? 1 : lean > 0.38 ? -1 : 0, wr = flipDir * (1.75 + 0.5 * clamp(Math.abs(lean) - 0.38)) * TAU;
    const r0 = grind && grind.dark ? Math.PI : 0;
    let h0, vel, base;
    if (grind) { const R = grind.rail; h0 = R.psi + Math.round(grind.yaw / Math.PI) * Math.PI; vel = R.d3.clone().multiplyScalar(S.v * grind.sgn); base = R.qInc.clone(); }
    else { const g = ter(B.x, B.z), n = nrm(g), m = g.gx * Math.cos(S.dir) - g.gz * Math.sin(S.dir), c = 1 / Math.sqrt(1 + m * m);
      h0 = S.h; vel = new THREE.Vector3(S.v * c * Math.cos(S.dir), S.v * c * m, -S.v * c * Math.sin(S.dir)); base = tilt(n); }
    const vUp = v0 + vel.y; if (!grind) { B.x += S.off.x; B.y += S.off.y; B.z += S.off.z; } S.off.set(0, 0, 0);
    air = { t: 0, y0: B.y, v0: vUp, T: (2 * Math.max(0.5, vUp)) / G, vx: vel.x, vz: vel.z, h0, base, peak: 0, ground0: B.y - geo.rest, roll: r0, roll0: r0, yaw: 0, pitch: 0, wr, held: true, caught: false, snap: null, ok: false, fromGrind, yaw0: grind ? grind.rail.psi + grind.yaw - h0 : 0, two: !!two, board: true, pv0: v0 };
    if (!fromGrind) { chain = []; comboReset(); } air.fromId = grind ? "rail" : ter(B.x, B.z).id || "ground";
    if (fromGrind) { const side = spinIn(); air.vx += side * 0.9 * Math.sin(S.dir); air.vz += side * 0.9 * Math.cos(S.dir); air.spinDelay = 0.12; }
    if (PH) { const sd = fromGrind ? spinIn() : 0; PH.onPop(v0, fromGrind, fromGrind ? { x: sd * Math.sin(S.dir), z: sd * Math.cos(S.dir) } : null); }      // PHYS: the pop is an impulse on the body
    grind = null; S.state = "air"; msg.className = "gmsg"; S.pops = (S.pops || 0) + 1; if (S.pops === 6) zones.classList.add("known");
  }
  // the catch: the board stops where it is; if it is round enough (straight on its wheels, or across a rail), it settles true
  function catchIt() {
    if (!air || air.caught) return;
    air.held = false; air.caught = true;
    const yw = air.yaw + (air.w || 0) * 0.09; air.w = 0;        // the spin's run-out: judged where it would coast to; the snap below finishes the turn smoothly
    const tol = S.hard ? 30 : 55, tolYaw = S.hard ? 45 : 70, d = (v) => Math.abs((v * 180) / Math.PI);
    let rT = Math.round(air.roll / TAU) * TAU; const pT = Math.round(air.pitch / TAU) * TAU;
    const tl = Math.max(0, air.T - air.t), xLand = B.x + air.vx * tl, zLand = B.z + air.vz * tl;   // where it will come down: across is only round if that is a rail
    const tRail = air.dropped ? null : rails().find((r) => { const l = railAt(r, xLand, zLand); return l.u > -0.1 && l.u < r.L - 0.2 && Math.abs(l.lat) < 0.45 && Math.abs(Math.cos(S.dir - r.psi)) > (r.ledge ? 0.8 : 0.4); });
    const overRail = !!tRail, psiR = tRail ? tRail.psi : 0;
    // upside down at the rail spot: the grip can take the rail (a darkslide). Judged now, not by a guess of where it lands: on the ground it is simply a bail.
    const rH = Math.round(air.roll / Math.PI) * Math.PI;
    if (rails().length && !air.dropped && Math.abs(Math.round(rH / Math.PI)) % 2 === 1 && d(air.roll - rH) < tol) rT = rH;
    const step = overRail ? Math.PI / 2 : Math.PI; let yT = overRail ? Math.round((air.h0 + yw - psiR) / step) * step + psiR - air.h0 : Math.round(yw / step) * step;
    let ok = d(air.roll - rT) < tol && d(air.pitch - pT) < tol && d(yw - yT) < tolYaw;
    const cl = S.hard ? 12 : 22, clY = S.hard ? 4 : 6;      // inside these it is clean; between these and the limits it is sketchy
    air.rough = Math.max(0, (d(air.roll - rT) - cl) / (tol - cl), (d(air.pitch - pT) - cl) / (tol - cl));
    if (air.two && overRail) { yT = yw; air.railYaw = true; ok = d(air.roll - rT) < tol && d(air.pitch - pT) < tol; }
    air.snap = ok ? { roll: rT, yaw: overRail || d(yw - yT) < clY ? yT : yw, pitch: pT } : null; air.ok = ok;   /* a sketchy turn is not straightened: the wheels do it on landing */
    const halfs = overRail ? Math.sign(yw) * Math.floor(Math.abs(yw) / Math.PI + 0.4) : Math.round(yw / Math.PI);   /* a quarter into a slide is not a shove-it */
    const hf = Math.round((rT - (air.roll0 || 0)) / Math.PI);                       // half flips from where it started
    air.name = hf % 2 ? (Math.abs(hf) === 1 ? (hf > 0 ? "Half kickflip" : "Half heelflip") : `${Math.abs(hf)}/2 flip`) : trickName(Math.round((rT - (air.roll0 || 0)) / TAU), halfs, Math.round(air.pitch / TAU));
    if (!air.fromGrind || air.name !== "Ollie") { addChain(air.name, "trick"); air.pushed = true; }      /* "out" is added only if it leaves the rail */
  }
  function land(onRail) {
    const a = air;
    if (a.held) { a.w = 0; catchIt(); if (!a.ok) { air = null; return bail("still turning when it landed"); } }      /* it touched down mid-turn: whatever it is now decides */
    air = null;
    if (!a.ok) return bail(null);
    if (onRail) {
      const R = onRail, l = railAt(R, B.x, B.z), sgn = Math.cos(S.dir - R.psi) >= 0 ? 1 : -1, dark = Math.abs(Math.round(a.snap.roll / Math.PI)) % 2 === 1;
      const lean = a.two ? tiltIn() : 0, gr = grindFor(wrapPi(a.h0 + a.snap.yaw - R.psi), lean, R.ledge ? l.lat * 0.25 : l.lat, sgn, dark, true); gr.lean = lean;
      if (gr.bail) return bail(gr.bail);
      // along the rail: the speed that went its way (what went across is lost), plus what the drop onto a sloping rail gives
      S.v = Math.abs(S.v * Math.cos(S.dir - R.psi)); S.dir = sgn > 0 ? R.psi : R.psi + Math.PI;
      susp.v += Math.max(-0.6, (a.v0 - G * a.t) * 0.08);
      S.off.set(0, 0, 0); gr.qFrom = B.q.clone(); gr.pFrom = { x: B.x, y: B.y, z: B.z }; gr.blend = 0;
      grind = gr; gr.rail = R; gr.sgn = sgn; gr.u = l.u; gr.goal = gr.yaw; addChain(gr.type, "grind", R.id); S.state = "grind"; placeGrind(0); return;
    }
    if (Math.abs(Math.round(a.snap.roll / Math.PI)) % 2 === 1) return bail("landed on its back");
    if (ter(B.x, B.z).soft) return bail("landed in the grass");
    if (a.fromGrind && a.pushed && chain.length) chain[chain.length - 1] += " out";
    if (a.railYaw) a.snap.yaw = a.yaw;
    // the way it goes on: what of its velocity lies along the surface it lands on (on a wall that is mostly back down)
    const gL = ter(B.x, B.z), nL = nrm(gL), vNow = new THREE.Vector3(a.vx, a.v0 - G * a.t, a.vz), vt = vNow.clone().addScaledVector(nL, -vNow.dot(nL));
    if (Math.hypot(vt.x, vt.z) > 0.08) S.dir = Math.atan2(-vt.z, vt.x);
    S.v = vt.length();
    const rel = wrapPi(a.h0 + a.snap.yaw - S.dir), mis = wrapPi(rel - Math.round(rel / Math.PI) * Math.PI);           // how far the board is off the way it goes
    if (Math.abs(mis) * 57.3 > (S.hard ? 45 : 70)) return bail("came down sideways");
    S.h = a.h0 + a.snap.yaw;
    // the wheels set the new way; what was going across is scrubbed off (a little at 15°, half at 45°)
    S.dir += mis; S.v *= Math.cos(mis) * (1 - 0.4 * Math.abs(Math.sin(mis))) * (1 - 0.35 * (a.rough || 0)) * 0.96;
    const rough = Math.min(1, Math.max(a.rough || 0, Math.abs(mis) / (60 / 57.3))); S.wob = rough;
    const vy = vNow.dot(nL); susp.v += Math.max(-0.9, vy * 0.12);          // the impact: a dip as deep as the landing was hard (what hit the surface square on)
    { const clr = geo.rest - groundY; S.off.copy(nL).multiplyScalar(clr).add(new THREE.Vector3(0, -clr, 0)); B.x -= S.off.x; B.z -= S.off.z; }
    B.q.copy(tilt(nL).multiply(qAxis(Y, S.h))); B.y = geo.rest + gL.h; S.streak++; S.best = Math.max(S.best, S.streak);
    const sketchy = (a.rough || 0) > 0.1 || Math.abs(mis) * 57.3 > 12;
    emit({ type: "land", on: gL.id || "ground", from: a.fromId || "ground" });
    if (a.quiet && !chain.length) { S.state = S.v > 0.05 ? "roll" : "idle"; return; }        /* rolled off an edge: no trick, nothing to say */
    bankCombo(sketchy, a.fromGrind || a.quiet ? 0 : Math.round(a.peak * 100)); msg.className = "gmsg"; S.state = S.v > 0.05 ? "roll" : "idle"; segUI();
  }
  // what touches the rail. The board's axis is (cos yaw, 0, -sin yaw); a point s along it sits at z - s·sin(yaw), the rail is z = 0.
  // Nearly along the rail: the trucks (both: 50-50; the leading one, leaned: nosegrind, turned a little: crooked; the trailing one: 5-0, smith).
  // Nearly across: where the rail crosses the board (the middle: boardslide or lipslide; past a truck: noseslide or tailslide; on a truck: hung up).
  function grindFor(yaw, tilt, z, dirSign = 1, dark = false, entry = false) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw), deg = Math.asin(Math.min(1, Math.abs(sy))) * 57.2958, T = geo.truckX, D = geo.deckHalf;
    const zAt = (s) => z - s * sy, lean = Math.abs(tilt) > 0.45 ? Math.sign(tilt) : 0, lead = (cy >= 0 ? 1 : -1) * dirSign;
    const along = Math.round(yaw / Math.PI) * Math.PI;           // the nearest straight-along heading: the rail pulls the board onto it
    if (entry && !dark) {        // landing on it at an angle: it turns onto the line it is nearest (a lean keeps a little of the angle: a crooked or a smith)
      const off = wrapPi(yaw - along);
      if (deg <= 52) return grindFor(along + (lean ? clamp(off, -0.24, 0.24) : 0), tilt, z, dirSign, false, false);
      return grindFor(along + Math.sign(off || 1) * Math.PI / 2, tilt, z, dirSign, false, false);
    }
    if (dark) {                                                  // upside down: the grip tape takes the rail
      // the trucks are on top now: across, it slides wherever the rail crosses the deck
      if (deg < 40) return { bail: "upside down along the rail: a darkslide goes across it" };      /* a darkslide is across the rail (Wikipedia, Red Bull), never along */
      const sd = z / sy; if (Math.abs(sd) > D - 0.03) return { bail: "missed: the rail went past the board" };
      return { type: "Darkslide", dark: true, y: geo.oDark, yaw, pitch: 0, z };
    }
    if (deg < 30) {                                              // the trucks: within ~20 cm the rail pulls them on, and straightens the board a little
      if (!lean) {
        if (deg > 22) return { bail: "hung up at an angle" };
        if (Math.abs(z) > 0.2) return { bail: "the wheels slipped off the rail" };
        return { type: "50-50", y: geo.o50, yaw, pitch: 0, z: 0 };
      }
      const sC = lean * T * lead;                               // the truck that takes the rail
      if (Math.abs(zAt(sC)) > 0.2) return { bail: "the truck missed the rail" };
      const crook = deg > 10, pitch = -lean * lead * 0.13;
      return { type: lean > 0 ? (crook ? "Crooked grind" : "Nosegrind") : (crook ? "Smith grind" : "5-0"), y: geo.o50 - sC * Math.sin(pitch), yaw, pitch, z: sC * sy };
    }
    if (deg > 50) {
      const s = z / sy;                                          // where the rail crosses the board
      if (Math.abs(s) < T - 0.07) return { type: sy * dirSign > 0 ? "Boardslide" : "Lipslide", y: geo.oSlide, yaw, pitch: 0, z };
      if (Math.abs(s) < T + 0.04) return { bail: "the truck caught the rail" };
      if (Math.abs(s) < D - 0.01) { const pitch = s > 0 ? -0.16 : 0.16; return { type: s > 0 ? "Noseslide" : "Tailslide", y: geo.oSlide - s * Math.sin(pitch) - 0.011, yaw, pitch, z }; }     /* the kick sits higher than the flat middle */
      return { bail: "missed: the rail went past the board" };
    }
    return { bail: "caught the rail at an angle" };
  }
  const grindPose = (g) => { const q = g.rail.qInc.clone().multiply(qAxis(Y, g.rail.psi + g.yaw)).multiply(qAxis(Z, g.pitch)); if (g.dark) q.multiply(qAxis(X, Math.PI)); return q; };
  // the board on its rail: at u along it, at its lateral offset, at the grind's height above the rail's top there
  function placeGrind(dt) {
    const g = grind, R = g.rail;
    g.z += (g.zGoal != null ? g.zGoal : g.z) * 0;      // (kept for clarity: the lateral offset is the grind's own)
    const top = R.A.y + g.u * R.tanA, x = R.A.x + R.dh.x * g.u + R.nh.x * g.z, z = R.A.z + R.dh.z * g.u + R.nh.z * g.z;
    const yT = top + g.y + Math.sin(performance.now() / 23) * 0.0012;
    if (g.qFrom && g.blend < 1) { g.blend = Math.min(1, g.blend + dt / 0.2); const e = 1 - Math.pow(1 - g.blend, 3);
      B.q.copy(g.qFrom).slerp(grindPose(g), e); const p0 = g.pFrom || { x, y: yT, z }; B.x = p0.x + (x - p0.x) * e; B.z = p0.z + (z - p0.z) * e; B.y = p0.y + (yT - p0.y) * e; }
    else { B.q.copy(grindPose(g)); B.x = x; B.z = z; B.y = yT; }
  }
  // ---- the second hand: keys, a pad, the left thumb
  const keys = { l: 0, r: 0, u: 0, d: 0, boost: 0 }, pad = { on: false, ly: 0, aBtn: false, lx: 0, rx: 0, ry: 0, hist: [], popped: false, board: false, a: false };
  let spinP = null;
  const KEYMAP = { KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", KeyW: "u", ArrowUp: "u", KeyS: "d", ArrowDown: "d" };
  addEventListener("keydown", (e) => {
    if (!S.active) return;
    if (UIS.mode !== "play") return;      // UI: in the loader, the menu and the pause the shell owns the keys
    if (e.key === "Escape" && ui.open) { e.preventDefault(); if (ui.open !== "intro") ui.close(); else { ui.close(); endRun(true); } return; }
    if (e.code === "KeyR") { startOver(); return; }
    if (ui.open) return;
    if (e.code === "KeyC") { nextCam(); return; }
    if (e.key === "Shift") { keys.boost = 1; setDev("kb"); return; }
    if (!KEYMAP[e.code]) return; setDev("kb"); keys[KEYMAP[e.code]] = 1; e.preventDefault(); if (S.state === "down") pickUp(); }, true);
  addEventListener("keyup", (e) => { if (e.key === "Shift") keys.boost = 0; if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = 0; });
  addEventListener("blur", () => { keys.l = keys.r = keys.u = keys.d = keys.boost = 0; });
  // UI: the left thumb's stick on a touch screen: big (a thumb, not a fingertip), it appears where the thumb lands and follows it past the rim
  const stickR = () => clamp(unit() * 0.18, 64, 100);
  const boostIn = () => keys.boost || (pad.on && pad.boost) || (spinP && (spinP.y0 - spinP.y) > stickR() * 0.92);
  const dz = (v, z = 0.22) => (Math.abs(v) < z ? 0 : (v - Math.sign(v) * z) / (1 - z));
  function spinIn() {
    if (keys.l || keys.r) return keys.r - keys.l;
    if (pad.on && pad.lx) return pad.lx;
    if (spinP) return dz(clamp((spinP.x - spinP.x0) / stickR(), -1, 1), 0.15);
    return 0;
  }
  function throttleIn() {
    if (keys.u || keys.d) return keys.u - keys.d;
    if (pad.on && (pad.aBtn || pad.ly)) return pad.aBtn ? 1 : -pad.ly;
    if (spinP) return -dz(clamp((spinP.y - spinP.y0) / stickR(), -1, 1), 0.28);
    return 0;
  }
  function tiltIn() {
    if (keys.u || keys.d) return keys.u - keys.d;
    if (pad.on && Math.abs(pad.ry) > 0.3) return -pad.ry;
    if (touch && !touch.popped && touch.pts.length > 1) { const a = touch.pts[0], b = touch.pts[touch.pts.length - 1]; return clamp((a.y - b.y) / (unit() * 0.07), -1, 1); }
    return 0;
  }
  function loadIn() {
    if (touch && !touch.popped && touch.pts.length > 1) return clamp((touch.lowY - touch.pts[0].y) / (unit() * 0.08));
    if (pad.on && !pad.popped) return clamp((pad.ry - 0.1) / 0.8);
    return 0;
  }
  // how hard each grind brakes (m/s²): wheels on steel least, wood on steel most
  const GRIND_DRAG = { "50-50": 0.07, Nosegrind: 0.11, "5-0": 0.11, "Crooked grind": 0.14, "Smith grind": 0.14, Boardslide: 0.16, Lipslide: 0.16, Noseslide: 0.2, Tailslide: 0.2, Darkslide: 0.18 };
  const spinCurve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.4);
  const canPop = () => !air && (S.state === "idle" || S.state === "roll" || S.state === "grind");
  function readPad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; let gp = null;
    for (const p of pads) if (p && p.connected && p.axes && p.axes.length >= 4) { gp = p; break; }
    if (!gp) { pad.on = false; pad.lx = pad.ry = pad.rx = 0; pad.board = false; return; }
    if (!pad.on) { pad.on = true; setMsg("Pad: right stick pops and flips, left stick spins and steers", "hint"); }
    if (gp.axes.some((a) => Math.abs(a) > 0.4) || gp.buttons.some((x) => x && x.pressed)) setDev("pad");
    pad.boost = !!((gp.buttons[5] && gp.buttons[5].pressed) || (gp.buttons[7] && gp.buttons[7].value > 0.4)); pad.lx = dz(gp.axes[0]); pad.ly = dz(gp.axes[1], 0.35); pad.rx = gp.axes[2]; pad.ry = gp.axes[3]; pad.aBtn = !!(gp.buttons[0] && gp.buttons[0].pressed);
    const bt = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed), was = pad.btn || [];
    const now3 = [bt(0) || bt(1) || bt(2), bt(3), bt(8)]; pad.btn = now3;      // UI: Start (9) is the pause, the shell takes it; View (8) starts over
    if (now3[0] && !was[0] && S.state === "down") pickUp();                         // A, B or X: pick it up
    if (now3[1] && !was[1]) nextCam();                                             // Y: the next view
    if (now3[2] && !was[2]) startOver();                                            // UI: View: from the top (a round from its start)
    const now = performance.now() / 1000, mag = Math.hypot(pad.rx, pad.ry);
    pad.hist.push({ t: now, y: pad.ry }); while (pad.hist.length > 2 && now - pad.hist[0].t > 0.25) pad.hist.shift();
    if (!pad.popped) {
      let low = pad.hist[0]; for (const h of pad.hist) if (h.y > low.y) low = h;
      // the flick: from down (or the middle) to up, fast. Starting low (a crouch) and flicking fast both make it higher.
      if (pad.ry < -0.7 && low.y - pad.ry > 0.9 && canPop()) {
        const rate = (low.y - pad.ry) / Math.max(0.016, now - low.t), strength = 0.45 * clamp((low.y - 0.1) / 0.8) + 0.55 * clamp((rate - 6) / 24);
        pad.popped = true; pop({ strength, lean: pad.rx / Math.max(0.3, -pad.ry) }, S.state === "grind", true);
      }
    } else {
      // rolled down along the edge (the stick stays out): it wraps
      if (air && !air.caught && !air.wr && pad.ry > 0.3) air.pitch += 1.4 * TAU * dt;
      if (mag < 0.35) pad.popped = false;
    }
    pad.board = pad.popped && mag >= 0.35;
  }

  // ---- the physics world: the ground, the rail (a steel bar on two posts), the board (deck, kicks, trucks, wheels; 3.4 kg)
  let PW = null;
  function physInit() {
    if (PW || !CANNON || !geo) return PW;
    const C = CANNON, w = new C.World({ gravity: new C.Vec3(0, -G, 0) }); w.allowSleep = true; w.solver.iterations = 14;
    const mB = new C.Material("board"), mG = new C.Material("ground"), mS = new C.Material("steel");
    // a board with a rider on it hardly bounces
    w.addContactMaterial(new C.ContactMaterial(mB, mG, { friction: 0.42, restitution: 0.1 }));
    w.addContactMaterial(new C.ContactMaterial(mB, mS, { friction: 0.12, restitution: 0.12 }));
    const mW = new C.Material("wheel");
    // the engine multiplies the two shapes' own frictions when both have one (the pair tables above are only the fallback)
    mB.friction = 0.42; mG.friction = 1; mS.friction = 0.3; mW.friction = 0;   /* wheels: no engine friction (it stops them dead); rolling and grip are done by hand below */                       // the wheels roll: in this engine they are fixed to the board, so rolling is a near-frictionless contact
    w.addContactMaterial(new C.ContactMaterial(mW, mG, { friction: 0.035, restitution: 0.08 }));
    w.addContactMaterial(new C.ContactMaterial(mW, mS, { friction: 0.05, restitution: 0.1 }));
    const gp = new C.Plane(); gp.material = mG; const ground = new C.Body({ mass: 0, material: mG, shape: gp }); ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); ground.position.set(0, groundY, 0); w.addBody(ground);
    const railB = PARK.colliders(C, { ground: mG, steel: mS }); railB.forEach((b) => w.addBody(b));
    const bb = new C.Body({ mass: 3.4, material: mB, linearDamping: 0.04, angularDamping: 0.1 });
    const T = geo.truckX, qz = (a) => new C.Quaternion().setFromEuler(0, 0, a);
    bb.addShape(new C.Box(new C.Vec3(0.31, 0.0075, 0.105)), new C.Vec3(0, -0.003, 0));                     // the deck
    bb.addShape(new C.Box(new C.Vec3(0.065, 0.0075, 0.1)), new C.Vec3(0.365, 0.017, 0), qz(0.33));          // the nose
    bb.addShape(new C.Box(new C.Vec3(0.065, 0.0075, 0.1)), new C.Vec3(-0.365, 0.017, 0), qz(-0.33));        // the tail
    for (const sx of [T, -T]) {
      bb.addShape(new C.Box(new C.Vec3(0.02, 0.018, 0.075)), new C.Vec3(sx, -0.048, 0));                    // the truck
      for (const sz of [0.088, -0.088]) { const wh = new C.Sphere(0.0276); wh.material = mW; bb.addShape(wh, new C.Vec3(sx, -0.068, sz)); }       // its wheels
    }
    bb.shapes.forEach((sh) => { if (!sh.material) sh.material = mB; });
    bb.sleepSpeedLimit = 0.05; bb.sleepTimeLimit = 0.6; w.addBody(bb);
    PW = { w, bb, railB }; return PW;
  }
  function startPhys(nudge) {
    const P = physInit(); if (!P || !mo.ok) return false;
    P.railB.forEach((b) => { b.position.y = b.layout === S.mode ? b.homeY : -50; });
    // start where it was, but never inside the ground: lifted out first (a board started inside something is shot out of it)
    fx.position.copy(mo.p); fx.quaternion.copy(mo.q); fx.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(root);
    const under = groundY + ter(mo.p.x, mo.p.z).h, lift = Math.max(0, under - bx.min.y + 0.002);
    const b = P.bb; b.position.set(mo.p.x, mo.p.y + lift, mo.p.z); b.quaternion.set(mo.q.x, mo.q.y, mo.q.z, mo.q.w);
    const w = mo.w.clone(); if (w.length() > 18) w.setLength(18);
    b.velocity.set(mo.v.x, mo.v.y, mo.v.z); b.angularVelocity.set(w.x + (nudge || 0) * (Math.random() - 0.5), w.y, w.z + (nudge || 0) * (Math.random() - 0.5));
    b.wakeUp(); phys = { t: 0 }; return true;
  }

  // PHYS: what phys.js reaches in the game through (accessors: the game's own `let`s stay here)
  const host = { S, B, PARK, fx, LIST, G, THREE, get geo() { return geo; }, ter, nrm, tilt, rails, railAt, qAxis, poseOf,
    get air() { return air; }, set air(v) { air = v; }, get grind() { return grind; }, set grind(v) { grind = v; }, get phys() { return phys; }, set phys(v) { phys = v; }, get chain() { return chain; },
    combo, susp, ui, catchIt, bail, grindFor, grindPose, addChain, bankCombo, emit, setMsg, segUI, msgClear: () => { msg.className = "gmsg"; },
    spinCurve, GRIND_DRAG, throttleIn, boostIn, tiltIn, loadIn };
  // the board ran into the side of something (a curb, the planter, a ledge): which way the face looks, from the heights round the nose
  function bump(x, z) {
    // (the nose is already a little inside it when this is seen: sample wide enough to straddle the face)
    let hx = 0, hz = 0, L = 0; for (const e of [0.25, 0.45]) { hx = ter(x + e, z).h - ter(x - e, z).h; hz = ter(x, z + e).h - ter(x, z - e).h; L = Math.hypot(hx, hz); if (L > 1e-3) break; }
    const n = L > 1e-3 ? { x: -hx / L, z: -hz / L } : { x: -Math.cos(S.dir), z: Math.sin(S.dir) };       // out of the face, toward the board
    const d = { x: Math.cos(S.dir), z: -Math.sin(S.dir) }, into = -(d.x * n.x + d.z * n.z);               // 1: square on, 0: along it
    if (into < 0.65) {         // glancing: it turns along the face, losing a little
      const t = { x: d.x + n.x * into, z: d.z + n.z * into }, tl = Math.hypot(t.x, t.z) || 1, a = Math.atan2(-t.z / tl, t.x / tl), da = wrapPi(a - S.dir);
      S.dir += da; S.h += da; S.v *= 0.75; B.x += n.x * 0.02; B.z += n.z * 0.02; S.wob = Math.max(S.wob || 0, 0.5); return;
    }
    if (S.v * into < 3.0) { S.v = 0; B.x += n.x * 0.03; B.z += n.z * 0.03; susp.v -= 0.25; S.wob = 0.7; setMsg("Bumped into it · ollie up, or go round", "hint"); return; }
    bail("hit an edge", 1);
  }
  function bail(why, nudge) {
    air = null; grind = null;
    const kept = combo.list.length && (!why || /turning|sideways|round/.test(why)) ? { pts: combo.pts, list: combo.list.slice() } : null;      /* only a turn not quite finished can be saved */
    if (kept) comboReset(); else loseCombo(why);
    // the physics takes it; the bail is only said once it is clear the board did not come down on its wheels
    if (PH ? PH.beginBail(nudge) : startPhys(nudge)) { S.state = "down"; S.streak = 0; segUI(); phys.why = why || "not round: it got away"; phys.kept = kept; msg.className = "gmsg"; return; }
    if (kept) ui.bail(why);
    const up = Y.clone().applyQuaternion(B.q), fwd = X.clone().applyQuaternion(B.q); fwd.y = 0; if (fwd.lengthSq() < 1e-4) fwd.set(1, 0, 0); fwd.normalize();
    const heading = Math.atan2(-fwd.z, fwd.x) + (Math.random() - 0.5) * 0.5;
    let rest, how, restY;
    if (up.y > 0.5) { rest = qAxis(Y, heading); how = "not round: it got away"; restY = geo.rest; }
    else if (up.y < -0.5) { rest = qAxis(Y, heading).multiply(qAxis(X, Math.PI)); how = "landed on its back"; restY = geo.upside; }
    else { const s = up.z >= 0 ? 1 : -1; rest = qAxis(Y, heading).multiply(qAxis(X, (s * Math.PI) / 2)); how = "landed on its side"; restY = s > 0 ? geo.sideA : geo.sideB; }
    settle = { t: 0, q0: B.q.clone(), q1: rest, y0: B.y, y1: restY + ter(B.x, B.z).h, x0: B.x, x1: B.x + (S.mode === "rail" ? 0.9 : 0.2 + Math.random() * 0.25) };
    S.state = "down"; S.streak = 0; segUI(); setMsg(`Bail · ${why || how} — tap to pick it up`, "bad");
  }
  function pickUp() {
    if (S.state !== "down") return; phys = null;
    if (S.mode === "rail") { reset(); return; }
    const f = X.clone().applyQuaternion(B.q); f.y = 0; const hd = f.lengthSq() > 1e-4 ? Math.atan2(-f.z, f.x) : S.h;
    S.h = S.dir = hd; S.v = 0; S.lean = 0;
    settle = { t: 0, q0: B.q.clone(), q1: tilt(nrm(ter(B.x, B.z))).multiply(qAxis(Y, hd)), y0: B.y, y1: geo.rest + ter(B.x, B.z).h, x0: B.x, x1: B.x, pick: true };
    S.state = "pickup"; if (PH) PH.onPickUp(); setMsg("Push off and ride, or flick up to pop", "hint");
  }

  // ---- the finger: anywhere on the view. Its stroke is drawn as a soft trail that fades.
  let touch = null; const trail = [];                       // trail: points {x, y, t, s} (s = stroke id), in CSS px
  let strokeId = 0;
  const unit = () => Math.max(320, Math.min(draw.clientWidth, draw.clientHeight));
  draw.addEventListener("pointerdown", (e) => {
    if (UIS.mode !== "play") return;      // UI: not under a menu
    e.preventDefault(); try { draw.setPointerCapture(e.pointerId); } catch (_) {} setDev(e.pointerType === "touch" ? "touch" : "kb");
    if (S.state === "down") { pickUp(); return; }
    if (S.ctl === "two" && e.pointerType !== "mouse" && e.offsetX < draw.clientWidth * 0.45) { spinP = { id: e.pointerId, x0: e.offsetX, y0: e.offsetY, x: e.offsetX, y: e.offsetY }; zones.classList.add("held"); return; }      // UI: the left 45% is the stick's
    if (touch) return;
    const p = { x: e.offsetX, y: e.offsetY, t: performance.now() / 1000 };
    strokeId++; touch = { id: e.pointerId, pts: [p], lowY: p.y, low: p, popped: false, lastA: null, cum: 0, topY: p.y, turnTop: 0 };
    trail.push({ ...p, s: strokeId });
  });
  draw.addEventListener("pointermove", (e) => {
    if (spinP && e.pointerId === spinP.id) { spinP.x = e.offsetX; spinP.y = e.offsetY;
      const R = stickR(), dx = spinP.x - spinP.x0, dy = spinP.y - spinP.y0, d = Math.hypot(dx, dy); if (d > R) { spinP.x0 = spinP.x - (dx / d) * R; spinP.y0 = spinP.y - (dy / d) * R; }      /* UI: the base follows the thumb */
      return; }
    if (!touch || e.pointerId !== touch.id) return;
    const raw = { x: e.offsetX, y: e.offsetY, t: performance.now() / 1000 }, last = touch.pts[touch.pts.length - 1];
    const p = { x: last.x + (raw.x - last.x) * 0.6, y: last.y + (raw.y - last.y) * 0.6, t: raw.t };     // smoothed: the trail stays soft
    if (Math.hypot(p.x - last.x, p.y - last.y) < 1.5) return;
    touch.pts.push(p); trail.push({ ...p, s: strokeId });
    const U = unit();
    if (!touch.popped) {
      if (p.y > touch.lowY) { touch.lowY = p.y; touch.low = p; }
      // the pop: it has risen clearly above its lowest point, and fast
      const k = touch.pts.findIndex((q) => q.t >= p.t - 0.06), q0 = touch.pts[Math.max(0, k)], vy = (q0.y - p.y) / U / Math.max(0.016, p.t - q0.t);
      if (p.y < touch.lowY - 1) touch.vmax = Math.max(touch.vmax || 0, vy);
      const rise = (touch.lowY - p.y) / U;
      // it pops once enough of the flick is in (its fastest stretch sets the height)
      if (rise > 0.13 && (touch.vmax || 0) > 0.7 && canPop()) {
        const dx = (p.x - touch.low.x) / U, dy = (touch.low.y - p.y) / U;
        touch.popped = true; touch.topY = p.y; touch.lastA = Math.atan2(p.y - last.y, p.x - last.x);
        const crouch = clamp((touch.lowY - touch.pts[0].y) / (U * 0.08)), quick = clamp((touch.vmax - 0.7) / 2.4);
        pop({ strength: 0.4 * crouch + 0.6 * quick, lean: dx / Math.max(0.03, dy) }, S.state === "grind", S.ctl === "two");
        if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {}      // UI: a tick in the hand at the pop
      }
      return;
    }
    if (!air || air.caught) return;
    // after the pop: circling turns the board (as far as the finger turns); dragging back down wraps it
    const a = Math.atan2(p.y - last.y, p.x - last.x);
    if (touch.lastA != null) { const da = wrapPi(a - touch.lastA); if (Math.abs(da) < 1.2) { touch.cum += Math.abs(da); if (!air.two) air.yaw -= da; } }     /* a sharp turn back is not a spin */
    touch.lastA = a;
    if (p.y < touch.topY) { touch.topY = p.y; touch.turnTop = touch.cum; }
    const down = (p.y - touch.topY) / U;
    const flick = Math.max(0.12, (touch.lowY - touch.topY) / U);          /* a full wrap: back down about as far as the flick went up */
    if (!air.wr && down > 0.03 && touch.cum - touch.turnTop < 1.0) air.pitch = ((down - 0.03) / (flick * 0.8)) * TAU;
  });
  const lift = (e) => {
    if (spinP && e.pointerId === spinP.id) { spinP = null; zones.classList.remove("held"); return; }
    if (!touch || e.pointerId !== touch.id) return; const t = touch; touch = null;
    if (t.popped && air && !air.caught && !air.two) catchIt();          /* two hands: the frame catches it once the spin is let go too */
  };
  draw.addEventListener("pointerup", lift); draw.addEventListener("pointercancel", lift);
  function drawTrail() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = draw.clientWidth, h = draw.clientHeight;
    if (draw.width !== Math.round(w * dpr) || draw.height !== Math.round(h * dpr)) { draw.width = Math.round(w * dpr); draw.height = Math.round(h * dpr); }
    dctx.setTransform(dpr, 0, 0, dpr, 0, 0); dctx.clearRect(0, 0, w, h);
    const now = performance.now() / 1000, LIFE = 0.7;
    while (trail.length && now - trail[0].t > LIFE + 0.1) trail.shift();
    dctx.lineCap = dctx.lineJoin = "round";
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 2; i < trail.length; i++) {
        const a = trail[i - 2], b = trail[i - 1], c = trail[i]; if (a.s !== c.s) continue;
        const life = 1 - (now - c.t) / LIFE; if (life <= 0) continue;
        const m1x = (a.x + b.x) / 2, m1y = (a.y + b.y) / 2, m2x = (b.x + c.x) / 2, m2y = (b.y + c.y) / 2;
        dctx.beginPath(); dctx.moveTo(m1x, m1y); dctx.quadraticCurveTo(b.x, b.y, m2x, m2y);
        if (pass === 0) { dctx.strokeStyle = `rgba(29,29,27,${(life * 0.1).toFixed(3)})`; dctx.lineWidth = 6 + 22 * life; }
        else { dctx.strokeStyle = `rgba(29,29,27,${(life * 0.75).toFixed(3)})`; dctx.lineWidth = 1 + 5 * life; }
        dctx.stroke();
      }
    }
    if (spinP) {      // UI: the stick: a soft disc and its rim, a thumb-sized knob; a tick mark up for the push (past it: the hard push)
      const r = stickR(), k = clamp((spinP.x - spinP.x0) / r, -1, 1), ky = clamp((spinP.y - spinP.y0) / r, -1, 1), L = Math.hypot(k, ky), m = L > 1 ? 1 / L : 1;
      dctx.fillStyle = "rgba(29,29,27,.06)"; dctx.beginPath(); dctx.arc(spinP.x0, spinP.y0, r, 0, TAU); dctx.fill();
      dctx.lineWidth = 1.5; dctx.strokeStyle = "rgba(29,29,27,.3)"; dctx.beginPath(); dctx.arc(spinP.x0, spinP.y0, r, 0, TAU); dctx.stroke();
      dctx.strokeStyle = "rgba(29,29,27,.35)"; dctx.beginPath(); dctx.moveTo(spinP.x0, spinP.y0 - r + 6); dctx.lineTo(spinP.x0, spinP.y0 - r + 16); dctx.stroke();
      dctx.fillStyle = "rgba(29,29,27,.72)"; dctx.beginPath(); dctx.arc(spinP.x0 + k * m * r, spinP.y0 + ky * m * r, Math.max(24, r * 0.34), 0, TAU); dctx.fill();
    }
  }

  // ---- each frame
  let clock = 0;
  function update() {
    if (!S.active) return;
    // the game keeps real time (the finger does): its own clock, not the scene's smoothed step
    const nowT = performance.now() / 1000, dt = clock ? Math.min(0.1, nowT - clock) : 0.016; clock = nowT;
    if (!geo) { if (view.explode > 0.01) return; geo = measure(); reset(); }      // UI: (the how-to opens when play starts, not here)
    if (PHYS_ON && !PH && !THUMB) {      // PHYS: wait for the engine, then build the world and the board
      if (!RAPIER) { if (physErr) setMsg("The physics engine did not load: " + physErr.message, "bad"); drawTrail(); return; }
      PH = createPhys(RAPIER, host); reset();
    }
    if (THUMB) {
      if (S.mode !== "street") { S.mode = "street"; reset(); } msg.className = "gmsg"; ui.close();
      if (DEMO && !S.decorOff) { S.decorOff = true; PARK.group.traverse((o) => { if (o.userData && o.userData.decor) o.visible = false; }); }      /* the loop moves 6 m: things along the way would pop in at its seam; the long facade and the curb stay */
      // the loop (5 s, starting at the still): the second half of the kickflip, down, a roll along the street, a pop, the first half again.
      // It moves 6 m along +x a loop (a whole number of 0.5 m tiles), and the camera goes with it, so the end is the start again.
      const P = 5, HA = 0.31, D = 6, H = 0.46; let tau = 0;
      if (DEMO && window.__ready) { demoT0 = (demoT0 + (dt > 0 ? dt : 1 / 60)) % P; tau = demoT0; }      /* the loop's clock starts at __ready (until then: the still); it counts frames if the page's time stands still */
      const dPk = Math.min(tau, P - tau), inAir = dPk < HA, k = inAir ? dPk / HA : 0, after = tau < HA;          /* time from the peak (the still) */
      const sm = (x) => x * x * (3 - 2 * x);
      const y = inAir ? H * (1 - k * k) : 0, land = !inAir && tau < HA + 0.16 ? Math.sin(((tau - HA) / 0.16) * Math.PI) : 0, pop = !inAir && tau > P - HA - 0.14 ? sm((tau - (P - HA - 0.14)) / 0.14) : 0;
      const roll = inAir ? (after ? -2.2 - (TAU - 2.2) * k : -2.2 * (1 - k)) : 0, yaw = inAir ? 0.42 * (1 - sm(k)) : 0, pitch = inAir ? 0.14 * (1 - k) + (after ? 0 : 0.18 * k) : pop * 0.3;
      B.x = 1.6 + (D / P) * (tau < P / 2 ? tau : tau - P); B.z = -1.0; B.y = geo.rest + y - land * 0.012;
      B.q.copy(qAxis(Y, yaw)).multiply(qAxis(X, roll)).multiply(qAxis(Z, pitch));
      fx.position.set(B.x, B.y, B.z); fx.quaternion.copy(B.q);
      const hs = y / H; blob.position.set(B.x, groundY + 0.004, B.z); blob.quaternion.copy(qAxis(Y, yaw)); blob.scale.set(0.95 + 0.35 * hs, 1, 0.34 + 0.16 * hs); blob.material.opacity = 0.3 - 0.14 * hs;
      Object.assign(camG, { tx: B.x + 0.02, ty: geo.rest + H - 0.1 + (y - H) * 0.15, tz: B.z, half: 0.56, az: 0.55, el: 0.2 });
      if (camS) Object.assign(camS, camG);          /* no easing: the loop's seam is a jump the eye must not see */
      const RL = getReal(); if (RL && RL.setPerspective) RL.setPerspective(true); if (RL) { RL.fogNear = 14; RL.fogFar = 46; }
      if (++thumbN > 45) window.__ready = true; return;
    }
    // UI: the shell holds the game: the loader and the main menu (the spot alive, the camera drifting round the board) and the pause (stopped)
    if (UIS.mode === "boot" || UIS.mode === "menu") { menuStep(dt); return; }
    if (UIS.mode === "pause") { drawTrail(); return; }
    if (ui.open) { drawTrail(); return; }
    if (run.on) {
      run.t -= dt; ui.runTick(run.t, run.score); gatesCheck();
      if (run.allT) { run.allT -= dt; if (run.allT <= 0 && S.state !== "air" && S.state !== "grind") endRun(); }
      else if (run.t <= 0) { run.wait += dt; if ((S.state !== "air" && S.state !== "grind") || run.wait > 4) endRun(); }      /* time: the trick in the air still counts */
    }
    readPad(dt);
    const spin = spinIn();
    if (!PH && (S.state === "roll" || S.state === "idle")) {
      // riding: push off (each push adds less the faster you go), brake, roll out; the left hand carves (standing still: a kickturn)
      const thr = throttleIn(); pushCD -= dt;
      const g0 = ter(B.x, B.z), m0 = g0.gx * Math.cos(S.dir) - g0.gz * Math.sin(S.dir), c0 = 1 / Math.sqrt(1 + m0 * m0), steep = Math.abs(m0) > 0.15, boost = boostIn();
      if ((thr > 0.5 || boost) && pushCD <= 0 && Math.abs(m0) < 0.35) {      /* a push needs a foot on the ground: fine up a kicker or a bank, not up a wall */
        if (boost) { S.v = Math.min(6.8, S.v + 1.5 * (1 - S.v / 7.8)); pushCD = 0.3; } else { S.v = Math.min(4.8, S.v + 1.05 * (1 - S.v / 5.8)); pushCD = 0.45; } }
      if (thr < -0.5) S.v = Math.max(0, S.v - 2.4 * dt);
      S.v = Math.max(0, S.v - (0.1 + 0.02 * S.v * S.v) * dt);
      // the slope: gravity along it (down a bank it speeds up, up a wall it slows, stops and rolls back: fakie)
      S.v -= G * m0 * c0 * dt;
      if (steep && m0 < 0 && loadIn() > 0.5) S.v += 1.4 * dt;          // pumping a transition: crouch on the way down
      if (S.v < 0) { if (steep) { S.v = -S.v; S.dir += Math.PI; } else S.v = 0; }
      const turnT = -spinCurve(spin) * (S.v > 0.15 ? 0.5 + 1.3 * clamp(S.v / 2.5) : 1.6);
      S.turnW = (S.turnW || 0) + (turnT - (S.turnW || 0)) * (1 - Math.exp(-dt / 0.14)); const turn = S.turnW;
      S.dir += turn * dt; S.h += turn * dt;
      const xo = B.x, zo = B.z, yo = B.y;
      B.x += S.v * c0 * Math.cos(S.dir) * dt; B.z -= S.v * c0 * Math.sin(S.dir) * dt;
      const g1 = ter(B.x, B.z), yNew = geo.rest + g1.h, rise = g1.h - g0.h, run = Math.hypot(B.x - xo, B.z - zo);
      // a wall in front: where the ground jumps up within a couple of centimetres under the nose (a riser, a side, the back of a kicker), not a ramp
      // (the nose reaches out 43 cm along the board, which on a slope is less across the ground)
      const reach = 0.43 * c0, nx2 = B.x + Math.cos(S.dir) * reach, nz2 = B.z - Math.sin(S.dir) * reach;
      const gA = ter(nx2 - Math.cos(S.dir) * 0.03, nz2 + Math.sin(S.dir) * 0.03), gF = ter(nx2, nz2), hA = gA.h, hB = gF.h;
      const sl = (g) => Math.abs(g.gx * Math.cos(S.dir) - g.gz * Math.sin(S.dir)), mF = Math.max(sl(gA), sl(gF));      /* on a ramp the nose rises by its slope: that is not a wall */
      if ((hB - hA > 0.03 + mF * 0.035 && hB - g1.h > 0.03 + Math.max(Math.abs(m0), mF) * reach * 1.3) || rise > 0.04 + Math.abs(m0) * run * 1.5 + Math.hypot(g1.gx, g1.gz) * run) { B.x = xo; B.z = zo; bump(nx2, nz2); }
      else if (yo + S.v * c0 * m0 * dt - 0.5 * G * dt * dt > yNew + 0.004 || (m0 > 0.5 && (g1.gx * Math.cos(S.dir) - g1.gz * Math.sin(S.dir)) < m0 - 1.0)) {      // the ground drops away faster than it falls (an edge, a step down), or a steep ramp ends (a lip, the top of a wall): it flies
        const vy = S.v * c0 * m0, lip = m0 > 2.5;      /* off a near-vertical lip it goes straight up, and comes back down the wall */
        air = { t: 0, y0: yo, v0: lip ? S.v : vy, T: Math.max(0.3, (2 * Math.max(0.1, vy)) / G), vx: lip ? 0 : S.v * c0 * Math.cos(S.dir), vz: lip ? 0 : -S.v * c0 * Math.sin(S.dir), h0: S.h, base: tilt(nrm(g0)), peak: 0, roll: 0, roll0: 0, yaw: 0, pitch: 0, wr: 0,
          held: false, caught: true, ok: true, quiet: true, snap: { roll: 0, yaw: 0, pitch: 0 }, name: "", two: S.ctl === "two" };
        S.state = "air"; B.x = xo + S.off.x; B.z = zo + S.off.z; air.y0 += S.off.y; S.off.set(0, 0, 0);
      } else B.y = yNew;
      S.lean += (spin * 0.11 * clamp(S.v / 1.5) - S.lean) * (1 - Math.exp(-dt * 8));           // it leans into the turn, on its trucks
      S.wob = (S.wob || 0) * Math.exp(-dt * 2.6);
      if (S.state !== "air" && S.state !== "down") {
        const nR = nrm(ter(B.x, B.z)), clr = geo.rest - groundY; S.off.copy(nR).multiplyScalar(clr).add(new THREE.Vector3(0, -clr, 0));
        B.q.setFromAxisAngle(dVec(), S.lean + S.wob * 0.14 * Math.sin(performance.now() / 55)).multiply(tilt(nR)).multiply(qAxis(Y, S.h));
        S.state = S.v > 0.05 ? "roll" : "idle";
      }
      { const bd = (PARK.bounds && PARK.bounds[S.mode]) || [-41.4, 57.4, -49.3, 49.3];
        if (S.state !== "air" && (B.x < bd[0] || B.x > bd[1] || B.z < bd[2] || B.z > bd[3])) { B.x = clamp(B.x, bd[0], bd[1]); B.z = clamp(B.z, bd[2], bd[3]); S.v = 0; setMsg("End of the spot · R or Start to go back", "hint"); } }
      if (S.state === "roll" && ter(B.x, B.z).soft) bail("rolled into the grass", 1);
    } else if (!PH) S.lean = 0;
    if (air && !air.caught && air.two) {
      air.board = (touch && touch.popped) || pad.board;
      // the spin, like a body turning: a soft curve (a little tilt is a slow, exact turn), it winds up and runs out instead of starting and stopping dead
      const wT = air.t > (air.spinDelay || 0) ? -spinCurve(spin) * 1.35 * TAU : 0, k = 1 - Math.exp(-dt / (spin ? 0.11 : 0.09));
      air.w = (air.w || 0) + (wT - (air.w || 0)) * k; air.yaw += air.w * dt;
      if (!air.board && !spin && air.t > 0.06) catchIt();
    }
    if (!PH) {      // PHYS: everything between here and the matching mark is the old kinematic air, grind and bail; phys.js does it with the body
    if (S.state === "air" && air) {
      air.t += dt; const p = air.t / air.T, yPrev = B.y;
      B.y = air.y0 + air.v0 * air.t - 0.5 * G * air.t * air.t;
      if (air.held && (!air.two || air.board)) air.roll += air.wr * dt;
      if (air.caught && air.snap) { const k = 1 - Math.exp(-dt * 16); air.roll += (air.snap.roll - air.roll) * k; air.yaw += (air.snap.yaw - air.yaw) * k; air.pitch += (air.snap.pitch - air.pitch) * k; }
      // the board's frame turns from the surface it left to the surface under it (so it comes down square on a bank or a wall)
      B.x += air.vx * dt; B.z += air.vz * dt; air.peak = Math.max(air.peak, B.y - geo.rest - (air.ground0 || 0));
      const gB = ter(B.x, B.z);
      let baseGoal = tilt(nrm(gB));
      if (!air.dropped) for (const R of rails()) { const l = railAt(R, B.x, B.z); if (l.u > -0.3 && l.u < R.L + 0.1 && Math.abs(l.lat) < 0.5 && B.y - l.top < 0.7 && B.y - l.top > -0.05) { baseGoal = R.qInc.clone(); break; } }
      if (air.base) air.base.slerp(baseGoal, 1 - Math.exp(-dt * (air.t > 0.15 ? 6 : 1.5)));
      B.q.copy((air.base || new THREE.Quaternion()).clone().multiply(qAxis(Y, air.h0)).multiply(poseOf(air, clamp(p))));
      const ya = air.h0 + air.yaw, falling = B.y < yPrev, upside = Math.cos(air.roll) * Math.cos(air.pitch) < 0;
      let done = false;
      if (!air.dropped) for (const R of rails()) {
        const l = railAt(R, B.x, B.z), yr = wrapPi(ya - R.psi), acrossNow = Math.abs(Math.sin(yr)) > 0.64;
        const cY = l.top + (upside ? (acrossNow ? geo.oDark : geo.oDarkAlong) : acrossNow ? geo.oSlide : geo.o50);
        const over = l.u > -0.25 && l.u < R.L + 0.05 && Math.abs(l.lat) <= geo.deckHalf * Math.abs(Math.sin(yr)) + (R.ledge ? 0.32 : 0.2);
        const crossing = falling && yPrev >= cY - 0.005 && B.y <= cY, across = Math.abs(Math.cos(S.dir - R.psi)) <= (R.ledge ? 0.8 : 0.4);
        if (R.ledge) { if (over && crossing && !across) { land(R); done = true; break; } continue; }
        if (over && crossing && across) { bail("came down on the rail going across it"); done = true; break; }
        if (over && crossing) { land(R); done = true; break; }
        if (Math.abs(l.lat) <= geo.deckHalf * Math.abs(Math.sin(yr)) + 0.12 && l.u + 0.4 > 0 && l.u - 0.4 < R.L && B.y < cY - 0.04 && B.y > l.top - 0.45) { bail(over ? "too low for the rail" : "clipped the rail"); done = true; break; }
      }
      if (!done) {
        const yG = geo.rest + gB.h;
        if (B.y <= yG) { if (yPrev >= yG - 0.08 || gB.h < 0.01) { B.y = yG; land(false); } else bail("hit the side"); }
      }
    }
    if ((S.state === "roll" || S.state === "air") && PARK.obstacles) for (const o of PARK.obstacles) {      // a tree, a lamp, a bench in the way
      if (o.layout !== S.mode || B.y > o.top + 0.05) continue; const nx = B.x + Math.cos(S.dir) * 0.3, nz = B.z - Math.sin(S.dir) * 0.3;
      if (Math.hypot(nx - o.x, nz - o.z) < o.r + 0.06 || Math.hypot(B.x - o.x, B.z - o.z) < o.r + 0.05) { B.x -= Math.cos(S.dir) * 0.08; B.z += Math.sin(S.dir) * 0.08; bail("ran into the " + o.id.replace(/\d+$/, ""), 1); break; }
    }
    if (S.state === "roll") outer: for (const R of rails()) for (const P of R.posts) {      // a post in the way: the physics does the crash
      if (B.y > P.top + 0.05 || B.y < P.base - 0.3) continue;
      const fx2 = B.x + Math.cos(S.dir) * 0.43, fz2 = B.z - Math.sin(S.dir) * 0.43;
      if (Math.hypot(fx2 - P.x, fz2 - P.z) < 0.09) { bail("rolled into the post"); break outer; }
    }
    if (S.state === "grind" && grind) {
      const R = grind.rail, sinA = R.d3.y;
      // drag: the grind's own, more the further it is turned off the line it slides along; gravity along a sloping rail
      const offLine = Math.min(Math.abs(Math.sin(grind.yaw)), Math.abs(Math.cos(grind.yaw)));
      S.v -= ((GRIND_DRAG[grind.type] || 0.3) * (1 + 1.5 * offLine) + G * sinA * grind.sgn) * dt;
      // the left hand turns the board a little on the rail; what it grinds on follows the angle (too far and it slips off)
      const nudge = spinCurve(spin);
      if (nudge) {
        const ny = grind.yaw - nudge * 0.9 * dt, l = { lat: grind.z }, gr = grindFor(ny, grind.lean || 0, l.lat, grind.sgn, !!grind.dark);
        if (gr.bail) { bail(gr.bail); }
        else { if (gr.type !== grind.type) addChain(gr.type, "grind", grind.rail.id); Object.assign(grind, { type: gr.type, y: gr.y, pitch: gr.pitch, yaw: ny }); }
      }
      if (grind) { grind.u += S.v * grind.sgn * dt * Math.cos(Math.asin(clamp(sinA, -1, 1))); placeGrind(dt);
        if (combo.cur && combo.cur.kind === "grind") { const add = 140 * dt; combo.cur.p += add; combo.pts += add; combo.tickT -= dt; if (combo.tickT <= 0) { combo.tickT = 0.1; ui.grindTick(combo.cur.p, combo.pts, combo.list.length); } } }
      if (!grind) {}
      else if (S.v < 0.3) { bail("stalled on the rail", 4); }
      else if (grind.sgn > 0 ? grind.u > R.L + 0.15 : grind.u < -0.15) {       // off the end: it drops and turns back straight
        const g = grind, straight = Math.round(g.yaw / Math.PI) * Math.PI; grind = null;
        if (g.dark) { bail("rode off the end upside down", 2); return drawTrail(); }
        const v3 = g.rail.d3.clone().multiplyScalar(S.v * g.sgn);
        air = { t: 0, y0: B.y, v0: v3.y + 0.4, T: 0.4, vx: v3.x, vz: v3.z, h0: g.rail.psi + straight, base: g.rail.qInc.clone(), peak: 0, roll: 0, yaw: 0, pitch: g.pitch || 0, wr: 0, held: false, caught: true, ok: true, fromGrind: true, dropped: true, yaw0: g.yaw - straight, name: "", snap: { roll: 0, yaw: 0, pitch: 0 } };
        S.state = "air";
      }
    }
    if (phys && PW) {                     // the physics has the board
      const b = PW.bb, q0 = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w), up0 = Y.clone().applyQuaternion(q0);
      // the rider: for a moment after it goes down, their weight is still on the board (it settles instead of bouncing away)
      if (phys.t < 0.4 && Math.abs(up0.y) > 0.6) { b.applyForce(new CANNON.Vec3(0, -420 * (1 - phys.t / 0.4), 0));      /* at its centre (this engine takes a point relative to the body) */ b.angularVelocity.scale(Math.exp(-dt * 6), b.angularVelocity); }
      PW.w.step(1 / 240, dt, 12); phys.t += dt;
      B.x = b.position.x; B.y = b.position.y; B.z = b.position.z; B.q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      const bq = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w), upY = Y.clone().applyQuaternion(bq).y;
      const gU = ter(b.position.x, b.position.z), nU = nrm(gU), upD = Y.clone().applyQuaternion(bq).dot(nU), onG = b.position.y < geo.rest + gU.h + 0.03;
      if (upD > 0.7 && onG) {          // on its wheels: they roll along the board but grip across it (the engine has no such friction, so it is done here)
        const ax = X.clone().applyQuaternion(bq); ax.y = 0; ax.normalize(); const along = b.velocity.x * ax.x + b.velocity.z * ax.z, k = 1 - Math.exp(-dt * 10);
        b.velocity.x -= (b.velocity.x - along * ax.x) * k; b.velocity.z -= (b.velocity.z - along * ax.z) * k;
        const roll = Math.exp(-dt * 0.08); b.velocity.x *= roll; b.velocity.z *= roll;                            // rolling resistance
      }
      const onWheels = upD > 0.95 && b.position.y < geo.rest + gU.h + 0.025 && b.angularVelocity.length() < 2.5 && phys.t > 0.25;
      if (onWheels) {                     // it came down on its wheels: ride on, at the speed it has along its length
        const ax = X.clone().applyQuaternion(bq); ax.y = 0; ax.normalize();
        const along = b.velocity.x * ax.x + b.velocity.z * ax.z, hb = Math.atan2(-ax.z, ax.x);
        S.h = hb; S.dir = along >= 0 ? hb : hb + Math.PI; S.v = Math.abs(along); S.lean = 0; S.wob = 0.6;
        B.q.copy(tilt(nU).multiply(qAxis(Y, hb))); B.y = geo.rest + gU.h; const kp = phys.kept, quick = phys.t < 1.6; phys = null; S.state = S.v > 0.05 ? "roll" : "idle"; mo.ok = false;
        if (kp && quick) { combo.pts = kp.pts; combo.list = kp.list; bankCombo(true, 0); setMsg("Saved it · sketchy", "hint"); } else if (kp) ui.bail("not round: it got away");
      } else if (b.sleepState === CANNON.Body.SLEEPING || phys.t > 4) { if (phys.kept) ui.bail(phys.why); setMsg(`Bail · ${phys.why || "it got away"} — tap to pick it up`, "bad"); phys = null; }
    }
    }      // PHYS: end of the old block
    if (PH) PH.update(dt, spin);
    if (settle) {
      settle.t += dt / (settle.pick ? 0.5 : 0.55); const k = clamp(settle.t), e = 1 - Math.pow(1 - k, 3);
      B.q.copy(settle.q0).slerp(settle.q1, e); B.x = settle.x0 + (settle.x1 - settle.x0) * e;
      B.y = settle.y0 + (settle.y1 - settle.y0) * e + (settle.pick ? Math.sin(k * Math.PI) * 0.12 : Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k) * 0.05);
      if (PH) PH.teleport();
      if (k >= 1) { const pk = settle.pick; settle = null; if (pk) { S.state = "idle"; if (PH) PH.release(); } }
    }
    if (S.mode === "rail" && S.state === "roll" && chain.length && (B.x > 8.5 || B.x < -1.5) && !runDone) { runDone = true; setMsg(chain.join(" → ") + " · run done · R or Start: again", "ok"); }
    // the bushings: crouching loads them, a landing hits them; a damped spring
    susp.load = !air && (S.state === "idle" || S.state === "roll" || S.state === "grind") ? loadIn() : 0;
    const sk = Math.min(dt, 1 / 30); susp.v += (-260 * (susp.y + susp.load * 0.012) - 16 * susp.v) * sk; susp.y += susp.v * sk; if (phys || S.state === "down") susp.y = susp.v = 0;
    if (PH || S.state === "air" || S.state === "grind" || S.state === "down" || phys) S.off.set(0, 0, 0);
    fx.position.set(B.x + S.off.x, B.y + S.off.y + Math.max(-0.03, susp.y), B.z + S.off.z); fx.quaternion.copy(B.q);
    // how it moved this frame (the physics starts from here if it bails)
    if (dt > 0) {
      if (mo.ok) { mo.v.copy(fx.position).sub(mo.p).divideScalar(dt);
        const dq = B.q.clone().multiply(mo.q.clone().invert()); if (dq.w < 0) { dq.x = -dq.x; dq.y = -dq.y; dq.z = -dq.z; dq.w = -dq.w; }
        const ang = 2 * Math.acos(clamp(dq.w, -1, 1)), sn = Math.sqrt(Math.max(1e-9, 1 - dq.w * dq.w));
        mo.w.set(dq.x / sn, dq.y / sn, dq.z / sn).multiplyScalar(Math.min(40, ang / dt)); if (ang < 1e-5) mo.w.set(0, 0, 0); }
      if (!phys) { mo.p.copy(fx.position); mo.q.copy(B.q); mo.ok = true; }
    }
    // the contact shadow: wider and fainter the higher the board is
    const gS = ter(B.x, B.z), hgt = Math.max(0, B.y - geo.rest - gS.h), onRail = !!grind;
    const fwd = X.clone().applyQuaternion(B.q);
    blob.position.set(B.x, groundY + gS.h + 0.004, B.z); blob.quaternion.copy(tilt(nrm(gS)).multiply(qAxis(Y, Math.atan2(-fwd.z, fwd.x)))); blob.scale.set(0.95 * (1 + hgt * 0.9), 1, 0.34 * (1 + hgt * 1.4));
    blob.material.opacity = onRail ? 0.1 : 0.3 * (1 - clamp(hgt / 0.7)) + 0.04;
    // the camera: from the side on the flat; on the rail from behind and a little to the side, looking ahead
    const up = Math.max(0, B.y - geo.rest), cv = camNow(), cd = Math.cos(S.dir), sd = Math.sin(S.dir), azB = Math.atan2(-cd, sd);
    const portrait = innerHeight > innerWidth * 1.15;      /* a phone held upright: the view's height is most of the screen, so it comes in closer */
    const look = (ahead, half, daz, el, upK, y0) => { const az = camG.az + wrapPi(azB + daz - camG.az);
      Object.assign(camG, { tx: B.x + cd * ahead * (portrait ? 0.45 : 1), ty: groundY + y0 + up * upK, tz: B.z - sd * ahead * (portrait ? 0.45 : 1), half: half * (portrait ? 0.36 : 1), az, el }); };
    if (cv === "behind") look(1.25, 1.5, 0, 0.36, 0.3, 0.3);
    else if (cv === "follow") look(1.1, 1.45, 0.32, 0.4, 0.5, 0.22);          // behind and up, a little to one side, well back: the way ahead and around in view
    else if (cv === "wide") look(0.8, 1.35, 1.02, 0.5, 0.3, 0.3);
    else look(0.45, 0.82, 1.87, 0.14, 0.5, 0.22);
    const RL = getReal(); if (RL && RL.followShadow) RL.followShadow(B.x);
    if (RL && RL.setPerspective) RL.setPerspective(cv === "behind" || cv === "follow");      /* from behind it needs depth: what is ahead looks smaller, further off */
    if (RL) { const far = cv === "behind" || cv === "follow"; RL.fogNear = far ? 14 : 6; RL.fogFar = far ? 46 : 22; }            // the spot reaches far: the studio's close fog would wash the concrete out
    drawTrail();
  }

  // UI: ---- what the shell drives (loader, main menu, pause, settings): the spot alive behind the menu, starting to play, back to the menu
  let menuT = 0, menuInit = false, menuFrames = 0;
  const reduceMo = matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function menuStep(dt) {
    menuT += dt; menuFrames++;
    // the board stands on the spot; the camera drifts slowly round it (still for reduced motion), the board a little right of centre: the words are on the left
    const az = 0.82 + (reduceMo ? 0 : menuT * 0.045), asp = innerWidth / Math.max(1, innerHeight), half = innerHeight > innerWidth * 1.15 ? 0.6 : 1.05;
    const shift = asp > 1.1 ? half * Math.min(asp, 2) * 0.46 : 0, rx = Math.cos(az), rz = -Math.sin(az);
    Object.assign(camG, { tx: B.x - rx * shift, ty: groundY + 0.3, tz: B.z - rz * shift, half, az, el: 0.3 });
    if (!menuInit) { menuInit = true; Object.assign(camS, camG); }
    fx.position.set(B.x + S.off.x, B.y + S.off.y, B.z + S.off.z); fx.quaternion.copy(B.q);
    const gS = ter(B.x, B.z); blob.position.set(B.x, groundY + gS.h + 0.004, B.z); blob.quaternion.copy(tilt(nrm(gS)).multiply(qAxis(Y, S.h))); blob.scale.set(0.95, 1, 0.34); blob.material.opacity = 0.3;
    const RL = getReal(); if (RL) { if (RL.followShadow) RL.followShadow(B.x); if (RL.setPerspective) RL.setPerspective(true); RL.fogNear = 14; RL.fogFar = 46; }
    drawTrail();
  }
  function play() {      // from the menu to riding the spot behind it
    S.cam = settings.get("cam"); camUI(); endRun(true); ui.close(); reset();
    if (!ui.seenTut() && !THUMB) ui.tut(0);
  }
  function toMenu() { endRun(true); ui.close(); ui.clear(); menuInit = false; S.streak = 0; reset(); S.v = 0; }
  function setSpot(m) { if (S.mode === m) return; endRun(true); S.mode = m; reset(); S.v = 0; menuInit = true; }
  const shellApi = {
    ready: () => !!geo && menuFrames > 6, play, toMenu, setSpot, restart: () => { if (run.id) startLevel(run.id); else startOver(); }, nextCam: () => nextCam(), setCam, applyCtl,
    setHard: (h) => { S.hard = !!h; }, ctl: () => S.ctl, streak: () => S.streak, best: () => S.best, spot: () => S.mode,
    uiBack: () => { if (!ui.open) return; if (ui.open !== "intro") ui.close(); else { ui.close(); endRun(true); } },
  };

  let savedCam = null;
  function enter() {
    if (S.active) return; const CONF = getConf(); if (CONF && CONF.isOpen && CONF.isOpen()) CONF.close();
    view.goalExplode = 0; setView("board"); setLookReal();
    savedCam = { ...camG }; clock = 0; S.active = true; world.visible = true; document.body.classList.add("game"); if (THUMB) document.body.classList.add("gthumb"); geo = null; if (!THUMB) S.mode = "city"; menuInit = false; reset(); ui.setVisible(true);      // UI: the spot behind the menu starts as the city
  }
  function exit() {
    if (!S.active) return; endRun(true); ui.setVisible(false); S.active = false; world.visible = false; document.body.classList.remove("game"); touch = null; spinP = null; phys = null; trail.length = 0;
    fx.position.set(0, 0, 0); fx.quaternion.identity(); const RL = getReal(); if (RL && RL.followShadow) RL.followShadow(0); if (RL && RL.setPerspective) RL.setPerspective(false); if (RL) { RL.fogNear = RL.fogFar = null; }
    if (savedCam) Object.assign(camG, savedCam); msg.className = "gmsg"; if (onExit) onExit();
  }
  return { get active() { return S.active; }, enter, exit, update, ...shellApi, catchNow: catchIt, canvasDown: () => { if (S.state === "down") pickUp(); },
    floorY: groundY - 0.001, ui: () => ui, run: () => run, startLevel: (id) => startLevel(id), combo: () => combo,
    get phys() { return PH ? { config: PH.config, set: PH.set, get: PH.get, reset: PH.resetRules } : null },      // PHYS: the rules, live (under ?debug as __skateGame.phys)
    test: { place: (x, z, dir, v) => { air = null; grind = null; phys = null; settle = null; B.x = x; B.z = z; S.dir = S.h = dir; S.v = v; B.y = geo.rest + ter(x, z).h; S.state = v > 0.05 ? "roll" : "idle"; mo.ok = false; if (PH) PH.place(x, z, dir, v); }, ph: () => PH, host, photoReady: () => !!PH, park: PARK, ter: (x, z) => ter(x, z), pw: () => PW, mo: () => mo, grindFor2: (y, t, z, sg, dk) => grindFor(y, t, z, sg, dk), throttle: () => throttleIn(), trickName, startPhys: () => startPhys(0), grindFor: (y, t, z) => grindFor(y, t, z), geo: () => geo, keys, pad, state: () => ({ why: phys && phys.why, state: S.state, x: B.x, y: B.y, z: B.z, v: S.v, phys: !!phys, physReady: !!CANNON, ctl: S.ctl, air: air && { w: air.w, board: air.board, t: air.t, roll: air.roll, yaw: air.yaw, pitch: air.pitch, held: air.held, ok: air.ok, name: air.name }, grind: grind && grind.type }) } };
}
