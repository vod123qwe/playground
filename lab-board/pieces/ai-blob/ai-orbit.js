/* <ai-orbit>: an assistant orb for the lab. A glass ball holds a few beads of light that run along a trefoil knot, each with a soft trail;
   their colour runs along the knot from cool to warm. States as in ai-blob: default, connecting, listening, thinking, speaking, error, muted;
   every value eases to its target. Attributes: state, colors (a list from the start of the knot), label. Reduced motion
   (prefers-reduced-motion, html[data-motion="reduce"] or the reduce property): one still frame. Drawn on a 2D canvas, paused off screen. */
(() => {
  if (!window.customElements || customElements.get('ai-orbit')) return;
  const DEF_COLORS = ['#9fe7ff', '#19c3d6', '#1f6bff', '#7a8cff', '#c94bff'];   // (the lab's ocean, as Liquid, ending in a violet)
  /* stan → cel: prędkość, liczba widocznych kulek, promień toru, oddech (amplituda), drżenie, jasność, ślad, ciepło (przesunięcie ku czerwieni) */
  const STATES = {
    default:    { speed: .55, count: 5, spread: 1,    breathe: 0,   jitter: 0,    glow: .85, trail: .16, warm: 0, alpha: 1,   morph: 1, tumble: 0 },
    connecting: { speed: 1.3, count: 3, spread: .8,   breathe: 0,   jitter: 0,    glow: .9,  trail: .2,  warm: 0, alpha: 1,   morph: 1.6, tumble: .45 },
    listening:  { speed: .4,  count: 5, spread: 1.06, breathe: .05, jitter: 0,    glow: 1.05, trail: .14, warm: 0, alpha: 1,  morph: .8, tumble: 0 },
    thinking:   { speed: 1.8, count: 6, spread: .94,  breathe: 0,   jitter: 0,    glow: 1.2, trail: .26, warm: 0, alpha: 1,   morph: 2.2, tumble: 1 },
    speaking:   { speed: .95, count: 5, spread: 1,    breathe: .1,  jitter: 0,    glow: 1.1, trail: .18, warm: 0, alpha: 1,   morph: 1.4, tumble: .15 },
    error:      { speed: .3,  count: 3, spread: .96,  breathe: 0,   jitter: .03,  glow: .95, trail: .12, warm: 1, alpha: 1,   morph: .6, tumble: 0 },
    muted:      { speed: .1,  count: 3, spread: .9,   breathe: 0,   jitter: 0,    glow: .5,  trail: .1,  warm: 0, alpha: .6,  morph: .3, tumble: 0 },
  };
  const KEYS = Object.keys(STATES.default), MAXN = 6;
  const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c.trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mixC = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t));
  const rgb = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  /* the path: a trefoil knot in 3D, scaled to [-1, 1] */
  const RAW = (() => { const out = []; for (let i = 0; i < 360; i++) { const t = i / 360 * Math.PI * 2; out.push([Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -.55 * Math.sin(3 * t)]); } return out; })();
  const NORM = (() => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; RAW.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, s = 2 / Math.max(x1 - x0, y1 - y0); return RAW.map(([x, y, z]) => [(x - cx) * s, (y - cy) * s, z * s]); })();
  const at = u => { const f = ((u % 1) + 1) % 1 * NORM.length, i = Math.floor(f), k = f - i, a = NORM[i], b = NORM[(i + 1) % NORM.length]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  const reducedPref = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.dataset.motion === 'reduce';

  class AiOrbit extends HTMLElement {
    static get observedAttributes() { return ['state', 'colors', 'label']; }
    constructor() {
      super();
      this._p = Object.assign({}, STATES.default); this._t = 0; this._u = 0; this._raf = 0; this._last = 0; this._visible = true; this.reduce = false;
      this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:block;position:relative;width:100%;height:100%;contain:strict}canvas{position:absolute;inset:0;width:100%;height:100%}</style><canvas part="canvas"></canvas>';
      this._cv = this.shadowRoot.querySelector('canvas'); this._ctx = this._cv.getContext('2d'); this._trail = document.createElement('canvas'); this._tctx = this._trail.getContext('2d');
      this._colors = DEF_COLORS.map(hex);
    }
    connectedCallback() {
      this.setAttribute('role', 'img'); if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', this.getAttribute('label') || 'AI assistant');
      this._ro = new ResizeObserver(() => this._size()); this._ro.observe(this);
      this._io = new IntersectionObserver(es => { this._visible = es.some(e => e.isIntersecting); this._kick(); }); this._io.observe(this);
      this._vis = () => this._kick(); document.addEventListener('visibilitychange', this._vis);
      this._size(); this._kick();
    }
    disconnectedCallback() { cancelAnimationFrame(this._raf); this._raf = 0; if (this._ro) this._ro.disconnect(); if (this._io) this._io.disconnect(); document.removeEventListener('visibilitychange', this._vis); }
    attributeChangedCallback(n, o, v) {
      if (n === 'colors') { const c = String(v || '').split(/[\s,]+/).map(hex).filter(Boolean); this._colors = c.length >= 2 ? c.concat(c.length < 5 ? [hex('#c94bff')] : []) : DEF_COLORS.map(hex); }
      if (n === 'label') this.setAttribute('aria-label', v || 'AI assistant');
      this._kick();
    }
    _size() {
      const r = this.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
      if (this._cv.width !== w || this._cv.height !== h) { this._cv.width = this._trail.width = w; this._cv.height = this._trail.height = h; this._still = false; }
      this._kick();
    }
    _kick() {
      const run = this._visible !== false && !document.hidden && this.isConnected;
      if (!run) { cancelAnimationFrame(this._raf); this._raf = 0; return; }
      if (!this._raf) { this._last = performance.now(); this._raf = requestAnimationFrame(t => this._frame(t)); }
    }
    _frame(now) {
      this._raf = 0; const still = this.reduce || reducedPref(), dt = Math.min(.05, (now - this._last) / 1000); this._last = now;
      const goal = STATES[this.getAttribute('state')] || STATES.default, k = still ? 1 : 1 - Math.pow(.02, dt);   /* płynne dojście do celu stanu */
      KEYS.forEach(key => { this._p[key] += (goal[key] - this._p[key]) * k; });
      if (!still) { this._t += dt; this._u += dt * this._p.speed * .16; this._m = (this._m || 0) + dt * this._p.morph;
        const T = this._p.tumble, TAU = Math.PI * 2;   /* myślenie: tor koziołkuje w 3D; po nim wraca do najbliższego spokojnego ustawienia */
        this._ya = (this._ya || 0) + dt * T * 1.5; this._pa = (this._pa || 0) + dt * T * 1.05;
        this._ya += (Math.round(this._ya / TAU) * TAU - this._ya) * Math.min(1, dt * 1.4 * (1 - T));
        this._v = (this._v || 0) - dt * this._p.speed * .16 * 2 * T; }   /* co druga smuga zawraca: energia miesza się w różnych kierunkach */
      this._draw(still);
      if (still) return;   /* ograniczony ruch: jedna klatka, kolejna dopiero po zmianie rozmiaru, stanu albo widoczności */
      this._raf = requestAnimationFrame(t => this._frame(t));
    }
    _col(u) {   /* the colour along the knot, cool to warm; error leans it toward red */
      const c = this._colors, f = (((u % 1) + 1) % 1) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(f)), base = mixC(c[i], c[i + 1], f - i);
      return this._p.warm > .01 ? mixC(base, [255, 59, 74], this._p.warm * .75) : base;
    }
    _draw(still) {
      /* the ball: a full, slowly flowing gradient; inside it streaks of light run along the knot (a bright head, a coloured tail); a glass glint on top */
      /* Jarek 23.11 (2): miękka krawędź kuli (wtapia się, bez ostrego obrysu), gradient wyraźnie wiruje jak w blobie, smugi odrobinę mocniejsze z poświatą */
      const ctx = this._ctx, W = this._cv.width, H = this._cv.height, R = Math.min(W, H) / 2, cx = W / 2, cy = H / 2, P = this._p, m = this._m || 0;
      ctx.clearRect(0, 0, W, H);
      if (R < 2) return;
      const C = this._colors, cl = C[C.length - 1], warm = c => P.warm > .01 ? mixC(c, [255, 52, 70], P.warm * .7) : c;
      ctx.save();
      /* the base: a deep tone of the palette; the bright centre drifts slowly */
      const bx = cx + Math.cos(m * .4) * R * .18, by = cy - R * .15 + Math.sin(m * .33) * R * .15;
      let g = ctx.createRadialGradient(bx, by, R * .1, cx, cy, R);
      g.addColorStop(0, rgb(warm(mixC(C[2], C[3], .6)), 1)); g.addColorStop(1, rgb(warm(mixC(C[2], [6, 18, 52], .25)), 1));
      ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      /* przelewające się plamy koloru (turkus, niebieski, róż, fiolet): wirują wokół środka i zmieniają wielkość, mieszanie „screen” */
      ctx.globalCompositeOperation = 'screen';
      const spots = [[C[0], .82, 1, 0], [C[1], .72, -.8, 1.7], [cl, .64, .9, 3.4], [C[3], .62, -.7, 5.1]], sw = m * .22;
      spots.forEach(([c, a, w, ph], k) => { const ang = m * .62 * w + ph + sw, x = cx + Math.cos(ang) * R * (.42 + .1 * Math.sin(m * .7 + k)), y = cy + Math.sin(ang * 1.3 + k) * R * .46, rr = R * (.66 + .18 * Math.sin(m * .8 + k * 1.9));
        const sg = ctx.createRadialGradient(x, y, 0, x, y, rr); sg.addColorStop(0, rgb(warm(c), a * P.alpha)); sg.addColorStop(1, rgb(warm(c), 0));
        ctx.fillStyle = sg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2); });
      ctx.globalCompositeOperation = 'source-over';
      /* the knot and the streaks */
      const yaw = still ? .35 : Math.sin(this._t * .21) * .55 + (this._ya || 0), pitch = .22 + Math.sin(this._t * .17) * .07 + Math.sin(this._pa || 0) * 1.1 * P.tumble, cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sc = R * .6 * P.spread * (1 + P.breathe * Math.sin(this._t * 5.2));
      const proj = ([x, y, z]) => { let X = x * cyw - z * syw, Z = x * syw + z * cyw, Y = y * cp - Z * sp; Z = y * sp + Z * cp; const f = 1 / (1 + Z * .28); return [cx + X * sc * f, cy + Y * sc * f, Z]; };
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      /* a thin, faintly glowing thread along the knot */
      ctx.lineWidth = Math.max(.6, R * .02);
      for (let i = 0; i < 90; i++) { const a = proj(at(i / 90)), b = proj(at((i + 1) / 90)); ctx.strokeStyle = rgb(warm(this._col(i / 90)), .13 * P.glow * P.alpha); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      const n = Math.max(1, P.count), seg = 22, lw = Math.max(1, R * .085);
      for (let s2 = 0; s2 < MAXN; s2++) { const vis = Math.max(0, Math.min(1, P.count - s2)); if (vis <= .02) continue;
        const dir = s2 % 2 && (this._v || 0) ? 1 : 0, head = this._u + s2 / n + (dir ? this._v : 0), tail = P.trail * (dir && P.tumble > .5 ? -1 : 1); let prev = null; const pts = [];
        for (let k = 0; k <= seg; k++) { const f = k / seg, u = head - tail * (1 - f), pt = proj(at(u));
          if (P.jitter) { pt[0] += (Math.random() - .5) * R * P.jitter; pt[1] += (Math.random() - .5) * R * P.jitter; }
          if (prev) { const d = (1 - pt[2]) / 2, col = warm(this._col(u));
            ctx.strokeStyle = rgb(col, f * f * (.42 + d * .5) * vis * P.alpha * P.glow); ctx.lineWidth = lw * (.25 + f * .9) * (.75 + d * .4); ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(pt[0], pt[1]); ctx.stroke(); }
          prev = pt; pts.push(pt); }
        /* miękka poświata wzdłuż przedniej części smugi: jedna ścieżka, żeby nie było „koralików” na łączeniach */
        ctx.strokeStyle = rgb(warm(this._col(head)), .12 * vis * P.alpha * P.glow); ctx.lineWidth = lw * 2.4; ctx.beginPath();
        pts.slice(seg >> 1).forEach((q, k) => k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
        /* głowa impulsu: jasny rdzeń z barwną poświatą */
        const d = (1 - prev[2]) / 2, col = warm(this._col(head)), hr = lw * (1.1 + d * .6) * P.glow;
        let hg = ctx.createRadialGradient(prev[0], prev[1], 0, prev[0], prev[1], hr * 2.4); hg.addColorStop(0, rgb(col, .7 * vis * P.alpha)); hg.addColorStop(1, rgb(col, 0));
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(prev[0], prev[1], hr * 2.4, 0, Math.PI * 2); ctx.fill();
        hg = ctx.createRadialGradient(prev[0], prev[1], 0, prev[0], prev[1], hr * .7); hg.addColorStop(0, 'rgba(255,255,255,' + (.95 * vis * P.alpha) + ')'); hg.addColorStop(1, rgb(mixC(col, [255, 255, 255], .5), 0));
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(prev[0], prev[1], hr * .7, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
      /* bryła: ciemniejszy brzeg (objętość kuli) */
      g = ctx.createRadialGradient(cx - R * .15, cy - R * .2, R * .4, cx, cy, R * .95); g.addColorStop(0, 'rgba(20,0,60,0)'); g.addColorStop(1, 'rgba(20,0,60,.2)');
      ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      /* szkło: miękki odblask u góry (bez twardego obrysu) */
      ctx.save(); ctx.translate(cx - R * .3, cy - R * .48); ctx.rotate(-.45); ctx.scale(1, .5);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * .38); g.addColorStop(0, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * .38, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      /* miękka krawędź: maska, która wygasza ostatni pas kuli, wszystko (gradient, smugi, odblask) wtapia się w tło */
      ctx.globalCompositeOperation = 'destination-in';
      g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.8, 'rgba(0,0,0,1)'); g.addColorStop(.9, 'rgba(0,0,0,.72)'); g.addColorStop(.96, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
  customElements.define('ai-orbit', AiOrbit);
})();
