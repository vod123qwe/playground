// Lab DS · pattern (16.12.2026): generator grafik z plakietki labu (pieces/badge), przeniesiony jako kopia do DS.
// Formy: stripes (pasy z XOR), tiles (kafle z figurami), orbits, threads, rays, blobs, facets, eye. Rysuje na canvasie,
// dryfuje powoli, reaguje na klik (kafle: losuje jeden kafel z „pop”, reszta form: nowy układ), oko patrzy za kursorem.
// Seed z tekstu (nazwa strony) daje stały wzór dla danej strony. LabPattern.mount(el, opts) → { set, destroy }.
(function () {
  const TAU = Math.PI * 2;
  const seeded = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = (str) => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const frac = (x) => x - Math.floor(x), tri = (x) => 1 - Math.abs(2 * frac(x) - 1);
  const ramp = (x, r) => { const f = frac(x); return f < 1 - r ? f / (1 - r) : (1 - f) / r; };

  // palety: „bold” jak na plakietce, „soft” z pasteli Lab DS (te same co awatary), „night” na ciemny tryb
  const PALETTES = {
    coral: { ink: '#1c1b1a', paper: '#efe9dc', tone: '#f07a5f', field: '#e2643f', dot: '#ead68f', deep: '#6e2a22' },
    sky:   { ink: '#1c1b1a', paper: '#efe9dc', tone: '#a9c8dd', field: '#8cc5d3', dot: '#d8a2cd', deep: '#284a63' },
    mint:  { ink: '#1c1b1a', paper: '#efe9dc', tone: '#bfe9c8', field: '#86d6bb', dot: '#eef3ef', deep: '#1f5a49' },
    lilac: { ink: '#1c1b1a', paper: '#efe9dc', tone: '#c3b0dd', field: '#b49fcf', dot: '#efe7b0', deep: '#6b2735' },
    stone: { ink: '#1c1b1a', paper: '#efe9dc', tone: '#b9b4a6', field: '#d9c99e', dot: '#e9907f', deep: '#4a4436' },
    peach: { ink: '#2a2420', paper: '#fbf6ef', tone: '#fde2c8', field: '#fbe7d4', dot: '#f7c9a6', deep: '#8a4a12' },
    ice:   { ink: '#1f2a3a', paper: '#f6f9fd', tone: '#d9e8ff', field: '#e4eefc', dot: '#c6dafb', deep: '#1d4d99' },
    sage:  { ink: '#1f2a22', paper: '#f5f9f5', tone: '#dcf2e2', field: '#e3f1e6', dot: '#c4e6cf', deep: '#226b3c' },
    mist:  { ink: '#2a2338', paper: '#f8f6fd', tone: '#e8e1ff', field: '#ece7fb', dot: '#d6ccf7', deep: '#4b3a9e' },
    sand:  { ink: '#2a2620', paper: '#fbf9f4', tone: '#efe7d8', field: '#f3eee5', dot: '#e7dfd0', deep: '#e2d8c6' },
    // (16.12) palety „quilt” z wybranego kierunku znaku Twill: jasne pole + ciemny kształt, po jednej na poziom
    qcoral: { ink: '#1c1b1a', paper: '#fff', field: '#ff6f5c', deep: '#7d1e24', dot: '#ffb3a6', tone: '#ff6f5c' },
    qsky:   { ink: '#1c1b1a', paper: '#fff', field: '#5fa2f5', deep: '#142a52', dot: '#a9cdfa', tone: '#5fa2f5' },
    qmint:  { ink: '#1c1b1a', paper: '#fff', field: '#5ad3a0', deep: '#0f4b31', dot: '#a8ead0', tone: '#5ad3a0' },
    qlilac: { ink: '#1c1b1a', paper: '#fff', field: '#b590f5', deep: '#4f1032', dot: '#dccbfb', tone: '#b590f5' },
    qink:   { ink: '#1c1b1a', paper: '#fff', field: '#ffffff', deep: '#17181a', dot: '#ddd', tone: '#fff' },
    night: { dark: true, ink: '#efe9dc', paper: '#1f1e1d', tone: '#f07a5f', field: '#232220', dot: '#f07a5f', deep: '#3a3835' },
  };
  const TILESETS = { playground: ['#6cc3ea', '#e3cd7a', '#2f9aa0', '#e6e0cf', '#f47c6a', '#12a85a', '#eea2d4', '#2735c4', '#8f3530'], pastel: ['#f4c7c0', '#bfe0d8', '#f6e7b8', '#d5cbe9', '#b8d3ee', '#fbd9b8', '#ead2da', '#e9e4d6'], earth: ['#c4693d', '#e2b866', '#6b8f71', '#e8dcc4', '#3d5a6c', '#a3472f', '#d9a48f', '#2f3d33'], ink: ['#f3f2ee', '#e7e5df', '#1c1b1a', '#ffffff', '#cfccc4'], night: ['#1f1e1d', '#2a2927', '#34322f', '#3f3d39', '#efe9dc', '#f07a5f'] };

  const MOTIFS = {
    arrows: (k, ph, r) => [(u) => .5 - .5 * (1 - ramp(u * k + ph, r)), (u) => .5 + .5 * (1 - ramp(u * k + ph, r))],
    zigzag: (k, ph) => [(u) => .2 + .6 * tri(u * k + ph), (u) => .2 + .6 * tri(u * k + ph + .5)],
    diamonds: (k, ph) => [(u) => .5 - .44 * tri(u * k + ph), (u) => .5 + .44 * tri(u * k + ph)],
    lens: (k, ph) => [(u) => .08 + .34 * (2 * frac(u * k * .5 + ph) - 1) ** 2, (u) => .92 - .34 * (2 * frac(u * k * .5 + ph) - 1) ** 2],
    slant: (k, ph, r) => [(u) => ramp(u * k * .5 + ph, r / 2) * 1.3 - .15, (u) => ramp(u * k * .5 + ph + .5, r / 2) * 1.3 - .15],
  };
  function stripes(c, w, h, o) {
    const n = Math.max(2, Math.round(o.stripes)), sw = w / n, sub = Math.max(2, Math.ceil(240 / n)), base = MOTIFS[o.motif](o.repeat, o.phase, Math.min(.5, o.repeat / n)), bend = o.bend || (() => 0), lines = base.map((f, li) => (u) => f(u) + bend(u, li)), dark = new Path2D(), cl = (y) => Math.max(0, Math.min(h, y));
    const slice = (i, xa, xb, depth = 0) => { const ua = xa / w + 1e-7, ub = xb / w - 1e-7;
      if (depth < 2) for (const f of lines) if (Math.abs(f(ua) - f(ub)) > .3) { let lo = ua, hi = ub; for (let t = 0; t < 22; t++) { const m = (lo + hi) / 2; if (Math.abs(f(lo) - f(m)) > Math.abs(f(m) - f(hi))) hi = m; else lo = m; } const xs = (lo + hi) / 2 * w; slice(i, xa, xs, depth + 1); slice(i, xs, xb, depth + 1); return; }
      const um = (ua + ub) / 2, cuts = lines.map((f) => [cl(f(ua) * h), cl(f(ub) * h), f(um)]).sort((p, q) => p[2] - q[2]), edges = [[0, 0], ...cuts, [h, h]];
      for (let e = 0; e < edges.length - 1; e++) if (((i % 2 === 0) ? 1 : 0) ^ (e % 2)) { const [ta, tb] = edges[e], [ba, bb] = edges[e + 1]; if (ba - ta < .01 && bb - tb < .01) continue; dark.moveTo(xa, ta); dark.lineTo(xb, tb); dark.lineTo(xb, Math.max(bb, tb)); dark.lineTo(xa, Math.max(ba, ta)); dark.closePath(); } };
    for (let i = 0; i < n; i++) for (let j = 0; j < sub; j++) slice(i, (i + j / sub) * sw, (i + (j + 1) / sub) * sw);
    c.fillStyle = o.b; c.fillRect(0, 0, w, h); c.fillStyle = o.a; c.fill(dark);
  }
  function dots(c, R, w, h, col, n, ph, sc) { c.fillStyle = col; for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = (10 + R() * 8) * sc, a = R() * TAU; c.beginPath(); c.arc(x + Math.cos(ph * TAU + a) * 5 * sc, y + Math.sin(ph * TAU + a) * 4 * sc, r, 0, TAU); c.fill(); } }
  const TILE_FIGS = ['pill', 'diamond', 'frame', 'dots', 'petals', 'hourglass', 'checker', 'quarter', 'bands', 'arch'];
  function tileFigure(c, x, y, s, fig, A, B, C, line) {
    const box = () => { c.beginPath(); c.rect(x, y, s, s); }, circ = (cx, cy, r) => { c.beginPath(); c.arc(cx, cy, r, 0, TAU); }, paint = (col) => { c.fillStyle = col; c.fill(); c.stroke(); };
    c.strokeStyle = line; c.lineWidth = .8; box(); paint(A); const m = x + s / 2, n = y + s / 2;
    if (fig === 'pill') { c.beginPath(); c.rect(m - s * .2, y, s * .4, s); paint(B); circ(m, y + s * .27, s * .13); paint(C); }
    else if (fig === 'diamond') { c.beginPath(); c.moveTo(m, y + s * .04); c.lineTo(x + s * .96, n); c.lineTo(m, y + s * .96); c.lineTo(x + s * .04, n); c.closePath(); paint(B); c.beginPath(); c.rect(m - s * .17, n - s * .17, s * .34, s * .34); paint(C); }
    else if (fig === 'frame') { c.beginPath(); c.rect(x + s * .16, y + s * .16, s * .68, s * .68); paint(B); }
    else if (fig === 'dots') { c.beginPath(); c.rect(m - s * .25, y, s * .5, s); paint(B); circ(m, y + s * .27, s * .17); paint(C); circ(m, y + s * .73, s * .17); paint(C); }
    else if (fig === 'petals') { for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { circ(m + dx * s * .24, n + dy * s * .24, s * .23); paint(B); } c.beginPath(); c.rect(m - s * .14, n - s * .14, s * .28, s * .28); paint(C); }
    else if (fig === 'hourglass') { c.save(); box(); c.clip(); c.beginPath(); c.arc(m, y, s * .5, 0, Math.PI); c.closePath(); paint(B); c.beginPath(); c.arc(m, y + s, s * .5, Math.PI, TAU); c.closePath(); paint(B); c.restore(); }
    else if (fig === 'checker') { const q = s / 3; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) { c.beginPath(); c.rect(x + i * q, y + j * q, q, q); paint(B); } }
    else if (fig === 'quarter') { c.save(); box(); c.clip(); c.beginPath(); c.moveTo(x, y + s); c.arc(x, y + s, s, -Math.PI / 2, 0); c.closePath(); paint(B); c.restore(); }
    else if (fig === 'bands') { const k = 6, q = s / k; for (let i = 1; i < k; i += 2) { c.beginPath(); c.rect(x, y + i * q, s, q); paint(B); } }
    else if (fig === 'arch') { const aw = s * .64, ax = m - aw / 2, top = y + s * .14 + aw / 2; c.beginPath(); c.moveTo(ax, y + s); c.lineTo(ax, top); c.arc(m, top, aw / 2, Math.PI, TAU); c.lineTo(ax + aw, y + s); c.closePath(); paint(B); circ(m, y + s * .64, s * .13); paint(C); }
    c.beginPath(); c.rect(x, y, s, s); c.stroke();
  }
  const tileGrid = (w, h, o) => { const s = o.tile || Math.max(36, Math.min(110, h / (1.4 + o.detail * 2.6))), cols = Math.ceil(w / s), rows = Math.ceil(h / s); return { s, cols, rows, y0: (h - rows * s) / 2 }; };

  // quilt: kafle jak bloki patchworku; każdy kafel rysowany osobno, więc fala po kliknięciu skaluje je po kolei
  const QUILT = {
    pinwheel: (c, x, y, s) => { const q = s / 2, cx = x + q, cy = y + q; for (let k = 0; k < 4; k++) { c.save(); c.translate(cx, cy); c.rotate(k * Math.PI / 2); c.beginPath(); c.moveTo(-q, -q); c.lineTo(0, -q); c.lineTo(0, 0); c.closePath(); c.fill(); c.beginPath(); c.moveTo(0, -q); c.lineTo(q * .5, -q); c.lineTo(0, -q * .5); c.closePath(); c.fill(); c.restore(); } },
    lattice: (c, x, y, s, i, j, o) => { const cx = x + s / 2, cy = y + s / 2, r = s * .4; c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx + r, cy); c.lineTo(cx, cy + r); c.lineTo(cx - r, cy); c.closePath(); c.fill(); if ((i + j) % 2 === 0) { const r2 = s * .15; c.save(); c.fillStyle = o.pal.field; c.beginPath(); c.moveTo(cx, cy - r2); c.lineTo(cx + r2, cy); c.lineTo(cx, cy + r2); c.lineTo(cx - r2, cy); c.closePath(); c.fill(); c.restore(); } },
    steps: (c, x, y, s, i, j) => { const h = s / 2; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const gi = i * 2 + a, gj = j * 2 + b, z = Math.abs(((gj % 8) + 8) % 8 - 4); if (((gi + z) % 4 + 4) % 4 < 2) c.fillRect(x + a * h, y + b * h, h + .5, h + .5); } },
    petals: (c, x, y, s) => { const cx = x + s / 2, cy = y + s / 2, w = s * .26; for (let k = 0; k < 4; k++) { c.save(); c.translate(cx, cy); c.rotate(k * Math.PI / 2); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(w, -s * .25, 0, -s / 2); c.quadraticCurveTo(-w, -s * .25, 0, 0); c.fill(); c.restore(); } },
  };
  // tkanina z obrazka (bezszwowy kafel wygenerowany pod znak Twill); każdy poziom ma inną interakcję (fx):
  //  spin = kafle obracają się falą o 90°, pulse = pulsują, slide = rzędy przesuwają się jak schody, bloom = rozkwitają obrotem o 45°
  const IMGS = {};
  const imgOf = (src, onload) => { if (!IMGS[src]) { const im = new Image(); im.src = src; IMGS[src] = im; } const im = IMGS[src]; if (!im.complete) im.addEventListener('load', onload, { once: true }); return im; };
  const ease = (t) => (t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  // krosno: tkanina tka się na żywo. Osnowa biegnie poziomo z lewej, przy płosze czółenko przelatuje góra/dół i dokłada kolumnę wątku,
  // a gotowa tkanina przesuwa się w prawo. Wzór tkaniny = pasy XOR z motywem poziomu, faktura = prążek skośny (twill).
  // Kursor nad banerem przyspiesza tkanie, klik wplata kilka jasnych nitek, które odjeżdżają razem z tkaniną.
  const hexMix = (a, b, t) => { const q = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = q(a), B = q(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  function loom(c, w, h, o) {
    const s = o.cell || 7, rows = Math.ceil(h / s), fellX = Math.min(118, w * .17), pal = o.pal;
    if (o._R == null) { o._R = Math.ceil((w - fellX) / s) + 3; o._lt = o.time; o._sp = 1; o.marks = o.marks || []; }
    const dt = Math.max(0, Math.min(.05, o.time - o._lt)); o._lt = o.time;
    o._sp += ((o.hover ? 2.6 : 1) - o._sp) * .06; o._R += dt * (o.rate || 6) * o._sp;
    const R = o._R, k = Math.floor(R), p = R - k;
    const stripeCols = Math.max(2, Math.round(h / (3 + o.detail * 6) / s)), n = w / (stripeCols * s), rep = o.repeat || 3;
    const lines = MOTIFS[o.motif || 'arrows'](rep, 0, Math.min(.5, rep / n));
    const bg = hexMix(pal.deep, '#000000', .35), lite = pal.field, dark = pal.deep;
    // tło: z lewej niezatkana osnowa na jasnym, z prawej spód tkaniny
    c.fillStyle = hexMix(pal.field, '#ffffff', .62); c.fillRect(0, 0, fellX, h); c.fillStyle = bg; c.fillRect(fellX, 0, w - fellX, h);
    const shed = Math.sin(p * Math.PI), warp = new Path2D(), warp2 = new Path2D();
    for (let r = 0; r < rows; r++) { const y = r * s + s * .22, sh = (r % 2 ? -1 : 1) * s * .28 * shed; const P = r % 2 ? warp2 : warp; P.moveTo(0, y); P.lineTo(fellX - 46, y); P.lineTo(fellX, y + sh); P.lineTo(fellX, y + sh + s * .56); P.lineTo(fellX - 46, y + s * .56); P.lineTo(0, y + s * .56); P.closePath(); }
    c.fillStyle = hexMix(dark, pal.field, .35); c.fill(warp); c.fillStyle = hexMix(dark, pal.field, .55); c.fill(warp2);
    const pd = new Path2D(), pl = new Path2D(), pm = new Path2D(), rib = new Path2D(), g = s * .12;
    const colsBack = Math.ceil((w - fellX) / s) + 2;
    for (let j = k; j > k - colsBack; j--) {
      const x = fellX + (R - j - 1) * s; if (x > w) break; if (x + s < fellX) continue;
      const u = j * s / w, ys = lines.map((f) => f(u)).sort((a, b) => a - b), st = Math.floor(j / stripeCols) % 2 === 0 ? 1 : 0;
      const marked = o.marks.some((m) => j >= m.a && j < m.b);
      for (let r = 0; r < rows; r++) {
        const yf = (r + .5) / rows;
        if (j === k && (k % 2 ? yf < 1 - p : yf > p)) continue;
        let cnt = 0; for (const yy of ys) if (yy < yf) cnt++;
        const isDark = (st ^ (cnt % 2)) === 1, y = r * s, xx = Math.max(x, fellX), ww = x + s - xx;
        if (ww <= 0) continue;
        if (isDark) pd.rect(xx, y + g, ww, s - 2 * g); else (marked ? pm : pl).rect(xx + g, y, Math.max(0, ww - 2 * g), s);
        if (((j + r) % 4 + 4) % 4 < 2) rib.rect(xx + g, y + g, Math.max(0, ww - 2 * g), s - 2 * g);
      }
    }
    c.fillStyle = dark; c.fill(pd); c.fillStyle = lite; c.fill(pl); c.fillStyle = pal.paper || '#fff'; c.fill(pm);
    c.globalAlpha = .1; c.fillStyle = '#ffffff'; c.fill(rib); c.globalAlpha = 1;
    // płocha i czółenko
    c.fillStyle = hexMix(dark, '#000000', .2); c.fillRect(fellX - 2, 0, 2, h);
    const sy = (k % 2 ? 1 - p : p) * h, sx = fellX - s * 1.6;
    c.save(); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 6; c.shadowOffsetY = 2; c.beginPath(); c.roundRect(sx - 5, sy - 15, 10, 30, 5); c.fillStyle = pal.paper || '#fff'; c.fill(); c.restore();
    c.beginPath(); c.moveTo(sx, sy + (k % 2 ? 15 : -15)); c.lineTo(fellX, k % 2 ? h : 0); c.strokeStyle = pal.paper || '#fff'; c.globalAlpha = .7; c.lineWidth = 1.2; c.stroke(); c.globalAlpha = 1;
    o.marks = o.marks.filter((m) => fellX + (R - m.b) * s < w + s);
  }
  const FORMS = {
    loom: (c, w, h, o) => loom(c, w, h, o),
    imgquilt: (c, w, h, o) => { const im = imgOf(o.img, () => o._redraw && o._redraw()); const s = o.tile || Math.max(90, Math.min(220, h / 1.6)), off = ((o.phase * .4 * s) % s + s) % s, now = performance.now(), anim = o.drift > 0;
      c.fillStyle = o.pal.field; c.fillRect(0, 0, w, h); if (!im.complete || !im.naturalWidth) return; const ins = im.naturalWidth * .015, sw = im.naturalWidth - 2 * ins;
      for (let j = -1; j * s < h + s; j++) for (let i = -2; i * s < w + 2 * s; i++) { const x = i * s - off, y = j * s, cx = x + s / 2, cy = y + s / 2;
        let rk = 0; for (const r of o.ripples) { const t = (now - r.t0) / 1400; if (t >= 1) continue; const d = Math.hypot(cx - r.u * w, cy - r.v * h), ring = t * Math.hypot(w, h) * .75; rk = Math.max(rk, Math.exp(-((d - ring) ** 2) / (2 * (s * .8) ** 2)) * (1 - t * .3)); }
        const wv = anim ? .5 + .5 * Math.sin(o.time * 1.0 - (i + j) * .6) : 0; let k = 1, rot = 0, dx = 0;
        if (o.fx === 'spin') { rot = (wv - .5) * .05 + ease(Math.min(1, rk)) * Math.PI / 2; k = 1 - .1 * rk; }
        else if (o.fx === 'pulse') { k = 1 - .05 * wv - .28 * rk; }
        else if (o.fx === 'slide') { const dir = j % 2 ? 1 : -1; dx = dir * ((wv - .5) * s * .05 + rk * s * .5); }
        else if (o.fx === 'bloom') { rot = rk * Math.PI / 4; k = 1 - .04 * wv - .12 * rk; }
        if (k !== 1 || rot || dx) { c.save(); c.translate(cx + dx, cy); c.rotate(rot); c.scale(k, k); c.drawImage(im, ins, ins, sw, sw, -s / 2 - .5, -s / 2 - .5, s + 1, s + 1); c.restore(); } else c.drawImage(im, ins, ins, sw, sw, x - .5, y - .5, s + 1, s + 1); } },
    quilt: (c, w, h, o) => { const s = o.tile || Math.max(40, Math.min(140, h / (1.5 + o.detail * 2.4))), off = ((o.phase * .5 * s) % s + s) % s, now = performance.now(), anim = o.drift > 0;
      c.fillStyle = o.pal.field; c.fillRect(0, 0, w, h); c.fillStyle = o.pal.deep; const draw = QUILT[o.motif] || QUILT.pinwheel;
      for (let j = -1; j * s < h + s; j++) for (let i = -1; i * s < w + s; i++) { const x = i * s - off, y = j * s, cx = x + s / 2, cy = y + s / 2; let k = 1;
        for (const r of o.ripples) { const t = (now - r.t0) / 1100; if (t >= 1) continue; const d = Math.hypot(cx - r.u * w, cy - r.v * h), ring = t * Math.hypot(w, h) * .7; k -= .38 * (1 - t) * Math.exp(-((d - ring) ** 2) / (2 * (s * .9) ** 2)); }
        const ii = i + Math.floor(o.phase * .5), jj = j;
        // oddech: fala przechodzi po skosie przez kafle (−7% skali), wiatraczek przy tym lekko obraca łopatki
        let rot = 0; if (anim) { const wv = .5 + .5 * Math.sin(o.time * 1.1 - (ii + jj) * .55); k *= 1 - .07 * wv; if (o.motif === 'pinwheel') rot = (wv - .5) * .2; }
        if (k < .999 || rot) { c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(k, k); c.translate(-cx, -cy); draw(c, x, y, s, ii, jj, o); c.restore(); } else draw(c, x, y, s, ii, jj, o); } },
    stripes: (c, w, h, o) => { const R = seeded(o.seed); stripes(c, w, h, { bend: o.bend, motif: o.motif || ['arrows', 'zigzag', 'diamonds', 'lens', 'slant'][Math.floor(R() * 5)], stripes: Math.round(w / (h / (3 + o.detail * 6))), repeat: 2 + Math.round(R() * 2), phase: o.phase, a: o.pal.deep, b: o.pal.field }); },
    tiles: (c, w, h, o) => { const g = tileGrid(w, h, o), cs = TILESETS[o.tiles] || [o.pal.paper, o.pal.tone, o.pal.field, o.pal.dot, o.pal.deep], line = o.pal.dark ? 'rgba(255,255,255,.3)' : 'rgba(25,22,20,.45)', now = performance.now();
      c.fillStyle = cs[0]; c.fillRect(0, 0, w, h);
      for (let r = 0; r < g.rows; r++) for (let q = 0; q < g.cols; q++) { const i = r * g.cols + q, R = seeded(o.seed * 31 + i * 977 + (o.bump[i] || 0) * 7919), pick = () => cs[Math.floor(R() * cs.length)];
        const A = pick(); let B = pick(); while (B === A && cs.length > 1) B = pick(); let C = pick(); while ((C === B || C === A) && cs.length > 2) C = pick();
        const fig = TILE_FIGS[Math.floor(R() * TILE_FIGS.length)], x = q * g.s, y = g.y0 + r * g.s, t = Math.min(1, (now - (o.flip[i] || -1e9)) / 280), k = t < 1 ? .84 + .16 * (1 - (1 - t) ** 3) : 1;
        c.save(); if (k < 1) { c.translate(x + g.s / 2, y + g.s / 2); c.scale(k, k); c.translate(-x - g.s / 2, -y - g.s / 2); } tileFigure(c, x, y, g.s, fig, A, B, C, line); c.restore(); } },
    orbits: (c, w, h, o) => { const R = seeded(o.seed), n = 3 + Math.round(o.detail * 4), side = R() < .5; c.fillStyle = o.pal.field; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = o.pal.ink; c.lineWidth = 1.1;
      for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0, dashed = i % 2 === 1; const cx = side ? w * (.12 + .76 * t) : w * .06 + h * (.32 + .9 * t), cy = h / 2, rx = side ? w * .14 : h * (.32 + .9 * t), ry = side ? h * .44 : h * (.32 + .9 * t);
        c.setLineDash(dashed ? [3, 3] : []); c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.stroke();
        if (dashed || i === n - 1) { const a = o.phase * TAU * (1 + i * .35) + R() * TAU; c.beginPath(); c.arc(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 3.8, 0, TAU); c.fill(); } } c.setLineDash([]); },
    threads: (c, w, h, o) => { const R = seeded(o.seed), n = 4 + Math.round(o.detail * 5); c.fillStyle = o.pal.field; c.fillRect(0, 0, w, h); dots(c, R, w, h, o.pal.dot, 3 + (R() * 3 | 0), o.phase, h / 150); c.strokeStyle = o.pal.ink; c.lineWidth = 1.1;
      for (let i = 0; i < n; i++) { const x = w * R(), y = h * R(), rx = w * (.18 + .35 * R()), ry = h * (.45 + .9 * R()), rot = R() * Math.PI + o.phase * (i % 2 ? .6 : -.6); c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.stroke(); } },
    rays: (c, w, h, o) => { const R = seeded(o.seed), n = 14 + Math.round(o.detail * 26), edge = R() < .5; c.fillStyle = o.pal.field; c.fillRect(0, 0, w, h); dots(c, R, w, h, o.pal.dot, 3 + (R() * 3 | 0), o.phase, h / 150);
      const cx = edge ? w * 1.02 : w * (.55 + .3 * R()), cy = h * (.25 + .5 * R()), a0 = R() * TAU, sway = Math.sin(o.phase * TAU) * .06; c.strokeStyle = o.pal.ink; c.lineWidth = 1.1; c.beginPath();
      for (let i = 0; i < n; i++) { const a = edge ? Math.PI + (i / (n - 1) - .5) * 2.4 + (R() - .5) * .12 + sway : a0 + i / n * TAU + (R() - .5) * .3 + sway; c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * w * 2, cy + Math.sin(a) * w * 2); } c.stroke(); },
    blobs: (c, w, h, o) => { const R = seeded(o.seed), n = 4 + Math.round(o.detail * 6), sc = h / 150; c.fillStyle = o.pal.field; c.fillRect(0, 0, w, h); c.fillStyle = o.pal.dot;
      for (let i = 0; i < n; i++) { const x = w * ((i + .15 + .7 * R()) / n), y = h * (.12 + .76 * R()), rx = (18 + R() * 22) * sc, ry = (34 + R() * 30) * sc, rot = (R() - .5) * 1.6 + Math.sin(o.phase * TAU + i) * .12; c.beginPath(); c.ellipse(x + Math.sin(o.phase * TAU + i * 1.7) * 6 * sc, y + Math.cos(o.phase * TAU + i) * 5 * sc, rx, ry, rot, 0, TAU); c.fill(); } },
    facets: (c, w, h, o) => { const R = seeded(o.seed), m = Math.max(3, Math.round(w / h * (1 + o.detail * 2))), cw = w / m, skew = (R() - .5) * cw * .6; c.fillStyle = o.pal.field; c.fillRect(0, 0, w, h); c.fillStyle = o.pal.deep;
      for (let i = 0; i < m; i++) { const x0 = i * cw, py = h * (.5 + .28 * Math.sin(o.phase * TAU + i * 1.1)), pw = cw * .04, mid = x0 + cw / 2 + skew * (i % 2 ? 1 : -1) * .5; c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0 + cw, 0); c.lineTo(mid + pw, py); c.lineTo(x0 + cw, h); c.lineTo(x0, h); c.lineTo(mid - pw, py); c.closePath(); c.fill(); }
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); },
    eye: (c, w, h, o) => { const cx = w * (o.eyeAt ?? .5), cy = h / 2, ew = Math.min(w * .3, h * 1.1), eh = h * .32; c.fillStyle = o.pal.deep; c.fillRect(0, 0, w, h);
      const b = (o.time % 4.6) / 4.6, lid = b > .96 ? 1 - Math.sin((b - .96) / .04 * Math.PI) : 1, eyeH = eh * Math.max(.04, lid);
      const al = new Path2D(); al.moveTo(cx - ew, cy); al.quadraticCurveTo(cx, cy - eyeH * 2, cx + ew, cy); al.quadraticCurveTo(cx, cy + eyeH * 2, cx - ew, cy); al.closePath();
      c.fillStyle = o.pal.dark ? o.pal.ink : o.pal.paper; c.fill(al); c.save(); c.clip(al);
      const lx = Math.max(-ew * .42, Math.min(ew * .42, (o.look.x * w - cx) * .25)), ly = Math.max(-eh * .4, Math.min(eh * .4, (o.look.y * h - cy) * .25)), ix = cx + lx, iy = cy + ly, ir = eh * .95;
      c.fillStyle = o.pal.field; c.beginPath(); c.arc(ix, iy, ir, 0, TAU); c.fill(); c.lineWidth = 2.4; c.lineCap = 'round';
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; c.strokeStyle = i === 3 ? o.pal.tone : o.pal.deep; c.globalAlpha = i === 3 ? 1 : .55; c.beginPath(); c.moveTo(ix + Math.cos(a) * ir * .72, iy + Math.sin(a) * ir * .72); c.lineTo(ix + Math.cos(a) * ir * .9, iy + Math.sin(a) * ir * .9); c.stroke(); }
      c.globalAlpha = 1; c.fillStyle = o.pal.dark ? '#111' : o.pal.ink; c.beginPath(); c.arc(ix, iy, ir * .58, 0, TAU); c.fill(); c.restore(); },
  };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // mount: canvas w elemencie (zajmuje go w całości), pętla rysowania tylko gdy widoczny
  function mount(el, opts = {}) {
    const cv = document.createElement('canvas'); cv.className = 'lp-canvas'; el.append(cv); const c = cv.getContext('2d');
    const o = { ripples: [], vel: 0, par: 0, tpar: 0, form: 'blobs', palette: 'coral', detail: .5, drift: .35, interactive: true, seed: 7, bump: {}, flip: {}, look: { x: .5, y: .5 }, tlook: { x: .5, y: .5 }, phase: 0, time: 0, ...opts };
    if (typeof o.seed === 'string') o.seed = hash(o.seed) % 100000;
    let W = 1, H = 1, raf = 0, last = performance.now(), visible = true;
    const size = () => { const dpr = Math.min(devicePixelRatio || 1, 2); W = el.clientWidth || 1; H = el.clientHeight || 1; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; c.setTransform(dpr, 0, 0, dpr, 0, 0); draw(); };
    // fala po kliknięciu: garb na liniach pasów, rośnie wszerz i gaśnie (ok. 1,2 s); paralaksa: lekkie przesunięcie wzoru za kursorem
    o.bend = (u, li) => { let d = 0; const now = performance.now(); for (const r of o.ripples) { const t = (now - r.t0) / 1200; if (t >= 1) continue; const sg = .03 + t * .22, env = (1 - t) ** 2; d += (li % 2 ? -1 : 1) * .2 * env * Math.exp(-((u - r.u) ** 2) / (2 * sg * sg)) * Math.cos((u - r.u) / sg * 1.2 - t * 6); } return d; };
    const draw = () => { o.pal = typeof o.palette === 'object' ? o.palette : PALETTES[o.palette] || PALETTES.coral; c.clearRect(0, 0, W, H); const ph = o.phase; o.phase = ph + o.par; (FORMS[o.form] || FORMS.blobs)(c, W, H, o); o.phase = ph; };
    const tick = (now) => { const dt = Math.min(.05, (now - last) / 1000); last = now; if (!reduced()) { o.phase += dt * (o.drift * .06 + o.vel); o.vel *= Math.exp(-2.6 * dt); o.par += (o.tpar - o.par) * .06; o.time += dt; } o.ripples = o.ripples.filter((r) => now - r.t0 < 1200); o.look.x += (o.tlook.x - o.look.x) * .12; o.look.y += (o.tlook.y - o.look.y) * .12; draw(); raf = visible ? requestAnimationFrame(tick) : 0; };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }); io.observe(el);
    const ro = new ResizeObserver(size); ro.observe(el);
    if (o.interactive) {
      el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); o.hover = 1; o.tlook.x = (e.clientX - r.left) / r.width; o.tlook.y = (e.clientY - r.top) / r.height; if (o.form === 'stripes') o.tpar = (o.tlook.x - .5) * .12; });
      el.addEventListener('pointerleave', () => { o.tpar = 0; o.hover = 0; });
      el.addEventListener('click', (e) => { if (e.target.closest('a,button,input,label,.lp-solid')) return; const r = el.getBoundingClientRect();
        if ((o.form === 'quilt' || o.form === 'imgquilt') && !e.shiftKey) { o.ripples.push({ u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height, t0: performance.now() }); o.vel += .6; if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
        else if (o.form === 'loom' && !e.shiftKey) { const k = Math.floor(o._R || 0); o.marks.push({ a: k + 1, b: k + 4 }); o._sp += 4; }
        else if (o.form === 'stripes' && !e.shiftKey) { o.ripples.push({ u: (e.clientX - r.left) / r.width, t0: performance.now() }); o.vel += .9; if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
        else if (o.form === 'tiles' && !e.shiftKey) { const g = tileGrid(W, H, o), q = Math.floor((e.clientX - r.left) / g.s), rr = Math.floor((e.clientY - r.top - g.y0) / g.s), i = rr * g.cols + q; o.bump[i] = (o.bump[i] || 0) + 1; o.flip[i] = performance.now(); }
        else { o.seed = (o.seed * 16807 + 11) % 2147483647; el.animate([{ filter: 'brightness(1.06)' }, { filter: 'none' }], { duration: 360 }); } });
      el.style.cursor = 'pointer';
    }
    o._redraw = () => draw();
    if (o.static) { io.disconnect(); visible = false; }
    size();
    return { set(p) { Object.assign(o, p); if (typeof p.seed === 'string') o.seed = hash(p.seed) % 100000; draw(); }, get opts() { return o; }, destroy() { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); cv.remove(); } };
  }
  // wzór zgodny z trybem strony: Dark → paleta Night (i ciemne kafle), Light → paleta z opcji; HC obsługuje CSS (wzór ukryty)
  function themed(el, opts) { const base = { palette: opts.palette, tiles: opts.tiles }; const api = mount(el, opts);
    const apply = () => { const t = (el.closest('[data-theme]') || document.documentElement).getAttribute('data-theme') || 'light'; const dark = t === 'dark' || t === 'hcDark'; const lp = PALETTES[base.palette] || PALETTES.coral; if (opts.form === 'quilt' || opts.form === 'imgquilt') { api.set(base); return; } api.set(dark ? (opts.form === 'stripes' || opts.form === 'loom' ? { palette: { ...lp, dark: true, field: '#141312', deep: lp.deep, ink: '#efe9dc' } } : { palette: 'night', tiles: opts.form === 'tiles' ? 'night' : base.tiles }) : base); };
    const mo = new MutationObserver(apply); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); apply(); el._lp = api; return api; }
  window.LabPattern = { mount, themed, PALETTES, FORMS: Object.keys(FORMS), hash };
})();
