// Twill · Properties panel (Customize): ustawienia złożone z atomów. Ten sam panel steruje Playgroundem w storybooku i Customize w projektach.
(function () {
  const D = DSC, { h, segmented } = D, C = D.components;

  // ---------- Color swatch: wybór jednego koloru, wzoru albo zdjęcia z kilku ----------
  let swN = 0;
  function swatches(o = {}) {
    const name = 'sw' + (++swN), its = (o.options || []).map((x) => { const [value, color, label] = Array.isArray(x) ? x : [x.value ?? x.color, x.color, x.label], fill = !Array.isArray(x) && (x.art ? D.art(x.art, 2) : x.img ? h('img', { src: x.img, alt: '' }) : null), inp = h('input', { type: 'radio', name, value, checked: value === o.value, 'aria-label': label || value }); inp.addEventListener('change', () => o.onChange && o.onChange(value)); const dot = h('i', { html: '<svg class="ds-sw__k" viewBox="0 0 26 26" aria-hidden="true"><path d="M8 13.4l3.4 3.400 6.600-7.200" pathLength="1"/></svg>' }); if (fill) dot.prepend(fill); return h('label', { class: 'ds-sw', style: `--sw:${color || 'transparent'}`, title: label || value }, inp, dot); });
    const root = h('div', { class: 'ds-sws', role: 'radiogroup', 'aria-label': o.label || 'Kolor' }, ...its); root.set = (v) => its.forEach((l) => (l.firstChild.checked = l.firstChild.value === v)); return root;
  }
  D.swatches = swatches;

  // ---------- Properties panel (organizm używany też w projektach) ----------
  // kolejność jest zawsze ta sama: wariant, stan, części (z góry na dół, jak widać je w komponencie), zachowanie. Pilnuje tego tools/test-order.mjs
  DSC.propsPanel = function (title, list, values = {}, onChange = () => {}, opt = {}) {
    const schema = list;
    // część w środku (nested, nestedBy) to zagnieżdżona instancja mastera: pełna lista jego propertiesów (D.nestList), z narzuconymi przez rodzica zablokowanymi
    const full = schema.flatMap((s) => [s, ...D.nestDefs(s)]), byBox = [], whens = [], kidOf = new Set(full.filter((x) => x.of).map((x) => x.of));
    // zablokowane wartości nie są kontrolkami: zostaje jedna linia „Stałe: …” przy „Go to”; gdy lock jest funkcją rodzica, linia pokazuje bieżące wartości
    const dyn = [], lockText = (n, v) => { const m = DSC.components.find((x) => x.id === n.of); return Object.entries(D.lockRaw(n, v)).filter(([, x]) => x !== undefined).map(([k, x]) => `${(m && m.props.find((p) => p.key === k) || {}).label || k} ${x}`).join(', '); };
    const fromRow = (n) => { const c = DSC.components.find((x) => x.id === n.of), lock = lockText(n, vals), sp = lock ? h('span', {}, 'Stałe: ' + lock) : h('span'); if (lock && typeof n.lock === 'function') dyn.push([n, sp]); return h('div', { class: 'props__from' }, sp, c ? DSC.link({ label: 'Go to ' + c.name, size: 'sm', href: '#/c/' + c.id }) : null); };
    /* (Jarek 19.12) propertiesy zagnieżdżonej instancji są domyślnie zwinięte: część ma gotowy wygląd, a kto chce coś zmienić, rozwija „Properties (n)”; „Stałe” i „Go to” zostają na wierzchu */
    const fold = (wrap, keep = []) => { const items = [...wrap.children].filter((k) => !keep.includes(k)); if (!items.length) return; const body = h('div', { class: 'props__nestbody' }, ...items), r = D.reveal(body, false);
      const b = h('button', { type: 'button', class: 'props__nesttog', 'aria-expanded': 'false' }, h('span', {}, `Properties (${items.length})`), DSC.icon('chevron-down'));
      b.addEventListener('click', () => { const o = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(o)); r.toggle(o); }); wrap.append(b, r); };
    const vals = {}; full.forEach((s) => (vals[s.key] = values[s.key] ?? s.def));
    const panel = h('aside', { class: 'props', 'aria-label': title });
    const controls = {};
    const reset = opt.reset === false ? null : D.button({ label: 'Reset', variant: 'text', size: 'sm', onClick: () => { full.forEach((s) => { vals[s.key] = s.def; controls[s.key].set(s.def); }); fire(); } });
    panel.append(h('div', { class: 'props__head' }, h('span', {}, title), reset));
    // property z warunkiem (when) widać tylko wtedy, gdy coś robi
    const secs = {}; // section: nazwa zwijanej grupy (Accordion)
    const rows = {}, sync = () => { full.forEach((x) => { if (x.lockFn) { const z = x.lockFn(vals); if (z !== undefined) vals[x.key] = z; } }); dyn.forEach(([n, sp]) => { sp.textContent = 'Stałe: ' + lockText(n, vals); }); whens.forEach(([s, r]) => { r.hidden = !s.when(vals); }); byBox.forEach(([k, v, r]) => r.toggle(String(vals[k] || '') === v || (v === 'on' && !!vals[k]))); };
    const fire = () => { sync(); onChange({ ...vals }); };
    // część (g: part) to blok: przełącznik albo nazwa, a pod nią jej własne właściwości (of). Wyłączona część to jeden wiersz
    const kids = {}, hasKids = (s) => kidOf.has(s.key), openKids = (s, open) => (kids[s.key] = D.reveal(h('div', { class: 'props__kids' }), open));
    const add = (s, to) => {
      let ctl, row;
      // własna kontrolka projektu (node) to po prostu kolejny wiersz, panel nie ma pustego slotu
      if (s.type === 'node') { to ? to.append(s.node) : panel.append(h('div', { class: 'props__row', 'data-g': s.g || null }, s.label ? h('label', {}, s.label) : null, s.node)); controls[s.key] = { set() {} }; rows[s.key] = s.node; return; }
      if (s.type === 'action') { row = h('div', { class: 'props__row' }, D.button({ label: s.label, icon: s.icon, variant: 'tonal', size: 'sm', block: true, onClick: () => s.onClick && s.onClick({ ...vals }) })); ctl = { set() {} }; }
      else if (s.type === 'color') { ctl = swatches({ label: s.label, options: s.options, value: vals[s.key], onChange: (v) => { vals[s.key] = v; fire(); } }); row = h('div', { class: 'props__row props__row--inline' }, h('label', {}, s.label), ctl); }
      else if (s.type === 'stepper') { ctl = D.stepper({ label: s.label, value: vals[s.key], min: s.min, max: s.max, size: 'sm', onChange: (v) => { vals[s.key] = v; fire(); } }); row = h('div', { class: 'props__row props__row--inline props__row--end' }, h('label', {}, s.label), ctl); }
      else if ((s.type === 'seg' || s.type === 'select') && (s.type === 'select' || s.options.length > 3 || s.options.join('').length > 18)) { ctl = DSC.select({ options: s.options, value: vals[s.key], size: 'sm', label: s.label, onChange: (v) => { vals[s.key] = v; fire(); } }); row = h('div', { class: 'props__row props__row--inline' }, h('label', {}, s.label), ctl); }
      else if (s.type === 'seg') { ctl = segmented(s.options, vals[s.key], (v) => { vals[s.key] = v; fire(); }, { size: 'sm', label: s.label }); row = h('div', { class: 'props__row' }, h('label', {}, s.label), ctl); }
      else if (s.type === 'bool') { const sw = D.switch({ label: s.label, side: 'end', class: 'props__toggle', checked: !!vals[s.key] }), inp = sw.input; const box = hasKids(s) ? openKids(s, !!vals[s.key]) : null; inp.addEventListener('change', () => { vals[s.key] = inp.checked; if (box) box.toggle(inp.checked); fire(); }); ctl = sw; ctl.set = (v) => { inp.checked = !!v; if (box) box.toggle(!!v); }; row = h('div', { class: 'props__row' + (box ? ' props__row--opt' : '') }, ctl, box); }
      else if (s.type === 'range') { ctl = DSC.rangeBar({ label: s.label, min: s.min, max: s.max, value: vals[s.key], onInput: (v) => { vals[s.key] = v; fire(); } }); row = h('div', { class: 'props__row' }, ctl); }
      // tekst opcjonalny (opt): przełącznik mówi, czy ta część w ogóle jest, a pole pod nim, co w niej stoi. W Figmie: boolean + text. need = druga część, bez której ta nie może zniknąć
      else if (s.opt) { const txt = DSC.textField({ label: `${s.label}: treść`, size: 'sm', value: vals[s.key] || s.sample || s.def }, (v) => { vals[s.key] = v || ' '; fire(); }); txt.querySelector('.ds-field__msg').remove(); const inField = txt.querySelector('input');
        const sw = D.switch({ label: s.label, side: 'end', class: 'props__toggle', checked: !!vals[s.key] }), inp = sw.input, box = D.reveal(h('div', { class: 'props__opt' }, txt), !!vals[s.key]), put = (on) => { inp.checked = on; box.toggle(on); vals[s.key] = on ? inField.value || s.sample || s.def : ''; };
        inp.addEventListener('change', () => { put(inp.checked); if (!inp.checked && s.need && !vals[s.need]) controls[s.need].put(true); fire(); });
        ctl = sw; ctl.put = put; ctl.set = (v) => { inField.value = v || s.sample || s.def; put(!!v); }; row = h('div', { class: 'props__row props__row--opt' + (s.nested ? ' props__row--nested' : '') }, ctl, box); }
      else { const f = DSC.textField({ label: s.label, size: 'sm', value: vals[s.key] }, (v) => { vals[s.key] = v; fire(); }); f.querySelector('.ds-field__msg').remove(); ctl = f; ctl.set = (v) => { f.querySelector('input').value = v; }; row = h('div', { class: 'props__row props__row--inline' }, h('label', {}, s.label), f); }
      // część obowiązkowa (bez przełącznika) ma swoje właściwości zawsze widoczne; część z tekstem (opt) dostaje je pod polem
      if (hasKids(s) && !kids[s.key]) { if (s.opt) row.querySelector('.props__opt').append(kids[s.key] = h('div', { class: 'props__kids' })); else { row = h('div', { class: 'props__row props__row--opt' }, row, kids[s.key] = h('div', { class: 'props__kids' })); } }
      if (s.g) row.dataset.g = s.g;
      controls[s.key] = ctl; rows[s.key] = row;
      // grupa części pod wierszem z polem w jednej linii (etykieta i pole obok siebie) idzie pod nim na pełną szerokość, a nie do środka tego wiersza
      if (s.nested && !row.querySelector('.props__opt') && row.classList.contains('props__row--inline')) row = h('div', { class: 'props__row props__row--opt props__row--nested' }, row);
      if (s.nested) { const box = row.querySelector('.props__opt') || row, tx = s.opt && (s.nested.skip || []).includes('label') ? box.firstElementChild : null, wrap = h('div', { class: 'props__nest' }), L = D.nestList(s.nested, s.key + '.'); box.append(wrap); addList(L, wrap);
        // pole tekstu rodzica stoi tam, gdzie master ma swoją etykietę (kolejność jak w panelu mastera)
        if (tx) { const m = DSC.components.find((x) => x.id === s.nested.of), mk = m ? m.props.map((q) => q.key) : [], li = mk.indexOf('label'), nx = L.find((q) => !q.of && !q.locked && mk.indexOf(q.key.slice(s.key.length + 1)) > li), r = nx && rows[nx.key]; if (r && r.parentNode === wrap) wrap.insertBefore(tx, r); else wrap.append(tx); }
        fold(wrap); wrap.append(fromRow(s.nested)); }
      // nestedBy: każda wartość może mieć swoją część w środku; jej właściwości wysuwają się tylko wtedy, gdy ta wartość jest wybrana
      if (s.nestedBy) { row = h('div', { class: 'props__row props__row--opt props__row--nested', 'data-g': s.g || null }, row); rows[s.key] = row; for (const [v, n] of Object.entries(s.nestedBy)) { const wrap = h('div', { class: 'props__nest' }), r = D.reveal(wrap, false); byBox.push([s.key, v, r]); addList(D.nestList(n, `${s.key}.${v}.`), wrap); fold(wrap); wrap.append(fromRow(n)); row.append(r); } }
      if (s.locked) { row.inert = true; row.classList.add('props__row--locked'); }
      if (s.when) whens.push([s, row]);
      if (to) { to.append(row); return; } if (!s.section) { panel.append(row); return; } if (!secs[s.section]) { secs[s.section] = DSC.accordionItem({ title: s.section, open: s.open !== false }); panel.append(secs[s.section]); } secs[s.section].body.append(row);
    };
    // lista (master w swojej kolejności): część bez of idzie do kontenera, część z of do bloku swojej części nadrzędnej
    const addList = (list, to) => list.forEach((s) => { if (s.locked) { controls[s.key] = { set() {} }; return; } if (!s.of) { add(s, to); return; } const box = kids[s.of]; add(s, box.matches('.ds-reveal') ? box.querySelector('.props__kids') : box); });
    addList(schema, null); sync(); return panel;
  };

  // ================= dokumentacja =================
  const PAL = (window.LabPattern && LabPattern.PALETTES) || {}, COL = ['coral', 'sky', 'mint', 'lilac'].map((k) => [k, (PAL[k] || {}).field || '#999', k]);
  const LIST = (p) => [p.seg && { key: 'look', label: 'Wygląd', type: 'seg', options: ['Light', 'Dark'], def: 'Light' }, p.color && { key: 'color', label: 'Kolor', type: 'color', options: COL, def: 'coral' }, p.select && { key: 'motif', label: 'Wzór', type: 'select', options: ['Strzałki', 'Romby', 'Pasy', 'Fale'], def: 'Strzałki' }, p.bool && { key: 'glow', label: 'Poświata', type: 'bool', def: true }, p.range && { key: 'speed', label: 'Prędkość', type: 'range', min: 0, max: 100, def: 60 }, p.stepper && { key: 'n', label: 'Warstwy', type: 'stepper', min: 1, max: 8, def: 3 }, p.text && { key: 'name', label: 'Nazwa', type: 'text', def: 'Edge Glow' }, p.action && { key: 'go', label: 'Wylosuj', icon: 'refresh', type: 'action' }].filter(Boolean);
  const mk = (p, x) => { const el = D.propsPanel(p.title, LIST(p), {}, () => {}, { reset: p.reset }); el.style.width = x + 'px'; return el; }, ALL = { title: 'Customize', reset: true, seg: true, color: true, select: true, bool: true, range: true, stepper: true, text: true, action: true };
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); }, T = (key, label, d = true) => ({ key, label, type: 'bool', def: d, g: 'part' });
  def({ id: 'properties-panel', name: 'Properties panel', level: 'Organisms', group: 'Narzędzia', uses: ['segmented', 'switch', 'slider', 'select', 'text-field', 'stepper', 'color-swatch', 'button', 'icon-button', 'menu'], summary: 'Ustawienia, które od razu widać na obiekcie obok. Panel Customize w każdym projekcie labu i Playground w storybooku to ten sam komponent.',
    props: [{ key: 'title', label: 'Title', type: 'text', def: 'Customize', g: 'part' }, T('reset', 'Reset'), T('seg', 'Segmented'), T('color', 'Color'), T('select', 'Select'), T('bool', 'Switch'), T('range', 'Slider'), T('stepper', 'Stepper'), T('text', 'Text field', false), T('action', 'Button', false)],
    render: (p) => ({ el: mk(p, 300), code: `DSC.propsPanel('${p.title}', [\n  { key, label, type: 'seg', options, def },\n  // type: seg | select | color | bool | range | stepper | text | action | node\n], values, onChange)` }),
    states: () => [['Wszystkie kontrolki', mk(ALL, 290)], ['Krótki', mk({ title: 'Poświata', reset: true, color: true, range: true }, 290)], ['Bez Reset', mk({ title: 'Widok', reset: false, seg: true, bool: true }, 290)]],
    anatomy: { parts: ['Nazwa i Reset', 'Wiersz: nazwa z lewej, kontrolka z prawej', 'Slider i Switch mają nazwę w sobie'], fig: () => mk({ title: 'Customize', reset: true, seg: true, bool: true, range: true }, 250) },
    guide: ['Która kontrolka', ['', 'Kiedy', 'Przykład'], [['Segmented', '2–3 krótkie opcje.', 'Light, Dark.'], ['Select', 'Od 4 opcji albo długie nazwy.', 'Wzór.'], ['Color', 'Do 6 kolorów.', 'Kolor poświaty.'], ['Switch', 'Coś jest albo tego nie ma.', 'Poświata.'], ['Slider', 'Płynna wartość, liczy się wygląd, nie liczba.', 'Prędkość.'], ['Stepper', 'Mała liczba całkowita.', 'Warstwy.'], ['Text field', 'Nazwa albo treść.', 'Tytuł.'], ['Button', 'Jednorazowa akcja.', 'Wylosuj.']]],
    guide2: ['Co, gdy czegoś brakuje', ['', 'Zamiast pustego slotu'], [['Nietypowa kontrolka', 'Zwykły wiersz z własnym elementem (type: node).'], ['Inna treść', 'To już Side panel, który ma slot. Properties panel wkłada się do niego.'], ['Dużo ustawień', 'Powyżej 8 podziel na zwijane części (section).'], ['Komponent w komponencie', 'Przełącznik, pod nim najwyżej 4 właściwości i link do komponentu.']]],
    behaviour: ['Każda zmiana działa od razu, bez „Zastosuj”.', 'Wyłączona część chowa swoje właściwości.', 'Reset wraca do wartości domyślnych i przesuwa kontrolki na miejsce.', 'Zapamiętuj ustawienia pod kluczem projektu, żeby po powrocie były takie same.'] }, 'avatar-stack');
  def({ id: 'color-swatch', name: 'Color swatch', level: 'Atoms', group: 'Formularze', summary: 'Jeden kolor albo wzór do wybrania z kilku. Bez nazwy pod spodem: gdy nazwa jest ważna, lepszy jest Tile picker.',
    props: [{ key: 'kind', label: 'Content', type: 'seg', options: ['color', 'pattern'], def: 'color', g: 'variant' }, { key: 'count', label: 'Count', type: 'range', min: 2, max: 6, def: 4, g: 'part' }],
    render: (p) => { const M = ['arrows', 'diamonds', 'waves', 'steps'], L = ['coral', 'sky', 'mint', 'lilac', 'stone', 'sage'].slice(0, p.count).map((k, i) => (p.kind === 'pattern' ? { value: k, art: [M[i % 4], k], label: k } : [k, (PAL[k] || {}).field || '#999', k])); return { el: swatches({ label: 'Kolor', value: 'coral', options: L }), code: "DSC.swatches({ label: 'Kolor', value: 'coral', options: [['coral', '#e2643f', 'Koralowy'], …], onChange })" }; },
    states: () => [['Wybrany pierwszy', swatches({ options: COL, value: 'coral' })], ['Wzory', swatches({ options: ['arrows', 'diamonds', 'waves', 'steps'].map((m, i) => ({ value: m, art: [m, COL[i][0]], label: m })), value: 'diamonds' })], ['Nic nie wybrano', swatches({ options: COL })]],
    anatomy: { parts: ['Kolor albo wzór', 'Ptaszek', 'Pierścień wybranego, z przerwą'], fig: () => swatches({ options: COL, value: 'sky' }) },
    guide: ['Kolor czy coś innego', ['', 'Color swatch', 'Inaczej'], [['Ile', '2–6 kolorów.', 'Więcej: Select z kolorem przy nazwie.'], ['Nazwa jest ważna', 'Nie.', 'Tile picker: obrazek, nazwa i dopisek.']]],
    behaviour: ['Strzałki zmieniają wybór, jak w Radio.', 'Każdy kolor ma nazwę dla czytnika.', 'Wybrany lekko odbija, pierścień wyskakuje na sprężynie, a ptaszek się rysuje. Tak samo jak w Tile picker.'] }, 'chip');
})();
