// Zielnik: ekrany sklepu. Komponenty z Twilla (DSC.*), moduły lokalne z modules.js (data-local). Trasy w adresie po #/.
(function () {
  const D = DSC, { h, icon } = D, K = ZIELNIK, Z = ZL, { shot, photo, stars, zl, nf, plural, by, store, unit, member } = Z;
  const app = document.getElementById('app');
  const go = (r) => (location.hash = '#/' + r);
  const toast = (o) => D.toast(o);
  const box = (...c) => h('div', { class: 'zl-box' }, ...c);
  const sec = (...c) => h('section', { class: 'zl-sec' }, ...c);
  // pola Twilla mają własną szerokość z tokenu; w kolumnie układu rozciągamy je do szerokości kolumny
  const wide = (el) => { el.style.width = '100%'; el.style.maxWidth = 'none'; return el; };
  const txt = (c, t, tag = 'p') => h(tag, { class: c }, t);
  const fmtDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

  // ---------- cena produktu: Price z Twilla ----------
  function priceEl(p, o = {}) {
    const u = unit(p, o.size, o.pot), omni = o.omnibus && p.old && p.omni ? p.omni + u.add : null;
    return D.price({ size: o.sz || 'md', layout: o.layout, value: u.value, old: u.old, discount: u.old ? (u.club && !p.old ? 'Klub −10%' : true) : false, discountVariant: u.club ? 'member' : 'promo', omnibus: omni });
  }

  // ---------- karta produktu: Card + Price + Badge + Ocena ----------
  function productCard(p) {
    const base = unit(p, undefined, undefined);
    const club = !store.club ? D.badge({ label: `Klub ${zl(member(base.value))}`, variant: 'member', size: 'sm' }) : null;
    const badge = p.stock === 0 ? D.badge({ label: 'Wyprzedane', size: 'sm' }) : p.isNew ? D.badge({ label: 'Nowość', variant: 'info', size: 'sm' }) : null;
    // karta-link z ceną (Price z Omnibusem) i przyciskiem w osobnych slotach Card: tytuł jest linkiem rozciągniętym na kartę, cena i przycisk leżą nad nim
    const tail = h('span', { class: 'zl-pc' }, stars(p.rating, p.n, { compact: true }), club), quick = p.stock !== 0 && !p.sizes && !p.pots;
    const btn = quick ? D.button({ label: 'Do koszyka', icon: 'bag', size: 'sm', variant: 'tonal', onClick: () => { Z.addToCart(p.id, undefined, undefined, 1); toast({ variant: 'success', title: 'Dodano do koszyka', text: p.name }); } }) : null;
    return D.card({ elev: 'outlined', action: 'card', href: '#/p/' + p.id, media: shot(p, 0, 480, 480, { alt: false }), title: p.name, badge, text: tail, price: priceEl(p, { sz: 'sm', layout: 'stacked', omnibus: true }), button: btn });
  }
  const head = (title, o = {}) => D.heading({ size: o.size || 'lg', title, text: o.text, count: o.count, actions: o.actions });

  // ================= Start =================
  function home() {
    const hero = h('section', { class: 'zl-hero' }, h('div', { class: 'zl-hero__t' },
      D.heading({ size: 'xl', title: 'Rośliny, które dają radę', text: 'Zdrowe rośliny z opisem światła i podlewania, donice i wszystko do pielęgnacji. Dostawa w dwa dni, wymiana, jeśli nie przetrwa.' }),
      h('div', { class: 'zl-row' }, D.button({ label: 'Zobacz rośliny', size: 'lg', onClick: () => go('k/rosliny') }), D.button({ label: 'Dołącz do Klubu', variant: 'tonal', size: 'lg', onClick: () => go('klub') }))),
    h('div', { class: 'zl-hero__p' }, photo('sklep', 1000, 760, { eager: true })));
    const cats = h('div', { class: 'zl-cats' }, ...K.cats.map((c) => D.card({ elev: 'outlined', action: 'card', href: '#/k/' + c.id, media: photo(c.photo, 520, 400), title: c.name, text: c.text })));
    const pick = ['monstera', 'sansewieria', 'zamiokulkas', 'echeveria', 'kalatea', 'donica-terakota', 'konewka', 'epipremnum'].map((id) => productCard(by(id)));
    const car = D.carousel({ items: pick, label: 'Polecane na zimę', per: 'auto' });
    const club = D.banner({ tone: 'tinted', palette: 'mint', title: 'Klub Zielnika: stałe −10% na cały sklep', text: 'Do tego darmowa dostawa od 99 zł i wczesny dostęp do nowości. Rezygnujesz, kiedy chcesz.', action: 'Poznaj Klub', onAction: () => go('klub'), media: { img: Z.U(K.photos.czarna2[0], 520, 360) } });
    const news = K.products.filter((x) => x.isNew).slice(0, 4).map(productCard);
    return [hero, box(Z.benefits()), sec(box(head('Kategorie'), cats)), sec(box(head('Polecane na zimę', { text: 'Dobrze znoszą krótkie dni i suche powietrze z kaloryferów', actions: [D.link({ label: 'Wszystkie rośliny', href: '#/k/rosliny', size: 'sm' })] }), car)),
      sec(box(club)), sec(box(head('Nowości'), h('div', { class: 'zl-grid' }, ...news))), sec(box(D.alert({ variant: 'info', title: 'Święta tuż-tuż', text: 'Zamówienia złożone do 21 grudnia dojadą przed Wigilią. Rośliny pakujemy w papier i ciepłe wkłady.' })))];
  }

  // ================= Kategoria i wyniki wyszukiwania =================
  function catalog(catId, query) {
    const cat = Z.catOf(catId), isAll = !cat, q = (query || '').trim();
    const title = q ? `Wyniki dla „${q}”` : cat ? cat.name : 'Cały sklep';
    const Q = { chips: new Set(), light: [], price: [0, 200], sort: 'rec', page: 1 }, PER = 8;
    const crumbs = D.breadcrumbs({ items: [{ label: 'Sklep', href: '#/' }], current: title, label: 'Ścieżka' });
    const heading = D.heading({ size: 'xl', title, text: q ? 'Szukamy w nazwach i opisach' : cat ? cat.text : '', count: 0 });
    const list = () => {
      let L = K.products.filter((x) => isAll || x.cat === catId);
      if (q) L = L.filter((x) => (x.name + ' ' + x.sub).toLowerCase().includes(q.toLowerCase()));
      if (Q.chips.has('promo')) L = L.filter((x) => x.old);
      if (Q.chips.has('new')) L = L.filter((x) => x.isNew);
      if (Q.chips.has('pet')) L = L.filter((x) => x.pet);
      if (Q.chips.has('easy')) L = L.filter((x) => x.easy);
      if (Q.light.length) L = L.filter((x) => x.light && Q.light.includes(x.light));
      L = L.filter((x) => { const v = unit(x).value; return v >= Q.price[0] && v <= Q.price[1]; });
      const s = Q.sort; if (s === 'asc') L.sort((a, b) => unit(a).value - unit(b).value); else if (s === 'desc') L.sort((a, b) => unit(b).value - unit(a).value); else if (s === 'top') L.sort((a, b) => b.rating - a.rating || b.n - a.n);
      return L;
    };
    const grid = h('div', { class: 'zl-grid', 'aria-live': 'polite' }), none = h('div', { class: 'zl-none', hidden: true });
    const pag = D.pagination({ page: 1, size: PER, total: 0, label: 'Strony wyników', onChange: (p) => { Q.page = p; draw(false); grid.scrollIntoView({ block: 'start', behavior: Z.calm() ? 'auto' : 'smooth' }); } });
    const pagBox = h('div', { class: 'zl-pag' }, pag);
    const draw = (reset = true) => {
      if (reset) Q.page = 1;
      const L = list(), page = L.slice((Q.page - 1) * PER, Q.page * PER);
      heading.count(L.length); grid.replaceChildren(...page.map(productCard)); grid.hidden = !L.length; pagBox.hidden = L.length <= PER;
      if (reset) pag.set({ total: L.length, page: 1 }); else pag.set({ total: L.length });
      none.hidden = !!L.length;
      if (!L.length) none.replaceChildren(D.emptyState({ layout: 'stacked', icon: 'search-x', title: 'Nic nie pasuje', text: 'Poluzuj filtry albo zmień frazę', action: D.button({ label: 'Wyczyść filtry', variant: 'tonal', size: 'sm', onClick: () => { Q.chips.clear(); Q.light = []; Q.price = [0, 200]; route(); } }) }));
      badgeN();
    };
    const active = () => Q.chips.size + (Q.light.length ? 1 : 0) + (Q.price[0] > 0 || Q.price[1] < 200 ? 1 : 0);
    const chip = (id, label) => D.chip({ kind: 'filter', label, selected: Q.chips.has(id), onChange: (v) => { v ? Q.chips.add(id) : Q.chips.delete(id); draw(); } });
    const chips = h('div', { class: 'zl-chips', role: 'group', 'aria-label': 'Szybkie filtry' }, chip('promo', 'Promocje'), chip('new', 'Nowości'), chip('pet', 'Bezpieczne dla zwierząt'), chip('easy', 'Łatwe w pielęgnacji'));
    // pola filtrów: raz na stałe w kolumnie (komputer), raz w panelu bocznym, który na telefonie staje się arkuszem
    const controls = () => h('div', { class: 'zl-filters__c' },
      wide(D.multiSelect({ label: 'Światło', options: [{ value: 'cień', label: 'Cień' }, { value: 'półcień', label: 'Półcień' }, { value: 'słońce', label: 'Słońce' }], value: Q.light, placeholder: 'Dowolne', onChange: (v) => { Q.light = v; draw(); } })),
      wide(D.rangeSlider({ label: 'Cena', min: 0, max: 200, step: 5, value: Q.price, unit: 'zł', onChange: (v) => { Q.price = v; draw(); } })));
    const sort = wide(D.textField({ type: 'select', label: 'Sortuj', options: [{ value: 'rec', label: 'Polecane' }, { value: 'top', label: 'Najlepiej oceniane' }, { value: 'asc', label: 'Cena: od najniższej' }, { value: 'desc', label: 'Cena: od najwyższej' }], value: 'rec' }, (v) => { Q.sort = v; draw(); }));
    const fbtn = D.button({ label: 'Filtry', icon: 'sliders', variant: 'tonal', onClick: () => panel().open(fbtn) });
    fbtn.classList.add('zl-fbtn');
    const badgeN = () => { const n = active(); fbtn.setLabel(n ? `Filtry (${n})` : 'Filtry'); };
    const panel = () => D.sidePanel({ title: 'Filtry', content: controls(), action: 'Pokaż wyniki', secondary: 'Wyczyść', onSecondary: () => { Q.light = []; Q.price = [0, 200]; route(); return false; } });
    const aside = h('aside', { class: 'zl-filters', 'aria-label': 'Filtry' }, D.heading({ size: 'sm', title: 'Filtry' }), controls());
    const bar = h('div', { class: 'zl-bar' }, chips, fbtn, h('div', { class: 'zl-bar__s' }, sort));
    draw();
    return [box(crumbs), box(h('div', { class: 'zl-cat' }, h('div', { class: 'zl-cat__h' }, heading), h('div', { class: 'zl-cat__a' }, aside), h('div', { class: 'zl-cat__m' }, bar, grid, none, pagBox)))];
  }

  // ================= Produkt =================
  function product(id) {
    const p = by(id); if (!p) return go('');
    const cat = Z.catOf(p.cat), S = { size: p.sizes ? p.sizes[0][0] : '', pot: p.pots ? 'terakota' : '', qty: 1 };
    const crumbs = D.breadcrumbs({ items: [{ label: 'Sklep', href: '#/' }, { label: cat.name, href: '#/k/' + cat.id }], current: p.name, label: 'Ścieżka' });
    const price = priceEl(p, { sz: 'lg', omnibus: true, size: S.size, pot: S.pot }), refresh = () => { const u = unit(p, S.size, S.pot); price.set(u.value, u.old); };
    const out = p.stock === 0;
    const info = [
      D.heading({ size: 'xl', title: p.name, text: p.sub }),
      h('div', { class: 'zl-meta' }, stars(p.rating, p.n), out ? D.badge({ label: 'Wyprzedane', size: 'md' }) : D.badge({ label: 'Dostępne, wysyłka w 24 h', variant: 'success', size: 'md' })),
      price
    ];
    if (!store.club) info.push(h('div', { class: 'zl-club' }, D.badge({ label: `Cena klubowa ${zl(member(unit(p, S.size, S.pot).value))}`, variant: 'member', size: 'md' }), D.tooltip({ target: D.link({ label: 'Jak to działa', href: '#/klub', size: 'sm' }), text: 'Członkowie Klubu płacą o 10% mniej za wszystko' })));
    if (p.cat === 'rosliny' || p.cat === 'sukulenty') info.push(p.pet ? D.alert({ variant: 'success', title: 'Bezpieczna dla kotów i psów', text: 'Nie jest trująca, ale i tak lepiej, żeby jej nie zjadały.' }) : D.alert({ variant: 'warning', title: 'Trująca dla zwierząt', text: 'Postaw poza zasięgiem kotów i psów.' }));
    if (p.light) info.push(D.dataList({ items: [{ label: 'Światło', value: h('span', { class: 'zl-tipv' }, p.light, D.tooltip({ icon: 'info', variant: 'plain', text: { 'cień': 'Jasny pokój bez bezpośredniego słońca, nawet 3 metry od okna', 'półcień': 'Przy oknie wschodnim lub zachodnim, albo dwa metry od południowego', 'słońce': 'Parapet południowego okna, kilka godzin słońca dziennie' }[p.light] })) }, { label: 'Pielęgnacja', value: p.easy ? 'Łatwa' : 'Średnia' }, { label: 'Zwierzęta', value: p.pet ? 'Bezpieczna' : 'Trująca' }] }));
    if (p.sizes) info.push(D.choiceGroup({ label: 'Rozmiar', layout: 'tiles', value: S.size, options: p.sizes.map(([v, cm, add]) => ({ value: v, title: v + ' · ' + cm, end: add ? '+' + zl(add) : 'w cenie' })), onChange: (v) => { S.size = v; refresh(); } }));
    if (p.pots) info.push(D.choiceGroup({ label: 'Donica', layout: 'tiles', value: S.pot, options: K.POTS.map((x) => ({ value: x.id, title: x.name, asset: h('span', { class: 'zl-dot', 'data-local': 'Próbka koloru', style: `background:${x.color}` }), end: x.add ? '+' + zl(x.add) : 'w cenie' })), onChange: (v) => { S.pot = v; refresh(); } }));
    const qty = D.stepper({ label: 'Ilość', value: 1, min: 1, max: 10, onChange: (v) => (S.qty = v) });
    const buy = out
      ? h('div', { class: 'zl-buy' }, txt('muted', 'Wróci za kilka tygodni. Damy znać na mejl.'), D.confirmBtn({ label: 'Powiadom o dostępności', done: 'Zapisane', doneWidth: 112 }))
      : h('div', { class: 'zl-buy' }, qty, D.button({ label: 'Dodaj do koszyka', icon: 'bag', size: 'lg', onClick: () => { Z.addToCart(p.id, S.size, S.pot, S.qty); toast({ variant: 'success', title: 'Dodano do koszyka', text: `${p.name} × ${S.qty}`, actions: [D.button({ label: 'Do koszyka', variant: 'tonal', size: 'sm', onClick: () => go('koszyk') })] }); } }));
    info.push(buy);
    const care = (p.care || []).map(([t, x]) => ({ label: t, value: x }));
    info.push(D.accordion({ items: [
      { title: 'Opis', content: txt('zl-body', p.text), open: true },
      ...(care.length ? [{ title: 'Pielęgnacja', content: D.dataList({ items: care }) }] : []),
      { title: 'Co dostajesz', content: D.checkList({ size: 'md', items: ['Roślina z karty pielęgnacji w paczce', 'Bezpieczne opakowanie na zimę', 'Wymiana, jeśli dojedzie uszkodzona', ...(p.pots ? [{ text: 'Donica ozdobna: tylko jeśli ją wybierzesz wyżej', state: 'missing' }] : [])] }) },
      { title: 'Dostawa i zwroty', content: txt('zl-body', 'Kurier 14,99 zł, paczkomat 9,99 zł, odbiór w sklepie za darmo. Od 149 zł dostawa jest gratis. Zwrot do 14 dni, roślinę wymieniamy, jeśli nie przetrwała dwóch tygodni.') }
    ] }));
    const reviews = sec(box(head('Opinie', { text: `${nf(p.rating)} na 5, ${p.n} ${plural(p.n, 'opinia', 'opinie', 'opinii')}` }), h('div', { class: 'zl-revs' }, ...K.reviews.map(Z.review))));
    const alike = K.products.filter((x) => x.cat === p.cat && x.id !== p.id).slice(0, 8).map(productCard);
    return [box(crumbs), box(h('div', { class: 'zl-prod' }, h('div', { class: 'zl-prod__g' }, Z.gallery(p)), h('div', { class: 'zl-prod__i' }, ...info))), reviews, sec(box(head('Zobacz też'), D.carousel({ items: alike, label: 'Podobne produkty', per: 'auto' })))];
  }

  // ================= Koszyk =================
  const SHIP = { kurier: ['Kurier', 'Jutro lub pojutrze, do drzwi', 14.99], paczkomat: ['Paczkomat', 'Odbierzesz o każdej porze', 9.99], odbior: ['Odbiór w Zielniku', 'Kraków, ul. Rynek Dębnicki 4', 0] };
  const shipCost = (k) => (store.free() ? 0 : SHIP[k][2]);
  store.free = () => Z.sum() >= K.FREE_SHIP;
  const CODES = { ZIELNIK10: 10 };
  const discount = () => (store.code && Z.sum() >= 80 ? CODES[store.code] : 0);

  // moduł lokalny: pudełko z sumą zamówienia (Data list + Price), przyklejone przy kolumnie
  function summaryBox(o = {}) {
    const root = h('aside', { class: 'zl-sum', 'data-local': 'Podsumowanie zamówienia', 'aria-label': 'Podsumowanie' }), body = h('div', { class: 'zl-sum__b' });
    root.append(body);
    const paint = () => {
      const sk = o.ship ? o.ship() : null, d = discount(), s = Z.sum(), ship = sk ? shipCost(sk) : null, total = s - d + (ship || 0);
      const rows = [{ label: `Produkty (${Z.count()})`, value: zl(s) }];
      if (d) rows.push({ label: `Kod ${store.code}`, value: '−' + zl(d), tone: 'success' });
      rows.push({ label: 'Dostawa', value: ship === null ? (store.free() ? 'Gratis' : 'od 9,99 zł') : ship ? zl(ship) : 'Gratis' });
      rows.push({ label: ship === null ? 'Razem bez dostawy' : 'Do zapłaty', value: zl(total), strong: true });
      body.replaceChildren(D.heading({ size: 'sm', title: 'Podsumowanie' }), ...(o.items ? [D.cellList({ label: 'Produkty', items: store.cart.map((l) => { const p = by(l.id); return { title: p.name, text: `${l.qty} × ${zl(unit(p, l.size, l.pot).value)}`, asset: p.photos[0] ? { img: Z.U(K.photos[p.photos[0]][0], 96, 96) } : { art: p.art || ['diamonds', 'sage'] } }; }) })] : []), D.dataList({ items: rows }));
    };
    paint(); root.paint = paint; return root;
  }

  function cart() {
    const crumbs = D.breadcrumbs({ items: [{ label: 'Sklep', href: '#/' }], current: 'Koszyk', label: 'Ścieżka' });
    const title = D.heading({ size: 'xl', title: 'Koszyk', count: Z.count() });
    if (!store.cart.length) return [box(crumbs), box(h('div', { class: 'zl-none' }, title, D.emptyState({ layout: 'stacked', icon: 'bag', title: 'Koszyk jest pusty', text: 'Zacznij od czegoś zielonego', action: D.button({ label: 'Zobacz rośliny', variant: 'filled', size: 'sm', onClick: () => go('k/rosliny') }) })))];
    const ban = D.banner({ type: 'progress', icon: 'truck', label: 'Postęp do darmowej dostawy' });
    const setBan = () => { const s = Z.sum(), left = K.FREE_SHIP - s; ban.set(Math.min(1, s / K.FREE_SHIP), left > 0 ? `Brakuje ${nf(left)} zł do darmowej dostawy` : 'Masz darmową dostawę', left > 0 ? 'Dostawa od 9,99 zł' : 'Dotyczy kuriera i paczkomatu'); };
    const sum = summaryBox({ cta: null }), lines = [];
    const code = wide(D.textField({ label: 'Kod rabatowy', placeholder: 'np. ZIELNIK10', helper: 'Kod ZIELNIK10 daje 10 zł od 80 zł', end: D.button({ label: 'Zastosuj', variant: 'tonal', size: 'sm', onClick: () => apply() }) }));
    const codeIn = code.querySelector('input'), apply = () => {
      const v = codeIn.value.trim().toUpperCase(); if (!v) return;
      if (!CODES[v]) { code.setState('error', 'Nie znamy takiego kodu'); return; }
      if (Z.sum() < 80) { code.setState('error', 'Kod działa od 80 zł'); return; }
      store.code = v; code.setState('success', `Kod ${v} dodany`); sum.paint(); toast({ variant: 'success', title: 'Kod rabatowy dodany', text: '−10 zł od wartości koszyka' });
    };
    const remove = (l) => { store.cart.splice(store.cart.indexOf(l), 1); store.emit(); route(); toast({ variant: 'info', title: 'Usunięto z koszyka', text: by(l.id).name }); };
    const rowFor = (l) => {
      const p = by(l.id), pr = priceEl(p, { sz: 'sm', size: l.size, pot: l.pot, layout: 'stacked' }), set = () => { const u = unit(p, l.size, l.pot); pr.set(u.value * l.qty, u.old ? u.old * l.qty : null); };
      const opts = [l.size && `Rozmiar ${l.size}`, l.pot && K.POTS.find((x) => x.id === l.pot).name].filter(Boolean).join(' · ') || p.sub;
      const st = D.stepper({ label: `Ilość: ${p.name}`, value: l.qty, min: 1, max: 20, size: 'sm', removable: true, onRemove: () => remove(l), onChange: (v) => { l.qty = v; set(); store.emit(); sum.paint(); setBan(); title.count(Z.count()); } });
      lines.push(set);
      return { title: p.name, text: opts, asset: p.photos[0] ? { img: Z.U(K.photos[p.photos[0]][0], 160, 160) } : { art: p.art || ['diamonds', 'sage'] }, end: pr, details: h('div', { class: 'zl-line' }, st, D.link({ label: 'Usuń', size: 'sm', tone: 'muted', onClick: () => remove(l) })), href: null };
    };
    const items = D.cellList({ look: 'plain', label: 'Produkty w koszyku', items: store.cart.map(rowFor) });
    lines.forEach((f) => f());
    sum.append(code, D.button({ label: 'Przejdź do zamówienia', size: 'lg', onClick: () => go('zamowienie') }), D.link({ label: 'Kontynuuj zakupy', href: '#/k/rosliny', tone: 'muted' }));
    sum.querySelectorAll('.ds-btn').forEach((b) => { if (b.textContent.includes('Przejdź')) b.dataset.block = 'true'; });
    const club = !store.club ? D.alert({ variant: 'info', title: `Z Klubem zapłacisz o ${zl(Z.sum() - member(Z.sum()))} mniej`, text: 'Stałe −10% na cały sklep, bez limitu zamówień.' }) : null;
    setBan();
    return [box(crumbs), box(h('div', { class: 'zl-two' }, h('div', { class: 'zl-two__m' }, title, ban, items, club), h('div', { class: 'zl-two__a' }, sum)))];
  }

  // ================= Zamówienie =================
  const C = { step: 0, name: 'Ana Kowalska', email: 'ana.kowalska@example.com', phone: '601234567', street: 'Rynek Dębnicki 12/4', zip: '30-319', city: 'krakow', delivery: 'kurier', date: null, pay: 'blik', cons: null };
  const day = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
  const dFmt = (d) => d.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });

  function checkout() {
    if (!store.cart.length) return go('koszyk');
    if (!C.date) C.date = day(3);
    const crumbs = D.breadcrumbs({ items: [{ label: 'Sklep', href: '#/' }, { label: 'Koszyk', href: '#/koszyk' }], current: 'Zamówienie', label: 'Ścieżka' });
    const names = ['Dane i adres', 'Dostawa i płatność', 'Podsumowanie'];
    const steps = D.steps({ steps: names, current: C.step, names: true, label: 'Kroki zamówienia' });
    const sum = summaryBox({ items: true, ship: () => (C.step > 0 ? C.delivery : null) });
    const body = h('div', { class: 'zl-step' });
    const next = (label, fn) => D.button({ label, size: 'lg', onClick: fn });
    const back = (to) => D.button({ label: 'Wstecz', variant: 'tonal', size: 'lg', onClick: () => { C.step = to; route(); } });
    const f = {};
    const show = () => {
      steps.set(C.step); sum.paint();
      if (C.step === 0) {
        f.name = wide(D.textField({ label: 'Imię i nazwisko', value: C.name, validate: (v) => (v.trim().split(/\s+/).length < 2 ? 'Podaj imię i nazwisko' : '') }, (v) => (C.name = v)));
        f.email = wide(D.textField({ label: 'E-mail', value: C.email, inputType: 'email', validate: (v) => (/^\S+@\S+\.\S+$/.test(v) ? '' : 'Sprawdź adres e-mail') }, (v) => (C.email = v)));
        f.phone = wide(D.phoneField({ label: 'Telefon', country: 'PL', value: C.phone, helper: 'Kurier zadzwoni, jeśli nie zastanie Cię w domu', onChange: (v) => (C.phone = v) }));
        f.street = wide(D.textField({ label: 'Ulica i numer', value: C.street, validate: (v) => (v.trim().length < 3 ? 'Podaj ulicę i numer' : '') }, (v) => (C.street = v)));
        f.zip = wide(D.textField({ label: 'Kod pocztowy', value: C.zip, placeholder: '00-000', validate: (v) => (/^\d\d-\d\d\d$/.test(v.trim()) ? '' : 'Kod w formacie 00-000') }, (v) => (C.zip = v)));
        f.city = wide(D.combobox({ label: 'Miasto', options: K.cities, value: C.city, lead: () => icon('map-pin'), onChange: (v) => (C.city = v) }));
        const mem = D.confirmBtn({ label: 'Zapamiętaj ten adres', done: 'Zapamiętano', doneWidth: 120 });
        body.replaceChildren(D.heading({ size: 'lg', title: 'Dane i adres' }), h('div', { class: 'zl-form' }, f.name, f.email, f.phone, f.street, h('div', { class: 'zl-form__2' }, f.zip, f.city)), h('div', { class: 'zl-remember' }, mem, txt('muted', 'Zapamiętaj ten adres na następny raz', 'span')), h('div', { class: 'zl-actions' }, D.link({ label: 'Wróć do koszyka', href: '#/koszyk', tone: 'muted' }), next('Dalej: dostawa', () => { const ok = [f.name, f.email, f.street, f.zip].map((x) => x.check()).every(Boolean); if (ok) { C.step = 1; route(); } })));
      } else if (C.step === 1) {
        const del = D.choiceGroup({ label: 'Dostawa', layout: 'list', value: C.delivery, options: Object.entries(SHIP).map(([v, [t, x]]) => ({ value: v, title: t, text: x, end: shipCost(v) ? zl(shipCost(v)) : 'Gratis', asset: v === 'kurier' ? 'truck' : v === 'paczkomat' ? 'locker' : 'store' })), onChange: (v) => { C.delivery = v; sum.paint(); } });
        const date = wide(D.dateField({ label: 'Dzień dostawy', value: C.date, min: day(1), max: day(30), disabledDays: [0], onChange: (v) => (C.date = v), helper: 'Kurierzy jeżdżą od poniedziałku do soboty' }));
        const pay = D.choiceGroup({ label: 'Płatność', layout: 'list', value: C.pay, options: [['blik', 'BLIK', 'Kod z aplikacji banku'], ['karta', 'Karta płatnicza', 'Visa, Mastercard'], ['przelew', 'Szybki przelew', 'Wybierzesz bank na następnej stronie'], ['miejsce', 'Płatność przy odbiorze', 'Tylko odbiór w Zielniku']].map(([v, t, x]) => ({ value: v, title: t, text: x, asset: v === 'blik' ? 'sparkles' : v === 'miejsce' ? 'store' : 'credit-card' })), onChange: (v) => (C.pay = v) });
        body.replaceChildren(D.heading({ size: 'lg', title: 'Dostawa i płatność' }), del, D.alert({ variant: 'info', title: 'Przed świętami', text: 'Zamówienia do 21 grudnia dojadą przed Wigilią. Wybierz dzień na kalendarzu.' }), date, pay, h('div', { class: 'zl-actions' }, back(0), next('Dalej: podsumowanie', () => { C.step = 2; route(); })));
      } else {
        const rows = [{ label: 'Adres', value: `${C.name}, ${C.street}, ${C.zip} ${(K.cities.find((x) => x.value === C.city) || {}).label}` }, { label: 'E-mail', value: C.email }, { label: 'Dostawa', value: `${SHIP[C.delivery][0]} (${shipCost(C.delivery) ? zl(shipCost(C.delivery)) : 'gratis'})` }, { label: 'Termin', value: dFmt(C.date) }, { label: 'Płatność', value: { blik: 'BLIK', karta: 'Karta', przelew: 'Szybki przelew', miejsce: 'Przy odbiorze' }[C.pay] }];
        const cons = D.consentList({ items: [{ id: 'reg', title: 'Akceptuję regulamin sklepu', text: 'Zapoznałam się z regulaminem i polityką zwrotów.', required: true, full: 'Zamówienie dotyczy żywych roślin. Roślinę możesz zwrócić w ciągu 14 dni, a jeśli dojedzie uszkodzona, wymienimy ją na nową.' }, { id: 'priv', title: 'Zgoda na przetwarzanie danych do realizacji zamówienia', required: true }, { id: 'news', title: 'Chcę dostawać newsletter', text: 'Raz w miesiącu, można zrezygnować jednym kliknięciem.' }] });
        C.cons = cons;
        body.replaceChildren(D.heading({ size: 'lg', title: 'Podsumowanie' }), D.dataList({ items: rows }), cons, h('div', { class: 'zl-actions' }, back(1), D.button({ label: `Zamawiam i płacę ${zl(Z.sum() - discount() + shipCost(C.delivery))}`, size: 'lg', onClick: () => { if (!cons.validate()) return; place(); } })));
      }
    };
    const place = () => {
      const id = 'ZL-' + (2042 + Math.floor(Math.random() * 5)); const total = Z.sum() - discount() + shipCost(C.delivery);
      store.last = { id, total, items: Z.count(), delivery: SHIP[C.delivery][0], date: C.date, name: C.name.split(' ')[0] };
      store.cart.length = 0; store.code = null; store.emit(); C.step = 0; C.date = null; go('gotowe/' + id);
    };
    const h1 = D.heading({ size: 'xl', title: 'Zamówienie' });
    show();
    return [box(crumbs), box(h1, h('div', { class: 'zl-two' }, h('div', { class: 'zl-two__m' }, steps, body), h('div', { class: 'zl-two__a' }, sum)))];
  }

  function done(id) {
    const L = store.last || { id, total: 163.97, items: 2, delivery: 'Kurier', date: day(3), name: 'Ana' };
    const steps = D.steps({ steps: ['Dane i adres', 'Dostawa i płatność', 'Podsumowanie'], current: 3, names: true, label: 'Kroki zamówienia' });
    return [box(h('div', { class: 'zl-done' }, steps, h('span', { class: 'zl-done__i', 'aria-hidden': 'true' }, icon('check-circle')), D.heading({ size: 'xl', title: `Dziękujemy, ${L.name}!`, text: `Zamówienie ${L.id} jest u nas. Potwierdzenie wysłaliśmy na Twój e-mail.` }),
      D.dataList({ items: [{ label: 'Numer', value: L.id }, { label: 'Produkty', value: `${L.items} szt.` }, { label: 'Dostawa', value: `${L.delivery}, ${dFmt(L.date)}` }, { label: 'Do zapłaty', value: zl(L.total), strong: true }] }),
      D.checkList({ items: ['Spakujemy w papier i wkłady na zimę', 'Wyślemy SMS, gdy kurier ruszy w drogę', 'Karta pielęgnacji będzie w paczce'] }),
      h('div', { class: 'zl-row' }, D.button({ label: 'Moje zamówienia', size: 'lg', onClick: () => go('konto') }), D.button({ label: 'Wróć do sklepu', variant: 'tonal', size: 'lg', onClick: () => go('') }))))];
  }

  // ================= Konto: Zamówienia i Klub =================
  const STATUS = { 'Przygotowujemy': 'warning', 'W drodze': 'info', 'Zrealizowane': 'success', 'Anulowane': 'neutral' };
  function accountHead(now) {
    const tabs = D.tabs([{ value: 'konto', label: 'Zamówienia' }, { value: 'klub', label: 'Klub' }], now, (v) => go(v), { style: 'line', label: 'Moje konto' });
    return [D.breadcrumbs({ items: [{ label: 'Sklep', href: '#/' }], current: now === 'konto' ? 'Moje zamówienia' : 'Klub Zielnika', label: 'Ścieżka' }), D.heading({ size: 'xl', title: now === 'konto' ? 'Moje zamówienia' : 'Klub Zielnika', text: now === 'konto' ? 'Ana Kowalska, Kraków' : 'Stała zniżka na cały sklep' }), tabs];
  }
  function openOrder(r) {
    const items = D.cellList({ label: 'Produkty w zamówieniu', items: r.items.map(([n, s, q]) => ({ title: n, text: [s && `Rozmiar ${s}`, `${q} szt.`].filter(Boolean).join(' · ') })) });
    const body = h('div', { class: 'zl-stack' }, D.dataList({ items: [{ label: 'Data', value: fmtDate(r.date) }, { label: 'Status', value: D.badge({ label: r.status, variant: STATUS[r.status], size: 'sm' }) }, { label: 'Dostawa', value: r.delivery }, { label: 'Płatność', value: r.pay }, { label: 'Razem', value: zl(r.total), strong: true }] }), D.heading({ size: 'sm', title: 'Produkty' }), items);
    D.sidePanel({ title: 'Zamówienie ' + r.id, content: body, action: 'Zamów ponownie', onAction: () => { Z.addToCart('sansewieria', 'M', 'terakota', 1); toast({ variant: 'success', title: 'Dodano do koszyka', text: 'Produkty z zamówienia ' + r.id }); } }).open();
  }
  function account() {
    const rows = K.orders.map((o) => ({ ...o, n: o.items.reduce((s, x) => s + x[2], 0) }));
    const table = D.table({ caption: 'Zamówienia', rowKey: 'id', sortBy: 'date', sortDir: -1, rows, onRow: openOrder, pageSize: 5, columns: [
      { key: 'id', label: 'Zamówienie', main: true, sort: true, sub: (r) => r.delivery },
      { key: 'date', label: 'Data', sort: true, low: true, render: (r) => new Date(r.date + 'T12:00:00').toLocaleDateString('pl-PL') },
      { key: 'n', label: 'Produkty', low: true, render: (r) => `${r.n} szt.` },
      { key: 'status', label: 'Status', sort: true, render: (r) => D.badge({ label: r.status, variant: STATUS[r.status], size: 'sm' }) },
      { key: 'total', label: 'Kwota', align: 'end', mobile: 'end', sort: true, render: (r) => zl(r.total) }
    ] });
    return [box(...accountHead('konto'), h('div', { class: 'zl-gap' }, table))];
  }
  function club() {
    const join = (plan) => { store.club = true; toast({ variant: 'success', title: 'Witaj w Klubie Zielnika', text: `Plan ${plan}: ceny klubowe są już włączone` }); route(); };
    const group = D.planGroup({ save: 'Oszczędzasz do 2 miesięcy', plans: [
      { name: 'Start', text: 'Konto bez opłat. Historia zamówień i lista życzeń.', price: { value: 0, unit: 'zł' }, prices: { month: { value: 0 }, year: { value: 0 } }, action: 'Zostań na Start', onAction: () => toast({ variant: 'info', title: 'Masz już konto Start' }), features: ['Historia zamówień', 'Powiadomienia o dostępności', { text: 'Ceny klubowe', state: 'missing' }, { text: 'Darmowa dostawa od 99 zł', state: 'missing' }] },
      { variant: 'featured', badge: 'Polecany', name: 'Klub', text: 'Stałe −10% na cały sklep i niższy próg darmowej dostawy.', price: { value: 9, unit: 'zł' }, prices: { month: { value: 9 }, year: { value: 7, old: 9 } }, action: 'Dołącz do Klubu', onAction: () => join('Klub'), plus: 'Wszystko ze Start, plus:', features: ['Cena klubowa −10% na wszystko', 'Darmowa dostawa od 99 zł', 'Wczesny dostęp do nowości', 'Rezygnacja w każdej chwili'], note: 'Pierwszy miesiąc za darmo.' },
      { name: 'Klub Plus', text: 'Dla kolekcjonerów: dostawa zawsze za darmo i roślina na urodziny.', price: { value: 19, unit: 'zł' }, prices: { month: { value: 19 }, year: { value: 15, old: 19 } }, action: 'Wybierz Plus', onAction: () => join('Klub Plus'), plus: 'Wszystko z Klubu, plus:', features: ['Dostawa zawsze gratis', 'Roślina na urodziny co roku', 'Wizyta w szkółce raz w roku'] }
    ] });
    const faq = D.accordion({ items: [{ title: 'Czy mogę zrezygnować w trakcie miesiąca?', content: txt('zl-body', 'Tak, w koncie jednym kliknięciem. Ceny klubowe działają do końca opłaconego okresu.') }, { title: 'Czy zniżka łączy się z promocjami?', content: txt('zl-body', 'Tak. Zniżka klubowa liczy się od ceny po promocji, a przy obniżce pokazujemy też najniższą cenę z 30 dni.') }, { title: 'Czy dostawa jest gratis?', content: txt('zl-body', 'W Klubie od 99 zł, w Klubie Plus zawsze. Bez członkostwa od 149 zł.') }] });
    const demo = ['monstera', 'sansewieria', 'kalatea', 'donica-biala'].map((id) => productCard(by(id)));
    const state = store.club ? D.alert({ variant: 'success', title: 'Jesteś w Klubie', text: 'Ceny klubowe są włączone w całym sklepie.' }) : null;
    return [box(...accountHead('klub'), state, h('div', { class: 'zl-gap' }, group)), sec(box(head('Tak wyglądają ceny w Klubie'), h('div', { class: 'zl-grid' }, ...demo))), sec(box(head('Najczęstsze pytania'), faq))];
  }

  // ================= trasy =================
  const R = { '': home, k: (id) => catalog(id), szukaj: (q) => catalog(null, decodeURIComponent(q || '')), p: product, koszyk: cart, zamowienie: checkout, gotowe: done, konto: account, klub: club };
  const TITLE = { '': 'Start', k: 'Kategoria', szukaj: 'Wyniki', p: 'Produkt', koszyk: 'Koszyk', zamowienie: 'Zamówienie', gotowe: 'Potwierdzenie', konto: 'Zamówienia', klub: 'Klub' };
  const live = h('div', { class: 'ds-sr', role: 'status', 'aria-live': 'polite' });
  let last = null;
  function route() {
    const r = location.hash.replace(/^#\/?/, ''), [a, id] = r.split('/'), F = R[a];
    if (!F) return go('');
    const content = F(id); if (!content) return;
    const main = h('main', { class: 'zl-main', id: 'tresc', tabindex: '-1' }, ...content.filter(Boolean));
    const skip = h('a', { class: 'zl-skip', href: '#tresc', onclick: (e) => { e.preventDefault(); main.focus(); } }, 'Przejdź do treści');
    app.replaceChildren(skip, Z.header(a === 'k' ? 'k/' + id : a, go), main, Z.footer(), live);
    const p = a === 'p' && by(id);
    document.title = (a === 'k' && Z.catOf(id) ? Z.catOf(id).name : p ? p.name : TITLE[a]) + ' · Zielnik';
    live.textContent = document.title;
    if (last !== r) { scrollTo(0, 0); if (!Z.calm()) main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); }
    last = r;
  }
  addEventListener('hashchange', route);
  matchMedia('(max-width: 599.98px)').addEventListener('change', () => setTimeout(route));
  window.ZIELNIK_APP = { route, go };
  route();
})();
