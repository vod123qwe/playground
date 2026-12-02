/* Snap handles: one technique, used by the lab's playground and by the pieces themselves (Furniture Configurator).
   Change it here and both get it.

   LabTech.snap.value(raw, step)            the nearest mark on the grid
   LabTech.snap.pulled(raw, step, pull)     where a handle sits while you drag: pulled toward the mark (0 = free, 1 = on the mark)
   LabTech.snap.spring({ stiff, onFrame })  a spring that follows a target: .to(x), .jump(x), .stop()
   LabTech.snap.roller(el)                  a number whose digits roll like a counter: roll('205 cm')
   LabTech.snap.pulse(el)                   a small click on the handle when the value lands on a new mark
   LabTech.snap.DEF                         the house values: 5 cm, pull .6, stiffness 320 */
(function () {
  const T = (window.LabTech = window.LabTech || {});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const DEF = { step: 5, pull: .6, stiff: 320, damp: .72 };
  const value = (raw, step = DEF.step) => Math.round(raw / step) * step;
  const pulled = (raw, step = DEF.step, pull = DEF.pull) => raw + (value(raw, step) - raw) * pull;

  // a spring toward a target; damp under 1 lets it overshoot a little, so it lands instead of stopping
  function spring({ stiff = DEF.stiff, damp = DEF.damp, onFrame, from = 0 } = {}) {
    let x = from, v = 0, target = from, raf = 0, last = 0;
    const s = { stiff, damp };
    function tick(now) {
      const dt = Math.min(.033, (now - last) / 1000); last = now;
      const k = s.stiff, c = 2 * Math.sqrt(k) * s.damp;
      v += ((target - x) * k - v * c) * dt; x += v * dt;
      onFrame && onFrame(x, v);
      raf = Math.abs(target - x) > .005 || Math.abs(v) > .005 ? requestAnimationFrame(tick) : (x = target, onFrame && onFrame(x, 0), 0);
    }
    return Object.assign(s, {
      to(t) { target = t; if (reduce) { x = t; onFrame && onFrame(x, 0); return; } if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } },
      jump(t) { target = x = t; v = 0; onFrame && onFrame(x, 0); },
      get value() { return x; },
      stop() { cancelAnimationFrame(raf); raf = 0; },
    });
  }

  // rolling digits: each digit is a column 0–9 moved by translateY; other characters stay as they are
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const st = document.createElement('style');
    st.textContent = `.lt-roll{display:inline-flex; height:1.15em; line-height:1.15em; overflow:hidden; vertical-align:bottom; font-variant-numeric:tabular-nums}
      .lt-roll .d{display:inline-block; height:1.15em; overflow:hidden}
      .lt-roll .d > span{display:flex; flex-direction:column; transition:transform .55s cubic-bezier(.2,.9,.25,1.12)}
      .lt-roll .d i{display:block; height:1.15em; font-style:normal; text-align:center}
      .lt-roll .c{white-space:pre}
      @media (prefers-reduced-motion:reduce){.lt-roll .d > span{transition:none}}`;
    document.head.appendChild(st);
  }
  function roller(el) {   // the counter lives in its own inner span, so the host keeps its padding and size
    style();
    let shape = null, box = null;
    return text => {
      const s = String(text), sh = s.replace(/\d/g, '0');
      if (sh !== shape) {   // a new layout (more digits, other units): build the columns again, without motion
        el.innerHTML = `<span class="lt-roll" aria-hidden="true">${[...s].map(ch => /\d/.test(ch) ? `<span class="d"><span>${'0123456789'.split('').map(d => `<i>${d}</i>`).join('')}</span></span>` : `<span class="c">${ch}</span>`).join('')}</span>`;
        box = el.firstChild;
        [...s].forEach((ch, k) => { if (/\d/.test(ch)) { const col = box.children[k].firstChild; col.style.transition = 'none'; col.style.transform = `translateY(${-ch * 1.15}em)`; col.offsetWidth; col.style.transition = ''; } });
        shape = sh; el.setAttribute('aria-label', s); return;
      }
      [...s].forEach((ch, k) => { if (/\d/.test(ch)) box.children[k].firstChild.style.transform = `translateY(${-ch * 1.15}em)`; });
      el.setAttribute('aria-label', s);
    };
  }

  // the click: a quick swell and settle, felt more than seen
  function pulse(el, amount = .16) {
    if (reduce || !el.animate) return;
    // grows from where it rests (a held handle is already a little bigger): the style, not the computed scale, which
    // includes a pulse still running; a fast drag crosses marks quicker than 280 ms and the pulses grew on each other
    const base = parseFloat(el.style.scale) || 1;
    if (el._pulse) el._pulse.cancel();
    el._pulse = el.animate([{ scale: base }, { scale: base * (1 + amount), offset: .35 }, { scale: base }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  T.snap = { DEF, value, pulled, spring, roller, pulse };
})();
