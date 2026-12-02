// The skatepark for the trick mode: a few plain concrete shapes drawn with ink edges (no textures), the rails, and what the game
// needs to ride them: the height under any point (with its slope), and the colliders for the physics when the board crashes.
// Four layouts: "flat" (nothing), "rail" (one flat rail), "park" (a kicker, a funbox with a bank, a platform, stairs and a handrail,
// a flat rail and a mini halfpipe), "street" (a street corner: sidewalk with a curb, a planter, a kicker, transfer rails and a stair plaza).
// Everything is in metres; heights are above the ground (groundY).
// Street look rule: only what you can ride or grind is textured and inked; the decoration is plain flat colour, no edges, no cast shadow.
import * as THREE from "three";

// the mini halfpipe: two quarter pipes, radius R and height QH, around a flat bottom (R = QH: the wall is vertical at the lip, so a board that rides up flies straight up and drops back into the curve)
const R = 0.9, QH = 0.9, QD = Math.sqrt(R * R - (R - QH) * (R - QH));      // QD: how far a quarter pipe reaches across the ground
const HP = { z0: -1.6, z1: 1.6, wB: 9.18, eB: 11.58 };                       // the flat bottom runs from wB to eB
const qpH = (d) => R - Math.sqrt(Math.max(0, R * R - d * d)), qpG = (d) => d / Math.sqrt(Math.max(1e-6, R * R - d * d));
// the vert ramp: a full-size halfpipe (transition radius R, then vert metres of wall straight up, a deck behind each lip), the flat bottom between the arcs
const VT = { R: 3.0, vert: 0.3, wB: -2.25, eB: 2.25, z0: -4, z1: 4, deck: 1.5 }; VT.H = VT.R + VT.vert; VT.lipW = VT.wB - VT.R; VT.lipE = VT.eB + VT.R;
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


// ================= the city (street, plan v3 in PARK.md): three blocks round a crossing, about 100 × 60 m =================
// x runs west → east, z north → south. The roads are the ground (0); the blocks are sidewalk height (0.15) with a curb all round.
// Everything rideable is a box, a wedge or a step with an x-profile (like the estate), so the height is a few rectangle tests and the
// physics gets one convex collider per piece. North-west: the museum plaza (a terrace with a 4-stair gap and a bank, two long ledges,
// a manual pad). North-east: the fountain square (a granite block with ledges all round, benches). East: three stair sets side by side
// (5 with a handrail, 7 with a hubba, 10 with a handrail), reached by long ramps from the east. South-west: bank to bank with a wall and a
// flat rail between. South, middle: the school yard (a hubba down 4 stairs, a long flat bar, a manual pad, picnic tables). South-east:
// the car park (rows of parking blocks, at road level). Far south-east: the rail line (a flat rail, then a handrail down 3 stairs).
const CP = [];
const cbox = (x0, x1, z0, z1, h, id) => CP.push({ x0, x1, z0, z1, id, f: () => [h, 0], polys: [[[x0, 0], [x1, 0], [x1, h], [x0, h]]] });
const cwedge = (x0, x1, z0, z1, hA, hB, id) => { const k = (hB - hA) / (x1 - x0);
  CP.push({ x0, x1, z0, z1, id, f: (x) => [hA + (x - x0) * k, k], polys: [hA <= 0 ? [[x0, 0], [x1, 0], [x1, hB]] : hB <= 0 ? [[x0, 0], [x1, 0], [x0, hA]] : [[x0, 0], [x1, 0], [x1, hB], [x0, hA]]] }); };
const cstairs = (xs, dir, n, step, top, rise, z0, z1, id) => { for (let i = 0; i < n; i++) { const a = xs + dir * i * step, c = a + dir * step, h = top - (i + 1) * rise; if (h > 0.001) cbox(Math.min(a, c), Math.max(a, c), z0, z1, h, id); } };
const CT = { sw: 0.15, step: 0.36, rise: 0.15, bx: [-50, 50], bz: [-30, 30], road: 4, cross: 2.2 };
// the blocks (sidewalk height); the roads stay between them
cbox(-50, -CT.cross, -30, -CT.road, CT.sw, "blockNW"); cbox(CT.cross, 50, -30, -CT.road, CT.sw, "blockNE");
cbox(-50, -CT.cross, CT.road, 30, CT.sw, "blockSW"); cbox(CT.cross, 50, CT.road, 8, CT.sw, "sidewalkS");
// ---- the museum plaza (NW): the terrace 1.0 high along its west side; a 4-stair gap down (north half), a bank down (south half)
const MT = { x0: -48, x1: -34, z0: -28, z1: -10, h: 1.0 };
cbox(MT.x0, MT.x1, MT.z0, MT.z1, MT.h, "terrace");
cstairs(MT.x1, 1, 5, CT.step, MT.h + CT.rise, (MT.h + CT.rise - CT.sw) / 5, -28, -20, "gapStairs");
cwedge(MT.x1, MT.x1 + 4, -19, -11, MT.h, CT.sw, "plazaBank");
cbox(-24, -10, -24.6, -24.0, 0.35 + CT.sw, "ledgeLow"); cbox(-24, -10, -15.6, -15.0, 0.5 + CT.sw, "ledgeHigh");
cbox(-21, -16, -20.4, -18.6, 0.15 + CT.sw, "manual");
// ---- the fountain square (NE): the granite block, benches
cbox(13, 21, -22, -14, 0.45 + CT.sw, "fountain"); cbox(6, 10, -12.4, -11.8, 0.45 + CT.sw, "bench1"); cbox(6, 10, -26.4, -25.8, 0.45 + CT.sw, "bench2"); cbox(6, 10, -19.6, -19.0, 0.45 + CT.sw, "bench3");
// ---- three stair sets (E), each on its own lane, going down west; ramps up from the east end
const ST = [{ n: 5, z0: -28, z1: -22, id: "five" }, { n: 7, z0: -21, z1: -15, id: "seven" }, { n: 10, z0: -14, z1: -8, id: "ten" }];
for (const L of ST) { L.top = CT.sw + L.n * CT.rise; L.xs = 38; cwedge(26, 34, L.z0, L.z1, CT.sw, L.top, L.id + "Ramp"); cbox(34, L.xs, L.z0, L.z1, L.top, L.id + "Top"); cstairs(L.xs, 1, L.n, CT.step, L.top, CT.rise, L.z0, L.z1, L.id + "Stairs"); }      /* up a ramp from the fountain square, down the stairs east */
{ const L = ST[1], x1 = L.xs + L.n * CT.step; cwedge(L.xs, x1, L.z1 - 0.5, L.z1, L.top + 0.45, CT.sw + 0.45, "hubba"); }      // the hubba: a ledge down the 7, on its south side
// ---- bank to bank (SW): two banks facing each other, a wall on top of the west one, a flat rail between
cbox(-50, -46, 10, 26, 2.4, "wall"); cwedge(-46, -42, 10, 26, 1.2, CT.sw, "bankW"); cwedge(-30, -26, 10, 26, CT.sw, 1.2, "bankE"); cbox(-26, -24, 10, 26, 1.2, "bankEtop");
// ---- the school yard (S, middle): a hubba down 4 stairs, a manual pad, picnic tables
{ const top = CT.sw + 4 * CT.rise; cwedge(-21, -18, 10, 16, CT.sw, top, "yardRamp"); cbox(-18, -15, 10, 16, top, "yardTop"); cstairs(-15, 1, 4, CT.step, top, CT.rise, 10, 16, "yardStairs");
  const x1 = -15 + 4 * CT.step; cwedge(-15, x1, 16, 16.5, top + 0.4, CT.sw + 0.4, "yardHubba"); }
cbox(-12, -7, 20, 22, 0.15 + CT.sw, "yardManual"); cbox(-20, -18.4, 22, 26, 0.75 + CT.sw, "table1"); cbox(-16, -14.4, 22, 26, 0.75 + CT.sw, "table2");
// ---- the car park (SE): road level, rows of parking blocks
for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const x = 8 + c * 3.4, z = 12 + r * 4; cbox(x, x + 1.8, z, z + 0.25, 0.12, "block"); }
// ---- the rail line (far SE): a platform with 3 stairs down west (a handrail down them)
cwedge(30, 34, 19, 25, 0, 0.6, "lineRamp"); cbox(34, 38, 19, 25, 0.6, "lineTop"); cstairs(38, 1, 3, CT.step, 0.6, 0.2, 19, 25, "lineStairs");      /* a flat rail, a ramp up, a handrail down 3 stairs: all along z = 22, riding east */
// ---- kickers on the roads (to get onto the blocks, or just to fly)
cwedge(-8, -6.8, -1, 1, 0, 0.28, "kickW"); cwedge(6.8, 8, 0.5, 2.5, 0.28, 0, "kickE");
function cityAt(x, z) {
  let b = GROUND();
  for (const q of CP) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) { const [h, gx] = q.f(x); if (h > b.h + 1e-6) b = { h, gx, gz: 0, id: q.id, soft: false }; }
  return b;
}

// one speckled concrete tile (1 m, with faint slab joints) for everything rideable in the street
function concreteTex() {
  if (typeof document === "undefined") return null;
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
  g.fillStyle = "#d6d3cd"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = Math.random() < 0.6 ? `rgba(60,58,52,${0.05 + Math.random() * 0.08})` : `rgba(255,255,255,${0.12 + Math.random() * 0.15})`;
    g.fillRect(Math.random() * S, Math.random() * S, 1 + (Math.random() < 0.15), 1 + (Math.random() < 0.15));
  }
  g.strokeStyle = "rgba(40,38,34,0.10)"; g.lineWidth = 2; g.strokeRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1, 1);   // extruded UVs are in metres: 1 tile per metre
  return t;
}

export function createPark({ groundY }) {
  const group = new THREE.Group();
  const conc = new THREE.MeshStandardMaterial({ color: "#dcd9d3", roughness: 0.96 });
  const ink = new THREE.LineBasicMaterial({ color: "#1d1d1b", transparent: true, opacity: 0.42 });
  const steel = new THREE.MeshStandardMaterial({ color: "#c9ccd1", metalness: 1, roughness: 0.28 }), dark = new THREE.MeshStandardMaterial({ color: "#3a3b3e", metalness: 0.6, roughness: 0.5 });
  const tconc = new THREE.MeshStandardMaterial({ color: "#ffffff", map: concreteTex(), roughness: 0.96 });   // the textured concrete of the street's rideables
  const parts = { rail: new THREE.Group(), park: new THREE.Group(), street: new THREE.Group(), estate: new THREE.Group(), vert: new THREE.Group(), city: new THREE.Group() }; group.add(parts.rail, parts.park, parts.street, parts.estate, parts.vert, parts.city);
  const profiles = [];                         // [{ pts: [[x, y]...], z0, z1, layout }] — the solids as drawn
  const convex = [];                           // the same solids cut into convex pieces (counter-clockwise profiles): the physics' colliders, exactly their shape
  const cvx = (poly, z0, z1, layout, curved = false) => convex.push({ poly, z0, z1, layout, curved });
  const curved = [];                           // PHYS: the curved solids as one fine profile each (48 facets): phys.js makes each a single trimesh with its inner edges fixed

  // a solid from a side profile (x, height), pushed out along z; drawn with its edges (the curve keeps a line per facet)
  function solid(pts, z0, z1, layout, material = conc) {
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false, curveSegments: 1 });
    const m = new THREE.Mesh(g, material); m.position.set(0, groundY, z0); m.castShadow = m.receiveShadow = true;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 1), ink); e.position.copy(m.position);
    parts[layout].add(m, e); profiles.push({ pts, z0, z1, layout });
  }
  // ---- the park
  solid([[KICK.x0, 0], [KICK.x1, 0], [KICK.x1, KICK.h]], KICK.z0, KICK.z1, "park");
  {
    const p = [[BOX.b0, 0], [BOX.b1, BOX.top], [BOX.s0, BOX.top]];
    for (let i = 0; i < BOX.n; i++) { const x = BOX.s0 + i * BOX.step, y = BOX.top - (i + 1) * BOX.rise; p.push([x, y], [x + BOX.step, y]); }
    p.push([BOX.s0 + BOX.n * BOX.step, 0]);
    solid(p, BOX.z0, BOX.z1, "park");
  }
  {
    const N = 16, w = [[HP.wB - QD - 0.8, 0], [HP.wB - QD - 0.8, QH], [HP.wB - QD, QH]], e = [[HP.eB, 0]];
    for (let i = 1; i <= N; i++) { const d = QD * (1 - i / N); w.push([HP.wB - d, qpH(d)]); }
    for (let i = 1; i <= N; i++) { const d = QD * (i / N); e.push([HP.eB + d, qpH(d)]); }
    e.push([HP.eB + QD + 0.8, QH], [HP.eB + QD + 0.8, 0]);
    solid(w, HP.z0, HP.z1, "park"); solid(e, HP.z0, HP.z1, "park");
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
  for (const q of EP) for (const poly of q.polys) { solid(poly, q.z0, q.z1, "estate", tconc); cvx(poly, q.z0, q.z1, "estate"); }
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

  // ---- the city: its pieces (textured concrete, inked), the buildings round it and the road lines (plain, no shadow)
  for (const q of CP) for (const poly of q.polys) { solid(poly, q.z0, q.z1, "city", tconc); cvx(poly, q.z0, q.z1, "city"); }
  {
    const cdeco = (x0, x1, z0, z1, y0, y1, col) => { const m = dbox(x0, x1, z0, z1, y0, y1, col); parts.street.remove(m); parts.city.add(m); return m; };
    const F1 = "#d3cec6", F2 = "#c4bfb7", F3 = "#cfc8bd";
    cdeco(-56, 56, -38, -31, 0, 14, F1); cdeco(-56, 56, 31, 38, 0, 11, F2); cdeco(-58, -51, -31, 31, 0, 12, F3); cdeco(51, 58, -31, 31, 0, 10, F1);      // the facades round the city
    for (let x = -50; x < 50; x += 3) for (const y of [2, 5.2, 8.4]) { cdeco(x, x + 1.6, -31.04, -31.0, y, y + 1.8, F2); cdeco(x, x + 1.6, 31.0, 31.04, y, y + 1.8, F1); }      // windows
    for (let x = -48; x < 48; x += 6) cdeco(x, x + 3, -0.06, 0.06, 0.003, 0.006, "#f4f1ea");      // the road's centre line (E-W)
    for (let z = -28; z < 28; z += 6) cdeco(-0.06, 0.06, z, z + 3, 0.003, 0.006, "#f4f1ea");      // and N-S
    for (let x = 8; x < 22; x += 3.4) for (let r = 0; r < 4; r++) cdeco(x - 0.8, x - 0.74, 10 + r * 4, 13.6 + r * 4, 0.003, 0.006, "#f4f1ea");      // the parking bays
    cdeco(15.5, 18.5, -19.5, -16.5, CT.sw + 0.45, CT.sw + 0.47, "#b9c7a4");      // a little lawn on top of the fountain block
  }

  // ---- the rails: a top line from a to b (world), on posts that stand on whatever is under them
  const rails = [];
  // opts: { id, ledge }. A ledge is only the grindable edge line: no bar, no posts.
  function rail(a, b, layout, postsAt = [0.03, 0.97], opts = {}) {
    const A = new THREE.Vector3(a[0], groundY + a[1], a[2]), Bv = new THREE.Vector3(b[0], groundY + b[1], b[2]);
    const d3 = Bv.clone().sub(A), len3 = d3.length(); d3.normalize();
    const dh = new THREE.Vector3(Bv.x - A.x, 0, Bv.z - A.z), L = dh.length(); dh.normalize();
    const psi = Math.atan2(-dh.z, dh.x), nh = new THREE.Vector3(Math.sin(psi), 0, Math.cos(psi));   // right of the rail, horizontal (for a rail along +x: +z)
    const tanA = (Bv.y - A.y) / L, qInc = new THREE.Quaternion().setFromUnitVectors(dh, d3);
    const r = { A, B: Bv, L, dh, nh, psi, tanA, qInc, d3, posts: [], layout, id: opts.id, ledge: !!opts.ledge };
    if (r.ledge) { rails.push(r); return r; }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len3, 24), steel);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d3); bar.position.copy(A).add(Bv).multiplyScalar(0.5).add(new THREE.Vector3(0, -0.02, 0)); bar.castShadow = true;
    parts[layout].add(bar);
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
    if (layout === "vert") {
      if (z < VT.z0 || z > VT.z1) return GROUND();
      if (x >= VT.lipW - VT.deck && x < VT.lipW) return { h: VT.H, gx: 0, gz: 0 };
      if (x >= VT.lipW && x < VT.wB) { const d = VT.wB - x; return { h: vtH(d), gx: -vtG(d), gz: 0 }; }
      if (x > VT.eB && x <= VT.lipE) { const d = x - VT.eB; return { h: vtH(d), gx: vtG(d), gz: 0 }; }
      if (x > VT.lipE && x <= VT.lipE + VT.deck) return { h: VT.H, gx: 0, gz: 0 };
      return GROUND();
    }
    if (layout !== "park") return GROUND();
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
  // ---- the city's rails and ledges
  {
    const C = "city", L = (a, b, id) => rail(a, b, C, [], { id, ledge: true });
    // the curbs all round the blocks (the road side)
    L([-49.5, CT.sw, -CT.road], [-CT.cross - 0.2, CT.sw, -CT.road], "curbNW"); L([CT.cross + 0.2, CT.sw, -CT.road], [49.5, CT.sw, -CT.road], "curbNE");
    L([-49.5, CT.sw, CT.road], [-CT.cross - 0.2, CT.sw, CT.road], "curbSW"); L([CT.cross + 0.2, CT.sw, CT.road], [49.5, CT.sw, CT.road], "curbSE");
    L([CT.cross + 0.2, CT.sw, 8], [49.5, CT.sw, 8], "curbPark");
    // the plaza's ledges (both long edges), the manual pad's, the terrace edge
    for (const [z0, z1, h, id] of [[-24.6, -24.0, 0.35, "ledgeLow"], [-15.6, -15.0, 0.5, "ledgeHigh"]]) { L([-23.9, h + CT.sw, z0], [-10.1, h + CT.sw, z0], id + "N"); L([-23.9, h + CT.sw, z1], [-10.1, h + CT.sw, z1], id + "S"); }
    L([-20.9, 0.3, -20.4], [-16.1, 0.3, -20.4], "manualN"); L([-20.9, 0.3, -18.6], [-16.1, 0.3, -18.6], "manualS");
    // the fountain block: a ledge on every side, and the benches
    const fh = 0.45 + CT.sw; L([13.1, fh, -22], [20.9, fh, -22], "fountainN"); L([13.1, fh, -14], [20.9, fh, -14], "fountainS");
    L([13, fh, -21.9], [13, fh, -14.1], "fountainW"); L([21, fh, -21.9], [21, fh, -14.1], "fountainE");
    L([6.1, fh, -11.8], [9.9, fh, -11.8], "bench1"); L([6.1, fh, -25.8], [9.9, fh, -25.8], "bench2"); L([6.1, fh, -19.0], [9.9, fh, -19.0], "bench3");
    // the stair sets: handrails down the 5 and the 10 (in the middle of their lanes), the hubba's edge on the 7
    for (const Ln of [ST[0], ST[2]]) { const zm = (Ln.z0 + Ln.z1) / 2, x1 = Ln.xs + Ln.n * CT.step, k = CT.rise / CT.step, y = (x) => Ln.top - (x - Ln.xs) * k + 0.32;
      rail([Ln.xs - 0.2, Ln.top + 0.32, zm], [x1 + 0.1, y(x1 + 0.1), zm], C, [0.06, 0.94], { id: "handrail" + Ln.n }); }
    { const Ln = ST[1], x1 = Ln.xs + Ln.n * CT.step; L([Ln.xs + 0.05, Ln.top + 0.45 - 0.02, Ln.z1 - 0.5], [x1 - 0.05, CT.sw + 0.45 + 0.02, Ln.z1 - 0.5], "hubba7"); }
    // bank to bank: the flat rail between, the bank tops' edges
    rail([-39, 0.33, 18], [-31, 0.33, 18], C, undefined, { id: "bankRail" });
    L([-26, 1.2, 10.1], [-26, 1.2, 25.9], "bankEdge");
    // the school yard: the hubba down 4, a long flat bar, the manual pad, the tables
    { const top = CT.sw + 4 * CT.rise, x1 = -15 + 4 * CT.step; L([-14.95, top + 0.4, 16], [x1 - 0.05, CT.sw + 0.4, 16], "yardHubba"); }
    rail([-6, 0.36, 26.5], [4, 0.36, 26.5], C, [0.03, 0.5, 0.97], { id: "flatBar" });
    L([-11.9, 0.3, 20], [-7.1, 0.3, 20], "yardManualN"); L([-11.9, 0.3, 22], [-7.1, 0.3, 22], "yardManualS");
    L([-19.9, 0.9, 22], [-19.9, 0.9, 26], "table1"); L([-15.9, 0.9, 22], [-15.9, 0.9, 26], "table2");
    // the car park: each row of blocks is a line of little ledges
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const x = 8 + c * 3.4, z = 12 + r * 4; L([x + 0.05, 0.12, z], [x + 1.75, 0.12, z], `block${r}${c}`); }
    // the rail line: a flat rail toward the stairs, then a handrail down them
    rail([22, 0.36, 22], [29, 0.36, 22], C, undefined, { id: "lineFlat" });
    { const k = 0.2 / CT.step, y = (x) => 0.6 - (x - 38) * k + 0.32; rail([37.8, 0.92, 22], [38 + 3 * CT.step + 0.1, y(38 + 3 * CT.step + 0.1), 22], C, [0.06, 0.94], { id: "lineDown" }); }
  }

  // the coping of the vert ramp: a ledge along each lip
  rail([VT.lipW, VT.H, VT.z0], [VT.lipW, VT.H, VT.z1], "vert", [], { id: "copingW", ledge: true });
  rail([VT.lipE, VT.H, VT.z0], [VT.lipE, VT.H, VT.z1], "vert", [], { id: "copingE", ledge: true });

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
  const solids = { convex, curved, boxBodies, obstacles, rails, groundY };
  return { group, rails, obstacles, solids, heightAt, setLayout, colliders, get layout() { return cur; }, bounds: { street: [-13, 33, -5.8, 8], estate: [-15.8, 15.8, -7.0, 7.0], city: [-49.5, 49.5, -29.5, 29.5], vert: [VT.lipW - VT.deck + 0.2, VT.lipE + VT.deck - 0.2, VT.z0 + 0.3, VT.z1 - 0.3] }, starts: { flat: [0, 0], rail: [-3.4, 0], park: [-9, 0], street: [-9, 0], estate: [-12.5, 3.6], city: [-14, 0], vert: [VT.lipW - 0.45, 0] } };
}
