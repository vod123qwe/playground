/* Twill · Układ: prymitywy do składania stron bez własnego CSS (Jarek 21.12, po teście agentem na landingu Glina: 19 własnych reguł CSS na kontener, rytm i siatkę).
   Stack (jedno pod drugim), Inline (obok siebie z zawijaniem), Grid (12 kolumn: start, szerokość i wiersz każdego elementu, osobno dla telefonu, tabletu i komputera),
   Section (szerokość treści, rytm odstępów, tło, pełny ekran albo pełny ekran z marginesem jak w projekcie Wypad).
   Do systemu idzie fundament; konkretne kompozycje (np. szwajcarskie, z wąską kolumną i boksami rozrzuconymi po siatce) to przykłady w dokumentacji, nie osobne komponenty.
   Progi szerokości (breakpointy): telefon poniżej 600, tablet od 600, komputer od 900, szeroki od 1200. Grid i Section liczą je od szerokości swojego pojemnika (container queries),
   więc ten sam układ działa na stronie, w panelu bocznym i w karcie. */
(function () {
  const D = DSC, { h } = D, C = D.components;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const BP = { sm: 600, md: 900, lg: 1200 };
  const kids = (c) => [].concat(c || []).filter((x) => x != null && x !== false).map((x) => (typeof x === 'string' ? document.createTextNode(x) : x));
  const gapOf = (g) => (+g === 0 ? '0px' : `var(--space-${g})`);

  // ---------- Stack ----------
  // o: { gap (krok skali odstępów 1–13, domyślnie 5), align: 'stretch' | 'start' | 'center' | 'end', children, as (znacznik, domyślnie div) }
  function stack(o = {}) { const el = h(o.as || 'div', { class: 'ds-lay-stack', 'data-align': o.align && o.align !== 'stretch' ? o.align : null }, ...kids(o.children)); el.style.setProperty('--g', gapOf(o.gap ?? 5)); return el; }

  // ---------- Inline ----------
  // o: { gap (1–13, domyślnie 3), align: 'center' | 'start' | 'end' | 'baseline', justify: 'start' | 'center' | 'end' | 'between', wrap (domyślnie tak), children }
  function inline(o = {}) { const el = h(o.as || 'div', { class: 'ds-lay-inline', 'data-align': o.align && o.align !== 'center' ? o.align : null, 'data-justify': o.justify && o.justify !== 'start' ? o.justify : null, 'data-nowrap': o.wrap === false ? '' : null }, ...kids(o.children)); el.style.setProperty('--g', gapOf(o.gap ?? 3)); return el; }

  // ---------- Grid ----------
  // o: { cols (domyślnie 12), gap (0–13, domyślnie 7; 0 = kafle stykają się krawędziami), rowGap, divided (cienkie linie między komórkami, jak boksy), guides (pokaż kolumny),
  //      items: [węzeł | { node, span, start, row, rows, align, layer, shift, subgrid }] }
  //   layer 0–2: elementy w tych samych komórkach nakładają się, wyższa warstwa na wierzchu (kolaż, tekst na zdjęciu);
  //   shift: { x, y } w krokach skali odstępów (np. { y: -7 }): celowe złamanie siatki, element wychodzi poza swoją linię (od tabletu w górę);
  //   subgrid: [items] zamiast node: komórka sama jest siatką na liniach rodzica, więc treść w boksie trzyma te same kolumny co strona.
  //   span: liczba (komputer) albo { base, md, lg }: base telefon (domyślnie cała szerokość), md tablet (domyślnie jak lg), lg komputer.
  //   start i row: liczba albo { md, lg }; rows: ile wierszy zajmuje (boks wysoki w bento). Na telefonie elementy idą po kolei, chyba że dostaną base.
  function grid(o = {}) {
    const cols = o.cols || 12, inner = h('div', { class: 'ds-lay-grid__in' }), root = h('div', { class: 'ds-lay-grid', 'data-guides': o.guides ? '' : null, 'data-divided': o.divided ? '' : null, 'data-flush': +(o.gap ?? 7) === 0 ? '' : null }, inner);
    root.style.setProperty('--cols', cols); root.style.setProperty('--g', gapOf(o.gap ?? 7)); if (o.rowGap != null) root.style.setProperty('--rg', gapOf(o.rowGap));
    if (o.guides) inner.append(h('div', { class: 'ds-lay-grid__guides', 'aria-hidden': 'true' }, ...Array.from({ length: cols }, () => h('i'))));
    const by = (v, k) => (v == null ? null : typeof v === 'object' ? v[k] : k === 'lg' ? v : null);
    const stepVar = (n) => (n ? `calc(var(--space-${Math.abs(n)}) * ${Math.sign(n)})` : '0px');
    const cellOf = (it, max) => {
      const x = it instanceof Node ? { node: it } : it, sp = typeof x.span === 'object' ? x.span : { lg: x.span ?? max };
      const lg = sp.lg ?? max, md = sp.md ?? lg, base = sp.base ?? max;
      const c = h('div', { class: 'ds-lay-grid__c' + (x.subgrid ? ' ds-lay-grid__c--sub' : ''), 'data-align': x.align || null, 'data-shift': x.shift ? '' : null, 'data-layer': x.layer ? String(x.layer) : null }, ...(x.subgrid ? x.subgrid.flatMap((y) => [cellOf(y, Math.min(lg, max)), ' ']) : kids(x.node)));
      const set = (k, v) => v != null && c.style.setProperty(k, String(v));
      set('--sb', Math.min(base, max)); set('--sm', Math.min(md, max)); set('--sl', Math.min(lg, max));
      set('--stm', by(x.start, 'md') ?? by(x.start, 'lg')); set('--stl', by(x.start, 'lg')); set('--rwm', by(x.row, 'md') ?? by(x.row, 'lg')); set('--rwl', by(x.row, 'lg')); set('--rows', x.rows);
      if (x.layer != null) set('--layer', Math.max(0, Math.min(2, x.layer)));
      if (x.shift) { set('--sx', stepVar(x.shift.x || 0)); set('--sy', stepVar(x.shift.y || 0)); }
      return c; };
    // spacja między komórkami: siatka jej nie pokazuje, a tekst komórek nie skleja się przy kopiowaniu i w czytniku („Kafel 6 kolumnKafel”)
    for (const it of o.items || []) inner.append(cellOf(it, cols), ' ');
    return root;
  }

  // ---------- Section ----------
  // o: { width: 'text' | 'content' | 'wide' | 'full', space: 'none' | 'sm' | 'md' | 'lg' (odstęp nad i pod treścią; none = treść dochodzi do kreski nagłówka), tone: 'default' | 'sunken' | 'inverse',
  //      bleed: 'contained' (tło w szerokości treści, zaokrąglone) | 'full' (tło od krawędzi do krawędzi) | 'inset' (pełny ekran z marginesem i zaokrągleniem, jak w Wypadzie),
  //      pad (marginesy boczne, domyślnie tak; false + bleed full + width full = treść na 100% ekranu, np. mozaika zdjęć), as ('section'), label (nazwa regionu dla czytnika), children }
  function section(o = {}) {
    const tone = ['sunken', 'inverse'].includes(o.tone) ? o.tone : 'default', theme = tone === 'inverse' ? (/dark/i.test(document.documentElement.dataset.theme || '') ? 'light' : 'dark') : null;
    const inner = h('div', { class: 'ds-lay-sec__in' }, ...kids(o.children));
    return h(o.as || 'section', { class: 'ds-lay-sec', 'data-width': o.width || 'content', 'data-space': o.space || 'md', 'data-tone': tone, 'data-bleed': o.bleed || 'full', 'data-pad': o.pad === false ? 'none' : null, 'data-theme': theme, 'aria-label': o.label || null }, inner);
  }
  Object.assign(D, { stack, inline, grid, section, BREAKPOINTS: BP });

  // ---------- dokumentacja ----------
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  /* klocek przykładowy: szare pole z podpisem, żeby było widać układ, nie treść */
  const box = (t, tall) => h('div', { class: 'lay-demo', 'data-tall': tall ? '' : null }, t);
  const wide = (el) => { const f = D.fill(h('div', { class: 'lay-frame' }, el), 3); f.style.maxWidth = 'none'; return f; };
  const GAPS = ['2', '3', '5', '7', '9'];

  def({ id: 'stack', name: 'Stack', level: 'Atoms', group: 'Układ', summary: 'Rzeczy jedna pod drugą z odstępem ze skali. Tytuł, opis i przyciski; pola formularza; karty w kolumnie. Zamiast własnego marginesu pod każdym elementem.',
    props: [seg('gap', 'Gap', GAPS, '5', 'variant'), seg('align', 'Align', ['stretch', 'start', 'center', 'end'], 'stretch', 'variant'), { key: 'items', label: 'Items', type: 'range', min: 2, max: 6, def: 3, g: 'part' }],
    render: (p) => ({ el: D.fill(h('div', { class: 'lay-frame' }, stack({ gap: +p.gap, align: p.align, children: Array.from({ length: +p.items }, (_, i) => box(['Tytuł', 'Opis', 'Akcje', 'Czwarty', 'Piąty', 'Szósty'][i])) })), 1.5), code: `DSC.stack({\n  gap: ${p.gap},${p.align !== 'stretch' ? `\n  align: '${p.align}',` : ''}\n  children: [tytuł, opis, akcje],\n})` }),
    states: () => [['Gap 3: zwarte (tytuł i opis)', D.fill(stack({ gap: 3, children: [box('Tytuł'), box('Opis')] }), 1)], ['Gap 7: oddech między grupami', D.fill(stack({ gap: 7, children: [box('Nagłówek sekcji'), box('Treść'), box('Akcje')] }), 1)], ['Align center: krótkie rzeczy na środku', D.fill(stack({ gap: 5, align: 'center', children: [box('Ikona'), box('Tytuł pustego stanu'), box('Przycisk')] }), 1)]],
    anatomy: { parts: ['Pojemnik: kolumna flex z odstępem z tokenu --space-N', 'Dzieci: dowolne węzły, bez własnych marginesów zewnętrznych'], fig: () => D.fill(stack({ gap: 5, children: [box('Tytuł'), box('Opis'), box('Akcje')] }), 1) },
    guide: ['Jaki odstęp', ['', 'Kiedy'], [['2–3', 'Rzeczy, które czytamy razem: tytuł i podpis, etykieta i pole.'], ['5', 'Elementy jednej grupy: pola formularza, wiersze ustawień.'], ['7–9', 'Grupy w obrębie sekcji: nagłówek, treść, akcje.']]],
    behaviour: ['Odstęp jest jeden dla wszystkich dzieci i zawsze ze skali odstępów, więc rytm się nie rozjeżdża.', 'Align stretch rozciąga dzieci na szerokość (formularz), start, center i end ustawiają je w poziomie.'],
    a11y: ['Stack niczego nie ogłasza: to tylko układ. Kolejność w kodzie jest kolejnością czytania i przechodzenia fokusem.'] }, 'site-footer');

  def({ id: 'inline', name: 'Inline', level: 'Atoms', group: 'Układ', uses: ['chip', 'button', 'badge'], summary: 'Rzeczy obok siebie w rzędzie, z zawijaniem do następnej linii. Przyciski, filtry, tagi, meta pod tytułem.',
    props: [seg('gap', 'Gap', GAPS, '3', 'variant'), seg('justify', 'Justify', ['start', 'center', 'end', 'between'], 'start', 'variant'), seg('align', 'Align', ['center', 'start', 'end', 'baseline'], 'center', 'variant'), { key: 'items', label: 'Items', type: 'range', min: 2, max: 9, def: 5, g: 'part' }, { key: 'wrap', label: 'Wrap', type: 'bool', def: true, g: 'behavior' }],
    render: (p) => ({ el: D.fill(h('div', { class: 'lay-frame' }, inline({ gap: +p.gap, justify: p.justify, align: p.align, wrap: p.wrap, children: Array.from({ length: +p.items }, (_, i) => D.chip({ label: ['Kuchnia', 'Łazienka', 'Salon', 'Sypialnia', 'Taras', 'Przedpokój', 'Garaż', 'Strych', 'Ogród'][i] })) })), 2), code: `DSC.inline({\n  gap: ${p.gap},${p.justify !== 'start' ? `\n  justify: '${p.justify}',` : ''}${p.align !== 'center' ? `\n  align: '${p.align}',` : ''}${p.wrap ? '' : '\n  wrap: false,'}\n  children: [chip, chip, chip],\n})` }),
    states: () => [['Przyciski akcji, justify end', D.fill(inline({ justify: 'end', children: [D.button({ label: 'Anuluj', variant: 'tonal' }), D.button({ label: 'Zapisz' })] }), 2)], ['Tytuł i akcja na końcach, justify between', D.fill(inline({ justify: 'between', children: [box('Nagłówek'), D.button({ label: 'Zobacz wszystko', variant: 'tonal', size: 'sm' })] }), 2)], ['Tagi z zawijaniem', D.fill(inline({ gap: 2, children: ['Nowość', 'Ręcznie robione', 'Mała seria', 'Kamionka', 'Do zmywarki', 'Matowe'].map((t) => D.badge({ label: t, variant: 'neutral' })) }), 1)]],
    anatomy: { parts: ['Pojemnik: rząd flex z zawijaniem i odstępem z tokenu --space-N', 'Dzieci: dowolne węzły; w przykładach Chip, Button i Badge'], fig: () => D.fill(inline({ children: [box('A'), box('B'), box('C')] }), 1.5) },
    guide: ['Inline czy Grid', ['', 'Kiedy'], [['Inline', 'Rzeczy różnej szerokości, które mogą się zawinąć: przyciski, tagi, filtry.'], ['Grid', 'Rzeczy, które mają stać w równych kolumnach i składać się według progów.']]],
    behaviour: ['Rzeczy zawijają się do następnej linii z tym samym odstępem w pionie i poziomie. Wrap: false trzyma je w jednym rzędzie (wtedy dbaj, żeby się mieściły).', 'Justify between rozpycha pierwszą i ostatnią rzecz na końce (tytuł z akcją).'],
    a11y: ['Inline niczego nie ogłasza. Kolejność w kodzie jest kolejnością czytania; nie odwracaj jej samym CSS.'] }, 'stack');

  /* Grid: przykłady kompozycji (fundament w systemie, układy jako wzory) */
  const SW = () => [{ node: box('Nagłówek, wąska kolumna 3 z 12'), span: { md: 4, lg: 3 }, start: { lg: 1 }, row: { lg: 1 } }, { node: box('Treść na 3/4 szerokości', true), span: { md: 8, lg: 9 }, start: { lg: 4 }, row: { lg: 1 }, rows: 2 }, { node: box('Boks przesunięty'), span: { md: 4, lg: 3 }, start: { lg: 1 }, row: { lg: 2 } },
    { node: box('Boks 1'), span: { md: 4, lg: 3 }, start: { lg: 2 }, row: { lg: 3 } }, { node: box('Boks 2'), span: { md: 4, lg: 4 }, start: { lg: 6 }, row: { lg: 4 } }, { node: box('Boks 3'), span: { md: 4, lg: 3 }, start: { lg: 10 }, row: { lg: 3 } }];
  const LAYOUTS = { equal: () => Array.from({ length: 6 }, (_, i) => ({ node: box('Karta ' + (i + 1)), span: { base: 12, md: 6, lg: 4 } })),
    sidebar: () => [{ node: box('Filtry, 3 z 12', true), span: { md: 4, lg: 3 } }, { node: box('Wyniki, 9 z 12', true), span: { md: 8, lg: 9 } }],
    swiss: SW,
    /* mozaika: bez odstępów, na całą szerokość, kafle stykają się krawędziami (z liniami albo bez) */
    mosaic: () => [{ node: box('1 · Kafel 6 kolumn', true), span: { md: 6, lg: 6 }, rows: 2 }, { node: box('2 · Kafel'), span: { md: 3, lg: 3 } }, { node: box('3 · Kafel'), span: { md: 3, lg: 3 } }, { node: box('4 · Kafel 6 kolumn'), span: { md: 6, lg: 6 } }, { node: box('5 · Kafel'), span: { md: 4, lg: 4 } }, { node: box('6 · Kafel'), span: { md: 4, lg: 4 } }, { node: box('7 · Kafel'), span: { md: 4, lg: 4 } }],
    /* łamanie siatki: zdjęcie i tekst w tych samych komórkach (warstwa), boks przesunięty poza linię */
    collage: () => [{ node: box('Zdjęcie, kolumny 1–7, wiersze 1–3', true), span: { md: 8, lg: 7 }, start: { lg: 1 }, row: { lg: 1 }, rows: 3, layer: 0 }, { node: box('Tekst na zdjęciu, warstwa 1'), span: { md: 6, lg: 5 }, start: { md: 6, lg: 6 }, row: { lg: 2 }, layer: 1, shift: { y: 7 } }, { node: box('Boks przesunięty w górę'), span: { md: 4, lg: 3 }, start: { lg: 10 }, row: { lg: 1 }, shift: { y: -7 } }, { node: box('Podpis pod spodem'), span: { md: 4, lg: 4 }, start: { lg: 9 }, row: { lg: 4 } }],
    /* wewnętrzna siatka: karta na 8 kolumn, w środku tytuł na 3 i treść na 5 kolumn tych samych linii co strona */
    subgrid: () => [{ node: box('Spis, 4 kolumny', true), span: { md: 4, lg: 4 } }, { span: { md: 8, lg: 8 }, subgrid: [{ node: box('Tytuł 3'), span: { md: 3, lg: 3 } }, { node: box('Treść 5', true), span: { md: 5, lg: 5 } }] }],
    bento: () => [{ node: box('Duży boks', true), span: { md: 12, lg: 6 }, rows: 2 }, { node: box('Boks'), span: { md: 6, lg: 3 } }, { node: box('Boks'), span: { md: 6, lg: 3 } }, { node: box('Szeroki boks'), span: { md: 12, lg: 6 } }, { node: box('Boks'), span: { md: 6, lg: 4 } }, { node: box('Boks'), span: { md: 6, lg: 8 } }] };
  def({ id: 'grid', name: 'Grid', level: 'Molecules', group: 'Układ', summary: 'Siatka 12 kolumn. Każdy element mówi, od której kolumny startuje, ile zajmuje i w którym wierszu stoi, osobno dla telefonu, tabletu i komputera. Fundament dla kart, układów z panelem i kompozycji w stylu szwajcarskim.',
    props: [seg('layout', 'Example', ['equal', 'sidebar', 'swiss', 'bento', 'mosaic', 'collage', 'subgrid'], 'equal', 'variant'), seg('gap', 'Gap', ['0', '3', '5', '7', '9'], '7', 'variant'), { key: 'divided', label: 'Dividers', type: 'bool', def: false, g: 'part' }, { key: 'guides', label: 'Column guides', type: 'bool', def: true, g: 'part' }],
    render: (p) => ({ el: wide(grid({ gap: +p.gap, guides: p.guides, divided: p.divided, items: LAYOUTS[p.layout]() })), code: {
      mosaic: `DSC.grid({\n  gap: 0, divided: true,  // kafle stykają się, cienkie linie między nimi\n  items: [{ node: kafel, span: { md: 6, lg: 6 }, rows: 2 }, …],\n})\n// na 100% ekranu: w DSC.section({ bleed: 'full', width: 'full', pad: false })`,
      collage: `DSC.grid({\n  items: [\n    { node: zdjecie, span: 7, start: 1, row: 1, rows: 3, layer: 0 },\n    { node: tekst, span: 5, start: 6, row: 2, layer: 1, shift: { y: 7 } },  // na zdjęciu, zsunięty\n    { node: boks, span: 3, start: 10, row: 1, shift: { y: -7 } },  // wychodzi poza linię\n  ],\n})`,
      subgrid: `DSC.grid({\n  items: [\n    { node: spis, span: 4 },\n    { span: 8, subgrid: [{ node: tytul, span: 3 }, { node: tresc, span: 5 }] },\n  ],\n})`,
      equal: `DSC.grid({\n  items: karty.map((k) => ({ node: k, span: { base: 12, md: 6, lg: 4 } })),\n})`,
      sidebar: `DSC.grid({\n  items: [\n    { node: filtry, span: { md: 4, lg: 3 } },\n    { node: wyniki, span: { md: 8, lg: 9 } },\n  ],\n})`,
      swiss: `DSC.grid({\n  items: [\n    { node: naglowek, span: 3, start: 1, row: 1 },\n    { node: tresc, span: 9, start: 4, row: 1, rows: 2 },\n    { node: boks, span: 4, start: 6, row: 4 },  // boksy rozrzucone po siatce\n  ],\n})`,
      bento: `DSC.grid({\n  items: [\n    { node: duzy, span: { md: 12, lg: 6 }, rows: 2 },\n    { node: boks, span: { md: 6, lg: 3 } },\n    …\n  ],\n})` }[p.layout] + (p.gap !== '7' ? `  // gap: ${p.gap}` : '') }),
    states: () => [['Równe karty: 3 w rzędzie na komputerze, 2 na tablecie, 1 na telefonie', wide(grid({ items: LAYOUTS.equal(), guides: true }))], ['Panel i treść: 3 + 9 kolumn', wide(grid({ items: LAYOUTS.sidebar() }))], ['Szwajcarski: wąska kolumna, treść na 3/4, boksy rozrzucone po siatce', wide(grid({ items: SW(), guides: true }))], ['Bento: duży boks na dwa wiersze i mniejsze wokół', wide(grid({ items: LAYOUTS.bento(), gap: 5 }))],
      ['Mozaika bez odstępów, z liniami między boksami', wide(grid({ items: LAYOUTS.mosaic(), gap: 0, divided: true }))],
      ['Mozaika bez odstępów i bez linii: kafle stykają się krawędziami', wide(grid({ items: LAYOUTS.mosaic(), gap: 0 }))],
      ['Łamanie siatki: tekst na zdjęciu (warstwa) i boks wychodzący poza linię', wide(grid({ items: LAYOUTS.collage(), guides: true }))],
      ['Wewnętrzna siatka: treść karty trzyma linie strony', wide(grid({ items: LAYOUTS.subgrid(), guides: true }))]],
    anatomy: { parts: ['Pojemnik siatki: 12 równych kolumn i odstęp z tokenu; liczy progi od własnej szerokości', 'Komórka: start, szerokość (span) i wiersz, osobno dla telefonu (base), tabletu (md) i komputera (lg)', 'Linie kolumn (guides): pomoc przy projektowaniu, ukryte przed czytnikiem', 'Warstwa (layer 0–2) i przesunięcie (shift): nakładanie i celowe łamanie siatki', 'Wewnętrzna siatka (subgrid): komórka z własnymi komórkami na liniach rodzica', 'Dividers: przy gap 0 cienkie linie między komórkami (boksy)'], fig: () => wide(grid({ guides: true, items: LAYOUTS.sidebar() })) },
    guide: ['Kiedy który wzór', ['', 'Kiedy'], [['Równe karty', 'Lista produktów, projektów, artykułów.'], ['Panel i treść', 'Filtry obok wyników, spis obok tekstu.'], ['Szwajcarski', 'Strona marki i edytorska: wąska kolumna z nagłówkiem, szeroka treść, boksy celowo przesunięte po siatce.'], ['Bento', 'Pokazanie kilku cech naraz, jeden boks ważniejszy.']],
      'Progi szerokości', ['', 'Szerokość pojemnika', 'Co się dzieje'], [['Telefon', 'poniżej 600', 'Wszystko w jednej kolumnie po kolei (albo base).'], ['Tablet', '600–899', 'Wartości md; bez md bierze lg.'], ['Komputer', 'od 900', 'Wartości lg: start, span, wiersz.'], ['Szeroki', 'od 1200', 'Ten sam układ; szerokość trzyma Section.']]],
    behaviour: ['Progi liczą się od szerokości pojemnika, nie okna: ta sama siatka w panelu bocznym składa się jak na tablecie.', 'Start i wiersz działają od tabletu w górę; na telefonie kolejność w kodzie jest kolejnością na ekranie, więc najważniejsze stawiaj najpierw.', 'Rows rozciąga boks na kilka wierszy (bento, wysoka treść obok boksów).', 'Łamanie siatki: elementy z tym samym startem i wierszem nakładają się, layer mówi, który jest na wierzchu; shift przesuwa element o krok skali poza linię. Na telefonie przesunięcia i nakładanie się wyłączają, wszystko stoi po kolei.', 'Gap 0 stawia kafle krawędź w krawędź (mozaika na cały ekran); dividers rysuje cienkie linie między nimi w kolorze podziału.'],
    a11y: ['Kolejność w kodzie jest kolejnością czytania i fokusu, niezależnie od tego, gdzie element stoi na siatce. Przy układach szwajcarskich trzymaj kolejność zgodną z sensem treści.', 'Linie kolumn są tylko podpowiedzią wizualną i są ukryte przed czytnikiem.'] }, 'inline');

  def({ id: 'layout-section', name: 'Section', level: 'Organisms', group: 'Układ', uses: ['stack', 'grid', 'button'], summary: 'Sekcja strony: szerokość treści, rytm odstępów nad i pod, tło. Tło w szerokości treści, od krawędzi do krawędzi albo na pełny ekran z marginesem (jak w projekcie Wypad).',
    props: [seg('bleed', 'Bleed', ['contained', 'full', 'inset'], 'inset', 'variant'), seg('tone', 'Tone', ['default', 'sunken', 'inverse'], 'sunken', 'variant'), seg('width', 'Width', ['text', 'content', 'wide', 'full'], 'content', 'variant'), seg('space', 'Space', ['none', 'sm', 'md', 'lg'], 'md', 'variant'), { key: 'pad', label: 'Side padding', type: 'bool', def: true, g: 'part' }],
    render: (p) => ({ el: wide(h('div', { class: 'lay-page' }, section({ bleed: p.bleed, tone: p.tone, width: p.width, space: p.space, pad: p.pad, children: stack({ gap: 5, children: [box('Nagłówek sekcji'), grid({ gap: 5, items: [1, 2, 3].map((k) => ({ node: box('Karta ' + k), span: { md: 4, lg: 4 } })) })] }) }))), code: `DSC.section({\n  bleed: '${p.bleed}',${p.tone !== 'default' ? `\n  tone: '${p.tone}',` : ''}${p.width !== 'content' ? `\n  width: '${p.width}',` : ''}${p.space !== 'md' ? `\n  space: '${p.space}',` : ''}${p.pad ? '' : '\n  pad: false,'}\n  children: [naglowek, siatka],\n})` }),
    states: () => [['Inset: pełny ekran z marginesem i zaokrągleniem (jak w Wypadzie)', wide(h('div', { class: 'lay-page' }, section({ bleed: 'inset', tone: 'sunken', children: box('Treść sekcji') })))], ['Full: tło od krawędzi do krawędzi, treść w szerokości strony', wide(h('div', { class: 'lay-page' }, section({ bleed: 'full', tone: 'sunken', children: box('Treść sekcji') })))], ['Contained: tło tylko pod treścią', wide(h('div', { class: 'lay-page' }, section({ bleed: 'contained', tone: 'sunken', children: box('Treść sekcji') })))], ['Inverse: odwrócony motyw (ciemna sekcja na jasnej stronie)', wide(h('div', { class: 'lay-page' }, section({ bleed: 'inset', tone: 'inverse', space: 'lg', children: stack({ gap: 3, children: [h('h3', { class: 'lay-h' }, 'Statement'), h('p', {}, 'Ciemna sekcja dostaje własny motyw, więc tekst, przyciski i karty mają właściwe kolory bez nadpisań.'), D.button({ label: 'Działaj' })] }) })))], ['Na 100% ekranu: bez marginesów, mozaika bez odstępów', wide(h('div', { class: 'lay-page' }, section({ bleed: 'full', width: 'full', pad: false, space: 'sm', children: grid({ gap: 0, items: LAYOUTS.mosaic() }) })))], ['Width text: wąska kolumna do czytania', wide(h('div', { class: 'lay-page' }, section({ bleed: 'full', width: 'text', children: box('Akapit tekstu w szerokości wygodnej do czytania') })))]],
    anatomy: { parts: ['Tło sekcji: zwykłe, przygaszone albo odwrócony motyw (inverse dostaje własny data-theme)', 'Bleed: tło w szerokości treści, od krawędzi do krawędzi albo z marginesem i zaokrągleniem', 'Wnętrze: szerokość treści (text, content, wide, full) i marginesy boczne, mniejsze na telefonie', 'Space: odstęp nad i pod treścią z tokenów, płynnie rosnący z szerokością', 'Treść: zwykle Stack z nagłówkiem i Grid z kartami; w przykładzie inverse także Button'], fig: () => wide(h('div', { class: 'lay-page' }, section({ bleed: 'inset', tone: 'sunken', children: box('Treść') }))) },
    guide: ['Który bleed', ['', 'Kiedy'], [['Inset', 'Strona marki: sekcje jak karty na pełną szerokość, z oddechem od krawędzi (Wypad).'], ['Full', 'Pasy tła od krawędzi do krawędzi: stopka, statement, zdjęcie.'], ['Contained', 'Sklep i aplikacja: wyróżniony blok w rytmie strony.']],
      'Która szerokość', ['', 'Kiedy'], [['Text', 'Akapity i artykuł: wygodna długość linii.'], ['Content', 'Domyślna: szerokość strony (1280).'], ['Wide', 'Galerie i duże siatki.'], ['Full', 'Treść od krawędzi do krawędzi (z marginesem bocznym).']]],
    behaviour: ['Marginesy boczne i odstęp nad i pod zmniejszają się, gdy sekcja jest węższa niż 600 (próg telefonu, liczony od pojemnika).', 'Inverse przełącza motyw sekcji (jasny na ciemny i odwrotnie), więc komponenty w środku same dobierają kolory.'],
    a11y: ['Section to element section; z label dostaje nazwę regionu dla czytnika. Bez nazwy jest zwykłym blokiem.', 'Odwrócony motyw zachowuje kontrast z tokenów motywu, nie z ręcznych kolorów.'] }, 'grid');
})();
