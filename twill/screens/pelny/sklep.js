/* Sęk: wspólne dane i stan sklepu dla wszystkich stron (landing index.html, katalog.html, produkt.html, pracownia.html, koszyk.html).
   To kod strony testowej, nie system: tylko dane, stan koszyka w localStorage i składanie nagłówka i stopki z komponentów DS. */
(() => {
  const D = DSC, { h } = D;

  /* ===== ZDJĘCIA: jedna tablica. Pliki w img/ (JPG 896×1152, stołek na jednolitym szarym tle) ===== */
  const PHOTOS = [
    { src: 'img/dab-1.jpg', alt: 'Stołek niski Sęk 01, dąb naturalny, na szarym tle w studiu, widok z przodu' },
    { src: 'img/dab-2.jpg', alt: 'Stołek niski Sęk 01, dąb naturalny, na szarym tle w studiu, widok pod innym kątem' },
    { src: 'img/orzech-1.jpg', alt: 'Stołek niski Sęk 01, orzech, na szarym tle w studiu, widok z przodu' },
    { src: 'img/orzech-2.jpg', alt: 'Stołek niski Sęk 01, orzech, na szarym tle w studiu, widok pod innym kątem' },
    { src: 'img/czarny-1.jpg', alt: 'Stołek niski Sęk 01, czarny dąb, na szarym tle w studiu, widok z przodu' },
    { src: 'img/czarny-2.jpg', alt: 'Stołek niski Sęk 01, czarny dąb, na szarym tle w studiu, widok pod innym kątem' },
    { src: 'img/jesion-1.jpg', alt: 'Stołek niski Sęk 01, bielony jesion, na szarym tle w studiu, widok z przodu' },
    { src: 'img/jesion-2.jpg', alt: 'Stołek niski Sęk 01, bielony jesion, na szarym tle w studiu, widok pod innym kątem' },
    { src: 'img/wedzony-1.jpg', alt: 'Stołek niski Sęk 01, dąb wędzony, na szarym tle w studiu, widok z przodu' },
    { src: 'img/wedzony-2.jpg', alt: 'Stołek niski Sęk 01, dąb wędzony, na szarym tle w studiu, widok pod innym kątem' },
    { src: 'img/barowy-1.jpg', alt: 'Stołek barowy Sęk 01, 65 cm, dąb naturalny, z podnóżkiem, na szarym tle w studiu, widok z przodu' },
    { src: 'img/barowy-2.jpg', alt: 'Stołek barowy Sęk 01, 65 cm, dąb naturalny, z podnóżkiem, na szarym tle w studiu, widok pod innym kątem' },
    { src: 'img/detal-1.jpg', alt: 'Detal siedziska Sęk 01: okrągły blat z widocznymi słojami dębu, z góry' },
    { src: 'img/detal-2.jpg', alt: 'Detal siedziska Sęk 01 z bliska: krawędź blatu i słoje drewna' },
  ];
  const ph = (name) => PHOTOS.find((x) => x.src === `img/${name}.jpg`);

  /* ===== WYKOŃCZENIA I WYSOKOŚCI. Kolor próbki to dana produktu (barwa drewna), nie styl strony ===== */
  const FINISHES = [
    { key: 'dab', label: 'Dąb naturalny', color: '#C9A47C' },
    { key: 'orzech', label: 'Orzech', color: '#6A4A35' },
    { key: 'czarny', label: 'Czarny dąb', color: '#24211F' },
    { key: 'jesion', label: 'Bielony jesion', color: '#E6DED2' },
    { key: 'wedzony', label: 'Dąb wędzony', color: '#8B6B4F' },
  ];
  const HEIGHTS = [{ key: 'niski', label: 'Niski', cm: '45 cm' }, { key: 'barowy', label: 'Barowy', cm: '65 cm' }];

  /* ===== PRODUKTY: tylko to, co jest na zdjęciach (5 wykończeń wersji niskiej + barowy w dębie). id zostaje takie jak w katalogu ===== */
  const PRODUCTS = [
    ['dab', 'niski', 690], ['orzech', 'niski', 770], ['czarny', 'niski', 730], ['jesion', 'niski', 730], ['wedzony', 'niski', 750], ['dab', 'barowy', 890],
  ].map(([fin, hk, price], i) => {
    const f = FINISHES.find((x) => x.key === fin), ht = HEIGHTS.find((x) => x.key === hk), pk = hk === 'barowy' ? 'barowy' : fin;
    const p = { id: `sek-01-${pk}`, finishKey: fin, height: hk, name: f.label, finish: f.label, size: `${ht.label}, ${ht.cm}`, price, front: ph(`${pk}-1`), side: ph(`${pk}-2`) };
    if (fin === 'wedzony') p.badge = 'Nowość';
    if (fin === 'jesion') { p.old = 860; p.omnibus = 790; }
    p.second = i % 2 === 1 || hk === 'barowy';
    return p;
  });
  const byId = (id) => PRODUCTS.find((p) => p.id === id);
  const find = (fin, hk) => PRODUCTS.find((p) => p.finishKey === fin && p.height === hk) || null;
  const href = (p) => `produkt.html?p=${p.id}`;

  const zl = (v) => `${new Intl.NumberFormat('pl-PL').format(v)}\u00a0zł`;
  const SHIP = { cost: 49, free: 1500 };

  /* pozycja koszyka (Cart line) z produktu */
  const lineOf = (p, qty = 1) => ({ id: p.id, name: `Sęk 01 ${p.size.split(',')[0].toLowerCase()}`, href: href(p), image: p.front.src, meta: [p.finish, p.size.split(', ')[1]], price: p.price, old: p.old, omnibus: p.omnibus, qty });

  /* ===== STAN KOSZYKA: localStorage pod własnym kluczem strony. Zapisuję tylko { id, qty }, resztę biorę z PRODUCTS.
     Brak klucza = pierwsza wizyta: trzy pozycje startowe (w tym jesion w promocji), żeby widok koszyka nie był pusty. Inne klucze nietknięte ===== */
  const KEY = 'twill-pelny-sek:koszyk';
  const SEED = [{ id: 'sek-01-dab', qty: 1 }, { id: 'sek-01-orzech', qty: 2 }, { id: 'sek-01-jesion', qty: 1 }];
  const read = () => {
    try { const raw = localStorage.getItem(KEY); if (raw === null) return SEED.map((x) => ({ ...x })); const a = JSON.parse(raw); return Array.isArray(a) ? a.filter((x) => x && byId(x.id)).map((x) => ({ id: x.id, qty: Math.max(1, Math.min(10, x.qty | 0 || 1)) })) : []; }
    catch (e) { return SEED.map((x) => ({ ...x })); }
  };
  const subs = new Set();
  const store = {
    KEY,
    /* pozycje jako obiekty Cart line, w kolejności koszyka */
    lines: () => read().map((x) => lineOf(byId(x.id), x.qty)),
    save: (items) => { try { localStorage.setItem(KEY, JSON.stringify(items.map((x) => ({ id: x.id, qty: x.qty || 1 })))); } catch (e) { /* tryb prywatny bez zapisu: strona działa dalej w pamięci */ } },
    add: (id, qty = 1) => { const a = read(), was = a.find((x) => x.id === id); if (was) was.qty = Math.min(10, was.qty + qty); else a.unshift({ id, qty }); store.save(a); return a; },
    count: () => read().reduce((s, x) => s + x.qty, 0),
    subtotal: () => read().reduce((s, x) => s + byId(x.id).price * x.qty, 0),
    /* zmiana w innej karcie przeglądarki albo powrót przyciskiem Wstecz (strona z pamięci bfcache) */
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
  };
  addEventListener('storage', (e) => { if (e.key === KEY) subs.forEach((fn) => fn('storage')); });
  addEventListener('pageshow', (e) => { if (e.persisted) subs.forEach((fn) => fn('pageshow')); });

  /* ===== NAGŁÓWEK I STOPKA: te same na każdej stronie ===== */
  /* mapa sklepu (Jarek 21.12): index.html = landing marki, katalog.html = lista produktów, pracownia.html = o warsztacie, produkt.html = karta, koszyk.html = koszyk z panelem.
     o.current: href bieżącej strony, żeby czytnik usłyszał, gdzie jest (aria-current) */
  const LINKS = [{ label: 'Sklep', href: 'katalog.html' }, { label: 'Pracownia', href: 'pracownia.html' }];
  function header(o = {}) {
    const el = D.siteHeader({ variant: 'classic', search: 'none', brand: 'Sęk', home: 'index.html', hide: false, scroller: window, links: LINKS, account: null,
      cart: { variant: 'plain', badge: 0 }, onTool: (ic) => { if (ic !== 'bag') return; if (o.onCart) o.onCart(); else location.href = 'koszyk.html'; } });
    /* aria-label ikony to „Koszyk, nowe: N”, więc szukam po początku nazwy; nagłówek ma kilka ikon koszyka (komputer, telefon), biorę widoczną */
    el.cartIcon = () => [...el.querySelectorAll('.ds-iconbtn[aria-label^="Koszyk"]')].find((b) => b.getClientRects().length) || null;
    el.setCart(store.count());
    if (o.current) el.querySelectorAll(`.ds-site__nav a[href="${o.current}"]`).forEach((a) => a.setAttribute('aria-current', 'page'));
    return el;
  }
  const footer = () => D.siteFooter({ variant: 'classic', brand: 'Sęk', tagline: 'Meble z litego drewna. Pracownia pod Krakowem.', wordmark: false, newsletter: null, region: null, social: null,
    columns: [{ title: 'Sklep', items: [{ label: 'Stołki', href: 'katalog.html' }, { label: 'Koszyk', href: 'koszyk.html' }] }, { title: 'Sęk', items: [{ label: 'Pracownia', href: 'pracownia.html' }, { label: 'Zamówienie na wymiar', href: 'pracownia.html#wymiar' }] }, { title: 'Pomoc', items: ['Dostawa', 'Zwroty', 'Pielęgnacja'] }], legal: ['Regulamin', 'Prywatność'] });

  window.SEK = { PHOTOS, ph, FINISHES, HEIGHTS, PRODUCTS, byId, find, href, zl, SHIP, lineOf, store, header, footer, h };
})();
