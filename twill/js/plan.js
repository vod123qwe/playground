/* Twill · Plan card: karta pakietu do porównania (cena, wybór, lista z ptaszkami) i Plan group z przełącznikiem okresu. Składa się z masterów: Card, Badge, Button, Group label, Segmented. */
(function () {
  const D = DSC, { h, icon } = D, C = D.components;

  // ---------- Plan card ----------
  // o: { variant: 'default' | 'featured', media, name, badge, text, price: { value, old, period, unit }, action, onAction, plus, features: [..], note }
  // Kartę daje Card (powierzchnia, promień, media, nagłówek z Badge). Plan card dokłada tylko cenę, przycisk i listę.
  const fmt = (v, unit) => `${v}${unit ? ' ' + unit : ''}`;
  function planCard(o = {}) {
    const featured = o.variant === 'featured', p = o.price || {};
    const el = D.card({ elev: featured ? 'flat' : 'outlined', media: o.media || null, title: o.name, badge: o.badgeEl || (o.badge ? D.badge({ label: o.badge, variant: o.badgeVariant || 'neutral', tone: o.badgeTone || (o.media ? 'outline' : 'subtle'), size: 'sm' }) : null), text: o.text || null });
    el.classList.add('ds-plan'); el.dataset.variant = featured ? 'featured' : 'default';
    const body = el.querySelector('.ds-card__body'), top = h('div', { class: 'ds-plan__top' }, ...body.childNodes);
    // cena: master Price (przewijane cyfry, stara cena po prawej, okres)
    const price = o.priceEl || (o.price && o.price.value != null ? D.price({ size: 'lg', ...p, period: p.period || '' }) : null); if (price) price.classList.add('ds-plan__price');
    const btn = o.action ? D.button({ label: o.action, variant: featured ? 'filled' : 'tonal', block: true, onClick: o.onAction || null }) : null;
    const list = o.features && o.features.length ? D.checkList({ items: o.features, label: o.name ? `${o.name}: co jest w pakiecie` : null }) : null;
    const plus = o.plus ? D.groupLabel({ label: o.plus }) : null;
    const note = o.note ? h('p', { class: 'ds-plan__note' }, o.note) : null;
    body.append(...[top, price, btn, plus || list ? h('div', { class: 'ds-plan__inc' }, plus, list) : null, note].filter(Boolean));
    el.setPrice = (v, was, period) => price && price.set(v, was, period);
    return el;
  }

  // ---------- Plan group: karty obok siebie + przełącznik okresu ----------
  // o: { plans: [planCard opts + prices: { month, year }], period: 'month' | 'year', save: 'Oszczędzasz do 2 miesięcy', onChange }
  // Nagłówki kart (obraz, nazwa, opis) mają równą wysokość, więc ceny i przyciski stoją w jednej linii przy różnej długości opisów.
  function planGroup(o = {}) {
    let period = o.period || 'month';
    const per = { month: '/ mies.', year: '/ mies., płatne za rok' };
    const cards = (o.plans || []).map((x) => planCard({ ...x, price: { ...x.price, value: x.prices ? x.prices[period].value : x.price.value, old: x.prices ? x.prices[period].old : x.price && x.price.old, period: per[period] } }));
    const seg = D.segmented([{ value: 'month', label: 'Miesięcznie' }, { value: 'year', label: 'Rocznie' }], period, (v) => { period = v; o.plans.forEach((x, i) => x.prices && cards[i].setPrice(x.prices[v].value, x.prices[v].old, per[v])); o.onChange && o.onChange(v); }, { label: 'Okres płatności' });
    const bar = h('div', { class: 'ds-plans__bar' }, seg, o.save ? D.badge({ label: o.save, variant: 'success', size: 'sm' }) : null);
    const row = h('div', { class: 'ds-plans__row' }, ...cards), root = h('div', { class: 'ds-plans' }, bar, row);
    const even = () => { const tops = cards.map((c) => c.querySelector('.ds-plan__top')); tops.forEach((t) => (t.style.minHeight = '')); const one = new Set(cards.map((c) => c.offsetTop)).size === 1; if (!one) return; const m = Math.max(...tops.map((t) => t.offsetHeight)); tops.forEach((t) => (t.style.minHeight = m + 'px')); };
    new ResizeObserver(() => requestAnimationFrame(even)).observe(row);
    root.cards = cards; return root;
  }
  Object.assign(D, { planCard, planGroup });

  // ---------- dokumentacja ----------
  const art = (m, c) => D.art ? D.art([m, c], 2) : null;
  const PLANS = () => [
    { name: 'Basic', text: 'Na jeden wyjazd w roku.', prices: { month: { value: 0 }, year: { value: 0 } }, price: { unit: 'zł' }, action: 'Zacznij za darmo', features: ['Lista rzeczy do spakowania', 'Wspólne głosowanie do 4 osób'], media: art('waves', 'sky') },
    { name: 'Razem', badge: 'Polecany', variant: 'featured', text: 'Dla paczki, która jeździ kilka razy w roku.', prices: { month: { value: 19 }, year: { value: 15, old: 19 } }, price: { unit: 'zł' }, action: 'Wybierz Razem', plus: 'Wszystko z Basic, plus:', features: ['Bez limitu osób', 'Podział kosztów', 'Wspólny kalendarz'], note: '14 dni za darmo, bez karty.', media: art('diamonds', 'coral') },
    { name: 'Ekipa', text: 'Dla organizatorów wyjazdów firmowych.', prices: { month: { value: 49 }, year: { value: 39, old: 49 } }, price: { unit: 'zł' }, action: 'Wybierz Ekipę', plus: 'Wszystko z Razem, plus:', features: ['Faktury', 'Kilka grup naraz', 'Pomoc w 24 godziny', 'Własne logo'], media: art('arrows', 'lilac') }];
  // Badge i Price to mastery w środku: panel pokazuje ich pełną listę propertiesów, a rysuje je sam master (nestEl)
  const PBADGE = D.NEST.badge({ skipLabel: true, tone: 'outline' }), PPRICE = { of: 'price', def: { size: 'lg', layout: 'inline', old: true, discount: false, period: true, omnibus: false } };
  const one = (p) => { const x = PLANS()[p.variant === 'featured' ? 1 : 2], q = (k, d) => (p[`price.${k}`] ?? d); return planCard({ ...x, variant: p.variant, media: p.media ? x.media : null, badge: null, badgeEl: p.badge ? D.nestEl(p, 'badge', 'badge', { flat: true, label: p.badge === true ? 'Polecany' : p.badge, spec: PBADGE }) : null, plus: p.plus ? x.plus : null, note: p.note ? x.note || '14 dni za darmo, bez karty.' : null, priceEl: p.price ? D.nestEl(p, 'price', 'price', { flat: true, spec: PPRICE, over: { value: Number(String(p.price).replace(',', '.')) || 15, oldValue: 19, omnibusValue: 17, periodText: '/ mies.' } }) : null }); };
  const w = (el, px) => { el.style.width = px; return el; };
  const i = C.findIndex((c) => c.id === 'card'); C.splice(i + 1, 0, { id: 'plan-card', name: 'Plan card', level: 'Organisms', group: 'Treść i dane', uses: ['card', 'badge', 'button', 'price', 'check-list', 'section-header', 'segmented'], summary: 'Karta pakietu do porównania: nazwa, cena, wybór i co jest w środku. Kilka kart obok siebie tworzy Plan group z przełącznikiem okresu.',
    props: [{ key: 'variant', label: 'Variant', type: 'seg', options: ['default', 'featured'], def: 'featured', g: 'variant' },
      { key: 'media', label: 'Media', type: 'bool', def: true, g: 'part' }, { key: 'badge', label: 'Badge', type: 'text', opt: true, def: 'Polecany', sample: 'Polecany', g: 'part', nested: PBADGE }, { key: 'price', label: 'Price', type: 'text', opt: true, def: '15', sample: '15', g: 'part', nested: PPRICE }, { key: 'plus', label: 'Plus label', type: 'bool', def: true, g: 'part' }, { key: 'note', label: 'Note', type: 'bool', def: true, g: 'part' }],
    render: (p) => ({ el: w(one(p), '300px'), code: `DSC.planCard({\n  variant: '${p.variant}',${p.badge ? `\n  badge: '${p.badge}',` : ''}\n  name: 'Razem', text: '…',\n  price: { value: ${p.price || 15},${p['price.old'] ?? true ? ' old: 19,' : ''} unit: 'zł' },\n  action: 'Wybierz Razem', onAction,${p.plus ? "\n  plus: 'Wszystko z Basic, plus:'," : ''}\n  features: ['Bez limitu osób', …],${p.note ? "\n  note: '14 dni za darmo, bez karty.'," : ''}\n})\n// kilka kart: DSC.planGroup({ plans, save: 'Oszczędzasz 20%' })` }),
    states: () => [['Plan group: przełącz okres', (() => { const g = planGroup({ plans: PLANS(), save: 'Rocznie taniej o 20%' }); g.dataset.wide = ''; return g; })()]],
    anatomy: { parts: ['Card: powierzchnia, promień, media, nagłówek z nazwą i Badge, opis. Default = Card outlined, featured = Card flat na tle akcentu', 'Price: cena przewija cyfry, stara cena po prawej (opcjonalna), okres', 'Button block: featured filled, reszta tonal', 'Group label „Wszystko z …, plus:” (opcjonalny) i Check list', 'Notka pod spodem (opcjonalna)'], fig: () => w(one({ variant: 'featured', media: true, badge: true, old: true, plus: true, note: true }), '300px') },
    guide: ['Kiedy Plan card', ['', 'Kiedy'], [['Plan card', 'Kilka pakietów do porównania: cena i co jest w środku.'], ['Card', 'Jedna rzecz z jedną akcją, bez ceny i listy.'], ['Choice card', 'Wybór jednej opcji w formularzu, bez osobnego przycisku na każdej.']]],
    behaviour: ['Przełącznik okresu zmienia ceny we wszystkich kartach naraz, a cyfry się przewijają.', 'Nagłówki kart mają równą wysokość, więc ceny i przyciski stoją w jednej linii także przy różnej długości opisów. Gdy karty spadają pod siebie, wyrównanie się wyłącza.', 'Polecana karta jest tylko jedna. Wyróżnia ją tło akcentu i wypełniony przycisk, nie większy rozmiar.', 'Lista mówi, co jest w środku, krótko. Pełne porównanie to Table.'] });
})();
