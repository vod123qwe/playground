/* Divider i Password field. Część Twilla, ładowana po more.js. */
(() => {
  const D = DSC, { h, icon } = D, C = D.components; let n = 0;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };

  // ---------- Divider ----------
  // Bardzo lekka kreska (--c-divider). inset: wcięta po 16 px z obu stron; label: krótkie słowo w środku, np. „albo”
  function divider(o = {}) {
    const v = o.orientation === 'vertical';
    return h('div', { class: 'ds-divider', role: 'separator', 'aria-orientation': v ? 'vertical' : null, 'data-o': v ? 'vertical' : null, 'data-inset': o.inset ? '' : null, 'data-label': o.label && !v ? '' : null }, o.label && !v ? h('span', {}, o.label) : null);
  }
  const rows = (d) => h('div', { style: 'width:300px;display:grid;gap:var(--space-5);font:var(--fw-regular) var(--t-subhead-size)/var(--t-subhead-lh) var(--font)' }, h('span', {}, 'Faktura 12/2026'), d, h('span', {}, 'Umowa najmu'));
  const line = (d) => h('div', { style: 'display:flex;align-items:center;gap:var(--space-5);height:24px;font:var(--fw-regular) var(--t-subhead-size)/var(--t-subhead-lh) var(--font)' }, h('span', {}, 'Edytuj'), d, h('span', {}, 'Usuń'));
  def({ id: 'divider', name: 'Divider', level: 'Atoms', group: 'Treść i dane', summary: 'Bardzo lekka kreska między rzeczami tej samej wagi. Najpierw spróbuj samego odstępu, kreska jest drugim wyborem.',
    props: [{ key: 'orientation', label: 'Orientation', type: 'seg', options: ['horizontal', 'vertical'], def: 'horizontal', g: 'variant' }, { key: 'inset', label: 'Inset', type: 'bool', def: false, g: 'variant', when: (v) => v.orientation !== 'vertical' }, { key: 'label', label: 'Label', type: 'text', opt: true, def: '', sample: 'albo', g: 'part', when: (v) => v.orientation !== 'vertical' }],
    render: (p) => { const d = divider(p); return { el: p.orientation === 'vertical' ? line(d) : rows(d), code: `DSC.divider(${p.orientation === 'vertical' ? "{ orientation: 'vertical' }" : [p.inset && 'inset: true', p.label && `label: '${p.label}'`].filter(Boolean).join(', ').replace(/^(.+)$/, '{ $1 }')})` }; },
    states: () => [['Pozioma', rows(divider())], ['Wcięta', rows(divider({ inset: true }))], ['Z napisem', rows(divider({ label: 'albo' }))], ['Pionowa', line(divider({ orientation: 'vertical' }))]],
    anatomy: { parts: ['Kreska 1 px, --c-divider', 'Napis (opcjonalnie), 13 px, szary'], fig: () => rows(divider({ label: 'albo' })) },
    guide: ['Kreska czy odstęp', ['', 'Kiedy', 'Przykład'], [['Odstęp', 'Grupy różnią się treścią.', 'Sekcje strony.'], ['Divider', 'Wiele podobnych wierszy blisko siebie.', 'Lista, menu, panel.'], ['Divider z napisem', 'Dwie równe drogi.', 'E-mail albo Google.'], ['Border', 'Coś ma mieć krawędź.', 'Karta, pole.']]],
    behaviour: ['Nie rusza się i nie reaguje.', 'W liście wierszy z tłem po najechaniu kreska znika przy podświetlonym wierszu.', 'W trybach HC jest pełna, żeby było ją widać.'] }, 'skeleton');

  // ---------- Password field ----------
  // Nowe hasło: zdanie pod polem i cztery kreski. Puste pole mówi, jakie hasło ma być, a w trakcie pisania zdanie podaje jedną następną rzecz do zrobienia.
  // mode: new (rejestracja) | current (logowanie, bez kresek). check() przed wysłaniem mówi wszystko, czego brakuje
  const RULES = [{ label: 'Co najmniej 8 znaków', short: '8 znaków', min: 8 }, { label: 'Wielka litera', short: 'wielka litera', add: 'Dodaj wielką literę.', test: (v) => /\p{Lu}/u.test(v) }, { label: 'Cyfra', short: 'cyfra', add: 'Dodaj cyfrę.', test: (v) => /\d/.test(v) }];
  const LEVEL = [['', null], ['Słabe', 'danger'], ['Średnie', 'warning'], ['Dobre', 'success'], ['Mocne', 'success']];
  // hasła, które spełniają wymagania, a i tak padają pierwsze: słowa z list wycieków, ciągi i powtórki
  const EASY = /^(haslo|hasło|password|passw0rd|qwerty|qwertz|admin|welcome|zaq1|iloveyou|polska|kochanie)[\d\W_]*$/i, dull = (v) => EASY.test(v) || /(.)\1{3,}/.test(v) || /(?:01234|12345|23456|34567|45678|56789|abcde|qwert)/i.test(v);
  const chars = (k) => `${k} ${k === 1 ? 'znak' : k % 10 > 1 && k % 10 < 5 && (k % 100 < 12 || k % 100 > 14) ? 'znaki' : 'znaków'}`;
  function passwordField(o = {}) {
    const fresh = o.mode !== 'current', rules = fresh && o.rules !== false ? o.rules || RULES : [], id = 'pw' + (++n); let caps = false, failed = false, said = 0, level = -1;
    const field = D.textField({ label: o.label || 'Hasło', labelPos: o.labelPos, value: o.value, helper: o.helper || false, disabled: o.disabled, state: o.state, error: o.error, end: 'reveal' }, () => { sync(); o.onInput && o.onInput(inp.value, root.valid, level); }), inp = field.querySelector('input');
    inp.autocomplete = fresh ? 'new-password' : 'current-password'; inp.spellcheck = false; inp.setAttribute('autocapitalize', 'off');
    const need = rules.map((r) => r.short || r.label.toLowerCase()), want = rules.length ? (rules[0].min ? 'Min. ' : 'Wymagane: ') + need.slice(0, -1).join(', ') + (need.length > 1 ? ' i ' : '') + need[need.length - 1] + '.' : '';
    const live = h('span', { class: 'ds-sr', role: 'status' });
    const word = h('b'), hint = h('span'), pre = h('span'), line = h('div', { class: 'ds-pass__s', id }, pre, word, hint), bars = h('div', { class: 'ds-pass__m', 'aria-hidden': 'true' }, ...[0, 1, 2, 3].map((i) => h('i', {}, h('u', { style: `--i:${i}` }))));
    const back = rules.length ? h('div', { class: 'ds-pass__b' }, line, bars) : null, root = h('div', { class: 'ds-pass', 'data-label': o.labelPos || null }, field, back, live); if (back) inp.setAttribute('aria-describedby', inp.getAttribute('aria-describedby') + ' ' + id);
    const part = (r, v) => (r.min ? Math.min(1, [...v].length / r.min) : r.test(v) ? 1 : 0), missing = () => rules.filter((r) => part(r, inp.value) < 1), easy = () => rules.length && dull(inp.value);
    // siła: 1–2 w drodze do wymagań, 3 gdy spełnione, 4 gdy do tego długie. Łatwe do zgadnięcia zawsze zostaje na 1
    const grade = (v, left) => (!v ? 0 : easy() ? 1 : left.length ? (rules.reduce((a, r) => a + part(r, v), 0) / rules.length > .6 ? 2 : 1) : [...v].length >= 12 ? 4 : 3);
    const next = (v, left) => { if (!v) return want; if (easy()) return 'Łatwo je zgadnąć, zmień je.'; const len = left.find((r) => r.min); if (len) return `Jeszcze ${chars(len.min - [...v].length)}.`; if (left.length) return left[0].add || `Brakuje: ${left[0].short || left[0].label.toLowerCase()}.`; return level === 4 ? '' : 'Może być dłuższe.'; };
    const swap = (el, t) => { if (el.textContent === t) return; const num = /\d/.test(t) && /\d/.test(el.textContent) && el === hint; el.textContent = t; if (!num && root.isConnected && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate([{ opacity: 0, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.emphasized }); };
    function sync() {
      const v = inp.value, left = missing(); root.valid = rules.length ? !left.length && !easy() : !!v;
      if (failed && root.valid) { failed = false; field.setState('default'); }
      level = grade(v, left); if (back) { const [w, it] = LEVEL[level]; back.dataset.level = level; if (it) bars.dataset.variant = it; else delete bars.dataset.variant; pre.textContent = w ? 'Siła hasła: ' : ''; swap(word, w ? `${w}. ` : ''); swap(hint, next(v, left)); back.toggleAttribute('data-quiet', failed); }
      clearTimeout(said); if (rules.length && v) said = setTimeout(() => (live.textContent = line.textContent), 900);
    }
    // Caps Lock: cicha podpowiedź pod polem, bo hasła nie widać
    inp.addEventListener('keydown', (e) => { const c = !!(e.getModifierState && e.getModifierState('CapsLock')); if (c === caps || failed || o.state) return; caps = c; field.say(null, c ? 'Caps Lock jest włączony' : o.helper || ''); });
    root.check = () => { const left = missing(); if (root.valid) return true; failed = true; sync(); field.setState('error', !inp.value ? 'Wpisz hasło' : left.length ? `Brakuje: ${left.map((r) => r.short || r.label.toLowerCase()).join(', ')}` : 'To hasło łatwo zgadnąć, wybierz inne'); inp.focus(); return false; };
    root.field = field; root.input = inp; Object.defineProperty(root, 'value', { get: () => inp.value }); Object.defineProperty(root, 'level', { get: () => level }); sync(); return root;
  }
  const tried = (e) => { const f = document.activeElement; e.check(); if (f && f.focus) f.focus({ preventScroll: true }); return e; };
  def({ id: 'password-field', name: 'Password field', level: 'Molecules', group: 'Formularze', uses: ['text-field', 'icon-button', 'message'], summary: 'Pole na hasło z podglądem. Przy rejestracji cztery kreski pokazują siłę hasła, a zdanie nad nimi mówi, co jeszcze dodać.',
    props: [{ key: 'mode', label: 'Mode', type: 'seg', options: ['new', 'current'], def: 'new', g: 'variant' }, { key: 'state', label: 'State', type: 'seg', options: ['default', 'error', 'disabled'], def: 'default', g: 'state' },
      { key: 'label', label: 'Label', type: 'text', def: 'Hasło', g: 'part' }, { key: 'label.position', label: 'Position', type: 'seg', options: ['inside', 'above'], def: 'inside', of: 'label' }, { key: 'value', label: 'Value', type: 'text', def: 'Kotek', g: 'part' }, { key: 'helper', label: 'Helper', type: 'text', opt: true, def: '', sample: 'Nie używaj hasła z innej strony', g: 'part' }],
    render: (p) => { const el = passwordField({ mode: p.mode, label: p.label, labelPos: p['label.position'], value: p.value, helper: p.helper, disabled: p.state === 'disabled' }); window.DSC.fill(el, 1); if (p.state === 'error') { if (p.mode === 'new') tried(el); else el.field.say('error', 'E-mail albo hasło się nie zgadza'); } return { el, code: `const p = DSC.passwordField({ label: '${p.label}'${p['label.position'] === 'above' ? ", labelPos: 'above'" : ''}${p.mode === 'current' ? ", mode: 'current'" : ''}${p.helper ? `, helper: '${p.helper}'` : ''}, onInput });\nif (p.check()) wyslij(p.value)` }; },
    states: () => [['Puste', {}], ['Słabe', { value: 'kot' }], ['Średnie', { value: 'Kotek na' }], ['Dobre', { value: 'Kotek na7' }], ['Mocne', { value: 'Kotek na dachu 7' }], ['Łatwe do zgadnięcia', { value: 'Haslo12345' }], ['Po wysłaniu', { value: 'kot', miss: true }], ['Etykieta nad polem', { value: 'kotek', labelPos: 'above' }], ['Logowanie', { mode: 'current', value: 'Kotek' }], ['Wyłączone', { value: 'kotek', disabled: true }]].map(([t, o]) => { const e = passwordField(o); window.DSC.fill(e, 1); if (o.miss) tried(e); return [t, e]; }),
    anatomy: { parts: ['Text field z hasłem', 'Oko w slocie end: pokaż i ukryj', 'Zdanie: siła hasła i jedna następna rzecz do zrobienia', 'Cztery kreski: czerwona, bursztynowa, zielone'], fig: () => { const e = passwordField({ value: 'Kotek' }); window.DSC.fill(e, 1); return e; } },
    guide: ['Nowe hasło czy logowanie', ['', 'new', 'current'], [['Kiedy', 'Rejestracja, zmiana hasła.', 'Logowanie.'], ['Wymagania', 'Widać od początku, zanim ktoś zacznie pisać.', 'Nie ma. Pokazałyby, jak wygląda hasło.'], ['Błąd', 'Mówi, czego brakuje.', '„E-mail albo hasło się nie zgadza”, bez wskazywania którego.'], ['Menedżer haseł', 'Podpowiada nowe hasło.', 'Wypełnia zapisane.']]],
    guide2: ['Kreski', ['', 'Siła', 'Zdanie'], [['1', 'Słabe', 'Ile znaków brakuje. Tu zostają też hasła łatwe do zgadnięcia.'], ['2', 'Średnie', 'Czego jeszcze brakuje: litery albo cyfry.'], ['3', 'Dobre', 'Spełnia wymagania, można wysłać.'], ['4', 'Mocne', 'Spełnia wymagania i ma co najmniej 12 znaków.']]],
    behaviour: ['Kreski wypełniają się po kolei, od lewej. Kolor mają tylko one, pole i zdanie zostają szare.', 'Zdanie podaje jedną następną rzecz, więc mieści się w jednej linii i nic nie skacze.', 'Pole robi się czerwone dopiero po próbie wysłania, nigdy w trakcie pisania.', 'Siły nie pokazuje sam kolor: zawsze jest też słowo.', 'Włączony Caps Lock: cicha podpowiedź pod polem.'] }, 'text-field');

  Object.assign(D, { divider, passwordField });
})();
