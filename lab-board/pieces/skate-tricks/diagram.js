// The controls diagram: a pad (or the keys and the mouse, or a phone with its thumb zones) in thin lines, a label on each control saying
// what it does. Press a real button, move a stick, hold a key: that control lights on the drawing, live.
import { UIS, esc, settings } from "./kit.js?v=4";

const W = 760, H = 360;
const lab = (x, y, anchor, title, sub, id) => `<g class="dg-l" data-l="${id || ""}" text-anchor="${anchor}"><text class="t" x="${x}" y="${y}">${esc(title)}</text>${(sub ? String(sub).split("|") : []).map((l, i) => `<text class="s" x="${x}" y="${y + 16 + i * 13}">${esc(l)}</text>`).join("")}</g>`;
const lead = (pts) => `<polyline class="dg-lead" points="${pts}"/>`;

function padSvg(fam) {
  const SK = settings.get("pad") !== "classic";      // the layout: skate. (the right stick does manuals) or Classic (the left stick does)
  const ps = fam === "ps", T = (a) => (ps ? { a: "✕", b: "○", x: "□", y: "△" }[a] : a.toUpperCase()), N = (a, b) => (ps ? b : a);
  const face = (id, cx, cy, sym) => {
    const inner = ps ? { a: `<path d="M${cx - 3.6} ${cy - 3.6}l7.2 7.2M${cx + 3.6} ${cy - 3.6}l-7.2 7.2"/>`, b: `<circle cx="${cx}" cy="${cy}" r="4.2"/>`, x: `<rect x="${cx - 3.8}" y="${cy - 3.8}" width="7.6" height="7.6"/>`, y: `<path d="M${cx} ${cy - 4.4}l4.4 7.6h-8.8z"/>` }[id]
      : `<text x="${cx}" y="${cy + 0.5}" text-anchor="middle" dominant-baseline="central">${id.toUpperCase()}</text>`;
    return `<g data-b="${id}" class="dg-b"><circle cx="${cx}" cy="${cy}" r="10"/>${inner}</g>`;
  };
  return `<svg class="dg-svg" viewBox="0 0 ${W + 80} ${H}" role="img" aria-label="The pad and what each control does">      <!-- round 9: 80 more on the right, so the right-hand labels sit inside the drawing (they ran past the screen edge) -->
  <g transform="translate(100 24)">
    <path class="dg-body" d="M150 120C120 120 95 150 80 215C68 262 70 300 98 306C124 311 142 290 160 262C172 244 186 238 205 238L355 238C374 238 388 244 400 262C418 290 436 311 462 306C490 300 492 262 480 215C465 150 440 120 410 120Z"/>
    <g data-b="lt" class="dg-b"><path d="M148 88C148 80 156 76 166 76H190C194 76 196 79 196 83V96H148Z"/><text x="172" y="88" text-anchor="middle" dominant-baseline="central">${N("LT", "L2")}</text></g>
    <g data-b="rt" class="dg-b"><path d="M412 88C412 80 404 76 394 76H370C366 76 364 79 364 83V96H412Z"/><text x="388" y="88" text-anchor="middle" dominant-baseline="central">${N("RT", "R2")}</text></g>
    <g data-b="lb" class="dg-b"><rect x="130" y="100" width="78" height="14" rx="7"/><text x="169" y="107.5" text-anchor="middle" dominant-baseline="central">${N("LB", "L1")}</text></g>
    <g data-b="rb" class="dg-b"><rect x="352" y="100" width="78" height="14" rx="7"/><text x="391" y="107.5" text-anchor="middle" dominant-baseline="central">${N("RB", "R1")}</text></g>
    <g class="dg-stick" data-s="l"><circle class="well" cx="178" cy="170" r="28"/><circle class="knob" cx="178" cy="170" r="14"/></g>
    <g data-b="dpad" class="dg-b"><path d="M222 196h12v12h12v12h-12v12h-12v-12h-12v-12h12z"/></g>
    <g class="dg-stick" data-s="r"><circle class="well" cx="330" cy="218" r="26"/><circle class="knob" cx="330" cy="218" r="13"/></g>
    ${face("y", 398, 142)}${face("x", 372, 168)}${face("b", 424, 168)}${face("a", 398, 194)}
    <g data-b="view" class="dg-b"><circle cx="260" cy="168" r="7"/></g><g data-b="start" class="dg-b"><circle cx="300" cy="168" r="7"/></g>
  </g>
  ${lead("170 194 252 194")}${lab(160, 188, "end", "Left stick", SK ? "Steer|spin in the air" : "Steer · back: manual, forward: nose|spin in the air")}
  ${lead("170 118 262 118")}${lab(160, 112, "end", N("LT", "L2") + " · " + N("LB", "L1"), "Brake · Show how")}${lead("170 256 318 236")}${lab(160, 250, "end", "D-pad", "Move in menus")}
  ${lead("610 296 450 254")}${lab(620, 292, "start", "Right stick", SK ? "Half down, hold: manual|half up, hold: nose manual|flick up: pop · lean: flip" : "Pull down, flick up: pop|lean: flip · down again: wrap")}
  ${lead("610 224 516 220")}${lab(620, 220, "start", T("a"), "Push (hold: keep pushing)|catch a flip · pick it up")}
  ${lead("610 140 510 164")}${lab(620, 136, "start", T("y"), "Next view")}
  ${lead("610 184 538 192")}${lab(620, 180, "start", T("b"), "Back in menus")}
  ${lead("610 92 504 122")}${lab(620, 88, "start", N("RB", "R1") + " · " + N("RT", "R2"), "Push (as " + T("a") + ")")}
  ${lead("430 86 402 186")}${lab(430, 66, "middle", "Start", "Pause")}
  ${lead("326 86 358 186")}${lab(326, 66, "middle", N("View", "Create"), "Start over")}
  </svg>`;
}

function keysSvg() {
  const key = (id, x, y, w, h, t) => `<g data-k="${id}" class="dg-b"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/><text x="${x + w / 2}" y="${y + h / 2 + 0.5}" text-anchor="middle" dominant-baseline="central">${t}</text></g>`;
  return `<svg class="dg-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="The keys and the mouse and what each does">
  ${key("Escape", 30, 40, 56, 48, "Esc")}${key("KeyR", 130, 40, 48, 48, "R")}${key("KeyC", 222, 40, 48, 48, "C")}
  ${lab(58, 114, "middle", "Esc", "Pause")}${lab(154, 114, "middle", "R", "Start over")}${lab(246, 114, "middle", "C", "Next view")}
  ${key("KeyW", 420, 30, 48, 48, "W")}${key("KeyA", 366, 84, 48, 48, "A")}${key("KeyS", 420, 84, 48, 48, "S")}${key("KeyD", 474, 84, 48, 48, "D")}
  ${lab(444, 162, "middle", "W A S D", "Push · steer · brake|spin in the air")}
  ${key("ShiftLeft", 30, 230, 100, 44, "Shift")}${key("Space", 142, 230, 230, 44, "Space")}
  ${lab(80, 300, "middle", "Shift", "Push (as W)")}${lab(257, 300, "middle", "Space", "Catch the board")}
  <g data-m="mouse" class="dg-b"><rect x="610" y="40" width="96" height="152" rx="48"/><path d="M658 40v72M610 112h96"/><path class="arr" d="M658 142v28M649 161l9 9 9-9"/></g>
  ${lab(658, 222, "middle", "Mouse", "Drag down, flick up: pop|lean it: flip · circle: spin")}
  </svg>`;
}

function touchSvg(two) {
  const zone = (x, y, r, id) => `<g data-z="${id}" class="dg-z"><circle cx="${x}" cy="${y}" r="${r}"/><circle class="tip" cx="${x}" cy="${y}" r="8"/></g>`;
  return `<svg class="dg-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="The phone and its thumb zones">
  <rect class="dg-body" x="150" y="80" width="460" height="170" rx="34"/><rect x="164" y="94" width="432" height="142" rx="22" class="dg-scr"/>
  ${two ? `${zone(250, 165, 40, "l")}${zone(510, 165, 40, "r")}<path class="dg-div" d="M380 104v126"/>` : `${zone(380, 165, 52, "one")}`}
  ${two ? `${lead("250 236 250 292")}${lab(250, 308, "middle", "Left thumb", "Up pushes · sideways steers|down brakes · spins in the air")}
  ${lead("510 236 510 292")}${lab(510, 308, "middle", "Right thumb", "Pull down, flick up: pop|lean: flip · drag back: wrap")}`
    : `${lead("380 250 380 292")}${lab(380, 308, "middle", "One finger", "Pull down, flick up: pop · lean: flip|circle: spin · pushing needs two hands")}`}
  ${lead("178 92 178 52")}${lab(190, 46, "start", "Menu button", "Pause, top left")}
  </svg>`;
}

// mode: pad | mk | t1 | t2. getMode() is called every frame (the settings change it under the drawing).
export function mountDiagram(host, getMode) {
  let cur = "", curFam = "", raf = 0, off = [];
  const keysDown = new Set(); let mouseDown = false;
  const onKd = (e) => { keysDown.add(e.code); }, onKu = (e) => { keysDown.delete(e.code); }, onMd = () => { mouseDown = true; }, onMu = () => { mouseDown = false; };
  addEventListener("keydown", onKd, true); addEventListener("keyup", onKu, true); addEventListener("pointerdown", onMd, true); addEventListener("pointerup", onMu, true); addEventListener("blur", () => { keysDown.clear(); mouseDown = false; });
  let curSch = "";
  function draw(mode) { host.innerHTML = mode === "pad" ? padSvg(UIS.pad) : mode === "mk" ? keysSvg() : touchSvg(mode === "t2"); cur = mode; curFam = UIS.pad; curSch = settings.get("pad"); host.dataset.mode = mode; }
  const setHot = (sel, on) => host.querySelectorAll(sel).forEach((e) => e.classList.toggle("hot", on));
  const hotL = {};   // labels light with their control
  function frame() {
    if (!host.isConnected) { stop(); return; }
    const mode = getMode(); if (mode !== cur || (mode === "pad" && (curFam !== UIS.pad || curSch !== settings.get("pad")))) draw(mode);
    if (mode === "pad") {
      const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((p) => p && p.connected);
      const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, start: 9 };
      for (const k in B) setHot(`[data-b="${k}"]`, !!(gp && gp.buttons[B[k]] && gp.buttons[B[k]].pressed));
      setHot('[data-b="dpad"]', !!(gp && [12, 13, 14, 15].some((i) => gp.buttons[i] && gp.buttons[i].pressed)));
      for (const [s, ax, ay] of [["l", 0, 1], ["r", 2, 3]]) {
        const g = host.querySelector(`[data-s="${s}"]`); if (!g) continue; const x = gp ? gp.axes[ax] || 0 : 0, y = gp ? gp.axes[ay] || 0 : 0, hot = Math.hypot(x, y) > 0.3;
        g.classList.toggle("hot", hot); const k = g.querySelector(".knob"); if (k) k.style.transform = `translate(${(x * 11).toFixed(1)}px,${(y * 11).toFixed(1)}px)`;
      }
    } else if (mode === "mk") {
      host.querySelectorAll("[data-k]").forEach((e) => e.classList.toggle("hot", keysDown.has(e.dataset.k) || (e.dataset.k === "ShiftLeft" && keysDown.has("ShiftRight"))));
      setHot('[data-m="mouse"]', mouseDown);
    }
    raf = requestAnimationFrame(frame);
  }
  function stop() { cancelAnimationFrame(raf); removeEventListener("keydown", onKd, true); removeEventListener("keyup", onKu, true); removeEventListener("pointerdown", onMd, true); removeEventListener("pointerup", onMu, true); }
  frame();
  return { stop, redraw: () => { cur = ""; } };
}
