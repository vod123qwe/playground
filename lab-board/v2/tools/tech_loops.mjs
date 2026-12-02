// A short loop of each technique at work, for the row's preview on the Techniques page: the real popup stage, a small
// scripted demo (a drag, a slider, a click) played in real time and recorded with the page's screencast.
// usage: node tech_loops.mjs <boardUrl> <outDir> [ids…]   → <outDir>/<id>/f_<n>.jpg + log.json; then tech_pack.py makes the mp4
import { spawn, execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const [, , url, OUT, ...ONLY] = process.argv;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500), prof = process.env.TEMP + '/lab-loops-prof-' + port;
mkdirSync(prof, { recursive: true }); mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1440,900', '--hide-scrollbars', '--no-first-run', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', 'about:blank'], { stdio: 'ignore' });
let id = 0, ws, onFrame = null; const pending = new Map();
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result && r.result.value; };

// in the page: helpers, a drawn cursor (so a drag reads as a hand at work), and one demo per technique
const LIB = `(() => {
  const raf = () => new Promise(r => requestAnimationFrame(r)), wait = ms => new Promise(r => setTimeout(r, ms));
  const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const tween = async (ms, f) => { const t0 = performance.now(); for (;;) { const k = Math.min(1, (performance.now() - t0) / ms); f(ease(k)); if (k >= 1) break; await raf(); } };
  const inp = name => [...document.querySelectorAll('#ctrls .sl')].find(l => l.querySelector('b').textContent === name).querySelector('input');
  const slide = (name, to, ms) => { const i = inp(name), a = +i.value; return tween(ms, e => { i.value = a + (to - a) * e; i.dispatchEvent(new Event('input', { bubbles: true })); }); };
  let cur = document.getElementById('__cur');
  if (!cur) { cur = document.createElement('div'); cur.id = '__cur'; cur.style.cssText = 'position:fixed;left:0;top:0;z-index:99;width:28px;height:28px;pointer-events:none;opacity:0;transition:opacity .2s;background:no-repeat center/contain url("data:image/svg+xml,' + encodeURIComponent(getComputedStyle(document.documentElement).getPropertyValue('--arrow').match(/url\\("data:image\\/svg\\+xml,(.*)"\\)/)?.[1] ? decodeURIComponent(getComputedStyle(document.documentElement).getPropertyValue('--arrow').match(/url\\("data:image\\/svg\\+xml,(.*)"\\)/)[1]) : '') + '")'; document.body.appendChild(cur); }
  const at = (x, y) => { cur.style.transform = 'translate(' + (x - 5) + 'px,' + (y - 3) + 'px)'; };
  const show = v => cur.style.opacity = v ? 1 : 0;
  const pe = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: type === 'pointerup' ? 0 : 1 }));
  const st = () => document.getElementById('stage').getBoundingClientRect();
  window.__D = {
    async snap() {
      const tr = document.querySelector('#stage .track'), R = () => tr.getBoundingClientRect(), X = cm => R().left + (cm - 100) / 200 * R().width, Y = () => R().top + R().height / 2;
      const drag = async (a, b, ms) => { at(X(a), Y()); pe(tr, 'pointerdown', X(a), Y()); await tween(ms, e => { const x = X(a + (b - a) * e); at(x, Y()); pe(tr, 'pointermove', x, Y()); }); pe(tr, 'pointerup', X(b), Y()); };
      at(X(120), Y()); show(1); await wait(500); await drag(120, 233, 1300); await wait(900); await drag(230, 120, 1200); await wait(800);
    },
    async quiet() {
      const s = st(), P = [s.left + s.width * .68, s.top + s.height * .72]; at(...P); show(1);
      const el = document.querySelector('#stage .pg-quiet'); await wait(500);   // (the stage's own listener is on the inner box: events bubble up, not down)
      await tween(1400, e => { const a = e * Math.PI * 2, x = P[0] - Math.sin(a) * s.width * .22, y = P[1] - Math.sin(a / 2) * s.height * .3; at(x, y); pe(el, 'pointermove', x, y); });
      await wait(1400 + 600 + 400);
    },
    async grain() { for (const k of ['honey', 'smoked', 'dark', 'white', 'natural']) { await wait(800); document.querySelector('#ctrls .swatches [data-k="' + k + '"]').click(); } await wait(800); },
    async frame() { const w0 = +inp('Width').value; await wait(400); await slide('Width', 280, 1300); await wait(500); await slide('Width', 140, 1500); await wait(500); await slide('Width', w0, 1100); await wait(900); },
    async export() { const w0 = +inp('Width').value; await wait(400); await slide('Width', 270, 1200); await wait(500); await slide('Width', 150, 1400); await wait(500); await slide('Width', w0, 1000); await wait(700); },
    async peek() { const b = v => document.querySelector('#ctrls .seg [data-v="' + v + '"]'); await wait(1300); b(1).click(); await wait(1300); b(2).click(); await wait(1300); b(0).click(); await wait(1300); },
    async trace() {   // turn it by hand: a quick preview while it moves, the clean picture once it rests
      const W = document.querySelector('#stage .live iframe').contentWindow, c = W.FC.renderer.domElement, s = st(), x0 = s.left + s.width * .5, y0 = s.top + s.height * .55;
      const fr = document.querySelector('#stage .live iframe').getBoundingClientRect();
      const go = (type, x, y) => c.dispatchEvent(new W.PointerEvent(type, { bubbles: true, cancelable: true, clientX: x - fr.left, clientY: y - fr.top, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
      at(x0, y0); show(1); await wait(700);
      go('pointerdown', x0, y0);
      await tween(900, e => { const x = x0 + e * 140; at(x, y0); go('pointermove', x, y0); });
      await tween(900, e => { const x = x0 + 140 - e * 140; at(x, y0); go('pointermove', x, y0); });
      go('pointerup', x0, y0); W.dispatchEvent(new W.PointerEvent('pointerup', { pointerId: 1 })); W.document.dispatchEvent(new W.PointerEvent('pointerup', { pointerId: 1 }));
      await wait(3200);
    },
  };
  window.__pre = {   // the state each loop starts from (and comes back to)
    async quiet() { const i = inp('Wait'); i.value = 1.4; i.dispatchEvent(new Event('input', { bubbles: true })); await wait(2600); },
    async trace() { for (let i = 0; i < 80; i++) { const W = document.querySelector('#stage .live iframe')?.contentWindow; if (W && W.FC && W.FC.pt.samples > 120) break; await wait(150); } },
  };
  return 1;
})()`;

try {
  let v; for (let i = 0; i < 60 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method === 'Page.screencastFrame') { send('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {}); onFrame && onFrame(m.params); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url }); await sleep(3000);
  const SLUG = 'furniture-configurator';
  const ids = await ev(`ITEMS.find(x => x.slug === '${SLUG}').techniques.map(T => T.id)`);
  for (let k = 0; k < ids.length; k++) {
    if (ONLY.length && !ONLY.includes(ids[k])) continue;
    const dir = `${OUT}/${ids[k]}`; mkdirSync(dir, { recursive: true });
    await ev(`(() => { const it = ITEMS.find(x => x.slug === '${SLUG}'); if (!document.body.classList.contains('modal-open')) openPop(it, ${k}); else showTech(${k}); return 1; })()`);
    await ev(`(async () => { for (let i = 0; i < 100; i++) { const r = document.querySelector('#stage .readout span'); if (!r || !/Loading/.test(r.textContent)) break; await new Promise(r => setTimeout(r, 200)); } await new Promise(r => setTimeout(r, 6000)); return 1; })()`);
    await ev(`(() => { let s = document.getElementById('__rec'); if (!s) { s = document.createElement('style'); s.id = '__rec'; document.head.appendChild(s); } s.textContent = '#stage .pg-hint, #stage .strip{visibility:hidden}'; return 1; })()`);
    await ev(LIB);
    await ev(`(async () => { if (__pre['${ids[k]}']) await __pre['${ids[k]}'](); return 1; })()`);
    const rect = await ev(`(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`);
    const frames = []; let n = 0;
    onFrame = p => { const f = `f_${n++}.jpg`; writeFileSync(`${dir}/${f}`, Buffer.from(p.data, 'base64')); frames.push([f, p.metadata.timestamp]); };
    await send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
    await sleep(600);
    const t0 = Date.now() / 1000; await ev(`(async () => { await __D['${ids[k]}'](); return 1; })()`); const t1 = Date.now() / 1000;
    await sleep(300); await send('Page.stopScreencast'); onFrame = null;
    await ev(`(() => { const c = document.getElementById('__cur'); if (c) c.style.opacity = 0; return 1; })()`);
    writeFileSync(`${dir}/log.json`, JSON.stringify({ frames, t0, t1, rect }));
    process.stdout.write(`${ids[k]} ${frames.length} frames over ${(t1 - t0).toFixed(1)} s\n`);
  }
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {} process.exit(); }
