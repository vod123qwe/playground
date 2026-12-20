/* Twill · Site footer: stopka publicznej strony i sklepu (Jarek 18.12: trzy warianty, Tone, opcjonalny znak marki, ruch jako wisienka per projekt).
   Classic: logo i kolumny linków (wzór Vercel). Bold: kolumny i wielki znak marki na całą szerokość (wzór Baseten). Visual: kadr ze zdjęciem, hasłem i akcją nad cichym paskiem linków.
   Składa się z masterów: Link, Button, Icon button, Text field, Menu, Accordion. Kolory, odstępy, pismo i ruch z tokenów. */
(function () {
  const D = DSC, { h, icon } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const HREF = '#/c/site-footer';
  let uid = 0;
  const COLS = [{ title: 'Sklep', items: ['Nowości', 'Bestsellery', 'Kolekcje', 'Bony podarunkowe'] }, { title: 'Pomoc', items: ['Dostawa', 'Zwroty', 'Płatności', 'Kontakt'] }, { title: 'Firma', items: ['O nas', 'Kariera', 'Prasa', 'Blog'] }, { title: 'Społeczność', items: ['Wydarzenia', 'Program poleceń', 'Recenzje'] }, { title: 'Dla firm', items: ['Zamówienia hurtowe', 'Współpraca', 'Partnerzy'] }];
  const LEGAL = ['Regulamin', 'Prywatność', 'Cookies'];
  const SOCIAL = ['Instagram', 'YouTube', 'LinkedIn'];
  const REGIONS = ['Polska · PLN', 'Deutschland · EUR', 'United Kingdom · GBP', 'España · EUR'];

  // o: { variant: 'classic' | 'bold' | 'visual', tone: 'default' | 'inverse', brand, tagline, logo: () => węzeł,
  //      (ton w kolorze marki wróci z kreatorem stylu: dziś akcent Twilla to czerń, więc pokrywa się z inverse)
  //      columns: [{ title, items: [label | { label, href }] }], newsletter: { title, text } | null, region: { value, options } | null, social: [label] | null,
  //      legal: [label], wordmark: true (Classic/Bold), motion: true (znak marki reaguje na kursor), visual: { title, action, media: () => węzeł }, onTop: () => {} }
  function siteFooter(o = {}) {
    const variant = ['bold', 'visual', 'inset'].includes(o.variant) ? o.variant : 'classic', id = 'sft' + ++uid, brand = o.brand || 'Twill';
    const tone = o.tone === 'inverse' ? 'inverse' : null;
    const root = h('footer', { class: 'ds-sfoot', 'data-variant': variant, 'data-tone': tone }), cols = (o.columns || COLS.slice(0, 4)).map((c) => ({ title: c.title, items: c.items.map((x) => (typeof x === 'string' ? { label: x } : x)) }));
    /* ton odwrócony do strony bierze motyw z miejsca, w którym stopka leży (jak karta Panel w Site menu) */
    const flip = () => { if (tone !== 'inverse') return; const th = ((root.parentElement && root.parentElement.closest('[data-theme]')) || document.documentElement).dataset.theme || ''; root.dataset.theme = /ark/.test(th) ? (/hc/.test(th) ? 'hcLight' : 'light') : (/hc/.test(th) ? 'hcDark' : 'dark'); };
    /* linki w kolumnach i na dole: podkreślenie tylko przy najechaniu i fokusie (Jarek 19.12), żeby gęsta lista nie była ciężka */
    const lk = (it, size = 'md') => D.link({ label: it.label, size, tone: 'muted', underline: 'hover', href: it.href || HREF });
    const logo = () => h('a', { class: 'ds-sfoot__logo', href: o.home || HREF, 'aria-label': `${brand}, strona główna` }, o.logo ? o.logo() : null, h('span', { class: 'ds-sfoot__word t-title-3' }, brand));

    /* kolumny linków: na szerokim ekranie siatka, na wąskim Accordion (jedna grupa otwarta naraz), linki prawne zostają na wierzchu */
    const grid = h('div', { class: 'ds-sfoot__cols' }, ...cols.map((c, k) => { const gid = `${id}-c${k}`; const ul = h('ul', { class: 'ds-sfoot__list', 'aria-labelledby': gid }, ...c.items.map((it) => h('li', {}, lk(it)))); return h('nav', { class: 'ds-sfoot__col', 'aria-labelledby': gid }, h('p', { class: 'ds-sfoot__ct t-label-3', id: gid }, c.title), ul); }));
    const acc = h('div', { class: 'ds-sfoot__acc' }, ...cols.map((c) => { const it = D.accordionItem({ title: c.title, content: h('ul', { class: 'ds-sfoot__list' }, ...c.items.map((x) => h('li', {}, lk(x)))), onToggle: (v) => { if (v) [...acc.children].forEach((n) => n !== it && n.isOpen && n.toggle(false)); } }); return it; }));

    /* newsletter: jedno pole i jeden przycisk; sukces zastępuje pole w tym samym miejscu */
    let news = null;
    if (o.newsletter) {
      const nl = o.newsletter, f = D.textField({ label: 'E-mail', placeholder: 'imie@firma.pl', inputType: 'email' }), inp = f.querySelector('input');
      const send = D.button({ label: nl.action || 'Zapisz się', variant: 'filled', submit: true });
      const form = h('form', { class: 'ds-sfoot__form', novalidate: '' }, f, send);
      const done = h('p', { class: 'ds-sfoot__done t-subhead', role: 'status' }), box = h('div', { class: 'ds-sfoot__nlbox' }, form);
      form.addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { f.say('error', 'Wpisz adres e-mail, np. imie@firma.pl'); inp.focus(); return; } f.say(null, ''); done.replaceChildren(icon('check'), h('span', {}, `Gotowe. Wysłaliśmy potwierdzenie na ${v}.`)); box.replaceChildren(done); if (!calm()) done.animate([{ opacity: 0, translate: '0 var(--space-3)', filter: 'blur(var(--blur-sm))' }, { opacity: 1, translate: '0 0', filter: 'blur(var(--blur-0))' }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.emphasized }); });
      news = h('div', { class: 'ds-sfoot__news' }, h('p', { class: 'ds-sfoot__nt t-title-3' }, nl.title || 'Nowości raz w miesiącu'), nl.text !== false ? h('p', { class: 'ds-sfoot__nx t-subhead' }, nl.text || 'Bez spamu, wypiszesz się jednym kliknięciem.') : null, box);
    }

    /* pasek na dole: prawa autorskie, linki prawne, region i język (Menu), social, „Do góry” */
    let region = null;
    if (o.region) { const opts = o.region.options || REGIONS; let cur = o.region.value || opts[0]; const b = D.button({ label: cur, icon: 'map-pin', end: 'chevron-down', variant: 'text', size: 'sm' }); b.setAttribute('aria-label', `Region i waluta: ${cur}`); region = D.menuButton(b, opts.map((x) => ({ label: x, name: id + 'r', value: x, selected: x === cur, onPick: () => { cur = x; b.setLabel(x); b.setAttribute('aria-label', `Region i waluta: ${x}`); } })), { title: 'Region i waluta' }); }
    const top = D.iconButton({ icon: 'arrow-up', label: 'Do góry', variant: 'plain', size: 'sm' });
    top.addEventListener('click', () => { if (o.onTop) return o.onTop(); const sc = o.scroller || window; sc.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); });
    const legal = h('ul', { class: 'ds-sfoot__legal' }, ...(o.legal || LEGAL).map((x) => h('li', {}, D.link({ label: x, size: 'sm', tone: 'muted', underline: 'hover', href: HREF }))));
    const social = o.social ? h('ul', { class: 'ds-sfoot__social', 'aria-label': 'Media społecznościowe' }, ...o.social.map((x) => h('li', {}, D.link({ label: x, size: 'sm', tone: 'muted', underline: 'hover', href: HREF, external: true })))) : null;
    const bottom = h('div', { class: 'ds-sfoot__bottom' }, h('p', { class: 'ds-sfoot__copy t-label-3' }, `© ${new Date().getFullYear()} ${brand}`), legal, h('div', { class: 'ds-sfoot__tools' }, social, region, top));

    /* wielki znak marki (Bold, opcjonalnie Classic): słowo na całą szerokość; z Motion litery pod kursorem lekko się unoszą (wisienka, do wyłączenia) */
    let wm = null;
    if (variant === 'bold' || (variant === 'classic' && o.wordmark)) {
      const word = h('span', { class: 'ds-sfoot__wmw' }, ...[...brand].map((ch, i) => h('span', { class: 'ds-sfoot__ch', style: `--i:${i}` }, ch)));
      wm = h('div', { class: 'ds-sfoot__wm', 'aria-hidden': 'true', 'data-motion': o.motion !== false ? '' : null }, word);
      /* rozmiar: słowo mierzone w skali bazowej i dopasowane do szerokości stopki */
      const fit = () => { if (!wm.isConnected || !wm.clientWidth) return; word.style.removeProperty('--wm'); const w = word.scrollWidth; if (w) word.style.setProperty('--wm', (wm.clientWidth / w).toFixed(4)); };
      new ResizeObserver(fit).observe(wm); requestAnimationFrame(fit);
      if (o.motion !== false) {
        let raf = 0, px = null;
        const lift = () => { raf = 0; const chs = [...word.children]; chs.forEach((c) => { if (px === null) { c.style.removeProperty('--lift'); return; } const r = c.getBoundingClientRect(), d = Math.abs(px - (r.left + r.width / 2)) / (r.width * 1.6); c.style.setProperty('--lift', Math.max(0, 1 - d).toFixed(3)); }); };
        wm.addEventListener('pointermove', (e) => { if (calm() || e.pointerType !== 'mouse') return; px = e.clientX; raf = raf || requestAnimationFrame(lift); });
        wm.addEventListener('pointerleave', () => { px = null; raf = raf || requestAnimationFrame(lift); });
      }
    }

    /* Visual: kadr ze zdjęciem (slot), hasło i akcja; kolumny schodzą do jednego cichego rzędu linków */
    let hero = null;
    if (variant === 'visual') {
      const v = o.visual || {}, media = v.media ? v.media() : D.art(['waves', 'mint'], 6);
      hero = h('div', { class: 'ds-sfoot__hero' }, h('div', { class: 'ds-sfoot__media', 'aria-hidden': 'true' }, media), h('div', { class: 'ds-sfoot__ht' }, h('p', { class: 'ds-sfoot__h t-display-3' }, v.title || 'Zostańmy w kontakcie'), v.action !== false ? D.button({ label: v.action || 'Napisz do nas', variant: 'filled', icon: 'mail', href: HREF }) : null));
    }
    const flat = variant === 'visual' ? h('ul', { class: 'ds-sfoot__flat' }, ...cols.flatMap((c) => c.items.slice(0, 2)).map((it) => h('li', {}, lk(it)))) : null;
    const head = variant !== 'visual' ? h('div', { class: 'ds-sfoot__head' }, h('div', { class: 'ds-sfoot__brand' }, logo(), o.tagline !== false ? h('p', { class: 'ds-sfoot__tag t-subhead' }, o.tagline || 'Rzeczy do domu, robione z namysłem.') : null), news) : null;
    /* Inset (wzór od Jarka 19.12, rozstrzelony): stopka jako wcięta karta na tle strony; wyśrodkowany newsletter z dużym zdaniem, niżej kontakt i linki rozdzielone pionową kreską, na dole pasek.
       Opcjonalne tło w dolnej części wygasza się ku górze: miejsce na wzór, zdjęcie, a później efekt albo shader */
    const insetMain = () => {
      const nl = o.newsletter; let top = null;
      if (nl) {
        const f = D.textField({ label: 'E-mail', placeholder: 'imie@firma.pl', inputType: 'email' }), inp = f.querySelector('input');
        const go = D.iconButton({ icon: 'arrow-right', label: nl.action || 'Zapisz się', variant: 'filled', size: 'lg' }); go.type = 'submit';
        const agree = D.checkbox({ label: 'Zgadzam się na wiadomości. Szczegóły w polityce prywatności.' });
        const form = h('form', { class: 'ds-sfoot__iform', novalidate: '' }, h('div', { class: 'ds-sfoot__ifield' }, f, go), agree);
        const ok = h('p', { class: 'ds-sfoot__done t-subhead', role: 'status' });
        form.addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { f.say('error', 'Wpisz adres e-mail, np. imie@firma.pl'); inp.focus(); return; } f.say(null, ''); ok.replaceChildren(icon('check'), h('span', {}, `Gotowe. Wysłaliśmy potwierdzenie na ${v}.`)); form.replaceWith(ok); });
        top = h('div', { class: 'ds-sfoot__ihead' }, h('p', { class: 'ds-sfoot__eyebrow t-label-3' }, nl.eyebrow || 'Dołącz do nas'), h('p', { class: 'ds-sfoot__big t-title-1' }, nl.title || 'Nowe kolekcje, historie z pracowni i zaproszenia na wydarzenia. Raz w miesiącu, bez spamu.'), form);
      }
      const c = o.contact || { name: brand, lines: ['ul. Długa 8', '31-147 Kraków'], email: 'kontakt@marka.pl', phone: '+48 12 345 67 89' };
      const contact = h('div', { class: 'ds-sfoot__contact' }, h('address', { class: 'ds-sfoot__addr t-subhead' }, logo(), h('span', {}, c.lines.join(', '))), h('p', { class: 'ds-sfoot__reach t-subhead' }, D.link({ label: c.email, tone: 'muted', underline: 'hover', href: 'mailto:' + c.email }), h('span', {}, c.phone)), social);
      const list = h('ul', { class: 'ds-sfoot__list ds-sfoot__ilist' }, ...cols.flatMap((x) => x.items).slice(0, 10).map((it) => h('li', {}, lk(it))));
      if (D.hoverTrail) D.hoverTrail(list, '.ds-link');
      const back = o.backdrop ? h('div', { class: 'ds-sfoot__back', 'aria-hidden': 'true' }, o.backdrop === true ? D.art(['waves', 'lilac'], 6) : o.backdrop()) : null;
      return h('div', { class: 'ds-sfoot__in' }, back, top, h('div', { class: 'ds-sfoot__imid' }, contact, list), bottom);
    };
    const main = variant === 'inset' ? insetMain() : h('div', { class: 'ds-sfoot__in' }, hero, head, variant !== 'visual' ? grid : null, variant !== 'visual' ? acc : null, flat, variant === 'visual' && news ? news : null, wm, bottom);
    root.append(main);

    /* wąska stopka (telefon, wąska kolumna): kolumny zamieniają się w Accordion */
    const narrow = () => { const pc = parseFloat(getComputedStyle(root).getPropertyValue('--size-pop-col')) || 320; root.toggleAttribute('data-narrow', root.clientWidth < pc * 2.25); };
    new ResizeObserver(() => { narrow(); flip(); }).observe(root); requestAnimationFrame(() => { narrow(); flip(); });
    root.flip = flip;
    /* hover: jedna plama płynie od linku do linku w kolumnie (DSC.hoverTrail) */
    if (D.hoverTrail) root.querySelectorAll('.ds-sfoot__col .ds-sfoot__list').forEach((ul) => D.hoverTrail(ul, '.ds-link'));
    return root;
  }

  // ---------- strona komponentu ----------
  const BASE = { form: 'desktop', variant: 'classic', tone: 'default', mark: true, backdrop: true, columns: 4, newsletter: true, region: true, social: true, wordmark: false, motion: true };
  /* sygnet marki (Jarek 19.12: stopka to najłatwiejsze miejsce na trochę brandingu); w podglądzie znak Twilla, projekt wstawia swój */
  const MARK = () => h('img', { class: 'ds-sfoot__mark', src: (document.querySelector('link[rel=icon]') || {}).href || 'assets/twill-mark.svg', alt: '' });
  const optsOf = (p) => ({ variant: p.variant, tone: p.tone, brand: 'Twill', logo: p.mark ? MARK : null, columns: COLS.slice(0, +p.columns), newsletter: p.newsletter ? {} : null, region: p.region ? {} : null, social: p.social ? SOCIAL : null, wordmark: p.wordmark, motion: p.motion, backdrop: p.variant === 'inset' && p.backdrop });
  /* podgląd: pasek strony nad stopką, stopka w całości; na komputerze ramka ma szerokość strony i jest pomniejszana do miejsca (jak Site header); „Do góry” wraca na początek podglądu */
  const stage = (p = {}) => {
    const q = { ...BASE, ...p }, sc = h('div', { class: 'ds-sfoot-demo__s' }), frame = h('div', { class: 'ds-frame ds-sfoot-demo', 'data-form': q.form, 'data-demo': '' }, sc);
    sc.append(h('div', { class: 'ds-sfoot-demo__page', 'aria-hidden': 'true' }), siteFooter({ ...optsOf(q), onTop: () => frame.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }) }));
    if (q.form === 'mobile') return frame;
    const view = h('div', { class: 'ds-sfoot-view' }, frame), fit = () => { const w = view.clientWidth, s = Math.min(1, w / frame.offsetWidth); frame.style.setProperty('--s', String(s)); view.style.height = frame.offsetHeight * s + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(view); ro.observe(frame); requestAnimationFrame(fit); return view;
  };
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  def({ id: 'site-footer', name: 'Site footer', level: 'Organisms', group: 'Nawigacja', uses: ['link', 'button', 'icon-button', 'text-field', 'checkbox', 'menu', 'accordion'], summary: 'Stopka publicznej strony i sklepu: kolumny linków, newsletter, region i waluta, linki prawne. Cztery warianty: Classic (kolumny), Bold (kolumny i wielki znak marki na całą szerokość), Visual (kadr ze zdjęciem, hasłem i akcją) i Inset (wcięta karta z newsletterem na środku). Ton: zwykły albo odwrócony do strony (ciemna stopka na jasnej stronie).',
    props: [seg('form', 'Form', ['desktop', 'mobile'], 'desktop', 'variant'), seg('variant', 'Variant', ['classic', 'bold', 'visual', 'inset'], 'classic', 'variant'), seg('tone', 'Tone', ['default', 'inverse'], 'default', 'variant'),
      { key: 'mark', label: 'Mark', type: 'bool', def: true, g: 'part', when: (v) => v.variant !== 'visual' },
      { key: 'columns', label: 'Columns', type: 'range', min: 2, max: 5, def: 4, g: 'part' },
      { key: 'newsletter', label: 'Newsletter', type: 'bool', def: true, g: 'part' },
      { key: 'region', label: 'Region', type: 'bool', def: true, g: 'part' },
      { key: 'social', label: 'Social', type: 'bool', def: true, g: 'part' },
      { key: 'wordmark', label: 'Wordmark', type: 'bool', def: false, g: 'part', when: (v) => v.variant === 'classic' },
      { key: 'backdrop', label: 'Backdrop', type: 'bool', def: true, g: 'part', when: (v) => v.variant === 'inset' },
      { key: 'motion', label: 'Wordmark motion', type: 'bool', def: true, g: 'behavior', when: (v) => v.variant === 'bold' || (v.variant === 'classic' && v.wordmark) }],
    render: (p) => ({ el: stage(p), code: `const footer = DSC.siteFooter({\n  variant: '${p.variant}',${p.tone !== 'default' ? ` tone: '${p.tone}',` : ''} brand: 'Twill',${p.mark ? " logo: () => sygnet marki (svg)," : ''}\n  columns: [{ title: 'Sklep', items: ['Nowości', 'Bestsellery', …] }, …],${p.newsletter ? "\n  newsletter: { title: 'Nowości raz w miesiącu' }," : ''}${p.region ? "\n  region: { options: ['Polska · PLN', …] }," : ''}${p.social ? "\n  social: ['Instagram', 'YouTube', 'LinkedIn']," : ''}${p.variant === 'classic' && p.wordmark ? '\n  wordmark: true,' : ''}${(p.variant === 'bold' || (p.variant === 'classic' && p.wordmark)) && !p.motion ? '\n  motion: false,' : ''}${p.variant === 'visual' ? "\n  visual: { title: 'Zostańmy w kontakcie', action: 'Napisz do nas', media: () => DSC.image({ … }) }," : ''}\n})` }),
    states: () => [['Classic: logo, newsletter i kolumny', stage()], ['Classic w tonie odwróconym (ciemna na jasnej stronie)', stage({ tone: 'inverse' })], ['Bold: wielki znak marki, litery reagują na kursor', stage({ variant: 'bold', tone: 'inverse' })], ['Visual: kadr ze zdjęciem, hasło i akcja', stage({ variant: 'visual' })], ['Inset: wcięta karta, newsletter na środku, wygaszane tło', stage({ variant: 'inset', tone: 'inverse' })], ['Inset jasny, bez tła', stage({ variant: 'inset', backdrop: false })], ['Classic bez newslettera, dwie kolumny', stage({ columns: 2, newsletter: false })], ['Telefon: kolumny jako Accordion', stage({ form: 'mobile' })], ['Telefon: Bold w tonie odwróconym', stage({ form: 'mobile', variant: 'bold', tone: 'inverse' })]],
    anatomy: { parts: ['Marka: logo (link do strony głównej) z opcjonalnym sygnetem w slocie i krótkie hasło', 'Newsletter: Text field i Button w jednym formularzu; sukces zastępuje pole w tym samym miejscu', 'Kolumny: grupy linków Link z nagłówkiem (nav z etykietą); na wąskim ekranie Accordion, jedna grupa otwarta naraz', 'Wielki znak marki (Bold, opcjonalnie Classic): nazwa na całą szerokość stopki, ozdobna', 'Kadr (Visual): zdjęcie w slocie, hasło i Button akcji', 'Inset: karta wcięta w tło strony; nad nią zdanie i newsletter (Text field, Icon button ze strzałką, Checkbox zgody), niżej kontakt i lista linków rozdzielone kreską; opcjonalne tło wygaszane ku górze', 'Pasek na dole: prawa autorskie, linki prawne (Link), media społecznościowe (Link), region i waluta (Button z Menu), Icon button „Do góry”'], fig: () => stage() },
    guide: ['Który wariant', ['', 'Classic', 'Bold', 'Visual', 'Inset'], [['Kiedy', 'Sklep i serwis z wieloma działami: porządek przede wszystkim.', 'Marka, która chce się pożegnać charakterem, a ma też sporo linków.', 'Marka z mocną fotografią i jedną główną akcją (kontakt, zapis, wizyta).', 'Mała marka, miejsce, studio: zapis do newslettera i kontakt są najważniejsze.'], ['Linki', '2 do 5 kolumn.', '2 do 5 kolumn.', 'Jeden cichy rząd najważniejszych linków.', 'Jedna lista do 10 linków obok kontaktu.'], ['Charakter', 'Spokojna, uporządkowana.', 'Wielkie słowo jako zwieńczenie strony.', 'Kadr jak z filmu, reszta cicha.', 'Karta wcięta w tło strony, wszystko na środku, dużo powietrza.']],
      'Ton', ['', 'Kiedy'], [['Default', 'Stopka w tym samym tonie co strona, oddzielona kreską.'], ['Inverse', 'Mocne zamknięcie strony: ciemna stopka na jasnej stronie, jasna na ciemnej.']]],
    behaviour: ['Na wąskim ekranie (telefon, wąska kolumna) kolumny zamieniają się w Accordion z jedną grupą otwartą naraz; linki prawne, region i „Do góry” zostają na wierzchu.', 'Newsletter sprawdza adres przy wysłaniu: zły adres pokazuje komunikat pod polem, dobry zastępuje formularz potwierdzeniem w tym samym miejscu.', 'Region i waluta otwierają Menu z listą; wybór zmienia napis na przycisku.', '„Do góry” płynnie przewija stronę na początek (przy ograniczonym ruchu skacze od razu).', 'Wielki znak marki zawsze wypełnia szerokość stopki. Z Wordmark motion litery pod kursorem lekko się unoszą i opadają, gdy kursor odejdzie; to wisienka do dopasowania w projekcie, przy ograniczonym ruchu i na dotyku jej nie ma.', 'Linki w kolumnie mają jedną plamę hover, która płynie od linku do linku (DSC.hoverTrail).'],
    a11y: ['Stopka to element footer (rola contentinfo). Każda kolumna to nav z etykietą z nagłówka kolumny.', 'Wielki znak marki jest ozdobny (aria-hidden), nazwę niesie logo z etykietą „strona główna”.', 'Pole newslettera ma etykietę „E-mail”, a błąd i potwierdzenie są ogłaszane (komunikat pola, rola status).', 'Przycisk regionu ma nazwę z bieżącym wyborem i otwiera Menu; „Do góry” ma nazwę. Linki do mediów społecznościowych otwierają się w nowej karcie i mają ikonę, która to pokazuje.'] }, 'site-menu');
  Object.assign(D, { siteFooter, siteFooterStage: stage });
})();
