// Zielnik: stan sklepu i moduły lokalne, czyli to, czego w Twillu jeszcze nie ma. Każdy moduł ma na korzeniu data-local="Nazwa", dzięki czemu overlay „Pokaż Twill” oznacza go jako lokalny.
// Wszystko inne na stronie to komponenty Twilla przez DSC.*.
(function () {
  const D = DSC, { h, icon } = D, K = ZIELNIK;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = () => matchMedia('(max-width: 599.98px)').matches;

  // Twill nie ma ikony koszyka ani liścia: dokładam je tylko w tym projekcie (zapis w docs/ZIELNIK.md)
  const LI = window.LabIcons;
  if (LI && !LI.bag) LI.bag = { group: 'Zielnik', body: '<path d="M6.2 8.5h11.6l.9 11.2a1 1 0 0 1-1 1.1H6.3a1 1 0 0 1-1-1.1L6.2 8.5z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>' };
  if (LI && !LI.leaf) LI.leaf = { group: 'Zielnik', body: '<path d="M5 19c0-8.2 5-13.2 14-14.2 0 9-5 14.4-13 14.4"/><path d="M5 19c2.6-5 5.6-8.2 9.6-10.6"/>' };

  // ---------- liczby i ceny ----------
  const nf = (v) => new Intl.NumberFormat('pl-PL', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v);
  const zl = (v) => nf(v) + '\u00a0zł';
  const plural = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
  const by = (id) => K.products.find((x) => x.id === id);
  const catOf = (id) => K.cats.find((x) => x.id === id);

  // ---------- stan: koszyk i klub (tylko w pamięci strony) ----------
  const store = {
    cart: [{ id: 'monstera', size: 'M', pot: 'terakota', qty: 1 }, { id: 'zestaw-sukulentow', size: '', pot: '', qty: 2 }, { id: 'ziemia', size: '', pot: '', qty: 1 }],
    club: false, code: null, ears: new Set(),
    emit() { this.ears.forEach((f) => f()); }
  };
  const sizeAdd = (p, s) => { const x = p.sizes && p.sizes.find((q) => q[0] === s); return x ? x[2] : 0; };
  const potAdd = (p, id) => { const x = p.pots && K.POTS.find((q) => q.id === id); return x ? x.add : 0; };
  const member = (v) => Math.round(v * (1 - K.MEMBER_OFF));
  // cena jednej sztuki: { value, old, club }, z uwzględnieniem rozmiaru, donicy i klubu
  const unit = (p, size, pot) => {
    const add = sizeAdd(p, size ?? (p.sizes ? p.sizes[0][0] : '')) + potAdd(p, pot ?? 'terakota'), base = p.price + add, was = p.old ? p.old + add : null;
    return store.club ? { value: member(base), old: was || base, club: true, add } : { value: base, old: was, club: false, add };
  };
  const lineTotal = (l) => { const p = by(l.id); return unit(p, l.size, l.pot).value * l.qty; };
  const count = () => store.cart.reduce((s, l) => s + l.qty, 0);
  const sum = () => store.cart.reduce((s, l) => s + lineTotal(l), 0);
  const addToCart = (id, size, pot, qty = 1) => {
    const l = store.cart.find((x) => x.id === id && x.size === size && x.pot === pot);
    if (l) l.qty = Math.min(20, l.qty + qty); else store.cart.push({ id, size, pot, qty });
    store.emit();
  };

  // ---------- Zdjęcie ----------
  const U = (id, w, hh) => `https://images.unsplash.com/photo-${id}?fm=jpg&fit=crop&w=${w}${hh ? '&h=' + hh : ''}&q=75`;
  function photo(key, w = 480, hh = w, o = {}) {
    const ph = K.photos[key], root = h('span', { class: 'zl-ph', 'data-local': 'Zdjęcie', style: `--ar:${w}/${hh}` });
    if (!ph) return root;
    const img = h('img', { src: U(ph[0], w, hh), srcset: `${U(ph[0], w, hh)} 1x, ${U(ph[0], w * 2, hh * 2)} 2x`, alt: o.alt === false ? '' : ph[1], width: w, height: hh, loading: o.eager ? null : 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', draggable: 'false' });
    const ok = () => root.setAttribute('data-ok', '');
    img.complete && img.naturalWidth ? ok() : img.addEventListener('load', ok);
    img.addEventListener('error', () => root.setAttribute('data-bad', ''));
    root.append(img); return root;
  }
  // zdjęcie produktu albo wzór z pattern.js, gdy produkt nie ma zdjęcia
  function shot(p, i = 0, w = 480, hh = w, o = {}) {
    if (p.photos[i]) return photo(p.photos[i], w, hh, o);
    const root = h('span', { class: 'zl-ph', 'data-local': 'Zdjęcie', 'data-ok': '', style: `--ar:${w}/${hh}`, role: o.alt === false ? null : 'img', 'aria-label': o.alt === false ? null : p.name }, D.art(p.art || ['diamonds', 'sage'], 3));
    return root;
  }

  // ---------- Ocena ----------
  // compact: jedna gwiazdka z liczbą; pełna: pięć gwiazdek
  function stars(rating, n, o = {}) {
    const txt = nf(rating), label = `Ocena ${txt} na 5${n != null ? ', ' + n + ' ' + plural(n, 'opinia', 'opinie', 'opinii') : ''}`;
    if (o.compact) return h('span', { class: 'zl-rate', 'data-local': 'Ocena', 'data-compact': '', role: 'img', 'aria-label': label }, icon('star'), h('b', {}, txt), n != null ? h('span', {}, `(${n})`) : null);
    return h('span', { class: 'zl-rate', 'data-local': 'Ocena', role: 'img', 'aria-label': label }, h('span', { class: 'zl-rate__s' }, ...[1, 2, 3, 4, 5].map((i) => h('span', { 'data-on': rating >= i - 0.25 ? '' : null }, icon('star')))), h('b', {}, txt), n != null ? h('span', {}, `(${n})`) : null);
  }

  // ---------- Galeria produktu ----------
  function gallery(p) {
    const n = Math.max(1, p.photos.length); let at = 0;
    const main = h('div', { class: 'zl-gal__m', 'aria-live': 'polite' }), thumbs = h('div', { class: 'zl-gal__t', role: 'group', 'aria-label': 'Zdjęcia produktu' });
    const label = (i) => `Zdjęcie ${i + 1} z ${n}`;
    const set = (i, anim) => {
      at = (i + n) % n; const im = shot(p, at, 900, 900, { eager: true }); main.replaceChildren(im);
      if (anim && !calm()) im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
      [...thumbs.children].forEach((t, k) => t.setAttribute('aria-pressed', String(k === at)));
      if (prev) { prev.disabled = at === 0; next.disabled = at === n - 1; }
      count.textContent = `${at + 1} / ${n}`;
    };
    const count = h('span', { class: 'zl-gal__n' }), prev = n > 1 ? D.iconButton({ icon: 'chevron-left', label: 'Poprzednie zdjęcie', variant: 'surface', onClick: () => set(at - 1, true) }) : null, next = n > 1 ? D.iconButton({ icon: 'chevron-right', label: 'Następne zdjęcie', variant: 'surface', onClick: () => set(at + 1, true) }) : null;
    for (let i = 0; i < n; i++) thumbs.append(h('button', { type: 'button', 'aria-label': label(i), 'aria-pressed': 'false', onclick: () => set(i, true) }, shot(p, i, 160, 160, { alt: false })));
    const root = h('div', { class: 'zl-gal', 'data-local': 'Galeria produktu' }, h('div', { class: 'zl-gal__v' }, main, prev ? h('span', { class: 'zl-gal__a' }, prev, next) : null, n > 1 ? count : null), n > 1 ? thumbs : null);
    root.addEventListener('keydown', (e) => { if (e.target.closest('.zl-gal__t') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { set(at + (e.key === 'ArrowRight' ? 1 : -1), true); thumbs.children[at].focus(); } });
    set(0, false); return root;
  }

  // ---------- Opinia ----------
  const review = (r) => h('article', { class: 'zl-rev', 'data-local': 'Opinia' }, D.avatar(r.who, r.color, 40), h('div', {}, h('div', { class: 'zl-rev__h' }, h('b', {}, r.who), h('span', { class: 'muted' }, r.when)), stars(r.stars, null), h('p', {}, r.text)));

  // ---------- Pasek korzyści ----------
  const benefits = () => h('ul', { class: 'zl-ben', 'data-local': 'Pasek korzyści' }, ...[['truck', 'Darmowa dostawa od 149 zł'], ['refresh', '14 dni na zwrot'], ['leaf', 'Zdrowa roślina albo wymiana'], ['sparkles', 'Klub: stała zniżka 10%']].map(([i, t]) => h('li', {}, icon(i), h('span', {}, t))));

  // ---------- Mini-koszyk (przycisk z licznikiem i Popover z zawartością) ----------
  function miniCart(go) {
    const root = h('span', { class: 'zl-mini', 'data-local': 'Mini-koszyk' });
    const body = h('div', { class: 'zl-mini__b' });
    const fill = () => {
      if (!store.cart.length) { body.replaceChildren(h('p', { class: 'muted' }, 'Koszyk jest pusty.')); return; }
      const rows = store.cart.slice(0, 3).map((l) => { const p = by(l.id); return { title: p.name, text: `${l.qty} × ${zl(unit(p, l.size, l.pot).value)}`, asset: { img: p.photos[0] ? U(K.photos[p.photos[0]][0], 96, 96) : null, art: p.art || ['diamonds', 'sage'] }, end: { text: zl(lineTotal(l)) } }; });
      body.replaceChildren(D.cellList({ items: rows, label: 'W koszyku' }), store.cart.length > 3 ? h('p', { class: 'muted' }, `i jeszcze ${store.cart.length - 3}`) : null, D.dataList({ items: [{ label: 'Razem', value: zl(sum()), strong: true }] }));
    };
    let btn = null, pop = null;
    const build = () => {
      btn = D.iconButton({ icon: 'bag', label: 'Koszyk', variant: 'plain', badge: count() || null });
      fill(); const content = body; pop = D.popover(btn, content, { title: 'Twój koszyk', action: 'Przejdź do koszyka', onAction: () => go('koszyk'), align: 'end' });
      root.replaceChildren(btn);
    };
    build();
    const ear = () => { if (!root.isConnected) { store.ears.delete(ear); return; } fill(); const n = count(), c = root.querySelector('.ds-count'); if (c && c.set) c.set(n); else build(); };
    store.ears.add(ear); root.pop = () => pop; root.btn = () => btn;
    return root;
  }

  // ---------- Nagłówek sklepu ----------
  function header(now, go) {
    const link = (r, t) => h('a', { class: 'zl-nav__a', href: '#/' + r, 'aria-current': now === r ? 'page' : null }, t);
    const logo = h('a', { class: 'zl-logo', href: '#/', 'aria-label': 'Zielnik, strona główna' }, icon('leaf'), 'zielnik');
    const find = D.searchField({ placeholder: 'Szukaj roślin i akcesoriów', suggest: ['Monstera', 'Sukulenty', 'Donica', 'Konewka', 'Paproć', 'Kaktus'], label: 'Szukaj w sklepie' });
    const input = find.querySelector('input'), form = h('form', { class: 'zl-find', role: 'search', onsubmit: (e) => { e.preventDefault(); const q = input.value.trim(); if (q) go('szukaj/' + encodeURIComponent(q)); } }, find);
    const acct = D.iconButton({ icon: 'user', label: 'Moje konto', variant: 'plain', onClick: () => go('konto') });
    const menu = D.iconButton({ icon: 'menu', label: 'Menu', variant: 'plain', onClick: () => menuSheet(go).open(menu) });
    menu.classList.add('zl-burger');
    const strip = h('div', { class: 'zl-strip' }, h('span', {}, store.club ? 'Jesteś w Klubie Zielnika: ceny klubowe są włączone' : 'Dostawa gratis od 149 zł. Zamów do 21 grudnia, a roślina dojedzie przed świętami.'), h('a', { href: '#/klub' }, store.club ? 'Twój Klub' : 'Poznaj Klub'));
    const el = h('header', { class: 'zl-top', 'data-local': 'Nagłówek sklepu' }, strip, h('div', { class: 'zl-top__in' }, menu, logo, h('nav', { class: 'zl-nav', 'aria-label': 'Kategorie' }, ...K.cats.map((c) => link('k/' + c.id, c.name.replace('Rośliny doniczkowe', 'Rośliny').replace('Sukulenty i kaktusy', 'Sukulenty').replace('Donice i osłonki', 'Donice').replace('Ziemia i pielęgnacja', 'Pielęgnacja'))), link('klub', 'Klub')), form, h('div', { class: 'zl-top__r' }, acct, miniCart(go))));
    return el;
  }
  function menuSheet(go) {
    const items = [...K.cats.map((c) => ({ title: c.name, asset: { icon: 'leaf' }, end: 'chevron', onClick: () => { s.close(); go('k/' + c.id); } })), { title: 'Klub Zielnika', asset: { icon: 'sparkles' }, end: 'chevron', onClick: () => { s.close(); go('klub'); } }, { title: 'Moje zamówienia', asset: { icon: 'package' in (window.LabIcons || {}) ? 'package' : 'file' }, end: 'chevron', onClick: () => { s.close(); go('konto'); } }];
    const s = D.sheet({ title: 'Menu', content: D.cellList({ items, label: 'Menu' }) }); return s;
  }

  // ---------- Stopka sklepu ----------
  function footer() {
    const col = (t, L) => h('div', {}, D.heading({ size: 'sm', title: t }), h('ul', {}, ...L.map(([l, href]) => h('li', {}, D.link({ label: l, href: href || '#/', tone: 'muted' })))));
    return h('footer', { class: 'zl-foot', 'data-local': 'Stopka sklepu' }, h('div', { class: 'zl-box zl-foot__g' }, h('div', { class: 'zl-foot__l' }, h('span', { class: 'zl-logo' }, icon('leaf'), 'zielnik'), h('p', { class: 'muted' }, 'Sklep próbny do testu Twilla. Rośliny, ceny i opinie są wymyślone.')), col('Sklep', K.cats.map((c) => [c.name, '#/k/' + c.id])), col('Klub', [['Plany i ceny', '#/klub'], ['Moje zamówienia', '#/konto']]), col('Pomoc', [['Dostawa i zwroty'], ['Pielęgnacja roślin'], ['Kontakt']])));
  }

  window.ZL = { photo, shot, stars, gallery, review, benefits, miniCart, header, footer, menuSheet, store, nf, zl, plural, by, catOf, unit, member, lineTotal, count, sum, addToCart, calm, phone, U };
})();
