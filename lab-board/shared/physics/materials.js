// MATERIALS: what things are made of. Density (kg/m3), friction (dimensionless Coulomb coefficient, kinetic), restitution (0..1, how lively a collision
// with this material is), rolling resistance (dimensionless Crr, F = Crr x N). Every value has a SOURCE tag in `src`:
//   H  = read from a published handbook table (named in the note)
//   M  = manufacturer or qualitative trend only (the direction is known, the number is an estimate inside the stated range)
//   E  = estimate by us: chosen so the lab feels right, NOT a measurement. Replace it when you have a measurement.
// Honest summary: densities are textbook values; friction pairs marked H come from the Engineering ToolBox friction and rolling
// resistance tables (read 03.12.2026); restitution and most rolling resistance are E. Do not quote an E value to a client as a fact.

// ---- urethane at different hardness (Shore A). Trend (M): softer = more grip, more rolling loss, less rebound; harder = faster, slides earlier.
const HARD = {
  "78a":  { density: 1130, friction: 1.0,  restitution: 0.45, rolling: 0.010 },
  "83a":  { density: 1150, friction: 0.95, restitution: 0.50, rolling: 0.008 },
  "87a":  { density: 1170, friction: 0.90, restitution: 0.53, rolling: 0.0065 },
  "92a":  { density: 1190, friction: 0.85, restitution: 0.56, rolling: 0.0055 },
  "99a":  { density: 1210, friction: 0.75, restitution: 0.60, rolling: 0.0045 },
  "101a": { density: 1220, friction: 0.70, restitution: 0.62, rolling: 0.0040 },
};

export const MATERIALS = {
  concrete: { name: "Concrete", kind: "surface", density: 2400, friction: 0.75, restitution: 0.5, rolling: 0.002, color: "#b9b6ae",
    src: { density: "H: typical 2300-2400 kg/m3 (plain concrete)", friction: "E: self value, used only by the combine rule; real pairs are in PAIRS", restitution: "E", rolling: "E: smooth concrete, hard wheel" } },
  asphalt: { name: "Asphalt", kind: "surface", density: 2300, friction: 0.85, restitution: 0.4, rolling: 0.004, color: "#5d5e62",
    src: { density: "H: typical 2200-2400 kg/m3", friction: "E", restitution: "E", rolling: "E: car tyre on asphalt is 0.01-0.02 (H) but that is the pneumatic case; a hard wheel is lower" } },
  steel: { name: "Steel", kind: "both", density: 7850, friction: 0.45, restitution: 0.55, rolling: 0.001, color: "#8e949c",
    src: { density: "H: carbon steel 7850", friction: "H: steel on steel dry, kinetic 0.42 (Engineering ToolBox)", restitution: "E: a hardened steel ball on a hard floor is 0.5-0.7", rolling: "H: steel railway wheel on rail 0.001-0.002 (Engineering ToolBox)" } },
  aluminium: { name: "Aluminium", kind: "body", density: 2700, friction: 0.5, restitution: 0.45, rolling: 0.002, color: "#c4c8cc",
    src: { density: "H: 2700", friction: "E", restitution: "E", rolling: "E" } },
  maple: { name: "Maple (hard rock)", kind: "body", density: 705, friction: 0.4, restitution: 0.4, rolling: 0.004, color: "#d9b27a",
    src: { density: "M: sugar maple about 700 kg/m3 air dried (Wood Database, from memory); pressed skate plies are a little denser", friction: "H: wood on clean wood 0.25-0.5 (Engineering ToolBox)", restitution: "E", rolling: "E" } },
  wood: { name: "Wood (plywood)", kind: "both", density: 680, friction: 0.4, restitution: 0.4, rolling: 0.002, color: "#c79a62",
    src: { density: "M: birch plywood 650-700", friction: "H: wood on wood 0.25-0.5", restitution: "E", rolling: "E" } },
  grip: { name: "Grip tape", kind: "body", density: 1400, friction: 1.2, restitution: 0.2, rolling: 0.01, color: "#2b2b2b",
    src: { density: "E: silicon carbide on paper, thin layer", friction: "E: very high; about 0.9-1.2 against concrete", restitution: "E", rolling: "E" } },
  rubber: { name: "Rubber", kind: "both", density: 1100, friction: 0.9, restitution: 0.7, rolling: 0.015, color: "#d8573c",
    src: { density: "H: rubber 920-1500, solid ball compound about 1100", friction: "H: rubber on dry concrete 0.6-0.85, on dry asphalt 0.5-0.8 kinetic (Engineering ToolBox)", restitution: "E: a solid rubber ball rebounds 0.6-0.8", rolling: "E: solid rubber is worse than a pneumatic tyre (bicycle 0.002, car 0.01-0.015 on concrete, H)" } },
  abs: { name: "Plastic (ABS)", kind: "body", density: 1050, friction: 0.35, restitution: 0.5, rolling: 0.004, color: "#e5e1d6",
    src: { density: "M: ABS datasheets 1040-1060", friction: "H: polystyrene on steel 0.3-0.35 as the nearest listed plastic", restitution: "E", rolling: "E" } },
  ice: { name: "Ice", kind: "both", density: 917, friction: 0.05, restitution: 0.4, rolling: 0.001, color: "#bfe3f1",
    src: { density: "H: 917 at 0 C", friction: "H: ice on ice 0.02 kinetic at 0 C, ice on steel 0.03 (Engineering ToolBox)", restitution: "E", rolling: "E" } },
  grass: { name: "Grass / turf", kind: "surface", density: 0, friction: 0.6, restitution: 0.15, rolling: 0.05, color: "#7fa764",
    src: { density: "n/a, surface only", friction: "E", restitution: "E: turf kills most of the bounce", rolling: "E: soft ground, order of 0.05; Engineering ToolBox lists 0.2 for loose sand" } },
  glass: { name: "Glass", kind: "both", density: 2500, friction: 0.5, restitution: 0.55, rolling: 0.001, color: "#a8d0d4",
    src: { density: "H: soda-lime 2500", friction: "H: glass on glass 0.4 kinetic (Engineering ToolBox)", restitution: "E", rolling: "E" } },
};
// a person (clothed, shoes): used by ragdoll.js. Density is H (whole-body density of a living person is about 1000-1070 kg/m3; the segment MASSES in
// ragdoll.js come from anthropometric tables, not from this number). Friction and restitution are E: a clothed body or a shoe on a hard floor.
MATERIALS.human = { name: "Human (clothed)", kind: "body", density: 1010, friction: 0.6, restitution: 0.1, rolling: 0, color: "#d9a58a",
  src: { density: "H: living body about 1000-1070 kg/m3 (water-displacement studies; value from memory, not re-checked)", friction: "E: clothing or a shoe sole on a hard floor, 0.4-0.8", restitution: "E: soft tissue, almost no bounce", rolling: "n/a" } };
for (const [h, v] of Object.entries(HARD)) {
  MATERIALS["urethane-" + h] = { name: "Urethane " + h.toUpperCase(), kind: "body", family: "urethane", hardness: parseInt(h), density: v.density, friction: v.friction, restitution: v.restitution, rolling: v.rolling, color: "#e9dcc2",
    src: { density: "M: cast polyurethane 1100-1250 kg/m3, a little denser when harder (trend, number E)", friction: "M: softer grips more (trend); number E, anchored to rubber on concrete 0.6-0.85 (H)", restitution: "M: rebound rises with hardness; number E", rolling: "M: harder rolls faster (trend); number E" } };
}
export const URETHANE = Object.keys(HARD).map((h) => "urethane-" + h);

// ---- PAIRS: values for combinations that matter. Key = the two ids sorted and joined with "|". Fields are optional: friction, restitution, rolling.
// A pair that is not here falls back to the combine rule below.
export const PAIRS = {};
const pair = (a, b, v, src) => { PAIRS[[a, b].sort().join("|")] = { ...v, src }; };
pair("steel", "steel", { friction: 0.42, rolling: 0.002 }, "H: steel on steel dry, kinetic 0.42; rolling 0.001-0.002 (Engineering ToolBox)");
pair("maple", "concrete", { friction: 0.62, restitution: 0.22 }, "friction H: wood on concrete 0.62 (Engineering ToolBox); restitution E: the skate game uses 0.22 (a deck on concrete barely bounces)");
pair("wood", "concrete", { friction: 0.62, restitution: 0.25 }, "friction H: wood on concrete 0.62; restitution E");
pair("maple", "wood", { friction: 0.4, restitution: 0.25 }, "friction: inside H range 0.25-0.5 (wood on wood); restitution E");
pair("maple", "asphalt", { friction: 0.6, restitution: 0.2 }, "E");
pair("aluminium", "concrete", { friction: 0.4, restitution: 0.25 }, "E: a cast truck on concrete is dead; the skate game uses 0.25");
pair("aluminium", "asphalt", { friction: 0.45, restitution: 0.22 }, "E");
pair("steel", "concrete", { friction: 0.45, restitution: 0.45 }, "E: steel on concrete rings, but a flat piece loses more than a ball");
pair("rubber", "concrete", { friction: 0.7, restitution: 0.75 }, "friction H: rubber on dry concrete 0.6-0.85; restitution E");
pair("rubber", "asphalt", { friction: 0.65, restitution: 0.7 }, "friction H: rubber on dry asphalt 0.5-0.8 kinetic; restitution E");
pair("rubber", "ice", { friction: 0.15, restitution: 0.55 }, "E: rubber on ice is very low and varies with temperature");
pair("ice", "ice", { friction: 0.02 }, "H: ice on ice 0.02 kinetic at 0 C");
pair("ice", "steel", { friction: 0.03 }, "H: ice on steel 0.03");
pair("ice", "maple", { friction: 0.05 }, "E");
pair("ice", "wood", { friction: 0.05 }, "E");
pair("abs", "ice", { friction: 0.05 }, "E");
pair("glass", "ice", { friction: 0.04 }, "E");
pair("glass", "glass", { friction: 0.4 }, "H: glass on glass 0.4 kinetic");
pair("grip", "ice", { friction: 0.3 }, "E: abrasive surface, cuts into the ice");
pair("rubber", "grass", { friction: 0.65, restitution: 0.3 }, "E");
for (const [h, v] of Object.entries(HARD)) {
  const u = "urethane-" + h;
  const eC = 0.30 + (v.restitution - 0.45) * 0.5;        // E: wheel on concrete, tuned to the skate game (wheel 0.35); harder rebounds a little more
  pair(u, "concrete", { friction: v.friction, restitution: eC, rolling: v.rolling }, "friction M/E: rubber on concrete 0.6-0.85 (H), urethane trend by hardness; restitution E (skate game: wheel 0.35); rolling E");
  pair(u, "asphalt", { friction: Math.min(1.1, v.friction + 0.05), restitution: eC - 0.02, rolling: v.rolling + 0.002 }, "E: asphalt a little grippier, rougher and deader than concrete");
  pair(u, "wood", { friction: v.friction * 0.75, rolling: v.rolling }, "E");
  pair(u, "grass", { friction: v.friction * 0.6, rolling: 0.04 + v.rolling }, "E");
  pair(u, "ice", { friction: 0.04 + 0.08 * v.friction, rolling: 0.002 + v.rolling * 0.5 }, "E: urethane on ice is slippery, a little less so for the soft one");
  pair(u, "steel", { friction: v.friction * 0.65 }, "E");
}

// ---- THE COMBINE RULE for a pair that is not in PAIRS:
//   friction    = sqrt(mu_a x mu_b)   (geometric mean: one slippery material makes the pair slippery)
//   restitution = sqrt(e_a x e_b)
//   rolling     = rolling_a + rolling_b   (the rolling thing and the thing it rolls on both lose energy)
// Why not the engine's own rule: it takes one number per collider. world.js sets each moving part's numbers to this pair value every step.
export function pairProps(a, b) {
  const A = MATERIALS[a], B = MATERIALS[b]; if (!A || !B) throw new Error("unknown material: " + (!A ? a : b));
  const t = PAIRS[[a, b].sort().join("|")] || {};
  return {
    friction: t.friction ?? Math.sqrt(A.friction * B.friction),
    restitution: t.restitution ?? Math.sqrt(A.restitution * B.restitution),
    rolling: t.rolling ?? (A.rolling + B.rolling),
    from: { friction: t.friction != null ? "table" : "combined", restitution: t.restitution != null ? "table" : "combined", rolling: t.rolling != null ? "table" : "combined" },
    note: t.src || "combine rule (geometric mean, geometric mean, sum)",
  };
}
for (const surf of ["concrete", "asphalt", "wood", "steel", "glass"]) pair("human", surf, { restitution: 0.05 }, "E: a body hitting a hard floor loses almost everything (friction from the combine rule)");
pair("human", "grass", { restitution: 0.02 }, "E");
export const materialIds = (kind) => Object.keys(MATERIALS).filter((k) => !kind || MATERIALS[k].kind === kind || MATERIALS[k].kind === "both");
export const density = (id) => MATERIALS[id].density;
