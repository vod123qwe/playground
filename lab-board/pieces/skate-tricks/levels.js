// The levels: spots (each its own little map) with three rounds each. A round has a time, and three goals; the third is always a score.
// A goal is a test over what happened: tricks and grinds come in when they are landed (banked), "land" when the board comes down on a surface.
// e: { type: "trick", name } · { type: "grind", name, on } · { type: "combo", list: [{ kind, name, on }], pts } · { type: "land", on, from }
const has = (s) => (e) => e.type === "trick" && e.name.toLowerCase().includes(s);
// the Hill's line rounds: the combo's items in order, the grinds by rail id, the manuals; a zone (fog and outline) and a start at the line's top
const isG = (re) => (x) => x.kind === "grind" && (re.test(x.on || "") || re.test(x.from || "")), isM = (x) => x.kind === "manual";
const inOrder = (list, tests) => { let i = 0; for (const x of list) if (i < tests.length && tests[i](x)) i++; return i === tests.length; };
const groups = (list, res) => res.filter((re) => list.some(isG(re))).length;
const Z = (x0, x1, z0, z1) => { const poly = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; return { poly, box: [x0, z0, x1, z1], lane: [x0, z0, x1, z1] }; };
export const SPOTS = [
  { id: "city", name: "City", layout: "city", note: "Six blocks round three wide streets: a plaza with a gap and ledges, a fountain, stairs of 5, 7 and 10, bank to bank, a school yard, tubes and rails",
    levels: [
      { id: "city-1", name: "First lap", time: 120, goals: [
        { t: "Grind a tube", test: (e) => e.type === "grind" && /tube/i.test(e.on || "") },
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
  { id: "hill", name: "Hill", layout: "hill", note: "A district on a slope: three lines down the hill, a plaza with a fork at the bottom. Each round starts at its line's top",
    levels: [
      { id: "hill-1", name: "Downhill", time: 75, start: [-94, -33, 0], zone: Z(-96, -10, -41, -23), how: ["Ollie", "50-50", "Manual"],
        tip: "Push off down the slope, pop at the kicker's lip onto the tube, pop off its end onto the handrail (or gap the stairs on its right, or grind the wall on its left), land into a manual on the pad.",
        steps: ["Down the 20 m slope: two or three pushes, then let it run (about 6 m/s)", "Kicker: pop at the lip, come down on the tube (50-50)", "Off the tube's end: pop onto the handrail down 6 (or gap the stairs to its right, or grind the wall on its left)", "Run-out: hold the manual over the pad, then the bank down to the plaza"],
        goals: [
          { t: "Tube, stairs, manual: one combo", test: (e) => e.type === "combo" && inOrder(e.list, [isG(/^dhTube/), (x) => x.kind !== "manual", isM]) },
          { t: "The same line over the handrail", test: (e) => e.type === "combo" && inOrder(e.list, [isG(/^dhTube/), isG(/^dhRail/), isM]) },
          { t: "Score 4,000", score: 4000 }] },
      { id: "hill-2", name: "Tube cascade", time: 75, start: [-94, -12, 0], zone: Z(-96, -10, -19, -5), how: ["Ollie", "50-50", "Manual"],
        tip: "The tubes are too far apart to jump from one to the next: ride off each end into a manual and ollie onto the next one from it. Off the rainbow, pop straight onto the low ledge.",
        steps: ["Flat tube: 50-50, ride off its end into a manual", "From the manual, ollie onto the kinked tube: along, round the kink, down", "Off its end into a manual again, ollie onto the rainbow: up, over, down", "Pop off the rainbow onto the low ledge and grind it to the end"],
        goals: [
          { t: "Two tubes in one combo", test: (e) => e.type === "combo" && groups(e.list, [/^tcTubeA/, /^tcTubeB/, /^tcTubeC/]) >= 2 },
          { t: "All four in one combo", test: (e) => e.type === "combo" && groups(e.list, [/^tcTubeA/, /^tcTubeB/, /^tcTubeC/, /^tcLedge/]) >= 4 },
          { t: "Score 6,000", score: 6000 }] },
      { id: "hill-3", name: "Stair cascade", time: 90, start: [-94, 9, 0], zone: Z(-96, -10, 1, 19), how: ["Ollie", "50-50", "Manual"],
        tip: "Tube, manual, handrail down the 3; tube, manual, hubba down the 5; tube, manual, jump the 7 onto the low ledge. Or grind the wall on the left all the way, and swap over midway for a bonus.",
        steps: ["Deck tube, off its end into a manual, ollie onto the handrail down the 3", "Landing: off the rail into a manual, ollie onto the tube, off it into a manual", "Pop onto the hubba down the 5 (or jump the 5)", "Landing: tube, manual, then jump the 7 at its top edge onto the low ledge below", "The other route: the wall on the left is one grind from the top to the bottom"],
        goals: [
          { t: "Top to bottom in one combo", test: (e) => e.type === "combo" && e.list.some(isG(/^(scT1|scRailA|scWall[12]$)/)) && e.list.some(isG(/^(scE|scWall[67]$)/)) },
          { t: "Switch routes midway", test: (e) => e.type === "combo" && e.list.some(isG(/^scWall/)) && e.list.some(isG(/^(scT|scRailA|scHubbaB|scE)/)) },
          { t: "Score 6,000", score: 6000 }] },
      { id: "hill-4", name: "Plaza fork", time: 90, start: [-24, -1, 0], zone: Z(-26, 60, -24, 22), how: ["Ollie", "50-50", "Manual"],
        tip: "Grind the long ledge, then pick a side: its north edge takes you left, where the deck just ends (a gap down a metre); its south edge right, down the bank to the flat bar at its foot. Ride both: the better run counts.",
        steps: ["Along the long ledge: its north edge for the left, its south edge for the right", "Left: pop off over the end of the deck, a metre down", "Right: roll the bank down, ollie onto the flat bar at its foot", "Both meet on the run-out: the benches"],
        goals: [
          { t: "Left: ledge, then the gap", test: (e) => e.type === "combo" && e.list.some(isG(/^pzLedge/)) && e.x > 18.5 && e.z < -1 },
          { t: "Right: ledge, bank, flat bar", test: (e) => e.type === "combo" && e.list.some(isG(/^pzLedge/)) && e.list.some(isG(/^pzRail/)) },
          { t: "Score 5,000", score: 5000 }] },
      { id: "hill-5", name: "Gap to manual", time: 75, start: [-24, -5, 0], zone: Z(-26, 60, -24, 22), how: ["Ollie", "Manual", "50-50"],
        tip: "Off the end of the deck on the left, land straight into a manual, and ollie out of it onto a bench.",
        steps: ["Push along the deck's left half", "Pop off its end: a metre down", "Hold the manual as you land", "Ollie out of the manual onto a bench"],
        goals: [
          { t: "The gap into a manual", test: (e) => e.type === "combo" && inOrder(e.list, [(x) => x.kind === "trick", isM]) && e.x > 18.5 && e.z < -1 },
          { t: "...then onto a bench", test: (e) => e.type === "combo" && inOrder(e.list, [isM, isG(/^pzBench/)]) },
          { t: "Score 3,000", score: 3000 }] },
      { id: "hill-6", name: "The wall", time: 75, start: [-94, 7.7, 0], zone: Z(-96, -10, 1, 19), how: ["Ollie", "50-50"],
        tip: "The wall on the left of the stair cascade is one long ledge: get on it on the deck and ride it down all three sets.",
        steps: ["Ride along the wall's edge on the deck, ollie onto it", "Hold the grind down the 3, the landing, the 5", "...and the 7, to the run-out"],
        goals: [
          { t: "The wall down one set", test: (e) => e.type === "grind" && /^scWall[2-7]$/.test(e.on || "") },
          { t: "The whole wall in one combo", test: (e) => e.type === "combo" && e.list.some((x) => x.kind === "grind" && /^scWall[12]$/.test(x.from || "")) && e.list.some(isG(/^scWall[67]$/)) },
          { t: "Score 4,000", score: 4000 }] },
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
      { id: "park-4", name: "Flow line", time: 75, start: [-16, 12, 0], zone: Z(-19, 37, 7, 17), how: ["50-50", "Ollie", "Manual"],
        tip: "Roll in, up the pyramid and down its rail, roll over the spine, ollie onto the pad into a manual, and air the quarter at the end.",
        steps: ["Roll in off the deck: no pushing needed", "Pyramid: up the bank, ollie onto the rail on the right of the way down (50-50 it down)", "Spine: carry the speed off the rail and roll over it (0.45 m, a flat top)", "Manual over the pad, then the quarter at the end: air it, come back down"],
        goals: [
          { t: "The pyramid's rail", test: (e) => e.type === "grind" && e.on === "pkDownRail" },
          { t: "Over the spine, then a manual on the pad", test: (e) => e.type === "combo" && e.list.some(isM) && e.x > 23 && e.x < 30 && e.z > 8 && e.z < 16 },
          { t: "Score 3,000", score: 3000 }] },
      { id: "park-5", name: "Street line", time: 75, start: [-16, 24, 0], zone: Z(-19, 38, 19, 29), how: ["50-50", "Manual", "Ollie"],
        tip: "Off the deck onto the handrail down the 8, into a manual on the pad, ollie onto the flat bar, off it onto the ledge.",
        steps: ["Push along the deck, ollie onto the handrail at the top of the 8", "Off the rail, ollie onto the pad and hold the manual", "Off the pad's end in the manual, ollie onto the flat bar (too far to jump straight from the pad)", "Off the bar, manual, ollie onto the ledge; the bank at the end to stop"],
        goals: [
          { t: "Handrail, pad manual, flat bar: one combo", test: (e) => e.type === "combo" && inOrder(e.list, [isG(/^parkHandrail2$/), isM, isG(/^pkFlatBar$/)]) },
          { t: "...and the ledge too", test: (e) => e.type === "combo" && inOrder(e.list, [isG(/^parkHandrail2$/), isM, isG(/^pkFlatBar$/), isG(/^pkLedge/)]) },
          { t: "Score 5,000", score: 5000 }] },
      { id: "park-6", name: "Hip transfer", time: 75, start: [-24, 37.2, 0], zone: Z(-27, 9, 29, 47), how: ["Ollie", "Manual", "50-50"],
        tip: "Roll in and ride at the hip: up one face, pop as you reach the crease and come down on the other face. Or ride straight over its top.",
        steps: ["Roll in off the deck: no pushing needed", "Aim a little to one side of the crease that points at you", "Pop just before the crease, come down on the other face", "The cheeky way: up the crease itself and over the top"],
        goals: [
          { t: "Air across the hip's crease", test: (e) => e.type === "air" && Math.abs(e.x0 + 6) < 3 && Math.abs(e.x1 + 6) < 3.2 && (e.z0 - 38) * (e.z1 - 38) < 0 && Math.abs(e.z1 - e.z0) > 0.3 },
          { t: "...with a flip or a shove-it", test: (e) => e.type === "air" && Math.abs(e.x0 + 6) < 3 && (e.z0 - 38) * (e.z1 - 38) < 0 && /flip|shove|varial|heel/i.test(e.name) },
          { t: "Score 2,000", score: 2000 }] },
      { id: "park-7", name: "Carve the bowl", time: 90, start: [9.5, 31.2, 0], zone: Z(7, 29, 29, 47), laps: { cx: 18, cz: 38, x0: 8, x1: 28, z0: 30, z1: 46, H: 1.8 }, how: ["Manual", "50-50", "Ollie"],
        tip: "Drop in, then carve round the walls: crouch on the way down a wall, stand up on the way up (that is pumping) and the speed holds.",
        steps: ["Roll off the deck's edge into the bowl", "Steer round: up the wall at an angle, round, back down", "Crouch going down, stand going up: it keeps the speed", "The coping: ollie up onto it and 50-50 along the rim"],
        goals: [
          { t: "One lap without stopping", test: (e) => e.type === "lap" && e.n >= 1 },
          { t: "Three laps", test: (e) => e.type === "lap" && e.n >= 3 },
          { t: "Grind the coping", test: (e) => e.type === "grind" && /^pkBowlCope/.test(e.on || "") }] },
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
// each Hill round's zone gets an id (the zone fog moves only when the id changes: without one the next round kept the last round's clear box)
SPOTS.filter((s) => s.layout === "hill" || s.layout === "park").forEach((s) => s.levels.forEach((l, i) => { if (l.zone) { l.zone.id = l.id; l.zone.n = i + 1; l.zone.label = [l.start[0] + 1.5, l.start[1] - 1.6]; l.zone.start = l.start; } }));
