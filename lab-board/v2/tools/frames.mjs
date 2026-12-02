// Frames for a project's hover, rendered from the real piece (no video recorded by hand): run again whenever the piece changes.
// usage: node frames.mjs <truck|bench|loop> <outDir>
//   truck: Skate Anatomy, the truck taken apart, the camera at 11 x 3 angles round it   (1000 x 1000, DPR 2)
//   bench: Skate Build, the piece's own head look at 11 x 3 pointer positions           (1700 x 1400, DPR 1)
//   loop:  Skate Tricks ?demo=1, one 5 s loop                                            (1300 x 1300, DPR 1)
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const [, , MODE, OUT] = process.argv;
const BASE = 'http://localhost:8804/lab-board/pieces/';
const CFG = {
  truck: { url: BASE + 'skate-anatomy/?debug=1', W: 1000, H: 1000, dpr: 2 },
  bench: { url: BASE + 'skate-build/?debug=1', W: 1700, H: 1400, dpr: 1 },
  loop: { url: BASE + 'skate-tricks/?demo=1', W: +(process.env.LOOPW || 1300), H: +(process.env.LOOPW || 1300), dpr: 1 },
  explode: { url: BASE + 'skate-explode/?thumb=1&debug=1', W: 1000, H: 1000, dpr: 2 },
}[MODE];
const NX = 11, NY = 3;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500), prof = process.env.TEMP + '/lab-frames-prof-' + port;
mkdirSync(prof, { recursive: true }); mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${CFG.W},${CFG.H}`, '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', 'about:blank'], { stdio: 'ignore' });
let id = 0, ws; const pending = new Map();
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: `(async () => { ${e} })()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
const shot = async name => { const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(data, 'base64')); };
const HIDE = `const st = document.createElement('style'); st.textContent = '.labback,.hold-ring{display:none!important}'; document.head.appendChild(st);
  for (const e of document.querySelectorAll('body *')) { if (e.tagName === 'CANVAS' || e.querySelector('canvas')) continue; const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'absolute') e.style.visibility = 'hidden'; }`;
try {
  let v; for (let i = 0; i < 60 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: CFG.W, height: CFG.H, deviceScaleFactor: CFG.dpr, mobile: false });
  await send('Page.navigate', { url: CFG.url });
  const W8 = 'const w = ms => new Promise(r => setTimeout(r, ms));';
  if (MODE === 'truck') {
    await sleep(6000);
    console.log(await ev(`${W8} const S = window.__skate, R = S.REAL, it = S.LIST.find(i => i.truck && /hanger/.test(i.key || '')); S.clickPart(it); await w(2000);
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Real')?.click(); await w(2500);
      const sl = document.querySelector('[aria-label="Take apart"]'); sl.focus(); for (let i = 0; i < 6; i++) { sl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await w(450); }
      R.setFinish('hanger', { color: '#b8352a', metal: .75, rough: .3 }); R.setFinish('baseplate', { color: '#d6b36a', metal: 1, rough: .24 }); R.setBushing('#e9a93a');
      R.setMood({ bg: '#16151a', key: '#ffe6c8', ki: 3.2, fill: '#9fb4e6', fi: .35 });
      let root = it.obj; while (root.parent) root = root.parent; root.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingSphere?.(); const r = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) : 0; if (r > 1.5 && o.material && o.material.color) o.material.color.set('#1b1a1f'); } });
      S.camG.half = .085; S.camG.el = .36; await w(5000); ${HIDE} window.__az0 = S.camG.az; window.__el0 = S.camG.el; return 'set';`));
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const nx = i / (NX - 1) * 2 - 1, ny = j / (NY - 1) * 2 - 1;
      await ev(`${W8} const S = window.__skate; S.camG.az = window.__az0 + ${nx} * .5; S.camG.el = window.__el0 + ${ny} * .18; await w(1600); return 1;`);
      await shot(`f_${j}_${i}`); process.stdout.write('.');
    }
  } else if (MODE === 'bench') {
    await sleep(22000);
    console.log(await ev(`${W8} for (let i = 0; i < 100 && !(window.__skateBuild && window.__skateBuild.active); i++) await w(200); const c = window.__skate.REAL.cam; c.fov = 36; c.updateProjectionMatrix(); await w(1500); ${HIDE} return 'set';`));
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const fx = i / (NX - 1), fy = j / (NY - 1);
      await ev(`${W8} const cv = document.querySelector('canvas'), r = cv.getBoundingClientRect(); for (let k = 0; k < 4; k++) { cv.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + ${fx} * r.width, clientY: r.top + ${fy} * r.height, pointerType: 'mouse', bubbles: true })); await w(500); } await w(1200); return 1;`);
      await shot(`f_${j}_${i}`); process.stdout.write('.');
    }
  } else if (MODE === 'explode') {   // the board coming apart in NE + 1 steps, one camera for all (the cover's close-up)
    console.log(await ev(`${W8} for (let i = 0; i < 150 && !window.__ready; i++) await w(100); await w(1500); const S = window.__skate; S.camG.half *= .55; S.camG.ty = (S.camG.ty || 0) + .02; await w(3000); window.__cam = { ...S.camG }; return 'set';`));
    const NE = +(process.env.NE || 48);   // (steps: 48 for a hover that plays at about 45 a second)
    for (let k = 0; k <= NE; k++) {
      await ev(`${W8} const S = window.__skate; for (let i = 0; i < 30; i++) { S.view.goalExplode = S.view.explode = ${k / NE}; Object.assign(S.camG, window.__cam); await w(40); } await w(500); return 1;`);
      await shot(`e_${k}`); process.stdout.write('.');
    }
  } else {
    await ev(`${W8} for (let i = 0; i < 300 && !window.__ready; i++) await w(50); window.__t0 = performance.now(); return 1;`);
    const log = [];
    for (let k = 0; k < 2000; k++) { const tm = await ev('return performance.now() - window.__t0;'); if (tm > +(process.env.LOOPMS || 5200)) break; await shot(`raw_${k}`); log.push([k, tm]); }
    writeFileSync(`${OUT}/times.json`, JSON.stringify(log));
  }
  console.log('\ndone', MODE);
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
