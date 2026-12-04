// The trick mode's screens: the trick callouts (names, points, the combo), the round's strip (time, score, goals), the how-to (a
// full-screen drawing of each gesture, for the device in the hand), the trick list (each trick's gesture, its points, a tick once landed),
// the levels, a round's intro (a bar, then 3 2 1) and its end (what you did, the points, the goals). Plain DOM; the drawings are canvases.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { SPOTS } from "./levels.js?v=16";
import { UIS, fillGlyphs, gtext, settings } from "./kit.js?v=4";
import { CITY_SPOTS, MEDAL, spotRecs } from "./spots.js?v=6";
import { mountDiagram } from "./diagram.js?v=9";

const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// every trick there is a name for: its points, and how it is done (g: the flick; grind: how it sits on the rail)
// 02.12 check against Wikipedia (Slide (skateboarding); Flip trick) and Red Bull (how to darkslide): a darkslide is ACROSS the rail, board upside down, grip tape on the rail
// (it was drawn along); the flip + shove-it pairs match (varial flip = kickflip + BS shove, hardflip = kickflip + FS shove, inward heel = heel + BS, varial heel = heel + FS, laser = heel + FS 360).
// lean: -1 left (kickflip) · 1 right (heelflip) · turn: half turns as a fraction of a full one, + anticlockwise from above (frontside), − clockwise (backside), as the game names them
export const TRICKS = [
  { n: "Ollie", p: 50, g: {} }, { n: "Kickflip", p: 150, g: { lean: -1 } }, { n: "Heelflip", p: 150, g: { lean: 1 } },
  { n: "Pop shove-it", p: 120, g: { turn: -0.5 } }, { n: "FS shove-it", p: 120, g: { turn: 0.5 } }, { n: "360 shove-it", p: 250, g: { turn: -1 } },
  { n: "Varial flip", p: 250, g: { lean: -1, turn: -0.5 } }, { n: "Hardflip", p: 250, g: { lean: -1, turn: 0.5 } },
  { n: "Inward heelflip", p: 250, g: { lean: 1, turn: -0.5 } }, { n: "Varial heelflip", p: 250, g: { lean: 1, turn: 0.5 } },
  { n: "360 flip", p: 400, g: { lean: -1, turn: -1 } }, { n: "Laser flip", p: 400, g: { lean: 1, turn: 1 } },
  { n: "Impossible", p: 300, g: { wrap: true } }, { n: "Double kickflip", p: 330, g: { lean: -1, hold: 1 } },
  { n: "50-50", p: 100, grind: { yaw: 0 } }, { n: "Nosegrind", p: 150, grind: { yaw: 0, lean: 1 } }, { n: "5-0", p: 150, grind: { yaw: 0, lean: -1 } },
  { n: "Crooked grind", p: 200, grind: { yaw: 16, lean: 1 } }, { n: "Smith grind", p: 200, grind: { yaw: 16, lean: -1 } },
  { n: "Manual", p: 20, manual: 1, g: { manual: 1 } }, { n: "Nose manual", p: 30, manual: -1, g: { manual: -1 } },      // plus points a second, and a bonus when it links to the next trick
  { n: "Boardslide", p: 150, grind: { yaw: 90 } }, { n: "Lipslide", p: 200, grind: { yaw: 90, lip: true } },
  { n: "Noseslide", p: 200, grind: { yaw: 90, at: 0.3 } }, { n: "Tailslide", p: 200, grind: { yaw: 90, at: -0.3 } }, { n: "Darkslide", p: 350, grind: { yaw: 90, dark: true } },
];
export function pointsFor(name) {
  const n = name.replace(/ out$/, ""), t = TRICKS.find((x) => x.n === n); if (t) return t.p;
  const nl = n.match(/^Nollie(?: (.+))?$/); if (nl) return Math.round((nl[1] ? pointsFor(nl[1][0].toUpperCase() + nl[1].slice(1)) : 50) * 1.2);      // a nollie (out of a nose manual): a fifth more
  const m = n.match(/^(Double|Triple|\d+×) (.+)$/); if (m) { const b = pointsFor(m[2][0].toUpperCase() + m[2].slice(1)); return Math.round(b * (m[1] === "Double" ? 2.2 : m[1] === "Triple" ? 3.5 : parseInt(m[1], 10) * 1.3)); }
  if (/half/i.test(n)) return 80; if (/flip|heel/i.test(n)) return 220; if (/shove/i.test(n)) return 160; return 100;
}

// ---- the gesture drawings. A mode: "finger" (one finger, or the mouse alone), "thumbs" (two thumbs), "keys" (mouse + keys), "pad".
// A spec: { lean, turn, wrap, hold } for a flick; { ride: true } to push and steer; { grind } for how it sits on a rail; { catch: true }.
function phases(sp) {     // the timeline: crouch, flick, the turn/flip held, the wrap, the lift, a rest
  const turnT = Math.abs(sp.turn || 0) * 0.9, holdT = sp.lean ? 0.35 + (sp.hold || 0) * 0.35 : 0;
  const air = Math.max(0.3, turnT, holdT) + (sp.wrap ? 0.35 : 0);
  const T = { crouch: 0.5, flick: 0.16, air, lift: 0.3, rest: 0.6 }; T.all = T.crouch + T.flick + T.air + T.lift + T.rest; return T;
}
function fingerAt(sp, t) {      // where one finger is (in a −1..1 box, y down), and whether it touches
  const T = phases(sp), lx = (sp.lean || 0) * 0.32, top = { x: lx, y: -0.42 };
  if (t < T.crouch) { const k = ease(t / T.crouch); return { x: 0, y: -0.05 + 0.4 * k, on: true }; }
  t -= T.crouch; if (t < T.flick) { const k = t / T.flick; return { x: lx * k, y: 0.35 + (top.y - 0.35) * k, on: true }; }
  t -= T.flick;
  if (t < T.air) {
    const turn = sp.turn || 0, tt = Math.abs(turn) * 0.9, k = tt ? clamp(t / tt) : 1;
    let p = { ...top };
    if (turn && !sp.noArc) { const R = 0.24, cx = top.x, cy = top.y + R, a = -Math.PI / 2 + (turn > 0 ? -1 : 1) * TAU * Math.abs(turn) * ease(k); p = { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }; }
    if (sp.wrap) { const w = clamp((t - (T.air - 0.35)) / 0.35); p.y += w * 0.75; }
    return { ...p, on: true };
  }
  t -= T.air; const end = fingerAt(sp, T.crouch + T.flick + T.air - 1e-4); return { x: end.x, y: end.y, on: false, lift: clamp(t / T.lift) };
}
function bodyAt(sp, t) {        // the other hand (left thumb, A/D keys, left stick): sideways while the board turns in the air
  const T = phases(sp), t0 = T.crouch + T.flick, tt = Math.abs(sp.turn || 0) * 0.9;
  if (!sp.turn || t < t0 || t > t0 + tt + 0.05) return 0;
  return (sp.turn > 0 ? -1 : 1) * ease(clamp((t - t0) / 0.12));
}
function inkStyle(c, a = 1) { return `rgba(29,29,27,${a})`; }
function drawPath(c, pts, w, s) {      // a dashed guide of the whole stroke
  c.save(); c.setLineDash([4 * s, 5 * s]); c.lineWidth = 1.2 * s; c.strokeStyle = "rgba(29,29,27,.28)"; c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); c.restore();
  const a = pts[pts.length - 2], b = pts[pts.length - 1]; if (!a || !b) return;
  const ang = Math.atan2(b.y - a.y, b.x - a.x); c.fillStyle = "rgba(29,29,27,.4)"; c.beginPath(); c.moveTo(b.x + Math.cos(ang) * 7 * s, b.y + Math.sin(ang) * 7 * s);
  c.lineTo(b.x + Math.cos(ang + 2.5) * 6 * s, b.y + Math.sin(ang + 2.5) * 6 * s); c.lineTo(b.x + Math.cos(ang - 2.5) * 6 * s, b.y + Math.sin(ang - 2.5) * 6 * s); c.fill();
}
function drawFinger(c, sp, t, box, s, kind) {      // the board hand: a dashed guide, a fading trail, the fingertip (or the cursor / the stick)
  const T = phases(sp), z = box.zoom || 1, map = (p) => ({ x: box.x + box.w / 2 + p.x * box.w * 0.42 * z * (box.h < 140 ? 0.6 : 1), y: box.y + box.h / 2 + p.y * box.h * 0.42 * z });
  if (kind === "stick") {          // a stick: its well, and the knob where the stroke is (clamped to the well)
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2, R = Math.min(box.w, box.h) * 0.3, f = fingerAt(sp, t);
    c.lineWidth = 1.5 * s; c.strokeStyle = "rgba(29,29,27,.5)"; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.stroke();
    const k = f.on ? 1 : 1 - ease(f.lift), q = { x: f.x / 0.5, y: f.y / 0.45 }, L = Math.hypot(q.x, q.y), m = L > 1 ? 1 / L : 1;
    c.fillStyle = "rgba(29,29,27,.08)"; c.beginPath(); c.arc(cx, cy, R * 0.98, 0, TAU); c.fill();
    c.fillStyle = "#1d1d1b"; c.beginPath(); c.arc(cx + q.x * m * R * 0.72 * k, cy + q.y * m * R * 0.72 * k, R * 0.36, 0, TAU); c.fill(); return;
  }
  const guide = []; for (let u = 0; u < T.crouch + T.flick + T.air; u += 0.02) guide.push(map(fingerAt(sp, u)));
  drawPath(c, guide, box.w, s);
  const tr = []; for (let u = Math.max(0, t - 0.45); u <= t; u += 0.015) { const f = fingerAt(sp, u); if (f.on) tr.push({ ...map(f), a: (u - (t - 0.45)) / 0.45 }); }
  for (let i = 1; i < tr.length; i++) { c.strokeStyle = `rgba(29,29,27,${(tr[i].a * 0.75).toFixed(3)})`; c.lineWidth = (2 + 7 * tr[i].a) * s; c.lineCap = "round"; c.beginPath(); c.moveTo(tr[i - 1].x, tr[i - 1].y); c.lineTo(tr[i].x, tr[i].y); c.stroke(); }
  const f = fingerAt(sp, t), p = map(f);
  if (!f.on) { const k = ease(f.lift); c.strokeStyle = `rgba(29,29,27,${(0.6 * (1 - k)).toFixed(3)})`; c.lineWidth = 1.5 * s; c.beginPath(); c.arc(p.x, p.y, (10 + 26 * k) * s, 0, TAU); c.stroke(); if (k > 0.9) return; }
  if (kind === "cursor") { c.save(); c.translate(p.x, p.y); c.scale(s * 1.1, s * 1.1); c.fillStyle = "#1d1d1b"; c.strokeStyle = "#fff"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 17); c.lineTo(4.5, 13); c.lineTo(8, 20); c.lineTo(10.5, 19); c.lineTo(7, 12); c.lineTo(12.5, 12); c.closePath(); c.fill(); c.stroke(); c.restore(); return; }
  c.fillStyle = f.on ? "rgba(29,29,27,.88)" : "rgba(29,29,27,.3)"; c.beginPath(); c.arc(p.x, p.y, 11 * s, 0, TAU); c.fill();
  c.strokeStyle = "rgba(29,29,27,.25)"; c.lineWidth = 1 * s; c.beginPath(); c.arc(p.x, p.y, 17 * s, 0, TAU); c.stroke();
}
function keycap(c, x, y, k, lit, s) {
  const w = 30 * s, h = 30 * s; c.lineWidth = 1.3 * s; c.strokeStyle = "#1d1d1b"; c.fillStyle = lit ? "#1d1d1b" : "#fff";
  c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, 6 * s); c.fill(); c.stroke(); c.fillStyle = lit ? "#fff" : "#1d1d1b"; c.font = `600 ${12 * s}px "JetBrains Mono", monospace`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(k, x, y + 0.5 * s);
}
function drawBody(c, sp, t, box, s, kind) {      // the body hand: the left thumb's slide, the A D keys, or the left stick
  const v = sp.ride ? rideAt(t) : { x: bodyAt(sp, t), y: 0 }, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  if (kind === "keys") { const y0 = cy + 4 * s; keycap(c, cx, y0 - 34 * s, "W", v.y < -0.3, s); keycap(c, cx - 34 * s, y0, "A", v.x < -0.3, s); keycap(c, cx, y0, "S", v.y > 0.3, s); keycap(c, cx + 34 * s, y0, "D", v.x > 0.3, s); return; }
  const R = Math.min(box.w, box.h) * 0.3;
  c.lineWidth = 1.5 * s; c.strokeStyle = kind === "stick" ? "rgba(29,29,27,.5)" : "rgba(29,29,27,.22)"; c.setLineDash(kind === "stick" ? [] : [4 * s, 5 * s]); c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.stroke(); c.setLineDash([]);
  if (kind === "stick") { c.fillStyle = "rgba(29,29,27,.08)"; c.beginPath(); c.arc(cx, cy, R * 0.98, 0, TAU); c.fill(); }
  const on = Math.abs(v.x) + Math.abs(v.y) > 0.05 || kind === "stick";
  c.fillStyle = on ? "#1d1d1b" : "rgba(29,29,27,.25)"; c.beginPath(); c.arc(cx + v.x * R * 0.72, cy + v.y * R * 0.72, kind === "stick" ? R * 0.36 : 11 * s, 0, TAU); c.fill();
}
function rideAt(t) { const u = t % 4; return u < 0.8 ? { x: 0, y: -ease(u / 0.2) } : u < 1.2 ? { x: 0, y: 0 } : u < 2.2 ? { x: -ease((u - 1.2) / 0.2), y: 0 } : u < 2.6 ? { x: 0, y: 0 } : u < 3.4 ? { x: ease((u - 2.6) / 0.2), y: 0 } : { x: 0, y: 0 }; }
function drawGrind(c, g, box, s, t) {      // seen from above: the rail, the board on it at its angle, the truck that takes it (lean)
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, L = Math.min(box.w * 0.78, box.h * ((g.yaw || 0) > 45 ? 0.82 : 1.5)), W = L * 0.26;
  c.strokeStyle = "#1d1d1b"; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(box.x + box.w * 0.06, cy); c.lineTo(box.x + box.w * 0.94, cy); c.stroke();
  c.save(); const slide = Math.sin(t * 1.4) * box.w * 0.08; c.translate(cx + slide, cy + (g.at || 0) * L * 0.9); c.rotate(-((g.yaw || 0) * Math.PI) / 180 * (g.lip ? -1 : 1));
  c.fillStyle = g.dark ? "rgba(29,29,27,.85)" : "rgba(255,255,255,.9)"; c.strokeStyle = "#1d1d1b"; c.lineWidth = 1.5 * s; c.beginPath(); c.roundRect(-L / 2, -W / 2, L, W, W / 2); c.fill(); c.stroke();
  for (const sx of [-0.3, 0.3]) { const hot = g.lean && Math.sign(g.lean) === Math.sign(sx); c.fillStyle = hot ? "#1d1d1b" : g.dark ? "rgba(255,255,255,.5)" : "rgba(29,29,27,.25)"; c.fillRect(sx * L - 3 * s, -W * 0.36, 6 * s, W * 0.72); }
  c.fillStyle = g.dark ? "#fff" : "rgba(29,29,27,.55)"; c.font = `500 ${9 * s}px "JetBrains Mono", monospace`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("NOSE →", L * 0.32, 0);
  c.restore();
}
// one drawing on a canvas: the board hand on the right (or alone), the body hand on the left (two-handed modes)
function drawManual(c, sp, t, w, h, s, mode) {
  const d = sp.manual, u = t % 4, k = ease(clamp(u / 0.6)) * (u < 3.4 ? 1 : 1 - ease((u - 3.4) / 0.4)), band = 0.55 + 0.14 * Math.sin(t * 0.8), pos = band + 0.08 * Math.sin(t * 2.3);
  const pad = mode === "pad", sk = pad && settings.get("pad") !== "classic", cx = pad ? (sk ? w * 0.75 : w * 0.25) : w * 0.5, cy = h * 0.42, R = Math.min(w, h) * 0.26;
  if (pad) {      // the stick held half way back (or forward), the knob wobbling round the band: the right one (skate.) or the left one (Classic)
    c.lineWidth = 1.5 * s; c.strokeStyle = "rgba(29,29,27,.5)"; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.stroke(); c.fillStyle = "rgba(29,29,27,.08)"; c.beginPath(); c.arc(cx, cy, R * 0.98, 0, TAU); c.fill();
    c.fillStyle = "#1d1d1b"; c.beginPath(); c.arc(cx, cy + d * R * 0.72 * pos * k, R * 0.36, 0, TAU); c.fill();
    c.fillStyle = "rgba(29,29,27,.45)"; c.font = `500 ${9 * s}px "JetBrains Mono", monospace`; c.textAlign = "center"; c.fillText(sk ? "RIGHT STICK" : "LEFT STICK", cx, h - 10 * s);
  } else {      // a finger (or the mouse) pulled slowly down (up) and held, wobbling round the band
    const y0 = cy - d * R * 0.6, yp = y0 + d * R * 1.4 * pos * k;
    c.save(); c.setLineDash([4 * s, 5 * s]); c.lineWidth = 1.2 * s; c.strokeStyle = "rgba(29,29,27,.28)"; c.beginPath(); c.moveTo(cx, y0); c.lineTo(cx, y0 + d * R * 1.4); c.stroke(); c.restore();
    c.fillStyle = "rgba(29,29,27,.88)"; c.beginPath(); c.arc(cx, yp, 11 * s, 0, TAU); c.fill(); c.strokeStyle = "rgba(29,29,27,.25)"; c.lineWidth = 1 * s; c.beginPath(); c.arc(cx, yp, 17 * s, 0, TAU); c.stroke();
  }
  // the balance meter, as in the game: a rule, the band, the tick
  const mx = pad ? w * 0.55 : w * 0.15, mw = pad ? w * 0.38 : w * 0.7, my = pad ? cy : h - 18 * s, bw = 0.2;
  c.strokeStyle = "rgba(29,29,27,.25)"; c.lineWidth = 1; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + mw, my); c.stroke();
  c.strokeStyle = "rgba(29,29,27,.55)"; c.lineWidth = 1 * s; c.beginPath(); c.roundRect(mx + mw * (band - bw), my - 5 * s, mw * bw * 2, 10 * s, 4 * s); c.stroke();
  c.fillStyle = "#1d1d1b"; c.fillRect(mx + mw * pos * k - 1, my - 7 * s, 2, 14 * s);
}
function drawSpec(cv, sp, mode, t) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); const s = clamp(Math.min(w, h) / 260, 0.55, 1.6);
  if (sp.grind) { drawGrind(c, sp.grind, { x: 0, y: 0, w, h }, s, t); return; }
  if (sp.manual) { drawManual(c, sp, t, w, h, s, mode); return; }
  const T = phases(sp), u = sp.ride ? t : t % T.all, two = mode !== "finger" && mode !== "mouse";
  const zm = h < 140 ? 1.9 : 1, right = two ? { x: w * 0.5, y: 0, w: w * 0.5, h, zoom: zm } : { x: 0, y: 0, w, h, zoom: zm }, left = { x: 0, y: 0, w: w * 0.5, h };
  if (sp.ride) { drawBody(c, sp, u, mode === "finger" || mode === "mouse" ? { x: 0, y: 0, w, h } : left, s, mode === "pad" ? "stick" : mode === "keys" || mode === "mouse" ? "keys" : "thumb"); if (mode === "pad") { const bx = w * 0.75, by = h * 0.5; c.lineWidth = 1.3 * s; c.strokeStyle = "#1d1d1b"; c.fillStyle = (u % 4) < 0.8 ? "#1d1d1b" : "#fff"; c.beginPath(); c.arc(bx, by, 16 * s, 0, TAU); c.fill(); c.stroke(); c.fillStyle = (u % 4) < 0.8 ? "#fff" : "#1d1d1b"; c.font = `600 ${12 * s}px "JetBrains Mono", monospace`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("A", bx, by + 0.5 * s); } return; }
  drawFinger(c, two ? { ...sp, noArc: true } : sp, u, right, s, mode === "pad" ? "stick" : mode === "keys" || mode === "mouse" ? "cursor" : "finger");
  if (two) {
    drawBody(c, sp, u, left, s, mode === "pad" ? "stick" : mode === "keys" ? "keys" : "thumb");
    c.strokeStyle = "rgba(29,29,27,.12)"; c.lineWidth = 1; c.beginPath(); c.moveTo(w / 2, h * 0.12); c.lineTo(w / 2, h * 0.88); c.stroke();
    c.fillStyle = "rgba(29,29,27,.45)"; c.font = `500 ${9 * s}px "JetBrains Mono", monospace`; c.textAlign = "center";
    c.fillText(mode === "pad" ? "LEFT STICK" : mode === "keys" ? "KEYS" : "LEFT THUMB", w * 0.25, h - 10 * s); c.fillText(mode === "pad" ? "RIGHT STICK" : mode === "keys" ? "MOUSE" : "RIGHT THUMB", w * 0.75, h - 10 * s);
  }
}

// ---- the board as the trick makes it move: OUR board (the loaded skateboard, as configured: its grip, graphic, trucks and wheels), seen at three quarters.
// One small renderer draws every window in turn (copied into each canvas), on the same timeline as the gesture next to it.
// Axes as in the game: the long axis is x (the nose at +x), up is y, the rider's chest side is +z (a regular stance). Flips turn about x
// (a kickflip: + , the toe edge goes down and away), spins about y (+ is anticlockwise from above, so a BACKSIDE turn, clockwise for a regular rider, is −),
// the impossible wraps about z through the back foot.
let PV = null, pvGetBoard = null;
const RAIL_TOP = 0.3, rad = (d) => (d * Math.PI) / 180;
function pvBoard() {      // the board as it is now, copied mesh by mesh (the same geometry and materials as the game's own, each placed relative to the root)
  const { root, LIST } = pvGetBoard(); root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), g = new THREE.Group(), geo = { deck: new THREE.Box3(), all: new THREE.Box3(), axleY: null, T: 0.27 }, dk = new THREE.Box3();
  const axles = [];
  for (const i of LIST) {
    if (!i.obj.visible || i.hidden) continue;
    const wheel = i.key === "wheel" || i.key === "wheel_conical", mat = wheel ? (i.realWheel || i.obj.material) : (i.realMat || i.obj.material);
    const m = new THREE.Mesh(i.obj.geometry, mat); m.matrixAutoUpdate = false; m.matrix.copy(inv).multiply(i.obj.matrixWorld); m.matrixWorld.copy(m.matrix); g.add(m);
    const b = new THREE.Box3().setFromObject(m); geo.all.union(b);
    if (i.key === "deck" || i.key === "grip") geo.deck.union(b); if (i.key === "deck") dk.union(b);
    if (i.key === "axle") { const c = i.cLocal.clone().applyMatrix4(m.matrix); axles.push(c); }
  }
  geo.axleY = axles.length ? axles.reduce((s, c) => s + c.y, 0) / axles.length : -0.068; geo.T = axles.length ? Math.max(...axles.map((c) => Math.abs(c.x))) : 0.27;
  geo.deckMin = dk.isEmpty() ? geo.deck.min.y : dk.min.y; geo.gripTop = geo.deck.max.y; geo.wheelMin = geo.all.min.y; geo.D = (geo.deck.max.x - geo.deck.min.x) / 2;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 14, 10), new THREE.MeshBasicMaterial({ color: "#f07d2c" })); nose.position.set(geo.deck.max.x - 0.03, geo.gripTop + 0.006, 0); g.add(nose);      // the nose, marked
  g.userData.geo = geo; return g;
}
function pvInit() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(360, 240, false); r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1.5, 0.01, 20);
  try { const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.9; } catch (_) {}
  scene.add(new THREE.HemisphereLight("#ffffff", "#9a968e", 0.6)); const dl = new THREE.DirectionalLight("#ffffff", 1.6); dl.position.set(1.2, 2.2, 1.4); scene.add(dl);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.14, depthWrite: false })); shadow.scale.set(0.85, 1, 0.26);
  const railM = new THREE.MeshStandardMaterial({ color: "#b8bcc2", metalness: 0.7, roughness: 0.35 });
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.7, 14).rotateZ(Math.PI / 2), railM); rail.position.y = RAIL_TOP - 0.012;
  scene.add(shadow, rail); PV = { r, scene, cam, board: null, shadow, rail, built: 0 }; return PV;
}
function pvEnsureBoard(P) {      // rebuilt whenever a list opens: the board may have been changed in the configurator since
  if (P.board && P.built === pvGen) return; if (P.board) P.scene.remove(P.board);
  P.board = pvBoard(); P.geo = P.board.userData.geo; P.scene.add(P.board); P.built = pvGen;
}
let pvGen = 1;
function boardAt(sp, t) {        // the board's pose at time t of the gesture's loop: crouch, pop, the flip/turn/wrap while held, caught, down
  const T = phases(sp), tk = T.crouch + T.flick * 0.6, tl = tk + T.air + T.lift * 0.6, base = 0;
  const pose = { y: base, roll: 0, yaw: 0, pitch: 0, wrapK: 0 };
  if (t < T.crouch) { pose.y = base - 0.01 * ease(t / T.crouch); return pose; }
  if (t < tk) { pose.pitch = 0.3 * ease((t - T.crouch) / (tk - T.crouch)); return pose; }
  if (t < tl) {
    const u = (t - tk) / (tl - tk), k = ease(clamp(u / 0.78));
    pose.y = base + (sp.wrap ? 0.5 : 0.36) * 4 * u * (1 - u);
    pose.pitch = 0.3 * (1 - clamp(u / 0.25)) * (sp.wrap ? 0 : 1);
    pose.wrapK = sp.wrap ? k : 0;
    pose.roll = sp.lean ? -sp.lean * TAU * (1 + (sp.hold || 0)) * k : 0;        /* a kickflip (lean −1) turns +x: the toe edge goes down and away */
    pose.yaw = (sp.turn || 0) * TAU * k;                                         /* turn > 0 is anticlockwise from above (+y): frontside; backside is − */
    return pose;
  }
  const d = clamp((t - tl) / 0.2); pose.y = base - 0.012 * Math.sin(d * Math.PI); return pose;
}
function grindPose(P, g, t) {      // the board on the rail: seated by the part that really touches it (the axles, the deck's underside, the grip), sliding along
  const G = P.geo, slide = (((t * 0.2) % 1) - 0.5) * 0.4, yaw = rad(g.yaw || 0) * (g.lip ? -1 : 1), across = (g.yaw || 0) >= 80;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(g.dark ? Math.PI : 0, yaw, (g.lean && !across ? -g.lean * 0.13 : 0) + (g.at ? (g.at > 0 ? -0.16 : 0.16) * (g.dark ? -1 : 1) : 0), "YXZ"));
  let c, h;
  if (!across) { c = new THREE.Vector3(g.lean ? Math.sign(g.lean) * G.T : 0, g.dark ? G.gripTop : G.axleY, 0); h = g.dark ? 0.004 : 0.012; }
  else { const s = g.at ? Math.sign(g.at) * (G.T + G.D) / 2 : 0; c = new THREE.Vector3(s, g.dark ? G.gripTop : G.deckMin, 0); h = 0.004; }
  const cw = c.clone().applyQuaternion(q);
  return { q, pos: new THREE.Vector3(slide - cw.x, RAIL_TOP + h - cw.y, -cw.z) };
}
function drawBoard(cv, sp, t) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const P = PV || pvInit(); pvEnsureBoard(P); const B = P.board, G = P.geo;
  P.rail.visible = !!sp.grind; P.shadow.visible = !sp.grind;
  if (sp.grind) {
    P.cam.position.set(0.98, 0.74, 1.47); P.cam.lookAt(0, RAIL_TOP - 0.03, 0);
    const gp = grindPose(P, sp.grind, t); B.position.copy(gp.pos); B.quaternion.copy(gp.q);
  } else {
    if (sp.wrap) { P.cam.position.set(1.25, 0.9, 2.1); P.cam.lookAt(0, 0.4, 0); } else { P.cam.position.set(0.95, 0.6, 1.36); P.cam.lookAt(0, 0.2, 0); }
    if (sp.manual) {      // a manual: pitched onto the back (front) wheels about their axle, rocking round the balance
      const pitch = sp.manual * (0.15 + 0.05 * Math.sin(t * 2.3)) * ease(clamp((t % 4) / 0.6)), rest = -G.wheelMin, ax = -sp.manual * G.T;
      const qm = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch), piv = new THREE.Vector3(ax, -rest, 0);
      B.quaternion.copy(qm); B.position.set(0, rest, 0).add(piv.clone().sub(piv.clone().applyQuaternion(qm))); P.shadow.position.set(0, 0.001, 0); P.shadow.scale.set(0.85, 1, 0.26); P.shadow.material.opacity = 0.12;
      P.r.render(P.scene, P.cam); const c2 = cv.getContext("2d"); c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, cv.width, cv.height);
      const src = P.r.domElement, ar = src.width / src.height, fw = Math.min(cv.width, cv.height * ar), fh = fw / ar; c2.drawImage(src, (cv.width - fw) / 2, (cv.height - fh) / 2, fw, fh); return; }
    const T = phases(sp), u = t % T.all, q = boardAt(sp, u), rest = -G.wheelMin;
    const qr = new THREE.Quaternion().setFromEuler(new THREE.Euler(q.roll, q.yaw, q.pitch, "YXZ"));
    if (q.wrapK) {         // the impossible: the board wraps end over end round the back foot (a pivot over the back truck)
      const pv = new THREE.Vector3(-G.T, 0.02, 0), a = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), TAU * q.wrapK), pw = new THREE.Vector3(-G.T, rest + q.y, 0);
      B.quaternion.copy(a); B.position.copy(pw).sub(pv.clone().applyQuaternion(a));
    } else { B.quaternion.copy(qr); B.position.set(0, rest + q.y, 0); }
    P.shadow.position.set(0, 0.001, 0); const s = 1 + q.y * 1.4; P.shadow.scale.set(0.85 * s, 1, 0.26 * s); P.shadow.material.opacity = 0.12 / (s * s);
  }
  P.r.render(P.scene, P.cam); const c = cv.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
  const src = P.r.domElement, ar = src.width / src.height, cw = cv.width, ch = cv.height, fw = Math.min(cw, ch * ar), fh = fw / ar; c.drawImage(src, (cw - fw) / 2, (ch - fh) / 2, fw, fh);
}

// ---- the how-to: one page per move, the words for each device
const MODES = { finger: "Touch · 1 hand", thumbs: "Touch · 2 hands", mouse: "Mouse", keys: "Mouse + keys", pad: "Pad" };
export const STEPS = [
  { k: "Ride", sp: { ride: true }, say: { finger: "One finger only does tricks: switch to 2 hands to push and steer.", thumbs: "Left thumb: up pushes, sideways steers, down brakes.", mouse: "{key:W} pushes · {key:A} {key:D} steer · {key:S} brakes.", keys: "{key:W} pushes · {key:A} {key:D} steer · {key:S} brakes.", pad: "{pad:a} pushes (tap: one push, hold: keep pushing) · {pad:ls} sideways steers · {pad:lt} brakes." } },
  { k: "Pop", sp: {}, say: { finger: "Pull down, then flick up fast. Deeper and faster goes higher.", thumbs: "Right thumb: pull down, flick up fast.", mouse: "Drag down, then flick up fast.", keys: "Mouse: drag down, then flick up fast.", pad: "{pad:rs}: pull down, flick up." } },
  { k: "Flip", sp: { lean: -1 }, say: { finger: "Lean the flick: left is a kickflip, right a heelflip. It keeps flipping while you hold.", thumbs: "Lean the right thumb's flick: left kickflip, right heelflip. Hold to keep flipping.", mouse: "Lean the flick: left kickflip, right heelflip.", keys: "Lean the mouse flick: left kickflip, right heelflip.", pad: "Flick {pad:rs} up-left (kickflip) or up-right (heelflip)." } },
  { k: "Spin", sp: { turn: 0.5 }, say: { finger: "After the flick, circle: as far as you turn. Clockwise is backside.", thumbs: "Left thumb sideways in the air: it turns while held. Right is backside.", mouse: "After the flick, circle the mouse: as far as you turn.", keys: "Hold {key:A} or {key:D} in the air: it turns while held. {key:D} is backside.", pad: "{pad:ls} sideways in the air: it turns while held." } },
  { k: "Wrap", sp: { wrap: true }, say: { finger: "Flick up, then drag straight back down: an impossible.", thumbs: "Right thumb: flick up, then drag back down.", mouse: "Flick up, then drag back down.", keys: "Mouse: flick up, then drag back down.", pad: "{pad:rs}: flick up, then pull it down." } },
  { k: "Catch", sp: { lean: -1 }, say: { finger: "Lift your finger when the board has come round.", thumbs: "Let go of both thumbs when it has come round.", mouse: "Let go of the button when it has come round.", keys: "Let go of the button and the keys.", pad: "Let both sticks go back to the middle." } },
  { k: "Manual", sp: { manual: 1 }, say: { finger: "Rolling: drag down slowly and hold it there: a manual, on the back wheels (drag up: a nose manual). Keep it in the band. Flick up from it into any trick (out of a nose manual: a nollie); it works up a bank too.", thumbs: "Right thumb, rolling: drag down slowly and hold: a manual (up: a nose manual). Keep it in the band; flick up to pop out.", mouse: "Rolling: drag down slowly and hold the button: a manual (drag up: a nose manual). Keep it in the band; flick up to pop out.", keys: "Rolling: drag the mouse down slowly and hold: a manual (up: a nose manual). Keep it in the band; flick up to pop out.", get pad() { return settings.get("pad") === "classic" ? "Rolling: hold {pad:ls} back for a manual, forward for a nose manual, in the band; flick {pad:rs} while holding it to pop out into any trick (a nollie out of a nose manual). Land with the stick held and the combo goes on." : "Rolling: pull {pad:rs} half way down and hold it: a manual (half way up: a nose manual). Keep it in the band; from there flick it up to pop out into any trick (a nollie out of a nose manual). Land with the stick held half way and the combo goes on."; } } },
  { k: "Grind", sp: { grind: { yaw: 0, lean: 1 } }, say: { finger: "Land on a rail or a ledge along it for a 50-50, across it for a slide. A curb's edge works too.", thumbs: "Landing on a rail: hold the left thumb up for the front truck, down for the back one.", mouse: "Land along a rail (50-50) or across it (slide).", keys: "Landing on a rail: hold {key:W} for the front truck, {key:S} for the back.", pad: "Landing on a rail: {pad:rs} up for the front truck, down for the back." } },
];

// the words for Flip and Catch follow the flip mode (FLIP-RESEARCH.md): in momentum and auto the board turns on by itself after the flick
const FREE_FLIP = { finger: "Lean the flick: left is a kickflip, right a heelflip. It keeps flipping by itself; a harder flick turns it faster.", thumbs: "Lean the right thumb's flick: left kickflip, right heelflip. It keeps flipping by itself.", mouse: "Lean the flick: left kickflip, right heelflip. It keeps flipping by itself.", keys: "Lean the mouse flick: left kickflip, right heelflip. It keeps flipping by itself.", pad: "Flick {pad:rs} up-left (kickflip) or up-right (heelflip). It keeps flipping by itself." };
const SAY_FREE = {
  momentum: { Flip: FREE_FLIP, Catch: { finger: "Tap when it has come round, or keep the finger down and lift it then. A turn later is a double; no catch is a bail.", thumbs: "Tap the right side when it has come round, or let go if you held on. A turn later is a double.", mouse: "Click when it has come round, or let go of the button if you held it.", keys: "Click or press {key:Space} when it has come round.", pad: "Push {pad:rs} again or press {pad:a} when it has come round." } },
  auto: { Flip: FREE_FLIP, Catch: { finger: "It catches itself at the next whole turn. Keep the finger down to let it go round again (a double).", thumbs: "It catches itself at the next whole turn. Keep holding to let it go round again.", mouse: "It catches itself at the next whole turn. Keep the button down to let it go round again.", keys: "It catches itself at the next whole turn. Keep the button down to let it go round again.", pad: "It catches itself at the next whole turn. Keep {pad:rs} out to let it go round again." } },
};
export const sayOf = (st, m) => { const f = SAY_FREE[UIS.flip]; return (f && f[st.k] && f[st.k][m]) || st.say[m]; };
export function createGameUI({ sheet, getDev, getBoard, onPickLevel, onFreeRide, onPickSpot, onOffer, onHow, onMapPreview, onMapClose, onRideHere, mapRect }) {
  pvGetBoard = getBoard;
  const el = (cls, html = "", tag = "div") => { const d = document.createElement(tag); d.className = cls; d.innerHTML = html; return d; };

  // ---- the callouts: each trick drops in as a tag; the combo's sum under them; landing stamps it, a bail strikes it
  const call = el("gcall", `<div class="gc-chain"></div><div class="gc-sum"><b class="gc-pts">0</b><i class="gc-x"></i></div><div class="gc-stamp"></div>`);
  let callT = 0, live = false;
  const chainEl = call.querySelector(".gc-chain");
  function trick(name, pts, total, n, grind) {
    clearTimeout(callT); if (!live) { chainEl.innerHTML = ""; call.className = "gcall on"; live = true; }
    chainEl.querySelectorAll(".gc-t.now").forEach((t) => t.classList.remove("now"));
    const t = el("gc-t now" + (grind ? " gr" : ""), `<span>${esc(name)}</span><em>+${fmt(pts)}</em>`); t.style.setProperty("--r", ((Math.random() - 0.5) * 4).toFixed(2) + "deg"); chainEl.append(t);
    while (chainEl.children.length > 6) chainEl.firstChild.remove();
    sum(total, n);
  }
  function grindTick(pts, total, n) { const t = chainEl.querySelector(".gc-t.now em"); if (t) t.textContent = "+" + fmt(pts); sum(total, n); }
  function sum(total, n) { call.querySelector(".gc-pts").textContent = fmt(total); call.querySelector(".gc-x").textContent = n > 1 ? "× " + n : ""; }
  function bank(got, clean, cm) {
    if (!live) { chainEl.innerHTML = ""; call.className = "gcall on"; }
    const st = call.querySelector(".gc-stamp"); st.innerHTML = `<b>${clean ? "Clean" : "Sketchy"}</b><span>+${fmt(got)}</span>${cm ? `<i class="gc-dim"><s></s>${cm} cm<s></s></i>` : ""}`;
    call.className = "gcall on bank " + (clean ? "clean" : "sketchy"); live = false; clearTimeout(callT); callT = setTimeout(() => { call.className = "gcall"; }, 1700);
  }
  function bail(why) { if (navigator.vibrate) try { navigator.vibrate([18, 40, 18]); } catch (_) {} if (!live && !chainEl.children.length) return; call.querySelector(".gc-stamp").innerHTML = `<b>Bail</b><span>${esc(why || "")}</span>`; call.className = "gcall on bail"; live = false; clearTimeout(callT); callT = setTimeout(() => { call.className = "gcall"; }, 1500); }
  function clear() { live = false; clearTimeout(callT); call.className = "gcall"; chainEl.innerHTML = ""; }

  // ---- the round's strip: name, time, score, the goals
  const strip = el("grun", `<div class="gr-top"><b class="gr-name"></b><span class="gr-time"></span><span class="gr-score"></span></div><p class="gr-line" hidden></p><ol class="gr-goals"></ol><button type="button" class="gr-how" hidden>Show how <span class="gr-hk"></span></button>`);
  const howBtn = strip.querySelector(".gr-how"), howKey = () => { howBtn.querySelector(".gr-hk").innerHTML = UIS.dev === "touch" ? "" : fillGlyphs(UIS.dev === "pad" ? "{pad:lb}" : "{key:H}"); };
  howBtn.addEventListener("pointerdown", (e) => e.stopPropagation()); howBtn.addEventListener("click", (e) => { e.stopPropagation(); howBtn.blur(); if (onHow) onHow(); }); UIS.on("dev", howKey);
  function lineTick(i, n) { const e = strip.querySelector(".gr-line"); e.hidden = false; e.innerHTML = `<b>${i}</b> / ${n} gates`; e.classList.remove("just"); void e.offsetWidth; if (i) e.classList.add("just"); }
  function runShow(spot, lv) { strip.querySelector(".gr-line").hidden = true; howBtn.hidden = !(lv.how && lv.how.length); howKey(); strip.querySelector(".gr-name").textContent = `${spot.name} · ${lv.name}`; strip.querySelector(".gr-goals").innerHTML = lv.goals.map((g) => `<li>${esc(g.t)}</li>`).join(""); strip.classList.add("on"); }
  function runTick(left, score) { const s = Math.max(0, Math.ceil(left)); const te = strip.querySelector(".gr-time"); te.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; te.classList.toggle("low", s <= 10); strip.querySelector(".gr-score").textContent = fmt(score); }
  function goal(i, done) { const li = strip.querySelectorAll(".gr-goals li")[i]; if (li && done && !li.classList.contains("ok")) { li.classList.add("ok", "just"); setTimeout(() => li.classList.remove("just"), 900); } }
  const runHide = () => strip.classList.remove("on");

  // ---- the full-screen layer: the how-to, the trick list, the levels, a round's intro and its end
  const ov = el("gov", `<div class="gov-card"><button type="button" class="ix gov-x" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="gov-in"></div></div>`);
  const inner = ov.querySelector(".gov-in"); let ovKind = null, raf = 0, canv = [], onClose = null;
  ov.querySelector(".gov-x").onclick = () => close();
  ov.addEventListener("pointerdown", (e) => { if (e.target === ov && ovKind !== "intro") close(); });
  let outT = 0;
  function open(kind, html, closeCb, look) { clearTimeout(outT); cancelAnimationFrame(raf); canv = []; ovKind = kind; onClose = closeCb || null; inner.innerHTML = html; ov.className = "gov on " + kind + (look ? " " + look : ""); loop(); }
  // closing: the card slides down and fades with the board's ease (0.24 s), then the layer goes; a new card opened meanwhile takes over at once
  function close() { if (!ovKind) return; const cb = onClose; ovKind = null; onClose = null; cancelAnimationFrame(raf); canv = [];
    if (ov.classList.contains("rs") || ov.classList.contains("how")) { ov.classList.add("out"); clearTimeout(outT); outT = setTimeout(() => { if (!ovKind) ov.className = "gov"; }, 240); } else ov.className = "gov";
    if (cb) cb(); }
  let fN = 0;
  function loop() { const t = performance.now() / 1000; fN++; const many = canv.length > 6;
    for (const k of canv) { if (!k.cv.isConnected) continue; if (k.board) { if (!many || fN % 2 === 0) drawBoard(k.cv, k.sp, t - k.t0); } else drawSpec(k.cv, k.sp, k.mode(), t - k.t0); }
    raf = requestAnimationFrame(loop); }
  const modeOf = () => { const d = getDev(); return d.dev === "pad" ? "pad" : d.dev === "touch" ? (d.ctl === "two" ? "thumbs" : "finger") : d.ctl === "two" ? "keys" : "mouse"; };
  let tutMode = null, page = 0;
  const tabs = (cur) => `<div class="gov-tabs" role="tablist">${Object.entries(MODES).map(([k, v]) => `<button type="button" role="tab" data-m="${k}" aria-selected="${k === cur}">${v}</button>`).join("")}</div>`;
  function bindTabs(redraw) { inner.querySelectorAll(".gov-tabs button").forEach((b) => b.onclick = () => { tutMode = b.dataset.m; redraw(); }); }
  function tut(p = 0) {
    page = p; pvGen++; const m = tutMode || modeOf(), st = STEPS[page];
    open("tut", `<p class="gov-k">How to ride · ${page + 1}/${STEPS.length}</p>${tabs(m)}
      <div class="gov-stage"><canvas class="gov-cv"></canvas><figure class="gov-pv"${st.sp.ride || st.sp.catch ? ' hidden' : ""}><canvas></canvas><figcaption>On the board</figcaption></figure></div>
      <h2 class="gov-h">${st.k}</h2><p class="gov-p">${fillGlyphs(esc(sayOf(st, m)))}</p>
      <div class="gov-nav"><button type="button" class="gbtn2" data-a="prev"${page ? "" : " disabled"}>Back</button><div class="gov-dots">${STEPS.map((s, i) => `<i class="${i === page ? "on" : ""}"></i>`).join("")}</div>
      ${page < STEPS.length - 1 ? `<button type="button" class="gbtn2 pri" data-a="next">Next</button>` : `<button type="button" class="gbtn2 pri" data-a="done">Ride</button>`}</div>
      <button type="button" class="gov-link" data-a="list">All the tricks →</button> <button type="button" class="gov-link" data-a="map">Controls diagram →</button>`);
    { const t0 = performance.now() / 1000; canv.push({ cv: inner.querySelector(".gov-cv"), sp: st.sp, mode: () => tutMode || modeOf(), t0 });
      if (!st.sp.ride) canv.push({ cv: inner.querySelector(".gov-pv canvas"), sp: st.sp, board: true, t0 }); }
    bindTabs(() => tut(page));
    inner.querySelector("[data-a=prev]").onclick = () => tut(Math.max(0, page - 1));
    const nx = inner.querySelector("[data-a=next]"); if (nx) nx.onclick = () => tut(page + 1);
    const dn = inner.querySelector("[data-a=done]"); if (dn) dn.onclick = () => close();
    inner.querySelector("[data-a=list]").onclick = () => book();
    inner.querySelector("[data-a=map]").onclick = () => map();
    try { localStorage.setItem("skate.game.tut", "1"); } catch (_) {}
  }
  // the controls diagram: the pad (or the keys and the mouse, a phone) in thin lines; press a real button and it lights
  const DG = { finger: "t1", thumbs: "t2", mouse: "mk", keys: "mk", pad: "pad" };
  function map() {
    const m = tutMode || modeOf();
    open("map", `<p class="gov-k">Controls diagram</p>${tabs(m)}<div class="gov-dg"></div><button type="button" class="gov-link" data-a="tut">← How to ride</button>`);
    mountDiagram(inner.querySelector(".gov-dg"), () => DG[tutMode || modeOf()]);
    bindTabs(map); inner.querySelector("[data-a=tut]").onclick = () => tut(0);
  }
  const landed = (() => { try { return new Set(JSON.parse(localStorage.getItem("skate.game.landed") || "[]")); } catch (_) { return new Set(); } })();
  function markLanded(name) { const n = name.replace(/ out$/, ""); if (!TRICKS.some((x) => x.n === n) || landed.has(n)) return; landed.add(n); try { localStorage.setItem("skate.game.landed", JSON.stringify([...landed])); } catch (_) {} }
  function book() {
    pvGen++;
    const m = tutMode || modeOf(), row = (x) => `<li class="${landed.has(x.n) ? "ok" : ""}"><div class="gov-pair"><canvas class="g"></canvas><canvas class="b"></canvas></div><b>${esc(x.n)}</b><em>${fmt(x.p)}</em><i aria-label="${landed.has(x.n) ? "landed" : "not yet"}">${landed.has(x.n) ? "✓" : ""}</i></li>`;
    const fl = TRICKS.filter((x) => !x.grind && !x.manual), gr = TRICKS.filter((x) => x.grind), mn = TRICKS.filter((x) => x.manual);
    open("book", `<p class="gov-k">Trick list · ${[...landed].length}/${TRICKS.length} landed</p>${tabs(m)}
      <h3 class="gov-sub">Flips and spins</h3><ul class="gov-list">${fl.map(row).join("")}</ul><h3 class="gov-sub">Manuals <span>points a second · land into one to keep the combo going · pop out of it into any trick (out of a nose manual: a nollie)</span></h3><ul class="gov-list">${mn.map(row).join("")}</ul><h3 class="gov-sub">Grinds and slides <span>the rail runs left to right · the nose is the orange dot</span></h3><ul class="gov-list">${gr.map(row).join("")}</ul>
      <button type="button" class="gov-link" data-a="tut">← How to ride</button>`);
    const items = inner.querySelectorAll(".gov-list li"), all = [...fl, ...mn, ...gr];
    items.forEach((li, i) => { const sp = all[i].grind ? { grind: all[i].grind } : all[i].g, t0 = performance.now() / 1000 - i * 0.37;
      if (!all[i].grind) canv.push({ cv: li.querySelector("canvas.g"), sp, mode: () => tutMode || modeOf(), t0 }); else li.querySelector("canvas.g").remove();
      canv.push({ cv: li.querySelector("canvas.b"), sp, board: true, t0 }); });
    bindTabs(book); inner.querySelector("[data-a=tut]").onclick = () => tut(0);
  }
  // Show how (during a spot's run; the run's clock stands while it is open): the goal, the line to take, and each trick the goal needs, as in the
  // trick list: the gesture for the device in the hand (a grind: its sketch from above) next to the board doing it, and the how-to's words for it
  const STEP_OF = (n) => { const t = TRICKS.find((x) => x.n === n); return !t ? "Pop" : t.manual ? "Manual" : t.grind ? "Grind" : t.g.wrap ? "Wrap" : t.g.lean ? "Flip" : t.g.turn ? "Spin" : "Pop"; };
  function how(z) {
    pvGen++;
    const m = tutMode || modeOf(), list = (z.how || ["Ollie"]).map((n) => TRICKS.find((x) => x.n === n)).filter(Boolean), d = UIS.dev;
    const row = (x) => { const st = STEPS.find((q) => q.k === STEP_OF(x.n)); return `<li><div class="gov-pair"><canvas class="g"></canvas><canvas class="b"></canvas></div><b>${esc(x.n)}</b><em>${fmt(x.p)}</em><p class="gh-say">${st ? fillGlyphs(esc(sayOf(st, m))) : ""}</p></li>`; };
    open("how", `<p class="gov-k">Show how · ${esc(z.label || "spot " + z.n)} · the clock waits</p><h2 class="gov-h">${esc(z.goal.t)}</h2>${z.tip ? `<p class="gov-p">${esc(z.tip)}</p>` : ""}${z.steps ? `<ol class="gh-steps">${z.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}${tabs(m)}
      <ul class="gov-list gh-list">${list.map(row).join("")}</ul>
      <div class="gov-nav gh-nav"><button type="button" class="gbtn2 pri" data-a="back">Back to the run${d === "touch" ? "" : " " + fillGlyphs(d === "pad" ? "{pad:lb}" : "{key:H}")}</button></div>`);
    inner.querySelectorAll(".gh-list li").forEach((li, i) => { const x = list[i], sp = x.grind ? { grind: x.grind } : x.g, t0 = performance.now() / 1000 - i * 0.37;
      canv.push({ cv: li.querySelector("canvas.g"), sp, mode: () => tutMode || modeOf(), t0 }); canv.push({ cv: li.querySelector("canvas.b"), sp, board: true, t0 }); });
    bindTabs(() => how(z)); inner.querySelector("[data-a=back]").onclick = () => close();
  }
  // levels: the spots, three rounds each; stars from the goals, the best score
  const prog = () => { try { return JSON.parse(localStorage.getItem("skate.game.levels") || "{}"); } catch (_) { return {}; } };
  function saveProg(id, stars, score) { const p = prog(), o = p[id] || { stars: 0, best: 0 }; p[id] = { stars: Math.max(o.stars, stars), best: Math.max(o.best, score) }; try { localStorage.setItem("skate.game.levels", JSON.stringify(p)); } catch (_) {} }
  function levels() {
    const p = prog(), rec = spotRecs(), two = (n) => String(n).padStart(2, "0");
    const dots = (n) => [0, 1, 2].map((k) => `<i class="${k < n ? "on" : ""}"></i>`).join("");
    const rounds = (s) => `<ul class="gl-rows">${s.levels.map((l, i) => { const r = p[l.id] || { stars: 0, best: 0 }, open = !s.soon;
      return `<li><button type="button" class="gl-lv" data-id="${l.id}"${open ? "" : " disabled"}><em>${two(i + 1)}</em><b>${esc(l.name)}</b><span class="gl-st" aria-label="${r.stars} of 3 goals">${dots(r.stars)}</span><small>${r.best ? fmt(r.best) : open ? "" : "Soon"}</small></button></li>`; }).join("")}</ul>`;
    const head = (name, note) => `<header><h3>${esc(name)}</h3><span>${esc(note || "")}</span></header>`;
    const city = `<section class="gl-spot gl-city">${head("City spots", "Twelve places on the street map. Pick one: you start on its run-up.")}<ul class="gl-rows">${CITY_SPOTS.map((z) => { const r = rec[z.id] || { best: 0, medal: 0 };
      return `<li><button type="button" class="gl-lv" data-spot="${z.id}" title="${r.medal ? MEDAL[r.medal] : "No medal yet"}"><em>${two(z.n)}</em><b>${esc(z.name)}</b><span class="gl-st" aria-label="${r.medal ? MEDAL[r.medal] + " medal" : "no medal"}">${dots(r.medal)}</span><small>${r.best ? fmt(r.best) : ""}</small></button></li>`; }).join("")}</ul></section>`;
    const html = SPOTS.map((s, i) => `<section class="gl-spot${s.soon ? " soon" : ""}">${head(s.name, s.soon ? "Soon" : s.note)}${rounds(s)}</section>${i === 0 ? city : ""}`).join("");
    open("lv", `<p class="gov-k">Levels</p><h2 class="gov-h">Pick a round</h2><div class="gl">${html}</div><button type="button" class="gov-link" data-a="free">Free ride instead →</button>`);
    inner.querySelectorAll(".gl-lv[data-id]:not([disabled])").forEach((b) => b.onclick = () => { close(); onPickLevel(b.dataset.id); });
    inner.querySelectorAll(".gl-lv[data-spot]").forEach((b) => b.onclick = () => { close(); onPickSpot(b.dataset.spot); });
    inner.querySelector("[data-a=free]").onclick = () => { close(); onFreeRide(); };
  }
  // ---- the map picker (round 6, PARK.md "Map picker"): on the left the maps, each opening into its spots and rounds (name, goal, medal or
  // stars); on the right an empty window the game fills with the real scene from high up at the iso angle (game.js mapPreview), a few facts
  // and the actions under it. Hover or move onto a row: the preview frames it. A row's click: the first one selects (touch), then it starts.
  const MAPS = [["city", "City"], ["hill", "Hill"], ["park", "Park"], ["vert", "Vert ramp"], ["street", "Street"], ["estate", "Estate"], ["rail", "Rail"], ["flat", "Flat"]];
  function maps(firstMap) {
    const p = prog(), rec = spotRecs(), two = (n) => String(n).padStart(2, "0"), dots = (n) => [0, 1, 2].map((k) => `<i class="${k < n ? "on" : ""}"></i>`).join("");
    const rounds = (lay) => SPOTS.filter((s) => s.layout === lay && !s.soon).flatMap((s) => s.levels.map((l) => ({ s, l })));
    const sec = ([lay, name]) => { const rs = rounds(lay), sp = lay === "city" ? CITY_SPOTS : [];
      const items = [...sp.map((z) => { const r = rec[z.id] || { medal: 0, best: 0 }; return `<li><button type="button" class="mp-i" data-kind="spot" data-id="${z.id}" data-nav><em>${two(z.n)}</em><b>${esc(z.name)}</b><small>${esc(z.goal.t)}</small><span class="gl-st" aria-label="${r.medal ? MEDAL[r.medal] + " medal" : "no medal"}">${dots(r.medal)}</span></button></li>`; }),
        ...rs.map(({ l }, i) => { const r = p[l.id] || { stars: 0 }; return `<li><button type="button" class="mp-i" data-kind="round" data-id="${l.id}" data-nav><em>${l.zone ? "L" : "R"}${i + 1}</em><b>${esc(l.name)}</b><small>${esc(l.goals[0].t)}</small><span class="gl-st" aria-label="${r.stars} of 3 goals">${dots(r.stars)}</span></button></li>`; })];
      const n = sp.length ? `${sp.length} spots · ${rs.length} rounds` : rs.length ? `${rs.length} rounds` : "free riding";
      return `<section class="mp-map" data-map="${lay}"><button type="button" class="mp-m" data-map="${lay}" data-nav aria-expanded="false"><b>${esc(name)}</b><small>${n}</small><i class="mp-chev" aria-hidden="true"></i></button>${items.length ? `<ul class="mp-sub">${items.join("")}</ul>` : ""}</section>`; };
    open("maps", `<div class="mp"><div class="mp-list"><div class="mp-head"><p class="gov-k">Maps</p><h2 class="gov-h">Where to ride</h2></div><div class="mp-scroll">${MAPS.map(sec).join("")}</div></div>
      <div class="mp-right"><div class="mp-win" aria-hidden="true"></div><div class="mp-facts"><p class="gov-k mp-k"></p><p class="mp-t"></p><p class="mp-f"></p><div class="mp-act"></div></div></div></div>`, () => { cancelAnimationFrame(mpRaf); removeEventListener("resize", mpResize); document.body.classList.remove("gmaps"); onMapClose && onMapClose(); });
    document.body.classList.add("gmaps");      /* the HUD steps aside while the picker is up */
    const card = inner.querySelector(".mp"), win = card.querySelector(".mp-win"), K = card.querySelector(".mp-k"), Tt = card.querySelector(".mp-t"), Ff = card.querySelector(".mp-f"), Act = card.querySelector(".mp-act");
    let sel = null, mpT = 0, mpRaf = 0;
    const region = () => { const r = win.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; };
    const zoneRect = (box, st) => { const x0 = Math.min(box[0], st ? st[0] : box[0]), x1 = Math.max(box[2], st ? st[0] : box[2]), z0 = Math.min(box[1], st ? st[1] : box[1]), z1 = Math.max(box[3], st ? st[1] : box[3]); return [x0 - 2, x1 + 2, z0 - 2, z1 + 2]; };
    const runUp = (box, st) => { const dx = Math.max(box[0] - st[0], 0, st[0] - box[2]), dz = Math.max(box[1] - st[1], 0, st[1] - box[3]); return Math.hypot(dx, dz); };
    const m1 = (v) => v.toFixed(v < 10 ? 1 : 0);
    function specOf(b) {
      if (b.classList.contains("mp-m")) { const lay = b.dataset.map, r = mapRect(lay); return { layout: lay, kind: "map", name: MAPS.find((m) => m[0] === lay)[1], rect: null, w: r[1] - r[0], d: r[3] - r[2] }; }
      if (b.dataset.kind === "spot") { const z = CITY_SPOTS.find((q) => q.id === b.dataset.id); return { layout: "city", kind: "spot", z, name: z.name, rect: zoneRect(z.box, z.start), zone: z, start: z.start }; }
      const { s, l } = SPOTS.flatMap((s) => s.levels.map((l) => ({ s, l }))).find((q) => q.l.id === b.dataset.id);
      return { layout: s.layout, kind: "round", s, l, name: l.name, rect: l.zone ? zoneRect(l.zone.box, l.start) : null, zone: l.zone || null, start: l.start || null };
    }
    function facts(sp) {
      const tgt = sp.kind === "map" ? null : sp.kind === "spot" ? sp.z : sp.l;
      K.textContent = sp.kind === "map" ? "Map" : sp.kind === "spot" ? `City · spot ${two(sp.z.n)}` : `${sp.s.name} · round`; Tt.textContent = sp.kind === "map" ? sp.name : tgt.goal ? tgt.goal.t : tgt.goals[0].t;
      let f = [];
      if (sp.kind === "map") { const n = rounds(sp.layout).length, ns = sp.layout === "city" ? CITY_SPOTS.length : 0; f = [`${Math.round(sp.w)} × ${Math.round(sp.d)} m`, ns ? `${ns} spots` : "", n ? `${n} rounds` : "free riding only"]; }
      else if (sp.kind === "spot") { const z = sp.z, b = z.box, r = rec[z.id] || { best: 0, medal: 0 }; f = [`zone ${m1(b[2] - b[0])} × ${m1(b[3] - b[1])} m`, `run-up ${m1(runUp(b, z.start))} m`, `medals ${z.medals.map(fmt).join(" / ")}`, r.best ? `best ${fmt(r.best)}` : ""]; }
      else { const l = sp.l, r = p[l.id] || { stars: 0, best: 0 }, sc = l.goals.find((g) => g.score); f = [l.zone ? `zone ${m1(l.zone.box[2] - l.zone.box[0])} × ${m1(l.zone.box[3] - l.zone.box[1])} m` : sp.s.name, l.zone && l.start ? (runUp(l.zone.box, l.start) > 0.5 ? `run-up ${m1(runUp(l.zone.box, l.start))} m` : "starts in its zone") : "", `${l.time || 60} s`, `stars: ${l.goals.length} goals${sc ? `, score ${fmt(sc.score)}` : ""}`, r.best ? `best ${fmt(r.best)}` : ""]; }
      Ff.textContent = f.filter(Boolean).join(" · ");
      const pri = sp.kind === "map" ? ["ride", "Ride here"] : sp.kind === "spot" ? ["spot", "Start the spot"] : ["round", "Start round"];
      Act.innerHTML = `<button type="button" class="gbtn2 pri" data-a="${pri[0]}" data-nav>${pri[1]}</button>${sp.kind !== "map" ? `<button type="button" class="gbtn2" data-a="ride" data-nav>Ride here</button>` : ""}`;
      Act.querySelectorAll("button").forEach((x) => x.onclick = () => act(x.dataset.a, sp));
    }
    function act(a, sp) {
      const go = { layout: sp.layout, start: sp.start || null };
      close(); if (UIS.hooks.resume) UIS.hooks.resume();      /* opened from the pause menu: riding starts at once */
      if (a === "ride") onRideHere && onRideHere(go); else if (a === "spot") onPickSpot(sp.z.id); else if (a === "round") onPickLevel(sp.l.id);
    }
    function select(b, now) {
      if (sel === b) return; if (sel) sel.classList.remove("sel"); sel = b; b.classList.add("sel");
      if (document.activeElement !== b) try { b.focus({ preventScroll: true }); } catch (_) {}      /* the shell's focus follows (focusin), so its outline and the arrows move from here */
      const sp = specOf(b); facts(sp); clearTimeout(mpT);
      const send = () => onMapPreview && onMapPreview({ layout: sp.layout, rect: sp.rect, zone: sp.zone || null, start: sp.start || null, region: region() });
      if (now) send(); else mpT = setTimeout(send, 90);
    }
    function openMap(sec, on) { sec.classList.toggle("open", on); sec.querySelector(".mp-m").setAttribute("aria-expanded", String(on)); }
    card.querySelectorAll(".mp-m").forEach((b) => { b.addEventListener("focus", () => select(b));
      b.onclick = () => { const s = b.closest(".mp-map"), was = s.classList.contains("open"); select(b, true); card.querySelectorAll(".mp-map.open").forEach((o) => o !== s && openMap(o, false)); openMap(s, !was); }; });
    card.querySelectorAll(".mp-i").forEach((b) => { b.addEventListener("focus", () => select(b));
      b.onclick = () => { if (sel !== b) { select(b, true); return; } const sp = specOf(b); act(sp.kind === "spot" ? "spot" : "round", sp); }; });
    const mpResize = () => { if (sel) { const sp = specOf(sel); onMapPreview && onMapPreview({ layout: sp.layout, rect: sp.rect, zone: sp.zone || null, start: sp.start || null, region: region() }); } };
    addEventListener("resize", mpResize);
    const first = card.querySelector(`.mp-m[data-map="${firstMap || "city"}"]`) || card.querySelector(".mp-m");
    openMap(first.closest(".mp-map"), true);
    mpRaf = requestAnimationFrame(() => { select(first, true); try { first.focus({ preventScroll: true }); } catch (_) {} });
  }
  // ---- the round sheets (intro, end): one quiet card like Show how. Eyebrow in mono caps, a left-aligned title, medals as three chips
  // (earned ones filled in ink), numbers with small mono labels in a row, the goals as the HUD's checklist (an open circle; a thin ink tick when done),
  // the buttons as in Show how: Levels quiet, Again outlined with its key, Next round the dark pill.
  const medalChips = (meds, got) => `<ul class="rs-medals" aria-label="Medals">${meds.map((m, i) => `<li class="${i < got ? "on" : ""}"><span>${MEDAL[i + 1]}</span> ${fmt(m)}</li>`).join("")}</ul>`;
  const goalList = (gs) => `<ul class="rs-goals">${gs.map((g) => `<li class="${g.ok ? "ok" : ""}">${esc(g.t)}</li>`).join("")}</ul>`;
  // a round's intro: the name and goals while a bar fills (the spot is set up under it), then 3 2 1
  function intro(spot, lv, ready) {
    return new Promise((res) => {
      const sp = lv.spotNo ? CITY_SPOTS.find((z) => z.n === lv.spotNo) : null;
      open("intro", `<p class="gov-k">${lv.spotNo ? `City · spot ${lv.spotNo}` : `${esc(spot.name)} · round ${lv.id.split("-")[1]}`}</p><h2 class="rs-h">${esc(lv.name)}</h2>
        ${sp ? medalChips(sp.medals, 0) + goalList([{ t: sp.goal.t }]) : goalList(lv.goals)}
        <div class="rs-go"><p class="rs-meta">${lv.time} seconds</p><div class="gov-bar"><i></i></div><div class="gov-count" aria-live="polite"></div></div>`, null, "rs");
      const bar = inner.querySelector(".gov-bar i"), cnt = inner.querySelector(".gov-count"), t0 = performance.now();
      const step = () => { if (ovKind !== "intro") return res(false); const k = clamp((performance.now() - t0) / 1100); bar.style.transform = `scaleX(${ease(k)})`;
        if (k < 1) return requestAnimationFrame(step); if (ready) ready();
        let n = 3; const tick = () => { if (ovKind !== "intro") return res(false); if (n === 0) { cnt.textContent = "Go"; cnt.className = "gov-count go"; setTimeout(() => { close(); res(true); }, 380); return; } cnt.textContent = n; cnt.className = "gov-count"; void cnt.offsetWidth; cnt.className = "gov-count on"; n--; setTimeout(tick, 560); }; tick(); };
      requestAnimationFrame(step);
    });
  }
  // a round's end: the points, the best combo, the goals; again, next, the levels
  function summary(d, act) {
    if (!d.isSpot) saveProg(d.id, d.stars, d.score);
    const sp = d.isSpot ? CITY_SPOTS.find((z) => z.id === d.zoneId) : null, all = d.goals.every((g) => g.ok);
    const title = d.isSpot ? (d.medal ? `${MEDAL[d.medal]} medal` : "No medal this time") : all ? "Round done" : "Time is up";
    const goals = d.isSpot ? d.goals.slice(sp ? sp.medals.length : 3) : d.goals;      // a spot's medals are the chips; its own goal is the list
    open("sum", `<p class="gov-k">${esc(d.spot)} · ${esc(d.name)}</p><h2 class="rs-h">${title}</h2>
      ${sp ? medalChips(sp.medals, d.medal) : ""}
      <dl class="rs-stats"><div><dt>Points</dt><dd>${fmt(d.score)}</dd></div><div><dt>Best combo</dt><dd>${fmt(d.best.pts)}</dd></div><div><dt>Tricks landed</dt><dd>${d.count}</dd></div>${d.isSpot && d.rec ? `<div><dt>Best here</dt><dd>${fmt(d.rec.best)}</dd></div>` : ""}</dl>
      ${d.best.list.length ? `<p class="rs-combo"><span class="rs-l">The best line</span>${d.best.list.map(esc).join(" <i>→</i> ")}</p>` : ""}
      ${goalList(goals)}
      <div class="rs-nav">${!d.isSpot && d.next && all ? `<button type="button" class="gbtn2 pri" data-a="next">Next round</button>` : ""}<button type="button" class="rs-out" data-a="again">Again ${fillGlyphs("{restart}")}</button><span class="rs-sp"></span><button type="button" class="rs-quiet" data-a="levels">Levels</button></div>`, null, "rs");
    inner.querySelector("[data-a=levels]").onclick = () => levels();
    inner.querySelector("[data-a=again]").onclick = () => { close(); act.again(); };
    const nx = inner.querySelector("[data-a=next]"); if (nx) nx.onclick = () => { close(); act.next(); };
  }
  // ---- the spot offer: riding into a zone shows its name and medals; accept with the pad's A, Enter or a tap; ride out to ignore it
  const offerEl = el("gofr", `<span class="gofr-k"></span><b class="gofr-n"></b><span class="gofr-m"></span><span class="gofr-a"></span>`, "button"); offerEl.type = "button";
  offerEl.addEventListener("click", () => { if (onOffer) onOffer(); });
  offerEl.addEventListener("pointerdown", (e) => e.stopPropagation());
  function offer(z, rec) {
    offerEl.querySelector(".gofr-k").textContent = `Spot ${z.n}${rec && rec.medal ? " · " + MEDAL[rec.medal] : ""}${rec && rec.best ? " · best " + fmt(rec.best) : ""}`;
    offerEl.querySelector(".gofr-n").textContent = z.name;
    offerEl.querySelector(".gofr-m").textContent = `${z.medals.map((m, i) => `${MEDAL[i + 1]} ${fmt(m)}`).join(" · ")} · ${z.time} s`;
    gtext(offerEl.querySelector(".gofr-a"), "{accept}<em>Start the challenge</em>"); offerEl.classList.add("on");
  }
  const offerHide = () => offerEl.classList.remove("on");
  sheet.append(call, strip, ov, offerEl);
  return { how, offer, offerHide, trick, grindTick, bank, bail, clear, runShow, runTick, goal, runHide, lineTick, tut, book, map, maps, levels, intro, summary, close, markLanded,
    get open() { return ovKind; }, seenTut: () => { try { return localStorage.getItem("skate.game.tut") === "1"; } catch (_) { return true; } }, setVisible: (on) => { call.style.display = strip.style.display = offerEl.style.display = on ? "" : "none"; if (!on) { close(); offerHide(); } } };
}

// (debug) a contact sheet of the previews: one row per trick, the board at several moments of its loop: window.__pvSheet(names) in ?debug
export function pvSheet(names, fr = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85, 1], w = 210, h = 140) {
  pvGen++; const list = names.map((n) => TRICKS.find((x) => x.n === n)).filter(Boolean);
  const out = document.createElement("canvas"); out.width = w * fr.length; out.height = h * list.length; const oc = out.getContext("2d"); oc.fillStyle = "#efede8"; oc.fillRect(0, 0, out.width, out.height);
  const tmp = document.createElement("canvas"); tmp.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px`; document.body.append(tmp);
  list.forEach((x, r) => fr.forEach((f, c) => {
    const sp = x.grind ? { grind: x.grind } : x.g; let t;
    if (x.grind) t = 1.5 + f * 2; else { const T = phases(sp), tk = T.crouch + T.flick * 0.6, tl = tk + T.air + T.lift * 0.6; t = tk + (tl - tk) * f; }
    drawBoard(tmp, sp, t); oc.drawImage(tmp, c * w, r * h, w, h);
    if (c === 0) { oc.fillStyle = "#1d1d1b"; oc.font = "600 14px sans-serif"; oc.fillText(x.n, c * w + 8, r * h + 18); }
  }));
  tmp.remove(); return out.toDataURL("image/png");
}
if (typeof window !== "undefined" && /[?&]debug/.test(location.search)) window.__pvSheet = pvSheet;
