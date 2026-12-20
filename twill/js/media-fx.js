/* Twill · Media effect: wspólna warstwa shaderów (WebGL) na zdjęciach (Jarek 21.12: „wspólna warstwa efektów na obrazie”).
   Jedna funkcja rysuje zdjęcia jako gęstą siatkę na płótnie: materiał (cloth, falowanie z cieniem fałd), szkło (glass, załamanie rosnące z prędkością)
   i efekty pod kursorem (ripple, lens, swirl, liquid). Używają jej Showcase (Drift i Liquid) i Media effect na pojedynczym zdjęciu.
   Zdjęcie w DOM zostaje (alt, układ, kliknięcia), tylko przestaje być widoczne, kiedy jego tekstura jest na płótnie.
   Bez WebGL, po utracie kontekstu, przy zdjęciu z obcego serwera bez CORS i przy ograniczonym ruchu wraca zwykłe zdjęcie. */
(function () {
  const D = DSC, { h } = D, C = D.components, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = (d, after) => { const i = C.findIndex((c) => c.id === after); i < 0 ? C.push(d) : C.splice(i + 1, 0, d); };
  const FX = { none: 0, cloth: 1, glass: 2, ripple: 3, lens: 4, swirl: 5, liquid: 6 }, HOVER = ['ripple', 'lens', 'swirl', 'liquid'];
  /* odmiany każdego efektu (Jarek 21.12: „czy mamy różne warianty tych zabiegów”): pierwsza jest domyślna */
  const STYLES = { cloth: ['silk', 'canvas', 'flag'], glass: ['prism', 'water', 'ribbed'], ripple: ['rings', 'wake', 'drop'], lens: ['magnifier', 'fisheye', 'focus'], swirl: ['twist', 'pinch', 'vortex'], liquid: ['flow', 'smear', 'mosaic'] };
  const styleOf = (fx, st) => Math.max(0, (STYLES[fx] || []).indexOf(st));
  /* siatka 28 × 28: tyle wystarcza, żeby fałda materiału była gładka na szerokości karty */
  const SEG = 28;
  const VS = `precision mediump float;
attribute vec2 a_uv;
uniform vec2 u_res, u_org, u_c, u_size;
uniform vec3 u_rot;
uniform float u_persp, u_t, u_vel, u_fx, u_ph, u_amp, u_st, u_bend;
varying vec2 v_uv;
varying float v_sh;
float zAt(vec2 uv) {
  if (u_fx < .5 || u_fx > 1.5) return 0.;
  float m = min(abs(u_vel), 3.) / 3.;
  if (u_st < .5) {
    float idle = sin(uv.x * 3.2 + u_t * 1.3 + u_ph) * .6 + sin(uv.y * 2.4 - u_t * .9 + u_ph * 1.7) * .4;
    float move = sin(uv.x * 4.7 + uv.y * 1.3 - u_t * 3. * sign(u_vel) + u_ph);
    return u_size.y * (.022 * u_amp * idle + .11 * m * move * (.55 + .45 * uv.y));
  }
  if (u_st < 1.5) {
    float idle = sin(uv.x * 1.6 + u_t * .6 + u_ph) * .5 + sin(uv.y * 1.2 + u_t * .45 + u_ph) * .5;
    return u_size.y * (.012 * u_amp * idle + .06 * m * sin(uv.x * 2.2 - u_t * 1.4 * sign(u_vel) + u_ph));
  }
  float w = sin(uv.x * 6. - u_t * 3.2 + u_ph + uv.y * .8) * .7 + sin(uv.x * 11. - u_t * 5. + u_ph * 1.3) * .3;
  return u_size.y * uv.x * (.035 * u_amp + .1 * m) * w;
}
void main() {
  v_uv = a_uv;
  float z = zAt(a_uv), e = .02;
  v_sh = clamp((zAt(a_uv + vec2(e, 0.)) - z) / (e * u_size.x) * 1.4 + (zAt(a_uv + vec2(0., e)) - z) / (e * u_size.y) * .5, -.4, .4);
  vec3 p = vec3((a_uv - .5) * u_size, z) * u_rot.z;
  float cz = cos(u_rot.y), sz = sin(u_rot.y);
  p.xy = vec2(p.x * cz - p.y * sz, p.x * sz + p.y * cz);
  float cy = cos(u_rot.x), sy = sin(u_rot.x);
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  vec2 w = u_c + p.xy;
  float bt = clamp((w.x - u_org.x) / (u_res.x * .5), -1.4, 1.4), b2 = bt * bt * u_bend;
  p.z -= b2 * abs(bt) * u_res.x * .3;
  w.x = u_org.x + (w.x - u_org.x) * (1. - .1 * b2);
  v_sh -= b2 * .22;
  vec2 s = u_org + (w - u_org) * (u_persp / max(1., u_persp - p.z));
  gl_Position = vec4(s.x / u_res.x * 2. - 1., 1. - s.y / u_res.y * 2., 0., 1.);
}`;
  const FS = `precision mediump float;
uniform sampler2D u_tex;
uniform vec4 u_cov;
uniform vec2 u_size, u_ptr, u_ptr2;
uniform vec3 u_rot;
uniform float u_rad, u_op, u_fx, u_t, u_vel, u_hov, u_k, u_dpr, u_st, u_drop;
varying vec2 v_uv;
varying float v_sh;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
vec3 tx(vec2 uv) { return texture2D(u_tex, clamp(uv, 0., 1.) * u_cov.xy + u_cov.zw).rgb; }
void main() {
  vec2 uv = v_uv, a = vec2(u_size.x / u_size.y, 1.), dv = (uv - u_ptr) * a;
  float d = length(dv), ca = 0., blur = 0., smear = 0.;
  if (u_fx > 1.5 && u_fx < 2.5) {
    float k = min(abs(u_vel), 3.) / 3.;
    if (u_st < .5) {
      vec2 q = uv * vec2(2.4, 4.) + vec2(u_t * .35, -u_t * .25);
      uv += (vec2(noise(q), noise(q + 17.3)) - .5) * .11 * k;
      ca = .01 * k;
    } else if (u_st < 1.5) {
      vec2 q = uv * vec2(1.4, 2.) + vec2(u_t * .25, u_t * .2);
      uv += (vec2(noise(q), noise(q + 9.1)) - .5) * .18 * k;
    } else {
      float c = (floor(uv.x * 18.) + .5) / 18.;
      uv.x = c + (uv.x - c) * (1. + 2.5 * k);
      ca = .004 * k;
    }
  } else if (u_fx > 5.5) {
    float k = u_hov * (.45 + .55 * min(abs(u_vel), 1.)) * u_k;
    if (u_st < .5) {
      vec2 q = uv * vec2(2.4, 4.) + vec2(u_t * .35, -u_t * .25);
      uv += (vec2(noise(q), noise(q + 17.3)) - .5) * .11 * k;
      ca = .01 * k;
    } else if (u_st < 1.5) {
      smear = smoothstep(.6, 0., d) * k;
    } else {
      float m = smoothstep(.5, 0., d) * u_hov * u_k, c = mix(200., 14., min(m, 1.));
      uv = (floor(uv * a * c) + .5) / (a * c);
    }
  } else if (u_fx > 2.5 && u_fx < 3.5) {
    if (u_st < .5) {
      float fall = smoothstep(.6, 0., d) * u_hov * u_k;
      uv -= dv / max(d, 1e-4) / a * sin(d * 46. - u_t * 7.) * .012 * fall;
      ca = .003 * fall;
    } else if (u_st < 1.5) {
      vec2 pa = (uv - u_ptr2) * a, ba = (u_ptr - u_ptr2) * a;
      vec2 dd = pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0., 1.);
      float ds = length(dd), fall = smoothstep(.3, 0., ds) * u_hov * u_k * min(1., length(ba) * 10. + .2);
      uv -= dd / max(ds, 1e-4) / a * sin(ds * 70. - u_t * 9.) * .013 * fall;
      ca = .003 * fall;
    } else {
      float ring = exp(-pow((d - u_drop * .55) / .05, 2.)) * exp(-u_drop * 1.6) * u_k * (.3 + .7 * u_hov);
      uv -= dv / max(d, 1e-4) / a * ring * .03;
      ca = .004 * ring;
    }
  } else if (u_fx > 3.5 && u_fx < 4.5) {
    if (u_st < .5) {
      float r = .3 * (.8 + .2 * u_k), m = smoothstep(r, r * .55, d) * u_hov;
      uv = u_ptr + (uv - u_ptr) * (1. - .45 * min(u_k, 1.6) * m);
      ca = .005 * m;
    } else if (u_st < 1.5) {
      float m = u_hov * u_k * exp(-d * d * 3.);
      uv = u_ptr + (uv - u_ptr) * (1. - .32 * m);
    } else {
      blur = smoothstep(.1, .45, d) * u_hov * .012 * u_k;
    }
  } else if (u_fx > 4.5 && u_fx < 5.5) {
    float m = pow(max(0., 1. - d / .45), 2.) * u_hov * u_k;
    if (u_st < .5) {
      float an = m * 2.2, c = cos(an), s = sin(an);
      uv = u_ptr + vec2(dv.x * c - dv.y * s, dv.x * s + dv.y * c) / a;
    } else if (u_st < 1.5) {
      uv = u_ptr + dv / a * (1. + 1.1 * m);
    } else {
      float an = m * 3.2, c = cos(an), s = sin(an);
      uv = u_ptr + vec2(dv.x * c - dv.y * s, dv.x * s + dv.y * c) / a * (1. + .35 * m);
    }
  }
  vec3 col;
  if (blur > 0.) {
    col = tx(uv) * .2;
    for (int i = 0; i < 8; i++) { float an = float(i) * .7854; col += tx(uv + vec2(cos(an), sin(an)) / a * blur) * .1; }
  } else if (smear > 0.) {
    vec2 dir = (u_ptr - u_ptr2) * 1.6;
    col = vec3(0.);
    for (int i = 0; i < 6; i++) col += tx(uv - dir * smear * float(i) / 5.) / 6.;
  } else {
    col = ca > 0. ? vec3(tx(uv + vec2(ca, 0.)).r, tx(uv).g, tx(uv - vec2(ca, 0.)).b) : tx(uv);
  }
  col *= 1. + (v_sh > 0. ? v_sh * .45 : v_sh);
  vec2 hb = u_size * u_rot.z * .5, px = (v_uv - .5) * u_size * u_rot.z, qq = abs(px) - hb + u_rad * u_rot.z;
  float sd = length(max(qq, 0.)) + min(max(qq.x, qq.y), 0.) - u_rad * u_rot.z, al = clamp(.5 - sd * u_dpr, 0., 1.) * u_op;
  gl_FragColor = vec4(col * al, al);
}`;
  const UNI = ['u_res', 'u_org', 'u_c', 'u_size', 'u_rot', 'u_persp', 'u_t', 'u_vel', 'u_fx', 'u_ph', 'u_amp', 'u_cov', 'u_rad', 'u_op', 'u_hov', 'u_ptr', 'u_k', 'u_dpr', 'u_st', 'u_ptr2', 'u_drop', 'u_bend'];

  let can;
  const supported = () => { if (can === undefined) { try { const g = document.createElement('canvas').getContext('webgl'); can = !!g; const x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (_) { can = false; } } return can; };
  /* przeglądarka trzyma kilkanaście kontekstów WebGL naraz: przed nowym zwalniamy te, których host zniknął ze strony */
  const live = new Set();

  // layer(host, { before, onLost }): płótno na całym hoście. draw(list, { t, persp, org }) rysuje listę zdjęć i zwraca zbiór <img>, które są już na płótnie.
  // element listy: { img, cx, cy (środek w px hosta), w, h, s (skala), ry, rz (radiany), op, rad (promień rogu w px), fx: 'cloth' | 'glass' | 'ripple' | 'lens' | 'swirl' | 'liquid', style (odmiana z STYLES), bend (0–1: zawinięcie na krawędziach płótna, jak na walcu), vel, ph (faza), amp, hov (0–1), ptr ([u, v]), ptr2 (kursor z dłuższym opóźnieniem), drop (s od kliknięcia), k (siła) }
  function layer(host, o = {}) {
    for (const L of live) if (!L.host.isConnected) L.destroy();
    const cv = h('canvas', { class: 'ds-mfx', 'aria-hidden': 'true' });
    const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    try { gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); } catch (e) { console.warn('Twill: Media effect bez shadera', e); return null; }
    gl.useProgram(pr);
    const uv = [], ix = [];
    for (let y = 0; y <= SEG; y++) for (let x = 0; x <= SEG; x++) uv.push(x / SEG, y / SEG);
    for (let y = 0; y < SEG; y++) for (let x = 0; x < SEG; x++) { const a = y * (SEG + 1) + x, c = a + SEG + 1; ix.push(a, a + 1, c, a + 1, c + 1, c); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(pr, 'a_uv'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries(UNI.map((k) => [k, gl.getUniformLocation(pr, k)]));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const tex = new Map(); let lost = false, dead = false, dpr = 0, CW = 0, CH = 0;
    const texOf = (img) => {
      if (!img || !img.complete || !img.naturalWidth) return null;
      const src = img.currentSrc || img.src; let e = tex.get(img); if (e && e.src === src) return e.bad ? null : e;
      const t = e ? e.t : gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); e = { t, src, w: img.naturalWidth, h: img.naturalHeight }; }
      catch (_) {
        /* zdjęcie z obcego serwera bez CORS: tekstury nie wolno odczytać, więc to zdjęcie zostaje zwykłe */
        e = { t, src, bad: true };
      }
      tex.set(img, e); return e.bad ? null : e;
    };
    const L = { host, canvas: cv,
      get ok() { return !lost; },
      draw(list, g = {}) {
        const ok = new Set(); if (lost) return ok;
        const w = host.clientWidth, hh = host.clientHeight, r = Math.min(2, devicePixelRatio || 1);
        if (w !== CW || hh !== CH || r !== dpr) { CW = w; CH = hh; dpr = r; cv.width = Math.max(1, Math.round(w * r)); cv.height = Math.max(1, Math.round(hh * r)); }
        gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.u_res, CW, CH); gl.uniform2f(U.u_org, g.org ? g.org[0] : CW / 2, g.org ? g.org[1] : CH / 2); gl.uniform1f(U.u_persp, g.persp || 1e5); gl.uniform1f(U.u_t, g.t || 0); gl.uniform1f(U.u_dpr, r);
        for (const q of list) {
          const e = texOf(q.img); if (!e) continue; ok.add(q.img); gl.bindTexture(gl.TEXTURE_2D, e.t);
          const sc = Math.max(q.w / e.w, q.h / e.h), sx = q.w / (e.w * sc), sy = q.h / (e.h * sc);
          gl.uniform4f(U.u_cov, sx, sy, (1 - sx) / 2, (1 - sy) / 2); gl.uniform2f(U.u_c, q.cx, q.cy); gl.uniform2f(U.u_size, q.w, q.h); gl.uniform3f(U.u_rot, q.ry || 0, q.rz || 0, q.s ?? 1);
          gl.uniform1f(U.u_vel, q.vel || 0); gl.uniform1f(U.u_fx, FX[q.fx] || 0); gl.uniform1f(U.u_ph, q.ph || 0); gl.uniform1f(U.u_amp, q.amp ?? 1); gl.uniform1f(U.u_rad, q.rad || 0); gl.uniform1f(U.u_op, q.op ?? 1);
          gl.uniform1f(U.u_hov, q.hov || 0); gl.uniform2f(U.u_ptr, q.ptr ? q.ptr[0] : 0.5, q.ptr ? q.ptr[1] : 0.5); gl.uniform1f(U.u_k, q.k || 1); gl.uniform1f(U.u_st, styleOf(q.fx, q.style)); gl.uniform2f(U.u_ptr2, q.ptr2 ? q.ptr2[0] : 0.5, q.ptr2 ? q.ptr2[1] : 0.5); gl.uniform1f(U.u_drop, q.drop ?? 9); gl.uniform1f(U.u_bend, q.bend || 0);
          gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
        }
        return ok;
      },
      destroy() { if (dead) return; dead = true; lost = true; live.delete(L); tex.forEach((e) => gl.deleteTexture(e.t)); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); cv.remove(); } };
    cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); lost = true; if (!dead && o.onLost) o.onLost(); });
    host.insertBefore(cv, o.before || null); live.add(L); return L;
  }
  D.mediaFx = { supported, layer, STYLES };

  // ---------- Media effect: pojedyncze zdjęcie z efektem pod kursorem ----------
  // o: { src, alt | decorative, ratio, radius, effect: 'ripple' | 'lens' | 'swirl' | 'liquid', style (odmiana efektu, np. 'wake', 'fisheye', 'pinch', 'mosaic'), strength: 'subtle' | 'bold' }
  // Płótno powstaje przy najechaniu i znika, kiedy efekt wygaśnie, więc galeria z wieloma zdjęciami trzyma najwyżej jeden kontekst WebGL naraz.
  function mediaEffect(o = {}) {
    const fx = HOVER.includes(o.effect) ? o.effect : 'ripple', k = o.strength === 'bold' ? 1.8 : 1, style = STYLES[fx].includes(o.style) ? o.style : STYLES[fx][0];
    const img = D.image({ src: o.src, alt: o.alt, decorative: o.decorative, ratio: o.ratio || '4:3', radius: o.radius, badge: o.badge });
    const root = h('div', { class: 'ds-mfx-img', 'data-effect': fx, 'data-style': style, 'data-strength': k > 1 ? 'bold' : 'subtle' }, img), box = img.querySelector('.ds-img__box'), pic = img.querySelector('img');
    let L = null, hov = 0, want = 0, ptr = [0.5, 0.5], sm = [0.5, 0.5], sm2 = [0.5, 0.5], spd = 0, raf = 0, last = 0, lastP = null, dropAt = 0;
    /* kursor i siła efektu dochodzą wykładniczo (stała 8 na sekundę), więc efekt narasta i gaśnie miękko, bez osobnej krzywej */
    /* ślad (wake, smear) idzie za kursorem wolniej, stała 3 na sekundę: odcinek między nimi to kierunek i długość ruchu */
    const RATE = 8, TRAIL = 3;
    const off = () => { if (L) L.destroy(); L = null; img.removeAttribute('data-mfx'); };
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016), f = 1 - Math.exp(-RATE * dt); last = now;
      hov += (want - hov) * f; const f2 = 1 - Math.exp(-TRAIL * dt); sm = [sm[0] + (ptr[0] - sm[0]) * f, sm[1] + (ptr[1] - sm[1]) * f]; sm2 = [sm2[0] + (ptr[0] - sm2[0]) * f2, sm2[1] + (ptr[1] - sm2[1]) * f2]; spd *= 1 - f;
      if (!L || !root.isConnected) { off(); raf = 0; return; }
      const ok = L.draw([{ img: pic, cx: box.clientWidth / 2, cy: box.clientHeight / 2, w: box.clientWidth, h: box.clientHeight, fx, style, hov, ptr: sm, ptr2: sm2, drop: (now - dropAt) / 1000, vel: spd, k }], { t: now / 1000 });
      img.toggleAttribute('data-mfx', ok.has(pic));
      if (want === 0 && hov < 0.004) { off(); raf = 0; return; }
      raf = requestAnimationFrame(tick);
    };
    const at = (e) => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) / Math.max(1, r.width), (e.clientY - r.top) / Math.max(1, r.height)]; };
    const on = (e) => { if (calm() || !supported()) return; if (!L) { L = layer(box, { before: box.querySelector('.ds-img__badge'), onLost: off }); if (!L) return; } ptr = at(e); if (!raf) { sm = ptr.slice(); sm2 = ptr.slice(); dropAt = last = performance.now(); raf = requestAnimationFrame(tick); } want = 1; };
    root.addEventListener('pointerenter', on);
    root.addEventListener('pointermove', (e) => { if (!L) return on(e); const p = at(e); if (lastP) spd = Math.min(1, spd + Math.hypot(p[0] - lastP[0], p[1] - lastP[1]) * 6); lastP = p; ptr = p; });
    root.addEventListener('pointerleave', () => { want = 0; lastP = null; });
    root.addEventListener('pointerdown', (e) => { on(e); dropAt = performance.now(); });
    root.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') { want = 0; lastP = null; } });
    return root;
  }
  D.mediaEffect = mediaEffect;

  // ---------- dokumentacja ----------
  const NAMES = { ripple: 'Ripple: fale rozchodzą się od kursora', lens: 'Lens: soczewka powiększa miejsce pod kursorem', swirl: 'Swirl: obraz skręca się wokół kursora', liquid: 'Liquid: obraz płynie, mocniej przy szybkim ruchu' };
  const SN = { rings: 'kręgi od kursora', wake: 'fala za kursorem, jak ślad łodzi', drop: 'kropla: krąg z miejsca wejścia i kliknięcia', magnifier: 'lupa pod kursorem', fisheye: 'rybie oko na całym zdjęciu', focus: 'ostro pod kursorem, reszta rozmyta', twist: 'wir wokół kursora', pinch: 'obraz ściąga się do kursora', vortex: 'wir, który wciąga', flow: 'obraz płynie', smear: 'smuga w kierunku ruchu', mosaic: 'mozaika rośnie pod kursorem' };
  /* przykłady na wzorach z liniami (paski, kafle): na płaskich plamach zabieg ledwo widać */
  const SHARP = [0, 3, 4, 7, 8, 10];
  const pic = (i, p = {}) => { i = SHARP[i % SHARP.length]; const m = D.mediaItems(i + 1)[i]; return mediaEffect({ src: m.src, alt: m.alt, ratio: p.ratio || '3:2', effect: p.effect, style: p.style, strength: p.strength }); };
  const styleProp = (fx) => ({ key: fx + 'Style', label: 'Style', type: 'seg', options: STYLES[fx], def: STYLES[fx][0], g: 'variant', when: (v) => v.effect === fx });
  const styleIn = (p) => p[(p.effect || 'ripple') + 'Style'];
  const one = (el, w) => D.fill(h('div', { class: 'ds-mfx-demo' }, el), w || 2);
  const grid = (...els) => h('div', { class: 'ds-mfx-grid' }, ...els);
  def({ id: 'media-effect', name: 'Media effect', level: 'Molecules', group: 'Treść i dane', uses: ['image'], summary: 'Zdjęcie, które reaguje na kursor efektem shadera: fale, soczewka, wir albo płynięcie. Ta sama warstwa WebGL daje Showcase prawdziwe falowanie materiału (Drift) i szkło (Liquid). Ozdoba strony pokazowej, nie treść: zdjęcie w DOM zostaje z altem.',
    props: [{ key: 'effect', label: 'Effect', type: 'seg', options: HOVER, def: 'ripple', g: 'variant' }, ...HOVER.map(styleProp),
      { key: 'ratio', label: 'Ratio', type: 'seg', options: ['1:1', '3:2', '16:9'], def: '3:2', g: 'variant' },
      { key: 'strength', label: 'Strength', type: 'seg', options: ['subtle', 'bold'], def: 'subtle', g: 'behavior' }],
    render: (p) => ({ el: one(pic(0, { ...p, style: styleIn(p) })), code: `DSC.mediaEffect({\n  src: 'zdjecie.jpg',\n  alt: 'Koralowe pasy ze strzałkami',\n  effect: '${p.effect}',${styleIn(p) && styleIn(p) !== STYLES[p.effect][0] ? `\n  style: '${styleIn(p)}',` : ''}${p.ratio !== '4:3' ? `\n  ratio: '${p.ratio}',` : ''}${p.strength !== 'subtle' ? `\n  strength: '${p.strength}',` : ''}\n})` }),
    states: () => [['Cztery efekty: najedź kursorem na każde zdjęcie', grid(...HOVER.map((e, i) => h('figure', { class: 'ds-mfx-grid__i' }, pic(i, { effect: e, ratio: '1:1' }), h('figcaption', {}, NAMES[e]))))],
      ...HOVER.map((e, j) => [`${e[0].toUpperCase() + e.slice(1)}: trzy odmiany (Style)`, grid(...STYLES[e].map((st, i) => h('figure', { class: 'ds-mfx-grid__i' }, pic(j * 3 + i, { effect: e, style: st, ratio: '1:1' }), h('figcaption', {}, h('b', {}, st), ' ', SN[st]))))]),
      ['Bold: ten sam efekt, mocniej', one(pic(4, { effect: 'swirl', strength: 'bold' }))]],
    anatomy: { parts: ['Image (master): układ, alt, szkielet i stan błędu bez zmian', 'Płótno shadera na zdjęciu: powstaje przy najechaniu, znika, kiedy efekt wygaśnie', 'Effect i Style: rodzaj zabiegu i jego odmiana (po trzy na efekt)', 'Siatka 28 × 28 z teksturą zdjęcia, przyciętą jak object-fit: cover', 'Plakietka Image zostaje nad płótnem'], fig: () => one(pic(1, { effect: 'lens' })) },
    guide: ['Który efekt', ['', 'Kiedy'], [['Ripple', 'Spokojny, pasuje prawie wszędzie: woda, tkanina, produkt.'], ['Lens', 'Szczegół ma znaczenie: faktura, druk, materiał z bliska.'], ['Swirl', 'Zabawowy akcent na stronie kampanii; nie na liście produktów.'], ['Liquid', 'Ruch jest przekazem: muzyka, sztuka, portfolio.']],
      'Media effect czy Image', ['', 'Kiedy'], [['Media effect', 'Pojedyncze zdjęcie na stronie pokazowej, które ma zaprosić do zabawy.'], ['Image', 'Zdjęcie w treści, na karcie, w galerii produktu. Domyślny wybór.']]],
    behaviour: ['Efekt narasta przy najechaniu i miękko gaśnie po zjechaniu kursora; środek efektu idzie za kursorem z lekkim opóźnieniem.', 'Każdy efekt ma trzy odmiany (Style). Ripple: rings, wake (fala za kursorem), drop (krąg z miejsca wejścia i kliknięcia). Lens: magnifier, fisheye, focus (ostro tylko pod kursorem). Swirl: twist, pinch, vortex. Liquid: flow, smear (smuga w kierunku ruchu), mosaic.', 'Liquid mocniej płynie przy szybkim ruchu kursora; w spoczynku słabnie.', 'Na dotyku efekt trwa, dopóki palec jest na zdjęciu.', 'Płótno WebGL powstaje dopiero przy najechaniu i jest zwalniane po wygaśnięciu, więc wiele zdjęć na stronie nie trzyma wielu kontekstów.', 'Bez WebGL, przy zdjęciu z obcego serwera bez CORS i po utracie kontekstu zostaje zwykłe zdjęcie. Ograniczony ruch: efekt się nie włącza.'],
    a11y: ['Efekt jest ozdobą: zdjęcie w DOM zostaje z altem (jest tylko przezroczyste, kiedy rysuje je płótno), płótno jest ukryte przed czytnikiem.', 'Nic nie zależy od efektu: nie niesie treści ani akcji, więc brak kursora (klawiatura, czytnik) niczego nie odbiera.', 'Ograniczony ruch wyłącza efekt całkowicie.'] }, 'showcase');
})();
