// Forest Floor, for checking only: digging and filling with real pointer events, and the sums of soil. Needs tools/test.js first.
//   await import('./tools/dig.js'); const G = ffDig(T); await G.use('dig'); await G.hold([0, -0.4], 1.5); await G.path([[-1, 0], [1, 0]], 2); G.sum()
window.ffDig = (T) => {
  const E = T.E, cv = E.canvas, Y = E.earth, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; cv.setPointerCapture = () => {};
  const scr = ([x, z]) => { const v = E.v, p = [x, E.at(Y.ground0, x, z) + 0.12, z], d = p.map((a, i) => a - v.eye[i]), w = dot(d, v.f), r = cv.getBoundingClientRect(); return [r.left + (dot(d, v.r) / w / v.tx + 1) / 2 * r.width, r.top + (1 - dot(d, v.u) / w / v.ty) / 2 * r.height]; };
  const pe = (t, [x, y]) => cv.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, buttons: t === 'pointerup' ? 0 : 1, bubbles: true, isPrimary: true }));
  const G = { scr, pe, use: async (t) => { document.querySelector(`#tool [data-v=${t}]`).click(); await T.run(1); }, hold: async (p, s) => { pe('pointermove', scr(p)); pe('pointerdown', scr(p)); await T.run(Math.round(s * 60)); pe('pointerup', scr(p)); },
    path: async (list, s) => { const at = (k) => { const a = Math.min(list.length - 2, Math.floor(k)), b = k - a; return [0, 1].map((i) => list[a][i] * (1 - b) + list[a + 1][i] * b); }, n = Math.round(s * 60); pe('pointermove', scr(list[0])); pe('pointerdown', scr(list[0])); for (let i = 1; i <= n; i++) { pe('pointermove', scr(at(i / n * (list.length - 1)))); await T.run(1); } pe('pointerup', scr(list[list.length - 1])); },
    away: () => { pe('pointerleave', [0, 0]); }, clear: async (s = 2.5) => { await G.use('sweep'); const P = []; for (let i = 0; i <= 8; i++) P.push([i % 2 ? 2.2 : -2.2, 0.9 - i * 0.28]); await G.path(P, s); G.away(); await T.run(60); },
    sum: () => ({ off: +Y.balance.toFixed(5), poured: +Y.poured.toFixed(3), deepest: +Y.S.reduce((a, v) => Math.min(a, v), 0).toFixed(2), highest: +Y.L.reduce((a, v) => Math.max(a, v), 0).toFixed(2), flying: Y.flying, lying: Y.p.st.reduce((a, v) => a + (v === 2), 0), pebbles: Y.hidden.filter((h) => h.on >= 0).length, roots: Y.roots.filter((r) => r.seen).length, offRoots: Y.roots.filter((r) => r.free).length, bad: Y.H.reduce((a, v) => a + !Number.isFinite(v), 0), busy: Y.busy, moving: Y.moving }) };
  return G;
};
