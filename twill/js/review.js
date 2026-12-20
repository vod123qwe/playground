// Komentarze na storybooku i ekranach próbnych. Doklejane przez tools/serve.mjs, więc działa tylko na tym komputerze.
// Jarek: C = komentuj, klik w miejsce; ← → = następny do sprawdzenia; Z = zamknij; Esc = wyjdź. Claude: node tools/comments.mjs
(function () {
  const me = document.currentScript, APP = me.dataset.app, WHO = me.dataset.who || 'Jarek', D = DSC, { h } = D, root = document.documentElement, inner = window !== top && (() => { try { return !!top.TwillReview || top.location.host === location.host; } catch { return false; } })();
  const API = '/api/comments', S = { rev: -1, items: [], mode: false, cur: null, walk: false }, ST = D.COMMENT_STATES, mine = (x) => x.status === 'review' || x.status === 'answer', calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const route = () => location.hash.replace(/^#\/?/, '') || (APP === 'storybook' ? 'overview' : 'start'), base = (r) => (APP === 'storybook' ? r.split('/').slice(0, r.startsWith('c/') ? 2 : 1).join('/') : r), here = (x) => x.app === APP && base(x.route) === base(route());
  const layer = h('div', { class: 'rv', 'data-review': '' }), box = h('div', { class: 'rv__box', 'data-review': '' }), pop = h('div', { class: 'rv__t', 'data-review': '' }); document.body.append(layer, box, pop); const pins = new Map();
  const toast = (o) => { const w = inner ? top : window; w.DSC.toast(o, w.document.querySelector('.toast-host')); };
  const api = async (q) => { try { const r = await fetch(API, q ? { method: 'POST', body: JSON.stringify({ who: WHO, app: APP, ...q }) } : undefined), j = await r.json(); if (j.error) throw new Error(j.error); return j; } catch (e) { toast({ variant: 'danger', title: 'Komentarz się nie zapisał', text: 'Treść została w polu. Sprawdź, czy serwer działa.' }); return null; } };
  // dyktowanie: serwer nagrywa z mikrofonu tego komputera i odsyła tekst na bieżąco
  const ask = (q) => fetch('/api/dictate', { method: 'POST', body: JSON.stringify(q) });
  const mic = {
    async start(cb) { const r = await ask({ op: 'start' }); if (!r.headers.get('content-type').includes('ndjson')) throw new Error((await r.json()).error || 'błąd'); const rd = r.body.getReader(), dec = new TextDecoder(); let rest = '', last = ''; for (;;) { const { value, done } = await rd.read(); if (done) return last; rest += dec.decode(value, { stream: true }); const L = rest.split('\n'); rest = L.pop(); for (const l of L) { if (!l) continue; const m = JSON.parse(l); if (m.level !== undefined) cb.onLevel(m.level); else if (m.state) cb.onState(m.state); else if (m.text !== undefined) cb.onText(last = m.text); else if (m.final !== undefined) return m.final; else if (m.error) throw new Error(m.error); } } },
    stop: () => ask({ op: 'stop' }), cancel: () => ask({ op: 'cancel' }),
  }, micErr = (e) => toast({ variant: 'danger', title: 'Nie udało się nagrać', text: /mikrofon/.test(e.message) ? 'Wybierz inny mikrofon: Komentarze, Mikrofon' : 'Spróbuj jeszcze raz za chwilę' });
  async function pickMic() { const { mics, mic: now } = await ask({ op: 'mics' }).then((r) => r.json()); if (!mics.length) return toast({ title: 'Nie widzę żadnego mikrofonu' }); let v = mics.includes(now) ? now : mics[0]; const g = D.optionGroup({ layout: 'list', label: '', value: v, options: mics.map((m) => ({ value: m, title: m.replace(/^Microphone \((.*)\)$/, '$1') })), onChange: (x) => { v = x; } }); g.setAttribute('aria-label', 'Mikrofon'); D.dialog({ title: 'Mikrofon do dyktowania', content: h('div', { 'data-review': '' }, g), action: 'Wybierz', secondary: 'Anuluj', onAction: () => { ask({ op: 'mic', mic: v }); toast({ variant: 'success', icon: 'mic', title: 'Mikrofon wybrany' }); } }).open(); }
  async function pull(force) { let d; try { d = await fetch(`${API}?rev=${force ? -1 : S.rev}`).then((r) => r.json()); } catch { return; } if (d.same) return; S.rev = d.rev; S.items = d.items; draw(); if (window.TwillReview.onChange) window.TwillReview.onChange(); }

  // ---------- miejsce: ścieżka do elementu + położenie w nim w procentach. Gdy element zniknie, ratuje tekst, a potem położenie na stronie ----------
  const main = () => document.querySelector(APP === 'storybook' ? '#page' : '#app') || document.body;
  const SKIP = '[data-review], .rv, .rv__t, .rv__bar, script, style';
  const pathOf = (el) => { const out = []; while (el && el !== document.body) { if (el.id && !/\d{2,}|^(sh|ci|acc|fd|qs)/.test(el.id)) { out.unshift('#' + CSS.escape(el.id)); break; } const t = el.tagName.toLowerCase(), sib = [...el.parentElement.children].filter((x) => x.tagName === el.tagName); out.unshift(sib.length > 1 ? `${t}:nth-of-type(${sib.indexOf(el) + 1})` : t); el = el.parentElement; } return out.join(' > '); };
  const words = (el) => (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80), nameOf = (el) => { const x = el.closest('[class*="ds-"]'); return x ? '.' + [...x.classList].find((c) => c.startsWith('ds-')) : el.tagName.toLowerCase(); };
  // svg i puste ozdoby nie są dobrym miejscem na komentarz: bierzemy najbliższy element, który coś znaczy
  const good = (el) => { while (el && el !== document.body && (el.closest('svg') || el.getBoundingClientRect().width < 12 || el.getBoundingClientRect().height < 12)) el = el.closest('svg') ? el.closest('svg').parentElement : el.parentElement; return el; };
  function find(x) {
    const a = x.at; let el = null; try { el = a.path && document.querySelector(a.path); } catch {} const ok = (e) => e && e.getClientRects().length;
    if (ok(el) && (!a.text || words(el).slice(0, 24) === a.text.slice(0, 24) || !a.strict)) return el; if (a.text) { const c = [...main().querySelectorAll(a.cls || '*')].filter((e) => ok(e) && words(e) === a.text); if (c.length) return c[0]; } return ok(el) ? el : null;
  }
  const section = (el) => { const all = [...main().querySelectorAll('h1, h2, h3')].filter((t) => t.compareDocumentPosition(el) & 4 || t === el); return all.length ? all.pop().innerText.trim() : ''; };

  // ---------- pinezki ----------
  const spot = (x) => { const el = find(x); if (!el) return null; const r = el.getBoundingClientRect(); return { el, x: r.left + r.width * x.at.x, y: r.top + r.height * x.at.y }; };
  function place() {
    const seen = new Set(); for (const x of S.items) { if (!here(x) || (x.status === 'closed' && x.id !== S.cur)) continue; const p = spot(x); let b = pins.get(x.id); if (!b) { b = D.commentPin({ onClick: () => (S.cur === x.id && pop.hasAttribute('data-open') ? shut() : open(x.id)) }); pins.set(x.id, b); layer.append(b); } seen.add(x.id); b.set({ n: x.n, state: x.status, active: x.id === S.cur });
      const el = p && p.el, clipped = el && (() => { const s = el.closest('.app__main, .ds-shell__main, .ds-sheet__body'); if (!s) return false; const r = s.getBoundingClientRect(); return p.y < r.top || p.y > r.bottom + 4; })(); b.hidden = !p || clipped || (!S.mode && !S.walk && x.id !== S.cur && !mine(x) && !S.show); if (p) { b.style.left = Math.max(8, p.x) + scrollX + 'px'; b.style.top = p.y + scrollY + 'px'; } }
    pins.forEach((b, id) => { if (!seen.has(id)) { b.remove(); pins.delete(id); } }); if (S.cur && pop.hasAttribute('data-open')) put();
  }
  function draw() { place(); const x = S.items.find((y) => y.id === S.cur); if (x && S.th) S.th.set({ state: x.status, msgs: x.msgs }); bar(); }
  let last = ''; const tick = () => { const k = [scrollX, scrollY, innerWidth, innerHeight, document.body.scrollHeight, ...[...document.querySelectorAll('.app__main, .ds-shell__main, .ds-sheet__body')].map((e) => e.scrollTop)].join(); if (k !== last || pop.hasAttribute('data-open')) { last = k; place(); } }; setInterval(tick, 250); addEventListener('scroll', () => requestAnimationFrame(place), { passive: true, capture: true }); addEventListener('resize', () => requestAnimationFrame(place)); addEventListener('hashchange', () => { hush(); setTimeout(place, 60); setTimeout(place, 500); });

  // ---------- wątek ----------
  function put() { const w = pop.offsetWidth, hh = pop.offsetHeight, x = S.items.find((y) => y.id === S.cur), p = x ? spot(x) : S.at && { x: S.at.px, y: S.at.py }; if (!p || (x && p.y < -40) || (x && p.y > innerHeight + 40)) { pop.style.left = (innerWidth - w) / 2 + 'px'; pop.style.top = Math.max(12, innerHeight - hh - 96) + 'px'; return; } const left = p.x + 40 + w < innerWidth - 12 ? p.x + 40 : p.x - w - 16 > 12 ? p.x - w - 16 : Math.max(12, (innerWidth - w) / 2), top = Math.min(Math.max(12, left === (innerWidth - w) / 2 ? p.y + 16 : p.y - 28), innerHeight - hh - (S.walk ? 92 : 12)); pop.style.left = left + 'px'; pop.style.top = Math.max(12, top) + 'px'; }
  const lit = (el) => { if (!el) { box.removeAttribute('data-on'); return; } const r = el.getBoundingClientRect(); Object.assign(box.style, { left: r.left - 3 + 'px', top: r.top - 3 + 'px', width: r.width + 6 + 'px', height: r.height + 6 + 'px' }); box.dataset.on = ''; };
  function mount(th, note) { S.th = th; ask({ op: 'warm' }).catch(() => {}); pop.replaceChildren(...(note ? [h('div', { class: 'rv__lost' }, D.message({ variant: 'warning', size: 'sm', text: note }))] : []), th); put(); void pop.offsetWidth; pop.dataset.open = ''; }
  function hush() { if (S.th) S.th.hush(); if (pop.contains(document.activeElement)) document.activeElement.blur(); pop.removeAttribute('data-open'); S.cur = null; S.th = null; S.at = null; lit(null); }
  function shut() { hush(); S.show = null; place(); }
  function open(id, focus) {
    const x = S.items.find((y) => y.id === id); if (!x) return; mode(false); S.cur = id; const p = spot(x); if (p) { p.el.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); }
    const th = D.commentThread({ mic, onMicError: micErr, n: x.n, state: x.status, msgs: x.msgs, onClose: shut, onResolve: (v) => resolve(x, v), onSend: async (text) => { const r = await api({ op: 'reply', id, text, status: 'open' }); if (r) await pull(true); else back(th, text); }, actions: [{ label: 'Edytuj pierwszy wpis', icon: 'edit', onPick: () => edit(x) }, '-', { label: 'Usuń', icon: 'trash', danger: true, onPick: async () => { if (!(await api({ op: 'trash', id }))) return; shut(); await pull(true); toast({ icon: 'trash', ring: 'undo', title: 'Usunięto komentarz', text: x.msgs[0].text.slice(0, 60), actions: [{ label: 'Cofnij', onClick: async () => { await api({ op: 'restore', id }); pull(true); } }] }); } }] });
    mount(th, p ? null : 'Tego miejsca już tu nie ma albo jest schowane. Uwaga dotyczyła: ' + (x.ctx.text || x.ctx.part || 'tej strony')); place(); setTimeout(() => { if (S.cur !== id) return; const q = spot(x); q && lit(q.el); put(); setTimeout(() => S.cur === id && lit(null), 1400); }, calm() ? 0 : 420); if (focus) { window.focus(); th.focus(); }
  }
  const back = (th, text) => { const t = th.querySelector('textarea'); t.value = text; t.dispatchEvent(new Event('input', { bubbles: true })); };
  function edit(x) { const t = D.textArea({ label: 'Treść', value: x.msgs[0].text, rows: 3 }), d = D.dialog({ title: 'Edytuj komentarz', content: h('div', { 'data-review': '' }, t), action: 'Zapisz', secondary: 'Anuluj', onAction: () => { const v = t.querySelector('textarea').value.trim(); if (!v) return false; api({ op: 'edit', id: x.id, i: 0, text: v }).then(() => pull(true)); } }); t.style.width = '100%'; d.open(); }
  async function resolve(x, v) { if (!(await api({ op: 'status', id: x.id, status: v ? 'closed' : 'open' }))) return; await pull(true); if (v) { const b = boss(); if (b.S.walk) b.next(1, x); else shut(); toast({ variant: 'success', key: 'rv-closed', title: 'Zamknięty', text: '#' + x.n, actions: [{ label: 'Cofnij', onClick: async () => { await api({ op: 'status', id: x.id, status: x.status }); pull(true); } }] }); } }

  // ---------- dodawanie ----------
  function mode(v) { if (S.mode === v) return; S.mode = v; root.toggleAttribute('data-commenting', v); if (!v && !S.cur) lit(null); if (v) { hush(); } place(); bar(); const o = other(); if (o && o.S.mode !== v) o.mode(v); }
  const under = (e) => { const el = document.elementsFromPoint(e.clientX, e.clientY).find((x) => !x.closest(SKIP)); return el && good(el); };
  const own = (e) => e.target.closest && e.target.closest('[data-review], .rv__bar, .rv__btn');
  addEventListener('pointermove', (e) => { if (!S.mode) return; if (own(e)) { lit(null); return; } const el = under(e); if (el && el !== S.hot) { S.hot = el; lit(el); } else if (!el) lit(null); }, true); document.addEventListener('mouseleave', () => S.mode && lit(null));
  // w trybie komentowania klik nie rusza strony: otwarte menu i okna zostają na miejscu i też da się je skomentować
  ['pointerdown', 'mousedown', 'touchstart', 'mouseup', 'pointerup'].forEach((t) => addEventListener(t, (e) => { if (S.mode && !own(e)) { e.stopImmediatePropagation(); if (t !== 'touchstart') e.preventDefault(); } }, { capture: true, passive: false }));
  addEventListener('click', (e) => { if (!S.mode || own(e)) return; e.preventDefault(); e.stopImmediatePropagation(); const el = under(e); if (el) draft(el, e.clientX, e.clientY); }, true);
  function draft(el, px, py) {
    const r = el.getBoundingClientRect(), at = { path: pathOf(el), text: words(el), cls: nameOf(el).startsWith('.') && el.matches(nameOf(el)) ? nameOf(el) : el.tagName.toLowerCase(), x: +((px - r.left) / r.width).toFixed(4), y: +((py - r.top) / r.height).toFixed(4) }, code = APP === 'storybook' && document.querySelector('.pg .code, .pg pre');
    const ctx = { part: nameOf(el), text: at.text, section: section(el), width: innerWidth, theme: root.dataset.theme, type: root.dataset.type, code: code && /^c\//.test(route()) ? code.innerText.slice(0, 600) : undefined, surface: (el.closest('.ds-sheet') || {}).ariaLabel || ((el.closest('.ds-sheet') || { querySelector: () => null }).querySelector('.ds-sheet__t') || {}).textContent }; mode(false); S.at = { px, py }; lit(el);
    const th = D.commentThread({ mic, onMicError: micErr, onClose: shut, onSend: async (text) => { const j = await api({ op: 'add', route: route(), at, ctx, text }); if (!j) return back(th, text); await pull(true); shut(); S.show = true; place(); setTimeout(() => { S.show = null; place(); }, 4000); toast({ variant: 'success', key: 'rv-add', title: `Dodano komentarz #${j.item.n}`, text: 'Napisz do Claude „zrób review komentarzy”, gdy skończysz' }); } }); mount(th); window.focus(); th.focus();
  }

  // ---------- przegląd ----------
  const other = () => { if (inner) return top.TwillReview; const f = document.querySelector('iframe.scr__f'); try { return f && f.contentWindow.TwillReview; } catch { return null; } }, boss = () => (inner && top.TwillReview) || window.TwillReview;
  const queue = () => { const L = S.items.filter(mine); return (L.length ? L : S.items.filter((x) => x.status === 'open')).sort((a, b) => a.app.localeCompare(b.app) || a.route.localeCompare(b.route) || a.n - b.n); };
  let btn, cnt, B, lab, done; function bar() {
    if (inner || !btn) return; const n = S.items.filter(mine).length; cnt.set(n); btn.title = n ? `Do sprawdzenia: ${n}` : ''; if (S.mode) { lab.textContent = 'Kliknij miejsce, które chcesz skomentować'; B.dataset.k = 'add'; } else if (S.walk) { const L = queue(), i = L.findIndex((x) => x.id === S.at2); lab.textContent = L.length ? `${Math.max(0, i) + 1} z ${L.length}` : 'Wszystko sprawdzone'; B.dataset.k = L.length ? 'walk' : 'empty'; const x = L[i]; done.hidden = !x || !mine(x); }
    B.querySelectorAll('[data-for]').forEach((e) => (e.hidden = !e.dataset.for.split(' ').includes(B.dataset.k))); B.toggle(S.mode || S.walk);
  }
  function next(d = 1, from) {
    S.walk = true; const L = queue(); if (!L.length) { shut(); bar(); const o = other(); o && o.shut(); return; } let i = L.findIndex((x) => x.id === S.at2); if (i < 0) { i = from ? L.findIndex((x) => x.app > from.app || (x.app === from.app && (x.route > from.route || (x.route === from.route && x.n > from.n)))) : 0; if (i < 0) i = 0; } else i = (i + d + L.length) % L.length; jump(L[i]);
  }
  function jump(x) {
    S.at2 = x.id; bar(); const o = other();
    if (x.app === APP) { o && o.shut(); const go = () => open(x.id); if (base(route()) !== base(x.route) || route() !== x.route) { location.hash = '#/' + x.route; setTimeout(go, 550); } else go(); return; }
    // komentarz na ekranach próbnych: otwórz stronę Ekrany i pokaż go w środku
    shut(); const inside = (k = 0) => { const q = other(), f = document.querySelector('iframe.scr__f'); if (!q || !q.S.items.some((y) => y.id === x.id)) { if (k < 60) setTimeout(() => inside(k + 1), 100); return; } f.scrollIntoView({ block: 'center' }); q.S.walk = false; if (f.contentWindow.location.hash !== '#/' + x.route) { f.contentWindow.location.hash = '#/' + x.route; setTimeout(() => q.open(x.id), 900); } else q.open(x.id); }; if (route() !== 'screens') location.hash = '#/screens'; inside();
  }
  function stop() { S.walk = false; mode(false); shut(); const o = other(); o && o.shut(); bar(); }
  function list() {
    const G = [['Do sprawdzenia', S.items.filter((x) => x.status === 'review')], ['Odpowiedzi', S.items.filter((x) => x.status === 'answer')], ['Czekają na Claude', S.items.filter((x) => x.status === 'open')], ['Zamknięte', S.items.filter((x) => x.status === 'closed').reverse().slice(0, 30)]].filter((g) => g[1].length);
    const p = D.sidePanel({ title: 'Komentarze', content: G.length ? h('div', { 'data-review': '', style: 'display:grid;gap:var(--space-6)' }, ...G.map(([t, L]) => h('div', { class: 'rv__list' }, D.sectionHeader({ size: 'quiet', title: t, count: L.length }), ...L.map((x) => h('button', { class: 'rv__item', type: 'button', onclick: () => { p.close(); S.walk = mine(x); setTimeout(() => jump(x), 180); } }, D.commentPin({ n: x.n, state: x.status }), h('span', {}, x.msgs[x.msgs.length - 1].text), h('small', {}, (x.app === 'storybook' ? '' : x.app + ', ') + (x.ctx.section || x.route))))))) : D.emptyState({ layout: 'stacked', icon: 'comment', title: 'Nie ma jeszcze komentarzy', text: 'Naciśnij C i kliknij w miejsce, które chcesz zmienić' }) }); p.open();
  }
  const typing = (e) => { const t = e.target; return t && t.matches && (t.matches('input:not([type=checkbox], [type=radio]), textarea, select') || t.isContentEditable); };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const b = boss(); if (e.key === 'Escape' && (S.mode || S.cur || S.at || b.S.walk)) { if (S.mode) b.mode(false); else if (S.cur || S.at) { if (!(S.th && S.th.draft())) { shut(); b.S.walk && b.stop(); } } else b.stop(); e.stopPropagation(); return; } if (typing(e)) return;
    if (e.key.toLowerCase() === 'c') { e.preventDefault(); e.stopPropagation(); b.mode(!S.mode); } else if (b.S.walk && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); e.stopPropagation(); b.next(e.key === 'ArrowRight' ? 1 : -1); } else if (b.S.walk && e.key.toLowerCase() === 'z') { const x = b.S.items.find((y) => y.id === b.S.at2); if (x && mine(x)) { e.preventDefault(); b.resolve(x, true); } }
  }, true);

  window.TwillReview = { S, mode, open, shut, next, stop, resolve, pull, list };
  if (!inner) {
    cnt = D.counter(0); btn = D.menuButton(D.iconButton({ icon: 'comment', label: 'Komentarze', variant: 'tonal' }), [{ label: 'Komentuj', icon: 'plus', meta: 'C', onPick: () => setTimeout(() => mode(true), 60) }, { label: 'Przejrzyj po kolei', icon: 'arrow-right', onPick: () => { S.at2 = null; if (!queue().length) { toast({ icon: 'comment', title: 'Nie ma czego przeglądać' }); return; } next(0); } }, { label: 'Wszystkie', icon: 'list', onPick: list }, '-', { label: 'Mikrofon', icon: 'mic', onPick: pickMic }], { title: 'Komentarze' }); btn.classList.add('rv__btn'); btn.append(cnt); btn.dataset.review = '';
    const I = (icon, label, fn) => D.iconButton({ icon, label, variant: 'plain', size: 'sm', onClick: fn }), F = (e, k) => { e.dataset.for = k; return e; }; B = D.actionBar({ text: '', label: 'Przegląd komentarzy', actions: [] }); lab = B.querySelector('.ds-bar__n > span:last-child'); const row = B.querySelector('.ds-bar__b'), n = B.querySelector('.ds-bar__n'); n.classList.add('rv__n'); done = D.button({ label: 'Zamknij', icon: 'check', size: 'sm', onClick: () => { const x = S.items.find((y) => y.id === S.at2); x && resolve(x, true); } }); done.title = 'Z';
    row.replaceChildren(F(I('arrow-left', 'Poprzedni', () => next(-1)), 'walk'), n, F(I('arrow-right', 'Następny', () => next(1)), 'walk'), F(done, 'walk'), I('x', 'Zakończ', stop)); document.body.append(h('div', { class: 'rv__bar', 'data-review': '' }, B));
    const dock = () => { const top = document.querySelector('#top'); if (top && !top.contains(btn)) top.insertBefore(btn, top.lastElementChild); else if (!top && !btn.isConnected) { btn.style.cssText = 'position:fixed;right:16px;bottom:88px;z-index:72'; document.body.append(btn); } }; dock(); new MutationObserver(dock).observe(document.querySelector('#top') || document.body, { childList: true }); bar();
  }
  pull(true); setInterval(() => !document.hidden && pull(), 3000); document.addEventListener('visibilitychange', () => !document.hidden && pull());
})();
