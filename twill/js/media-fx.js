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
  const STYLES = { cloth: ['silk', 'canvas', 'flag', 'paper'], glass: ['prism', 'water', 'ribbed'], ripple: ['rings', 'wake', 'drop'], lens: ['magnifier', 'fisheye', 'focus'], swirl: ['twist', 'pinch', 'vortex'], liquid: ['flow', 'smear', 'mosaic'] };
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
varying float v_b;
float zAt(vec2 uv) {
  if (u_fx < .5 || u_fx > 1.5) return 0.;
  float m = min(abs(u_vel), 3.) / 3.;
  if (u_st < .5) {
    float idle = sin(uv.x * 3.2 + u_t * 1.3 + u_ph) * .6 + sin(uv.y * 2.4 - u_t * .9 + u_ph * 1.7) * .4;
    float move = sin(uv.x * 4.7 + uv.y * 1.3 - u_t * 3. * sign(u_vel) + u_ph);
    return u_size.y * (.022 * u_amp * idle + .11 * m * move * (.55 + .45 * uv.y));
  }
  if (u_st > 2.5) {
    float idle = sin(uv.x * 2.6 + u_t * .9 + u_ph) * .6 + sin(uv.y * 3.1 - u_t * .7 + u_ph * 1.3) * .4;
    return u_size.y * (.012 * u_amp * idle + .05 * m * sin(uv.x * 9. - u_t * 5. + u_ph));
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
  if (u_fx > .5 && u_fx < 1.5 && u_st > 2.5) {
    float m = min(abs(u_vel), 3.) / 3.;
    p.x += (sin(a_uv.y * 7. + u_t * 4. + u_ph) * .5 + sin(a_uv.y * 13. - u_t * 6.) * .3) * u_size.x * (.004 + .035 * m) * u_rot.z;
    p.y += (sin(a_uv.x * 9. - u_t * 5. + u_ph) * .6 + sin(a_uv.x * 17. + u_t * 7.) * .25) * u_size.y * (.006 + .03 * m) * u_rot.z;
    p.x += (a_uv.y - .5) * u_size.x * .025 * sin(u_ph) * u_rot.z;
    p.y += (a_uv.x - .5) * u_size.y * .025 * cos(u_ph * 1.3) * u_rot.z;
  }
  float cz = cos(u_rot.y), sz = sin(u_rot.y);
  p.xy = vec2(p.x * cz - p.y * sz, p.x * sz + p.y * cz);
  float cy = cos(u_rot.x), sy = sin(u_rot.x);
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  vec2 w = u_c + p.xy;
  float bt = clamp((w.x - u_org.x) / (u_res.x * .5), -1.4, 1.4), b2 = bt * bt * u_bend;
  p.z -= b2 * abs(bt) * u_res.x * .3;
  w.x = u_org.x + (w.x - u_org.x) * (1. - .1 * abs(b2));
  v_sh -= abs(b2) * .22;
  v_b = min(abs(b2), 1.);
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
varying float v_b;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
vec3 tx(vec2 uv) { return texture2D(u_tex, clamp(uv, 0., 1.) * u_cov.xy + u_cov.zw).rgb; }
void main() {
  vec2 uv = v_uv, a = vec2(u_size.x / u_size.y, 1.), dv = (uv - u_ptr) * a;
  float d = length(dv), ca = 0., blur = 0., smear = 0., glow = 0.;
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
      float fall = (1. - smoothstep(0., .38, d)) * u_hov * u_k;
      uv -= dv / max(d, 1e-4) / a * sin(d * 46. - u_t * 5.5) * .02 * fall;
      ca = .014 * fall; glow = .05 * fall;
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
  if (u_fx > .5 && u_fx < 1.5 && u_st > 2.5) ca = .007 * min(abs(u_vel), 3.) / 3.;
  if (u_fx > 1.5 && u_fx < 2.5 && v_b > 0.) { uv.x += sign(uv.x - .5) * v_b * .04; ca += v_b * .03; }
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
  col += glow;
  if (u_fx > 1.5 && u_fx < 2.5) col = mix(col, col * 1.12 + vec3(.04, .09, .18), v_b * .7);
  vec2 hb = u_size * u_rot.z * .5, px = (v_uv - .5) * u_size * u_rot.z, qq = abs(px) - hb + u_rad * u_rot.z;
  float sd = length(max(qq, 0.)) + min(max(qq.x, qq.y), 0.) - u_rad * u_rot.z, al = clamp(.5 - sd * u_dpr, 0., 1.) * u_op;
  gl_FragColor = vec4(col * al, al);
}`;
  /* soczewka (Liquid): drugie przejście po narysowaniu zdjęć do bufora. Elipsa obrócona o kąt, w środku zdjęcie bez zmian, przy brzegu
     przesunięcie wzdłuż okręgu falą (stąd falujące krawędzie), rozszczepienie barw z kilku próbek, biała poświata, pierścień w kolorze akcentu szkła i cienka linia brzegu */
  const LVS = `attribute vec2 a_p;
varying vec2 v;
void main() { v = a_p * .5 + .5; gl_Position = vec4(a_p, 0., 1.); }`;
  const LFS = `precision highp float;
varying vec2 v;
uniform sampler2D u_t;
uniform vec2 u_c, u_sz;
uniform float u_asp, u_rot, u_disp, u_wave, u_glow, u_ring, u_time, u_on;
uniform vec3 u_tint;
void main() {
  vec4 base = texture2D(u_t, v);
  vec2 p = v - u_c; p.x *= u_asp;
  float c = cos(u_rot), s = sin(u_rot);
  p = mat2(c, -s, s, c) * p;
  float d = length(p / u_sz);
  if (d > 1. || u_on < .5) { gl_FragColor = base; return; }
  vec2 off = v - u_c, rd = normalize(off + 1e-6), td = vec2(-rd.y, rd.x);
  float ang = atan(p.y, p.x), rim = smoothstep(.58, 1., d), r0 = (u_sz.x + u_sz.y) * .5;
  float fw = sin(ang * 2.) * .55 + sin(ang) * .25;
  vec2 uv = u_c + off + td * fw * rim * r0 * u_wave;
  vec2 dd = off * u_disp * .004 * smoothstep(.55, 1., d);
  vec4 acc = vec4(0.); vec3 wsum = vec3(0.);
  for (int i = 0; i < 12; i++) {
    float t = float(i) / 11.;
    vec4 sm = texture2D(u_t, uv + dd * (t - .5));
    vec3 w = vec3(exp(-pow(t / .38, 2.)), exp(-pow((t - .5) / .38, 2.)), exp(-pow((t - 1.) / .38, 2.)));
    acc.rgb += sm.rgb * w; acc.a += sm.a * w.g; wsum += w;
  }
  vec4 col = vec4(acc.rgb / max(wsum, vec3(.001)), acc.a / max(wsum.g, .001));
  float g = u_glow / 17.;
  float r2 = d * d * .25, gs = max(12. * u_glow * .003, .004);
  float nova = (exp(-r2 / gs) + exp(-r2 / (gs * 7.)) * .18) * .24 * g * 1.15;
  float dc = d * .5;
  float ring = exp(-pow((dc - .49) / .014, 2.)) * u_ring * g * 1.8 * (sin(ang * 12. + u_time * 3.5) * .12 + .88);
  float aura = exp(-pow((dc - .49) / .084, 2.)) * .28 * u_ring * g;
  float line = exp(-pow((dc - .488) / .003, 2.)) * 1.4;
  vec3 add = vec3(nova + line) + u_tint * (ring + aura);
  vec4 lens = vec4(col.rgb + add * max(col.a, .0), max(col.a, clamp(ring + aura + line, 0., 1.)));
  lens.rgb += u_tint * (ring + aura) * (1. - col.a);
  gl_FragColor = mix(base, lens, smoothstep(1., .93, d));
}`;
  const UNI = ['u_res', 'u_org', 'u_c', 'u_size', 'u_rot', 'u_persp', 'u_t', 'u_vel', 'u_fx', 'u_ph', 'u_amp', 'u_cov', 'u_rad', 'u_op', 'u_hov', 'u_ptr', 'u_k', 'u_dpr', 'u_st', 'u_ptr2', 'u_drop', 'u_bend'];

  let can;
  const supported = () => { if (can === undefined) { try { const g = document.createElement('canvas').getContext('webgl'); can = !!g; const x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (_) { can = false; } } return can; };
  /* przeglądarka trzyma kilkanaście kontekstów WebGL naraz: przed nowym zwalniamy te, których host zniknął ze strony */
  const live = new Set();


  // ---------- tkanina (Drift): siatka punktów z więzami, liczona na procesorze, rysowana ze światłem ----------
  /* siatka 16 × 22 na kartę: dość gęsta, żeby brzeg łopotał gładko, i dość lekka na 8 kart w 60 kl./s */
  const CC = 16, CR = 22;
  const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h & 65535) / 32767.5 - 1; };
  const sm3 = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  const noise3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm3(x - X), v = sm3(y - Y), w = sm3(z - Z), n = (i, j, k) => hash3(X + i, Y + j, Z + k);
    return mix(mix(mix(n(0, 0, 0), n(1, 0, 0), u), mix(n(0, 1, 0), n(1, 1, 0), u), v), mix(mix(n(0, 0, 1), n(1, 0, 1), u), mix(n(0, 1, 1), n(1, 1, 1), u), v), w); };
  // cloth(ratio, seed): tkanina w jednostkach wysokości karty (x od -ratio/2 do ratio/2, y od .5 u góry do -.5, z do widza).
  // step(dt, { t, breeze, ripple, flow (prędkość karuzeli), kick (przyspieszenie) }) przesuwa symulację; pos i nor to tablice dla shadera.
  function cloth(ratio = 0.75, seed = 1) {
    const n = CC * CR, rest = new Float32Array(n * 3), pos = new Float32Array(n * 3), prev = new Float32Array(n * 3), vel = new Float32Array(n * 3), nor = new Float32Array(n * 3), hold = new Float32Array(n), inv = new Float32Array(n);
    for (let r = 0; r < CR; r++) for (let c = 0; c < CC; c++) { const i = r * CC + c, x = (c / (CC - 1) - 0.5) * ratio, y = 0.5 - r / (CR - 1); rest[i * 3] = x; rest[i * 3 + 1] = y;
      /* środek kartki trzymany, brzegi wolne: stąd łopotanie przy krawędziach */
      const reach = Math.hypot(x / (ratio * 0.5), y / 0.5), t = Math.min(1, Math.max(0, (reach - 0.32) / 0.55)); hold[i] = 1 - t * t * (3 - 2 * t); inv[i] = 1 - 0.85 * hold[i]; nor[i * 3 + 2] = 1; }
    pos.set(rest); prev.set(rest);
    const L = []; const link = (a, b) => L.push(a, b, Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1]));
    for (let r = 0; r < CR; r++) for (let c = 0; c < CC; c++) { const i = r * CC + c; if (c + 1 < CC) link(i, i + 1); if (r + 1 < CR) link(i, i + CC); if (c + 1 < CC && r + 1 < CR) { link(i, i + CC + 1); link(i + 1, i + CC); } if (c + 2 < CC) link(i, i + 2); if (r + 2 < CR) link(i, i + CC * 2); }
    const S = { ratio, pos, nor, energy: 0 }, sd = seed * 1.37, spd = 1.35 + (seed % 0.5);
    S.step = (dt, P) => {
      const h = Math.min(1 / 30, dt) / 2, t = P.t;
      for (let sub = 0; sub < 2; sub++) {
        for (let i = 0; i < n; i++) { const k = i * 3, x = rest[k], y = rest[k + 1], free = 1 - hold[i];
          /* wiatr z szumu, fala biegnąca po kartce, kopnięcie przy zmianie prędkości i opór powietrza przy jeździe karuzeli */
          const wind = P.breeze * (0.5 * noise3(x * 1.15 + t * 0.21, y * 1.1 - t * 0.04, t * 0.15 + sd) + 0.28 * noise3(x * 2.7 - t * 0.47, y * 2.5 + sd * 3.1, t * 0.33 + 7.3));
          const rip = P.ripple * 0.55 * Math.sin(x * 5.3 + y * 1.9 - t * spd + sd * 2) * free, kick = P.kick * free * (0.6 + 0.4 * noise3(x * 2 + sd, y * 2, t * 0.5));
          const pull = 12 * (0.3 + 0.7 * free);
          vel[k] += ((rest[k] - pos[k]) * pull - P.flow * 0.9 * free) * h; vel[k + 1] += ((rest[k + 1] - pos[k + 1]) * pull) * h; vel[k + 2] += ((rest[k + 2] - pos[k + 2]) * pull + wind + rip + kick - Math.abs(P.flow) * 0.25 * free) * h;
          const dmp = Math.exp(-2.4 * h); vel[k] *= dmp; vel[k + 1] *= dmp; vel[k + 2] *= dmp;
          prev[k] = pos[k]; prev[k + 1] = pos[k + 1]; prev[k + 2] = pos[k + 2]; pos[k] += vel[k] * h; pos[k + 1] += vel[k + 1] * h; pos[k + 2] += vel[k + 2] * h; }
        /* więzy: rozciąganie, ścinanie i zginanie trzymają kształt kartki; trzymany środek prawie się nie rusza */
        for (let it = 0; it < 3; it++) for (let j = 0; j < L.length; j += 3) { const a = L[j] * 3, b = L[j + 1] * 3, dx = pos[a] - pos[b], dy = pos[a + 1] - pos[b + 1], dz = pos[a + 2] - pos[b + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, wa = inv[L[j]], wb = inv[L[j + 1]], c = (d - L[j + 2]) / d / (wa + wb + 1e-6);
          pos[a] -= dx * c * wa; pos[a + 1] -= dy * c * wa; pos[a + 2] -= dz * c * wa; pos[b] += dx * c * wb; pos[b + 1] += dy * c * wb; pos[b + 2] += dz * c * wb; }
        let e = 0;
        for (let i = 0; i < n; i++) { const k = i * 3, hh = hold[i] * hold[i] * 0.9; pos[k] += (rest[k] - pos[k]) * hh; pos[k + 1] += (rest[k + 1] - pos[k + 1]) * hh; pos[k + 2] += (rest[k + 2] - pos[k + 2]) * hh;
          const mx = 0.04 + 0.3 * (1 - hold[i]), ox = pos[k] - rest[k], oy = pos[k + 1] - rest[k + 1], oz = pos[k + 2] - rest[k + 2], od = Math.sqrt(ox * ox + oy * oy + oz * oz); if (od > mx) { const f = mx / od; pos[k] = rest[k] + ox * f; pos[k + 1] = rest[k + 1] + oy * f; pos[k + 2] = rest[k + 2] + oz * f; }
          vel[k] = (pos[k] - prev[k]) / h; vel[k + 1] = (pos[k + 1] - prev[k + 1]) / h; vel[k + 2] = (pos[k + 2] - prev[k + 2]) / h; e += vel[k + 2] * vel[k + 2]; }
        S.energy = e / n;
      }
      for (let r = 0; r < CR; r++) for (let c = 0; c < CC; c++) { const i = r * CC + c, l = (r * CC + Math.max(0, c - 1)) * 3, rr = (r * CC + Math.min(CC - 1, c + 1)) * 3, u = (Math.max(0, r - 1) * CC + c) * 3, dn = (Math.min(CR - 1, r + 1) * CC + c) * 3;
        const ax = pos[rr] - pos[l], ay = pos[rr + 1] - pos[l + 1], az = pos[rr + 2] - pos[l + 2], bx = pos[u] - pos[dn], by = pos[u + 1] - pos[dn + 1], bz = pos[u + 2] - pos[dn + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const m = Math.hypot(nx, ny, nz) || 1; nor[i * 3] = nx / m; nor[i * 3 + 1] = ny / m; nor[i * 3 + 2] = nz / m; }
    };
    return S;
  }
  /* światło tkaniny: rozproszone z zawinięciem, niebo z góry, połysk pod kątem (sheen), drobny splot nitek, tył kartki ciemniejszy i prawie bez zdjęcia */
  const CVS = `precision highp float;
attribute vec3 a_pos;
attribute vec3 a_nor;
attribute vec2 a_uv;
uniform vec2 u_res, u_org, u_c;
uniform vec3 u_rot;
uniform float u_H, u_persp;
varying vec2 v_uv;
varying vec3 v_n;
varying float v_z;
vec3 turn(vec3 q) {
  float cz = cos(u_rot.y), sz = sin(u_rot.y);
  q.xy = vec2(q.x * cz - q.y * sz, q.x * sz + q.y * cz);
  float cy = cos(u_rot.x), sy = sin(u_rot.x);
  return vec3(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy);
}
void main() {
  v_uv = a_uv; v_z = a_pos.z;
  vec3 p = turn(vec3(a_pos.x, -a_pos.y, a_pos.z) * u_H * u_rot.z);
  v_n = turn(vec3(a_nor.x, -a_nor.y, a_nor.z));
  vec2 w = u_c + p.xy;
  vec2 s = u_org + (w - u_org) * (u_persp / max(1., u_persp - p.z));
  gl_Position = vec4(s.x / u_res.x * 2. - 1., 1. - s.y / u_res.y * 2., 0., 1.);
}`;
  const CFS = `precision highp float;
uniform sampler2D u_tex;
uniform vec4 u_cov;
uniform vec3 u_base;
uniform float u_op;
varying vec2 v_uv;
varying vec3 v_n;
varying float v_z;
void main() {
  vec3 img = texture2D(u_tex, v_uv * u_cov.xy + u_cov.zw).rgb;
  vec3 alb = img * img;
  vec3 N = normalize(v_n);
  float side = 1.;
  if (!gl_FrontFacing) { N = -N; alb = mix(u_base * u_base, alb, .16) * .8; side = .55; }
  vec3 L = normalize(vec3(-.38, -.58, .72)), V = vec3(0., 0., 1.);
  float ndl = dot(N, L), wrapD = clamp((ndl + .5) / 1.5, 0., 1.), sky = .5 - .5 * N.y;
  float grazing = pow(1. - clamp(dot(N, V), 0., 1.), 4.), lobe = pow(clamp(dot(N, normalize(L + V)), 0., 1.), 16.);
  float weave = sin(v_uv.x * 420.) * sin(v_uv.y * 560.);
  float fold = clamp(1. + v_z * 1.5, .7, 1.08);
  vec3 tint = mix(vec3(1.), alb * 1.5 + .25, .45);
  vec3 sheen = tint * (grazing * .5 + lobe * .09) * .6 * side * clamp(ndl * .5 + .6, 0., 1.);
  vec3 c = (alb * (.27 + .14 * sky) + alb * wrapD * .72) * fold * (1. + .012 * weave) + sheen;
  c = sqrt(max(c, vec3(0.)));
  gl_FragColor = vec4(c * u_op, u_op);
}`;

  // layer(host, { before, onLost }): płótno na całym hoście. draw(list, { t, persp, org, lens: { x, y, w, h, rotate, dispersion, wave, glow, ring, tint } }) rysuje listę zdjęć i zwraca zbiór <img>, które są już na płótnie.
  // element listy: { img, cx, cy (środek w px hosta), w, h, s (skala), ry, rz (radiany), op, rad (promień rogu w px), fx: 'cloth' | 'glass' | 'ripple' | 'lens' | 'swirl' | 'liquid', mesh (tkanina z cloth(): rysowana jako siatka ze światłem), style (odmiana z STYLES), bend (0–1: krawędzie uciekają w głąb jak na walcu; ujemne: wychodzą do widza jak fala szkła), vel, ph (faza), amp, hov (0–1), ptr ([u, v]), ptr2 (kursor z dłuższym opóźnieniem), drop (s od kliknięcia), k (siła) }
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
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    /* tkanina: osobny program, siatka 16 × 22 z buforami położeń i normalnych podmienianymi co klatkę */
    let CZ = null;
    const clothInit = () => { if (CZ) return CZ; try { const cp = gl.createProgram(); gl.attachShader(cp, sh(gl.VERTEX_SHADER, CVS)); gl.attachShader(cp, sh(gl.FRAGMENT_SHADER, CFS)); gl.linkProgram(cp); if (!gl.getProgramParameter(cp, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(cp));
        const cuv = [], cix = []; for (let r = 0; r < CR; r++) for (let c = 0; c < CC; c++) cuv.push(c / (CC - 1), r / (CR - 1)); for (let r = 0; r < CR - 1; r++) for (let c = 0; c < CC - 1; c++) { const a = r * CC + c, d = a + CC; cix.push(a, d, a + 1, a + 1, d, d + 1); }
        const ub = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cuv), gl.STATIC_DRAW); const cib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(cix), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
        CZ = { cp, ub, cib, count: cix.length, pb: gl.createBuffer(), nb: gl.createBuffer(), A: { pos: gl.getAttribLocation(cp, 'a_pos'), nor: gl.getAttribLocation(cp, 'a_nor'), uv: gl.getAttribLocation(cp, 'a_uv') }, U: Object.fromEntries(['u_res', 'u_org', 'u_c', 'u_rot', 'u_H', 'u_persp', 'u_tex', 'u_cov', 'u_base', 'u_op'].map((k) => [k, gl.getUniformLocation(cp, k)])) };
      } catch (e) { console.warn('Twill: tkanina bez shadera', e); CZ = false; } return CZ; };
    const drawCloth = (q, e, g) => { const Z = clothInit(); if (!Z) return false; gl.useProgram(Z.cp);
      gl.bindBuffer(gl.ARRAY_BUFFER, Z.pb); gl.bufferData(gl.ARRAY_BUFFER, q.mesh.pos, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(Z.A.pos, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(Z.A.pos);
      gl.bindBuffer(gl.ARRAY_BUFFER, Z.nb); gl.bufferData(gl.ARRAY_BUFFER, q.mesh.nor, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(Z.A.nor, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(Z.A.nor);
      gl.bindBuffer(gl.ARRAY_BUFFER, Z.ub); gl.vertexAttribPointer(Z.A.uv, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(Z.A.uv); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, Z.cib);
      const U3 = Z.U, sc = Math.max(q.w / e.w, q.h / e.h), sx = q.w / (e.w * sc), sy = q.h / (e.h * sc);
      gl.uniform2f(U3.u_res, CW, CH); gl.uniform2f(U3.u_org, g.org ? g.org[0] : CW / 2, g.org ? g.org[1] : CH / 2); gl.uniform2f(U3.u_c, q.cx, q.cy); gl.uniform3f(U3.u_rot, q.ry || 0, q.rz || 0, q.s ?? 1); gl.uniform1f(U3.u_H, q.h); gl.uniform1f(U3.u_persp, g.persp || 1e5);
      gl.uniform1i(U3.u_tex, 0); gl.uniform4f(U3.u_cov, sx, sy, (1 - sx) / 2, (1 - sy) / 2); gl.uniform3f(U3.u_base, 0.93, 0.9, 0.86); gl.uniform1f(U3.u_op, q.op ?? 1);
      gl.drawElements(gl.TRIANGLES, Z.count, gl.UNSIGNED_SHORT, 0); [Z.A.pos, Z.A.nor, Z.A.uv].forEach((k) => gl.disableVertexAttribArray(k)); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(at); return true; };
    const at = gl.getAttribLocation(pr, 'a_uv'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    /* soczewka: osobny program, bufor ramki o rozmiarze płótna i kwadrat na cały ekran; tworzona dopiero przy pierwszym użyciu */
    let LZ = null;
    const lensInit = () => { if (LZ) return LZ; try { const lp = gl.createProgram(); gl.attachShader(lp, sh(gl.VERTEX_SHADER, LVS)); gl.attachShader(lp, sh(gl.FRAGMENT_SHADER, LFS)); gl.linkProgram(lp); if (!gl.getProgramParameter(lp, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(lp));
        const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const ft = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, ft); ['TEXTURE_MIN_FILTER', 'TEXTURE_MAG_FILTER'].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.LINEAR)); ['TEXTURE_WRAP_S', 'TEXTURE_WRAP_T'].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.CLAMP_TO_EDGE));
        const fb = gl.createFramebuffer(); LZ = { lp, qb, ft, fb, w: 0, h: 0, at: gl.getAttribLocation(lp, 'a_p'), U: Object.fromEntries(['u_t', 'u_c', 'u_sz', 'u_asp', 'u_rot', 'u_disp', 'u_wave', 'u_glow', 'u_ring', 'u_time', 'u_on', 'u_tint'].map((k) => [k, gl.getUniformLocation(lp, k)])) };
      } catch (e) { console.warn('Twill: soczewka bez shadera', e); LZ = false; } return LZ; };
    const tintOf = (cssVar) => { const sp = document.createElement('span'); sp.style.color = `var(${cssVar})`; host.append(sp); const m = getComputedStyle(sp).color.match(/[\d.]+/g) || [0, 157, 255]; sp.remove(); return m.slice(0, 3).map((x) => +x / 255); };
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
        /* soczewka: zdjęcia lecą do bufora ramki, a na płótno trafia dopiero przejście soczewki */
        const L2 = g.lens ? lensInit() : null;
        if (L2) { if (L2.w !== cv.width || L2.h !== cv.height) { L2.w = cv.width; L2.h = cv.height; gl.bindTexture(gl.TEXTURE_2D, L2.ft); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, L2.w, L2.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, L2.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, L2.ft, 0); } gl.bindFramebuffer(gl.FRAMEBUFFER, L2.fb); }
        gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(at); gl.enable(gl.BLEND);
        gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.u_res, CW, CH); gl.uniform2f(U.u_org, g.org ? g.org[0] : CW / 2, g.org ? g.org[1] : CH / 2); gl.uniform1f(U.u_persp, g.persp || 1e5); gl.uniform1f(U.u_t, g.t || 0); gl.uniform1f(U.u_dpr, r);
        for (const q of list) {
          const e = texOf(q.img); if (!e) continue; ok.add(q.img); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.t);
          if (q.mesh) { if (drawCloth(q, e, g)) continue; }
          const sc = Math.max(q.w / e.w, q.h / e.h), sx = q.w / (e.w * sc), sy = q.h / (e.h * sc);
          gl.uniform4f(U.u_cov, sx, sy, (1 - sx) / 2, (1 - sy) / 2); gl.uniform2f(U.u_c, q.cx, q.cy); gl.uniform2f(U.u_size, q.w, q.h); gl.uniform3f(U.u_rot, q.ry || 0, q.rz || 0, q.s ?? 1);
          gl.uniform1f(U.u_vel, q.vel || 0); gl.uniform1f(U.u_fx, FX[q.fx] || 0); gl.uniform1f(U.u_ph, q.ph || 0); gl.uniform1f(U.u_amp, q.amp ?? 1); gl.uniform1f(U.u_rad, q.rad || 0); gl.uniform1f(U.u_op, q.op ?? 1);
          gl.uniform1f(U.u_hov, q.hov || 0); gl.uniform2f(U.u_ptr, q.ptr ? q.ptr[0] : 0.5, q.ptr ? q.ptr[1] : 0.5); gl.uniform1f(U.u_k, q.k || 1); gl.uniform1f(U.u_st, styleOf(q.fx, q.style)); gl.uniform2f(U.u_ptr2, q.ptr2 ? q.ptr2[0] : 0.5, q.ptr2 ? q.ptr2[1] : 0.5); gl.uniform1f(U.u_drop, q.drop ?? 9); gl.uniform1f(U.u_bend, q.bend || 0);
          gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
        }
        if (L2) { const o2 = g.lens; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.useProgram(L2.lp); gl.bindBuffer(gl.ARRAY_BUFFER, L2.qb); gl.vertexAttribPointer(L2.at, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(L2.at);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, L2.ft); const U2 = L2.U; if (!L2.tint || L2.tintVar !== (o2.tint || '--c-focus')) { L2.tintVar = o2.tint || '--c-focus'; L2.tint = tintOf(L2.tintVar); }
          gl.uniform1i(U2.u_t, 0); gl.uniform2f(U2.u_c, o2.x ?? 0.5, o2.y ?? 0.5); gl.uniform2f(U2.u_sz, o2.w ?? 0.565, o2.h ?? 1); gl.uniform1f(U2.u_asp, CW / Math.max(1, CH)); gl.uniform1f(U2.u_rot, (o2.rotate ?? 65) * Math.PI / 180);
          gl.uniform1f(U2.u_disp, o2.dispersion ?? 11); gl.uniform1f(U2.u_wave, o2.wave ?? 0.6); gl.uniform1f(U2.u_glow, o2.glow ?? 4.2); gl.uniform1f(U2.u_ring, o2.ring ?? 6); gl.uniform1f(U2.u_time, g.t || 0); gl.uniform1f(U2.u_on, 1); gl.uniform3f(U2.u_tint, ...L2.tint);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disableVertexAttribArray(L2.at); }
        return ok;
      },
      destroy() { if (dead) return; dead = true; lost = true; live.delete(L); tex.forEach((e) => gl.deleteTexture(e.t)); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); cv.remove(); } };
    cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); lost = true; if (!dead && o.onLost) o.onLost(); });
    host.insertBefore(cv, o.before || null); live.add(L); return L;
  }
  D.mediaFx = { supported, layer, STYLES, cloth };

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
