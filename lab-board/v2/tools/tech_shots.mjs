// A still of each technique's own stage (the popup's playground), for the row's picture on the Techniques page.
// usage: node tech_shots.mjs <boardUrl> <outDir> <project slug>   → <outDir>/<id>.png, one per technique of that project
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const [, , url, OUT, SLUG] = process.argv;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500), prof = process.env.TEMP + '/lab-shots-prof-' + port;
mkdirSync(prof, { recursive: true }); mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1440,900', '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', 'about:blank'], { stdio: 'ignore' });
let id = 0, ws; const pending = new Map();
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result && r.result.value; };
try {
  let v; for (let i = 0; i < 60 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url }); await sleep(3000);
  const ids = await ev(`ITEMS.find(x => x.slug === '${SLUG}').techniques.map(T => T.id)`);
  for (let k = 0; k < ids.length; k++) {
    await ev(`(() => { const it = ITEMS.find(x => x.slug === '${SLUG}'); if (!document.body.classList.contains('modal-open')) openPop(it, ${k}); else showTech(${k}); return 1; })()`);
    await ev(`(async () => { for (let i = 0; i < 100; i++) { const r = document.querySelector('#stage .readout span'); if (!r || !/Loading/.test(r.textContent)) break; await new Promise(r => setTimeout(r, 200)); } await new Promise(r => setTimeout(r, ${+(process.env.WAIT || 2500)})); return 1; })()`);
    const r = await ev(`(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 1 } });
    writeFileSync(`${OUT}/${ids[k]}.png`, Buffer.from(data, 'base64')); process.stdout.write(ids[k] + ' ');
  }
  console.log('\ndone');
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
