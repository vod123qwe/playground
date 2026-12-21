/* Twill · Site header: nagłówek publicznej strony (sklep, serwis). Trzy układy (Classic, Centered, Hero-integrated), mega menu ze slotem, dwa tryby wyszukiwarki, pełnoekranowe menu na Hero i Sheet na telefonie.
   Składa się z masterów: Button, Link, Icon button (z Counterem), Search field, List, Sheet, Card, Price. */
(function () {
  const D = DSC, { h, icon } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  let uid = 0;
  const HREF = '#/c/site-header';
  /* progi logiki zachowania, bez tokenu (docs/ZASADY.md, „Ruch”): zwłoka przed mega menu, zapas przy wyjściu kursorem, próg przewinięcia i pastylki, minimalny ruch kółka uznawany za kierunek */
  /* skala startu i końca pop dla menu Panel (jak --pop-scale w Menu, ale mocniej, bo karta jest większa i rośnie z małego przycisku) */
  const POP = 0.94;
  const HOVER_IN = 90, HOVER_OUT = 260, SCROLLED = 24, PILL = 64, STEP = 6;
  const SUGGEST = ['Monstera', 'Fikus', 'Paproć', 'Doniczki ceramiczne', 'Nawóz do roślin'];
  const FOCUS = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

  // ---------- Nav dropdown ----------
  // Zawartość rozwijanej pozycji nawigacji strony. Trzy rodzaje na tych samych danych (Jarek 19.12: osobny komponent, żeby w nagłówku mieszać rodzaje między linkami):
  // 'list' same nazwy w wierszach List item, 'rich' List item z kafelkiem ikony i linijką opisu, 'mega' kolumny grup z Linkami i slot na dowolny master.
  // o: { type, groups: [{ title, items: [{ label, text, icon, href }] }], slot: () => węzeł | [węzły], link: (it) => Link w mega, id }
  const RICH_ICONS = ['sparkles', 'grid', 'settings', 'truck', 'heart', 'star'];
  /* zdjęcia zastępcze banera w Split (wzór i kolor z D.art), po jednym na link */
  const SPLIT_CAP = ['Monstery, fikusy i paprocie do domu', 'Nawozy, podłoża i narzędzia', 'Ceramika i plecionki', 'Jak dbać o rośliny krok po kroku', 'Kim jesteśmy i jak pracujemy', 'Napisz albo odwiedź salon'];
  const SPLIT_ART = [['waves', 'mint'], ['diamonds', 'lilac'], ['arrows', 'coral'], ['steps', 'sky']];
  // o: { type: 'list' | 'rich' | 'mega', groups: [{ title, items: [{ label, text, icon, href }] }], items: N (ile pozycji, list/rich), columns: N (ile grup w mega),
  //      titles: true (nagłówki grup w list/rich), desc: true (opisy w rich/mega), footer: { label, href } (link na dole), slot: () => węzeł (mega), link: (it) => Link w mega, id,
  //      features: () => [węzeł, węzeł] (mega: dwa kafle obok siebie zamiast slotu, np. produkt i kolekcja; Jarek 21.12, wzór mattoel shop-navbar) }
  // Menu otwierane przyciskiem menu (fullscreen, panel, split) to osobny komponent Site menu (niżej).
  function navDropdown(o = {}) {
    const type = ['list', 'rich'].includes(o.type) ? o.type : 'mega', id = o.id || 'ndd' + ++uid, desc = o.desc !== false;
    let groups = (o.groups || []).map((g) => ({ ...g, items: [...g.items] }));
    /* Items: limit pozycji liczony po kolei przez grupy (puste grupy znikają) */
    if (o.items && type !== 'mega') { let left = +o.items; groups = groups.map((g) => { const it = g.items.slice(0, Math.max(0, left)); left -= it.length; return { ...g, items: it }; }).filter((g) => g.items.length); }
    if (o.columns && type === 'mega') groups = groups.slice(0, +o.columns);
    const flat = groups.flatMap((g) => g.items), mlink = o.link || ((it) => D.link({ label: it.label, size: 'lg', href: it.href || HREF }));
    const foot = o.footer ? h('div', { class: 'ds-ndd__foot' }, D.link({ label: o.footer.label || 'Zobacz wszystko', icon: 'arrow-right', size: 'sm', href: o.footer.href || HREF })) : null;
    if (type === 'mega') {
      const cols = groups.map((g, k) => { const gid = `${id}-g${k}`; return h('div', { class: 'ds-ndd__grp' }, h('p', { class: 'ds-ndd__gt t-label-3', id: gid }, g.title), h('ul', { 'aria-labelledby': gid }, ...g.items.map((it) => h('li', {}, mlink(it), desc && it.text ? h('span', { class: 'ds-ndd__gd t-subhead' }, it.text) : null)))); });
      /* slot przyjmuje dowolny węzeł albo listę węzłów (Card, Cell list, Banner, Plan card, Image…) i układa je w kolumnie; wyglądu nie narzuca */
      const slot = [].concat(o.slot ? o.slot() : []).filter(Boolean);
      /* features: dwa różne kafle obok siebie, każdy w połowie prawej części; dla każdej pozycji nagłówka mogą być inne */
      const feat = [].concat(o.features ? o.features() : []).filter(Boolean).slice(0, 2);
      if (feat.length) return h('div', { class: 'ds-ndd', 'data-type': type, 'data-feat': '', style: `--n:${cols.length}` }, h('div', { class: 'ds-ndd__groups' }, ...cols, foot), h('div', { class: 'ds-ndd__feat' }, ...feat));
      return h('div', { class: 'ds-ndd', 'data-type': type, 'data-slot': slot.length ? '' : null, style: `--n:${cols.length}` }, h('div', { class: 'ds-ndd__groups' }, ...cols, foot), slot.length ? h('div', { class: 'ds-ndd__slot' }, ...slot) : null);
    }
    /* lista i lista z opisem: wiersze List item z jedną plamą hover; z opisem ponad cztery pozycje idą w dwie kolumny; z nagłówkami każda grupa to osobna lista */
    let k0 = 0;
    const row = (it, k) => (type === 'rich'
      ? D.listItem({ href: it.href || HREF, labelClass: 'ds-ndd__t', lead: h('span', { class: 'ds-ndd__ic', 'aria-hidden': 'true' }, icon(it.icon || RICH_ICONS[k % RICH_ICONS.length])), label: [h('span', { class: 'ds-ndd__n' }, it.label), desc && it.text ? h('span', { class: 'ds-ndd__d t-subhead' }, it.text) : null] })
      : D.listItem({ href: it.href || HREF, label: it.label }));
    const rows = (items) => { const ul = h('ul', { class: 'ds-ndd__rows', 'data-cols': type === 'rich' && items.length > 4 ? '2' : null }, ...items.map((it) => h('li', {}, row(it, k0++)))); D.hoverTrail(ul, '.ds-li'); return ul; };
    const body = o.titles ? groups.map((g, k) => { const gid = `${id}-g${k}`; const ul = rows(g.items); ul.setAttribute('aria-labelledby', gid); return h('div', { class: 'ds-ndd__sec' }, h('p', { class: 'ds-ndd__gt t-label-3', id: gid }, g.title), ul); }) : [rows(flat)];
    return h('div', { class: 'ds-ndd', 'data-type': type, 'data-titles': o.titles ? '' : null }, ...body, foot);
  }

  // ---------- Site menu ----------
  // Menu otwierane przyciskiem menu (Jarek 19.12: osobny komponent; nagłówek tylko wybiera, co otwiera jego przycisk, a Nav dropdown zostaje przy linkach).
  // Trzy warianty jednej budowy (warstwa, duże linki, mała grupa linków): 'fullscreen' cały ekran z wielką typografią i slotem,
  // 'panel' karta w odwróconym tonie wyrasta z przycisku w rogu, 'split' pół ekranu z boku z numerowanymi linkami i banerem, a reszta strony przygasa i się rozmywa.
  // o: { variant, links: [{ label, href, text, art }], current, more: { title, items } | false, slot: () => węzeł | [węzły] (fullscreen, split), banner: true (zamiast slotu: zdjęcie linku, które wymienia się przy najechaniu), logo: () => węzeł, brand, closeSize, label, onNavigate(label), onToggle(open, { theme, el }) }
  // zwraca { open({ from, quiet, host, mount, anchor, triggers, onGone }), close(go), el, isOpen }
  const flipTheme = (th) => (/ark/.test(th || '') ? (/hc/.test(th) ? 'hcLight' : 'light') : (/hc/.test(th || '') ? 'hcDark' : 'dark'));
  const SM_MORE = { title: 'Więcej', items: [{ label: 'Konto' }, { label: 'Dostawa i zwroty' }, { label: 'Kontakt' }] };
  function siteMenu(o = {}) {
    const variant = ['panel', 'split'].includes(o.variant) ? o.variant : 'fullscreen', mid = o.id || 'smenu' + ++uid, label = o.label || 'Menu główne', M = DS.MOTION;
    const links = (o.links || []).map((l) => (typeof l === 'string' ? { label: l } : l)), cur = Math.min(o.current ?? 0, Math.max(0, links.length - 1));
    const more = o.more === false || o.more === null ? null : o.more || SM_MORE, hasMore = !!(more && more.items && more.items.length);
    const api = { el: null, isOpen: false, open: (x = {}) => (api.isOpen ? api : variant === 'panel' ? openCard(x) : openLayer(x)), close: () => {} };
    const go = (a) => a.addEventListener('click', () => { o.onNavigate && o.onNavigate(a.textContent); });
    const navOf = (ul) => h('nav', { class: 'ds-smenu__nav', 'aria-label': label }, ul);
    /* Panel: duże linki w roli Title 1 z wygaszoną bieżącą stroną, pod kreską mała grupa „Więcej” */
    const panelBody = () => h('div', { class: 'ds-smenu__body', 'data-variant': 'panel' },
      navOf(h('ul', { class: 'ds-smenu__big' }, ...links.map((it, i) => h('li', {}, h('a', { class: 'ds-smenu__pl t-title-1', href: it.href || HREF, 'aria-current': i === cur ? 'page' : null }, it.label))))),
      hasMore ? h('div', { class: 'ds-smenu__more' }, h('p', { class: 'ds-smenu__gt t-label-3' }, more.title || 'Więcej'), h('ul', {}, ...more.items.map((m) => h('li', {}, D.link({ label: m.label, size: 'md', href: m.href || HREF }))))) : null);
    /* Baner (Fullscreen, Split): zdjęcie i podpis linku; najechanie albo fokus na linku wymienia zdjęcie, które wyostrza się z rozmycia (jak Image) */
    const bannerOf = () => {
      const art = (i) => (links[i].art ? links[i].art() : D.art ? D.art([SPLIT_ART[i % 4][0], SPLIT_ART[i % 4][1]], 4) : h('span'));
      const capOf = (i) => (links[i] ? links[i].text || SPLIT_CAP[i % SPLIT_CAP.length] : '');
      let shown = cur;
      const pic = h('div', { class: 'ds-smenu__pic' }, links.length ? art(shown) : null), cap = h('p', { class: 'ds-smenu__cap t-subhead' }, capOf(shown));
      const show = (i) => { if (i === shown) return; shown = i; const n = art(i); n.classList.add('ds-smenu__picin'); [...pic.children].forEach((c) => { c.classList.add('ds-smenu__picout'); setTimeout(() => c.remove(), calm() ? 0 : M.duration.slow); }); pic.append(n); cap.textContent = capOf(i); };
      return { fig: h('figure', { class: 'ds-smenu__banner', 'aria-hidden': 'true' }, pic, cap), show };
    };
    /* Fullscreen: wielka typografia, najechany link odsuwa się; Split: wielkie numerowane linki. Przy najechaniu pozostałe przygasają */
    const layerBody = (split, bn) => h('div', { class: 'ds-smenu__body', 'data-variant': split ? 'split' : 'fullscreen' }, navOf(h('ul', { class: 'ds-smenu__big' }, ...links.map((it, i) => {
      const a = h('a', { class: 'ds-smenu__pl t-display-3', href: it.href || HREF, 'aria-current': split && i === cur ? 'page' : null, style: split ? null : `--i:${i}` }, split ? h('span', { class: 'ds-smenu__no t-label-3', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')) : null, it.label);
      if (bn) { a.addEventListener('pointerenter', () => bn.show(i)); a.addEventListener('focus', () => bn.show(i)); }
      return h('li', {}, a); }))));
    /* Panel (wzór Off Menu): karta w odwróconym tonie wyrasta z przycisku menu w rogu, najpierw w bok, potem w dół, a treść wyłania się z rozmycia.
       mount: warstwa, w której stoi karta (np. pasek nagłówka); anchor: przyciski, przy których rośnie i które zostają na wierzchu. Okno niemodalne: Escape, klik obok i link zamykają, fokus wraca na przycisk. */
    function openCard(x) {
      const mount = x.mount || (x.from && x.from.parentElement) || document.body, anchor = x.anchor || x.from || mount, trig = x.triggers || (x.from ? [x.from] : []), back = x.from || document.activeElement;
      const inv = flipTheme((mount.closest('[data-theme]') || document.documentElement).dataset.theme);
      const el = h('div', { class: 'ds-smenu-card', id: mid, role: 'dialog', 'aria-modal': 'false', 'aria-label': o.label || 'Menu', 'data-theme': inv }, panelBody());
      mount.append(el); api.el = el; api.isOpen = true;
      /* karta stoi prawym górnym rogiem przy przyciskach (z odstępem --space-2 wokół nich), więc przyciski zostają na wierzchu karty */
      const b = mount.getBoundingClientRect(), t = anchor.getBoundingClientRect(), k = mount.offsetWidth ? b.width / mount.offsetWidth : 1;
      el.style.setProperty('--cp-r', (b.right - t.right) / k + 'px'); el.style.setProperty('--cp-t', (t.top - b.top) / k + 'px'); el.style.setProperty('--cp-h', t.height / k + 'px'); el.style.setProperty('--cp-w', t.width / k + 'px');
      const W = el.offsetWidth, H = el.offsetHeight, r = getComputedStyle(el).borderRadius;
      const pad = parseFloat(getComputedStyle(el).paddingRight) || 0, sw = Math.min(W, t.width / k + pad * 2), sh = Math.min(H, t.height / k + pad * 2);
      const shape = (w, hh) => `inset(0 0 ${H - hh}px ${W - w}px round ${r})`, K = [{ clipPath: shape(sw, sh) }, { clipPath: shape(W, sh), offset: 0.45 }, { clipPath: shape(W, H) }];
      const parts = [...el.querySelectorAll('.ds-smenu__pl, .ds-smenu__more')];
      const shut = (back2) => {
        if (!api.isOpen || api.el !== el) return; api.isOpen = false; document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', away, true);
        const done = () => { el.remove(); if (api.el === el) api.el = null; x.onGone && x.onGone(); };
        /* zamknięcie jak w Menu i Popover: krótki pop do rogu (gaśnie, lekko maleje i podjeżdża), bez zwijania kształtu */
        if (calm()) done(); else el.animate([{ opacity: 1, scale: 1, translate: '0 0' }, { opacity: 0, scale: POP, translate: '0 calc(var(--space-3) * -1)' }], { duration: M.duration.fast, easing: M.easing.exit, fill: 'forwards' }).finished.then(done, done);
        if (back2 !== false && back && back.isConnected) back.focus({ preventScroll: true }); o.onToggle && o.onToggle(false, { el });
      };
      const key = (e) => { if (e.key === 'Escape' && (el.contains(document.activeElement) || trig.includes(document.activeElement) || document.activeElement === document.body)) { e.preventDefault(); e.stopPropagation(); shut(); } };
      const away = (e) => { if (!el.contains(e.target) && !trig.some((n) => n.contains(e.target))) shut(false); };
      el.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { o.onNavigate && o.onNavigate(a.textContent); shut(false); }));
      el.addEventListener('focusout', (e) => { if (e.relatedTarget && !el.contains(e.relatedTarget) && !trig.includes(e.relatedTarget)) shut(false); });
      api.close = shut; document.addEventListener('keydown', key, true); document.addEventListener('pointerdown', away, true); o.onToggle && o.onToggle(true, { theme: inv, el });
      /* otwarcie w rodzinie pop (Menu, Popover): karta rośnie od przycisku menu w rogu i rozwija się z niego w bok, potem w dół, z hamowaniem emphasized; treść wchodzi kaskadą */
      if (!calm()) { el.animate(K.map((f, i) => ({ ...f, opacity: i ? 1 : 0, scale: i ? 1 : POP })), { duration: M.duration.slow, easing: M.easing.emphasized }); parts.forEach((n, j) => n.animate([{ opacity: 0, filter: 'blur(var(--blur-sm))', translate: '0 var(--space-3)' }, { opacity: 1, filter: 'blur(var(--blur-0))', translate: '0 0' }], { delay: M.duration.fast + j * 35, duration: M.duration.slow, easing: M.easing.emphasized, fill: 'backwards' })); }
      if (!x.quiet && x.from && x.from.matches && x.from.matches(':focus-visible')) el.querySelector('a').focus({ preventScroll: true });
      return api;
    }
    /* Fullscreen i Split: dialog modalny na całej stronie albo w ramce (host); Split ma pod sobą przygaszoną i rozmytą resztę strony, klik w nią zamyka */
    function openLayer(x) {
      const host = x.host || document.body, inFrame = host !== document.body, back = x.from || document.activeElement, split = variant === 'split';
      const xb = D.iconButton({ icon: 'x', label: 'Zamknij menu', variant: 'plain', size: o.closeSize || 'md' });
      const scr = split ? h('div', { class: 'ds-smenu__scr', 'data-in': inFrame ? 'frame' : 'page', 'aria-hidden': 'true' }) : null;
      const bn = o.banner ? bannerOf() : null, slot = bn ? [bn.fig] : [].concat(o.slot ? o.slot() : []).filter(Boolean);
      /* Split leży w tonie odwróconym do strony (Jarek 19.12: czarny na jasnej stronie, jasny na ciemnej), jak karta Panel */
      const inv = split ? flipTheme((host.closest('[data-theme]') || document.documentElement).dataset.theme) : null;
      const el = h('div', { class: 'ds-smenu', id: mid, role: 'dialog', 'aria-modal': 'true', 'aria-label': o.label || 'Menu', 'data-in': inFrame ? 'frame' : 'page', 'data-open': 'false', 'data-variant': variant, 'data-theme': inv, 'data-slot': slot.length ? '' : null },
        h('div', { class: 'ds-smenu__top' }, o.logo ? o.logo() : h('span', { class: 'ds-smenu__brand t-title-3' }, o.brand || ''), xb),
        h('div', { class: 'ds-smenu__in' }, layerBody(split, bn), slot.length ? h('div', { class: 'ds-smenu__slot' }, ...slot) : null),
        hasMore ? h('div', { class: 'ds-smenu__foot' }, ...more.items.map((m) => D.link({ label: m.label, size: 'md', tone: 'muted', href: m.href || HREF }))) : null);
      /* wąskie menu (telefon, wąska ramka) układa slot pod linkami zamiast obok nich */
      const narrow = () => el.toggleAttribute('data-narrow', el.offsetWidth < (parseFloat(getComputedStyle(el).getPropertyValue('--size-pop-col')) || 320) * 2.25), ro = new ResizeObserver(narrow);
      const gone = () => { ro.disconnect(); el.remove(); if (api.el === el) api.el = null; x.onGone && x.onGone(); };
      const shut = () => { if (!api.isOpen || api.el !== el) return; api.isOpen = false; el.dataset.open = 'false'; if (scr) { scr.dataset.open = 'false'; setTimeout(() => scr.remove(), calm() ? 0 : M.duration.slow); } document.removeEventListener('keydown', key, true); setTimeout(gone, calm() ? 0 : M.duration.slow); if (back && back.isConnected) back.focus({ preventScroll: true }); o.onToggle && o.onToggle(false, { el }); };
      /* pułapka fokusu działa tylko, gdy fokus jest w menu (albo nigdzie): inne menu otwarte w podglądzie obok nie przejmuje klawiatury całej strony */
      const key = (e) => { const a0 = document.activeElement; if (a0 && a0 !== document.body && !el.contains(a0)) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); return; } if (e.key !== 'Tab') return; const t = [...el.querySelectorAll(FOCUS)].filter((n) => n.offsetParent !== null); if (!t.length) return; const a = document.activeElement; if (e.shiftKey && (a === t[0] || !el.contains(a))) { e.preventDefault(); t[t.length - 1].focus(); } else if (!e.shiftKey && (a === t[t.length - 1] || !el.contains(a))) { e.preventDefault(); t[0].focus(); } };
      xb.addEventListener('click', shut); el.querySelectorAll('.ds-smenu__pl').forEach(go);
      if (scr) { host.append(scr); scr.addEventListener('click', shut); } host.append(el); api.el = el; api.isOpen = true; api.close = shut; document.addEventListener('keydown', key, true); o.onToggle && o.onToggle(true, { el });
      ro.observe(el); narrow(); void el.offsetWidth; el.dataset.open = 'true'; if (scr) scr.dataset.open = 'true';
      if (!calm()) [...el.querySelectorAll('.ds-smenu__pl, .ds-smenu__banner, .ds-smenu__slot, .ds-smenu__foot')].forEach((n, k) => n.animate([{ opacity: 0, translate: '0 var(--space-7)', filter: 'blur(var(--blur-sm))' }, { opacity: 1, translate: '0 0', filter: 'blur(var(--blur-0))' }], { delay: 80 + k * 45, duration: M.duration.slow, easing: M.easing.emphasized, fill: 'backwards' }));
      if (!x.quiet) xb.focus({ preventScroll: true });
      return api;
    }
    return api;
  }

  // ---------- Site header ----------
  // o: { variant: 'classic' | 'centered' | 'hero', search: 'inline' | 'panel' | 'none', brand, logo: () => węzeł, links: [{ label, href, mega: { groups: [{ title, items: [{ label, text, href }] }], slot: () => węzeł } }],
  //      account: { variant, size } | null, cart: { variant, size, badge } | null, field: { size, placeholder, suggest }, quick: [{ label, href }], menuSlot: () => węzeł,
  //      hide: true, over: false, tone: 'dark' | 'light', scroller: element | window, skip: href, label, home }
  // Przewijany rodzic podaje scroller (w podglądzie ramka, na stronie okno). Nagłówek jest sticky, więc sam siedzi na górze tego rodzica.
  function siteHeader(o = {}) {
    const variant = ['centered', 'hero', 'minimal'].includes(o.variant) ? o.variant : 'classic', hero = variant === 'hero', minimal = variant === 'minimal', panelMenu = o.menu === 'panel' && (hero || minimal), id = 'site' + ++uid, brand = o.brand || 'Zielnik', links = o.links || [];
    const mode = o.search === 'none' ? 'none' : o.search === 'panel' ? 'panel' : 'inline', sc = o.scroller || window, pos = () => (sc === window ? scrollY : sc.scrollTop);
    const logo = () => h('a', { class: 'ds-site__logo', href: o.home || HREF, 'aria-label': `${brand}, strona główna` }, o.logo ? o.logo() : null, h('span', { class: 'ds-site__word t-title-3' }, brand));
    const carts = [], tool = (spec, ic, label, badge) => { const b = D.iconButton({ icon: ic, label, variant: spec.variant || 'plain', size: spec.size || 'md', badge: badge ?? null }); b.addEventListener('click', () => o.onTool && o.onTool(ic)); return b; };
    const mkCart = () => { if (!o.cart) return null; const b = tool(o.cart, 'bag', 'Koszyk', o.cart.badge); carts.push(b); return b; }, mkAcct = () => (o.account ? tool(o.account, 'user', 'Konto') : null);
    const burger = () => { const b = D.iconButton({ icon: 'menu', label: 'Menu', variant: 'plain', size: o.cart ? o.cart.size || 'md' : 'md' }); b.classList.add('ds-site__burger'); b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); b.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu(b))); return b; };

    /* Link w mega menu to zagnieżdżona instancja: rozmiar, ton i ikonę ustawia się w panelu */
    const ML = o.megaLink || {}, mlink = (it) => D.link({ label: it.label, size: ML.size || 'lg', tone: ML.tone === 'muted' ? 'muted' : null, icon: ML.icon && ML.icon !== 'none' ? ML.icon : null, href: it.href || HREF });
    // ----- wyszukiwarka: pole rozwijane w miejscu (inline) albo panel pod nagłówkiem; na telefonie zawsze panel -----
    const F = o.field || {}, mkField = (look) => D.searchField({ look, size: look === 'expand' ? 'sm' : F.size || 'md', placeholder: F.placeholder || 'Szukaj roślin', label: 'Szukaj w sklepie', suggest: F.suggest === false ? null : SUGGEST, onInput: o.onSearch });
    const field = mode === 'none' ? null : mkField('field'), inl = mode === 'inline' ? mkField('expand') : null;
    const find = inl ? h('div', { class: 'ds-site__find', role: 'search', 'aria-label': 'Szukaj w sklepie' }, inl) : null;
    const sbtn = mode === 'none' ? null : D.iconButton({ icon: 'search', label: 'Szukaj', variant: 'plain', size: o.cart ? o.cart.size || 'md' : 'md' });
    if (sbtn) { sbtn.classList.add('ds-site__sbtn'); sbtn.setAttribute('aria-expanded', 'false'); sbtn.setAttribute('aria-controls', id + '-find'); sbtn.addEventListener('click', () => setFind(!findOpen)); }
    const findp = mode === 'none' ? null : h('div', { class: 'ds-site__findp', id: id + '-find', role: 'search', 'aria-label': 'Szukaj w sklepie', inert: true }, h('div', { class: 'ds-site__findin' }, field,
      h('p', { class: 'ds-site__gt t-label-3' }, 'Szybkie linki'), h('ul', { class: 'ds-site__ql' }, ...(o.quick || []).map((q) => h('li', {}, D.link({ label: q.label, size: 'lg', href: q.href || HREF }))))));

    // ----- linki główne i mega menu (wzorzec APG Disclosure Navigation: przycisk z aria-expanded, panel zaraz po nim) -----
    const ul = h('ul', { class: 'ds-site__nav' }), navw = h('nav', { class: 'ds-site__navw', 'aria-label': o.label || 'Główna nawigacja' }, ul), panels = [], trigs = [];
    links.forEach((l, i) => {
      const pid = `${id}-m${i}`, li = h('li', { class: 'ds-site__li' }), trg = D.button({ variant: 'text', size: 'sm', label: l.label, href: l.mega ? null : l.href || HREF, end: l.mega ? 'chevron-down' : null });
      li.append(trg); trigs.push(trg);
      /* każdy link wybiera swój rodzaj Nav dropdown (lista, z opisem, mega); ruch otwierania jest jeden dla całego nagłówka */
      if (l.mega) {
        trg.setAttribute('aria-expanded', 'false'); trg.setAttribute('aria-controls', pid);
        const type = l.kind === 'list' || l.kind === 'rich' ? l.kind : 'mega', p = h('div', { class: 'ds-site__dd', id: pid, inert: true, 'data-type': type }, navDropdown({ type, groups: l.mega.groups, slot: l.mega.slot, link: mlink, id: pid, ...(o.dd || {}) }));
        li.append(p); panels.push(p);
        trg.addEventListener('click', () => { clearTimeout(tIn); setMega(cur === i ? -1 : i); });
        trg.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setMega(i, true); } });
      } else panels.push(null);
      li.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(tOut); clearTimeout(tIn); if (findOpen) return; tIn = setTimeout(() => setMega(l.mega ? i : -1), cur >= 0 ? 0 : l.mega ? HOVER_IN : HOVER_OUT); });
      ul.append(li);
    });
    D.hoverTrail(ul, '.ds-site__li > .ds-btn', { radius: 'var(--radius-pill)' });
    /* ruch Morph: jedno tło pod wszystkimi panelami płynnie zmienia miejsce i rozmiar, a treść paneli przenika się nad nim (wzorzec ze Stripe) */
    const ddbg = h('span', { class: 'ds-site__ddbg', 'aria-hidden': 'true' }); ul.append(ddbg);

    // ----- budowa -----
    const lg = logo(), acct = mkAcct(), cart = mkCart(), bg = burger();
    const tools = h('div', { class: 'ds-site__tools' }, find, sbtn, acct, cart, bg), pillBurger = burger(), pillLogo = logo(), pillCart = mkCart();
    const inner = h('div', { class: 'ds-site__in' }, ...(variant === 'centered' ? [navw, lg, tools] : [lg, navw, tools]));
    const full = h('div', { class: 'ds-site__full' }, inner), pill = h('div', { class: 'ds-site__pill', inert: true }, pillBurger, pillLogo, pillCart);
    const bar = h('div', { class: 'ds-site__bar' }, full, pill), scrim = h('div', { class: 'ds-site__scrim', 'aria-hidden': 'true' });
    const skip = D.button({ label: 'Przejdź do treści', href: o.skip || HREF, size: 'sm', variant: 'filled' }); skip.classList.add('ds-site__skip');
    const root = h('header', { class: 'ds-site', role: 'banner', 'data-variant': variant, 'data-search': mode, 'data-over': hero || o.over ? '' : null, 'data-tone': o.tone === 'light' ? 'on-light' : 'on-dark', 'data-motion': o.motion === 'reveal' || o.motion === 'morph' ? o.motion : 'blur', 'data-layout': 'desktop' }, skip, bar, findp, scrim);

    // ----- stan -----
    let cur = -1, findOpen = false, menuOpen = null, tIn = 0, tOut = 0, last = 0, held = 0, hidden = false, layout = 'desktop';
    const anyOpen = () => cur >= 0 || findOpen || !!menuOpen;
    const sync = () => { root.toggleAttribute('data-mega', cur >= 0); root.toggleAttribute('data-find', findOpen); scrim.toggleAttribute('data-open', cur >= 0 || findOpen); if (anyOpen() && hidden) { hidden = false; root.removeAttribute('data-hidden'); } };
    /* podgląd na komputerze bywa pomniejszony (transform: scale), więc różnice położeń przeliczamy na px układu */
    /* mega na całą szerokość nagłówka; lista i lista z opisem pod swoim linkiem, wyśrodkowane i dociśnięte do kolumny strony */
    const place = (p, i) => {
      const b = bar.getBoundingClientRect(), u = ul.getBoundingClientRect(), r = root.getBoundingClientRect(), k = root.offsetWidth ? r.width / root.offsetWidth : 1; p.style.setProperty('--my', (b.bottom - u.top) / k + 'px');
      if (p.dataset.type === 'mega') { p.style.setProperty('--mx', (r.left - u.left) / k + 'px'); p.style.setProperty('--mw', r.width / k + 'px'); return; }
      const t = trigs[i].getBoundingClientRect(), c = inner.getBoundingClientRect(), w = p.offsetWidth, x = (t.left + t.width / 2 - u.left) / k - w / 2;
      p.style.setProperty('--mx', Math.max((c.left - u.left) / k, Math.min(x, (c.right - u.left) / k - w)) + 'px');
    };
    /* Morph: treść obu paneli (wchodzącego i znikającego) jest przycinana do kształtu płynącego tła, więc nic nie wystaje poza nie w trakcie przejścia (Jarek 19.12) */
    let box = null;
    const clip = (q, B) => `inset(${B.y - q.offsetTop}px ${q.offsetLeft + q.offsetWidth - B.x - B.w}px ${q.offsetTop + q.offsetHeight - B.y - B.h}px ${B.x - q.offsetLeft}px round ${B.r})`;
    const morph = (p, from) => {
      if (root.dataset.motion !== 'morph') return;
      if (!p) { ddbg.removeAttribute('data-on'); box = null; return; }
      const jump = !ddbg.hasAttribute('data-on') || !box || calm(), T = { x: p.offsetLeft, y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight, r: getComputedStyle(p).borderRadius }; ddbg.toggleAttribute('data-jump', jump);
      if (jump) p.style.clipPath = '';
      else { p.style.transition = 'none'; p.style.clipPath = clip(p, box); void p.offsetWidth; p.style.transition = ''; p.style.clipPath = clip(p, T); if (panels[from]) panels[from].style.clipPath = clip(panels[from], T); }
      ddbg.style.cssText = `--bx:${T.x}px;--by:${T.y}px;--bw:${T.w}px;--bh:${T.h}px;border-radius:${T.r}`;
      if (jump) { void ddbg.offsetWidth; } ddbg.dataset.on = ''; box = T;
    };
    function setMega(i, focus) {
      clearTimeout(tIn); if (i === cur) return; if (i >= 0 && findOpen) setFind(false);
      if (cur >= 0) { panels[cur].removeAttribute('data-open'); panels[cur].inert = true; trigs[cur].setAttribute('aria-expanded', 'false'); }
      const from = cur; cur = i >= 0 && panels[i] ? i : -1;
      if (cur < 0) morph(null);
      if (cur >= 0) { const p = panels[cur]; place(p, cur); morph(p, from); p.inert = false; p.dataset.open = ''; trigs[cur].setAttribute('aria-expanded', 'true'); if (focus) p.querySelector(FOCUS).focus({ preventScroll: true }); }
      sync();
    }
    function setFind(v) {
      if (!findp || v === findOpen) return; if (v && cur >= 0) setMega(-1);
      findOpen = v; findp.toggleAttribute('data-open', v); findp.inert = !v; sbtn.setAttribute('aria-expanded', String(v)); sync();
      if (v) requestAnimationFrame(() => field.input.focus({ preventScroll: true }));
    }
    const closeAll = () => { setMega(-1); setFind(false); };

    // ----- menu: na komputerze Hero pełny ekran, na telefonie Sheet z Listą (w głąb wchodzi się Sheetem) -----
/* Classic i Centered mają menu tylko w układzie telefonu (Sheet); na komputerze linki stoją w pasku, więc menu nie ma */
    function openMenu(from, quiet) { closeAll(); if (panelMenu) return openPanel(from, quiet); if (layout === 'mobile') return openSheet(from); if (hero || minimal) return openFull(from, quiet); }
    function closeMenu() { menuOpen && menuOpen.close(); }
    function openSheet(from) {
      const items = [...links.map((l) => ({ label: l.label, href: l.mega ? null : l.href || HREF, end: l.mega ? h('span', { class: 'ds-li__meta' }, icon('chevron-right')) : null, onClick: (e) => { if (!l.mega) return; e.preventDefault(); s.push({ title: l.label, content: h('div', { class: 'ds-site__sub' }, navDropdown({ type: l.kind, groups: l.mega.groups, link: mlink, ...(o.dd || {}) })) }); } })),
        ...(o.account ? [{ label: 'Konto', icon: 'user' }] : []), ...(o.cart ? [{ label: 'Koszyk', icon: 'bag' }] : [])];
      const s = D.sheet({ title: 'Menu', form: 'mobile', fixed: true, content: D.list({ items, select: false, label: 'Menu' }), onGone: () => { menuOpen = null; root.querySelectorAll('.ds-site__burger').forEach((b) => b.setAttribute('aria-expanded', 'false')); sync(); } });
      menuOpen = s; s.open(from || root); root.querySelectorAll('.ds-site__burger').forEach((b) => b.setAttribute('aria-expanded', 'true')); sync();
    }
    /* menu otwierane przyciskiem to Site menu (fullscreen, panel, split); nagłówek daje mu miejsce, przyciski i ich stan aria-expanded */
    const menuMore = () => (o.menuOpts && o.menuOpts.more === false ? false : o.more ? { title: 'Więcej', items: o.more } : undefined);
    function openPanel(from, quiet) {
      if (menuOpen) menuOpen.close(false);
      const btns = [...root.querySelectorAll('.ds-site__burger')];
      const m = siteMenu({ variant: 'panel', id: id + '-panel', links: links.map((l) => ({ label: l.label, href: l.href })), current: o.current, more: menuMore(), onNavigate: o.onNavigate,
        onToggle: (on, x) => { if (on) { tools.dataset.theme = x.theme; root.dataset.cp = ''; menuOpen = m; btns.forEach((b) => { b.setAttribute('aria-expanded', 'true'); b.setAttribute('aria-controls', x.el.id); }); } else { if (menuOpen === m) menuOpen = null; btns.forEach((b) => b.setAttribute('aria-expanded', 'false')); } sync(); } });
      m.open({ from, quiet, mount: bar, anchor: tools, triggers: btns, onGone: () => { if (!bar.querySelector('.ds-smenu-card')) { delete tools.dataset.theme; root.removeAttribute('data-cp'); } } });
    }
    function openFull(from, quiet) {
      const f = root.closest('[data-form]') || root.parentElement && root.parentElement.closest('[data-form]'), inFrame = f && f !== document.documentElement, host = inFrame ? f : document.body;
      const btns = [...root.querySelectorAll('.ds-site__burger')];
      const m = siteMenu({ variant: o.menu === 'split' ? 'split' : 'fullscreen', links: links.map((l, i) => ({ label: l.label, href: l.href, text: SPLIT_CAP[i % SPLIT_CAP.length] })), current: o.current, logo, closeSize: o.cart ? o.cart.size || 'md' : 'md', slot: o.menuSlot, banner: !!(o.menuOpts && o.menuOpts.banner), more: menuMore(), onNavigate: o.onNavigate,
        onToggle: (on) => { if (on) menuOpen = m; else if (menuOpen === m) menuOpen = null; btns.forEach((b) => b.setAttribute('aria-expanded', String(on))); sync(); } });
      m.open({ from: from || document.activeElement, quiet, host });
    }

    // ----- mysz, klawiatura, fokus -----
    root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') clearTimeout(tOut); });
    root.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse' || cur < 0) return; clearTimeout(tIn); tOut = setTimeout(() => setMega(-1), HOVER_OUT); });
    scrim.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && cur >= 0) { clearTimeout(tIn); tOut = setTimeout(() => setMega(-1), HOVER_OUT); } });
    scrim.addEventListener('click', closeAll);
    root.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (cur >= 0) { const t = trigs[cur]; setMega(-1); t.focus({ preventScroll: true }); e.stopPropagation(); } else if (findOpen) { setFind(false); sbtn.focus({ preventScroll: true }); e.stopPropagation(); } });
    root.addEventListener('focusout', () => setTimeout(() => { if (!root.isConnected || !anyOpen() || menuOpen) return; if (!root.contains(document.activeElement) && !root.matches(':hover')) closeAll(); }, 0));
    document.addEventListener('pointerdown', (e) => { if (root.isConnected && !root.contains(e.target) && (cur >= 0 || findOpen)) closeAll(); });

    // ----- przewijanie: chowanie przy zjeździe, pastylka na Hero, pełne tło po przewinięciu -----
    const apply = (y, dy) => {
      const scrolled = y > SCROLLED, pillOn = hero && y > PILL; root.toggleAttribute('data-scrolled', scrolled); root.toggleAttribute('data-pill', pillOn); pill.inert = !pillOn; full.inert = pillOn;
      if (o.hide === false || anyOpen()) hidden = false; else if (dy > STEP && y > root.offsetHeight) hidden = true; else if (dy < -STEP || y <= SCROLLED) hidden = false;
      root.toggleAttribute('data-hidden', hidden);
    };
    const onScroll = () => { if (!root.isConnected) return sc.removeEventListener('scroll', onScroll); const y = pos(); apply(y, performance.now() < held ? 0 : y - last); last = y; };
    sc.addEventListener('scroll', onScroll, { passive: true });
    const measure = () => bar.style.setProperty('--pill-w', pill.offsetWidth + 'px');
    /* ile miejsca chcą linki: suma przycisków i odstępów (scrollWidth nie nadaje się, bo wlicza panele mega menu) */
    const need = () => trigs.reduce((a, b) => a + b.offsetWidth, 0) + Math.max(0, trigs.length - 1) * (parseFloat(getComputedStyle(ul).columnGap) || 0);
    const fit = () => {
      if (!root.isConnected) return; const p = root.parentElement, f = p && p.closest('[data-form]'), base = (f || document.documentElement).dataset.form || 'desktop';
      root.dataset.layout = 'desktop'; layout = base === 'mobile' || (!minimal && need() > nav0.clientWidth + 1) ? 'mobile' : 'desktop'; root.dataset.layout = layout;
      if (layout === 'mobile' && cur >= 0) setMega(-1); measure();
    };
    const nav0 = ul; new ResizeObserver(() => requestAnimationFrame(fit)).observe(root); if (document.fonts) document.fonts.ready.then(fit);
    requestAnimationFrame(() => { fit(); last = pos(); apply(last, 0); });

    // ----- API -----
    /* dropdown: na komputerze panel pod linkiem; na telefonie jego odpowiednik, czyli Sheet z wejściem w podmenu; w Minimal linki są w menu, więc otwiera menu */
    const openDropdown = (i, quiet) => {
      if (minimal) return openMenu(bg, quiet);
      if (layout === 'desktop') return setMega(i);
      openMenu(bg, quiet); const l = links.filter((x) => x.mega)[0]; if (!l || !menuOpen || !menuOpen.el) return;
      const sh = menuOpen.el; requestAnimationFrame(() => { const row = [...sh.querySelectorAll('.ds-li')].find((r) => r.textContent.trim().startsWith(l.label)); row && row.click(); });
    };
    root.open = (kind, i = 0, quiet) => { fit(); if (kind === 'mega' || kind === 'dropdown') openDropdown(i, quiet); else if (kind === 'search') (inl && layout === 'desktop' ? inl.open() : setFind(true)); else if (kind === 'menu') openMenu(layout === 'mobile' || hero ? bg : null, quiet); };
    root.close = () => { closeAll(); closeMenu(); };
    /* ustawienie przewinięcia z kodu (stan w podglądzie) nie jest ruchem użytkownika: chwilę nie chowa nagłówka */
    root.setScroll = (y) => { held = performance.now() + 500; if (sc !== window) sc.scrollTop = y; last = pos(); apply(last, 0); };
    root.setCart = (n) => carts.forEach((b) => b.badge && b.badge(n));
    root.skip = skip;
    return root;
  }
  Object.assign(D, { navDropdown, siteMenu, siteHeader, siteHeaderStage: (ov = {}) => stage(BASE, ov) });

  // ---------- dokumentacja ----------
  const GROUPS = [
    { title: 'Doniczkowe', items: [{ label: 'Monstery', text: 'Duże liście, łatwe w uprawie' }, { label: 'Fikusy', text: 'Lubią jasne miejsce' }, { label: 'Paprocie', text: 'Do wilgotnej łazienki' }] },
    { title: 'Do ogrodu', items: [{ label: 'Zioła', text: 'Bazylia, mięta, tymianek' }, { label: 'Krzewy', text: 'Na balkon i taras' }, { label: 'Byliny', text: 'Wracają co roku' }] },
    { title: 'Dla początkujących', items: [{ label: 'Sukulenty', text: 'Podlewasz raz na dwa tygodnie' }, { label: 'Zestawy startowe', text: 'Roślina, doniczka, nawóz' }] }];
  const CARE = [{ title: 'Pielęgnacja', items: [{ label: 'Nawozy', text: 'Do liści i do kwiatów', icon: 'sparkles' }, { label: 'Podłoża', text: 'Ziemia, keramzyt, perlit', icon: 'grid' }, { label: 'Doniczki', text: 'Ceramika i plecionki', icon: 'store' }] }, { title: 'Narzędzia', items: [{ label: 'Sekatory', text: 'Ostre, wygodne w dłoni', icon: 'settings' }, { label: 'Konewki', text: 'Z długą szyjką', icon: 'sun' }] }];
  const GUIDE = [{ title: 'Poradnik', items: [{ label: 'Podlewanie' }, { label: 'Przesadzanie' }, { label: 'Światło w domu' }, { label: 'Szkodniki' }, { label: 'Rośliny a zwierzęta' }] }];
  const NAV = [{ label: 'Rośliny', groups: GROUPS }, { label: 'Pielęgnacja', groups: CARE }, { label: 'Doniczki' }, { label: 'Poradnik', groups: GUIDE }, { label: 'O nas' }, { label: 'Kontakt' }];
  const QUICK = ['Nowości', 'Monstery', 'Doniczki ceramiczne', 'Dostawa i zwroty'].map((label) => ({ label, href: HREF }));
  // slot treści w mega menu i w pełnoekranowym menu: dowolny master, tu Card z Price
    const slotOf = (kind) => ({ empty: () => D.slotBox(), image: () => D.card({ media: D.art(['waves', 'mint'], 3), title: 'Nowa dostawa monster', text: 'Duże okazy, już w sklepie', action: 'card', href: HREF }), promo: () => D.card({ media: D.art(['diamonds', 'coral'], 3), title: 'Doniczki −20%', text: 'Do niedzieli z kodem LATO', action: 'card', href: HREF }),
    product: () => D.card({ media: D.art(['arrows', 'lilac'], 3), title: 'Monstera Deliciosa', text: 'Roślina 60 cm w doniczce', action: 'card', href: HREF, price: D.instance('price', { value: 89 }) }) }[kind] || null);
  /* features: produkt (Product card minimal) i kolekcja (Card z obrazem) obok siebie */
  const FEATURES = () => [D.productCard({ variant: 'minimal', name: 'Monstera Deliciosa', meta: 'Bestseller', media: { src: D.photo(2), alt: 'Monstera w jasnej doniczce' }, price: { value: 89 }, href: HREF, wish: false }),
    D.card({ media: D.art(['waves', 'mint'], 3), title: 'Kolekcja Dżungla', text: 'Duże okazy do salonu', action: 'card', href: HREF })];
  const MENU_SLOT = (kind) => ({ icon: () => D.card({ media: h('span', { class: 'ds-smenu__ib' }, icon('map-pin')), title: 'Salon w Krakowie', text: 'ul. Długa 8, otwarte do 18', action: 'card', href: HREF }) }[kind] || slotOf(kind));
  const MIX = { 'Rośliny': 'mega', 'Pielęgnacja': 'rich', 'Poradnik': 'list' };
  const nv = (p, key, spec, of) => { const pre = of ? `${key}.${of}.` : `${key}.`, m = C.find((c) => c.id === spec.of), base = Object.fromEntries(m.props.map((q) => [q.key, q.def])), mine = Object.fromEntries(Object.keys(p).filter((k) => k.startsWith(pre)).map((k) => [k.slice(pre.length), p[k]])); return { ...base, ...spec.def, ...mine, ...D.lockRaw(spec, p) }; };
  /* ikona jest stała w roli (koszyk, konto), więc property Icon nie jest wystawiony; reszta Icon buttona z panelu */
  const MEGA_LINK = { of: 'link', skip: ['label'], def: { size: 'lg', tone: 'text', icon: 'none' } };
  /* Dropdown w nagłówku to zagnieżdżony Nav dropdown: jeden typ = Type zablokowany na tym typie, mix = bez Type (każdy link ma swój); Items i Columns wynikają z danych linku */
  const NDD_NEST = (t) => (t ? { of: 'nav-dropdown', lock: { type: t }, skip: ['items', 'columns'] } : { of: 'nav-dropdown', skip: ['type', 'items', 'columns'] });
  const NDDS = { mix: NDD_NEST(null), list: NDD_NEST('list'), rich: NDD_NEST('rich'), mega: NDD_NEST('mega') };
  /* Menu w nagłówku to zagnieżdżony Site menu: wariant zablokowany na wybranej wartości; stan i liczbę linków daje nagłówek */
  const SM_NEST = (v) => ({ of: 'site-menu', lock: { variant: v }, skip: ['state', 'links'], def: v === 'fullscreen' ? { slot: 'icon' } : v === 'split' ? { slot: 'banner' } : {} });
  const SMS = { fullscreen: SM_NEST('fullscreen'), panel: SM_NEST('panel'), split: SM_NEST('split') };
  /* rozmiar ikon konta i koszyka ustala nagłówek (Jarek 19.12: zmiana rozmiaru nie ma tu sensu); do wyboru zostaje tło (variant) */
  const CART = { of: 'icon-button', lock: { type: 'action', size: 'md' }, skip: ['icon'], def: { variant: 'plain', badge: true, 'badge.type': 'number', 'badge.value': 3 } };
  const ACCT = { of: 'icon-button', lock: { type: 'action', size: 'md' }, skip: ['icon'], def: { variant: 'plain' } };
  const FIND_IN = { of: 'search-field', lock: { look: 'expand', size: 'sm' }, def: { placeholder: 'Szukaj roślin', suggest: true, cancel: false }, skip: ['value', 'cancel'] };
  const FIND_PANEL = { of: 'search-field', lock: { look: 'field', size: 'md' }, def: { placeholder: 'Szukaj roślin i akcesoriów', suggest: true, cancel: false }, skip: ['value', 'cancel'] };
  const optsOf = (p) => {
    const dd = p.variant !== 'minimal' && p.dropdown !== 'none' && NDDS[p.dropdown] ? nv(p, 'dropdown', NDDS[p.dropdown], p.dropdown) : null, sm = (p.variant === 'hero' || p.variant === 'minimal') && SMS[p.menu] ? nv(p, 'menu', SMS[p.menu], p.menu) : null;
    const find = nv(p, 'search', p.search === 'panel' ? FIND_PANEL : FIND_IN, p.search), cart = p.cart ? nv(p, 'cart', CART, 'on') : null, acct = p.account ? nv(p, 'account', ACCT, 'on') : null;
    return { variant: p.variant, search: p.search, brand: p.brand, logo: null, home: HREF, skip: HREF,
      links: NAV.slice(0, p.variant === 'centered' ? Math.min(3, +p.links) : +p.links).map((l) => ({ label: l.label, href: HREF, mega: dd && l.groups ? { groups: l.groups, slot: slotOf(dd.slot) } : null, kind: p.dropdown === 'mix' ? MIX[l.label] || 'list' : p.dropdown })), motion: p.motion,
      dd: dd ? { titles: dd.titles, desc: dd.desc, footer: dd.footer ? { label: 'Zobacz wszystko' } : null } : null, menuOpts: sm ? { more: sm.more, banner: p.menu !== 'panel' && sm.slot === 'banner' } : null,
      account: acct && { variant: acct.variant, size: acct.size }, cart: cart && { variant: cart.variant, size: cart.size, badge: cart.badge ? (cart['badge.type'] === 'dot' ? true : +cart['badge.value']) : null },
      field: { size: find.size, placeholder: find.placeholder, suggest: find.suggest }, quick: QUICK, menuSlot: sm && p.menu !== 'panel' && sm.slot !== 'none' && sm.slot !== 'banner' ? MENU_SLOT(sm.slot) : null, menu: p.menu, hide: p.hide, over: p.over, tone: p.tone === 'on light' ? 'light' : 'dark' };
  };
  // przykładowa strona pod nagłówkiem: hero ze zdjęciem (na nim leży przezroczysty nagłówek) i siatka kart
  const stage = (p, ov = {}) => {
    const q0 = { ...p, ...ov }, st0 = noMenu(q0) && !('state' in ov) ? q0.stateD || 'default' : q0.state, q = { ...q0, state: noMenu(q0) && st0 === 'menu open' ? 'default' : st0 }, mob = q.form === 'mobile', sc = h('div', { class: 'ds-site-demo__s' }), frame = h('div', { class: 'ds-frame ds-site-demo', 'data-form': q.form, 'data-demo': '' }, sc), hd = siteHeader({ ...optsOf(q), scroller: sc });
    /* podgląd pokazuje sam nagłówek (Jarek 19.12): bez banera i kart; pod przezroczystym nagłówkiem (Hero, Over hero) tylko pasek zdjęcia, żeby było widać tło; pusta przestrzeń pod spodem daje miejsce na mega menu, wyszukiwarkę i przewijanie */
    const band = q.variant === 'hero' || q.over ? h('section', { class: 'ds-site-demo__hero', 'data-band': '' }, h('div', { class: 'ds-site-demo__bg' }, D.art(['waves', 'lilac'], 6))) : null;
    sc.append(hd, ...(band ? [band] : []), h('div', { class: 'ds-site-demo__sp', 'aria-hidden': 'true' }));
    let n = 0; const run = () => { if (!frame.isConnected || !hd.offsetHeight) { if (n++ < 90) requestAnimationFrame(run); return; }
      if (q.state === 'scrolled') hd.setScroll(q.variant === 'hero' ? 200 : 120); else if (q.state === 'dropdown open') hd.open('dropdown', 0, true); else if (q.state === 'search open') { hd.open('search'); const i = hd.querySelector('input'); if (i) { i.value = 'mon'; i.dispatchEvent(new Event('input', { bubbles: true })); } } else if (q.state === 'menu open') hd.open('menu', 0, true); };
    requestAnimationFrame(run); if (mob) return frame;
    /* na komputerze podgląd ma prawdziwą szerokość strony (Fill); gdy płótno jest węższe niż układ komputera, podgląd się przewija, a nie zmniejsza */
    /* na komputerze ramka ma stałą szerokość strony i jest pomniejszana do miejsca w podglądzie, żeby pokazać układ komputera także w wąskim playgroundzie */
    const view = h('div', { class: 'ds-site-view' }, frame), fit = () => { const w = view.clientWidth, s = Math.min(1, w / frame.offsetWidth); frame.style.setProperty('--s', String(s)); view.style.height = frame.offsetHeight * s + 'px'; };
    new ResizeObserver(fit).observe(view); requestAnimationFrame(fit); return view;
  };
  /* Classic i Centered na komputerze nie mają menu, więc ich lista State nie ma „menu open” (osobna kontrolka z tą samą nazwą) */
  const noMenu = (v) => v.form !== 'mobile' && (v.variant === 'classic' || v.variant === 'centered');
  const BASE = { form: 'desktop', variant: 'classic', search: 'inline', state: 'default', stateD: 'default', brand: 'Zielnik', links: 4, dropdown: 'mix', motion: 'morph', account: true, cart: true, menu: 'fullscreen', hide: true, over: false, tone: 'on dark' };
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  def({ id: 'site-header', name: 'Site header', level: 'Organisms', group: 'Nawigacja', uses: ['button', 'link', 'icon-button', 'search-field', 'list-item', 'nav-dropdown', 'site-menu', 'sheet', 'card', 'price'], summary: 'Nagłówek publicznej strony i sklepu: logo, linki główne (z mega menu), wyszukiwarka, konto i koszyk. Trzy układy: Classic, Centered i Hero-integrated, który leży na zdjęciu i po przewinięciu zwija się do pastylki.',
    props: [seg('form', 'Form', ['desktop', 'mobile'], 'desktop', 'variant'), seg('variant', 'Variant', ['classic', 'centered', 'hero', 'minimal'], 'classic', 'variant'),
      seg('state', 'State', ['default', 'scrolled', 'dropdown open', 'search open', 'menu open'], 'default', 'state', { when: (v) => !noMenu(v) }), seg('stateD', 'State', ['default', 'scrolled', 'dropdown open', 'search open'], 'default', 'state', { when: (v) => noMenu(v) }),
      { key: 'brand', label: 'Brand', type: 'text', def: 'Zielnik', g: 'part' },
      { key: 'links', label: 'Links', type: 'range', min: 2, max: 6, def: 4, g: 'part' },
      /* co otwiera belka z linkami: Dropdown (Nav dropdown pod linkiem) i jego ruch; belka z przyciskiem menu: Menu */
      seg('dropdown', 'Dropdown', ['none', 'mix', 'list', 'rich', 'mega'], 'mix', 'part', { when: (v) => v.variant !== 'minimal', nestedBy: NDDS }), seg('motion', 'Dropdown motion', ['morph', 'blur', 'reveal'], 'morph', 'part', { when: (v) => v.variant !== 'minimal' && v.dropdown !== 'none' }),
      seg('search', 'Search', ['inline', 'panel'], 'inline', 'part', { nestedBy: { inline: FIND_IN, panel: FIND_PANEL } }),
      { key: 'account', label: 'Account', type: 'bool', def: true, g: 'part', nestedBy: { on: ACCT } }, { key: 'cart', label: 'Cart', type: 'bool', def: true, g: 'part', nestedBy: { on: CART } },
      seg('menu', 'Menu', ['fullscreen', 'panel', 'split'], 'fullscreen', 'part', { when: (v) => v.variant === 'hero' || v.variant === 'minimal', nestedBy: SMS }),
      { key: 'hide', label: 'Hide on scroll', type: 'bool', def: true, g: 'behavior' }, { key: 'over', label: 'Over hero', type: 'bool', def: false, g: 'behavior', when: (v) => v.variant !== 'hero' },
      seg('tone', 'Tone', ['on dark', 'on light'], 'on dark', 'behavior', { when: (v) => v.over || v.variant === 'hero' })],
    render: (p) => ({ el: stage(p), code: `const header = DSC.siteHeader({\n  variant: '${p.variant}', search: '${p.search}', brand: '${p.brand}',\n  /* logo: () => znak marki (opcjonalnie; bez niego wyświetla się nazwa z brand) */\n  links: [{ label: 'Rośliny', href, kind: 'mega', mega: { groups, slot: () => DSC.card({ … }) } }, { label: 'Poradnik', href, kind: 'list', mega: { groups } }, …],${p.mega ? `\n  motion: '${p.motion}',` : ''}${p.account ? '\n  account: { variant: \'plain\' },' : ''}${p.cart ? `\n  cart: { variant: 'plain', badge: ${p['cart.on.badge'] ? (p['cart.on.badge.type'] === 'dot' ? 'true' : p['cart.on.badge.value'] ?? 3) : 'null'} },` : ''}${p.variant === 'hero' || p.variant === 'minimal' ? `\n  menu: '${p.menu}',${p.menu !== 'panel' && p[`menu.${p.menu}.slot`] === 'banner' ? ' menuBanner: true,' : p.menu !== 'panel' && p[`menu.${p.menu}.slot`] !== 'none' ? ' menuSlot: () => DSC.card({ … }),' : ''}` : ''}\n  hide: ${p.hide},${p.variant !== 'hero' && p.over ? ' over: true,' : ''}${p.variant === 'hero' || p.over ? ` tone: '${p.tone === 'on light' ? 'light' : 'dark'}',` : ''}\n  scroller: window,\n})` }),
    states: () => [['Classic na górze', stage(BASE)], ['Classic po przewinięciu: pełne szkło', stage(BASE, { state: 'scrolled' })], ['Classic z mega menu i slotem', stage(BASE, { state: 'dropdown open' })], ['Wyszukiwarka inline: lupa rozwija się w pole', stage(BASE, { state: 'search open' })],
      ['Wyszukiwarka panel: reszta strony przygasa', stage(BASE, { search: 'panel', state: 'search open' })], ['Centered', stage(BASE, { variant: 'centered' })], ['Classic nad Hero: przezroczysty', stage(BASE, { over: true })],
      ['Hero-integrated na górze', stage(BASE, { variant: 'hero' })], ['Hero po przewinięciu: pastylka', stage(BASE, { variant: 'hero', state: 'scrolled' })], ['Hero z pełnoekranowym menu', stage(BASE, { variant: 'hero', state: 'menu open' })], ['Minimal: logo i ikony, bez tła na górze', stage(BASE, { variant: 'minimal' })], ['Minimal z menu Panel: karta wyrasta z przycisku menu', stage(BASE, { variant: 'minimal', menu: 'panel', state: 'menu open' })],
      ['Telefon: Classic', stage(BASE, { form: 'mobile' })], ['Telefon: menu w Sheet', stage(BASE, { form: 'mobile', state: 'menu open' })], ['Telefon: Hero', stage(BASE, { form: 'mobile', variant: 'hero' })]],
    anatomy: { parts: ['Skip link: przycisk „Przejdź do treści”, pierwszy w kolejności Tab, widoczny dopiero z fokusem', 'Logo: link ze znakiem (slot) i nazwą', 'Linki główne: Button text w nav z nazwą, a te z rozwijanym panelem mają strzałkę i aria-expanded', 'Panel linku: Nav dropdown, każdy link wybiera rodzaj (lista, lista z opisem, mega z grupami Link i slotem na Card z Price); pod panelami jedno wspólne tło dla ruchu Morph', 'Wyszukiwarka: Search field, rozwijany w miejscu albo w panelu pod nagłówkiem; Icon button z lupą na telefonie i w trybie panel', 'Konto i koszyk: Icon button, koszyk z Counterem', 'Burger: Icon button; na Hero i Minimal otwiera Site menu (fullscreen, panel albo split), na telefonie Sheet z listą wierszy (List item); podkategorie wchodzą w głąb Sheeta', 'Pastylka (Hero po przewinięciu): burger, logo i koszyk'], fig: () => stage(BASE) },
    guide: ['Który układ', ['', 'Classic', 'Centered', 'Hero-integrated', 'Minimal'], [['Dla kogo', 'Sklep i serwis z wieloma kategoriami.', 'Mało kategorii, silna marka, mało miejsca na linki.', 'Strona, która zaczyna się mocnym zdjęciem (landing, marka, portfolio).', 'Studio, portfolio, mała strona: treść gra pierwsze skrzypce.'], ['Logo', 'Z lewej.', 'Na środku.', 'Z lewej, na pastylce w środku.', 'Z lewej.'], ['Linki', 'Do 6, z mega menu.', 'Do 4 po lewej.', 'Do 4, burger zawsze pod ręką.', 'Brak w pasku, wszystkie w menu (Panel albo pełny ekran).'], ['Po przewinięciu', 'Pełne szkło, chowa się przy zjeździe.', 'To samo.', 'Zwija się do pastylki.', 'Na górze bez tła, po przewinięciu szkło.']],
      'Wyszukiwarka: inline czy panel', ['', 'inline', 'panel'], [['Jak', 'Lupa rozwija się w pole w miejscu.', 'Lupa otwiera panel pod nagłówkiem z polem i szybkimi linkami, reszta strony przygasa.'], ['Kiedy', 'Wyszukiwarka to dodatek, wynik to zwykła strona.', 'Wyszukiwanie to główna droga do produktu i warto podpowiedzieć, co kliknąć.'], ['Telefon', 'Zawsze panel.', 'Panel.']]],
    guide2: ['Site header czy Sidebar i Page header', ['', 'Kiedy'], [['Site header', 'Publiczna strona, sklep, serwis: pierwszy element każdej strony.'], ['Sidebar', 'Aplikacja z wieloma działami po lewej.'], ['Page header', 'Tytuł pojedynczej strony i jej akcje, pod Site headerem albo w aplikacji.']]],
    behaviour: ['Nagłówek jest przyklejony na górze (sticky). Chowa się przy przewijaniu w dół i wraca przy przewijaniu w górę (Hide on scroll); gdy coś jest otwarte, zostaje na miejscu.', 'Over hero: na zdjęciu jest przezroczysty, a tekst ma kolor dopasowany do tła (Tone). Po przewinięciu zyskuje szkło z tokenów --blur-glass i --surface-glass-alpha-high; przy ustawieniu systemu „ogranicz przezroczystość” szkło zamienia się w pełne tło.', 'Hero-integrated po przewinięciu płynnie zmienia kształt w pastylkę: burger, logo i koszyk. Burger otwiera Site menu.', 'Menu (Hero i Minimal) to zagnieżdżony Site menu: fullscreen, panel albo split; jego wygląd i ruch opisuje strona Site menu. Nagłówek daje mu przycisk i miejsce: karta Panel wyrasta z przycisku menu, a przyciski zostają na wierzchu w odwróconym tonie. Na telefonie menu to Sheet.', 'Panel otwiera się z krótką zwłoką po najechaniu i zamyka z zapasem, więc kursor nie gubi panelu po skosie. Przejście na sąsiedni link przełącza panel bez zwłoki. Klik, Enter i Spacja otwierają panel od razu.', 'Każdy link wybiera rodzaj panelu (Nav dropdown): mega pod nagłówkiem na całą szerokość, lista i lista z opisem jako karta pod swoim linkiem. Ruch jest jeden dla całego nagłówka (Dropdown motion): Morph, czyli jedno tło, które płynie od panelu do panelu i zmienia rozmiar, a treść wchodzi z boku, z którego przyszedł kursor; Blur, czyli panel wyłania się z lekkiego rozmycia; Reveal, czyli panel odsłania się z góry w dół. Przy ograniczonym ruchu tło przeskakuje bez płynięcia.', 'Linki przy najechaniu dostają jedną plamę, która płynie od linku do linku (DSC.hoverTrail). Panel wysuwa się z lekkim rozmyciem.', 'Gdy linki się nie mieszczą, nagłówek przechodzi w układ telefonu: burger i Sheet z listą, a podkategorie wchodzą w głąb tego samego arkusza.', 'Przy ograniczonym ruchu nic się nie wsuwa ani nie zwija płynnie: stany zmieniają się od razu.'],
    a11y: ['Nagłówek ma rolę banner, linki główne element nav z nazwą „Główna nawigacja”. Skip link „Przejdź do treści” jest pierwszy w kolejności Tab.', 'Linki z panelem to przyciski z aria-expanded i aria-controls (wzorzec Disclosure Navigation, nie rola menu). Klawisze: Enter i Spacja otwierają panel, Strzałka w dół otwiera i staje na pierwszym linku, Tab przechodzi przez panel, Escape zamyka i oddaje fokus na przycisk.', 'Panel wyszukiwarki: Escape zamyka go i oddaje fokus na lupę; pole dostaje fokus po otwarciu.', 'Pełnoekranowe menu to dialog z aria-modal: Tab krąży w jego środku, Escape zamyka, fokus wraca na burger.', 'Koszyk ma nazwę „Koszyk” i liczbę w nazwie dostępnej, ikony mają nazwy. Cele dotyku mają wysokość kontrolek z tokenów.'] }, 'breadcrumbs');
  // ---------- Nav dropdown: strona komponentu ----------
  /* dane przykładowe strony komponentu: dość pozycji, żeby Items (do 8) i Columns (do 4) miały co pokazać */
  const LIST_G = [GUIDE[0], { title: 'Inspiracje', items: [{ label: 'Zielony salon' }, { label: 'Balkon w mieście' }, { label: 'Rośliny do biura' }] }];
  const RICH_G = [CARE[0], { title: 'Usługi', items: [...CARE[1].items, { label: 'Dostawa', text: 'Kurier albo odbiór w salonie', icon: 'truck' }, { label: 'Pomoc', text: 'Odpowiadamy w ciągu dnia', icon: 'heart' }, { label: 'Prezenty', text: 'Bon i pakowanie', icon: 'star' }] }];
  const MEGA_G = [...GROUPS, { title: 'Kolekcje', items: [{ label: 'Nowości', text: 'Co tydzień nowe gatunki' }, { label: 'Bestsellery', text: 'Wybierane najczęściej' }] }];
  const NDD_DATA = { list: LIST_G, rich: RICH_G, mega: MEGA_G };
  const nddOf = (type, o = {}) => { const box = h('div', { class: 'ds-ndd-demo', 'data-type': type }, navDropdown({ type, groups: o.groups || NDD_DATA[type], items: o.items, columns: o.columns, titles: o.titles, desc: o.desc, footer: o.footer ? { label: 'Zobacz wszystko' } : null, slot: type === 'mega' && o.slot !== 'features' ? slotOf(o.slot ?? 'image') : null, features: type === 'mega' && o.slot === 'features' ? FEATURES : null, link: o.link })); return type === 'mega' ? D.fill(h('div', {}, box), 3) : box; };
  const RICH4 = [{ title: 'Pielęgnacja', items: [...CARE[0].items, CARE[1].items[0]] }];
  D.navDropdownDemo = (type = 'rich') => nddOf(type, type === 'rich' ? { groups: RICH4 } : {});
  /* warunek właściwości: bez Type (zagnieżdżony w nagłówku z mieszanką typów) właściwość dotyczy któregoś z linków, więc jest widoczna */
  const isT = (v, ...t) => !v.type || t.includes(v.type);
  const NDD_BASE = { type: 'rich', items: 5, columns: 3, titles: false, desc: true, footer: false, slot: 'image' };
  def({ id: 'nav-dropdown', name: 'Nav dropdown', level: 'Molecules', group: 'Nawigacja', uses: ['list-item', 'link', 'card', 'product-card'], summary: 'Zawartość rozwijanej pozycji nawigacji strony. Trzy rodzaje na tych samych danych: lista, lista z opisem oraz mega z kolumnami i slotem. Site header bierze je jako dropdowny swoich linków; menu otwierane przyciskiem menu to osobny komponent Site menu.',
    props: [seg('type', 'Type', ['list', 'rich', 'mega'], 'rich', 'variant', { nestedBy: { mega: MEGA_LINK } }),
      { key: 'items', label: 'Items', type: 'range', min: 3, max: 8, def: 5, g: 'part', when: (v) => isT(v, 'list', 'rich') },
      { key: 'columns', label: 'Columns', type: 'range', min: 1, max: 4, def: 3, g: 'part', when: (v) => isT(v, 'mega') },
      { key: 'titles', label: 'Group titles', type: 'bool', def: false, g: 'part', when: (v) => isT(v, 'list', 'rich') },
      { key: 'desc', label: 'Descriptions', type: 'bool', def: true, g: 'part', when: (v) => isT(v, 'rich', 'mega') },
      { key: 'footer', label: 'Footer link', type: 'bool', def: false, g: 'part', when: (v) => isT(v, 'list', 'rich', 'mega') },
      seg('slot', 'Slot', ['none', 'empty', 'image', 'promo', 'product', 'features'], 'image', 'part', { when: (v) => isT(v, 'mega') })],
    render: (p) => { const L = p.type === 'mega' ? nv(p, 'type', MEGA_LINK, 'mega') : null, link = L ? (it) => D.link({ label: it.label, size: L.size || 'lg', tone: L.tone === 'muted' ? 'muted' : null, icon: L.icon && L.icon !== 'none' ? L.icon : null, href: it.href || HREF }) : null;
      const opt = [p.type !== 'mega' ? `items: ${p.items}` : `columns: ${p.columns}`, (p.type === 'list' || p.type === 'rich') && p.titles ? 'titles: true' : '', (p.type === 'rich' || p.type === 'mega') && !p.desc ? 'desc: false' : '', p.footer ? "footer: { label: 'Zobacz wszystko', href }" : '', p.type === 'mega' && p.slot === 'features' ? 'features: () => [DSC.productCard({ … }), DSC.card({ … })]' : p.type === 'mega' && p.slot !== 'none' ? 'slot: () => DSC.card({ … })' : ''].filter(Boolean).map((x) => `\n  ${x},`).join('');
      return { el: nddOf(p.type, { ...p, link }), code: `DSC.navDropdown({\n  type: '${p.type}',\n  groups: [{ title: 'Pielęgnacja', items: [{ label: 'Nawozy', text: 'Do liści i do kwiatów', icon: 'sparkles', href }, …] }],${opt}\n})` }; },
    states: () => [['Lista: same nazwy', nddOf('list', NDD_BASE)], ['Lista z nagłówkami grup i linkiem na dole', nddOf('list', { ...NDD_BASE, items: 8, titles: true, footer: true })], ['Lista z opisem: ikona i linijka opisu', nddOf('rich', NDD_BASE)], ['Lista z opisem, ponad cztery pozycje: dwie kolumny', nddOf('rich', { ...NDD_BASE, items: 8 })], ['Mega: kolumny grup i slot', nddOf('mega', NDD_BASE)], ['Mega: cztery kolumny bez slotu i bez opisów', nddOf('mega', { ...NDD_BASE, columns: 4, slot: 'none', desc: false })], ['Mega z dwoma kaflami (features): kategorie po lewej, produkt i kolekcja obok siebie', nddOf('mega', { ...NDD_BASE, columns: 1, footer: true, slot: 'features' })]],
    anatomy: { parts: ['Lista: wiersze List item z jedną plamą hover; opcjonalnie nagłówki grup', 'Lista z opisem: List item z kafelkiem ikony, nazwą i linijką opisu; ponad cztery pozycje w dwóch kolumnach', 'Mega: kolumny grup z nagłówkiem i linkami Link (z opisem pod spodem) oraz slot po prawej na dowolny master, tu Card', 'Features (mega): dwa kafle obok siebie, tu Product card minimal i Card z obrazem; każda pozycja nagłówka może mieć inne', 'Link na dole (opcjonalnie): Link ze strzałką, oddzielony kreską', 'Powierzchnię, cień, ruch i motyw daje miejsce, w którym leży: w nagłówku pasek albo karta pod linkiem'], fig: () => nddOf('rich', NDD_BASE) },
    guide: ['Który rodzaj', ['', 'List', 'Rich', 'Mega'], [['Kiedy', 'Kilka prostych podstron, nazwy mówią same za siebie.', 'Kilka pozycji, które trzeba krótko wyjaśnić: usługi, produkty, rozwiązania.', 'Sklep i serwis z wieloma kategoriami w kilku grupach.'], ['Ile pozycji', '3 do 8.', '3 do 8, ponad cztery w dwóch kolumnach.', '1 do 4 grup po 2 do 6 linków.'], ['Przykład', 'Poradnik, O nas.', 'Pielęgnacja, Usługi.', 'Rośliny, Sklep.']],
      'Mieszanie w nagłówku', ['', 'Kiedy'], [['Jeden rodzaj dla wszystkich', 'Linki są podobnej wagi i mają podobnie dużo treści.'], ['Mieszanka', 'Jeden dział jest dużo większy (mega), a reszta to krótkie listy. Ruch zostaje jeden dla całego nagłówka, żeby panele nie zachowywały się każdy inaczej.']]],
    behaviour: ['Rodzaj zależy od ilości treści, nie od działu: te same dane można pokazać jako listę, listę z opisem albo mega. Cała nawigacja otwierana przyciskiem menu to Site menu.', 'Items ogranicza liczbę pozycji (po kolei przez grupy), Columns liczbę grup w mega. Group titles dzieli listę na grupy z podpisem, Descriptions włącza linijkę opisu, Footer link dodaje „Zobacz wszystko” na dole.', 'Lista i lista z opisem mają jedną plamę hover, która płynie od wiersza do wiersza (DSC.hoverTrail).', 'Ruch otwierania, miejsce i motyw ustala rodzic (Site header): dropdown pod linkiem.', 'Na telefonie lista, opis i mega wchodzą do Sheet jako kolejny poziom: mega jako jedna kolumna grup, bez slotu.', 'Features: dwa kafle obok siebie po prawej, lista kategorii (najlepiej jedna kolumna z „Zobacz wszystko”) po lewej. Kafle są inne dla każdej pozycji nagłówka, bo każda dostaje własne features.'],
    a11y: ['Pozycje to zwykłe linki w liście (ul), nie rola menu: Tab przechodzi po kolei, czytnik mówi „lista, 5 elementów”.', 'Grupy (mega i lista z nagłówkami) mają nagłówek połączony z listą przez aria-labelledby.', 'Kafelek ikony jest ozdobny (aria-hidden), nazwę niesie tekst linku, a opis jest częścią linku.'] }, 'site-header');

  // ---------- Site menu: strona komponentu ----------
  const SM_LINKS = NAV.map((l, i) => ({ label: l.label, href: HREF, text: SPLIT_CAP[i % SPLIT_CAP.length] }));
  const SM_BASE = { variant: 'fullscreen', state: 'open', links: 4, more: true, slot: 'icon' };
  /* podgląd: ramka strony z paskiem (marka i przycisk menu w rogu); menu otwiera się w ramce, panel rośnie z przycisku */
  const smStage = (p = {}) => {
    const q = { ...SM_BASE, ...p }, tb = D.iconButton({ icon: 'menu', label: 'Menu', variant: 'plain', size: 'md' });
    tb.setAttribute('aria-haspopup', 'dialog'); tb.setAttribute('aria-expanded', 'false');
    const bar = h('div', { class: 'ds-smenu-demo__bar' }, h('span', { class: 'ds-smenu__brand t-title-3' }, 'Zielnik'), tb);
    const frame = h('div', { class: 'ds-frame ds-smenu-demo', 'data-demo': '' }, h('div', { class: 'ds-smenu-demo__bg', 'aria-hidden': 'true' }, D.art(['waves', 'lilac'], 6)), bar);
    const m = siteMenu({ variant: q.variant, links: SM_LINKS.slice(0, +q.links), current: 0, brand: 'Zielnik', more: q.more ? SM_MORE : false, banner: q.variant !== 'panel' && q.slot === 'banner', slot: q.variant !== 'panel' && q.slot !== 'none' && q.slot !== 'banner' ? MENU_SLOT(q.slot) : null,
      onToggle: (on, x) => { tb.setAttribute('aria-expanded', String(on)); if (on && x.theme) tb.dataset.theme = x.theme; } });
    const go = (quiet) => m.open({ from: tb, quiet, host: frame, mount: bar, anchor: tb, triggers: [tb], onGone: () => delete tb.dataset.theme });
    tb.addEventListener('click', () => (m.isOpen ? m.close() : go(false)));
    if (q.state === 'open') { let n = 0; const run = () => { if (!frame.isConnected || !frame.offsetWidth || !view.style.height) { if (n++ < 90) requestAnimationFrame(run); return; } go(true); }; requestAnimationFrame(run); }
    /* jak w Site header: ramka ma szerokość strony na komputerze i jest pomniejszana do miejsca w podglądzie, więc wąska kolumna stanów nie łamie układu */
    const view = h('div', { class: 'ds-smenu-view' }, frame), fit = () => { const w = view.clientWidth, sc = Math.min(1, w / frame.offsetWidth); frame.style.setProperty('--s', String(sc)); view.style.height = frame.offsetHeight * sc + 'px'; };
    new ResizeObserver(fit).observe(view); requestAnimationFrame(fit); return view;
  };
  def({ id: 'site-menu', name: 'Site menu', level: 'Organisms', group: 'Nawigacja', uses: ['link', 'icon-button', 'card'], summary: 'Cała nawigacja strony otwierana przyciskiem menu. Trzy warianty jednej budowy: Fullscreen z wielką typografią i slotem, Panel, czyli karta w odwróconym tonie wyrastająca z przycisku w rogu, i Split, czyli pół ekranu w odwróconym tonie z banerem albo slotem, pod którym reszta strony się rozmywa. Site header bierze go jako swoje menu.',
    props: [seg('variant', 'Variant', ['fullscreen', 'panel', 'split'], 'fullscreen', 'variant'), seg('state', 'State', ['closed', 'open'], 'open', 'state'),
      { key: 'links', label: 'Links', type: 'range', min: 3, max: 6, def: 4, g: 'part' },
      { key: 'more', label: 'More group', type: 'bool', def: true, g: 'part' },
      seg('slot', 'Slot', ['none', 'banner', 'icon', 'empty', 'image', 'promo', 'product'], 'icon', 'part', { when: (v) => v.variant !== 'panel' })],
    render: (p) => ({ el: smStage(p), code: `const menu = DSC.siteMenu({\n  variant: '${p.variant}',\n  links: [{ label: 'Rośliny', href }, { label: 'Pielęgnacja', href }, …],${p.more ? '' : '\n  more: false,'}${p.variant !== 'panel' && p.slot === 'banner' ? '\n  banner: true,' : p.variant !== 'panel' && p.slot !== 'none' ? '\n  slot: () => DSC.card({ … }),' : ''}\n  onToggle: (open) => button.setAttribute('aria-expanded', open),\n})\nbutton.addEventListener('click', () => menu.open({ from: button${p.variant === 'panel' ? ', mount: bar, anchor: button' : ''} }))` }),
    states: () => [['Fullscreen otwarte: wielka typografia i slot', smStage()], ['Fullscreen otwarte bez slotu', smStage({ slot: 'none' })], ['Panel otwarty: karta wyrasta z przycisku menu', smStage({ variant: 'panel' })], ['Panel otwarty bez grupy „Więcej”', smStage({ variant: 'panel', more: false })], ['Split otwarty: pół ekranu w odwróconym tonie, baner wymienia zdjęcie przy najechaniu', smStage({ variant: 'split', slot: 'banner' })], ['Split otwarty ze slotem: Card zamiast banera', smStage({ variant: 'split', slot: 'promo' })], ['Fullscreen otwarte z banerem', smStage({ slot: 'banner' })], ['Zamknięte: sam przycisk menu', smStage({ state: 'closed' })]],
    anatomy: { parts: ['Warstwa: cały ekran (Fullscreen), karta w odwróconym tonie przy przycisku menu (Panel) albo pół ekranu z boku w odwróconym tonie, od góry do dołu, bez zaokrągleń, pod którym reszta strony przygasa i się rozmywa (Split)', 'Górny pasek (Fullscreen, Split): logo i Icon button „Zamknij menu”', 'Duże linki: nawigacja w roli Display 3 (Fullscreen; Split z numerem) albo Title 1 (Panel); bieżąca strona wygaszona', 'Grupa „Więcej”: mała grupa Link pod kreską (Panel) albo na dole (Fullscreen, Split)', 'Slot (Fullscreen, Split): baner ze zdjęciem i podpisem linku, na który wskazuje kursor albo fokus, albo jeden dowolny master, tu Card'], fig: () => smStage() },
    guide: ['Który wariant', ['', 'Fullscreen', 'Panel', 'Split'], [['Kiedy', 'Strona z mocnym zdjęciem (Hero): menu jest osobnym ekranem.', 'Mała strona, studio, portfolio: menu nie zasłania treści.', 'Strona, która chce pokazać każdy dział obrazem (marka, kolekcje).'], ['Ile linków', '3 do 6, wielka typografia.', '3 do 7, krótkie nazwy.', '3 do 6, każdy z podpisem i zdjęciem.'], ['Charakter', 'Spokojny, dużo miejsca, jeden element w slocie.', 'Lekki, w rogu, w odwróconym tonie.', 'Wizualny: baner zmienia się z kursorem, reszta strony w tle.']],
      'Site menu czy Nav dropdown', ['', 'Kiedy'], [['Site menu', 'Cała nawigacja pod jednym przyciskiem menu (Hero, Minimal, mała strona).'], ['Nav dropdown', 'Rozwinięcie jednego linku w pasku nawigacji (lista, lista z opisem, mega).']]],
    behaviour: ['Przycisk menu otwiera menu, a Escape, przycisk „Zamknij menu” albo wybór linku je zamykają; fokus wraca na przycisk menu.', 'Fullscreen wysuwa się z góry, a linki, slot i dolna grupa wchodzą kaskadą z lekkiego rozmycia. Najechany link odsuwa się w bok, pozostałe przygasają.', 'Panel wyrasta z przycisku menu w rogu, najpierw w bok, potem w dół, a treść wyłania się z rozmycia; zamyka się krótkim popem do rogu. Klik obok też go zamyka. Przyciski, przy których rośnie, zostają na wierzchu karty.', 'Split wjeżdża z boku na pół ekranu (na wąskim ekranie na całą szerokość) w tonie odwróconym do strony, a reszta strony przygasa i się rozmywa; klik w nią zamyka. Najechanie albo fokus na linku wymienia zdjęcie w banerze, które wyostrza się z rozmycia.', 'More group dodaje małą grupę linków pomocniczych, Links ustala liczbę dużych linków. Slot (Fullscreen, Split) to baner, który wymienia zdjęcie z linkiem, albo dowolny master.', 'Przy ograniczonym ruchu menu pojawia się i znika od razu, bez wysuwania i rozmycia.'],
    a11y: ['Fullscreen i Split to dialog z aria-modal i nazwą „Menu”: Tab krąży w jego środku, Escape zamyka, fokus wraca na przycisk menu.', 'Panel to dialog niemodalny: Escape, klik obok i wyjście fokusem poza kartę zamykają go.', 'Linki są w nav z nazwą „Menu główne”, bieżąca strona ma aria-current; numery i baner w Split są ozdobne (aria-hidden).', 'Przycisk menu ma aria-haspopup="dialog" i aria-expanded zgodne ze stanem menu.'] }, 'nav-dropdown');
  D.siteMenuStage = smStage;

})();
