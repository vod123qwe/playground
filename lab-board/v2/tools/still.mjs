// One screenshot of a page at a given size (a piece's ?thumb still, to lay its live frame exactly on the board's cover).
// usage: node still.mjs <url> <out.png> [W=900] [H=700] [waitMs=2500] [dpr=1]   (env SETUP: JS run before the shot; AFTER: ms to wait after it; CLEAR=1: keep the shot see-through)
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const [, , url, OUT, W = '900', H = '700', WAIT = '2500', DPR = '1'] = process.argv;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500), prof = process.env.TEMP + '/lab-still-prof-' + port;
mkdirSync(prof, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist', '--enable-gpu', 'about:blank'], { stdio: 'ignore' });
let id = 0, ws; const pending = new Map();
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
try {
  let v; for (let i = 0; i < 60 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: +DPR, mobile: false });
  if (process.env.CLEAR) await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });   // (env CLEAR: a see-through shot, for a piece's &clear ground)
  await send('Page.navigate', { url }); await sleep(+WAIT);
  if (process.env.SETUP) { const r = await send('Runtime.evaluate', { expression: `(async () => { ${process.env.SETUP} })()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'SETUP failed'); await sleep(+(process.env.AFTER || 600)); }   // (env SETUP: JS run before the shot, e.g. a piece put in a given state)
  const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT, Buffer.from(data, 'base64'));
  console.log('ok', OUT);
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
