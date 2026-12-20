/* Twill · Name list: wielkie nazwy jako treść (Jarek 20.12, z próby Swiss i benchmarku: K72, Locomotive, CTRL, Freshman).
   Inline: plakatowy ciąg nazw z separatorem. Stack: jedna nazwa w linii z dopiskami po bokach (Freshman). Marquee: rzędy płynące w przeciwne strony (CTRL).
   Index: spis w kolumnach z kreską między wierszami (Locomotive). Najechanie: wygaszenie reszty, pasek K72 wjeżdżający od strony kursora albo zdjęcie przy kursorze. */
(function () {
  const D = DSC, { h, icon } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const GLYPH = { slash: '/', star: '✱' }, AUTO = { inline: 'lg', stack: 'lg', marquee: 'xl', index: 'sm' };

  // o: { items: [{ name, meta, note, href, image (adres albo obietnica) }], variant: 'inline' | 'stack' | 'marquee' | 'index',
  //      separator: 'dot' | 'slash' | 'star' | 'none' (Inline, Marquee), hover: 'dim' | 'reveal' | 'image' | 'none' (Stack, Index),
  //      size: 'sm' | 'md' | 'lg' | 'xl', align: 'center' | 'start' (Stack), rows: 1–3 (Marquee), head: ['Projekt', 'Rodzaj', 'Miejsce'] (Index), label (nazwa listy dla czytnika) }
  function nameList(o = {}) {
    const v = ['stack', 'marquee', 'index'].includes(o.variant) ? o.variant : 'inline';
    const items = (o.items || []).map((x) => (typeof x === 'string' ? { name: x } : x));
    const expand = (v === 'stack' || v === 'index') && !!o.expand, spot = v === 'stack' && !!o.spotlight;
    /* Expand ma zdjęcie w rozwiniętym wierszu, więc zdjęcie przy kursorze by się z nim dublowało: wtedy zostaje wygaszenie */
    const hover = v === 'inline' ? 'dim' : v === 'marquee' ? 'none' : ['reveal', 'image', 'roll', 'none'].includes(o.hover) ? (expand && o.hover === 'image' ? 'dim' : o.hover) : 'dim';
    const sep = v === 'inline' || v === 'marquee' ? (['slash', 'star', 'none'].includes(o.separator) ? o.separator : 'dot') : null;
    const root = h('div', { class: 'ds-names', 'data-expand': expand ? '' : null, 'data-spot': spot ? '' : null, 'data-variant': v, 'data-size': ['sm', 'md', 'lg', 'xl'].includes(o.size) ? o.size : AUTO[v], 'data-align': v === 'stack' ? (o.align === 'start' ? 'start' : 'center') : null, 'data-hover': hover, 'data-sep': sep });
    const sepEl = () => (sep && sep !== 'none' ? h('i', { class: 'ds-names__sep', 'aria-hidden': 'true' }, GLYPH[sep] || '') : null);
    const name = (it) => h(it.href ? 'a' : 'span', { class: 'ds-names__n', href: it.href || null }, it.name);
    const nb = (c) => (c === ' ' ? '\u00a0' : c);
    const nameIn = (it) => (hover === 'roll' ? [h('span', { class: 'ds-sr' }, it.name), h('span', { class: 'ds-names__roll', 'aria-hidden': 'true' }, ...[...it.name].map((c, i) => h('span', { class: 'ds-names__ch', 'data-c': nb(c), style: `--i: ${i}` }, h('span', {}, nb(c)))))] : [it.name]);
    /* wiersz: przy Expand przycisk, który rozwija szczegóły; inaczej link (gdy jest adres) albo tekst */
    let uidK = 0; const rid = 'nl' + Math.random().toString(36).slice(2, 7);
    const lineEl = (it, kids) => expand ? h('button', { type: 'button', class: 'ds-names__line', 'aria-expanded': 'false', 'aria-controls': `${rid}-${uidK++}` }, ...kids, h('span', { class: 'ds-names__tog', 'aria-hidden': 'true' }, icon('plus'))) : h(it.href ? 'a' : 'div', { class: 'ds-names__line', href: it.href || null }, ...kids);
    const list = (els, hidden) => h('ul', { class: 'ds-names__list', role: 'list', 'aria-label': hidden ? null : o.label || null, 'aria-hidden': hidden ? 'true' : null }, ...els);

    /* Inline i Marquee: nazwa i separator trzymają się razem (nowrap), więc separator nigdy nie zaczyna linii */
    const flowItem = (it, i, arr, hidden) => h('li', { class: 'ds-names__i' }, hidden ? h('span', { class: 'ds-names__n' }, it.name) : name(it), i < arr.length - 1 || v === 'marquee' ? sepEl() : null);
    /* Stack: dopisek przed nazwą (np. imię) i po niej (np. miasto), małym pismem przy górnej krawędzi nazwy */
    const stackItem = (it) => { const ann = o.annotation !== false; const n = lineEl(it, [ann && it.meta ? h('small', { class: 'ds-names__meta t-label-3' }, it.meta) : null, h('span', { class: 'ds-names__n' }, ...nameIn(it)), ann && it.note ? h('small', { class: 'ds-names__note t-label-3' }, it.note) : null].filter(Boolean)); return h('li', { class: 'ds-names__i' }, n); };
    /* Index: wiersz w kolumnach, cały wiersz jest linkiem */
    const indexItem = (it) => h('li', { class: 'ds-names__i' }, lineEl(it, [h('span', { class: 'ds-names__n' }, ...nameIn(it)), o.annotation !== false ? h('span', { class: 'ds-names__meta' }, it.meta || '') : null, o.annotation !== false ? h('span', { class: 'ds-names__note' }, it.note || '') : null, it.href && !expand ? h('span', { class: 'ds-names__go', 'aria-hidden': 'true' }, icon('arrow-right')) : null].filter(Boolean)));

    let lis = [];
    if (v === 'inline') { const ul = list(items.map((it, i, a) => flowItem(it, i, a))); lis = [...ul.children]; root.append(ul); }
    if (v === 'stack') { const ul = list(items.map(stackItem)); lis = [...ul.children]; root.append(ul); }
    if (v === 'index') {
      if (o.head && o.annotation !== false) root.append(h('div', { class: 'ds-names__head t-label-3', 'aria-hidden': 'true' }, ...o.head.map((t) => h('span', {}, t))));
      const ul = list(items.map(indexItem)); lis = [...ul.children]; root.append(ul);
    }
    if (v === 'marquee') {
      /* rzędy płyną w przeciwne strony; druga kopia rzędu domyka pętlę i jest ukryta przed czytnikiem. Przy ograniczonym ruchu rzędy stoją i się zawijają */
      const n = Math.max(1, Math.min(3, +o.rows || 2)), per = Math.ceil(items.length / n);
      for (let r = 0; r < n; r++) {
        const part = items.slice(r * per, r * per + per); if (!part.length) continue;
        const chars = part.reduce((s, it) => s + it.name.length + 2, 0);
        root.append(h('div', { class: 'ds-names__row', 'data-dir': r % 2 ? 'right' : 'left', style: `--run: ${Math.max(18, Math.round(chars * 0.9))}s` }, h('div', { class: 'ds-names__track' }, list(part.map((it, i, a) => flowItem(it, i, a))), list(part.map((it, i, a) => flowItem(it, i, a, true)), true))));
      }
      /* przewijanie dłuższe niż 5 s musi dać się zatrzymać (WCAG 2.2.2): przycisk, a do tego pauza przy najechaniu i fokusie */
      const pb = D.iconButton({ icon: 'pause', label: 'Zatrzymaj przewijanie', size: 'sm', variant: 'tonal' }); pb.classList.add('ds-names__pause');
      pb.addEventListener('click', () => { const on = root.toggleAttribute('data-paused'); pb.replaceChildren(icon(on ? 'play' : 'pause')); pb.setAttribute('aria-label', on ? 'Wznów przewijanie' : 'Zatrzymaj przewijanie'); });
      root.append(pb);
    }

    /* Expand: wiersz rozwija się w miejscu (ten sam mechanizm co Accordion: D.reveal); naraz otwarty jeden wiersz */
    if (expand) {
      const rows = lis.map((li, k) => {
        const it = items[k], b = li.querySelector('.ds-names__line');
        const body = h('div', { class: 'ds-names__more' }, it.image ? D.image({ src: it.image, alt: it.name, ratio: '3:4', radius: 'sm' }) : null, h('div', { class: 'ds-names__mt' }, it.text ? h('p', { class: 'ds-names__txt' }, it.text) : null, it.href ? D.link({ label: it.cta || 'Zobacz więcej', href: it.href, size: 'sm' }) : null));
        const r = D.reveal(body, false); r.id = b.getAttribute('aria-controls'); li.append(r);
        const set = (on) => { b.setAttribute('aria-expanded', String(on)); r.toggle(on); li.toggleAttribute('data-open', on); };
        b.addEventListener('click', () => { const on = b.getAttribute('aria-expanded') !== 'true'; if (on) rows.forEach((x) => x !== set && x(false)); set(on); });
        return set;
      });
    }

    /* Spotlight (Stack): przy przewijaniu pełna jest nazwa na środku ekranu, reszta przygasa; gdy pozycje mają zdjęcia, obok stoi przyklejony kadr, w którym zmienia się zdjęcie. Działa bez najeżdżania, więc też na telefonie */
    if (spot) {
      const pics = items.map((it) => (it.image ? h('div', { class: 'ds-names__sp' }, D.image({ src: it.image, alt: '', decorative: true, ratio: '3:4', radius: 'md' })) : null));
      if (pics.some(Boolean)) { root.dataset.media = ''; root.append(h('div', { class: 'ds-names__stage', 'aria-hidden': 'true' }, ...pics.filter(Boolean))); }
      const on = (k) => { lis.forEach((li, i) => li.toggleAttribute('data-active', i === k)); pics.forEach((p, i) => p && p.toggleAttribute('data-on', i === k)); };
      on(0);
      const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && on(lis.indexOf(e.target))), { rootMargin: '-45% 0px -45% 0px' });
      lis.forEach((li) => io.observe(li));
    }

    /* K72: pasek w odwróconym kolorze wjeżdża od krawędzi, przez którą wszedł kursor, i wyjeżdża tą, którą wyszedł; w środku nazwa płynie w kółko */
    if (hover === 'reveal') lis.forEach((li, k) => {
      const it = items[k], run = Array.from({ length: 6 }, () => [h('span', {}, it.name), h('i', { class: 'ds-names__dot' })]).flat();
      const band = h('span', { class: 'ds-names__band', 'aria-hidden': 'true' }, h('span', { class: 'ds-names__bi' }, h('span', { class: 'ds-names__run' }, ...run, ...run.map((e) => e.cloneNode(true)))));
      li.append(band);
      const edge = (e) => { const r = li.getBoundingClientRect(); return e.clientY - r.top < r.height / 2 ? -1 : 1; };
      const to = (y, jump) => { if (jump) { band.classList.add('jump'); band.style.setProperty('--y', y * 101 + '%'); void band.offsetWidth; band.classList.remove('jump'); } else band.style.setProperty('--y', y * 101 + '%'); };
      li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch') return; to(edge(e), true); to(0); });
      li.addEventListener('pointerleave', (e) => to(edge(e)));
      li.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) { to(-1, true); to(0); } });
      li.addEventListener('focusout', () => to(1));
    });

    /* Locomotive: przy najechaniu na wiersz opis i miasto mieszają litery na ułamek sekundy i się układają (tylko mysz, przy ograniczonym ruchu nie) */
    const GL = 'abcdefghijklmnoprstuwyz';
    const scramble = (el) => { if (!el || calm() || !el.textContent) return; const t = el.dataset.t || (el.dataset.t = el.textContent); clearInterval(el._sc); let f = 0; const n = 8; el._sc = setInterval(() => { f++; el.textContent = [...t].map((c, i) => (c === ' ' || i < (f / n) * t.length ? c : GL[(Math.random() * GL.length) | 0])).join(''); if (f >= n) { clearInterval(el._sc); el.textContent = t; } }, DS.MOTION.duration.slow / n); };
    if (v === 'index') lis.forEach((li) => li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch') return; scramble(li.querySelector('.ds-names__meta')); scramble(li.querySelector('.ds-names__note')); }));

    /* Locomotive: zdjęcie pozycji idzie za kursorem z lekkim opóźnieniem i przechyla się z prędkością ruchu; pojawia się odsłonięciem od dołu,
       a przy przejściu na inny wiersz nowe wsuwa się od strony ruchu (w górę albo w dół). Przy klawiaturze staje przy wierszu */
    if (hover === 'image') {
      const peek = h('div', { class: 'ds-names__peek', 'aria-hidden': 'true' }), pics = new Map();
      root.append(peek);
      let x = 0, y = 0, tx = 0, ty = 0, tilt = 0, raf = 0, cur = -1;
      const step = () => { const dx = tx - x; x += dx * 0.18; y += (ty - y) * 0.18; tilt += (Math.max(-6, Math.min(6, dx * 0.08)) - tilt) * 0.2; peek.style.setProperty('--px', x + 'px'); peek.style.setProperty('--py', y + 'px'); peek.style.setProperty('--tilt', calm() ? '0deg' : tilt.toFixed(2) + 'deg'); raf = Math.abs(dx) + Math.abs(ty - y) + Math.abs(tilt) > 0.3 ? requestAnimationFrame(step) : 0; };
      const aim = (ax, ay, jump) => { tx = ax; ty = ay; if (jump || calm()) { x = tx; y = ty; } if (!raf) raf = requestAnimationFrame(step); };
      const pic = (k) => { if (!pics.has(k)) pics.set(k, h('div', { class: 'ds-names__pic' }, D.image({ src: items[k].image, alt: '', decorative: true, ratio: '3:4', radius: 'sm' }))); return pics.get(k); };
      const show = (k) => {
        const it = items[k]; if (!it || !it.image) { hide(); return; }
        if (k === cur && peek.dataset.on !== undefined) return;
        const p = pic(k), was = peek.dataset.on !== undefined && cur >= 0 ? pics.get(cur) : null, dir = k > cur ? 1 : -1;
        cur = k; peek.querySelectorAll('.ds-names__pic').forEach((e) => e !== p && e !== was && e.remove());
        if (!was || calm()) { peek.replaceChildren(p); p.getAnimations().forEach((a) => a.cancel()); }
        else {
          /* zmiana wiersza: stare zdjęcie wyjeżdża, nowe wjeżdża z tej strony, z której przyszedł kursor */
          peek.append(p); const o2 = { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.emphasized };
          p.animate([{ translate: `0 ${dir * 100}%` }, { translate: '0 0' }], o2);
          was.animate([{ translate: '0 0' }, { translate: `0 ${dir * -100}%` }], o2).onfinish = () => was !== pics.get(cur) && was.remove();
        }
        peek.dataset.on = '';
      };
      const hide = () => { delete peek.dataset.on; cur = -1; };
      root.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const r = root.getBoundingClientRect(); aim(e.clientX - r.left, e.clientY - r.top, peek.dataset.on === undefined); });
      lis.forEach((li, k) => { li.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && show(k)); li.addEventListener('focusin', (e) => { if (!e.target.matches(':focus-visible')) return; show(k); aim(root.clientWidth * 0.78, li.offsetTop + li.offsetHeight / 2, true); }); });
      root.addEventListener('pointerleave', hide); root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) hide(); });
    }
    return root;
  }

  // ---------- strona komponentu ----------
  const LINEUP = ['Vanta', 'Ilsa Kord', 'Orbit Nine', 'Nocny Lot', 'Mira Sol', 'Halo Sept', 'Rurka', 'Oktawa', 'Szron', 'Delta Wave', 'Lumen', 'Kora'];
  const TEAM = [['Ada', 'Nowicka', 'Kraków'], ['Igor', 'Wilk', 'Gdańsk'], ['Lena', 'Sowa', 'Wrocław'], ['Tomasz', 'Bór', 'Kraków'], ['Maja', 'Ostrowska', 'Łódź'], ['Jan', 'Kos', 'Poznań'], ['Ewa', 'Lis', 'Lublin'], ['Olaf', 'Jaworski', 'Toruń'], ['Zofia', 'Mróz', 'Opole'], ['Piotr', 'Dąb', 'Kielce'], ['Hanna', 'Grot', 'Rzeszów'], ['Kuba', 'Pająk', 'Gdynia']];
  const WORK = [['Zielnik', 'Sklep', 'Kraków'], ['Kontrast', 'Festiwal', 'Kraków'], ['Wypad', 'Podróże', 'Gdańsk'], ['Kielnia', 'Narzędzia', 'Wrocław'], ['Pasy', 'Moda', 'Łódź'], ['Nitka', 'Rękodzieło', 'Poznań'], ['Ostoja', 'Architektura', 'Lublin'], ['Szklarnia', 'Restauracja', 'Toruń'], ['Rejs', 'Turystyka', 'Gdynia'], ['Ula', 'Kosmetyki', 'Opole'], ['Polder', 'Gra', 'Kielce'], ['Grań', 'Sport', 'Zakopane']];
  const BIO = ['Prowadzi warsztaty z klientami i pilnuje, żeby z rozmów wychodziły decyzje.', 'Projektuje produkt od szkicu po prototyp, który da się kliknąć.', 'Zajmuje się systemem: komponentami, tokenami i dokumentacją.', 'Łączy badania z projektem; po każdym teście zostaje lista zmian.'];
  const CASE = ['Identyfikacja, strona i sklep zrobione w jednym systemie.', 'Od strategii po kampanię; strona żyje razem z programem.', 'Produkt cyfrowy od badań do pierwszego wydania.', 'Narzędzie wewnętrzne, które skróciło pracę zespołu o połowę.'];
  const itemsFor = (v, n) => (v === 'stack' ? TEAM.slice(0, n).map(([m, nm, c], i) => ({ name: nm, meta: m, note: c, href: '#/c/name-list', image: D.photo(i), text: BIO[i % BIO.length], cta: 'Profil' }))
    : v === 'index' ? WORK.slice(0, n).map(([nm, m, c], i) => ({ name: nm, meta: m, note: c, href: '#/c/name-list', image: D.photo(i), text: CASE[i % CASE.length], cta: 'Zobacz projekt' }))
      : LINEUP.slice(0, n).map((nm) => ({ name: nm, href: '#/c/name-list' })));
  const BASE = { variant: 'inline', items: '8', separator: 'dot', annotation: true, head: true, size: 'auto', align: 'center', rows: '2', hover: 'dim', expand: false, spotlight: false };
  const make = (p = {}) => { const q = { ...BASE, ...p }; return nameList({ variant: q.variant, items: itemsFor(q.variant, +q.items), separator: q.separator, annotation: q.annotation, head: q.head ? ['Projekt', 'Rodzaj', 'Miasto'] : null, size: q.size === 'auto' ? null : q.size, align: q.align, rows: +q.rows, hover: q.hover, expand: q.expand, spotlight: q.spotlight, label: q.variant === 'index' ? 'Projekty' : q.variant === 'stack' ? 'Zespół' : 'Line-up' }); };
  /* szerokie stany (w) zajmują cały rząd siatki stanów, reszta ma szerokość z .ds-names-demo */
  const box = (el, w) => (w ? D.fill(h('div', { class: 'ds-names-demo' }, el), w) : h('div', { class: 'ds-names-demo' }, el));
  D.nameListDemo = (p) => box(make(p));
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  const flow = (v) => v.variant === 'inline' || v.variant === 'marquee', side = (v) => v.variant === 'stack' || v.variant === 'index';
  def({ id: 'name-list', name: 'Name list', level: 'Molecules', group: 'Treść i dane', uses: ['link', 'image', 'icon-button'], summary: 'Wielkie nazwy jako treść: line-up, zespół, klienci, spis projektów. Cztery układy (Inline, Stack, Marquee, Index) i najechanie: wygaszenie reszty, pasek wjeżdżający od strony kursora albo zdjęcie przy kursorze.',
    props: [seg('variant', 'Variant', ['inline', 'stack', 'marquee', 'index'], 'inline', 'variant'),
      seg('items', 'Items', ['4', '8', '12'], '8', 'part'),
      seg('separator', 'Separator', ['dot', 'slash', 'star', 'none'], 'dot', 'part', { when: flow }),
      { key: 'annotation', label: 'Annotation', type: 'bool', def: true, g: 'part', when: side },
      { key: 'head', label: 'Column labels', type: 'bool', def: true, g: 'part', when: (v) => v.variant === 'index' && v.annotation },
      seg('size', 'Size', ['auto', 'sm', 'md', 'lg', 'xl'], 'auto', 'part'),
      seg('align', 'Align', ['center', 'start'], 'center', 'part', { when: (v) => v.variant === 'stack' }),
      seg('rows', 'Rows', ['1', '2', '3'], '2', 'part', { when: (v) => v.variant === 'marquee' }),
      seg('hover', 'Hover', ['dim', 'reveal', 'image', 'roll', 'none'], 'dim', 'behavior', { when: side }),
      { key: 'expand', label: 'Expand', type: 'bool', def: false, g: 'behavior', when: side },
      { key: 'spotlight', label: 'Spotlight', type: 'bool', def: false, g: 'behavior', when: (v) => v.variant === 'stack' }],
    render: (p) => ({ el: box(make(p)), code: `DSC.nameList({\n  variant: '${p.variant}',\n  items: [{ name: '${p.variant === 'stack' ? 'Nowicka' : p.variant === 'index' ? 'Zielnik' : 'Vanta'}'${side(p) && p.annotation ? `, meta: '${p.variant === 'stack' ? 'Ada' : 'Sklep'}', note: '${p.variant === 'stack' ? 'Kraków' : 'Kraków'}'` : ''}, href: '…'${side(p) && p.hover === 'image' ? ', image: src' : ''} }, …],${flow(p) && p.separator !== 'dot' ? `\n  separator: '${p.separator}',` : ''}${p.size !== 'auto' ? `\n  size: '${p.size}',` : ''}${p.variant === 'stack' && p.align !== 'center' ? `\n  align: '${p.align}',` : ''}${p.variant === 'marquee' && p.rows !== '2' ? `\n  rows: ${p.rows},` : ''}${p.variant === 'index' && p.annotation && p.head ? "\n  head: ['Projekt', 'Rodzaj', 'Miasto']," : ''}${side(p) && p.hover !== 'dim' ? `\n  hover: '${p.hover}',` : ''}${side(p) && p.expand ? '\n  expand: true, // items: { text, image, cta }' : ''}${p.variant === 'stack' && p.spotlight ? '\n  spotlight: true,' : ''}\n})` }),
    states: () => [['Inline: line-up jak plakat, kółko obok wskazanej nazwy wypełnia się akcentem', box(make(), 3)], ['Inline: ukośnik zamiast kółka', box(make({ separator: 'slash', size: 'md' }))],
      ['Stack: zespół, imię i miasto przy nazwisku (jak Freshman)', box(make({ variant: 'stack', items: '4' }))], ['Stack z paskiem K72: najedź z góry albo z dołu', box(make({ variant: 'stack', items: '4', hover: 'reveal', size: 'md', align: 'start' }))],
      ['Marquee: dwa rzędy płyną w przeciwne strony, pauza przy najechaniu i przyciskiem', box(make({ variant: 'marquee' }), 3)],
      ['Index: spis projektów ze zdjęciem przy kursorze (jak Locomotive)', box(make({ variant: 'index', hover: 'image' }), 3)],
      ['Index z rozwijanym wierszem (Expand): zdjęcie, opis i link w miejscu', box(make({ variant: 'index', items: '4', expand: true }), 3)],
      ['Stack z reflektorem (Spotlight): przewiń, pełna jest nazwa na środku ekranu, obok zmienia się zdjęcie', box(make({ variant: 'stack', spotlight: true, size: 'md', align: 'start' }), 3)],
      ['Stack z literami przy najechaniu (Roll)', box(make({ variant: 'stack', items: '4', hover: 'roll', size: 'md' }))], ['Index bez dopisków', box(make({ variant: 'index', annotation: false, items: '4', size: 'md' }))]],
    anatomy: { parts: ['Nazwa: Link (albo tekst), krojem display w jednym z czterech rozmiarów', 'Separator (Inline, Marquee): kółko, ukośnik albo gwiazdka; trzyma się nazwy, więc nigdy nie zaczyna linii', 'Dopiski (Stack, Index): meta i note, małym pismem przy nazwie albo w kolumnach', 'Nagłówki kolumn (Index)', 'Pasek K72 (Hover reveal): kolor akcentu z płynącą nazwą', 'Podgląd zdjęcia (Hover image): Image przy kursorze', 'Pauza (Marquee): Icon button', 'Rozwinięcie (Expand): Image, opis i Link pod wierszem, przełącznik plus', 'Kadr reflektora (Spotlight): przyklejone Image obok listy'], fig: () => box(make({ items: '4' })) },
    guide: ['Który układ', ['', 'Inline', 'Stack', 'Marquee', 'Index'], [['Kiedy', 'Line-up, lista klientów jak plakat.', 'Kilka ważnych nazwisk, każde ze swoim dopiskiem.', 'Dużo nazw, ruch jako akcent sekcji.', 'Spis do przeglądania: projekty, oferty, wydarzenia.'], ['Czyta się', 'Jednym ciągiem.', 'Pozycja po pozycji.', 'W przelocie, bez czytania wszystkiego.', 'Jak tabelę, kolumnami.'], ['Najechanie', 'Wygaszenie reszty i akcent separatora.', 'Wygaszenie, pasek K72 albo zdjęcie.', 'Pauza.', 'Wygaszenie, pasek K72 albo zdjęcie.']],
      'Najechanie', ['', 'Kiedy'], [['Dim', 'Domyślne: wskazana nazwa zostaje, reszta przygasa.'], ['Reveal', 'Strona pokazowa, menu na pełnym ekranie: pasek wjeżdża od strony kursora (K72).'], ['Image', 'Gdy pozycje mają zdjęcia: portfolio, zespół, oferty (Locomotive).']]],
    behaviour: ['Inline: najechanie albo fokus na nazwę wygasza pozostałe, a separator obok niej wypełnia się akcentem i lekko rośnie.', 'Reveal: pasek w kolorze akcentu wjeżdża od krawędzi, przez którą wszedł kursor, i wyjeżdża tą, którą wyszedł; w pasku nazwa płynie w kółko. Fokus z klawiatury wsuwa pasek od góry.', 'Image: zdjęcie odsłania się od dołu i idzie za kursorem z lekkim opóźnieniem, przechylając się z prędkością ruchu; przy zmianie wiersza nowe wsuwa się od strony ruchu. Przy klawiaturze staje przy wierszu, na dotyku go nie ma.', 'Index: kreska pod wskazanym wierszem rysuje się od lewej, nazwa przesuwa się o krok, na końcu pojawia się strzałka, a opis i miasto na ułamek sekundy mieszają litery (Locomotive).', 'Marquee: tempo zależy od długości rzędu, żeby każdy płynął tak samo szybko; najechanie i fokus zatrzymują ruch, a przycisk zatrzymuje go na stałe.', 'Przy ograniczonym ruchu Marquee stoi i zawija się jak Inline, a pasek i zdjęcie pojawiają się bez przesuwania.', 'Size auto: Inline i Stack duże, Marquee największe, Index mały (spis czyta się jak tabelę). Lg i xl maleją na wąskim ekranie.', 'Expand: kliknięcie wiersza rozwija pod nim zdjęcie, opis i link (jak Accordion); otwarty jest jeden wiersz naraz, plus obraca się w krzyżyk.', 'Spotlight: przy przewijaniu pełna jest nazwa na środku ekranu, reszta przygasa, a w przyklejonym kadrze obok zmienia się zdjęcie. Nie wymaga najeżdżania, więc działa na telefonie.', 'Roll: litery wskazanej nazwy przewijają się kaskadą w górę i wracają (jak liczby w Twillu), reszta przygasa.'],
    a11y: ['Każdy układ to lista (ul) z nazwą: czytnik słyszy liczbę pozycji.', 'Separatory, druga kopia rzędu w Marquee, pasek K72 i zdjęcie są ukryte przed czytnikiem.', 'Marquee ma przycisk „Zatrzymaj przewijanie” (WCAG 2.2.2), a najechanie i fokus też je zatrzymują.', 'Wszystko, co pokazuje najechanie, pokazuje też fokus z klawiatury.', 'Expand: wiersz to przycisk z aria-expanded i aria-controls; zawartość zwiniętego wiersza jest poza fokusem (inert).', 'Roll: czytnik dostaje całą nazwę z ukrytego tekstu, litery są ukryte.'] }, 'page-header');
  Object.assign(D, { nameList });
})();
