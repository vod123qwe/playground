// Swiss: festiwal muzyki elektronicznej „Kontrast” z komponentów Twilla (DSC.*). Układ na 12 kolumnach, siatka widoczna cienkimi liniami (przełącznik). Moduły lokalne mają prefiks sw- (luki w docs/SWISS.md).
(function () {
  const D = DSC, { h } = D, app = document.getElementById('app');
  // kolumny: --c = ile kolumn na komputerze, --s = od której, --m = ile na telefonie (4 kolumny)
  const cell = (cls, cs, ...c) => { const [span, start, mob] = cs; return h('div', { class: 'sw-cell ' + cls, 'data-local': cls.includes('sw-fill') ? 'Moduł wypełniony kolorem' : cls.includes('sw-set') ? 'Kafelek setu' : null, style: `--c:${span};${start ? `--s:${start};` : ''}--m:${mob || 4}` }, ...c); };
  // etykiety i indeksy „( 02 )” to Heading xs z Twilla, liczby to Rolling number (DSC.roll), opisy to rola tekstu t-subhead
  const lab = (t) => D.heading({ size: 'xs', title: t });
  const idx = (n) => D.heading({ size: 'xs', title: `( ${n} )` });
  const txt = (t, c = '') => h('p', { class: 't-subhead ' + c }, t);
  const num = (n) => { const el = h('span', { class: 'ds-roll sw-num' }); D.roll(el, n, true); return el; };
  const row = (cls, ...c) => h('div', { class: 'sw-row ' + cls }, ...c);

  // ---------- nagłówek: Site header ----------
  const header = D.siteHeader({ variant: 'classic', brand: 'Kontrast', search: 'none', links: ['Timetable', 'Line-up', 'Sety', 'Bilety'].map((l) => ({ label: l, href: '#' + l.toLowerCase() })) });

  // ---------- hero: plakat ----------
  const hero = h('section', { class: 'sw-hero', 'data-local': 'Hero plakatowy', 'aria-label': 'Kontrast, festiwal muzyki elektronicznej' },
    row('sw-hero__top',
      cell('', [3, 1], idx('01'), txt('Festiwal muzyki elektronicznej')),
      cell('', [3, 4], lab('Miejsce'), txt('Kraków, dawna zajezdnia')),
      cell('', [3, 7], lab('Termin'), txt('12 do 14 czerwca 2027')),
      cell('sw-hero__cta', [2, 10], D.button({ label: 'Kup bilet', size: 'md', href: '#bilety' }))),
    row('sw-hero__word',
      cell('sw-giantcell', [11, 1, 3], h('h1', { class: 'sw-giant', 'data-local': 'Napis plakatowy' }, h('span', {}, 'Kon'), h('span', {}, 'trast'))),
      h('p', { class: 'sw-vert t-label-3', 'data-local': 'Tekst pionowy', 'aria-hidden': 'true' }, 'Techno / House / Live / Kraków')),
    row('sw-hero__stats',
      ...[['03', 'dni'], ['36', 'artystów'], ['04', 'sceny']].map(([n, t], i) => cell('sw-stat', [3, 1 + i * 3, 2], idx(n), num(n), txt(t))),
      cell('sw-fill sw-hero__sign', [3, 10, 2],  lab('Wyprzedaż'), txt('Sobota prawie pełna', 'sw-strong'))));

  const secHead = (n, title, text) => row('sw-head', cell('', [2, 1, 1], idx(n)), cell('', [10, 3, 3], D.heading({ size: 'xl', title, text })));

  // ---------- timetable: kafelki w modułach siatki (dzień = wiersz: pionowa etykieta + 5 setów po 2 kolumny) ----------
  const DAYS = [
    ['Pt', '12.06', [['20:00', 'Rurka', 'Scena Hala'], ['21:30', 'Mira Sol', 'Scena Hala'], ['22:30', 'Vanta', 'Scena Główna'], ['00:30', 'Ilsa Kord', 'Scena Główna'], ['02:30', 'Halo Sept', 'Podziemie']]],
    ['Sob', '13.06', [['19:00', 'Oktawa', 'Dziedziniec'], ['21:00', 'Tide Code', 'Scena Hala'], ['23:00', 'Orbit Nine', 'Scena Główna'], ['01:00', 'Nocny Lot', 'Scena Główna'], ['03:00', 'Vanta b2b Rurka', 'Podziemie']]],
    ['Nd', '14.06', [['16:00', 'Mira Sol', 'Dziedziniec'], ['18:00', 'Halo Sept', 'Scena Hala'], ['20:00', 'Ilsa Kord', 'Scena Główna'], ['22:00', 'Oktawa live', 'Scena Główna'], ['23:59', 'Orbit Nine', 'Zamknięcie']]]
  ];
  const timetable = h('section', { class: 'sw-sec', id: 'timetable', 'data-local': 'Timetable' },
    secHead('02', 'Timetable', 'Trzy dni, cztery sceny. Najważniejszy set dnia jest w kolorze.'),
    ...DAYS.map(([d, date, sets], di) => row('sw-tt', 
      cell('sw-tt__day', [2, 1, 4], h('span', { class: 'sw-tt__d' }, d), h('span', { class: 'sw-tt__n' }, date)),
      ...sets.map(([t, n, w], i) => cell('sw-set' + (i === 2 ? ' sw-fill' : ''), [2, 3 + i * 2, 2], h('span', { class: 't-label-2' }, `( ${t} )`), h('span', { class: 'sw-set__n' }, n), h('span', { class: 'sw-set__w t-label-3' }, w))))));

  // ---------- line-up: Name list (Twill), Inline z kółkami; krój i kolor sygnałowy z bloku kreatora w app.css ----------
  const NAMES = ['Vanta', 'Ilsa Kord', 'Orbit Nine', 'Nocny Lot', 'Mira Sol', 'Halo Sept', 'Rurka', 'Oktawa'];
  const lineup = h('section', { class: 'sw-sec', id: 'line-up' },
    secHead('03', 'Line-up', 'Osiem nazwisk z trzydziestu sześciu. Godziny i sceny w timetable.'),
    row('sw-lu', cell('', [12, 1, 4], DSC.nameList({ variant: 'inline', size: 'xl', label: 'Line-up', items: NAMES.map((name) => ({ name, href: '#timetable' })) }))));

  // ---------- headlinerzy: Product card, Minimal ----------
  const HEAD = [['Vanta', 'Pt, ( 22:30 ), Scena Główna', 1], ['Ilsa Kord', 'Pt, ( 00:30 ), Scena Główna', 4], ['Orbit Nine', 'Sob, ( 23:00 ), Scena Główna', 6], ['Nocny Lot', 'Sob, ( 01:00 ), Scena Główna', 9]];
  const heads = h('section', { class: 'sw-sec', id: 'headlinerzy' },
    secHead('04', 'Headlinerzy', null),
    row('sw-cards', ...HEAD.map(([name, meta, ph], i) => cell('sw-card', [3, 1 + i * 3, 2], D.productCard({ variant: 'minimal', name, meta, media: { src: D.photo(ph), alt: name } })))));

  // ---------- sety do planu: Product card, Editorial ----------
  const SETS = [['Mira Sol: ambient o wschodzie', 'Nd, ( 16:00 ), Dziedziniec', 2], ['Halo Sept: live z modularu', 'Pt, ( 02:30 ), Podziemie', 7], ['Oktawa: set zamykający', 'Nd, ( 22:00 ), Scena Główna', 10]];
  const sets = h('section', { class: 'sw-sec', id: 'sety' },
    secHead('05', 'Twój plan', 'Dodaj sety, których nie chcesz przegapić. Zobaczysz je w aplikacji festiwalu.'),
    row('sw-cards', ...SETS.map(([name, meta, ph], i) => cell('sw-card', [4, 1 + i * 4], D.productCard({ variant: 'editorial', name, meta, add: 'button', addLabel: 'Dodaj do planu', addDone: 'W planie', media: { src: D.photo(ph), alt: name } })))));

  // ---------- bilety: Size picker w wyglądzie grid ----------
  const picker = D.sizePicker({ look: 'grid', title: 'Dzień', guide: false, value: 'Pt', sizes: [{ label: 'Pt', sub: '12.06' }, { label: 'Sob', sub: 'Wyprzedane', state: 'out' }, { label: 'Nd', sub: '14.06', state: 'low', left: 40 }, { label: 'Karnet 3 dni', sub: '320 zł' }], notify: false });
  const buy = D.button({ label: 'Kup bilet', size: 'lg', onClick: () => D.toast({ variant: 'success', title: 'Bilet w koszyku', text: 'To tylko próbny ekran' }) });
  const tickets = h('section', { class: 'sw-sec', id: 'bilety' },
    row('sw-buy',
      cell('sw-buy__t', [6, 1, 4], idx('06'), D.heading({ size: 'xl', title: 'Wybierz dzień', text: 'Jeden dzień albo karnet na całość. Dzień z ostatnimi biletami ma kropkę.' })),
      cell('sw-fill sw-buy__p', [6, 7, 4], lab('Bilety'), picker, h('div', { class: 'sw-buy__a' }, D.price({ value: 320, size: 'lg' }), buy), txt('Wiek 18+, wstęp z dokumentem'))));

  // ---------- stopka: Site footer, Bold ----------
  const footer = D.siteFooter({ variant: 'bold', brand: 'Kontrast', tagline: 'Festiwal muzyki elektronicznej, Kraków.', newsletter: null, region: null, social: ['Instagram', 'Behance'], legal: ['Regulamin', 'Prywatność'],
    columns: [{ title: 'Program', items: ['Piątek', 'Sobota', 'Niedziela'] }, { title: 'Bilety', items: ['Dzień', 'Karnet', 'Grupy'] }, { title: 'Festiwal', items: ['Sceny', 'Dojazd', 'Kontakt'] }] });

  // ---------- siatka na wierzchu: per sekcja (rytm), linie wyrastają od dołu, gdy sekcja wjeżdża w widok ----------
  const gridOf = (sec) => { sec.classList.add('sw-hasgrid'); sec.append(h('div', { class: 'sw-g', 'aria-hidden': 'true', 'data-tw-skip': '' }, ...Array.from({ length: 12 }, (_, i) => h('i', { style: `--n:${i}` })))); return sec; };
  [hero, timetable, heads, tickets].forEach(gridOf);          // sekcje z liniami; line-up, sety i stopka są bez
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.querySelector(':scope > .sw-g').dataset.in = ''; io.unobserve(e.target); } }), { threshold: calm ? 0 : 0.12 });
  setTimeout(() => document.querySelectorAll('.sw-hasgrid').forEach((n) => io.observe(n)), 0);
  const tog = D.switch({ label: 'Pokaż siatkę', checked: true, onChange: (v) => (page.dataset.grid = v ? 'on' : 'off') });
  tog.setAttribute('data-tw-skip', '');
  const page = h('div', { class: 'sw', 'data-grid': 'on' }, header, h('main', { class: 'sw-main' }, h('div', { class: 'sw-in' }, hero, timetable, lineup, heads, sets, tickets)), footer, h('div', { class: 'sw-tools' }, tog));
  app.append(page);
})();
