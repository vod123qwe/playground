/* Ruch w dokumentacji: po lewej żywy komponent odtwarzający jeden ruch w pętli, po prawej co się dzieje i jakie ma wartości.
   To są prawdziwe komponenty sterowane skryptem, nie nagrania: gdy zmieni się komponent albo token, zmieni się i podgląd.
   Odtwarza się zawsze tylko jedna miniatura naraz (następna po poprzedniej, a najechana od razu). */
(() => {
  const { h, icon } = DSC, M = DS.MOTION, C = (id) => DSC.components.find((c) => c.id === id);
  const ms = (k) => `${M.duration[k]} ms`;
  const part = (id, p) => C(id).render({ ...Object.fromEntries(C(id).props.map((x) => [x.key, x.def])), ...p }).el;
  const wide = (el, w) => { el.style.width = w + 'px'; return el; };
  const STOP = Symbol('stop');

  // co miniatura umie zrobić z komponentem; każde czekanie sprawdza, czy nie przerwano
  function hand(fig, cur, dead) {
    const S = { fig }; let at = { x: 0, y: 0 };
    S.wait = (t) => new Promise((ok, no) => setTimeout(() => (dead() ? no(STOP) : ok()), t));
    S.frames = (t, fn) => new Promise((ok, no) => { const t0 = performance.now(), f = (now) => { if (dead()) return no(STOP); const k = Math.min(1, Math.max(0, (now - t0) / t)); fn(k); k < 1 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); });
    S.put = (x, y) => { at = { x, y }; cur.style.transform = `translate(${x}px, ${y}px)`; };
    // kursor staje z boku i niżej, żeby nie zasłaniać tego, co się zmienia
    S.point = (el, fx, fy) => { if (fx === undefined) fx = el.offsetWidth < 90 ? .82 : .74; if (fy === undefined) fy = el.offsetHeight < 60 ? .8 : .5; const f = fig.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - f.left + r.width * fx, y: r.top - f.top + r.height * fy }; };
    const mark = (el, c, on) => { for (let n = el; n && n !== fig; n = n.parentElement) n.classList.toggle(c, on); }; let hot = null; const cool = () => { if (hot) mark(hot, 'is-hover', false); hot = null; };
    S.move = async (el, t = 420, fx, fy) => { if (hot && hot !== el) cool(); const p = S.point(el, fx, fy), a = { ...at }; cur.classList.add('on'); await S.frames(t, (k) => { const e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; S.put(a.x + (p.x - a.x) * e, a.y + (p.y - a.y) * e); }); };
    S.over = async (el, t, fx, fy) => { await S.move(el, t, fx, fy); cool(); hot = el; mark(el, 'is-hover', true); el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); };
    S.press = async (el, t = 160) => { S.down(); mark(el, 'is-press', true); await S.wait(t); mark(el, 'is-press', false); S.up(); };
    S.down = () => cur.classList.add('down'); S.up = () => cur.classList.remove('down');
    S.tap = async (el, fn, t, fx, fy) => { await S.over(el, t, fx, fy); S.down(); mark(el, 'is-press', true); await S.wait(130); mark(el, 'is-press', false); fn ? fn() : el.click(); await S.wait(80); S.up(); };
    S.type = async (inp, text) => { for (const c of text) { inp.value += c; inp.dispatchEvent(new Event('input', { bubbles: true })); await S.wait(110); } };
    S.clear = (inp) => { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); };
    S.away = () => { cool(); cur.classList.remove('on'); };
    return S;
  }

  // :hover i :active nie da się wywołać skryptem, więc każda taka reguła dostaje bliźniaka z klasą .is-hover / .is-press, w tym samym miejscu arkusza
  let twins = false; function twin() { if (twins) return; twins = true;
    const walk = (box) => { for (let i = box.cssRules.length - 1; i >= 0; i--) { const r = box.cssRules[i], sel = r.selectorText; if (!sel) { if (r.cssRules) walk(r); continue; } if (!/:(hover|active)(?![\w-])/.test(sel)) continue; try { box.insertRule(r.cssText.replace(sel, sel.replace(/:hover(?![\w-])/g, '.is-hover').replace(/:active(?![\w-])/g, '.is-press')), i + 1); } catch { /* reguła, której przeglądarka nie przyjmie drugi raz */ } } };
    for (const s of document.styleSheets) { if (/ds\.css/.test(s.href || '')) walk(s); } }

  const DOC = {
    menu: { covers: ['Wyjeżdża miękko', 'Plama hover', 'Przy filtrowaniu'], clips: [
      { title: 'Otwieranie', text: 'Menu wyjeżdża spod kontrolki, a nie pojawia się znikąd. Zamyka się tą samą drogą, ale szybciej.', spec: [['Otwarcie', `${ms('slow')}, emphasized`], ['Zamknięcie', `${ms('fast')}, exit`], ['Ruch', '12 px, skala 98,5%']], top: true,
        build: () => wide(DSC.textField({ type: 'select', label: 'Kraj', options: [['PL', 'Polska', 'PL'], ['CZ', 'Czechy', 'CZ'], ['DE', 'Niemcy', 'DE']], value: 'PL', helper: false }), 240),
        run: async (S, f) => { const el = f.querySelector('.ds-select'), t = el.querySelector('.ds-select__trigger'), its = el.querySelectorAll('.ds-menu__item'); await S.tap(t, () => { el.dataset.open = 'true'; its[0].dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); }, 520, .7); await S.wait(1500); await S.tap(t, () => { el.dataset.open = 'false'; }, 80, .7); await S.wait(700); } },
      { title: 'Plama pod kursorem', text: 'Podświetlenie to jedna plama, która płynie za kursorem. Gdy kursor wyjdzie, plama wraca na wybrany wiersz.', spec: [['Czas', `${ms('base')}`], ['Bez kursora', 'stoi na wybranym wierszu']],
        build: () => { const m = wide(part('menu', { search: false }), 240); const home = (n) => (m.clientWidth ? m.dispatchEvent(new PointerEvent('pointerleave')) : n && setTimeout(home, 60, n - 1)); home(40); return m; },
        run: async (S, el) => { const i = el.querySelectorAll('.ds-menu__item'); await S.over(i[1], 600, .62); await S.wait(260); await S.over(i[3], 420, .7); await S.wait(420); await S.over(i[2], 320, .6); await S.wait(520); await S.move(el, 420, 1.14, .5); el.dispatchEvent(new PointerEvent('pointerleave')); S.away(); await S.wait(900); } },
      { title: 'Filtrowanie', text: 'Wysokość dojeżdża do nowej liczby wierszy, więc nic nie przeskakuje. Gdy nic nie pasuje, pojawia się podpowiedź, co wpisać.', spec: [['Wysokość', ms('base')], ['Puste', 'Empty state, stacked sm']], top: true,
        build: () => wide(part('menu', { search: true }), 250),
        run: async (S, el) => { const inp = el.querySelector('input'); await S.wait(500); await S.type(inp, 'cze'); await S.wait(900); await S.type(inp, 'mq'); await S.wait(1500); S.clear(inp); await S.wait(900); } }] },
    slider: { covers: ['Krawędź wypełnienia', 'Zmiana wartości przewija'], clips: [
      { title: 'Krawędź jak ciecz', text: 'Przy szybkim ruchu krawędź wybrzusza się w stronę, w którą jedziesz. Po zatrzymaniu sprężynuje do prostej. Wolny ruch prawie jej nie wygina.', spec: [['Wybrzuszenie', 'do 1/5 wysokości'], ['Rośnie z', 'prędkością ruchu']],
        build: () => wide(DSC.rangeBar({ label: 'Size', value: 40, unit: 'px' }), 270),
        run: async (S, el) => { const inp = el.querySelector('input[type=range]'); let v = 40; const drag = async (to, t) => { const from = v, y = S.point(el).y; await S.frames(t, (k) => { const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; v = Math.round(from + (to - from) * e); inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); S.put(S.point(el, (from + (to - from) * e) / 100).x, y); }); };
          await S.move(el, 500, .4); S.down(); el.classList.add('is-drag'); await drag(74, 340); await S.wait(520); await drag(38, 260); await S.wait(520); await drag(56, 1500); await S.wait(200); await drag(40, 420); el.classList.remove('is-drag'); S.up(); await S.wait(300); S.away(); await S.wait(700); } },
      { title: 'Cyfry przewijają się', text: 'Większa wartość wjeżdża z dołu, mniejsza z góry. Kierunek mówi, czy przybyło, zanim odczytasz liczbę.', spec: [['Ruszają się', 'tylko zmienione cyfry'], ['Wspólne', 'DSC.roll dla każdej liczby']],
        build: () => wide(DSC.rangeBar({ label: 'Size', value: 38, unit: 'px' }), 270),
        run: async (S, el) => { const inp = el.querySelector('input[type=range]'), go = (n) => () => { inp.value = n; inp.dispatchEvent(new Event('input', { bubbles: true })); }; await S.tap(el, go(64), 500, .64, .6); await S.wait(1000); await S.tap(el, go(67), 260, .67, .6); await S.wait(900); await S.tap(el, go(38), 420, .38, .6); await S.wait(500); S.away(); await S.wait(700); } }] },
    switch: { covers: ['Nacisk', 'Przełączenie'], clips: [
      { title: 'Naciśnięcie i przełączenie', text: 'Pod palcem kciuk rozciąga się w stronę, w którą pojedzie. Po puszczeniu przeskakuje na sprężynie, a kolor toru idzie razem z nim.', spec: [['Rozciągnięcie', '29% szerokości kciuka'], ['Ruch', 'sprężyna, da się przerwać']], big: 1.9,
        build: () => part('switch', { label: '', checked: false }),
        run: async (S, el) => { const sw = el.querySelector('.ds-switch'), press = async (fx) => { await S.move(sw, 460, fx); S.down(); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); await S.wait(320); window.dispatchEvent(new PointerEvent('pointerup')); el.click(); S.up(); }; await press(.4); await S.wait(1000); await press(.6); await S.wait(600); S.away(); await S.wait(700); } }] },
    segmented: { covers: ['Ruch „gąsienicą”', 'Hover na niewybranej'], clips: [
      { title: 'Kciuk jak gąsienica', text: 'Krawędź od strony celu rusza pierwsza, druga ją dogania. Kciuk na chwilę się wydłuża i widać, skąd dokąd jedzie.', spec: [['Czas', `${ms('slow')}`], ['Opóźnienie', '70 ms między krawędziami'], ['Przestrzał', 'brak']],
        build: () => wide(DSC.segmented(['Dzień', 'Tydzień', 'Miesiąc'], 'Dzień'), 290),
        run: async (S, el) => { const o = el.querySelectorAll('.ds-seg__opt'); await S.tap(o[2], null, 560); await S.wait(900); await S.tap(o[1], null, 420); await S.wait(800); await S.tap(o[0], null, 420); await S.wait(500); S.away(); await S.wait(700); } }] },
    'text-field': { covers: ['Błąd: obrys', 'Sukces: zielony'], clips: [
      { title: 'Etykieta ustępuje miejsca', text: 'Pusta etykieta leży w miejscu tekstu. Gdy zaczynasz pisać, zmniejsza się i jedzie do góry, więc dalej wiadomo, co to za pole.', spec: [['Czas', ms('base')], ['Ruch', 'przesunięcie i skala']],
        build: () => wide(DSC.textField({ label: 'E-mail', helper: false }), 270),
        run: async (S, el) => { const inp = el.querySelector('input'); await S.wait(600); el.dataset.demoFocus = ''; el.dataset.filled = 'true'; await S.wait(320); await S.type(inp, 'jan@firma.pl'); await S.wait(1100); S.clear(inp); delete el.dataset.demoFocus; el.dataset.filled = 'false'; await S.wait(1000); } },
      { title: 'Komunikat pod polem', text: 'Nowy komunikat wjeżdża od dołu, a stary znika w górę. Podpowiedź, błąd i sukces stoją w tym samym miejscu, więc formularz nie skacze.', spec: [['Wejście', `${ms('base')}, 8 px z dołu`], ['Wyjście', ms('fast')], ['Pierwszy raz', 'po wyjściu z pola']],
        build: () => wide(DSC.textField({ label: 'E-mail', value: 'jan@firma', helper: 'Wyślemy potwierdzenie' }), 270),
        run: async (S, el) => { const inp = el.querySelector('input'); await S.wait(800); el.setState('error', 'Brakuje końcówki, np. .pl'); await S.wait(1500); await S.type(inp, '.pl'); el.setState('success', 'Adres wygląda dobrze'); await S.wait(1600); inp.value = 'jan@firma'; el.setState('default'); await S.wait(800); } }] },
    snackbar: { covers: ['Wejście z dołu', 'Powtórka tego samego', 'Jedna sprawa'], clips: [
      { title: 'Wejście i wyjście', text: 'Wjeżdża z dołu na sprężynie. Wychodzi szybciej, niż wszedł, bo nie ma już nic do powiedzenia.', spec: [['Kierunek', 'zawsze od dołu'], ['Znika po', '4,5 s, z akcją po 8 s']], stage: true,
        rest: (t) => t.show({ title: 'Zapisano zmiany', variant: 'success', duration: Infinity }),
        run: async (S, t, c) => { await S.wait(500); t.items[0].close(); await S.wait(900); c.rest(t); await S.wait(1800); } },
      { title: 'Postęp zamienia się w wynik', text: 'Jedna sprawa to jeden snackbar. Procent rośnie z prawej, a na końcu ten sam snackbar mówi, że gotowe.', spec: [['Treść', 'przenika się w miejscu'], ['Procent', 'przewija cyfry']], stage: true,
        rest: (t) => t.show({ title: 'Plik wysłany', variant: 'success', duration: Infinity }),
        run: async (S, t) => { await S.wait(300); t.items[0].close(); await S.wait(700); const it = t.show({ icon: 'upload', title: 'Wysyłam plik', ring: 'progress', value: 0, duration: Infinity }); for (const v of [.12, .31, .48, .77, 1]) { await S.wait(430); it.progress(v); } await S.wait(350); it.update({ title: 'Plik wysłany', variant: 'success', duration: Infinity }); await S.wait(1700); } },
      { title: 'Powtórka liczy, nie kopiuje', text: 'Trzy takie same komunikaty to jeden snackbar z licznikiem, a nie trzy na sobie.', spec: [['Łączy je', 'ten sam key'], ['Licznik', 'Badge, cyfry się przewijają']], stage: true,
        rest: (t) => { for (let i = 0; i < 4; i++) t.show({ key: 'copy', title: 'Skopiowano link', icon: 'link', duration: Infinity }); },
        run: async (S, t) => { await S.wait(300); t.items[0].close(); await S.wait(700); for (let i = 0; i < 4; i++) { t.show({ key: 'copy', title: 'Skopiowano link', icon: 'link', duration: Infinity }); await S.wait(i ? 620 : 1000); } await S.wait(1200); } }] },
  };

  // jedna sekcja = jeden dyrygent: gra widoczne miniatury po kolei, najechaną od razu
  function section(id) {
    const doc = DOC[id]; if (!doc) return null; twin();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let paused = calm, now = null, want = null, job = 0, last = -1;
    const rows = doc.clips.map((c) => { const stage = h('div', { class: 'mo__stage' + (c.top ? ' mo__stage--top' : '') }), cur = h('span', { class: 'mo__cur' }), fig = h('div', { class: 'mo__fig', 'data-host': c.stage ? '' : null, 'aria-hidden': 'true' }, stage, cur); stage.inert = true;
      const r = { c, fig, cur, stage, seen: 0, el: null }; r.reset = () => { cur.className = 'mo__cur'; const keep = fig.offsetWidth; cur.style.transform = `translate(${(keep || 360) * .86}px, 190px)`; stage.replaceChildren(); r.el = c.stage ? DSC.toaster(stage, { form: 'desktop' }) : c.build(); if (!c.stage) stage.append(r.el); if (c.big) stage.style.zoom = c.big; if (c.rest) { const show = (n, host = r.el) => (host !== r.el ? 0 : stage.clientWidth ? host.items.length || c.rest(host) : n && setTimeout(show, 60, n - 1, host)); show(40); } }; r.reset();
      fig.addEventListener('pointerenter', () => { want = r; if (!paused && now !== r) next(); }); fig.addEventListener('pointerleave', () => { if (want === r) want = null; });
      r.node = h('div', { class: 'mo__row' }, fig, h('div', { class: 'mo__txt' }, h('h3', {}, c.title), h('p', {}, c.text), h('dl', {}, ...c.spec.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))))); return r; });
    const btn = DSC.iconButton({ icon: 'pause', variant: 'ghost', size: 'sm' }), label = () => { btn.replaceChildren(icon(paused ? 'play' : 'pause')); btn.setAttribute('aria-label', paused ? 'Odtwarzaj animacje' : 'Zatrzymaj animacje'); btn.title = btn.getAttribute('aria-label'); };
    const root = h('section', { class: 'mo' }, h('div', { class: 'mo__head' }, h('h2', { class: 'h2' }, 'Ruch'), btn), ...rows.map((r) => r.node));
    const stop = () => { job++; if (now) { const r = now; now = null; r.reset(); } };
    async function next() {
      stop(); if (paused || document.hidden || !root.isConnected) return;
      const vis = rows.filter((r) => r.seen > .6), r = want && want.seen > .3 ? want : vis.find((x) => rows.indexOf(x) > last) || vis[0]; if (!r) return;
      const me = ++job; now = r; last = rows.indexOf(r); const p = r.fig.getBoundingClientRect(); r.hand = hand(r.fig, r.cur, () => me !== job || !root.isConnected); r.hand.put(p.width * .86, p.height * .86);
      try { await r.hand.wait(350); await r.c.run(r.hand, r.el, r.c); } catch (e) { if (e !== STOP) console.error('Ruch:', id, r.c.title, e); else if (me === job) stop(); return; } // zejście ze strony zatrzymuje pętlę, powrót ją wznawia
      if (me === job) { now = null; next(); }
    }
    const io = new IntersectionObserver((es) => { es.forEach((e) => { rows.find((r) => r.fig === e.target).seen = e.intersectionRatio; }); if (now && now.seen < .2) stop(); if (!now) next(); }, { threshold: [0, .2, .3, .6, .61, 1] }); rows.forEach((r) => io.observe(r.fig));
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : root.isConnected && next()));
    btn.addEventListener('click', () => { paused = !paused; label(); paused ? stop() : next(); }); label();
    return root;
  }
  window.MOTION_DOC = { section, rest: (c) => (DOC[c.id] ? c.behaviour.filter((b) => !DOC[c.id].covers.some((x) => b.startsWith(x))) : c.behaviour), get ids() { return Object.keys(DOC); }, DOC, ms, part, wide };
})();
