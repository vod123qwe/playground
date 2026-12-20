/* Komputer i telefon: co się zmienia w komponencie, na trzech poziomach. Jedno źródło dla strony „Komputer i telefon” i sekcji w Wytycznych komponentu. */
(() => {
  const { h } = DSC, V = 'Wartości', U = 'Układ', F = 'Forma';
  const LIST = [F, 'Menu pod polem.', 'Do 6 opcji menu pod polem. Od 7 opcji arkusz od dołu.'], ROWS = [V, 'Wiersz 44 px, tekst 15 px.', 'Wiersz 48 px, w arkuszu 52 px. Tekst 16 px.'];
  const DATA = {
    button: [[V, 'Kolor reaguje na najechanie.', 'Nie ma najechania, reaguje sam nacisk.'], [U, 'Szerokość z napisu.', 'Główna akcja na dole ekranu na całą szerokość (data-block).']],
    'icon-button': [[V, 'Nazwa w dymku po najechaniu.', 'W grupie nazwa po przytrzymaniu. Ważną akcję podpisz na stałe.']],
    chip: [[U, 'Filtry łamią się do kolejnej linii.', 'Jeden rząd przewijany w bok, żeby nie zabrał pół ekranu.']],
    tooltip: [[F, 'Po najechaniu (350 ms) i po wejściu z klawiatury.', 'Po przytrzymaniu (450 ms), znika 1,2 s po puszczeniu. Nie może być jedynym miejscem ważnej informacji.']],
    'text-field': [[V, 'Rozmiar md, a sm w gęstych panelach.', 'Zawsze md. Pole sm ma 38 px i trudno w nie trafić palcem.'], [F, 'Zwykła klawiatura.', 'Klawiatura dopasowana do treści: ustaw inputType (email, tel, url).']],
    'search-field': [[V, 'Tekst 15 px.', 'Tekst 16 px. Przy mniejszym iPhone powiększa całą stronę.']],
    menu: [ROWS, LIST],
    select: [ROWS, LIST, [F, 'Menu pod polem.', 'W otwartym arkuszu lista wchodzi w głąb tego samego arkusza, ze strzałką wstecz.'], ['Zamykanie', 'Klik obok albo Esc.', 'Dotknięcie obok, X albo ściągnięcie arkusza w dół.']],
    'multi-select': [ROWS, [F, 'Menu pod polem, wybór od razu widać w polu.', 'Z wyszukiwarką zawsze arkusz, a na dole przycisk Gotowe. Wybór też działa od razu, Gotowe tylko zamyka.'], ['Klawiatura', 'Wyszukiwarka ma fokus od razu.', 'Wysuwa się dopiero po dotknięciu wyszukiwarki, inaczej zasłoniłaby pół listy.']],
    country: [ROWS, [F, 'Szuka się w samym polu, lista jest pod nim.', 'Dotknięcie pola otwiera arkusz z osobną wyszukiwarką.'], ['Klawiatura', 'Pisać można od razu.', 'Wysuwa się dopiero po dotknięciu wyszukiwarki. Najczęstsze kraje są na górze, więc często nie jest potrzebna.']],
    phone: [ROWS, [F, 'Lista kierunkowych pod polem.', 'Lista kierunkowych w arkuszu. Po wyborze wracasz do numeru.'], ['Klawiatura', 'Zwykła.', 'Numeryczna (type="tel").']],
    dialog: [[F, 'Okno na środku.', 'Krótkie zadanie: Sheet. Z obrazem: pełny ekran. Decyzja: małe okno.'], [U, 'Dwa przyciski obok siebie.', 'Jeden pod drugim, główny u góry.']],
    'side-panel': [[F, 'Panel z boku: nad stroną albo obok niej.', 'overlay: wysoki Sheet. docked: dolne 56% ekranu, scena zostaje nad nim.'], [U, 'Dwa przyciski obok siebie.', 'Jeden pod drugim, główny u góry.']],
    segmented: [[U, 'Szerokość z opcji.', 'Cała szerokość, najwyżej 3 opcje z tekstem albo 5 z samą ikoną.']],
    tabs: [[V, 'Najechanie zapowiada kartę.', 'Bez zapowiedzi, reaguje dotknięcie.'], [U, 'Layout hug: karty obok siebie od lewej.', 'Layout fill przy 2–4 kartach. Przy większej liczbie pasek przewija się palcem.']],
    option: [[U, 'Grid do 3 opcji obok siebie.', 'Tiles albo list, jedna pod drugą. W bardzo wąskim miejscu wartość schodzi pod opis.']],
    card: [[V, 'Najechanie przybliża obraz i przesuwa strzałkę.', 'Reaguje sam nacisk.'], [U, 'Siatka 2–4 kolumn.', 'Jedna kolumna albo rząd przewijany w bok.']],
  };
  Object.assign(DATA, DSC.moreForms || {});
  const table = (rows) => h('table', { class: 'tbl tbl--dev' }, h('thead', {}, h('tr', {}, ...['Co', 'Komputer', 'Telefon'].map((x) => h('th', {}, x)))), h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((x, i) => h('td', i ? {} : { style: 'font-weight:var(--fw-semibold);white-space:nowrap' }, x))))));
  const LANDS = DSC.COUNTRIES.slice(0, 12).map((k) => ({ value: k.c, label: k.n, lead: k.c }));
  const frame = (n, cap) => h('figure', { class: 'dev-fig' }, h('div', { class: 'ds-frame', 'data-form': 'mobile' }, DSC.textField({ type: 'select', label: 'Kraj dostawy', options: LANDS.slice(0, n), value: 'PL', helper: 'Dotknij, żeby otworzyć' })), h('figcaption', {}, cap));
  window.FORMS = { DATA, table, frame,
    // komponent, który ma już własną tabelę komputer / telefon, nie dostaje drugiej
    section: (c) => (DATA[c.id] && ![c.guide, c.guide2].some((g) => g && g[1].includes('Telefon')) ? h('section', {}, h('h2', { class: 'h2' }, 'Komputer i telefon'), table(DATA[c.id])) : null) };
})();
