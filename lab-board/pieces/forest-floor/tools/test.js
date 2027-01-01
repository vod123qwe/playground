// Forest Floor, for checking only: draws frames without waiting for the screen (also in a hidden window) and sends pictures to a local receiver (python tools/receive.py <folder>).
//   await import('./tools/test.js'); const T = await ffTest(); await T.look({ sun: 5 }, 'name'); await T.sweep([[x, y], …], seconds, 'name')
window.ffTest = async (to = 'http://localhost:8871/') => {
  while (!window.__ready) await new Promise((r) => setTimeout(r, 100)); window.__halt = true;
  const { E, step } = window.__ff, post = (n) => new Promise((ok) => E.canvas.toBlob((b) => fetch(to + n + '.png', { method: 'POST', body: b }).then(() => ok(n)), 'image/png'));
  const T = { E, post, run: async (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { step(dt); if (i % 8 === 7 || n < 8) { await E.dev.queue.onSubmittedWorkDone(); await new Promise((r) => setTimeout(r)); } } },
    async look(o, n) { Object.assign(E.look, o); E.wake(true); await T.run(50); E.frame({ ...T.last(), post: true }); return post(n); }, last: () => window.__ff.last,
    async sweep(path, s, n, dt = 1 / 60) { const { hand } = window.__ff; hand.in = hand.down = true; hand.far = 99; hand.on = false; const m = Math.round(s / dt); for (let i = 0; i <= m; i++) { const k = i / m * (path.length - 1), a = Math.min(Math.floor(k), path.length - 2), b = k - a; hand.x = path[a][0] * (1 - b) + path[a + 1][0] * b; hand.y = path[a][1] * (1 - b) + path[a + 1][1] * b; step(dt); if (i % 8 === 7) await E.dev.queue.onSubmittedWorkDone(); if (n && i === m >> 1) await post(n); } hand.down = false; },
    async poses() { const d = E.dev, b = d.createBuffer({ size: E.n * 112, usage: 9 }), e = d.createCommandEncoder(); e.copyBufferToBuffer(E.phys.leaf, 0, b, 0, E.n * 112); d.queue.submit([e.finish()]); await b.mapAsync(1); const f = new Float32Array(b.getMappedRange().slice(0)); b.destroy(); return f; },
    async time(n = 60) { const ms = []; for (let i = 0; i < n; i++) { E.wake(); step(1 / 60); await E.dev.queue.onSubmittedWorkDone(); await new Promise((r) => setTimeout(r)); ms.push(E.gpuMs); } ms.sort((a, b) => a - b); return { mid: +ms[n >> 1].toFixed(2), p95: +ms[Math.floor(n * 0.95)].toFixed(2) }; } };
  T.sow = (x, z, age = 0) => { const p = E.flora.sow(x, z); E.wake(true); return p; }; T.grow = async (sec) => { await T.run(Math.round(sec * 60)); }; T.view = (o) => { Object.assign(window.__ff.want, o); for (const k in o) window.__ff.cam[k] = o[k] + 0.001; };
  return T;
};
