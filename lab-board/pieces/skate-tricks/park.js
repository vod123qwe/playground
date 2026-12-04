// The skatepark for the trick mode: a few plain concrete shapes drawn with ink edges (no textures), the rails, and what the game
// needs to ride them: the height under any point (with its slope), and the colliders for the physics when the board crashes.
// Four layouts: "flat" (nothing), "rail" (one flat rail), "park" (a kicker, a funbox with a bank, a platform, stairs and a handrail,
// a flat rail and a mini halfpipe), "street" (a street corner: sidewalk with a curb, a planter, a kicker, transfer rails and a stair plaza).
// Everything is in metres; heights are above the ground (groundY).
// Street look rule: only what you can ride or grind is textured and inked; the decoration is plain flat colour, no edges, no cast shadow.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// the mini halfpipe: two quarter pipes, radius R and height QH, around a flat bottom (R = QH: the wall is vertical at the lip, so a board that rides up flies straight up and drops back into the curve)
const R = 0.9, QH = 0.9, QD = Math.sqrt(R * R - (R - QH) * (R - QH));      // QD: how far a quarter pipe reaches across the ground
const HP = { z0: -1.6, z1: 1.6, wB: 9.18, eB: 11.58 };                       // the flat bottom runs from wB to eB
const qpH = (d) => R - Math.sqrt(Math.max(0, R * R - d * d)), qpG = (d) => d / Math.sqrt(Math.max(1e-6, R * R - d * d));
// the vert ramp: a full-size halfpipe (transition radius R, then vert metres of wall straight up, a deck behind each lip), the flat bottom between the arcs
// 24 m wide (03.12, was 8): room to carve and ride along it; a wall closes the north end (z0), the south end (z1) is open
const VT = { R: 3.0, vert: 0.3, wB: -2.25, eB: 2.25, z0: -12, z1: 12, deck: 1.5, wall: 1.0 }; VT.H = VT.R + VT.vert; VT.lipW = VT.wB - VT.R; VT.lipE = VT.eB + VT.R;
const vtH = (d) => VT.R - Math.sqrt(Math.max(0, VT.R * VT.R - d * d)), vtG = (d) => Math.min(60, d / Math.sqrt(Math.max(1e-6, VT.R * VT.R - d * d)));
const KICK = { x0: -3.2, x1: -2.0, z0: -0.6, z1: 0.6, h: 0.26 };
const BOX = { z0: 1.4, z1: 4.0, b0: -0.2, b1: 1.6, top: 0.48, s0: 4.4, step: 0.32, rise: 0.12, n: 3 };

// the street corner (x is the riding direction); every surface is a box or a wedge, so heightAt is a few rectangle tests
const SW = { x0: -14, x1: 34, z0: -6.0, z1: -3.6, h: 0.14 };                                  // sidewalk; its curb face is at z1
const PLT = { x0: 4, x1: 9, z0: 1.2, z1: 3.6, h: 0.28, w: 0.3, lawn: 0.23 };                    // planter: concrete rim w wide around a soft lawn
const SK = { x0: 0, x1: 1.2, z0: 4.6, z1: 5.8, h: 0.26 };                                      // street kicker
const PZ = { z0: -2.4, z1: 1.6, b0: 19, b1: 22, s0: 25, top: 0.6, step: 0.4, rise: 0.15, n: 3 };  // plaza: bank, flat top, then stairs down along +x
const inR = (x, z, x0, x1, z0, z1) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const GROUND = () => ({ h: 0, gx: 0, gz: 0, id: "ground", soft: false });
function streetAt(x, z) {
  let b = GROUND();
  const pick = (h, gx, id, soft = false) => { if (h > b.h) b = { h, gx, gz: 0, id, soft }; };      // the highest surface wins where pieces overlap
  if (inR(x, z, SW.x0, SW.x1, SW.z0, SW.z1)) pick(SW.h, 0, "sidewalk");
  if (inR(x, z, PLT.x0, PLT.x1, PLT.z0, PLT.z1)) {
    if (inR(x, z, PLT.x0 + PLT.w, PLT.x1 - PLT.w, PLT.z0 + PLT.w, PLT.z1 - PLT.w)) pick(PLT.lawn, 0, "lawn", true); else pick(PLT.h, 0, "planter");
  }
  if (inR(x, z, SK.x0, SK.x1, SK.z0, SK.z1)) { const k = SK.h / (SK.x1 - SK.x0); pick((x - SK.x0) * k, k, "kicker"); }
  if (z >= PZ.z0 && z <= PZ.z1) {
    if (x >= PZ.b0 && x < PZ.b1) { const k = PZ.top / (PZ.b1 - PZ.b0); pick((x - PZ.b0) * k, k, "plaza"); }
    else if (x >= PZ.b1 && x < PZ.s0) pick(PZ.top, 0, "plaza");
    else if (x >= PZ.s0 && x < PZ.s0 + PZ.n * PZ.step) pick(PZ.top - (Math.floor((x - PZ.s0) / PZ.step) + 1) * PZ.rise, 0, "plaza");
  }
  return b;
}

// the estate (Osiedle): a closed courtyard, a long concrete island in the middle; the line runs +x along the south lane
// (kicker, manual pad, bank up to a platform, three stairs down with a handrail, a flat rail off to the side), turns round the east end,
// and comes back -x along the north lane (a kicker the other way, a funbox, a bank up, three stairs down with a handrail), round the west end.
// Every piece is a box, a wedge or a step, all with x-profiles; the island's two long edges are ledges.
const EP = [];
const ebox = (x0, x1, z0, z1, h, id) => EP.push({ x0, x1, z0, z1, id, f: () => [h, 0], polys: [[[x0, 0], [x1, 0], [x1, h], [x0, h]]] });
const ewedge = (x0, x1, z0, z1, hA, hB, id) => { const k = (hB - hA) / (x1 - x0);
  EP.push({ x0, x1, z0, z1, id, f: (x) => [hA + (x - x0) * k, k], polys: [hA <= 0 ? [[x0, 0], [x1, 0], [x1, hB]] : hB <= 0 ? [[x0, 0], [x1, 0], [x0, hA]] : [[x0, 0], [x1, 0], [x1, hB], [x0, hA]]] }); };
const estairs = (xs, dir, n, step, top, rise, z0, z1, id) => { for (let i = 0; i < n; i++) { const a = xs + dir * i * step, c = a + dir * step, h = top - (i + 1) * rise; if (h > 0.001) ebox(Math.min(a, c), Math.max(a, c), z0, z1, h, id); } };
const EST = { south: [2.6, 4.6], north: [-4.6, -2.6], island: { x0: -9, x1: 9, z: 1.3, h: 0.3 }, step: 0.36, rise: 0.125, top: 0.5 };
// south lane, riding +x
ewedge(-8, -7, 2.8, 4.4, 0, 0.28, "kicker");
ebox(-3.2, 0, 2.8, 4.4, 0.18, "pad");
ewedge(1.4, 4.4, 2.6, 4.6, 0, EST.top, "bankS"); ebox(4.4, 6.4, 2.6, 4.6, EST.top, "platS"); estairs(6.4, 1, 4, EST.step, EST.top, EST.rise, 2.6, 4.6, "stairsS");
// north lane, riding -x
ewedge(8, 9, -4.4, -2.8, 0.28, 0, "kickerN");
ewedge(3.5, 5.5, -4.6, -2.6, 0.3, 0, "funbox"); ebox(1.5, 3.5, -4.6, -2.6, 0.3, "funbox"); ewedge(0, 1.5, -4.6, -2.6, 0, 0.3, "funbox");      /* low and long: you roll over it at speed */
ewedge(-4.5, -1.5, -4.6, -2.6, EST.top, 0, "bankN"); ebox(-6.5, -4.5, -4.6, -2.6, EST.top, "platN"); estairs(-6.5, -1, 4, EST.step, EST.top, EST.rise, -4.6, -2.6, "stairsN");
// the island
ebox(EST.island.x0, EST.island.x1, -EST.island.z, EST.island.z, EST.island.h, "island");
function estateAt(x, z) {
  let b = GROUND();
  for (const q of EP) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) { const [h, gx] = q.f(x); if (h > b.h) b = { h, gx, gz: 0, id: q.id, soft: false }; }
  return b;
}


// ================= the city (street, plan v4 in PARK.md): six blocks round three roads, about 160 × 100 m =================
// x runs west → east, z north → south. Everything is flush with the road: no curbs, no thresholds, no parking blocks, so riding between
// the spots is one smooth surface; the roads and the blocks differ only in paint. The main street runs E-W (z -6..6), two cross streets
// N-S (x -34..-22 and 22..34), each 12 m wide. Every spot has a straight run-up of 15 m or more, its trick area, then 10 m or more of
// run-out. Everything rideable is a box, a wedge or a step with an x-profile (every slope runs along x), so the height is a few rectangle
// tests and the physics gets one convex collider per piece. The rails and ledge edges are listed in CR and built in createPark.
// NW: ★2 the museum gap (a terrace, 6 stairs down, a bank down) and ★1 the museum ledges. N: ★11 the kicker and ★3 the fountain block.
// NE: ★4 ★5 ★6 three stair sets of 5, 7 and 10, each in its own lane. SW: ★7 bank to bank and ★12 the row (ledge, tube, flat bar).
// S: ★8 the school yard (a hubba and a handrail down 4, a long flat bar, picnic tables). SE: ★9 the tube line and ★10 the rail line.
const CP = [], CR = [];
const cbox = (x0, x1, z0, z1, h, id) => CP.push({ x0, x1, z0, z1, id, f: () => [h, 0], polys: [[[x0, 0], [x1, 0], [x1, h], [x0, h]]] });
const cwedge = (x0, x1, z0, z1, hA, hB, id) => { const k = (hB - hA) / (x1 - x0);
  CP.push({ x0, x1, z0, z1, id, f: (x) => [hA + (x - x0) * k, k], polys: [hA <= 0 ? [[x0, 0], [x1, 0], [x1, hB]] : hB <= 0 ? [[x0, 0], [x1, 0], [x0, hA]] : [[x0, 0], [x1, 0], [x1, hB], [x0, hA]]] }); };
const cstairs = (xs, dir, n, step, top, rise, z0, z1, id) => { for (let i = 0; i < n; i++) { const a = xs + dir * i * step, c = a + dir * step, h = top - (i + 1) * rise; if (h > 0.001) cbox(Math.min(a, c), Math.max(a, c), z0, z1, h, id); } };
const CT = { step: 0.36, rise: 0.15, road: 6, xRoads: [[-34, -22], [22, 34]], W: 80, D: 50 };
// a rail or a ledge edge: o = { look: "tube" (round, low) · "flat" (a flat bar) · "hand" (a handrail) · default bar, posts: [fractions], ledge,
// metal: [x, z] (the way into the solid: a steel cap is drawn on the edge), next: id (a kinked rail: the grind goes on onto that rail) }
const crail = (a, b, id, o = {}) => CR.push({ a, b, id, ...o });
// a granite ledge: a box whose two long edges are grindable and capped with steel
function cledge(x0, x1, z0, z1, h, id) {
  cbox(x0, x1, z0, z1, h, id);
  if (x1 - x0 >= z1 - z0) { crail([x0 + 0.1, h, z0], [x1 - 0.1, h, z0], id + "N", { ledge: true, metal: [0, 1] }); crail([x0 + 0.1, h, z1], [x1 - 0.1, h, z1], id + "S", { ledge: true, metal: [0, -1] }); }
  else { crail([x0, h, z0 + 0.1], [x0, h, z1 - 0.1], id + "W", { ledge: true, metal: [1, 0] }); crail([x1, h, z0 + 0.1], [x1, h, z1 - 0.1], id + "E", { ledge: true, metal: [-1, 0] }); }
}
// a handrail down a stair set (along x, from xs, n steps down from top): the nosing line + 0.32, from just before the top edge to just past the last step
const handrail = (xs, n, top, z, id, o = {}) => { const k = CT.rise / CT.step, y = (x) => top - (x - xs) * k + 0.32, a = xs - 0.2, b = xs + n * CT.step + 0.1;
  crail([a, top + 0.32, z], [b, y(b), z], id, { look: "hand", posts: [0.06, 0.94], ...o }); };
// a hubba: a sloped ledge down the south side of a stair set (z1 - 0.5 .. z1), its north edge grindable and capped with steel
const hubba = (xs, n, top, z1, id) => { const x1 = xs + n * CT.step, hA = top + 0.45, hB = 0.45, k = (hB - hA) / (x1 - xs);
  cwedge(xs, x1, z1 - 0.5, z1, hA, hB, id); crail([xs + 0.05, hA + 0.05 * k, z1 - 0.5], [x1 - 0.05, hB - 0.05 * k, z1 - 0.5], id, { ledge: true, metal: [0, 1] }); };

// ---- ★1 the museum ledges (NW, south half): two long granite ledges (0.35 and 0.5 m) and a flat bar between, riding east
cledge(-62, -48, -22.6, -22.0, 0.35, "ledgeLow"); cledge(-62, -48, -14.6, -14.0, 0.5, "ledgeHigh");
crail([-60, 0.3, -18.3], [-50, 0.3, -18.3], "plazaBar", { look: "flat", posts: [0.04, 0.5, 0.96] });
// ---- ★2 the museum gap (NW, north half): a terrace 0.9 m high; 6 stairs down east on its north half (a handrail on their north side), a bank down on its south half
const MT = { x0: -80, x1: -60, z0: -48, z1: -34, h: 0.9 };
cbox(MT.x0, MT.x1, MT.z0, MT.z1, MT.h, "terrace");
cstairs(MT.x1, 1, 6, CT.step, MT.h, CT.rise, -48, -41, "gapStairs"); handrail(MT.x1, 6, MT.h, -47.3, "gapRail");
cwedge(MT.x1, MT.x1 + 5, -41, -34, MT.h, 0, "plazaBank");
// ---- ★11 the kicker (N, north part): a kicker on open ground with 25 m of landing after it
cwedge(-4.6, -2.8, -43.5, -40.5, 0, 0.35, "kicker");      // 1.8 m long, 0.35 high (11 degrees): a pop anywhere on it counts
// ---- ★3 the fountain block (N): granite 8 × 8 m, 0.45 high, a steel-capped ledge on every side; a low round tube to the north of it
const FB = { x0: -4, x1: 4, z0: -30, z1: -22, h: 0.45 };
cbox(FB.x0, FB.x1, FB.z0, FB.z1, FB.h, "fountain");
crail([FB.x0 + 0.1, FB.h, FB.z0], [FB.x1 - 0.1, FB.h, FB.z0], "fountainN", { ledge: true, metal: [0, 1] }); crail([FB.x0 + 0.1, FB.h, FB.z1], [FB.x1 - 0.1, FB.h, FB.z1], "fountainS", { ledge: true, metal: [0, -1] });
crail([FB.x0, FB.h, FB.z0 + 0.1], [FB.x0, FB.h, FB.z1 - 0.1], "fountainW", { ledge: true, metal: [1, 0] }); crail([FB.x1, FB.h, FB.z0 + 0.1], [FB.x1, FB.h, FB.z1 - 0.1], "fountainE", { ledge: true, metal: [-1, 0] });
crail([-5, 0.3, -16], [5, 0.3, -16], "tubeF", { look: "tube", posts: [0.04, 0.5, 0.96] });
// ---- ★4 ★5 ★6 three stair sets (NE), each in its own 7 m lane, 5 m apart: a ramp up from the west (9 m), a deck (8 m), the stairs down east.
// The handrails run on the north side of their lanes (the middle stays free for the gap), the hubba on the south side of the 7.
const ST = [{ n: 5, z0: -47, z1: -40, id: "five" }, { n: 7, z0: -35, z1: -28, id: "seven" }, { n: 10, z0: -23, z1: -16, id: "ten" }];
for (const L of ST) { L.top = L.n * CT.rise; L.xs = 55; cwedge(38, 47, L.z0, L.z1, 0, L.top, L.id + "Ramp"); cbox(47, L.xs, L.z0, L.z1, L.top, L.id + "Top"); cstairs(L.xs, 1, L.n, CT.step, L.top, CT.rise, L.z0, L.z1, L.id + "Stairs"); }
handrail(55, 5, ST[0].top, ST[0].z0 + 1.6, "handrail5"); hubba(55, 7, ST[1].top, ST[1].z1, "hubba7"); handrail(55, 10, ST[2].top, ST[2].z0 + 1.6, "handrail10");
// ---- ★7 bank to bank (SW): off a deck 1.2 m high riding west, down a bank, an 18 m flat with a round rail in it, up a bank to a wall
cwedge(-42, -35, 18, 36, 1.2, 0, "deckRamp"); cbox(-52, -42, 18, 36, 1.2, "deck"); cwedge(-56, -52, 18, 36, 0, 1.2, "bankE");
cwedge(-78, -74, 18, 36, 1.2, 0, "bankW"); cbox(-80, -78, 18, 36, 2.4, "wall");
crail([-67, 0.33, 27], [-60, 0.33, 27], "bankRail", { look: "tube" });
crail([-52, 1.2, 18.1], [-52, 1.2, 35.9], "bankEdge", { ledge: true });
// ---- ★12 the row (SW, south): a granite ledge, a round tube, a flat bar and a low ledge in one straight line, 2 m apart: chain them
cledge(-62, -57, 45.4, 46.0, 0.4, "rowLedge");
crail([-55, 0.3, 45.4], [-51, 0.3, 45.4], "rowTube", { look: "tube" }); crail([-49, 0.35, 45.4], [-45, 0.35, 45.4], "rowBar", { look: "flat" });
cledge(-43, -39, 45.4, 46.0, 0.35, "rowEnd");
// ---- ★8 the school yard (S): a ramp up, a deck, 4 stairs down east with a hubba on the south side and a handrail on the north; a long flat bar; picnic tables
{ const top = 4 * CT.rise, xs = -2; cwedge(-10, -6, 20, 28, 0, top, "yardRamp"); cbox(-6, xs, 20, 28, top, "yardTop"); cstairs(xs, 1, 4, CT.step, top, CT.rise, 20, 28, "yardStairs");
  hubba(xs, 4, top, 28, "yardHubba"); handrail(xs, 4, top, 20.6, "yardRail"); }
crail([-12, 0.36, 38], [4, 0.36, 38], "yardBar", { look: "tube", posts: [0.03, 0.35, 0.65, 0.97] });
cbox(8, 9.6, 42, 46, 0.75, "table1"); cbox(13, 14.6, 42, 46, 0.75, "table2");
crail([8, 0.75, 42.1], [8, 0.75, 45.9], "table1W", { ledge: true }); crail([13, 0.75, 42.1], [13, 0.75, 45.9], "table2W", { ledge: true });
// ---- ★9 the tube line (SE): four low round tubes in a row along z = 20, 3.5 m long, 3.4 m apart: drop off one into a manual, ollie onto the next (one combo)
[[42, 0.25], [48.9, 0.3], [55.8, 0.35], [62.7, 0.3]].forEach(([x, h], i) => crail([x, h, 20], [x + 3.5, h, 20], "tube" + (i + 1), { look: "tube" }));
// ---- ★10 the rail line (SE, south): a round rail on the ground, a ramp up to a deck, then a kinked rail: flat along the deck, down 4 stairs
cwedge(50, 54, 34, 42, 0, 0.6, "lineRamp"); cbox(54, 60, 34, 42, 0.6, "lineTop"); cstairs(60, 1, 4, CT.step, 0.6, CT.rise, 34, 42, "lineStairs");
crail([38, 0.36, 36], [45, 0.36, 36], "lineFlat", { look: "tube" });
{ const k = CT.rise / CT.step, y = (x) => 0.6 - (x - 60) * k + 0.34, x1 = 60 + 4 * CT.step + 0.1;
  crail([55.5, y(60), 36], [60, y(60), 36], "lineKinkA", { look: "hand", posts: [0.05, 0.9], next: "lineKinkB" });
  crail([60, y(60), 36], [x1, y(x1), 36], "lineKinkB", { look: "hand", posts: [0.92] }); }
function cityAt(x, z) {
  let b = GROUND();
  for (const q of CP) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) { const [h, gx] = q.f(x); if (h > b.h + 1e-6) b = { h, gx, gz: 0, id: q.id, soft: false }; }
  return b;
}

// ================= the Hill (PARK.md "Hill"): a district on a slope. Three lines run down it (+x is downhill), the plaza is at the bottom =================
// Every line is a lane of its own profile (boxes, wedges, steps along x, like the city), with retaining walls where its height leaves the hill's
// slope beside it. The spacing between elements comes from the game's own numbers (PARK.md, "Hill: the numbers"): an ollie off flat ground at
// speed v reaches 0.47v / 0.57v / 0.65v (weak / normal / full pop), a pop off a 0.3 m tube onto the next one at most about 0.74v, a drop off a
// tube's end lands 1.0 to 1.4 m on, a manual must last 0.07 s (pre-crouched) or 0.17 s (a normal crouch) before it can pop. So a gap of 5 m from
// one tube's end to the next tube's start cannot be jumped at the lines' 4 to 6 m/s, but drop, manual, ollie lands on it.
const HIP = [], HIR = [];
const hbox = (x0, x1, z0, z1, h, id) => HIP.push({ x0, x1, z0, z1, id, f: () => [h, 0], polys: [[[x0, 0], [x1, 0], [x1, h], [x0, h]]] });
const hwedge = (x0, x1, z0, z1, hA, hB, id) => { const k = (hB - hA) / (x1 - x0);
  HIP.push({ x0, x1, z0, z1, id, f: (x) => [hA + (x - x0) * k, k], polys: [hA <= 0 ? [[x0, 0], [x1, 0], [x1, hB]] : hB <= 0 ? [[x0, 0], [x1, 0], [x0, hA]] : [[x0, 0], [x1, 0], [x1, hB], [x0, hA]]] }); };
const HS = { step: 0.36, rise: 0.15 };
// n risers down along +x from xs (the top edge), top height to top - n*rise; returns the x where the bottom starts
const hstairs = (xs, n, top, z0, z1, id) => { for (let i = 0; i < n; i++) hbox(xs + i * HS.step, xs + (i + 1) * HS.step, z0, z1, top - (i + 1) * HS.rise, id); return xs + n * HS.step; };
const hrail = (a, b, id, o = {}) => HIR.push({ a, b, id, ...o });
// a chain of rail pieces (a kinked tube, a rainbow, a wall's edge): each runs on onto the next
const hchain = (pts, id, o = {}) => { const n = pts.length - 1, L = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]);
  for (let i = 0; i < n; i++) { const len = L(pts[i], pts[i + 1]), posts = o.ledge ? [] : [...(i === 0 ? [Math.min(0.45, 0.5 / len)] : []), ...(i === n - 1 ? [1 - Math.min(0.45, 0.5 / len)] : []), ...(i > 0 && i < n - 1 && len > 2.5 ? [0.5] : [])];      // legs only away from the kinks: a truck that met one at a kink lost half its speed
    hrail(pts[i], pts[i + 1], id + (i + 1), { ...o, posts, next: i < n - 1 ? id + (i + 2) : undefined }); } };
const hledge = (x0, x1, z0, z1, h, base, id) => { hbox(x0, x1, z0, z1, base + h, id); hrail([x0 + 0.1, base + h, z0], [x1 - 0.1, base + h, z0], id + "N", { ledge: true, metal: [0, 1] }); hrail([x0 + 0.1, base + h, z1], [x1 - 0.1, base + h, z1], id + "S", { ledge: true, metal: [0, -1] }); };
// seam: where a wall (a ledge made of several solids) bends, the next solid starts this much lower. A grinding wheel sits a little into the
// top; level with it, the next solid's end face stopped the board dead (5.2 to 1.4 m/s, the engine's contact with a face inside the wall)
const HL = { x0: -96, top: 5.0, plazaX: -13, plazaH: 1.0, W: 70, D: [-46, 36], seam: 0.03 };
// the hill itself between the lanes: one slope from the top to the plaza's level
for (const [z0, z1] of [[-46, -40], [-24, -18], [-6, 2], [18, 36]]) { hbox(HL.x0, -89, z0, z1, HL.top, "hillTop"); hwedge(-89, HL.plazaX, z0, z1, HL.top, HL.plazaH, "hill"); }

// ---- line 1, Downhill (z -40..-24, along z = -33): a 20 m descent, a kicker, a flat tube, a gap onto a handrail down 6 stairs (the stairs to the
// right of it can be gapped, a sloping wall on its left can be ground), then a run-out with a manual pad, and a bank down into the plaza
{ const z0 = -40, z1 = -24, zl = -33;
  hbox(HL.x0, -89, z0, z1, 5.0, "dhStart"); hwedge(-89, -69, z0, z1, 5.0, 3.0, "dhSlope"); hbox(-69, -52.6, z0, z1, 3.0, "dhFlat");
  hwedge(-63.8, -62, zl - 2, zl + 2, 3.0, 3.35, "dhKicker");
  hrail([-60.3, 3.32, zl], [-55.3, 3.32, zl], "dhTube", { look: "tube" });      // the kicker's air (pop at the lip, about 5 m/s) comes down on it: measured landing at x -58.2 to -58.9
  const XS = -52.6, xb = hstairs(XS, 6, 3.0, z0, z1, "dhStairs"), k = HS.rise / HS.step, yR = (x) => 3.0 - (x - XS) * k + 0.32;
  hrail([XS - 0.2, 3.32, zl], [xb + 0.1, yR(xb + 0.1), zl], "dhRail", { look: "hand", posts: [0.2, 0.94] });      // 2.5 m from the tube's end: a pop off the end reaches it
  // the wall on the left (north): a ledge 0.45 high along the deck, then down along the stairs, its south edge grindable (one chain)
  const wz0 = -37.6, wz1 = -37.0; hbox(XS - 4, XS, wz0, wz1, 3.45, "dhWall"); hwedge(XS, xb, wz0, wz1, 3.45 - HL.seam, 2.1 + 0.45 - HL.seam, "dhWall");
  hchain([[XS - 3.9, 3.45, wz1], [XS, 3.45 - HL.seam, wz1], [xb - 0.05, 2.1 + 0.45 - HL.seam + 0.05 * k, wz1]], "dhWall", { ledge: true, metal: [0, -1] });
  hbox(xb, -18, z0, z1, 2.1, "dhRun"); hledge(-44, -39, zl - 1.3, zl + 1.3, 0.15, 2.1, "dhPad");      // 6 m after the stairs: off the handrail into a manual, ollie onto the pad
  hwedge(-18, HL.plazaX, z0, z1, 2.1, HL.plazaH, "dhBank"); }

// ---- line 2, the tube cascade (z -18..-6, along z = -12): a flat tube, a kinked tube down a bank, a rainbow tube, then down onto a low ledge;
// 5 m and 5.6 m between the tubes: a manual between them, not a jump
{ const z0 = -18, z1 = -6, zl = -12;
  hbox(HL.x0, -88, z0, z1, 5.0, "tcStart"); hwedge(-88, -74, z0, z1, 5.0, 3.5, "tcSlope"); hbox(-74, -58, z0, z1, 3.5, "tcFlat");
  hrail([-71, 3.8, zl], [-67, 3.8, zl], "tcTubeA", { look: "tube" });
  hwedge(-58, -54, z0, z1, 3.5, 2.3, "tcBank"); hchain([[-62, 3.8, zl], [-58, 3.8, zl], [-54, 2.6, zl]], "tcTubeB", { look: "tube", posts: [0.14, 0.9] });
  hbox(-54, -18, z0, z1, 2.3, "tcFlat2");
  hchain([[-48.4, 2.6, zl], [-45.9, 2.75, zl], [-43.9, 2.75, zl], [-41.4, 2.6, zl]], "tcTubeC", { look: "tube", posts: [0.1, 0.9] });      // the rainbow: 3.4 degrees up and down (12 stalled a board landing on the way up; at 6 each kink still cost up to 1.8 m/s)
  hbox(-39.4, -34.4, zl - 0.25, zl + 0.25, 2.3 + 0.3, "tcLedge"); hrail([-39.3, 2.6, zl - 0.25], [-34.5, 2.6, zl - 0.25], "tcLedgeN", { ledge: true, metal: [0, 1] }); hrail([-39.3, 2.6, zl + 0.25], [-34.5, 2.6, zl + 0.25], "tcLedgeS", { ledge: true, metal: [0, -1] });      // 2 m off the rainbow's end (a full pop off its end at 4 m/s reaches 2.6 m)
  hwedge(-18, HL.plazaX, z0, z1, 2.3, HL.plazaH, "tcExit"); }

// ---- line 3, the stair cascade (z 2..18, along z = 9): a slope off the top, a tube on the deck, 3 stairs with a handrail, a landing with a tube,
// 5 stairs with a hubba, a landing with a tube, 7 stairs to jump, a low ledge at the bottom to land on. The landings fall 4 % (it is a hill: that
// keeps a manual's speed). A wall runs all the way down on the left (z 6.4..7.0), its edge one long grind: the second route. Each tube's end is
// about 5 m from the next element: drop, manual, ollie.
{ const z0 = 2, z1 = 18, zl = 9, k = HS.rise / HS.step, G = 0.04;
  hbox(HL.x0, -93, z0, z1, 5.6, "scStart"); hwedge(-93, -86, z0, z1, 5.6, 4.4, "scSlope");
  hbox(-86, -74, z0, z1, 4.4, "scDeck"); hrail([-83, 4.7, zl], [-79, 4.7, zl], "scT1", { look: "tube" });
  const xa = hstairs(-74, 3, 4.4, z0, z1, "scStA"); hrail([-74.2, 4.72, zl], [xa + 0.1, 4.4 - (xa + 0.1 + 74) * k + 0.32, zl], "scRailA", { look: "hand", posts: [0.2, 0.92] });
  const hA0 = 3.95, hA1 = hA0 - G * (-59 - xa), hAt = (x) => hA0 - G * (x - xa);
  hwedge(xa, -59, z0, z1, hA0, hA1, "scLandA"); hrail([-68, hAt(-68) + 0.3, zl], [-64, hAt(-64) + 0.3, zl], "scT2", { look: "tube" });
  const xbb = hstairs(-59, 5, hA1, z0, z1, "scStB"), hz = zl + 0.05, hB0 = hA1 - 5 * HS.rise; hwedge(-59, xbb, hz, hz + 0.5, hA1 + 0.4, hB0 + 0.4, "scHubbaB");
  hrail([-58.95, hA1 + 0.4 - 0.05 * k, hz], [xbb - 0.05, hB0 + 0.4 + 0.05 * k, hz], "scHubbaB", { ledge: true, metal: [0, 1] });
  const hB1 = hB0 - G * (-42 - xbb), hBt = (x) => hB0 - G * (x - xbb);
  hwedge(xbb, -42, z0, z1, hB0, hB1, "scLandB"); hrail([-49.5, hBt(-49.5) + 0.3, zl], [-45.5, hBt(-45.5) + 0.3, zl], "scT3", { look: "tube" });
  const xc = hstairs(-42, 7, hB1, z0, z1, "scStC"), hR = hB1 - 7 * HS.rise;
  // the low ledge at the bottom starts under the last two steps (its top level with the second-last): a jump off the top of the 7 at 3.5 to 4.5 m/s
  // comes down 3 to 4 m on, onto it, not into its end
  hbox(xc, -18, z0, z1, hR, "scRun"); hledge(xc - 0.72, -32, zl - 0.25, zl + 0.25, 0.3, hR, "scE");
  hwedge(-18, HL.plazaX, z0, z1, hR, HL.plazaH, "scExit");
  // the wall: 0.45 above whatever is under it, its south edge one chain from the deck to the run-out
  const wz0 = 6.4, wz1 = 7.0, W = 0.4, segs = [[-84, -74, 4.4, 4.4], [-74, xa, 4.4, hA0], [xa, -59, hA0, hA1], [-59, xbb, hA1, hB0], [xbb, -42, hB0, hB1], [-42, xc, hB1, hR], [xc, -26, hR, hR]];
  segs.forEach(([a, b, hA, hB], i) => { const o = W - i * HL.seam; if (hA === hB) hbox(a, b, wz0, wz1, hA + o, "scWall"); else hwedge(a, b, wz0, wz1, hA + o, hB + o, "scWall"); });
  hchain([[-83.9, 4.4 + W, wz1], ...segs.map(([, b, , hB], i) => [i === segs.length - 1 ? b - 0.1 : b, hB + W - Math.min(i + 1, segs.length - 1) * HL.seam, wz1])], "scWall", { ledge: true, metal: [0, -1] }); }

// ---- line 4, the plaza (x -13..18 up at 1.0; below it the ground): a 12 m ledge in the middle (z -1.4..-0.6), then a fork: a low planter on
// the ledge's line splits the last 4 m. Off the north edge you are on the left, where the deck just ends (a gap down a metre); off the south edge
// on the right: a bank down, a flat bar at its foot. Both come back together on a run-out with benches. The rounds start up on the hill strip
// beside it (z -6..2), which falls into the plaza: speed without much pushing.
{ hbox(HL.plazaX, 18, -46, 36, HL.plazaH, "pzDeck"); hledge(2, 14, -1.4, -0.6, 0.45, HL.plazaH, "pzLedge");
  hbox(14.6, 18, -1.1, -0.9, HL.plazaH + 0.5, "pzPlanter");
  hwedge(18, 22, -0.9, 36, HL.plazaH, 0, "pzBank"); hrail([25, 0.35, -0.6], [31, 0.35, -0.6], "pzRail", { look: "flat", posts: [0.05, 0.5, 0.95] });
  for (const [x0, z] of [[25.5, -5], [40, -4], [46, 3], [52, -2]]) hledge(x0, x0 + 3, z - 0.25, z + 0.25, 0.4, 0, "pzBench"); }

function hillAt(x, z) {
  let b = GROUND();
  for (const q of HIP) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) { const [h, gx] = q.f(x); if (h > b.h + 1e-6) b = { h, gx, gz: 0, id: q.id, soft: false }; }
  return b;
}

// ================= the Park, 03.12 round 4 (PARK.md "Park v2"): two lines south of the old corner (z 8..28), along +x, flat ground =================
// Built like the Hill (boxes, wedges, steps along x) plus curved quarter pipes (one curved solid each, like the mini ramp). The old corner
// (kicker, funbox, mini ramp, rails at z -2.6..4) stays as it was for its three rounds.
// Spacing from the game's numbers (PARK.md "Hill: the numbers"): a pop reaches 0.47v / 0.57v / 0.65v; a manual must last 0.17 s; so 3.5 m
// from a pad's end to a bar cannot be jumped at 4 to 5 m/s, but off the end, manual, ollie lands on it.
const PKP = [], PKR = [];
const pbox = (x0, x1, z0, z1, h, id) => PKP.push({ x0, x1, z0, z1, id, f: () => [h, 0], polys: [[[x0, 0], [x1, 0], [x1, h], [x0, h]]] });
const pwedge = (x0, x1, z0, z1, hA, hB, id) => { const k = (hB - hA) / (x1 - x0);
  PKP.push({ x0, x1, z0, z1, id, f: (x) => [hA + (x - x0) * k, k], polys: [hA <= 0 ? [[x0, 0], [x1, 0], [x1, hB]] : hB <= 0 ? [[x0, 0], [x1, 0], [x0, hA]] : [[x0, 0], [x1, 0], [x1, hB], [x0, hA]]] }); };
const pstairs = (xs, n, top, z0, z1, id) => { for (let i = 0; i < n; i++) pbox(xs + i * HS.step, xs + (i + 1) * HS.step, z0, z1, top - (i + 1) * HS.rise, id); return xs + n * HS.step; };
const prail = (a, b, id, o = {}) => PKR.push({ a, b, id, ...o });
const pledge = (x0, x1, z0, z1, h, id) => { pbox(x0, x1, z0, z1, h, id); prail([x0 + 0.1, h, z0], [x1 - 0.1, h, z0], id + "N", { ledge: true, metal: [0, 1] }); prail([x0 + 0.1, h, z1], [x1 - 0.1, h, z1], id + "S", { ledge: true, metal: [0, -1] }); };
// a quarter pipe: radius R, height H (H <= R), its toe at x toe, rising along dir (+1: toward +x), a deck behind the lip
const pquarter = (toe, dir, R, H, z0, z1, deck, id) => {
  const QDq = Math.sqrt(R * R - (R - H) * (R - H)), lip = toe + dir * QDq, back = lip + dir * deck, N = 24;
  const arc = []; for (let i = 0; i <= N; i++) { const d = QDq * i / N; arc.push([toe + dir * d, R - Math.sqrt(Math.max(0, R * R - d * d))]); }
  const top = deck > 0 ? [...arc, [back, H]] : arc, poly = [[toe, 0], ...top.slice(1), [back, 0]];
  const f = (x) => { const d = (x - toe) * dir; if (d <= 0) return [0, 0]; if (d >= QDq) return [H, 0]; const s = Math.sqrt(Math.max(1e-6, R * R - d * d)); return [R - s, dir * Math.min(60, d / s)]; };
  const ap = toe - dir * 1.0, phys = [[ap, -0.3], [ap, 0], ...top, [back, -0.3]];      // the physics' piece: a metre of flat apron in front of the toe (no razor edge where the curve meets the ground)
  PKP.push({ x0: Math.min(toe, back), x1: Math.max(toe, back), z0, z1, id, f, polys: [poly], curved: phys, lip });
  return lip;
};
const PKL = { A: { z0: 8, z1: 16, zl: 12 }, B: { z0: 20, z1: 28, zl: 24 } };

// ---- line A, Flow (z 8..16): a roll-in from a 1.8 m deck, a 0.45 m pyramid (bank up, top, bank down, a rail down its south side), a spine
// (two quarters back to back, 0.45 m), a manual pad, a 1.2 m quarter at the end to turn round on
{ const { z0, z1, zl } = PKL.A;
  pbox(-18, -9, z0, z1, 1.8, "pkStart"); pwedge(-9, -3.5, z0, z1, 1.8, 0, "pkRollIn");
  pwedge(1, 4, z0, z1, 0, 0.45, "pkPyrUp"); pbox(4, 7, z0, z1, 0.45, "pkPyrTop"); pwedge(7, 10, z0, z1, 0.45, 0, "pkPyrDown");
  prail([6.7, 0.8, zl + 1.2], [10.4, 0.33, zl + 1.2], "pkDownRail", { look: "bar", posts: [0.12, 0.9] });
  const sp = 15, sQ = Math.sqrt(1.0 * 1.0 - 0.55 * 0.55); pquarter(sp - 0.25 - sQ, 1, 1.0, 0.45, z0 + 1, z1 - 1, 0.25, "pkSpineW"); pquarter(sp + 0.25 + sQ, -1, 1.0, 0.45, z0 + 1, z1 - 1, 0.25, "pkSpineE");      /* a 0.5 m flat top: over a sharp apex a board in a manual was thrown on its back */      // 0.45 m: at 3.6 to 4.2 m/s (measured at its foot) it goes over; 0.6 m sent a manual back down
  pledge(21, 25, zl - 1.3, zl + 1.3, 0.15, "pkPad");
  pquarter(31, 1, 1.8, 1.2, z0, z1, 2.0, "pkQuarter"); }

// ---- line B, Street (z 20..28): a 1.2 m start deck, a handrail down 8 stairs, a manual pad, a flat bar, a ledge, a bank up to a small deck
{ const { z0, z1, zl } = PKL.B, k = HS.rise / HS.step;
  pbox(-18, -6, z0, z1, 1.2, "pkDeckB"); const xb = pstairs(-6, 8, 1.2, z0, z1, "pkStairs");
  prail([-6.2, 1.52, zl], [xb + 0.1, 1.2 - (xb + 0.1 + 6) * k + 0.32, zl], "parkHandrail2", { look: "hand", posts: [0.2, 0.94] });
  pledge(1.2, 5.2, zl - 1.3, zl + 1.3, 0.15, "pkPadB");
  prail([8.7, 0.35, zl], [13.7, 0.35, zl], "pkFlatBar", { look: "flat", posts: [0.06, 0.5, 0.94] });
  pledge(17.2, 23.7, zl - 0.3, zl + 0.3, 0.4, "pkLedge");
  pwedge(28, 31, z0, z1, 0, 0.9, "pkBankUp"); pbox(31, 34, z0, z1, 0.9, "pkDeckEnd"); }

// ================= surfaces that slope both ways (round 5, PARK.md "Hip and bowl"): a height field h(x, z) over a footprint =================
// Each field answers the ground query itself (height, and the slope both ways from a central difference) and builds its own closed triangle
// mesh: one trimesh collider with its inner edges fixed (as the mini ramp: convex slices make wheels catch on seams), and the drawn surfaces
// from the same vertices. h returns null where the field is not (the ground or the profiles answer there).
const PKF = [];
// the hip: a square pyramid turned 45 degrees, so one crease (a hip line) points at the rider coming along +x. Its faces are planes rising at
// slope s toward a small diamond deck of half-diagonal r0 at height H; the creases are the axes through (cx, cz). In plan the two faces either
// side of a crease meet at 90 degrees.
function hipField(cx, cz, H, s, r0, id) {
  const k = s / Math.SQRT2, rb = r0 + H / k;      // rb: the base diamond's half-diagonal (where a face meets the ground)
  const h = (x, z) => { const m = Math.abs(x - cx) + Math.abs(z - cz); if (m >= rb) return null; return m <= r0 ? H : H - k * (m - r0); };
  const build = (gY) => {
    // vertices: top diamond (4), base diamond (4), base diamond again at -0.3 (4)
    const P = [], ax = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (const [a, b] of ax) P.push([cx + a * r0, H, cz + b * r0]); for (const [a, b] of ax) P.push([cx + a * rb, 0, cz + b * rb]); for (const [a, b] of ax) P.push([cx + a * rb, -0.3, cz + b * rb]);
    const T = [[0, 1, 2], [0, 2, 3]];      // the deck
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; T.push([i, 4 + i, 4 + j], [i, 4 + j, j]); T.push([4 + i, 8 + i, 8 + j], [4 + i, 8 + j, 4 + j]); }      // the faces, the skirts
    T.push([8, 10, 9], [8, 11, 10]);      // the underside
    const faces = [{ mat: "deck", tris: T.slice(0, 2) }, { mat: "face", tris: T.filter((t, n) => n >= 2 && n < 18 && (n - 2) % 4 < 2) }];
    const creases = ax.map(([a, b]) => [[cx + a * r0, H, cz + b * r0], [cx + a * rb, 0, cz + b * rb]]);
    return { P, T, faces, creases, top: ax.map(([a, b]) => [cx + a * r0, H, cz + b * r0]) };
  };
  PKF.push({ id, x0: cx - rb, x1: cx + rb, z0: cz - rb, z1: cz + rb, h, build, kind: "hip", cx, cz, H, s, r0, rb });
}
// the bowl: sunk into a deck (a plateau H high over [x0,x1] x [z0,z1]). Its flat bottom is a rounded rectangle (centre cx, cz, half sizes hx,
// hz, corner radius rc), higher at the shallow (west) end (bS) than at the deep (east) end (0); round it a transition of radius R up to the deck,
// where the coping is. Distance d from the bottom's edge (the rounded rectangle's own distance); the wall at d is R - sqrt(R^2 - d^2) above the
// bottom at the nearest edge point; it reaches the deck at d = Q = sqrt(R^2 - (R - depth)^2).
function bowlField(o) {
  const { x0, x1, z0, z1, H, cx, cz, hx, hz, rc, R, bS } = o, xs0 = cx - hx + 0.5, xs1 = cx + hx - 0.5;
  const bot = (x) => bS * Math.min(1, Math.max(0, (xs1 - x) / (xs1 - xs0)));
  const sdf = (x, z) => { const sx = Math.sign(x - cx) || 1, sz = Math.sign(z - cz) || 1, qx = Math.abs(x - cx) - (hx - rc), qz = Math.abs(z - cz) - (hz - rc), ox = Math.max(qx, 0), oz = Math.max(qz, 0), out = Math.hypot(ox, oz);
    const d = out + Math.min(Math.max(qx, qz), 0) - rc; let xb;
    if (qx > 0 && qz > 0) xb = cx + sx * (hx - rc + rc * ox / out); else if (qx > qz) xb = cx + sx * hx; else xb = x;
    return { d, xb }; };
  const Qof = (depth) => Math.sqrt(R * R - (R - depth) * (R - depth));
  const h = (x, z) => { if (x < x0 || x > x1 || z < z0 || z > z1) return null; const { d, xb } = sdf(x, z); if (d <= 0) return bot(x);
    const b = bot(xb), Q = Qof(H - b); return d >= Q ? H : b + R - Math.sqrt(Math.max(0, R * R - d * d)); };
  const build = (gY) => {
    // the bottom's edge, walked anticlockwise (seen from above) from the east side's middle: straight runs every 0.3 m, quarter arcs in 8
    const E = [], hxs = hx - rc, hzs = hz - rc, seg = (ax, az, bx, bz, nx, nz) => { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3)); for (let i = 0; i < n; i++) E.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n, nx, nz]); };
    const arc = (ccx, ccz, a0) => { for (let i = 0; i < 8; i++) { const a = a0 + (Math.PI / 2) * i / 8; E.push([ccx + rc * Math.cos(a), ccz + rc * Math.sin(a), Math.cos(a), Math.sin(a)]); } };
    seg(cx + hx, cz, cx + hx, cz + hzs, 1, 0); arc(cx + hxs, cz + hzs, 0); seg(cx + hxs, cz + hz, cx - hxs, cz + hz, 0, 1); arc(cx - hxs, cz + hzs, Math.PI / 2);
    seg(cx - hx, cz + hzs, cx - hx, cz - hzs, -1, 0); arc(cx - hxs, cz - hzs, Math.PI); seg(cx - hxs, cz - hz, cx + hxs, cz - hz, 0, -1); arc(cx + hxs, cz - hzs, Math.PI * 1.5); seg(cx + hx, cz - hzs, cx + hx, cz, 1, 0);
    const NJ = 16, n = E.length, P = [], T = [];
    // the wall: rings j = 0 (the bottom's edge) .. NJ (the rim), evenly in the arc's angle (fine where it is steep)
    for (const [ex, ez, nx, nz] of E) { const b = bot(ex), Q = Qof(H - b), th = Math.asin(Math.min(1, Q / R));
      for (let j = 0; j <= NJ; j++) { const t = th * j / NJ, d = R * Math.sin(t); P.push([ex + nx * d, j === NJ ? H : b + R * (1 - Math.cos(t)), ez + nz * d, d, Q]); } }
    const W = (i, j) => (i % n) * (NJ + 1) + j, wall = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < NJ; j++) wall.push([W(i, j), W(i + 1, j), W(i + 1, j + 1)], [W(i, j), W(i + 1, j + 1), W(i, j + 1)]);
    // the bottom: the edge ring triangulated (its own vertices, the wall's ring j = 0)
    const ring0 = E.map((_, i) => W(i, 0)), botT = THREE.ShapeUtils.triangulateShape(ring0.map((v) => new THREE.Vector2(P[v][0], P[v][2])), []).map(([a, b, c]) => [ring0[a], ring0[b], ring0[c]]);
    // the deck: the plateau's outline with the rim as a hole
    const rim = E.map((_, i) => W(i, NJ)), o0 = P.length; P.push([x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1]);
    const contour = [o0, o0 + 1, o0 + 2, o0 + 3], deckT = THREE.ShapeUtils.triangulateShape(contour.map((v) => new THREE.Vector2(P[v][0], P[v][2])), [rim.map((v) => new THREE.Vector2(P[v][0], P[v][2]))])
      .map((t) => t.map((k) => (k < 4 ? contour[k] : rim[k - 4])));
    // the plateau's sides and underside (closed: one solid)
    const u0 = P.length; P.push([x0, -0.3, z0], [x1, -0.3, z0], [x1, -0.3, z1], [x0, -0.3, z1]);
    const sides = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; sides.push([o0 + i, u0 + i, u0 + j], [o0 + i, u0 + j, o0 + j]); } sides.push([u0, u0 + 2, u0 + 1], [u0, u0 + 3, u0 + 2]);
    T.push(...wall, ...botT, ...deckT, ...sides);
    return { P, T, faces: [{ mat: "wall", tris: wall, radial: true }, { mat: "bottom", tris: botT }, { mat: "deck", tris: deckT }, { mat: "side", tris: sides.slice(0, 8) }], rim: rim.map((v) => P[v]), edge: ring0.map((v) => P[v]), E, NJ, W };
  };
  PKF.push({ id: o.id, x0, x1, z0, z1, h, build, kind: "bowl", o, Qof, bot, sdf });
}
// line C (z 32..44): a roll-in, the hip, a bank up onto the bowl's deck; the bowl
hipField(-6, 38, 1.2, 0.7, 0.5, "pkHip");
// round 8: about 1.45 x in plan (was a 6 x 4 m bottom, about 10 x 8 m at the rim): a 10.4 x 6.8 m bottom, about 14.3 x 10.7 m at the rim; same 2 m
// transition, same depths (1.2 m shallow end, 1.8 m deep end); the corners a little rounder
bowlField({ id: "pkBowl", x0: 8, x1: 28, z0: 30, z1: 46, H: 1.8, cx: 18, cz: 38, hx: 5.2, hz: 3.4, rc: 2.0, R: 2.0, bS: 0.6 });
pbox(-26, -18, 32, 44, 1.8, "pkStartC"); pwedge(-18, -13, 32, 44, 1.8, 0, "pkRollInC"); pwedge(2, 8, 30, 46, 0, 1.8, "pkBowlBank");
const fieldAt = (x, z) => { let best = null;
  for (const F of PKF) { if (x < F.x0 || x > F.x1 || z < F.z0 || z > F.z1) continue; const hh = F.h(x, z); if (hh == null || (best && hh <= best.h)) continue;
    const e = 0.01, hx1 = F.h(x + e, z), hx0 = F.h(x - e, z), hz1 = F.h(x, z + e), hz0 = F.h(x, z - e);
    const gx = hx1 != null && hx0 != null ? (hx1 - hx0) / (2 * e) : hx1 != null ? (hx1 - hh) / e : hx0 != null ? (hh - hx0) / e : 0, gz = hz1 != null && hz0 != null ? (hz1 - hz0) / (2 * e) : hz1 != null ? (hz1 - hh) / e : hz0 != null ? (hh - hz0) / e : 0;
    best = { h: hh, gx: Math.max(-60, Math.min(60, gx)), gz: Math.max(-60, Math.min(60, gz)), id: F.id, soft: false }; }
  return best; };

function parkAt(x, z) {
  let b = GROUND();
  for (const q of PKP) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) { const [h, gx] = q.f(x); if (h > b.h + 1e-6) b = { h, gx, gz: 0, id: q.id, soft: false }; }
  const f = fieldAt(x, z); if (f && f.h > b.h - 1e-6) b = f;      // the hip and the bowl: slopes both ways
  return b;
}

// READ: a bank's concrete: the same grain, a few faint trowel sweeps, and two fine fall lines per tile (they run down the slope: an extruded
// side's u is along the profile, v across it), so an incline reads as one in a technical-drawing way
function slopeTex() {
  if (typeof document === "undefined") return null;
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
  g.fillStyle = "#eeebe5"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 4200; i++) { const d = Math.random() < 0.55; g.fillStyle = d ? `rgba(60,58,52,${0.06 + Math.random() * 0.12})` : `rgba(255,255,255,${0.12 + Math.random() * 0.15})`; g.fillRect(Math.random() * S, Math.random() * S, 1, 1); }
  g.lineWidth = 6; for (let i = 0; i < 7; i++) { const x = Math.random() * S, y = Math.random() * S, r = 40 + Math.random() * 90; g.strokeStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.05})`; g.beginPath(); g.arc(x, y, r, Math.random() * 6, Math.random() * 6 + 1.4); g.stroke(); }      // trowel sweeps
  g.fillStyle = "rgba(60,54,44,0.2)"; for (const y of [S * 0.25, S * 0.75]) g.fillRect(0, y, S, 1);      // the fall lines
  g.strokeStyle = "rgba(40,38,34,0.18)"; g.lineWidth = 2; g.strokeRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(2, 2); return t;
}
// READ: brushed steel: fine streaks along the bar (a cylinder's v runs along it)
function brushedTex() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas"); c.width = 64; c.height = 256; const g = c.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 160; i++) { const v = 150 + Math.random() * 105; g.fillStyle = `rgba(${v},${v},${v},${0.25 + Math.random() * 0.4})`; g.fillRect(Math.random() * 64, 0, 1, 256); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// one speckled concrete tile (1 m, with faint slab joints) for everything rideable in the street
function concreteTex(calm = 1, base = "#d6d3cd") {      // calm < 1: the grain and the joints fainter (READ: the big decks, calmer than the pieces on them)
  if (typeof document === "undefined") return null;
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = Math.random() < 0.6 ? `rgba(60,58,52,${(0.05 + Math.random() * 0.08) * calm})` : `rgba(255,255,255,${(0.12 + Math.random() * 0.15) * calm})`;
    g.fillRect(Math.random() * S, Math.random() * S, 1 + (Math.random() < 0.15), 1 + (Math.random() < 0.15));
  }
  for (let i = 0; i < 5000; i++) { const d = Math.random() < 0.55; g.fillStyle = d ? `rgba(60,58,52,${(0.1 + Math.random() * 0.16) * calm})` : `rgba(255,255,255,${(0.16 + Math.random() * 0.18) * calm})`; g.fillRect(Math.random() * S, Math.random() * S, 1, 1); }      // SPEED: a finer grain
  g.strokeStyle = `rgba(40,38,34,${0.22 * calm})`; g.lineWidth = 2; g.strokeRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(2, 2);   // extruded UVs are in metres: a 0.5 m tile (the joints show the speed)
  return t;
}

export function createPark({ groundY }) {
  const group = new THREE.Group();
  const conc = new THREE.MeshStandardMaterial({ color: "#dcd9d3", roughness: 0.96 });
  const ink = new THREE.LineBasicMaterial({ color: "#1d1d1b", transparent: true, opacity: 0.55 });      /* READ: a crisper line at every edge and slope change (was 0.42) */
  // READ (PARK.md "Readability"): value contrast first. Steel is a dark metal with a white highlight along its top and a polished (light, glossy)
  // strip where it is ground; the pieces are a light concrete over darker, calmer decks and ground; banks and kickers a warmer tone
  const steel = new THREE.MeshStandardMaterial({ color: "#545b63", metalness: 0.3, roughness: 0.4 })      /* little metalness: a fully metal bar mirrors the pale sky and reads light */, dark = new THREE.MeshStandardMaterial({ color: "#3a3b3e", metalness: 0.6, roughness: 0.5 });
  const tconc = new THREE.MeshStandardMaterial({ color: "#ffffff", map: concreteTex(1, "#eeebe5"), roughness: 0.96 });   // the textured concrete of the street's rideables
  const bconc = new THREE.MeshStandardMaterial({ color: "#dccbad", map: slopeTex(), roughness: 0.92 });      // its own texture: trowel marks and fine fall lines      // banks and kickers: a warmer, slightly darker tone
  const gconc = new THREE.MeshStandardMaterial({ color: "#ffffff", map: concreteTex(0.55, "#aca69c"), roughness: 0.97 });      // the big decks and run-outs (over 40 m²): calmer
  // READ: a surface is shaded by its slope (flat as lit; an incline a notch darker, a vertical face darker still): banks, kickers, quarters,
  // the Hill's descents and the sides of every piece read against the flat around them in any light
  const slopeShade = (mat, K) => { mat.userData.slK0 = K; mat.userData.slK = { value: K }; mat.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(mat, sh); sh.uniforms.uSlK = mat.userData.slK;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vSl;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSl = sqrt(max(0.0, 1.0 - normal.y * normal.y));");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSl;\nuniform float uSlK;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= 1.0 - uSlK * smoothstep(0.03, 0.5, vSl);"); };
    mat.customProgramCacheKey = () => "slope"; };
  slopeShade(tconc, 0.2); slopeShade(bconc, 0.24); slopeShade(gconc, 0.2);
  steel.map = brushedTex();      // brushed along the bar
  const matOf = (q) => isBank(q) ? bconc : (q.x1 - q.x0) * (q.z1 - q.z0) > 40 ? gconc : tconc;
  // ---- the look switch (PARK.md "Look switch"): the same pieces, two sets of surfaces. technical = as before round 4 (one textured concrete,
  // a light full metal, the old park's plain concrete, no marks); textured = the readability pass. setLook (exported; game.js calls it) swaps
  // the materials' properties and shows or hides the marks that only the textured look has (lookOnly: contact shadows, nosings, copings,
  // highlights, waxed strips). Geometry, colliders and heights are the same in both.
  const texT = concreteTex(), lookOnly = [], oldK = new THREE.MeshStandardMaterial(), oldB = new THREE.MeshStandardMaterial(); let roadMat = null;
  slopeShade(oldK, 0.24); slopeShade(oldB, 0.2);
  const PLAIN = { color: "#dcd9d3", map: null, roughness: 0.96 };
  const LOOK = {
    technical: { steel: { color: "#c9ccd1", metalness: 1, roughness: 0.28, map: null }, tconc: { map: texT }, bconc: { color: "#ffffff", map: texT, roughness: 0.96 }, gconc: { map: texT, roughness: 0.96 }, oldK: PLAIN, oldB: PLAIN, ink: 0.42, road: 0.16, slope: 0 },
    textured: { steel: { color: "#545b63", metalness: 0.3, roughness: 0.4, map: steel.map }, tconc: { map: tconc.map }, bconc: { color: "#dccbad", map: bconc.map, roughness: 0.92 }, gconc: { map: gconc.map, roughness: 0.97 },
      oldK: { color: "#dccbad", map: bconc.map, roughness: 0.92 }, oldB: { color: "#ffffff", map: tconc.map, roughness: 0.96 }, ink: 0.55, road: 0.42, slope: 1 },
  };
  function setLook(l) {
    const L = LOOK[l] || LOOK.textured;
    for (const [m, k] of [[steel, "steel"], [tconc, "tconc"], [bconc, "bconc"], [gconc, "gconc"], [oldK, "oldK"], [oldB, "oldB"]]) {
      const o = L[k]; if (o.color) m.color.set(o.color); if (o.metalness != null) m.metalness = o.metalness; if (o.roughness != null) m.roughness = o.roughness;
      if ("map" in o && m.map !== o.map) { m.map = o.map; m.needsUpdate = true; } if (m.userData.slK) m.userData.slK.value = m.userData.slK0 * L.slope; }
    ink.opacity = L.ink; if (roadMat) roadMat.opacity = L.road; for (const o of lookOnly) o.visible = l !== "technical";
  }
  const waxM = new THREE.MeshStandardMaterial({ color: "#d3d8de", metalness: 0.6, roughness: 0.12 }), noseM = new THREE.MeshStandardMaterial({ color: "#3d4044", metalness: 0.5, roughness: 0.45 });
  const hlM = new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }), hlPts = {};      // the highlights, one LineSegments per layout at the end
  const hl = (A, B, layout, lift = 0.0015) => { (hlPts[layout] = hlPts[layout] || []).push(A.x, A.y + lift, A.z, B.x, B.y + lift, B.z); };
  // a bank or a kicker: a piece whose top slopes (not a hill's own slope, a lane's descent, a hubba or a wall), or anything called a kicker
  const sloped = (q) => q.polys.some((pl) => pl.some(([x, y], i) => { const [x2, y2] = pl[(i + 1) % pl.length]; return y > 0.001 && y2 > 0.001 && Math.abs(y2 - y) > 0.001 && Math.abs(x2 - x) > 0.001; }) || pl.length === 3);
  const isBank = (q) => /kick/i.test(q.id || "") || (sloped(q) && !/hill|Slope$|Land|Hubba|Wall/i.test(q.id || ""));
  const parts = { rail: new THREE.Group(), park: new THREE.Group(), street: new THREE.Group(), estate: new THREE.Group(), vert: new THREE.Group(), city: new THREE.Group(), hill: new THREE.Group() }; group.add(parts.rail, parts.park, parts.street, parts.estate, parts.vert, parts.city, parts.hill);
  const profiles = [];                         // [{ pts: [[x, y]...], z0, z1, layout }] — the solids as drawn
  const convex = [];                           // the same solids cut into convex pieces (counter-clockwise profiles): the physics' colliders, exactly their shape
  const cvx = (poly, z0, z1, layout, curved = false) => convex.push({ poly, z0, z1, layout, curved });
  const curved = [], meshes = [];      // meshes: closed triangle meshes in world space (the hip, the bowl): one trimesh collider each                           // PHYS: the curved solids as one fine profile each (48 facets): phys.js makes each a single trimesh with its inner edges fixed

  // a solid from a side profile (x, height), pushed out along z; drawn with its edges (the curve keeps a line per facet)
  function solid(pts, z0, z1, layout, material = conc) {
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false, curveSegments: 1 });
    const m = new THREE.Mesh(g, material); m.position.set(0, groundY, z0); m.castShadow = m.receiveShadow = true;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 1), ink); e.position.copy(m.position);
    parts[layout].add(m, e); profiles.push({ pts, z0, z1, layout });
  }
  // ---- the park
  solid([[KICK.x0, 0], [KICK.x1, 0], [KICK.x1, KICK.h]], KICK.z0, KICK.z1, "park", oldK);
  {
    const p = [[BOX.b0, 0], [BOX.b1, BOX.top], [BOX.s0, BOX.top]];
    for (let i = 0; i < BOX.n; i++) { const x = BOX.s0 + i * BOX.step, y = BOX.top - (i + 1) * BOX.rise; p.push([x, y], [x + BOX.step, y]); }
    p.push([BOX.s0 + BOX.n * BOX.step, 0]);
    solid(p, BOX.z0, BOX.z1, "park", oldB);
  }
  {
    const N = 16, w = [[HP.wB - QD - 0.8, 0], [HP.wB - QD - 0.8, QH], [HP.wB - QD, QH]], e = [[HP.eB, 0]];
    for (let i = 1; i <= N; i++) { const d = QD * (1 - i / N); w.push([HP.wB - d, qpH(d)]); }
    for (let i = 1; i <= N; i++) { const d = QD * (i / N); e.push([HP.eB + d, qpH(d)]); }
    e.push([HP.eB + QD + 0.8, QH], [HP.eB + QD + 0.8, 0]);
    solid(w, HP.z0, HP.z1, "park", oldK); solid(e, HP.z0, HP.z1, "park", oldK);
  }
  {      // PHYS: the same two quarter pipes, cut finer (a wheel rolls over many separate convex pieces badly: it catches on their edges)
    const NF = 48, wf = [[HP.wB - QD - 0.8, 0], [HP.wB - QD - 0.8, QH], [HP.wB - QD, QH]], ef = [[HP.eB, 0]];
    for (let i = 1; i <= NF; i++) { const d = QD * (1 - i / NF); wf.push([HP.wB - d, qpH(d)]); }
    for (let i = 1; i <= NF; i++) { const d = QD * (i / NF); ef.push([HP.eB + d, qpH(d)]); }
    ef.push([HP.eB + QD + 0.8, QH], [HP.eB + QD + 0.8, 0]);
    {      // one piece with the flat bottom between the arcs: a wheel rolling from the flat onto a curve crosses no seam (two bodies meeting at a razor edge on the ground knocked it: a tenth of its energy was lost at each entry)
      const full = [[HP.wB - QD - 0.8, -0.3], ...wf.slice(1), ...ef.slice(1, -1), [HP.eB + QD + 0.8, -0.3]];
      curved.push({ pts: full, z0: HP.z0, z1: HP.z1, layout: "park" });
    }
  }
  // the convex pieces: the kicker, the bank, the platform, each step, each deck, and thin slices under each quarter pipe's curve
  cvx([[KICK.x0, 0], [KICK.x1, 0], [KICK.x1, KICK.h]], KICK.z0, KICK.z1, "park");
  cvx([[BOX.b0, 0], [BOX.b1, 0], [BOX.b1, BOX.top]], BOX.z0, BOX.z1, "park");
  cvx([[BOX.b1, 0], [BOX.s0, 0], [BOX.s0, BOX.top], [BOX.b1, BOX.top]], BOX.z0, BOX.z1, "park");
  for (let i = 0; i < BOX.n; i++) { const x = BOX.s0 + i * BOX.step, y = BOX.top - (i + 1) * BOX.rise; if (y > 1e-4) cvx([[x, 0], [x + BOX.step, 0], [x + BOX.step, y], [x, y]], BOX.z0, BOX.z1, "park"); }
  {
    const N = 16, tw = HP.wB - QD, te = HP.eB + QD;
    cvx([[tw - 0.8, 0], [tw, 0], [tw, QH], [tw - 0.8, QH]], HP.z0, HP.z1, "park");
    cvx([[te, 0], [te + 0.8, 0], [te + 0.8, QH], [te, QH]], HP.z0, HP.z1, "park");
    for (let i = 0; i < N; i++) {
      { const da = QD * (1 - i / N), db = QD * (1 - (i + 1) / N), xa = HP.wB - da, xb = HP.wB - db, ya = qpH(da), yb = qpH(db);
        cvx(yb < 1e-4 ? [[xa, 0], [xb, 0], [xa, ya]] : [[xa, 0], [xb, 0], [xb, yb], [xa, ya]], HP.z0, HP.z1, "park", true); }
      { const da = QD * (i / N), db = QD * ((i + 1) / N), xa = HP.eB + da, xb = HP.eB + db, ya = qpH(da), yb = qpH(db);
        cvx(ya < 1e-4 ? [[xa, 0], [xb, 0], [xb, yb]] : [[xa, 0], [xb, 0], [xb, yb], [xa, ya]], HP.z0, HP.z1, "park", true); }
    }
  }

  // ---- the vert ramp
  {
    const N = 64, wv = [[VT.lipW - VT.deck, 0], [VT.lipW - VT.deck, VT.H], [VT.lipW, VT.H], [VT.lipW, VT.R]], ev = [[VT.eB, 0]];
    for (let i = 1; i <= N; i++) { const d = VT.R * (1 - i / N); wv.push([VT.wB - d, vtH(d)]); }
    for (let i = 1; i <= N; i++) { const d = VT.R * (i / N); ev.push([VT.eB + d, vtH(d)]); }
    ev.push([VT.lipE, VT.H], [VT.lipE + VT.deck, VT.H], [VT.lipE + VT.deck, 0]);
    const w2 = [[VT.lipW - VT.deck, 0], [VT.lipW - VT.deck, VT.H], [VT.lipW, VT.H], [VT.lipW, VT.R]], e2 = [[VT.eB, 0]];
    for (let i = 1; i <= 16; i++) { const d = VT.R * (1 - i / 16); w2.push([VT.wB - d, vtH(d)]); }
    for (let i = 1; i <= 16; i++) { const d = VT.R * (i / 16); e2.push([VT.eB + d, vtH(d)]); }
    e2.push([VT.lipE, VT.H], [VT.lipE + VT.deck, VT.H], [VT.lipE + VT.deck, 0]);
    solid(w2, VT.z0, VT.z1, "vert"); solid(e2, VT.z0, VT.z1, "vert");
    cvx([[VT.lipW - VT.deck, 0], [VT.lipW, 0], [VT.lipW, VT.H], [VT.lipW - VT.deck, VT.H]], VT.z0, VT.z1, "vert");
    cvx([[VT.lipE, 0], [VT.lipE + VT.deck, 0], [VT.lipE + VT.deck, VT.H], [VT.lipE, VT.H]], VT.z0, VT.z1, "vert");
    curved.push({ pts: [[VT.lipW - VT.deck, -0.3], ...wv.slice(1), ...ev.slice(0, -1), [VT.lipE + VT.deck, -0.3]], z0: VT.z0, z1: VT.z1, layout: "vert" });
    // the wall across the north end: as high as the decks plus a metre, from the back of one deck to the back of the other
    const wx0 = VT.lipW - VT.deck, wx1 = VT.lipE + VT.deck, wp = [[wx0, 0], [wx1, 0], [wx1, VT.H + VT.wall], [wx0, VT.H + VT.wall]];
    solid(wp, VT.z0 - 0.4, VT.z0, "vert"); cvx(wp, VT.z0 - 0.4, VT.z0, "vert");
  }

  // ---- the street: rideables (textured, inked, casting shadows), then the decoration (flat colour, nothing else)
  const sbox = (x0, x1, z0, z1, h) => { solid([[x0, 0], [x1, 0], [x1, h], [x0, h]], z0, z1, "street", tconc); cvx([[x0, 0], [x1, 0], [x1, h], [x0, h]], z0, z1, "street"); };
  sbox(SW.x0, SW.x1, SW.z0, SW.z1, SW.h);
  {
    const k = [[SK.x0, 0], [SK.x1, 0], [SK.x1, SK.h]]; solid(k, SK.z0, SK.z1, "street", tconc); cvx(k, SK.z0, SK.z1, "street");
    const p = [[PZ.b0, 0], [PZ.b1, PZ.top], [PZ.s0, PZ.top]];
    for (let i = 0; i < PZ.n; i++) { const x = PZ.s0 + i * PZ.step, y = PZ.top - (i + 1) * PZ.rise; p.push([x, y], [x + PZ.step, y]); }
    p.push([PZ.s0 + PZ.n * PZ.step, 0]); solid(p, PZ.z0, PZ.z1, "street", tconc);
    cvx([[PZ.b0, 0], [PZ.b1, 0], [PZ.b1, PZ.top]], PZ.z0, PZ.z1, "street");
    cvx([[PZ.b1, 0], [PZ.s0, 0], [PZ.s0, PZ.top], [PZ.b1, PZ.top]], PZ.z0, PZ.z1, "street");
    for (let i = 0; i < PZ.n; i++) { const x = PZ.s0 + i * PZ.step, y = PZ.top - (i + 1) * PZ.rise; cvx([[x, 0], [x + PZ.step, 0], [x + PZ.step, y], [x, y]], PZ.z0, PZ.z1, "street"); }
  }
  {
    // the planter rim is one ring (a hole in the plan view), so no seams show on its top; the plan's z is flipped because the extrusion is turned upright
    const sh = new THREE.Shape([[PLT.x0, -PLT.z1], [PLT.x1, -PLT.z1], [PLT.x1, -PLT.z0], [PLT.x0, -PLT.z0]].map(([x, y]) => new THREE.Vector2(x, y)));
    const a = PLT.x0 + PLT.w, b = PLT.x1 - PLT.w, c = -(PLT.z1 - PLT.w), d = -(PLT.z0 + PLT.w);
    sh.holes.push(new THREE.Path([[a, c], [a, d], [b, d], [b, c]].map(([x, y]) => new THREE.Vector2(x, y))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: PLT.h, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, tconc); m.position.y = groundY; m.castShadow = m.receiveShadow = true;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 1), ink); e.position.copy(m.position); parts.street.add(m, e);
    const w = PLT.w, h = PLT.h;
    cvx([[PLT.x0, 0], [PLT.x1, 0], [PLT.x1, h], [PLT.x0, h]], PLT.z0, PLT.z0 + w, "street");
    cvx([[PLT.x0, 0], [PLT.x1, 0], [PLT.x1, h], [PLT.x0, h]], PLT.z1 - w, PLT.z1, "street");
    cvx([[PLT.x0, 0], [PLT.x0 + w, 0], [PLT.x0 + w, h], [PLT.x0, h]], PLT.z0 + w, PLT.z1 - w, "street");
    cvx([[PLT.x1 - w, 0], [PLT.x1, 0], [PLT.x1, h], [PLT.x1 - w, h]], PLT.z0 + w, PLT.z1 - w, "street");
    cvx([[a, 0], [b, 0], [b, PLT.lawn], [a, PLT.lawn]], PLT.z0 + w, PLT.z1 - w, "street");      // the lawn is soft for the rider, but a crashed board still lands on it
  }
  // decoration: plain flat colour, no ink, no cast shadow
  const flatMats = {};
  const fm = (col, fs) => flatMats[col + fs] || (flatMats[col + fs] = new THREE.MeshStandardMaterial({ color: col, roughness: 1, flatShading: !!fs }));
  const deco = (geo, col, x, y, z, fs) => { const m = new THREE.Mesh(geo, fm(col, fs)); m.position.set(x, groundY + y, z); m.castShadow = false; m.receiveShadow = true; m.userData.decor = true; parts.street.add(m); return m; };
  const dbox = (x0, x1, z0, z1, y0, y1, col) => deco(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), col, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const dcyl = (r, h, x, y0, z, col, seg = 10) => deco(new THREE.CylinderGeometry(r, r, h, seg), col, x, y0 + h / 2, z);
  const WARM = "#cfcac2", WARM2 = "#bdb8b0";
  const obstacles = [], boxBodies = [];                // cylinders standing on what is under them; plus the few box-shaped static bodies (benches, facade)
  const obs = (x, z, r, hgt, id) => { const base = heightAt(x, z, "street").h; obstacles.push({ x, z, r, top: groundY + base + hgt, layout: "street", id }); return base; };
  dbox(PLT.x0 + PLT.w, PLT.x1 - PLT.w, PLT.z0 + PLT.w, PLT.z1 - PLT.w, 0, PLT.lawn, "#b9c7a4");      // lawn
  {
    const tx = (PLT.x0 + PLT.x1) / 2, tz = (PLT.z0 + PLT.z1) / 2, base = obs(tx, tz, 0.12, 2.6, "tree");
    deco(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 8), "#9a8f83", tx, base + 1.3, tz);
    for (const [dx, dy, dz, r] of [[0, 2.75, 0, 1.1], [0.55, 2.45, 0.3, 0.8], [-0.5, 2.9, -0.35, 0.7]]) deco(new THREE.IcosahedronGeometry(r, 1), "#a9b994", tx + dx, base + dy, tz + dz, true);
  }
  dbox(SW.x0, SW.x1, -7.2, SW.z0, 0, 5, WARM).userData.decor = false;                                       // the facade along the north edge, with plain window slabs
  boxBodies.push({ x: (SW.x0 + SW.x1) / 2, y: 2.5, z: -6.6, hx: (SW.x1 - SW.x0) / 2, hy: 2.5, hz: 0.6 });
  for (let x = -12; x <= 32; x += 3.2) dbox(x - 0.6, x + 0.6, -6.04, -6.0, 2.0, 3.4, WARM2);
  for (const [x0, x1, h, col] of [[-10, -4, 3, WARM], [2, 10, 4.5, WARM2], [16, 22, 2.5, WARM], [28, 36, 3.6, WARM2]]) dbox(x0, x1, 9, 12, 0, h, col);   // far background
  [2, 14, 26].forEach((x, i) => {                                                    // lamp posts
    const z = -4.1, base = obs(x, z, 0.08, 3.4, "lamp" + (i + 1));
    dcyl(0.06, 3.4, x, base, z, WARM2); dbox(x - 0.05, x + 0.05, z, z + 0.7, base + 3.3, base + 3.4, WARM2); dbox(x - 0.1, x + 0.1, z + 0.55, z + 0.8, base + 3.2, base + 3.3, WARM);
  });
  [8, 22].forEach((x, i) => {                                                        // benches: two circles each for the game, a box for the physics
    const z = -5.0, base = SW.h, id = "bench" + (i + 1);
    obs(x - 0.5, z, 0.3, 0.45, id); obs(x + 0.5, z, 0.3, 0.45, id);
    dbox(x - 0.8, x + 0.8, z - 0.25, z + 0.25, base + 0.4, base + 0.46, WARM2); dbox(x - 0.8, x + 0.8, z - 0.27, z - 0.22, base + 0.46, base + 0.85, WARM2);
    for (const s of [-0.65, 0.65]) dbox(x + s - 0.03, x + s + 0.03, z - 0.22, z + 0.22, base, base + 0.4, WARM);
    boxBodies.push({ x, y: base + 0.225, z, hx: 0.8, hy: 0.225, hz: 0.25 });
  });
  { const x = 17, z = -4.3, base = obs(x, z, 0.14, 0.7, "hydrant"); dcyl(0.11, 0.62, x, base, z, WARM2); dcyl(0.14, 0.08, x, base + 0.62, z, WARM2); dcyl(0.04, 0.2, x, base + 0.3, z, WARM2); }
  { const x = 29, z = -4.4, base = obs(x, z, 0.25, 0.9, "bin"); dcyl(0.25, 0.9, x, base, z, WARM, 12); }
  [[18.3, -2.8], [18.3, 2.0], [27.0, -2.8], [27.0, 2.0]].forEach(([x, z], i) => { const base = obs(x, z, 0.09, 0.8, "bollard" + (i + 1)); dcyl(0.09, 0.8, x, base, z, WARM2); });

  // ---- the estate: its pieces (textured concrete, inked), the blocks of flats round it (plain, no shadow), a few trees in the corners
  for (const q of EP) for (const poly of q.polys) { solid(poly, q.z0, q.z1, "estate", matOf(q)); cvx(poly, q.z0, q.z1, "estate"); }
  {
    const edeco = (x0, x1, z0, z1, y0, y1, col) => { const m = dbox(x0, x1, z0, z1, y0, y1, col); parts.street.remove(m); parts.estate.add(m); return m; };
    const BL = "#d3cec6", BL2 = "#c4bfb7";
    edeco(-17.5, 17.5, -9.6, -7.4, 0, 9, BL); edeco(-17.5, 17.5, 7.4, 9.6, 0, 7.5, BL2);      // the long blocks, north and south
    edeco(-18.6, -16.4, -7.4, 7.4, 0, 6, BL2); edeco(16.4, 18.6, -7.4, 7.4, 0, 6, BL);         // the short ones, west and east
    for (let x = -15; x <= 15; x += 2.5) for (const y of [1.2, 3.8, 6.4]) { edeco(x - 0.5, x + 0.5, -7.42, -7.38, y, y + 1.3, BL2); if (y < 6) edeco(x - 0.5, x + 0.5, 7.38, 7.42, y, y + 1.3, BL); }   // windows
    for (const [x, z] of [[-14.6, -6.2], [14.6, 6.2], [14.6, -6.2], [-14.6, 6.2]]) {        // a tree in each corner (decoration, in a little square of grass)
      edeco(x - 0.7, x + 0.7, z - 0.7, z + 0.7, 0, 0.02, "#b9c7a4");
      const t = deco(new THREE.CylinderGeometry(0.09, 0.11, 2.4, 8), "#9a8f83", x, 1.2, z); parts.street.remove(t); parts.estate.add(t);
      for (const [dx, dy, dz, r] of [[0, 2.6, 0, 1.0], [0.45, 2.3, 0.3, 0.7]]) { const c = deco(new THREE.IcosahedronGeometry(r, 1), "#a9b994", x + dx, dy, z + dz, true); parts.street.remove(c); parts.estate.add(c); }
    }
  }

  // ---- the city: its pieces (textured concrete, inked), the buildings round it and the road paint (plain, no shadow, merged into a few meshes)
  for (const q of CP) for (const poly of q.polys) { solid(poly, q.z0, q.z1, "city", matOf(q)); cvx(poly, q.z0, q.z1, "city"); }
  {
    const F1 = "#d3cec6", F2 = "#c4bfb7", F3 = "#cfc8bd", PAINT = "#f4f1ea", ROAD = "#6f6b64", W = CT.W, D = CT.D, acc = {};
    const put = (col, x0, x1, z0, z1, y0, y1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, groundY + (y0 + y1) / 2, (z0 + z1) / 2); (acc[col] = acc[col] || []).push(g); };
    // the facades round the city, just past where the ride ends (bounds), with plain window slabs
    put(F1, -W - 10, W + 10, -D - 10, -D - 2, 0, 16); put(F2, -W - 10, W + 10, D + 14, D + 22, 0, 12);      /* the south facade stands 14 m off: the Top camera sits about 12 m south of the board and must not end up inside it */ put(F3, -W - 10, -W - 2, -D - 2, D + 14, 0, 13); put(F1, W + 2, W + 10, -D - 2, D + 14, 0, 11);
    for (let x = -W; x < W; x += 3.2) for (const y of [2, 5.2, 8.4]) { put(F2, x, x + 1.6, -D - 2.04, -D - 2, y, y + 1.8); put(F1, x, x + 1.6, D + 13.96, D + 14, y, y + 1.8); }
    for (let z = -D + 1; z < D - 1; z += 3.2) for (const y of [2, 5.2, 8.4]) { put(F1, -W - 2.04, -W - 2, z, z + 1.6, y, y + 1.8); put(F2, W + 2, W + 2.04, z, z + 1.6, y, y + 1.8); }
    // the roads: a slightly darker paint on the same flat ground (no curb: the edge is a painted line), a dashed centre line
    const RD = CT.road, XR = CT.xRoads;
    const roadM = new THREE.MeshStandardMaterial({ color: ROAD, roughness: 1, transparent: true, opacity: 0.42, depthWrite: false }); roadMat = roadM;      /* READ: the road an asphalt grey, the pavements and plazas the slabs (technical: a 0.16 glaze) */      // a thin darker glaze: the slabs' joints and grain still stream past under it
    put(ROAD, -W - 2, W + 2, -RD, RD, 0.0016, 0.0024);
    for (const [x0, x1] of XR) { put(ROAD, x0, x1, -D - 2, -RD, 0.0016, 0.0024); put(ROAD, x0, x1, RD, D + 2, 0.0016, 0.0024); }
    for (let x = -W; x < W; x += 4) if (!XR.some(([x0, x1]) => x + 2 > x0 - 1 && x < x1 + 1)) put(PAINT, x, x + 2, -0.06, 0.06, 0.0032, 0.0045);
    for (const [x0, x1] of XR) { const xm = (x0 + x1) / 2; for (let z = -D; z < D; z += 4) if (z + 2 < -RD - 3.5 || z > RD + 3.5) put(PAINT, xm - 0.06, xm + 0.06, z, z + 2, 0.0032, 0.0045); }
    const edgeX = (z) => { let x = -W - 2; for (const [x0, x1] of [...XR, [W + 2, W + 3]]) { if (x0 > x) put(PAINT, x, x0, z - 0.05, z + 0.05, 0.0032, 0.0045); x = x1; } };
    edgeX(-RD + 0.3); edgeX(RD - 0.3);
    for (const [x0, x1] of XR) for (const xe of [x0 + 0.3, x1 - 0.3]) { put(PAINT, xe - 0.05, xe + 0.05, -D - 2, -RD, 0.0032, 0.0045); put(PAINT, xe - 0.05, xe + 0.05, RD, D + 2, 0.0032, 0.0045); }
    // zebra crossings where the cross streets meet the main street
    for (const [x0, x1] of XR) for (const zc of [-RD - 1.6, RD + 1.6]) for (let x = x0 + 0.8; x < x1 - 0.8; x += 1.0) put(PAINT, x, x + 0.5, zc - 1.2, zc + 1.2, 0.0032, 0.0045);
    for (const col in acc) { const g = mergeGeometries(acc[col]); acc[col].forEach((q) => q.dispose()); const m = new THREE.Mesh(g, col === ROAD ? roadM : fm(col)); m.receiveShadow = true; m.userData.decor = true; parts.city.add(m); }
  }

  // ---- the rails: a top line from a to b (world), on posts that stand on whatever is under them
  const rails = [];
  // opts: { id, ledge, look }. A ledge is only the grindable edge line: no bar, no posts.
  function rail(a, b, layout, postsAt = [0.03, 0.97], opts = {}) {
    const A = new THREE.Vector3(a[0], groundY + a[1], a[2]), Bv = new THREE.Vector3(b[0], groundY + b[1], b[2]);
    const d3 = Bv.clone().sub(A), len3 = d3.length(); d3.normalize();
    const dh = new THREE.Vector3(Bv.x - A.x, 0, Bv.z - A.z), L = dh.length(); dh.normalize();
    const psi = Math.atan2(-dh.z, dh.x), nh = new THREE.Vector3(Math.sin(psi), 0, Math.cos(psi));   // right of the rail, horizontal (for a rail along +x: +z)
    const tanA = (Bv.y - A.y) / L, qInc = new THREE.Quaternion().setFromUnitVectors(dh, d3);
    const r = { A, B: Bv, L, dh, nh, psi, tanA, qInc, d3, posts: [], layout, id: opts.id, ledge: !!opts.ledge };
    if (r.ledge) { rails.push(r); return r; }
    // the look (the physics is always the same thin round bar, its top on the line): a bar or handrail, a fatter low tube, a flat bar
    const look = opts.look || "bar", upW = new THREE.Vector3(0, 1, 0); let bar;
    if (look === "flat") {      // a steel band 5 cm wide and 3 cm deep, its top on the line
      const side = new THREE.Vector3().crossVectors(d3, upW).normalize(), upP = new THREE.Vector3().crossVectors(side, d3).normalize();
      bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, len3, 0.03), steel); bar.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, d3, upP));
      bar.position.copy(A).add(Bv).multiplyScalar(0.5).addScaledVector(upP, -0.015);
    } else { const rr = look === "tube" ? 0.028 : 0.02; bar = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, len3, 24), steel); bar.quaternion.setFromUnitVectors(upW, d3); bar.position.copy(A).add(Bv).multiplyScalar(0.5).add(new THREE.Vector3(0, -rr, 0)); }
    bar.castShadow = true; r.look = look;
    parts[layout].add(bar);
    {      // READ: the highlight along the top, and the waxed strip on the middle of it, where boards grind
      const side = new THREE.Vector3().crossVectors(d3, upW).normalize(), upP = new THREE.Vector3().crossVectors(side, d3).normalize(), ww = look === "flat" ? 0.03 : look === "tube" ? 0.022 : 0.016;
      hl(A.clone().addScaledVector(side, ww * 0.55), Bv.clone().addScaledVector(side, ww * 0.55), layout, 0.0012);
      const wax = new THREE.Mesh(new THREE.BoxGeometry(ww, len3 * 0.7, 0.004), waxM); wax.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, d3, upP));
      wax.position.copy(A).add(Bv).multiplyScalar(0.5).addScaledVector(upP, -0.0012); parts[layout].add(wax); lookOnly.push(wax);
    }
    for (const f of postsAt) {
      const x = A.x + (Bv.x - A.x) * f, z = A.z + (Bv.z - A.z) * f, top = A.y + (Bv.y - A.y) * f - 0.02, base = groundY + heightAt(x, z, layout).h, h = top - base;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, 0.03), dark); post.position.set(x, base + h / 2, z); post.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.008, 0.14), dark); foot.position.set(x, base + 0.004, z);
      parts[layout].add(post, foot); r.posts.push({ x, z, base, top });
    }
    rails.push(r); return r;
  }

  // ---- the height under a point (and its slope), for a layout
  function heightAt(x, z, layout = cur) {
    if (layout === "street") return streetAt(x, z);
    if (layout === "estate") return estateAt(x, z);
    if (layout === "city") return cityAt(x, z);
    if (layout === "hill") return hillAt(x, z);
    if (layout === "vert") {
      if (z < VT.z0 || z > VT.z1) return GROUND();
      if (x >= VT.lipW - VT.deck && x < VT.lipW) return { h: VT.H, gx: 0, gz: 0 };
      if (x >= VT.lipW && x < VT.wB) { const d = VT.wB - x; return { h: vtH(d), gx: -vtG(d), gz: 0 }; }
      if (x > VT.eB && x <= VT.lipE) { const d = x - VT.eB; return { h: vtH(d), gx: vtG(d), gz: 0 }; }
      if (x > VT.lipE && x <= VT.lipE + VT.deck) return { h: VT.H, gx: 0, gz: 0 };
      return GROUND();
    }
    if (layout !== "park") return GROUND();
    if (z > 7) return parkAt(x, z);      // the new lines (round 4)
    if (x >= KICK.x0 && x <= KICK.x1 && z >= KICK.z0 && z <= KICK.z1) { const k = KICK.h / (KICK.x1 - KICK.x0); return { h: (x - KICK.x0) * k, gx: k, gz: 0 }; }
    if (z >= BOX.z0 && z <= BOX.z1) {
      if (x >= BOX.b0 && x < BOX.b1) { const k = BOX.top / (BOX.b1 - BOX.b0); return { h: (x - BOX.b0) * k, gx: k, gz: 0 }; }
      if (x >= BOX.b1 && x < BOX.s0) return { h: BOX.top, gx: 0, gz: 0 };
      if (x >= BOX.s0 && x < BOX.s0 + BOX.n * BOX.step) { const i = Math.floor((x - BOX.s0) / BOX.step); return { h: BOX.top - (i + 1) * BOX.rise, gx: 0, gz: 0 }; }
    }
    if (z >= HP.z0 && z <= HP.z1) {
      if (x >= HP.wB - QD - 0.8 && x < HP.wB - QD) return { h: QH, gx: 0, gz: 0 };
      if (x >= HP.wB - QD && x < HP.wB) { const d = HP.wB - x; return { h: qpH(d), gx: -qpG(d), gz: 0 }; }
      if (x > HP.eB && x <= HP.eB + QD) { const d = x - HP.eB; return { h: qpH(d), gx: qpG(d), gz: 0 }; }
      if (x > HP.eB + QD && x <= HP.eB + QD + 0.8) return { h: QH, gx: 0, gz: 0 };
    }
    return GROUND();
  }

  let cur = "park";
  // the rail spot: the one flat rail of before
  rail([1.0, 0.32, 0], [6.0, 0.32, 0], "rail", undefined, { id: "rail" });
  // the park's rails: a flat rail alongside, and a handrail down the middle of the stairs
  rail([1.0, 0.32, -2.5], [6.0, 0.32, -2.5], "park", undefined, { id: "parkRail" });
  { const nose = (x) => BOX.top - (x - BOX.s0) * (BOX.rise / BOX.step) + 0.3; rail([4.25, nose(4.25), 2.7], [5.9, nose(5.9), 2.7], "park", [0.06, 0.94], { id: "parkHandrail" }); }
  // the street's rails: two transfer rails, a handrail down the plaza stairs (the nosing line + 0.3 m, running on to where it meets the ground), and the grindable edges
  rail([12, 0.32, 3.0], [15, 0.32, 3.0], "street", undefined, { id: "railA" });
  rail([16.4, 0.32, 3.0], [19.4, 0.32, 3.0], "street", undefined, { id: "railB" });
  { const nose = (x) => PZ.top - (x - PZ.s0) * (PZ.rise / PZ.step) + 0.3; rail([PZ.s0 - 0.15, nose(PZ.s0 - 0.15), -0.4], [PZ.s0 + 1.35, nose(PZ.s0 + 1.35), -0.4], "street", [0.06, 0.94], { id: "handrail" }); }
  rail([-12, SW.h, SW.z1], [32, SW.h, SW.z1], "street", [], { id: "curb", ledge: true });
  rail([PLT.x0 + 0.1, PLT.h, PLT.z0], [PLT.x1 - 0.1, PLT.h, PLT.z0], "street", [], { id: "planterN", ledge: true });
  rail([PLT.x0 + 0.1, PLT.h, PLT.z1], [PLT.x1 - 0.1, PLT.h, PLT.z1], "street", [], { id: "planterS", ledge: true });
  { const k = EST.rise / EST.step, s = (x) => EST.top - (x - 6.4) * k + 0.3, n = (x) => EST.top - (-6.5 - x) * k + 0.3;
    rail([6.25, s(6.25), 2.8], [7.75, s(7.75), 2.8], "estate", [0.06, 0.94], { id: "handrailS" });
    rail([-6.35, n(-6.35), -2.8], [-7.85, n(-7.85), -2.8], "estate", [0.06, 0.94], { id: "handrailN" }); }
  rail([9.5, 0.3, 5.4], [12.5, 0.3, 5.4], "estate", undefined, { id: "railS" });
  rail([-8.9, EST.island.h, EST.island.z], [8.9, EST.island.h, EST.island.z], "estate", [], { id: "islandS", ledge: true });
  rail([8.9, EST.island.h, -EST.island.z], [-8.9, EST.island.h, -EST.island.z], "estate", [], { id: "islandN", ledge: true });
  // the coping: the top edge of each quarter pipe is a ledge along the lip (grindable like the street ledges)
  rail([HP.wB - QD, QH, HP.z0], [HP.wB - QD, QH, HP.z1], "park", [], { id: "copingW", ledge: true });
  rail([HP.eB + QD, QH, HP.z0], [HP.eB + QD, QH, HP.z1], "park", [], { id: "copingE", ledge: true });
  rail([-3.1, 0.18, 2.8], [-0.1, 0.18, 2.8], "estate", [], { id: "padL", ledge: true });
  rail([-3.1, 0.18, 4.4], [-0.1, 0.18, 4.4], "estate", [], { id: "padR", ledge: true });
  rail([3.4, 0.3, -2.6], [1.6, 0.3, -2.6], "estate", [], { id: "funboxL", ledge: true });
  // ---- the city's rails and ledges (listed in CR with the layout): the kinked ones linked (a grind runs on from one onto the next), steel caps on the ledges
  {
    const byId = {};
    for (const c of CR) byId[c.id] = rail(c.a, c.b, "city", c.posts || (c.ledge ? [] : c.look === "tube" ? [0.14, 0.86] : undefined), { id: c.id, ledge: c.ledge, look: c.look });      // a tube's legs stand well in from its ends: a board dropping off the end clears them
    for (const c of CR) if (c.next && byId[c.next]) { byId[c.id].next = byId[c.next]; byId[c.next].prev = byId[c.id]; }
    const upW = new THREE.Vector3(0, 1, 0);
    for (const c of CR) {
      if (!c.metal) continue;      // a steel angle 3.5 cm along the edge, inside the solid's outline, its top a hair above it
      const r = byId[c.id], side = new THREE.Vector3().crossVectors(r.d3, upW).normalize(), upP = new THREE.Vector3().crossVectors(side, r.d3).normalize(), len = r.A.distanceTo(r.B);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, len, 0.035), steel); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, r.d3, upP));
      m.position.copy(r.A).add(r.B).multiplyScalar(0.5).add(new THREE.Vector3(c.metal[0] * 0.0175, 0, c.metal[1] * 0.0175)).addScaledVector(upP, -0.0175 + 0.0015); m.receiveShadow = true; parts.city.add(m);
      const off = new THREE.Vector3(c.metal[0] * 0.0175, 0, c.metal[1] * 0.0175); hl(r.A.clone().add(off), r.B.clone().add(off), "city", 0.0025);
    }
  }

  // ---- the Hill: its pieces (textured, inked), its rails and ledges (the chains linked), steel caps, the lanes' edges painted
  for (const q of HIP) for (const poly of q.polys) { solid(poly, q.z0, q.z1, "hill", matOf(q)); cvx(poly, q.z0, q.z1, "hill"); }
  {
    const byId = {}, upW = new THREE.Vector3(0, 1, 0);
    for (const c of HIR) byId[c.id] = rail(c.a, c.b, "hill", c.posts || (c.ledge ? [] : c.look === "tube" ? [0.14, 0.86] : undefined), { id: c.id, ledge: c.ledge, look: c.look });
    for (const c of HIR) if (c.next && byId[c.next]) { byId[c.id].next = byId[c.next]; byId[c.next].prev = byId[c.id]; }
    for (const c of HIR) {
      if (!c.metal) continue;
      const r = byId[c.id], side = new THREE.Vector3().crossVectors(r.d3, upW).normalize(), upP = new THREE.Vector3().crossVectors(side, r.d3).normalize(), len = r.A.distanceTo(r.B);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, len, 0.035), steel); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, r.d3, upP));
      m.position.copy(r.A).add(r.B).multiplyScalar(0.5).add(new THREE.Vector3(c.metal[0] * 0.0175, 0, c.metal[1] * 0.0175)).addScaledVector(upP, -0.0175 + 0.0015); m.receiveShadow = true; parts.hill.add(m);
      const off = new THREE.Vector3(c.metal[0] * 0.0175, 0, c.metal[1] * 0.0175); hl(r.A.clone().add(off), r.B.clone().add(off), "hill", 0.0025);
    }
    // a backdrop: plain facades round the edge (no shadow, no collider)
    const acc = [], put = (x0, x1, z0, z1, y0, y1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, groundY + (y0 + y1) / 2, (z0 + z1) / 2); acc.push(g); };
    put(-120, -100, -60, 50, 0, 16); put(-100, 90, -66, -58, 0, 12); put(-100, 90, 50, 58, 0, 10); put(90, 100, -60, 50, 0, 9);
    const g = mergeGeometries(acc); acc.forEach((q) => q.dispose()); const m = new THREE.Mesh(g, fm("#d3cec6")); m.receiveShadow = true; m.userData.decor = true; parts.hill.add(m);
  }

  // ---- the Park's new lines: pieces (quarters as one curved solid each), rails and ledges, steel caps
  for (const q of PKP) for (const poly of q.polys) { solid(poly, q.z0, q.z1, "park", q.curved || isBank(q) ? bconc : tconc); if (q.curved) curved.push({ pts: q.curved, z0: q.z0, z1: q.z1, layout: "park" }); else cvx(poly, q.z0, q.z1, "park"); }
  {
    const byId = {}, upW = new THREE.Vector3(0, 1, 0);
    for (const c of PKR) byId[c.id] = rail(c.a, c.b, "park", c.posts || (c.ledge ? [] : undefined), { id: c.id, ledge: c.ledge, look: c.look });
    for (const c of PKR) {
      if (!c.metal) continue;
      const r = byId[c.id], side = new THREE.Vector3().crossVectors(r.d3, upW).normalize(), upP = new THREE.Vector3().crossVectors(side, r.d3).normalize(), len = r.A.distanceTo(r.B);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, len, 0.035), steel); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, r.d3, upP));
      m.position.copy(r.A).add(r.B).multiplyScalar(0.5).add(new THREE.Vector3(c.metal[0] * 0.0175, 0, c.metal[1] * 0.0175)).addScaledVector(upP, -0.0175 + 0.0015); m.receiveShadow = true; parts.park.add(m);
      const off = new THREE.Vector3(c.metal[0] * 0.0175, 0, c.metal[1] * 0.0175); hl(r.A.clone().add(off), r.B.clone().add(off), "park", 0.0025);
    }
    // the quarters' copings: a steel pipe along each lip
    for (const q of PKP) if (q.curved) { const g = new THREE.CylinderGeometry(0.03, 0.03, q.z1 - q.z0, 12).rotateX(Math.PI / 2); const m = new THREE.Mesh(g, steel); m.position.set(q.lip, groundY + q.f(q.lip)[0] - 0.02, (q.z0 + q.z1) / 2); m.castShadow = true; parts.park.add(m); hl(new THREE.Vector3(q.lip, groundY + q.f(q.lip)[0] + 0.01, q.z0), new THREE.Vector3(q.lip, groundY + q.f(q.lip)[0] + 0.01, q.z1), "park", 0); }
  }

  // ---- the two-way surfaces (round 5): each field's closed mesh is one trimesh collider (inner edges fixed); its top faces are drawn from the
  // same vertices (flat for the hip's planes, smooth for the bowl's wall), the bowl's rim gets a steel coping (grindable: a closed chain of
  // ledge pieces), a tile band under it and inked lines at the rim and at the bottom's edge; the hip's creases a steel angle each (grindable)
  {
    const tileM = new THREE.MeshStandardMaterial({ color: "#56616d", roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    for (const F of PKF) {
      const B0 = F.build(groundY), P = B0.P, T = B0.T, cy = F.kind === "bowl" ? F.o.H / 2 : F.H / 2, cc = new THREE.Vector3(F.kind === "bowl" ? F.o.cx : F.cx, cy, F.kind === "bowl" ? F.o.cz : F.cz);
      const topSet = new Set(); for (const f of B0.faces) if (f.mat !== "side") for (const t of f.tris) topSet.add(t);
      const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), nn = new THREE.Vector3();
      for (const t of T) {      // one winding for the whole mesh: every face's normal out of the solid (into the air)
        va.set(...P[t[0]].slice(0, 3)); vb.set(...P[t[1]].slice(0, 3)); vc.set(...P[t[2]].slice(0, 3)); nn.subVectors(vb, va).cross(vc.clone().sub(va));
        const m = va.clone().add(vb).add(vc).multiplyScalar(1 / 3); let want;
        if (topSet.has(t)) { const g = fieldAt(m.x, m.z) || { gx: 0, gz: 0 }; want = new THREE.Vector3(-g.gx, 1, -g.gz); } else want = m.clone().sub(cc);
        if (nn.dot(want) < 0) { const s = t[1]; t[1] = t[2]; t[2] = s; }
      }
      const V = new Float32Array(P.length * 3); P.forEach((p, i) => { V[i * 3] = p[0]; V[i * 3 + 1] = groundY + p[1]; V[i * 3 + 2] = p[2]; });
      meshes.push({ V, I: new Uint32Array(T.flat()), layout: "park", id: F.id });
      // the drawn faces
      for (const f of B0.faces) {
        const pos = [], uv = []; let sAcc = null;
        if (f.radial) { sAcc = [0]; for (let i = 1; i <= B0.E.length; i++) { const a = B0.E[i - 1], b = B0.E[i % B0.E.length]; sAcc.push(sAcc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } }
        for (const t of f.tris) {
          const m = t.map((k) => P[k]), qa = Math.sign(m[0][0] + m[1][0] + m[2][0] - 3 * (F.cx || 0)) || 1, qb = Math.sign(m[0][2] + m[1][2] + m[2][2] - 3 * (F.cz || 0)) || 1;
          t.forEach((k) => { const p = P[k]; pos.push(p[0], groundY + p[1], p[2]);
            if (f.radial) { const i = Math.floor(k / (B0.NJ + 1)); uv.push(p[3], sAcc[i]); }
            else if (f.mat === "face") uv.push((Math.abs(p[0] - F.cx) + Math.abs(p[2] - F.cz)) / Math.SQRT2, (qa * (p[0] - F.cx) - qb * (p[2] - F.cz)) / Math.SQRT2);
            else if (f.mat === "side") uv.push(p[0] + p[2], p[1]);
            else uv.push(p[0], p[2]); });
        }
        let g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        if (f.radial) { g = mergeVertices(g, 1e-4); }      // smooth over the wall (its rings shared), flat on the planes
        g.computeVertexNormals();
        const mat = f.mat === "wall" || f.mat === "face" ? bconc : f.mat === "side" ? tconc : gconc, mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true; parts.park.add(mesh);
      }
      if (F.kind === "bowl") {
        const H = F.o.H, R = F.o.R, rimV = B0.rim.map((p) => new THREE.Vector3(p[0], groundY + H, p[2]));
        // the coping: a steel pipe round the rim, its top 3 cm over the deck: a closed chain of tube pieces (a grind runs on round it; capsules,
        // so no rim stops a truck at the joints). As a ledge on the mesh's own edge it braked a 50-50 from 2.9 to 0.8 m/s in 0.2 s.
        const cp = rimV, pieces = cp.map((a, i) => { const b = cp[(i + 1) % cp.length]; return rail([a.x, H + 0.03, a.z], [b.x, H + 0.03, b.z], "park", [], { id: F.id + "Cope" + (i + 1), look: "tube" }); });
        pieces.forEach((r, i) => { r.next = pieces[(i + 1) % pieces.length]; r.prev = pieces[(i - 1 + pieces.length) % pieces.length]; });
        // the tile band: 15 cm of the wall under the coping
        const tp = [], NJ = B0.NJ;
        const at = (ex, ez, nx, nz, y) => { const b = F.bot(ex), t = Math.min(H - b, Math.max(0, y - b)), d = Math.sqrt(Math.max(0, R * R - (R - t) * (R - t))); return [ex + nx * d - nx * 0.006, groundY + b + t + 0.004, ez + nz * d - nz * 0.006]; };      // the wall's point at height y (a hair into the air)
        B0.E.forEach(([ex, ez, nx, nz], i) => { const [fx, fz, mx, mz] = B0.E[(i + 1) % B0.E.length];
          const a0 = at(ex, ez, nx, nz, H - 0.18), a1 = at(ex, ez, nx, nz, H - 0.035), b0 = at(fx, fz, mx, mz, H - 0.18), b1 = at(fx, fz, mx, mz, H - 0.035);
          tp.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1); });
        const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3)); tg.computeVertexNormals(); const tm = new THREE.Mesh(tg, tileM); tm.material.side = THREE.DoubleSide; tm.receiveShadow = true; parts.park.add(tm);
        // inked: the rim, the bottom's edge, the deck's outline
        const lp = [], loop = (pts, y) => pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; lp.push(p[0], y != null ? y : groundY + p[1] + 0.003, p[2], q[0], y != null ? y : groundY + q[1] + 0.003, q[2]); });
        loop(B0.rim, groundY + H + 0.002); loop(B0.edge); const o = F.o; loop([[o.x0, H, o.z0], [o.x1, H, o.z0], [o.x1, H, o.z1], [o.x0, H, o.z1]], groundY + H + 0.002);
        const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); parts.park.add(new THREE.LineSegments(lg, ink));
      } else {
        // the hip: a steel angle on each crease (the two along x grindable), inked creases and deck
        const lp = [];
        B0.creases.forEach(([a, b], i) => { const A = new THREE.Vector3(a[0], groundY + a[1], a[2]), Bc = new THREE.Vector3(b[0], groundY + b[1], b[2]), len = A.distanceTo(Bc), d3 = Bc.clone().sub(A).normalize();
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, len, 0.04), steel); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d3); m.position.copy(A).add(Bc).multiplyScalar(0.5).add(new THREE.Vector3(0, -0.012, 0)); m.castShadow = true; parts.park.add(m);
          lp.push(A.x, A.y + 0.003, A.z, Bc.x, Bc.y + 0.003, Bc.z);
          if (i === 0 || i === 2) rail([b[0], 0, b[2]], [a[0], a[1], a[2]], "park", [], { id: F.id + (i === 2 ? "Front" : "Back"), ledge: true }); });
        B0.top.forEach((p, i) => { const q = B0.top[(i + 1) % 4]; lp.push(p[0], groundY + p[1] + 0.003, p[2], q[0], groundY + q[1] + 0.003, q[2]); });
        const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); parts.park.add(new THREE.LineSegments(lg, ink));
      }
    }
  }

  // the coping of the vert ramp: a ledge along each lip
  rail([VT.lipW, VT.H, VT.z0], [VT.lipW, VT.H, VT.z1], "vert", [], { id: "copingW", ledge: true });
  rail([VT.lipE, VT.H, VT.z0], [VT.lipE, VT.H, VT.z1], "vert", [], { id: "copingE", ledge: true });

  // ---- READ: where a piece stands up out of the surface round it, a soft dark strip on that surface (contact shadow, 0.32 m, fading out);
  // a dark steel nosing on the edge of every step (and every other 12 to 18 cm drop: a pad's edge); a steel coping on the top edge of every bank
  // and kicker. All sampled from the layouts' own heights, merged into a few meshes per layout.
  {
    const AOW = 0.4, AOA = [0.46, 0.16, 0], AOO = [0, 0.35, 1];
    const aoM = new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const build = (list, layout) => {
      const H = (x, z) => heightAt(x, z, layout).h, pos = [], col = [], noses = [], copes = [];
      const strip = (ax, az, bx, bz, nx, nz) => {      // along a..b, fading out along n
        const rows = AOO.map((o, k) => [[ax + nx * o * AOW, az + nz * o * AOW], [bx + nx * o * AOW, bz + nz * o * AOW]].map(([x, z]) => [x, groundY + H(x, z) + 0.004, z, AOA[k]]));
        for (let k = 0; k < rows.length - 1; k++) { const [p0, p1] = rows[k], [q0, q1] = rows[k + 1];
          if (Math.abs(p0[1] - p1[1]) > 0.08 || Math.abs(q0[1] - q1[1]) > 0.08 || Math.abs(p0[1] - q0[1]) > 0.08 || Math.abs(p1[1] - q1[1]) > 0.08) return;
          for (const v of [p0, q0, p1, p1, q0, q1]) { pos.push(v[0], v[1], v[2]); col.push(0, 0, 0, v[3]); } } };
      for (const q of list) {
        const top = (x) => q.f(Math.min(q.x1, Math.max(q.x0, x)))[0], E = 0.12;
        for (const [z, nz] of [[q.z0, -1], [q.z1, 1]]) {      // the long sides
          const n = Math.max(1, Math.ceil((q.x1 - q.x0) / 0.5));
          for (let i = 0; i < n; i++) { const xa = q.x0 + (q.x1 - q.x0) * i / n, xb = q.x0 + (q.x1 - q.x0) * (i + 1) / n, xm = (xa + xb) / 2;
            if (top(xm) - H(xm, z + nz * E) > 0.06) strip(xa, z, xb, z, 0, nz); } }
        for (const [x, nx] of [[q.x0, -1], [q.x1, 1]]) {      // the ends
          const n = Math.max(1, Math.ceil((q.z1 - q.z0) / 0.5)), h = top(x);
          for (let i = 0; i < n; i++) { const za = q.z0 + (q.z1 - q.z0) * i / n, zb = q.z0 + (q.z1 - q.z0) * (i + 1) / n, ho = H(x + nx * E, (za + zb) / 2);
            if (h - ho > 0.06) strip(x, za, x, zb, nx, 0);
            if (h - ho > 0.12 && h - ho < 0.18 && H(x - nx * 0.05, (za + zb) / 2) <= h + 0.001) noses.push([x - nx * 0.025, h, za, zb]); } }
        if (isBank(q) && !q.curved) {      // the coping: along the high end of the slope (a quarter has its own pipe)
          const hA = q.f(q.x0)[0], hB = q.f(q.x1)[0];
          if (Math.abs(hA - hB) > 0.05) { const x = hA > hB ? q.x0 : q.x1, s = hA > hB ? 1 : -1; copes.push([x + s * 0.02, Math.max(hA, hB), q.z0, q.z1]); }
        }
      }
      if (pos.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
        const m = new THREE.Mesh(g, aoM); m.renderOrder = 1; m.userData.decor = true; parts[layout].add(m); lookOnly.push(m); }
      const bars = (arr, w, hgt, mat) => { if (!arr.length) return; const gs = arr.map(([x, h, za, zb]) => { const g = new THREE.BoxGeometry(w, hgt, zb - za - 0.02); g.translate(x, groundY + h - hgt / 2 + 0.003, (za + zb) / 2); return g; });
        const g = mergeGeometries(gs); gs.forEach((q) => q.dispose()); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; parts[layout].add(m); lookOnly.push(m); };
      bars(noses, 0.05, 0.012, noseM); bars(copes, 0.04, 0.02, steel);
      for (const [x, h, za, zb] of copes) hl(new THREE.Vector3(x, groundY + h, za + 0.01), new THREE.Vector3(x, groundY + h, zb - 0.01), layout, 0.004);
    };
    build(CP, "city"); build(HIP, "hill"); build(EP, "estate"); build(PKP, "park");
    {      // under every bar (not a ledge's edge) a soft dark strip on what is below it, wider the higher the bar
      const acc = {};
      for (const r of rails) { if (r.ledge || !parts[r.layout]) continue; const H = (x, z) => heightAt(x, z, r.layout).h, n = Math.max(2, Math.ceil(r.L / 0.5));
        for (let i = 0; i < n; i++) { const fa = i / n, fb = (i + 1) / n, xa = r.A.x + (r.B.x - r.A.x) * fa, za = r.A.z + (r.B.z - r.A.z) * fa, xb = r.A.x + (r.B.x - r.A.x) * fb, zb = r.A.z + (r.B.z - r.A.z) * fb;
          const hm = (r.A.y + (r.B.y - r.A.y) * (fa + fb) / 2) - groundY - H((xa + xb) / 2, (za + zb) / 2), w = 0.08 + Math.min(0.25, hm * 0.25), al = 0.34 * (1 - Math.min(0.6, hm * 0.5));
          const P = acc[r.layout] = acc[r.layout] || { pos: [], col: [] }, ya = groundY + H(xa, za) + 0.005, yb = groundY + H(xb, zb) + 0.005;
          for (const s of [1, -1]) { const ox = r.nh.x * w * s, oz = r.nh.z * w * s, yao = groundY + H(xa + ox, za + oz) + 0.005, ybo = groundY + H(xb + ox, zb + oz) + 0.005;
            if (Math.abs(yao - ya) > 0.08 || Math.abs(ybo - yb) > 0.08) continue;
            for (const [x, y, z, a] of [[xa, ya, za, al], [xa + ox, yao, za + oz, 0], [xb, yb, zb, al], [xb, yb, zb, al], [xa + ox, yao, za + oz, 0], [xb + ox, ybo, zb + oz, 0]]) { P.pos.push(x, y, z); P.col.push(0, 0, 0, a); } } } }
      for (const k in acc) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(acc[k].pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(acc[k].col, 4));
        const m = new THREE.Mesh(g, aoM); m.renderOrder = 1; m.userData.decor = true; parts[k].add(m); lookOnly.push(m); }
    }
    for (const k in hlPts) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(hlPts[k], 3)); const l = new THREE.LineSegments(g, hlM); l.userData.decor = true; parts[k].add(l); lookOnly.push(l); }
  }

  function setLayout(l) { cur = l; for (const k in parts) parts[k].visible = l === k; }
  setLayout("park");

  // ---- the colliders for the physics: every edge of every profile as a thin slab, the rails as bars, the posts as boxes
  function colliders(C, mat) {
    const out = [];
    for (const cp of convex) {
      // a prism: the profile at z0 and at z1, faces counter-clockwise seen from outside
      // centred on its own middle: the engine judges which way to push from the bodies' positions, so a far-off origin pushes the wrong way
      const n = cp.poly.length, V = [], cx = cp.poly.reduce((t, p) => t + p[0], 0) / n, cy = groundY + cp.poly.reduce((t, p) => t + p[1], 0) / n, cz = (cp.z0 + cp.z1) / 2;
      for (const [x, y] of cp.poly) V.push(new C.Vec3(x - cx, groundY + y - cy, cp.z0 - cz));
      for (const [x, y] of cp.poly) V.push(new C.Vec3(x - cx, groundY + y - cy, cp.z1 - cz));
      const F = [[...Array(n).keys()].map((i) => n + i), [...Array(n).keys()].reverse()];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push([i, j, n + j, n + i]); }
      const sh = new C.ConvexPolyhedron({ vertices: V, faces: F }); sh.material = mat.ground;
      const b = new C.Body({ mass: 0, material: mat.ground }); b.addShape(sh); b.position.set(cx, cy, cz); b.layout = cp.layout; out.push(b);
    }
    for (const r of rails) {
      if (r.ledge) continue;                         // a ledge is just a line for the grind, it has no body
      const b = new C.Body({ mass: 0, material: mat.steel }); const cyl = new C.Cylinder(0.02, 0.02, r.A.distanceTo(r.B), 14); cyl.material = mat.steel; b.addShape(cyl);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), r.d3); b.quaternion.set(q.x, q.y, q.z, q.w);
      const c = r.A.clone().add(r.B).multiplyScalar(0.5); b.position.set(c.x, c.y - 0.02, c.z); b.layout = r.layout; out.push(b);
      for (const p of r.posts) { const h = (p.top - p.base) / 2, pb = new C.Body({ mass: 0, material: mat.steel }); const bx = new C.Box(new C.Vec3(0.015, h, 0.015)); bx.material = mat.steel; pb.addShape(bx); pb.position.set(p.x, p.base + h, p.z); pb.layout = r.layout; out.push(pb); }
    }
    for (const o of obstacles) {                     // the decoration's solid bodies (benches get one box instead of their two circles)
      if (o.id.startsWith("bench")) continue;
      const bs = heightAt(o.x, o.z, "street").h, h = (o.top - groundY - bs) / 2, b = new C.Body({ mass: 0, material: mat.ground });
      const cyl = new C.Cylinder(o.r, o.r, h * 2, 12); cyl.material = mat.ground; b.addShape(cyl); b.position.set(o.x, groundY + bs + h, o.z); b.layout = "street"; out.push(b);
    }
    for (const x of boxBodies) {
      const b = new C.Body({ mass: 0, material: mat.ground }), bx = new C.Box(new C.Vec3(x.hx, x.hy, x.hz)); bx.material = mat.ground; b.addShape(bx);
      b.position.set(x.x, groundY + x.y, x.z); b.layout = "street"; out.push(b);
    }
    out.forEach((b) => { b.homeY = b.position.y; });
    return out;
  }

  // PHYS: the raw solids for the Rapier world (phys.js builds its colliders from these; the cannon `colliders` above stays for ?phys=old)
  const solids = { convex, curved, meshes, boxBodies, obstacles, rails, groundY };
  return { setLook, vert: VT, group, rails, obstacles, solids, heightAt, setLayout, colliders, get layout() { return cur; }, bounds: { street: [-13, 33, -5.8, 8], estate: [-15.8, 15.8, -7.0, 7.0], city: [-CT.W + 0.5, CT.W - 0.5, -CT.D + 0.5, CT.D - 0.5], vert: [VT.lipW - VT.deck + 0.2, VT.lipE + VT.deck - 0.2, VT.z0 + 0.3, VT.z1 + 8], hill: [-95.5, 70, -45.5, 35.5] }, starts: { flat: [0, 0], rail: [-3.4, 0], park: [-9, 0], street: [-9, 0], estate: [-12.5, 3.6], city: [-70, 0], hill: [-10, 0], vert: [VT.lipW - 0.45, 0] } };
}
