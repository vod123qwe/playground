// Skate Anatomy · the configurator of the real look.
// Click a part: a small menu opens beside it with the quick choices for that part and a way into the editor. The editor is a
// sidebar on the right with a tab per assembly (deck, grip, trucks, bushings, wheels; bearings and hardware come later), each
// option a picture, not a word. Everything is remembered in this browser; a snapshot saves the picture as a PNG.
// Deck shapes are real ones, measured from top-view photos of street decks (see tools/build_skateboard.py, PROFILES).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { MORE_GRAPHICS, CATS } from "./graphics.js?v=1";

// ---------------------------------------------------------------- the catalogue
const SHAPES = {   // width / max width against s (0 nose tip … 1 tail tip), the same measured tables the model is built from
  popsicle: { name: "Popsicle", note: "Twin tail, rounded ends. The street default.",
    body: [0, .592, .776, .875, .93, .961, .98, .991, .991, .993, .993, .993, .995, .995, .995, .998, .998, .998, .998, 1, .998, .998, .998, .998, .998, .998, .998, .998, .998, .995, .998, .998, .993, .991, .982, .959, .923, .866, .766, .583, 0] },
  full: { name: "Full", note: "Straight sides, blunter, fuller ends.",
    body: [0, .627, .808, .887, .944, .972, .994, 1, 1, 1, .997, .997, 1, 1, 1, 1, 1, .997, 1, 1, 1, 1, .997, .997, 1, 1, 1, 1, 1, .997, .997, 1, 1, .994, .983, .96, .927, .87, .785, .61, 0] },
  egg: { name: "Egg", note: "No straight sides, widest in the middle.",
    body: [0, .501, .675, .778, .845, .895, .928, .948, .961, .965, .972, .976, .985, .989, .996, .996, .998, .998, 1, 1, 1, 1, 1, .998, .993, .989, .985, .978, .974, .967, .961, .952, .946, .932, .911, .878, .834, .771, .667, .516, 0] },
  shaped: { name: "Shaped", note: "Round nose, the body narrows to a squarer tail.",
    body: [0, .494, .66, .76, .832, .889, .926, .949, .971, .984, .988, .996, .998, .998, .998, .998, .998, .996, .994, .992, .992, .992, .988, .984, .98, .975, .969, .961, .953, .941, .93, .92, .91, .896, .883, .863, .834, .789, .721, .586, 0] },
};
const WIDTHS = [[7.75, "7.75″"], [8.0, "8.0″"], [8.25, "8.25″"], [8.5, "8.5″"]];
const truckFor = (w) => (w <= 8.0 ? { size: 129, axle: 7.6 } : w <= 8.38 ? { size: 139, axle: 8.0 } : { size: 144, axle: 8.25 });
const PLIES = {
  classic: { name: "Classic", c: ["#ead3ae", "#c9452c", "#e7cda4", "#2b2a28", "#e3c89c", "#d9583a", "#efd9b6"] },
  natural: { name: "Natural", c: ["#ecd6b1", "#e2c79c", "#ead2aa", "#ddc093", "#e8cfa5", "#e0c498", "#efd9b6"] },
  blackcore: { name: "Black core", c: ["#ead3ae", "#e3c89c", "#2b2a28", "#2b2a28", "#2b2a28", "#e3c89c", "#efd9b6"] },
  redline: { name: "Red line", c: ["#ead3ae", "#e3c89c", "#e7cda4", "#c9452c", "#e3c89c", "#e0c498", "#efd9b6"] },
  rainbow: { name: "Rainbow", c: ["#d9412b", "#f29b30", "#f2c230", "#6dbb6a", "#3f8fd6", "#5b54c6", "#efd9b6"] },
  midnight: { name: "Midnight", c: ["#2b2a28", "#3d4c7a", "#2b2a28", "#3d4c7a", "#2b2a28", "#3d4c7a", "#2b2a28"] },
};
const WOODS = { maple: { name: "Maple", tint: "#ffffff" }, birch: { name: "Birch", tint: "#f6efe4" }, bamboo: { name: "Bamboo", tint: "#f0d690" }, walnut: { name: "Walnut stain", tint: "#8d6a4c" } };
const GRIPS = { black: ["Black", "#141415"], charcoal: ["Charcoal", "#36373b"], white: ["White", "#e6e6e3"], red: ["Red", "#b3322a"], blue: ["Blue", "#2d4c99"], green: ["Green", "#3f7a4f"] };
const FINISHES = {   // cast aluminium: raw, polished; powder coats; anodised colours
  raw: { name: "Raw", color: "#c9ccd1", metal: 1, rough: 0.3 }, polished: { name: "Polished", color: "#eceef1", metal: 1, rough: 0.1 },
  black: { name: "Black", color: "#2a2b2e", metal: 0.6, rough: 0.38 }, white: { name: "White", color: "#ededeb", metal: 0, rough: 0.45 },
  gold: { name: "Gold", color: "#d6b36a", metal: 1, rough: 0.26 }, red: { name: "Red", color: "#b23a2e", metal: 0.35, rough: 0.4 }, blue: { name: "Blue", color: "#3a5bb0", metal: 0.35, rough: 0.4 },
};
const BUSHINGS = {   // colours follow hardness, the way many brands code them (it varies by brand)
  "81A": { name: "Soft", color: "#7fd3b0" }, "87A": { name: "Medium soft", color: "#f2c230" }, "90A": { name: "Medium", color: "#e9a93a" },
  "94A": { name: "Hard", color: "#d8582f" }, "97A": { name: "Hardest", color: "#2b2b2b" },
};
const WHEEL_COLORS = [["#f3efe4", "Natural"], ["#ffffff", "White"], ["#1f1f1f", "Black"], ["#d9412b", "Red"], ["#f2c230", "Yellow"], ["#7fd3b0", "Mint"], ["#f39ab8", "Pink"], ["#3f63d6", "Blue"]];

// deck graphics: drawn here, so nothing branded and nothing downloaded
const GW = 2048, GH = 526;
const GRAPHICS = {
  fig004: { name: "Fig 004", draw(g) {
    g.fillStyle = "#efe9dc"; g.fillRect(0, 0, GW, GH);
    g.fillStyle = "#d9412b"; g.beginPath(); g.moveTo(0, GH); g.lineTo(900, 0); g.lineTo(1300, 0); g.lineTo(400, GH); g.fill();
    g.fillStyle = "#1d1d1b"; g.beginPath(); g.moveTo(1180, GH); g.lineTo(GW, 60); g.lineTo(GW, 330); g.lineTo(1600, GH); g.fill();
    g.fillStyle = "#f2c230"; g.beginPath(); g.arc(1560, 210, 120, 0, 7); g.fill();
    g.fillStyle = "#1d1d1b"; g.font = "600 150px 'JetBrains Mono', monospace"; g.textBaseline = "middle"; g.fillText("FIG 004", 230, 263);
  } },
  stripes: { name: "Stripes", draw(g) {
    g.fillStyle = "#f2efe7"; g.fillRect(0, 0, GW, GH);
    const cs = ["#1d1d1b", "#d9412b", "#f2c230", "#3f63d6"];
    for (let k = -8; k < 30; k++) { g.fillStyle = cs[(k + 80) % 4]; g.beginPath(); const x = k * 110; g.moveTo(x, GH); g.lineTo(x + 300, 0); g.lineTo(x + 345, 0); g.lineTo(x + 45, GH); g.fill(); }
  } },
  grid: { name: "Dot grid", draw(g) {
    g.fillStyle = "#1d1d1b"; g.fillRect(0, 0, GW, GH); g.fillStyle = "#f2efe7";
    for (let y = 22; y < GH; y += 44) for (let x = 22; x < GW; x += 44) { const r = 3 + 9 * (0.5 + 0.5 * Math.sin(x / 210 + y / 90)); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  } },
  sunset: { name: "Sunset", draw(g) {
    const gr = g.createLinearGradient(0, 0, GW, 0); gr.addColorStop(0, "#2d2a6e"); gr.addColorStop(0.45, "#d9412b"); gr.addColorStop(0.75, "#f29b30"); gr.addColorStop(1, "#f6e0a8");
    g.fillStyle = gr; g.fillRect(0, 0, GW, GH);
    g.fillStyle = "rgba(255,240,210,.9)"; g.beginPath(); g.arc(1500, GH / 2, 150, 0, 7); g.fill();
    g.fillStyle = "rgba(29,29,27,.85)"; for (let k = 0; k < 9; k++) g.fillRect(1260, GH / 2 + 20 + k * 22, 480, 6 + k);
  } },
  type: { name: "Type", draw(g) {
    g.fillStyle = "#f2c230"; g.fillRect(0, 0, GW, GH); g.fillStyle = "#1d1d1b"; g.textBaseline = "middle"; g.textAlign = "center";
    g.font = "700 380px 'JetBrains Mono', monospace"; g.fillText("SKATE", GW / 2, GH / 2 + 10);
  } },
  checker: { name: "Checker", draw(g) {
    const s = 66; for (let y = 0; y < GH; y += s) for (let x = 0; x < GW; x += s) { g.fillStyle = ((x + y) / s) % 2 ? "#1d1d1b" : "#f2efe7"; g.fillRect(x, y, s, s); }
  } },
  bare: { name: "Bare wood", draw(g) { g.clearRect(0, 0, GW, GH); } },
};
// the gallery: a category each, and the drawn ones from graphics.js
Object.assign(GRAPHICS.fig004, { cat: "Retro" }); Object.assign(GRAPHICS.stripes, { cat: "Lines" }); Object.assign(GRAPHICS.grid, { cat: "Dots" });
Object.assign(GRAPHICS.sunset, { cat: "Gradients" }); Object.assign(GRAPHICS.type, { cat: "Type" }); Object.assign(GRAPHICS.checker, { cat: "Blocks" }); Object.assign(GRAPHICS.bare, { cat: "Wood" });
Object.assign(GRAPHICS, MORE_GRAPHICS);

// grip patterns, bearing shields and precision, hardware colours, the nose bolt
const GRIP_PATTERNS = { plain: ["Plain", "All one tone"], speckle: ["Speckle", "Fine flecks"], stripes: ["Stripes", "Diagonal cuts"], checker: ["Checker", "Quiet blocks"], rails: ["Rail lines", "Two cuts by the rails"] };
const BEAR_RATING = [["abec5", "ABEC 5"], ["abec7", "ABEC 7"], ["swiss", "Swiss"], ["ceramic", "Ceramic"]];
const BEAR_NOTE = { abec5: "Street, durable", abec7: "All-round", swiss: "Fast, lasts long", ceramic: "Fastest, lightest" };
const BEAR_SHIELDS = { black: ["Black", "#1d1d1f", 0.4, 0.45], steel: ["Steel", "#a9adb2", 1, 0.25], red: ["Red", "#c9452c", 0.3, 0.42], blue: ["Blue", "#3a5bb0", 0.3, 0.42], yellow: ["Yellow", "#f2c230", 0.2, 0.45] };
const HW_COLORS = { black: ["Black", "#232326", 0.8, 0.38], silver: ["Silver", "#c9ccd1", 1, 0.3], gold: ["Gold", "#d6b36a", 1, 0.26], blue: ["Blue", "#3a5bb0", 0.5, 0.35] };
const NOSE = { none: ["None", null], red: ["Red", "#c9452c"], yellow: ["Yellow", "#f2c230"], mint: ["Mint", "#7fd3b0"] };
function drawGripPattern(base, pat, k = 4) {
  // drawn at 4× (4096 × 1024 over the 82 cm deck, ~50 px per cm): a close look at the grip stays sharp
  const cv = document.createElement("canvas"); cv.width = 1024 * k; cv.height = 256 * k; const g = cv.getContext("2d"); g.scale(k, k);
  g.fillStyle = base; g.fillRect(0, 0, 1024, 256);
  const col = new THREE.Color(base), lum = col.r * 0.3 + col.g * 0.59 + col.b * 0.11, acc = lum < 0.5 ? "rgba(255,255,255," : "rgba(0,0,0,";
  let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (pat === "speckle") for (let i = 0; i < 2600; i++) { g.fillStyle = acc + (0.18 + rnd() * 0.35) + ")"; g.beginPath(); g.arc(rnd() * 1024, rnd() * 256, 0.6 + rnd() * 1.6, 0, 7); g.fill(); }
  if (pat === "stripes") { g.strokeStyle = acc + "0.22)"; g.lineWidth = 3; for (let x = -256; x < 1280; x += 36) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 154, 256); g.stroke(); } }
  if (pat === "checker") { g.fillStyle = acc + "0.1)"; for (let y = 0; y < 256; y += 32) for (let x = 0; x < 1024; x += 32) if (((x / 32) + (y / 32)) % 2 === 0) g.fillRect(x, y, 32, 32); }
  if (pat === "rails") { g.fillStyle = acc + "0.45)"; g.fillRect(0, 22, 1024, 3); g.fillRect(0, 231, 1024, 3); }
  return cv;
}
const DEFAULTS = {
  deck: { shape: "popsicle", width: 8.25, wells: false, plies: "classic", wood: "maple", graphic: "fig004" },
  grip: { color: "black", pattern: "plain" }, trucks: { hanger: "raw", baseplate: "raw" }, bushings: { hard: "90A" },
  bearings: { shield: "black", rating: "abec7" }, hardware: { color: "black", nose: "none" },
  wheels: { color: "#f3efe4", size: 54, shape: "classic", hard: "99A" },
};
const KEY = "skate.config.v1", GKEY = "skate.graphic.v1";
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- shapes as pictures
function widthAt(shape, s) { const b = SHAPES[shape].body, k = Math.min(39.999, Math.max(0, s / 0.025)), i = Math.floor(k), f = k - i; const a = b[i], c = b[i + 1];
  return (i === 0 || i === 39) ? Math.sqrt(Math.max(0, a * a + (c * c - a * a) * f)) : a + (c - a) * f; }
function outlinePath(shape, x0, y0, len, wid, horizontal = true) {   // nose to the right when horizontal
  const N = 120, top = [], bot = [];
  for (let i = 0; i <= N; i++) { const s = i / N, w = widthAt(shape, s) * wid / 2, t = len * (1 - s);
    if (horizontal) { top.push([x0 + t, y0 - w]); bot.push([x0 + t, y0 + w]); } else { top.push([x0 - w, y0 + len * s]); bot.push([x0 + w, y0 + len * s]); } }
  const pts = top.concat(bot.reverse());
  return "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L") + "Z";
}

const SHAPE_NOTE = { popsicle: "Rounded ends", full: "Blunt ends", egg: "Curved sides", shaped: "Tapered tail" };
function shapeCardH(shape) {        // lying down, nose to the right, in its measured proportions; the eight truck holes
  const W = 150, H = 46, len = 138, wid = len * (8.25 / 32.1), cy = H / 2, x0 = 6;
  const holes = [[0.287, -1], [0.287, 1], [0.353, -1], [0.353, 1], [0.647, -1], [0.647, 1], [0.713, -1], [0.713, 1]]
    .map(([s, side]) => `<circle cx="${(x0 + len * (1 - s)).toFixed(1)}" cy="${(cy + side * wid * 0.098).toFixed(1)}" r="1.1"/>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="o" d="${outlinePath(shape, x0, cy, len, wid, true)}"/><g class="h">${holes}</g></svg>`;
}
function shapeCard(shape) {         // the deck standing up, nose on top, in its measured proportions; the eight truck holes
  const W = 56, H = 150, len = 138, wid = len * (8.25 / 32.1), cx = W / 2, top = 6;
  const holes = [[0.287, -1], [0.287, 1], [0.353, -1], [0.353, 1], [0.647, -1], [0.647, 1], [0.713, -1], [0.713, 1]]
    .map(([s, side]) => `<circle cx="${(cx + side * wid * 0.098).toFixed(1)}" cy="${(top + len * s).toFixed(1)}" r="1.1"/>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="o" d="${outlinePath(shape, cx, top, len, wid, false)}"/><g class="h">${holes}</g></svg>`;
}

// ---------------------------------------------------------------- the configurator
export function createConfigurator({ REAL, LIST, sheet, app }) {
  const C = {};
  let cfg = clone(DEFAULTS), upload = null;
  try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); if (v) { cfg = clone(DEFAULTS); for (const k in DEFAULTS) cfg[k] = { ...DEFAULTS[k], ...(v[k] || {}) }; } } catch (_) {}
  cfg.deck.wells = false;
  try { upload = localStorage.getItem(GKEY); } catch (_) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (_) {} };

  // graphics: a texture per choice, drawn once
  const gcache = {};
  function graphicCanvas(id) { const c = document.createElement("canvas"); c.width = GW; c.height = GH; GRAPHICS[id].draw(c.getContext("2d")); return c; }
  let grainTex = null;
  function woodGrain() {
    // pale maple: long fine streaks, a little warmth (shared by the shape pictures and the bare deck in the graphics row)
    if (grainTex) return grainTex;
    const c = document.createElement("canvas"); c.width = 1024; c.height = 256; const g = c.getContext("2d");
    g.fillStyle = "#d9b886"; g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 170; i++) { const y = Math.random() * 256, a = 0.08 + Math.random() * 0.3, wob = Math.random() * 3; g.strokeStyle = Math.random() < 0.7 ? `rgba(150,105,55,${a})` : `rgba(255,240,215,${a})`;
      g.lineWidth = 0.6 + Math.random() * 1.6; g.beginPath(); for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + Math.sin(x / 140 + i) * wob); g.stroke(); }
    grainTex = textureOf(c); return grainTex;
  }
  function textureOf(canvas) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }
  // the small pictures of each graphic, made the first time they are asked for (there are thirty-odd, drawn at full size)
  const thumbsS = {}, thumbsVS = {};
  const mkThumb = (id) => { const c = graphicCanvas(id), t = document.createElement("canvas"); t.width = 256; t.height = 66; t.getContext("2d").drawImage(c, 0, 0, 256, 66); thumbsS[id] = t.toDataURL(); thumbsVS[id] = standUp(c); };
  const lazy = (store) => new Proxy(store, { get: (t, id) => { if (typeof id === "string" && !(id in t) && GRAPHICS[id]) mkThumb(id); return t[id]; } });
  const thumbs = lazy(thumbsS), thumbsV = lazy(thumbsVS);
  const standUp = (src) => { const t = document.createElement("canvas"); t.width = 132; t.height = 512; const g = t.getContext("2d");
    g.translate(132, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0, 512, 132); return t.toDataURL("image/jpeg", 0.88); };   // nose (the right of the print) up
  let uploadV = null; const makeUploadV = () => { if (!upload) return; const im = new Image(); im.onload = () => { uploadV = standUp(im); if (sideOpen && tab === "deck") renderSide(); }; im.src = upload; };
  makeUploadV();
  // the deck's own outline, standing, as a mask for those thumbnails
  const deckMask = (shape) => `url('data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 52 200' preserveAspectRatio='none'><path d='${outlinePath(shape, 26, 2, 196, 50, false)}'/></svg>`).replace(/'/g, "%27")}')`;   // no raw quotes: it sits in a style attribute
  function applyGraphic() {
    if (cfg.deck.graphic === "upload" && upload) {
      const im = new Image(); im.onload = () => { const c = document.createElement("canvas"); c.width = GW; c.height = GH; c.getContext("2d").drawImage(im, 0, 0, GW, GH); REAL.setGraphic(textureOf(c)); }; im.src = upload; return;
    }
    const id = GRAPHICS[cfg.deck.graphic] ? cfg.deck.graphic : "fig004";
    REAL.setGraphic(gcache[id] ||= textureOf(graphicCanvas(id)));
  }

  // everything onto the model
  function applyAll(what = "all") {
    const d = cfg.deck;
    if (what === "all" || what === "shape") app.setDeckShape(d.shape, d.wells);
    if (what === "all" || what === "width") app.setDeckWidth(d.width, truckFor(d.width).axle / 8.0);
    if (what === "all" || what === "deck") { REAL.setPlies(PLIES[d.plies].c); REAL.setWood(WOODS[d.wood].tint); applyGraphic(); }
    if (what === "all" || what === "grip") {
      const gc = GRIPS[cfg.grip.color][1], pat = cfg.grip.pattern || "plain";
      if (pat === "plain" || !REAL.setGripTex) { REAL.setGripTex && REAL.setGripTex(null); REAL.setGrip(gc); }
      else { REAL.setGrip("#ffffff"); REAL.setGripTex(textureOf(drawGripPattern(gc, pat))); }
    }
    if ((what === "all" || what === "bearings") && REAL.setBearing) { const b = BEAR_SHIELDS[cfg.bearings.shield] || BEAR_SHIELDS.black; REAL.setBearing(b[1], b[2], b[3]); }
    if ((what === "all" || what === "hardware") && REAL.setHardware) { const h = HW_COLORS[cfg.hardware.color] || HW_COLORS.black; REAL.setHardware(h[1], h[2], h[3]); REAL.setNoseBolt((NOSE[cfg.hardware.nose] || NOSE.none)[1]); }
    if (what === "all" || what === "trucks") { REAL.setFinish("hanger", FINISHES[cfg.trucks.hanger]); REAL.setFinish("baseplate", FINISHES[cfg.trucks.baseplate]); }
    if (what === "all" || what === "bushings") REAL.setBushing(BUSHINGS[cfg.bushings.hard].color);
    if (what === "all" || what === "wheels") app.setWheels(cfg.wheels);
    save();
  }

  // ---- DOM: the menu beside a part, the sidebar, the crop dialog
  const pop = document.createElement("div"); pop.className = "pop"; pop.setAttribute("role", "dialog"); sheet.appendChild(pop);
  const side = document.createElement("aside"); side.className = "side"; side.setAttribute("aria-label", "Customize"); sheet.appendChild(side);
  const crop = document.createElement("div"); crop.className = "crop"; crop.setAttribute("role", "dialog"); crop.setAttribute("aria-label", "Place your graphic"); sheet.appendChild(crop);

  const GROUP = (key) => key === "deck" ? "deck" : key === "grip" ? "grip" : /bushing/.test(key) ? "bushings"
    : ["wheel", "wheel_conical"].includes(key) ? "wheels" : /bearing|spacer/.test(key) ? "bearings"
    : ["bolt", "nut"].includes(key) ? "hardware" : ["axle_nut", "washer_in", "washer_out"].includes(key) ? "wheels" : "trucks";
  const TABS = [["deck", "Deck"], ["grip", "Grip"], ["trucks", "Trucks"], ["bushings", "Bushings"], ["wheels", "Wheels"], ["bearings", "Bearings"], ["hardware", "Hardware"]];
  const APART = { deck: "Take the deck apart", grip: "Take the deck apart", trucks: "Take the truck apart", bushings: "Take the truck apart", wheels: "Take the wheel off", bearings: "Take the wheel off", hardware: "See the hardware" };
  // simple line icons for the groups: what each part looks like, drawn in two or three strokes
  const GICON = {
    deck: `<svg viewBox="0 0 24 24"><path d="M3.5 12c0-1.9 1.2-3 3-3h11c1.8 0 3 1.1 3 3s-1.2 3-3 3h-11c-1.8 0-3-1.1-3-3z"/><path d="M7.5 11.2v1.6M16.5 11.2v1.6"/></svg>`,
    grip: `<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M8 9h.01M12 9h.01M16 9h.01M10 12h.01M14 12h.01M8 15h.01M12 15h.01M16 15h.01"/></svg>`,
    trucks: `<svg viewBox="0 0 24 24"><path d="M8 6h8M12 6v5M4 14h16"/><path d="M9 11h6l2 3H7z"/><circle cx="4.5" cy="17" r="2"/><circle cx="19.5" cy="17" r="2"/></svg>`,
    bushings: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="7" rx="5" ry="2"/><path d="M7 7v8c0 1.1 2.2 2 5 2s5-.9 5-2V7"/><path d="M12 4v16"/></svg>`,
    wheels: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>`,
    bearings: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="6.4" r="1.1"/><circle cx="12" cy="17.6" r="1.1"/><circle cx="6.4" cy="12" r="1.1"/><circle cx="17.6" cy="12" r="1.1"/></svg>`,
    hardware: `<svg viewBox="0 0 24 24"><path d="M8 4h8l2 3H6z"/><path d="M10 7v12M14 7v12M10 10l4 1.5M10 13l4 1.5M10 16l4 1.5"/></svg>`,
  };
  const NAMES = { deck: "Deck", grip: "Grip tape", trucks: "Trucks", bushings: "Bushings", wheels: "Wheels", bearings: "Bearings", hardware: "Hardware" };
  let tab = "deck", sideOpen = false, popInfo = null;

  // ---- what each choice looks like: a small round swatch showing what actually changes
  const metal = (f) => `linear-gradient(135deg, rgba(255,255,255,${0.15 + f.metal * 0.55}) 0%, rgba(255,255,255,0) 48%, rgba(0,0,0,${0.06 + f.metal * 0.18}) 100%), ${f.color}`;
  const plyStripes = (cs) => `linear-gradient(180deg, ${cs.map((c, i) => `${c} ${(i / cs.length * 100).toFixed(1)}% ${((i + 1) / cs.length * 100).toFixed(1)}%`).join(", ")})`;
  const SW = {
    "deck.plies": () => Object.entries(PLIES).map(([k, p]) => [k, p.name, plyStripes(p.c)]),
    "deck.wood": () => Object.entries(WOODS).map(([k, w]) => [k, w.name, `repeating-linear-gradient(100deg, rgba(0,0,0,.07) 0 1px, transparent 1px 5px), ${w.tint === "#ffffff" ? "#ecd6b1" : w.tint}`]),
    "grip.color": () => Object.entries(GRIPS).map(([k, [n, c]]) => [k, n, c]),
    "trucks.hanger": () => Object.entries(FINISHES).map(([k, f]) => [k, f.name, metal(f)]),
    "trucks.baseplate": () => Object.entries(FINISHES).map(([k, f]) => [k, f.name, metal(f)]),
    "bushings.hard": () => Object.entries(BUSHINGS).map(([k, b]) => [k, `${k} ${b.name}`, b.color]),
    "wheels.color": () => WHEEL_COLORS.map(([c, n]) => [c, n, c]),
    "grip.pattern": () => Object.entries(GRIP_PATTERNS).map(([k, [n]]) => [k, n, "#888"]),
    "bearings.shield": () => Object.entries(BEAR_SHIELDS).map(([k, b]) => [k, b[0], b[1]]),
    "hardware.color": () => Object.entries(HW_COLORS).map(([k, h]) => [k, h[0], h[1]]),
    "hardware.nose": () => Object.entries(NOSE).map(([k, n]) => [k, n[0], n[1] || "#ddd"]),
  };
  const STEP = {   // stepped values on a ruler
    "deck.width": WIDTHS.map(([v]) => [v, String(v % 1 ? v : v.toFixed(1))]),
    "wheels.size": [[52, "52"], [54, "54"], [56, "56"], [58, "58"]],
    "wheels.hard": [["83B", "83B"], ["99A", "99A"], ["101A", "101A"]],
    "bearings.rating": BEAR_RATING,
  };
  const valueText = (g, k) => {
    const v = cfg[g][k];
    if (g === "deck" && k === "shape") return SHAPES[v].name;
    if (g === "deck" && k === "graphic") return v === "upload" ? "Your image" : GRAPHICS[v] ? GRAPHICS[v].name : "";
    if (g === "deck" && k === "width") return `${v % 1 ? v : v.toFixed(1)}″`;
    if (g === "deck" && k === "wells") return v ? "On" : "Off";
    if (g === "wheels" && k === "size") return `${v} mm`;
    if (g === "wheels" && k === "hard") return v;
    if (g === "wheels" && k === "shape") return v === "conical" ? "Conical" : "Classic";
    if (g === "bearings" && k === "rating") return (BEAR_RATING.find(([x]) => x === v) || [0, ""])[1];
    const list = SW[`${g}.${k}`]; if (list) { const o = list().find(([x]) => String(x) === String(v)); return o ? o[1] : v; }
    return String(v);
  };
  const swatches = (g, k) => `<div class="sws">${SW[`${g}.${k}`]().map(([v, n, bg]) => `<button type="button" class="sw2" data-g="${g}" data-k="${k}" data-v="${v}" aria-label="${n}" title="${n}" style="--bg:${bg}"></button>`).join("")}</div>`;
  // the stepper: the value large in the middle, − and + either side, a dot for each step underneath
  const AUX = { "bearings.rating": () => BEAR_NOTE[cfg.bearings.rating] || "", "deck.width": () => `${truckFor(cfg.deck.width).size} trucks`, "wheels.size": () => (cfg.wheels.size <= 53 ? "Street, light" : cfg.wheels.size <= 55 ? "Street, all-round" : "Park, faster"), "wheels.hard": () => ({ "83B": "Hard, fast", "99A": "Medium hard", "101A": "Hardest" }[cfg.wheels.hard] || "") };
  const stepper = (g, k) => { const s = STEP[`${g}.${k}`];
    return `<div class="stp" data-s="${g}.${k}">
      <button type="button" class="stp-b" data-step="-1" aria-label="Less"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>
      <div class="stp-v"><b data-val="${g}.${k}">${valueText(g, k)}</b><span data-aux2="${g}.${k}">${AUX[`${g}.${k}`] ? AUX[`${g}.${k}`]() : ""}</span>
        <i class="stp-d">${s.map(([v]) => `<em data-g="${g}" data-k="${k}" data-v="${v}"></em>`).join("")}</i></div>
      <button type="button" class="stp-b" data-step="1" aria-label="More"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg></button></div>`; };
  const toggle = (g, k, opts) => `<div class="tog" data-t="${g}.${k}" style="--n:${opts.length}"><i class="tog-m"></i>${opts.map(([v, t]) => `<button type="button" data-g="${g}" data-k="${k}" data-v="${v}">${t}</button>`).join("")}</div>`;
  const cyc = (g, k) => `<span class="cyc"><button type="button" data-cyc="${g}.${k}" data-d="-1" aria-label="Previous"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button><button type="button" data-cyc="${g}.${k}" data-d="1" aria-label="Next"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6l6 6-6 6"/></svg></button></span>`;
  const graphicOrder = () => { const k = Object.keys(GRAPHICS).filter((x) => x !== "bare"); k.splice(1, 0, "bare"); return k; };     /* bare wood comes second */
  const optionsOf = (g, k) => (g === "deck" && k === "graphic") ? graphicOrder().concat(upload ? ["upload"] : []) : SW[`${g}.${k}`] ? SW[`${g}.${k}`]().map(([v]) => String(v)) : [];
  const section = (label, g, k, body, extra = "") => `<section class="csec"><h3><span class="lbl">${label}</span><span class="val" data-val="${g}.${k}">${g ? valueText(g, k) : ""}</span>${extra}${g && k !== "graphic" && optionsOf(g, k).length > 1 ? cyc(g, k) : ""}</h3>${body}</section>`;

  const wheelRow = () => `<div class="wrow" data-wrow>${WHEEL_COLORS.map(([c, n]) => `<button type="button" class="wcol" data-g="wheels" data-k="color" data-v="${c}" title="${n}"><img class="thumb" data-thumb="wheel:{shape}:${c}:row" alt=""><span>${n}</span></button>`).join("")}</div>`;
  const truckRow = (part) => `<div class="wrow" data-wrow>${Object.entries(FINISHES).map(([k, f]) => `<button type="button" class="wcol tcol" data-g="trucks" data-k="${part}" data-v="${k}" title="${f.name}"><img class="thumb" data-thumb="truck:${part === "hanger" ? k : "{hanger}"}:${part === "baseplate" ? k : "{baseplate}"}:{hard}" alt=""><span>${f.name}</span></button>`).join("")}</div>`;
  // how easily each hardness turns (5 = easiest) and how far the board leans on it, for the drawing below the row (an illustration, not a measurement)
  const EASE = { "81A": 5, "87A": 4, "90A": 3, "94A": 2, "97A": 1 };
  const LEAN = { "81A": [16, "Leans deep, turns easy"], "87A": [13, "Leans easily"], "90A": [10.5, "Balanced"], "94A": [8, "Holds steady"], "97A": [5.5, "Stiff, very steady"] };
  const bushRow = () => `<div class="wrow" data-wrow>${Object.entries(BUSHINGS).map(([k, b]) => `<button type="button" class="wcol bcol" data-g="bushings" data-k="hard" data-v="${k}" title="${k} ${b.name}"><i class="ease" aria-label="Turns ${EASE[k]} of 5">${[1, 2, 3, 4, 5].map((n) => `<em class="${n <= EASE[k] ? "f" : ""}"></em>`).join("")}</i><img class="thumb" data-thumb="bush:${k}" alt=""><span><b>${k}</b> ${b.name}</span></button>`).join("")}</div>`;
  // the board from behind, standing on its front truck, in 3D from the board's own model: it leans on the bushings as far as their hardness
  // lets them (an illustration, not a measurement). The deck rolls, the bushings squeeze, the hanger steers a little; an arc shows the reach.
  const leanWidget = () => `<div class="lean" data-lean><div class="lean-3d" data-lean3d></div>
      <p class="lean-t"><span data-lean-t></span><button type="button" class="lean-play" aria-label="Lean again"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/></svg></button></p>
    </div>`;
  let boardAllP = null;
  const boardAll = () => boardAllP || (boardAllP = new Promise((ok, no) => new GLTFLoader().load("../../shared/skate-assets/skateboard.glb?v=10", (gl) => {
    gl.scene.updateMatrixWorld(true); const out = []; gl.scene.traverse((o) => { if (o.isMesh) out.push({ name: o.name, geo: o.geometry, mat: o.matrixWorld.clone() }); }); ok(out);
  }, undefined, no)));
  function setupLean(root) {
    const el = root.querySelector("[data-lean]"); if (!el) return null;
    const host = el.querySelector("[data-lean3d]"), txt = el.querySelector("[data-lean-t]"), cv = document.createElement("canvas"); host.appendChild(cv);
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    const sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.5;
    sc.add(new THREE.HemisphereLight("#ffffff", "#9d9486", 0.8)); const kl = new THREE.DirectionalLight("#ffffff", 2.2); kl.position.set(1.2, 2.2, 1.4); sc.add(kl);
    const cam = new THREE.PerspectiveCamera(26, 2, 0.01, 10);
    const M = { steel: new THREE.MeshPhysicalMaterial({ color: "#b9bcc1", metalness: 1, roughness: 0.25 }), pivot: new THREE.MeshPhysicalMaterial({ color: "#d8582f", roughness: 0.5 }),
      dark: new THREE.MeshPhysicalMaterial({ color: "#232326", metalness: 0.8, roughness: 0.38 }), riser: new THREE.MeshStandardMaterial({ color: "#151516", roughness: 0.7 }),
      grip: new THREE.MeshStandardMaterial({ color: "#1b1b1c", roughness: 0.95 }), wood: new THREE.MeshStandardMaterial({ color: "#d9b886", roughness: 0.6 }),
      hanger: new THREE.MeshPhysicalMaterial({ clearcoat: 0.2 }), baseplate: new THREE.MeshPhysicalMaterial({ clearcoat: 0.2 }),
      bush: new THREE.MeshPhysicalMaterial({ roughness: 0.55, sheen: 0.3 }), wheel: new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
      bearing: new THREE.MeshPhysicalMaterial({ color: "#9fa3a8", metalness: 1, roughness: 0.22 }) };
    const roll = new THREE.Group(), squash = new THREE.Group(), steer = new THREE.Group(), C = new THREE.Vector3(); sc.add(roll, squash, steer);
    const hold = { roll: new THREE.Group(), squash: new THREE.Group(), steer: new THREE.Group() }; roll.add(hold.roll); squash.add(hold.squash); steer.add(hold.steer);
    const wheels = { classic: [], conical: [] }; let ready = false, raf = 0, alive = true, angle = 0, s = 1, fill = null, fillN = 0, marks = [], L = "x", rs = 1;
    const LOWER = ["hanger", "axle", "wheel", "wheel_conical", "bearing_in", "bearing_out", "spacer", "washer_in", "washer_out", "axle_nut"];
    const keyOf = (n) => n.replace(/^F_/, "").replace(/^[LR]_/, "").replace(/_\d$/, "");
    const matOf = (k) => k === "deck" ? M.wood : k === "grip" ? M.grip : k === "hanger" ? M.hanger : k === "baseplate" ? M.baseplate : k.startsWith("bushing") ? M.bush
      : k.startsWith("wheel") ? M.wheel : k.startsWith("bearing") ? M.bearing : k === "pivot_cup" ? M.pivot : k === "riser" ? M.riser : k === "bolt" ? M.dark : M.steel;
    const MAXA = 18;
    function sync() {
      const fh = FINISHES[cfg.trucks.hanger] || FINISHES.raw, fb = FINISHES[cfg.trucks.baseplate] || FINISHES.raw, bc = (BUSHINGS[cfg.bushings.hard] || BUSHINGS["90A"]).color;
      M.hanger.color.set(fh.color); M.hanger.metalness = fh.metal; M.hanger.roughness = fh.rough; M.baseplate.color.set(fb.color); M.baseplate.metalness = fb.metal; M.baseplate.roughness = fb.rough;
      M.bush.color.set(bc); M.wheel.color.set(cfg.wheels.color);
      wheels.classic.forEach((m) => { m.visible = cfg.wheels.shape !== "conical"; }); wheels.conical.forEach((m) => { m.visible = cfg.wheels.shape === "conical"; });
      if (fill) fill.material.color.set(bc);
      marks.forEach((m) => { const on = m.userData.k === cfg.bushings.hard; m.scale.setScalar(on ? 1.6 : 1); m.material.opacity = on ? 1 : 0.5; });
      const [, t] = LEAN[cfg.bushings.hard] || LEAN["90A"]; txt.textContent = t; render();
    }
    function pose(a) {
      angle = a; const rad = (a * Math.PI) / 180;
      roll.rotation.set(0, 0, 0); squash.rotation.set(0, 0, 0); roll.rotation[L] = rs * rad; squash.rotation[L] = rs * rad * 0.5; squash.scale.set(1, 1 - 0.1 * (a / 16), 1); steer.rotation.y = -s * rad * 0.3;
      if (fill) fill.geometry.setDrawRange(0, Math.round((Math.min(a, MAXA) / MAXA) * fillN) * 36);
    }
    function render() {
      if (!ready || !alive) return; const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      if (cv.width !== Math.round(w * r.getPixelRatio()) || cv.height !== Math.round(h * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      r.render(sc, cam);
    }
    boardAll().then((parts) => {
      if (!alive) return;
      const box = new THREE.Box3(), bush = new THREE.Box3(), deckBox = new THREE.Box3();
      for (const pt of parts) {
        const n = pt.name; if (!(n === "deck" || n === "grip" || n.startsWith("F_"))) continue;
        const k = keyOf(n), mesh = new THREE.Mesh(pt.geo, matOf(k)); mesh.applyMatrix4(pt.mat);
        if (k === "wheel") wheels.classic.push(mesh); if (k === "wheel_conical") wheels.conical.push(mesh);
        (LOWER.includes(k) ? hold.steer : k.startsWith("bushing") ? hold.squash : hold.roll).add(mesh);
        if (k.startsWith("bushing")) bush.expandByObject(mesh); if (n.startsWith("F_")) box.expandByObject(mesh); if (n === "grip") deckBox.expandByObject(mesh);
      }
      bush.getCenter(C); const ds = deckBox.getSize(new THREE.Vector3()); L = ds.x >= ds.z ? "x" : "z"; const W = L === "x" ? "z" : "x"; rs = L === "x" ? 1 : -1; s = Math.sign(C[L]) || 1;
      const axis = new THREE.Vector3(); axis[L] = 1;
      for (const g of [roll, squash, steer]) g.position.copy(C); for (const k in hold) hold[k].position.copy(C).multiplyScalar(-1);
      // the reach: the deck's edge above the wheel sweeps an arc as it leans; dots along it, one marker per hardness, a fill in the chosen colour
      const tip0 = new THREE.Vector3(); tip0[L] = C[L]; tip0.y = deckBox.max.y; tip0[W] = deckBox.max[W] * 0.97; tip0.sub(C);
      const at = (deg) => { const v = tip0.clone().applyAxisAngle(axis, (rs * deg * Math.PI) / 180); return v.multiplyScalar(1.07).add(C); };
      const dotG = new THREE.SphereGeometry(0.0016, 8, 6), dotM = new THREE.MeshBasicMaterial({ color: "#c9c8c2" });
      for (let d = 0; d <= MAXA; d += 1.5) { const m = new THREE.Mesh(dotG, dotM); m.position.copy(at(d)); sc.add(m); }
      const pts = []; for (let d = 0; d <= MAXA; d += 0.25) pts.push(at(d));
      fillN = pts.length - 1; fill = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), fillN, 0.0022, 6, false), new THREE.MeshBasicMaterial({ color: "#999" })); sc.add(fill);
      for (const [k, [d]] of Object.entries(LEAN)) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 14, 10), new THREE.MeshBasicMaterial({ color: BUSHINGS[k].color, transparent: true })); m.position.copy(at(d)); m.userData.k = k; marks.push(m); sc.add(m); }
      // the camera: behind the front truck, a little to the side and above, looking in along the board
      const tc = box.getCenter(new THREE.Vector3()), cp = tc.clone(), lk = tc.clone(); cp[L] += s * 0.5; cp[W] += 0.26; cp.y += 0.17; lk[L] -= s * 0.02; lk.y += 0.005;
      cam.position.copy(cp); cam.lookAt(lk);
      ready = true; pose(0); sync();
    }).catch(() => {});
    const eo = (t) => 1 - Math.pow(1 - t, 3), eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    function play() {
      sync(); const [max] = LEAN[cfg.bushings.hard] || LEAN["90A"]; cancelAnimationFrame(raf); const t0 = performance.now();
      const f = (now) => { if (!alive) return; const t = (now - t0) / 1000; let a;
        if (t < 0.75) a = max * eo(t / 0.75); else if (t < 1.35) a = max; else if (t < 2.2) a = max * (1 - eio((t - 1.35) / 0.85)); else { pose(0); render(); return; }
        pose(a); render(); raf = requestAnimationFrame(f); };
      raf = requestAnimationFrame(f);
    }
    el.querySelector(".lean-play").onclick = play;
    root.querySelectorAll(".bcol").forEach((b) => b.addEventListener("click", () => { if (b.dataset.v === String(cfg.bushings.hard)) play(); }));
    const ro = new ResizeObserver(() => render()); ro.observe(host);
    txt.textContent = (LEAN[cfg.bushings.hard] || LEAN["90A"])[1];
    return { play, sync, dispose() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); for (const k in M) M[k].dispose(); pm.dispose(); r.dispose(); cv.remove(); } };
  }
  // backup: the lean as a flat drawing from behind (the first version); set LEAN_3D to false to use it
  const LEAN_3D = false;   /* the flat drawing is the chosen one; the 3D version stays as a backup */
  const LP = [150, 96], LR = 91, LA0 = Math.atan2(-21, 80);
  const leanPt = (deg) => { const a = LA0 + (deg * Math.PI) / 180; return [LP[0] + LR * Math.cos(a), LP[1] + LR * Math.sin(a)]; };
  const leanArc = (d0, d1) => { const [x0, y0] = leanPt(d0), [x1, y1] = leanPt(d1); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${LR} ${LR} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const leanWidget2D = () => `<div class="lean lean2d" data-lean>
      <svg viewBox="0 0 300 150" aria-hidden="true">
        ${Object.entries(LEAN).map(([k, [d]]) => { const [x, y] = leanPt(d); return `<circle class="lean-mk" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" style="--c:${BUSHINGS[k].color}"/>`; }).join("")}
        <path class="lean-track" d="${leanArc(0, 18)}"/>
        <path class="lean-fill" d=""/>
        <line class="lean-ground" x1="40" y1="136.5" x2="260" y2="136.5"/>
        <line class="lean-axle" x1="74" y1="118" x2="226" y2="118"/>
        <rect class="lean-wheel" x="70" y="100" width="26" height="36" rx="7"/><rect class="lean-wheel" x="204" y="100" width="26" height="36" rx="7"/>
        <path class="lean-hanger" d="M98 122 L202 122 L176 104 L124 104 Z"/>
        <defs><linearGradient id="leanTailG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3c69a"/><stop offset="1" stop-color="#c79f68"/></linearGradient></defs>
        <g class="lean-deck">
          <rect class="lean-bush" x="139" y="85" width="22" height="15" rx="5"/>
          <rect class="lean-base" x="122" y="79" width="56" height="6" rx="2"/>
          <path class="lean-tail" fill="url(#leanTailG)" d="M70 79 L70 70 C71 58 100 52 150 52 C200 52 229 58 230 70 L230 79 Z"/>
          <path class="lean-rim" d="M70.8 69 C72 57.6 100 51.6 150 51.6 C200 51.6 228 57.6 229.2 69"/>
          <line class="lean-ply" x1="70" y1="79" x2="230" y2="79"/>
        </g>
      </svg>
      <p class="lean-t"><span data-lean-t></span><button type="button" class="lean-play" aria-label="Lean again"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/></svg></button></p>
    </div>`;
  function setupLean2D(root) {
    const el = root.querySelector("[data-lean]"); if (!el) return null;
    const deck = el.querySelector(".lean-deck"), fill = el.querySelector(".lean-fill"), txt = el.querySelector("[data-lean-t]"); let raf = 0;
    const draw = (a) => { deck.setAttribute("transform", `rotate(${a.toFixed(2)} ${LP[0]} ${LP[1]})`); fill.setAttribute("d", a > 0.05 ? leanArc(0, a) : ""); };
    const eo = (t) => 1 - Math.pow(1 - t, 3), eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const mark = () => { el.style.setProperty("--c", (BUSHINGS[cfg.bushings.hard] || {}).color || "#999"); txt.textContent = (LEAN[cfg.bushings.hard] || LEAN["90A"])[1];
      el.querySelectorAll(".lean-mk").forEach((m, i) => m.classList.toggle("on", Object.keys(LEAN)[i] === cfg.bushings.hard)); };
    function play() {
      const [max] = LEAN[cfg.bushings.hard] || LEAN["90A"]; mark(); cancelAnimationFrame(raf); const t0 = performance.now();
      const f = (now) => { const s2 = (now - t0) / 1000; let a;
        if (s2 < 0.75) a = max * eo(s2 / 0.75); else if (s2 < 1.35) a = max; else if (s2 < 2.2) a = max * (1 - eio((s2 - 1.35) / 0.85)); else { draw(0); return; }
        draw(a); raf = requestAnimationFrame(f); };
      raf = requestAnimationFrame(f);
    }
    draw(0); mark(); el.querySelector(".lean-play").onclick = play;
    root.querySelectorAll(".bcol").forEach((b) => b.addEventListener("click", () => { if (b.dataset.v === String(cfg.bushings.hard)) play(); }));
    return { play, sync: mark, dispose() { cancelAnimationFrame(raf); } };
  }
  let lean = null;
  const gripRow = () => `<div class="wrow" data-wrow>${Object.entries(GRIP_PATTERNS).map(([k, [n]]) => `<button type="button" class="wcol pcol" data-g="grip" data-k="pattern" data-v="${k}" title="${n}"><img class="thumb" data-thumb="grip:${k}:{gcolor}:{dshape}" alt=""><span>${n}</span></button>`).join("")}</div>`;
  const bearRow = () => `<div class="wrow" data-wrow>${Object.entries(BEAR_SHIELDS).map(([k, b]) => `<button type="button" class="wcol" data-g="bearings" data-k="shield" data-v="${k}" title="${b[0]}"><img class="thumb" data-thumb="bearing:${b[1]}:${b[2]}:${b[3]}" alt=""><span>${b[0]}</span></button>`).join("")}</div>`;
  const hwRow = () => `<div class="wrow" data-wrow>${Object.entries(HW_COLORS).map(([k, h]) => `<button type="button" class="wcol" data-g="hardware" data-k="color" data-v="${k}" title="${h[0]}"><img class="thumb" data-thumb="bolt:${h[1]}:${h[2]}:${h[3]}" alt=""><span>${h[0]}</span></button>`).join("")}</div>`;
  const noseRow = () => `<div class="wrow" data-wrow>${Object.entries(NOSE).map(([k, n]) => `<button type="button" class="wcol" data-g="hardware" data-k="nose" data-v="${k}" title="${n[0]}"><img class="thumb${n[1] ? "" : " dim"}" data-thumb="bolt:${n[1] || "{hwcolor}"}:0.5:0.35" alt=""><span>${n[0]}</span></button>`).join("")}</div>`;
  const PROFS = [["classic", "Classic", "Round lip, all-round"], ["conical", "Conical", "Flat outer face, locks in"]];
  const profBoxes = () => `<div class="pbx">${PROFS.map(([v, n, d]) => `<button type="button" class="pb" data-g="wheels" data-k="shape" data-v="${v}"><img class="thumb" data-thumb="wheel:${v}:{color}:prof" alt=""><b>${n}</b><span>${d}</span></button>`).join("")}</div>`;

  // ---- pictures of the parts themselves: one small renderer shoots each part once (orthographic, like the drawing) and keeps the picture
  const T3 = (() => {
    let r = null, sc = null; const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 50), cache = new Map(), decks = {}, loader = new GLTFLoader();
    function init() {
      if (r) return;
      r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1);
      r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      sc = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.55;
      sc.add(new THREE.HemisphereLight("#ffffff", "#9d9486", 0.7));
      const k = new THREE.DirectionalLight("#ffffff", 2.3); k.position.set(-1.2, 2.2, 1.6); sc.add(k);
      const f = new THREE.DirectionalLight("#ffffff", 0.45); f.position.set(2, 0.6, -1.6); sc.add(f);
    }
    function shoot(obj, w, h, dir, pad) {
      init(); r.setSize(w, h, false);
      const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), R0 = box.getSize(new THREE.Vector3()).length();
      cam.position.copy(c).addScaledVector(dir.clone().normalize(), R0 * 2); cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const q = new THREE.Vector3();
      for (let i = 0; i < 8; i++) { q.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      let hw = ((x1 - x0) / 2) * pad, hh = ((y1 - y0) / 2) * pad; const a = w / h; if (hw / hh > a) hh = hw / a; else hw = hh * a;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; cam.left = cx - hw; cam.right = cx + hw; cam.top = cy + hh; cam.bottom = cy - hh; cam.near = 0.001; cam.far = R0 * 5; cam.updateProjectionMatrix();
      sc.add(obj); r.render(sc, cam); const url = r.domElement.toDataURL("image/png"); sc.remove(obj); return url;
    }
    function wheelGeo(shape) {
      const it = LIST.find((i) => i.key === (shape === "conical" ? "wheel_conical" : "wheel")) || LIST.find((i) => i.key === "wheel");
      const g = it.obj.geometry.clone(); g.computeBoundingBox(); const z = g.boundingBox.getSize(new THREE.Vector3());
      const ax = z.x <= z.y && z.x <= z.z ? 0 : z.y <= z.z ? 1 : 2; if (ax === 0) g.rotateY(Math.PI / 2); else if (ax === 1) g.rotateX(Math.PI / 2); g.center(); return g;
    }
    function woodTex() { return woodGrain(); }
    const grips = {};
    function gripGeo(shape) {
      return grips[shape] || (grips[shape] = new Promise((ok, no) => loader.load(`../../shared/skate-assets/decks/${shape}.glb?v=1`, (gl) => {
        let m = null; gl.scene.traverse((o) => { if (o.isMesh && o.name === "grip") m = o; }); if (!m) return no(new Error("no grip"));
        const gg = m.geometry.clone(), p = gg.attributes.position, uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + 0.4033) / 0.8166; uv[i * 2 + 1] = (p.getZ(i) + 0.1048) / 0.2096; }
        gg.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); ok(gg);
      }, undefined, no)));
    }
    function deckGeo(shape) {
      return decks[shape] || (decks[shape] = new Promise((ok, no) => loader.load(`../../shared/skate-assets/decks/${shape}.glb?v=1`, (gl) => {
        let m = null; gl.scene.traverse((o) => { if (o.isMesh && o.name === "deck") m = o; }); if (!m) return no(new Error("no deck"));
        const dg = m.geometry, p = dg.attributes.position, uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + 0.4033) / 0.8166; uv[i * 2 + 1] = (p.getZ(i) + 0.1048) / 0.2096; }
        dg.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); ok(dg);
      }, undefined, no)));
    }
    let board = null;
    const boardParts = () => board || (board = new Promise((ok, no) => loader.load("../../shared/skate-assets/skateboard.glb?v=10", (gl) => {
      gl.scene.updateMatrixWorld(true); const parts = [];
      gl.scene.traverse((o) => { if (!o.isMesh) return; const m = o.name.match(/^F_(?!L_|R_)(.+?)(?:_\d)?$/); if (m) parts.push({ key: m[1], geo: o.geometry, mat: o.matrixWorld.clone() }); });
      ok(parts);
    }, undefined, no)));
    const finishMat = (f) => new THREE.MeshPhysicalMaterial({ color: f.color, metalness: f.metal, roughness: f.rough, clearcoat: 0.2 });
    function partGroup(parts, keep, matFor) {
      const g = new THREE.Group(), mats = new Set();
      for (const pt of parts) { if (!keep(pt.key)) continue; const m = matFor(pt.key); mats.add(m); const mesh = new THREE.Mesh(pt.geo, m); mesh.applyMatrix4(pt.mat); g.add(mesh); }
      g.updateMatrixWorld(true); g.userData.mats = mats; return g;
    }
    const TRUCK_KEYS = ["hanger", "baseplate", "kingpin", "kingpin_nut", "bushing_top", "bushing_bottom", "washer_top", "washer_bottom", "pivot_cup", "axle"];
    const BUSH_KEYS = ["bushing_top", "bushing_bottom", "washer_top", "washer_bottom", "kingpin_nut"];
    const TRUCK = new THREE.Vector3(0.85, -0.3, 1), BUSH = new THREE.Vector3(1, 0.3, 0.75);
    const BOLT = new THREE.Vector3(0.9, 0.55, 0.7);
    const ROW = new THREE.Vector3(0.5, 0.32, 1), PROF = new THREE.Vector3(1, 0.12, 0.1), TOP = new THREE.Vector3(0, 1, 0.55);
    return { get(key) {
      if (cache.has(key)) return cache.get(key);
      const [kind, a, b, mode] = key.split(":"); let pr;
      if (kind === "wheel") pr = Promise.resolve().then(() => {
        const g = wheelGeo(a), m = new THREE.MeshPhysicalMaterial({ color: b, roughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.4 });
        const url = mode === "prof" ? shoot(new THREE.Mesh(g, m), 360, 240, PROF, 1.1) : shoot(new THREE.Mesh(g, m), 160, 160, ROW, 1.06); g.dispose(); m.dispose(); return url; });
      else if (kind === "grip") pr = gripGeo(mode || "popsicle").then((g) => {
        const m = new THREE.MeshStandardMaterial({ map: textureOf(drawGripPattern(b, a, 1)), roughness: 0.95 }); init(); const e0 = sc.environmentIntensity; sc.environmentIntensity = 0.15;
        const url = shoot(new THREE.Mesh(g, m), 560, 200, TOP, 1.0); sc.environmentIntensity = e0; m.map.dispose(); m.dispose(); return url; });
      else if (kind === "bearing" || kind === "bolt") pr = Promise.resolve().then(() => {
        const it = LIST.find((i) => i.key === (kind === "bearing" ? "bearing_out" : "bolt")); const g = it.obj.geometry.clone(); g.computeBoundingBox();
        if (kind === "bearing") { const z = g.boundingBox.getSize(new THREE.Vector3()); const ax = z.x <= z.y && z.x <= z.z ? 0 : z.y <= z.z ? 1 : 2; if (ax === 0) g.rotateY(Math.PI / 2); else if (ax === 1) g.rotateX(Math.PI / 2); }
        g.center(); const m = new THREE.MeshPhysicalMaterial({ color: a, metalness: +b, roughness: +mode, clearcoat: 0.2 });
        const url = shoot(new THREE.Mesh(g, m), 160, 160, kind === "bearing" ? ROW : BOLT, 1.08); g.dispose(); m.dispose(); return url; });
      else if (kind === "truck" || kind === "bush") pr = boardParts().then((parts) => {
        const steel = new THREE.MeshPhysicalMaterial({ color: "#b9bcc1", metalness: 1, roughness: 0.25 }), pivot = new THREE.MeshPhysicalMaterial({ color: "#d8582f", roughness: 0.5 });
        const hard = kind === "truck" ? mode : a, bush = new THREE.MeshPhysicalMaterial({ color: (BUSHINGS[hard] || BUSHINGS["90A"]).color, roughness: 0.55, sheen: 0.3 });
        const hm = kind === "truck" ? finishMat(FINISHES[a] || FINISHES.raw) : steel, bm = kind === "truck" ? finishMat(FINISHES[b] || FINISHES.raw) : steel;
        const matFor = (k) => k === "hanger" ? hm : k === "baseplate" ? bm : k.startsWith("bushing") ? bush : k === "pivot_cup" ? pivot : steel;
        const g = partGroup(parts, (k) => (kind === "truck" ? TRUCK_KEYS : BUSH_KEYS).includes(k), matFor);
        const url = kind === "truck" ? shoot(g, 250, 200, TRUCK, 1.0) : shoot(g, 180, 180, BUSH, 1.02);
        for (const m of [steel, pivot, bush, hm, bm]) m.dispose(); return url; });
      else pr = deckGeo(a).then((g) => { const m = new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.62 }); init(); const e0 = sc.environmentIntensity; sc.environmentIntensity = 0.12; const url = shoot(new THREE.Mesh(g, m), 560, 200, TOP, 1.0); sc.environmentIntensity = e0; m.dispose(); return url; });
      cache.set(key, pr); return pr;
    } };
  })();
  function fillThumbs(root) {
    root.querySelectorAll("img[data-thumb]").forEach((im) => {
      const key = im.dataset.thumb.replace("{color}", cfg.wheels.color).replace("{shape}", cfg.wheels.shape).replace("{hanger}", cfg.trucks.hanger).replace("{baseplate}", cfg.trucks.baseplate).replace("{hard}", cfg.bushings.hard)
        .replace("{gcolor}", (GRIPS[cfg.grip.color] || GRIPS.black)[1]).replace("{dshape}", cfg.deck.shape).replace("{hwcolor}", (HW_COLORS[cfg.hardware.color] || HW_COLORS.black)[1]);
      if (im.dataset.k2 === key) return; im.dataset.k2 = key;
      T3.get(key).then((url) => { if (im.dataset.k2 === key) im.src = url; }).catch(() => {});
    });
  }
  // a row you can swipe: a mouse drag glides on with its speed and settles softly on the nearest part; a finger keeps the browser's own momentum, then settles the same way
  const rowTarget = (row, x) => { let best = x, bd = Infinity; for (const it of row.children) { const c = it.offsetLeft - (row.clientWidth - it.offsetWidth) / 2; const dd = Math.abs(c - x); if (dd < bd) { bd = dd; best = c; } }
    return Math.max(0, Math.min(row.scrollWidth - row.clientWidth, best)); };
  function rowGlide(row, to, tau = 260) {
    cancelAnimationFrame(row._ga); const from = row.scrollLeft, t0 = performance.now(); row._gliding = true;
    const f = (now) => { const k = 1 - Math.exp(-(now - t0) / tau), x = from + (to - from) * k; row.scrollLeft = x;
      if (Math.abs(to - x) > 0.5) row._ga = requestAnimationFrame(f); else { row.scrollLeft = to; row._gliding = false; } };
    row._ga = requestAnimationFrame(f);
  }
  function rowCenter(row, el, smooth) { const to = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2)); if (smooth) rowGlide(row, to, 220); else row.scrollLeft = to; }
  const rubberSet = (row, px) => { row._ox = px; row.style.setProperty("--ox", px.toFixed(1) + "px"); };
  function rubberBack(row) { cancelAnimationFrame(row._ra); const from = row._ox || 0, t0 = performance.now();
    const f = (now) => { const k = Math.exp(-(now - t0) / 140), v = from * k; rubberSet(row, Math.abs(v) < 0.3 ? 0 : v); if (Math.abs(v) >= 0.3) row._ra = requestAnimationFrame(f); }; row._ra = requestAnimationFrame(f); }
  function rubberBump(row, dir, k) { cancelAnimationFrame(row._ra); const amp = 10 + 22 * k, t0 = performance.now();
    const f = (now) => { const t = (now - t0) / 1000; const v = t < 0.12 ? amp * Math.sin((t / 0.12) * Math.PI / 2) : amp * Math.exp(-(t - 0.12) / 0.14); rubberSet(row, dir * v); if (t < 1) row._ra = requestAnimationFrame(f); else rubberSet(row, 0); };
    row._ra = requestAnimationFrame(f); }
  function setupRows(root) {
    root.querySelectorAll("[data-wrow]").forEach((row) => {
      let d = null;
      row.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0) return; cancelAnimationFrame(row._ga); row._gliding = false; d = { x: e.clientX, s: row.scrollLeft, moved: 0, v: 0, lx: e.clientX, lt: performance.now() }; });
      row.addEventListener("pointermove", (e) => { if (!d) return; const now = performance.now(), dx = e.clientX - d.x; d.moved = Math.max(d.moved, Math.abs(dx));
        const dt = Math.max(1, now - d.lt); d.v = 0.75 * (-(e.clientX - d.lx) / dt) + 0.25 * d.v; d.lx = e.clientX; d.lt = now;
        if (d.moved > 4) { row.classList.add("dragging"); const want = d.s - dx, max = row.scrollWidth - row.clientWidth;
          row.scrollLeft = want; const over = want < 0 ? want : want > max ? want - max : 0; rubberSet(row, -Math.sign(over) * 46 * (1 - Math.exp(-Math.abs(over) / 110))); } });
      const end = () => { if (!d) return; const dd = d; d = null; row.classList.remove("dragging");
        if (dd.moved > 4) { row.dataset.noclick = "1"; const fresh = performance.now() - dd.lt < 80 ? dd.v : 0, raw = row.scrollLeft + fresh * 300, max = row.scrollWidth - row.clientWidth;
          if (row._ox) rubberBack(row); else if (raw < -20 || raw > max + 20) rubberBump(row, raw < 0 ? 1 : -1, Math.min(1, Math.abs(raw < 0 ? raw : raw - max) / 260));
          rowGlide(row, rowTarget(row, raw), 300); } };
      row.addEventListener("pointerup", end); row.addEventListener("pointerleave", end);
      row.addEventListener("click", (e) => { if (row.dataset.noclick) { delete row.dataset.noclick; e.stopPropagation(); e.preventDefault(); } }, true);
      row.addEventListener("scrollend", () => { if (d || row._gliding) return; const to = rowTarget(row, row.scrollLeft); if (Math.abs(to - row.scrollLeft) > 1) rowGlide(row, to, 200); });
      const on = row.querySelector(".on"); if (on) rowCenter(row, on, false);
    });
  }

  function panel(t) {
    if (t === "deck") return `<section class="csec"><h3><span class="lbl">Shape</span></h3><div class="shps">${Object.keys(SHAPES).map((k) => `<button type="button" class="shp" data-g="deck" data-k="shape" data-v="${k}"><img class="thumb" data-thumb="deck:${k}" alt=""><span class="shp-t"><b>${SHAPES[k].name}</b><span>${SHAPE_NOTE[k]}</span></span></button>`).join("")}</div></section>`
      + section("Width", "", "", stepper("deck", "width"))
      + section("Graphic", "deck", "graphic", `<div class="gcar" id="gcar"></div>
          <div class="gctl"><button type="button" class="gstep" data-gstep="-1" aria-label="Previous graphic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button>
          <label class="addc"><input type="file" accept="image/*" id="cfgFile" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add custom</label>
          <button type="button" class="gstep" data-gstep="1" aria-label="Next graphic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6l6 6-6 6"/></svg></button></div>`)
      + section("Veneers", "deck", "plies", swatches("deck", "plies"))
      + section("Wood", "deck", "wood", swatches("deck", "wood"));
    if (t === "grip") return section("Colour", "grip", "color", swatches("grip", "color")) + section("Pattern", "grip", "pattern", gripRow());
    if (t === "bearings") return section("Shields", "bearings", "shield", bearRow()) + section("Precision", "", "", stepper("bearings", "rating"));
    if (t === "hardware") return section("Colour", "hardware", "color", hwRow()) + section("Nose bolt", "hardware", "nose", noseRow());
    if (t === "trucks") return section("Hanger", "trucks", "hanger", truckRow("hanger")) + section("Baseplate", "trucks", "baseplate", truckRow("baseplate"))
      + section("Size", "", "", `<p class="mono-row" data-aux="truckSize">${truckFor(cfg.deck.width).size} · ${truckFor(cfg.deck.width).axle}″ axle</p>`);
    if (t === "bushings") return section("Hardness", "bushings", "hard", bushRow() + (LEAN_3D ? leanWidget() : leanWidget2D()));
    if (t === "wheels") return section("Colour", "wheels", "color", wheelRow()) + section("Diameter", "", "", stepper("wheels", "size"))
      + section("Profile", "wheels", "shape", profBoxes()) + section("Hardness", "", "", stepper("wheels", "hard"));
    return `<div class="empty"><span class="lbl">${NAMES[t]}</span><span>Coming next</span></div>`;
  }
  function stats() {
    const d = cfg.deck, tr = truckFor(d.width), ride = cfg.wheels.size / 2 + 55 + 3.2, bite = cfg.wheels.size >= 56 && !d.wells;
    return `<div class="stats"><div><span class="lbl">Deck</span><b>${SHAPES[d.shape].name} ${d.width}″</b></div><div><span class="lbl">Trucks</span><b>${tr.size}</b></div><div><span class="lbl">Ride</span><b>≈ ${Math.round(ride)} mm</b></div></div>
      <p class="flag ${bite ? "warn" : "ok"}"><i></i>${bite ? "Wheel bite risk" : "No wheel bite"}</p>`;
  }
  let gcar = null;
  function renderSide() {
    if (gcar) { gcar.dispose(); gcar = null; }
    if (lean && lean.dispose) { lean.dispose(); lean = null; }
    side.classList.remove("menu-open");
    const GNOTE = { deck: "Shape, width, graphic, veneers", grip: "Colour, pattern", trucks: "Hanger, baseplate", bushings: "Hardness", wheels: "Colour, size, hardness", bearings: "Shields, precision", hardware: "Colour, nose bolt" };
    side.innerHTML = `<header class="side-h"><div class="hgrp"><i class="hgi"><img src="../../shared/skate-assets/icons/${tab}.png?v=1" alt=""></i><b>${NAMES[tab]}</b></div><span class="hnav"><button type="button" class="ix" data-gstepg="-1" aria-label="Previous part"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button><button type="button" class="ix" data-gstepg="1" aria-label="Next part"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6l6 6-6 6"/></svg></button></span><button type="button" class="ix" id="cfgPick" aria-label="All parts" title="All parts" aria-expanded="false" aria-controls="cfgMenu"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="13.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="4.5" y="13.5" width="6" height="6" rx="1.5"/><rect x="13.5" y="13.5" width="6" height="6" rx="1.5"/></svg></button><button type="button" class="ix" id="cfgClose" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
      <nav class="cmenu" id="cfgMenu"><div>${TABS.map(([k, n]) => `<button type="button" data-tab="${k}" aria-current="${tab === k}"><i class="gi"><img src="../../shared/skate-assets/icons/${k}.png?v=1" alt="" loading="lazy"></i><span class="gt"><b>${n}</b><span>${GNOTE[k]}</span></span></button>`).join("")}</div></nav>
      <div class="side-b">${panel(tab)}<section class="csec"><h3><span class="lbl">Setup</span></h3><div data-stats>${stats()}</div></section></div>
      <footer class="side-f"><button type="button" class="tbtn" id="cfgSnap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Snapshot</button><button type="button" class="tbtn" id="cfgReset">Reset</button></footer>`;
    side.querySelector("#cfgClose").onclick = () => C.close();
    const pick = side.querySelector("#cfgPick"), menu = side.querySelector("#cfgMenu");
    const setMenu = (open) => { menu.classList.toggle("on", open); side.classList.toggle("menu-open", open); pick.setAttribute("aria-expanded", String(open)); };
    pick.onclick = () => setMenu(!menu.classList.contains("on"));
    side.querySelectorAll("[data-gstepg]").forEach((b) => b.onclick = () => {
      const i = TABS.findIndex(([k]) => k === tab), n = TABS.length; tab = TABS[(i + +b.dataset.gstepg + n) % n][0]; setMenu(false); app.focus(tab); renderSide();
    });
    side.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => { setMenu(false); if (tab === b.dataset.tab) return; tab = b.dataset.tab; app.focus(tab); setTimeout(renderSide, 180); });
    side.querySelectorAll("[data-cyc]").forEach((b) => b.onclick = () => {
      const [g, k] = b.dataset.cyc.split("."), list = optionsOf(g, k), i = list.indexOf(String(cfg[g][k]));
      choose(g, k, list[(i + +b.dataset.d + list.length) % list.length]); app.focus(g, k);
    });
    side.querySelectorAll("[data-s]").forEach((el) => el.querySelectorAll("[data-step]").forEach((b) => b.onclick = () => {
      const [g, k] = el.dataset.s.split("."), list = STEP[el.dataset.s], i = list.findIndex(([v]) => String(v) === String(cfg[g][k]));
      const j = Math.min(list.length - 1, Math.max(0, i + +b.dataset.step)); if (j !== i) { choose(g, k, list[j][0]); app.focus(g, k); }
    }));
    side.querySelector("#cfgSnap").onclick = () => app.snapshot();
    side.querySelector("#cfgReset").onclick = () => { cfg = clone(DEFAULTS); applyAll(); refresh(); };
    const f = side.querySelector("#cfgFile"); if (f) f.onchange = () => { const file = f.files && f.files[0]; if (file) openCrop(URL.createObjectURL(file)); f.value = ""; };
    bindChoices(side); refresh();
    side.querySelectorAll("[data-gstep]").forEach((bt) => bt.onclick = () => {
      const list = optionsOf("deck", "graphic"), i = list.indexOf(String(cfg.deck.graphic)), j = Math.min(list.length - 1, Math.max(0, i + +bt.dataset.gstep));
      if (j !== i) { choose("deck", "graphic", list[j]); app.focus("deck", "graphic"); }
    });
    const gh = side.querySelector("#gcar"); if (gh) gcar = makeGraphicCarousel(gh);
    fillThumbs(side); setupRows(side); lean = LEAN_3D ? setupLean(side) : setupLean2D(side);
  }
  function renderPop() {
    if (!popInfo) return;
    const g = GROUP(popInfo.key), quickKey = { deck: "plies", grip: "color", trucks: "hanger", bushings: "hard", wheels: "color", bearings: "shield", hardware: "color" }[g];
    pop.innerHTML = `<div class="pop-h" title="Drag to move"><i class="grip" aria-hidden="true"></i><b>${NAMES[g]}</b><button type="button" class="ix" id="popX" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <div class="pop-r"><span class="lbl">${quickKey ? { plies: "Veneers", color: "Colour", hanger: "Hanger", hard: "Hardness", shield: "Shields" }[quickKey] : "Options"}</span><span class="val" data-val="${quickKey ? `${g}.${quickKey}` : ""}">${quickKey ? valueText(g, quickKey) : "Soon"}</span></div>
      ${quickKey ? `<div class="pop-sw">${swatches(g, quickKey)}</div>` : ""}
      <button type="button" class="pop-more" id="popMore"><span>All ${NAMES[g].toLowerCase()} options</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      <p class="pop-hint">Click a part to take it apart</p>`;
    pop.querySelector("#popX").onclick = () => { pinned = false; C.hidePop(); };
    dragBy(pop.querySelector(".pop-h"));
    pop.querySelector("#popMore").onclick = () => { tab = TABS.some(([k]) => k === g) ? g : "deck"; C.hidePop(); C.openSide(); };
    bindChoices(pop); refresh();
  }
  // a choice changes the model and only the marks that show it: nothing re-renders, nothing jumps
  function choose(g, k, raw) {
    let v = raw; if (k === "width" || k === "size") v = +v; if (k === "wells") v = v === true || v === "true";
    cfg[g][k] = v;
    applyAll(g === "deck" ? (k === "shape" || k === "wells" ? "shape" : k === "width" ? "width" : "deck") : g);
    if (k === "width") applyAll("trucks");
    refresh(`${g}.${k}`);
  }
  function bindChoices(root) {
    root.querySelectorAll("[data-g][data-k]").forEach((b) => b.addEventListener("click", (e) => {
      const { g, k, v } = b.dataset;
      if (g === "deck" && k === "graphic" && v === "upload" && !upload) return;
      e.preventDefault(); choose(g, k, v);
      if (root === side) app.focus(g, k);           // the view turns to what you are changing
    }));
  }
  function roll(el, t) {
    const old = el.dataset.rv != null ? el.dataset.rv : el.textContent; el.dataset.rv = t; if (old === t) return;
    if (!el.offsetParent) { el.textContent = t; return; }
    const up = (parseFloat(t) || 0) >= (parseFloat(old) || 0), o = document.createElement("span"), n = document.createElement("span");
    o.className = "r-o"; o.textContent = old; n.className = "r-n"; n.textContent = t;
    el.classList.add("roll"); el.style.setProperty("--d", up ? "1" : "-1"); el.replaceChildren(o, n);
    clearTimeout(el._rt); el._rt = setTimeout(() => { el.textContent = t; el.classList.remove("roll"); }, 420);
  }
  function refresh(changed) {
    for (const root of [side, pop]) {
      root.querySelectorAll("[data-g][data-k][data-v]").forEach((b) => {
        const on = String(cfg[b.dataset.g][b.dataset.k]) === b.dataset.v; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
        if (on && changed === `${b.dataset.g}.${b.dataset.k}`) { b.classList.remove("just"); void b.offsetWidth; b.classList.add("just"); }
      });
      root.querySelectorAll("[data-val]").forEach((el) => { const [g, k] = el.dataset.val.split("."); if (g && k) roll(el, valueText(g, k)); });
      root.querySelectorAll("[data-r], [data-t]").forEach((el) => { const [g, k] = (el.dataset.r || el.dataset.t).split("."); const bs = [...el.querySelectorAll("button")];
        const i = Math.max(0, bs.findIndex((b) => b.dataset.v === String(cfg[g][k]))); el.style.setProperty("--i", i);
        const m = el.querySelector(".tog-m"); if (m && bs[i]) requestAnimationFrame(() => { m.style.width = bs[i].offsetWidth + "px"; m.style.transform = `translateX(${bs[i].offsetLeft}px)`; }); });
    }
    side.querySelectorAll("[data-s]").forEach((el) => { const [g, k] = el.dataset.s.split("."), list = STEP[el.dataset.s], i = list.findIndex(([v]) => String(v) === String(cfg[g][k]));
      const [lo, hi] = el.querySelectorAll("[data-step]"); lo.disabled = i <= 0; hi.disabled = i >= list.length - 1;
      const a = el.querySelector("[data-aux2]"); if (a && AUX[el.dataset.s]) a.textContent = AUX[el.dataset.s]();
      if (changed === el.dataset.s) { const v = el.querySelector(".stp-v b"); v.classList.remove("tick"); void v.offsetWidth; v.classList.add("tick"); } });
    const tr = truckFor(cfg.deck.width);
    side.querySelectorAll('[data-aux="trucks"]').forEach((el) => el.textContent = `${tr.size} trucks`);
    side.querySelectorAll('[data-aux="truckSize"]').forEach((el) => el.textContent = `${tr.size} · ${tr.axle}″ axle`);
    const st = side.querySelector("[data-stats]"); if (st) st.innerHTML = stats();
    if (gcar) { gcar.select(cfg.deck.graphic); if (changed === "deck.shape") gcar.shape(cfg.deck.shape); }
    if (["wheels.color", "wheels.shape", "trucks.hanger", "trucks.baseplate", "bushings.hard", "grip.color", "deck.shape", "hardware.color"].includes(changed)) fillThumbs(side);
    if (changed) { const [cg, ck] = changed.split("."); side.querySelectorAll(`[data-wrow] .on[data-g="${cg}"][data-k="${ck}"]`).forEach((on) => rowCenter(on.parentElement, on, true)); }
    if (lean && changed && lean.sync) lean.sync();
    if (changed === "bushings.hard" && lean) lean.play();
    side.querySelectorAll("[data-cf]").forEach((cf) => {
      const items = [...cf.querySelectorAll(".cf")], i = Math.max(0, items.findIndex((b) => b.dataset.v === String(cfg.deck.graphic)));
      items.forEach((b, k) => { const d = k - i; b.style.setProperty("--d", d); b.style.setProperty("--a", Math.abs(d)); b.style.zIndex = 50 - Math.abs(d); });
      if (changed === "deck.shape") cf.style.setProperty("--mask", deckMask(cfg.deck.shape));
    });
    const gt = side.querySelector(".gth.on"); if (gt && changed === "deck.graphic") gt.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }

  // ---- the graphics on real decks: standing in a row, bottoms to you, the chosen one in front. Drag left or right (it snaps),
  // or use the arrows; a click on a deck picks it. The decks are the measured shape you have chosen.
  function makeGraphicCarousel(host) {
    const cv = document.createElement("canvas"); host.appendChild(cv);
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 2, 0.1, 20); cam.position.set(0, 0, 2.45); cam.lookAt(0, 0, 0);
    sc.add(new THREE.HemisphereLight("#ffffff", "#d6d2c9", 2.3)); const dl = new THREE.DirectionalLight("#ffffff", 1.4); dl.position.set(-1.2, 1.4, 2.4); sc.add(dl);
    const keys = optionsOf("deck", "graphic"), gripM = new THREE.MeshStandardMaterial({ color: "#1d1d1f", roughness: 0.95 }), edgeM = new THREE.MeshStandardMaterial({ color: "#e2c89c", roughness: 0.6 });
    const texOf = (k) => { if (k === "upload" && upload) { const t = new THREE.TextureLoader().load(upload); t.colorSpace = THREE.SRGBColorSpace; return t; } return gcache[k] || (gcache[k] = textureOf(graphicCanvas(k))); };
    // nose up, the bottom (−y of the deck) to the camera
    const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
    const items = keys.map((k, idx) => { const g = new THREE.Group(); sc.add(g);
      const mat = k === "bare" ? new THREE.MeshStandardMaterial({ map: woodGrain(), roughness: 0.62, color: (WOODS[cfg.deck.wood] || WOODS.maple).tint }) : new THREE.MeshStandardMaterial({ map: texOf(k), roughness: 0.42 });
      return { k, idx, g, mat, x: 0, z: 0, ry: 0, s: 1, lift: 0 }; });
    const loader = new GLTFLoader();
    function shape(name) {
      loader.load(`../../shared/skate-assets/decks/${name}.glb?v=1`, (gl) => {
        const mesh = {}; gl.scene.traverse((o) => { if (o.isMesh) mesh[o.name] = o; }); if (!mesh.deck) return;
        const dg = mesh.deck.geometry, p = dg.attributes.position, uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + 0.4033) / 0.8166; uv[i * 2 + 1] = (p.getZ(i) + 0.1048) / 0.2096; }
        dg.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        for (const it of items) { it.g.clear(); const holder = new THREE.Group(); holder.quaternion.copy(basis); holder.add(new THREE.Mesh(dg, it.mat)); if (mesh.grip) holder.add(new THREE.Mesh(mesh.grip.geometry, gripM)); it.g.add(holder); holder.children.forEach((m) => { m.userData.k = it.k; }); }
      });
    }
    shape(cfg.deck.shape);
    let sel = Math.max(0, keys.indexOf(String(cfg.deck.graphic))), pos = sel, run = true, last = performance.now(), drag = null, hov = -1;
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const hit = (e) => { const b = cv.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(ndc, cam);
      const h = ray.intersectObjects(items.map((i) => i.g), true)[0]; return h ? keys.indexOf(h.object.userData.k) : -1; };
    cv.onpointerdown = (e) => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} drag = { x: e.clientX, p0: pos, moved: 0 }; cv.classList.add("drag"); };
    cv.onpointermove = (e) => {
      if (!drag) { hov = hit(e); cv.style.cursor = hov >= 0 ? "pointer" : "grab"; return; }
      const dx = e.clientX - drag.x; drag.moved = Math.max(drag.moved, Math.abs(dx)); pos = Math.min(keys.length - 1, Math.max(0, drag.p0 - dx / 70));
    };
    cv.onpointerup = (e) => {
      const d = drag; drag = null; cv.classList.remove("drag"); if (!d) return;
      const n = d.moved < 5 ? hit(e) : Math.round(pos);
      if (n >= 0 && keys[n] !== String(cfg.deck.graphic)) { choose("deck", "graphic", keys[n]); app.focus("deck", "graphic"); } else sel = Math.round(pos);
    };
    cv.onpointerleave = () => { hov = -1; };
    const size = () => { const w = host.clientWidth, h = host.clientHeight; if (Math.abs(cv.width - w * r.getPixelRatio()) > 1) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } };
    const frame = (now) => {
      if (!run) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; size();
      if (!drag) pos += (sel - pos) * (1 - Math.exp(-dt * 9));
      for (const it of items) {
        const d = it.idx - pos, ad = Math.min(Math.abs(d), 3), a = 1 - Math.exp(-dt * 12);
        it.x += (Math.sign(d) * (Math.min(ad, 1) * 0.38 + Math.max(0, ad - 1) * 0.2) - it.x) * a;
        it.z += (-ad * 0.32 - it.z) * a; it.ry += (Math.max(-1, Math.min(1, d)) * -0.85 - it.ry) * a;
        it.lift += ((it.idx === hov && !drag ? 1 : 0) - it.lift) * (1 - Math.exp(-dt * 8));
        it.g.position.set(it.x, 0.02 * it.lift, it.z); it.g.rotation.set(-0.08, it.ry, 0); it.g.scale.setScalar(1 - Math.min(ad, 2) * 0.05);
        it.g.visible = ad < 3.2;
      }
      r.render(sc, cam); requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    return { select(k) { const i = keys.indexOf(String(k)); if (i >= 0) sel = i; }, shape, dispose() { run = false; for (const it of items) it.mat.dispose(); r.dispose(); cv.remove(); } };
  }

  // ---- the crop dialog: the image under the deck's own outline; drag to move, scroll or the slider to scale, turn by 90°
  function openCrop(src) {
    const im = new Image(); im.onload = () => {
      const st = { s: 1, x: 0, y: 0, rot: im.naturalHeight > im.naturalWidth ? 1 : 0 };
      const fit = () => { const w = st.rot % 2 ? im.naturalHeight : im.naturalWidth, h = st.rot % 2 ? im.naturalWidth : im.naturalHeight; return Math.max(GW / w, GH / h); };
      crop.innerHTML = `<div class="crop-c"><header class="side-h"><span class="lbl">Place your graphic</span><button type="button" class="ix" id="crX" aria-label="Cancel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
        <canvas id="crCv" width="1024" height="263"></canvas>
        <div class="crop-t"><span class="lbl">Scale</span><input type="range" id="crS" min="1" max="4" step="0.01" value="1"><button type="button" class="tbtn" id="crR">Turn 90°</button><button type="button" class="tbtn solid" id="crOk">Apply</button></div></div>`;
      crop.classList.add("on");
      const cv = crop.querySelector("#crCv"), g = cv.getContext("2d"), K = cv.width / GW;
      const draw = (ctx, scale) => {
        const f = fit() * st.s; ctx.save(); ctx.translate(GW / 2 * scale + st.x * scale, GH / 2 * scale + st.y * scale); ctx.rotate(st.rot * Math.PI / 2);
        ctx.drawImage(im, -im.naturalWidth * f * scale / 2, -im.naturalHeight * f * scale / 2, im.naturalWidth * f * scale, im.naturalHeight * f * scale); ctx.restore();
      };
      const paint = () => {
        g.fillStyle = "#f3f2ee"; g.fillRect(0, 0, cv.width, cv.height); draw(g, K);
        const p = new Path2D(outlinePath(cfg.deck.shape, 6, cv.height / 2, cv.width - 12, cv.height - 12));
        g.save(); g.fillStyle = "rgba(255,255,255,.8)"; const all = new Path2D(); all.rect(0, 0, cv.width, cv.height); all.addPath(p); g.fill(all, "evenodd");
        g.strokeStyle = "#1d1d1b"; g.lineWidth = 1.2; g.stroke(p); g.restore();
      };
      paint();
      let dragP = null;
      cv.onpointerdown = (e) => { dragP = { x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} };
      cv.onpointermove = (e) => { if (!dragP) return; const b = cv.getBoundingClientRect(), k = GW / b.width; st.x += (e.clientX - dragP.x) * k; st.y += (e.clientY - dragP.y) * k; dragP = { x: e.clientX, y: e.clientY }; paint(); };
      cv.onpointerup = () => { dragP = null; };
      cv.onwheel = (e) => { e.preventDefault(); st.s = Math.min(4, Math.max(1, st.s * Math.exp(-e.deltaY * 0.0015))); crop.querySelector("#crS").value = st.s; paint(); };
      crop.querySelector("#crS").oninput = (e) => { st.s = +e.target.value; paint(); };
      crop.querySelector("#crR").onclick = () => { st.rot = (st.rot + 1) % 4; paint(); };
      crop.querySelector("#crX").onclick = () => crop.classList.remove("on");
      crop.querySelector("#crOk").onclick = () => {
        const c = document.createElement("canvas"); c.width = GW; c.height = GH; const g2 = c.getContext("2d"); g2.fillStyle = "#efe9dc"; g2.fillRect(0, 0, GW, GH); draw(g2, 1);
        upload = c.toDataURL("image/jpeg", 0.9); try { localStorage.setItem(GKEY, upload); } catch (_) {} uploadV = standUp(c);
        crop.classList.remove("on"); cfg.deck.graphic = "upload"; applyAll("deck");
        if (sideOpen) renderSide();
      };
    };
    im.src = src;
  }

  // ---- the public face
  let pinned = false;
  function dragBy(handle) {          // drag the card by its header; once moved, it stays where you left it
    handle.onpointerdown = (e) => {
      if (e.target.closest("button")) return;
      const r = sheet.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, l0 = pop.offsetLeft, t0 = pop.offsetTop;
      try { handle.setPointerCapture(e.pointerId); } catch (_) {} pop.classList.add("drag");
      handle.onpointermove = (m) => { pinned = true;
        pop.style.left = Math.min(r.width - pop.offsetWidth - 8, Math.max(8, l0 + m.clientX - x0)) + "px";
        pop.style.top = Math.min(r.height - pop.offsetHeight - 8, Math.max(8, t0 + m.clientY - y0)) + "px"; };
      handle.onpointerup = () => { handle.onpointermove = null; pop.classList.remove("drag"); };
    };
  }
  C.pick = (info, x, y) => {
    if (!info) { if (!pinned) C.hidePop(); return; }
    const same = popInfo && GROUP(popInfo.key) === GROUP(info.key) && pop.classList.contains("on");
    popInfo = info; if (!same) renderPop(); pop.classList.add("on");
    if (pinned || same) return;                     // a card you placed, or one already open for this part, stays put
    const r = sheet.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight, sw = sideOpen ? side.offsetWidth : 0;
    let px = x - r.left + 22, py = y - r.top - ph / 2;
    if (px + pw > r.width - sw - 16) px = x - r.left - pw - 22;
    pop.style.left = Math.max(16, px) + "px"; pop.style.top = Math.min(r.height - ph - 16, Math.max(72, py)) + "px";
  };
  C.hidePop = () => { popInfo = null; pop.classList.remove("on"); };
  // no glow on hover (too strong); the hook stays for a quieter cue later
  C.hover = () => {};
  C.openSide = () => { sideOpen = true; renderSide(); app.focus(tab); side.classList.add("on"); document.body.classList.add("side-on"); };
  C.close = () => { sideOpen = false; side.classList.remove("on"); document.body.classList.remove("side-on"); C.hidePop(); crop.classList.remove("on"); if (gcar) { gcar.dispose(); gcar = null; } if (lean && lean.dispose) { lean.dispose(); lean = null; } };
  C.isOpen = () => sideOpen;
  C.sideWidth = () => (sideOpen ? side.offsetWidth + (parseFloat(getComputedStyle(side).right) || 0) : 0);   /* a floating editor also covers its margin */
  C.apply = () => applyAll("all");
  // for the build mode: choose an option as the panel would, and the deck shapes with their outline (width along the deck, 0 nose … 1 tail)
  C.choose = (g, k, v) => { if (g === "deck" && k === "graphic") C.markRecent(v); choose(g, k, v); };
  // ---- the graphics gallery (the workshop): the list by category, a picture each, the recent ones, your own image placed on the deck
  const RKEY = "skate.build.gfxRecent";
  C.recentGraphics = () => { let r = null; try { r = JSON.parse(localStorage.getItem(RKEY) || "null"); } catch (_) {} r = (r || ["fig004", "sunburst", "waves", "halftone", "bauhaus", "stripes"]).filter((v) => GRAPHICS[v] || (v === "upload" && upload)); return r.slice(0, 6); };
  C.markRecent = (v) => { if (!(GRAPHICS[v] || v === "upload")) return; const r = [v, ...C.recentGraphics().filter((x) => x !== v)].slice(0, 6); try { localStorage.setItem(RKEY, JSON.stringify(r)); } catch (_) {} };
  C.graphicList = () => ({ cats: ["Wood", ...CATS], list: Object.keys(GRAPHICS).map((id) => ({ id, name: GRAPHICS[id].name, cat: GRAPHICS[id].cat || "Retro" })), now: cfg.deck.graphic, upload: upload ? "upload" : null });
  C.graphicThumb = (id) => (id === "upload" ? upload : thumbs[id]);
  // your image on the deck: drawn into the print with an offset (in print widths/heights), a scale (1 = covers the print) and a turn;
  // live on the board while you place it, kept (in this browser only) when you are done
  C.placeImage = (img) => {
    const c = document.createElement("canvas"); c.width = GW; c.height = GH; const g = c.getContext("2d"), tex = textureOf(c), was = { g: cfg.deck.graphic };
    const base = Math.max(GW / img.width, GH / img.height); let st = { x: 0, y: 0, s: 1, r: 0 };
    const draw = (t) => { st = { ...st, ...t }; g.clearRect(0, 0, GW, GH); g.save(); g.translate(GW / 2 + st.x * GW, GH / 2 + st.y * GH); g.rotate(st.r); const k = base * st.s; g.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k); g.restore(); tex.needsUpdate = true; REAL.setGraphic(tex); return st; };
    draw({});
    return { draw, get: () => st,
      commit: () => { upload = c.toDataURL("image/webp", 0.9); try { localStorage.setItem(GKEY, upload); } catch (_) { try { upload = c.toDataURL("image/jpeg", 0.85); localStorage.setItem(GKEY, upload); } catch (_) {} } makeUploadV(); C.markRecent("upload"); cfg.deck.graphic = "upload"; save(); applyGraphic(); },
      cancel: () => { cfg.deck.graphic = was.g; applyGraphic(); } };
  };
  C.shapes = () => Object.keys(SHAPES).map((k) => ({ k, name: SHAPES[k].name, w: (t) => widthAt(k, t) }));
  C.cfg = () => cfg;
  C.graphicTex = (id) => (gcache[id] ||= textureOf(graphicCanvas(GRAPHICS[id] ? id : "fig004")));
  // for the build's right-click ring: what a part comes in (a colour each), which choices it sets, which one is on now
  C.options = (kind) => {
    const L = (obj, f) => Object.entries(obj).map(([v, a]) => f(v, a));
    if (kind === "truck") return { title: "Hanger", keys: [["trucks", "hanger"]], now: cfg.trucks.hanger, list: L(FINISHES, (v, a) => ({ v, name: a.name, c: a.color })) };
    if (kind === "baseplate") return { title: "Baseplate", keys: [["trucks", "baseplate"]], now: cfg.trucks.baseplate, list: L(FINISHES, (v, a) => ({ v, name: a.name, c: a.color })) };      /* the part under the pointer: the baseplate has its own finish */
    if (kind === "wheel") return { title: "Wheels", preview: "wheel", keys: [["wheels", "color"]], now: cfg.wheels.color, list: WHEEL_COLORS.map(([v, n]) => ({ v, name: n, c: v })) };
    if (kind === "bushing") return { title: "Bushings", preview: "bushing", keys: [["bushings", "hard"]], now: cfg.bushings.hard, list: L(BUSHINGS, (v, a) => ({ v, name: `${v} · ${a.name}`, badge: a.name.replace("Medium soft", "Med-soft"), c: a.color })) };
    if (kind === "bolt" || kind === "nut") return { title: "Hardware", keys: [["hardware", "color"]], now: cfg.hardware.color, list: L(HW_COLORS, (v, a) => ({ v, name: a[0], c: a[1] })) };
    if (kind === "grip") return { title: "Grip", keys: [["grip", "color"]], now: cfg.grip.color, list: L(GRIPS, (v, a) => ({ v, name: a[0], c: a[1] })) };      /* the grip sheets on the desk (the build's own, not a ring) */
    if (kind === "deck") { const rec = C.recentGraphics(); return { title: "Graphic", gfx: true, keys: [["deck", "graphic"]], now: cfg.deck.graphic,
      list: [...rec.map((v) => ({ v, name: v === "upload" ? "Your image" : GRAPHICS[v].name, img: v === "upload" ? upload : thumbs[v] })), { v: "__all", name: "All graphics", icon: "grid" }, { v: "__upload", name: "Upload", icon: "up" }] }; }
    return null;
  };
  addEventListener("keydown", (e) => { if (e.key === "Escape" && (popInfo || crop.classList.contains("on"))) { e.stopImmediatePropagation(); crop.classList.remove("on"); C.hidePop(); } }, true);
  return C;
}
