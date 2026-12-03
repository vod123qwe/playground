// Lab UI · builders for the customise panels of every lab piece (pairs with lab-ui.css)
//
//   const g = LabUI.group(panel, 'Size');
//   LabUI.slider(g, { label: 'Width', min: 100, max: 300, step: 5, unit: 'cm', value: 200, def: 200, onInput: v => … });
//   LabUI.seg(g, { label: 'Base', options: [['frame', 'Steel frame'], ['plinth', 'Plinth']], value: 'frame', onChange: v => … });
//   LabUI.check(g, { label: 'Rail on the top', value: true, onChange: v => … });
//   LabUI.color(g, { label: 'Tint', value: '#e63d97', onInput: v => … });
//
//   LabUI.select(g, { label: 'Surface', options: [['concrete', 'Concrete'], ['ice', 'Ice']], value: 'concrete', onChange: v => … });
//   LabUI.slider(g, { label: 'Friction', min: 0, max: 1.5, step: .01, auto: .7, onInput: v => …, onAuto: v => … });   (auto: follows a given value until moved)
//   LabUI.tabs(g, { options: [['A', 'Setup A'], ['B', 'Setup B']], value: 'A', onChange: v => … });
//   LabUI.actions(g, [{ label: 'Reset', onClick }, { label: 'Drop', primary: true, onClick }]);
//   LabUI.note(g, 'Rubber on concrete: <b>0.70</b>'); LabUI.readouts(g, [{ key: 'speed', label: 'Speed', unit: 'm/s' }]);
//
// Every builder returns { row, set(value), get() }. Sliders: click the number to type (Enter applies, Esc cancels,
// arrows step, Shift × 10), drag the label to scrub (Alt for fine steps), double-click to go back to the default.
(function () {
  const ICON = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };

  // ---------- motion (03.12.2026): the lab's tokens and named effects; every control moves with these, not with numbers of its own ----------
  //   Tokens in lab-ui.css on :root: durations --m-quick / --m-moderate / --m-gentle, curves --e-standard / --e-enter / --e-exit / --e-spatial / --e-linear.
  //   The tone (html[data-motion] = raw | subtle | soft | lively, subtle when unset) re-sets them all; --m-slow slows everything (the storybook's slow motion).
  //   Effects: fade, rise, pop, slide, unfold, glide, press. A control asks for an effect; the effect takes its time and curve from the tokens.
  //   LabUI.motion.play(el, 'pop', { out, dir }) → the Animation (null with no WAAPI); in reduced motion every travelling effect becomes a fade.
  //   LabUI.motion.t('gentle') → ms, .e('enter') → the curve, .tone('soft'), .duration(distance, size) → ms (the calculator)
  const motion = (() => {
    const root = () => document.documentElement, css = n => getComputedStyle(root()).getPropertyValue(n).trim();
    const slow = () => parseFloat(css('--m-slow')) || 1;
    const t = name => name === 'instant' ? 0 : (parseFloat(css(`--m-${name}-b`)) || { quick: 140, moderate: 240, gentle: 400 }[name] || 240) * slow();
    const e = name => css(`--e-${name}`) || 'ease';
    const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    // what each effect is for, its token pair (in, out) and its keyframes
    const EFFECTS = {
      fade:   { t: 'quick', e: 'linear', out: ['quick', 'linear'], safe: true, for: 'Opacity only: states, colours, things that do not travel', kf: () => [{ opacity: 0 }, { opacity: 1 }] },
      rise:   { t: 'moderate', e: 'enter', out: ['quick', 'exit'], for: 'Small things that appear by their trigger: tooltips, hints', kf: o => [{ opacity: 0, translate: `0 ${6 * (o.dir || 1)}px` }, { opacity: 1, translate: '0 0' }] },
      pop:    { t: 'moderate', e: 'enter', out: ['quick', 'exit'], for: 'Menus and popovers: they grow out of what opened them', kf: () => [{ opacity: 0, scale: .96, translate: '0 -4px' }, { opacity: 1, scale: 1, translate: '0 0' }] },
      slide:  { t: 'gentle', e: 'enter', out: ['moderate', 'exit'], for: 'Panes that take turns: tabs, steps; from the side of the new one', kf: o => [{ opacity: 0, translate: `${12 * (o.dir || 1)}px 0` }, { opacity: 1, translate: '0 0' }] },
      unfold: { t: 'gentle', e: 'enter', out: ['moderate', 'exit'], for: 'Rows and groups that open in place: the rest makes room (LabUI.show)', kf: () => [{ opacity: 0, clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, clipPath: 'inset(0 0 0 0)' }] },
      glide:  { t: 'gentle', e: 'spatial', out: ['gentle', 'spatial'], safe: true, for: 'One thing moving to a new place: the chosen pill, a knob', kf: o => [{ translate: `${-(o.dist || 120)}px 0` }, { translate: '0 0' }] },
      press:  { t: 'quick', e: 'standard', out: ['quick', 'standard'], safe: true, for: 'The answer to a press: a touch smaller, then back', kf: () => [{ scale: 1 }, { scale: .94 }, { scale: 1 }] }
    };
    function play(el, name, o = {}) {
      if (!el || !el.animate) return null;
      let fx = EFFECTS[name] || EFFECTS.fade; if (reduced() && !fx.safe) fx = EFFECTS.fade; if (reduced() && name === 'press') return null;
      for (const a of el.getAnimations()) a.cancel();
      const kf = fx.kf(o); if (o.out) kf.reverse();
      return el.animate(kf, { duration: o.out ? t(fx.out[0]) : t(fx.t), easing: o.out ? e(fx.out[1]) : e(fx.e), fill: o.out ? 'forwards' : 'none' });
    }
    // the duration calculator: longer for a longer way and a bigger thing, in the project's tone (our rule of thumb, kept between 100 and 600 ms)
    const duration = (distance, size = 0) => Math.round(Math.min(600, Math.max(100, 120 + 16 * Math.sqrt(Math.max(0, distance)) + 6 * Math.sqrt(Math.max(0, size)))) * (t('moderate') / slow() / 240));
    const TONES = ['raw', 'subtle', 'soft', 'lively'];
    const tone = name => { if (name == null) return root().dataset.motion || 'subtle'; if (name === 'subtle') delete root().dataset.motion; else root().dataset.motion = name; return name; };
    const setSlow = k => root().style.setProperty('--m-slow', k);
    return { t, e, play, duration, tone, TONES, EFFECTS, reduced, slow: setSlow };
  })();

  let uid = 0;
  const decimals = step => { const s = String(step); return s.includes('.') ? s.split('.')[1].length : 0; };

  function group(parent, title, { open = false, key } = {}) {   // (closed unless opened during this visit: the state lives for the tab's session)
    const sec = el('section', 'ui-grp'), hd = el('button', 'ui-gh'), gb = el('div', 'ui-gb'), gi = el('div', 'ui-gi');
    hd.type = 'button'; hd.innerHTML = `<span></span><svg ${ICON}><path d="M6 9l6 6 6-6"/></svg>`; hd.firstChild.textContent = title;
    const id = `ui-g${++uid}`; gb.id = id; hd.setAttribute('aria-controls', id);
    let isOpen = open;
    if (key) try { const v = sessionStorage.getItem(key); if (v != null) isOpen = v === '1'; } catch (e) {}
    const setOpen = v => { sec.classList.toggle('closed', !v); hd.setAttribute('aria-expanded', String(v)); gi.inert = !v; if (key) try { sessionStorage.setItem(key, v ? '1' : '0'); } catch (e) {} };
    hd.addEventListener('click', () => setOpen(sec.classList.contains('closed')));
    setOpen(isOpen);
    gb.appendChild(gi); sec.append(hd, gb); parent.appendChild(sec);
    gi.section = sec;
    return gi;
  }

  function slider(parent, o) {
    const { label, min, max, step = 1, unit = '' } = o; let def = o.def ?? o.auto, auto = o.auto, over = o.auto != null && o.value != null && o.value !== o.auto;   // (auto: a value given from outside, e.g. by the materials; moved by hand, it is an override until Auto)
    const dp = o.decimals ?? decimals(step), fmt = o.format || (v => (+v).toFixed(dp));
    const row = el('div', 'ui-row scrub'), id = `ui-s${++uid}`;
    const lab = el('label', 'ui-label', label); lab.htmlFor = id;
    const val = el('span', 'ui-value'), num = el('input', 'ui-num'), un = el('span', 'ui-unit', unit);
    num.type = 'text'; num.inputMode = 'decimal'; num.spellcheck = false; num.setAttribute('aria-label', `${label}, type a value`);
    const chip = el('button', 'ui-auto', 'Auto'); chip.type = 'button'; chip.title = 'Back to the given value'; chip.setAttribute('aria-label', `${label}: back to the given value`);
    if (auto != null) val.append(chip);
    else if (o.reset && def != null) { chip.textContent = 'Reset'; chip.classList.add('ui-reset'); chip.title = 'Back to the default'; chip.setAttribute('aria-label', `${label}: back to the default`); val.append(chip); row.classList.add('can-reset'); }   // (opt-in: a visible way back to the default, besides the double-click)
    val.append(num); if (unit) val.append(un);
    const wrap = el('div', 'ui-slider'), inp = el('input'); inp.type = 'range'; inp.id = id; inp.min = min; inp.max = max; inp.step = step;
    wrap.appendChild(inp);
    const notch = el('i', 'ui-def'); wrap.appendChild(notch);
    const placeDef = () => { notch.hidden = def == null; if (def != null) notch.style.setProperty('--d', (def - min) / (max - min)); };
    placeDef();
    row.append(lab, val, wrap); parent.appendChild(row);
    const clamp = v => Math.min(max, Math.max(min, v));
    const snap = v => clamp(Math.round((v - min) / step) * step + min);
    let cur = o.value ?? auto ?? min;
    function paint() {
      inp.value = cur; const pc = `${((cur - min) / (max - min)) * 100}%`; inp.style.setProperty('--p', pc); row.style.setProperty('--p', pc);   // (the row too: the soft look fills the whole bar)
      if (document.activeElement !== num) num.value = fmt(cur);
      inp.setAttribute('aria-valuetext', `${fmt(cur)}${unit ? ' ' + unit : ''}`);
      row.classList.toggle('at-def', def != null && Math.abs(cur - def) < step / 2);
      row.classList.toggle('override', auto != null && over);
    }
    function set(v, fire) { const n = snap(+v); if (!Number.isFinite(n)) return; const changed = n !== cur; cur = n; if (fire && changed && auto != null) over = true; paint(); if (fire && changed && o.onInput) o.onInput(cur); }
    const toAuto = () => { if (auto == null) return; over = false; cur = snap(auto); paint(); o.onAuto && o.onAuto(cur); };
    chip.addEventListener('click', e => { e.stopPropagation(); if (auto != null) toAuto(); else if (def != null) { set(def, true); o.onChange && o.onChange(cur); } });
    inp.addEventListener('input', () => set(inp.value, true));
    inp.addEventListener('change', () => o.onChange && o.onChange(cur));
    // the number: type it
    let before = cur;
    num.addEventListener('focus', () => { before = cur; num.value = fmt(cur); num.select(); });
    num.addEventListener('keydown', e => {
      if (e.key === 'Enter') { num.blur(); }
      else if (e.key === 'Escape') { set(before, true); num.value = fmt(cur); num.blur(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); set(cur + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1), true); num.value = fmt(cur); num.select(); }
    });
    num.addEventListener('blur', () => { const t = num.value.replace(',', '.').replace(/[^\d.+-]/g, ''); if (t !== '') set(parseFloat(t), true); paint(); if (o.onChange && cur !== before) o.onChange(cur); });
    // the label: drag to scrub (the whole range in about 240 px; Alt: ten times finer)
    lab.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.pointerType === 'touch') return;          // on touch a drag scrolls the panel
      e.preventDefault();
      const x0 = e.clientX, v0 = cur; let moved = false;
      try { lab.setPointerCapture(e.pointerId); } catch (err) {}
      const move = ev => { const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 3) return; moved = true; row.classList.add('scrubbing');
        set(v0 + dx / 240 * (max - min) * (ev.altKey ? .1 : 1), true); };
      const up = () => { lab.removeEventListener('pointermove', move); lab.removeEventListener('pointerup', up); lab.removeEventListener('pointercancel', up); row.classList.remove('scrubbing');
        if (!moved) inp.focus(); else if (o.onChange) o.onChange(cur); };
      lab.addEventListener('pointermove', move); lab.addEventListener('pointerup', up); lab.addEventListener('pointercancel', up);
    });
    // double-click: back to the default
    const reset = () => { if (auto != null) return toAuto(); if (def != null) { set(def, true); o.onChange && o.onChange(cur); } };
    inp.addEventListener('dblclick', reset); lab.addEventListener('dblclick', reset);
    if (o.hint) row.appendChild(el('p', 'ui-hint', o.hint));
    paint();
    return { row, input: inp, set: v => set(v, false), get: () => cur, setDef: v => { def = v; placeDef(); paint(); },   // the default can follow a chosen look
      setAuto: v => { auto = def = v; placeDef(); if (!over) cur = snap(v); paint(); }, isAuto: () => auto != null && !over, toAuto,
      override: v => { over = auto != null; cur = snap(+v); paint(); } };   // (a value set by hand earlier, shown as one: e.g. on switching back to a setup)
  }

  //   options: [[value, name]] or [[value, name, { count, icon }]] (a count after the name; an icon instead of the name, the name then read out and in a tooltip)
  //   bare: no label row (a filter or a switch on a page); ground: false, no track behind the options; size: 'lg' (34 px, body text)
  //   returns { row, box, set(v), get(), disable(v, on), count(v, n) }
  function seg(parent, o) {
    const row = el('div', 'ui-row' + (o.bare ? ' bare' : '')), lab = el('span', 'ui-label', o.label), box = el('div', 'ui-seg' + (o.ground === false ? ' noground' : '') + (o.size === 'lg' ? ' lg' : ''));
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', o.label);
    let cur = o.value;
    // (the soft look: one thumb slides under the chosen option, placed from the option's box)
    const place = () => { const b = [...box.children].find(x => x.dataset.v === String(cur)); if (!b || !b.offsetWidth) return;
      if (!box.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('ready')));   // (the first placing does not glide in from nowhere)
      box.style.setProperty('--sx', b.offsetLeft + 'px'); box.style.setProperty('--sy', b.offsetTop + 'px'); box.style.setProperty('--sw', b.offsetWidth + 'px'); box.style.setProperty('--sh', b.offsetHeight + 'px'); };
    const paint = () => { [...box.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(cur)))); place(); };
    for (const [v, t, x = {}] of o.options) {
      const b = el('button', x.icon ? 'ico' : null, x.icon ? null : t); b.type = 'button'; b.dataset.v = v;
      if (x.icon) { b.innerHTML = icon(x.icon); b.setAttribute('aria-label', t); tip(b, t); }
      if (x.count != null) b.appendChild(el('small', 'ui-count', String(x.count)));
      b.addEventListener('click', () => { if (cur === v) return; cur = v; paint(); o.onChange && o.onChange(v); });
      box.appendChild(b);
    }
    if (o.bare) row.append(box); else row.append(lab, el('span'), box); parent.appendChild(row); paint();
    if (!o.bare && o.options.length > 3 || o.options.reduce((n, [, t]) => n + String(t).length, 0) > 20) row.classList.add('stack');   // (many or long options: under the label)
    if (window.ResizeObserver) new ResizeObserver(place).observe(box);
    requestAnimationFrame(place); if (document.fonts) document.fonts.ready.then(place);   // (the thumb measured again once the row is laid out and the font is in)
    return { row, box, set: v => { cur = v; paint(); }, get: () => cur, disable: (v, on = true) => { const b = box.querySelector(`[data-v="${v}"]`); if (b) b.disabled = on; },
      count: (v, n) => { const c = box.querySelector(`[data-v="${v}"] .ui-count`); if (c) { c.textContent = String(n); place(); } } };
  }

  function check(parent, o) {
    const row = el('div', 'ui-row'), id = `ui-c${++uid}`, lab = el('label', 'ui-label', o.label), inp = el('input', 'ui-check');
    lab.htmlFor = id; inp.type = 'checkbox'; inp.id = id; inp.checked = !!o.value;
    inp.addEventListener('change', () => o.onChange && o.onChange(inp.checked));
    row.append(lab, inp); if (o.hint) row.appendChild(el('p', 'ui-hint', o.hint)); parent.appendChild(row);
    return { row, set: v => { inp.checked = !!v; }, get: () => inp.checked };
  }

  // ---------- colour well: a field with a round sample and the hex; the sample opens a picker in a small menu over the page, after Figma's
  //   (Jarek 03.12): a colour plane, a hue bar (and an opacity bar with alpha: true), an eyedropper where the browser has one,
  //   the value as Hex, RGB or HSL (the choice is remembered), optional presets. A press outside or Esc closes it.
  //   inline: true keeps the picker under the row instead (for docs). One menu open at a time.
  //   LabUI.color(parent, { label, value: '#e63d97', alpha, presets: ['#…'], inline, onInput, onChange }) → { row, set(v), get(), open(on) }
  const cx = {
    hex2rgb(h) { h = String(h || '').trim().replace(/^#/, ''); if (/^[0-9a-f]{3,4}$/i.test(h)) h = h.split('').map(c => c + c).join(''); if (!/^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(h)) return null;
      const n = i => parseInt(h.slice(i, i + 2), 16); return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 }; },
    rgb2hex: (r, g, b, a = 1) => '#' + [r, g, b].concat(a < 1 ? [Math.round(a * 255)] : []).map(x => Math.round(x).toString(16).padStart(2, '0')).join(''),
    hsv2rgb(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }; return { r: f(5), g: f(3), b: f(1) }; },
    rgb2hsv(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
      const h = d ? 60 * (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) : null; return { h: h == null ? null : (h + 360) % 360, s: mx ? d / mx : 0, v: mx }; },
    hsl2rgb(h, s, l) { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return { r: f(0), g: f(8), b: f(4) }; },
    rgb2hsl(r, g, b) { const { h, s: sv, v } = cx.rgb2hsv(r, g, b), l = v * (1 - sv / 2); return { h: h || 0, s: l && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0, l }; }
  };
  const FMT_KEY = 'labui-color-format';
  let popOpen = null;   // (the colour menu open now: one at a time)
  function color(parent, o) {
    const row = el('div', 'ui-row ui-crow'), id = `ui-k${++uid}`, lab = el('label', 'ui-label', o.label), f = el('div', 'ui-cfield');
    const sw = el('button', 'ui-cswatch'), hex = el('input', 'ui-chex'), al = o.alpha ? el('input', 'ui-calpha') : null;
    sw.type = 'button'; sw.setAttribute('aria-label', `${o.label}: pick a colour`); sw.setAttribute('aria-haspopup', 'dialog'); sw.setAttribute('aria-expanded', 'false');
    hex.id = id; lab.htmlFor = id; hex.spellcheck = false; hex.autocomplete = 'off'; hex.maxLength = o.alpha ? 9 : 7; hex.setAttribute('aria-label', `${o.label}, hex`);
    f.append(sw, hex); if (al) { al.inputMode = 'numeric'; al.setAttribute('aria-label', `${o.label}, opacity`); f.appendChild(al); }
    row.append(lab, f); parent.appendChild(row);

    const S = { h: 0, s: 0, v: 0, a: 1 };
    const fromRgb = (c, a) => { const k = cx.rgb2hsv(c.r, c.g, c.b); if (k.h != null && k.s > 0) S.h = k.h; S.s = k.s; S.v = k.v; S.a = o.alpha ? (a ?? 1) : 1; };
    const rgb = () => cx.hsv2rgb(S.h, S.s, S.v);
    const value = () => { const c = rgb(); return cx.rgb2hex(c.r, c.g, c.b, S.a); };
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    let fmt = 'hex'; try { fmt = localStorage.getItem(FMT_KEY) || 'hex'; } catch (e) {}
    let P = null, ins = [];   // (the picker, built the first time it opens)

    function build() {
      const cp = el('div', 'ui-cp'); cp.setAttribute('role', 'dialog'); cp.setAttribute('aria-label', `${o.label}: colour`);
      const sv = el('div', 'ui-cp-sv'), svT = el('span', 'ui-cp-thumb'); sv.appendChild(svT);
      svT.tabIndex = 0; svT.setAttribute('role', 'slider'); svT.setAttribute('aria-label', 'Saturation and brightness');
      const bars = el('div', 'ui-cp-bars'), col = el('div', 'ui-cp-col');
      const mkBar = (cls, name) => { const b = el('div', 'ui-cp-bar ' + cls), t = el('span', 'ui-cp-thumb'); t.tabIndex = 0; t.setAttribute('role', 'slider'); t.setAttribute('aria-label', name); b.appendChild(t); col.appendChild(b); return b; };
      const hueB = mkBar('ui-cp-hue', 'Hue'), alB = o.alpha ? mkBar('ui-cp-alpha', 'Opacity') : null;
      if (window.EyeDropper) bars.appendChild(iconButton(null, { icon: 'pipette', variant: 'plain', size: 'sm', label: 'Pick from the screen', onClick: () => new EyeDropper().open().then(r => { const c = cx.hex2rgb(r.sRGBHex); if (c) { fromRgb(c, S.a); emit(true); } }).catch(() => {}) }).el);
      bars.appendChild(col); cp.append(sv, bars);
      const pop = o.inline ? null : el('div', 'ui-cpop');
      if (pop) { pop.appendChild(cp); for (const c of ['lab-ui', 'soft', 'dark']) if (c === 'lab-ui' || row.closest('.' + c)) pop.classList.add(c); document.body.appendChild(pop); }
      else { cp.classList.add('inline'); row.appendChild(cp); }
      const fs = seg(cp, { label: 'Format', options: [['hex', 'Hex'], ['rgb', 'RGB'], ['hsl', 'HSL']], value: fmt, onChange: v => { fmt = v; try { localStorage.setItem(FMT_KEY, v); } catch (e) {} fields(); } });
      fs.row.classList.add('ui-cp-fmt');
      const vals = el('div', 'ui-cp-vals'); cp.appendChild(vals);
      if (o.presets && o.presets.length) { const ps = el('div', 'ui-cp-presets');
        for (const c of o.presets) { const b = el('button'); b.type = 'button'; b.style.setProperty('--c', c); b.setAttribute('aria-label', c); tip(b, c.toUpperCase());
          b.addEventListener('click', () => { const v = cx.hex2rgb(c); if (v) { fromRgb(v, v.a); emit(true); } }); ps.appendChild(b); } cp.appendChild(ps); }
      // dragging on the plane and the bars; the arrow keys on their thumbs
      const drag = (box, set) => box.addEventListener('pointerdown', e => {
        if (e.button) return; e.preventDefault(); box.setPointerCapture(e.pointerId); box.classList.add('drag');
        const at = ev => { const r = box.getBoundingClientRect(); set(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)); emit(false); };
        at(e); box.firstChild.focus({ preventScroll: true });
        const mv = ev => at(ev), up = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); box.classList.remove('drag'); emit(true); };
        box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); });
      drag(sv, (x, y) => { S.s = x; S.v = 1 - y; });
      drag(hueB, x => { S.h = x * 360; });
      if (alB) drag(alB, x => { S.a = Math.round(x * 100) / 100; });
      const keys = (t, fn) => t.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); fn(d[0] * (e.shiftKey ? 10 : 1), d[1] * (e.shiftKey ? 10 : 1)); emit(true); });
      keys(svT, (dx, dy) => { S.s = clamp(S.s + dx / 100, 0, 1); S.v = clamp(S.v + dy / 100, 0, 1); });
      keys(hueB.firstChild, (dx, dy) => { S.h = (S.h + dx + dy + 360) % 360; });
      if (alB) keys(alB.firstChild, (dx, dy) => { S.a = clamp(Math.round(S.a * 100 + dx + dy) / 100, 0, 1); });
      P = { pop, cp, sv, svT, hueB, alB, vals };
      fields();
    }
    function fields() {   // the value fields for the chosen format
      const vals = P.vals; vals.innerHTML = ''; ins = [];
      const add = (k, name, max, wide) => { const w = el('label', 'ui-cp-f' + (wide ? ' wide' : '')), s = el('span', null, k), i = el('input'); i.spellcheck = false; i.autocomplete = 'off';
        i.setAttribute('aria-label', name); if (max) i.inputMode = 'numeric'; w.append(s, i); vals.appendChild(w); ins.push({ i, k, max });
        i.addEventListener('input', () => readFields(false)); i.addEventListener('change', () => readFields(true));
        i.addEventListener('keydown', e => { if (!max || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return; e.preventDefault(); i.value = clamp((+i.value || 0) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1), 0, max); readFields(true); });
        return i; };
      if (fmt === 'hex') add('#', 'Hex', 0, true);
      else if (fmt === 'rgb') { add('R', 'Red', 255); add('G', 'Green', 255); add('B', 'Blue', 255); }
      else { add('H', 'Hue', 360); add('S', 'Saturation', 100); add('L', 'Lightness', 100); }
      paint();
    }
    function readFields(done) {
      const n = ins.map(x => x.i.value.trim());
      if (fmt === 'hex') { const c = cx.hex2rgb(n[0]); if (!c) { if (done) paint(); return; } fromRgb(c, o.alpha && n[0].replace('#', '').length === 8 ? c.a : S.a); }
      else { if (n.some(x => x === '' || isNaN(+x))) { if (done) paint(); return; } const [a, b, c] = n.map(Number);
        fromRgb(fmt === 'rgb' ? { r: clamp(a, 0, 255), g: clamp(b, 0, 255), b: clamp(c, 0, 255) } : cx.hsl2rgb(clamp(a, 0, 360), clamp(b, 0, 100) / 100, clamp(c, 0, 100) / 100), S.a); }
      emit(done, done ? null : document.activeElement);
    }
    // everything shows the state; the field being typed in is left alone
    function paint(keep) {
      const c = rgb(), solid = cx.rgb2hex(c.r, c.g, c.b), vars = [['--c', value()], ['--solid', solid], ['--hue', `hsl(${S.h} 100% 50%)`]];
      for (const [k, v] of vars) { row.style.setProperty(k, v); if (P && P.pop) P.pop.style.setProperty(k, v); }
      if (keep !== hex) hex.value = solid.slice(1).toUpperCase() + (o.alpha && S.a < 1 ? Math.round(S.a * 255).toString(16).padStart(2, '0').toUpperCase() : '');
      if (al && keep !== al) al.value = Math.round(S.a * 100) + '%';
      if (!P) return;
      P.svT.style.left = S.s * 100 + '%'; P.svT.style.top = (1 - S.v) * 100 + '%'; P.svT.setAttribute('aria-valuetext', `saturation ${Math.round(S.s * 100)}%, brightness ${Math.round(S.v * 100)}%`);
      P.hueB.style.setProperty('--p', S.h / 360); P.hueB.firstChild.setAttribute('aria-valuenow', Math.round(S.h));
      if (P.alB) { P.alB.style.setProperty('--p', S.a); P.alB.firstChild.setAttribute('aria-valuenow', Math.round(S.a * 100)); }
      const l = cx.rgb2hsl(c.r, c.g, c.b), v = fmt === 'hex' ? [solid.slice(1).toUpperCase()] : fmt === 'rgb' ? [c.r, c.g, c.b].map(Math.round) : [Math.round(S.s || S.v ? l.h : S.h), Math.round(l.s * 100), Math.round(l.l * 100)];
      ins.forEach((x, i) => { if (x.i !== keep) x.i.value = v[i]; });
    }
    const emit = (done, keep) => { paint(keep); const v = value(); o.onInput && o.onInput(v); if (done && o.onChange) o.onChange(v); };

    // the menu: under the field, its right edge on the field's (above when there is no room), kept on screen; it grows from the field
    function place() {
      const r = f.getBoundingClientRect(), p = P.pop, w = p.offsetWidth, h = p.offsetHeight, gap = 8;
      let x = Math.min(innerWidth - w - 8, Math.max(8, r.right - w)), y = r.bottom + gap, up = false;
      if (y + h > innerHeight - 8 && r.top - gap - h > 8) { y = r.top - gap - h; up = true; }
      p.style.left = x + 'px'; p.style.top = y + 'px'; p.classList.toggle('up', up);
      p.style.transformOrigin = `${Math.round(r.left + r.width / 2 - x)}px ${up ? '100%' : '0'}`;
    }
    const onDoc = e => { if (!P || !P.pop || P.pop.contains(e.target) || f.contains(e.target) || e.target.closest?.('.ui-tip')) return; open(false); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); open(false); sw.focus(); } };
    const onMove = () => { if (!row.isConnected) return open(false); place(); };
    function open(on) {
      if (o.inline) { if (!P) build(); return; }
      on = on == null ? !(P && P.pop.classList.contains('on')) : !!on;
      if (on) {
        if (!row.isConnected || !f.offsetParent) return;   /* (not on a hidden panel) */
        if (popOpen && popOpen !== api) popOpen.open(false);
        if (!P) build(); popOpen = api;
        for (const c of ['soft', 'dark']) P.pop.classList.toggle(c, !!row.closest('.' + c));
        P.pop.hidden = false; place(); P.pop.classList.add('on');
        if (P.pop.animate && motion) motion.play(P.pop, 'pop');
        document.addEventListener('pointerdown', onDoc, true); document.addEventListener('keydown', onKey, true);
        addEventListener('scroll', onMove, true); addEventListener('resize', onMove);
      } else if (P && P.pop.classList.contains('on')) {
        P.pop.classList.remove('on'); if (popOpen === api) popOpen = null;
        const done = () => { if (!P.pop.classList.contains('on')) P.pop.hidden = true; };
        const a = motion && motion.play(P.pop, 'pop', { out: true }); if (a) a.onfinish = done; else done();
        document.removeEventListener('pointerdown', onDoc, true); document.removeEventListener('keydown', onKey, true);
        removeEventListener('scroll', onMove, true); removeEventListener('resize', onMove);
      }
      sw.setAttribute('aria-expanded', String(on)); row.classList.toggle('open', on);
    }
    sw.addEventListener('click', () => open());

    // the row's own field: the hex typed in (Enter applies, Esc goes back), the opacity in percent
    hex.addEventListener('input', () => { const c = cx.hex2rgb(hex.value); if (c && /^#?([0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex.value.trim())) { fromRgb(c, hex.value.replace('#', '').length === 8 ? c.a : S.a); emit(false, hex); } });
    hex.addEventListener('keydown', e => { if (e.key === 'Enter') hex.blur(); if (e.key === 'Escape') { paint(); hex.blur(); } });
    hex.addEventListener('blur', () => { const c = cx.hex2rgb(hex.value); if (c) { fromRgb(c, hex.value.replace('#', '').length === 8 ? c.a : S.a); emit(true); } else paint(); });
    hex.addEventListener('focus', () => hex.select());
    if (al) { al.addEventListener('focus', () => al.select()); al.addEventListener('keydown', e => { if (e.key === 'Enter') al.blur(); });
      al.addEventListener('blur', () => { const n = parseFloat(al.value); if (!isNaN(n)) S.a = clamp(n, 0, 100) / 100; emit(true); }); }

    const start = cx.hex2rgb(o.value) || { r: 0, g: 0, b: 0, a: 1 }; fromRgb(start, start.a);
    const api = { row, set: v => { const c = cx.hex2rgb(v); if (c) { fromRgb(c, c.a); paint(); } }, get: value, open };
    if (o.inline) { row.classList.add('inline'); build(); } else paint();
    return api;
  }

  // swatches: round material samples; each option paints its own canvas (or gives a CSS background)
  function swatches(parent, o) {
    const row = el('div', 'ui-row'), lab = el('span', 'ui-label', o.label), name = el('span', 'ui-value'), box = el('div', 'ui-swatches');
    box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', o.label);
    let cur = o.value;
    const paint = () => { [...box.children].forEach(b => { const on = b.dataset.v === String(cur); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
      const opt = o.options.find(x => String(x.v) === String(cur)); name.textContent = opt ? opt.name : ''; };
    for (const opt of o.options) {
      const b = el('button', 'ui-sw'); b.type = 'button'; b.dataset.v = opt.v; b.title = opt.name; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', opt.name);
      if (opt.css) b.style.background = opt.css;
      const c = el('canvas'); c.width = c.height = 96; b.appendChild(c); b._c = c; b._opt = opt;
      b.addEventListener('click', () => { if (cur === opt.v) return; cur = opt.v; paint(); o.onChange && o.onChange(opt.v); });
      b.addEventListener('keydown', e => {
        const i = o.options.indexOf(opt), d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return; e.preventDefault(); const n = o.options[(i + d + o.options.length) % o.options.length]; box.querySelector(`[data-v="${n.v}"]`).focus(); box.querySelector(`[data-v="${n.v}"]`).click();
      });
      box.appendChild(b);
    }
    const repaint = () => { for (const b of box.children) if (b._opt.paint) b._opt.paint(b._c); };
    row.append(lab, name, box); parent.appendChild(row); paint(); repaint();
    return { row, set: v => { cur = v; paint(); }, get: () => cur, repaint };
  }

  // show / hide a control: the row unfolds and folds (height, spacing and opacity), never pops in (Jarek 03.12: "it should open out").
  // Works on a control ({ row }) or on any element; on a hidden page, in reduced motion or the first time it is laid out it just switches.
  function show(ctl, on) {
    const r = ctl && (ctl.row || ctl); if (!r) return; on = !!on;
    if (r._fold) { r._fold.cancel(); r._fold = null; }
    if (on === !r.hidden && !r._folding) return;
    const quiet = !r.animate || !r.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches || !(r.parentElement && r.parentElement.offsetParent);
    r._folding = false;
    if (quiet) { r.hidden = !on; return; }
    if (on) r.hidden = false;
    const cs = getComputedStyle(r), open = { height: r.offsetHeight + 'px', opacity: 1, marginTop: cs.marginTop, marginBottom: cs.marginBottom, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, minHeight: '0px', overflow: 'hidden' },
      shut = { height: '0px', opacity: 0, marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', minHeight: '0px', overflow: 'hidden' };
    r._folding = true;
    const a = r._fold = r.animate(on ? [shut, open] : [open, shut], { duration: motion.t(on ? 'gentle' : 'moderate'), easing: motion.e(on ? 'enter' : 'exit') }   /* (the unfold effect: gentle in, moderate out) */);
    a.onfinish = () => { r._fold = null; r._folding = false; if (!on) r.hidden = true; };
  }

  // ---------- select: a field with the chosen name; opens a short list under it (for choices too many or too long for seg) ----------
  // the hover mark of a list (Jarek 03.12): one soft ground that glides to the item under the pointer, or to the one focused from the keyboard
  //   (the glide effect: moderate, standard); it fades in where it first lands and fades out when the pointer leaves
  function hoverMark(box, sel) {
    const hl = el('span', 'ui-hl'); hl.setAttribute('aria-hidden', 'true'); box.prepend(hl); let shown = false;
    const to = it => { if (!it) return; if (!shown) hl.style.transition = 'none';
      hl.style.transform = `translateY(${it.offsetTop}px)`; hl.style.height = it.offsetHeight + 'px'; hl.style.left = it.offsetLeft + 'px'; hl.style.width = it.offsetWidth + 'px';
      if (!shown) { void hl.offsetWidth; hl.style.transition = ''; shown = true; } hl.classList.add('on'); };
    box.addEventListener('pointerover', e => { const it = e.target.closest(sel); if (it && box.contains(it)) to(it); });
    box.addEventListener('pointerleave', () => { const f = box.ownerDocument.activeElement; if (f && box.contains(f) && f.matches(':focus-visible')) to(f.closest(sel)); else { hl.classList.remove('on'); shown = false; } });
    box.addEventListener('focusin', e => { const it = e.target.closest(sel); if (it && e.target.matches(':focus-visible')) to(it); });
    return { to };
  }

  function select(parent, o) {
    const row = el('div', 'ui-row ui-selrow'), id = `ui-l${++uid}`, lab = el('span', 'ui-label', o.label), btn = el('button', 'ui-select');
    btn.type = 'button'; btn.id = id; lab.id = id + 'l'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-labelledby', `${lab.id} ${id}`);
    btn.innerHTML = `<span></span><svg ${ICON}><path d="M7 10l5 5 5-5"/></svg>`;
    const norm = list => list.map(x => Array.isArray(x) ? x : [x, x]);
    let opts = norm(o.options), cur = o.value ?? (opts[0] && opts[0][0]), menu = null;
    const paint = () => { const f = opts.find(([k]) => String(k) === String(cur)); btn.firstChild.textContent = f ? f[1] : ''; };
    const outside = e => { if (menu && !menu.contains(e.target) && !btn.contains(e.target)) close(); };
    function close(focus) { if (!menu) return; menu.remove(); menu = null; row.classList.remove('open'); btn.setAttribute('aria-expanded', 'false');
      btn.ownerDocument.removeEventListener('pointerdown', outside, true); if (focus) btn.focus(); }
    function open() {
      if (menu) return close();
      menu = el('div', 'ui-menu'); menu.setAttribute('role', 'listbox'); menu.setAttribute('aria-label', o.label);
      for (const [v, t] of opts) {
        const b = el('button', 'ui-opt'); b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(String(v) === String(cur)));
        b.innerHTML = `<span></span><svg ${ICON}><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`; b.firstChild.textContent = t;
        b.addEventListener('click', () => { close(true); if (String(v) !== String(cur)) { cur = v; paint(); o.onChange && o.onChange(v); } });
        menu.appendChild(b);
      }
      menu.addEventListener('keydown', e => { const bs = [...menu.querySelectorAll('.ui-opt')], i = bs.indexOf(e.target);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
        else if (e.key === 'Tab') close(); });
      hoverMark(menu, '.ui-opt');
      row.appendChild(menu); row.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
      const r = menu.getBoundingClientRect(), vh = (btn.ownerDocument.defaultView || window).innerHeight;   // (no room under it: it opens upwards)
      if (r.bottom > vh - 8 && r.height < row.getBoundingClientRect().top - 8) menu.classList.add('up');
      (menu.querySelector('[aria-selected=true]') || menu.querySelector('.ui-opt')).focus({ preventScroll: true });
      btn.ownerDocument.addEventListener('pointerdown', outside, true);
    }
    btn.addEventListener('click', open);
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!menu) open(); } });
    row.append(lab, btn); if (o.hint) row.appendChild(el('p', 'ui-hint', o.hint)); parent.appendChild(row); paint();
    return { row, set: v => { cur = v; paint(); }, get: () => cur,
      options: list => { opts = norm(list); if (!opts.some(([k]) => String(k) === String(cur))) cur = opts[0] && opts[0][0]; paint(); } };   // (the list can change with another choice)
  }

  // ---------- text: a short text or number typed in (a name, a label, a list on one line); onInput as it is typed, onChange on Enter or leaving ----------
  function text(parent, o) {
    const row = el('div', 'ui-row ui-textrow'), id = `ui-t${++uid}`, lab = el('label', 'ui-label', o.label), inp = el('input', 'ui-text');
    lab.htmlFor = id; inp.id = id; inp.type = 'text'; inp.value = o.value ?? ''; inp.spellcheck = false; if (o.placeholder) inp.placeholder = o.placeholder; if (o.numeric) inp.inputMode = 'decimal';
    inp.addEventListener('input', () => o.onInput && o.onInput(inp.value));
    inp.addEventListener('change', () => o.onChange && o.onChange(inp.value));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    row.append(lab, inp); if (o.hint) row.appendChild(el('p', 'ui-hint', o.hint)); parent.appendChild(row);
    return { row, input: inp, set: v => { inp.value = v; }, get: () => inp.value };
  }

  // ---------- tabs: a segmented choice across the full width, no label (setups A / B); options can be switched off ----------
  function tabs(parent, o) { const t = seg(parent, { ...o, label: o.label || '' }); t.row.classList.add('ui-tabs');   /* (ui-tabs, not tabs: a page's own .tabs, e.g. the lab board's header, would style the row) */ t.row.classList.remove('stack'); return t; }

  // ---------- swap: one pane in, the others out (tabs over panes). The new one fades in and slides a few px from the side it is on,
  // in the lab board's own motion (0.42 s, cubic-bezier(.2,.8,.2,1), the tiles' filter); dir: +1 from the right, -1 from the left ----------
  function swap(show, hide, dir = 1) {
    for (const h of hide || []) if (h && h !== show) h.hidden = true;
    if (!show) return; const was = !show.hidden; show.hidden = false;
    if (was || !show.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    motion.play(show, 'slide', { dir });   /* (the slide effect) */
  }

  // ---------- icons: one set for the lab (24 px grid, 1.75 stroke) and the icon button: a round button with one icon ----------
  //   LabUI.iconButton(parent, { icon: 'close', variant: 'soft' | 'surface' | 'solid' | 'plain', size: 'sm' | 'md' | 'lg', label, onClick, href })
  //   in HTML: <button class="ui-ibtn md soft" aria-label="Close">${LabUI.icon('close')}</button>   (sizes 28 / 36 / 40 px, 44 on touch)
  const ICONS = { close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', prev: '<path d="M14.5 6l-6 6 6 6"/>', next: '<path d="M9.5 6l6 6-6 6"/>',
    expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>', collapse: '<path d="M20 10h-6V4M4 14h6v6M14 10l6.5-6.5M10 14l-6.5 6.5"/>', open: '<path d="M7 17L17 7M9 7h8v8"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.5A1.5 1.5 0 0 0 13.5 5h-7A1.5 1.5 0 0 0 5 6.5v7A1.5 1.5 0 0 0 6.5 15H9"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/>', more: '<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>',
    tune: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    list: '<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.8"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11.2v5M12 7.9v.01"/>', chevron: '<path d="M6.5 9.5l5.5 5.5 5.5-5.5"/>',
    pipette: '<path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>' };
  const icon = name => `<svg ${ICON}>${ICONS[name] || name}</svg>`;
  function iconButton(parent, o) {
    const b = el(o.href ? 'a' : 'button', `ui-ibtn ${o.size || 'md'} ${o.variant || 'soft'}`);
    if (o.href) b.href = o.href; else b.type = 'button';
    b.setAttribute('aria-label', o.label || o.icon); if (o.label) tip(b, o.label);   /* (its label shows in the kit's tooltip) */ b.innerHTML = icon(o.icon);
    if (o.onClick) b.addEventListener('click', e => o.onClick(e, b));
    if (parent) parent.appendChild(b);
    return { el: b, row: b, set: name => { b.innerHTML = icon(name); } };
  }

  // ---------- tooltip: a short line on a quiet card, above its trigger (below when there is no room) ----------
  //   LabUI.tip(target, text) → { set(text) }: shows after 0.35 s of hover, at once on keyboard focus, on a tap on touch; Esc, scrolling or leaving hide it.
  //   LabUI.info(control, text): a small (i) after the control's label, with that tooltip (what a property does, where a value comes from).
  //   One tooltip element for the page; it takes the light or dark look of the panel its trigger sits in.
  let tipEl = null, tipOn = null, tipT = 0;
  function tipPlace(t) {
    const r = t.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight, gap = 8;
    const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)); let y = r.top - h - gap, below = false;
    if (y < 8) { y = r.bottom + gap; below = true; }
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px'; tipEl.classList.toggle('below', below);
  }
  function tipShow(t) {
    clearTimeout(tipT);
    if (!tipEl) { tipEl = el('div', 'ui-tip'); tipEl.id = 'ui-tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    tipEl.textContent = t._tip; tipEl.classList.toggle('dark', !!t.closest('.dark')); tipOn = t; t.setAttribute('aria-describedby', 'ui-tip');
    tipEl.classList.remove('on'); tipPlace(t); void tipEl.offsetWidth; tipEl.classList.add('on');
  }
  function tipHide(t) { clearTimeout(tipT); if (t && tipOn !== t) return; if (tipEl) tipEl.classList.remove('on'); if (tipOn) tipOn.removeAttribute('aria-describedby'); tipOn = null; }
  addEventListener('scroll', () => tipHide(), { passive: true, capture: true });
  addEventListener('keydown', e => { if (e.key === 'Escape' && tipOn) tipHide(); });
  function tip(t, text) {
    t._tip = text;
    if (!t._tipWired) { t._tipWired = true;
      t.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { clearTimeout(tipT); tipT = setTimeout(() => tipShow(t), tipOn ? 0 : 350); } });
      t.addEventListener('pointerleave', () => tipHide(t));
      t.addEventListener('focus', () => { if (t.matches(':focus-visible')) tipShow(t); });
      t.addEventListener('blur', () => tipHide(t));
      t.addEventListener('click', e => { if (t.classList.contains('ui-info')) { e.preventDefault(); e.stopPropagation(); tipOn === t ? tipHide(t) : tipShow(t); } }); }
    return { set: s => { t._tip = s; if (tipOn === t) tipShow(t); } };
  }
  function info(ctl, text) {
    const r = ctl && (ctl.row || ctl), lab = r && r.querySelector('.ui-label'); if (!lab) return null;
    const b = el('button', 'ui-info'); b.type = 'button'; b.setAttribute('aria-label', 'About ' + lab.textContent.trim()); b.innerHTML = icon('info');
    lab.appendChild(b); return tip(b, text);
  }

  // ---------- actions: buttons in a row; primary is filled, quiet is plain text ----------
  function actions(parent, list) {
    const row = el('div', 'ui-acts');
    const buttons = list.map(a => { const b = el('button', 'ui-btn' + (a.primary ? ' primary' : '') + (a.quiet ? ' quiet' : ''), a.label); b.type = 'button';
      if (a.title) b.title = a.title; b.addEventListener('click', () => a.onClick && a.onClick(b)); row.appendChild(b); return b; });
    parent.appendChild(row); return { row, buttons };
  }

  // ---------- a note: a line of quiet text under the controls (the source of a value, what a pair of materials gives) ----------
  function note(parent, html) { const p = el('div', 'ui-note'); p.innerHTML = html || ''; parent.appendChild(p); return { row: p, set: h => { p.innerHTML = h; } }; }

  // ---------- readouts: small measured numbers in a row ----------
  function readouts(parent, items) {
    const row = el('div', 'ui-reads'), cells = {};
    for (const it of items) { const c = el('div', 'ui-read'), l = el('span', null, it.label), b = el('b', null, '–'); c.append(l, b); cells[it.key] = { b, unit: it.unit || '', dec: it.decimals ?? 2 }; row.appendChild(c); }
    parent.appendChild(row);
    return { row, set: (k, v) => { const c = cells[k]; if (!c) return; c.b.textContent = v == null ? '–' : typeof v === 'number' ? v.toFixed(c.dec) : v;
      if (v != null && c.unit) c.b.appendChild(el('small', null, ' ' + c.unit)); } };
  }


  // the variants pill (bottom centre of every piece that has looks): tap an arrow, or grab the pill and swipe; it follows the finger
  // with resistance (a rubber band), springs back when let go, and a swipe past 44 px steps (left: next, right: previous); the name
  // slides in from the side it came from. One behaviour for every lab piece.
  //   LabUI.variants(pill, { prev, next, name, onStep: d => …, items, current, onPick })   pill: the .vars element; prev/next: its
  //   arrow buttons; name: the label to slide in (leave it out when onStep animates it itself). With items (() => names), current
  //   (() => the name on now) and onPick (name => …): a tap on the name opens the menu of all of them: the pill grows up into a panel
  //   (a morph), the options rise in one by one; a pick, Esc or a tap outside folds it back into the pill. Returns { flash(d), get moved, open(), close(), pose(x, ms, ease) }
  // ---------- a page's segmented pill (class="lab-seg", e.g. Light / Dark on top of a piece): one thumb that slides to the chosen
  // option, following aria-checked / aria-pressed (so the page only flips those). Every .lab-seg on the page is set up on load ----------
  function segThumb(box) { if (!box || box._seg) return; box._seg = true;
    const place = () => { const b = box.querySelector('[aria-checked=true], [aria-pressed=true]'); if (!b || !b.offsetWidth) return;
      box.style.setProperty('--sx', b.offsetLeft + 'px'); box.style.setProperty('--sy', b.offsetTop + 'px'); box.style.setProperty('--sw', b.offsetWidth + 'px'); box.style.setProperty('--sh', b.offsetHeight + 'px');
      if (!box.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('ready'))); };   // (no slide in from nowhere on load)
    new MutationObserver(place).observe(box, { subtree: true, attributes: true, attributeFilter: ['aria-checked', 'aria-pressed'] });
    if (window.ResizeObserver) new ResizeObserver(place).observe(box);
    place(); }

  function variants(pill, o) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, drag = { id: null, x0: 0, y0: 0, dx: 0, dy: 0, moved: false, hist: [] };
    // (the feel, tunable: resistance of the band, the swipe that steps, the spring back, the menu's morph, its corners, the options' stagger)
    const C = () => Object.assign({ band: .45, threshold: 44, back: 550, bounce: 1.6, morph: 520, overshoot: 1.06, radius: 22, stagger: 32, stretch: 0, lift: 1 }, o.cfg ? o.cfg() : {});
    const band = dx => dx * C().band / (1 + Math.abs(dx) / 160);
    const flash = d => { if (o.name) motion.play(o.name, 'slide', { dir: d }); };   /* (the slide effect: the new name comes from the side it was stepped to) */
    const step = d => { o.onStep(d); flash(d); };
    pill._lab = { items: () => (o.items ? o.items() : []) || [], current: () => (o.current ? o.current() : '') || '', pick: n => { if (o.onPick) o.onPick(n); }, step };   // (for the lab board's popup: the looks, from outside)
    // (the stretch, cfg.stretch 0–1, off unless a piece asks; with it cfg.lift, the press: pressed, the pill grows a touch; pulled, it
    // goes after the finger sideways and its shape (the pill's ::before, so the name stays crisp) gets a little wider, as far as it is
    // pulled. Let go: both spring back. pose(x, ms, ease) sets it for an offset x and returns where the middle goes)
    const shape = (x, ms, ease) => { const st = C().stretch || 0; pill.classList.toggle('lv-stretch', st > 0); if (!st) return x;
      pill.style.setProperty('--lv-t', (ms || 0) + 'ms'); if (ease) pill.style.setProperty('--lv-e', ease);
      const grow = Math.abs(x) * .5 * st;                 // (px it gets wider; the arrows go out by half of it each, keeping to the edges)
      pill.style.setProperty('--lv-sa', Math.round((1 + grow / (pill.offsetWidth || 1)) * 1000) / 1000); pill.style.setProperty('--lv-w', Math.round(grow / 2 * 10) / 10 + 'px'); return x; };
    pill.classList.add('lab-vars');
    pill.addEventListener('pointerdown', e => { if (e.button !== 0) return; drag.id = e.pointerId; drag.x0 = e.clientX; drag.y0 = e.clientY; drag.dx = drag.dy = 0; drag.moved = false; drag.hist = [[e.timeStamp, e.clientX]];
      const c = C();
      pill.style.transition = reduce || !c.stretch ? 'none' : 'scale .35s cubic-bezier(.3,1.5,.5,1)'; if (c.stretch && c.lift !== 1) pill.style.scale = c.lift; shape(0, 0); });
    pill.addEventListener('pointermove', e => {
      if (e.pointerId !== drag.id) return; drag.dx = e.clientX - drag.x0; drag.dy = e.clientY - drag.y0; const st = C().stretch;
      drag.hist.push([e.timeStamp, e.clientX]); while (drag.hist.length > 2 && e.timeStamp - drag.hist[0][0] > 90) drag.hist.shift();   // (the last ~90 ms, for the speed of a flick)
      // (captured only once it moves, so a plain tap still reaches the arrow)
      if (!drag.moved && Math.abs(drag.dx) > 6) { drag.moved = true; pill.classList.add('dragging'); try { pill.setPointerCapture(e.pointerId); } catch (err) {} }
      if (drag.moved) { if (st) pill.style.transform = `translateX(${shape(band(drag.dx), 0)}px)`;
        else pill.style.transform = `translateX(${band(drag.dx)}px) scale(${1 + Math.min(Math.abs(drag.dx), 200) / 4000})`; }
    });
    const end = e => {
      if (e.pointerId !== drag.id) return; drag.id = null; pill.classList.remove('dragging');
      const c = C(); pill.style.transition = reduce ? 'none' : `transform ${c.back}ms cubic-bezier(.2,${c.bounce},.4,1), scale ${c.back}ms cubic-bezier(.2,${c.bounce},.4,1)`; pill.style.transform = ''; pill.style.scale = ''; shape(0, reduce ? 0 : c.back, `cubic-bezier(.2,${c.bounce},.4,1)`);
      // (a step: pulled past the threshold, or a quick flick (over 18 px at more than about 0.45 px/ms) that was short)
      const h = drag.hist, v = h.length > 1 ? (h[h.length - 1][1] - h[0][1]) / Math.max(1, h[h.length - 1][0] - h[0][0]) : 0;
      if (drag.moved && (Math.abs(drag.dx) > c.threshold || (Math.abs(drag.dx) > 18 && Math.abs(v) > .45 && Math.sign(v) === Math.sign(drag.dx)))) step(drag.dx < 0 ? 1 : -1);
      setTimeout(() => { drag.moved = false; }, 0);
    };
    pill.addEventListener('pointerup', end); pill.addEventListener('pointercancel', end);
    // (a two-finger swipe on a touchpad: the pill goes after the fingers; past the threshold it steps once, and the rest of that
    //  gesture (its momentum included) is spent, so one swipe is always one step; it springs back when the fingers stop)
    const wh = { x: 0, done: false, t: 0 };
    pill.addEventListener('wheel', e => { const dx = (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1) * (Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0); if (!dx) return;
      e.preventDefault(); const c = C(); wh.x += dx; clearTimeout(wh.t);
      if (!wh.done) { pill.style.transition = 'none'; pill.style.transform = 'translateX(' + band(-wh.x) + 'px)'; if (Math.abs(wh.x) > c.threshold * 1.2) { wh.done = true; step(wh.x > 0 ? 1 : -1); pill.style.transition = reduce ? 'none' : 'transform ' + c.back + 'ms cubic-bezier(.2,' + c.bounce + ',.4,1)'; pill.style.transform = ''; } }
      wh.t = setTimeout(() => { wh.x = 0; wh.done = false; pill.style.transition = reduce ? 'none' : 'transform ' + c.back + 'ms cubic-bezier(.2,' + c.bounce + ',.4,1)'; pill.style.transform = ''; }, 180); }, { passive: false });
    o.prev?.addEventListener('click', () => { if (!drag.moved) step(-1); });
    o.next?.addEventListener('click', () => { if (!drag.moved) step(1); });
    // ---------- the menu: the pill grows into it ----------
    let menu = null, isOpen = false, anim = null;
    const nameEl = o.name || pill.querySelector('.vn');
    function close(instant) { if (!isOpen) return; isOpen = false; pill.classList.remove('menu-open'); nameEl?.setAttribute('aria-expanded', 'false');
      const m = menu; if (!m) return; if (anim) anim.cancel();
      if (instant || reduce) { m.remove(); if (menu === m) menu = null; return; }
      anim = m.animate([{ clipPath: m.dataset.to }, { clipPath: m.dataset.from }], { duration: Math.round(C().morph * .58), easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
      m.querySelectorAll('.lv-opt').forEach(b => b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: motion.t('quick'), fill: 'forwards' }));
      anim.onfinish = () => { m.remove(); if (menu === m) menu = null; }; }
    function open() { if (isOpen || !o.items) return; const items = o.items(); if (!items || !items.length) return; isOpen = true; menu?.remove();
      const host = pill.parentNode, cur = o.current ? o.current() : null, pw = pill.offsetWidth, ph = pill.offsetHeight, row = 42, gap = 8, padT = 6;
      const W = Math.max(pw, 230), H = padT + items.length * row + gap + ph, L = pill.offsetLeft + pw / 2 - W / 2, T = pill.offsetTop + ph - H;
      const m = menu = el('div', 'lv-menu' + (pill.classList.contains('dark') ? ' dark' : '')); m.setAttribute('role', 'listbox'); m.setAttribute('aria-label', 'All variants');
      Object.assign(m.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' }); m.style.setProperty('--lv-list', (H - ph - gap) + 'px');
      const list = el('div', 'lv-list'); m.appendChild(list);
      items.forEach((n, i) => { const b = el('button', 'lv-opt'); b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(n === cur));
        b.innerHTML = `<span></span><svg ${ICON}><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`; b.firstChild.textContent = n;
        b.addEventListener('click', () => { close(); if (n !== cur) { o.onPick(n); flash(items.indexOf(n) > items.indexOf(cur) ? 1 : -1); } });
        list.appendChild(b); if (!reduce) b.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: motion.t('gentle'), delay: 90 + i * C().stagger, easing: motion.e('enter'), fill: 'backwards' }); });
      host.insertBefore(m, pill);
      // (from the pill's own outline to the whole panel, round to rounded)
      m.dataset.from = `inset(${H - ph}px ${(W - pw) / 2}px 0px ${(W - pw) / 2}px round ${ph / 2}px)`; m.dataset.to = `inset(0px 0px 0px 0px round ${C().radius}px)`; m.style.borderRadius = C().radius + 'px';
      pill.classList.add('menu-open'); nameEl?.setAttribute('aria-expanded', 'true');
      if (!reduce) { if (anim) anim.cancel(); const c = C(); anim = m.animate([{ clipPath: m.dataset.from }, { clipPath: m.dataset.to }], { duration: c.morph, easing: `cubic-bezier(.2,.9,.25,${c.overshoot})`, fill: 'forwards' }); }
      (list.querySelector('[aria-selected=true]') || list.firstChild).focus({ preventScroll: true }); }
    if (o.items && nameEl) {
      nameEl.setAttribute('role', 'button'); nameEl.tabIndex = 0; nameEl.setAttribute('aria-haspopup', 'listbox'); nameEl.setAttribute('aria-expanded', 'false'); nameEl.classList.add('lv-name');
      nameEl.addEventListener('click', () => { if (drag.moved) return; isOpen ? close() : open(); });
      nameEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); isOpen ? close() : open(); } });
      document.addEventListener('pointerdown', e => { if (isOpen && !menu?.contains(e.target) && !nameEl.contains(e.target)) close(); }, true);
      addEventListener('keydown', e => { if (!isOpen) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); nameEl.focus(); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); const bs = [...menu.querySelectorAll('.lv-opt')], i = bs.indexOf(document.activeElement); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); } }, true);
      pill.addEventListener('pointermove', () => { if (drag.moved && isOpen) close(true); }); }
    shape(0, 0);
    return { flash, get moved() { return drag.moved; }, open, close, pose: shape };
  }

  window.LabUI = { group, slider, seg, check, color, swatches, show, variants, segThumb, select, tabs, actions, note, readouts, swap, text, iconButton, icon, tip, info, motion, ICONS: Object.keys(ICONS) };
})();
