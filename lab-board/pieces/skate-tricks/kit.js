// The game's UI kit: its own settings (not shared with the anatomy piece), which device is in the hand (keyboard + mouse, touch, a pad
// and which family of pad), and ONE glyph function that draws every key and button as a monochrome outline: keycaps for keys, circles
// with A B X Y (or the drawn ✕ ○ □ △ on a PlayStation pad), bumpers, triggers, sticks, the d-pad, Start and View, the mouse, a fingertip.
// Copy can hold tokens, e.g. "Press {camera} for the next view": fillGlyphs() turns them into glyphs for the device in the hand.

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---- settings: the game's own key (the anatomy piece's `skate.quality.v4` is not read for anything here: its FPS meter used to leak in)
const SKEY = "skate.game.settings.v1";
const DEF = { diff: "easy", ctl: "auto", cam: "behind", fps: false, flip: "momentum", look: "textured", pad: "skate" };      /* pad: skate (the right stick does manuals) · classic (the left stick does) */      // flip: momentum · auto · hold (FLIP-RESEARCH.md); look: textured · technical (PARK.md "Look switch")
let store = { ...DEF };
try { const o = JSON.parse(localStorage.getItem(SKEY) || "null"); if (o && typeof o === "object") for (const k in DEF) if (k in o && typeof o[k] === typeof DEF[k]) store[k] = o[k]; } catch (_) {}
export const settings = {
  get: (k) => store[k],
  set(k, v) { if (store[k] === v) return; store[k] = v; try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch (_) {} UIS.emit("setting", k, v); },
  all: () => ({ ...store }),
};

// ---- the shared hub between the game, the shell (loader, menus) and the screens
export const UIS = {
  mode: "boot",          // boot (loader) · menu (the main menu over the live spot) · play · pause
  dev: matchMedia && matchMedia("(pointer: coarse)").matches ? "touch" : "kb",     // what is in the hand now: kb (mouse + keys) · pad · touch
  pad: "xbox",           // the family of the pad: xbox · ps · generic
  hooks: {},             // filled by the game and the shell
  _l: {},
  on(e, f) { (this._l[e] = this._l[e] || []).push(f); },
  emit(e, ...a) { (this._l[e] || []).forEach((f) => { try { f(...a); } catch (err) { console.error(err); } }); },
  setDev(d, why) { if (this.dev === d) return; this.dev = d; this.emit("dev", d, why); },
  get holding() { return this.mode !== "play"; },
};

// the family of a pad from its id (Chrome: "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")
export function padKind(id = "") {
  const s = String(id).toLowerCase();
  if (/054c|dualsense|dualshock|wireless controller|playstation|ps4|ps5/.test(s)) return "ps";
  if (/xbox|045e|xinput|microsoft/.test(s)) return "xbox";
  return "generic";
}
export const KIND_NAME = { ps: "PlayStation controller", xbox: "Xbox controller", generic: "Controller" };
export const DEV_NAME = { kb: "Mouse + keys", pad: "Pad", touch: "Touch" };

// ---- the glyphs
const svg = (w, body, cls = "") => `<svg class="gk ${cls}" viewBox="0 0 ${w} 24" style="--w:${w}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const txt = (x, y, s, size = 11, w = 500) => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="JetBrains Mono, ui-monospace, monospace" font-size="${size}" font-weight="${w}" fill="currentColor" stroke="none">${esc(s)}</text>`;
const ARROW = { up: "M12 7v10M8 11l4-4 4 4", down: "M12 7v10M8 13l4 4 4-4", left: "M7 12h10M11 8l-4 4 4 4", right: "M7 12h10M13 8l4 4-4 4" };
const KEYNAME = { Enter: "Enter", Esc: "Esc", Escape: "Esc", Shift: "Shift", Tab: "Tab", Space: "Space", Backspace: "Back" };

function keycap(label) {
  if (ARROW[label.toLowerCase()]) return svg(24, `<rect x="1.5" y="3" width="21" height="18" rx="5"/><path d="${ARROW[label.toLowerCase()]}" stroke-width="1.3"/>`, "gk-key");
  const name = KEYNAME[label] || label, w = name.length <= 1 ? 24 : Math.max(26, Math.round(12 + name.length * 7));
  if (name === "Space") return svg(46, `<rect x="1.5" y="3" width="43" height="18" rx="5"/><path d="M15 11.5v3h16v-3" stroke-width="1.3"/>`, "gk-key");
  return svg(w, `<rect x="1.5" y="3" width="${w - 3}" height="18" rx="5"/>${txt(w / 2, 12.5, name, name.length > 3 ? 9.5 : 11)}`, "gk-key");
}
function face(letter, fam) {
  const ring = `<circle cx="12" cy="12" r="10"/>`;
  if (fam !== "ps") return svg(24, ring + txt(12, 12.6, letter.toUpperCase(), 11, 600), "gk-btn");
  const sym = { a: `<path d="M8.3 8.3l7.4 7.4M15.7 8.3l-7.4 7.4"/>`, b: `<circle cx="12" cy="12" r="4.4"/>`, x: `<rect x="8.2" y="8.2" width="7.6" height="7.6" rx=".6"/>`, y: `<path d="M12 7.6l4.6 7.8H7.4z"/>` }[letter.toLowerCase()];
  return svg(24, ring + (sym || ""), "gk-btn");
}
function stick(side, dir, ps) {
  const o = { up: [0, -3.2], down: [0, 3.2], left: [-3.2, 0], right: [3.2, 0] }[dir] || [0, 0];
  const ar = dir ? `<path d="${{ up: "M9.6 5.4L12 3l2.4 2.4", down: "M9.6 18.6L12 21l2.4-2.4", left: "M5.4 9.6L3 12l2.4 2.4", right: "M18.6 9.6L21 12l-2.4 2.4" }[dir]}" stroke-width="1.3"/>` : "";
  return svg(36, `<circle cx="12" cy="12" r="10"/><circle cx="${12 + o[0]}" cy="${12 + o[1]}" r="4.4" fill="currentColor" fill-opacity=".85" stroke="none"/>${ar}${txt(29, 12.6, side === "l" ? "L" : "R", 10, 600)}`, "gk-stick");
}
function bumper(side, ps) { const t = ps ? (side === "l" ? "L1" : "R1") : (side === "l" ? "LB" : "RB"); return svg(34, `<rect x="1.5" y="6.5" width="31" height="11" rx="5.5"/>${txt(17, 12.4, t, 9, 600)}`, "gk-bump"); }
function trigger(side, ps) { const t = ps ? (side === "l" ? "L2" : "R2") : (side === "l" ? "LT" : "RT"); return svg(34, `<path d="M2 20V11C2 6.5 5.5 4 10 4h19c2.2 0 3.5 1.2 3.5 3.2V20c0 .6-.5 1-1 1H3c-.6 0-1-.4-1-1z"/>${txt(17, 13.4, t, 9, 600)}`, "gk-trig"); }
function dpad(dir) {
  const arm = { up: "M9 2h6v7H9z", down: "M9 15h6v7H9z", left: "M2 9h7v6H2z", right: "M15 9h7v6h-7z" }[dir];
  return svg(24, `<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>${arm ? `<path d="${arm}" fill="currentColor" fill-opacity=".85"/>` : ""}`, "gk-dpad");
}
const startG = () => svg(24, `<circle cx="12" cy="12" r="10"/><path d="M7.8 9.2h8.4M7.8 12h8.4M7.8 14.8h8.4"/>`, "gk-btn");
const viewG = () => svg(24, `<circle cx="12" cy="12" r="10"/><rect x="7.4" y="9.4" width="7" height="5.4" rx=".8"/><path d="M9.6 9.4V7.8h7v5.4h-2"/>`, "gk-btn");
function mouse(part) {
  const fill = part === "left" ? `<path d="M5 10V9a7 7 0 0 1 7-7v8z" fill="currentColor" fill-opacity=".85"/>` : part === "right" ? `<path d="M19 10V9a7 7 0 0 0-7-7v8z" fill="currentColor" fill-opacity=".85"/>` : "";
  const drag = part === "drag" ? `<path d="M23 14l3 3-3 3" stroke-width="1.3"/>` : "";
  return svg(part === "drag" ? 28 : 24, `<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 2v8M5 10h14"/>${fill}${drag}`, "gk-mouse");
}
const touchG = () => svg(24, `<circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="9"/>`, "gk-touch");
const menuG = () => svg(24, `<rect x="1.5" y="3" width="21" height="18" rx="9"/><path d="M7.5 9.5h9M7.5 12h9M7.5 14.5h9"/>`, "gk-key");
const camG = () => svg(26, `<path d="M3 8.2h3.4l1.6-2.2h7l1.6 2.2H20V19H3z"/><circle cx="11.5" cy="13.4" r="3.2"/>`, "gk-cam");

// the actions, per device: which glyph the game shows for "accept", "back"…
const ACT = {
  accept:  { kb: "key:Enter", pad: "pad:a", touch: "touch" },
  back:    { kb: "key:Esc", pad: "pad:b", touch: "touch" },
  pause:   { kb: "key:Esc", pad: "pad:start", touch: "touch:menu" },
  camera:  { kb: "key:C", pad: "pad:y", touch: "cam" },
  restart: { kb: "key:R", pad: "pad:view", touch: "touch" },
  push:    { kb: "key:W", pad: "pad:a", touch: "touch" },
  move:    { kb: "key:Up", pad: "pad:dpad", touch: "touch" },
};
export const ACTIONS = ACT;
export function glyph(token, over) {
  const dev = over && over.dev || UIS.dev, fam = over && over.pad || UIS.pad;
  if (ACT[token]) token = ACT[token][dev] || ACT[token].kb;
  const [kind, rest = ""] = token.split(":");
  switch (kind) {
    case "key": return keycap(rest);
    case "pad": {
      const ps = fam === "ps", [what, dir] = rest.split("-");
      if (["a", "b", "x", "y"].includes(what)) return face(what, fam);
      if (what === "lb" || what === "rb") return bumper(what[0], ps);
      if (what === "lt" || what === "rt") return trigger(what[0], ps);
      if (what === "ls" || what === "rs") return stick(what[0], dir, ps);
      if (what === "dpad") return dpad(dir);
      if (what === "start") return startG();
      if (what === "view") return viewG();
      return keycap(rest);
    }
    case "mouse": return mouse(rest);
    case "touch": return rest === "menu" ? menuG() : touchG();
    case "cam": return camG();
    default: return keycap(token);
  }
}
// "Press {camera} …" → the glyph for the device in the hand; {key:W} {pad:rs-up} {mouse:drag} stay as they are
export const fillGlyphs = (s, over) => String(s).replace(/\{([a-z]+(?::[A-Za-z0-9-]+)?)\}/g, (m, t) => `<span class="gkw">${glyph(t, over)}</span>`);

// text that holds glyphs and follows the device: bind(el, "Press {camera}")
const bound = new Set();
export function gtext(el, tpl) { el._gt = tpl; bound.add(el); el.innerHTML = fillGlyphs(tpl); return el; }
UIS.on("dev", repaint); UIS.on("pad", repaint);
export function repaint() { for (const el of [...bound]) { if (!el.isConnected) { bound.delete(el); continue; } gtext(el, el._gt); } }
