/* Twill · Size picker: wybór rozmiaru (Jarek 19.12: dwie formy dla dwóch skrajnych kontekstów, gotowe na dalsze dopasowanie).
   Pills: sklep, pigułki ze stanem (ostatnie sztuki, niedostępny przekreślony), opcjonalny podpis (cena, pojemność). List: butik, typograficzna lista z notką stanu.
   Dwa tryby: select (strona produktu: wybór zostaje, niedostępny daje „Powiadom, gdy wróci”) i add (szybkie dodanie w Product card: klik od razu dodaje).
   Grid (19.12): kwadratowe pola sklejone wspólną kreską. Na później: przełącznik systemu rozmiarów EU / UK / US; dane mają już na to miejsce (sub). */
(function () {
  const D = DSC, { h, icon } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const HREF = '#/c/size-picker';
  let uid = 0;

  // o: { sizes: [{ label, sub, state: 'available' | 'low' | 'out', left: N }], look: 'pills' | 'list', mode: 'select' | 'add', value,
  //      look 'grid': kwadratowe pola sklejone wspólną kreską (styl „reserved”); kształt pigułek bierze rolę --radius-pill, więc kreator może je zrobić kwadratowe
  //      title: 'Rozmiar' | null (nagłówek „Rozmiar: M”), guide: true (Link „Tabela rozmiarów”), notify: true (niedostępny: „Powiadom, gdy wróci”),
  //      unavailable: 'strike' | 'dashed' | 'muted' (wygląd niedostępnego rozmiaru), size: 'sm' | 'md', label (nazwa grupy dla czytnika), onChange(v), onAdd(v), onNotify(v) }
  function sizePicker(o = {}) {
    const look = ['list', 'grid'].includes(o.look) ? o.look : 'pills', add = o.mode === 'add', id = 'sz' + ++uid, sizes = (o.sizes || []).map((s) => (typeof s === 'string' ? { label: s } : s));
    let value = add ? null : o.value ?? null;
    const root = h('div', { class: 'ds-size', 'data-look': look, 'data-mode': add ? 'add' : 'select', 'data-out': ['dashed', 'muted'].includes(o.unavailable) ? o.unavailable : 'strike', 'data-size': o.size === 'sm' ? 'sm' : null });
    const cur = h('b', { class: 'ds-size__cur' });
    const head = o.title !== null && !add ? h('div', { class: 'ds-size__head' }, h('p', { class: 'ds-size__t t-label-2', id: id + '-t' }, `${o.title || 'Rozmiar'}: `, cur), o.guide !== false ? D.link({ label: 'Tabela rozmiarów', size: 'sm', tone: 'muted', href: o.guideHref || HREF }) : null) : null;
    /* znacznik wyboru: jeden kształt, który przepływa do wybranej pigułki zamiast przeskakiwać (jak Segmented) */
    const ind = look !== 'list' && !add ? h('span', { class: 'ds-size__ind', 'aria-hidden': 'true' }) : null;
    const box = h('div', { class: 'ds-size__opts', role: add ? 'group' : 'radiogroup', 'aria-labelledby': head ? id + '-t' : null, 'aria-label': head ? null : o.label || 'Rozmiar' }, ind);
    const msg = h('div', { class: 'ds-size__msg', role: 'status' });
    const name = (s) => `${s.label}${s.sub ? ', ' + s.sub : ''}${s.state === 'out' ? ', niedostępny' : s.state === 'low' ? `, ${s.left ? 'ostatnie ' + s.left : 'ostatnie sztuki'}` : ''}`;
    const opts = sizes.map((s, i) => {
      /* w Pills i Grid notka nie siedzi w polu (łamała się i rozpychała je): ostatnie sztuki to kropka w rogu, a pełna informacja stoi pod wyborem; w List notka zostaje słowem */
      const note = look !== 'list' ? (s.state === 'low' ? h('i', { class: 'ds-size__dot', 'data-variant': 'warning', 'aria-hidden': 'true' }) : null) : s.state === 'low' ? h('small', { class: 'ds-size__n' }, 'Ostatnie ', s.left ? h('span', { class: 'ds-size__left' }) : 'sztuki') : s.state === 'out' ? h('small', { class: 'ds-size__n' }, o.notify !== false ? 'Wkrótce, powiadomimy' : 'Niedostępny') : null;
      const b = h('button', { type: 'button', class: 'ds-size__o', 'data-state': s.state && s.state !== 'available' ? s.state : null, role: add ? null : 'radio', 'aria-checked': add ? null : 'false', tabindex: add ? null : '-1', disabled: add && s.state === 'out' ? '' : null, 'aria-label': (add ? 'Dodaj rozmiar ' : '') + name(s) },
        h('span', { class: 'ds-size__v' }, s.label), s.sub ? h('small', { class: 'ds-size__s' }, s.sub) : null, note);
      b.addEventListener('click', () => (add ? added(s) : pick(i, true)));
      return b;
    });
    box.append(...opts);
    /* liczba w „Ostatnie 2” przewija się jak każda liczba w Twillu (DSC.roll) */
    requestAnimationFrame(() => opts.forEach((b, i) => { const l = b.querySelector('.ds-size__left'); if (l) D.roll(l, String(sizes[i].left)); }));

    const place = (instant) => { if (!ind) return; const i = sizes.findIndex((s) => s.label === value), b = opts[i]; if (!b) { ind.hidden = true; return; } ind.hidden = false; if (instant || calm()) ind.classList.add('jump'); ind.style.setProperty('--x', b.offsetLeft + 'px'); ind.style.setProperty('--y', b.offsetTop + 'px'); ind.style.width = b.offsetWidth + 'px'; ind.style.height = b.offsetHeight + 'px'; ind.style.borderRadius = getComputedStyle(b).borderRadius; if (instant || calm()) requestAnimationFrame(() => ind.classList.remove('jump')); };
    const say = (s) => {
      cur.textContent = s ? s.label : 'wybierz'; msg.replaceChildren();
      if (s && s.state === 'low' && look !== 'list') { const n = h('span', { class: 'ds-size__left' }); msg.append(h('p', { class: 'ds-size__mt t-label-3' }, h('i', { class: 'ds-size__dot', 'data-variant': 'warning', 'aria-hidden': 'true' }), s.left === 1 ? `Ostatnia sztuka w rozmiarze ${s.label}` : h('span', {}, 'Ostatnie ', n, ` w rozmiarze ${s.label}`))); if (s.left > 1) requestAnimationFrame(() => D.roll(n, String(s.left))); }
      if (s && s.state === 'out' && o.notify !== false) { const nb = D.button({ label: 'Powiadom, gdy wróci', icon: 'bell', variant: 'tonal', size: 'sm' }); nb.addEventListener('click', () => { msg.replaceChildren(h('p', { class: 'ds-size__ok t-label-3' }, icon('check'), h('span', {}, `Napiszemy, gdy ${s.label} wróci.`))); o.onNotify && o.onNotify(s.label); }); msg.append(h('p', { class: 'ds-size__mt t-label-3' }, `Rozmiaru ${s.label} chwilowo nie ma.`), nb); }
    };
    function pick(i, user) {
      const s = sizes[i]; value = s.label; opts.forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1; }); place(!user); say(s);
      if (user) o.onChange && o.onChange(value);
    }
    function added(s) { msg.replaceChildren(h('p', { class: 'ds-size__ok t-label-3' }, icon('check'), h('span', {}, `Dodano, rozmiar ${s.label}`))); o.onAdd && o.onAdd(s.label); }
    /* klawiatura w trybie wyboru: strzałki przenoszą wybór (radio), Home i End skaczą na skraj */
    if (!add) box.addEventListener('keydown', (e) => { const i = opts.indexOf(document.activeElement); if (i < 0) return; const n = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: opts.length - 1 }[e.key]; if (n === undefined) return; e.preventDefault(); const k = (n + opts.length) % opts.length; pick(k, true); opts[k].focus(); });
    root.append(...[head, box, msg].filter(Boolean));
    const start = sizes.findIndex((s) => s.label === value);
    if (!add) { if (start >= 0) requestAnimationFrame(() => pick(start, false)); else { opts[0] && (opts[0].tabIndex = 0); say(null); if (ind) ind.hidden = true; } }
    new ResizeObserver(() => place(true)).observe(box);
    root.set = (v) => { const i = sizes.findIndex((s) => s.label === v); if (i >= 0) pick(i, false); };
    Object.defineProperty(root, 'value', { get: () => value });
    return root;
  }

  // ---------- strona komponentu ----------
  const CLOTHES = (p) => [['XS', 'EU 34'], ['S', 'EU 36'], ['M', 'EU 38'], ['L', 'EU 40'], ['XL', 'EU 42']].map(([label, sub], i) => ({ label, sub: p.sub ? sub : null, state: p.out && i === 0 ? 'out' : p.low && i === 3 ? 'low' : 'available', left: 2 }));
  const SHOES = (p) => [['38', '449 zł'], ['39', '449 zł'], ['40', '429 zł'], ['41', '449 zł'], ['42', '469 zł'], ['43', '449 zł'], ['44', '489 zł']].map(([label, sub], i) => ({ label, sub: p.sub ? sub : null, state: p.out && (i === 1 || i === 6) ? 'out' : p.low && i === 4 ? 'low' : 'available', left: 1 }));
  const BASE = { look: 'pills', mode: 'select', sizes: 'clothing', title: true, guide: true, sub: false, low: true, out: true, unavailable: 'strike', notify: true };
  const make = (p = {}) => { const q = { ...BASE, ...p }; return sizePicker({ look: q.look, mode: q.mode, sizes: q.sizes === 'shoes' ? SHOES(q) : CLOTHES(q), value: q.value ?? (q.sizes === 'shoes' ? '42' : 'M'), title: q.title ? 'Rozmiar' : null, guide: q.guide, notify: q.notify, unavailable: q.unavailable }); };
  const box = (el, w = 1) => D.fill(h('div', { class: 'ds-size-demo' }, el), w);
  D.sizePickerDemo = (p) => box(make(p));
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  def({ id: 'size-picker', name: 'Size picker', level: 'Molecules', group: 'Formularze', uses: ['link', 'button'], summary: 'Wybór rozmiaru w dwóch formach dla dwóch skrajnych kontekstów: Pills (sklep: pigułki ze stanem i podpisem) i List (butik: typograficzna lista). Wybór zostaje na stronie produktu, a w Product card klik od razu dodaje.',
    props: [seg('look', 'Look', ['pills', 'grid', 'list'], 'pills', 'variant'), seg('mode', 'Mode', ['select', 'add'], 'select', 'variant'),
      seg('sizes', 'Sizes', ['clothing', 'shoes'], 'clothing', 'part'),
      { key: 'title', label: 'Header', type: 'bool', def: true, g: 'part', when: (v) => v.mode !== 'add' },
      { key: 'guide', label: 'Size guide', type: 'bool', def: true, g: 'part', when: (v) => v.mode !== 'add' && v.title },
      { key: 'sub', label: 'Subtitle', type: 'bool', def: false, g: 'part' },
      { key: 'low', label: 'Low stock', type: 'bool', def: true, g: 'part' },
      { key: 'out', label: 'Out of stock', type: 'bool', def: true, g: 'part' },
      seg('unavailable', 'Unavailable', ['strike', 'dashed', 'muted'], 'strike', 'part', { when: (v) => v.out }),
      { key: 'notify', label: 'Notify me', type: 'bool', def: true, g: 'behavior', when: (v) => v.mode !== 'add' && v.out }],
    render: (p) => ({ el: box(make(p)), code: `DSC.sizePicker({\n  look: '${p.look}',${p.mode === 'add' ? " mode: 'add'," : ''}\n  sizes: [{ label: '${p.sizes === 'shoes' ? '38' : 'XS'}'${p.sub ? `, sub: '${p.sizes === 'shoes' ? '449 zł' : 'EU 34'}'` : ''}${p.out ? ", state: 'out'" : ''} }, …${p.low ? ", { label: 'L', state: 'low', left: 2 }" : ''}],${p.mode !== 'add' ? `\n  value: 'M',${p.title ? '' : ' title: null,'}${p.title && !p.guide ? ' guide: false,' : ''}${p.out && !p.notify ? ' notify: false,' : ''}${p.out && p.unavailable !== 'strike' ? ` unavailable: '${p.unavailable}',` : ''}\n  onChange: (v) => …,` : '\n  onAdd: (v) => …,'}\n})` }),
    states: () => [['Pills: sklep, wybrane M, L na wyczerpaniu, XS wyprzedany', box(make())], ['Pills: buty z ceną pod rozmiarem', box(make({ sizes: 'shoes', sub: true }), 2)], ['Wybrany wyprzedany rozmiar: „Powiadom, gdy wróci”', box(make({ value: 'XS' }))],
      ['Grid: kwadratowe pola sklejone wspólną kreską', box(make({ look: 'grid', sizes: 'shoes', sub: true }), 2)], ['Wyprzedany rozmiar: przekreślenie, przerywana ramka, wygaszenie', h('div', { class: 'ds-size-cmp' }, box(make({ value: 'S' })), box(make({ value: 'S', unavailable: 'dashed' })), box(make({ value: 'S', unavailable: 'muted' })))], ['List: butik, typograficzna lista', box(make({ look: 'list', sub: true }))], ['Add: szybkie dodanie (jak w Product card)', box(make({ mode: 'add' }))]],
    anatomy: { parts: ['Nagłówek: „Rozmiar: M” z bieżącym wyborem i Link „Tabela rozmiarów”', 'Opcje: pigułki (Pills) albo wiersze listy (List) z wartością, opcjonalnym podpisem (cena, przelicznik) i notką stanu', 'Znacznik wyboru (Pills): jeden kształt, który przepływa do wybranej opcji', 'Stan: ostatnie sztuki to kropka w rogu pola (pełna informacja pod wyborem), niedostępny przekreślony, w przerywanej ramce albo wygaszony (Unavailable)', 'Komunikat pod spodem: przy niedostępnym rozmiarze Button „Powiadom, gdy wróci”, potem potwierdzenie'], fig: () => box(make()) },
    guide: ['Która forma', ['', 'Pills', 'Grid', 'List'], [['Kontekst', 'Sklep, dużo rozmiarów, szybki wybór.', 'Marka powściągliwa, surowa: kwadraty, kreski, porządek.', 'Butik, mało rozmiarów, liczy się spokój i słowo.'], ['Pokazuje', 'Wartość, podpis (cena, pojemność), stan w pigułce.', 'To samo w sklejonych polach.', 'Wartość, przelicznik i stan słowami w jednym wierszu.'], ['Wybór', 'Znacznik przepływa do pigułki.', 'Znacznik przepływa do pola.', 'Wybrany wiersz ciemnieje, pozostałe przygasają.']],
      'Tryb', ['', 'Kiedy'], [['Select', 'Strona produktu: wybór zostaje, potem „Dodaj do koszyka”.'], ['Add', 'Product card: klik w rozmiar od razu dodaje; niedostępne wyłączone.']]],
    behaviour: ['W trybie Select wybór zostaje i pokazuje się w nagłówku. Znacznik przepływa do nowej pigułki zamiast przeskakiwać.', 'Niedostępny rozmiar jest przekreślony po skosie, ale da się go wybrać: pod spodem pojawia się „Rozmiaru M chwilowo nie ma” i Button „Powiadom, gdy wróci”, a po kliknięciu potwierdzenie.', 'Ostatnie sztuki to mała kropka w rogu pola; po wybraniu takiego rozmiaru pod spodem stoi „Ostatnie 2 w rozmiarze L”, a liczba się przewija. W List stan jest słowem w wierszu.', 'Unavailable ustala wygląd niedostępnego rozmiaru: przekreślenie po skosie, przerywana ramka (puste miejsce) albo samo wygaszenie.', 'W trybie Add klik w rozmiar od razu dodaje i ogłasza „Dodano, rozmiar M”; niedostępne są wyłączone.', 'Kształt pigułek to rola --radius-pill: kreator może ją ustawić na kwadrat. Grid to osobny układ: pola sklejone wspólną kreską.', 'Na później: przełącznik systemu rozmiarów EU / UK / US (dane mają miejsce na przelicznik).'],
    a11y: ['Select to radiogroup z nazwą z nagłówka: Tab wchodzi na wybraną opcję, strzałki zmieniają wybór, Home i End skaczą na skraj.', 'Każda opcja ma nazwę ze stanem, np. „XS, niedostępny” albo „L, ostatnie 2”.', 'Add to grupa zwykłych przycisków „Dodaj rozmiar M”; potwierdzenie ma rolę status.'] }, 'segmented');
  Object.assign(D, { sizePicker });
})();
