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
import { createPark } from "./park.js?v=23";
import { createGameUI, pointsFor, STEPS } from "./gameui.js?v=30";
import { levelById, nextLevel, SPOTS } from "./levels.js?v=16";
import { CITY_SPOTS, spotAt, spotById, medalFor, saveSpot, inPoly, MEDAL } from "./spots.js?v=6";      // Own the Spot: the zones of the city
import { UIS, settings, gtext } from "./kit.js?v=4";      // UI: the game's own settings, the device, the glyph text

const G = 9.81;                                  // the earth's: the board is 82 cm long, everything is in metres and seconds
// the physics engine for what touches the world (bails, the board hitting the rail or a post). Loaded on demand; without it the old bail animation plays.
// PHYS: ?phys=old runs the old kinematic code (and the cannon bail); otherwise the board is a Rapier rigid body all the time (phys.js)
import { loadRapier, createPhys } from "./phys.js?v=13";
const PHYS_ON = new URLSearchParams(location.search).get("phys") !== "old";
let RAPIER = null, PH = null, physErr = null; if (PHYS_ON) loadRapier().then((r) => { RAPIER = r; }).catch((e) => { physErr = e; console.error(e); });
let CANNON = null; if (!PHYS_ON) import("https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js").then((m) => { CANNON = m; }).catch(() => {});
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
// ---- the flip and its catch (FLIP-RESEARCH.md): ?flip=momentum (default) · auto · hold, else the Settings' Flip.
// momentum: the flick sets the flip's rate and the board turns on by itself; letting go (after holding it) or a tap catches it: the feet brake the
//   turn over FLIP_BRAKE s (it pulls on a little), the result is judged where it comes to rest; no catch before it lands is a bail.
// auto: the same free turn; the catch comes by itself at the next whole turn (keep holding to let it go round again).
// hold: the old way (it turns only while held), plus the same run-out and braking after letting go.
const FLIP_Q = ["momentum", "auto", "hold"].includes(new URLSearchParams(location.search).get("flip")) ? new URLSearchParams(location.search).get("flip") : null;
// the look (PARK.md "Look switch"): "textured" (the default) or "technical" (the quiet drawing as before round 4); ?look= in the address is saved
const LOOKS = ["textured", "technical"], LOOK_Q = new URLSearchParams(location.search).get("look");
if (LOOKS.includes(LOOK_Q)) settings.set("look", LOOK_Q);
const lookNow = () => LOOKS.includes(settings.get("look")) ? settings.get("look") : "textured";
// the pad's layout (round 7, PHYSICS-NOTES "Pad layouts"): "skate" (default; the right stick does manuals: half way down or up and held, a full
// flick pops; the left stick only steers) or "classic" (the left stick held back or forward does manuals). ?pad= in the address is saved.
const PAD_Q = new URLSearchParams(location.search).get("pad");
if (["skate", "classic"].includes(PAD_Q)) settings.set("pad", PAD_Q);
const padScheme = () => settings.get("pad") === "classic" ? "classic" : "skate";
// skate: a manual starts when the right stick sits in the half band (lo..hi) for dwell s without going past deep (past deep it is a pop's
// crouch, until the stick comes back near the middle); in a manual the stick may leave its band for grace s (a flick out of it on the way)
const PADM = { lo: 0.35, hi: 0.75, deep: 0.85, dwell: 0.12, centre: 0.2, keep: 0.15, grace: 0.2 };
if (new URLSearchParams(location.search).has("debug")) window.__PADM = PADM;      // live-tunable under ?debug
const flipMode = () => FLIP_Q || (["momentum", "auto", "hold"].includes(settings.get("flip")) ? settings.get("flip") : "momentum");
const FLIP_BRAKE = 0.12, FLICK_WIN = 0.15;      // s: the feet's braking (the board turns on w*T/2 more); a let-go sooner than this after the pop is the flick's own end, not a catch
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---- the zone fog (Own the Spot): during a challenge everything outside the zone and its run-up lane fades into the sky colour by its WORLD
// distance from them (not the camera's): clear inside (plus a margin), then a soft falloff over ZF.k.y metres. It rides on three's own fog (the
// scene's fog colour is the sky's), so it only shows where the scene has fog (the real look the game uses) and never touches the shadow pass.
// Every material gets the uniforms through the default onBeforeCompile; a material with its own (the board's grain) or one marked
// userData.noZoneFog (the board) stays clear. ZF.k.x is the amount (0 = off), eased in game.js.
const ZF_MAX = 0.97;
const ZF = { rect: { value: new THREE.Vector4(0, 0, 0, 0) }, lane: { value: new THREE.Vector4(0, 0, 0, 0) }, k: { value: new THREE.Vector2(0, 10) } };
{
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace("varying float vFogDepth;", "varying float vFogDepth;\n\tvarying vec3 vZfW;");
  C.fog_vertex = C.fog_vertex.replace("vFogDepth = - mvPosition.z;", `vFogDepth = - mvPosition.z;
	vec4 zfW = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		zfW = batchingMatrix * zfW;
	#endif
	#ifdef USE_INSTANCING
		zfW = instanceMatrix * zfW;
	#endif
	vZfW = ( modelMatrix * zfW ).xyz;`);
  C.fog_pars_fragment = C.fog_pars_fragment.replace("varying float vFogDepth;", `varying float vFogDepth;
	varying vec3 vZfW;
	uniform vec4 zfRect;
	uniform vec4 zfLane;
	uniform vec2 zfK;
	uniform float zfOn;
	float zfDist( vec4 r, vec2 p ) { vec2 d = max( r.xy - p, p - r.zw ); return length( max( d, 0.0 ) ); }`);
  C.fog_fragment = C.fog_fragment.replace("gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );", `fogFactor = max( fogFactor, zfOn * zfK.x * smoothstep( 0.0, zfK.y, min( zfDist( zfRect, vZfW.xz ), zfDist( zfLane, vZfW.xz ) ) ) );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`);
  THREE.Material.prototype.onBeforeCompile = function (sh) { const m = this; sh.uniforms.zfRect = ZF.rect; sh.uniforms.zfLane = ZF.lane; sh.uniforms.zfK = ZF.k; sh.uniforms.zfOn = { get value() { return m.userData && m.userData.noZoneFog ? 0 : 1; } }; };
}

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
  // ?tech=<id>: one technique alone, for the lab's Techniques page (an iframe): no loader, no menus, the board ready, the mouse is enough
  const TECHS = ["gesture-tricks", "soft-rail-entry", "forgiving-landing", "line-gates"], TECH = TECHS.includes(new URLSearchParams(location.search).get("tech")) ? new URLSearchParams(location.search).get("tech") : null;
  // ?thumb=1: a still for the lab's cover (no screens; the board caught mid kickflip on the street, seen from three quarters; window.__ready when set)
  // ?demo=1: the same still, alive: a loop of 5 s (from that very frame) for the hover on the lab's tile; no screens, nothing saved
  const DEMO = new URLSearchParams(location.search).get("demo") != null, THUMB = DEMO || new URLSearchParams(location.search).get("thumb") != null; let thumbN = 0, demoT0 = 0;
  const railTop = groundY + 0.32;              // a reference rail: the grind heights are measured against it, then used as offsets above any rail
  let geo = null;

  // ---- the spot: a concrete strip with joints, a rail, a soft contact shadow under the board
  const world = new THREE.Group(); world.visible = false; scene.add(world);
  const PARK = createPark({ groundY }); world.add(PARK.group);
  // the ground: 0.4 m slabs. Two looks (settings Look, PARK.md "Look switch"): technical, the light grey slabs as they were; textured, a calmer
  // mid-grey under the light pieces (READ: the pieces stand out from it)
  const slabTex = (tx) => {
    const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d");
    g.fillStyle = tx ? "#aea89e" : "#d6d3cd"; g.fillRect(0, 0, 512, 512);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 9000; i++) { const v = 150 + r() * 80; g.fillStyle = `rgba(${v},${v - 3},${v - 8},${0.08 + r() * 0.12})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
    // SPEED: a fine aggregate that streams past under the board (dark and light grains, a few small pebbles), and crisper joints
    for (let i = 0; i < 22000; i++) { const d = r() < 0.55, a = tx ? 0.05 + r() * 0.11 : 0.1 + r() * 0.2; g.fillStyle = d ? `rgba(70,66,60,${a})` : `rgba(250,248,244,${a + 0.08})`; g.fillRect(r() * 512, r() * 512, 1 + (r() < 0.2), 1 + (r() < 0.2)); }
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(80,76,70,${tx ? 0.1 + r() * 0.12 : 0.18 + r() * 0.2})`; g.beginPath(); g.arc(r() * 512, r() * 512, 1.2 + r() * 2.2, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = `rgba(80,76,70,${tx ? 0.3 : 0.5})`; g.fillRect(0, 0, 512, 3); g.fillRect(0, 0, 3, 512);      // the joints, one per tile
    g.fillStyle = `rgba(255,255,255,${tx ? 0.22 : 0.35})`; g.fillRect(0, 3, 512, 1); g.fillRect(3, 0, 1, 512);      // a lit lip on one side of each joint
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(240 / 0.4, 160 / 0.4); tex.anisotropy = 8;      /* 0.4 m slabs */
    return tex; };
  const slabT = { technical: null, textured: null }, slabFor = (l) => slabT[l] || (slabT[l] = slabTex(l === "textured"));
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(240, 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: slabFor(lookNow()), roughness: 0.95 }));
  slab.position.set(0, groundY + 0.0008, 0); slab.receiveShadow = true; world.add(slab);
  function setLook(l) { if (!LOOKS.includes(l)) return; settings.set("look", l); slab.material.map = slabFor(l); slab.material.needsUpdate = true; PARK.setLook(l); }
  PARK.setLook(lookNow());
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
  const manEl = document.createElement("div"); manEl.className = "gman"; manEl.setAttribute("aria-hidden", "true"); manEl.innerHTML = `<span class="gman-k">Balance</span><div class="gman-line"><i class="gman-band"></i><b class="gman-tick"></b></div>`;
  const manBand = manEl.querySelector(".gman-band"), manTick = manEl.querySelector(".gman-tick");
  const fadeEl = document.createElement("div"); fadeEl.className = "gfade"; const vfade = { on: false };      // the soft fade when the rider leaves the vert ramp's open end
  sheet.append(draw, msg, topr, mbar, zones, fadeEl, manEl);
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
  UIS.dev = S.dev; UIS.hooks.setDev = setDev; Object.defineProperty(UIS, "flip", { get: flipMode, configurable: true });
  const camNow = () => S.cam || "chase";
  const CAMS = ["chase", "top", "behind", "follow", "side", "wide"];
  try { if (!localStorage.getItem("skate.game.camChase")) { localStorage.setItem("skate.game.camChase", "1"); localStorage.setItem("skate.game.camTop", "1"); settings.set("cam", "chase"); } } catch (_) {}      // 03.12 (round 4): Chase is the new default view (it was Top)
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
  const ui = createGameUI({ sheet, getDev: () => ({ dev: S.dev, ctl: S.ctl }), getBoard: () => ({ root, LIST }), onPickLevel: (id) => { if (UIS.hooks.leaveMenu) UIS.hooks.leaveMenu(); S.cam = settings.get("cam"); camUI(); startLevel(id); }, onFreeRide: () => { if (UIS.hooks.leaveMenu) UIS.hooks.leaveMenu(); S.cam = settings.get("cam"); camUI(); endRun(true); reset(); },
    onPickSpot: (id) => { if (UIS.hooks.leaveMenu) UIS.hooks.leaveMenu(); S.cam = settings.get("cam"); camUI(); startSpot(id, false); }, onOffer: () => acceptOffer(), onHow: () => toggleHow(),
    onMapPreview: (spec) => mapPreview(spec), onMapClose: () => mapClose(), mapRect: (l) => MAPRECT[l] || [-12, 12, -12, 12],
    onRideHere: (go) => { mapClose(); if (UIS.hooks.leaveMenu) UIS.hooks.leaveMenu(); if (UIS.hooks.resume) UIS.hooks.resume(); S.cam = settings.get("cam"); camUI(); endRun(true); S.mode = go.layout; reset(); if (go.start) placeAt(go.start[0], go.start[1], go.start[2]); } });
  // ---- the combo: each trick and grind adds its points; landing banks them times how many there were, a bail loses them
  const combo = { pts: 0, list: [], cur: null, tickT: 0, sin: false, out: false };      // sin: the combo started inside the spot; out: it has left it
  const comboReset = () => { combo.pts = 0; combo.list = []; combo.cur = null; };
  function addChain(name, kind, on) {
    chain.push(name); const pp = pointsFor(name), it = { kind, name, on, from: on, p: pp }; combo.list.push(it); combo.pts += pp; combo.cur = it;      // on: the piece a grind ended on (a chain moves it along), from: where it began
    ui.trick(name, pp, combo.pts, combo.list.length, kind === "grind");
  }
  function bankCombo(sketchy, cm) {
    if (!combo.list.length) return; const n = combo.list.length, bonus = cm > 15 ? cm * 2 : 0, got = Math.round((combo.pts + bonus) * n * (sketchy ? 0.75 : 1));
    if (run.on && run.zone && !(combo.force || (combo.sin && !combo.out && inPoly(run.zone.poly, B.x, B.z)))) {      // Own the Spot: it started or landed outside the zone, or it left it: it does not count
      ui.clear(); setMsg("Outside the spot · that one does not count", "hint"); combo.list.forEach((x) => ui.markLanded(x.name)); comboReset(); return; }
    ui.bank(got, !sketchy, cm > 15 ? cm : 0); combo.list.forEach((x) => ui.markLanded(x.name));
    if (run.on) { run.score += got; run.count += n; if (got > run.best.pts) run.best = { pts: got, list: combo.list.map((x) => x.name) };
      combo.list.forEach((x) => emit({ type: x.kind, name: x.name.replace(/ out$/, ""), on: x.on, from: x.from })); emit({ type: "combo", list: combo.list.slice(), pts: got, x: B.x, z: B.z }); emit({ type: "score" }); }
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
    if (!run.zone && !TECH && run.done.every(Boolean) && !run.allT) { run.allT = 1.3; setMsg("All three goals · round done", "ok"); }
  }
  function startLevel(id) {
    const L = levelById(id); if (!L || L.spot.soon) return; endRun(true);
    S.mode = L.spot.layout; reset(); segUI(); if (L.level.start) placeAt(L.level.start[0], L.level.start[1], L.level.start[2]);
    Object.assign(run, { on: false, id, spot: L.spot, lv: L.level, t: L.level.time, score: 0, done: L.level.goals.map(() => false), best: { pts: 0, list: [] }, count: 0, wait: 0, allT: 0, line: L.spot.line ? { g: L.spot.line, i: 0 } : null, zone: null });
    ui.runShow(L.spot, L.level); ui.runTick(run.t, 0); gatesBuild(L.spot.line); if (run.line) ui.lineTick(0, run.line.g.length);
    ui.intro(L.spot, L.level).then((ok) => { if (ok && run.id === id) { run.on = true; setMsg("Go", "hint"); } else if (run.id === id && !run.on) endRun(true); });
  }
  function endRun(quiet) {
    if (!run.id) return; const was = run.on; run.on = false; ui.runHide(); gatesBuild(null);
    if (quiet || !was) { run.id = null; run.zone = null; return; }      // (a spot left without its end: its zone, and so its fog, go too)
    if (run.zone) { const z = run.zone, medal = medalFor(z, run.score), goal = !!run.done[3], rec = saveSpot(z.id, run.score, medal, goal);
      const d2 = { id: run.id, spot: "Spot " + z.n, name: z.name, score: run.score, best: run.best, count: run.count, stars: medal, medal, goalOk: goal, rec, isSpot: true, goals: run.lv.goals.map((g, i) => ({ t: g.t, ok: run.done[i] })), next: null, zoneId: z.id };
      run.id = null; run.zone = null; off.skip = z.id; ui.summary(d2, { again: () => startSpot(z.id, false), next: () => {} }); return; }
    const d = { id: run.id, spot: run.spot.name, name: run.lv.name, score: run.score, best: run.best, count: run.count, stars: run.done.filter(Boolean).length,
      goals: run.lv.goals.map((g, i) => ({ t: g.t, ok: run.done[i] })), next: nextLevel(run.id) };
    const id = run.id; run.id = null; ui.summary(d, { again: () => startLevel(id), next: () => d.next && startLevel(d.next) });
  }
  function startOver() { ui.close(); if (run.on) { reset(); if (run.zone) { placeAt(run.zone.start[0], run.zone.start[1], run.zone.start[2]); run.inside = inPoly(run.zone.poly, B.x, B.z); } else if (run.lv && run.lv.start) placeAt(run.lv.start[0], run.lv.start[1], run.lv.start[2]); if (run.line) { run.line.i = 0; ui.lineTick(0, run.line.g.length); gatesPaint(); } return; } if (run.id) restartRun(); else reset(); }
  function restartRound() { if (run.id) restartRun(); }      // UI: (the panel's fold is gone)


  // ---- Own the Spot (spots.js): a challenge starts only from the menu (Levels, Teleport is just a ride there), at the spot's run-up. During it
  // only that one zone is drawn, quietly (a thin ink line on the ground, darker corner marks, its number), and the world outside it fades into
  // the sky (the zone fog, below). Only tricks that start and land inside the zone count (leaving it banks a grind's combo and drops the rest);
  // the time runs; the end gives a medal and keeps the best. In Free skate no zone is drawn and riding into one offers nothing.
  const fmtN = (n) => Math.round(n).toLocaleString("en-US");
  const zoneG = new THREE.Group(); zoneG.visible = false; world.add(zoneG);
  const zoneLook = [];
  (function zonesBuild() {
    const mat = (o) => new THREE.MeshBasicMaterial({ color: "#1d1d1b", transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const thinM = mat(0.16), markM = mat(0.4);
    const ZL = [...CITY_SPOTS.map((z) => [z, "city"]), ...SPOTS.filter((s) => s.layout === "hill" || s.layout === "park").flatMap((s) => s.levels.filter((l) => l.zone).map((l) => [l.zone, s.layout]))];
    for (const [z, layoutZ] of ZL) {
      const g = new THREE.Group(); g.visible = false; zoneG.add(g);
      const thin = [], mark = [], P = z.poly, step = 0.5, CORNER = 1.4;
      const hAt = (x, zz) => PARK.heightAt(x, zz, layoutZ);
      for (let i = 0; i < P.length; i++) {
        const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length], L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
        for (let u = 0; u < L - 1e-6; u += step) {
          const a = u, b = Math.min(L, u + step), ax = x0 + dx * a, az = z0 + dz * a, bx = x0 + dx * b, bz = z0 + dz * b, ga = hAt(ax, az), gb = hAt(bx, bz);
          if (Math.abs(ga.h - gb.h) > 0.02 || ga.gx || gb.gx) continue;      // only where it lies flat (the ground, a deck): it stops at a step or a slope
          const corner = Math.min(a, L - b) < CORNER, W = corner ? 0.03 : 0.012, y = groundY + ga.h + 0.006, nx = -dz * W, nz = dx * W;
          (corner ? mark : thin).push(ax + nx, y, az + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz);
        }
      }
      for (const [arr, m] of [[thin, thinM], [mark, markM]]) { const geo2 = new THREE.BufferGeometry(); geo2.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)); const ms = new THREE.Mesh(geo2, m); ms.renderOrder = 3; g.add(ms); }
      const cv = document.createElement("canvas"); cv.width = cv.height = 128; const c = cv.getContext("2d");
      c.fillStyle = "#1d1d1b"; c.font = '300 92px Geist, "Helvetica Neue", Arial, sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(z.n), 64, 70);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      lab.position.set(z.label[0], groundY + hAt(z.label[0], z.label[1]).h + 0.008, z.label[1]); lab.renderOrder = 4; g.add(lab);
      zoneLook.push({ z, g });
    }
  })();
  // the zone fog: the shared uniforms (ZF, patched into three's fog chunks at the top of this file) follow the spot being played, eased over 0.6 s
  const zf = { amt: 0, id: null, padHow: false };
  function zoneFogStep(dt) {
    const z = (S.mode === "city" ? run.zone : null) || (run.id && run.lv && run.lv.zone && run.spot && run.spot.layout === S.mode ? run.lv.zone : null), VT = PARK.vert, vertFog = S.mode === "vert" && S.active && UIS.mode !== "boot";
    zoneG.visible = !!z; for (const k of zoneLook) k.g.visible = k.z === z;
    if (z && zf.id !== z.id && zf.amt < 0.02) {      // a new zone: its box (plus a small margin) and its run-up lane stay clear
      const M = 1.5, b = z.box, l = z.lane; ZF.rect.value.set(b[0] - M, b[1] - M, b[2] + M, b[3] + M); ZF.lane.value.set(l[0], l[1], l[2], l[3]); ZF.k.value.y = 10; zf.id = z.id; }
    if (!z && vertFog && zf.id !== "vert" && zf.amt < 0.02) {      // the vert ramp: everything is clear but past its open south end, where it fades over 6 m
      const r = [-80, VT.z0 - 80, 80, VT.z1]; ZF.rect.value.set(...r); ZF.lane.value.set(...r); ZF.k.value.y = 6; zf.id = "vert"; }
    const goal = (z && zf.id === z.id) || (!z && vertFog && zf.id === "vert") ? 1 : 0; zf.amt = goal > zf.amt ? Math.min(goal, zf.amt + dt / 0.6) : Math.max(goal, zf.amt - dt / 0.6);
    ZF.k.value.x = ZF_MAX * zf.amt * zf.amt * (3 - 2 * zf.amt);      // a smooth ease over the 0.6 s
    if (zf.amt > 0) {      // the board itself never fades: its drawn materials and the real look's (swapped in for the real pass)
      const mark = (m) => { if (m && m.userData && !m.userData.noZoneFog) m.userData.noZoneFog = true; };
      fx.traverse((o) => { if (o.material) [].concat(o.material).forEach(mark); }); for (const i of LIST) { mark(i.realMat); mark(i.realWheel); mark(i._tm); }
    }
    // the pad's left bumper: Show how (also while it is open, to close it)
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; let lb = false; for (const p of pads) if (p && p.connected && p.buttons && p.buttons[4] && p.buttons[4].pressed) lb = true;
    if (lb && !zf.padHow) toggleHow(); zf.padHow = lb;
  }
  const howInfo = () => run.zone || (run.lv && run.lv.how ? { n: run.lv.id, label: `${run.spot.name} · ${run.lv.name}`, goal: { t: run.lv.goals[0].t }, tip: run.lv.tip, how: run.lv.how, steps: run.lv.steps } : null);
  function toggleHow() { if (ui.open === "how") ui.close(); else if (!ui.open && run.on && howInfo() && UIS.mode === "play") ui.how(howInfo()); }
  const off = { shown: null, skip: null }; let playT = 0;      // (the ride-in offer is gone: kept empty for the shell's hooks)
  function placeAt(x, z, dir, v = 0) { camGround = ter(x, z).h; chase.az = Math.atan2(-Math.cos(dir), Math.sin(dir)); camLead.x = camLead.z = 0; camLead.vz = z; air = null; grind = null; phys = null; settle = null; B.x = x; B.z = z; S.dir = S.h = dir; S.v = v; B.y = geo.rest + ter(x, z).h; S.state = v > 0.05 ? "roll" : "idle"; mo.ok = false; if (PH) PH.place(x, z, dir, v); }
  function zoneWatch(dt) { playT += dt; if (off.shown) { off.shown = null; ui.offerHide(); } }
  function acceptOffer() {}
  function startSpot(id, inPlace) {
    const z = spotById(id); if (!z || !geo) return; endRun(true);
    if (!inPlace || S.mode !== "city") { S.mode = "city"; reset(); placeAt(z.start[0], z.start[1], z.start[2]); }
    ui.offerHide(); off.shown = null; off.skip = id;
    const goals = [...z.medals.map((m, i) => ({ t: `${MEDAL[i + 1]} · ${fmtN(m)}`, score: m })), { t: z.goal.t, test: z.goal.test }];
    const lv = { id: "spot-" + z.n, name: z.name, time: z.time, goals, spotNo: z.n, how: z.how };
    Object.assign(run, { on: false, id: "spot:" + id, spot: { name: "Spot " + z.n }, lv, t: z.time, score: 0, done: goals.map(() => false), best: { pts: 0, list: [] }, count: 0, wait: 0, allT: 0, line: null, zone: z, inside: inPoly(z.poly, z.start[0], z.start[1]) });
    comboReset(); combo.sin = false; combo.out = false; combo.force = false;
    ui.runShow(run.spot, lv); ui.runTick(run.t, 0); gatesBuild(null);
    ui.intro({ name: "City" }, lv).then((ok) => { const mine = run.id === "spot:" + id; if (ok && mine) { run.on = true; setMsg("Go", "hint"); } else if (mine && !run.on) endRun(true); });
  }
  function teleport(id) { const z = spotById(id); if (!z || !geo) return; endRun(true); ui.close(); S.mode = "city"; reset(); placeAt(z.start[0], z.start[1], z.start[2]); off.skip = null; off.shown = null; ui.offerHide(); setMsg(z.name, "hint"); }
  function zoneLeave() {      // the board crossed the line out of the zone during a run
    if (!combo.list.length) { setMsg("Left the spot · tricks outside do not count", "hint"); return; }
    if (S.state === "grind" && combo.sin && !combo.out) { combo.force = true; bankCombo(false, 0); combo.force = false; setMsg("Left the spot · combo banked", "hint"); }
    else setMsg("Left the spot · this combo will not count", "hint");
    combo.out = true;
  }
  // ---- ?tech: the setup of each technique and the small helper that works the keys a mouse does not have (push, steer) until a real key is pressed.
  const ap = { on: false, spin: 0, thr: 0 }, realKeys = new Set(); let techOn = false, techFrames = 0, techDown = 0, techDone = 0, techSeen = 0, techCD = 0, techCatch = 0;
  const techHint = TECH ? document.createElement("p") : null; if (techHint) { techHint.className = "techhint"; sheet.append(techHint); }
  const TECH_HINT = { "gesture-tricks": "Drag down, flick up", "soft-rail-entry": "Flick up as the rail gets close", "forgiving-landing": "Flick, circle a little: a crooked landing still counts", "line-gates": "Ride through the glowing gate · A D steer" };
  const RAIL_START = [0.4, 2.2, (40 * Math.PI) / 180, 3.2];      // 40 degrees to the rail, rolling toward its middle
  function techPlace() {
    if (TECH === "soft-rail-entry") { S.mode = "rail"; reset(); placeAt(...RAIL_START); }
    else if (TECH === "line-gates") {
      const sp = SPOTS.find((q) => q.id === "estate"); S.mode = "estate"; reset(); placeAt(-12.5, 3.6, 0, 2.4);
      Object.assign(run, { on: true, id: "tech:line", spot: sp, lv: { id: "tech-1", name: "The line", time: 99999, goals: [{ t: "Ride the whole line", test: (e) => e.type === "line" }] }, t: 99999, score: 0, done: [false], best: { pts: 0, list: [] }, count: 0, wait: 0, allT: 0, line: { g: sp.line, i: 0 }, zone: null });
      ui.runShow(sp, run.lv); gatesBuild(sp.line); ui.lineTick(0, sp.line.length); techDone = 0;
    } else { S.mode = "flat"; reset(); placeAt(0, 0, 0, 3); }
    S.ctl = "one"; techDown = 0;
  }
  function techSetup() {
    S.cam = TECH === "line-gates" ? "follow" : TECH === "soft-rail-entry" ? "wide" : "side"; camUI(); techPlace(); techHint.textContent = TECH_HINT[TECH]; msg.className = "gmsg"; techOn = true;
  }
  function techStep(dt) {
    if (++techFrames === 24) { window.__techReady = true; window.__techMs = Math.round(performance.now()); }
    const grounded = S.state === "roll" || S.state === "idle", user = realKeys.size > 0 || !!spinP;
    if (S.state === "down") { techDown += dt; if (techDown > 1.4) { techPlace(); return; } } else techDown = 0;
    ap.on = !user; ap.spin = 0; ap.thr = 0;
    if (TECH === "line-gates") {
      const L = run.line;
      if (L && L.i < L.g.length) { const [gx, gz] = L.g[L.i]; if (grounded) ap.spin = -clamp(wrapPi(Math.atan2(-(gz - B.z), gx - B.x) - S.dir) * 2.2, -1, 1); }
      else if (L && !window.__techNoReset) { techDone += dt; if (techDone > 2.2) techPlace(); }
      ap.thr = S.v < 4.0 ? 1 : 0;
      techCD -= dt;      // a step in the way (the manual pad): an ollie, as a rider would
      if (ap.on && grounded && techCD <= 0 && S.v > 1.5) {
        const d = 0.8 + 0.2 * S.v, cx = Math.cos(S.dir), cz = -Math.sin(S.dir), h0 = ter(B.x, B.z).h, h1 = ter(B.x + cx * d, B.z + cz * d).h, h2 = ter(B.x + cx * (d - 0.35), B.z + cz * (d - 0.35)).h;
        if (h1 - h2 > 0.07 && h1 - h0 > 0.07) { pop({ strength: 0.5, lean: 0 }, false, false); techCD = 1.2; techCatch = 0.14; }
      }
      if (air && !air.caught && techCatch > 0 && (techCatch -= dt) <= 0) catchIt();
    } else if (TECH === "soft-rail-entry") {
      ap.thr = S.v < 2.3 && grounded ? 1 : 0;
      if (S.state === "grind") techSeen = 1;
      if (grounded && !window.__techNoReset && (B.x > 9 || B.x < -3.5 || B.z > 7 || B.z < -7)) techPlace();
      if (S.state === "roll" && techSeen && B.x > 7.2 && !window.__techNoReset) { techSeen = 0; techPlace(); }
    } else {
      ap.thr = S.v < 2.8 && grounded ? 1 : 0;
      if (S.state === "roll" && (Math.abs(B.x) > 24 || Math.abs(B.z) > 24)) {      // the floor is the same everywhere: roll round to the far side, the camera with it
        const wx = Math.abs(B.x) > 24 ? -Math.sign(B.x) * 40 : 0, wz = Math.abs(B.z) > 24 ? -Math.sign(B.z) * 40 : 0, dir = S.dir, v = S.v;
        placeAt(B.x + wx, B.z + wz, dir, v); camS.tx += wx; camS.tz += wz; camG.tx += wx; camG.tz += wz; }
    }
    if (S.pops >= (TECH === "gesture-tricks" ? 1 : 3) && techHint.dataset.s !== "2") { techHint.dataset.s = "2"; if (TECH === "gesture-tricks") techHint.textContent = "Lean the flick for a flip · circle after it to spin"; }
    if (S.pops >= (TECH === "gesture-tricks" ? 4 : 3) || techSeen) techHint.classList.add("gone");
  }
  const restartRun = () => { if (run.zone) startSpot(run.zone.id, false); else startLevel(run.id); };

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
  let runT = 0, pushCD = 0, camGround = 0; const camLead = { x: 0, z: 0, vz: 0 }, chase = { az: 0, el: 0.15 };      // chase: the Chase camera's own eased heading and pitch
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
    air = null; settle = null; grind = null; phys = null; chain = []; runDone = false; comboReset(); ui.clear(); B.q.identity(); B.x = st[0]; B.z = st[1]; camGround = ter(B.x, B.z).h; camLead.x = camLead.z = 0; camLead.vz = B.z; B.y = geo ? geo.rest + ter(B.x, B.z).h : 0;
    S.v = S.mode === "rail" ? SPEED : 0; S.dir = S.h = S.lean = S.wob = S.turnW = 0; mo.ok = false; susp.y = susp.v = 0; chase.az = Math.atan2(-1, 0); chase.el = 0.15;
    playT = 0; combo.sin = combo.out = combo.force = false; man = null; host.manual = null; manEl.classList.remove("on");
    if (PH) PH.reset();   // PHYS: the body goes to the start
    if (S.mode === "rail") { S.state = "roll"; setMsg("Ollie onto the rail", "hint"); } else { S.state = "idle"; setMsg(startHint(), "hint"); }      // UI: the hint holds the key for the device in hand
  }

  // ---- the pop: from the flick; from then on the finger drives the board until it lets go
  function pop(t, fromGrind, two) {
    // the height: how deep the crouch and how fast the flick (strength 0..1) → 20 to 75 cm, a little more off a rail
    const H = (fromGrind ? 0.14 : 0) + 0.22 + 0.55 * clamp(t.strength), v0 = Math.sqrt(2 * G * H);
    const lean = t.lean, flipDir = lean < -0.38 ? 1 : lean > 0.38 ? -1 : 0, fm = flipMode(), wr = flipDir * (1.75 + 0.5 * clamp(Math.abs(lean) - 0.38)) * TAU * (fm === "hold" ? 1 : 0.9 + 0.5 * clamp(t.strength) ** 2);      /* momentum, auto: an ordinary flick 0.9 to 1.15 times, only a full, fast one up to 1.4 times as fast (a double off flat ground is possible, just) */
    const r0 = grind && grind.dark ? Math.PI : 0;
    let h0, vel, base;
    if (grind) { const R = grind.rail; h0 = R.psi + Math.round(grind.yaw / Math.PI) * Math.PI; vel = R.d3.clone().multiplyScalar(S.v * grind.sgn); base = R.qInc.clone(); }
    else { const g = ter(B.x, B.z), n = nrm(g), m = g.gx * Math.cos(S.dir) - g.gz * Math.sin(S.dir), c = 1 / Math.sqrt(1 + m * m);
      h0 = S.h; vel = new THREE.Vector3(S.v * c * Math.cos(S.dir), S.v * c * m, -S.v * c * Math.sin(S.dir)); base = tilt(n); }
    const vUp = v0 + vel.y; if (!grind) { B.x += S.off.x; B.y += S.off.y; B.z += S.off.z; } S.off.set(0, 0, 0);
    air = { t: 0, y0: B.y, v0: vUp, T: (2 * Math.max(0.5, vUp)) / G, vx: vel.x, vz: vel.z, h0, base, peak: 0, ground0: B.y - geo.rest, roll: r0, roll0: r0, yaw: 0, pitch: 0, wr, held: true, holding: true, flip: fm, armed: false, brakeT: null, brakeW: 0, caughtAt: null, settledAt: null, autoN: 0, caught: false, snap: null, ok: false, fromGrind, yaw0: grind ? grind.rail.psi + grind.yaw - h0 : 0, two: !!two, board: true, pv0: v0 };
    const fromMan = !!man, nollie = !!man && man.dir < 0; if (man) manEnd("pop");      // out of a nose manual the pop is a nollie      // out of a manual: the combo goes on, the manual gets its link bonus
    if (!fromGrind && !fromMan) { chain = []; comboReset(); combo.sin = !!(run.zone && inPoly(run.zone.poly, B.x, B.z)); combo.out = false; } air.fromId = grind ? "rail" : ter(B.x, B.z).id || "ground";
    if (fromGrind) { const side = spinIn(); air.vx += side * 0.9 * Math.sin(S.dir); air.vz += side * 0.9 * Math.cos(S.dir); air.spinDelay = 0.12; }
    if (PH) { const sd = fromGrind ? spinIn() : 0; PH.onPop(v0, fromGrind, fromGrind ? { x: sd * Math.sin(S.dir), z: sd * Math.cos(S.dir) } : null); }      // PHYS: the pop is an impulse on the body
    air.nollie = nollie; grind = null; S.state = "air"; msg.className = "gmsg"; S.pops = (S.pops || 0) + 1; if (S.pops === 6) zones.classList.add("known");
  }
  // the catch: the board stops where it is; if it is round enough (straight on its wheels, or across a rail), it settles true
  function catchIt() {
    if (!air || air.caught) return;
    const spinningNow = air.flip === "hold" ? air.held && (!air.two || air.board) : true;
    // where the turn would come to rest if the feet just braked it (evenly, over FLIP_BRAKE s: w*T/2 more), or what is left of a braking already going.
    // The judgement is made on that; then the feet take the board from where it is, at the speed it turns, to the judged pose (a smooth curve that ends at rest)
    let rollC = air.roll;
    if (air.brakeT != null) { const T = air.brakeTT || FLIP_BRAKE, tb = air.brakeT, wNow = air.brakeW * (1 - tb / T); rollC += (wNow * (T - tb)) / 2; air.brakeP0 = air.roll; air.brakeW = wNow; air.brakeTT = Math.max(0.05, T - tb); air.brakeT = 0; }
    else if (air.wr && spinningNow) { air.brakeP0 = air.roll; air.brakeW = air.wr; air.brakeTT = FLIP_BRAKE; air.brakeT = 0; rollC += (air.wr * FLIP_BRAKE) / 2; }
    air.held = false; air.holding = false; air.caught = true; air.caughtAt = air.t;
    const yw = air.yaw + (air.w || 0) * 0.09; air.w = 0;        // the spin's run-out: judged where it would coast to; the snap below finishes the turn smoothly
    const loose = air.flip !== "hold", tol = S.hard ? (loose ? 35 : 30) : (loose ? 65 : 55), tolYaw = S.hard ? 45 : 70, d = (v) => Math.abs((v * 180) / Math.PI);
    let rT = Math.round(rollC / TAU) * TAU; const pT = Math.round(air.pitch / TAU) * TAU;
    const tl = Math.max(0, air.T - air.t), xLand = B.x + air.vx * tl, zLand = B.z + air.vz * tl;   // where it will come down: across is only round if that is a rail
    const tRail = air.dropped ? null : rails().find((r) => { const l = railAt(r, xLand, zLand); return l.u > -0.1 && l.u < r.L - 0.2 && Math.abs(l.lat) < 0.45 && Math.abs(Math.cos(S.dir - r.psi)) > (r.ledge ? 0.8 : 0.4); });
    const overRail = !!tRail, psiR = tRail ? tRail.psi : 0;
    // upside down at the rail spot: the grip can take the rail (a darkslide). Judged now, not by a guess of where it lands: on the ground it is simply a bail.
    const rH = Math.round(rollC / Math.PI) * Math.PI;
    if (rails().length && !air.dropped && Math.abs(Math.round(rH / Math.PI)) % 2 === 1 && d(rollC - rH) < tol) rT = rH;
    const step = overRail ? Math.PI / 2 : Math.PI; let yT = overRail ? Math.round((air.h0 + yw - psiR) / step) * step + psiR - air.h0 : Math.round(yw / step) * step;
    let ok = d(rollC - rT) < tol && d(air.pitch - pT) < tol && d(yw - yT) < tolYaw;
    const cl = S.hard ? 12 : 22, clY = S.hard ? 4 : 6;      // inside these it is clean; between these and the limits it is sketchy
    air.rough = Math.max(0, (d(rollC - rT) - cl) / (tol - cl), (d(air.pitch - pT) - cl) / (tol - cl)); air.restRoll = rollC;
    if (air.two && overRail) { yT = yw; air.railYaw = true; ok = d(rollC - rT) < tol && d(air.pitch - pT) < tol; }
    air.snap = ok ? { roll: rT, yaw: overRail || d(yw - yT) < clY ? yT : yw, pitch: pT } : null; air.ok = ok;
    if (air.brakeT != null) air.brakeP1 = ok ? rT : rollC;      /* the feet's curve ends on the whole turn when it is round enough, else where the braking leaves it */   /* a sketchy turn is not straightened: the wheels do it on landing */
    const halfs = overRail ? Math.sign(yw) * Math.floor(Math.abs(yw) / Math.PI + 0.4) : Math.round(yw / Math.PI);   /* a quarter into a slide is not a shove-it */
    const hf = Math.round((rT - (air.roll0 || 0)) / Math.PI);                       // half flips from where it started
    air.name = hf % 2 ? (Math.abs(hf) === 1 ? (hf > 0 ? "Half kickflip" : "Half heelflip") : `${Math.abs(hf)}/2 flip`) : trickName(Math.round((rT - (air.roll0 || 0)) / TAU), halfs, Math.round(air.pitch / TAU));
    if (air.nollie) air.name = air.name === "Ollie" ? "Nollie" : "Nollie " + air.name[0].toLowerCase() + air.name.slice(1);
    if (!air.fromGrind || air.name !== "Ollie") { addChain(air.name, "trick"); air.pushed = true; }      /* "out" is added only if it leaves the rail */
  }
  // the flip each frame: the free turn (momentum, auto) or the held one (hold); after the catch the feet's braking, then the settle to the judged pose
  function flipStep(a, dt) {
    if (!a) return;
    if (a.flip === "hold" && !a.caught && a.brakeT == null && a.wr && a.spinWas && !(a.held && (!a.two || a.board))) { a.brakeP0 = a.roll; a.brakeW = a.wr; a.brakeTT = FLIP_BRAKE; a.brakeP1 = null; a.brakeT = 0; }      // hold: let go of the board (spin still held) and the turn runs out too
    if (a.brakeT != null) {
      const T = a.brakeTT || FLIP_BRAKE, t1 = Math.min(T, a.brakeT + dt), u = t1 / T;
      if (a.brakeP1 != null) a.roll = (2 * u ** 3 - 3 * u * u + 1) * a.brakeP0 + (u ** 3 - 2 * u * u + u) * T * a.brakeW + (3 * u * u - 2 * u ** 3) * a.brakeP1;      // the feet: from here, at this rate, to the judged pose, at rest
      else a.roll = a.brakeP0 + a.brakeW * (t1 - (t1 * t1) / (2 * T));      // an even braking (hold, before the catch)
      a.brakeT = t1 >= T ? null : t1; if (a.brakeT == null) { a.brakeW = 0; if (a.flip === "hold" && !a.caught) a.wr = 0; if (a.caught && a.settledAt == null && a.snap) a.settledAt = a.t; } }
    else if (!a.caught && a.wr && (a.flip !== "hold" || (a.held && (!a.two || a.board)))) a.roll += a.wr * dt;
    a.spinWas = a.flip === "hold" && a.held && (!a.two || a.board);
    if (a.flip === "auto" && !a.caught && a.wr && a.brakeT == null) {      // auto: the catch comes by itself when the braked turn would end on a whole turn (held on: the next one after letting go)
      const n = Math.floor(((a.roll + (a.wr * FLIP_BRAKE) / 2 - (a.roll0 || 0)) / TAU) * Math.sign(a.wr) + 1e-9); if (!a.holding && n > a.autoN && n >= 1) catchIt(); a.autoN = Math.max(a.autoN, n); }
    if (a.caught && a.snap) { const k = 1 - Math.exp(-dt * 16); a.yaw += (a.snap.yaw - a.yaw) * k; a.pitch += (a.snap.pitch - a.pitch) * k;      // the spin and the wrap settle at once; the roll when the feet are done
      if (a.brakeT == null) { a.roll += (a.snap.roll - a.roll) * k; if (a.settledAt == null && Math.abs(a.snap.roll - a.roll) < 0.05) a.settledAt = a.t; } }
  }
  // ---- the manual: on the back wheels (Manual) or the front ones (Nose manual), balanced by the fine position of the input. The physics holds the board's
  // pitch (an assist toward the pose, phys.js `assist.manual`); here: the input, the balance, the points, and how it ends. The sweet spot drifts slowly;
  // outside its band for MAN.grace s: past it the tail (nose) touches down and the combo is lost, short of it the board drops back to four wheels.
  const MAN = { start: 0.3, minSpeed: 0.8, band: { easy: 0.2, hard: 0.12 }, grace: 0.3, pts: 60, link: 100, pitch: 0.14, swing: 0.06, hold: 0.45 };
  let man = null;
  function manIn() {      // the manual input: { dir: 1 back wheels / -1 nose, s: 0..1 how far }
    if (pad.on && padScheme() === "skate") { if (pad.manV) return pad.manV; }
    else if (pad.on && Math.abs(pad.lyRaw || 0) > 0.12) return { dir: Math.sign(pad.lyRaw), s: clamp(Math.abs(pad.lyRaw)) };
    if (touch && !touch.popped && touch.pts.length > 1 && !(S.ctl === "two" && spinP && touch.id === spinP.id)) {      // the board hand: a slow drag held down (Manual) or up (Nose manual)
      const p = touch.pts[touch.pts.length - 1], held = p.t - touch.pts[0].t, dy = (p.y - touch.pts[0].y) / unit();
      if (held > MAN.hold && Math.abs(dy) > 0.04 && (touch.vmax || 0) < 0.7) return { dir: Math.sign(dy), s: clamp(Math.abs(dy) / 0.16) };
      if (man && (touch.vmax || 0) >= 0.7) return { dir: man.dir, s: man.s }; }      /* a flick up out of it is under way: the manual holds until the pop */
    return null;
  }
  const manCenter = (m) => 0.55 + 0.16 * Math.sin(m.t * 0.8 + m.ph) + 0.06 * Math.sin(m.t * 2.1 + m.ph * 1.7);      // the sweet spot, drifting slowly
  function manStart(dir) {
    man = { dir, t: 0, over: 0, ph: Math.random() * 6.28, b: 0, s: 0 };
    addChain(dir > 0 ? "Manual" : "Nose manual", "manual"); host.manual = { pitch: dir * MAN.pitch }; manEl.classList.add("on");
  }
  function manEnd(how) {
    if (!man) return; const m = man; man = null; host.manual = null; manEl.classList.remove("on");
    if (how === "pop") { const c = combo.cur; if (c && c.kind === "manual") { c.p += MAN.link; combo.pts += MAN.link; ui.grindTick(c.p, combo.pts, combo.list.length); } return; }
    if (how === "tail") { loseCombo(m.dir > 0 ? "the tail touched down" : "the nose touched down"); setMsg(m.dir > 0 ? "Tail down · the manual is over" : "Nose down · the manual is over", "hint"); if (PH) PH.scrub && PH.scrub(0.8); return; }
    if (combo.list.length) bankCombo(how === "drop", 0);      // let go: banked clean; dropped back to four wheels: sketchy
  }
  function manStep(dt) {
    const inp = (S.state === "roll" || S.state === "idle") ? manIn() : null;
    if (!man) { if (inp && inp.s > MAN.start && S.state === "roll" && S.v > MAN.minSpeed && !air) manStart(inp.dir); return; }
    if (S.state !== "roll" && S.state !== "idle") { man = null; host.manual = null; manEl.classList.remove("on"); return; }      // a bail took it
    if (!inp || inp.dir !== man.dir) return manEnd("release");
    if (S.v < 0.5) return manEnd("release");
    const gS = ter(B.x, B.z), slope = Math.hypot(gS.gx || 0, gS.gz || 0); if (slope > 1.6) return manEnd("drop");      // up a steep wall it cannot be held
    man.t += dt; const W = (S.hard ? MAN.band.hard : MAN.band.easy) * (1 - 0.4 * smoothstep(0.1, 0.8, slope)), c = manCenter(man), b = (inp.s - c) / W; man.b = b; man.s = inp.s; man.c = c;
    man.over = Math.abs(b) > 1 ? man.over + dt : Math.max(0, man.over - dt * 2);
    if (man.over > MAN.grace) return manEnd(b > 0 ? "tail" : "drop");
    host.manual.pitch = man.dir * (MAN.pitch + MAN.swing * clamp(b, -1, 1));
    const cur = combo.cur; if (cur && cur.kind === "manual") { const add = MAN.pts * dt; cur.p += add; combo.pts += add; combo.tickT -= dt; if (combo.tickT <= 0) { combo.tickT = 0.1; ui.grindTick(cur.p, combo.pts, combo.list.length); } }
    manDraw(c, W, inp.s);
  }
  function manDraw(c, W, s) {      // the balance meter: a thin line, the band (the sweet spot), the input's tick
    const x = (v) => (clamp(v) * 100).toFixed(1) + "%"; manBand.style.left = x(c - W); manBand.style.width = (clamp(c + W) - clamp(c - W)) * 100 + "%"; manTick.style.left = x(s);
    manEl.classList.toggle("off", Math.abs(s - c) > W);
  }
  // landing with the manual held: into the manual, the combo going on (phys.js asks before it banks)
  function landManual() { const inp = manIn(); if (!inp || inp.s < 0.2 || !combo.list.length || !PH) return false; S.state = "roll"; manStart(inp.dir); return true; }
  const flipFree = (a) => !!a && !a.caught && a.flip !== "hold" && !!a.wr;      // momentum, auto: it comes down still flipping
  // the input that drove the flick lets go: in hold that is the catch; in momentum it is the catch only after a hold (the flick's own end is not); auto ignores it
  function releaseCatch() {
    if (!air || air.caught) return; air.holding = false;
    if (air.flip === "hold") return catchIt();
    if (air.flip === "momentum") { if (air.t < FLICK_WIN && air.wr) air.armed = true; else catchIt(); }
  }
  function tapCatch() { if (air && !air.caught && air.flip !== "hold" && air.t > 0.05 && !(air.two && air.board)) { catchIt(); return true; } return false; }      // a tap (a press anew) catches it
  function land(onRail) {
    const a = air;
    if (flipFree(a)) { air = null; return bail("still flipping when it landed"); }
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
    emit({ type: "land", on: gL.id || "ground", from: a.fromId || "ground", x: B.x, z: B.z });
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
  const keys = { l: 0, r: 0, u: 0, d: 0, shift: 0 }, pad = { on: false, ly: 0, aBtn: false, lx: 0, rx: 0, ry: 0, hist: [], popped: false, board: false, a: false };
  let spinP = null;
  const KEYMAP = { KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", KeyW: "u", ArrowUp: "u", KeyS: "d", ArrowDown: "d" };
  addEventListener("keydown", (e) => {
    if (!S.active) return;
    if (UIS.mode !== "play") return;      // UI: in the loader, the menu and the pause the shell owns the keys
    if (e.key === "Escape" && ui.open) { e.preventDefault(); e.stopImmediatePropagation(); if (ui.open !== "intro") ui.close(); else { ui.close(); endRun(true); } return; }      // (stopped here: the shell would take the same Esc as "pause")
    if (e.code === "KeyR") { startOver(); return; }
    if (e.code === "KeyH" && (ui.open === "how" || (!ui.open && run.on && howInfo()))) { e.preventDefault(); toggleHow(); return; }
    if (ui.open) return;
    if (e.key === "Enter" && off.shown) { e.preventDefault(); acceptOffer(); return; }
    if (e.code === "KeyC") { nextCam(); return; }
    if (e.code === "Space" && air && !air.caught) { e.preventDefault(); tapCatch(); return; }
    if (e.key === "Shift") { keys.shift = 1; setDev("kb"); return; }      /* Shift pushes, as W does (round 10: no boost) */
    if (!KEYMAP[e.code]) return; realKeys.add(e.code); ap.on = false; setDev("kb"); keys[KEYMAP[e.code]] = 1; e.preventDefault(); if (S.state === "down") pickUp(); }, true);
  addEventListener("keyup", (e) => { if (e.key === "Shift") keys.shift = 0; if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = 0; realKeys.delete(e.code); } });
  addEventListener("blur", () => { keys.l = keys.r = keys.u = keys.d = keys.shift = 0; });
  // UI: the left thumb's stick on a touch screen: big (a thumb, not a fingertip), it appears where the thumb lands and follows it past the rim
  const stickR = () => clamp(unit() * 0.18, 64, 100);
  const dz = (v, z = 0.22) => (Math.abs(v) < z ? 0 : (v - Math.sign(v) * z) / (1 - z));
  function spinIn() {
    if (ap.on) return ap.spin;
    if (keys.l || keys.r) return keys.r - keys.l;
    if (pad.on && pad.lx) return pad.lx;
    if (spinP) return dz(clamp((spinP.x - spinP.x0) / stickR(), -1, 1), 0.15);
    return 0;
  }
  function throttleIn() {
    if (ap.on) return ap.thr;
    if (keys.u || keys.d || keys.shift) return keys.shift ? 1 : keys.u - keys.d;
    if (pad.on && pad.aBtn && pad.aCatch) return 0;      /* A pressed in the air caught the flip: held on through the landing it is not a push */
    if (pad.on && (pad.aBtn || pad.brake)) return pad.aBtn ? 1 : -1;      // the pad pushes only with A (as skate. does), LT brakes; the left stick steers and balances a manual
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
    if (!pad.on) { pad.on = true; setMsg(padScheme() === "skate" ? "Pad: right stick half way and hold: a manual · a full flick pops · left stick steers" : "Pad: right stick pops and flips, left stick spins and steers", "hint"); }
    if (gp.axes.some((a) => Math.abs(a) > 0.4) || gp.buttons.some((x) => x && x.pressed)) setDev("pad");
    const trig = !!((gp.buttons[5] && gp.buttons[5].pressed) || (gp.buttons[7] && gp.buttons[7].value > 0.4));      /* RB / RT push, exactly as A (round 10: no boost) */ pad.lx = dz(gp.axes[0]); pad.ly = dz(gp.axes[1], 0.35); pad.rx = gp.axes[2]; pad.ry = gp.axes[3]; pad.aBtn = !!(gp.buttons[0] && gp.buttons[0].pressed) || trig; pad.lyRaw = gp.axes[1] || 0; pad.brake = !!(gp.buttons[6] && gp.buttons[6].value > 0.4);
    const bt = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed), was = pad.btn || [];
    const now3 = [bt(0) || bt(1) || bt(2), bt(3), bt(8)]; pad.btn = now3;      // UI: Start (9) is the pause, the shell takes it; View (8) starts over
    if (trig && !pad.trigWas && air) { pad.aCatch = true; if (!air.caught) tapCatch(); } pad.trigWas = trig;      /* a trigger is A: in the air it catches */
    if (now3[0] && !was[0] && air) pad.aCatch = true; if (!pad.aBtn) pad.aCatch = false;
    if (now3[0] && !was[0] && S.state === "down") pickUp(); else if (now3[0] && !was[0] && air && !air.caught) tapCatch(); else if (now3[0] && !was[0] && off.shown) acceptOffer();
    { const m2 = Math.hypot(pad.rx || 0, pad.ry || 0), tapNow = m2 > 0.55; if (tapNow && !pad.tapWas && !pad.popped && air && !air.caught) tapCatch(); pad.tapWas = tapNow; }      /* the right stick pushed anew in the air: the catch */                         // A, B or X: pick it up
    if (now3[1] && !was[1]) nextCam();                                             // Y: the next view
    if (now3[2] && !was[2]) startOver();                                            // UI: View: from the top (a round from its start)
    const now = performance.now() / 1000, mag = Math.hypot(pad.rx, pad.ry);
    if (padScheme() === "skate") {      // the right stick's half band: a manual (down) or a nose manual (up), told from a pop's crouch by a short dwell
      const a = Math.abs(pad.ry || 0), sg = Math.sign(pad.ry || 0), M = PADM;
      if (a < M.centre) { pad.crouch = false; pad.halfT = null; }
      if (a > M.deep && !man) { pad.crouch = true; pad.halfT = null; }
      if (!pad.crouch && a >= M.lo && a <= M.hi) { if (pad.halfT == null || pad.halfDir !== sg) { pad.halfT = now; pad.halfDir = sg; } } else if (!man) pad.halfT = null;
      if (man) {
        if (sg === man.dir && a >= M.keep) { pad.manSeen = now; pad.manV = { dir: man.dir, s: clamp(a) }; }
        else pad.manV = now - (pad.manSeen || 0) < M.grace ? { dir: man.dir, s: man.s } : null;      /* a flick out of it is under way: the manual holds until the pop */
      } else pad.manV = pad.halfT != null && now - pad.halfT >= (air ? 0 : M.dwell) && !pad.crouch ? (pad.manSeen = now, { dir: pad.halfDir, s: a }) : null;      /* in the air no dwell: a landing held half way goes straight into the manual (off a rail it often came down before the 0.12 s were up) */
    } else pad.manV = null;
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
      if (air && !air.caught && !air.wr && pad.ry > 0.3 && (padScheme() === "classic" || mag > 0.8)) air.pitch += 1.4 * TAU * dt;      /* skate.: only along the rim (half way down is the manual a landing is held into) */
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
    combo, susp, ui, catchIt, flipStep, flipFree, bail, grindFor, grindPose, addChain, bankCombo, emit, setMsg, segUI, msgClear: () => { msg.className = "gmsg"; },
    spinCurve, GRIND_DRAG, throttleIn, tiltIn, loadIn, manual: null, landManual };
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
    if (air && !air.caught && !touch && !(S.ctl === "two" && e.pointerType !== "mouse" && e.offsetX < draw.clientWidth * 0.45) && tapCatch()) return;      // a tap catches the turning board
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
    if (t.popped && air && !air.caught && !air.two) releaseCatch();          /* two hands: the frame catches it once the spin is let go too */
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
    zoneFogStep(dt);
    if (!geo) { if (view.explode > 0.01) return; geo = measure(); reset(); }      // UI: (the how-to opens when play starts, not here)
    if (mapV.on) { mapStep(); return; }      // the map picker: the game holds still, the camera frames the map
    if (PHYS_ON && !PH && !THUMB) {      // PHYS: wait for the engine, then build the world and the board
      if (!RAPIER) { if (physErr) setMsg("The physics engine did not load: " + physErr.message, "bad"); drawTrail(); return; }
      PH = createPhys(RAPIER, host); reset();
    }
    if (TECH && !techOn && geo && PH) techSetup();
    if (TECH && techOn) techStep(dt);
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
    zoneWatch(dt);
    if (S.mode === "vert" && !vfade.on && B.z > PARK.vert.z1 + 2.5) {      // rode out of the open end: a soft fade into the fog colour, back to the start, fade back
      vfade.on = true; fadeEl.classList.add("on"); setTimeout(() => { if (S.mode === "vert") { reset(); setMsg("Back on the deck", "hint"); } fadeEl.classList.remove("on"); setTimeout(() => { vfade.on = false; }, 500); }, 420); }
    if (run.on && run.zone) { const inn = inPoly(run.zone.poly, B.x, B.z); if (run.inside && !inn) zoneLeave(); run.inside = inn; }
    if (run.on) {
      run.t -= dt; ui.runTick(run.t, run.score); gatesCheck();
      if (run.allT) { run.allT -= dt; if (run.allT <= 0 && S.state !== "air" && S.state !== "grind") endRun(); }
      else if (run.t <= 0) { run.wait += dt; if ((S.state !== "air" && S.state !== "grind") || run.wait > 4) endRun(); }      /* time: the trick in the air still counts */
    }
    readPad(dt);
    const spin = spinIn();
    if (PH) manStep(dt);
    if (!PH && (S.state === "roll" || S.state === "idle")) {
      // riding: push off (each push adds less the faster you go), brake, roll out; the left hand carves (standing still: a kickturn)
      const thr = throttleIn(); pushCD -= dt;
      const g0 = ter(B.x, B.z), m0 = g0.gx * Math.cos(S.dir) - g0.gz * Math.sin(S.dir), c0 = 1 / Math.sqrt(1 + m0 * m0), steep = Math.abs(m0) > 0.15;
      if (thr > 0.5 && pushCD <= 0 && Math.abs(m0) < 0.35) { S.v = Math.min(5.8, S.v + 0.8 * (1 - S.v / 9.5)); pushCD = 0.7; }      /* (the no-physics fallback) a push needs a foot on the ground */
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
      const heldNow = air.board || !!spin;
      if (air.flip === "hold") { if (!air.board && !spin && air.t > 0.06) catchIt(); }
      else if (air.heldPrev && !heldNow) releaseCatch();
      else if (!heldNow && air.t > 0.06 && air.holding) releaseCatch();      /* never held past the pop (a quick flick): it counts as let go */
      air.heldPrev = heldNow;
    }
    if (!PH) {      // PHYS: everything between here and the matching mark is the old kinematic air, grind and bail; phys.js does it with the body
    if (S.state === "air" && air) {
      air.t += dt; const p = air.t / air.T, yPrev = B.y;
      B.y = air.y0 + air.v0 * air.t - 0.5 * G * air.t * air.t;
      flipStep(air, dt);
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
    // the camera looks at the board from the height of the ground it rides on (a deck 3.3 m up: the vert ramp; the stair decks), eased, and held
    // through an air, so a jump still lifts the view; measured from 0 it aimed metres below a board up on a deck and showed the deck's back wall (a grey screen)
    if (S.state !== "air" && S.state !== "down") { const gh = ter(B.x, B.z).h; camGround += (gh - camGround) * (1 - Math.exp(-Math.max(0, dt) * 5)); }
    const up = Math.max(0, B.y - geo.rest - camGround), cv = camNow(), cd = Math.cos(S.dir), sd = Math.sin(S.dir), azB = Math.atan2(-cd, sd);
    const portrait = innerHeight > innerWidth * 1.15;      /* a phone held upright: the view's height is most of the screen, so it comes in closer */
    const look = (ahead, half, daz, el, upK, y0) => { const az = camG.az + wrapPi(azB + daz - camG.az);
      Object.assign(camG, { tx: B.x + cd * ahead * (portrait ? 0.45 : 1), ty: groundY + camGround + y0 + up * upK, tz: B.z - sd * ahead * (portrait ? 0.45 : 1), half: half * (portrait ? 0.36 : 1), az, el }); };
    const asp = innerWidth / Math.max(1, innerHeight), appK = Math.max(1, 1.15 / asp) * (innerWidth > 700 ? 1 : 1.25);      /* how much the app widens the view on a narrow screen (app.js) */
    const vertTop = (cv === "top" || cv === "chase") && S.mode === "vert";      /* on the vert ramp Chase is the side view too: the rider turns round at every wall, a camera behind would swing 180 degrees each time */
    if (vertTop) {      // Top on the vert ramp: a flat (orthographic) drawing from the open end, nearly level: the whole U, both copings and the highest air, wherever along the 24 m the rider is
      const VT = PARK.vert, hh = Math.max(5.0, 8.2 / asp);
      Object.assign(camG, { tx: (VT.lipW + VT.lipE) / 2, ty: groundY + 3.0, tz: 0, half: hh / appK, az: 0, el: 0.1 });
    } else if (cv === "top") {      // Top: high, from the south (a fixed heading: it never swings round with the board), looking down at about 57 degrees, a little ahead of the board
      const k = 1 - Math.exp(-Math.max(0, dt) * 1.5), vx = cd * S.v, vz = -sd * S.v; camLead.x += (vx * 0.55 - camLead.x) * k; camLead.z += (vz * 0.55 - camLead.z) * k;
      const hh = portrait ? 11 : 5.2;      /* upright phone: the view is narrow, so it stands further back to keep about 10 m across */
      Object.assign(camG, { tx: B.x + camLead.x, ty: groundY + camGround + 0.2 + up * 0.15, tz: B.z + camLead.z, half: hh / appK, az: 0, el: 1.0 });
    } else if (cv === "chase") {      // Chase (the default): low and well back behind the board, looking a little down, the horizon in the upper part of the picture
      const k = 1 - Math.exp(-Math.max(0, dt) * 2.4);      /* the heading follows the way it rides, eased (no snap on a turn, a spin or a landing) */
      if (S.state !== "down" && (S.v > 0.3 || S.state === "grind")) chase.az += wrapPi(azB - chase.az) * k;
      const la = (1.1 + Math.min(0.7, S.v * 0.11)) * (portrait ? 0.5 : 1), fx = -Math.sin(chase.az), fz = -Math.cos(chase.az);      /* a little look-ahead, more at speed */
      const half = 1.75 * (portrait ? 0.42 : 1), d = half * appK / Math.tan(Math.PI / 12), tx = B.x + fx * la, tz = B.z + fz * la, ty = groundY + camGround + 0.5 + up * 0.35;
      let el = 0.15;      /* about 8.6 degrees down: with the 30 degree view the horizon sits a little over half way up from the middle */
      for (const f of [0.35, 0.7, 1]) {      // never under the ground: where the camera would be under a deck behind it or a slope, it rises
        const x = tx - fx * d * f, z = tz - fz * d * f, need = (groundY + ter(x, z).h + (f === 1 ? 0.7 : 0.35) - ty) / (d * f);
        if (need > Math.sin(el)) el = Math.asin(Math.min(0.9, need)); }
      {      // ...and the board stays in sight: off the top of a set, the deck's edge between the camera and the board lifts the camera over it
        const by = groundY + ter(B.x, B.z).h + 0.08, hit = (e) => { const cx = tx - fx * d * Math.cos(e), cy = ty + d * Math.sin(e), cz = tz - fz * d * Math.cos(e);
          for (const g of [0.2, 0.4, 0.6, 0.8]) { const x = cx + (B.x - cx) * g, z = cz + (B.z - cz) * g; if (cy + (by - cy) * g < groundY + ter(x, z).h + 0.05) return true; } return false; };
        for (let i = 0; i < 12 && hit(el); i++) el += 0.04; }
      chase.el += (el - chase.el) * (el > chase.el ? 1 - Math.exp(-Math.max(0, dt) * 12) : k);      /* up at once, back down gently */
      Object.assign(camG, { tx, ty, tz, half, az: camG.az + wrapPi(chase.az - camG.az), el: chase.el });
    } else if (cv === "behind") look(1.25, 1.5, 0, 0.36, 0.3, 0.3);
    else if (cv === "follow") look(1.1, 1.45, 0.32, 0.4, 0.5, 0.22);          // behind and up, a little to one side, well back: the way ahead and around in view
    else if (cv === "wide") look(0.8, 1.35, 1.02, 0.5, 0.3, 0.3);
    else look(0.45, 0.82, 1.87, 0.14, 0.5, 0.22);
    const RL = getReal(); if (RL && RL.followShadow) { if (lookNow() === "textured") RL.followShadow(B.x, B.z, groundY + camGround, 14); else RL.followShadow(B.x); }      /* textured: the sun's shadows in a 28 m square round the board; technical: as before (the studio's 1.4 m square) */
    if (RL && RL.setPerspective) RL.setPerspective(cv === "behind" || cv === "follow" || ((cv === "top" || cv === "chase") && !vertTop));      /* from behind it needs depth: what is ahead looks smaller, further off */
    if (RL) { const far = cv === "behind" || cv === "follow", ch = cv === "chase" && !vertTop; RL.fogNear = vertTop ? 60 : ch ? 45 : cv === "top" ? 30 : far ? 14 : 6; RL.fogFar = vertTop ? 120 : ch ? 260 : cv === "top" ? 90 : far ? 46 : 22; RL.camNear = cv === "top" ? 0.5 : ch ? 0.15 : null; RL.camFar = cv === "top" ? 160 : ch ? 180 : null; }      /* Chase: a subtle aerial haze, from 45 m past the focus, full only at 260 m */            // the spot reaches far: the studio's close fog would wash the concrete out; Top sees 30 m and more
    drawTrail();
    trackStep();
  }
  // round 5: an air's takeoff and landing (a goal can ask for an air across the hip's crease), and laps round a bowl (run.lv.laps: its centre
  // and footprint): the angle round the centre adds up while the board keeps rolling or flying inside; a stop, a bail or leaving resets it
  const trk = { st: null, from: null, prev: null, acc: 0, n: 0 };
  // round 8, under ?debug: speed-spike telemetry. Any time the board's speed (the body's, 3D; not across a takeoff) rises more than 1.5 m/s within 0.1 s, one line goes
  // to window.__spikes: where, on which map, what it touched, its state, whether it was pushing or pumping, the frame time. (Gravity alone gives
  // under 1 m/s in 0.1 s, a push or a pump less still: a spike is something else.)
  const SPK = { on: new URLSearchParams(location.search).has("debug"), buf: [], last: -9, lastT: null, px: null, pz: null, placed: -9 };
  if (SPK.on) window.__spikes = [];
  function spikeStep() {
    if (!SPK.on || !PH || !PH.body) return;
    const v = PH.body.linvel(), sp = Math.hypot(v.x, v.y, v.z), t = performance.now() / 1000, dtF = SPK.lastT == null ? 0 : t - SPK.lastT; SPK.lastT = t;      /* the whole speed (a landing that turns a fall into a roll is not a gain) */
    if (SPK.lastT != null && dtF < 1e-4 && SPK.buf.length) return;      /* the same moment again (the page's own frame after the test's): one sample per moment */
    if (SPK.px != null && Math.hypot(B.x - SPK.px, B.z - SPK.pz) > 1.2) SPK.placed = t; SPK.px = B.x; SPK.pz = B.z;      /* a jump in place is a placement (a start, a reset): not riding */
    SPK.buf.push({ t, sp, st: S.state }); while (SPK.buf.length > 1 && t - SPK.buf[0].t > 0.1) SPK.buf.shift();
    let lo = SPK.buf[0]; for (const b of SPK.buf) if (b.sp < lo.sp) lo = b;
    const takeoff = SPK.buf.some((b, i) => i > 0 && b.st === "air" && SPK.buf[i - 1].st !== "air");      /* a pop's upward kick is not a spike */
    if (sp - lo.sp > 1.5 && !takeoff && t - SPK.last > 0.3 && t - (SPK.placed || -9) > 0.6) { SPK.last = t; const d = PH.debug ? PH.debug() : {};
      window.__spikes.push({ t: +t.toFixed(2), map: S.mode, x: +B.x.toFixed(2), y: +B.y.toFixed(2), z: +B.z.toFixed(2), from: +lo.sp.toFixed(2), to: +sp.toFixed(2), vy: +v.y.toFixed(2), state: S.state, was: lo.st, man: !!man, grind: grind ? grind.type + "@" + (grind.rail && grind.rail.id) : null, ground: ter(B.x, B.z).id || null,
        touch: (d.touch || []).join(","), push: throttleIn() > 0, pump: loadIn() > 0.5, bail: !!phys, dt: +dtF.toFixed(3), slope: +Math.hypot(ter(B.x, B.z).gx || 0, ter(B.x, B.z).gz || 0).toFixed(2), path: SPK.buf.map((b) => b.st[0] + b.sp.toFixed(1)).join(" ") }); }
  }
  function trackStep() {
    spikeStep();
    if (S.state !== trk.st) {
      if (S.state === "air") trk.from = { x: B.x, z: B.z };
      else if (trk.st === "air" && (S.state === "roll" || S.state === "grind") && trk.from && run.on) emit({ type: "air", x0: trk.from.x, z0: trk.from.z, x1: B.x, z1: B.z, name: combo.cur ? combo.cur.name : "" });
      trk.st = S.state; }
    const L = run.on && run.lv && run.lv.laps; if (!L) return;
    const inside = B.x > L.x0 && B.x < L.x1 && B.z > L.z0 && B.z < L.z1 && ter(B.x, B.z).h < L.H - 0.02;
    if (!inside || S.state === "down" || (S.v < 0.6 && S.state !== "air")) { trk.prev = null; trk.acc = 0; trk.n = 0; return; }
    const a = Math.atan2(B.z - L.cz, B.x - L.cx); if (trk.prev != null) trk.acc += wrapPi(a - trk.prev); trk.prev = a;
    if (Math.abs(trk.acc) >= Math.PI * 2 * (trk.n + 1)) { trk.n++; emit({ type: "lap", n: trk.n }); setMsg(`Lap ${trk.n}`, "ok"); }
  }

  // UI: ---- what the shell drives (loader, main menu, pause, settings): the spot alive behind the menu, starting to play, back to the menu
  let menuT = 0, menuInit = false, menuFrames = 0;
  const reduceMo = matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // ---- the map picker's preview (round 6; the list is gameui's maps()): the real scene through a high flat (orthographic) camera at the classic
  // iso angle, 35 degrees down and 45 round, framing a whole map or one spot inside the picker's empty "window" (region, in CSS pixels). The game
  // holds still under it (update returns here), the board is hidden, the spot's zone outline (the challenge one) shows and a small mark sits on
  // its start. The frame is drawn again only while the camera moves: app.js asks mapStill() and skips the draw once it has settled.
  const MAPRECT = { city: PARK.bounds.city, hill: PARK.bounds.hill, vert: [-7.5, 7.5, -12.5, 12.5], street: PARK.bounds.street, estate: PARK.bounds.estate, park: [-27, 37, -4, 47], rail: [-6, 12, -3, 3], flat: [-12, 12, -12, 12] };
  const MAPTOP = { hill: 5.6, park: 1.8, vert: 3.3, city: 1.2 };      // how high a map's pieces reach (the framing allows for it)
  const mapV = { on: false, layout: null, rect: null, start: null, zone: null, region: null, az: Math.PI / 4, el: 0.61 };
  const startMark = (() => {      // a ring and an arrow, flat on the ground, ink
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: "#1d1d1b", transparent: true, opacity: 0.85, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 40).rotateX(-Math.PI / 2), m), tri = new THREE.Shape([new THREE.Vector2(0.75, 0.32), new THREE.Vector2(1.55, 0), new THREE.Vector2(0.75, -0.32)]);
    const arr = new THREE.Mesh(new THREE.ShapeGeometry(tri).rotateX(-Math.PI / 2), m); g.add(ring, arr); g.visible = false; g.renderOrder = 3; world.add(g); return g; })();
  function mapPreview(spec) {
    if (!spec) return;
    if (spec.layout && spec.layout !== S.mode) { endRun(true); S.mode = spec.layout; reset(); S.v = 0; }
    Object.assign(mapV, { on: true, layout: S.mode, rect: spec.rect || MAPRECT[S.mode] || [-12, 12, -12, 12], start: spec.start || null, zone: spec.zone || null, region: spec.region || mapV.region });
    if (spec.snap) Object.assign(camS, mapFrame());
  }
  function mapClose() {
    if (!mapV.on) return; mapV.on = false; fx.visible = true; blob.visible = true; startMark.visible = false; zoneG.visible = false; for (const k of zoneLook) k.g.visible = false;
    const RL = getReal(); if (RL) { RL.orthoNear = RL.orthoFar = null; } menuInit = false;
  }
  function mapFrame() {      // the camera goal that fits the rect (and its height) into the region, centred in it
    const r = mapV.rect, cx = (r[0] + r[1]) / 2, cz = (r[2] + r[3]) / 2, top = MAPTOP[mapV.layout] || 1.0, az = mapV.az, el = mapV.el;
    const R = [Math.cos(az), 0, -Math.sin(az)], U = [-Math.sin(el) * Math.sin(az), Math.cos(el), -Math.sin(el) * Math.cos(az)];
    let mu = 0, mv = 0; const base = groundY + (mapV.zone ? ter(cx, cz).h : 0);
    for (const x of [r[0], r[1]]) for (const z of [r[2], r[3]]) for (const y of [0, mapV.zone ? 0.6 : top]) { const p = [x - cx, y, z - cz]; mu = Math.max(mu, Math.abs(p[0] * R[0] + p[2] * R[2])); mv = Math.max(mv, Math.abs(p[0] * U[0] + p[1] * U[1] + p[2] * U[2])); }
    const W = innerWidth, Hs = innerHeight, rg = mapV.region || { l: W * 0.42, t: 0, w: W * 0.58, h: Hs }, asp = W / Math.max(1, Hs), appK = Math.max(1, 1.15 / asp) * (W > 700 ? 1 : 1.25);
    const wpp = Math.max((2 * mu) / Math.max(40, rg.w), (2 * mv) / Math.max(40, rg.h)) * 1.12, hh = (wpp * Hs) / 2, du = (rg.l + rg.w / 2 - W / 2) * wpp, dv = -(rg.t + rg.h / 2 - Hs / 2) * wpp;
    return { tx: cx - R[0] * du - U[0] * dv, ty: base - U[1] * dv, tz: cz - R[2] * du - U[2] * dv, half: hh / appK, az, el };
  }
  function mapStep() {
    Object.assign(camG, mapFrame()); fx.visible = false; blob.visible = false;
    ZF.k.value.x = 0; zoneG.visible = !!mapV.zone; for (const k of zoneLook) k.g.visible = k.z === mapV.zone;
    if (mapV.start) { const [x, z, d] = mapV.start; startMark.position.set(x, groundY + ter(x, z).h + 0.03, z); startMark.rotation.set(0, d || 0, 0); startMark.visible = true; } else startMark.visible = false;
    const RL = getReal(); if (RL) { if (RL.setPerspective) RL.setPerspective(false); RL.fogNear = 900; RL.fogFar = 1800; RL.orthoNear = -500; RL.orthoFar = 500; RL.camNear = RL.camFar = null;
      const r = mapV.rect; if (RL.followShadow) { if (lookNow() === "textured") RL.followShadow((r[0] + r[1]) / 2, (r[2] + r[3]) / 2, groundY, Math.min(90, Math.max(r[1] - r[0], r[3] - r[2]) * 0.6)); else RL.followShadow((r[0] + r[1]) / 2); } }
  }
  const mapStill = () => mapV.on && ["tx", "ty", "tz", "half", "az", "el"].every((k) => Math.abs(camG[k] - camS[k]) < 1e-4 * Math.max(1, Math.abs(camG[k])));
  function menuStep(dt) {
    menuT += dt; menuFrames++;
    // the board stands on the spot; the camera drifts slowly round it (still for reduced motion), the board a little right of centre: the words are on the left
    const az = 0.82 + (reduceMo ? 0 : menuT * 0.045), asp = innerWidth / Math.max(1, innerHeight), half = innerHeight > innerWidth * 1.15 ? 0.6 : 1.05;
    const shift = asp > 1.1 ? half * Math.min(asp, 2) * 0.46 : 0, rx = Math.cos(az), rz = -Math.sin(az);
    Object.assign(camG, { tx: B.x - rx * shift, ty: groundY + ter(B.x, B.z).h + 0.3, tz: B.z - rz * shift, half, az, el: 0.3 });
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
    ready: () => !!geo && menuFrames > 6, play, toMenu, setSpot, mapPreview, mapClose, mapStill, mapOpen: () => mapV.on, setLook, look: lookNow, restart: () => { if (run.id) restartRun(); else startOver(); }, teleport, spots: () => CITY_SPOTS, nextCam: () => nextCam(), setCam, applyCtl,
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
    if (!S.active) return; { const RL = getReal(); if (RL && RL.followShadow) RL.followShadow(0); } endRun(true); ui.setVisible(false); S.active = false; zf.amt = 0; ZF.k.value.x = 0; zf.id = null; world.visible = false; document.body.classList.remove("game"); touch = null; spinP = null; phys = null; trail.length = 0;
    fx.position.set(0, 0, 0); fx.quaternion.identity(); const RL = getReal(); if (RL && RL.followShadow) RL.followShadow(0); if (RL && RL.setPerspective) RL.setPerspective(false); if (RL) { RL.fogNear = RL.fogFar = null; RL.camNear = RL.camFar = null; }
    if (savedCam) Object.assign(camG, savedCam); msg.className = "gmsg"; if (onExit) onExit();
  }
  return { get active() { return S.active; }, enter, exit, update, ...shellApi, catchNow: catchIt, canvasDown: () => { if (S.state === "down") pickUp(); },
    floorY: groundY - 0.001, ui: () => ui, run: () => run, tech: () => ({ id: TECH, on: techOn, ap, techPlace }), startSpot, teleport, offer: () => off, startLevel: (id) => startLevel(id), combo: () => combo,
    get phys() { return PH ? { config: PH.config, set: PH.set, get: PH.get, reset: PH.resetRules } : null },      // PHYS: the rules, live (under ?debug as __skateGame.phys)
    test: { place: (x, z, dir, v) => { chase.az = Math.atan2(-Math.cos(dir), Math.sin(dir)); air = null; grind = null; phys = null; settle = null; B.x = x; B.z = z; S.dir = S.h = dir; S.v = v; B.y = geo.rest + ter(x, z).h; S.state = v > 0.05 ? "roll" : "idle"; mo.ok = false; if (PH) PH.place(x, z, dir, v); }, ph: () => PH, host, photoReady: () => !!PH, park: PARK, ter: (x, z) => ter(x, z), pw: () => PW, mo: () => mo, grindFor2: (y, t, z, sg, dk) => grindFor(y, t, z, sg, dk), throttle: () => throttleIn(), trickName, startPhys: () => startPhys(0), grindFor: (y, t, z) => grindFor(y, t, z), geo: () => geo, keys, pad, state: () => ({ man: man && { dir: man.dir, b: man.b, s: man.s, c: man.c, t: man.t, over: man.over }, why: phys && phys.why, state: S.state, x: B.x, y: B.y, z: B.z, v: S.v, phys: !!phys, physReady: !!CANNON, ctl: S.ctl, air: air && { w: air.w, board: air.board, t: air.t, roll: air.roll, yaw: air.yaw, pitch: air.pitch, held: air.held, ok: air.ok, name: air.name, flip: air.flip, wr: air.wr, manDummy: 0, caught: air.caught, caughtAt: air.caughtAt, settledAt: air.settledAt, restRoll: air.restRoll, roll0: air.roll0, brakeT: air.brakeT }, grind: grind && grind.type }) } };
}
