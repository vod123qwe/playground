// A path traced still of a three.js piece that exposes window.FC (furniture configurator): the piece's own tracer, its own scene.
// usage: node render.mjs <url> <out.png> [W=800] [H=800] [samples=300] [timeoutS=600] [prepJS]
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const [, , url, out, W = '800', H = '800', SAMPLES = '300', TIMEOUT = '600', PREP = ''] = process.argv;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = process.env.TEMP + '/lab-render-prof-' + port;
mkdirSync(prof, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${W},${H}`,
  '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', 'about:blank'], { stdio: 'ignore' });

let id = 0, ws; const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJS = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
};
try {
  let ver;
  for (let i = 0; i < 60 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 2, mobile: false });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url });
  await sleep(6000);
  console.log('gpu', await evalJS(`(() => { const gl = FC.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })()`));
  if (PREP) console.log('prep', await evalJS(PREP));
  console.log('pt', await evalJS(`(() => { const S = FC.S(); S.pt = true; S.bounces = 6; FC.changed(); dispatchEvent(new Event('resize')); return 'on'; })()`));
  const t0 = Date.now();
  let n = 0;
  while ((Date.now() - t0) / 1000 < +TIMEOUT) {
    await sleep(3000);
    n = await evalJS('FC.pt.samples');
    process.stdout.write(`\r${Math.floor(n)} samples · ${Math.round((Date.now() - t0) / 1000)} s   `);
    if (n >= +SAMPLES) break;
  }
  console.log('');
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(data, 'base64'));
  console.log('done', out, Math.floor(n), 'samples');
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
