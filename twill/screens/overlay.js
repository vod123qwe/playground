// Overlay „Pokaż Twill”: pokazuje, które elementy strony są komponentami Twilla, a które modułami lokalnymi projektu.
// Dołączenie do dowolnego projektu: po skryptach DS wstaw <script src="../overlay.js"></script>. Włączanie: przełącznik w rogu albo ?twill w adresie.
// Moduł lokalny oznacz atrybutem data-local="Nazwa". Czego overlay nie ma oznaczać (np. własny przełącznik), dostaje data-tw-skip.
// Działa na osobnej warstwie (position: fixed, pointer-events: none), więc nie zmienia układu strony ani kliknięć.
(function () {
  if (window.TwillOverlay) return;
  const D = window.DSC, ME = document.currentScript, BASE = ME.src.replace(/[^/?]*(\?.*)?$/, ''), VER = (ME.src.match(/\?.*$/) || [''])[0];
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = BASE + 'overlay.css' + VER; document.head.append(link);

  // ---------- mapa: główna klasa korzenia komponentu ds-* => nazwa z DSC.components ----------
  // Wartość może być funkcją (el) => nazwa albo null, gdy tę samą klasę nosi kilka komponentów albo część wnętrza.
  const inside = (el, sel) => !!(el.parentElement && el.parentElement.closest(sel));
  const field = (el) => {
    if (el.parentElement && el.parentElement.classList.contains('ds-pass')) return null;
    if (el.querySelector('.ds-field__area')) return 'Text area';
    if (el.querySelector('.ds-multi')) return 'Multi select';
    if (el.querySelector('.ds-phone')) return 'Phone field';
    if (el.hasAttribute('data-combo')) return 'Combobox';
    if (el.querySelector('.ds-select__lead .ds-flag')) return 'Country field';
    if (el.querySelector('.ds-select')) return 'Select';
    return 'Text field';
  };
  const toggle = (el) => (el.querySelector('.ds-switch') ? 'Switch' : el.querySelector('.ds-check') ? 'Checkbox' : el.querySelector('.ds-radio') ? 'Radio' : null);
  const surface = (el) => {
    const s = el.closest('.ds-sheet'), k = s && s.dataset.kind;
    return k === 'center' ? 'Dialog' : k === 'sheet' || k === 'full' ? 'Sheet' : 'Side panel';
  };
  const MAP = {
    'ds-btn': 'Button', 'ds-iconbtn': 'Icon button', 'ds-badge': 'Badge', 'ds-count': 'Counter', 'ds-chip': 'Chip', 'ds-sws': 'Color swatch', 'ds-toggle': toggle,
    'ds-range': 'Slider', 'ds-rng': 'Range slider', 'ds-avatar': 'Avatar', 'ds-skel': 'Skeleton', 'ds-divider': 'Divider', 'ds-prog': 'Progress', 'ds-load': 'Loader',
    'ds-tip': 'Tooltip', 'ds-tile': 'Tile', 'ds-tiles': 'Tile picker', 'ds-field': field, 'ds-pass': 'Password field', 'ds-code': 'Code input', 'ds-menu': 'Menu',
    'ds-pop': 'Popover', 'ds-seg': 'Segmented control', 'ds-steps': 'Steps', 'ds-step': 'Number stepper', 'ds-tabs': 'Tabs', 'ds-snack': 'Snackbar', 'ds-link': 'Link', 'ds-kbd': 'Keyboard key',
    'ds-message': (el) => (inside(el, '.ds-field, .ds-pass, .ds-code, .ds-options, .ds-consent') ? null : 'Alert'), 'ds-ban': 'Banner', 'ds-option': 'Choice card', 'ds-options': 'Choice group',
    'ds-sheet__p': surface, 'ds-date': 'Date picker', 'ds-tab2': 'Table', 'ds-files': 'File list', 'ds-file': 'File item', 'ds-consent': 'Consent list',
    'ds-card': (el) => (el.classList.contains('ds-plan') ? 'Plan card' : 'Card'), 'ds-plans': 'Plan group', 'ds-car': 'Carousel', 'ds-crumbs': 'Breadcrumbs', 'ds-cells': 'Cell list', 'ds-cell': 'Cell',
    'ds-acc': 'Accordion', 'ds-empty': 'Empty state', 'ds-list': 'List item', 'ds-checks': 'Check list', 'ds-price': 'Price', 'ds-upload': 'Upload', 'ds-data': 'Data list',
    'ds-confirm': 'Confirm button', 'ds-stack': 'Avatar group', 'ds-bar': 'Action bar', 'ds-pag': 'Pagination', 'ds-sec': 'Heading', 'ds-pin': 'Comment pin', 'ds-thread': 'Comment thread',
    'ds-search': 'Search field', 'ds-bnav': 'Bottom nav', 'ds-side': 'Sidebar', 'ds-head': 'Page header', 'ds-qs': 'Quick search', 'ds-cmd': 'Command menu'
  };
  // części wnętrza i klasy pomocnicze, które nie są osobnymi komponentami (żeby nie trafiły na listę „niezmapowane”)
  const PARTS = new Set(['ds-roll', 'ds-trail', 'ds-sr', 'ds-reveal', 'ds-flag', 'ds-art', 'ds-fold', 'ds-mid', 'ds-li', 'ds-glabel', 'ds-flower', 'ds-sheet', 'ds-frame', 'ds-demo', 'ds-shell', 'ds-up', 'ds-cal', 'ds-group', 'ds-select', 'ds-multi', 'ds-phone', 'ds-switch', 'ds-check', 'ds-radio', 'ds-fly', 'ds-toasts', 'ds-plan', 'ds-dial', 'ds-area', 'ds-ico', 'ds-tab', 'ds-skel']);

  const info = new Map(), unmapped = new Set();
  let on = false, layer = null, mo = null, dirty = true, raf = 0, lastScan = 0, ptr = null, hot = null;

  const nameOf = (el) => {
    if (el.hasAttribute('data-local')) return { name: el.getAttribute('data-local'), local: true };
    for (const c of el.classList) {
      const m = MAP[c]; if (!m) continue;
      const n = typeof m === 'function' ? m(el) : m;
      if (n) return { name: n, local: false };
    }
    return null;
  };
  const clipsOf = (el) => {
    const out = [];
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if ((s.overflowX !== 'visible' || s.overflowY !== 'visible') && p !== document.body) out.push(p);
      if (out.length >= 4) break;
    }
    return out;
  };

  function scan() {
    dirty = false; lastScan = performance.now();
    const list = document.querySelectorAll('[class*="ds-"], [data-local]'), keep = new Set();
    unmapped.clear();
    for (const el of list) {
      if (el.closest('[data-tw-skip], .rv__bar, .lv, .lv-g, [data-review]') || (layer && layer.contains(el))) continue;
      const n = nameOf(el);
      if (!n) {
        for (const c of el.classList) if (/^ds-[a-z0-9]+$/.test(c) && !MAP[c] && !PARTS.has(c)) unmapped.add(c);
        continue;
      }
      keep.add(el);
      let rec = info.get(el);
      if (!rec) { rec = { el, box: null }; info.set(el, rec); }
      Object.assign(rec, n);
      // zagnieżdżenie liczy tylko komponenty Twilla nad elementem: Twill w module lokalnym jest nadal „na wierzchu”
      let p = el.parentElement; while (p && !(keep.has(p) && !info.get(p).local)) p = p.parentElement;
      rec.depth = p ? info.get(p).depth + 1 : 0; rec.parent = p || null;
      rec.clips = clipsOf(el);
    }
    for (const [el, rec] of info) if (!keep.has(el)) { if (rec.box) rec.box.remove(); info.delete(el); }
  }

  function boxOf(rec) {
    if (rec.box) return rec.box;
    const b = document.createElement('i'), t = document.createElement('b');
    b.className = 'tw-ov__box'; t.className = 'tw-ov__tag'; b.append(t); layer.append(b); rec.box = b; rec.tag = t; rec.shown = '';
    return b;
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    if (dirty && performance.now() - lastScan > 140) scan();
    // najeżdżanie: najgłębszy oznaczony element pod kursorem
    let h = null;
    if (ptr) { let n = document.elementFromPoint(ptr.x, ptr.y); while (n && !info.has(n)) n = n.parentElement; h = n; }
    hot = h;
    const vw = innerWidth, vh = innerHeight, rects = [];
    for (const rec of info.values()) {
      const el = rec.el; let r = el.getBoundingClientRect(), ok = r.width > 1 && r.height > 1 && r.bottom > -40 && r.top < vh + 40 && r.right > -40 && r.left < vw + 40;
      if (ok) {
        let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
        for (const c of rec.clips) { const q = c.getBoundingClientRect(); x0 = Math.max(x0, q.left); y0 = Math.max(y0, q.top); x1 = Math.min(x1, q.right); y1 = Math.min(y1, q.bottom); }
        ok = x1 - x0 > 2 && y1 - y0 > 2 && (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
        r = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
      }
      rects.push([rec, ok ? r : null]);
    }
    for (const [rec, r] of rects) {
      if (!r) { if (rec.box && !rec.box.hidden) rec.box.hidden = true; continue; }
      const b = boxOf(rec), hovered = rec.el === hot;
      if (b.hidden) b.hidden = false;
      b.style.transform = `translate(${r.left}px, ${r.top}px)`; b.style.width = r.width + 'px'; b.style.height = r.height + 'px';
      const kind = rec.local ? 'local' : 'twill', want = (rec.local ? 'lokalne: ' : '') + rec.name;
      if (b.dataset.k !== kind) b.dataset.k = kind;
      const depth = rec.depth > 0 ? 'n' : 't'; if (b.dataset.d !== depth) b.dataset.d = depth;
      if (rec.shown !== want) { rec.tag.textContent = want; rec.shown = want; }
      b.toggleAttribute('data-label', rec.depth === 0 || hovered);
      b.toggleAttribute('data-hot', hovered);
      // etykieta nad ramką, a przy górnej krawędzi ekranu pod jej górnym brzegiem
      b.toggleAttribute('data-in', r.top < 14);
    }
  }

  function start() {
    if (on) return; on = true;
    layer = document.createElement('div'); layer.className = 'tw-ov'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('data-tw-skip', ''); document.body.append(layer);
    document.documentElement.setAttribute('data-twill', '');
    mo = new MutationObserver(() => { dirty = true; }); mo.observe(document.body, { childList: true, subtree: true });
    addEventListener('pointermove', move, { passive: true, capture: true }); addEventListener('pointerleave', leave, { passive: true });
    dirty = true; raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (!on) return; on = false; cancelAnimationFrame(raf); mo && mo.disconnect(); layer && layer.remove(); layer = null; info.clear(); ptr = null; hot = null;
    document.documentElement.removeAttribute('data-twill');
    removeEventListener('pointermove', move, true); removeEventListener('pointerleave', leave);
  }
  const move = (e) => { ptr = { x: e.clientX, y: e.clientY }; };
  const leave = () => { ptr = null; };

  // ---------- adres: ?twill ----------
  const inUrl = () => /(^|[?&])twill(=|&|$)/.test(location.search);
  const writeUrl = (v) => {
    const q = location.search.replace(/^\?/, '').split('&').filter((x) => x && !/^twill(=|$)/.test(x));
    if (v) q.push('twill');
    history.replaceState(history.state, '', location.pathname + (q.length ? '?' + q.join('&') : '') + location.hash);
  };

  // ---------- przełącznik w rogu: Switch z Twilla ----------
  let sw = null;
  function mount() {
    const box = document.createElement('div'); box.className = 'tw-ov__ctl'; box.setAttribute('data-tw-skip', '');
    sw = D.switch({ label: 'Pokaż Twill', checked: inUrl() }); box.append(sw); document.body.append(box);
    sw.input.addEventListener('change', () => { sw.input.checked ? start() : stop(); writeUrl(sw.input.checked); });
    if (inUrl()) start();
  }
  addEventListener('popstate', () => { if (sw && sw.input.checked !== inUrl()) { sw.input.checked = inUrl(); inUrl() ? start() : stop(); } });
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);

  window.TwillOverlay = {
    get isOn() { return on; },
    show: () => { if (sw) { sw.input.checked = true; } start(); writeUrl(true); },
    hide: () => { if (sw) { sw.input.checked = false; } stop(); writeUrl(false); },
    // ile elementów danego komponentu stoi teraz na stronie: { Button: 4, Price: 2, 'lokalne: Galeria': 1 }
    stats: () => { if (!on) return null; scan(); const o = {}; for (const r of info.values()) { const k = (r.local ? 'lokalne: ' : '') + r.name; o[k] = (o[k] || 0) + 1; } return o; },
    // klasy ds-* o wyglądzie korzenia komponentu, których mapa nie zna (do uzupełnienia mapy)
    unmapped: () => [...unmapped]
  };
})();
