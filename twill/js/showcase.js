/* Twill · Showcase: pokaz zdjęć jako wydarzenie (Jarek 21.12, z benchmarku Framer: Liquid, Drift i Flow carousel).
   Jeden silnik: pozycja na sprężynie idzie za palcem, kółkiem, klawiszami i kliknięciem. Trzy układy (Row, Flow, Strip) × trzy ruchy (Calm, Drift, Liquid) × wejście (None, Gather).
   Row: rząd kart z podpisami (Drift). Flow: pion, karta w ramce na środku, tytuł po lewej i opis po prawej (Flow). Strip: wąskie paski, wskazany rozwija się szeroko (Liquid). */
(function () {
  const D = DSC, { h } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  /* sprężyna pozycji jak M3 Expressive „default spatial” (tłumienie .8, sztywność 380, masa 1): liczona w JS, bo pozycja idzie za palcem */
  const K = 380, CD = 2 * 0.8 * Math.sqrt(K);
  /* progi zachowania: kółko zmienia kartę co 60 px przesunięcia, rzut palcem dolicza 0,12 s pędu (najwyżej 2 karty), wejście Gather trwa 1,1 s z krokiem 45 ms */
  const WHEEL = 60, THROW = 0.12, GATHER = 1100, GSTEP = 45;
  const ARR = ['row', 'flow', 'strip', 'cascade'], MOT = ['calm', 'drift', 'liquid'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, pad = (n) => String(n).padStart(2, '0');
  let uid = 0;

  // o: { items: [{ src (adres albo obietnica), alt, title, caption, href }], arrangement: 'row' | 'flow' | 'strip', motion: 'calm' | 'drift' | 'liquid',
  //      direction (Flow): 'vertical' | 'horizontal', bend: 'none' | 'edges' (zawinięcie na krawędziach), drive: 'swipe' | 'scroll' (pozycję prowadzi przewijanie strony), entry: 'none' | 'gather', captions (bool), counter (bool), start (indeks), label (nazwa dla czytnika), onChange(i),
  //      shader (bool, domyślnie tak), style (odmiana shadera: Drift 'silk' | 'canvas' | 'flag' | 'paper', Liquid 'prism' | 'water' | 'ribbed'),
  //      corners: 'rounded' | 'square', cruise (karty płyną same, z pauzą), tilt (Row na płaszczyźnie skręconej w 3D), loop (Flow w pętli), gather: 'scatter' | 'cluster',
  //      cloth (Drift: każda karta to tkanina z fizyką, D.mediaFx.cloth), cycle (ms: karta zmienia się sama, z pauzą), hoverFx (Ripple pod kursorem na wskazanej karcie, Media effect),
  //      glide (0–1: płynne doganianie celu zamiast sprężyny), wheel: 'vertical' (kółko w pionie przesuwa rząd), lens (szklana soczewka na całym obrazie, Media effect),
  //      preset: 'drift' | 'flow' | 'liquid' (gotowe zestawy wierne wzorom z Framera; reszta opcji je nadpisuje) }
  /* zestawy: wierne odwzorowanie trzech karuzel z Framera (porównane klatka po klatce 21.12) */
  const PRESETS = {
    drift: { arrangement: 'row', motion: 'drift', cloth: true, corners: 'square', cruise: true, tilt: true, wheel: 'vertical', captions: false, counter: false },
    flow: { arrangement: 'flow', direction: 'vertical', corners: 'square', loop: true, counter: false, cycle: 3500, hoverFx: true },
    liquid: { arrangement: 'row', motion: 'liquid', corners: 'square', entry: 'gather', gather: 'rise', glide: 0.075, wheel: 'vertical', lens: true, captions: true, counter: true } };
  /* zatrzaśnięcie po kółku (Liquid): po 120 ms bez ruchu rząd dojeżdża do najbliższej karty */
  const SNAP = 120;
  /* tempo samoczynnego płynięcia (karty na sekundę) i powrót po dotknięciu: rytm z wzoru Drift */
  const CRUISE = 0.22, RESUME = 1800;
  function showcase(o0 = {}) {
    const o = o0.preset && PRESETS[o0.preset] ? { ...PRESETS[o0.preset], ...Object.fromEntries(Object.entries(o0).filter(([, v]) => v !== undefined)) } : o0, PRE = o0.preset && PRESETS[o0.preset] ? o0.preset : null;
    const arr = ARR.includes(o.arrangement) ? o.arrangement : 'row', mot = MOT.includes(o.motion) ? o.motion : 'calm', FL = arr === 'flow', CA = arr === 'cascade', BEND = o.bend === 'edges' ? 1 : 0, DRIVE = o.drive === 'scroll', V = FL && o.direction !== 'horizontal';
    const items = o.items || [], n = items.length, fid = 'ds-show-liq-' + ++uid, caps = o.captions !== false, label = o.label || 'Pokaz';
    const els = items.map((it, i) => h('figure', { class: 'ds-show__i', role: 'group', 'aria-roledescription': 'slide', 'aria-label': `${i + 1} z ${n}${it.title ? ': ' + it.title : ''}` },
      D.image({ src: it.src, alt: it.alt || it.title || '', ratio: 'auto', radius: o.corners === 'square' ? 'none' : arr === 'strip' ? 'sm' : 'md' }),
      caps && arr === 'row' && PRE !== 'liquid' && it.title ? h('figcaption', { class: 'ds-show__cap' }, h('b', {}, it.title), it.caption ? h('span', {}, it.caption) : null) : null));
    const track = h('div', { class: 'ds-show__track' }, ...els), stage = h('div', { class: 'ds-show__stage', tabindex: '0', 'aria-label': `${label}: strzałki zmieniają zdjęcie` }, track);
    /* Flow: stała ramka z narożnikami na środku i podpisy po bokach; Strip: licznik i tytuł nad paskami; Row: licznik pod rzędem */
    const frame = FL ? h('span', { class: 'ds-show__frame', 'aria-hidden': 'true' }) : null;
    const tl = h('b', { class: 'ds-show__t' }), cp = h('span', { class: 'ds-show__c' }), num = h('span', { class: 'ds-show__n' });
    const side = FL && caps ? h('div', { class: 'ds-show__side', 'aria-hidden': 'true' }, tl, cp) : null;
    const CENTER = PRE === 'liquid', head = (arr === 'strip' || CA || CENTER) && (caps || o.counter) ? h('div', { class: 'ds-show__head', 'aria-hidden': 'true' }, o.counter && !CENTER ? num : null, caps ? tl : null) : null;
    /* pauza płynięcia (Cruise): ruch dłuższy niż 5 s musi dać się zatrzymać (WCAG 2.2.2) */
    const pause = o.cruise || o.cycle ? D.iconButton({ icon: 'pause', label: 'Zatrzymaj przesuwanie', size: 'sm', variant: 'plain' }) : null;
    const foot = (arr !== 'strip' && !CA && o.counter) || pause ? h('div', { class: 'ds-show__foot' }, o.counter && (arr !== 'strip' && !CA) ? h('span', { 'aria-hidden': 'true' }, num) : null, pause) : null;
    if (frame) stage.append(frame); if (side) stage.append(side);
    /* Liquid: filtr SVG z szumem, którego siła rośnie z prędkością przesuwania; w spoczynku filtr jest zdjęty */
    const fx = h('span', { class: 'ds-show__fx', 'aria-hidden': 'true' }); let disp = null;
    if (mot === 'liquid') { fx.innerHTML = `<svg width="0" height="0" focusable="false"><filter id="${fid}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".008 .022" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`; disp = fx.querySelector('feDisplacementMap'); }
    const live = h('span', { class: 'ds-sr', 'aria-live': 'polite' });
    /* Media effect (js/media-fx.js): przy Drift i Liquid zdjęcia rysuje shader, materiał falujący z fałdami albo szkło; karty w DOM zostają do klików i czytnika */
    const imgs = els.map((el) => el.querySelector('.ds-img')), pics = els.map((el) => el.querySelector('img')), useGL = o.shader !== false && (mot !== 'calm' || BEND > 0 || !!o.hoverFx || !!o.cloth);
    let gl = null, base = [], rad = 0, persp = 0;
    const glOff = () => { if (gl) gl.destroy(); gl = null; root.removeAttribute('data-gl'); imgs.forEach((im) => im.removeAttribute('data-mfx')); };
    const glOn = () => { if (gl || !useGL || calm() || !D.mediaFx || !D.mediaFx.supported()) return; gl = D.mediaFx.layer(stage, { before: frame || side || null, onLost: glOff }); if (gl) { root.setAttribute('data-gl', ''); measure(); } };
    /* Drive scroll: nagłówek, scena i licznik siedzą w przypinanej warstwie, a sekcja robi się wyższa o drogę przewijania */
    const pin = DRIVE ? h('div', { class: 'ds-show__pin' }) : null;
    const root = h('section', { class: 'ds-show', role: 'region', 'aria-roledescription': 'carousel', 'aria-label': label, 'data-arr': arr, 'data-dir': FL ? (V ? 'vertical' : 'horizontal') : null, 'data-motion': mot, 'data-style': o.style || null, 'data-preset': PRE, 'data-corners': o.corners === 'square' ? 'square' : null }, head, stage, foot, fx, live);

    let SW = 0, SH = 0, W = 0, H = 0;
    /* Row zapętla się (jak Drift), kiedy kart wystarczy, żeby wypełnić szerokość z zapasem; inaczej stoi na środku i ma koniec */
    let loop = false; const measure = () => { SW = stage.clientWidth; SH = stage.clientHeight; const f = els[0]; if (f && arr !== 'strip') { W = f.offsetWidth; H = f.offsetHeight; } else { W = clamp(SW * 0.55, 0, SW - 8); H = SH; } base = els.map((el) => [el.offsetLeft, el.offsetTop]); rad = parseFloat(getComputedStyle(imgs[0] ? imgs[0].firstChild : stage).borderTopLeftRadius) || 0; persp = parseFloat(getComputedStyle(stage).perspective) || 0; const was = loop; loop = (arr === 'row' && n * (W + gap()) >= SW + 2 * W) || (FL && !!o.loop && n >= 5); root.toggleAttribute('data-loop', loop); if (was && !loop) { p = tgt = mod(Math.round(p)); } };
    const mod = (i) => ((i % n) + n) % n, wrapD = (d) => (loop ? mod(d + n / 2) - n / 2 : d), lo = () => (loop ? -Infinity : 0), hi = () => (loop ? Infinity : n - 1);
    const narrow = () => clamp((SW - W - (n - 1) * gap() / 2) / Math.max(1, n - 1), 10, 96), gap = () => parseFloat(getComputedStyle(root).getPropertyValue('--sc-gap')) || 16;
    const stepPx = () => (arr === 'row' ? W + gap() : CA ? W * 0.62 : FL ? (V ? H : W) * 0.5 : narrow() + gap() / 2);

    /* wejście Gather: każde zdjęcie startuje z rozrzutu (stałe ziarno, więc zawsze ten sam), zbiera się w układ z krokiem GSTEP */
    const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    let gatherAt = o.entry === 'gather' && !calm() ? -1 : 0;
    const gatherE = (i, now) => { if (gatherAt === 0) return 0; if (gatherAt < 0) return 1; const t = clamp((now - gatherAt - i * GSTEP) / GATHER, 0, 1); return Math.pow(1 - t, 3); };

    let p = clamp(o.start || 0, 0, Math.max(0, n - 1)), tgt = p, vel = 0, last = 0, raf = 0, drag = null, dragEnd = 0, shown = -1, seen = false, userMoved = false;
    const layout = (i, d) => {
      const a = Math.abs(d);
      /* Tilt (Drift): rząd leży na płaszczyźnie skręconej w 3D, więc z lewej karty są mniejsze i niżej, z prawej większe i wyżej */
      if (arr === 'row') { const x = d * (W + gap()); if (!o.tilt) return { x, y: 0, s: 1, o: 1 }; const k = clamp(x / (SW || 1), -1.2, 1.2); return { x: x * (1 + k * 0.1), y: -k * H * 0.12, s: 1 + k * 0.2, o: 1 }; }
      /* Cascade: karty schodzą po skosie z prawej góry w lewy dół, dalsze mniejsze; przewijanie prowadzi je wszystkie naraz */
      if (CA) return { x: d * W * 0.62, y: -d * H * 0.3, s: 1 - Math.min(a, 3) * 0.07, o: clamp(1 - (a - 3), 0, 1) };
      /* Flow: karta w ramce, sąsiedzi małe miniatury w osi (pion albo poziom) */
      if (FL) { const L = V ? H : W;
        /* w pętli (wzór Flow) miniatury są gęste i maleją z odległością aż do brzegów sceny; bez pętli trzy małe miniatury */
        if (loop) { const g = gap() * 0.5, sz = (j) => 0.42 * Math.pow(0.8, j - 1), pos = (j) => { let q = L / 2 + g; for (let u = 1; u < j; u++) q += L * sz(u) + g; return q + (L * sz(j)) / 2; };
          const f = Math.floor(a), r = a - f, sc = a < 1 ? lerp(1, sz(1), a) : lerp(sz(f), sz(f + 1), r), k = a < 1 ? lerp(0, pos(1), a) : lerp(pos(f), pos(f + 1), r), off = Math.sign(d) * k;
          /* po pięć miniatur z każdej strony, dalsze gasną (wygaszanie .9 na całej drodze) */
          return { x: V ? 0 : off, y: V ? off : 0, s: sc, o: a <= 1 ? 1 : clamp(1 - 0.9 * (a - 1) / 5, 0, 1) }; }
        const sm = 0.32, g = gap(), first = L / 2 + g + (L * sm) / 2, k = a <= 1 ? a * first : first + (a - 1) * (L * sm + g), off = Math.sign(d) * k; return { x: V ? 0 : off, y: V ? off : 0, s: 1 - (1 - sm) * Math.min(a, 1), o: clamp(1 - (a - 3), 0, 1) }; }
      return { x: 0, y: 0, s: 1, o: 1 };
    };
    /* Strip: szerokość każdego paska zależy od odległości od wskazanego; pozycje sumują się od lewej, a całość centruje się na pozycji p */
    const stripX = () => { const nw = narrow(), g = gap() / 2, w = items.map((_, i) => lerp(W, nw, Math.min(1, Math.abs(i - p)))), L = []; let acc = 0; w.forEach((v, i) => { L[i] = acc; acc += v + g; });
      /* cały pasek mieści się w scenie: stoi na środku, zmieniają się tylko szerokości; dłuższy jedzie za wskazanym, ale nie odsłania pustych brzegów */
      const c = (i) => L[i] + w[i] / 2, f = clamp(Math.floor(p), 0, n - 1), tot = acc - g, cx0 = f >= n - 1 ? c(n - 1) : lerp(c(f), c(f + 1), p - f), cx = tot <= SW ? tot / 2 : clamp(cx0, SW / 2, tot - SW / 2); return { w, x: w.map((v, i) => c(i) - cx) }; };

    /* soczewka ma we wzorze scenę prawie kwadratową (proporcje 1,35); w szerszej scenie rośnie razem z proporcjami, żeby przez rząd przechodził tylko jej brzeg */
    const lensFit = () => { const k = Math.max(1, (SW / Math.max(1, SH)) / 1.35); return { w: 0.565 * k, h: 1 * k }; };
    /* tkanina (cloth): jedna symulacja na kartę, krok liczony od poprzedniego rysowania; kopnięcie z przyspieszenia karuzeli */
    const sims = [], fab = { last: 0, v: 0 };
    const paint = (now) => {
      const pdt = fab.last ? Math.min(0.05, (now - fab.last) / 1000) : 0.016, acc2 = (vel - fab.v) / Math.max(0.001, pdt); fab.last = now; fab.v = vel;
      const t = now / 1000, st = arr === 'strip' ? stripX() : null, quiet = calm(), list = [];
      els.forEach((el, i) => {
        const d = wrapD(i - p), L = layout(i, d); let { x, y, s } = L, op = L.o, ry = 0, rz = 0;
        if (st) { x = st.x[i]; el.style.width = st.w[i] + 'px'; }
        if (mot === 'drift' && !quiet) { ry = clamp(-vel * 9, -28, 28); const big = o.tilt ? 1.7 : 1; y += Math.sin(t * 0.8 + i * 1.7) * SH * 0.012 + (arr === 'row' ? [0, 0.06, -0.04, 0.03][i % 4] * H * big : 0); rz = Math.sin(t * 0.5 + i) * 1.1 * big; }
        if (mot === 'liquid' && !quiet) s *= o.lens ? 1 - 0.25 * Math.min(1, Math.abs(vel) / 4) : 1 + Math.min(0.06, Math.abs(vel) * 0.012);
        /* Bend bez shadera: skręt kart przy krawędziach zamiast zawinięcia na walcu */
        if (BEND && !gl) { const e2 = clamp(Math.abs(x) / (SW / 2), 0, 1.3); ry += -Math.sign(x) * e2 * e2 * 38; }
        const e = gatherE(i, now);
        /* Gather: rozrzut po scenie albo (cluster, wzór Liquid) małe miniatury zebrane ciasno w środku */
        const CL = o.gather === 'cluster';
        if (e > 0 && o.gather === 'rise') { const th = clamp(80 / (H || 1), 0.1, 0.5); s = lerp(s, th, e); x *= lerp(1, th * 1.05, e); y = lerp(y, SH * 0.9, Math.min(1, e * 1.4)); }
        else if (e > 0) { x = lerp(x, (rnd(i + 1) - 0.5) * SW * (CL ? 0.5 : 0.8), e); y = lerp(y, (rnd(i + 31) - 0.5) * SH * (CL ? 0.3 : 0.75), e); s = lerp(s, CL ? 0.16 : 0.32, e); rz = lerp(rz, (rnd(i + 61) - 0.5) * (CL ? 0 : 30), e); }
        const far = V ? Math.abs(y) > SH * (loop && FL ? 0.6 : 1) : Math.abs(x) > SW;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotateY(${ry.toFixed(2)}deg) rotate(${rz.toFixed(2)}deg) scale(${s.toFixed(4)})`;
        el.style.opacity = far ? 0 : op.toFixed(3); el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10)); el.style.visibility = far && e === 0 ? 'hidden' : '';
        const act = o.hoverFx && i === (loop ? mod(Math.round(p)) : Math.round(p));
        let mesh = null; if (o.cloth && gl && !(far && e === 0) && D.mediaFx.cloth) { const sim = sims[i] || (sims[i] = D.mediaFx.cloth((st ? st.w[i] : W) / (H || 1), i + 1)); if (!quiet) sim.step(pdt, { t, breeze: 0.7, ripple: 0.26, flow: clamp(vel, -4, 4) * 0.5, kick: clamp(acc2, -40, 40) * 0.04 }); mesh = sim; }
        if (gl && !(far && e === 0)) list.push({ mesh, hov: act ? hovS : 0, ptr: act ? ptrS : null, k: 1, img: pics[i], cx: base[i][0] + x, cy: base[i][1] + y, w: st ? st.w[i] : W, h: H, s, ry: ry * Math.PI / 180, rz: rz * Math.PI / 180, op: far ? 0 : op, rad, fx: act && hovS > 0.002 ? 'ripple' : mot === 'drift' ? 'cloth' : mot === 'liquid' && !o.lens ? 'glass' : 'none', style: act && hovS > 0.002 ? 'rings' : o.style, bend: mot === 'liquid' && BEND ? -BEND * 1.9 : BEND, vel: quiet ? 0 : vel, ph: i * 1.7, z: Math.abs(d) });
      });
      if (gl) { list.sort((a, b) => b.z - a.z); const ok = gl.draw(list, { t, persp, org: [SW / 2, SH / 2], lens: o.lens && !quiet ? lensFit() : null }); imgs.forEach((im, i) => im.toggleAttribute('data-mfx', ok.has(pics[i]))); }
      if (disp) { const k = quiet || gl ? 0 : Math.min(48, Math.abs(vel) * 22); disp.setAttribute('scale', k.toFixed(1)); track.style.filter = k > 0.5 ? `url(#${fid})` : ''; }
      const at = loop ? mod(Math.round(p)) : clamp(Math.round(p), 0, n - 1);
      if (at !== shown) { const up = at > shown; shown = at; els.forEach((el, i) => el.toggleAttribute('data-active', i === at)); const it = items[at] || {};
        D.roll(num, `${pad(at + 1)} / ${pad(n)}`, up); if (tl.isConnected) swapText(tl, it.title || ''); if (cp.isConnected) swapText(cp, it.caption || '');
        if (userMoved) live.textContent = `${at + 1} z ${n}${it.title ? ': ' + it.title : ''}`; if (o.onChange) o.onChange(at); }
    };
    const swapText = (el, s) => { if (el.textContent === s) return; el.textContent = s; if (!calm()) el.animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: DS.MOTION.duration.base, easing: DS.MOTION.easing.emphasized }); };

    const tick = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016); last = now;
      if (!root.isConnected) { glOff(); raf = 0; return; }
      /* Cruise: bez dotyku, najechania i fokusu karty płyną same; pozycja nie zatrzaskuje się na kartach */
      if (cruising()) { const sp = CRUISE * cruiseK; cruiseK = Math.min(1, cruiseK + dt * 1.5); p += sp * dt; tgt = p; vel = sp; }
      else if (!drag && o.glide && !calm()) { const p0 = p; p += (tgt - p) * (1 - Math.pow(1 - o.glide, dt * 60)); vel = (p - p0) / dt; if (Math.abs(p - tgt) < 0.0006) { p = tgt; vel = 0; } }
      else if (!drag) { if (calm()) { p = tgt; vel = 0; } else { const a = -K * (p - tgt) - CD * vel; vel += a * dt; p += vel * dt; if (Math.abs(p - tgt) < 0.0006 && Math.abs(vel) < 0.002) { p = tgt; vel = 0; } } }
      paint(now);
      /* najechanie (hoverFx): siła i środek fali dochodzą miękko do kursora */
      if (o.hoverFx) { const f = 1 - Math.exp(-8 * dt); hovS += (hovT - hovS) * f; ptrS = [ptrS[0] + (ptrT[0] - ptrS[0]) * f, ptrS[1] + (ptrT[1] - ptrS[1]) * f]; }
      cycleTick(now);
      const gathering = gatherAt > 0 && now - gatherAt < GATHER + n * GSTEP, breeze = (mot === 'drift' || cruising() || hovS > 0.002 || (o.cycle && !paused && !hold)) && seen && !calm() && !document.hidden;
      raf = p === tgt && vel === 0 && !drag && !gathering && !breeze ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => { if (!raf && root.isConnected) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    let paused = false, hold = false, touchedAt = 0, cruiseK = 1;
    const cruising = () => !!o.cruise && loop && !paused && !hold && !drag && !calm() && performance.now() - touchedAt > RESUME && Math.abs(p - tgt) < 0.02;
    const touch = () => { touchedAt = performance.now(); cruiseK = 0; };
    /* Cycle: co o.cycle ms następna karta; najechanie, fokus i pauza zatrzymują, dotknięcie odlicza od nowa */
    let cycAt = 0; const cycleTick = (now) => { if (!o.cycle || paused || hold || drag || calm() || !seen) { cycAt = now; return; } if (!cycAt || touchedAt > cycAt) cycAt = now; if (now - cycAt >= o.cycle) { cycAt = now; go(tgt + 1, false); touchedAt = 0; } };
    let hovS = 0, hovT = 0, ptrS = [0.5, 0.5], ptrT = [0.5, 0.5];
    if (o.hoverFx) { stage.addEventListener('pointermove', (e) => { const el = els[loop ? mod(Math.round(p)) : clamp(Math.round(p), 0, n - 1)], r = el && el.getBoundingClientRect(); if (!r) return; const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height, inside = u >= 0 && u <= 1 && v >= 0 && v <= 1; hovT = inside && !drag ? 1 : 0; if (inside) ptrT = [u, v]; wake(); }); stage.addEventListener('pointerleave', () => { hovT = 0; }); }
    if (o.cruise || o.cycle) { root.addEventListener('pointerenter', () => { hold = true; }); root.addEventListener('pointerleave', () => { hold = false; touch(); wake(); }); root.addEventListener('focusin', () => { hold = true; }); root.addEventListener('focusout', () => { hold = false; touch(); wake(); });
      pause.addEventListener('click', () => { paused = !paused; pause.setAttribute('aria-label', paused ? 'Wznów przesuwanie' : 'Zatrzymaj przesuwanie'); pause.replaceChildren(D.icon(paused ? 'play' : 'pause')); if (!paused) wake(); }); }
    const go = (i, byUser = true) => { userMoved = byUser; touch(); tgt = clamp(Math.round(i), lo(), hi()); wake(); };
    /* skok do karty i: w pętli najkrótszą drogą */
    const goItem = (i, byUser = true) => go(loop ? Math.round(p) + Math.round(wrapD(i - Math.round(p))) : i, byUser);

    /* przeciąganie: dopiero po 6 px, żeby kliknięcie w kartę dalej działało; rzut dolicza pęd i zatrzymuje się na całej karcie */
    stage.addEventListener('pointerdown', (e) => { if (e.button) return; drag = null; const st = { x: e.clientX, y: e.clientY, p, t: performance.now(), v: 0, moved: false, id: e.pointerId };
      const move = (ev) => { const dx = ev.clientX - st.x, dy = ev.clientY - st.y, dd = V ? dy : dx; if (!st.moved && Math.hypot(dx, dy) < 6) return;
        if (!st.moved) { if (Math.abs(V ? dx : dy) > Math.abs(dd)) { end(); return; } st.moved = true; drag = st; try { stage.setPointerCapture(st.id); } catch (_) { /* wskaźnik już puszczony */ } stage.classList.add('is-drag'); }
        const now = performance.now(), np = clamp(st.p - dd / stepPx(), loop ? -Infinity : -0.35, loop ? Infinity : n - 0.65), dtt = Math.max(1, now - st.t) / 1000; vel = (np - p) / dtt * 0.4 + vel * 0.6; st.t = now; p = np; userMoved = true; wake(); };
      const end = () => { stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerup', end); stage.removeEventListener('pointercancel', end); stage.classList.remove('is-drag');
        if (st.moved) { drag = null; dragEnd = performance.now(); go(p + clamp(vel * THROW, -2, 2)); } };
      stage.addEventListener('pointermove', move); stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end); });
    stage.addEventListener('click', (e) => { const f = e.target.closest('.ds-show__i'); if (!f || performance.now() - dragEnd < 250) return; const i = els.indexOf(f); if (i !== shown) goItem(i); else if (items[i].href) location.href = items[i].href; });
    /* kółko: w układach poziomych tylko gest w bok (gładzik, Shift+kółko), więc zwykłe przewijanie strony zostaje stronie; Flow bierze pion, ale na końcach oddaje go stronie */
    /* kółko w pionie (wzór Liquid i Drift): przesuwa rząd płynnie, a po chwili bez ruchu zatrzaskuje na najbliższej karcie */
    let snapT = 0; if (o.wheel === 'vertical' && !V) stage.addEventListener('wheel', (e) => { const dd = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!dd) return;
      if (!loop && ((dd < 0 && tgt <= 0) || (dd > 0 && tgt >= n - 1))) return; e.preventDefault(); e.stopImmediatePropagation(); userMoved = true; touch(); tgt = clamp(tgt + (dd * (e.deltaMode === 1 ? 16 : 1)) / stepPx(), lo(), hi()); wake();
      clearTimeout(snapT); snapT = setTimeout(() => { tgt = clamp(Math.round(tgt), lo(), hi()); wake(); }, SNAP); }, { passive: false });
    let acc = 0; stage.addEventListener('wheel', (e) => { const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0, dd = V ? e.deltaY : dx; if (!dd) return;
      const dir = Math.sign(dd); if (!loop && ((dir < 0 && tgt <= 0) || (dir > 0 && tgt >= n - 1))) return; e.preventDefault(); acc += dd; if (Math.abs(acc) >= WHEEL) { go(tgt + Math.sign(acc)); acc = 0; } }, { passive: false });
    stage.addEventListener('keydown', (e) => { const f = V ? 'ArrowDown' : 'ArrowRight', b = V ? 'ArrowUp' : 'ArrowLeft';
      if (e.key === f || e.key === b) { e.preventDefault(); go(tgt + (e.key === f ? 1 : -1)); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); goItem(e.key === 'Home' ? 0 : n - 1); } });
    new ResizeObserver(() => { measure(); paint(performance.now()); }).observe(stage);
    new IntersectionObserver(([en]) => { seen = en.isIntersecting; if (seen && gatherAt < 0) gatherAt = performance.now(); if (seen) { glOn(); wake(); } }, { threshold: 0.3 }).observe(root);
    requestAnimationFrame(() => { measure(); paint(performance.now()); });
    /* zdjęcie doszło po pierwszym rysowaniu: przy shaderze trzeba je narysować na płótnie, bo spoczywający Liquid nie ma pętli */
    pics.forEach((im) => im && im.addEventListener('load', () => { if (gl) paint(performance.now()); }));
    /* Drive scroll: postęp sekcji w oknie (od wjazdu dołem do wyjazdu górą) prowadzi pozycję płynnie, bez zatrzaskiwania na kartach; przeciąganie i strzałki dalej działają */
    /* strona dochodzi do sekcji, sekcja staje (sticky), przewijanie przesuwa karty od pierwszej do ostatniej, potem strona jedzie dalej; droga to pół wysokości sceny na kartę */
    if (DRIVE) { pin.append(...[head, stage, foot].filter(Boolean)); root.prepend(pin, h('div', { class: 'ds-show__run', 'aria-hidden': 'true' })); root.setAttribute('data-drive', 'scroll');
      const scroller = () => { let e = root.parentElement; while (e && e !== document.body) { if (/auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight) return e; e = e.parentElement; } return null; };
      const fit = () => root.style.setProperty('--sc-run', Math.round(Math.max(0, n - 1) * stage.clientHeight * 0.5) + 'px');
      let was = false; const onScroll = () => { if (!root.isConnected) { if (was) document.removeEventListener('scroll', onScroll, true); return; } was = true; if (drag) return; const sc = scroller(), base = sc ? sc.getBoundingClientRect().top : 0, top = parseFloat(getComputedStyle(pin).top) || 0, run = root.offsetHeight - pin.offsetHeight;
        const k = run > 0 ? clamp((base + top - root.getBoundingClientRect().top) / run, 0, 1) : 0; tgt = (n - 1) * k; userMoved = false; wake(); };
      new ResizeObserver(() => { fit(); onScroll(); }).observe(stage); document.addEventListener('scroll', onScroll, { capture: true, passive: true }); requestAnimationFrame(() => { fit(); onScroll(); }); }
    root.go = (i) => goItem(i, false); root.index = () => shown; return root;
  }
  Object.assign(D, { showcase });

  // ---------- dokumentacja ----------
  const TITLES = [['Ściana z cegły', 'Rano, od strony podwórza'], ['Niebieskie plamy', 'Mural przy dworcu'], ['Miętowe fasety', 'Fasada po deszczu'], ['Liliowe kafle', 'Łazienka z lat 70.'], ['Koralowe pasy', 'Markiza nad sklepem'], ['Zielone łuki', 'Ogród zimowy'], ['Szachownica', 'Posadzka w kamienicy'], ['Granatowe romby', 'Ogrodzenie fabryki'], ['Słoneczne pasy', 'Plaża w sierpniu'], ['Rdzawe trójkąty', 'Dach hali'], ['Piaskowe fale', 'Wydmy o zmierzchu'], ['Grafitowa krata', 'Brama na Kazimierzu']];
  const pics = (k) => D.mediaItems(k).map((m, i) => ({ ...m, title: TITLES[i % TITLES.length][0], caption: TITLES[i % TITLES.length][1] }));
  const seg = (key, label, options, d, g, more = {}) => ({ key, label, type: 'seg', options, def: d, g, ...more });
  const BASE = { preset: 'custom', arrangement: 'row', direction: 'vertical', bend: 'none', drive: 'swipe', motion: 'calm', shader: true, cloth: 'silk', glass: 'prism', entry: 'none', items: '8', captions: true, counter: true };
  const make = (p = {}) => { const q = { ...BASE, ...p }; if (q.preset !== 'custom') return showcase({ items: pics(+q.items), preset: q.preset, start: q.preset === 'liquid' ? 0 : 2, label: 'Projekty' }); return showcase({ items: pics(+q.items), arrangement: q.arrangement, direction: q.direction, bend: q.bend, drive: q.drive, motion: q.motion, shader: q.shader, style: q.motion === 'drift' ? q.cloth : q.glass, entry: q.entry, captions: q.captions, counter: q.counter, start: 2, label: 'Projekty' }); };
  /* przy gotowym zestawie (Preset) ręczne opcje znikają z panelu, zostaje tylko liczba zdjęć */
  const onlyCustom = (list) => list.map((q) => (q.key === 'items' ? q : { ...q, when: (v) => v.preset === 'custom' && (!q.when || q.when(v)) }));
  const box = (el, w) => D.fill(h('div', { class: 'ds-show-demo' }, el), w || 3);
  /* Drive scroll w dokumentacji: ramka udaje landing page z treścią przed i po sekcji */
  const page = (el) => D.fill(h('div', { class: 'ds-show-page', tabindex: '0', 'aria-label': 'Podgląd strony: przewiń' }, h('p', { class: 'ds-show-page__t' }, 'Przewiń tę ramkę w dół jak landing page. Kiedy dojdziesz do pokazu, sekcja stanie, a przewijanie przejdzie przez wszystkie karty.'), el, h('p', { class: 'ds-show-page__t' }, 'Po ostatniej karcie strona jedzie dalej: cała strona jest jednym ciągiem.')), 3);
  def({ id: 'showcase', name: 'Showcase', level: 'Organisms', group: 'Treść i dane', uses: ['image', 'media-effect'], summary: 'Pokaz zdjęć jako wydarzenie: portfolio, kolekcja, lookbook. Trzy układy (Row, Flow, Strip), trzy rodzaje ruchu (Calm, Drift, Liquid) i wejście, w którym zdjęcia zbierają się z rozrzutu. Do przeglądania jednego zestawu, nie do listy produktów (to Carousel).',
    props: [seg('preset', 'Preset', ['custom', 'drift', 'flow', 'liquid'], 'custom', 'variant'), ...onlyCustom([seg('arrangement', 'Arrangement', ['row', 'flow', 'strip', 'cascade'], 'row', 'variant'),
      seg('direction', 'Direction', ['vertical', 'horizontal'], 'vertical', 'variant', { when: (v) => v.arrangement === 'flow' }),
      seg('bend', 'Bend', ['none', 'edges'], 'none', 'variant', { when: (v) => !(v.arrangement === 'flow' && v.direction !== 'horizontal') }),
      seg('items', 'Items', ['5', '8', '12'], '8', 'part'),
      { key: 'captions', label: 'Captions', type: 'bool', def: true, g: 'part' },
      { key: 'counter', label: 'Counter', type: 'bool', def: true, g: 'part' },
      seg('motion', 'Motion', ['calm', 'drift', 'liquid'], 'calm', 'behavior'),
      { key: 'shader', label: 'Shader', type: 'bool', def: true, g: 'behavior', when: (v) => v.motion !== 'calm' },
      seg('cloth', 'Cloth', ['silk', 'canvas', 'flag'], 'silk', 'behavior', { when: (v) => v.motion === 'drift' && v.shader }),
      seg('glass', 'Glass', ['prism', 'water', 'ribbed'], 'prism', 'behavior', { when: (v) => v.motion === 'liquid' && v.shader }),
      seg('entry', 'Entry', ['none', 'gather'], 'none', 'behavior'),
      seg('drive', 'Drive', ['swipe', 'scroll'], 'swipe', 'behavior')])],
    render: (p) => p.preset !== 'custom' ? { el: box(make(p)), code: `DSC.showcase({\n  items: [{ src, alt, title: 'Ściana z cegły', caption: 'Rano, od strony podwórza' }, …],\n  preset: '${p.preset}',\n  label: 'Projekty',\n})\n// każda opcja podana obok nadpisuje zestaw, np. corners: 'rounded'` } : ({ el: p.drive === 'scroll' ? page(make(p)) : box(make(p)), code: `DSC.showcase({\n  items: [{ src, alt, title: 'Ściana z cegły', caption: 'Rano, od strony podwórza' }, …],\n  arrangement: '${p.arrangement}',${p.arrangement === 'flow' && p.direction === 'horizontal' ? `\n  direction: 'horizontal',` : ''}${p.motion !== 'calm' ? `\n  motion: '${p.motion}',${p.shader ? (p.motion === 'drift' && p.cloth !== 'silk' ? `\n  style: '${p.cloth}',` : p.motion === 'liquid' && p.glass !== 'prism' ? `\n  style: '${p.glass}',` : '') : '\n  shader: false,'}` : ''}${p.bend !== 'none' && !(p.arrangement === 'flow' && p.direction !== 'horizontal') ? `\n  bend: 'edges',` : ''}${p.entry !== 'none' ? `\n  entry: '${p.entry}',` : ''}${p.drive === 'scroll' ? `\n  drive: 'scroll',` : ''}${p.captions ? '' : '\n  captions: false,'}${p.counter ? '\n  counter: true,' : ''}\n  label: 'Projekty',\n})` }),
    states: () => [['Preset Drift (wzór Framer Drift): każda karta to tkanina z fizyką (środek trzymany, brzegi łopoczą na wietrze i przy przewijaniu kółkiem), karty płyną same, rząd na skręconej płaszczyźnie; najechanie zatrzymuje', box(make({ preset: 'drift' }))],
      ['Preset Flow (wzór Framer Flow): pętla, po pięć malejących miniatur nad i pod ramką, karta zmienia się sama co 3,5 s, pod kursorem fala z rozdarciem RGB', box(make({ preset: 'flow' }))],
      ['Preset Liquid (wzór Framer Liquid): płaski rząd za szklaną soczewką, której falujący brzeg zawija skrajne karty z rozszczepieniem barw i pierścieniem; kółko przesuwa, wejście od dołu z małych miniatur', box(make({ preset: 'liquid' }))],
      ['Row z Drift: karty unoszą się i skręcają za ruchem, podpis pod kartą', box(make({ motion: 'drift' }))],
      ['Flow: pion, karta w ramce, tytuł po lewej, opis po prawej', box(make({ arrangement: 'flow' }))],
      ['Flow poziomo: karta w ramce, miniatury po bokach, tytuł nad ramką, opis pod nią', box(make({ arrangement: 'flow', direction: 'horizontal' }))],
      ['Cascade z Drive scroll: sekcja staje, przewijanie przechodzi przez karty po skosie w lewy dół, potem strona jedzie dalej', page(make({ arrangement: 'cascade', drive: 'scroll' }))],
      ['Row z Bend: karty mocno zawijają się na krawędziach, jak na walcu', box(make({ bend: 'edges', motion: 'drift' }))],
      ['Strip z Liquid: wskazany pasek się rozwija, a obraz faluje w ruchu', box(make({ arrangement: 'strip', motion: 'liquid' }))],
      ['Gather: zdjęcia zbierają się z rozrzutu, kiedy sekcja wjedzie na ekran', box(make({ arrangement: 'strip', entry: 'gather' }))],
      ['Row spokojny, bez podpisów i licznika', box(make({ captions: false, counter: false, items: '5' }))]],
    anatomy: { parts: ['Scena: obszar z fokusem, który przyjmuje przeciąganie, kółko i strzałki', 'Karta: Image (master) w ramce slajdu z numerem dla czytnika', 'Podpis (Row): tytuł i opis pod kartą', 'Ramka z narożnikami (Flow): stoi w miejscu, karty przejeżdżają przez nią', 'Podpisy boczne (Flow): tytuł po lewej, opis po prawej, zmieniają się z kartą', 'Nagłówek (Strip): licznik i tytuł wskazanego paska', 'Licznik „03 / 08”: cyfry się przewijają', 'Płótno shadera (Drift, Liquid): Media effect rysuje zdjęcia jako materiał albo szkło'], fig: () => box(make({ arrangement: 'flow', items: '5' })) },
    guide: ['Który układ', ['', 'Row', 'Flow', 'Strip'], [['Kiedy', 'Kolekcja albo projekty z podpisami, kilka kart naraz.', 'Jedno zdjęcie naraz z opisem; strona pokazowa, lookbook.', 'Dużo zdjęć w małej wysokości; widać cały zestaw, jeden szeroko.'], ['Ruch', 'Drift dodaje unoszenie i skręt w ruchu.', 'Najlepiej Calm albo Liquid.', 'Liquid przy przesuwaniu.']],
      'Showcase czy Carousel', ['', 'Kiedy'], [['Showcase', 'Zestaw zdjęć do obejrzenia, ruch jest częścią przekazu.'], ['Carousel', 'Lista kart z treścią i akcjami (produkty, plany, artykuły).']]],
    behaviour: ['Pozycja jedzie na sprężynie (jak M3 Expressive, ruch zwykły): przeciąganie idzie za palcem, a po puszczeniu karta dojeżdża do najbliższej z pędem rzutu.', 'Kliknięcie w kartę obok przesuwa do niej; kliknięcie we wskazaną otwiera jej link, jeśli go ma.', 'Kółko: w Row, Strip i Flow poziomym tylko gest w bok (gładzik, Shift z kółkiem), więc zwykłe przewijanie strony działa dalej. Flow pionowy bierze kółko w pionie, ale na pierwszej i ostatniej karcie oddaje je stronie.', 'Flow ma kierunek (Direction): pionowy (tytuł po lewej, opis po prawej) albo poziomy (miniatury po bokach, tytuł nad ramką, opis pod nią). Na telefonie poziomy zostaje z podpisami, bo nie zajmują szerokości.', 'Drift: karty lekko się unoszą (każda w swoim rytmie) i skręcają w stronę ruchu. Liquid: obraz faluje tym mocniej, im szybciej przesuwasz; w spoczynku jest czysty.', 'Preset (gotowe zestawy, odtworzone z kodu źródłowego wzorów z Framera): Drift to fizyka tkaniny na procesorze (siatka 16 × 22, więzy, wiatr z szumu, światło z połyskiem), Liquid to soczewka nakładana na cały obraz jako drugie przejście shadera, Flow to fala pod kursorem i samoczynna zmiana karty z pauzą.', 'Shader (domyślnie włączony przy Drift i Liquid): zdjęcia rysuje wspólna warstwa Media effect. Drift to materiał (Cloth: silk lekki jedwab, canvas sztywne płótno z długimi fałdami, flag flaga przypięta z lewej), Liquid to szkło (Glass: prism z rozszczepieniem barw, water większe fale bez barw, ribbed szkło żeberkowane). Bez WebGL zostaje wersja z CSS i filtrem SVG.', 'Gather: zdjęcia startują z rozrzutu i zbierają się w układ jedno po drugim, kiedy sekcja w jednej trzeciej wjedzie na ekran. Raz, nie przy każdym powrocie.', 'Cascade: karty schodzą po skosie z prawej góry w lewy dół, dalsze są mniejsze. Bend: karty zawijają się na krawędziach sceny jak na walcu (shader; bez WebGL skręcają się w CSS). Drive scroll: strona dochodzi do pokazu, sekcja staje (sticky), dalsze przewijanie płynnie przechodzi przez wszystkie karty, a po ostatniej strona jedzie dalej. Przeciąganie i strzałki dalej działają.', 'Ograniczony ruch: bez sprężyny, unoszenia, falowania i wejścia; karta zmienia się od razu.'],
    a11y: ['Region z rolą karuzeli i nazwą; każda karta to grupa „3 z 8: tytuł”.', 'Scena ma fokus: strzałki zmieniają kartę (w Flow pionowym góra i dół), Home i End skaczą na początek i koniec.', 'Przeciąganie ma zamiennik jednym kliknięciem (WCAG 2.5.7): klik w kartę obok przesuwa do niej.', 'Zmiana karty przez użytkownika jest ogłaszana (aria-live polite); licznik, ramka i podpisy boczne są ukryte przed czytnikiem, bo to samo mówi nazwa karty.', 'Zdjęcia mają alt z danych; bez altu karta bierze tytuł.'] }, 'carousel');
})();
