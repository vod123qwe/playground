// Iskra: the small living pictures, one per idea (shared by the pad and the lab's Notes wall). ART[name](ctx, w, h, seconds)
// ---------- the small living pictures: one per idea; a card names its art, unknown ones fall back to its kind ----------
window.ART = {
  // (the shape follows smoothly, its outline catches up only 10 times a second)
  lowfps(x, w, h, t) { const cx = w / 2 + Math.sin(t * 1.3) * w * .22, cy = h / 2 + Math.cos(t * .9) * h * .12, cw = w * .34, ch = h * .5;
    x.fillStyle = '#17181a'; x.beginPath(); x.roundRect(cx - cw / 2, cy - ch / 2, cw, ch, 18); x.fill();
    const ts = Math.floor(t * 10) / 10, ox = w / 2 + Math.sin(ts * 1.3) * w * .22, oy = h / 2 + Math.cos(ts * .9) * h * .12;
    x.strokeStyle = '#ff5a1f'; x.lineWidth = 3; x.setLineDash([8, 6]); x.beginPath(); x.roundRect(ox - cw / 2 - 10, oy - ch / 2 - 10, cw + 20, ch + 20, 24); x.stroke(); x.setLineDash([]); },
  // (a pill under a sheet of film, the film's corner lifting and folding back)
  peel(x, w, h, t) { const bw = w * .5, bh = 58, bx = (w - bw) / 2, by = (h - bh) / 2, u = (Math.sin(t * 1.4) * .5 + .5);
    x.fillStyle = '#17181a'; x.beginPath(); x.roundRect(bx, by, bw, bh, bh / 2); x.fill(); x.fillStyle = '#fff'; x.font = '600 18px Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(u > .7 ? 'Saved' : 'Save', w / 2, h / 2);
    const px = bx + bw - u * bw * .85, py = by + bh;   // (the fold line runs from the bottom edge up and left)
    x.save(); x.beginPath(); x.roundRect(bx - 4, by - 4, bw + 8, bh + 8, bh / 2 + 4); x.clip();
    x.fillStyle = 'rgba(255,255,255,.38)'; x.beginPath(); x.moveTo(bx - 4, by - 4); x.lineTo(px - 30, by - 4); x.lineTo(px, py + 4); x.lineTo(bx - 4, py + 4); x.fill(); x.restore();
    x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.moveTo(px - 30, by - 4); x.lineTo(px, py + 4); x.lineTo(px + 26 * u + 10, py - 30 * u); x.closePath(); x.fill(); },
  // (a row of dots; the chosen one grows and pulls the others toward it)
  magnet(x, w, h, t) { const n = 7, sel = Math.floor(t / 1.6) % n, ph = (t / 1.6) % 1, k = Math.min(1, ph * 3); const gap = w * .11, x0 = w / 2 - gap * (n - 1) / 2;
    for (let i = 0; i < n; i++) { const d = i - sel, pull = d === 0 ? 0 : -Math.sign(d) * Math.min(14, 30 / Math.abs(d)) * k, r = d === 0 ? 10 + 12 * k : 9;
      x.fillStyle = d === 0 ? '#ff5a1f' : '#17181a'; x.beginPath(); x.arc(x0 + i * gap + pull, h / 2, r, 0, 7); x.fill(); } },
  // (a square on a spring, and the curve it draws: overshoot, settle)
  spring(x, w, h, t) { const T = (t % 2.2), y = v => 1 - Math.exp(-5 * v) * Math.cos(11 * v), p = y(Math.min(T, 1.6));
    x.strokeStyle = 'rgba(23,24,26,.35)'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 80; i++) { const v = i / 80 * 1.6, gx = w * .12 + v / 1.6 * w * .76, gy = h * .78 - y(v) * h * .5; i ? x.lineTo(gx, gy) : x.moveTo(gx, gy); } x.stroke();
    const mx = w * .12 + Math.min(T, 1.6) / 1.6 * w * .76, my = h * .78 - p * h * .5; x.fillStyle = '#2f5bea'; x.beginPath(); x.arc(mx, my, 7, 0, 7); x.fill(); },
  // (an Archimedean spiral of days; every seventh in one ray, today's dot moving round)
  spiral(x, w, h, t) { const cx = w / 2, cy = h / 2, N = 70, R = Math.min(w, h) * .45, now = Math.floor(t * 4) % N;
    x.strokeStyle = 'rgba(23,24,26,.16)'; x.lineWidth = 1.5; x.beginPath(); for (let k = 0; k <= N * 6; k++) { const i = k / 6, a = i / 7 * Math.PI * 2 - Math.PI / 2, r = 14 + i / N * R; k ? x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.stroke();   // (the spiral itself, faint)
    for (let i = 0; i < N; i++) { const a = i / 7 * Math.PI * 2 - Math.PI / 2, r = 14 + i / N * R, week = i % 7 === 4;
      x.fillStyle = i === now ? '#ff5a1f' : week ? '#17181a' : 'rgba(23,24,26,.3)'; x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, i === now ? 6 : week ? 4.5 : 3.2, 0, 7); x.fill(); } },
  // (rows of cuts in a sheet; pulled, the cuts open into diamonds and the sheet stretches)
  kirigami(x, w, h, t) { const s = Math.sin(t * 1.2) * .5 + .5, rows = 6, cols = 5, cw = w * .6 / cols, rh = h * .7 / rows, x0 = w * .2, y0 = h * .15;
    x.fillStyle = '#fff'; x.fillRect(x0 - 8, y0 - 8, w * .6 + 16, h * .7 + 16); x.fillStyle = '#17181a';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const off = r % 2 ? cw / 2 : 0, cx = x0 + c * cw + off + cw / 2, cy = y0 + r * rh + rh / 2; if (cx > x0 + w * .6) continue;
      const open = s * rh * .32; x.beginPath(); x.moveTo(cx - cw * .38, cy); x.lineTo(cx, cy - open); x.lineTo(cx + cw * .38, cy); x.lineTo(cx, cy + open); x.closePath(); x.fill(); } },
  // (a row of split-flap tiles; each one in turn flips its top half down to the next digit)
  flap(x, w, h, t) { const n = 4, tw = w * .16, th = h * .46, gap = w * .03, x0 = (w - (n * tw + (n - 1) * gap)) / 2, y0 = (h - th) / 2, my = y0 + th / 2;
    x.font = '700 ' + Math.round(th * .62) + 'px Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < n; i++) { const T = t * .6 + i * .37, d = Math.floor(T) % 10, ph = Math.min(1, (T % 1) * 2.5), cx = x0 + i * tw + i * gap + tw / 2, bx = cx - tw / 2;
      const half = (top, digit) => { x.save(); x.beginPath(); x.rect(bx, top ? y0 : my, tw, th / 2); x.clip(); x.fillStyle = '#17181a'; x.beginPath(); x.roundRect(bx, y0, tw, th, 10); x.fill(); x.fillStyle = '#fff'; x.fillText(String(digit), cx, my + 2); x.restore(); };
      const nx = (d + 1) % 10; half(true, nx); half(false, ph < .5 ? d : nx);
      if (ph < 1) { const k = Math.cos(ph * Math.PI); x.save(); x.translate(0, my); x.scale(1, Math.abs(k) || .001); x.translate(0, -my);   // (the falling flap, squashed as it turns)
        x.beginPath(); x.rect(bx, k > 0 ? y0 : my, tw, th / 2); x.clip(); x.fillStyle = '#17181a'; x.beginPath(); x.roundRect(bx, y0, tw, th, 10); x.fill(); x.fillStyle = '#fff'; x.fillText(String(k > 0 ? d : nx), cx, my + 2); x.restore(); }
      x.fillStyle = i === n - 1 ? '#ff5a1f' : '#f3f2ee'; x.fillRect(bx, my - 1, tw, 2); } },
  vernier(x, w, h, t) { const L = w * .76, x0 = (w - L) / 2, my = h / 2, step = L / 20, off = (Math.sin(t * .5) * .5 + .5) * step * 8;   // (main scale on top, the vernier below slides slowly)
    x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(x0, my); x.lineTo(x0 + L, my); x.stroke();
    for (let i = 0; i <= 20; i++) { const px = x0 + i * step, tall = i % 5 === 0 ? 26 : 14; x.beginPath(); x.moveTo(px, my); x.lineTo(px, my - tall); x.stroke(); }
    const vs = step * .9, vx = x0 + off; let best = 0, bd = 1e9;
    for (let j = 0; j <= 10; j++) { const px = vx + j * vs; let d = 1e9; for (let i = 0; i <= 20; i++) d = Math.min(d, Math.abs(x0 + i * step - px)); if (d < bd) { bd = d; best = j; } }
    for (let j = 0; j <= 10; j++) { const px = vx + j * vs; if (px > x0 + L) break; x.strokeStyle = j === best ? '#ff5a1f' : '#17181a'; x.lineWidth = j === best ? 2.5 : 1.5; x.beginPath(); x.moveTo(px, my + 3); x.lineTo(px, my + (j % 5 === 0 ? 26 : 16)); x.stroke(); } },
  detent(x, w, h, t) { const cx = w / 2, cy = h / 2, R = Math.min(w, h) * .3, n = 12, st = Math.PI * 2 / n;   // (a knob that moves in clicks: quick turn, then rest on the next notch)
    const k = Math.floor(t / 1.2), f = Math.min(1, (t / 1.2 - k) * 4), e = 1 - Math.pow(1 - f, 3), a = (k + e) * st - Math.PI / 2, cur = (k + (f >= 1 ? 1 : 0)) % n;
    x.strokeStyle = '#17181a'; x.lineWidth = 1.5;
    for (let i = 0; i < n; i++) { const g = i * st - Math.PI / 2, on = i === cur; x.strokeStyle = on ? '#ff5a1f' : '#17181a'; x.lineWidth = on ? 2.5 : 1.5; x.beginPath(); x.moveTo(cx + Math.cos(g) * (R + 10), cy + Math.sin(g) * (R + 10)); x.lineTo(cx + Math.cos(g) * (R + (on ? 26 : 20)), cy + Math.sin(g) * (R + (on ? 26 : 20))); x.stroke(); }
    x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(cx + Math.cos(a) * R * .35, cy + Math.sin(a) * R * .35); x.lineTo(cx + Math.cos(a) * R * .8, cy + Math.sin(a) * R * .8); x.lineWidth = 3; x.stroke();
    x.fillStyle = '#17181a'; x.beginPath(); x.arc(cx, cy, 3, 0, Math.PI * 2); x.fill(); },
  mobile(x, w, h, t) { const cx = w / 2, top = h * .2;   // (a hanging mobile: arms balance and sway slowly, one orange weight)
    const arm = (px, py, len, ang, depth, ph) => { const a = ang + Math.sin(t * (.6 + depth * .25) + ph) * (.12 + depth * .05), dx = Math.cos(a) * len, dy = Math.sin(a) * len;
      const lx = px - dx * .4, ly = py - dy * .4, rx = px + dx * .6, ry = py + dy * .6;
      x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(lx, ly); x.lineTo(rx, ry); x.stroke();
      x.beginPath(); x.arc(px, py, 2, 0, Math.PI * 2); x.fillStyle = '#17181a'; x.fill();
      const drop = h * .1, r = Math.max(5, 14 - depth * 3);
      x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, ly + drop); x.stroke(); x.beginPath(); x.ellipse(lx, ly + drop + r, r, r * .7, a, 0, Math.PI * 2); x.fillStyle = depth === 1 ? '#ff5a1f' : '#17181a'; x.fill();
      if (depth < 2) { x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx, ry + drop); x.stroke(); arm(rx, ry + drop, len * .62, -a * .5, depth + 1, ph + 1.3); }
      else { x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx, ry + drop); x.stroke(); x.beginPath(); x.arc(rx, ry + drop + 6, 6, 0, Math.PI * 2); x.fillStyle = '#17181a'; x.fill(); } };
    x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(cx - w * .08, top + h * .08); x.lineTo(cx - w * .08, top); x.stroke();
    arm(cx - w * .08, top + h * .08, w * .42, 0, 0, 0); },
  shishi(x, w, h, t) { const P = 5, p = (t % P) / P, px = w * .52, py = h * .58, L = w * .3;   // (shishi-odoshi: a bamboo tube fills drop by drop, tips, empties and knocks back on the stone)
    const fillEnd = .72, tipEnd = .8, backEnd = .9, up = .32, down = -.42;
    let a = up, level = Math.min(1, p / fillEnd);
    if (p > fillEnd && p <= tipEnd) { const k = (p - fillEnd) / (tipEnd - fillEnd); a = up + (down - up) * k * k; level = 1 - k; }
    else if (p > tipEnd && p <= backEnd) { const k = (p - tipEnd) / (backEnd - tipEnd); a = down + (up - down) * (1 - Math.pow(1 - k, 3)); level = 0; }
    else if (p > backEnd) { a = up + Math.sin((p - backEnd) * 60) * .03 * (1 - (p - backEnd) / (1 - backEnd)); level = 0; }
    x.fillStyle = '#17181a'; x.beginPath(); x.ellipse(px + L * .78, py + h * .14, w * .07, h * .05, 0, 0, Math.PI * 2); x.fill();   // stone
    x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px - 10, h * .86); x.lineTo(px, py); x.lineTo(px + 10, h * .86); x.stroke();
    x.beginPath(); x.moveTo(w * .08, h * .86); x.lineTo(w * .92, h * .86); x.stroke();
    const sx = px - L * .92 - w * .03, sy = h * .14; x.beginPath(); x.moveTo(sx - w * .06, sy); x.lineTo(sx + w * .03, sy); x.stroke();   // spout
    if (p < fillEnd) { const d = (t * 2.2) % 1; x.fillStyle = '#2f5bea'; x.beginPath(); x.arc(sx + w * .03, sy + d * (py - sy - L * .36), 2.2, 0, Math.PI * 2); x.fill(); }
    x.save(); x.translate(px, py); x.rotate(a);
    const lx = -L, rx = L * .7, r = h * .045;
    x.beginPath(); x.rect(lx, -r, rx - lx, r * 2); x.stroke();
    if (level > 0) { x.fillStyle = '#2f5bea'; x.fillRect(lx + 2, -r + 2, (L * .7) * level, r * 2 - 4); }
    x.beginPath(); x.moveTo(lx + L * .75, -r); x.lineTo(lx + L * .75, r); x.moveTo(lx + L * 1.45, -r); x.lineTo(lx + L * 1.45, r); x.stroke();
    x.restore(); x.beginPath(); x.arc(px, py, 3, 0, Math.PI * 2); x.fillStyle = '#17181a'; x.fill();
    if (p > backEnd && p < backEnd + .04) { x.strokeStyle = '#ff5a1f'; x.lineWidth = 2; const kx = px + L * .78, ky = py + h * .06;
      for (const s of [-1, 0, 1]) { x.beginPath(); x.moveTo(kx + s * 10, ky - 6); x.lineTo(kx + s * 16, ky - 14); x.stroke(); } } },
  chladni(x, w, h, t) { const P = 6, cyc = Math.floor(t / P), p = (t % P) / P;   // (Chladni plate: scattered sand drifts onto the still nodal lines, one mode per cycle)
    const modes = [[1, 3], [2, 3], [1, 4], [3, 4]], [n, m] = modes[cyc % modes.length], PI = Math.PI;
    const S = Math.min(w, h) * .78, ox = (w - S) / 2, oy = (h - S) / 2;
    const f = (u, v) => Math.cos(n * PI * u) * Math.cos(m * PI * v) - Math.cos(m * PI * u) * Math.cos(n * PI * v);
    const rnd = (i) => { const s = Math.sin(i * 127.1 + cyc * 311.7) * 43758.5453; return s - Math.floor(s); };
    const k = Math.min(1, p / .55), e = 1 - Math.pow(1 - k, 3), fade = p > .9 ? 1 - (p - .9) / .1 : 1;
    x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.strokeRect(ox, oy, S, S);
    x.fillStyle = '#ff5a1f'; x.beginPath(); x.arc(w / 2, h / 2, 3 + Math.sin(t * 30) * .6 * (1 - e), 0, PI * 2); x.fill();
    x.fillStyle = '#17181a'; x.globalAlpha = fade;
    for (let i = 0; i < 420; i++) { let u = .02 + rnd(i) * .96, v = .02 + rnd(i + 500) * .96; const u0 = u, v0 = v;
      for (let j = 0; j < 8; j++) { const d = .001, fv = f(u, v), gu = (f(u + d, v) - fv) / d, gv = (f(u, v + d) - fv) / d, g2 = gu * gu + gv * gv || 1;
        u -= fv * gu / g2 * .7; v -= fv * gv / g2 * .7; u = Math.min(.99, Math.max(.01, u)); v = Math.min(.99, Math.max(.01, v)); }
      const jit = (1 - e) * Math.sin(t * 40 + i) * .004, X = ox + (u0 + (u - u0) * e + jit) * S, Y = oy + (v0 + (v - v0) * e - jit) * S;
      x.fillRect(X - 1, Y - 1, 2, 2); }
    x.globalAlpha = 1; },
  mimosa(x, w, h, t) { const P = 7, p = (t % P) / P, N = 9, y0 = h * .5, x0 = w * .14, x1 = w * .86;   // (mimosa: a touch at the tip, leaflets fold pair by pair along the stem, then slowly open again)
    x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y0); x.stroke();
    const touch = .08, wave = .32, open = .62;
    for (let i = 0; i < N; i++) { const q = i / (N - 1), lx = x1 - (x1 - x0) * (.06 + q * .88);
      const tf = touch + q * (wave - touch), to = open + q * .2;
      let c = 0; if (p > tf) c = Math.min(1, (p - tf) / .05); if (p > to) c = Math.max(0, 1 - (p - to) / .16);
      c = c * c * (3 - 2 * c); const ang = 1.15 * (1 - c) + .12, L = h * .2;
      for (const s of [-1, 1]) { x.save(); x.translate(lx, y0); x.rotate(Math.PI + s * ang);
        x.beginPath(); x.ellipse(L / 2, 0, L / 2, h * .028, 0, 0, Math.PI * 2); if (c > .5) { x.fillStyle = '#17181a'; x.fill(); } x.stroke(); x.restore(); } }
    if (p > touch - .05 && p < touch + .1) { const a = 1 - Math.abs(p - touch) / .1; x.globalAlpha = Math.max(0, a); x.fillStyle = '#ff5a1f';
      x.beginPath(); x.arc(x1 + 8, y0, 5, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; } },
  quipu(x, w, h, t) { const P = 8, p = (t % P) / P, N = 7, y0 = h * .2, x0 = w * .12, x1 = w * .88;   // (quipu: cords hang from a main cord and sway; knots tie on one by one, a coloured cord marks the total, then they loosen)
    x.strokeStyle = '#17181a'; x.lineCap = 'round'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(x0 - 6, y0); x.quadraticCurveTo(w * .5, y0 - 8, x1 + 6, y0); x.stroke();
    const tie = p < .7 ? Math.min(1, p / .6) : 1 - (p - .7) / .3;
    for (let i = 0; i < N; i++) { const cx = x0 + (x1 - x0) * (i + .5) / N, L = h * (.5 + .18 * Math.sin(i * 1.7)), sw = Math.sin(t * .9 + i * .8) * 6;
      const acc = i === N - 1; x.strokeStyle = acc ? '#ff5a1f' : '#17181a'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(cx, y0 - 2); x.quadraticCurveTo(cx + sw * .4, y0 + L * .5, cx + sw, y0 + L); x.stroke();
      const k = 1 + (i * 3) % 4; for (let j = 0; j < k; j++) { const q = (j + 1) / (k + 1), on = Math.max(0, Math.min(1, tie * (k + 1) - j - i * .15));
        if (on <= 0) continue; const ky = y0 + L * (.25 + q * .6), kx = cx + sw * ((ky - y0) / L) * ((ky - y0) / L) * .9 + sw * .1 * (1 - (ky - y0) / L);
        x.fillStyle = acc ? '#ff5a1f' : '#17181a'; x.beginPath(); x.ellipse(kx, ky, 3.2 * on, 4.2 * on, 0, 0, Math.PI * 2); x.fill(); } } },
  snowflake(x, w, h, t) { const P = 9, p = (t % P) / P, cx = w * .5, cy = h * .44, R = Math.min(w, h) * .34;   // (snowflake: six arms grow from a small hexagon, side branches sprout as the marker drifts along the cold scale below, then it melts back)
    let g = p < .75 ? p / .75 : 1 - (p - .75) / .25; g = g * g * (3 - 2 * g); const L = R * (.12 + .88 * g);
    x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.lineCap = 'round';
    x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 - Math.PI / 2; const px = cx + Math.cos(a) * R * .1, py = cy + Math.sin(a) * R * .1; k ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); x.stroke();
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 - Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a);
      x.beginPath(); x.moveTo(cx + ux * R * .1, cy + uy * R * .1); x.lineTo(cx + ux * L, cy + uy * L); x.stroke();
      for (let j = 1; j <= 3; j++) { const d = R * (.25 + j * .19); if (d > L) break; const b = Math.min(1, (L - d) / (R * .3)) * R * (.24 - j * .05);
        const bx = cx + ux * d, by = cy + uy * d;
        for (const s of [-1, 1]) { const ba = a + s * Math.PI / 3; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(ba) * b, by + Math.sin(ba) * b); x.stroke(); } } }
    const sy = h * .9, sx0 = w * .2, sx1 = w * .8; x.lineWidth = 1; x.beginPath(); x.moveTo(sx0, sy); x.lineTo(sx1, sy); x.stroke();
    for (let i = 0; i <= 4; i++) { const tx = sx0 + (sx1 - sx0) * i / 4; x.beginPath(); x.moveTo(tx, sy - 4); x.lineTo(tx, sy + 4); x.stroke(); }
    x.fillStyle = '#2f5bea'; x.beginPath(); x.arc(sx0 + (sx1 - sx0) * g, sy, 4.5, 0, Math.PI * 2); x.fill(); },
  miura(x, w, h, t) { const P = 7, p = (t % P) / P, C = 8, R = 4;   // (miura: a sheet of zigzag parallelograms opens and closes in one motion, pulled by two orange corners)
    let o = p < .45 ? p / .45 : p < .55 ? 1 : p < .95 ? 1 - (p - .55) / .4 : 0; o = o * o * (3 - 2 * o);
    const s = .22 + .78 * o, W = w * .7 * s, H = h * .5 * (.72 + .28 * o), x0 = w * .5 - W / 2, y0 = h * .48 - H / 2, cw = W / C, rh = H / R, z = rh * .32 * (1.15 - .4 * o);
    const P2 = (i, j) => [x0 + i * cw, y0 + j * rh + (i % 2 ? z : 0)];
    for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) { if ((i + j) % 2) continue; const a = P2(i, j), b = P2(i + 1, j), c = P2(i + 1, j + 1), d = P2(i, j + 1);
      x.fillStyle = 'rgba(23,24,26,' + (.05 + .1 * (1 - o)) + ')'; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(c[0], c[1]); x.lineTo(d[0], d[1]); x.closePath(); x.fill(); }
    x.strokeStyle = '#17181a'; x.lineWidth = 1.2; x.lineJoin = 'round';
    for (let j = 0; j <= R; j++) { x.beginPath(); for (let i = 0; i <= C; i++) { const q = P2(i, j); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); } x.stroke(); }
    for (let i = 0; i <= C; i++) { const a = P2(i, 0), b = P2(i, R); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
    const L = P2(0, 0), Rr = P2(C, R); x.fillStyle = '#ff5a1f';
    for (const [q, d] of [[L, -1], [Rr, 1]]) { x.beginPath(); x.arc(q[0], q[1], 4.5, 0, Math.PI * 2); x.fill();
      const pull = p < .45 ? 1 : 0; if (pull) { x.strokeStyle = '#ff5a1f'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(q[0] + d * 8, q[1] - d * 5); x.lineTo(q[0] + d * 20, q[1] - d * 12); x.stroke(); x.strokeStyle = '#17181a'; x.lineWidth = 1.2; } } },
  flock(x, w, h, t) { const N = 26, cx = w * .5, cy = h * .5, A = w * .3, B = h * .24;   // (flock: small birds follow an orange leader along a slow figure eight, the group tightens on turns and loosens on straights)
    const path = (s) => [cx + A * Math.sin(s), cy + B * Math.sin(2 * s)];
    const rnd = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };
    const draw = (px, py, a, sz) => { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(sz, 0); x.lineTo(-sz * .8, sz * .55); x.lineTo(-sz * .4, 0); x.lineTo(-sz * .8, -sz * .55); x.closePath(); x.fill(); x.restore(); };
    for (let i = 0; i <= N; i++) { const lead = i === 0, lag = lead ? 0 : .08 + rnd(i, 1) * .5, s = t * .45 - lag;
      const [px0, py0] = path(s), [qx, qy] = path(s + .01), a = Math.atan2(qy - py0, qx - px0);
      const turn = Math.abs(Math.cos(2 * s)), spread = lead ? 0 : (6 + 18 * (1 - turn * .6)) * (.4 + rnd(i, 2) * .6);
      const side = (rnd(i, 3) - .5) * 2, wob = Math.sin(t * 1.3 + i) * 2.5;
      const px = px0 - Math.sin(a) * (spread * side + wob), py = py0 + Math.cos(a) * (spread * side + wob);
      if (px < 6 || px > w - 6 || py < 6 || py > h - 6) continue;
      x.fillStyle = lead ? '#ff5a1f' : '#17181a'; draw(px, py, a, lead ? 7 : 4.5); } },
  hourglass(x, w, h, t) { const cx = w * .5, cy = h * .5, H = h * .36, W = h * .24, P = 11, q = (t % P) / P, run = .86;   // (hourglass: sand runs through the neck in a thin orange stream, the top empties, the bottom fills, then the glass turns over slowly)
    const f = Math.min(1, q / run), turn = q > run ? (q - run) / (1 - run) : 0, ang = Math.PI * (turn < .5 ? 2 * turn * turn : 1 - Math.pow(-2 * turn + 2, 2) / 2);
    const S = .62, d = H * Math.sqrt(S * (1 - f)), k = H - Math.sqrt(Math.max(0, H * H - S * f * H * H));
    x.save(); x.translate(cx, cy); x.rotate(ang);
    x.fillStyle = '#17181a';
    if (d > .5) { x.beginPath(); x.moveTo(0, 0); x.lineTo(-W * d / H, -d); x.lineTo(W * d / H, -d); x.closePath(); x.fill(); }
    if (k > .5) { const hw = W * (H - k) / H, mound = Math.min(6, k * .4) * (turn ? 0 : 1); x.beginPath(); x.moveTo(-W, H); x.lineTo(W, H); x.lineTo(hw, H - k); x.quadraticCurveTo(0, H - k - mound * 2, -hw, H - k); x.closePath(); x.fill(); }
    if (!turn && f < 1) { x.strokeStyle = '#ff5a1f'; x.lineWidth = 1.6; x.setLineDash([3, 4]); x.lineDashOffset = -t * 40; x.beginPath(); x.moveTo(0, 2); x.lineTo(0, H - k - 1); x.stroke(); x.setLineDash([]); }
    x.strokeStyle = '#17181a'; x.lineWidth = 1.8; x.beginPath(); x.moveTo(-W, -H); x.lineTo(W, -H); x.lineTo(2, -2); x.quadraticCurveTo(0, 0, 2, 2); x.lineTo(W, H); x.lineTo(-W, H); x.lineTo(-2, 2); x.quadraticCurveTo(0, 0, -2, -2); x.closePath(); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.moveTo(-W - 8, -H - 4); x.lineTo(W + 8, -H - 4); x.moveTo(-W - 8, H + 4); x.lineTo(W + 8, H + 4); x.stroke();
    x.restore(); },
  analemma(x, w, h, t) { const cx = w * .5, cy = h * .46, sx = w * .018, sy = h * .0135, P = 14, N = 52;   // (analemma: the sun photographed at the same hour every week draws a figure eight; an orange sun walks the loop, a year in fourteen seconds)
    const at = q => { const B = 2 * Math.PI * q, E = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), D = 23.44 * Math.sin(B - 1.39); return [cx + E * sx, cy - D * sy]; };
    x.strokeStyle = '#17181a'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(w * .12, h * .9); x.lineTo(w * .88, h * .9); x.stroke();
    x.beginPath(); x.moveTo(w * .2, h * .9); x.lineTo(w * .2, h * .84); x.lineTo(w * .26, h * .84); x.lineTo(w * .26, h * .9); x.moveTo(w * .7, h * .9); x.lineTo(w * .7, h * .8); x.lineTo(w * .76, h * .8); x.lineTo(w * .76, h * .9); x.stroke();
    const q = (t % P) / P; x.fillStyle = '#17181a';
    for (let i = 0; i < N; i++) { const p = at(i / N), age = ((q - i / N) % 1 + 1) % 1, r = 1.4 + 1.6 * Math.max(0, 1 - age * 3); x.beginPath(); x.arc(p[0], p[1], r, 0, Math.PI * 2); x.fill(); }
    const s = at(q); x.fillStyle = '#ff5a1f'; x.beginPath(); x.arc(s[0], s[1], 7, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#ff5a1f'; x.lineWidth = 1.2; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + t * .3; x.beginPath(); x.moveTo(s[0] + Math.cos(a) * 10, s[1] + Math.sin(a) * 10); x.lineTo(s[0] + Math.cos(a) * 13, s[1] + Math.sin(a) * 13); x.stroke(); } },
  barograph(x, w, h, t) { const L = w * .12, R = w * .88, T = h * .22, B = h * .74, px = w * .68, v = 18;   // (barograph: paper on a slowly turning drum, a fixed pen writes the air pressure; the trace drifts left as the week goes by)
    const p = s => (T + B) / 2 + (B - T) * (.22 * Math.sin(s * .021) + .1 * Math.sin(s * .057 + 1.3) + .04 * Math.sin(s * .13 + .4));
    x.strokeStyle = '#17181a'; x.lineWidth = 1.4; x.strokeRect(L, T - 10, R - L, B - T + 20);
    x.lineWidth = .6; for (let i = 1; i < 6; i++) { const y = T - 10 + i * (B - T + 20) / 6; x.beginPath(); x.moveTo(L, y); x.lineTo(R, y); x.stroke(); }
    const off = t * v; for (let gx = L - (off % 40) + 40; gx < R; gx += 40) { x.beginPath(); x.moveTo(gx, T - 10); x.lineTo(gx, B + 10); x.stroke(); }
    x.lineWidth = 1.6; x.beginPath(); for (let X = L; X <= px; X += 2) { const y = p(off - (px - X)); X === L ? x.moveTo(X, y) : x.lineTo(X, y); } x.stroke();
    const py = p(off); x.strokeStyle = '#ff5a1f'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(w * .95, h * .88); x.lineTo(px, py); x.stroke();
    x.fillStyle = '#ff5a1f'; x.beginPath(); x.arc(px, py, 3.2, 0, Math.PI * 2); x.fill(); x.beginPath(); x.arc(w * .95, h * .88, 4.5, 0, Math.PI * 2); x.fill(); },
};
// (fallbacks by kind, for days whose art has no picture of its own)
window.ART_FALL = { pick: 'magnet', technique: 'spring', view: 'spiral', wild: 'kirigami' };
