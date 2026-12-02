// A piece's motion shot at a steady frame rate, however slow the shooting is: the page's clock is stopped and moved on
// by exactly one frame before each shot (performance.now, Date.now and requestAnimationFrame are held by the shooter),
// so no frame is lost and every step is the same length. setTimeout and setInterval run on that clock too.
// usage: node steady.mjs <url> <outDir> [W=900] [H=700] [fps=30] [seconds=6] [dpr=1]   (env SETUP: JS run once the piece is ready)
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const [, , url, OUT, W = '900', H = '700', FPS = '30', SEC = '6', DPR = '1'] = process.argv;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500), prof = process.env.TEMP + '/lab-frames-prof-' + port;
mkdirSync(prof, { recursive: true }); mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
let id = 0, ws; const pending = new Map(), waiters = [];
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result && r.result.value; };
const once = name => new Promise(r => waiters.push({ name, r }));
try {
  let v; for (let i = 0; i < 60 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method) for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i].name === m.method) { waiters[i].r(m.params); waiters.splice(i, 1); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: +DPR, mobile: false });
  await send('Page.navigate', { url });
  await sleep(3000); await ev('document.fonts ? document.fonts.ready.then(() => 1) : 1');
  await ev('(async () => { for (let i = 0; i < 150 && !window.__ready; i++) await new Promise(r => setTimeout(r, 100)); return 1; })()');
  if (process.env.SETUP) await ev(`(async () => { ${process.env.SETUP} })()`);
  await sleep(800);
  const step = 1000 / +FPS, n = Math.round(+SEC * +FPS);
  // the page's clock and its frames are held here: each shot moves the clock on by one step and runs one frame
  // (CDP virtual time ran many frames per step at the same instant: a piece that counts frames then ran ten times too fast)
  await ev(`(() => { let T = performance.now(); const D0 = Date.now() - T, q = [], tm = new Map(); let tid = 1e6;
    performance.now = () => T; Date.now = () => D0 + T; window.requestAnimationFrame = f => { q.push(f); return q.length; };
    // timers on the same clock (a demo that steps with setTimeout keeps its pace with the frames)
    window.setTimeout = (f, ms = 0, ...a) => { const i = ++tid; tm.set(i, { at: T + (+ms || 0), f: () => f(...a) }); return i; };
    window.setInterval = (f, ms = 0, ...a) => { const i = ++tid, e = { at: T + Math.max(1, +ms || 0), f: () => { e.at += Math.max(1, +ms || 0); tm.set(i, e); f(...a); } }; tm.set(i, e); return i; };
    window.clearTimeout = window.clearInterval = i => tm.delete(i);
    const due = () => { for (;;) { let k = null, e = null; for (const [i, x] of tm) if (x.at <= T && (!e || x.at < e.at)) { k = i; e = x; } if (!e) return; tm.delete(k); try { e.f(); } catch (er) { console.error(er); } } };
    window.__adv = ms => { T += ms; due(); const fs = q.splice(0); for (const f of fs) { try { f(T); } catch (e) { console.error(e); } } }; return 1; })()`);
  if (process.env.SETUP2) await ev(`(() => { ${process.env.SETUP2} })()`);   // (run on the held clock: its timers keep the frames' pace)
  for (let k = 0; k < n; k++) {
    await ev(`window.__adv(${step}); 1`); await sleep(25);   // (the page's own setTimeout is held: the short wait is the shooter's)
    const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/raw_${k}.png`, Buffer.from(data, 'base64'));
    if (k % 30 === 0) process.stdout.write('.');
  }
  writeFileSync(`${OUT}/times.json`, JSON.stringify(Array.from({ length: n }, (_, k) => [k, k * step])));
  console.log('\nframes', n, 'at', FPS, 'fps');
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
