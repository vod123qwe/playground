// Own the Spot in the City (PARK.md v4): each spot is a zone on the ground with a start pose, medal thresholds (bronze, silver, gold, in points),
// a time and an optional goal of its own. Coordinates are the city's (park.js): x west to east, z north to south, metres. A start is [x, z, dir]:
// dir 0 rides toward +x, PI rides toward -x. Every start sits 15 m or more before its spot on a straight, flat run-up (the lane).
// A goal test reads what happened, like levels.js: { type: "grind", on } · { type: "land", on, from, x, z } · { type: "combo", list: [{ kind, name, on }] }.
// how: the tricks the goal needs (names from the trick list in gameui.js), for "Show how" during a run; tip: one line on the line to take.
const R = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const grindOn = (re) => (e) => e.type === "grind" && re.test(e.on || "");
export const CITY_SPOTS = [
  { id: "ledges", n: 1, name: "Museum ledges", poly: R(-66, -44, -25, -10), start: [-79, -13.4, 0], medals: [600, 1500, 3000], time: 75, how: ["Ollie", "50-50"],
    tip: "Roll in along the high ledge, steer toward it a little and pop just before its edge.", goal: { t: "Grind the high ledge", test: grindOn(/^ledgeHigh/) } },
  { id: "gap", n: 2, name: "The museum gap", poly: R(-66, -46, -48, -34), start: [-78, -44.5, 0], medals: [500, 1200, 2500], time: 60, how: ["Ollie"],
    tip: "Push hard along the terrace and pop at the top step: clear all six.", goal: { t: "Land down the gap", test: (e) => e.type === "land" && /^terrace/.test(e.from || "") && !/^(terrace|gapStairs)/.test(e.on || "") } },
  { id: "fountain", n: 3, name: "Fountain blocks", poly: R(-10, 10, -34, -12), start: [-21, -21.4, 0], medals: [700, 1800, 3500], time: 75, how: ["Ollie", "50-50"],
    tip: "Ride along the block's south side and ollie onto its steel edge.", goal: { t: "Grind the fountain block", test: grindOn(/^fountain/) } },
  { id: "five", n: 4, name: "The 5-stair rail", poly: R(45, 66, -48.5, -38.5), start: [28, -44.8, 0], medals: [600, 1500, 3000], time: 60, how: ["Ollie", "50-50", "Boardslide"],
    tip: "Up the ramp, keep the rail just on your left, pop at the top step: along it is a 50-50, across it a boardslide.", goal: { t: "Grind the handrail", test: grindOn(/^handrail5/) } },
  { id: "seven", n: 5, name: "The 7-stair hubba", poly: R(45, 68, -36.5, -26.5), start: [28, -29.1, 0], medals: [700, 1800, 3500], time: 60, how: ["Ollie", "50-50"],
    tip: "Up the ramp with the hubba on your right, pop onto its edge at the top.", goal: { t: "Grind the hubba ledge", test: grindOn(/^hubba7/) } },
  { id: "ten", n: 6, name: "The 10-stair", poly: R(45, 70, -24.5, -14.5), start: [28, -19.5, 0], medals: [800, 2000, 4500], time: 90, how: ["Ollie"],
    tip: "Hold the push (and Shift or the bumper for more) all the way up, pop on the last metre of the deck.", goal: { t: "Land down the 10", test: (e) => e.type === "land" && /^ten(Top|Stairs)/.test(e.from || "") && !/^ten/.test(e.on || "") } },
  { id: "banks", n: 7, name: "Bank to bank", poly: R(-80, -50, 16, 38), start: [-43, 27.6, Math.PI], medals: [600, 1500, 3000], time: 75, how: ["Ollie", "50-50"],
    tip: "Drop down the bank, keep the rail just on your left and ollie onto it.", goal: { t: "Grind the rail between the banks", test: grindOn(/^bankRail/) } },
  { id: "yard", n: 8, name: "School yard", poly: R(-12, 8, 17, 31), start: [-21, 26.9, 0], medals: [700, 1800, 3500], time: 90, how: ["Ollie", "50-50"],
    tip: "Up the ramp with the hubba on your right, pop onto it at the top of the four.", goal: { t: "Grind the hubba down the 4", test: grindOn(/^yardHubba/) } },
  { id: "tubes", n: 9, name: "The tube line", poly: R(38, 72, 16, 24), start: [24, 20.6, 0], medals: [1500, 4000, 9000], time: 75, how: ["Ollie", "50-50", "Manual"],
    tip: "Ollie onto the first tube, ride off its end into a manual, ollie onto the next one from the manual: the combo goes on.", goal: { t: "Three tubes in one combo", test: (e) => e.type === "combo" && e.list.filter((x) => x.kind === "grind" && /^tube\d/.test(x.on || "")).length >= 3 } },
  { id: "railline", n: 10, name: "The rail line", poly: R(35, 72, 32, 44), start: [22, 36.6, 0], medals: [600, 1500, 3000], time: 75, how: ["Ollie", "50-50"],
    tip: "Grind the low rail, ride up the ramp, ollie onto the kinked rail and ride it round the kink and down.", goal: { t: "Grind the kinked rail down the 4", test: grindOn(/^lineKinkB/) } },
  { id: "kicker", n: 11, name: "The kicker", poly: R(-8, 16, -47, -37), start: [-21, -42, 0], medals: [400, 1000, 2200], time: 60, how: ["Ollie", "Kickflip"],
    tip: "Push to full speed and pop right at the lip.", goal: { t: "Fly 1.5 m off the kicker", test: (e) => e.type === "land" && e.from === "kicker" && e.x > -1.3 } },
  { id: "row", n: 12, name: "The row", poly: R(-66, -34, 41, 49), start: [-79, 44.8, 0], medals: [1000, 2500, 5000], time: 90, how: ["Ollie", "50-50", "Manual", "Kickflip"],
    tip: "Ledge, tube, flat bar, ledge in one line: ollie onto the first, pop out near the end of each one onto the next.", goal: { t: "Five tricks in one combo", test: (e) => e.type === "combo" && e.list.length >= 5 } },
];
const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; a += x0 * z1 - x1 * z0; } return Math.abs(a) / 2; };
export function inPoly(p, x, z) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
// derived: the area, the bounding box, the run-up lane (start to the zone's edge, 6 m wide: the fog keeps it clear), the label at the entry
CITY_SPOTS.forEach((s) => {
  s.area = area(s.poly); const xs = s.poly.map((p) => p[0]), zs = s.poly.map((p) => p[1]); s.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const [x, z, d] = s.start, cx = Math.cos(d), cz = -Math.sin(d); let t = 0; while (t < 80 && !inPoly(s.poly, x + cx * t, z + cz * t)) t += 0.25;
  const ex = x + cx * t, ez = z + cz * t; s.runup = t; s.lane = [Math.min(x, ex) - 3, Math.min(z, ez) - 3, Math.max(x, ex) + 3, Math.max(z, ez) + 3];
  s.label = s.label || [ex + cx * 1.2 + (cz ? 0 : 0), ez + cz * 1.2 - 1.6];
});
// the spot under a point: where two overlap, the smaller one (the more specific)
export function spotAt(x, z) { let b = null; for (const s of CITY_SPOTS) if (inPoly(s.poly, x, z) && (!b || s.area < b.area)) b = s; return b; }
export const spotById = (id) => CITY_SPOTS.find((s) => s.id === id) || null;
export const MEDAL = ["", "Bronze", "Silver", "Gold"];
export const medalFor = (s, pts) => s.medals.filter((m) => pts >= m).length;
const KEY = "skate.game.spots";
export function spotRecs() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (_) { return {}; } }
export function saveSpot(id, score, medal, goal) {
  const all = spotRecs(), o = all[id] || { best: 0, medal: 0, goal: false };
  all[id] = { best: Math.max(o.best, score), medal: Math.max(o.medal, medal), goal: o.goal || !!goal };
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (_) {}
  return all[id];
}
