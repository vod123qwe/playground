/* Twill · Assistant: okno asystenta AI na stronie (pastylka, z której wyrasta karta: powitanie, podpowiedzi, rozmowa).
   Części: Weave orb (kula utkana z nitek, atom), AI status (pigułka z kulą i statusem), Composer (pole z wysyłaniem), Button, Icon button.
   Wizual: osoba (zapętlone wideo, dół wygaszony w tło karty) albo Weave orb. Kolory, odstępy, pismo i ruch z tokenów. */
(function () {
  const D = DSC, { h } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const HREF = '#/c/assistant', ASSET = 'assets/assistant/';
  const dark = (el) => /ark/.test(((el && el.closest('[data-theme]')) || document.documentElement).dataset.theme || '');

  // ---------- Weave orb ----------
  // Kula utkana z kropkowych nitek: dwie rodziny spiral od bieguna do bieguna, w przeciwnych kierunkach. Na skrzyżowaniu jedna nitka idzie wierzchem,
  // druga chowa się pod spodem (splot płócienny, jak „nad i pod” w znaku Twilla). Kolor = kolor tekstu, więc działa w każdym motywie.
  // o: { size: 'xs' | 'sm' | 'md' | 'lg', state: 'default' | 'listening' | 'thinking' | 'speaking', interactive: true }
  // Metody: el.setState(s), el.pulse(siła), el.look(x, y, clientX, clientY) (kursor: przechylenie i grawitacja), el.state (odczyt).
  /* liczby niżej to geometria i fizyka splotu (ile nitek, jak skręcone, jak szybko oddycha), nie wygląd UI, więc bez tokenów */
  const K = 12, TURN = Math.PI * 0.9, STEPS = 64, SEG = 2 * Math.PI / K, STATES = ['default', 'listening', 'thinking', 'speaking'];
  function weaveOrb(o = {}) {
    const cv = h('canvas', { 'aria-hidden': 'true' }), el = h('span', { class: 'ds-orb', 'data-size': o.size || 'md', 'data-state': o.state || 'default', 'data-interactive': o.interactive === false ? null : '' }, cv), cx = cv.getContext('2d');
    let state = STATES.includes(o.state) ? o.state : 'default', W = 0, H = 0, dpr = 1, last = 0, t = 0, amp = 0, yaw = 0, flow = 0, ptr = null, run = false, seen = true, ink = '';
    const tilt = [0, 0], tl = [0, 0], mix = { default: 0, listening: 0, thinking: 0, speaking: 0 }; mix[state] = 1;
    const draw = () => {
      const S = Math.min(W, H); if (!S) return; const R = S * 0.42, small = S < 80, dot = small ? Math.max(0.42, S / 60) : S / 120, pi = 0.42 + tl[1] * 0.4, cp = Math.cos(pi), sp = Math.sin(pi), step = small ? 2 : 1;
      const breathe = 1 + mix.default * 0.025 * Math.sin(t * 1.6);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H); cx.fillStyle = ink;
      for (let fam = 0; fam < 2; fam++) for (let k = 0; k < K; k++) for (let n = 0; n < STEPS; n += step) {
        const s0 = ((n + 0.5) / STEPS + flow * (fam ? -1 : 1)) % 1, sd = s0 < 0 ? s0 + 1 : s0, th = sd * Math.PI, ph = k * SEG + (fam ? -1 : 1) * sd * TURN + yaw + tl[0] * 0.6;
        /* skrzyżowania co SEG/2 wzdłuż nitki: przy parzystych wierzchem idzie rodzina 0, przy nieparzystych rodzina 1 */
        const c = (2 * sd * TURN) / SEG, near = Math.abs(c - Math.round(c)), over = (Math.round(c) % 2 === 0) === (fam === 0);
        if (near < 0.2 && !over) continue;
        const rr = breathe * (1 + mix.listening * 0.1 * Math.sin(sd * 18 - t * 7) * (0.6 + amp)), st = Math.sin(th);
        let x = rr * st * Math.cos(ph), y = rr * Math.cos(th), z = rr * st * Math.sin(ph); const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2;
        const per = 2.8 / (2.8 - z); let sx = W / 2 + x * R * per, sy = H / 2 - y * R * per;
        if (ptr) { const dx = ptr[0] - sx, dy = ptr[1] - sy, d = Math.hypot(dx, dy), rad = R * 0.9; if (d < rad) { const g = (1 - d / rad) * 0.2; sx += dx * g; sy += dy * g; } }
        const depth = (z + 1) / 2, pole = Math.min(1, st * 2.2);
        let r = dot * (0.6 + 0.55 * depth) * (0.55 + 0.45 * pole) * (near < 0.2 ? 1.18 : 1);
        if (mix.speaking > 0.05) r *= 1 + mix.speaking * amp * 0.7 * Math.max(0, Math.sin(sd * 20 - t * 10 + k));
        /* cieniowanie: z tyłu i po stronie światła (z lewej u góry) kropki jaśnieją, z przodu w cieniu są najpełniejsze; nigdy pełna czerń */
        const lit = Math.max(0, (-x * 0.5 + y * 0.6 + z * 0.62) / (Math.hypot(x, y, z) || 1));
        cx.globalAlpha = (0.08 + 0.64 * depth) * (0.4 + 0.6 * pole) * (1 - 0.45 * lit) * (small ? 0.8 : 1); cx.beginPath(); cx.arc(sx, sy, r, 0, Math.PI * 2); cx.fill();
      }
    };
    const frame = (now) => {
      if (!el.isConnected || !seen || calm()) { run = false; return; }
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now; t += dt; amp *= Math.pow(0.2, dt);
      for (const k in mix) mix[k] += ((k === state ? 1 : 0) - mix[k]) * Math.min(1, dt * 3);
      yaw += dt * (0.3 + mix.thinking * 0.4 + mix.speaking * 0.3); flow += dt * (0.02 + mix.thinking * 0.16);
      tl[0] += (tilt[0] - tl[0]) * Math.min(1, dt * 5); tl[1] += (tilt[1] - tl[1]) * Math.min(1, dt * 5);
      if (!(Math.round(t * 60) % 30)) ink = getComputedStyle(el).color;
      draw(); requestAnimationFrame(frame);
    };
    /* pętla działa tylko, gdy kula jest na ekranie; przy ograniczonym ruchu rysuje jedną, nieruchomą klatkę */
    const go = () => { ink = getComputedStyle(el).color; if (calm()) { draw(); return; } if (!run && seen) { run = true; last = 0; requestAnimationFrame(frame); } };
    new ResizeObserver(() => { dpr = devicePixelRatio || 1; W = el.clientWidth; H = el.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); go(); draw(); }).observe(el);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(el);
    el.setState = (v) => { state = STATES.includes(v) ? v : 'default'; el.dataset.state = state; go(); return el; };
    el.pulse = (v = 0.6) => { amp = Math.min(1.5, amp + v); go(); return el; };
    el.look = (x, y, px, py) => { tilt[0] = x * 0.9; tilt[1] = y * 0.9; const r = cv.getBoundingClientRect(); ptr = px == null ? null : [px - r.left, py - r.top]; go(); };
    Object.defineProperty(el, 'state', { get: () => state });
    if (o.interactive !== false) { el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); el.look((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5, e.clientX, e.clientY); }); el.addEventListener('pointerleave', () => el.look(0, 0)); el.addEventListener('click', () => el.pulse(1)); }
    return el;
  }

  // ---------- AI status ----------
  // Pigułka w treści, gdy AI pracuje: mała Weave orb i tekst statusu, przez który przelewa się światło. o: { label, state: 'thinking' }
  function aiStatus(o = {}) {
    const orb = weaveOrb({ size: 'xs', state: o.state || 'thinking', interactive: false }), lab = h('span', { class: 'ds-aist__l t-label-3' }, o.label || 'Myślę…');
    const el = h('div', { class: 'ds-aist', role: 'status' }, orb, lab);
    el.setLabel = (s) => { lab.textContent = s; return el; }; el.orb = orb; return el;
  }

  // ---------- Assistant ----------
  // o: { visual: 'person' | 'orb', name, role, greeting: [linia, linia], suggest: [..], next: [..], reply: (pytanie) => tekst | Promise, launcher: 'Porozmawiajmy',
  //      tone: 'auto' | 'inverse' (auto = jak strona, inverse = odwrotnie: na jasnej stronie ciemna karta, na ciemnej jasna), side: 'left' | 'right', open: false, media: { dark: 'plik bez rozszerzenia', light: '…' }, onClose }
  // Metody: el.open(), el.close(), el.ask(pytanie, { quick }), el.reset()
  const DEMO = { 'Co tu znajdę?': 'Przegląd projektów, usług i tego, jak pracujemy. Powiedz, co cię interesuje, a pokażę najlepszy przykład.', 'Jak to działa?': 'Piszesz pytanie, a ja odpowiadam od razu. Gdy wolisz porozmawiać z człowiekiem, umówię krótką rozmowę.', 'Umów rozmowę': 'Jasne. Wybierz dzień i godzinę, a potwierdzenie przyjdzie mailem.' };
  const demoReply = (q) => DEMO[q] || 'Dobre pytanie. Odpowiem krótko, a jeśli zechcesz, rozwinę temat albo podeślę przykład.';
  /* czasy pokazu: ile asystent „myśli” i jak szybko wchodzą słowa (rytm czytania, nie animacja interfejsu) */
  const THINK = 900, WORD = 45;
  let uid = 0;
  function assistant(o = {}) {
    const id = 'asst' + ++uid, person = o.visual !== 'orb', name = o.name || 'Iga', wait = (ms) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));
    const media = { dark: ASSET + 'assistant-dark', light: ASSET + 'assistant-light', ...(o.media || {}) };
    /* pastylka: z osobą mała, żywa miniaturka twarzy (to samo wideo), z kulą mała Weave orb */
    const launchOrb = o.visual !== 'orb' ? h('video', { class: 'ds-asst__lav', autoplay: '', loop: '', playsinline: '', 'aria-hidden': 'true' }) : weaveOrb({ size: 'xs', interactive: false }); if (launchOrb.tagName === 'VIDEO') launchOrb.muted = true;
    const launch = h('button', { type: 'button', class: 'ds-asst__launch', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': id }, launchOrb, h('span', { class: 't-label-2' }, o.launcher || 'Porozmawiajmy'));
    const x = D.iconButton({ icon: 'x', label: 'Zamknij', variant: 'tonal', size: 'sm' });
    // wizual: wideo osoby (poster = pierwsza klatka) albo Weave orb; w rozmowie siada jako awatar w nagłówku
    let vid = null, avatar, big;
    if (person) {
      vid = h('video', { class: 'ds-asst__v', autoplay: '', loop: '', playsinline: '', 'aria-hidden': 'true' }); vid.muted = true;
      avatar = h('video', { class: 'ds-asst__av', autoplay: '', loop: '', playsinline: '', 'aria-hidden': 'true' }); avatar.muted = true; big = vid;
    } else { big = weaveOrb({ size: 'lg' }); big.classList.add('ds-asst__orb'); avatar = h('span', { class: 'ds-asst__av', 'aria-hidden': 'true' }); }
    const list = h('div', { class: 'ds-asst__list', role: 'log', 'aria-live': 'polite', 'aria-label': 'Rozmowa' }), thread = h('div', { class: 'ds-asst__thread' }, list);
    const chips = (qs, primary) => h('div', { class: 'ds-asst__chips' }, ...qs.map((q, i) => { const b = D.button({ label: q, size: 'sm', variant: primary && i === 0 ? 'filled' : 'tonal' }); b.addEventListener('click', () => el.ask(q)); return b; }));
    const greet = o.greeting || [`Cześć, jestem ${name}.`, 'W czym mogę pomóc?'];
    const who = h('span', { class: 'ds-asst__who t-label-3' }, `${name} · ${o.role || 'asystentka'}`);
    const intro = h('div', { class: 'ds-asst__intro' }, who, h('p', { class: 'ds-asst__greet t-title-3' }, greet[0], greet[1] ? h('br') : null, greet[1] || null), (o.suggest || ['Co tu znajdę?', 'Jak to działa?', 'Umów rozmowę']).length ? chips(o.suggest || ['Co tu znajdę?', 'Jak to działa?', 'Umów rozmowę'], true) : null);
    /* mikrofon: o.mic = źródło dyktowania projektu (np. Web Speech), tak jak w Composer; klik albo przytrzymanie, po skończeniu pytanie idzie od razu */
    const comp = D.composer({ placeholder: 'Zapytaj o cokolwiek…', mic: o.mic || null, onSend: (v) => el.ask(v) }), ta = comp.querySelector('textarea');
    const panel = h('section', { class: 'ds-asst__p', id, role: 'dialog', 'aria-modal': 'false', 'aria-label': `Asystent ${name}`, inert: true },
      big, h('div', { class: 'ds-asst__top' }, h('div', { class: 'ds-asst__id' }, avatar, h('div', {}, h('span', { class: 't-label-2' }, name), h('small', { class: 't-caption-1' }, o.status || 'Odpowiada od razu'))), x),
      h('div', { class: 'ds-asst__mid' }, intro, thread), h('div', { class: 'ds-asst__foot' }, comp));
    /* Tone inverse: karta w motywie odwrotnym do strony (data-theme na widżecie, liczony na nowo przy zmianie motywu strony) */
    const el = h('div', { class: 'ds-asst', 'data-tone': o.tone === 'inverse' ? 'inverse' : null, 'data-visual': person ? 'person' : 'orb', 'data-side': o.side === 'right' ? 'right' : 'left', 'data-mode': 'intro' }, panel, launch);
    const orbOf = () => (person ? null : big);

    /* wideo zgodne z motywem; tło karty bierzemy z krawędzi pierwszej klatki, żeby postać zlała się z jednolitym tłem (kolor z pliku, nie z kodu) */
    const pageTh = () => ((el.parentElement && el.parentElement.closest('[data-theme]')) || document.documentElement).dataset.theme || 'light', flip = (th) => (/ark/.test(th) ? (/hc/.test(th) ? 'hcLight' : 'light') : (/hc/.test(th) ? 'hcDark' : 'dark'));
    const setMedia = () => { if (el.dataset.tone === 'inverse') el.dataset.theme = flip(pageTh()); launch.dataset.theme = flip(pageTh()); if (!person) return; const m = dark(el) ? media.dark : media.light; if (vid.dataset.src === m) return; vid.dataset.src = m;
      for (const v of [vid, avatar, launchOrb]) { v.poster = m + '.jpg'; v.innerHTML = `<source src="${m}.webm" type="video/webm"><source src="${m}.mp4" type="video/mp4">`; v.load(); v.play().catch(() => {}); }
      const img = new Image(); img.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.drawImage(img, 0, 0, img.width * 0.04, img.height * 0.04, 0, 0, 4, 4); const d = g.getImageData(0, 0, 4, 4).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < 64; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } el.style.setProperty('--asst-media-bg', `rgb(${r >> 4} ${gg >> 4} ${b >> 4})`); /* tło dobrane do filmu, nie z palety: znacznik dla testu kreatora (tło świadomie poza kreatorem, tekst nadal z tokenów) */ el.querySelectorAll('.ds-asst__p').forEach((p) => p.setAttribute('data-media-bg', '')); } catch { /* tło zostaje z tokenu */ } }; img.src = m + '.jpg'; };
    new MutationObserver(setMedia).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    // ----- otwieranie: karta wyrasta z pastylki, najpierw w bok, potem w górę -----
    let isOpen = false;
    el.open = (quiet) => {
      if (isOpen) return el; isOpen = true; setMedia(); panel.inert = false; el.dataset.open = ''; launch.setAttribute('aria-expanded', 'true');
      /* wymiary z układu (offset), nie z ekranu: podgląd bywa pomniejszony, a clip-path liczy się w pikselach elementu */
      if (!calm() && !quiet) { const P = { width: panel.offsetWidth, height: panel.offsetHeight }, L = { width: launch.offsetWidth, height: launch.offsetHeight }, r = getComputedStyle(panel).borderRadius, right = el.dataset.side === 'right';
        const box = (w, hh) => `inset(${P.height - hh}px ${right ? 0 : P.width - w}px 0 ${right ? P.width - w : 0}px round ${r})`;
        panel.animate([{ clipPath: box(L.width, L.height), opacity: 0.6 }, { clipPath: box(P.width, L.height), opacity: 1, offset: 0.35 }, { clipPath: box(P.width, P.height) }], { duration: DS.MOTION.duration.slow, easing: DS.MOTION.easing.emphasized });
        [...panel.querySelectorAll('.ds-asst__top, .ds-asst__intro > *, .ds-asst__foot')].forEach((n, k) => n.animate([{ opacity: 0, filter: 'blur(var(--blur-sm))', translate: '0 var(--space-3)' }, { opacity: 1, filter: 'blur(var(--blur-0))', translate: '0 0' }], { delay: DS.MOTION.duration.base + k * 40, duration: DS.MOTION.duration.slow, easing: DS.MOTION.easing.emphasized, fill: 'backwards' })); }
      if (!quiet && launch.matches(':focus-visible')) ta.focus({ preventScroll: true });
      return el;
    };
    /* zamykanie to ten sam ruch wstecz, szybszy: treść gaśnie, karta zwija się w dół i w bok do pastylki, pastylka wraca */
    el.close = () => {
      if (!isOpen) return el; isOpen = false; panel.inert = true; const back = panel.contains(document.activeElement); delete el.dataset.open; launch.setAttribute('aria-expanded', 'false');
      if (!calm()) { el.dataset.closing = ''; const P = { width: panel.offsetWidth, height: panel.offsetHeight }, L = { width: launch.offsetWidth, height: launch.offsetHeight }, r = getComputedStyle(panel).borderRadius, right = el.dataset.side === 'right';
        const box = (w, hh) => `inset(${P.height - hh}px ${right ? 0 : P.width - w}px 0 ${right ? P.width - w : 0}px round ${r})`;
        /* treść gaśnie od razu i zostaje zgaszona do końca (wcześniej wracała w połowie zwijania); karta zwija się najpierw w dół, potem w bok do kształtu pastylki, a pastylka wyłania się dopiero na końcu */
        const fades = [...panel.querySelectorAll('.ds-asst__top, .ds-asst__mid, .ds-asst__foot, .ds-asst__v, .ds-asst__orb')].map((n) => n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DS.MOTION.duration.fast, easing: DS.MOTION.easing.exit, fill: 'forwards' }));
        const done = () => { fades.forEach((a) => a.cancel()); delete el.dataset.closing; };
        panel.animate([{ clipPath: box(P.width, P.height) }, { clipPath: box(P.width, L.height), offset: 0.5 }, { clipPath: box(L.width, L.height) }], { duration: DS.MOTION.duration.slow, easing: DS.MOTION.easing.exit }).finished.then(done, done); }
      if (back) launch.focus({ preventScroll: true }); o.onClose && o.onClose(); return el;
    };
    launch.addEventListener('click', () => el.open()); x.addEventListener('click', () => el.close());
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen) { e.stopPropagation(); el.close(); } });

    // ----- rozmowa: wizual zwija się do awatara, pod pytaniem AI status, odpowiedź wchodzi słowo po słowie, na końcu sugerowane odpowiedzi -----
    const say = (text, me) => { const p = h('p', { class: 'ds-asst__m t-subhead', 'data-me': me ? '' : null }); if (me) p.textContent = text; else text.split(/(\s+)/).forEach((w) => p.append(/\s/.test(w) ? w : h('span', { class: 'ds-asst__w' }, w))); list.append(p); thread.scrollTop = thread.scrollHeight; return p; };
    el.ask = async (q, opt = {}) => {
      if (!isOpen) el.open(true); el.dataset.mode = 'chat'; list.querySelectorAll('.ds-asst__chips').forEach((c) => c.remove()); say(q, true);
      const st = aiStatus({ label: `${name} myśli…` }); list.append(st); thread.scrollTop = thread.scrollHeight; const orb = orbOf(); orb && orb.setState('thinking');
      if (opt.hold) return el; await wait(opt.quick ? 0 : THINK); st.setLabel('Szuka odpowiedzi…'); await wait(opt.quick ? 0 : THINK);
      const text = await (o.reply || demoReply)(q); st.remove(); orb && orb.setState('speaking');
      const p = say(String(text)); for (const w of p.querySelectorAll('.ds-asst__w')) { w.classList.add('is-on'); if (!opt.quick) { orb && orb.pulse(0.12); await wait(WORD); } }
      orb && orb.setState('default'); const next = (o.next || ['Pokaż przykład', 'Ile to trwa?', 'Umów rozmowę']).filter((n) => n !== q); if (next.length) list.append(chips(next)); thread.scrollTop = thread.scrollHeight;
      return el;
    };
    el.reset = () => { list.replaceChildren(); el.dataset.mode = 'intro'; const orb = orbOf(); orb && orb.setState('default'); return el; };
    // pisanie: kula „słucha” i reaguje na każdy klawisz; kursor nad kartą ją przechyla
    ta.addEventListener('input', () => { const orb = orbOf(); if (orb && !['thinking', 'speaking'].includes(orb.state)) orb.setState(ta.value.trim() ? 'listening' : 'default'); });
    ta.addEventListener('keydown', () => { const orb = orbOf(); orb && orb.pulse(0.3); });
    panel.addEventListener('pointermove', (e) => { const orb = orbOf(); if (!orb || el.dataset.mode !== 'intro') return; const r = panel.getBoundingClientRect(); orb.look((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5, e.clientX, e.clientY); });
    panel.addEventListener('pointerleave', () => { const orb = orbOf(); orb && orb.look(0, 0); });
    requestAnimationFrame(setMedia);
    if (o.open) requestAnimationFrame(() => el.open(true));
    return el;
  }
  Object.assign(D, { weaveOrb, aiStatus, assistant });

  // ---------- strony w storybooku ----------
  const stageA = (p, ov = {}) => {
    const q = { ...p, ...ov }, a = assistant({ visual: q.visual, tone: q.tone, mic: q.mic && D.fakeMic ? D.fakeMic() : null, name: q.name, launcher: q.launcher, side: q.side, suggest: ['Co tu znajdę?', 'Jak to działa?', 'Umów rozmowę'].slice(0, +q.suggest), open: q.state !== 'closed' });
    const frame = h('div', { class: 'ds-frame ds-asst-demo', 'data-demo': '' }, a), view = h('div', { class: 'ds-asst-view' }, frame);
    const fit = () => { const s = Math.min(1, view.clientWidth / frame.offsetWidth || 1); frame.style.setProperty('--s', String(s)); view.style.height = frame.offsetHeight * s + 'px'; };
    new ResizeObserver(fit).observe(view); requestAnimationFrame(fit);
    if (q.state === 'chat' || q.state === 'thinking') requestAnimationFrame(async () => { await a.ask('Co tu znajdę?', { quick: true }); if (q.state === 'thinking') a.ask('Ile to trwa?', { hold: true }); });
    return view;
  };
  D.assistantStage = (ov = {}) => stageA({ ...BASE, ...ov });
  const BASE = { visual: 'person', tone: 'auto', mic: true, state: 'open', name: 'Iga', launcher: 'Porozmawiajmy', side: 'left', suggest: 3 };
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  def({ id: 'assistant', name: 'Assistant', level: 'Organisms', group: 'Nakładki', uses: ['weave-orb', 'ai-status', 'composer', 'button', 'icon-button'], summary: 'Okno asystenta AI na stronie: pastylka w rogu, z której wyrasta karta z powitaniem, podpowiedziami i polem pytania. Po pierwszym pytaniu karta przechodzi w rozmowę. Wizual to zapętlone wideo osoby albo Weave orb.',
    props: [seg('visual', 'Visual', ['person', 'orb'], 'person', 'variant'), seg('tone', 'Tone', ['auto', 'inverse'], 'auto', 'variant'), seg('state', 'State', ['closed', 'open', 'chat', 'thinking'], 'open', 'state'),
      { key: 'name', label: 'Name', type: 'text', def: 'Iga', g: 'part' }, { key: 'launcher', label: 'Launcher', type: 'text', def: 'Porozmawiajmy', g: 'part' },
      { key: 'suggest', label: 'Suggestions', type: 'range', min: 0, max: 3, def: 3, g: 'part' }, { key: 'mic', label: 'Microphone', type: 'bool', def: true, g: 'part' }, seg('side', 'Side', ['left', 'right'], 'left', 'behavior')],
    render: (p) => ({ el: stageA(p), code: `const assistant = DSC.assistant({\n  visual: '${p.visual}',  // person: zapętlone wideo (assets/assistant), orb: Weave orb\n${p.tone === 'inverse' ? `  tone: 'inverse',  // karta odwrotnie niż strona: na jasnej ciemna, na ciemnej jasna\n` : ''}  name: '${p.name}', launcher: '${p.launcher}',${p.side === 'right' ? "\n  side: 'right'," : ''}\n  suggest: ${JSON.stringify(['Co tu znajdę?', 'Jak to działa?', 'Umów rozmowę'].slice(0, +p.suggest))},\n  reply: async (q) => odpowiedzZModelu(q),\n})\ndocument.body.append(assistant)` }),
    states: () => [['Zamknięta: sama pastylka w rogu', stageA(BASE, { state: 'closed' })], ['Otwarta: osoba z wideo, powitanie i podpowiedzi', stageA(BASE)], ['Otwarta: Weave orb zamiast osoby', stageA(BASE, { visual: 'orb' })], ['Tone inverse: karta odwrotnie niż strona', stageA(BASE, { tone: 'inverse' })], ['Tone inverse z Weave orb', stageA(BASE, { visual: 'orb', tone: 'inverse' })], ['Rozmowa: odpowiedź i sugerowane odpowiedzi', stageA(BASE, { state: 'chat' })], ['Asystent myśli: AI status pod pytaniem', stageA(BASE, { visual: 'orb', state: 'thinking' })], ['Bez podpowiedzi', stageA(BASE, { suggest: 0 })]],
    anatomy: { parts: ['Pastylka w rogu: mała Weave orb i zaproszenie do rozmowy; z niej wyrasta karta', 'Wizual: zapętlone wideo osoby (dół wygaszony w tło karty, które bierze kolor z krawędzi wideo) albo duża Weave orb', 'Nagłówek: w rozmowie awatar, imię i status; Icon button zamyka', 'Powitanie: podpis, dwa zdania w roli Title 3 i podpowiedzi jako Button sm', 'Rozmowa: pytania w dymkach z prawej, odpowiedzi zwykłym tekstem, AI status w trakcie pracy, sugerowane odpowiedzi pod ostatnią odpowiedzią', 'Composer: pole i wysyłanie w jednej pigułce'], fig: () => stageA(BASE) },
    guide: ['Który wizual', ['', 'person', 'orb'], [['Kiedy', 'Marka stawia na relację i rozmowę z człowiekiem: usługi, studio, doradztwo.', 'Neutralny asystent produktu, gdy twarz byłaby obietnicą bez pokrycia.'], ['Uwaga', 'Wideo to sztucznie wygenerowana, wymyślona osoba; nie podpisujemy jej jako prawdziwego pracownika.', 'Kula przejmuje stany: słucha, myśli, mówi.']],
      'Assistant czy Chat w aplikacji', ['', 'Kiedy'], [['Assistant', 'Strona albo sklep: krótkie pytania, umówienie rozmowy, pierwszy kontakt.'], ['Pełny czat', 'Praca z AI jest głównym zadaniem ekranu; wtedy rozmowa dostaje cały widok, nie kartę w rogu.']]],
    behaviour: ['Karta wyrasta z pastylki: najpierw w bok, potem w górę, a treść wyłania się z lekkiego rozmycia. Przy ograniczonym ruchu pojawia się od razu.', 'Pierwsze pytanie (podpowiedź albo Enter w polu) zwija wizual do awatara w nagłówku i przełącza kartę w rozmowę.', 'W trakcie pracy pod pytaniem stoi AI status z tekstem kolejnych kroków; odpowiedź wchodzi słowo po słowie, a pod nią pojawiają się sugerowane odpowiedzi.', 'Weave orb reaguje: pisanie = słucha, praca = nitki suną przez splot, odpowiedź = kropki pulsują ze słowami, kursor przechyla kulę.', 'Tone: auto bierze motyw strony, inverse odwraca go (na jasnej stronie ciemna karta, na ciemnej jasna); przy zmianie motywu strony karta odwraca się sama. Pastylka zawsze kontrastuje ze stroną. Wideo pasuje do tonu (ciemne albo jasne), a tło karty bierze kolor z krawędzi wideo, więc postać zlewa się z jednolitym tłem.'],
    a11y: ['Pastylka to button z aria-expanded i aria-controls; karta to niemodalne okno (role dialog, aria-modal false) z nazwą „Asystent Iga”.', 'Escape zamyka kartę i oddaje fokus pastylce. Enter w polu wysyła pytanie, Shift+Enter robi nową linię.', 'Rozmowa to region role log z aria-live polite: czytnik czyta nowe odpowiedzi; AI status ma role status.', 'Wideo i kula są ozdobne (aria-hidden), wideo jest wyciszone; przy ograniczonym ruchu kula stoi, a karta nie animuje się.'] }, 'site-header');

  const orbStage = (p) => D.fill(h('div', { class: 'ds-orb-demo' }, weaveOrb({ size: p.size, state: p.state, interactive: p.interactive })), 1);
  def({ id: 'weave-orb', name: 'Weave orb', level: 'Atoms', group: 'Komunikaty', summary: 'Żywy znak AI: kula utkana z kropkowych nitek, które krzyżują się nad i pod jak w znaku Twilla. Stany pokazuje ruchem: słucha, myśli, mówi.',
    props: [seg('size', 'Size', ['xs', 'sm', 'md', 'lg'], 'lg', 'variant'), seg('state', 'State', STATES, 'default', 'state'), { key: 'interactive', label: 'Interactive', type: 'bool', def: true, g: 'behavior' }],
    render: (p) => ({ el: orbStage(p), code: `const orb = DSC.weaveOrb({ size: '${p.size}', state: '${p.state}'${p.interactive ? '' : ', interactive: false'} })\norb.setState('thinking')   // listening, thinking, speaking, default\norb.pulse(0.6)             // impuls, np. przy każdym słowie odpowiedzi` }),
    states: () => [['Spokój: kula oddycha i powoli się obraca', orbStage({ size: 'lg', state: 'default', interactive: true })], ['Słucha: po nitkach biegnie fala', orbStage({ size: 'lg', state: 'listening', interactive: true })], ['Myśli: nitki suną przez splot', orbStage({ size: 'lg', state: 'thinking', interactive: true })], ['Mówi: kropki pulsują ze słowami', orbStage({ size: 'lg', state: 'speaking', interactive: true })], ['Rozmiary xs, sm, md, lg', D.fill(h('div', { class: 'ds-orb-demo' }, ...['xs', 'sm', 'md', 'lg'].map((s) => weaveOrb({ size: s }))), 1)]],
    anatomy: { parts: ['Dwie rodziny nitek z kropek, spirale od bieguna do bieguna w przeciwnych kierunkach', 'Skrzyżowanie: jedna nitka wierzchem, druga pod spodem (przerwa), na zmianę', 'Cieniowanie głębią: kropki z przodu większe i jaśniejsze, przy biegunach wygaszone'], fig: () => weaveOrb({ size: 'lg' }) },
    guide: ['Który rozmiar', ['', 'xs', 'sm', 'md', 'lg'], [['Gdzie', 'AI status, pastylka asystenta', 'Awatar w nagłówku rozmowy', 'Karta, pusty stan', 'Powitanie asystenta, hero']]],
    behaviour: ['Kolor bierze z koloru tekstu, więc działa w każdym motywie bez ustawień.', 'Ruch zależy od stanu, przejścia między stanami są płynne (stany się mieszają, nie przeskakują).', 'Kursor przechyla kulę i przyciąga kropki; klik daje impuls. Interactive wyłącza obie reakcje (np. w AI status).', 'Animuje się tylko, gdy jest na ekranie; przy ograniczonym ruchu rysuje jedną, nieruchomą klatkę.'],
    a11y: ['Kula jest ozdobna (canvas z aria-hidden). Stan opisuje tekst obok, np. AI status albo podpis asystenta.'] }, 'assistant');

  const stStage = (p) => D.fill(h('div', {}, aiStatus({ label: p.label })), 1);
  def({ id: 'ai-status', name: 'AI status', level: 'Molecules', group: 'Komunikaty', uses: ['weave-orb'], summary: 'Pigułka w treści, gdy AI pracuje: mała Weave orb i tekst kroku, przez który przelewa się światło. Zamiast kręciołka i zamiast dużej kuli stale na ekranie.',
    props: [{ key: 'label', label: 'Label', type: 'text', def: 'Szuka odpowiedzi…', g: 'part' }],
    render: (p) => ({ el: stStage(p), code: `const st = DSC.aiStatus({ label: '${p.label}' })\nst.setLabel('Pisze odpowiedź…')   // kolejny krok pracy\nst.remove()                        // gdy odpowiedź jest gotowa` }),
    states: () => [['Myśli', stStage({ label: 'Iga myśli…' })], ['Kolejny krok: szuka', stStage({ label: 'Szuka odpowiedzi…' })], ['Długi krok w jednej linii', stStage({ label: 'Porównuje trzy oferty i liczy koszt dostawy…' })]],
    anatomy: { parts: ['Weave orb w rozmiarze xs, w stanie myśli, bez reakcji na kursor', 'Tekst kroku w roli Label 3, przez który przelewa się światło'], fig: () => aiStatus({ label: 'Iga myśli…' }) },
    guide: ['Kiedy AI status', ['', 'Kiedy'], [['AI status', 'AI pracuje dłużej niż chwilę i można nazwać krok: myśli, szuka, pisze.'], ['Loader', 'Zwykłe czekanie bez AI, gdy nie ma czego nazwać.'], ['Skeleton', 'Wiadomo, jaki kształt treści się pojawi.']]],
    behaviour: ['Tekst zmienia się z kolejnymi krokami pracy (setLabel); długi tekst mieści się w jednej linii i ucina się wielokropkiem.', 'Światło przelewa się przez tekst w pętli; przy ograniczonym ruchu tekst stoi w kolorze wygaszonym.'],
    a11y: ['role status: czytnik ogłasza zmianę kroku bez przerywania.', 'Kula jest ozdobna; całą informację niesie tekst.'] }, 'weave-orb');
})();
