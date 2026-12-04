// PHYS: the board as a real rigid body (Rapier), with real part masses, and the game "assisting" it instead of animating it.
//   Stage 1  the world (ground, every solid, rails, posts, obstacles) and the board: a compound of colliders built from the real model
//   Stage 2  riding: weight on the bolts, push impulses, rolling resistance, brakes, a tyre model per wheel (rolls along, grips across),
//            steering by leaning (the trucks turn the wheels), kick turns, glancing wall hits, falling off edges
//   Stage 3  air: pop = an impulse; flips, spins and wraps = assist torques toward the pose the controls ask for; the catch = the same
//            servo toward level; landing judged from the real pose at the real first contact (clean / sketchy / bail, "saved it")
//   Stage 4  grinds: the real contact with the rail or ledge, plus an assist that keeps the board on the line
// Everything the game owns (state S, the air and grind objects, the combo, the ui) is reached through the host object H that game.js hands over.
// Bail = the assist lets go: nothing else holds the board, no rider-weight hack.
import * as THREE from "three";

export const PHYS_LIB = "@dimforge/rapier3d-compat@0.19.3";
let RP = null;
export function loadRapier() {
  if (!RP) RP = import("https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.19.3/rapier.mjs").then(async (m) => { const R = m.default && m.default.init ? m.default : m; await R.init(); return R; });
  return RP;
}

const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ================================================================================================
// THE RULES: every tunable of the physics, in one place. Units in the comment of each value.
// Live-editable: PHYS_SET("assist.pop.tailKick", 1.2), or under ?debug  window.__skateGame.phys.set("assist.pop.tailKick", 1.2)
// (rules read each step take effect at once; masses, materials and the solver are re-applied by the set call). PHYSICS.md explains each group in plain words.
// Not here, because they live with the controls in game.js: the pop height (flick), the flip/spin/wrap rates, the catch snap, the spin curve, the scoring.
// ================================================================================================
export const PHYS = {
  solver: {
    step: 1 / 120,             // s, the fixed physics step (the frame is cut into these)
    iterations: 8,             // contact solver iterations per step (more = stiffer, dearer)
    // gainClamp (round 8): the speed one step may gain beyond gravity (g h) and the in-step assists (eps, plus the air pull while it pulls):
    // more than that is the contact solver pushing the board out of something, and is cut back (the frame-level push, pump, pop and grind
    // turns happen outside the steps and are not touched). PHYSICS-NOTES 12.
    gainClamp: { on: true, eps: 0.04 },
    maxSubsteps: 14,           // steps allowed per frame (a slow frame is caught up, never more than this)
    ccd: { all: false, soft: 0.25 },      // continuous collision when it is asked for (air, grind, bail): all: against everything (the old way; with the vert ramp's curved mesh one step took 10 to 18 ms); else only near something thin (rails, posts, lamps, benches); soft m: everywhere else a cheap predictive contact this far ahead (the board does not dig into a curve or a box on a fast landing)
    maxFrame: 0.1,             // s, the longest frame the physics will try to catch up with
  },
  masses: {                    // kg. They add up to 3.40, like the old board
    deck: 1.75,                // 8-ply maple with grip tape
    truck: 0.42,               // each: hanger, baseplate, kingpin, riser
    hardware: 0.185,           // each truck: bearings, bolts, nuts, bushings, washers, spacers
    wheel: 0.11,               // each: 52 mm urethane
  },
  materials: {                 // friction (coefficient; the smaller of the two surfaces counts) and restitution (0..1, average of the two)
    concrete: { friction: 0.9, restitution: 0.1 },
    steel: { friction: 0.3, restitution: 0.3 },
    deck: { friction: 0.45, restitution: 0.22 },        // wood side down on concrete: a little bouncier than the old 0.1
    deckRiding: 0.03,          // friction of the deck and trucks while riding (the tyre model does the gripping; the rider's weight must not glue the board to a slope)
    deckGripDown: 0.85,        // friction of the grip tape when the board lies upside down (it scrapes harder)
    truck: { friction: 0.25, restitution: 0.25 },
    truckMax: 0.3,             // friction cap for the trucks when the deck friction is changed
    wheel: { friction: 0, restitution: 0.35 },          // riding: frictionless, the tyre model grips; see wheelTumble
    wheelTumble: 0.3,          // friction of a wheel while the board is not ridden (bailed, held)
    onRail: 0,                 // friction of deck and trucks on a rail or ledge (the grind's own drag is in grinds.drag)
    linearDamping: 0.01,       // 1/s, air drag on the board
    quadDrag: 0.0045,          // 1/m, drag that grows with speed squared (a = quadDrag v²), in the air and on the ground, also on a slope: a big air cannot be pumped up for ever
    angularDamping: 0.03,      // 1/s
  },
  world: {
    railRadius: 0.02,          // m, the steel bar (the same as the drawn one)
    hullDetail: { deck: 0.006, truck: 0.004 },       // m, points of the model closer than this are one point of the collider's hull (coarser = cheaper steps, rougher edges; read when the board is built)
    postTopInset: 0.02,        // m, the posts stop this far below the bar's top (the trucks that grind never meet them)
  },
  ride: {                      // riding, assisted
    riderLoad: 18,             // m/s², the rider's weight on the bolts, pressed along the surface normal (grip, no slope pull)
    crouchLoad: 14,            // m/s² more when crouching
    loadSpeed: 0.6,            // m/s, the weight on the bolts fades in from a standstill to this speed (a board that has stopped on a steep wall must not be held there by being pressed into it)
    loadMin: 0.25,             // 0..1, the weight on the bolts is scaled by the surface normal's up component (the rider's weight is down, not along a steep wall), but not below this share: a 65 degree slope would otherwise hold a standing board up by pressing it
    rollBase: 0.12,            // m/s², rolling resistance (03.12: 0.1; with the smaller speed term below a cruising board coasts about 45 m, as urethane on smooth concrete does)
    rollSlope: { cut: 1, from: 0.02, to: 0.25 },      // rolling resistance is cut by up to cut (0..1) on a surface that slopes (rise per run from..to): a rider rolls a transition on the wheels, the weight is not scrubbed off
    rollMaxSpeed: 5,           // m/s, the speed-squared part of the rolling resistance stops growing here (above it the air drag, materials.quadDrag, takes over)
    rollSpeedSq: 0.006,        // 1/m, rolling resistance grows with speed squared (03.12: 0.02 lost 0.6 m/s² at 5 m/s, so every ramp ate the speed)
    fast: { from: 7, k: 0.08 },  // m/s, 1/m: above from, on flat ground, a gentle extra drag k (v - from)² (a fast board slows back toward cruising; no wall: downhill and off a drop it still goes faster)
    brake: 2.4,                // m/s², braking (down / S)
    tyreMu: 1.1,               // grip of a wheel across its heading (urethane on concrete)
    tyreRelax: 0.8,            // 0..1, how much of the sideways slip one step removes
    steerMax: 0.5,             // rad, the most a truck can turn the wheels
    steerFeedback: 0.5,        // how much of the yaw-rate error is added to the steering
    steerMinSpeed: 0.5,        // m/s, below this the steering angle is computed as if going this fast
    rayMargin: 0.012,          // m, how far under a wheel still counts as ground
    minNormalUp: 0.2,          // a surface steeper than this (normal.y) is not ground for a wheel
    airAfter: 0.07,            // s, no wheel on the ground for this long: it flies
    turn: {                    // the yaw rate the left hand asks for, rad/s
      base: 0.5, perSpeed: 1.3, speedRef: 2.5,   // base + perSpeed * min(1, speed / speedRef)
      standstill: 1.6,         // the kick turn
      moving: 0.15,            // m/s, above this it is moving
      lag: 0.14,               // s, how fast the turn winds up
    },
    kick: { speed: 0.4, grip: 0.01, tau: 0.04, cap: 12 },    // standing still: below speed m/s the tyres hardly hold (grip, 0..1 of normal); torque time constant s; cap N·m
    pump: { accel: 2.1, vMax: 12, power: 1.5, refSpeed: 3, speedPow: 2, floor: 1, minSlope: 0.15, minLoad: 0.5, minSpeed: 0.2 },    // crouch on the way down a steep slope: accel m/s² gained at refSpeed m/s, times max(floor, (speed/refSpeed)^speedPow) (a pump is worth more the faster you go) and (1 - speed/vMax)^power (and then less and less: at vMax m/s it gives nothing, the ceiling of the ramp)
    // round 10: one push, no boost. A kick is a smooth surge, not a jump: up to accel m/s² over dur s (eased in and out), times (1 - (v / ref)^taperPow) by the
    // whole ground speed, times (1 + uphill x the rise per run) up a slope, never more than maxStep m/s in a frame; one kick every `every` s while held
    push: { accel: 2.85, dur: 0.45, ease: 0.1, ref: 6.8, taperPow: 2.5, every: 0.62, maxStep: 0.048, maxSlope: 0.35, minWheels: 2, uphill: 1.0, taperAll: true },
    lean: { gain: 0.11, speedRef: 1.5, rate: 8 },        // drawn lean of the board into a turn: rad per unit of stick, m/s, 1/s
    wobble: { gain: 0.14, decay: 2.6, freq: 55 },        // drawn wobble after a rough landing: rad, 1/s, ms per cycle
    walls: {                   // the board runs into the side of something
      minSpeed: 0.2,           // m/s
      steepNormal: 0.6,        // a contact whose normal.y is above this is a slope, not a wall
      slopeAngle: 0.96,        // rad, between the board's up and the contact normal: below this it is a smooth slope under the wheels
      glance: 0.65,            // "into" (cos of the angle to the wall's normal) below this is a glancing hit
      glanceKeep: 0.75,        // fraction of the speed kept when it turns along the wall
      glanceNudge: 0.02, stopNudge: 0.03,   // m, pushed out of the face
      bailSpin: 8,             // rad/s, random spin the bail adds (the board is thrown about)
      stopSpeed: 3.0,          // m/s, speed into the wall below this: it just stops; above: bail
      sinkTol: 0.002,          // m, a board part deeper than this in a wall-like contact is moved straight out (nothing stays inside concrete)
      sinkTolFloor: 0.006,     // m, the same for a contact that pushes mostly up (a floor, the top edge of a step): deeper than this is moved out
      sinkMax: 0.08,           // m, the most it is moved out in one step
      bounce: 0.3,             // 0..1, a bail against a wall springs back with this fraction of the speed it came with (into the face)
      bounceKeep: 0.8,         // 0..1, the speed along the face a bail keeps
      probe: { reach: 0.07, drop: 0.02 },    // m: the push looks this far past the nose (and this far below the deck's middle) and does not push into a wall it finds
    },
  },
  assist: {
    pop: {
      tailKick: 0.8,           // N·m·s, nose-up angular impulse of the tail strike (the lift itself comes from the flick, in game.js)
      sideKick: 0.9,           // m/s, sideways push when popping out of a grind (times the left stick)
    },
    spin: {                    // flips, spins and wraps are commands in game.js (rates, the finger); the body follows them with this servo
      freq: 40,                // rad/s, natural frequency of the orientation servo (the catch uses the same one, toward level)
      torqueCap: 25,           // N·m, per axis: a rider's feet are not infinitely strong
      maxRate: 40,             // rad/s, the fastest turning the target may ask for
    },
    base: { early: 1.5, late: 6, switchAt: 0.15 },     // 1/s: how fast the board's frame turns to the surface under it; before and after switchAt s
    airPull: { accel: 12, target: 0.4, minSlope: 0.5, memory: 0.2, skip: /^pkHip/ },      /* skip: surfaces where an air goes on over (the hip: it pulled every transfer back onto the face it left) */      // an air that starts on a steep transition (surface normal leaning more than minSlope, within memory s): pulled back down that slope at accel m/s² until it moves target m/s that way
    dropIn: { look: 0.5, drop: 1.0 },      // m: an air that starts with the ground look m ahead more than drop m lower (rolling off a deck over a wall) is pulled back to the wall like an air out of a pipe
    leftAfter: 0.03,           // s, no contact for this long and the board has left the ground (a landing is judged from the next contact)
    manual: { kp: 250, kd: 9, cap: 40, drag: 0.15, climb: 1.2, yaw: 3 },      // drag m/s²: a manual rolls a little worse; climb m/s² per unit of slope: up a bank it costs more      // a manual (game.js asks for a pitch): N·m per rad and per rad/s about the board's side axis, capped; the rider's weight and gravity still push the other wheels down
  },
  landing: {
    tolerance: { easy: 55, hard: 30 },        // deg, beyond this off level (roll or pitch) it is a bail
    clean: { easy: 22, hard: 12 },            // deg, inside this it is clean; between clean and tolerance: sketchy
    yawLimit: { easy: 70, hard: 45 },         // deg, the board across the way it goes: more is a bail
    wallNormal: 0.45,          // a contact in the air whose normal.y is below this is the side of something (bail: hit the side), not a floor
    sketchyYaw: 12,            // deg, a misalignment more than this is sketchy
    sketchyRough: 0.1,         // roughness (0..1) above this is sketchy
    scrubYaw: 0.4, scrubRough: 0.35, scrubBase: 0.96,     // speed kept: (1 - scrubYaw*|sin mis|)(1 - scrubRough*rough)*scrubBase
    wobbleYaw: 60,             // deg of misalignment that makes a full wobble
    dip: { gain: 0.12, max: 0.9 },       // the bushings' dip on landing: m/s of dip per m/s of impact; the most
    saved: { time: 1.6, up: 0.95, maxSpin: 2.5, minTime: 0.25, nearGround: 0.03 },   // "saved it": back on its wheels within time s (up.dot(normal) above up, spinning less than maxSpin rad/s, after minTime s, within nearGround m of the ground)
    rest: { speed: 0.06, spin: 0.4, time: 0.5, giveUp: 4 },     // a bailed board is at rest below these (m/s, rad/s) for time s; or after giveUp s
    nudge: 1,                  // rad/s, random spin added to some bails
    ccdOffAfter: 2,            // s after a bail, continuous collision is switched off again (it slows the ride on curves)
  },
  grinds: {
    ledge: { over: 0.32, along: 0.8, reach: 0.3, lowest: -0.05, lat: 0.25 },    // a landing within over m of a ledge's edge, travelling along it (|cos| above along), height between lowest and reach m above it: grinds; lat: how much of the offset the classifier sees
    rail: { across: 0.4,       // |cos| of the travel direction to the rail below this: it came down across it, bail
      bounce: 0.4, bounceKeep: 0.85,       // 0..1: a bail on a rail throws the board back off the bar with this fraction of the speed it came in with (into the bar), and keeps this much of the speed along it
      catch: { lat: 0.2, lengthwise: 0.25, reach: 0.05, lowest: -0.03 } },      // a falling board whose deck middle is within lat m of a bar (plus lengthwise x the half length x sin of the angle), at most reach m above where the trucks sit and not more than lowest below the bar, lands on it without needing to touch the thin bar
    dark: 0.35, upright: 0.55, // up.y below -dark is upside down (a darkslide); above upright is on its wheels; between: a bail
    holdFreq: 30,              // rad/s, spring that keeps the board on the line sideways
    poseFreq: 34,              // rad/s, servo that turns the board to the grind's pose
    heightFreq: 25,            // rad/s, spring that holds it down onto the rail
    youngCap: 20,              // m/s², round 8: the lift that brings a just-caught board up onto the line, at most (25² x 6 cm was 37 m/s², a hop up off a coping)
    press: 6,                  // g, extra weight pressing it onto the rail
    pressBand: 0.02,           // m
    ramp: { from: 0.35, time: 0.15 },     // the assist fades in from this fraction over time s after landing
    nudge: 0.9,                // rad/s, the left hand turns the board on the rail
    stall: { speed: 0.3, after: 0.25, nudge: 4 },     // m/s: slower than this and it stalls (bail); the bail's random spin
    endMargin: 0.15,           // m past the end of the rail, then it drops off
    drop: 0.4,                 // s, the guessed fall off the end
    points: 140,               // points per second while grinding
    dragOff: 1.5, dragDefault: 0.3,       // drag grows by dragOff * how far the board is turned off the line; a type not in the table
    drag: { "50-50": 0.07, Nosegrind: 0.11, "5-0": 0.11, "Crooked grind": 0.14, "Smith grind": 0.14, Boardslide: 0.16, Lipslide: 0.16, Noseslide: 0.2, Tailslide: 0.2, Darkslide: 0.18 },   // m/s²: wheels on steel least, wood on steel most
  },
  debug: {},                   // switches for the tests: noLoad, noTyres, noRoll
};
const getPath = (o, path) => path.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
const applyHooks = [];
export function PHYS_SET(path, value) { const ks = path.split("."), last = ks.pop(), o = ks.reduce((a, k) => a[k], PHYS); if (!(last in o)) throw new Error("no such rule: " + path); o[last] = value; applyHooks.forEach((f) => f()); return value; }
export const PHYS_GET = (path) => getPath(PHYS, path);
const PHYS_DEFAULTS = JSON.parse(JSON.stringify(PHYS));
export function PHYS_RESET() { const copy = (d, t) => { for (const k in d) { if (d[k] && typeof d[k] === "object") copy(d[k], t[k]); else t[k] = d[k]; } }; copy(PHYS_DEFAULTS, PHYS); applyHooks.forEach((f) => f()); }
const DBG = PHYS.debug;      // switches for the tests (noLoad, noTyres, noRoll); nothing in the game sets them
const MASS = PHYS.masses, M = PHYS.materials;
const Y_ = new V3(0, 1, 0);

export function createPhys(R, H) {
  const { S, B, PARK, fx, LIST, G } = H;
  const world = new R.World({ x: 0, y: -G, z: 0 }); world.timestep = PHYS.solver.step;
  try { world.integrationParameters.numSolverIterations = PHYS.solver.iterations; } catch (_) {}
  const events = new R.EventQueue(true);
  const MIN = R.CoefficientCombineRule.Min;
  const meta = new Map(), statics = [];
  const base = (d, fr, re) => d.setFriction(fr).setFrictionCombineRule(MIN).setRestitution(re);
  const addStatic = (d, m) => { const c = world.createCollider(d); m.h = c.handle; worldCols.push({ c, mat: m.kind === "rail" || m.kind === "post" ? "steel" : "concrete" }); meta.set(c.handle, m); if (m.layout) statics.push({ c, layout: m.layout }); return c; };

  // ================= Stage 1a: the world =================
  const SOL = PARK.solids, gY = SOL.groundY;
  const CONC = { f: M.concrete.friction, r: M.concrete.restitution }, STEEL = { f: M.steel.friction, r: M.steel.restitution }; const worldCols = [];
  addStatic(base(R.ColliderDesc.cuboid(160, 1, 160).setTranslation(8, gY - 1, 0), CONC.f, CONC.r), { kind: "ground" });
  // a curved solid is one closed triangle mesh with its inner edges fixed (separate convex slices make a wheel catch on every seam: half the speed was lost on the pipe)
  for (const cv of SOL.curved || []) {
    let pts = cv.pts.map(([x, y]) => new THREE.Vector2(x, y)), area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
    if (area < 0) pts = pts.reverse();
    const tri = THREE.ShapeUtils.triangulateShape(pts, []), n = pts.length, V = [], I = [];
    for (const p of pts) V.push(p.x, gY + p.y, cv.z0); for (const p of pts) V.push(p.x, gY + p.y, cv.z1);
    for (const [a, b, c] of tri) { I.push(n + a, n + b, n + c); I.push(a, c, b); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, n + j); I.push(i, n + j, n + i); }
    addStatic(base(R.ColliderDesc.trimesh(new Float32Array(V), new Uint32Array(I), R.TriMeshFlags.FIX_INTERNAL_EDGES), CONC.f, CONC.r), { kind: "solid", curved: true, layout: cv.layout });
  }
  for (const m of SOL.meshes || []) addStatic(base(R.ColliderDesc.trimesh(m.V, m.I, R.TriMeshFlags.FIX_INTERNAL_EDGES), CONC.f, CONC.r), { kind: "solid", curved: true, mesh: true, layout: m.layout });      // a two-way surface (the hip, the bowl): its own closed mesh, already in world space
  for (const cp of SOL.convex) {
    if (cp.curved) continue;
    const pts = []; for (const z of [cp.z0, cp.z1]) for (const [x, y] of cp.poly) pts.push(x, gY + y, z);
    const d = R.ColliderDesc.convexHull(new Float32Array(pts)); if (!d) continue;
    addStatic(base(d, CONC.f, CONC.r), { kind: "solid", layout: cp.layout });
  }
  const qY2 = new Q4();
  for (const r of SOL.rails) {
    if (r.ledge) continue;                         // a ledge is the edge of a solid: the solid is already there
    qY2.setFromUnitVectors(Y_, r.d3); const cc = r.A.clone().add(r.B).multiplyScalar(0.5);      // a piece of a chain (a kinked or arched rail) is a capsule: rounded ends overlap at the kink, so no rim stops a truck there (a cylinder's rim stopped one dead, 4.6 to 0.6 m/s)
    addStatic(base((r.next || r.prev ? R.ColliderDesc.capsule : R.ColliderDesc.cylinder)(r.A.distanceTo(r.B) / 2, PHYS.world.railRadius).setTranslation(cc.x, cc.y - PHYS.world.railRadius, cc.z).setRotation({ x: qY2.x, y: qY2.y, z: qY2.z, w: qY2.w }), STEEL.f, STEEL.r), { kind: "rail", rail: r, layout: r.layout });
    for (const p of r.posts) { const h = (p.top - PHYS.world.postTopInset - p.base) / 2; addStatic(base(R.ColliderDesc.cuboid(0.015, h, 0.015).setTranslation(p.x, p.base + h, p.z), STEEL.f, STEEL.r), { kind: "post", layout: r.layout }); }      // (the post's top is the bar's underside: the trucks that grind the bar never meet it)
  }
  for (const o of SOL.obstacles) {
    if (o.id.startsWith("bench")) continue;
    const bs = PARK.heightAt(o.x, o.z, "street").h, h = (o.top - gY - bs) / 2;
    addStatic(base(R.ColliderDesc.cylinder(h, o.r).setTranslation(o.x, gY + bs + h, o.z), CONC.f, CONC.r), { kind: "obst", id: o.id, layout: "street" });
  }
  for (const x of SOL.boxBodies) addStatic(base(R.ColliderDesc.cuboid(x.hx, x.hy, x.hz).setTranslation(x.x, gY + x.y, x.z), CONC.f, CONC.r), { kind: "obst", id: x.hy > 1 ? "wall" : "bench", layout: "street" });
  let layoutNow = null;
  function setLayout(l) { if (l === layoutNow) return; layoutNow = l; for (const s of statics) s.c.setEnabled(s.layout === l); touch.clear(); }

  // ================= Stage 1b: the board, from the real model =================
  fx.updateMatrixWorld(true);
  const inv = fx.matrixWorld.clone().invert(), tmp = new V3();
  const infosOf = (f) => LIST.filter((i) => f(i) && i.obj.visible);
  function ptsOf(infos, ded = 0.0015) {
    const seen = new Set(), out = [];
    for (const i of infos) {
      const p = i.obj.geometry.attributes.position, M = inv.clone().multiply(i.obj.matrixWorld);
      for (let k = 0; k < p.count; k++) {
        tmp.fromBufferAttribute(p, k).applyMatrix4(M);
        const key = Math.round(tmp.x / ded) + "," + Math.round(tmp.y / ded) + "," + Math.round(tmp.z / ded);
        if (!seen.has(key)) { seen.add(key); out.push(tmp.x, tmp.y, tmp.z); }
      }
    }
    return out;
  }
  const bboxOf = (info) => { const pts = ptsOf([info], 0.003), a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < pts.length; i += 3) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], pts[i + k]); b[k] = Math.max(b[k], pts[i + k]); } return { a, b }; };
  const rb = world.createRigidBody(R.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(M.linearDamping).setAngularDamping(M.angularDamping).setCanSleep(false).setTranslation(0, 1, 0)); rb.enableCcd(false);
  const COLS = { deck: [], truck: [], wheel: [] }, bm = new Map();
  const addBoard = (d, kind, fr, re, massFn) => {
    d.setFriction(fr).setFrictionCombineRule(MIN).setRestitution(re).setMass(massFn()).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    const c = world.createCollider(d, rb); const m = { board: true, kind, h: c.handle }; meta.set(c.handle, m); COLS[kind].push(c); c.__massFn = massFn; return c;
  };
  // the deck: slices along its length, each its own convex hull (the kicks, the concave and the rounded edges are all in the slices)
  const deckPts = ptsOf(infosOf((i) => i.key === "deck" || i.key === "grip"), new URLSearchParams(location.search).get("hd") ? +new URLSearchParams(location.search).get("hd") : PHYS.world.hullDetail.deck);
  const cuts = [-0.407, -0.34, -0.26, -0.14, 0, 0.14, 0.26, 0.34, 0.417];
  { const spanAll = cuts[cuts.length - 1] - cuts[0];
    for (let s = 0; s < cuts.length - 1; s++) {
      const a = cuts[s], b = cuts[s + 1], pts = []; for (let i = 0; i < deckPts.length; i += 3) if (deckPts[i] >= a && deckPts[i] <= b) pts.push(deckPts[i], deckPts[i + 1], deckPts[i + 2]);
      const d = pts.length >= 12 ? R.ColliderDesc.convexHull(new Float32Array(pts)) : null; if (d) addBoard(d, "deck", M.deck.friction, M.deck.restitution, () => MASS.deck * (b - a) / spanAll);
    } }
  // the trucks: hanger + baseplate + riser + kingpin as one hull each (bearings, bolts and nuts ride along as extra mass)
  for (const T of ["F", "B"]) {
    const pts = ptsOf(infosOf((i) => i.truck === T && /^(hanger|baseplate|riser|kingpin)$/.test(i.key)), PHYS.world.hullDetail.truck), d = R.ColliderDesc.convexHull(new Float32Array(pts));
    if (d) addBoard(d, "truck", M.truck.friction, M.truck.restitution, () => MASS.truck + MASS.hardware);
  }
  // the wheels: round-edged cylinders on their sides, where the real wheels are. Frictionless while riding (the tyre model below rolls and grips them)
  const WH = [];
  for (const w of infosOf((i) => i.key === "wheel")) {
    const bb = bboxOf(w), cx = (bb.a[0] + bb.b[0]) / 2, cy = (bb.a[1] + bb.b[1]) / 2, cz = (bb.a[2] + bb.b[2]) / 2, rad = (bb.b[1] - bb.a[1]) / 2, hw = (bb.b[2] - bb.a[2]) / 2, br = 0.004;
    const WSH = new URLSearchParams(location.search).get("wheel") || "round";
    const d = (WSH === "ball" ? R.ColliderDesc.ball(rad) : WSH === "cyl" ? R.ColliderDesc.cylinder(hw, rad) : R.ColliderDesc.roundCylinder(hw - br, rad - br, br)).setTranslation(cx, cy, cz).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 });
    const c = addBoard(d, "wheel", M.wheel.friction, M.wheel.restitution, () => MASS.wheel); WH.push({ c, x: cx, y: cy, z: cz, r: rad, front: cx > 0 });
  }
  let mTot = rb.mass();
  const com = new V3(); const readCom = () => { const c = rb.localCom(); com.set(c.x, c.y, c.z); }; readCom();
  // the inertia about the centre of mass, from the real layout (the principal axes follow the board's)
  const inertia = () => {
    let Ix = 0, Iy = 0, Iz = 0; const add = (m, hx, hy, hz, x, y, z) => { x -= com.x; y -= com.y; z -= com.z; Ix += m * ((hy * hy + hz * hz) / 3 + y * y + z * z); Iy += m * ((hx * hx + hz * hz) / 3 + x * x + z * z); Iz += m * ((hx * hx + hy * hy) / 3 + x * x + y * y); };
    add(MASS.deck, 0.41, 0.02, 0.1, 0, 0.01, 0);
    for (const sx of [0.208, -0.208]) add(MASS.truck + MASS.hardware, 0.03, 0.03, 0.07, sx, -0.04, 0);
    for (const w of WH) add(MASS.wheel, w.r, w.r, 0.015, w.x, w.y, w.z);
    return new V3(Ix, Iy, Iz);
  };
  const INERT = inertia();
  // the live pose, read once per sub-step
  const qb = new Q4(), qbi = new Q4(), fwd = new V3(), upv = new V3(), latv = new V3(), pos = new V3(), vel = new V3(), wv = new V3(), cm = new V3();
  function readBody() {
    const q = rb.rotation(), p = rb.translation(), v = rb.linvel(), w = rb.angvel(), c = rb.worldCom();
    qb.set(q.x, q.y, q.z, q.w); qbi.copy(qb).invert(); pos.set(p.x, p.y, p.z); vel.set(v.x, v.y, v.z); wv.set(w.x, w.y, w.z); cm.set(c.x, c.y, c.z);
    fwd.set(1, 0, 0).applyQuaternion(qb); upv.set(0, 1, 0).applyQuaternion(qb); latv.set(0, 0, 1).applyQuaternion(qb);
  }
  // ----- the contacts: which board part touches which part of the world
  const touch = new Map();         // "boardHandle:otherHandle" -> { bm, om }
  function drain() {
    const started = [];
    events.drainCollisionEvents((h1, h2, st) => {
      const m1 = meta.get(h1), m2 = meta.get(h2); if (!m1 || !m2) return;
      const b = m1.board ? m1 : m2.board ? m2 : null; if (!b) return; const o = b === m1 ? m2 : m1; if (o.board) return;
      const key = b.h + ":" + o.h;
      if (st) { if (!touch.has(key)) touch.set(key, { bm: b, om: o }); started.push({ bm: b, om: o }); } else touch.delete(key);
    });
    return started;
  }
  const touching = (kinds) => { for (const t of touch.values()) if (kinds.includes(t.om.kind)) return true; return false; };
  // the contact normal of a started pair, as a unit vector pointing out of the world piece toward the board (sign fixed by `hint`)
  const nTmp = new V3();
  function normalOf(ev, hint) {
    let ok = false; const cb = world.getCollider(ev.bm.h), co = world.getCollider(ev.om.h);
    world.contactPair(cb, co, (man) => { if (man.numContacts() > 0) { const n = man.normal(); nTmp.set(n.x, n.y, n.z); ok = true; } });
    if (!ok) return null; if (nTmp.dot(hint) < 0) nTmp.negate(); return nTmp.clone().normalize();
  }
  const setWheelFriction = (f) => { for (const c of COLS.wheel) c.setFriction(f); };
  const setBodyFriction = (f) => { for (const c of COLS.deck) c.setFriction(f); for (const c of COLS.truck) c.setFriction(Math.min(f, M.truckMax)); };

  // ================= helpers: servo, tyre =================
  const ez = new V3(), al = new V3();
  // an orientation servo: a critically damped spring on the angle, with the target's own turning as feed-forward, torque-limited (a rider's feet are not infinitely strong)
  function servo(qT, wT, wn, cap, h) {
    const dq = qT.clone().multiply(qbi); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
    const s = Math.hypot(dq.x, dq.y, dq.z), ang = 2 * Math.atan2(s, dq.w); ez.set(dq.x, dq.y, dq.z); if (s > 1e-6) ez.multiplyScalar(ang / s); else ez.multiplyScalar(2);
    al.copy(ez).multiplyScalar(wn * wn).addScaledVector(wT.clone().sub(wv), 2 * wn).applyQuaternion(qbi);
    al.set(clamp(al.x * INERT.x, -cap, cap), clamp(al.y * INERT.y, -cap, cap), clamp(al.z * INERT.z, -cap, cap)).applyQuaternion(qb);
    rb.applyTorqueImpulse({ x: al.x * h, y: al.y * h, z: al.z * h }, true);
  }
  const tq = new Q4(), tqPrev = new Q4(), wT = new V3(), tqNow = new Q4();
  // ground under the wheels: a ray per wheel
  const gs = { count: 0, n: new V3(0, 1, 0), wh: [] };
  const wc = new V3(), dn = new V3();
  function senseWheels() {
    dn.set(0, -1, 0).applyQuaternion(qb); gs.count = 0; gs.n.set(0, 0, 0); gs.wh.length = 0;
    for (const w of WH) {
      wc.set(w.x, w.y, w.z).applyQuaternion(qb).add(pos);
      const hit = world.castRayAndGetNormal(new R.Ray({ x: wc.x, y: wc.y, z: wc.z }, { x: dn.x, y: dn.y, z: dn.z }), w.r + PHYS.ride.rayMargin, true, undefined, undefined, undefined, rb);
      if (!hit) continue; const nn = new V3(hit.normal.x, hit.normal.y, hit.normal.z); if (nn.dot(upv) < PHYS.ride.minNormalUp) continue;
      gs.count++; gs.n.add(nn); gs.wh.push({ w, p: wc.clone().addScaledVector(dn, hit.timeOfImpact), n: nn });
    }
    if (gs.count) gs.n.normalize(); else gs.n.set(0, 1, 0);
    return gs;
  }
  const rr = new V3(), vp = new V3(), fw = new V3(), aa = new V3(), rxa = new V3(), loc = new V3();
  // the tyre model: along its heading a wheel rolls free; across it, it grips (up to what friction allows). The front axle turns one way, the rear the other (the trucks).
  function tyres(delta, grip, N, h) {
    const f0 = fwd.clone().addScaledVector(gs.n, -fwd.dot(gs.n)).normalize();
    for (const g of gs.wh) {
      const n = g.n, a = g.w.front ? delta : -delta;
      fw.copy(f0).applyAxisAngle(n, a);
      aa.crossVectors(n, fw).normalize();
      rr.copy(g.p).sub(cm); vp.crossVectors(wv.set(rb.angvel().x, rb.angvel().y, rb.angvel().z), rr).add(new V3(rb.linvel().x, rb.linvel().y, rb.linvel().z));
      const vl = vp.dot(aa); rxa.crossVectors(rr, aa); loc.copy(rxa).applyQuaternion(qbi);
      const invM = 1 / mTot + loc.x * loc.x / INERT.x + loc.y * loc.y / INERT.y + loc.z * loc.z / INERT.z;
      let j = -vl / invM * PHYS.ride.tyreRelax; const jm = PHYS.ride.tyreMu * N * h * grip; j = clamp(j, -jm, jm);
      rb.applyImpulseAtPoint({ x: aa.x * j, y: aa.y * j, z: aa.z * j }, { x: g.p.x, y: g.p.y, z: g.p.z }, true);
    }
  }

  // ================= the state =================
  let DT = PHYS.solver.step;
  const ctl = { thr: 0, spin: 0, brake: false, turnW: 0, delta: 0 };
  const lastP = { pos: new V3(), q: new Q4(), vel: new V3(), w: new V3() }, curP = { pos: new V3(), q: new Q4() }, prevP = { pos: new V3(), q: new Q4() };
  let kickT = 9, acc = 0, airTimer = 0, pushCD = 0, restT = 0, holding = false, bailT = 0, stat = { sub: 0, ms: 0, n: 0 };
  const WB = Math.max(...WH.map((w) => w.x)) - Math.min(...WH.map((w) => w.x));      // m, the wheelbase, from the model
  const touchGround = () => touching(["ground", "solid"]);
  function placeBody(x, y, z, q, v, w) {
    rb.setTranslation({ x, y, z }, true); rb.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); rb.setLinvel(v || { x: 0, y: 0, z: 0 }, true); rb.setAngvel(w || { x: 0, y: 0, z: 0 }, true);
    rb.resetForces(true); rb.resetTorques(true); touch.clear(); prevP.pos.set(x, y, z); curP.pos.set(x, y, z); prevP.q.copy(q); curP.q.copy(q); readBody();
  }
  const modeWheels = (riding) => { setWheelFriction(riding ? M.wheel.friction : M.wheelTumble); setBodyFriction(riding ? M.deckRiding : M.deck.friction); };      // riding: only the tyre model grips; the deck and trucks barely rub (the rider's weight must not glue them to a slope)
  // continuous collision costs the ride its speed on a curved surface (it halves the height reached up a quarter pipe), so it is on only where something is fast and thin to hit: the air, a grind, a bail
  // continuous collision: asked for in the air, a grind and a bail (setCcd), but switched on only when something thin is near (a rail, a post, a lamp or a bench: thinNear).
  // Boxes, steps and the curved mesh are thick enough for the 8 cm a step moves at most, and unsink takes care of the rest.
  // 03.12: with CCD on beside the big curved mesh of the vert ramp one engine step took 10 to 18 ms instead of 0.05, the frame fell behind,
  // the next frame caught up with more steps and the game stuttered for whole airs (frames of 100 to 250 ms). The curved mesh is a closed solid
  // and the board moves at most 8 cm a step: it does not need CCD there.
  let ccdOn = null, ccdWant = false; const setCcd = (b) => { ccdWant = b; };
  const thinNear = () => { const p = rb.translation(), v = rb.linvel(), r = 1.2 + Math.hypot(v.x, v.y, v.z) * 0.12; let near = false;
    world.collidersWithAabbIntersectingAabb(p, { x: r, y: r, z: r }, (c) => { const m = meta.get(c.handle); if (m && (m.kind === "rail" || m.kind === "post" || m.kind === "obst") && c.isEnabled()) { near = true; return false; } return true; }); return near; };
  let softOn = -1;
  const ccdNow = () => { const C = PHYS.solver.ccd, on = ccdWant && (C.all || thinNear()), soft = ccdWant && !on ? C.soft : 0;
    if (ccdOn !== on) { ccdOn = on; rb.enableCcd(on); } if (softOn !== soft) { softOn = soft; rb.setSoftCcdPrediction(soft); } };

  // ---------- Stage 2: riding ----------
  function rideFrame(dt, spin) {
    const thr = H.throttleIn(); ctl.thr = thr; ctl.spin = spin; pushCD -= dt;
    readBody(); const n = gs.count ? gs.n : new V3(0, 1, 0);
    const f0 = fwd.clone().addScaledVector(n, -fwd.dot(n)).normalize(), vt = vel.clone().addScaledVector(n, -vel.dot(n)), vf = vt.dot(f0), sp = vt.length();
    const m0 = f0.y / Math.max(1e-6, Math.hypot(f0.x, f0.z));
    // the push (A, RB / RT, Shift, W: all the same; round 10): a kick starts every `every` s while held, when a foot can reach the ground (wheels down,
    // not up a wall, not in a manual); each kick is a short eased surge along the board's way (no jump in speed), weaker the faster it already goes
    // (by the whole ground speed), a little stronger up a slope. A kick under way goes on to its end only while the wheels stay down.
    const pp = PHYS.ride.push, canPush = !H.manual && Math.abs(m0) < pp.maxSlope && gs.count >= pp.minWheels && !wallAhead(f0);
    if (thr > 0.5 && pushCD <= 0 && canPush) { kickT = 0; pushCD = pp.every; }
    if (kickT < pp.dur) {
      const u = kickT / pp.dur, e = pp.ease / pp.dur, shape = u < e ? 0.5 - 0.5 * Math.cos(Math.PI * u / e) : u > 1 - e ? 0.5 - 0.5 * Math.cos(Math.PI * (1 - u) / e) : 1;      /* eased in and out */
      const v = pp.taperAll === false ? Math.max(0, vf) : Math.max(0, vf, sp), up = 1 + pp.uphill * Math.max(0, vf >= -0.05 ? m0 : -m0);
      const dv = canPush ? Math.min(pp.maxStep, pp.accel * shape * Math.max(0, 1 - Math.pow(v / pp.ref, pp.taperPow || 1)) * up * dt) : 0; kickT += dt;
      if (dv > 0) { const d = vf >= -0.05 ? f0 : f0.clone().negate(); rb.applyImpulse({ x: d.x * mTot * dv, y: d.y * mTot * dv, z: d.z * mTot * dv }, true); }
    }
    ctl.brake = thr < -0.5;
    const tn = PHYS.ride.turn, turnT = -H.spinCurve(spin) * (sp > tn.moving ? tn.base + tn.perSpeed * clamp(sp / tn.speedRef) : tn.standstill);
    ctl.turnW += (turnT - ctl.turnW) * (1 - Math.exp(-dt / tn.lag));
    // the pumped transition: crouch on the way down a steep slope
    const m0t = vf >= 0 ? m0 : -m0;      // the slope along the way it travels (rolling backwards counts)
    const pu = PHYS.ride.pump; if (Math.abs(m0t) > pu.minSlope && m0t < 0 && H.loadIn() > pu.minLoad && sp > pu.minSpeed) { const d = vf >= 0 ? f0 : f0.clone().negate(), fall = Math.pow(Math.max(0, 1 - sp / pu.vMax), pu.power) * Math.max(pu.floor, Math.pow(sp / pu.refSpeed, pu.speedPow)), ga = pu.accel * fall * dt; rb.applyImpulse({ x: d.x * mTot * ga, y: d.y * mTot * ga, z: d.z * mTot * ga }, true); }
  }
  // a wall right in front of the nose (a ray along the board's heading at deck height): the push does not drive the board into it
  const probeO = new V3();
  function wallAhead(f) {
    const PB = PHYS.ride.walls.probe, reach = (geoHalf() + PB.reach); probeO.copy(pos).addScaledVector(upv, -PB.drop);
    const fh = new V3(f.x, 0, f.z); if (fh.lengthSq() < 1e-6) return false; fh.normalize();
    const hit = world.castRayAndGetNormal(new R.Ray({ x: probeO.x, y: probeO.y, z: probeO.z }, { x: fh.x, y: 0, z: fh.z }), reach, true, undefined, undefined, undefined, rb);
    return !!hit && Math.abs(hit.normal.y) < PHYS.ride.walls.steepNormal;
  }
  let NOSE = 0; for (let i = 0; i < deckPts.length; i += 3) NOSE = Math.max(NOSE, Math.abs(deckPts[i]));      // m, the deck's half length, from the model
  const geoHalf = () => NOSE;
  // nothing of the board stays inside a wall: after a step, the deepest wall-like overlap is moved straight out (the engine's own push-out is soft and can leave centimetres)
  const ALLC = [], near = [];
  function unsink(propagate) {
    const WL = PHYS.ride.walls; if (!ALLC.length) for (const k of ["deck", "truck", "wheel"]) for (const c of COLS[k]) ALLC.push(c);
    if (propagate) world.propagateModifiedBodyPositionsToColliders();
    near.length = 0; const c0 = rb.worldCom(), hr = NOSE + 0.05, flying = S.state !== "idle" && S.state !== "roll";      // (the ground counts too in the air and in a bail: a landing from a height must not leave the wheels in it)
    world.collidersWithAabbIntersectingAabb({ x: c0.x, y: c0.y, z: c0.z }, { x: hr, y: hr, z: hr }, (c) => { const m = meta.get(c.handle); if (m && !m.board && (m.kind !== "ground" || flying)) near.push(c); return true; });
    if (!near.length) return 0;
    let best = 0, dx = 0, dy = 0, dz = 0;
    for (const o of near) for (const c of ALLC) {
      const r = c.contactCollider(o, 0); if (!r || r.distance >= -WL.sinkTol) continue;
      const ex = r.point2.x - r.point1.x, ey = r.point2.y - r.point1.y, ez = r.point2.z - r.point1.z, L = Math.hypot(ex, ey, ez); if (L < 1e-6) continue;
      if (meta.get(o.handle).mesh) continue;      // the hip and the bowl: the engine's own contact (pushing out of a two-way curve by hand would fight it, as on the pipe)
      if (meta.get(o.handle).curved && Math.abs(ez / L) < 0.9) continue;      // the curved ground is the engine's own (pushing the board out of an arc by hand held it on a slope); only its side faces are walls
      if (Math.abs(ey / L) > WL.steepNormal && -r.distance < WL.sinkTolFloor) continue;      // a floor-like push-out (a wheel in a bump, a landing) is left to the engine unless it is deep
      if (-r.distance > best) { best = -r.distance; dx = ex / L; dy = ey / L; dz = ez / L; }
    }
    if (best <= 0) return 0;
    const m = Math.min(best + 0.0005, WL.sinkMax), p = rb.translation(); rb.setTranslation({ x: p.x + dx * m, y: p.y + dy * m, z: p.z + dz * m }, true);
    return best;
  }
  // the rider keeps the board over a steep transition: the way down the slope it was just rolling on is remembered for a moment, and an air that starts there is pulled back that way (so it drops into the curve, not onto the deck)
  const downhill = new V3(), pullDir = new V3(); let downhillAge = 1e9, pulling = false;
  function rideStep(h) {
    senseWheels();
    if (gs.count >= 2) { const nh = Math.hypot(gs.n.x, gs.n.z); if (nh > PHYS.assist.airPull.minSlope) { downhill.set(gs.n.x / nh, 0, gs.n.z / nh); downhillAge = 0; } else downhillAge += h; } else downhillAge += h;
    const RD = PHYS.ride; if (gs.count === 0) { airTimer += h; return; } airTimer = 0;
    const n = gs.n, f0 = fwd.clone().addScaledVector(n, -fwd.dot(n)).normalize(), vt = vel.clone().addScaledVector(n, -vel.dot(n)), sp = vt.length(), vf = vt.dot(f0);
    // the rider's weight on the bolts (more when crouching)
    if (!DBG.noLoad && gs.count >= 2) { const L = mTot * (RD.riderLoad + RD.crouchLoad * H.loadIn()) * Math.max(RD.loadMin, n.y) * smoothstep(0.05, RD.loadSpeed, sp) * h;
      if (H.manual) { const ax = Math.sign(H.manual.pitch) * H.geo.truckX, pt = { x: cm.x - fwd.x * ax, y: cm.y - fwd.y * ax, z: cm.z - fwd.z * ax }; rb.applyImpulseAtPoint({ x: -n.x * L, y: -n.y * L, z: -n.z * L }, pt, true); }      // in a manual the rider stands over the truck that rolls
      else rb.applyImpulse({ x: -n.x * L, y: -n.y * L, z: -n.z * L }, true); }
    // a manual: the rider holds the board on two wheels; an assist toward the pitch the game asks for (nose up on the back wheels, down on the front ones)
    if (H.manual) { const MP = PHYS.assist.manual, pNow = Math.asin(clamp(fwd.dot(n), -1, 1)), wl = wv.dot(latv); const tq = clamp(MP.kp * (H.manual.pitch - pNow) - MP.kd * wl, -MP.cap, MP.cap) * h; rb.applyTorqueImpulse({ x: latv.x * tq, y: latv.y * tq, z: latv.z * tq }, true);
      const wy = wv.dot(n), ty = -MP.yaw * (wy - ctl.turnW) * h; rb.applyTorqueImpulse({ x: n.x * ty, y: n.y * ty, z: n.z * ty }, true); }      // on two wheels the tyres hold the line less: the rider keeps the heading (it drifted 0.4 m in 2 m)
    // rolling resistance and the brake, along the travel direction
    if (sp > 1e-3 && !DBG.noRoll) {
      const upM = H.manual ? Math.max(0, (vf >= 0 ? 1 : -1) * f0.y / Math.max(0.2, Math.hypot(f0.x, f0.z))) : 0, manDec = H.manual ? PHYS.assist.manual.drag + PHYS.assist.manual.climb * upM : 0;
      const slopeK = 1 - RD.rollSlope.cut * smoothstep(RD.rollSlope.from, RD.rollSlope.to, Math.hypot(n.x, n.z) / Math.max(0.2, n.y)), dec = (manDec + (RD.rollBase + RD.rollSpeedSq * Math.min(sp, RD.rollMaxSpeed) ** 2 + (sp > RD.fast.from ? RD.fast.k * (sp - RD.fast.from) ** 2 : 0)) * slopeK + (ctl.brake ? RD.brake : 0)) * h, k = Math.min(dec, sp) * mTot / sp;
      rb.applyImpulse({ x: -vt.x * k, y: -vt.y * k, z: -vt.z * k }, true);
    }
    // steering: the lean turns the trucks; the angle comes from the yaw rate the hand asks for (and a little feedback on what the board really does)
    const wy = wv.dot(n), spd = Math.max(RD.steerMinSpeed, Math.abs(vf)), L = WB;
    const wAsk = ctl.turnW + RD.steerFeedback * (ctl.turnW - wy);
    let delta = Math.atan(wAsk * L / (2 * spd)) * (vf >= 0 ? 1 : -1); delta = clamp(delta, -RD.steerMax, RD.steerMax); ctl.delta = delta;
    const kick = sp < RD.kick.speed && Math.abs(ctl.spin) > 0.05;      // standing still: the board is turned on the spot (a kick turn), the tyres hardly hold
    const grip = kick ? RD.kick.grip : 1; if (kick) delta = 0;
    if (!DBG.noTyres) tyres(delta, grip, mTot * (G * Math.max(0.3, n.y) + RD.riderLoad + RD.crouchLoad * H.loadIn()) / gs.count, h);
    if (kick) { const tz = clamp(INERT.y * (ctl.turnW - wy) / RD.kick.tau, -RD.kick.cap, RD.kick.cap) * h; rb.applyTorqueImpulse({ x: n.x * tz, y: n.y * tz, z: n.z * tz }, true); }
  }

  // ---------- Stage 3: air ----------
  const qTmp = new Q4(), qBase = new Q4(), qA = new Q4();
  function airFrame(dt) {
    const a = H.air; if (!a) return;
    a.t += dt; const p = a.t / a.T;
    H.flipStep(a, dt);      // the flip (game.js): the free or held turn, the feet's braking after the catch, the settle; the servo below makes the body follow it
    readBody();
    const gB = H.ter(pos.x, pos.z); let baseGoal = H.tilt(H.nrm(gB));
    if (!a.dropped) for (const Rl of H.rails()) { const l = H.railAt(Rl, pos.x, pos.z); if (l.u > -0.3 && l.u < Rl.L + 0.1 && Math.abs(l.lat) < 0.5 && pos.y - l.top < 0.7 && pos.y - l.top > -0.05) { baseGoal = Rl.qInc.clone(); break; } }
    if (a.base) a.base.slerp(baseGoal, 1 - Math.exp(-dt * (a.t > PHYS.assist.base.switchAt ? PHYS.assist.base.late : PHYS.assist.base.early)));
    tqPrev.copy(tq);
    tq.copy(a.base || qTmp.identity()).multiply(H.qAxis(Y_, a.h0)).multiply(H.poseOf(a, clamp(p)));
    // the target's own turning (a rate), for the servo's feed-forward
    const dq = tq.clone().multiply(tqPrev.clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
    const s = Math.hypot(dq.x, dq.y, dq.z), ang = 2 * Math.atan2(s, dq.w); if (s > 1e-6 && dt > 0) wT.set(dq.x, dq.y, dq.z).multiplyScalar(ang / s / dt); else wT.set(0, 0, 0);
    if (wT.length() > PHYS.assist.spin.maxRate) wT.setLength(PHYS.assist.spin.maxRate);
    // how long until it comes down, and where (the catch's rail prediction uses these)
    const gh = pos.y - (H.geo.rest + gB.h); a.T = a.t + Math.max(0.02, (vel.y + Math.sqrt(Math.max(0, vel.y * vel.y + 2 * G * Math.max(0, gh)))) / G);
    a.vx = vel.x; a.vz = vel.z; a.peak = Math.max(a.peak, pos.y - H.geo.rest - (a.ground0 || 0)); a.apex = Math.max(a.apex === undefined ? -9 : a.apex, pos.y - H.geo.rest);
    if (touchGround() || touching(["rail"])) airTimer = 0; else airTimer += dt;
    if (airTimer > PHYS.assist.leftAfter) a.left = true;
  }
  function airStep(h, f) {
    readBody();
    if (H.air && H.air.left && !H.air.dropped && vel.y < 0) { const Rl = railNear(); if (Rl) { railLanding(Rl, { q: qb.clone(), vel: vel.clone() }); return; } }
    if (pulling) { const AP = PHYS.assist.airPull, vh = vel.x * pullDir.x + vel.z * pullDir.z; if (vh < AP.target) { const dv = Math.min(AP.accel * h, AP.target - vh) * mTot; rb.applyImpulse({ x: pullDir.x * dv, y: 0, z: pullDir.z * dv }, true); } } tqNow.copy(tqPrev).slerp(tq, f); servo(tqNow, wT, PHYS.assist.spin.freq, PHYS.assist.spin.torqueCap, h);      // the target turns smoothly through the frame (not in steps)
  }

  // ---------- landing ----------
  function evalPose(P) {
    // P: the pose just before the impact { q, vel }
    const up = new V3(0, 1, 0).applyQuaternion(P.q), fw2 = new V3(1, 0, 0).applyQuaternion(P.q);
    const n = H.nrm(H.ter(pos.x, pos.z)), LD = PHYS.landing, tol = LD.tolerance[S.hard ? "hard" : "easy"], cl = LD.clean[S.hard ? "hard" : "easy"], deg = (r) => Math.abs(r * 180 / Math.PI), out = { n };
    if (up.dot(n) < 0) { out.bail = "landed on its back"; return out; }
    const fh = fw2.clone().addScaledVector(n, -fw2.dot(n)); if (fh.lengthSq() < 1e-6) { out.bail = true; return out; } fh.normalize();
    const lat = new V3().crossVectors(n, fh), rollE = Math.atan2(up.dot(lat), up.dot(n)), pitchE = Math.asin(clamp(fw2.dot(n), -1, 1));
    out.rough = Math.max(0, (deg(rollE) - cl) / (tol - cl), (deg(pitchE) - cl) / (tol - cl));
    if (deg(rollE) >= tol || deg(pitchE) >= tol) { out.bail = true; return out; }
    const vt = P.vel.clone().addScaledVector(n, -P.vel.dot(n)); out.vt = vt;
    const dirT = Math.hypot(vt.x, vt.z) > 0.08 ? Math.atan2(-vt.z, vt.x) : Math.atan2(-fh.z, fh.x), hB = Math.atan2(-fh.z, fh.x);
    const rel = wrapPi(hB - dirT), mis = wrapPi(rel - Math.round(rel / Math.PI) * Math.PI); out.mis = mis; out.dirT = dirT; out.hB = hB;
    if (deg(mis) > PHYS.landing.yawLimit[S.hard ? "hard" : "easy"]) { out.bail = "came down sideways"; return out; }
    return out;
  }
  function groundLanding(P) {
    const a = H.air; if (H.flipFree(a)) { H.air = null; H.bail("still flipping when it landed"); return; }      // momentum, auto: never caught
    if (a.held) { a.w = 0; H.catchIt(); }
    H.air = null;
    const e = evalPose(P);
    if (e.bail) { H.bail(e.bail === true ? null : e.bail); return; }
    const gL = H.ter(pos.x, pos.z);
    if (gL.soft) { H.bail("landed in the grass"); return; }
    if (a.fromGrind && a.pushed && H.chain.length) H.chain[H.chain.length - 1] += " out";
    S.h = e.hB; S.dir = e.dirT; S.v = e.vt.length();
    // what the tyres did not scrub (a little at 15°, half at 45°) and the roughness of a sketchy one
    const LD = PHYS.landing, k = (1 - LD.scrubYaw * Math.abs(Math.sin(e.mis))) * (1 - LD.scrubRough * (a.rough || 0)) * LD.scrubBase, cut = (1 - k) * mTot;
    const vH = new V3(vel.x, 0, vel.z); rb.applyImpulse({ x: -vH.x * cut, y: 0, z: -vH.z * cut }, true);
    const rough = Math.min(1, Math.max(e.rough, Math.abs(e.mis) / (LD.wobbleYaw / 57.3))); S.wob = rough;
    const vy = P.vel.dot(e.n); H.susp.v += Math.max(-LD.dip.max, vy * LD.dip.gain);
    S.streak++; S.best = Math.max(S.best, S.streak);
    const sketchy = e.rough > LD.sketchyRough || Math.abs(e.mis) * 57.3 > LD.sketchyYaw;
    H.emit({ type: "land", on: gL.id || "ground", from: a.fromId || "ground", apex: a.apex, x: pos.x, z: pos.z });
    S.state = "roll"; airTimer = 0; modeWheels(true); setCcd(false);
    if (a.quiet && !H.chain.length) return;
    if (H.landManual && H.landManual()) return;      // landing with the manual held: into the manual, the combo goes on
    H.bankCombo(sketchy, a.fromGrind || a.quiet ? 0 : Math.round(a.peak * 100)); H.msgClear(); H.segUI();
  }
  // a ledge close under the board, that it comes along (a normal landing otherwise)
  function ledgeUnder(P) {
    const fw2 = new V3(1, 0, 0).applyQuaternion(P.q), up = new V3(0, 1, 0).applyQuaternion(P.q), dirT = Math.atan2(-P.vel.z, P.vel.x), hB = Math.atan2(-fw2.z, fw2.x);
    for (const Rl of H.rails()) {
      if (!Rl.ledge) continue; const l = H.railAt(Rl, pos.x, pos.z), yr = wrapPi(hB - Rl.psi);
      const over = l.u > -0.25 && l.u < Rl.L + 0.05 && Math.abs(l.lat) <= H.geo.deckHalf * Math.abs(Math.sin(yr)) + PHYS.grinds.ledge.over && pos.y - l.top > PHYS.grinds.ledge.lowest && pos.y - l.top < PHYS.grinds.ledge.reach;
      if (over && Math.abs(Math.cos(dirT - Rl.psi)) > PHYS.grinds.ledge.along) return Rl;
    }
    return null;
  }
  // a rail the board is coming down onto (falling, the trucks about to reach the bar, the bar within catch.lat of the middle of the deck): the landing counts as the rail's, whether or not the thin bar is touched
  function railNear() {
    const RC = PHYS.grinds.rail.catch, hB = Math.atan2(-fwd.z, fwd.x);
    for (const Rl of H.rails()) {
      if (Rl.ledge) continue; const l = H.railAt(Rl, pos.x, pos.z), yr = wrapPi(hB - Rl.psi), dy = pos.y - l.top;
      if (Math.abs(Math.cos(Math.atan2(-vel.z, vel.x) - Rl.psi)) <= PHYS.grinds.rail.across) continue;      // coming across it: the bar itself has to be hit
      if (l.u > -0.1 && l.u < Rl.L + 0.05 && Math.abs(l.lat) <= RC.lat + H.geo.deckHalf * Math.abs(Math.sin(yr)) * RC.lengthwise && dy > RC.lowest && dy < H.geo.o50 + RC.reach) return Rl;
    }
    return null;
  }
    // a bail on a rail: the board is thrown back off the bar by a part of what came in (a rail is steel: it springs, it does not swallow)
  const sb = new V3();
  function railBail(why, P, ev) {
    const RB = PHYS.grinds.rail; let n = ev ? normalOf(ev, P.vel.clone().negate()) : null; if (!n) n = new V3(0, 1, 0);
    const vn = P.vel.dot(n); if (vn < 0) { sb.copy(P.vel).addScaledVector(n, -vn).multiplyScalar(RB.bounceKeep).addScaledVector(n, -vn * RB.bounce); rb.setLinvel({ x: sb.x, y: sb.y, z: sb.z }, true); }
    H.bail(why);
  }
  function railLanding(Rl, P, ev) {
    const a = H.air; if (H.flipFree(a)) { H.air = null; railBail("still flipping when it landed", P, ev); return; }
    if (a.held) { a.w = 0; H.catchIt(); }
    H.air = null;
    const up = new V3(0, 1, 0).applyQuaternion(P.q), fw2 = new V3(1, 0, 0).applyQuaternion(P.q), dirT = Math.atan2(-P.vel.z, P.vel.x), hB = Math.atan2(-fw2.z, fw2.x);
    if (!Rl.ledge && Math.abs(Math.cos(dirT - Rl.psi)) <= PHYS.grinds.rail.across) { railBail("came down on the rail going across it", P, ev); return; }
    const dark = up.y < -PHYS.grinds.dark; if (!dark && up.y < PHYS.grinds.upright) { railBail(null, P, ev); return; }
    const l = H.railAt(Rl, pos.x, pos.z), sgn = Math.cos(dirT - Rl.psi) >= 0 ? 1 : -1, lean = a.two ? H.tiltIn() : 0;
    const gr = H.grindFor(wrapPi(hB - Rl.psi), lean, Rl.ledge ? l.lat * PHYS.grinds.ledge.lat : l.lat, sgn, dark, true); gr.lean = lean;
    if (gr.bail) { railBail(gr.bail, P, ev); return; }
    const vAlong = P.vel.x * Rl.dh.x + P.vel.z * Rl.dh.z; S.v = Math.abs(vAlong); S.dir = sgn > 0 ? Rl.psi : Rl.psi + Math.PI;
    H.susp.v += Math.max(-PHYS.landing.dip.max, P.vel.y * PHYS.landing.dip.gain);
    gr.rail = Rl; gr.sgn = sgn; gr.u = l.u; gr.goal = gr.yaw; gr.age = 0; H.addChain(gr.type, "grind", Rl.id); S.state = "grind"; H.grind = gr;
    modeWheels(true); setBodyFriction(M.onRail); setCcd(true);
    // what went across the rail is lost
    const keep = new V3(Rl.dh.x, 0, Rl.dh.z).multiplyScalar(vAlong); rb.setLinvel({ x: keep.x, y: Math.max(-0.3, Math.min(0, vel.y)), z: keep.z }, true);      // the fall stops on the bar (a caught board off to one side used to drop past it before the spring could centre it)
  }

  // ---------- Stage 4: grinds ----------
  const gq = new Q4(), gPrev = new Q4();
  function grindStep(h, f = 1) {
    const g = H.grind; if (!g) return; const Rl = g.rail; readBody(); g.age += h;
    const l = H.railAt(Rl, pos.x, pos.z), GR = PHYS.grinds, kb = clamp(GR.ramp.from + g.age / GR.ramp.time, 0, 1);
    // the board's pose on the rail (the same one the old animation placed it in): the servo turns the board to it
    gq.copy(H.grindPose(g)); servo(gq, new V3(), GR.poseFreq * kb, PHYS.assist.spin.torqueCap, h);
    // sideways: the board's offset from the line (z); up: pressed down onto it (the contact holds it up); along: free, the drag below
    const eLat = l.lat - g.z, vLat = vel.x * Rl.nh.x + vel.z * Rl.nh.z, aLat = -(GR.holdFreq * GR.holdFreq) * eLat * kb - 2 * GR.holdFreq * vLat * kb;
    const yT = l.top + g.y, eY = pos.y - yT, young = g.age < 0.2 && eY < 0, vyR = vel.y - Rl.d3.y * vel.dot(Rl.d3), aY = young ? Math.min(GR.youngCap || 1e9, -(GR.heightFreq * GR.heightFreq) * eY - 2 * GR.heightFreq * vyR) : (eY > 0 ? -(GR.heightFreq * GR.heightFreq) * eY : 0) - (eY > -GR.pressBand ? GR.press * G : 0) - (eY > 0 ? 2 * GR.heightFreq * vyR : 0);      /* vyR: the vertical speed off the rail's own slope (damping the plain vertical speed braked every board going up a rising rail) */      /* the first 0.2 s of a caught grind a board a little below the line is held up while the sideways spring centres it (off to one side it used to drop past the bar) */
    const dy = Rl.d3.y, nU = { x: -dy * Rl.d3.x, y: 1 - dy * dy, z: -dy * Rl.d3.z }, nL = Math.hypot(nU.x, nU.y, nU.z) || 1;      // up off the rail (square to it): the press and the hold do not push the board along a sloping rail
    rb.applyImpulse({ x: (Rl.nh.x * aLat + nU.x / nL * aY) * mTot * h, y: nU.y / nL * aY * mTot * h, z: (Rl.nh.z * aLat + nU.z / nL * aY) * mTot * h }, true);
    // the drag: wheels on steel least, wood on steel most (m/s²), more the further it is turned off the line (gravity along a sloping rail is real)
    const vA = vel.dot(Rl.d3) * g.sgn, off = Math.min(Math.abs(Math.sin(g.yaw)), Math.abs(Math.cos(g.yaw))), dec = (GR.drag[g.type] || GR.dragDefault) * (1 + GR.dragOff * off) * h;
    if (vA > 0) { const k = Math.min(dec, vA) * mTot * g.sgn; rb.applyImpulse({ x: -Rl.d3.x * k, y: -Rl.d3.y * k, z: -Rl.d3.z * k }, true); }
  }
  function grindFrame(dt, spin) {
    const g = H.grind; if (!g) return; const Rl = g.rail; readBody(); const sinA = Rl.d3.y;
    S.v = Math.max(0, vel.dot(Rl.d3) * g.sgn); S.dir = g.sgn > 0 ? Rl.psi : Rl.psi + Math.PI; S.h = Rl.psi + g.yaw;
    const l = H.railAt(Rl, pos.x, pos.z); g.u = l.u;
    const GR = PHYS.grinds, nudge = H.spinCurve(spin);
    if (nudge) {      // the left hand turns the board a little on the rail; what it grinds on follows the angle (too far and it slips off)
      const ny = g.yaw - nudge * GR.nudge * dt, gr = H.grindFor(ny, g.lean || 0, g.z, g.sgn, !!g.dark);
      if (gr.bail) { H.bail(gr.bail); return; }
      if (gr.type !== g.type) H.addChain(gr.type, "grind", Rl.id); Object.assign(g, { type: gr.type, y: gr.y, pitch: gr.pitch, yaw: ny });
    }
    const cmb = H.combo; if (cmb.cur && cmb.cur.kind === "grind") { const add = GR.points * dt; cmb.cur.p += add; cmb.pts += add; cmb.tickT -= dt; if (cmb.tickT <= 0) { cmb.tickT = 0.1; H.ui.grindTick(cmb.cur.p, cmb.pts, cmb.list.length); } }
    if (g.age > GR.stall.after && S.v < GR.stall.speed) { H.bail("stalled on the rail", GR.stall.nudge); return; }
    if (g.age > 0.08 && pos.y - (l.top + g.y) < -0.08 && vel.y - Rl.d3.y * S.v * g.sgn < -0.3) { H.bail("slipped off the rail", 1); return; }      /* (falling past it: not just below the line of a rising rail while the spring lifts it) */      // fallen past the bar: no grind goes on under it
    const nx = g.sgn > 0 ? Rl.next : Rl.prev;      // a kinked rail: past the kink the grind goes on along the next piece, the speed turned along it
    if (nx && (g.sgn > 0 ? g.u > Rl.L : g.u < 0)) {
      const vA = Math.max(0, vel.dot(Rl.d3) * g.sgn); g.rail = nx; g.u = g.sgn > 0 ? 0 : nx.L; if (H.combo.cur && H.combo.cur.kind === "grind") H.combo.cur.on = nx.id;      /* the grind counts as on the piece it ended on */
      rb.setLinvel({ x: nx.d3.x * vA * g.sgn, y: nx.d3.y * vA * g.sgn, z: nx.d3.z * vA * g.sgn }, true); S.dir = g.sgn > 0 ? nx.psi : nx.psi + Math.PI; return;
    }
    if (g.sgn > 0 ? g.u > Rl.L + GR.endMargin : g.u < -GR.endMargin) {       // off the end: it drops, and turns back straight
      const straight = Math.round(g.yaw / Math.PI) * Math.PI; H.grind = null;
      if (g.dark) { H.bail("rode off the end upside down", 2); return; }
      H.air = { t: 0, y0: pos.y, v0: vel.y, T: GR.drop, vx: vel.x, vz: vel.z, h0: Rl.psi + straight, base: Rl.qInc.clone(), peak: 0, roll: 0, yaw: 0, pitch: g.pitch || 0, wr: 0, held: false, caught: true, ok: true, fromGrind: true, dropped: true, yaw0: g.yaw - straight, name: "", snap: { roll: 0, yaw: 0, pitch: 0 }, left: true };
      tq.copy(S.state === "grind" ? gq : qb); S.state = "air"; setBodyFriction(M.deck.friction); airTimer = 0; setCcd(true);
    }
  }
  // the board's heading as the air asks for it: turned about the normal of the surface it left (on a flat that is the old heading; on a vertical wall the horizontal heading means nothing)
  const hq = new Q4(), hv = new V3();
  function headingIn(a) { if (!a || !a.base) return; readBody(); hq.copy(a.base).invert(); hv.copy(fwd).applyQuaternion(hq); if (Math.hypot(hv.x, hv.z) > 0.2) a.h0 = Math.atan2(-hv.z, hv.x); }
  const startPull = () => {
    pulling = downhillAge < PHYS.assist.airPull.memory && !PHYS.assist.airPull.skip.test(H.ter(pos.x, pos.z).id || ""); if (pulling) { pullDir.copy(downhill); return; }
    // rolling off a deck over a wall (a drop-in): pulled back to the wall, so it rides down it instead of flying out into the ramp
    const DI = PHYS.assist.dropIn; readBody(); const hx = fwd.x, hz = fwd.z, hl = Math.hypot(hx, hz) || 1, here = pos.y - H.geo.rest, ahead = H.ter(pos.x + hx / hl * DI.look, pos.z + hz / hl * DI.look).h;
    if (here - ahead > DI.drop) { pulling = true; pullDir.set(-hx / hl, 0, -hz / hl); }
  };
  function startQuietAir() {
    startPull(); readBody(); const g0 = H.ter(pos.x, pos.z), hB = Math.atan2(-fwd.z, fwd.x);
    H.air = { t: 0, y0: pos.y, v0: vel.y, T: 0.3, vx: vel.x, vz: vel.z, h0: hB, base: H.tilt(H.nrm(g0)), peak: 0, roll: 0, roll0: 0, yaw: 0, pitch: 0, wr: 0, held: false, caught: true, ok: true, quiet: true, snap: { roll: 0, yaw: 0, pitch: 0 }, name: "", two: S.ctl === "two", left: true };
    if (pulling) headingIn(H.air);
    tq.copy(qb); S.state = "air"; airTimer = 0; setCcd(true);
  }

  // ---------- the bail and what follows ----------
  function beginBail(nudge) {
    readBody(); S.state = "down"; H.phys = { t: 0 }; bailT = 0; restT = 0; setCcd(true); modeWheels(false); setBodyFriction(M.deck.friction); H.grind = null;
    if (nudge) { const w = rb.angvel(); rb.setAngvel({ x: w.x + nudge * PHYS.landing.nudge * (Math.random() - 0.5), y: w.y, z: w.z + nudge * PHYS.landing.nudge * (Math.random() - 0.5) }, true); }
    return true;
  }
  function downFrame(dt) {
    bailT += dt; readBody(); const P = H.phys; if (!P) return; P.t = bailT; if (bailT > PHYS.landing.ccdOffAfter) setCcd(false);
    // the grip face down scrapes harder than the wood
    for (const c of COLS.deck) c.setFriction(upv.y < -0.2 ? M.deckGripDown : M.deck.friction);
    const n = H.nrm(H.ter(pos.x, pos.z)), upD = upv.dot(n), SV = PHYS.landing.saved, onG = pos.y < H.geo.rest + H.ter(pos.x, pos.z).h + SV.nearGround;
    const onWheels = upD > SV.up && onG && wv.length() < SV.maxSpin && bailT > SV.minTime;
    if (onWheels) {          // it came down on its wheels: ride on, at the speed it has along its length
      const kp = P.kept, quick = bailT < SV.time; H.phys = null; S.state = vel.length() > 0.05 ? "roll" : "idle"; modeWheels(true); setCcd(false); S.wob = 0.6; airTimer = 0;
      if (kp && quick) { H.combo.pts = kp.pts; H.combo.list = kp.list; H.bankCombo(true, 0); H.setMsg("Saved it · sketchy", "hint"); } else if (kp) H.ui.bail("not round: it got away");
      return;
    }
    const RS = PHYS.landing.rest; if (vel.length() < RS.speed && wv.length() < RS.spin) restT += dt; else restT = 0;
    if (restT > RS.time || bailT > RS.giveUp) { if (P.kept) H.ui.bail(P.why); H.setMsg(`Bail · ${P.why || "it got away"} — tap to pick it up`, "bad"); H.phys = null; }
  }

  // ================= the frame =================
  const bumpV = new V3();
  function wallHit(ev, P) {
    // the board ran into the side of something: which way the face looks comes from the contact itself
    const WL = PHYS.ride.walls, vH = new V3(P.vel.x, 0, P.vel.z), sp = vH.length(); if (sp < WL.minSpeed) return false;
    const nn = normalOf(ev, vH.clone().negate()); if (!nn) return false; if (Math.abs(nn.y) > WL.steepNormal) return false;
    const up = new V3(0, 1, 0).applyQuaternion(P.q); if (Math.acos(clamp(up.dot(nn), -1, 1)) < WL.slopeAngle) return false;     // a smooth slope under the wheels is no wall
    const nh = new V3(nn.x, 0, nn.z).normalize(), d = vH.clone().normalize(), into = -d.dot(nh);
    if (into < WL.glance) {         // glancing: it turns along the face, losing a little
      const t = d.clone().addScaledVector(nh, into).normalize(), a = Math.atan2(-t.z, t.x), da = wrapPi(a - Math.atan2(-d.z, d.x));
      const k = new Q4().setFromAxisAngle(Y_, da); const qn = k.multiply(qb.clone());
      rb.setRotation({ x: qn.x, y: qn.y, z: qn.z, w: qn.w }, true);
      rb.setLinvel({ x: t.x * sp * WL.glanceKeep, y: Math.max(0, P.vel.y), z: t.z * sp * WL.glanceKeep }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      const tr = rb.translation(); rb.setTranslation({ x: tr.x + nh.x * WL.glanceNudge, y: tr.y, z: tr.z + nh.z * WL.glanceNudge }, true);
      S.wob = Math.max(S.wob || 0, 0.5); unsink(true); return true;
    }
    if (sp * into < WL.stopSpeed) {
      rb.setLinvel({ x: 0, y: Math.max(0, P.vel.y), z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); const tr = rb.translation(); rb.setTranslation({ x: tr.x + nh.x * WL.stopNudge, y: tr.y, z: tr.z + nh.z * WL.stopNudge }, true);
      H.susp.v -= 0.25; S.wob = 0.7; H.setMsg("Bumped into it · ollie up, or go round", "hint"); return true;
    }
    // a bail against a wall: the board springs back off the face (a fraction of what came in) and keeps most of what ran along it
    const vn = P.vel.x * nh.x + P.vel.z * nh.z, tx = P.vel.x - vn * nh.x, tz = P.vel.z - vn * nh.z, bn = Math.max(0, -vn) * WL.bounce;
    rb.setLinvel({ x: tx * WL.bounceKeep + nh.x * bn, y: P.vel.y, z: tz * WL.bounceKeep + nh.z * bn }, true);
    H.bail("hit an edge", WL.bailSpin); return true;
  }
  function handleStarted(list, P) {
    const st = S.state;
    for (const ev of list) {
      const kind = ev.om.kind;
      if (st === "roll" || st === "idle") {
        if (kind === "post") { H.bail("rolled into the post"); return; }
        if (kind === "obst") { H.bail("ran into the " + (ev.om.id || "thing").replace(/\d+$/, ""), 1); return; }
        if ((kind === "solid" || kind === "rail") && !ev.om.curved && wallHit(ev, P)) { if (S.state === "down") return; }
      } else if (st === "air" && H.air) {
        if (!H.air.left) continue;
        if (kind === "obst" || kind === "post") { H.air = null; H.bail(kind === "post" ? "clipped the rail" : "ran into the " + (ev.om.id || "thing").replace(/\d+$/, ""), 1); return; }
        if (kind === "rail") { if (H.air.dropped) continue; railLanding(ev.om.rail, P, ev); return; }
        if (kind === "ground" || kind === "solid") {
          const nn = normalOf(ev, new V3(0, 1, 0)); const wall = nn && nn.y < PHYS.landing.wallNormal;
          if (wall && kind === "solid" && !ev.om.curved) { H.air = null; H.bail("hit the side"); return; }
          const Rl = H.air.dropped ? null : ledgeUnder(P); if (Rl) railLanding(Rl, P, ev); else groundLanding(P); return;
        }
      }
    }
  }

  const clampLog = [], p0 = () => rb.translation();      // the cut gains, for the telemetry (under ?debug: __skateGame.phys / PH.debug().clamps)
  function substep(h, f = 1) {
    // pose before the step: what the impact is judged from
    lastP.q.copy(qb); lastP.vel.copy(vel);
    readBody(); lastP.q.copy(qb); lastP.vel.copy(vel);
    const st = S.state;
    if (st !== "air") pulling = false;
    if (st === "idle" || st === "roll") rideStep(h); else if (st === "air") airStep(h, f); else if (st === "grind") grindStep(h, f);
    if (st !== "grind" && M.quadDrag > 0) { const sp2 = vel.length(); if (sp2 > 1) { const k = Math.min(M.quadDrag * sp2 * h, 0.5) * mTot; rb.applyImpulse({ x: -vel.x * k, y: -vel.y * k, z: -vel.z * k }, true); } }
    ccdNow(); world.step(events);
    const started = drain(); unsink(false);
    { const GC = PHYS.solver.gainClamp, v1 = rb.linvel(), s1 = Math.hypot(v1.x, v1.y, v1.z), s0 = lastP.vel.length(), allow = 9.81 * h + GC.eps + (pulling ? PHYS.assist.airPull.accel * h : 0);
      if (s1 - s0 > allow && s1 > 0.5) { stat.clamp = (stat.clamp || 0) + 1; clampLog.push({ st, x: +p0().x.toFixed(2), z: +p0().z.toFixed(2), from: +s0.toFixed(2), to: +s1.toFixed(2), touch: [...touch.values()].map((t) => t.bm.kind + ">" + t.om.kind).join(","), cut: !!GC.on }); if (clampLog.length > 400) clampLog.shift();
        if (GC.on) { const k = (s0 + allow) / s1; rb.setLinvel({ x: v1.x * k, y: v1.y * k, z: v1.z * k }, true); } } }
    prevP.pos.copy(curP.pos); prevP.q.copy(curP.q);
    const p = rb.translation(), q = rb.rotation(); curP.pos.set(p.x, p.y, p.z); curP.q.set(q.x, q.y, q.z, q.w);
    if (started.length) handleStarted(started, lastP);
    if ((S.state === "roll" || S.state === "idle") && airTimer > PHYS.ride.airAfter) startQuietAir();
  }

  function update(dt, spin) {
    if (holding) return;
    const t0 = performance.now();
    DT = PHYS.solver.step; acc += Math.min(dt, PHYS.solver.maxFrame);
    // frame-level work first (the inputs are read once a frame)
    readBody();
    if (S.state === "roll" || S.state === "idle") rideFrame(dt, spin);
    else if (S.state === "air") airFrame(dt);
    else if (S.state === "grind") grindFrame(dt, spin);
    else if (S.state === "down") downFrame(dt);
    const MX = PHYS.solver.maxSubsteps, nSub = Math.min(MX, Math.floor(acc / DT)); let n = 0; while (acc >= DT && n < MX) { n++; substep(DT, n / Math.max(1, nSub)); acc -= DT; } if (acc > DT) acc = 0;
    stat.sub += n; stat.n++; stat.ms += performance.now() - t0;
    // what the game reads: the pose (interpolated between the last two steps), the speed, the heading
    const al2 = acc / DT; B.x = prevP.pos.x + (curP.pos.x - prevP.pos.x) * al2; B.y = prevP.pos.y + (curP.pos.y - prevP.pos.y) * al2; B.z = prevP.pos.z + (curP.pos.z - prevP.pos.z) * al2;
    B.q.copy(prevP.q).slerp(curP.q, al2);
    readBody();
    const st = S.state;
    if (st === "roll" || st === "idle") {
      const n2 = gs.count ? gs.n : new V3(0, 1, 0), vt2 = vel.clone().addScaledVector(n2, -vel.dot(n2)), spd = vt2.length(), f0 = fwd.clone().addScaledVector(n2, -fwd.dot(n2)); const hb = Math.atan2(-f0.z, f0.x);
      S.h = hb; S.v = spd; S.dir = spd > 0.08 ? Math.atan2(-vt2.z, vt2.x) : hb; S.turnW = ctl.turnW;
      const LN = PHYS.ride.lean, WB2 = PHYS.ride.wobble; S.lean += (spin * LN.gain * clamp(S.v / LN.speedRef) - S.lean) * (1 - Math.exp(-dt * LN.rate)); S.wob = (S.wob || 0) * Math.exp(-dt * WB2.decay);
      // the lean and the wobble are the rider's: drawn on the board about its heading (the trucks turn, the wheels stay down)
      const ax = new V3(Math.cos(S.dir), 0, -Math.sin(S.dir)); B.q.premultiply(new Q4().setFromAxisAngle(ax, S.lean + S.wob * WB2.gain * Math.sin(performance.now() / WB2.freq)));
      S.state = S.v > 0.05 ? "roll" : "idle";
      const bd = (PARK.bounds && PARK.bounds[S.mode]) || [-41.4, 57.4, -49.3, 49.3];
      if (pos.x < bd[0] || pos.x > bd[1] || pos.z < bd[2] || pos.z > bd[3]) { rb.setTranslation({ x: clamp(pos.x, bd[0], bd[1]), y: pos.y, z: clamp(pos.z, bd[2], bd[3]) }, true); rb.setLinvel({ x: 0, y: vel.y, z: 0 }, true); H.setMsg("End of the spot · R or Start to go back", "hint"); }
      if (H.ter(B.x, B.z).soft) H.bail("rolled into the grass", 1);
    } else { S.lean = 0; if (st === "air" && H.air) { S.h = Math.atan2(-fwd.z, fwd.x); } }
  }

  // ================= what the game calls =================
  function reset() {
    setLayout(S.mode); setCcd(false); H.phys = null; holding = false; acc = 0; airTimer = 0; pushCD = 0; ctl.turnW = 0; ctl.delta = 0; modeWheels(true);
    const hB = S.h, q = H.tilt(H.nrm(H.ter(B.x, B.z))).multiply(H.qAxis(Y_, hB)), y = H.geo.rest + H.ter(B.x, B.z).h + 0.001;
    placeBody(B.x, y, B.z, q, { x: Math.cos(S.dir) * S.v, y: 0, z: -Math.sin(S.dir) * S.v }); B.y = y; B.q.copy(q);
  }
  function place(x, z, dir, v) {
    setLayout(S.mode); setCcd(false); H.phys = null; holding = false; airTimer = 0; ctl.turnW = 0; modeWheels(true);
    const q = H.tilt(H.nrm(H.ter(x, z))).multiply(H.qAxis(Y_, dir)), y = H.geo.rest + H.ter(x, z).h + 0.001;
    placeBody(x, y, z, q, { x: Math.cos(dir) * v, y: 0, z: -Math.sin(dir) * v }); S.state = v > 0.05 ? "roll" : "idle";
  }
  // the pop: the tail strike is an impulse (up, and a nose-up kick); the flick's depth and speed set its size exactly as before
  function onPop(v0, fromGrind, side) {
    startPull(); readBody(); const a = H.air; modeWheels(true); setBodyFriction(M.deck.friction); airTimer = 0; setCcd(true); tq.copy(qb); tqPrev.copy(qb); wT.set(0, 0, 0);
    const jy = v0 * mTot;      // the vertical speed the flick asks for, added to whatever vertical speed the ride has
    rb.applyImpulse({ x: 0, y: jy, z: 0 }, true);
    // the tail leaves the ground first: a nose-up spin about the board's side axis
    const lat = latv.clone(); const tk = PHYS.assist.pop.tailKick; rb.applyTorqueImpulse({ x: lat.x * tk, y: lat.y * tk, z: lat.z * tk }, true);
    if (fromGrind) { const nx = Math.sin(S.dir), nz = Math.cos(S.dir), vl = vel.x * nx + vel.z * nz; rb.applyImpulse({ x: -vl * nx * mTot, y: 0, z: -vl * nz * mTot }, true); }      // out of a grind it leaves along the rail: the line-holding spring's sideways sway is not carried into the air (it made a board miss the next tube in a row)
    if (fromGrind && side) rb.applyImpulse({ x: side.x * PHYS.assist.pop.sideKick * mTot, y: 0, z: side.z * PHYS.assist.pop.sideKick * mTot }, true);
    if (a) { a.left = false; a.vx = vel.x; a.vz = vel.z; if (pulling) headingIn(a); }
    setBodyFriction(M.deck.friction);
  }
  function onPickUp() { holding = true; readBody(); }
  function teleport() { // called each frame while the pick-up animation moves B
    rb.setTranslation({ x: B.x, y: B.y, z: B.z }, true); rb.setRotation({ x: B.q.x, y: B.q.y, z: B.q.z, w: B.q.w }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    prevP.pos.copy(B); curP.pos.copy(B); prevP.q.copy(B.q); curP.q.copy(B.q); touch.clear();
  }
  function release() { holding = false; modeWheels(true); setCcd(false); airTimer = 0; }
  // tests: drop the board anywhere, in any pose, and let it go (a bail with nothing held)
  function drop({ x, y, z, q, v, w, why }) {
    setLayout(S.mode); holding = false; const qq = q instanceof Q4 ? q : new Q4(q[0], q[1], q[2], q[3]);
    placeBody(x, y, z, qq, v ? { x: v[0], y: v[1], z: v[2] } : undefined, w ? { x: w[0], y: w[1], z: w[2] } : undefined);
    H.air = null; H.grind = null; S.state = "down"; setCcd(true); modeWheels(false); setBodyFriction(M.deck.friction); bailT = 0; restT = 0; H.phys = { t: 0, why: why || "test drop", kept: null };
  }
  function debug() {
    readBody(); const eAng = 2 * Math.acos(clamp(Math.abs(tq.dot(qb)), 0, 1)) * 57.2958; return { servoErrDeg: eAng, mass: mTot, inertia: INERT.toArray(), com: com.toArray(), pos: pos.toArray(), vel: vel.toArray(), w: wv.toArray(), up: upv.toArray(), fwd: fwd.toArray(), state: S.state, grounded: gs.count, delta: ctl.delta, turnW: ctl.turnW,
      clamps: clampLog, clampN: stat.clamp || 0, pulling, downhillAge, msPerFrame: stat.n ? stat.ms / stat.n : 0, subPerFrame: stat.n ? stat.sub / stat.n : 0, touch: [...touch.values()].map((t) => t.bm.kind + ">" + t.om.kind), colliders: { deck: COLS.deck.length, truck: COLS.truck.length, wheel: COLS.wheel.length, statics: statics.length } };
  }
  // re-apply what was built from the rules (masses, materials, the solver) after a live edit
  const apply = () => {
    world.timestep = PHYS.solver.step; try { world.integrationParameters.numSolverIterations = PHYS.solver.iterations; } catch (_) {}
    for (const w of worldCols) { const m = w.mat === "steel" ? M.steel : M.concrete; w.c.setFriction(m.friction); w.c.setRestitution(m.restitution); }
    for (const c of COLS.deck) c.setRestitution(M.deck.restitution); for (const c of COLS.truck) c.setRestitution(M.truck.restitution); for (const c of COLS.wheel) c.setRestitution(M.wheel.restitution);
    for (const k of ["deck", "truck", "wheel"]) for (const c of COLS[k]) c.setMass(c.__massFn());
    rb.recomputeMassPropertiesFromColliders(); mTot = rb.mass(); readCom(); INERT.copy(inertia());
    rb.setLinearDamping(M.linearDamping); rb.setAngularDamping(M.angularDamping);
    if (S.state === "idle" || S.state === "roll") modeWheels(true); else if (S.state === "air") { modeWheels(true); setBodyFriction(M.deck.friction); }
  };
  applyHooks.push(apply);
  const resetStat = () => { stat = { sub: 0, ms: 0, n: 0 }; };
  return { DBG, config: PHYS, set: PHYS_SET, get: PHYS_GET, resetRules: PHYS_RESET, reset, place, update, onPop, onPickUp, teleport, release, beginBail, drop, debug, resetStat, setLayout, body: rb, world, get holding() { return holding; } };
}
