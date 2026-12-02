// The levels: spots (each its own little map) with three rounds each. A round has a time, and three goals; the third is always a score.
// A goal is a test over what happened: tricks and grinds come in when they are landed (banked), "land" when the board comes down on a surface.
// e: { type: "trick", name } · { type: "grind", name, on } · { type: "combo", list: [{ kind, name, on }], pts } · { type: "land", on, from }
const has = (s) => (e) => e.type === "trick" && e.name.toLowerCase().includes(s);
export const SPOTS = [
  { id: "city", name: "City", layout: "city", note: "Three blocks round a crossing: a plaza with a gap, a fountain, stairs of 5, 7 and 10, bank to bank, a school yard, a car park",
    levels: [
      { id: "city-1", name: "First lap", time: 120, goals: [
        { t: "Grind a curb", test: (e) => e.type === "grind" && /^curb/.test(e.on || "") },
        { t: "Land down the 5", test: (e) => e.type === "land" && /^five(Top|Stairs)/.test(e.from || "") && !/^five/.test(e.on || "") },
        { t: "Score 3,000", score: 3000 }] },
      { id: "city-2", name: "Plaza and fountain", time: 130, goals: [
        { t: "Grind a plaza ledge", test: (e) => e.type === "grind" && /^ledge/.test(e.on || "") },
        { t: "Grind the fountain block", test: (e) => e.type === "grind" && /^fountain/.test(e.on || "") },
        { t: "Score 6,000", score: 6000 }] },
      { id: "city-3", name: "The big ones", time: 150, goals: [
        { t: "Land down the 10", test: (e) => e.type === "land" && /^ten(Top|Stairs)/.test(e.from || "") && !/^ten/.test(e.on || "") },
        { t: "Grind a handrail", test: (e) => e.type === "grind" && /^handrail/.test(e.on || "") },
        { t: "Five tricks in one combo", test: (e) => e.type === "combo" && e.list.length >= 5 }] },
    ] },
  { id: "estate", name: "Estate", layout: "estate", note: "A closed courtyard: one lap out along the south lane, back along the north, through every gate",
    // the gates, in order: [x, z, along] (along: the way the lane runs there, x or z)
    line: [[-6, 3.6, "x"], [-1.6, 3.6, "x"], [5.4, 3.6, "x"], [9.2, 3.6, "x"], [13.6, 0, "z"], [6.6, -3.6, "x"], [2.7, -3.6, "x"], [-5.5, -3.6, "x"], [-10, -3.6, "x"], [-13.6, 0, "z"]],
    levels: [
      { id: "estate-1", name: "The line", time: 100, goals: [
        { t: "Ride the whole line", test: (e) => e.type === "line" },
        { t: "Clear a set of stairs", test: (e) => e.type === "land" && /^plat/.test(e.from || "") && e.on === "ground" },
        { t: "Score 2,000", score: 2000 }] },
      { id: "estate-2", name: "Rails and ledges", time: 110, goals: [
        { t: "Ride the whole line", test: (e) => e.type === "line" },
        { t: "Grind a handrail", test: (e) => e.type === "grind" && /^handrail/.test(e.on || "") },
        { t: "Grind the island's ledge", test: (e) => e.type === "grind" && /^island/.test(e.on || "") }] },
      { id: "estate-3", name: "Full send", time: 130, goals: [
        { t: "Ride the whole line", test: (e) => e.type === "line" },
        { t: "Five tricks in one combo", test: (e) => e.type === "combo" && e.list.length >= 5 },
        { t: "Score 10,000", score: 10000 }] },
    ] },
  { id: "vert", name: "Vert ramp", layout: "vert", note: "A big halfpipe: drop in, pump, air out of the vertical",
    levels: [
      { id: "vert-1", name: "Highest air", time: 90, goals: [
        { t: "An air 1 m above the coping", test: (e) => e.type === "land" && e.apex >= 3.4 + 1.0 },
        { t: "An air 2 m above the coping", test: (e) => e.type === "land" && e.apex >= 3.4 + 2.0 },
        { t: "Score 1,500", score: 1500 }] },
      { id: "vert-2", name: "Three in one run", time: 90, goals: [
        { t: "Three tricks in one combo", test: (e) => e.type === "combo" && e.list.length >= 3 },
        { t: "Grind the coping", test: (e) => e.type === "grind" && /^coping/.test(e.on || "") },
        { t: "Score 4,000", score: 4000 }] },
    ] },
  { id: "street", name: "Street corner", layout: "street", note: "A curb, a planter with a tree, two rails in a row, a plaza with stairs",
    levels: [
      { id: "street-1", name: "Warm up", time: 60, goals: [
        { t: "Ollie up the curb", test: (e) => e.type === "land" && e.on === "sidewalk" && e.from !== "sidewalk" },
        { t: "Land a kickflip", test: has("kickflip") },
        { t: "Score 1,500", score: 1500 }] },
      { id: "street-2", name: "Planter", time: 75, goals: [
        { t: "Grind the planter's edge", test: (e) => e.type === "grind" && /^planter/.test(e.on || "") },
        { t: "50-50 the curb", test: (e) => e.type === "grind" && e.on === "curb" && e.name === "50-50" },
        { t: "Score 3,000", score: 3000 }] },
      { id: "street-3", name: "Transfer", time: 90, goals: [
        { t: "Rail to rail in one combo", test: (e) => e.type === "combo" && (() => { const g = e.list.filter((x) => x.kind === "grind").map((x) => x.on); const a = g.indexOf("railA"), b = g.lastIndexOf("railB"); return (a >= 0 && b > a) || (g.indexOf("railB") >= 0 && g.lastIndexOf("railA") > g.indexOf("railB")); })() },
        { t: "Slide down the handrail", test: (e) => e.type === "grind" && e.on === "handrail" && /slide/i.test(e.name) },
        { t: "Score 6,000", score: 6000 }] },
    ] },
  { id: "park", name: "Park", layout: "park", note: "A kicker, a funbox with a bank and stairs, a flat rail, a handrail, a mini ramp",
    levels: [
      { id: "park-1", name: "First air", time: 60, goals: [
        { t: "Land a pop shove-it", test: has("shove-it") },
        { t: "Land a kickflip", test: has("kickflip") },
        { t: "Score 1,200", score: 1200 }] },
      { id: "park-2", name: "Rails", time: 75, goals: [
        { t: "50-50 the flat rail", test: (e) => e.type === "grind" && e.on === "parkRail" && e.name === "50-50" },
        { t: "Slide the stair handrail", test: (e) => e.type === "grind" && e.on === "parkHandrail" && /slide/i.test(e.name) },
        { t: "Score 3,000", score: 3000 }] },
      { id: "park-3", name: "Combo", time: 90, goals: [
        { t: "Three tricks in one combo", test: (e) => e.type === "combo" && e.list.length >= 3 },
        { t: "Land a varial or a 360 flip", test: (e) => e.type === "trick" && /varial|360 flip/i.test(e.name) },
        { t: "Score 6,000", score: 6000 }] },
    ] },
  { id: "rail", name: "Rail", layout: "rail", note: "One long flat rail: you roll in by yourself, R starts again",
    levels: [
      { id: "rail-1", name: "Fifty", time: 45, goals: [
        { t: "50-50 the rail", test: (e) => e.type === "grind" && e.name === "50-50" },
        { t: "Nosegrind or 5-0", test: (e) => e.type === "grind" && /nosegrind|5-0/i.test(e.name) },
        { t: "Score 1,000", score: 1000 }] },
      { id: "rail-2", name: "Slides", time: 60, goals: [
        { t: "Boardslide or lipslide", test: (e) => e.type === "grind" && /boardslide|lipslide/i.test(e.name) },
        { t: "Noseslide or tailslide", test: (e) => e.type === "grind" && /noseslide|tailslide/i.test(e.name) },
        { t: "Score 2,500", score: 2500 }] },
      { id: "rail-3", name: "Flip out", time: 75, goals: [
        { t: "A flip out of a grind", test: (e) => e.type === "combo" && e.list.some((x, i) => x.kind === "trick" && /flip|heel/i.test(x.name) && e.list.slice(0, i).some((g) => g.kind === "grind")) },
        { t: "Darkslide", test: (e) => e.type === "grind" && e.name === "Darkslide" },
        { t: "Score 5,000", score: 5000 }] },
    ] },
  { id: "bowl", name: "Bowl", soon: true, levels: [{ id: "bowl-1", name: "Pump" }, { id: "bowl-2", name: "Coping" }, { id: "bowl-3", name: "Run" }] },
];
export const levelById = (id) => { for (const s of SPOTS) for (const l of s.levels) if (l.id === id) return { spot: s, level: l }; return null; };
export function nextLevel(id) { const all = SPOTS.flatMap((s) => (s.soon ? [] : s.levels)); const i = all.findIndex((l) => l.id === id); return i >= 0 && i < all.length - 1 ? all[i + 1].id : null; }
