// The trick mode. Draw a gesture in the pad, as if writing in the air: pull down (the crouch), flick up (the pop), lean the flick
// for a flip, curl it for a rotation. The board pops, turns and lands, or it doesn't. Two spots: Flat (tricks in place) and Rail
// (the board rolls up to a rail; ollie onto it, grind, trick off). Easy reads the gesture; Hard also wants a click (or Space) to catch
// the board just as it comes round. A gesture mechanic of our own: names, look and rules are this lab's.
import * as THREE from "three";

const G = 9.81;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// roll: turns about the long axis (+ kickflip, − heelflip) · yaw: turns about the vertical (+ backside) · pitch: turns end over end
export const TRICKS = {
  ollie: { name: "Ollie", roll: 0, yaw: 0, pitch: 0, minH: 0.12 },
  kickflip: { name: "Kickflip", roll: 1, yaw: 0, pitch: 0, minH: 0.22 },
  heelflip: { name: "Heelflip", roll: -1, yaw: 0, pitch: 0, minH: 0.22 },
  shoveit: { name: "Pop shove-it", roll: 0, yaw: 0.5, pitch: 0, minH: 0.16 },
  fsshove: { name: "FS shove-it", roll: 0, yaw: -0.5, pitch: 0, minH: 0.16 },
  shove360: { name: "360 shove-it", roll: 0, yaw: 1, pitch: 0, minH: 0.26 },
  varial: { name: "Varial flip", roll: 1, yaw: 0.5, pitch: 0, minH: 0.27 },
  hardflip: { name: "Hardflip", roll: 1, yaw: -0.5, pitch: 0, minH: 0.29 },
  varialheel: { name: "Varial heelflip", roll: -1, yaw: -0.5, pitch: 0, minH: 0.27 },
  treflip: { name: "360 flip", roll: 1, yaw: 1, pitch: 0, minH: 0.34 },
  laser: { name: "Laser flip", roll: -1, yaw: -1, pitch: 0, minH: 0.36 },
  impossible: { name: "Impossible", roll: 0, yaw: 0, pitch: 1, minH: 0.32 },
  inward: { name: "Inward heelflip", roll: -1, yaw: 0.5, pitch: 0, minH: 0.27 },
  hard360: { name: "360 hardflip", roll: 1, yaw: -1, pitch: 0, minH: 0.37 },
  shove540: { name: "540 shove-it", roll: 0, yaw: 1.5, pitch: 0, minH: 0.34 },
};
const ORDER = Object.keys(TRICKS);
// how each one is drawn: the lean of the flick (−1 left … +1 right), the curl (turns, + counter-clockwise), and a rise after the loop
const SHAPE = { ollie: [0, 0], kickflip: [-1, 0], heelflip: [1, 0], shoveit: [0, 0.5], fsshove: [0, -0.5], shove360: [0, 1], varial: [-1, 0.5], hardflip: [-1, -0.5],
  varialheel: [1, -0.5], treflip: [-1, 1], laser: [1, -1], impossible: [0, 1, true], inward: [1, 0.5], hard360: [-1, -1], shove540: [0, 1.5] };

// the ideal stroke of a trick, in pad units (also what the tests draw)
export function idealStroke(id, scale = 1) {
  const [lean, rot, rise] = SHAPE[id], pts = [[0.5, 0.2], [0.5, 0.42], [0.5, 0.64]];
  let x = 0.5, y = 0.64, a = -Math.PI / 2 + lean * 0.72; const st = 0.034;
  for (let i = 0; i < 9; i++) { x += Math.cos(a) * st; y += Math.sin(a) * st; pts.push([x, y]); }
  if (rot) { const n = Math.round(Math.abs(rot) * 26), da = (-Math.sign(rot) * Math.abs(rot) * 2 * Math.PI) / n; for (let i = 0; i < n; i++) { a += da; x += Math.cos(a) * st * 0.9; y += Math.sin(a) * st * 0.9; pts.push([x, y]); } }
  if (rise) for (let i = 0; i < 6; i++) { y -= st; pts.push([x, y]); }
  return pts.map(([px, py]) => [0.5 + (px - 0.5) * scale, 0.5 + (py - 0.5) * scale]);
}

function resample(pts, n) {
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const L = d[d.length - 1] || 1, out = []; let j = 0;
  for (let k = 0; k < n; k++) {
    const s = (L * k) / (n - 1); while (j < d.length - 2 && d[j + 1] < s) j++;
    const seg = d[j + 1] - d[j] || 1, u = clamp((s - d[j]) / seg);
    out.push({ x: pts[j].x + (pts[j + 1].x - pts[j].x) * u, y: pts[j].y + (pts[j + 1].y - pts[j].y) * u, t: pts[j].t + (pts[j + 1].t - pts[j].t) * u });
  }
  return out;
}
// read a stroke: which trick, how hard the pop, how clean the gesture
export function classify(raw) {
  if (!raw || raw.length < 3) return null;
  const P = resample(raw, 56); let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
  if (len < 0.12) return null;
  // the bottom of the crouch: the first low point the stroke rises from (a curl may later dip lower; that is not the crouch)
  let L = 0, maxY = P[0].y; for (let i = 1; i < P.length; i++) { if (P[i].y > maxY) { maxY = P[i].y; L = i; } else if (maxY - P[i].y > 0.06) break; }
  const crouch = P[L].y - P[0].y, post = P.slice(L);
  if (post.length < 6) return { fail: "Pull down, then flick up" };
  const top = Math.min(...post.map((p) => p.y)), up = P[L].y - top;
  if (up < 0.12) return { fail: "Flick higher" };
  const dur = Math.max(0.04, post[post.length - 1].t - post[0].t);
  // the curl after the pop (its first points are still the bottom of the U, so they are left out); where it reaches 300°
  let turn = 0, acc300 = -1, cum = 0, curl0 = -1;
  for (let i = 3; i < post.length - 1; i++) {
    const a1 = Math.atan2(post[i].y - post[i - 1].y, post[i].x - post[i - 1].x), a2 = Math.atan2(post[i + 1].y - post[i].y, post[i + 1].x - post[i].x);
    let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; turn += d; cum += Math.abs(d);
    if (curl0 < 0 && cum > 0.5) curl0 = i;
    if (acc300 < 0 && cum > (300 * Math.PI) / 180) acc300 = i;
  }
  const deg = (turn * 180) / Math.PI, at = Math.abs(deg), rot = at < 110 ? 0 : at < 255 ? 0.5 : at < 440 ? 1 : 1.5, ccw = deg < 0;
  // the lean: for a plain flick, the whole rise; with a curl, its first third
  const ti = post.findIndex((p) => p.y === top), k1 = rot ? Math.max(3, Math.floor(post.length * 0.3)) : Math.max(1, ti);
  const dx = post[k1].x - post[0].x, dy = post[0].y - post[k1].y, lean = dx / Math.max(0.03, dy);
  const side = lean < -0.4 ? "left" : lean > 0.4 ? "right" : "mid";
  // an impossible: after the loop the stroke climbs on, clearly above the loop
  let loopTop = 1e9, loopBot = -1e9; if (acc300 > 0) for (let i = Math.max(0, curl0); i <= acc300; i++) { loopTop = Math.min(loopTop, post[i].y); loopBot = Math.max(loopBot, post[i].y); }
  const rise = acc300 > 0 ? loopTop - post[post.length - 1].y : 0;
  let id;
  if (rot === 0) id = side === "left" ? "kickflip" : side === "right" ? "heelflip" : "ollie";
  else if (rot === 0.5) id = side === "left" ? (ccw ? "varial" : "hardflip") : side === "right" ? (ccw ? "inward" : "varialheel") : ccw ? "shoveit" : "fsshove";
  else if (rot === 1.5) id = "shove540";
  else id = rise > Math.max(0.04, 0.3 * (loopBot - loopTop)) ? "impossible" : side === "left" ? (ccw ? "treflip" : "hard360") : side === "right" ? "laser" : "shove360";
  const speed = up / dur, pop = clamp((speed - 0.4) / 2.2);
  let acc = 1;
  if (crouch < 0.06) acc -= 0.3;                                                                   // no crouch: a weak, sloppy pop
  if (rot) acc -= Math.min(0.5, (Math.abs(at - rot * 360) / (rot * 360)) * 0.8);                    // curled too little or too much
  else acc -= Math.min(0.3, Math.abs(Math.abs(lean) - (side === "mid" ? 0 : 0.9)) * 0.2);
  if (dur > 0.9) acc -= Math.min(0.45, (dur - 0.9) * 0.7);                                          // a slow, lazy flick
  return { id, pop, acc: clamp(acc), dur, deg, lean, crouch };
}

export function createGame({ scene, fx, root, LIST, camG, view, setView, sheet, getReal, getConf, setLookReal, onExit }) {
  const S = { active: false, mode: "flat", hard: false, state: "idle", streak: 0, best: 0 };
  const groundY = -0.0956, RAIL_H = 0.32, R0 = 1.0, R1 = 3.4, SPEED = 2.3, START = -2.7;
  let geo = null;     // heights measured from the model once: rest, upside down, on its side, the axle, the deck
  const rail = new THREE.Group(); rail.visible = false; scene.add(rail);
  {
    const steel = new THREE.MeshStandardMaterial({ color: "#c9ccd1", metalness: 1, roughness: 0.28 }), dark = new THREE.MeshStandardMaterial({ color: "#3a3b3e", metalness: 0.6, roughness: 0.5 });
    const len = R1 - R0, bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 24).rotateZ(Math.PI / 2), steel);
    bar.position.set((R0 + R1) / 2, groundY + RAIL_H - 0.02, 0); bar.castShadow = true; rail.add(bar);
    for (const x of [R0 + 0.15, R1 - 0.15]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, RAIL_H - 0.02, 0.03), dark); post.position.set(x, groundY + (RAIL_H - 0.02) / 2, 0); post.castShadow = true; rail.add(post);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.008, 0.14), dark); foot.position.set(x, groundY + 0.004, 0); rail.add(foot);
    }
  }
  const railTop = groundY + RAIL_H;

  // ---- DOM: the panel (spot, difficulty, streak, the list of tricks with their strokes), the pad, the line of results
  const hud = document.createElement("div"); hud.className = "ghud";
  const strokeSvg = (id) => { const p = idealStroke(id, 0.9); return `<svg viewBox="0 0 1 1" aria-hidden="true"><path d="M${p.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join(" L")}"/><circle cx="${p[0][0]}" cy="${p[0][1]}" r=".05"/></svg>`; };
  hud.innerHTML = `<div class="pop-h"><i class="grip" aria-hidden="true"></i><b>Tricks</b><button type="button" class="ix" data-gexit aria-label="Leave the trick mode"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="ghrow"><span>Spot</span><div class="qseg" data-gk="mode"><i class="qseg-hl"></i><button type="button" data-v="flat">Flat</button><button type="button" data-v="rail">Rail</button></div></div>
    <div class="ghrow"><span>Catch</span><div class="qseg" data-gk="hard"><i class="qseg-hl"></i><button type="button" data-v="easy">Easy</button><button type="button" data-v="hard">Hard</button></div></div>
    <div class="ghrow"><span>Streak</span><b class="gstk">00 <em>best 00</em></b></div>
    <div class="ghrow"><span>Guide</span><button type="button" class="gguide">Hide</button></div>
    <div class="glist">${ORDER.map((id) => `<div class="gtr" data-t="${id}">${strokeSvg(id)}<span>${TRICKS[id].name}</span></div>`).join("")}</div>`;
  const pad = document.createElement("div"); pad.className = "gpad";
  pad.innerHTML = `<div class="pop-h"><b>Draw here</b><span class="gpad-id"></span></div><canvas></canvas><p class="gpad-t">Pull down, flick up. Lean for a flip, curl for a spin.</p>`;
  const msg = document.createElement("div"); msg.className = "gmsg";
  sheet.append(hud, pad, msg);
  const pc = pad.querySelector("canvas"), pctx = pc.getContext("2d"), padId = pad.querySelector(".gpad-id");
  const setMsg = (t, kind = "") => { msg.textContent = t; msg.className = "gmsg on " + kind; };
  function segUI() {
    hud.querySelectorAll(".qseg").forEach((sg) => {
      const val = sg.dataset.gk === "mode" ? S.mode : S.hard ? "hard" : "easy", bs = [...sg.querySelectorAll("button")], on = bs.find((b) => b.dataset.v === val);
      bs.forEach((b) => b.classList.toggle("on", b === on)); if (on) { sg.style.setProperty("--hx", on.offsetLeft + "px"); sg.style.setProperty("--hw", on.offsetWidth + "px"); }
    });
    hud.querySelector(".gstk").innerHTML = `${String(S.streak).padStart(2, "0")} <em>best ${String(S.best).padStart(2, "0")}</em>`;
    pad.classList.toggle("hard", S.hard);
  }
  hud.querySelectorAll(".qseg button").forEach((b) => b.onclick = () => {
    const k = b.parentElement.dataset.gk;
    if (k === "mode") { S.mode = b.dataset.v; reset(); } else S.hard = b.dataset.v === "hard";
    segUI();
  });
  hud.querySelector("[data-gexit]").onclick = () => exit();
  const guideBtn = hud.querySelector(".gguide");
  const setGuide = (open) => { hud.classList.toggle("nolist", !open); guideBtn.textContent = open ? "Hide" : "Show"; };
  guideBtn.onclick = () => setGuide(hud.classList.contains("nolist"));

  // ---- the board's pose: position (x, height above rest) and its turns
  const B = { x: 0, y: 0, q: new THREE.Quaternion(), vx: 0 };
  let air = null, settle = null, grind = null, squash = 0, chain = [], runDone = 0;
  const qAxis = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax, a);
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  function olliePitch(p) { return p < 0.16 ? 0.36 * smoothstep(0, 0.16, p) : p < 0.46 ? 0.36 * (1 - smoothstep(0.16, 0.46, p)) : p < 0.82 ? 0 : -0.07 * Math.sin(((p - 0.82) / 0.18) * Math.PI); }
  function poseAir(a, p) {
    const T = TRICKS[a.id], r = smoothstep(0.08, 0.72, p) * a.f, base = (a.yaw0 || 0) * (1 - smoothstep(0, 0.8, p));     /* off a boardslide the board turns back straight in the air */
    const q = qAxis(Y, base + T.yaw * 2 * Math.PI * r).multiply(qAxis(X, T.roll * 2 * Math.PI * r)).multiply(qAxis(Z, T.pitch * 2 * Math.PI * r)).multiply(qAxis(Z, olliePitch(p)));
    return q;
  }
  function measure() {     // the rest heights, from the model itself
    const save = { p: fx.position.clone(), q: fx.quaternion.clone() }, box = new THREE.Box3();
    const restFor = (q) => { fx.position.set(0, 0, 0); fx.quaternion.copy(q); fx.updateMatrixWorld(true); box.setFromObject(root); return groundY - box.min.y; };
    const g = { rest: restFor(new THREE.Quaternion()), upside: restFor(qAxis(X, Math.PI)), sideA: restFor(qAxis(X, Math.PI / 2)), sideB: restFor(qAxis(X, -Math.PI / 2)) };
    fx.position.set(0, 0, 0); fx.quaternion.identity(); fx.updateMatrixWorld(true);
    const axle = LIST.find((i) => i.key === "axle" && i.obj.visible), deck = LIST.find((i) => i.key === "deck");
    const av = axle ? axle.obj.localToWorld(axle.cLocal.clone()).y : -0.068;
    box.setFromObject(deck.obj); const deckMin = box.min.y;
    g.lock50 = railTop + 0.012 - av; g.lockSlide = railTop + 0.004 - deckMin;
    fx.position.copy(save.p); fx.quaternion.copy(save.q); fx.updateMatrixWorld(true);
    return g;
  }
  function reset() {
    air = null; settle = null; grind = null; chain = []; runDone = 0; B.q.identity(); B.y = geo ? geo.rest : 0;
    if (S.mode === "rail") { B.x = START; B.vx = SPEED; S.state = "roll"; setMsg("Ollie onto the rail", "hint"); }
    else { B.x = 0; B.vx = 0; S.state = "idle"; setMsg("Draw a trick in the pad", "hint"); }
    rail.visible = S.mode === "rail";
  }

  // ---- launching a trick from a read gesture
  function launch(g, fromY, fromGrind) {
    const T = TRICKS[g.id], H = (fromGrind ? 0.12 : 0) + 0.2 + 0.42 * g.pop, v0 = Math.sqrt(2 * G * H);
    const clean = g.acc >= 0.55 && H >= T.minH;
    let f = 1; if (!clean) f = clamp(0.5 + 0.45 * g.acc, 0.3, 0.92) * (H < T.minH ? clamp(H / T.minH) : 1);
    air = { id: g.id, t: 0, y0: fromY, v0, H, f, clean, caught: false, catchAt: -1, acc: g.acc, fromGrind, yaw0: 0 };
    S.state = "air"; padId.textContent = T.name; if (!fromGrind) chain = [];
    chain.push(fromGrind ? T.name + " out" : T.name);
    setMsg(chain.join(" → "), "go");
  }
  function catchNow() {
    if (!S.active || !air || !S.hard || air.caught || air.catchAt >= 0) return;
    const T = 2 * air.v0 / G, p = air.t / T; air.catchAt = p; air.caught = p >= 0.55 && p <= 0.9;
  }
  // ---- landing: clean (on its wheels, rolling on) or a bail (it settles where it falls: on its back, its side, or crooked)
  function land(onRail) {
    const a = air; air = null;
    const missedCatch = S.hard && !a.caught, ok = a.clean && !missedCatch;
    if (ok && onRail) {
      const slide = Math.abs(TRICKS[a.id].yaw) % 1 === 0.5;
      grind = { type: slide ? "Boardslide" : "50-50", y: slide ? geo.lockSlide : geo.lock50, yaw: slide ? Math.PI / 2 : 0 };
      chain.push(grind.type); S.state = "grind"; B.y = grind.y; B.q.copy(qAxis(Y, grind.yaw)); setMsg(chain.join(" → "), "go"); return;
    }
    if (ok) {
      const yawEnd = (TRICKS[a.id].yaw % 1 === 0) ? 0 : Math.PI;      // a half spin lands switch: the board just faces the other way
      B.q.copy(qAxis(Y, yawEnd)); B.y = geo.rest; squash = 1; S.streak++; S.best = Math.max(S.best, S.streak);
      setMsg(chain.join(" → ") + " · clean", "ok"); S.state = S.mode === "rail" ? "roll" : "idle"; segUI(); return;
    }
    // the bail: from where the board is now, to the nearest way it can rest
    const up = Y.clone().applyQuaternion(B.q), fwd = X.clone().applyQuaternion(B.q); fwd.y = 0; if (fwd.lengthSq() < 1e-4) fwd.set(1, 0, 0); fwd.normalize();
    const heading = Math.atan2(-fwd.z, fwd.x) + (Math.random() - 0.5) * 0.6;
    let rest, how;
    if (up.y > 0.5) { rest = qAxis(Y, heading); how = missedCatch ? "missed the catch" : "it got away"; }
    else if (up.y < -0.5) { rest = qAxis(Y, heading).multiply(qAxis(X, Math.PI)); how = "landed on its back"; }
    else { const s = up.z >= 0 ? 1 : -1; rest = qAxis(Y, heading).multiply(qAxis(X, s * Math.PI / 2)); how = "landed on its side"; }
    const restY = up.y > 0.5 ? geo.rest : up.y < -0.5 ? geo.upside : (up.z >= 0 ? geo.sideA : geo.sideB);
    settle = { t: 0, q0: B.q.clone(), q1: rest, y0: B.y, y1: restY, x0: B.x, x1: B.x + (S.mode === "rail" ? 0.9 : 0.25 + Math.random() * 0.25) };
    S.state = "down"; S.streak = 0; segUI(); setMsg(`Bail · ${how} — click the board to pick it up`, "bad");
  }
  function crash(why) {
    air = null; grind = null;
    const rest = qAxis(Y, (Math.random() - 0.5) * 1.2).multiply(qAxis(X, Math.PI / 2));
    settle = { t: 0, q0: B.q.clone(), q1: rest, y0: B.y, y1: geo.sideA, x0: B.x, x1: B.x - 0.15 };
    S.state = "down"; S.streak = 0; segUI(); setMsg(`Bail · ${why} — click the board to pick it up`, "bad");
  }
  function pickUp() {
    if (S.state !== "down") return;
    if (S.mode === "rail") { reset(); return; }
    settle = { t: 0, q0: B.q.clone(), q1: new THREE.Quaternion(), y0: B.y, y1: geo.rest, x0: B.x, x1: 0, pick: true };
    S.state = "pickup"; setMsg("Draw a trick in the pad", "hint");
  }

  // ---- the pad: the stroke is drawn as you go and stays a moment after you let go
  let stroke = null, last = null, lastAt = 0;
  const padXY = (e) => { const r = pc.getBoundingClientRect(), s = r.height; return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s, t: performance.now() / 1000 }; };
  pc.addEventListener("pointerdown", (e) => {
    e.preventDefault(); if (S.hard && air) { catchNow(); return; }
    try { pc.setPointerCapture(e.pointerId); } catch (_) {}
    stroke = [padXY(e)];
  });
  pc.addEventListener("pointermove", (e) => { if (stroke) stroke.push(padXY(e)); });
  const strokeEnd = () => { if (!stroke) return; const s = stroke; stroke = null; last = s; lastAt = performance.now(); readStroke(s); };
  pc.addEventListener("pointerup", strokeEnd); pc.addEventListener("pointercancel", strokeEnd);
  function readStroke(s) {
    const g = classify(s);
    if (!g) return;
    if (g.fail) { padId.textContent = g.fail; return; }
    if (S.state === "idle" || S.state === "roll") launch(g, B.y, false);
    else if (S.state === "grind") { const gy = grind.yaw; grind = null; launch(g, B.y, true); air.yaw0 = gy; }
    else padId.textContent = TRICKS[g.id].name;
  }
  function drawPad() {
    const r = pc.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (pc.width !== Math.round(r.width * dpr)) { pc.width = Math.round(r.width * dpr); pc.height = Math.round(r.height * dpr); }
    const w = pc.width, h = pc.height; pctx.clearRect(0, 0, w, h);
    pctx.fillStyle = "rgba(29,29,27,.12)"; for (let y = 12; y < h; y += 20 * dpr) for (let x = 12; x < w; x += 20 * dpr) pctx.fillRect(x, y, 1.5 * dpr, 1.5 * dpr);
    const s = stroke || last, age = stroke ? 0 : (performance.now() - lastAt) / 1000;
    if (s && s.length > 1 && age < 1.4) {
      pctx.lineCap = pctx.lineJoin = "round"; pctx.lineWidth = 3 * dpr; pctx.strokeStyle = `rgba(29,29,27,${(1 - age / 1.4).toFixed(3)})`;
      pctx.beginPath(); s.forEach((p, i) => { const X2 = p.x * r.height * dpr, Y2 = p.y * r.height * dpr; if (i) pctx.lineTo(X2, Y2); else pctx.moveTo(X2, Y2); }); pctx.stroke();
    }
    if (S.hard && air) {     // the catch: a marker runs along the air time; click while it is in the dark band
      const T = 2 * air.v0 / G, p = clamp(air.t / T), y = h - 10 * dpr;
      pctx.fillStyle = "rgba(29,29,27,.12)"; pctx.fillRect(12 * dpr, y, w - 24 * dpr, 3 * dpr);
      pctx.fillStyle = "rgba(29,29,27,.55)"; pctx.fillRect(12 * dpr + (w - 24 * dpr) * 0.55, y, (w - 24 * dpr) * 0.35, 3 * dpr);
      pctx.fillStyle = air.catchAt >= 0 ? (air.caught ? "#1f9d57" : "#c9452c") : "#1d1d1b"; pctx.fillRect(12 * dpr + (w - 24 * dpr) * (air.catchAt >= 0 ? air.catchAt : p) - 1.5 * dpr, y - 6 * dpr, 3 * dpr, 15 * dpr);
    }
  }

  // ---- each frame
  function update(dt) {
    if (!S.active) return;
    if (!geo) { if (view.explode > 0.01) return; geo = measure(); reset(); }      /* measured once the board has closed up */
    if (S.state === "roll") B.x += B.vx * dt;
    if (S.state === "air" && air) {
      air.t += dt; const T = 2 * air.v0 / G, p = air.t / T;
      const yPrev = B.y; B.y = air.y0 + air.v0 * air.t - 0.5 * G * air.t * air.t; B.q.copy(poseAir(air, clamp(p)));
      if (S.mode === "rail") B.x += SPEED * dt;
      const over = B.x > R0 - 0.25 && B.x < R1, falling = B.y < yPrev;
      if (S.mode === "rail" && !air.fromGrind && over && falling && yPrev >= geo.lock50 - 0.005 && B.y <= geo.lock50) land(true);
      else if (S.mode === "rail" && !air.fromGrind && B.x + 0.4 > R0 && B.x - 0.4 < R1 && B.y < geo.lock50 - 0.04) crash(over ? "too low for the rail" : "clipped the rail");
      else if (B.y <= geo.rest) { B.y = geo.rest; land(false); }
    }
    if (S.state === "roll" && S.mode === "rail" && B.x + 0.4 > R0 && B.x < R1) crash("rolled into the rail");
    if (S.state === "grind" && grind) {
      B.x += SPEED * 0.9 * dt; B.y = grind.y + Math.sin(performance.now() / 23) * 0.0012;
      if (B.x > R1 + 0.15) { const g = grind; grind = null; air = { id: "ollie", t: 0, y0: g.y, v0: 0.9, H: 0.04, f: 0, clean: true, caught: true, catchAt: 0.6, acc: 1, fromGrind: true, yaw0: g.yaw }; S.state = "air"; }
    }
    if (settle) {
      settle.t += dt / (settle.pick ? 0.5 : 0.55); const k = clamp(settle.t), e = 1 - Math.pow(1 - k, 3);
      B.q.copy(settle.q0).slerp(settle.q1, e); B.x = settle.x0 + (settle.x1 - settle.x0) * e;
      B.y = settle.y0 + (settle.y1 - settle.y0) * e + (settle.pick ? Math.sin(k * Math.PI) * 0.12 : Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k) * 0.05);
      if (k >= 1) { const pk = settle.pick; settle = null; if (pk) S.state = "idle"; }
    }
    if (S.mode === "rail" && (S.state === "roll") && B.x > R1 + 3.2) { if (!runDone) { runDone = 1; setMsg((chain.length ? chain.join(" → ") + " · " : "") + "run done", "ok"); setTimeout(() => { if (S.active && S.mode === "rail") reset(); }, 1400); } }
    squash = Math.max(0, squash - dt * 4);
    fx.position.set(B.x, B.y - squash * 0.01 * Math.sin(squash * Math.PI), 0); fx.quaternion.copy(B.q);
    // the camera: from the side, a little above; on the rail it rides along
    const rx = S.mode === "rail" ? B.x + 0.15 : B.x;
    Object.assign(camG, { tx: rx, ty: groundY + (S.mode === "rail" ? 0.22 : 0.16), tz: 0, half: S.mode === "rail" ? 0.78 : 0.55, az: 0.3, el: 0.13 });
    const RL = getReal(); if (RL && RL.followShadow) RL.followShadow(B.x);
    drawPad();
  }

  let savedCam = null;
  function enter() {
    if (S.active) return; const CONF = getConf(); if (CONF && CONF.isOpen && CONF.isOpen()) CONF.close();
    view.goalExplode = 0; setView("board"); setLookReal();
    savedCam = { ...camG }; S.active = true; document.body.classList.add("game"); geo = null; reset(); segUI(); setGuide(innerWidth > 760);
    requestAnimationFrame(segUI);
  }
  function exit() {
    if (!S.active) return; S.active = false; document.body.classList.remove("game"); rail.visible = false;
    fx.position.set(0, 0, 0); fx.quaternion.identity(); const RL = getReal(); if (RL && RL.followShadow) RL.followShadow(0);
    if (savedCam) Object.assign(camG, savedCam); msg.className = "gmsg"; if (onExit) onExit();
  }
  return { get active() { return S.active; }, enter, exit, update, catchNow, canvasDown: () => { if (S.state === "down") pickUp(); else if (S.hard && air) catchNow(); }, test: { classify, idealStroke, state: () => ({ ...S, B: { x: B.x, y: B.y }, air: !!air, grind: grind && grind.type }), read: readStroke } };
}
