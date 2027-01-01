// The board's own column: the four hours, and how to look closer (only when the piece is open in the lab's popup)
const host = window.parent !== window && parent.LabHost && parent.LabHost.panel(window);
if (host) {
  document.body.classList.add('hosted');
  const N = ['Dusk', 'Midnight', 'Dawn', 'Noon'], g = LabUI.group(host, 'Time of day', { open: true, key: 'four-faces-time' });
  const go = i => { const m = document.documentElement.scrollHeight - innerHeight, calm = matchMedia('(prefers-reduced-motion: reduce)').matches; scrollTo({ top: m * i / 4, behavior: calm ? 'auto' : 'smooth' }); };
  const box = g.body || g, seg = LabUI.seg(box, { label: 'Face', options: N.map(n => [n, n]), value: N[0], onChange: v => { busy = performance.now() + 1400; go(N.indexOf(v)); } });
  LabUI.note(box, matchMedia('(pointer: coarse)').matches ? 'Scroll to turn it. Tap twice to look closer.' : 'Scroll to turn it. Right click to look closer, then drag and use the wheel. Esc steps back.');
  let busy = 0, now = 0;
  const t = setInterval(() => { if (!window.__doba || performance.now() < busy) return; const i = Math.round(window.__doba.t) % 4; if (i !== now) { now = i; seg.set(N[i]); } }, 150);
  addEventListener('pagehide', () => clearInterval(t));
}
