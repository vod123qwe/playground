/* Twill · Split button i Button group (benchmark: docs/research/benchmark-time-split-filter.md, Jarek 21.12.2026: „idziemy w tym kierunku”).
   Split button = główna akcja (Button) + strzałka (Button z samą ikoną, osobny przystanek Tab) + Menu akcji podobnych.
   Zasady z benchmarku: jedna wyraźna akcja główna, sama wystarcza do przejścia dalej; w menu mniej niż 6 pozycji i bez powtórzenia głównej (Atlassian, Fluent);
   strzałka obraca się o 180° przy otwarciu (M3); dwa przystanki Tab, Esc wraca na strzałkę (Carbon). Na telefonie zamiast split buttona: przycisk + osobne „więcej”.
   Button group = cienka obudowa: sklejone przyciski jednej sprawy (role="group"). Przełączanie stanu to Segmented, nie Button group. */
(function () {
  const D = DSC, { h } = D, C = D.components;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const SIZES = ['sm', 'md', 'lg'], VARIANTS = ['filled', 'tonal', 'outline'];

  // o: { label, children: [przyciski], attached: true (sklejone, domyślnie) | false (osobne, z odstępem) }
  function buttonGroup(o = {}) {
    return h('div', { class: 'ds-bgroup', role: 'group', 'aria-label': o.label || null, 'data-attached': o.attached === false ? null : '' }, ...(o.children || []));
  }

  // o: { label, icon, variant: filled | tonal | outline, size: sm | md | lg, onClick, items: [{ label, icon, onPick, disabled }],
  //      remember: false (wybór z menu staje się akcją główną, menu zaznacza bieżącą), disabled, pending }
  function splitButton(o = {}) {
    const variant = VARIANTS.includes(o.variant) ? o.variant : 'filled', size = SIZES.includes(o.size) ? o.size : 'md';
    let cur = { label: o.label || 'Zapisz', icon: o.icon, onPick: o.onClick };
    const main = D.button({ label: cur.label, icon: cur.icon, variant, size, disabled: o.disabled, onClick: (e) => cur.onPick && cur.onPick(cur, e) }); main.title = cur.label; // pełna nazwa, gdy etykieta jest skrócona
    const more = D.button({ label: '', icon: 'chevron-down', variant, size, disabled: o.disabled });
    more.classList.add('ds-split__more'); more.querySelector('.ds-btn__label > span:not(.ico)')?.remove();
    const name = (t) => more.setAttribute('aria-label', 'Więcej opcji: ' + t); name(cur.label);
    const all = o.remember ? [cur, ...(o.items || [])] : (o.items || []);
    const items = all.map((it, i) => ({ ...it, ...(o.remember ? { name: 'split', value: String(i), selected: i === 0 } : {}), onPick: () => {
      if (o.remember) { cur = it; main.setLabel(it.label); main.title = it.label; const ic = main.querySelector('.ds-btn__label > .ico'); if (ic) ic.remove(); if (it.icon) main.querySelector('.ds-btn__label').prepend(D.icon(it.icon)); main.toggleAttribute('data-icon', !!it.icon); if (it.icon) main.dataset.icon = 'lead'; name(it.label); }
      if (!o.remember && it.onPick) it.onPick(it); } }));
    D.menuButton(more, items, { title: cur.label });
    const root = buttonGroup({ label: cur.label, children: [main, more] }); root.classList.add('ds-split');
    root.main = main; root.more = more;
    root.setPending = (on, label) => { D.setPending(main, on, label); more.disabled = !!on || !!o.disabled; };
    if (o.pending) root.setPending(true, o.pending === true ? null : o.pending);
    return root;
  }

  const SEND = [{ label: 'Zaplanuj wysyłkę…', icon: 'clock' }, { label: 'Zapisz jako szkic', icon: 'edit' }, { label: 'Wyślij do siebie', icon: 'user' }];
  const EXPORT = [{ label: 'Eksportuj PDF', icon: 'download' }, { label: 'Eksportuj XLSX', icon: 'download' }];
  const row = (...els) => h('div', { style: 'display:flex;gap:var(--space-4);flex-wrap:wrap;align-items:center' }, ...els);

  def({ id: 'split-button', name: 'Split button', level: 'Molecules', group: 'Akcje', uses: ['button', 'menu'],
    summary: 'Jedna akcja główna i strzałka do krótkiego menu akcji podobnych: „Wyślij” i obok „Zaplanuj wysyłkę”, „Zapisz jako szkic”. Dwa przyciski sklejone w Button group, menu z Menu.',
    props: [{ key: 'variant', label: 'Variant', type: 'seg', options: VARIANTS, def: 'filled', g: 'variant' }, { key: 'size', label: 'Size', type: 'seg', options: SIZES, def: 'md', g: 'variant' },
      { key: 'state', label: 'State', type: 'seg', options: ['default', 'open', 'pending', 'disabled'], def: 'default', g: 'state' },
      { key: 'start', label: 'Start icon', type: 'bool', def: true, g: 'part' }, { key: 'start.icon', label: 'Icon', type: 'seg', options: ['send', 'download', 'plus'], def: 'send', of: 'start' },
      { key: 'label', label: 'Label', type: 'text', def: 'Wyślij', g: 'part' }],
    render: (p) => {
      const icon = p.start ? p['start.icon'] : null, items = SEND;
      const el = splitButton({ label: p.label, icon, variant: p.variant, size: p.size, items, disabled: p.state === 'disabled', pending: p.state === 'pending' });
      if (p.state === 'open') { const go = (n = 0) => (el.isConnected ? el.more.click() : n < 30 && setTimeout(() => go(n + 1), 100)); go(); }
      return { el, code: `DSC.splitButton({\n  label: '${p.label}',${icon ? ` icon: '${icon}',` : ''}${p.variant !== 'filled' ? ` variant: '${p.variant}',` : ''}${p.size !== 'md' ? ` size: '${p.size}',` : ''}\n  onClick: () => send(),\n  items: [${items.slice(0, 2).map((i) => `{ label: '${i.label}', onPick }`).join(', ')}${items.length > 2 ? ', …' : ''}],${p.state === 'disabled' ? '\n  disabled: true,' : ''}\n})${p.state === 'pending' ? '\nsplit.setPending(true)' : ''}` };
    },
    states: () => [['Filled, tonal, outline', row(...VARIANTS.map((v) => splitButton({ label: 'Wyślij', variant: v, items: SEND })))],
      ['Rozmiary sm, md, lg', row(...SIZES.map((z) => splitButton({ label: 'Wyślij', size: z, items: SEND })))],
      ['Open: menu otwarte, strzałka obrócona i wciśnięta', (() => { const s = splitButton({ label: 'Wyślij', icon: 'send', items: SEND }); s.more.setAttribute('aria-expanded', 'true'); return s; })()],
      ['Pending: kropki na akcji głównej, strzałka nieaktywna', splitButton({ label: 'Wyślij', icon: 'send', items: SEND, pending: 'Wysyłanie' })],
      ['Disabled: cały, nigdy połowa', splitButton({ label: 'Wyślij', variant: 'tonal', items: SEND, disabled: true })],
      ['Remember: wybór z menu staje się akcją główną', splitButton({ label: 'Eksportuj CSV', icon: 'download', variant: 'outline', remember: true, items: EXPORT })],
      ['Button group: sklejone przyciski jednej sprawy', buttonGroup({ label: 'Widok', children: [D.button({ label: 'Poprzedni', icon: 'chevron-left', variant: 'outline', size: 'sm' }), D.button({ label: 'Dziś', variant: 'outline', size: 'sm' }), D.button({ label: 'Następny', end: 'chevron-right', variant: 'outline', size: 'sm' })] })]],
    anatomy: { parts: ['Button group: dwa przyciski sklejone odstępem 2 px, wewnętrzne narożniki --radius-xs, zewnętrzne z roli przycisku', 'Button: akcja główna, 1 do 2 słów, opcjonalna ikona', 'Button ze strzałką: sama ikona chevron-down, co najmniej tak szeroki jak wysoki, obraca się o 180° przy otwarciu', 'Menu: akcje podobne do głównej, mniej niż 6, przy strzałce'], fig: () => splitButton({ label: 'Wyślij', icon: 'send', items: SEND }) },
    guide: ['Który przycisk z menu', ['', 'Kiedy'], [['Split button', 'Jedna akcja jest wyraźnie najczęstsza, reszta to jej odmiany: Wyślij / Zaplanuj, Zapisz / Zapisz jako.'], ['Button z Menu', 'Wszystkie akcje są równie ważne, żadna nie jest domyślna: „Eksportuj ▾”.'], ['Icon button „więcej”', 'Brak miejsca, akcje drugorzędne w wierszu albo karcie. Na telefonie zamiast Split buttona.'], ['Segmented', 'Przełączasz stan albo widok, nic się nie wykonuje.']]],
    behaviour: ['Klik w akcję główną wykonuje ją od razu. Strzałka otwiera Menu przy sobie i obraca się o 180°; zamknięcie wraca ten sam ruch.', 'Menu nie powtarza akcji głównej i ma mniej niż 6 pozycji. Akcja główna sama wystarcza, żeby przejść dalej, bo menu łatwo przeoczyć.', 'Remember: wybrana w menu pozycja staje się akcją główną (eksport w ostatnim formacie), a menu zaznacza bieżącą. Nie do akcji groźnych.', 'Pending: na akcji głównej kropki jak w Button, strzałka nieaktywna do końca. Disabled dotyczy całości, nigdy jednej połowy.', 'Na telefonie strzałka to za mały cel: zamiast Split buttona przycisk na całą szerokość i obok Icon button „więcej”, którego menu otwiera się jako arkusz.'],
    a11y: ['Obudowa ma role="group" z nazwą akcji głównej. To dwa osobne przystanki Tab: najpierw akcja główna, potem strzałka.', 'Strzałka ma nazwę „Więcej opcji: Wyślij”, aria-haspopup="menu" i aria-expanded. Enter, spacja albo strzałka w dół otwiera menu z fokusem na pierwszej pozycji.', 'W menu strzałki przesuwają, Enter wybiera, Esc zamyka i oddaje fokus strzałce.'] }, 'button');

  Object.assign(D, { splitButton, buttonGroup });
})();
