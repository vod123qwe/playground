/* Twill · sekcje landingowe (Jarek 21.12: „co możemy wpleść bardziej brandowego”, wszystko między nagłówkiem a stopką).
   Hero, wersja 2 (Jarek 21.12: „w tej formie hero jest bardzo ubogie”): nie jeden układ, tylko kompozycje z warstwą detali, na bazie pakietu docs/research/inspiracje/hero.
   Composition: type (sam napis), poster (zdjęcie nachodzi na ogromny napis: Superpower, Analogue), wordmark (znak marki na całą szerokość na zdjęciu, pod nim pasek miniatur: Freshman, „re_”),
   collage (napis z naklejką i rozrzuconymi zdjęciami: Truck'N Roll), split (napis i zdjęcie z pływającą kartą opinii: Oryzo, Squarespace, Circle).
   Detale do włączania: podpisy w rogach (meta), pasek miniatur (ribbon), naklejka obracana przewijaniem (sticker), zdjęcie w linii tekstu, zajawka następnej sekcji (peek), paralaksa zdjęć. */
(function () {
  const D = DSC, { h, icon } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const COMP = ['type', 'poster', 'wordmark', 'collage', 'split'];
  /* krok wejścia słów i siła paralaksy: rytm i proporcje, nie decyzje projektowe (stałe z komentarzem, jak STEP w Gallery) */
  const WSTEP = 70, PAR = 0.12, SPIN = 0.18;
  let uid = 0;

  // ---------- Hero ----------
  // o: { composition: 'type' | 'poster' | 'wordmark' | 'collage' | 'split', title, eyebrow, text, actions: [{ label, variant, href, icon }],
  //      media: [{ src, alt }] (zdjęcia kompozycji: poster 1, wordmark 1 tło, collage 3, split 1), wordmark (napis znaku, domyślnie title), inline: { src, alt } (zdjęcie w linii tekstu), at (po którym słowie),
  //      meta: [lewy górny, prawy górny, lewy dolny, prawy dolny] (krótkie podpisy w rogach), ribbon: [{ src, label }] (pasek miniatur) albo ['Marka', …] (rząd logotypów),
  //      sticker: 'tekst w kółko' (okrągła naklejka obracana przewijaniem), rating: { value, count } (karta opinii w split), peek: () => węzeł (type: następna sekcja spod zgięcia),
  //      align: 'start' | 'center' (type), size: 'lg' | 'xl' (type), reveal (wejście słów, domyślnie tak), parallax (zdjęcia przy przewijaniu, domyślnie tak), level (poziom nagłówka) }
  function hero(o = {}) {
    const comp = COMP.includes(o.composition) ? o.composition : 'type', media = o.media || [], id = 'hero' + ++uid;
    /* polskie sierotki: jednoliterowe słowo (z, w, i, a, o, u) jedzie do następnej linii razem z kolejnym słowem */
    const raw = String(o.title || '').split(/\s+/).filter(Boolean), words = raw.reduce((acc, w) => { const last = acc[acc.length - 1]; if (last !== undefined && /^\p{L}$/u.test(last)) acc[acc.length - 1] = last + '\u00a0' + w; else acc.push(w); return acc; }, []);
    const at = Math.min(words.length - 1, o.at ?? 1), img = (m, ratio = 'auto', radius = 'lg') => D.image({ src: m.src, alt: m.alt || '', decorative: !m.alt, ratio, radius });
    const pic = o.inline && (comp === 'type' || comp === 'collage') ? h('span', { class: 'ds-hero__pic' }, img(o.inline, 'auto', 'xl')) : null;
    /* każde słowo w swojej masce: przy wejściu wyjeżdża od dołu; czytnik dostaje cały tytuł jednym tekstem */
    const parts = []; words.forEach((w, i) => { parts.push(h('span', { class: 'ds-hero__w', 'aria-hidden': 'true', style: `--i:${i}` }, h('span', {}, w))); if (pic && i === at) parts.push(pic); });
    const title = h('h' + (o.level || 1), { class: 'ds-hero__t', 'aria-label': raw.join(' ') }, ...parts);
    const eyebrow = o.eyebrow ? h('p', { class: 'ds-hero__e' }, o.eyebrow) : null, text = o.text ? h('p', { class: 'ds-hero__x' }, o.text) : null;
    const acts = (o.actions || []).length ? h('div', { class: 'ds-hero__a' }, ...o.actions.map((a, i) => D.button({ label: a.label, variant: a.variant || (i ? 'outline' : 'filled'), href: a.href, icon: a.icon, size: comp === 'type' ? 'lg' : 'md' }))) : null;
    const meta = (o.meta || []).some(Boolean) ? ['tl', 'tr', 'bl', 'br'].map((k, i) => (o.meta[i] ? h('span', { class: 'ds-hero__m', 'data-at': k }, o.meta[i]) : null)).filter(Boolean) : [];
    /* pasek: miniatury z podpisem (jak Freshman) albo sam rząd nazw marek (jak Wix) */
    const ribbon = (o.ribbon || []).length ? h('div', { class: 'ds-hero__rib', 'data-kind': typeof o.ribbon[0] === 'string' ? 'logos' : 'thumbs' }, ...o.ribbon.map((r) => (typeof r === 'string' ? h('span', { class: 'ds-hero__logo' }, r) : h('figure', { class: 'ds-hero__th' }, img(r, '16:9', 'sm'), h('figcaption', {}, r.label))))) : null;
    /* naklejka: tekst po okręgu (SVG textPath), obraca się z przewijaniem zamiast w kółko na czas */
    const sticker = o.sticker ? h('span', { class: 'ds-hero__st', 'aria-hidden': 'true' }) : null;
    if (sticker) sticker.innerHTML = `<svg viewBox="0 0 120 120" focusable="false"><defs><path id="${id}-c" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0"/></defs><text><textPath href="#${id}-c" textLength="285">${String(o.sticker).replace(/[<&]/g, '')}</textPath></text></svg>`;
    if (sticker) sticker.append(icon('sparkles'));
    const photo = (m, cls) => (m ? h('div', { class: 'ds-hero__ph ' + (cls || ''), 'data-par': '' }, img(m, 'auto', comp === 'poster' ? 'md' : 'lg')) : null);
    let inner;
    if (comp === 'poster') inner = [h('div', { class: 'ds-hero__stage' }, title, photo(media[0]), ...meta), h('div', { class: 'ds-hero__foot' }, h('div', {}, eyebrow, text), acts)];
    else if (comp === 'wordmark') { const wm = h('p', { class: 'ds-hero__wm', 'aria-hidden': 'true' }, o.wordmark || raw.join(' '));
      inner = [h('div', { class: 'ds-hero__bg', 'data-par': '' }, media[0] ? img(media[0], 'auto', 'none') : null), h('div', { class: 'ds-hero__top' }, eyebrow, title, text, acts), ...meta, wm, ribbon]; }
    else if (comp === 'collage') inner = [h('div', { class: 'ds-hero__col' }, sticker, eyebrow, text, acts), h('div', { class: 'ds-hero__main' }, title, h('div', { class: 'ds-hero__pile' }, ...media.slice(0, 3).map((m, i) => photo(m, 'ds-hero__ph--' + i)))), ...meta];
    else if (comp === 'split') inner = [h('div', { class: 'ds-hero__col' }, eyebrow, title, text, acts, ribbon), h('div', { class: 'ds-hero__vis' }, photo(media[0]), o.rating ? h('div', { class: 'ds-hero__card' }, D.rating({ value: o.rating.value, count: o.rating.count, size: 'sm' }), h('span', {}, o.rating.note || 'średnia z opinii klientów')) : null, sticker), ...meta];
    else inner = [h('div', { class: 'ds-hero__b' }, eyebrow, title, text, acts), ...meta, ribbon, o.peek ? h('div', { class: 'ds-hero__peek' }, o.peek()) : null];
    const root = h('section', { class: 'ds-hero', 'data-comp': comp, 'data-align': comp === 'type' && o.align === 'center' ? 'center' : null, 'data-size': comp === 'type' && o.size === 'lg' ? 'lg' : null, 'data-peek': comp === 'type' && o.peek ? '' : null }, ...inner.filter(Boolean));
    /* wordmark: napis znaku dopasowany do szerokości sekcji (mierzony raz na 100 px, potem skalowany) */
    if (comp === 'wordmark') { const wm = root.querySelector('.ds-hero__wm'), fit = () => { const W = root.clientWidth; if (!W) return; wm.style.fontSize = '100px'; const k = W / Math.max(1, wm.scrollWidth); const fs = Math.floor(100 * k * 0.98); wm.style.fontSize = fs + 'px'; wm.style.lineHeight = Math.round(fs * 0.8) + 'px'; }; new ResizeObserver(fit).observe(root); if (D.onFonts) D.onFonts(fit); }
    /* wejście: słowa wyjeżdżają po kolei, zdjęcia odsłaniają się od dołu, raz przy pierwszym wjeździe na ekran */
    if (o.reveal !== false && !calm()) { root.setAttribute('data-reveal', ''); root.style.setProperty('--wstep', WSTEP + 'ms');
      new IntersectionObserver(([e], ob) => { if (!e.isIntersecting) return; root.setAttribute('data-in', ''); ob.disconnect(); }, { threshold: 0.2 }).observe(root); }
    /* paralaksa i naklejka: zdjęcia jadą wolniej niż strona, naklejka obraca się z przewijaniem; liczone od położenia sekcji w jej przewijanym rodzicu */
    const movers = [...root.querySelectorAll('[data-par]')];
    if ((o.parallax !== false && movers.length) || sticker) { let raf = 0;
      const tick = () => { raf = 0; if (calm()) return; const r = root.getBoundingClientRect(), d = r.top + r.height / 2 - innerHeight / 2;
        if (o.parallax !== false) movers.forEach((m, i) => { m.style.translate = `0 ${(-d * PAR * (1 + (i % 3) * 0.35)).toFixed(1)}px`; }); if (sticker) sticker.style.rotate = (-d * SPIN).toFixed(1) + 'deg'; };
      const on = () => { if (!root.isConnected) return; if (!raf) raf = requestAnimationFrame(tick); };
      document.addEventListener('scroll', on, { capture: true, passive: true }); requestAnimationFrame(tick); }
    return root;
  }
  Object.assign(D, { hero });

  // ---------- dokumentacja ----------
  const TITLE = 'Rośliny, które zostają z tobą na lata', PICS = () => D.mediaItems(12);
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  const BASE = { composition: 'poster', align: 'start', size: 'xl', title: TITLE, eyebrow: 'Pracownia zieleni Zielnik', text: true, actions: true, meta: true, ribbon: true, sticker: true, inline: false, peek: false, reveal: true, parallax: true };
  const peekOf = () => D.showcase({ items: D.mediaItems(6).map((m) => ({ ...m, title: m.alt })), arrangement: 'row', captions: false, start: 2, label: 'Projekty' });
  const make = (p = {}) => { const q = { ...BASE, ...p }, m = PICS(), c = q.composition;
    return hero({ composition: c, title: c === 'poster' ? 'Zieleń na lata' : c === 'wordmark' ? 'Projektujemy zieleń do mieszkań i biur' : q.title, wordmark: 'Zielnik', eyebrow: q.eyebrow || null,
      text: q.text ? 'Dobieramy rośliny do światła, sadzimy je i zostajemy w kontakcie po sadzeniu.' : null, actions: q.actions ? [{ label: 'Umów konsultację' }, { label: 'Zobacz realizacje' }] : null,
      media: c === 'collage' ? [m[0], m[3], m[7]] : c === 'wordmark' ? [m[5]] : [m[2]], inline: q.inline ? m[4] : null,
      meta: q.meta ? ['Kraków, od 2014', 'Nr 01 / Wiosna', 'Rośliny · Projekty · Opieka', 'Przewiń ↓'] : null,
      ribbon: q.ribbon ? (c === 'wordmark' ? [m[0], m[3], m[6], m[9]].map((x, i) => ({ ...x, label: ['Biuro Wola', 'Kawiarnia Kazimierz', 'Loft Zabłocie', 'Hotel Stare Miasto'][i] })) : ['Allegro', 'Pracownia Ola', 'Hotel Pod Różą', 'Kawa i Las', 'Biuro Wola']) : null,
      sticker: q.sticker ? 'ZIELNIK · PRACOWNIA ZIELENI · OD 2014 · ' : null, rating: { value: 4.9, count: 2300 }, peek: q.peek ? peekOf : null, align: q.align, size: q.size, reveal: q.reveal, parallax: q.parallax }); };
  /* ramka udaje ekran: widać zgięcie, paralaksę i zajawkę następnej sekcji */
  const screen = (el) => { const f = D.fill(h('div', { class: 'ds-hero-screen', tabindex: '0', 'aria-label': 'Podgląd ekranu: przewiń' }, el, h('div', { class: 'ds-hero-screen__after' }, 'Dalsza część strony')), 3); f.style.maxWidth = 'none'; return f; };
  const isC = (...k) => (v) => k.includes(v.composition);
  def({ id: 'hero', name: 'Hero', level: 'Organisms', group: 'Treść i dane', uses: ['button', 'image', 'rating', 'showcase'], summary: 'Otwarcie strony tuż pod nagłówkiem, w którym marka robi pierwsze wrażenie. Pięć kompozycji (sam napis, plakat, znak marki na zdjęciu, kolaż, napis ze zdjęciem) i warstwa detali: podpisy w rogach, pasek miniatur albo logotypów, naklejka obracana przewijaniem, paralaksa.',
    props: [seg('composition', 'Composition', COMP, 'poster', 'variant'), seg('align', 'Align', ['start', 'center'], 'start', 'variant', { when: isC('type') }), seg('size', 'Size', ['lg', 'xl'], 'xl', 'variant', { when: isC('type') }),
      { key: 'title', label: 'Title', type: 'text', def: TITLE, g: 'part', when: isC('type', 'collage', 'split') }, { key: 'eyebrow', label: 'Eyebrow', type: 'text', opt: true, def: 'Pracownia zieleni Zielnik', sample: 'Pracownia zieleni Zielnik', g: 'part' },
      { key: 'text', label: 'Text', type: 'bool', def: true, g: 'part' }, { key: 'actions', label: 'Actions', type: 'bool', def: true, g: 'part' },
      { key: 'meta', label: 'Corner notes', type: 'bool', def: true, g: 'part' }, { key: 'ribbon', label: 'Ribbon', type: 'bool', def: true, g: 'part', when: isC('type', 'wordmark', 'split') },
      { key: 'sticker', label: 'Sticker', type: 'bool', def: true, g: 'part', when: isC('collage', 'split') }, { key: 'inline', label: 'Inline image', type: 'bool', def: false, g: 'part', when: isC('type', 'collage') },
      { key: 'peek', label: 'Peek', type: 'bool', def: false, g: 'part', when: isC('type') },
      { key: 'reveal', label: 'Reveal', type: 'bool', def: true, g: 'behavior' }, { key: 'parallax', label: 'Parallax', type: 'bool', def: true, g: 'behavior', when: isC('poster', 'wordmark', 'collage', 'split') }],
    render: (p) => ({ el: screen(make(p)), code: `DSC.hero({\n  composition: '${p.composition}',\n  title: '…',${p.eyebrow ? `\n  eyebrow: '${p.eyebrow}',` : ''}${p.text ? "\n  text: '…'," : ''}${p.actions ? "\n  actions: [{ label: 'Umów konsultację' }, { label: 'Zobacz realizacje' }]," : ''}${p.composition !== 'type' ? '\n  media: [{ src, alt }, …],' : ''}${p.composition === 'wordmark' ? "\n  wordmark: 'Zielnik'," : ''}${p.meta ? "\n  meta: ['Kraków, od 2014', 'Nr 01 / Wiosna', '…', 'Przewiń ↓']," : ''}${p.ribbon && isC('type', 'wordmark', 'split')(p) ? (p.composition === 'wordmark' ? '\n  ribbon: [{ src, label }, …],' : "\n  ribbon: ['Allegro', 'Kawa i Las', …],") : ''}${p.sticker && isC('collage', 'split')(p) ? "\n  sticker: 'ZIELNIK · PRACOWNIA ZIELENI · OD 2014 · '," : ''}${p.composition === 'split' ? '\n  rating: { value: 4.9, count: 2300 },' : ''}${p.inline && isC('type', 'collage')(p) ? '\n  inline: { src, alt },' : ''}${p.peek && p.composition === 'type' ? '\n  peek: () => DSC.showcase({ … }),' : ''}${p.reveal ? '' : '\n  reveal: false,'}${p.parallax ? '' : '\n  parallax: false,'}\n})` }),
    states: () => [['Poster: zdjęcie nachodzi na ogromny napis, podpisy w rogach', screen(make())],
      ['Wordmark: znak marki na całą szerokość na zdjęciu, pod nim pasek realizacji', screen(make({ composition: 'wordmark' }))],
      ['Collage: napis ze zdjęciem w linii, naklejka i rozrzucone zdjęcia', screen(make({ composition: 'collage', inline: true }))],
      ['Split: napis, zdjęcie z kartą opinii i naklejką, pod spodem rząd marek', screen(make({ composition: 'split' }))],
      ['Type z zajawką: sam napis, a spod zgięcia wystaje następna sekcja', screen(make({ composition: 'type', peek: true, ribbon: false, meta: false }))],
      ['Type: manifest na środku, ze zdjęciem w linii', screen(make({ composition: 'type', align: 'center', inline: true, text: false, ribbon: false }))]],
    anatomy: { parts: ['Napis: display, każde słowo w masce do wejścia; czytnik czyta cały tytuł', 'Zdjęcia kompozycji: Image, w plakacie nad napisem, w znaku marki jako tło, w kolażu rozrzucone, w split obok napisu', 'Znak marki (Wordmark): napis dopasowany do szerokości sekcji', 'Podpisy w rogach (Corner notes): miejsce, numer, kategorie, wskazówka przewijania', 'Pasek (Ribbon): miniatury z podpisem albo rząd nazw marek', 'Naklejka (Sticker): tekst po okręgu z ikoną, obraca się z przewijaniem', 'Karta opinii (Split): Rating na powierzchni nad zdjęciem', 'Opis i akcje: Button, pierwszy filled, drugi outline', 'Zajawka (Peek, Type): następna sekcja spod zgięcia ekranu, tu Showcase'], fig: () => screen(make({ reveal: false })) },
    guide: ['Która kompozycja', ['', 'Kiedy'], [['Poster', 'Marka z mocnym zdjęciem i krótkim hasłem: moda, kultura, pracownia. Najbardziej „okładkowa”.'], ['Wordmark', 'Sama nazwa marki jest hasłem; zdjęcie albo film tła niesie nastrój, pasek pokazuje realizacje.'], ['Collage', 'Marka z charakterem i wieloma zdjęciami: agencja, festiwal, kultura zespołu.'], ['Split', 'Produkt albo usługa, którą trzeba pokazać i uwiarygodnić: zdjęcie, opinie, marki klientów.'], ['Type', 'Manifest albo strona bez zdjęć; z zajawką, gdy pod spodem jest mocna sekcja.']],
      'Detale', ['', 'Kiedy'], [['Corner notes', 'Ton edytorski: miejsce, numer wydania, kategorie. Najwyżej cztery krótkie podpisy.'], ['Ribbon', 'Dowód: realizacje (miniatury) albo marki klientów (nazwy).'], ['Sticker', 'Akcent marki; jeden na stronę.'], ['Parallax', 'Gdy zdjęcia są duże; przy ograniczonym ruchu stoi.']]],
    behaviour: ['Wejście (Reveal): słowa wyjeżdżają od dołu po kolei, zdjęcia odsłaniają się od dołu, reszta pojawia się na końcu; raz, kiedy Hero w jednej piątej wjedzie na ekran.', 'Paralaksa: zdjęcia jadą wolniej niż strona (każde trochę inaczej), naklejka obraca się z przewijaniem. Ograniczony ruch: wszystko stoi.', 'Wordmark: napis znaku zawsze wypełnia szerokość sekcji, także po zmianie rozmiaru i po wczytaniu fontu.', 'Na wąskim ekranie kolumny schodzą jedna pod drugą, podpisy w rogach zostają tylko górne, a pasek przewija się w bok.', 'Polskie sierotki: jednoliterowe słowa (z, w, i) przechodzą do następnej linii razem z kolejnym słowem.'],
    a11y: ['Napis to nagłówek h1 (poziom można zmienić) z pełnym tytułem w aria-label, bo słowa są w osobnych maskach. Znak marki w Wordmark jest ozdobą ukrytą przed czytnikiem (nazwę niesie tytuł).', 'Zdjęcia mają alt z danych, bez altu są ozdobą. Naklejka jest ukryta przed czytnikiem.', 'Tekst na zdjęciu (Wordmark) leży na przyciemnieniu (--c-scrim), więc kontrast nie zależy od zdjęcia.', 'Wejście, paralaksa i obrót naklejki wyłączają się przy ograniczonym ruchu.'] }, 'showcase');
})();
