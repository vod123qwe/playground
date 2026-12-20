// Wejście w tryb na żywo z każdej strony Twilla (Jarek 19.12): mały przycisk w lewym dolnym rogu, gdy strona NIE jest na żywo.
// Storybook prowadzi na /live z tym samym miejscem (hash), ekran z screens/ na ten sam adres z ?live. W trybie na żywo przycisku nie ma (tam jest pasek statusu).
(function () {
  if (window.__twillGoLive) return; window.__twillGoLive = true;
  const live = location.pathname === '/live' || new URLSearchParams(location.search).has('live');
  /* tryb na żywo istnieje tylko przy lokalnym serwerze Twilla (tools/serve.mjs); na stronie online przycisku nie ma */
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (live || !local || window.top !== window) return;
  const screen = location.pathname.includes('/screens/');
  const href = () => (screen ? location.pathname + '?live' + location.hash : '/live' + location.hash);
  const a = document.createElement('a');
  a.href = href(); a.setAttribute('aria-label', 'Przejdź do trybu na żywo'); a.setAttribute('data-tw-skip', '');
  a.style.cssText = 'position:fixed;left:20px;bottom:20px;z-index:899;display:inline-flex;align-items:center;gap:var(--space-3);padding:var(--space-3) var(--space-4);border-radius:var(--radius-full);background:var(--c-surface);color:var(--c-text);box-shadow:var(--elev-2);font:var(--fw-medium) var(--t-footnote-size)/var(--t-footnote-lh) var(--font-text);text-decoration:none';
  const dot = document.createElement('i'); dot.style.cssText = 'width:8px;height:8px;border-radius:var(--radius-full);background:var(--c-text-muted)';
  a.append(dot, document.createTextNode('Na żywo'));
  addEventListener('hashchange', () => (a.href = href()));
  /* na ekranach z przełącznikiem „Pokaż Twill” (też w lewym dolnym rogu) przycisk stoi piętro wyżej */
  const put = () => { if (window.TwillOverlay) a.style.bottom = '76px'; document.body.append(a); };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', put) : put();
})();
