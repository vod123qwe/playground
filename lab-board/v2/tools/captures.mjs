// Checkpoints of a path traced piece (window.FC): the same view saved at 1, 50, 100, 500 and 1000 samples, ready to compare in the lab.
// usage: node captures.mjs <url> <outDir> [W=960] [H=640] [marks=1,50,100,500,1000] [timeoutS=400]
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const [, , url, outDir, W = '960', H = '640', MARKS = '1,50,100,500,1000', TIMEOUT = '400'] = process.argv;
const marks = MARKS.split(',').map(Number);
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500), prof = process.env.TEMP + '/lab-cap-prof-' + port;
mkdirSync(prof, { recursive: true }); mkdirSync(outDir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${W},${H}`,
  '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', 'about:blank'], { stdio: 'ignore' });
let id = 0, ws; const pending = new Map();
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const evalJS = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
try {
  let v; for (let i = 0; i < 60 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url }); await sleep(6000);
  // pure tracer frames (no fade from the preview), a watcher copies the canvas the moment each mark is passed
  await evalJS(`(() => { const S = FC.S(); Object.assign(FC.pt, { minSamples: 0, fadeDuration: 0, renderDelay: 0 }); S.pt = true; FC.changed(); dispatchEvent(new Event('resize'));
    window.__caps = {}; const want = ${JSON.stringify(marks)};
    const loop = () => { const n = FC.pt.samples; while (want.length && n >= want[0]) { const m = want.shift(); window.__caps[m] = { n: Math.floor(n), url: FC.renderer.domElement.toDataURL('image/webp', .84) }; } if (want.length) requestAnimationFrame(loop); };
    requestAnimationFrame(loop); return 'watching'; })()`);
  const t0 = Date.now();
  while ((Date.now() - t0) / 1000 < +TIMEOUT) {
    await sleep(2000);
    const got = await evalJS('Object.keys(window.__caps).length'), n = await evalJS('Math.floor(FC.pt.samples)');
    process.stdout.write(`\r${n} samples · ${got}/${marks.length} saved · ${Math.round((Date.now() - t0) / 1000)} s   `);
    if (got >= marks.length) break;
  }
  console.log('');
  const caps = await evalJS('window.__caps');
  for (const [m, c] of Object.entries(caps)) { writeFileSync(`${outDir}/trace-${m}.webp`, Buffer.from(c.url.split(',')[1], 'base64')); console.log('saved', m, 'at', c.n, 'samples'); }
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
