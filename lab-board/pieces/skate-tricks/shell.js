// The game's shell: the loader, the main menu over the live spot, settings, the pause menu, the prompt bar, the camera indicator, the toast,
// and the one navigation that drives every screen from a pad, the keys, the mouse or a finger (D-pad / left stick / arrows move, A / Enter
// accept, B / Esc go back, Start / Esc pause). Style: typography and weight, no frames; the selected word darker with a dot.
import { UIS, settings, glyph, fillGlyphs, gtext, esc, padKind, KIND_NAME, DEV_NAME } from "./kit.js?v=4";
import { mountDiagram } from "./diagram.js?v=9";
import { CITY_SPOTS, MEDAL, spotRecs } from "./spots.js?v=6";

const SPOTS = [["city", "City"], ["hill", "Hill"], ["vert", "Vert ramp"], ["street", "Street"], ["estate", "Estate"], ["park", "Park"], ["rail", "Rail"], ["flat", "Flat"]];
const CTLS = [["auto", "Auto"], ["pad", "Pad"], ["mk", "Mouse + keys"], ["t1", "Touch 1 hand"], ["t2", "Touch 2 hands"]];
const TIPS = { kb: "Hold {key:W} to push off · {camera} changes the view", pad: "Hold {pad:a} to push off · {camera} changes the view", touch: "Left thumb pushes and steers · right thumb flicks up to pop" };
const TITLES = { main: "Tricks", free: "Free skate", settings: "Settings", pause: "Paused", teleport: "Teleport" };
const reduce = matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function createShell({ sheet, game, host }) {
  const root = document.getElementById("gm");
  const col = root.querySelector(".gm-col"), titleEl = root.querySelector(".gm-title"), subEl = root.querySelector(".gm-sub"), barEl = root.querySelector(".gm-bar b"), tipEl = root.querySelector(".gm-tip"), scr = root.querySelector(".gm-screens");
  const mk = (cls, html = "", tag = "div") => { const d = document.createElement(tag); d.className = cls; d.innerHTML = html; return d; };
  const btn = (k, t, extra = "") => `<button type="button" class="gm-it" data-k="${k}" data-nav><i class="dot" aria-hidden="true"></i><span>${t}</span>${extra}</button>`;

  // ---- the screens
  const S = {};
  S.main = mk("gm-s", `<div class="gm-list">${btn("levels", "Levels")}${btn("maps", "Maps")}${btn("free", "Free skate")}${btn("book", "Trick list")}${btn("how", "How to play")}${btn("settings", "Settings")}${btn("lab", "Back to lab")}</div>`);
  S.free = mk("gm-s", `<div class="gm-list">${SPOTS.map(([k, n]) => btn("spot", n).replace('data-k="spot"', `data-k="spot" data-spot="${k}"`)).join("")}${btn("back", "Back", "")}</div>`);
  const row = (k, label, opts, note = false) => `<div class="gs-row" data-set="${k}"><span class="gs-l">${label}</span><div class="gs-opts" data-choice role="radiogroup" aria-label="${label}">${opts.map(([v, n]) => `<button type="button" class="gs-o" role="radio" data-v="${v}" data-nav>${n}</button>`).join("")}</div>${note ? `<p class="gs-n"></p>` : ""}</div>`;
  S.settings = mk("gm-s gm-set", `<div class="gs-main"><div class="gm-list gs-list">
      ${row("diff", "Difficulty", [["easy", "Easy"], ["hard", "Hard"]])}
      ${row("ctl", "Controls", CTLS, true)}
      ${row("flip", "Flip", [["momentum", "Momentum"], ["auto", "Auto catch"], ["hold", "Hold"]])}
      ${row("cam", "Camera", [["chase", "Chase"], ["top", "Top"], ["behind", "Behind"], ["follow", "Follow"], ["side", "Side"], ["wide", "Wide"]])}
      ${row("pad", "Pad", [["skate", "skate."], ["classic", "Classic"]])}
      ${row("look", "Look", [["textured", "Textured"], ["technical", "Technical"]])}
      ${row("fps", "FPS meter", [["off", "Off"], ["on", "On"]])}
      ${row("quality", "Quality", [["optimized", "Optimized"], ["visual", "Visual"]])}
      ${btn("back", "Back")}</div></div><aside class="gs-dg" aria-label="Controls diagram"><p class="gs-dgt">Controls</p><div class="gs-dgv"></div></aside>`);
  S.pause = mk("gm-s", `<p class="gm-meta"></p><div class="gm-list">${btn("resume", "Resume")}${btn("restart", "Restart")}${btn("teleport", "Maps")}${btn("settings", "Settings")}${btn("book", "Trick list")}${btn("menu", "Main menu")}</div>`);
S.teleport = mk("gm-s", `<div class="gm-list gm-tp"></div>`);
  for (const k in S) { S[k].dataset.s = k; scr.append(S[k]); }
  const dg = mountDiagram(S.settings.querySelector(".gs-dgv"), () => { const c = settings.get("ctl"); return c !== "auto" ? c : UIS.dev === "pad" ? "pad" : UIS.dev === "touch" ? (game.ctl() === "two" ? "t2" : "t1") : "mk"; });

  // the prompt bar (bottom right), the camera indicator (top centre), the toast (bottom left)
  const prompt = mk("gm-prompt"), pAcc = mk("gm-pr"), pBack = mk("gm-pr");
  gtext(pAcc, "{accept}<em>Accept</em>"); gtext(pBack, "{back}<em>Back</em>"); prompt.append(pAcc, pBack); sheet.append(prompt);
  const camInd = mk("gm-cam"); const camTxt = mk("gm-cam-t"); camInd.append(camTxt); camInd.setAttribute("role", "status"); sheet.append(camInd);
  camInd.onclick = () => game.nextCam();
  const toast = mk("gm-toast"); toast.setAttribute("role", "status"); sheet.append(toast);
  let toastT = 0, camT = 0;
  function showToast(tpl) { clearTimeout(toastT); gtext(toast, tpl); toast.classList.add("on"); toastT = setTimeout(() => toast.classList.remove("on"), 4200); }
  const camName = (c) => c[0].toUpperCase() + c.slice(1);
  function showCam(name, quiet) { gtext(camTxt, `{camera}<b>${camName(name)}</b>`); camInd.classList.add("on"); clearTimeout(camT); camT = setTimeout(() => camInd.classList.remove("on"), quiet ? 1400 : 2600); }
  UIS.on("cam", (n) => { if (UIS.mode === "play") showCam(n); });
  const setTip = () => { gtext(tipEl, TIPS[UIS.dev] || TIPS.kb); };
  setTip(); UIS.on("dev", setTip);

  // ---- which screen is up
  let screen = "main", stack = [], cur = null, last = {}, previewT = 0;
  const layer = () => {
    if (UIS.mode === "boot") return null;
    const o = game.ui().open;
    if (o) { const el = sheet.querySelector(".gov.on .gov-card"); return el ? { kind: "ov", root: el, name: o } : null; }
    if (UIS.mode === "menu" || UIS.mode === "pause") return { kind: "screen", root: S[screen] };
    return null;
  };
  function show(name, push) {
    if (push) { stack.push(screen); } screen = name;
    for (const k in S) S[k].classList.toggle("on", k === name);
    titleEl.textContent = TITLES[name]; root.dataset.screen = name; document.body.dataset.gscreen = name;      /* the toast keeps clear of the settings list */
    S[name].querySelectorAll(".gm-it, .gs-row").forEach((e, i) => e.style.setProperty("--i", i));
    S[name].classList.remove("in"); void S[name].offsetWidth; S[name].classList.add("in");
    if (name === "settings") syncSettings(); if (name === "pause") syncPause(); if (name === "teleport") syncTeleport();
    if (name === "free") syncFree();
    setFocus(null); requestAnimationFrame(() => focusDefault());
  }
  const back = () => { if (stack.length) { const n = stack.pop(); show(n); return true; } return false; };
  function visible(e) { return e.offsetParent !== null || e.getClientRects().length > 0; }
  const items = (r) => [...new Set([...r.querySelectorAll("[data-nav], button:not([disabled]), a[href]")])].filter((e) => !e.disabled && !e.hidden && visible(e));
  function setFocus(el, noScroll) {
    if (cur && cur !== el) cur.classList.remove("f");
    cur = el; if (!el) return; el.classList.add("f"); try { el.focus({ preventScroll: true }); } catch (_) {}
    if (!noScroll) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (el.dataset.spot && UIS.mode === "menu") { clearTimeout(previewT); previewT = setTimeout(() => { game.setSpot(el.dataset.spot); syncFree(); }, 260); }
  }
  function focusDefault() {
    const L = layer(); if (!L) return; const list = items(L.root); if (!list.length) return;
    const pick = (L.kind === "screen" && last[screen] && list.find((e) => e.dataset.k === last[screen])) || list.find((e) => e.classList.contains("on") && e.closest("[data-set]")) || (L.kind === "ov" ? list.find((e) => !e.classList.contains("gov-x") && !e.hasAttribute("disabled")) : null) || list[0];
    setFocus(pick || list[0]);
  }
  document.addEventListener("focusin", (e) => { const t = e.target, L = layer(); if (t && t !== cur && L && L.root.contains(t) && t.matches && t.matches("[data-nav], button")) setFocus(t, true); });      /* a tap or a script focusing a row: the outline follows */
  document.addEventListener("pointerover", (e) => { if (e.pointerType === "touch") return; const t = e.target.closest && e.target.closest(".gm-it, .gs-o, .gov-card button"); const L = layer(); if (t && L && L.root.contains(t) && !t.disabled) setFocus(t, true); });

  function move(dir) {
    const L = layer(); if (!L) return; const list = items(L.root); if (!list.length) return;
    if (!cur || !list.includes(cur)) { focusDefault(); return; }
    const rowEl = cur.closest("[data-choice]");
    if (rowEl && (dir === "left" || dir === "right")) { const o = [...rowEl.querySelectorAll("button")], i = o.indexOf(cur), j = i + (dir === "right" ? 1 : -1); if (o[j]) { o[j].click(); setFocus(o[j]); } return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bs = 1e9;
    for (const e of list) {
      if (e === cur) continue; const q = e.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
      const along = dir === "right" ? dx : dir === "left" ? -dx : dir === "down" ? dy : -dy, cross = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
      if (along < 3) continue; const s = along + cross * 2.2; if (s < bs) { bs = s; best = e; }
    }
    if (!best) return;
    const br = best.closest("[data-choice]"); if (br && br !== rowEl) best = br.querySelector(".on") || best;
    setFocus(best);
  }
  const accept = () => { const L = layer(); if (!L) return; if (cur && cur.isConnected && L.root.contains(cur)) cur.click(); else focusDefault(); };
  function goBack() {
    const L = layer();
    if (L && L.kind === "ov") { game.uiBack(); return; }
    if (L && L.kind === "screen") { if (!back() && UIS.mode === "pause") resume(); }
  }

  // ---- the actions
  function applyAll() {
    game.setHard(settings.get("diff") === "hard"); game.applyCtl(); host.setFps(!!settings.get("fps"));
  }
  function syncSettings() {
    const mark = (k, v) => S.settings.querySelectorAll(`[data-set="${k}"] .gs-o`).forEach((b) => { const on = b.dataset.v === v; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
    mark("diff", settings.get("diff")); mark("ctl", settings.get("ctl")); mark("cam", settings.get("cam")); mark("flip", settings.get("flip")); mark("pad", settings.get("pad") === "classic" ? "classic" : "skate"); mark("look", game.look ? game.look() : settings.get("look")); mark("fps", settings.get("fps") ? "on" : "off"); mark("quality", host.getQuality());
    const n = S.settings.querySelector('[data-set="ctl"] .gs-n'), c = settings.get("ctl");
    gtext(n, c === "auto" ? `Following what you use · now: ${UIS.dev === "pad" ? KIND_NAME[UIS.pad] : DEV_NAME[UIS.dev]}` : "Pinned: it will not switch by itself");
  }
  function syncTeleport() {      // the city's spots, with the medal each one has
    const rec = spotRecs(), two = (n) => String(n).padStart(2, "0"), box = S.teleport.querySelector(".gm-tp");
    box.innerHTML = CITY_SPOTS.map((z) => { const r = rec[z.id] || { medal: 0 };
      return btn("tp", `<em class="tpn">${two(z.n)}</em>${z.name}`, `<span class="tpm" aria-label="${r.medal ? MEDAL[r.medal] + " medal" : "no medal"}">${[0, 1, 2].map((k) => `<i class="${k < r.medal ? "on" : ""}"></i>`).join("")}</span>`).replace('data-k="tp"', `data-k="tp" data-id="${z.id}"`); }).join("") + btn("back", "Back");
    box.querySelectorAll(".gm-it").forEach((e, i) => e.style.setProperty("--i", i));
  }
  function syncPause() {
    const tp = S.pause.querySelector('[data-k="teleport"]'); if (tp) tp.hidden = false; S.pause.querySelector(".gm-meta").textContent = `Streak ${String(game.streak()).padStart(2, "0")} · best ${String(game.best()).padStart(2, "0")}`; }
  function syncFree() { const m = game.spot(); S.free.querySelectorAll("[data-spot]").forEach((b) => b.classList.toggle("on", b.dataset.spot === m)); }
  S.settings.addEventListener("click", (e) => {
    const o = e.target.closest(".gs-o"); if (!o) return; const k = o.closest("[data-set]").dataset.set, v = o.dataset.v;
    if (k === "diff") { settings.set("diff", v); game.setHard(v === "hard"); }
    else if (k === "ctl") { settings.set("ctl", v); game.applyCtl(); }
    else if (k === "cam") { settings.set("cam", v); game.setCam(v); }
    else if (k === "flip") settings.set("flip", v);
    else if (k === "pad") settings.set("pad", v);      /* the diagram redraws itself (it watches the setting) */
    else if (k === "look") { if (game.setLook) game.setLook(v); else settings.set("look", v); }
    else if (k === "fps") { settings.set("fps", v === "on"); host.setFps(v === "on"); }
    else if (k === "quality") host.setQuality(v);
    syncSettings();
  });
  UIS.on("dev", () => { if (screen === "settings") syncSettings(); });
  UIS.on("pad", () => { if (screen === "settings") syncSettings(); });
  scr.addEventListener("click", (e) => {
    const b = e.target.closest(".gm-it"); if (!b) return; const k = b.dataset.k; last[screen] = k;
    if (k === "levels") game.ui().levels();
    else if (k === "maps") game.ui().maps(game.spot());
    else if (k === "free") show("free", true);
    else if (k === "spot") { game.setSpot(b.dataset.spot); play(); }
    else if (k === "book") game.ui().book();
    else if (k === "how") game.ui().tut(0);
    else if (k === "settings") show("settings", true);
    else if (k === "lab") game.exit();
    else if (k === "back") goBack();
    else if (k === "teleport") game.ui().maps(game.spot());      /* round 6: the map picker (it was the city's spot list) */
    else if (k === "tp") { resume(); game.teleport(b.dataset.id); }
    else if (k === "resume") resume();
    else if (k === "restart") { resume(); game.restart(); }
    else if (k === "menu") toMenu();
  });

  function setMode(m) { UIS.mode = m; root.dataset.mode = m; if (m === "play") delete document.body.dataset.gscreen; document.body.classList.toggle("paused", m === "pause"); document.body.classList.toggle("inmenu", m === "menu" || m === "boot"); UIS.emit("mode", m); }
  function play() { setMode("play"); stack = []; game.play(); setFocus(null); showCam(settings.get("cam"), false); }
  function leaveMenu() { if (UIS.mode === "menu") { setMode("play"); stack = []; setFocus(null); showCam(settings.get("cam"), false); } }
  function pause() { if (UIS.mode !== "play" || game.ui().open) return; setMode("pause"); stack = []; show("pause"); }
  function resume() { if (UIS.mode !== "pause") return; setMode("play"); stack = []; setFocus(null); }
  function toMenu() { game.toMenu(); setMode("menu"); stack = []; show("main"); }
  UIS.hooks.pause = pause; UIS.hooks.leaveMenu = leaveMenu; UIS.hooks.resume = resume;

  // ---- the loader → the menu: the title stays, the line fills, the words slide in
  const setLoad = (k) => { barEl.style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`; };
  let revealed = false;
  function ready() {
    if (revealed) return; revealed = true; applyAll(); setLoad(1);
    setTimeout(() => {
      root.classList.add("reveal"); document.body.classList.add("gm-ready");
      setTimeout(() => { setMode("menu"); show("main"); root.classList.add("menu"); root.classList.remove("boot"); }, reduce ? 0 : 520);
    }, reduce ? 0 : 380);
  }

  // ---- input: keys, the mouse, the pad
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (UIS.mode === "boot") return;
    if (!["Shift", "Control", "Alt"].includes(e.key)) UIS.hooks.setDev && UIS.hooks.setDev("kb");
    const L = layer(), k = e.key;
    if (L) {
      const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[k];
      if (dir) { e.preventDefault(); move(dir); return; }
      if (k === "Enter" || (k === " " && cur && cur.tagName === "BUTTON")) { e.preventDefault(); accept(); return; }
      if (k === "Escape") { e.preventDefault(); goBack(); return; }
      return;
    }
    if (k === "Escape" && UIS.mode === "play") { e.preventDefault(); pause(); }
  }, true);
  let mx = 0, my = 0;
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && (Math.abs(e.clientX - mx) + Math.abs(e.clientY - my)) > 6) UIS.hooks.setDev && UIS.hooks.setDev("kb"); mx = e.clientX; my = e.clientY; }, true);
  addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") UIS.hooks.setDev && UIS.hooks.setDev("touch"); }, true);
  addEventListener("gamepadconnected", (e) => onPad(e.gamepad, true));
  addEventListener("gamepaddisconnected", (e) => { if (UIS.dev === "pad") { UIS.hooks.setDev && UIS.hooks.setDev(matchMedia("(pointer: coarse)").matches ? "touch" : "kb", "pad-lost"); } showToast(`${KIND_NAME[padKind(e.gamepad.id)]} disconnected`); padId = ""; });
  let padId = "";
  function onPad(gp, say) {
    if (!gp || padId === gp.id) return; padId = gp.id; UIS.pad = padKind(gp.id); UIS.emit("pad", UIS.pad);
    const pin = settings.get("ctl"); if (pin === "auto" || pin === "pad") UIS.hooks.setDev && UIS.hooks.setDev("pad", "connect");
    if (say) showToast(`{pad:ls}${KIND_NAME[UIS.pad]} connected · controls: ${pin === "auto" || pin === "pad" ? "Pad" : (CTLS.find((c) => c[0] === pin) || [0, "pinned"])[1] + " (pinned)"}`);
  }
  const P = { btn: [], held: {}, t: {} };
  function pollPad(now) {
    const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((p) => p && p.connected && p.buttons && p.buttons.length >= 10);
    if (!gp) return; if (padId !== gp.id) onPad(gp, true);
    const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed), ax = (i) => gp.axes[i] || 0;
    const any = gp.buttons.some((x) => x && x.pressed) || gp.axes.some((a) => Math.abs(a) > 0.5);
    if (any && UIS.dev !== "pad" && UIS.mode !== "boot") { const pin = settings.get("ctl"); if (pin === "auto" || pin === "pad") UIS.hooks.setDev && UIS.hooks.setDev("pad", "input"); }
    const edge = (i) => { const on = b(i), was = P.btn[i]; P.btn[i] = on; return on && !was; };
    const eA = edge(0), eB = edge(1), eS = edge(9);
    const dirs = { up: b(12) || ax(1) < -0.6, down: b(13) || ax(1) > 0.6, left: b(14) || ax(0) < -0.6, right: b(15) || ax(0) > 0.6 };
    if (UIS.mode === "boot") return;
    const L = layer();
    if (eS) { if (UIS.mode === "play" && !L) pause(); else if (UIS.mode === "pause" && (!L || L.kind === "screen")) resume(); return; }
    if (!L) { for (const d in dirs) P.held[d] = dirs[d] ? P.held[d] || now : 0; return; }
    if (eA) accept(); if (eB) goBack();
    for (const d in dirs) {
      if (!dirs[d]) { P.held[d] = 0; continue; }
      if (!P.held[d]) { P.held[d] = now; P.t[d] = now + 380; move(d); }
      else if (now >= P.t[d]) { P.t[d] = now + 120; move(d); }
    }
  }
  // the layer changed (a screen, an overlay came up or went): focus follows
  let lastKey = "";
  function tick(now) {
    pollPad(now);
    const L = layer(), key = L ? L.kind + ":" + (L.name || screen) + ":" + (UIS.mode) : "";
    if (key !== lastKey) { lastKey = key; if (L) { setFocus(null); requestAnimationFrame(() => focusDefault()); } }
    else if (L && cur && (!cur.isConnected || !visible(cur))) focusDefault();
    const showPrompt = !!L && UIS.dev !== "touch"; prompt.classList.toggle("on", showPrompt);
    pBack.style.display = L && L.kind === "screen" && screen === "main" && UIS.mode === "menu" ? "none" : "";
    root.classList.toggle("under", !!(L && L.kind === "ov"));
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  return { ready, setLoad, pause, resume, play, showCam, showToast, toMenu, get screen() { return screen; }, get cur() { return cur; }, move, accept, back: goBack, layer, show };
}
