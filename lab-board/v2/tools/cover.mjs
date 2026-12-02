// Cover capture for the lab: shoot a piece's ?thumb page twice (white and black background), matte later in Python.
// usage: node cover.mjs <url> <outPrefix> <mode dom|gl> [W] [H] [waitMs]
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const [, , url, out, mode = 'dom', W = '900', H = '700', wait = '3000'] = process.argv;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = process.env.TEMP + '/lab-cover-prof-' + port;
mkdirSync(prof, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
  `--window-size=${W},${H}`, '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist',
  '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });

let id = 0; const pending = new Map(); let ws;
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
});
const evalJS = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
};

const BG = {
  dom: col => `(() => {
    let st = document.getElementById('__bg');
    if (!st) { st = document.createElement('style'); st.id = '__bg'; document.head.appendChild(st); }
    st.textContent = 'html,body,.stage{background:${col} !important; transition:none !important}';
    for (const el of [document.documentElement, document.body, document.querySelector('.stage')]) if (el) el.style.setProperty('--bg', '${col}', 'important');
    return 'ok';
  })()`,
  gl: col => `(async () => {
    const THREE = await import('three');
    const s = FC.scene;
    if (!window.__prep) {
      s.traverse(o => {
        if (!o.isMesh) return;
        const p = o.geometry.parameters || {};
        if (o.geometry.type === 'PlaneGeometry' && p.width === 3000 && p.height === 900) o.visible = false;   // wall
        if (o.geometry.type === 'BoxGeometry' && p.width === 3000) o.visible = false;                         // skirting
        if (o.geometry.type === 'PlaneGeometry' && p.width === 3000 && p.height === 3000)                      // floor: shadow only
          o.material = new THREE.ShadowMaterial({ opacity: .22 });
      });
      window.__prep = true;
    }
    s.background = new THREE.Color('${col}');
    return 'ok';
  })()`,
};

try {
  let ver;
  for (let i = 0; i < 60 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
  });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url });
  await sleep(+wait);
  await evalJS('document.fonts ? document.fonts.ready.then(() => 1) : 1');
  for (const [name, col] of [['w', '#ffffff'], ['b', '#000000']]) {
    console.log(name, await evalJS(BG[mode](col)));
    await sleep(700);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${out}-${name}.png`, Buffer.from(data, 'base64'));
  }
  console.log('done', out);
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
