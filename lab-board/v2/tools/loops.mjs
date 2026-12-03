// A sketch's ?demo loop, shot frame by frame (with the time of each frame), for its hover preview on the lab board.
// usage: node loops.mjs <url> <outDir> [W=640] [H=480] [seconds=6]   (env SETUP: JS run once the piece is ready; env PRE: JS run before the page loads)
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const [, , url, OUT, W = '640', H = '480', SEC = '6'] = process.argv;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500), prof = process.env.TEMP + '/lab-frames-prof-' + port;
mkdirSync(prof, { recursive: true }); mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
let id = 0, ws; const pending = new Map();
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result && r.result.value; };
try {
  let v; for (let i = 0; i < 60 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: false });
  if (process.env.PRE) await send('Page.addScriptToEvaluateOnNewDocument', { source: process.env.PRE });   // (env PRE: JS run before the page's own, e.g. a locked piece opened: localStorage lab.unlock)
  await send('Page.navigate', { url });
  await sleep(2500); await ev('document.fonts ? document.fonts.ready.then(() => 1) : 1');
  await ev('(async () => { for (let i = 0; i < 100 && window.__ready === false; i++) await new Promise(r => setTimeout(r, 100)); return 1; })()');
  if (process.env.SETUP) await ev(`(async () => { ${process.env.SETUP} })()`);   // (a piece with no loop of its own: a few lines that play it)
  await sleep(600);
  const t0 = await ev('performance.now()'), log = [];
  for (let k = 0; k < 600; k++) {
    const tm = (await ev('performance.now()')) - t0; if (tm > +SEC * 1000) break;
    const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/raw_${k}.png`, Buffer.from(data, 'base64')); log.push([k, tm]);
  }
  writeFileSync(`${OUT}/times.json`, JSON.stringify(log)); console.log('frames', log.length, 'over', Math.round(log.at(-1)[1]), 'ms');
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
