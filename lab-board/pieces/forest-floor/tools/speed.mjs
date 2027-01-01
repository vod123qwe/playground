// Frames a second while a hand sweeps all the time, and how long the card works on one frame.  node tools/speed.mjs [w] [h] [dpr]
import { launchEdge, Tab, sleep } from '../../../../../lab-ds/tools/cdp.mjs';
const [W = 1920, H = 1080, dpr = 1] = process.argv.slice(2).map(Number), edge = await launchEdge({ extra: ['--enable-unsafe-webgpu', '--disable-gpu-vsync', '--disable-frame-rate-limit'].slice(0, process.env.FREE ? 3 : 1) });
try { const t = await Tab.openWindow(edge, 'about:blank', W, H); await t.viewport(W, H, dpr);
  for (const n of [9000, 6000, 4500, 3000, 6000, 9000]) { await t.goto(`http://localhost:8804/lab-board/pieces/forest-floor/?bare&leaves=${n}`); await t.until('window.__ready', 20000); await sleep(600);
    console.log(n, await t.eval(`(async () => { const { E } = __ff, g = [], d = []; __auto = true; await new Promise((r) => setTimeout(r, 500)); let last = performance.now(), t0 = last; while (last - t0 < 2500) { await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); d.push(now - last); last = now; g.push(E.gpuMs); } __auto = false; __ff.hand.down = __ff.hand.in = false; d.sort((a, b) => a - b); g.sort((a, b) => a - b); const q = (a, k) => +a[Math.floor(a.length * k)].toFixed(1);
      return JSON.stringify({ fps: +(d.length / 2.5).toFixed(1), ms: [q(d, .5), q(d, .95), q(d, .99)], card: [q(g, .5), q(g, .95)], size: [E.W, E.H], level: __ff.level, err: E.err }); })()`, { awaitPromise: true })); } if (t.errors.length) console.log(t.errors.join('\n').slice(0, 1500));
} finally { edge.kill(); } process.exit(0);
