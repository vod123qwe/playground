/* Twill · Time field: godzina i zakres godzin (benchmark: docs/research/benchmark-time-split-filter.md; Jarek 21.12.2026: „weźmy tak, jak proponujesz”).
   Ten sam wzór co Date field: pole do pisania + ikona, która otwiera wybór. Komputer: lista co krok (15 / 30 / 60 min) w okienku pod polem
   (Teams, Luma, Atlassian). Telefon: Wheel w arkuszu (iOS, Turo). Zakres: dwa pola Od / Do; lista „Do” pokazuje długość (Teams), a zmiana „Od”
   przesuwa „Do” z zachowaniem długości. Pora dnia i gotowe sloty to nie Time field, tylko Segmented + kafelki (zasada z benchmarku, Jarek 21.12). */
(function () {
  const D = DSC, { h, icon } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const pad = (n) => String(n).padStart(2, '0'), FMT = (m) => (m == null ? '' : pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60));
  const dur = (m) => { const H = Math.floor(m / 60), M = m % 60; return (H ? H + ' h' : '') + (H && M ? ' ' : '') + (M ? M + ' min' : ''); };
  // wpisywanie: 9 → 09:00, 930 → 09:30, 0930, 9.30, 9:30, 21 → 21:00. Zwraca minuty od północy albo NaN
  const parse = (t) => { t = String(t || '').trim(); if (!t) return null; let H, M; const s = t.match(/^(\d{1,2})\s*[:.,h\s]\s*(\d{1,2})$/);
    if (s) { H = +s[1]; M = +s[2]; } else if (/^\d{1,4}$/.test(t)) { if (t.length <= 2) { H = +t; M = 0; } else { H = +t.slice(0, t.length - 2); M = +t.slice(-2); } } else return NaN;
    return H < 24 && M < 60 ? H * 60 + M : NaN; };
  const toMin = (v) => (typeof v === 'number' ? v : parse(v));

  // o: { label, value: '09:30', step: 30, min: '08:00', max: '20:00', after: minuty (lista zaczyna się po tej godzinie i pokazuje długość, używa zakres),
  //      typing: true, helper, disabled, labelPos, onChange(minuty | null) }
  function timeField(o = {}) {
    const step = [5, 10, 15, 30, 60].includes(+o.step) ? +o.step : 30, lo = toMin(o.min) ?? 0, hi = toMin(o.max) ?? 24 * 60 - step;
    let v = toMin(o.value) ?? null, after = o.after ?? null, pop = null, sheet = null, bad = null;
    const btn = D.iconButton({ icon: 'clock', label: 'Otwórz listę godzin: ' + (o.label || 'Godzina'), variant: 'plain', size: 'sm', disabled: o.disabled }); btn.classList.add('ds-time__b'); btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    const field = D.textField({ end: btn, label: o.label || 'Godzina', value: FMT(v), placeholder: 'GG:MM', helper: o.helper === undefined ? false : o.helper, disabled: o.disabled, labelPos: o.labelPos });
    const inp = field.querySelector('input'), root = h('div', { class: 'ds-date ds-time' }, field); inp.inputMode = 'numeric'; inp.autocomplete = 'off'; inp.readOnly = o.typing === false;
    const mobile = () => D.formOf(root) === 'mobile';
    const say = (m) => { if (m === bad) return; bad = m; field.setState(m ? 'error' : 'default', m || undefined); };
    const fill = () => { say(null); inp.value = FMT(v); inp.dispatchEvent(new Event('input', { bubbles: true })); field.dataset.filled = String(v != null); };
    const times = () => { const out = []; for (let m = lo; m <= hi; m += step) if (after == null || m > after) out.push(m); return out; };
    const wrong = (m) => (Number.isNaN(m) ? 'Wpisz godzinę, np. 9:30' : m < lo || m > hi ? `Wybierz godzinę między ${FMT(lo)} a ${FMT(hi)}` : after != null && m <= after ? 'Koniec musi być po początku' : null);
    const pick = (m, quiet) => { v = m; fill(); if (!quiet) o.onChange && o.onChange(v); };
    const verify = () => { const m = parse(inp.value); if (m == null) { const had = v; v = null; say(null); field.dataset.filled = 'false'; if (had != null) o.onChange && o.onChange(null); return true; } const e = wrong(m); if (e) { say(e); return false; } if (m !== v) pick(m); else fill(); return true; };
    // lista (komputer): wiersze Menu z ptaszkiem przy wybranej; przy zakresie z długością po prawej
    function list() {
      const box = D.menuList(times().map((m) => ({ label: FMT(m), name: 'time', value: String(m), selected: m === v, meta: after != null ? h('span', { class: 'ds-time__len' }, dur(m - after)) : null, onPick: () => { pick(m); close(true); } })), { class: 'ds-time__list', static: true });
      box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', o.label || 'Godzina'); box.querySelectorAll('.ds-menu__item').forEach((r) => { r.setAttribute('role', 'option'); r.removeAttribute('aria-checked'); }); return box; }
    let lb = null;
    const rows = () => [...lb.querySelectorAll('.ds-menu__item')], act = (r) => { rows().forEach((x) => x.toggleAttribute('data-active', x === r)); if (r) { r.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', r.id || (r.id = 'tm' + Math.random().toString(36).slice(2, 8))); } };
    function open(key) {
      if (o.disabled || pop || sheet) return; btn.setAttribute('aria-expanded', 'true');
      if (mobile()) { // telefon: rolka w arkuszu, krok minut jak w liście
        const hs = Array.from({ length: 24 }, (_, i) => pad(i)), ms = Array.from({ length: 60 / step }, (_, i) => pad(i * step)), cur = v ?? (after != null ? after + 60 : 9 * 60);
        const w = D.wheel({ label: o.label || 'Godzina', cols: [{ key: 'h', label: 'Godzina', items: hs, at: Math.floor(cur / 60) % 24, byNumber: true }, { key: 'm', label: 'Minuty', items: ms, at: Math.round((cur % 60) / step) % ms.length, byNumber: true }], off: (k, i, at) => { const m = k === 'h' ? i * 60 + at[1] * step : at[0] * 60 + i * step; return m < lo || m > hi || (after != null && m <= after); } }); w.classList.add('ds-time__wheel');
        sheet = D.sheet({ title: o.label || 'Godzina', content: w, action: 'Gotowe', onAction: () => { const [a, b] = w.target(), m = a * 60 + b * step, e = wrong(m); if (e) return say(e); pick(m); }, onGone: () => { sheet = null; btn.setAttribute('aria-expanded', 'false'); } }); sheet.open(root); return; }
      lb = list(); pop = h('div', { class: 'ds-pop ds-date__p ds-time__p' }, lb); pop.addEventListener('mousedown', (e) => e.preventDefault()); root.append(pop);
      inp.setAttribute('aria-controls', lb.id = 'tl' + Math.random().toString(36).slice(2, 8)); inp.setAttribute('aria-expanded', 'true');
      const sel = rows().find((r) => r.dataset.v === String(v)) || rows().find((r) => +r.dataset.v >= (v ?? 9 * 60)) || rows()[0]; void pop.offsetWidth; pop.dataset.open = 'true';
      if (sel) { lb.scrollTop = sel.offsetTop - lb.clientHeight / 2 + sel.offsetHeight / 2; if (key) act(sel); }
      document.addEventListener('pointerdown', outside, true); }
    function close(back) { if (!pop) return; const p = pop; pop = null; btn.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); document.removeEventListener('pointerdown', outside, true); p.dataset.open = 'false'; setTimeout(() => p.remove(), calm() ? 0 : 160); if (back) inp.focus({ preventScroll: true }); }
    const outside = (e) => { if (!root.contains(e.target)) close(); };
    btn.addEventListener('mousedown', (e) => e.preventDefault()); btn.addEventListener('click', (e) => { e.preventDefault(); pop ? close(true) : open(e.detail === 0); });
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-autocomplete', 'none');
    // komputer: klik w pole od razu pokazuje listę (pisać dalej można), telefon: klawiatura, a lista z ikony
    inp.addEventListener('click', () => { if (o.typing === false || !mobile()) open(); });
    inp.addEventListener('blur', () => { if (!pop) verify(); });
    inp.addEventListener('input', () => { if (bad) say(null); });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && pop) { e.stopPropagation(); close(true); return; }
      if (e.key === 'Escape' && e.target === inp && inp.value !== FMT(v)) { e.stopPropagation(); fill(); return; } // Esc cofa niezatwierdzone pisanie
      if (e.target !== inp) return;
      if (e.key === 'Enter') { if (pop) { const a = lb.querySelector('[data-active]'); if (a) { e.preventDefault(); a.click(); return; } } verify(); return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !mobile()) { e.preventDefault(); if (!pop) { open(true); return; } const R = rows(), i = R.indexOf(lb.querySelector('[data-active]')); act(R[Math.max(0, Math.min(R.length - 1, i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)))]); } });
    field.dataset.filled = String(v != null);
    root.field = field; root.open = open; root.close = close;
    root.set = (m) => { v = toMin(m); fill(); }; root.setAfter = (m) => { after = m; };
    root.setState = (st, msg) => say(st === 'error' ? msg : null);
    Object.defineProperty(root, 'value', { get: () => v });
    return root;
  }

  // zakres: dwa Time fieldy Od / Do. Zmiana „Od” przesuwa „Do” o tę samą długość; lista „Do” zaczyna się po „Od” i pokazuje długość
  function timeRange(o = {}) {
    let a = toMin(o.value?.[0] ?? o.start) ?? null, b = toMin(o.value?.[1] ?? o.end) ?? null;
    const tell = () => o.onChange && o.onChange([a, b]);
    const end = timeField({ label: o.endLabel || 'Do', value: b, step: o.step, min: o.min, max: o.max, after: a, disabled: o.disabled, labelPos: o.labelPos, onChange: (m) => { b = m; tell(); } });
    const start = timeField({ label: o.startLabel || 'Od', value: a, step: o.step, min: o.min, max: o.max, disabled: o.disabled, labelPos: o.labelPos, onChange: (m) => { const len = a != null && b != null ? b - a : (o.length ?? 60); a = m; end.setAfter(a); if (a != null) { b = Math.min(a + len, 24 * 60 - 1); end.set(b); } tell(); } });
    const root = h('div', { class: 'ds-time-range', role: 'group', 'aria-label': o.label || 'Godziny' }, start, h('span', { class: 'ds-time-range__to', 'aria-hidden': 'true' }, icon('arrow-right')), end);
    if (o.error) end.setState('error', o.error);
    root.start = start; root.end = end; Object.defineProperty(root, 'value', { get: () => [a, b] }); return root;
  }

  const box = (el, w = 1) => D.fill(h('div', {}, el), w);
  // otwiera dopiero, gdy element stoi na stronie (galeria stanów i playground wstawiają go później niż render)
  const when = (el, f, n = 0) => (el.isConnected ? f() : n < 30 && setTimeout(() => when(el, f, n + 1), 100));
  const make = (p) => {
    const step = 30, hours = p.hours ? { min: '08:00', max: '20:00' } : {};
    if (p.type === 'range') return timeRange({ value: ['10:00', '11:30'], step, ...hours, disabled: p.state === 'disabled', labelPos: p.labelPos, error: p.state === 'error' ? 'Koniec musi być po początku' : null });
    const f = timeField({ label: p.label, value: p.state === 'error' ? '' : '09:30', step, ...hours, helper: p.hours ? 'Między 8:00 a 20:00' : p.helper ? 'Zamówienie przygotujemy na tę godzinę' : false, disabled: p.state === 'disabled', labelPos: p.labelPos, typing: p.typing });
    if (p.state === 'error') { f.field.querySelector('input').value = '25:70'; f.setState('error', 'Wpisz godzinę, np. 9:30'); }
    return f;
  };
  // tylko telefon dostaje ramkę z data-form: Menu i Popover traktują ją jak ekran telefonu i wstawiają się do niej
  const onForm = (p, el) => (p.form === 'mobile' ? h('div', { 'data-form': 'mobile' }, el) : el);

  def({ id: 'time-field', name: 'Time field', level: 'Molecules', group: 'Formularze', uses: ['text-field', 'icon-button', 'menu', 'sheet', 'date-picker'],
    summary: 'Godzina albo zakres godzin. Pole, w które da się wpisać 9, 930 albo 9:30, a ikona zegara otwiera listę co 15, 30 albo 60 minut (komputer) lub Wheel w arkuszu (telefon). W zakresie lista „Do” pokazuje długość.',
    props: [{ key: 'type', label: 'Type', type: 'seg', options: ['time', 'range'], def: 'time', g: 'variant' }, { key: 'form', label: 'Form', type: 'seg', options: ['desktop', 'mobile'], def: 'desktop', g: 'variant' },
      { key: 'state', label: 'State', type: 'seg', options: ['default', 'open', 'error', 'disabled'], def: 'default', g: 'state' },
      { key: 'label', label: 'Label', type: 'text', def: 'Godzina odbioru', g: 'part', when: (v) => v.type === 'time' }, { key: 'labelPos', label: 'Position', type: 'seg', options: ['inside', 'above'], def: 'inside', g: 'part' },
      { key: 'helper', label: 'Helper', type: 'bool', def: false, g: 'part', when: (v) => v.type === 'time' },
      { key: 'hours', label: 'Working hours', type: 'bool', def: false, g: 'behavior', when: (v) => v.type === 'time' },
      { key: 'typing', label: 'Typing', type: 'bool', def: true, g: 'behavior', when: (v) => v.type === 'time' }],
    render: (p) => { const el = make(p), wrap = onForm(p, el); if (p.state === 'open') when(wrap, () => (p.type === 'range' ? el.end : el).open(false));
      return { el: box(wrap, p.type === 'range' ? 1.6 : 1), code: p.type === 'range' ? `DSC.timeRange({\n  value: ['10:00', '11:30'], step: 30,${p.hours ? " min: '08:00', max: '20:00'," : ''}\n  onChange: ([od, do_]) => …,  // minuty od północy\n})` : `DSC.timeField({\n  label: '${p.label}', value: '09:30', step: 30,${p.hours ? " min: '08:00', max: '20:00'," : ''}${p.typing ? '' : ' typing: false,'}\n  onChange: (m) => …,  // minuty od północy albo null\n})` }; },
    states: () => [['Puste i wypełnione', h('div', { style: 'display:grid;gap:var(--space-4)' }, box(timeField({ label: 'Godzina odbioru' })), box(timeField({ label: 'Godzina odbioru', value: '09:30' })))],
      ['Open: lista co 30 min, wybrana z ptaszkiem', box((() => { const f = timeField({ label: 'Godzina odbioru', value: '09:30' }); when(f, () => f.open(false)); return f; })())],
      ['Zakres: lista „Do” z długością spotkania', box(timeRange({ value: ['10:00', '11:30'] }), 1.6)],
      ['Błąd: zła godzina albo poza godzinami pracy', box(make({ type: 'time', state: 'error', label: 'Godzina odbioru' }))],
      ['Wyłączone', box(timeField({ label: 'Godzina odbioru', value: '09:30', disabled: true }))],
      ['Telefon: ikona otwiera Wheel w arkuszu', box(onForm({ form: 'mobile' }, timeField({ label: 'Godzina odbioru', value: '09:30' })))]],
    anatomy: { parts: ['Text field: etykieta i pole GG:MM, w które da się pisać', 'Icon button z zegarem: otwiera wybór, ma własną nazwę', 'Menu: lista godzin co krok, wybrana z ptaszkiem, w zakresie z długością po prawej (komputer)', 'Sheet z rolką Wheel z Date picker: godziny i minuty z krokiem (telefon)', 'Zakres: dwa pola Od i Do ze strzałką między nimi'], fig: () => box(timeField({ label: 'Godzina odbioru', value: '09:30' })) },
    guide: ['Który wybór godziny', ['', 'Kiedy'], [['Time field', 'Godzina dowolna: odbiór, przypomnienie, start spotkania.'], ['Zakres (Type: range)', 'Od–do: godziny otwarcia, spotkanie, okno dostawy.'], ['Segmented + kafelki', 'Gotowe terminy z dostępnością (rezerwacja): pora dnia nad siatką slotów. Kafelki pokazują od razu, co wolne, wybór to jedno kliknięcie.'], ['Date field', 'Sam dzień, bez godziny.']]],
    behaviour: ['Pisanie: 9 daje 09:00, 930 i 9.30 dają 09:30, 21 daje 21:00. Pole sprawdza godzinę po wyjściu albo po Enter; błąd mówi, co poprawić („Wpisz godzinę, np. 9:30”, „Wybierz godzinę między 8:00 a 20:00”).', 'Komputer: klik w pole, ikona zegara albo strzałka w dół otwiera listę pod polem (pisać dalej można), przewiniętą do wybranej godziny. Krok 15, 30 albo 60 minut, godziny poza zakresem pracy nie pojawiają się wcale.', 'Telefon: ikona otwiera arkusz z Wheel (godziny i minuty z tym samym krokiem), „Gotowe” zapisuje. Niedostępne pozycje rolki są przygaszone.', 'Zakres: lista „Do” zaczyna się po godzinie „Od” i przy każdej pozycji pokazuje długość (1 h 30 min). Zmiana „Od” przesuwa „Do” o tę samą długość, więc spotkanie nie znika ani nie zmienia czasu trwania.', 'Format 24 h, bez AM i PM. Wartość to minuty od północy, więc łatwo liczyć długość i porównywać.'],
    a11y: ['Pole ma role="combobox" z aria-expanded i aria-controls, aktywna godzina w liście to aria-activedescendant; fokus zostaje w polu.', 'Strzałka w dół otwiera listę, strzałki przesuwają po godzinach, Enter wybiera, Esc zamyka i zostawia fokus w polu, a przy zamkniętej liście cofa niezatwierdzone pisanie.', 'Ikona zegara ma nazwę „Otwórz listę godzin: Godzina odbioru”, więc wybór nie zależy od samego wpisywania. Błąd jest pod polem i jest powiązany z polem.', 'Zakres to role="group" z nazwą, a pola mają osobne etykiety Od i Do.'] }, 'date-picker');

  Object.assign(D, { timeField, timeRange });
})();
