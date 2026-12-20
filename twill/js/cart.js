/* Twill · Koszyk (Jarek 21.12, benchmark: Dollar Shave Club, sweetgreen, Hims, SuperHi, Unity, H&M, lululemon, Faire, Nike, Starbucks, Gopuff).
   Części budowane po kolei jako mastery: Cart line (pozycja), potem Order summary (podsumowanie) i Cart w trzech formach (panel boczny, lista spod ikony, pełny widok).
   Przy budowie mogą wyjść kolejne małe części (pasek progu, kod rabatowy, potwierdzenie dodania): każda od razu jako master. */
(function () {
  const D = DSC, { h, icon } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  let uid = 0;

  // ---------- Cart line: pozycja koszyka ----------
  // o: { name, href, image (adres albo obietnica), meta: ['Rozmiar M', 'Granatowy'], price (za sztukę), old (stara cena za sztukę), omnibus (najniższa cena z 30 dni za sztukę), qty, max,
  //      layout: 'full' | 'compact' (lista spod ikony, bez Steppera, ilość słowem) | 'tile' (pionowo, zdjęcie u góry), surface: 'flat' | 'outlined' | 'raised' (tło karty, dla każdego układu; brak = wiersz z kreską), stock: 'low' | 'out' | null, left: 2,
  //      save: true (serduszko „Dodaj do ulubionych” w prawym górnym rogu; Jarek 21.12 zamiast linku „Zapisz na później”), onQty(n), onRemove(line), onSave(line, on) }
  // Cena po prawej to wartość pozycji (cena × ilość) i przewija się przy zmianie ilości; przy ilości > 1 pod nią cena za sztukę.
  function cartLine(o = {}) {
    /* tile (Jarek 21.12): zdjęcie u góry, karta na tle, koszyk jako siatka kafli; zachowanie jak Full */
    const compact = o.layout === 'compact', tile = o.layout === 'tile', id = 'cl' + ++uid, out = o.stock === 'out';
    let qty = Math.max(1, o.qty || 1);
    const unit = (v) => `${new Intl.NumberFormat('pl-PL', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v)}\u00a0zł`;
    /* obniżka w koszyku = ogłoszenie obniżki, więc przy starej cenie stoi najniższa cena z 30 dni (dyrektywa Omnibus; Jarek 21.12). Podana za sztukę.
       Compact nie pokazuje starej ceny (mała lista nie ogłasza obniżki), więc nie potrzebuje Omnibusa */
    const oldOn = !compact && o.old, po = { value: o.price * qty, old: oldOn ? o.old * qty : null, size: 'sm', layout: 'stacked', omnibus: oldOn && o.omnibus != null ? o.omnibus : null, omnibusInfo: false };
    const omniText = () => (qty > 1 ? 'Najniższa cena z 30 dni za szt.' : 'Najniższa cena z 30 dni');
    po.omnibusText = omniText();
    const pr = D.price(po);
    const each = h('p', { class: 'ds-cline__each t-caption-1' });
    const paintEach = () => { each.textContent = qty > 1 ? `${unit(o.price)} / szt.` : ''; each.hidden = qty < 2; };
    const name = h(o.href ? 'a' : 'p', { class: 'ds-cline__name', href: o.href || null, id: id + '-n' }, o.name);
    const meta = o.meta && o.meta.length ? h('p', { class: 'ds-cline__meta t-caption-1' }, o.meta.join(' · ')) : null;
    const note = o.stock === 'low' ? h('p', { class: 'ds-cline__note t-caption-1', 'data-variant': 'warning' }, h('i', { class: 'ds-cline__dot', 'aria-hidden': 'true' }), o.left ? `Ostatnie ${o.left} sztuki` : 'Ostatnie sztuki')
      : out ? h('p', { class: 'ds-cline__note t-caption-1', 'data-variant': 'danger' }, 'Właśnie się wyprzedał. Nie wejdzie do zamówienia.') : null;
    const root = h('li', { class: 'ds-cline', 'data-layout': compact ? 'compact' : tile ? 'tile' : 'full', 'data-surface': ['flat', 'outlined', 'raised'].includes(o.surface) ? o.surface : null, 'data-out': out ? '' : null, 'aria-labelledby': id + '-n' });
    const media = o.image !== null ? h(o.href ? 'a' : 'div', { class: 'ds-cline__media', href: o.href || null, tabindex: o.href ? '-1' : null, 'aria-hidden': 'true' }, D.image({ src: o.image, alt: '', decorative: true, ratio: '3:4', radius: tile ? 'md' : 'sm' })) : null;

    const remove = () => { o.onRemove ? o.onRemove(root) : root.collapse(); };
    let act = null, wish = null;
    if (compact) {
      /* lista spod ikony: ilość słowem, usunięcie małym przyciskiem */
      act = h('div', { class: 'ds-cline__act' }, h('span', { class: 'ds-cline__qty t-label-3' }, `× ${qty}`), D.iconButton({ icon: 'x', label: `Usuń ${o.name}`, variant: 'plain', size: 'xs', onClick: remove }));
    } else {
      /* ilość: Stepper z koszem przy 1 (wzór Starbucks), obok ciche linki */
      const st = D.stepper({ value: qty, min: 1, max: o.max || 10, size: 'sm', removable: true, disabled: out, label: `Ilość: ${o.name}`, onRemove: remove, onChange: (n) => { const up = n > qty; qty = n; po.omnibusText = omniText(); pr.set(o.price * qty, oldOn ? o.old * qty : null); paintEach(); o.onQty && o.onQty(qty, up); } });
      const links = h('div', { class: 'ds-cline__links' }, D.link({ label: 'Usuń', size: 'sm', tone: 'muted', onClick: remove }));
      /* serduszko na górze kolumny ceny (nie na zdjęciu: zdjęcie ma 96 px, serduszko by je zasłaniało); w przepływie, więc wyższa cena nie wchodzi pod nie (Jarek 21.12); działa jak w Product card */
      if (o.save !== false) { const w = D.iconButton({ icon: 'heart', label: `Dodaj do ulubionych: ${o.name}`, variant: tile && o.image !== null ? 'surface' : 'plain', size: 'sm' }); w.classList.add('ds-cline__wish'); w.setAttribute('aria-pressed', 'false');
        w.addEventListener('click', () => { const on = w.getAttribute('aria-pressed') !== 'true'; w.setAttribute('aria-pressed', String(on)); w.setAttribute('aria-label', `${on ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}: ${o.name}`); if (on && !calm()) w.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.spring }); o.onSave && o.onSave(root, on); });
        wish = w; }
      act = h('div', { class: 'ds-cline__act' }, st, links);
    }
    /* wyprzedany nie ma ceny (kolumna ukryta), więc tam serduszko stoi w rogu wiersza */
    if (tile) {
      /* kafel: zdjęcie z serduszkiem w rogu (osobny pojemnik: przycisk nie może siedzieć w linku zdjęcia), pod nim treść, cena i rząd ilości */
      const top = media || wish ? h('div', { class: 'ds-cline__top' }, media, wish) : null;
      root.append(...[top, h('div', { class: 'ds-cline__body' }, name, meta, note), h('div', { class: 'ds-cline__sum' }, pr, each), act].filter(Boolean));
    } else
    /* wyprzedany nie ma ceny (kolumna ukryta), więc tam serduszko stoi w rogu wiersza */
    root.append(...[media, h('div', { class: 'ds-cline__body' }, name, meta, note, act), h('div', { class: 'ds-cline__sum' }, wish && !out ? wish : null, pr, compact ? null : each), wish && out ? wish : null].filter(Boolean));
    paintEach();
    /* zwinięcie przy usunięciu: wiersz gaśnie i składa się w pionie, dopiero potem znika (sąsiedzi nie skaczą) */
    root.collapse = (done) => { if (calm()) { root.remove(); done && done(); return; } const hh = root.offsetHeight; root.style.overflow = 'hidden'; root.animate([{ height: hh + 'px', opacity: 1 }, { height: '0px', opacity: 0, paddingBlock: '0px', marginBlock: '0px' }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.emphasized }).onfinish = () => { root.remove(); done && done(); }; };
    Object.defineProperty(root, 'qty', { get: () => qty });
    Object.defineProperty(root, 'total', { get: () => (out ? 0 : o.price * qty) });
    return root;
  }

  const zl = (v) => `${new Intl.NumberFormat('pl-PL', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v)}\u00a0zł`;

  // ---------- Goal meter: pasek do progu (darmowa dostawa, rabat od kwoty) ----------
  // o: { goal: 199, value: 120, what: 'darmowej dostawy', done: 'Masz darmową dostawę' }. Kwota brakująca przewija się jak każda liczba; na końcu paska ptaszek (Progress)
  function goalMeter(o = {}) {
    const goal = o.goal || 199, what = o.what || 'darmowej dostawy';
    const amt = h('b', { class: 'ds-goal__amt' }), txt = h('p', { class: 'ds-goal__t t-footnote', 'aria-live': 'polite' });
    const bar = D.progress({ type: 'line', showLabel: false, showValue: false, label: `Do ${what}`, value: 0 });
    const root = h('div', { class: 'ds-goal' }, txt, bar);
    let shown = null;
    root.set = (v) => {
      const left = Math.max(0, goal - v), done = left === 0;
      if (done !== shown) { txt.replaceChildren(...(done ? [icon('check'), h('span', {}, o.done || 'Masz darmową dostawę')] : ['Brakuje ', amt, ` do ${what}`])); /* spacje jako zwykły tekst między kawałkami, nie w spanach (czytnik i test „sklejonych napisów”) */ shown = done; root.toggleAttribute('data-done', done); }
      if (!done) D.roll(amt, zl(left));
      bar.set(Math.min(1, v / goal));
    };
    root.set(o.value || 0);
    return root;
  }

  // ---------- Coupon: pozycja kuponu (Jarek 21.12, wzory Swiggy, Instacart, foodpanda, Agoda) ----------
  // c: { code, value: '−10%' | '−20 zł' | '0 zł', note: 'za dostawę' (mały dopisek pod wartością), title, condition, min (próg koszyka), rate | amount | ship (rodzaj zniżki) }
  // o: { cart (kwota koszyka), shipCost, state: 'available' | 'applied', best, look: 'plain' | 'ticket', onApply(c), onRemove(c) }
  // Oszczędność liczona dla tego koszyka; poniżej progu kupon jest zablokowany i pokazuje Goal meter do progu
  const saveOf = (c, cart, shipCost = 14.99) => (c.min && cart < c.min ? 0 : c.rate ? Math.round(cart * c.rate * 100) / 100 : c.amount ? Math.min(c.amount, cart) : c.ship ? shipCost : 0);
  function coupon(c = {}, o = {}) {
    const cart = o.cart || 0, locked = !!(c.min && cart < c.min), applied = o.state === 'applied', save = saveOf(c, cart, o.shipCost);
    const act = applied ? D.button({ label: 'Usuń', variant: 'text', size: 'sm' }) : D.button({ label: 'Użyj', variant: 'tonal', size: 'sm', disabled: locked });
    act.setAttribute('aria-label', `${applied ? 'Usuń' : 'Użyj'} kupon ${c.code}`);
    act.addEventListener('click', () => (applied ? o.onRemove && o.onRemove(c) : !locked && o.onApply && o.onApply(c)));
    const info = locked ? goalMeter({ goal: c.min, value: cart, what: 'tego kuponu', done: 'Kupon dostępny' }) : save ? h('p', { class: 'ds-coupon__save t-caption-1' }, applied ? 'Oszczędzasz ' : 'Zaoszczędzisz ', h('b', {}, zl(save))) : null;
    /* ticket: bilet z odcinkiem (wzór Agoda Wallet): akcja na odcinku za przerywaną linią, wycięcia na linii odcinka */
    const ticket = o.look === 'ticket';
    return h('li', { class: 'ds-coupon', 'data-state': applied ? 'applied' : locked ? 'locked' : 'available', 'data-look': ticket ? 'ticket' : 'plain' },
      h('span', { class: 'ds-coupon__val' }, c.value, c.note ? h('small', { class: 'ds-coupon__vn t-caption-1' }, c.note) : null),
      h('div', { class: 'ds-coupon__body' }, h('p', { class: 'ds-coupon__t' }, c.title, o.best && !locked && !applied ? D.badge({ label: 'Najlepszy', variant: 'success', size: 'sm' }) : null), h('p', { class: 'ds-coupon__c t-caption-1' }, h('span', { class: 'ds-coupon__code' }, c.code), c.condition ? ` · ${c.condition}` : ''), info),
      ticket ? h('div', { class: 'ds-coupon__stub' }, act) : act);
  }

  // ---------- Promo field: kod rabatowy z podpowiadanymi kuponami ----------
  // o: { collapsed: true (link „Masz kod rabatowy?”), coupons: [kupony], cart (kwota), shipCost, show: 3 (ile kuponów przed „Pokaż wszystkie”), look: 'plain' | 'ticket',
  //      check: (code) => ({ ok, label, rate|amount|ship, error }) dla kodów spoza listy, onApply(res), onRemove() }
  // Naraz działa jeden kupon: przyjęty zwija pole i listę w bannerek z „Zmień” i „Usuń”; wybór innego podmienia stary i mówi o tym
  function promoField(o = {}) {
    const root = h('div', { class: 'ds-promo' }), list = o.coupons || [];
    let cart = o.cart || 0, cur = null, open = o.collapsed === false, all = false, swapped = null;
    const field = D.textField({ label: 'Kod rabatowy', placeholder: 'Wpisz kod rabatowy', size: 'sm' }), inp = field.querySelector('input');
    const go = D.button({ label: 'Dodaj', variant: 'tonal', size: 'sm' });
    const form = h('form', { class: 'ds-promo__form', novalidate: '' }, field, go);
    const live = h('p', { class: 'ds-sr', 'aria-live': 'polite' });
    const asRes = (c) => ({ ok: true, code: c.code, label: `${c.code} · ${c.value}`, rate: c.rate, amount: c.amount, ship: c.ship, coupon: c });
    const apply = (res) => { swapped = cur && cur.code !== res.code ? cur.code : null; cur = res; open = false; field.say(null, ''); inp.value = ''; o.onApply && o.onApply(res); paint(true); live.textContent = swapped ? `Zastąpiono ${swapped} kuponem ${res.code}` : `Dodano kupon ${res.code}`; };
    const remove = () => { const was = cur && cur.code; cur = null; swapped = null; o.onRemove && o.onRemove(); paint(true); live.textContent = was ? `Usunięto kupon ${was}` : ''; };
    const submit = () => { const code = inp.value.trim().toUpperCase(); if (!code) { field.say('error', 'Wpisz kod z maila albo z ulotki.'); if (root.isConnected) inp.focus(); return; }
      const c = list.find((x) => x.code === code);
      if (c) { if (c.min && cart < c.min) { field.say('error', `Ten kod działa od ${zl(c.min)}. Brakuje ${zl(c.min - cart)}.`); return; } apply(asRes(c)); return; }
      const res = (o.check || (() => ({ ok: false })))(code); if (res.ok) apply({ ...res, code, label: res.label || code }); else { field.say('error', res.error || 'Ten kod nie działa. Sprawdź pisownię albo datę ważności.'); if (root.isConnected) inp.focus(); } };
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    function paint(focus) {
      const kids = [];
      if (cur && !open && o.appliedView === 'link') {
        /* w Order summary kod pokazuje wiersz Rabat (pigułka z krzyżykiem), więc tu zostaje tylko cichy link */
        kids.push(D.link({ label: list.length ? 'Zmień kupon' : 'Zmień kod', size: 'sm', tone: 'muted', onClick: () => { open = true; paint(); } }));
      } else if (cur && !open) {
        /* bannerek przyjętego kuponu: jedno miejsce, lekkie tło sukcesu, „Zmień” i „Usuń” */
        const save = cur.coupon ? saveOf(cur.coupon, cart, o.shipCost) : null;
        const ban = h('div', { class: 'ds-promo__applied', 'data-variant': 'success' }, icon('check'), h('div', { class: 'ds-promo__at' }, h('p', { class: 'ds-promo__an' }, cur.label), h('p', { class: 'ds-promo__as t-caption-1' }, swapped ? `Zastąpił ${swapped}. ` : '', save ? ['Oszczędzasz ', h('b', {}, zl(save))] : 'Kod dodany')),
          h('div', { class: 'ds-promo__aa' }, list.length ? D.link({ label: 'Zmień', size: 'sm', onClick: () => { open = true; paint(); } }) : null, D.link({ label: 'Usuń', size: 'sm', tone: 'muted', onClick: remove })));
        kids.push(ban);
      } else if (!open && o.collapsed !== false && !cur) {
        kids.push(D.link({ label: list.length ? `Masz kod rabatowy? Dostępne kupony: ${list.length}` : 'Masz kod rabatowy?', size: 'sm', tone: 'text', onClick: () => { open = true; paint(); inp.focus(); } }));
      } else {
        kids.push(form);
        if (list.length) {
          /* lista: najlepszy (największa oszczędność wśród dostępnych) na górze, zablokowane na końcu */
          const sorted = [...list].sort((a, b) => { const la = a.min && cart < a.min, lb = b.min && cart < b.min; return la - lb || saveOf(b, cart, o.shipCost) - saveOf(a, cart, o.shipCost); });
          const best = sorted.find((c) => !(c.min && cart < c.min));
          const n = o.show || 3, shown = all ? sorted : sorted.slice(0, n);
          kids.push(h('p', { class: 'ds-promo__h t-label-3' }, 'Dostępne kupony'));
          kids.push(h('ul', { class: 'ds-promo__list', role: 'list' }, ...shown.map((c) => coupon(c, { cart, shipCost: o.shipCost, look: o.look, best: c === best, state: cur && cur.code === c.code ? 'applied' : 'available', onApply: (x) => { open = false; apply(asRes(x)); }, onRemove: () => { open = false; remove(); } }))));
          if (sorted.length > n) kids.push(D.link({ label: all ? 'Pokaż mniej' : `Pokaż wszystkie (${sorted.length})`, size: 'sm', tone: 'muted', onClick: () => { all = !all; paint(); } }));
          if (cur) kids.push(D.link({ label: 'Gotowe', size: 'sm', onClick: () => { open = false; paint(); } }));
        }
      }
      root.replaceChildren(...kids, live);
      if (focus && root.isConnected) { const f = root.querySelector('.ds-promo__aa .ds-link, input'); f && f.focus({ preventScroll: true }); }
    }
    paint();
    root.setCart = (v) => { cart = v; paint(); };
    root.clear = () => remove();
    Object.defineProperty(root, 'current', { get: () => cur });
    /* apply(kod): to samo co wpisanie i „Dodaj”, działa też przed wstawieniem na stronę (dema, przywrócony koszyk) */
    root.apply = (code) => { open = true; paint(); inp.value = code; submit(); if (cur) { open = false; paint(); } };
    return root;
  }

  // ---------- Order summary: podsumowanie zamówienia ----------
  // o: { subtotal, discount, shipping: { cost: 14.99, free: 199 }, goal: true (pasek do darmowej dostawy), promo: true | 'open', coupons: [kupony], check (kod), note,
  //      cta: 'Przejdź do kasy', second: 'Zobacz koszyk' | null, onCheckout(), onSecond() }
  // Wiersze to Data list; kwoty przewijają się przy każdej zmianie koszyka. Dostawa za darmo od progu: wiersz zmienia się w „Za darmo”
  const COUPONS = [
    { code: 'ZIMA10', value: '−10%', title: '10% na całe zamówienie', condition: 'bez progu', rate: 0.1 },
    { code: 'WITAJ30', value: '−30 zł', title: '30 zł na pierwsze zakupy', condition: 'od 200 zł', amount: 30, min: 200 },
    { code: 'DOSTAWA', value: '0 zł', note: 'za dostawę', title: 'Darmowa dostawa', condition: 'bez progu', ship: true },
    { code: 'MERINO15', value: '−15%', title: '15% na swetry z merino', condition: 'od 300 zł', rate: 0.15, min: 300 },
  ];
  D.cartCoupons = COUPONS;
  function orderSummary(o = {}) {
    const ship = o.shipping || { cost: 14.99, free: 199 };
    let sub = o.subtotal || 0, disc = o.discount || 0, code = null;
    const rows = D.dataList({ items: [{ label: 'Produkty', value: '' }, { label: 'Rabat', value: '', tone: 'success' }, { label: 'Dostawa', value: '' }, { label: 'Razem', value: '', strong: true }] });
    /* wartości w osobnym span: komórka dd jest flexem z odstępem, a przewijana liczba składa się z wielu znaków */
    const [rSub, rDisc, rShip, rTot] = [...rows.children], val = new Map([...rows.children].map((r) => { const sp = h('span', { class: 'ds-sum__v' }); r.querySelector('dd').replaceChildren(sp); return [r, sp]; })), dd = (r) => val.get(r);
    const goal = o.goal !== false && ship.free ? goalMeter({ goal: ship.free, value: sub - disc }) : null;
    const promo = o.promo ? promoField({ appliedView: 'link', collapsed: o.promo !== 'open', coupons: o.coupons || [], cart: sub - disc, shipCost: ship.cost, look: o.look, check: o.check || ((c) => (c === 'ZIMA10' ? { ok: true, label: 'ZIMA10 · −10%', rate: 0.1 } : { ok: false })), onApply: (r) => { code = r; paint(); }, onRemove: () => { code = null; paint(); } }) : null;
    const cta = D.button({ label: o.cta || 'Przejdź do kasy', variant: 'filled', size: 'lg' }); cta.classList.add('ds-sum__cta'); cta.addEventListener('click', () => o.onCheckout && o.onCheckout());
    const second = o.second ? D.button({ label: o.second, variant: 'tonal', size: 'lg' }) : null; if (second) { second.classList.add('ds-sum__cta'); second.addEventListener('click', () => o.onSecond && o.onSecond()); }
    const ok = h('p', { class: 'ds-sum__ok t-caption-1', 'aria-live': 'polite' });
    const note = h('p', { class: 'ds-sum__note t-caption-1' }, o.note || 'Ceny zawierają VAT. Koszt dostawy liczymy dla adresu w Polsce.');
    const root = h('div', { class: 'ds-sum' }, goal, rows, ok, promo, h('div', { class: 'ds-sum__act' }, cta, second), note);
    let shownCode = null;
    let last = 0;
    function paint() {
      const base = Math.max(0, sub - disc), cd = !code ? 0 : code.rate ? Math.round(base * code.rate * 100) / 100 : code.amount ? Math.min(code.amount, base) : 0;
      const d = disc + cd, after = Math.max(0, sub - d), sh = after === 0 || (code && code.ship) ? 0 : after >= (ship.free || Infinity) ? 0 : ship.cost, tot = after + sh;
      D.roll(dd(rSub), zl(sub), sub >= last);
      rDisc.style.display = d ? '' : 'none'; if (d) D.roll(dd(rDisc), `−${zl(d)}`);
      /* przyjęty kod: pigułka z krzyżykiem w wierszu Rabat (wzór Saily), kwota rabatu na chwilę błyska akcentem, pod kwotami cichy ptaszek (Jarek 21.12: zamiast zielonego bannerka) */
      const dt = rDisc.querySelector('dt'), cc = code && code.code;
      if (cc !== shownCode) {
        dt.replaceChildren(...(cc ? [h('span', {}, 'Kupon'), (() => { const c = D.chip({ kind: 'input', label: cc, size: 'sm', focusable: true, onRemove: () => promo && promo.clear() }); c.classList.add('ds-sum__code'); return c; })()] : ['Rabat']));
        ok.replaceChildren(...(cc ? [icon('check'), h('span', {}, `Kod ${cc} dodany`)] : [])); ok.hidden = !cc;
        if (cc && shownCode !== null && !calm()) dd(rDisc).animate([{ color: 'var(--c-accent)', scale: 1.08 }, { color: 'inherit', scale: 1 }], { duration: DS.MOTION.duration.slow, easing: DS.MOTION.easing.emphasized });
        shownCode = cc || null;
      }
      rShip.dataset.tone = sh === 0 && after ? 'success' : ''; if (!after) dd(rShip).textContent = '—'; else if (sh === 0) dd(rShip).textContent = 'Za darmo'; else D.roll(dd(rShip), zl(sh));
      D.roll(dd(rTot), zl(tot), tot >= last); last = tot;
      if (goal) goal.set(after);
      cta.disabled = !after;
    }
    root.set = (v) => { if (v.subtotal != null) sub = v.subtotal; if (v.discount != null) disc = v.discount; if (promo) promo.setCart(Math.max(0, sub - disc)); paint(); };
    paint();
    return root;
  }

  // ---------- strona Cart line ----------
  const ITEMS = [
    { name: 'Koszula lniana w kratę', meta: ['Rozmiar M', 'Granatowy'], price: 189, old: 249, omnibus: 219, qty: 1, img: 3 },
    { name: 'Sweter z wełny merino', meta: ['Rozmiar L', 'Ecru'], price: 329, qty: 2, img: 1 },
    { name: 'Torba z grubego płótna', meta: ['Jeden rozmiar'], price: 119, qty: 1, img: 5 },
  ];
  const BASE = { layout: 'full', surface: 'none', image: true, meta: true, discount: 'with omnibus', qty: '2', stock: 'none', save: true };
  const lineOf = (p = {}) => { const q = { ...BASE, ...p }, it = ITEMS[0]; return cartLine({ name: it.name, href: '#/c/cart-line', image: q.image ? D.photo(it.img) : null, meta: q.meta ? it.meta : null, price: it.price, old: q.discount !== 'none' ? it.old : null, omnibus: q.discount === 'with omnibus' ? it.omnibus : null, qty: +q.qty, layout: q.layout, surface: q.surface, stock: q.stock === 'none' ? null : q.stock, left: 2, save: q.save }); };
  const box = (...els) => h('ul', { class: 'ds-cline-demo', role: 'list', 'data-grid': els.some((e) => e.dataset.layout === 'tile') ? '' : null }, ...els);
  D.cartLineDemo = (p) => box(lineOf(p));
  D.cartDemoItems = ITEMS;
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  def({ id: 'cart-line', name: 'Cart line', level: 'Molecules', group: 'Treść i dane', uses: ['image', 'link', 'price', 'stepper', 'icon-button'], summary: 'Pozycja koszyka: zdjęcie, nazwa z wariantem, cena pozycji, ilość i ciche akcje. Full do panelu i pełnego widoku, Compact do listy spod ikony koszyka.',
    props: [seg('layout', 'Layout', ['full', 'compact', 'tile'], 'full', 'variant'), seg('surface', 'Surface', ['none', 'flat', 'outlined', 'raised'], 'none', 'variant'),
      { key: 'image', label: 'Image', type: 'bool', def: true, g: 'part' },
      { key: 'meta', label: 'Variant info', type: 'bool', def: true, g: 'part' },
      seg('discount', 'Discount', ['none', 'old price', 'with omnibus'], 'with omnibus', 'part', { when: (v) => v.layout !== 'compact' }),
      seg('qty', 'Quantity', ['1', '2', '5'], '2', 'part'),
      seg('stock', 'Stock note', ['none', 'low', 'out'], 'none', 'part'),
      { key: 'save', label: 'Wishlist', type: 'bool', def: true, g: 'part', when: (v) => v.layout !== 'compact' }],
    render: (p) => ({ el: box(lineOf(p)), code: `DSC.cartLine({\n  name: 'Koszula lniana w kratę', href: '…',${p.image ? ' image: src,' : ''}${p.meta ? "\n  meta: ['Rozmiar M', 'Granatowy']," : ''}\n  price: 189,${p.layout === 'full' && p.discount !== 'none' ? ' old: 249,' : ''}${p.layout === 'full' && p.discount === 'with omnibus' ? ' omnibus: 219,' : ''} qty: ${p.qty},${p.layout !== 'full' ? ` layout: '${p.layout}',` : ''}${p.surface !== 'none' ? ` surface: '${p.surface}',` : ''}${p.stock !== 'none' ? ` stock: '${p.stock}',${p.stock === 'low' ? ' left: 2,' : ''}` : ''}${p.layout === 'full' && !p.save ? ' save: false,' : ''}\n  onQty: (n) => …, onRemove: (line) => …,\n})` }),
    states: () => [['Full: zdjęcie, wariant, cena pozycji (przewija się przy zmianie ilości), Stepper z koszem przy 1', box(lineOf())],
      ['Kilka pozycji jedna pod drugą', box(...ITEMS.map((it) => cartLine({ name: it.name, href: '#/c/cart-line', image: D.photo(it.img), meta: it.meta, price: it.price, old: it.old, omnibus: it.omnibus, qty: it.qty })))],
      ['Obniżka bez Omnibusa (tylko gdy sklep nie ogłasza obniżki ceny, np. cena pakietu)', box(lineOf({ discount: 'old price' }))],
      ['Ostatnie sztuki', box(lineOf({ stock: 'low', qty: '1' }))], ['Wyprzedany: wiersz przygasa, ilości nie da się zmienić, wyjaśnienie zamiast ceny', box(lineOf({ stock: 'out', qty: '1' }))],
      ['Compact: lista spod ikony koszyka, ilość słowem, usunięcie krzyżykiem', box(...ITEMS.map((it) => cartLine({ name: it.name, href: '#/c/cart-line', image: D.photo(it.img), meta: it.meta, price: it.price, old: it.old, qty: it.qty, layout: 'compact' })))],
      ['Bez zdjęcia (np. usługa, bilet)', box(lineOf({ image: false }))],
      ['Tile bez tła: zdjęcie u góry, tekst pod spodem; koszyk jako siatka', box(...ITEMS.map((it) => cartLine({ name: it.name, href: '#/c/cart-line', image: D.photo(it.img), meta: it.meta, price: it.price, old: it.old, omnibus: it.omnibus, qty: it.qty, layout: 'tile' })))],
      ['Tile z tłem (Surface flat): zdjęcie wcięte, paddingi jak w Product card framed', box(...ITEMS.map((it) => cartLine({ name: it.name, href: '#/c/cart-line', image: D.photo(it.img), meta: it.meta, price: it.price, old: it.old, omnibus: it.omnibus, qty: it.qty, layout: 'tile', surface: 'flat' })))],
      ['Full z tłem: każda pozycja jako karta (Surface flat, outlined, raised)', box(...['flat', 'outlined', 'raised'].map((sf, i) => { const it = ITEMS[i]; return cartLine({ name: it.name, href: '#/c/cart-line', image: D.photo(it.img), meta: it.meta, price: it.price, old: it.old, omnibus: it.omnibus, qty: it.qty, surface: sf }); }))],
      ['Compact z tłem', box(...ITEMS.slice(0, 2).map((it) => cartLine({ name: it.name, href: '#/c/cart-line', image: D.photo(it.img), meta: it.meta, price: it.price, qty: it.qty, layout: 'compact', surface: 'flat' })))]],
    anatomy: { parts: ['Zdjęcie: Image 3:4, link do produktu (opcjonalne)', 'Nazwa: link do produktu, wariant pod spodem (rozmiar, kolor)', 'Notka stanu: ostatnie sztuki albo wyprzedany', 'Ilość: Number stepper z koszem przy 1 (Full) albo „× 2” i Icon button usuwania (Compact)', 'Ulubione: Icon button z serduszkiem w prawym górnym rogu (przełącznik)', 'Usunięcie: Link „Usuń” obok Steppera', 'Cena pozycji: Price (stara cena przy promocji i najniższa cena z 30 dni najmniejszym pismem), pod nią cena za sztukę przy ilości > 1'], fig: () => box(lineOf()) },
    guide: ['Który układ', ['', 'Full', 'Compact', 'Tile'], [['Gdzie', 'Panel boczny koszyka i pełny widok.', 'Lista spod ikony koszyka, potwierdzenie dodania.', 'Pełny widok marek, które sprzedają obrazem (butik, moda); kilka pozycji.'], ['Ilość', 'Stepper, przy 1 minus zamienia się w kosz.', 'Słowem „× 2”; zmiana ilości w pełnym koszyku.', 'Stepper na dole kafla.'], ['Akcje', 'Serduszko w rogu, „Usuń” cichym linkiem.', 'Krzyżyk usuwania.', 'Serduszko na zdjęciu, „Usuń” obok Steppera.']]],
    behaviour: ['Surface (none, flat, outlined, raised) działa w każdym układzie: bez tła pozycje to wiersze z kreską, z tłem każda pozycja jest kartą z odstępem. Role tła jak w Card i Product card.', 'Cena po prawej to wartość pozycji (cena × ilość) i przewija się przy każdej zmianie ilości; przy ilości większej niż 1 pod nią stoi cena za sztukę.', 'Przy ilości 1 minus w Stepperze zamienia się w kosz: kliknięcie usuwa pozycję (wzór Starbucks).', 'Usunięcie zwija wiersz: gaśnie i składa się w pionie, sąsiedzi przesuwają się płynnie. Cofnięcie (Snackbar „Cofnij”) daje koszyk, nie sama pozycja.', 'Przy obniżce pod ceną stoi najniższa cena z 30 dni (dyrektywa Omnibus), za sztukę, najmniejszym pismem i bez ikony wyjaśnienia (jest z powodów prawnych, wyjaśnienie ma karta produktu). Compact nie pokazuje starej ceny, więc nie ogłasza obniżki.', 'Wyprzedana pozycja przygasa, Stepper jest wyłączony, a notka mówi, że nie wejdzie do zamówienia; nie liczy się do sumy.'],
    a11y: ['Pozycja to element listy z nazwą z nazwy produktu.', 'Stepper ma nazwę „Ilość: nazwa produktu”, przycisk usuwania „Usuń nazwa produktu”.', 'Zdjęcie jest ozdobne i poza kolejnością Tab (link do produktu jest w nazwie).', 'Stara cena ma dla czytnika dopisek „Wcześniej”.'] }, 'product-card');

  // ---------- strony: Goal meter, Promo field, Order summary ----------
  const sbox = (el, cls = 'ds-sum-demo') => h('div', { class: cls }, el);
  const goalOf = (p = {}) => goalMeter({ goal: 199, value: { empty: 0, default: 120, done: 240 }[p.state || 'default'] });
  const gbox = (el) => sbox(el, 'ds-goal-demo'), pbox = (el) => sbox(el, 'ds-promo-demo');
  def({ id: 'goal-meter', name: 'Goal meter', level: 'Molecules', group: 'Komunikaty', uses: ['progress'], summary: 'Pasek do progu: „Brakuje 79 zł do darmowej dostawy”. Kwota przewija się przy każdej zmianie koszyka, na końcu paska pojawia się ptaszek.',
    props: [seg('state', 'State', ['empty', 'default', 'done'], 'default', 'state')],
    render: (p) => ({ el: gbox(goalOf(p)), code: `DSC.goalMeter({ goal: 199, value: ${{ empty: 0, default: 120, done: 240 }[p.state]}, what: 'darmowej dostawy' })\n// meter.set(nowaKwota)` }),
    states: () => [['Pusty koszyk: cała kwota do progu', gbox(goalOf({ state: 'empty' }))], ['W połowie: brakująca kwota', gbox(goalOf())], ['Próg osiągnięty: ptaszek i „Masz darmową dostawę”', gbox(goalOf({ state: 'done' }))]],
    anatomy: { parts: ['Tekst: „Brakuje X do …” z przewijaną kwotą albo ptaszek z „Masz …”', 'Pasek: Progress (line), cienki, bez etykiety i liczby'], fig: () => gbox(goalOf()) },
    guide: ['Kiedy', ['', 'Użyj', 'Nie używaj'], [['Próg', 'Darmowa dostawa, rabat od kwoty, gratis od kwoty.', 'Postęp zadania (to Progress) albo limit (to Counter).']]],
    behaviour: ['Brakująca kwota przewija się przy każdej zmianie koszyka (DSC.roll).', 'Po osiągnięciu progu tekst zmienia się w ptaszek i „Masz darmową dostawę”, a pasek domyka się ptaszkiem.', 'Spadek poniżej progu (usunięcie pozycji) wraca do kwoty brakującej.'],
    a11y: ['Tekst ma aria-live polite: czytnik usłyszy nową kwotę po zmianie koszyka.', 'Pasek to progressbar z nazwą „Do darmowej dostawy”.'] }, 'cart-line');
  const promoOf = (p = {}) => { const q = { coupons: true, look: 'plain', ...p }; const r = promoField({ collapsed: q.state === 'collapsed', coupons: q.coupons ? COUPONS : [], cart: 240, look: q.look, check: (c) => (c === 'ZIMA10' ? { ok: true, label: 'ZIMA10 · −10%', rate: 0.1 } : { ok: false }) }); if (q.state === 'error') r.apply('LATO'); if (q.state === 'applied') r.apply('ZIMA10'); return r; };
  def({ id: 'promo-field', name: 'Promo field', level: 'Molecules', group: 'Formularze', uses: ['text-field', 'button', 'link', 'coupon'], summary: 'Kod rabatowy z podpowiadanymi kuponami: pole, lista kuponów (najlepszy na górze, zablokowane z paskiem do progu), a po przyjęciu jeden bannerek z „Zmień” i „Usuń”.',
    props: [seg('state', 'State', ['collapsed', 'open', 'error', 'applied'], 'collapsed', 'state'), { key: 'coupons', label: 'Suggested coupons', type: 'bool', def: true, g: 'part' }, seg('look', 'Coupon look', ['plain', 'ticket'], 'plain', 'part', { when: (v) => v.coupons && v.state !== 'collapsed' })],
    render: (p) => ({ el: pbox(promoOf(p)), code: `DSC.promoField({\n  collapsed: ${p.state === 'collapsed'}, cart: 240,${p.coupons ? `\n  coupons: [{ code: 'ZIMA10', value: '−10%', title: '10% na całe zamówienie', rate: 0.1 }, { code: 'WITAJ30', value: '−30 zł', min: 200, amount: 30 }, …],${p.look === 'ticket' ? " look: 'ticket'," : ''}` : ''}\n  check: (code) => …, // kody spoza listy\n  onApply: (res) => …, onRemove: () => …,\n})\n// promo.setCart(kwota): przelicza oszczędności i progi` }),
    states: () => [['Zwinięty: link z liczbą dostępnych kuponów', pbox(promoOf({ state: 'collapsed' }))], ['Otwarty: pole i lista kuponów, najlepszy na górze, poniżej progu z paskiem', pbox(promoOf({ state: 'open' }))], ['Kupony jako bilet (Coupon look: ticket)', pbox(promoOf({ state: 'open', look: 'ticket' }))], ['Błąd, zły kod: komunikat pod polem, wpis zostaje', pbox(promoOf({ state: 'error' }))], ['Przyjęty: bannerek z oszczędnością, „Zmień” i „Usuń”', pbox(promoOf({ state: 'applied' }))], ['Bez listy kuponów: samo pole', pbox(promoOf({ state: 'open', coupons: false }))]],
    anatomy: { parts: ['Link „Masz kod rabatowy?” z liczbą kuponów (zwinięty)', 'Text field „Kod rabatowy” z komunikatem błędu i Button „Dodaj”', 'Lista podpowiedzi: Coupon, najlepszy na górze, „Pokaż wszystkie” przy więcej niż trzech', 'Bannerek przyjętego kuponu: ptaszek, kod, oszczędność, Link „Zmień” i „Usuń”'], fig: () => pbox(promoOf({ state: 'open' })) },
    guide: ['Kiedy zwinięty', ['', 'Zwinięty', 'Otwarty'], [['Kiedy', 'Większość sklepów: widoczne pole kusi, żeby wyjść szukać kodów.', 'Gdy kody są częścią oferty (newsletter, program lojalnościowy).']]],
    behaviour: ['Kliknięcie linku zamienia go w pole z listą kuponów i od razu wchodzi w pole.', 'Kod jest zamieniany na wielkie litery; Enter albo „Dodaj” sprawdza go. Kod z listy poniżej progu mówi, ile brakuje.', 'Lista liczy oszczędność dla tego koszyka; najlepszy dostępny stoi na górze z plakietką, zablokowane na końcu z paskiem do progu.', 'Naraz działa jeden kupon: przyjęty zwija pole i listę w bannerek z oszczędnością. Wybór innego (przez „Zmień”) podmienia stary i bannerek mówi „Zastąpił …”.', 'Zmiana koszyka (setCart) przelicza oszczędności i progi bez zamykania tego, co otwarte.'],
    a11y: ['Pole ma nazwę „Kod rabatowy”, błąd jest powiązany z polem (aria-describedby) i oznacza je jako niepoprawne.', 'Przycisk kuponu ma pełną nazwę („Użyj kupon ZIMA10”); zablokowany jest wyłączony.', 'Dodanie, podmiana i usunięcie kuponu są ogłaszane (aria-live), a fokus przechodzi do bannerka.'] }, 'goal-meter');
  const cpOf = (p = {}) => { const q = { state: 'default', look: 'plain', kind: 'percent', ...p }; const c = COUPONS[{ percent: 0, amount: 1, shipping: 2 }[q.kind]]; return h('ul', { class: 'ds-coupon-demo', role: 'list' }, coupon(c, { cart: q.state === 'locked' ? 120 : 240, look: q.look, best: q.state === 'best', state: q.state === 'applied' ? 'applied' : 'available' })); };
  def({ id: 'coupon', name: 'Coupon', level: 'Molecules', group: 'Treść i dane', uses: ['badge', 'button', 'goal-meter'], summary: 'Pozycja kuponu: wartość zniżki, nazwa, kod z warunkiem i oszczędność liczona dla tego koszyka. Poniżej progu zablokowany z paskiem do progu. Część Promo field.',
    props: [seg('look', 'Look', ['plain', 'ticket'], 'plain', 'variant'), seg('state', 'State', ['default', 'best', 'locked', 'applied'], 'default', 'state'), seg('kind', 'Discount', ['percent', 'amount', 'shipping'], 'percent', 'part')],
    render: (p) => ({ el: cpOf(p), code: `DSC.coupon(\n  { code: 'ZIMA10', value: '−10%', title: '10% na całe zamówienie', condition: 'bez progu', rate: 0.1 },\n  { cart: 240,${p.look === 'ticket' ? " look: 'ticket'," : ''}${p.state === 'best' ? ' best: true,' : ''}${p.state === 'applied' ? " state: 'applied'," : ''} onApply: (c) => …, onRemove: (c) => … },\n)` }),
    states: () => [['Dostępny: oszczędność dla tego koszyka', cpOf()], ['Najlepszy: plakietka, stoi na górze listy', cpOf({ state: 'best' })], ['Poniżej progu: pasek do progu, „Użyj” nieaktywne do czasu progu', cpOf({ state: 'locked', kind: 'amount' })], ['Przyjęty: „Usuń” zamiast „Użyj”', cpOf({ state: 'applied' })], ['Darmowa dostawa', cpOf({ kind: 'shipping' })], ['Bilet: wcięcia po bokach i przerywana linia', cpOf({ look: 'ticket' })]],
    anatomy: { parts: ['Wartość zniżki: „−10%”, „−30 zł”, „Dostawa 0 zł”', 'Nazwa z opcjonalną Badge „Najlepszy”', 'Kod i warunek jednym zdaniem', 'Oszczędność dla tego koszyka albo Goal meter do progu', 'Button „Użyj” (tonal) albo „Usuń” (text)'], fig: () => cpOf({ state: 'best' }) },
    guide: ['Look', ['', 'Plain', 'Ticket'], [['Kiedy', 'Spokojne marki, sklep z wieloma ofertami.', 'Marki z charakterem, jedzenie, kupony jako nagroda.']]],
    behaviour: ['Oszczędność jest liczona dla obecnej kwoty koszyka: procent od kwoty, kwota najwyżej do wartości koszyka, darmowa dostawa jako koszt dostawy.', 'Poniżej progu kupon pokazuje pasek „Brakuje X do tego kuponu”, a „Użyj” jest wyłączone; po przekroczeniu progu odblokowuje się sam.', 'Ticket to wycięte półkola po bokach i przerywana linia między wartością a treścią; kształt ustawia kreator stylu.'],
    a11y: ['Kupon to element listy; przycisk ma nazwę z kodem („Użyj kupon ZIMA10”).', 'Zablokowany kupon ma wyłączony przycisk, a powód (brakująca kwota) jest tekstem obok.'] }, 'promo-field');
  const SUM_BASE = { goal: true, promo: 'collapsed', second: false, state: 'default' };
  const sumOf = (p = {}) => { const q = { ...SUM_BASE, ...p }; return orderSummary({ subtotal: q.state === 'free' ? 657 : q.state === 'empty' ? 0 : 136, goal: q.goal, promo: q.promo === 'none' ? false : q.promo === 'open' ? 'open' : true, coupons: COUPONS, second: q.second ? 'Zobacz koszyk' : null }); };
  def({ id: 'order-summary', name: 'Order summary', level: 'Molecules', group: 'Treść i dane', uses: ['data-list', 'goal-meter', 'promo-field', 'button'], summary: 'Podsumowanie zamówienia: pasek do darmowej dostawy, kwoty (Data list), kod rabatowy i przejście do kasy. Ta sama część stoi w stopce panelu koszyka i w kolumnie pełnego widoku.',
    props: [seg('state', 'State', ['default', 'free', 'empty'], 'default', 'state'), { key: 'goal', label: 'Goal meter', type: 'bool', def: true, g: 'part' }, seg('promo', 'Promo', ['collapsed', 'open', 'none'], 'collapsed', 'part'), { key: 'second', label: 'Second action', type: 'bool', def: false, g: 'part' }],
    render: (p) => ({ el: sbox(sumOf(p)), code: `DSC.orderSummary({\n  subtotal: ${p.state === 'free' ? 657 : p.state === 'empty' ? 0 : 136},\n  shipping: { cost: 14.99, free: 199 },${p.goal ? '' : ' goal: false,'}${p.promo === 'none' ? ' promo: false,' : p.promo === 'open' ? " promo: 'open'," : ' promo: true,'}${p.second ? "\n  second: 'Zobacz koszyk'," : ''}\n  onCheckout: () => …,\n})\n// summary.set({ subtotal })` }),
    states: () => [['Poniżej progu: płatna dostawa i pasek', sbox(sumOf())], ['Powyżej progu: „Za darmo” i ptaszek', sbox(sumOf({ state: 'free' }))], ['Z kodem rabatowym: wiersz rabatu', (() => { const s2 = sumOf({ promo: 'open', state: 'free' }); requestAnimationFrame(() => s2.querySelector('.ds-promo').apply('ZIMA10')); return sbox(s2); })()], ['Pusty koszyk: do kasy nie da się przejść', sbox(sumOf({ state: 'empty' }))], ['Lista spod ikony: dwa przyciski, bez kodu', sbox(sumOf({ promo: 'none', second: true, goal: false }))]],
    anatomy: { parts: ['Goal meter: pasek do darmowej dostawy (opcjonalny)', 'Kwoty: Data list (produkty, rabat, dostawa, razem)', 'Promo field: kod rabatowy (opcjonalny)', 'Button „Przejdź do kasy” i opcjonalny drugi', 'Nota: VAT i zasady dostawy'], fig: () => sbox(sumOf()) },
    guide: ['Gdzie', ['', 'Panel boczny', 'Lista spod ikony', 'Pełny widok'], [['Układ', 'Przyklejona stopka panelu.', 'Kwoty i dwa przyciski, bez kodu.', 'Kolumna obok listy, przyklejona przy przewijaniu.'], ['Kod', 'Zwinięty.', 'Brak.', 'Zwinięty albo otwarty.']]],
    behaviour: ['Każda kwota przewija się przy zmianie koszyka (ilość, usunięcie, kod).', 'Od progu darmowej dostawy wiersz Dostawa zmienia się w „Za darmo”, a pasek domyka się ptaszkiem.', 'Przyjęty kod rabatowy dodaje wiersz Rabat; usunięcie kodu go chowa.', 'Pusty koszyk wyłącza przejście do kasy.'],
    a11y: ['Kwoty są listą definicji (dl): czytnik czyta nazwę i wartość razem.', 'Przycisk do kasy ma pełną nazwę akcji; wyłączony przy pustym koszyku.'] }, 'promo-field');
  Object.assign(D, { cartLine, goalMeter, coupon, promoField, orderSummary });
})();
