/* Twill · Product card: karta produktu do siatki sklepu, butiku albo katalogu (nie tylko ubrania: przedmiot, wydarzenie, miejsce).
   Trzy warianty jednej budowy: Minimal (cichy katalog: zdjęcie, nazwa, cena, kropki kolorów), Framed (sklepowa karta z polem zdjęcia, plakietką i przyciskiem), Editorial (butik: duże zdjęcie, nazwa krojem display, bez kontrolek).
   Części to mastery: Image, Badge, Icon button, Color swatch, Rating, Price, Button. Siatka (wejście kaskadą, filtrowanie z płynnym przestawieniem) to osobne demo DSC.productGrid. */
(function () {
  const D = DSC, { h, icon } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, hover = () => matchMedia('(hover: hover)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const HREF = '#/c/product-card';
  const PAL = () => (window.LabPattern && LabPattern.PALETTES) || {};
  /* przykładowe kolory: nazwa, paleta (kolor kropki) i numer zdjęcia zastępczego (D.photo) */
  const COLORS = [['coral', 'Koralowy', 0], ['sky', 'Błękitny', 1], ['mint', 'Miętowy', 2], ['lilac', 'Liliowy', 3]];
  const SIZES = [{ label: 'XS', sub: 'EU 34' }, { label: 'S', sub: 'EU 36' }, { label: 'M', sub: 'EU 38', low: true, left: 2 }, { label: 'L', sub: 'EU 40', out: true }, { label: 'XL', sub: 'EU 42' }];
  let uid = 0;

  // o: { variant: 'minimal' | 'framed' | 'editorial', name, meta (linia nad nazwą: marka, kategoria, miejsce), href,
  //      media: { src, alt, second: src (zdjęcie przy najechaniu) }, colors: [{ value, label, color | art | img, src }] (Color swatch: kolor, wzór albo zdjęcie materiału; najechanie podmienia zdjęcie),
  //      price: { value, old, omnibus (najniższa cena z 30 dni przed obniżką, wymagana w UE przy obniżce), unit, period } | null, badge: 'Nowość' | '−20%' | null, wish: true (serduszko), rating: { value, count } | null,
  //      add: 'none' | 'button' | 'sizes' (szybkie dodanie: przycisk albo rozmiary przy najechaniu), sizes: [{ label, out }], addLabel, addVariant (Button: filled | tonal | outline…),
  //      action: 'auto' | 'below' | 'side' (poziomo: gdzie stoi cena z przyciskiem; auto wybiera z szerokości),
  //      discountOn: 'image' | 'price' (gdzie stoi plakietka obniżki; domyślnie na zdjęciu obok Nowości),
  //      addDone: 'Zapisano' (zamiast koszyka: jednorazowe potwierdzenie bez licznika, np. zapis na wydarzenie), addMode: 'stepper' (po dodaniu przycisk zamienia się w ilość: − 1 +), onQty(n), meta2: () => węzeł (slot pod nazwą, np. sprzedawca, termin),
  //      surface: 'outlined' | 'flat' | 'raised' (Framed: te same powierzchnie co Card), layout: 'vertical' | 'horizontal' (zdjęcie z lewej: lista wyników, koszyk, rekomendacje), state: 'default' | 'loading', onAdd(size), onWish(on) }
  function productCard(o = {}) {
    const variant = ['framed', 'editorial'].includes(o.variant) ? o.variant : 'minimal', id = 'pc' + ++uid, href = o.href || HREF, loading = o.state === 'loading', row = o.layout === 'horizontal';
    const name = o.name || 'Produkt', m = o.media || {}, colors = o.colors && o.colors.length ? o.colors : null;
    const root = h('article', { class: 'ds-pcard', 'data-variant': variant, 'data-surface': variant === 'framed' ? (['flat', 'raised'].includes(o.surface) ? o.surface : 'outlined') : null, 'data-layout': row ? 'horizontal' : null, 'aria-labelledby': id + '-n', 'data-state': loading ? 'loading' : null });
    /* zdjęcie: Image (szkielet w proporcjach, odsłonięcie z przybliżenia); obrazek i nazwa prowadzą w to samo miejsce, a kontrolki w środku są osobnymi celami (reguła Card: przycisk nie leży w klikalnej karcie) */
    const ratio = row ? '1:1' : variant === 'framed' ? '1:1' : '3:4';
    /* plakietka na zdjęciu mówi o produkcie (Nowość, Ostatnie sztuki); obniżkę mówi Price obok ceny, więc nie dublujemy jej na zdjęciu */
    /* plakietki na zdjęciu (Jarek 19.12): o produkcie (Nowość) i obniżka (−17%) stoją razem na zdjęciu; przy cenie zostaje sama cena i cena przed obniżką */
    const pct = o.price && o.price.old && o.price.old > o.price.value ? `−${Math.round((1 - o.price.value / o.price.old) * 100)}%` : null;
    const tags = loading ? [] : [o.badge ? D.badge({ label: o.badge, tone: 'solid', variant: 'neutral', size: 'sm' }) : null, pct && o.discountOn !== 'price' ? D.badge({ label: pct, tone: 'solid', variant: 'promo', size: 'sm' }) : null].filter(Boolean);
    const badge = tags.length ? h('span', { class: 'ds-pcard__tags' }, ...tags) : null;
    const img = D.image({ src: loading ? null : m.src, alt: m.alt || name, ratio, radius: variant === 'framed' ? 'sm' : 'md', state: loading ? 'loading' : 'auto' });
    const second = m.second && !loading ? D.image({ src: m.second, alt: '', decorative: true, ratio, radius: variant === 'framed' ? 'sm' : 'md' }) : null;
    if (second) second.classList.add('ds-pcard__alt');
    const imgLink = h('a', { class: 'ds-pcard__media', href, tabindex: '-1', 'aria-hidden': 'true' }, img, second);
    /* kolor: najechanie albo wybór kropki podmienia zdjęcie; nowe przenika z lekkiego rozmycia wewnątrz ramki zdjęcia (Jarek 19.12: subtelnie, nic nie wychodzi poza kartę) */
    let shownColor = colors ? colors[0].value : null;
    const showColor = (c) => { if (!c || c.value === shownColor || !c.src) return; shownColor = c.value; img.set(c.src); const pic = img.querySelector('.ds-img__i'); if (!calm() && pic) pic.animate([{ opacity: 0.4, filter: 'blur(var(--blur-sm))' }, { opacity: 1, filter: 'blur(var(--blur-0))' }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.standard }); };
    /* plakietki leżą nad oboma zdjęciami (pierwszym i drugą fotką), więc nie znikają przy najechaniu */
    const media = h('div', { class: 'ds-pcard__mw', 'data-second': second ? '' : null }, imgLink, badge);

    /* serduszko: Icon button z aria-pressed; włączenie „pyka” sprężyną i wypełnia ikonę */
    if (o.wish && !loading) {
      const w = D.iconButton({ icon: 'heart', label: `Dodaj do ulubionych: ${name}`, variant: 'surface', size: 'sm' }); w.classList.add('ds-pcard__wish'); w.setAttribute('aria-pressed', 'false');
      w.addEventListener('click', () => { const on = w.getAttribute('aria-pressed') !== 'true'; w.setAttribute('aria-pressed', String(on)); w.setAttribute('aria-label', `${on ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}: ${name}`); if (on && !calm()) w.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.spring }); o.onWish && o.onWish(on); });
      media.append(w);
    }
    /* szybkie dodanie rozmiarem: wysuwa się z dołu zdjęcia przy najechaniu albo fokusie; niedostępne przekreślone; po wyborze potwierdzenie w tym samym miejscu */
    const done = h('p', { class: 'ds-pcard__done t-label-3', role: 'status' });
    const added = (what) => { done.replaceChildren(icon('check'), h('span', {}, what)); root.dataset.added = ''; clearTimeout(root._t); root._t = setTimeout(() => root.removeAttribute('data-added'), 2200); o.onAdd && o.onAdd(what); };
    if (o.add === 'sizes' && !loading) {
      /* rozmiary to Size picker w trybie Add (master); jego wygląd i podpis przychodzą z propertiesów zagnieżdżonej instancji */
      const sp = o.picker || {}, list = D.sizePicker({ mode: 'add', look: sp.look || 'pills', size: 'sm', label: `Szybkie dodanie: ${name}`, sizes: (o.sizes || SIZES).map((x) => ({ label: x.label, sub: sp.sub ? x.sub : null, state: x.out ? 'out' : x.low && sp.low !== false ? 'low' : 'available', left: x.left })), onAdd: (v) => added(`Dodano, rozmiar ${v}`) });
      const quick = h('div', { class: 'ds-pcard__quick' }, h('span', { class: 'ds-pcard__ql t-label-3', 'aria-hidden': 'true' }, 'Dodaj rozmiar'), list);
      /* w układzie poziomym zdjęcie jest małe, więc rozmiary stoją na stałe pod treścią */
      if (row) root._quick = quick; else media.append(quick, done);
    }

    /* tekst: linia meta, nazwa (link), slot meta2, ocena, cena, kolory */
    const nameEl = h('a', { class: `ds-pcard__name ${variant === 'editorial' ? 't-title-1' : variant === 'framed' ? 't-headline' : 't-subhead'}`, href, id: id + '-n' }, h('span', {}, name));
    const priceEl = o.price && !loading ? D.price({ value: o.price.value, old: o.price.old, discount: o.price.old && o.discountOn === 'price' ? true : undefined, omnibus: o.price.old ? o.price.omnibus : undefined, unit: o.price.unit, period: o.price.period, size: variant === 'framed' ? 'md' : 'sm' }) : null;
    const rate = o.rating && !loading ? D.rating({ value: o.rating.value, count: o.rating.count, size: 'sm' }) : null;
    const sw = colors && !loading ? D.swatches({ options: colors.map((c) => ({ value: c.value, color: c.color, label: c.label, art: c.art, img: c.img })), value: shownColor, label: `Kolor: ${name}`, onChange: (v) => showColor(colors.find((c) => c.value === v)) }) : null;
    if (sw) { sw.classList.add('ds-pcard__sw'); [...sw.querySelectorAll('.ds-sw')].forEach((l, i) => l.addEventListener('pointerenter', () => hover() && showColor(colors[i]))); }
    const sk = (w) => D.skeleton({ width: w, height: 'var(--t-subhead-lh)' });
    const addBtn = o.add === 'button' && !loading ? (variant === 'minimal'
      ? D.iconButton({ icon: 'plus', label: `${o.addLabel || 'Dodaj do koszyka'}: ${name}`, variant: 'plain', size: 'sm' })
      : D.button({ label: o.addLabel || 'Dodaj do koszyka', variant: o.addVariant || (variant === 'framed' ? 'filled' : 'outline'), block: variant === 'framed', size: 'sm' })) : null;
    /* „Dodaj do koszyka” jako status (Jarek 19.12): napis zjeżdża w górę, wjeżdża „Dodano” z ptaszkiem w tonie sukcesu, a po chwili przycisk osiada jako „W koszyku · 1”;
       kolejne kliknięcie dokłada sztukę i przewija liczbę (DSC.roll). Ton sukcesu daje opakowanie z data-variant (zmienne znaczenia), Button zostaje masterem */
    const act = addBtn && variant !== 'minimal' ? h('span', { class: 'ds-pcard__act' }, addBtn) : null; let inCart = 0;
    const face = (ic, ...txt) => { const lab = addBtn.querySelector('.ds-btn__label'), go = () => { lab.replaceChildren(...(ic ? [icon(ic)] : []), h('span', {}, ...txt)); if (ic) addBtn.dataset.icon = 'lead'; else addBtn.removeAttribute('data-icon'); };
      if (calm()) return go(); lab.animate([{ translate: '0 0', opacity: 1 }, { translate: '0 -70%', opacity: 0, filter: 'blur(var(--blur-sm))' }], { duration: DS.MOTION.duration.fast, easing: DS.MOTION.easing.exit }).finished.then(() => { go(); lab.animate([{ translate: '0 70%', opacity: 0, filter: 'blur(var(--blur-sm))' }, { translate: '0 0', opacity: 1, filter: 'blur(var(--blur-0))' }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.emphasized }); }); };
    /* addMode 'stepper' (Jarek 21.12, efekt „ilość w miejscu”): po dodaniu przycisk zamienia się w Number stepper z koszem przy 1; kosz przywraca przycisk */
    const toStepper = () => { const st = D.stepper({ value: 1, min: 1, max: o.max || 20, size: 'sm', removable: true, label: `Ilość w koszyku: ${name}`, onChange: (n) => { o.onQty && o.onQty(n); }, onRemove: () => { st.replaceWith(addBtn); addBtn.focus({ preventScroll: true }); o.onQty && o.onQty(0); } });
      st.classList.add('ds-pcard__qty'); addBtn.replaceWith(st); if (!calm()) st.animate([{ opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1 }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.emphasized }); st.querySelector('input') && st.querySelector('input').focus({ preventScroll: true }); added('Dodano do koszyka'); };
    if (addBtn && o.addMode === 'stepper') addBtn.addEventListener('click', (e) => { e.stopImmediatePropagation(); toStepper(); });
    if (addBtn && act) addBtn.addEventListener('click', () => {
      /* jednorazowe potwierdzenie (zapis, rezerwacja): ptaszek z napisem zostaje, bez licznika koszyka */
      if (o.addDone) { if (inCart) return; inCart = 1; added(o.addDone); act.dataset.variant = 'success'; addBtn.dataset.variant = 'tonal'; face('check', o.addDone); return; }
      inCart += 1; added(`Dodano do koszyka, w koszyku ${inCart}`); clearTimeout(addBtn._t);
      if (inCart === 1) { act.dataset.variant = 'success'; addBtn.dataset.variant = 'tonal'; face('check', 'Dodano'); addBtn._t = setTimeout(() => { act.removeAttribute('data-variant'); const n = h('span', { class: 'ds-pcard__n' }); face('bag', 'W koszyku · ', n); requestAnimationFrame(() => D.roll(n, '1')); }, 1600); return; }
      const n = addBtn.querySelector('.ds-pcard__n'); if (n) D.roll(n, String(inCart)); if (!calm()) addBtn.animate([{ scale: 1 }, { scale: 0.97 }, { scale: 1 }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.spring });
    });
    if (addBtn && !act && o.addMode !== 'stepper') addBtn.addEventListener('click', () => added('Dodano do koszyka'));
    if (act) done.className = 'ds-sr';
    const body = loading
      ? h('div', { class: 'ds-pcard__body', 'aria-hidden': 'true' }, sk('40%'), sk('80%'), sk('30%'))
      : h('div', { class: 'ds-pcard__body' },
        o.meta ? h('p', { class: 'ds-pcard__meta t-label-3' }, o.meta) : null,
        h('div', { class: 'ds-pcard__row' }, nameEl, variant === 'minimal' ? addBtn : null),
        o.meta2 ? h('div', { class: 'ds-pcard__meta2' }, o.meta2()) : null,
        rate, priceEl, sw, root._quick || null, root._quick ? done : null, row ? null : act, act || (o.add === 'button' && variant === 'minimal') ? done : null);
    if (loading) root.setAttribute('aria-busy', 'true');
    root.append(media, body);
    /* poziomo przycisk stoi w osobnej kolumnie: na szerokiej karcie z prawej, wyśrodkowany w pionie (Jarek 19.12), na wąskiej pod treścią */
    /* szeroka karta pozioma (lista, koszyk na całą szerokość): kolumna z prawej z ceną nad przyciskiem, czyli „ile kosztuje i działaj” razem (Jarek 19.12);
       wąska: cena zostaje w treści, a przycisk stoi pod nią. Układ wybiera się sam z szerokości, bez property */
    if (row && act) {
      const side = h('div', { class: 'ds-pcard__side' }, act); root.append(side);
      const back = () => [sw, root._quick, done].find((n) => n && n.parentNode === body) || null;
      /* w kolumnie z prawej cena przed obniżką stoi pod aktualną (Price stacked), w treści obok niej (inline) */
      const wide = () => { const w = o.action === 'side' ? true : o.action === 'below' ? false : root.clientWidth >= (parseFloat(getComputedStyle(root).getPropertyValue('--size-pop-col')) || 320) * 1.6; root.toggleAttribute('data-wide', w); if (!priceEl) return; priceEl.dataset.layout = w ? 'stacked' : 'inline'; if (w && priceEl.parentNode !== side) side.prepend(priceEl); else if (!w && priceEl.parentNode === side) body.insertBefore(priceEl, back()); };
      new ResizeObserver(wide).observe(root); requestAnimationFrame(wide);
    }
    return root;
  }

  // ---------- Siatka: wejście kaskadą i filtrowanie z płynnym przestawieniem (FLIP) ----------
  // o: { items: [{ …productCard, tags: ['new', 'sale'] }], filters: [{ value, label }], columns }
  function productGrid(o = {}) {
    const grid = h('div', { class: 'ds-pgrid', style: o.columns ? `--pg-cols:${o.columns}` : null }), cards = (o.items || []).map((it) => { const c = productCard(it); c.dataset.tags = (it.tags || []).join(' '); return c; });
    grid.append(...cards);
    /* wejście: karty pojawiają się kaskadą, gdy siatka wjeżdża w widok (raz); przy ograniczonym ruchu od razu */
    const enter = () => { if (calm()) return; cards.forEach((c, i) => c.animate([{ opacity: 0, translate: '0 var(--space-6)' }, { opacity: 1, translate: '0 0' }], { delay: Math.min(i, 8) * 45, duration: DS.MOTION.duration.slow, easing: DS.MOTION.easing.emphasized, fill: 'backwards' })); };
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); enter(); } }, { threshold: 0.1 }); io.observe(grid);
    /* filtr: Segmented control; karty, które zostają, płyną na nowe miejsca, a te, które znikają, gasną (FLIP) */
    const flt = o.filters ? D.segmented(o.filters.map((f) => [f.value, f.label]), o.filters[0].value, (val) => {
      const f = o.filters.find((x) => x.value === val), before = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
      cards.forEach((c) => { c.hidden = !(f.value === 'all' || c.dataset.tags.split(' ').includes(f.value)); });
      if (calm()) return;
      cards.forEach((c) => { if (c.hidden) return; const a = before.get(c), b = c.getBoundingClientRect(); if (!a.width) { c.animate([{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.emphasized }); return; } const dx = a.left - b.left, dy = a.top - b.top; if (dx || dy) c.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: DS.MOTION.duration.slow, easing: DS.MOTION.easing.emphasized }); });
    }, { label: 'Filtr', size: 'sm' }) : null;
    return h('div', { class: 'ds-pgrid-w' }, flt ? h('div', { class: 'ds-pgrid__bar' }, flt) : null, grid);
  }

  // ---------- strona komponentu ----------
  const ITEMS = [['Sweter z wełny merino', 'Pracownia Len', 289, 349, 'Nowość'], ['Lniana koszula', 'Pracownia Len', 219, null, null], ['Kubek z kamionki', 'Ceramika Nowak', 69, 89, null], ['Torba z płótna', 'Szwalnia 7', 149, null, null], ['Świeca sojowa', 'Dom Wosku', 59, null, 'Nowość'], ['Pled z alpaki', 'Pracownia Len', 459, 529, null]];
  const colorsOf = (n) => COLORS.slice(0, n).map(([k, label, i]) => ({ value: k, label, color: (PAL()[k] || {}).field || 'currentColor', src: D.photo(i) }));
  /* materiał zamiast koloru (Jarek 19.12: nie zawsze hex, czasem krata, paski): kropka to wycinek wzoru */
  const MATS = [['krata', 'W kratę', ['diamonds', 'coral'], 0], ['paski', 'W paski', ['steps', 'sky'], 4], ['fale', 'Fale', ['waves', 'mint'], 2], ['strzalki', 'Strzałki', ['arrows', 'lilac'], 3]];
  const matsOf = (n) => MATS.slice(0, n).map(([value, label, art, i]) => ({ value, label, art, src: D.photo(i) }));
  /* wartości w panelu mówią, co się pojawi; w API krócej: button | sizes */
  const ADD = { 'add button': 'button', 'size picker': 'sizes' };
  /* Quick add = size picker to zagnieżdżony Size picker: tryb Add zablokowany, rozmiar mały ustala karta; do wyboru wygląd, podpis i ostatnie sztuki */
  /* Quick add = add button to zagnieżdżony Button: rozmiar ustala karta (sm, pełna szerokość we Framed), do wyboru napis i wygląd; ikony i link nie mają tu sensu */
  const BTN_NEST = { of: 'button', lock: { size: 'sm' }, skip: ['state', 'start', 'start.icon', 'end', 'end.icon', 'link'], def: { label: 'Dodaj do koszyka', variant: 'filled' } };
  const btnOf = (p) => { const pre = 'add.add button.'; return { label: p[pre + 'label'] ?? 'Dodaj do koszyka', variant: p[pre + 'variant'] ?? 'filled' }; };
  const SP_NEST = { of: 'size-picker', lock: { mode: 'add' }, skip: ['sizes', 'title', 'guide', 'notify', 'out'] };
  const spOf = (p) => { const pre = 'add.size picker.', m = C.find((c) => c.id === 'size-picker'), base = m ? Object.fromEntries(m.props.map((q) => [q.key, q.def])) : {}; return { ...base, ...Object.fromEntries(Object.keys(p).filter((k) => k.startsWith(pre)).map((k) => [k.slice(pre.length), p[k]])) }; };
  const BASE = { variant: 'framed', surface: 'outlined', layout: 'vertical', action: 'auto', state: 'default', name: 'Sweter z wełny merino', meta: true, badge: true, wish: true, second: true, colors: 'color', rating: false, discount: 'with omnibus', add: 'add button' };
  const optsOf = (p) => ({ variant: p.variant, surface: p.surface, layout: p.layout, action: p.action, state: p.state, name: p.name, meta: p.meta ? 'Pracownia Len' : null, badge: p.badge ? 'Nowość' : null, wish: p.wish,
    media: { src: D.photo(0), alt: `${p.name}, zdjęcie produktu`, second: p.second ? D.photo(5) : null }, colors: p.colors === 'material' ? matsOf(4) : p.colors && p.colors !== 'none' ? colorsOf(4) : null, rating: p.rating ? { value: 4.6, count: 128 } : null,
    price: { value: 289, old: p.discount !== 'none' ? 349 : null, omnibus: p.discount === 'with omnibus' ? 299 : undefined }, add: ADD[p.add] || p.add, picker: p.add === 'size picker' ? spOf(p) : null, ...(p.add === 'add button' ? { addLabel: btnOf(p).label, addVariant: btnOf(p).variant } : {}) });
  const box = (el, w = 1) => D.fill(h('div', { class: 'ds-pcard-demo' }, el), w);
  const one = (p = {}) => box(productCard(optsOf({ ...BASE, ...p })));
  const gridDemo = (variant = 'minimal') => productGrid({ columns: 3, filters: [{ value: 'all', label: 'Wszystko' }, { value: 'new', label: 'Nowości' }, { value: 'sale', label: 'Promocje' }],
    items: ITEMS.map(([name, meta, value, old, badge], i) => ({ variant, name, meta, badge, wish: variant !== 'editorial', media: { src: D.photo(i % 8), alt: name, second: variant !== 'editorial' ? D.photo((i + 3) % 8) : null }, price: { value, old }, add: variant === 'minimal' ? 'button' : 'none', tags: [badge === 'Nowość' ? 'new' : '', old ? 'sale' : ''].filter(Boolean) })) });
  /* ten sam przycisk w trzech kontekstach (Jarek 19.12): sklep, butik, wydarzenie */
  const ctx = () => h('div', { class: 'ds-pcard-ctx' },
    box(productCard({ variant: 'framed', name: 'Sweter z wełny merino', meta: 'Pracownia Len', media: { src: D.photo(0), alt: 'Sweter z wełny merino' }, price: { value: 289 }, add: 'button' })),
    box(productCard({ variant: 'framed', surface: 'flat', name: 'Płaszcz na miarę', meta: 'Atelier Wola', media: { src: D.photo(3), alt: 'Płaszcz na miarę' }, price: { value: 1890 }, add: 'button', addLabel: 'Zarezerwuj przymiarkę', addVariant: 'outline', addDone: 'Zarezerwowano' })),
    box(productCard({ variant: 'framed', name: 'Warsztaty z ceramiki', meta: 'Sob 14.06 · Kraków', media: { src: D.photo(2), alt: 'Warsztaty z ceramiki' }, price: { value: 180 }, add: 'button', addLabel: 'Zapisz się', addVariant: 'tonal', addDone: 'Zapisano' })));
  D.productCardDemo = (p = {}) => one(p);
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  def({ id: 'product-card', name: 'Product card', level: 'Molecules', group: 'Treść i dane', uses: ['image', 'badge', 'icon-button', 'color-swatch', 'rating', 'price', 'button', 'size-picker', 'skeleton', 'segmented'], summary: 'Karta produktu do siatki: zdjęcie, nazwa, cena i to, co pomaga wybrać bez wchodzenia w produkt (kolory, druga fotka, szybkie dodanie). Trzy warianty: Minimal (cichy katalog), Framed (sklep) i Editorial (butik). Działa też poza sprzedażą ubrań: przedmiot z pracowni, wydarzenie, miejsce.',
    props: [seg('variant', 'Variant', ['minimal', 'framed', 'editorial'], 'framed', 'variant'), seg('surface', 'Surface', ['outlined', 'flat', 'raised'], 'outlined', 'variant', { when: (v) => v.variant === 'framed' }), seg('layout', 'Layout', ['vertical', 'horizontal'], 'vertical', 'variant'), seg('action', 'Action', ['auto', 'below', 'side'], 'auto', 'variant', { when: (v) => v.layout === 'horizontal' && v.add === 'add button' }), seg('state', 'State', ['default', 'loading'], 'default', 'state'),
      { key: 'name', label: 'Name', type: 'text', def: 'Sweter z wełny merino', g: 'part' },
      { key: 'meta', label: 'Meta line', type: 'bool', def: true, g: 'part' },
      { key: 'badge', label: 'Badge', type: 'bool', def: true, g: 'part' },
      { key: 'wish', label: 'Wishlist', type: 'bool', def: true, g: 'part' },
      { key: 'second', label: 'Second image', type: 'bool', def: true, g: 'part' },
      seg('colors', 'Colors', ['none', 'color', 'material'], 'color', 'part'),
      { key: 'rating', label: 'Rating', type: 'bool', def: false, g: 'part' },
      /* obniżka: sama cena przed obniżką albo razem z najniższą ceną z 30 dni (omnibus, wymagany w UE przy ogłaszaniu obniżki) */
      seg('discount', 'Discount', ['none', 'old price', 'with omnibus'], 'with omnibus', 'part'),
      seg('add', 'Quick add', ['none', 'add button', 'size picker'], 'add button', 'behavior', { nestedBy: { 'add button': BTN_NEST, 'size picker': SP_NEST } })],
    render: (p) => ({ el: one(p), code: `DSC.productCard({\n  variant: '${p.variant}',${p.variant === 'framed' && p.surface !== 'outlined' ? ` surface: '${p.surface}',` : ''}${p.layout === 'horizontal' ? " layout: 'horizontal'," : ''}${p.layout === 'horizontal' && p.add === 'add button' && p.action !== 'auto' ? ` action: '${p.action}',` : ''}${p.state === 'loading' ? " state: 'loading'," : ''}\n  name: '${p.name}',${p.meta ? " meta: 'Pracownia Len'," : ''}\n  media: { src, alt: '${p.name}, zdjęcie produktu'${p.second ? ', second: src2' : ''} },${p.badge ? "\n  badge: 'Nowość'," : ''}${p.wish ? ' wish: true,' : ''}${p.colors !== 'none' ? (p.colors === 'material' ? "\n  colors: [{ value: 'krata', label: 'W kratę', img: 'krata.jpg', src }, …]," : "\n  colors: [{ value: 'coral', label: 'Koralowy', color, src }, …],") : ''}${p.rating ? '\n  rating: { value: 4.6, count: 128 },' : ''}\n  price: { value: 289${p.discount !== 'none' ? ', old: 349' : ''}${p.discount === 'with omnibus' ? ', omnibus: 299' : ''} },${p.add !== 'none' ? `\n  add: '${ADD[p.add] || p.add}',` : ''}${p.add === 'add button' && btnOf(p).label !== 'Dodaj do koszyka' ? ` addLabel: '${btnOf(p).label}',` : ''}${p.add === 'add button' && btnOf(p).variant !== 'filled' ? ` addVariant: '${btnOf(p).variant}',` : ''}\n})` }),
    states: () => [['Framed: plakietka, serduszko, kolory i przycisk', one()], ['Framed na pełnym tle (Surface flat)', one({ surface: 'flat' })], ['Framed z cieniem (Surface raised)', one({ surface: 'raised' })], ['Minimal: cichy katalog, „+” przy nazwie', one({ variant: 'minimal', badge: false, discount: 'none' })], ['Editorial: butik, duże zdjęcie, bez kontrolek', one({ variant: 'editorial', badge: false, wish: false, colors: 'none', discount: 'none', add: 'none' })],
      ['Szybkie dodanie rozmiarem (najechanie albo fokus)', one({ add: 'size picker' })], ['Kolory jako materiał: krata, paski', one({ name: 'Koszula flanelowa', colors: 'material', badge: false, discount: 'none' })], ['Z oceną', one({ rating: true, colors: 'none' })], ['Ten sam przycisk w trzech kontekstach: sklep (filled, koszyk), butik (outline, rezerwacja), wydarzenie (tonal, zapis)', h('div', { 'data-wide': '' }, ctx())], ['Poziomo szeroko: cena nad przyciskiem w kolumnie z prawej (lista, koszyk na całą szerokość)', box(productCard(optsOf({ ...BASE, layout: 'horizontal', second: false })), 2)], ['Poziomo wąsko: cena w treści, przycisk pod spodem (koszyk w panelu bocznym)', box(productCard(optsOf({ ...BASE, layout: 'horizontal', second: false })), 1.35)], ['Poziomo z rozmiarami', box(productCard(optsOf({ ...BASE, layout: 'horizontal', second: false, add: 'size picker', colors: 'none' })), 2)], ['Wczytywanie: szkielet w proporcjach', one({ state: 'loading' })],
      ['Siatka: wejście kaskadą i filtrowanie (Minimal)', h('div', { 'data-wide': '' }, gridDemo('minimal'))], ['Siatka Editorial: butik', h('div', { 'data-wide': '' }, gridDemo('editorial'))]],
    anatomy: { parts: ['Zdjęcie: Image w stałych proporcjach (szkielet przy wczytywaniu), z drugą fotką przy najechaniu; prowadzi do produktu tak jak nazwa', 'Plakietki: Badge na zdjęciu, o produkcie (Nowość) i obniżka (−17%) obok siebie; przy cenie zostaje cena i cena przed obniżką', 'Serduszko: Icon button z aria-pressed', 'Szybkie dodanie: Button pod ceną (Framed), „+” Icon button przy nazwie (Minimal) albo Size picker w trybie Add wysuwany z dołu zdjęcia', 'Linia meta: marka, pracownia, kategoria albo miejsce', 'Nazwa: link do produktu', 'Ocena: Rating z liczbą opinii', 'Cena: Price, z ceną przed obniżką i najniższą ceną z 30 dni (omnibus, wymagana w UE przy obniżce)', 'Kolory: Color swatch, kolor albo wycinek materiału (krata, paski); najechanie albo wybór podmienia zdjęcie', 'Siatka (osobne demo): Segmented control jako filtr i Skeleton w kartach przy wczytywaniu'], fig: () => one() },
    guide: ['Który wariant', ['', 'Minimal', 'Framed', 'Editorial'], [['Kiedy', 'Katalog, w którym produkt mówi sam: moda, design, dużo pozycji.', 'Sklep z promocjami i szybkim zakupem z listy.', 'Butik, pracownia, mała kolekcja; też wydarzenia i miejsca.'], ['Na zdjęciu', 'Samo zdjęcie, bez ramki.', 'Pole zdjęcia, plakietka, serduszko.', 'Duże zdjęcie, nic na nim.'], ['Akcja', '„+” przy nazwie albo rozmiary przy najechaniu.', 'Przycisk pod ceną albo rozmiary.', 'Zwykle brak: karta prowadzi do strony produktu.']],
      'Co włączyć', ['', 'Kiedy'], [['Kolory', 'Produkt ma warianty kolorów, a zdjęcie każdego jest gotowe.'], ['Druga fotka', 'Jest zdjęcie w użyciu (na modelu, we wnętrzu).'], ['Szybkie dodanie', 'Zakup bez decyzji o szczegółach albo z jednym wyborem (rozmiar).'], ['Ocena', 'Opinie mają realną liczbę; bez nich lepiej nie pokazywać pustych gwiazdek.']]],
    behaviour: ['Layout: pionowo w siatce albo poziomo (zdjęcie z lewej) w liście wyników, koszyku i rekomendacjach. Poziomo układ wybiera się sam z szerokości: szeroka karta ma z prawej kolumnę z ceną nad przyciskiem, wąska trzyma cenę w treści, a przycisk pod spodem; rozmiary stoją na stałe pod treścią.', 'Surface (Framed) to te same powierzchnie co Card: outlined (kreska), flat (pełne tło) albo raised (cień --elev-2).', 'Przycisk to zagnieżdżony Button: Label i Variant zmieniasz pod kontekst (Dodaj do koszyka, Zarezerwuj przymiarkę, Zapisz się), rozmiar ustala karta. W sklepie po dodaniu przycisk liczy sztuki w koszyku, a przy zapisie czy rezerwacji (addDone) pokazuje jednorazowe potwierdzenie.', 'Zdjęcie i nazwa prowadzą do produktu. Serduszko, kolory i szybkie dodanie to osobne cele, więc klik w nie nie otwiera produktu.', 'Druga fotka pojawia się przy najechaniu, bez przesuwania układu; na dotyku jej nie ma.', 'Najechanie albo wybór koloru podmienia zdjęcie, które wyostrza się z rozmycia.', 'Serduszko przełącza się i lekko „pyka” sprężyną. Szybkie dodanie potwierdza się w miejscu: napis przycisku zjeżdża, wjeżdża „Dodano” z ptaszkiem w tonie sukcesu, po chwili przycisk osiada jako „W koszyku · 1”, a każde kolejne kliknięcie przewija liczbę. Rozmiary pokazują „Dodano, rozmiar M”.', 'Rozmiary wysuwają się z dołu zdjęcia przy najechaniu albo fokusie klawiatury; niedostępne są przekreślone i wyłączone.', 'Wczytywanie: szkielet w proporcjach zdjęcia i trzy linie tekstu, więc siatka nie skacze.', 'W siatce karty wchodzą kaskadą, gdy siatka wjeżdża w widok, a filtr przestawia je płynnie na nowe miejsca. Przy ograniczonym ruchu wszystko dzieje się od razu.'],
    a11y: ['Karta to article z nazwą z nagłówka produktu. Zdjęcie to ten sam link co nazwa, więc jest pominięte w kolejności Tab i dla czytnika.', 'Serduszko ma aria-pressed i nazwę z nazwą produktu. Kolory to grupa radio z nazwą „Kolor”.', 'Rozmiary to grupa przycisków z nazwą; niedostępne mają w nazwie „niedostępny”. Potwierdzenie dodania jest ogłaszane (rola status).', 'Przy wczytywaniu karta ma aria-busy, a szkielety są ukryte przed czytnikiem.'] }, 'card');
  Object.assign(D, { productCard, productGrid });
})();
