/* Twill · Filter bar (benchmark: docs/research/benchmark-time-split-filter.md; Jarek 21.12.2026: „filtrowanie może być w takiej formie”,
   „żeby później user sam mógł odpowiednio to układać”). Części do samodzielnego układania, jeden wspólny stan (Polaris 2026: chipy liczone ze stanu, nie trzymane osobno):
   Search field, Filter button (licznik i stan wybrany, Atlassian), chipy zastosowanych filtrów, „Wyczyść”, liczba wyników (role="status", Primer).
   Filtr z jedną wartością pokazuje ją na przycisku („Kategoria: Buty”), bez chipa; chipy tylko dla wielu wartości. Wersji w sidebarze nie definiujemy:
   root.parts oddaje te same części, a projekt układa je pionowo w panelu albo w arkuszu na telefonie. */
(function () {
  const D = DSC, { h } = D, C = D.components;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const opt = (x) => (typeof x === 'string' ? { value: x, label: x } : x);
  const odm = (n) => (n === 1 ? 'wynik' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'wyniki' : 'wyników');
  const ileF = (n) => (n === 1 ? 'filtr' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'filtry' : 'filtrów');

  // Filter button: Button outline ze strzałką; set({ count, value }) pokazuje stan. Wybrany (data-on), dopóki filtr działa, także po zamknięciu menu
  function filterButton(o = {}) {
    const b = D.button({ label: o.label || 'Filtr', icon: o.icon, end: 'chevron-down', variant: 'outline', size: o.size || 'sm' }); b.classList.add('ds-fbtn');
    const cnt = D.counter(0, { placement: 'inline', tone: 'solid' }); cnt.hidden = true; const lab = b.querySelector('.ds-btn__label'); lab.insertBefore(cnt, lab.lastElementChild);
    b.set = ({ count = 0, value = null } = {}) => { b.setLabel(value ? `${o.label}: ${value}` : o.label); cnt.hidden = !count; if (count) { cnt.dataset.n = String(count); cnt.textContent = count; }
      b.toggleAttribute('data-on', !!(count || value)); b.setAttribute('aria-label', count ? `${o.label}, ${count} ${ileF(count)}` : value ? `${o.label}: ${value}` : o.label); };
    b.set({ count: o.count || 0, value: o.value || null }); return b;
  }

  // o: { search: 'Szukaj zamówienia' | false, filters: [{ key, label, type: 'single' | 'multi', options: ['Opłacone', …] }], sort: { options: { new: 'Najnowsze' }, value: 'new' } | null,
  //      value: { q, f: { key: wartość | [wartości] }, sort }, size: 'sm' | 'md', onChange(state) }
  // root.setCount(n) pokazuje liczbę wyników, root.empty() daje Empty state z nazwami aktywnych filtrów, root.parts = { search, buttons, sort, chips, clear, count }
  function filterBar(o = {}) {
    const F = o.filters || [], S = { q: o.value?.q || '', f: {}, sort: o.value?.sort || o.sort?.value || null }; F.forEach((x) => { const v = o.value?.f?.[x.key]; S.f[x.key] = x.type === 'multi' ? [...(v || [])] : v ?? null; });
    const subs = [], tell = () => { subs.forEach((s) => s()); o.onChange && o.onChange(state()); };
    const state = () => ({ q: S.q, f: Object.fromEntries(Object.entries(S.f).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])), sort: S.sort });
    const active = () => F.reduce((n, x) => n + (x.type === 'multi' ? S.f[x.key].length : S.f[x.key] != null ? 1 : 0), 0);
    const labelOf = (x, v) => (x.options.map(opt).find((q) => q.value === v) || { label: v }).label;
    const search = o.search === false ? null : D.searchField({ placeholder: o.search || 'Szukaj', size: o.size === 'md' ? 'md' : 'sm', value: S.q, onInput: (v) => { S.q = v; tell(); } });
    const buttons = F.map((x) => { const b = filterButton({ label: x.label, size: o.size === 'md' ? 'md' : 'sm' }); b.dataset.key = x.key;
      if (x.type === 'multi') { const box = h('div', { class: 'ds-fbar__opts' }, ...x.options.map(opt).map((q) => { const k = D.checkbox({ label: q.label, checked: S.f[x.key].includes(q.value) }), inp = k.input; inp.addEventListener('change', () => { S.f[x.key] = inp.checked ? [...S.f[x.key], q.value] : S.f[x.key].filter((v) => v !== q.value); tell(); }); subs.push(() => { inp.checked = S.f[x.key].includes(q.value); }); return k; }));
        D.popover(b, box, { title: x.label }); subs.push(() => b.set({ count: S.f[x.key].length })); }
      else { D.menuButton(b, [{ label: 'Wszystkie', name: x.key, value: '', selected: S.f[x.key] == null, onPick: () => { S.f[x.key] = null; tell(); } }, ...x.options.map(opt).map((q) => ({ label: q.label, name: x.key, value: q.value, selected: S.f[x.key] === q.value, onPick: () => { S.f[x.key] = q.value; tell(); } }))], { title: x.label });
        subs.push(() => b.set({ value: S.f[x.key] != null ? labelOf(x, S.f[x.key]) : null })); }
      return b; });
    const sort = o.sort ? (() => { const b = D.button({ label: 'Sortuj: ' + o.sort.options[S.sort], icon: 'sort', end: 'chevron-down', variant: 'outline', size: o.size === 'md' ? 'md' : 'sm' }); b.classList.add('ds-fbar__sort'); D.menuButton(b, Object.entries(o.sort.options).map(([v, l]) => ({ label: l, name: 'sort', value: v, selected: v === S.sort, onPick: () => { S.sort = v; tell(); } })), { title: 'Sortuj', align: 'end' }); /* przycisk stoi z prawej, więc menu trzyma się jego prawej krawędzi */ subs.push(() => b.setLabel('Sortuj: ' + o.sort.options[S.sort])); return b; })() : null;
    const clearAll = () => { S.q = ''; F.forEach((x) => { S.f[x.key] = x.type === 'multi' ? [] : null; }); if (search) { const i = search.querySelector('input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } tell(); };
    const clear = D.link({ label: 'Wyczyść filtry', size: 'sm' }); clear.classList.add('ds-fbar__clear'); clear.addEventListener('click', () => { clearAll(); (search ? search.querySelector('input') : buttons[0])?.focus(); });
    const chips = h('div', { class: 'ds-fbar__chips', role: 'group', 'aria-label': 'Zastosowane filtry' });
    const count = h('span', { class: 'ds-fbar__count', role: 'status' });
    subs.push(() => { const on = !!(active() || S.q); clear.hidden = !on; chips.hidden = !on;
      chips.replaceChildren(...F.filter((x) => x.type === 'multi').flatMap((x) => S.f[x.key].map((v) => D.chip({ kind: 'input', size: 'sm', label: `${x.label}: ${labelOf(x, v)}`, focusable: true, onRemove: () => { const was = [...chips.querySelectorAll('.ds-chip__x')], i = was.findIndex((e) => e.closest('.ds-chip').textContent.includes(labelOf(x, v))); S.f[x.key] = S.f[x.key].filter((q) => q !== v); tell(); const now = [...chips.querySelectorAll('.ds-chip__x')]; (now[Math.min(i, now.length - 1)] || (search && search.querySelector('input')) || buttons[0]).focus(); } }))), clear); });
    const bar = h('div', { class: 'ds-fbar__row' }, search, buttons.length ? h('div', { class: 'ds-fbar__btns' }, ...buttons) : null), meta = h('div', { class: 'ds-fbar__meta' }, count, sort);
    const root = h('div', { class: 'ds-fbar', role: 'search', 'aria-label': o.label || 'Filtry' }, bar, chips, meta);
    root.parts = { search, buttons, sort, chips, clear, count };
    root.setCount = (n) => { count.textContent = n == null ? '' : `${n} ${odm(n)}`; };
    root.empty = () => { const names = [S.q && `„${S.q}”`, ...F.flatMap((x) => (x.type === 'multi' ? S.f[x.key].map((v) => `${x.label}: ${labelOf(x, v)}`) : S.f[x.key] != null ? [`${x.label}: ${labelOf(x, S.f[x.key])}`] : []))].filter(Boolean);
      return D.emptyState({ title: 'Nic nie pasuje do filtrów', text: names.length ? 'Aktywne: ' + names.join(', ') : 'Zmień frazę albo filtry', action: D.button({ label: 'Wyczyść filtry', variant: 'tonal', size: 'sm', onClick: clearAll }) }); };
    root.clear = clearAll; Object.defineProperty(root, 'value', { get: state });
    subs.forEach((s) => s()); if (o.count != null) root.setCount(o.count);
    return root;
  }

  /* ---------- przykład: zamówienia (dane przykładowe) ---------- */
  const ST = ['Opłacone', 'Wysłane', 'Zwrot', 'Anulowane'], KAT = ['Buty', 'Kurtki', 'Plecaki'];
  const ROWS = ['Trampki Aero', 'Kurtka Fjell', 'Plecak Rove 22', 'Botki Lune', 'Parka Nord', 'Plecak Day 15', 'Sneakersy Kite', 'Kurtka Rain', 'Sandały Tide', 'Plecak Trail 30', 'Kozaki Moor', 'Wiatrówka Gust']
    .map((n, i) => ({ n, st: ST[(i * 7) % 4], kat: /Plecak/.test(n) ? 'Plecaki' : /Kurtka|Parka|Wiatrówka/.test(n) ? 'Kurtki' : 'Buty' }));
  const FILTERS = [{ key: 'st', label: 'Status', type: 'multi', options: ST }, { key: 'kat', label: 'Kategoria', type: 'single', options: KAT }];
  const SORT = { new: 'Najnowsze', name: 'Nazwa A–Z' };
  // demo: pasek + wyniki (Cell list), wyniki liczone z root.value
  function demo(o = {}) {
    const list = h('div', { class: 'ds-fbar-demo__list' });
    const fb = filterBar({ search: o.search === false ? false : 'Szukaj zamówienia', filters: FILTERS, sort: o.sort === false ? null : { options: SORT, value: 'new' }, value: o.value, onChange: (s) => paint(s) });
    const paint = (s) => { const q = s.q.trim().toLowerCase(), r = ROWS.filter((x) => (!q || x.n.toLowerCase().includes(q)) && (!s.f.st.length || s.f.st.includes(x.st)) && (!s.f.kat || x.kat === s.f.kat)); if (s.sort === 'name') r.sort((a, b) => a.n.localeCompare(b.n, 'pl'));
      fb.setCount(r.length); list.replaceChildren(r.length ? D.cellList({ label: 'Wyniki', items: r.slice(0, o.rows || 5).map((x) => ({ title: x.n, text: x.kat + ' · ' + x.st })) }) : fb.empty()); };
    paint(fb.value); return h('div', { class: 'ds-fbar-demo' }, fb, list);
  }

  def({ id: 'filter-bar', name: 'Filter bar', level: 'Organisms', group: 'Formularze', uses: ['search-field', 'button', 'counter', 'menu', 'popover', 'checkbox', 'chip', 'empty-state', 'cell', 'cell-list', 'link'],
    summary: 'Szukaj, filtry i „Wyczyść” nad listą albo tabelą. Części (Search field, przyciski filtrów z licznikiem, chipy, liczba wyników) dzielą jeden stan, więc projekt może je ułożyć sam: w pasku, pionowo w panelu albo w arkuszu na telefonie.',
    props: [{ key: 'form', label: 'Form', type: 'seg', options: ['desktop', 'mobile'], def: 'desktop', g: 'variant' },
      { key: 'state', label: 'State', type: 'seg', options: ['default', 'filtered', 'empty'], def: 'default', g: 'state' },
      { key: 'search', label: 'Search', type: 'bool', def: true, g: 'part' }, { key: 'sort', label: 'Sort', type: 'bool', def: true, g: 'part' }],
    render: (p) => { const value = p.state === 'filtered' ? { f: { st: ['Opłacone', 'Zwrot'], kat: 'Buty' } } : p.state === 'empty' ? { f: { st: ['Opłacone'], kat: 'Plecaki' } } : undefined;
      const el = p.form === 'mobile' ? h('div', { 'data-form': 'mobile' }, demo({ search: p.search, sort: p.sort, value })) : demo({ search: p.search, sort: p.sort, value });
      return { el: D.fill(el, p.form === 'mobile' ? 1 : 2), code: `const bar = DSC.filterBar({\n  ${p.search ? "search: 'Szukaj zamówienia'," : 'search: false,'}\n  filters: [\n    { key: 'status', label: 'Status', type: 'multi', options: ['Opłacone', 'Wysłane', …] },\n    { key: 'kat', label: 'Kategoria', type: 'single', options: ['Buty', 'Kurtki', …] },\n  ],${p.sort ? "\n  sort: { options: { new: 'Najnowsze', name: 'Nazwa A–Z' }, value: 'new' }," : ''}\n  onChange: (s) => { const r = szukaj(s); bar.setCount(r.length); },  // s = { q, f, sort }\n})\n// własny układ: bar.parts = { search, buttons, sort, chips, clear, count }\n// brak wyników: lista.replaceChildren(bar.empty())` }; },
    states: () => [['Spoczynek: nic nie filtruje, „Wyczyść” schowane', D.fill(demo({ rows: 3 }), 2)],
      ['Filtrowane: Status z licznikiem i chipami, Kategoria z wartością na przycisku', D.fill(demo({ rows: 3, value: { f: { st: ['Opłacone', 'Zwrot'], kat: 'Buty' } } }), 2)],
      ['Brak wyników: Empty state wymienia aktywne filtry', D.fill(demo({ value: { f: { st: ['Opłacone'], kat: 'Plecaki' } } }), 2)],
      ['Telefon: te same części, przyciski w rzędzie pod polem', D.fill(h('div', { 'data-form': 'mobile' }, demo({ rows: 3, sort: false })), 1)]],
    anatomy: { parts: ['Search field z lewej, rośnie (opcjonalny)', 'Przyciski filtrów: Button outline ze strzałką; wiele wartości to Popover z Checkbox i Counter na przycisku, jedna wartość to Menu z wyborem i wartość w etykiecie', 'Sortuj: Button outline z ikoną sortowania i strzałką, z Menu; stoi w rzędzie z liczbą wyników, po prawej (opcjonalny)', '„Wyczyść filtry”: Link na końcu rzędu chipów, tylko gdy coś filtruje', 'Chipy: Chip input „Status: Opłacone ×” dla filtrów z wieloma wartościami', 'Liczba wyników (role="status") i Empty state z nazwami filtrów, gdy nic nie pasuje; wyniki w przykładzie to Cell list z wierszami Cell'], fig: () => D.fill(demo({ rows: 0, value: { f: { st: ['Opłacone'], kat: 'Buty' } } }), 2) },
    guide: ['Który filtr kiedy', ['', 'Kiedy'], [['Menu (type: single)', 'Jedna wartość z krótkiej listy: kategoria, okres. Wartość stoi na przycisku, bez chipa.'], ['Popover z Checkbox (type: multi)', 'Kilka wartości naraz: statusy, marki. Licznik na przycisku, każda wartość jako chip.'], ['Search field', 'Fraza zawęża to, co już jest na liście. Szukanie rzeczy spoza listy to Quick search.'], ['Własny układ (parts)', 'Panel boczny albo arkusz na telefonie: te same części ułożone pionowo, wspólny stan zostaje.']]],
    behaviour: ['Wybór w menu i zaznaczenie w Popover działa od razu, bez „Zastosuj”. Przycisk zostaje wybrany, dopóki filtr działa, także po zamknięciu menu.', 'Filtr z jedną wartością pokazuje ją na przycisku („Kategoria: Buty”). Filtry z wieloma wartościami mają licznik na przycisku i chip dla każdej wartości; X na chipie zdejmuje tylko tę wartość, fokus przechodzi na sąsiedni chip.', '„Wyczyść filtry” to Link na końcu rzędu chipów: pojawia się, gdy coś filtruje, i zdejmuje frazę i wszystkie filtry naraz. Sortuj wygląda jak pozostałe listy rozwijane, ale stoi osobno, w rzędzie z liczbą wyników, bo porządkuje wyniki, a nie zawęża.', 'Wszystkie części czytają jeden stan { q, f, sort }; onChange oddaje go po każdej zmianie, a liczbę wyników ustawia setCount. Przy filtrach z serwera stan warto trzymać w adresie strony i zerować numer strony paginacji.', 'Brak wyników: empty() daje Empty state, który wymienia aktywne filtry i ma „Wyczyść filtry”. Ładowanie pokazuje szkielet w wynikach, nie w pasku.', 'Na telefonie przyciski stoją w rzędzie pod polem; przy wielu filtrach projekt składa z parts arkusz „Filtry” z przyciskiem „Pokaż N wyników”.'],
    a11y: ['Pasek ma role="search" z nazwą, a chipy role="group" „Zastosowane filtry”.', 'Przycisk filtra mówi stan słowami, nie tylko kolorem: „Status, 2 filtry” albo „Kategoria: Buty”. Przyciski nigdy nie są wyłączone.', 'Liczba wyników to role="status", więc czytnik słyszy „3 wyniki” po każdej zmianie.', 'Tab przechodzi po polu, przyciskach i chipach; Enter albo spacja otwiera Menu albo Popover, Esc je zamyka i oddaje fokus przyciskowi.'] }, 'search-field');

  Object.assign(D, { filterBar, filterButton });
})();
