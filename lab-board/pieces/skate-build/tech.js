// ?tech=<id>: one technique of the workshop alone, for the lab's Techniques page (in an iframe). As soon as the workshop is there,
// the steps before the technique are done in one go, without being drawn: the same pointer moves a person would make (peel the
// sheet, lay it, push the bubbles out, and for the knife also mark the line), with the workshop's time stepped by hand in between
// (no frames, no waiting). Then it hands over: the tool (work-zoom) or the knife (edge-tracing) in your hand.
export const TECHS = ["work-zoom", "edge-tracing", "dust-motes"];

export async function techSetup(BUILD, id, sheet, scene) {
  const veil = document.createElement("div"); veil.className = "techveil"; veil.innerHTML = `<p>${id === "edge-tracing" ? "Edge tracing" : id === "dust-motes" ? "Dust motes" : "Work zoom"}</p>`;
  sheet.appendChild(veil);
  if (id === "dust-motes") {      // not a step of the build at all: the desk in the sun, with its own little panel (dustlab.js)
    const real0 = (ms) => new Promise((r) => setTimeout(r, ms)), t00 = performance.now();
    for (let i = 0; i < 1200 && !(BUILD.active && BUILD.loadK && (BUILD.loadK() >= 0.99 || (BUILD.loadK() >= 0.5 && performance.now() - t00 > 6000))); i++) await real0(25);
    for (let i = 0; i < 400; i++) { const l = document.getElementById("loading"); if (!l || l.style.display === "none" || l.classList.contains("gone")) break; await real0(25); }
    const { startDustLab } = await import("./dustlab.js?v=1");
    await startDustLab({ BUILD, sheet, veil });
    return;
  }
  const T = BUILD.test, pad = document.querySelector(".bpad"), real = (ms) => new Promise((r) => setTimeout(r, ms));
  // wait for the workshop: the grip sheets on the desk and the deck's outline
  for (let i = 0; i < 1200 && !(T.G() && T.G().sheets && T.G().sheets.length && T.G().ol && pad && BUILD.active); i++) await real(25);
  for (let i = 0; i < 400; i++) { const l = document.getElementById("loading"); if (!l || l.style.display === "none" || l.classList.contains("gone")) break; await real(25); }
  window.__techT0 = Math.round(performance.now());
  const G = T.G(), S = T.S, D = T.deck(), sc = (p) => T.screenOf(p), V3 = D.cur.p.constructor;
  const step = (sec) => { for (let k = 0, n = Math.ceil(sec * 30); k < n; k++) BUILD.update(1 / 30); };     // the workshop's time, by hand
  const ev = (t, x, y) => pad.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, button: 0, buttons: t === "pointerup" ? 0 : 1, pointerId: 1, bubbles: true, pointerType: "mouse", isPrimary: true }));
  const drag = (a, b, n) => { ev("pointerdown", a.x, a.y); step(0.03); for (let i = 1; i <= n; i++) { ev("pointermove", a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n); step(1 / 60); } ev("pointerup", b.x, b.y); step(0.03); };
  const o = G.ol, P = (t) => { const n = o.pts.length, f = (((t % 1) + 1) % 1) * n, i = Math.floor(f), k = f - i, a = o.pts[i], b = o.pts[(i + 1) % n];
    return sc(a.clone().lerp(b, k).setY(a.y + 0.004).applyQuaternion(D.cur.q).add(D.cur.p)); };
  const path = (t0, t1, n) => { let p = P(t0); ev("pointerdown", p.x, p.y); step(1 / 60); for (let i = 1; i <= n; i++) { p = P(t0 + (t1 - t0) * i / n); ev("pointermove", p.x, p.y); step(1 / 60); } ev("pointerup", p.x, p.y); step(1 / 60); };
  const until = (ok, sec) => { for (let t = 0; t < sec && !ok(); t += 0.05) step(0.05); return ok(); };
  // the top of the pile: the board's own grip colour (laying a sheet sets the grip colour, so this one changes nothing).
  // Peeled and laid directly, as the hand would leave them (no hit tests: in a small frame or mid camera move those can miss)
  const LOG = (window.__techLog = [G.stage]);
  if (G.stage === "sheet") { const sh = G.sheets.reduce((a, b) => (b.position.y > a.position.y ? b : a)), u = sh.userData;
    G.act = sh; G.peel = 1; u.bk.visible = false; G.stage = "peeled"; step(0.2); }
  if (G.stage === "peeled" && G.act) { const u = G.act.userData; u.hand = null; u.grab = { x: 0, y: 0 }; u.state = "settle"; G.over = true; until(() => G.stage !== "peeled", 3); }
  LOG.push(G.stage);
  until(() => G.stage === "smooth", 3); step(0.4);
  G.bubbles.forEach((b) => { b.gone = true; }); S.card = true;                                                                                       // no bubbles left
  for (let k = 0; k < 3 && G.stage === "smooth"; k++) { path(0.1, 0.12, 4); until(() => G.stage !== "smooth", 1.5); }
  step(0.5); S.card = false;
  if (id === "edge-tracing") { S.tool = true; step(0.3); for (let k = 0; k < 3 && G.stage === "score"; k++) { path(0, 1.02, 140); until(() => G.stage !== "score", 1.5); }
    step(0.4); S.tool = false;
    // take the knife as a click on it would: in the hand, with its place on the desk to go back to
    let kn = null; if (scene) scene.traverse((x) => { if (!kn && x.userData && x.userData.id === "made/knife") kn = x; });
    S.knife = true; if (kn && kn.userData.homeP) G.knifeHome = { p: kn.userData.homeP.clone(), q: kn.userData.homeQ.clone() }; }
  else S.tool = true;
  step(0.8);     // the camera comes in over the deck and the tool to the hand, before anyone sees it
  await real(60);
  const m = document.querySelector(".bmsg"); if (m) { m.textContent = id === "edge-tracing" ? "Follow the glowing line with the knife" : "Run the tool along the glowing edge"; m.classList.add("on"); }
  veil.classList.add("gone"); setTimeout(() => veil.remove(), 500);
  window.__techReady = true; window.__techMs = Math.round(performance.now()); window.__techStage = G.stage;
}
