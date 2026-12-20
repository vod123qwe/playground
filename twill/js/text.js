/* Twill · komponenty tekstowe: Check list. Wygląd tylko z tokenów (pismo, kolor, odstęp, ikona z zestawu), żeby kreator stylu zmieniał wszystkie listy naraz. */
(function () {
  const D = DSC, { h, icon } = D, C = D.components;

  // ---------- Check list ----------
  // o: { items: ['tekst' | { text, state: 'included' | 'missing' }], size: 'sm' | 'md', label }
  // Ptaszek = jest, przygaszony krzyżyk = brak. Ikona stoi w linii z pierwszą linijką, długi tekst się zawija.
  function checkList(o = {}) {
    const row = (x) => { const it = typeof x === 'string' ? { text: x } : x, miss = it.state === 'missing'; return h('li', { 'data-state': miss ? 'missing' : 'included' }, icon(miss ? 'x' : 'check'), h('span', {}, miss ? h('span', { class: 'ds-sr' }, 'Brak: ') : null, it.text)); };
    return h('ul', { class: 'ds-checks', 'data-size': o.size === 'sm' ? 'sm' : 'md', 'aria-label': o.label || null }, ...(o.items || []).map(row));
  }

  // ---------- Price ----------
  // o: { value, old, unit: 'zł', period: '/ mies.', discount: true | '−20%', omnibus: 19, omnibusText, omnibusInfo: false (bez ikony z wyjaśnieniem, np. w koszyku), info, size: 'sm' | 'md' | 'lg', layout: 'inline' | 'stacked' }
  // Cena do zapłaty pierwsza i największa, stara po prawej (inline) albo pod spodem (stacked), mniejsza i przygaszona. Obniżkę mówi Badge, nie czerwony kolor ceny.
  const nf = (v) => new Intl.NumberFormat('pl-PL', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v);
  function price(o = {}) {
    const unit = o.unit ?? 'zł', fmt = (v) => `${nf(v)}${unit ? '\u00a0' + unit : ''}`;
    const now = h('b', { class: 'ds-price__now' }), old = h('s', { class: 'ds-price__old' }), per = o.period ? h('span', { class: 'ds-price__per' }, o.period) : null;
    const off = (v, was) => (typeof o.discount === 'string' ? o.discount : `−${Math.round((1 - v / was) * 100)}%`);
    // rabat: Badge podmieniany przy każdej zmianie ceny (slot, żeby nie składać plakietki ręcznie)
    const bslot = o.discount ? h('span', { class: 'ds-price__off' }) : null;
    // rabat stoi nad ceną (Jarek, 18.12.2026): w jednym rzędzie z dużą kwotą wyglądał na przesunięty i konkurował z ceną
    const main = h('div', { class: 'ds-price__main' }, now, per, old);
    let omni = null;
    if (o.omnibus != null) {
      const t = h('span', {}), btn = o.omnibusInfo === false ? null : D.iconButton({ icon: 'info', label: 'Co to za cena', variant: 'plain', size: 'xs' });
      // ikona info otwiera Popover z wyjaśnieniem; na telefonie Sheet (to robi Popover). Bez ikony (omnibusInfo: false) zostaje sama informacja
      if (btn) D.popover(btn, o.info || h('p', { class: 'ds-price__info' }, 'To najniższa cena tego produktu z 30 dni przed obecną obniżką. Pokazujemy ją, żeby obniżka była uczciwa.'), { title: 'Najniższa cena z 30 dni', align: 'start' });
      omni = h('p', { class: 'ds-price__omni' }, t, btn); omni._t = t;
    }
    const root = h('div', { class: 'ds-price', 'data-size': o.size || 'md', 'data-layout': o.layout === 'stacked' ? 'stacked' : 'inline' }, bslot, main, omni);
    const set = (v, was, up) => {
      D.roll(now, fmt(v), up);
      const sale = was != null && was > v; old.hidden = !sale; old.replaceChildren(...(sale ? [h('span', { class: 'ds-sr' }, 'Wcześniej: '), fmt(was)] : []));
      if (bslot) bslot.replaceChildren(...(sale ? [o.discountBadge ? o.discountBadge(off(v, was)) : D.badge({ label: off(v, was), variant: o.discountVariant || 'promo', tone: o.discountTone, size: 'sm' })] : []));
      if (omni) omni._t.textContent = `${o.omnibusText || 'Najniższa cena z 30 dni'}: ${fmt(o.omnibus)}`;
    };
    let last = o.value; set(o.value, o.old, true);
    root.set = (v, was, period) => { set(v, was, v > last); last = v; if (period != null && per) per.textContent = period; };
    return root;
  }
  Object.assign(D, { checkList, price });

  // ---------- dokumentacja ----------
  const ITEMS = (miss) => ['Bez limitu osób', 'Podział kosztów między wszystkich, także gdy ktoś dołączy w trakcie', 'Wspólny kalendarz', ...(miss ? [{ text: 'Faktury', state: 'missing' }, { text: 'Własne logo', state: 'missing' }] : [])];
  const w = (el, px) => { el.style.width = px; return el; };
  const i = C.findIndex((c) => c.id === 'cell'); C.splice(i, 0, { id: 'check-list', name: 'Check list', level: 'Molecules', group: 'Treść i dane', summary: 'Krótka lista tego, co jest w środku: ptaszek przy tym, co jest, przygaszony krzyżyk przy tym, czego brak. W pakietach, wymaganiach i podsumowaniach.',
    props: [{ key: 'size', label: 'Size', type: 'seg', options: ['sm', 'md'], def: 'md', g: 'variant' }, { key: 'missing', label: 'Missing items', type: 'bool', def: true, g: 'part' }],
    render: (p) => ({ el: w(checkList({ size: p.size, items: ITEMS(p.missing), label: 'Co jest w pakiecie' }), '300px'), code: `DSC.checkList({\n  size: '${p.size}',\n  items: ['Bez limitu osób', 'Podział kosztów'${p.missing ? ", { text: 'Faktury', state: 'missing' }" : ''}],\n})` }),
    states: () => [['md, z brakami', w(checkList({ items: ITEMS(true) }), '300px')], ['sm', w(checkList({ size: 'sm', items: ITEMS(false) }), '260px')]],
    anatomy: { parts: ['Ikona z zestawu: check (jest) albo x (brak), wysokość jednej linii tekstu', 'Tekst: subhead (md) albo footnote (sm); brak jest przygaszony', 'Dla czytnika brak zaczyna się od „Brak:”, bo sam kolor i ikona nie wystarczą'], fig: () => w(checkList({ items: ITEMS(true) }), '300px') },
    guide: ['Check list czy coś innego', ['', 'Kiedy'], [['Check list', 'Krótko, co jest, a czego nie ma. Bez akcji.'], ['Data list', 'Nazwa i wartość obok siebie.'], ['Checkbox', 'Coś do zaznaczenia przez użytkownika.'], ['Table', 'Pełne porównanie wielu pakietów.']]],
    behaviour: ['Nic się nie klika. To treść, nie wybór, więc nie wygląda jak Checkbox (bez kwadratu).', 'Najpierw to, co jest, potem braki.', 'Wygląd idzie z tokenów pisma, koloru i odstępu, więc zmiana stylu zmienia wszystkie listy naraz.'] });

  // rabat to Badge z mastera (nestEl); value, oldValue, omnibusValue i periodText podaje rodzic, gdy cena nie jest przykładowa
  const DISC = D.NEST.badge({ noLabel: true, variant: 'promo' }), pr = (p) => price({ size: p.size, layout: p.layout, value: p.value ?? 159.99, old: p.old ? p.oldValue ?? 229.99 : null, discount: p.discount, discountBadge: p.discount ? (label) => D.nestEl(p, 'discount', 'badge', { of: 'on', label, spec: DISC }) : null, period: p.period ? p.periodText ?? '/ mies.' : null, omnibus: p.omnibus ? p.omnibusValue ?? 199.99 : null });
  const j = C.findIndex((c) => c.id === 'check-list'); C.splice(j + 1, 0, { id: 'price', name: 'Price', level: 'Molecules', group: 'Treść i dane', uses: ['rolling-number', 'badge', 'icon-button', 'popover'], summary: 'Cena do zapłaty, opcjonalnie stara cena, rabat, okres i linia z najniższą ceną z 30 dni (Omnibus). Na liście, w karcie i na stronie produktu.',
    props: [{ key: 'size', label: 'Size', type: 'seg', options: ['sm', 'md', 'lg'], def: 'md', g: 'variant' }, { key: 'layout', label: 'Layout', type: 'seg', options: ['inline', 'stacked'], def: 'inline', g: 'variant' },
      { key: 'old', label: 'Old price', type: 'bool', def: true, g: 'part' }, { key: 'discount', label: 'Discount', type: 'bool', def: true, g: 'part', when: (v) => v.old, nestedBy: { on: D.NEST.badge({ noLabel: true, variant: 'promo' }) } }, { key: 'period', label: 'Period', type: 'bool', def: false, g: 'part' }, { key: 'omnibus', label: 'Omnibus', type: 'bool', def: true, g: 'part', when: (v) => v.old }],
    render: (p) => ({ el: pr(p), code: `DSC.price({\n  size: '${p.size}',${p.layout === 'stacked' ? "\n  layout: 'stacked'," : ''}\n  value: 159.99,${p.old ? '\n  old: 229.99,' : ''}${p.old && p.discount ? '\n  discount: true,' : ''}${p.period ? "\n  period: '/ mies.'," : ''}${p.old && p.omnibus ? '\n  omnibus: 199.99,' : ''}\n})\n// zmiana ceny z przewinięciem cyfr: cena.set(139.99, 229.99)` }),
    states: () => [['sm, lista', pr({ size: 'sm', old: true, discount: true })], ['sm, stacked, wąska karta', pr({ size: 'sm', layout: 'stacked', old: true })], ['md, karta', pr({ size: 'md', old: true, discount: true, omnibus: true })], ['lg, strona produktu', pr({ size: 'lg', old: true, discount: true, omnibus: true })], ['Bez obniżki, z okresem', pr({ size: 'md', period: true })]],
    anatomy: { parts: ['Cena do zapłaty: przewija cyfry, rola pisma zależna od rozmiaru (sm headline, md title-2, lg large-title)', 'Okres (opcjonalny), np. „/ mies.”', 'Stara cena: przekreślona, mniejsza, przygaszona; po prawej (inline) albo pod spodem (stacked)', 'Rabat: Badge nad ceną, liczony sam albo podany', 'Linia Omnibus: najniższa cena z 30 dni + Icon button info, który otwiera Popover z wyjaśnieniem'], fig: () => pr({ size: 'lg', old: true, discount: true, omnibus: true }) },
    guide: ['Gdzie stara cena', ['', 'Kiedy'], [['Inline (po prawej)', 'Domyślnie. Oko czyta najpierw cenę do zapłaty.'], ['Stacked (pod spodem)', 'Wąska karta na liście, gdy obok nie ma miejsca.'], ['Przed ceną', 'Nie stosujemy. Trudniej przeczytać, ile się płaci.']]],
    behaviour: ['Cena zmienia się z przewinięciem cyfr (np. po wyborze wariantu albo okresu).', 'Obniżkę mówi Badge z rabatem, a cena zostaje w kolorze tekstu. Czerwień myliłaby się z błędem.', 'Przy obniżce pokaż linię z najniższą ceną z 30 dni. Jej brzmienie potwierdza prawnik sklepu.', 'Czytnik czyta starą cenę z dopiskiem „Wcześniej:”, bo samo przekreślenie nie jest słyszalne.'] });
})();
