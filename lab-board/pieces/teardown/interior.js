// Teardown · the inside of the phone, drawn once on a canvas: a dark logic board with gold traces, black chips under silver
// shields, the front camera and sensors, a big battery, amber flex cables, the taptic engine, the speaker, the USB-C port and
// screws. Nothing is photographed; every shape is placed in units of the screen (u across, v down, 0..1), so it fits any size.
// Returns the canvas and where its little lights are (in the same units), for the page to blink.
export function drawInterior(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), U = (u) => u * w, V = (v) => v * h, S = Math.min(w, h);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rr = (u0, v0, u1, v1, r) => { const X = U(u0), Y = V(v0), W = U(u1) - X, H = V(v1) - Y, R = Math.min(r * S, W / 2, H / 2); x.beginPath(); x.roundRect(X, Y, W, H, R); };
  const lin = (u0, v0, u1, v1, a, b) => { const g = x.createLinearGradient(U(u0), V(v0), U(u1), V(v1)); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  const label = (t, u, v, size, color = '#55585e', align = 'left', font = 'ui-monospace, Menlo, monospace') => { x.fillStyle = color; x.font = `500 ${size * S}px ${font}`; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(t, U(u), V(v)); };

  // the case: a dark graphite tray with a faint brushed grain, its aluminium rim inside the edges
  x.fillStyle = '#0b0c0e'; x.fillRect(0, 0, w, h);
  x.globalAlpha = 0.05; for (let i = 0; i < 900; i++) { x.fillStyle = rnd() < 0.5 ? '#fff' : '#000'; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1); } x.globalAlpha = 1;
  rr(0.012, 0.006, 0.988, 0.994, 0.1); x.lineWidth = S * 0.012; x.strokeStyle = lin(0, 0, 1, 1, '#3a3d42', '#1c1e21'); x.stroke();

  // the logic board along the top: near black green, gold traces running at right angles
  rr(0.05, 0.035, 0.95, 0.305, 0.03); x.fillStyle = '#0e1512'; x.fill();
  x.save(); rr(0.05, 0.035, 0.95, 0.305, 0.03); x.clip();
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (let i = 0; i < 70; i++) {
    let px = U(0.06 + rnd() * 0.88), py = V(0.045 + rnd() * 0.25); x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 3 + rnd() * 4; k++) { if (rnd() < 0.5) px += (rnd() - 0.5) * S * 0.25; else py += (rnd() - 0.5) * S * 0.18; x.lineTo(px, py); }
    x.strokeStyle = `rgba(196,150,82,${0.12 + rnd() * 0.22})`; x.lineWidth = S * (0.0018 + rnd() * 0.002); x.stroke();
    x.fillStyle = 'rgba(196,150,82,.35)'; x.beginPath(); x.arc(px, py, S * 0.004, 0, Math.PI * 2); x.fill();   // a via at the end
  }
  x.restore();
  // the chips: the SoC in the middle, memory and the power chip beside it, a scatter of tiny capacitors
  const chip = (u0, v0, u1, v1, name, sub) => {
    rr(u0, v0, u1, v1, 0.006); x.fillStyle = lin(u0, v0, u1, v1, '#16171a', '#08090a'); x.fill(); x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = S * 0.002; x.stroke();
    if (name) label(name, (u0 + u1) / 2, (v0 + v1) / 2 - (sub ? 0.006 : 0), 0.022, '#6a6e75', 'center');
    if (sub) label(sub, (u0 + u1) / 2, (v0 + v1) / 2 + 0.01, 0.014, '#45484d', 'center');
  };
  chip(0.37, 0.1, 0.63, 0.21, 'A19 PRO', 'APL 1V09 · 2638');
  chip(0.66, 0.12, 0.8, 0.19, 'LPDDR5X', '12GB');
  chip(0.2, 0.13, 0.33, 0.2, 'PMIC', '338S01');
  chip(0.4, 0.235, 0.52, 0.28, '', ''); chip(0.56, 0.235, 0.66, 0.28, 'U2700', '');
  for (let i = 0; i < 60; i++) { const u = 0.08 + rnd() * 0.84, v = 0.05 + rnd() * 0.24; if (u > 0.36 && u < 0.64 && v > 0.09 && v < 0.22) continue;
    const big = rnd() < 0.2; x.fillStyle = big ? '#8c6a43' : (rnd() < 0.5 ? '#a07a4c' : '#2a2b2e'); x.fillRect(U(u), V(v), S * (big ? 0.012 : 0.007), S * (big ? 0.007 : 0.004)); }
  // silver RF shields with their rows of little vents
  const shield = (u0, v0, u1, v1) => {
    rr(u0, v0, u1, v1, 0.008); x.fillStyle = lin(u0, v0, u1, v1, '#5c6066', '#2c2f33'); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = S * 0.002; x.stroke();
    x.fillStyle = 'rgba(0,0,0,.35)'; for (let a = u0 + 0.02; a < u1 - 0.015; a += 0.022) for (let b = v0 + 0.015; b < v1 - 0.01; b += 0.012) { x.beginPath(); x.arc(U(a), V(b), S * 0.0028, 0, Math.PI * 2); x.fill(); }
  };
  shield(0.07, 0.06, 0.3, 0.115); shield(0.7, 0.215, 0.93, 0.29);
  // the front camera and the sensors, under where the island sits on the glass; the earpiece slot above them
  rr(0.36, 0.012, 0.64, 0.032, 0.02); x.fillStyle = '#060607'; x.fill();
  const lens = (u, v, r) => { const g = x.createRadialGradient(U(u) - S * r * 0.3, V(v) - S * r * 0.3, 0, U(u), V(v), S * r); g.addColorStop(0, '#3c3f6e'); g.addColorStop(0.35, '#121327'); g.addColorStop(1, '#030304');
    x.fillStyle = g; x.beginPath(); x.arc(U(u), V(v), S * r, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#2b2d31'; x.lineWidth = S * 0.004; x.stroke(); };
  lens(0.57, 0.022, 0.016); lens(0.44, 0.022, 0.009); lens(0.48, 0.022, 0.006);
  rr(0.44, 0.003, 0.56, 0.008, 0.01); x.fillStyle = '#1c1d20'; x.fill();

  // the battery: a big soft black slab with its printed label
  rr(0.08, 0.33, 0.92, 0.84, 0.035); x.fillStyle = lin(0, 0.33, 0, 0.84, '#1a1b1f', '#111215'); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.07)'; x.lineWidth = S * 0.003; x.stroke();
  x.save(); rr(0.08, 0.33, 0.92, 0.84, 0.035); x.clip(); x.fillStyle = 'rgba(255,255,255,.035)'; x.beginPath(); x.moveTo(U(0.08), V(0.33)); x.lineTo(U(0.55), V(0.33)); x.lineTo(U(0.2), V(0.84)); x.lineTo(U(0.08), V(0.84)); x.fill(); x.restore();   // a dull sheen
  label('Li-ion Polymer Battery', 0.14, 0.4, 0.03, '#62666d', 'left', 'system-ui, sans-serif');
  label('3.88 V  ·  4685 mAh  ·  18.2 Wh', 0.14, 0.43, 0.022, '#4c4f55');
  label('Do not puncture, crush or heat', 0.14, 0.78, 0.018, '#3f4247');
  label('616-00983', 0.86, 0.8, 0.018, '#3f4247', 'right');
  x.strokeStyle = '#3f4247'; x.lineWidth = S * 0.003; for (const [u, v] of [[0.14, 0.72], [0.2, 0.72]]) { x.beginPath(); x.arc(U(u), V(v), S * 0.018, 0, Math.PI * 2); x.stroke(); }
  // its pull tabs and connector
  rr(0.62, 0.315, 0.8, 0.34, 0.004); x.fillStyle = '#7a1f17'; x.fill();

  // amber flex cables from the board down the right side and along the bottom, gold lines on them, black connectors
  const flex = (pts, wdt) => {
    x.lineJoin = 'round'; x.lineCap = 'butt';
    x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(U(p[0]), V(p[1])) : x.moveTo(U(p[0]), V(p[1])))); x.lineWidth = S * wdt; x.strokeStyle = 'rgba(150,92,28,.92)'; x.stroke();
    x.lineWidth = S * wdt * 0.12; x.strokeStyle = 'rgba(230,170,90,.35)'; x.setLineDash([S * 0.012, S * 0.008]); x.stroke(); x.setLineDash([]);
  };
  flex([[0.88, 0.3], [0.955, 0.36], [0.955, 0.86], [0.88, 0.88]], 0.035);
  flex([[0.16, 0.3], [0.045, 0.37], [0.045, 0.6]], 0.026);
  rr(0.83, 0.285, 0.93, 0.305, 0.004); x.fillStyle = '#0a0a0b'; x.fill(); rr(0.83, 0.87, 0.92, 0.89, 0.004); x.fill();

  // the bottom: the taptic engine, the speaker, the USB-C port, a microphone
  rr(0.09, 0.875, 0.42, 0.955, 0.012); x.fillStyle = lin(0, 0.875, 0, 0.955, '#6a6e75', '#33363b'); x.fill(); label('TAPTIC', 0.255, 0.915, 0.02, '#26282c', 'center');
  rr(0.6, 0.89, 0.9, 0.95, 0.02); x.fillStyle = '#16171a'; x.fill();
  x.fillStyle = '#050506'; for (let a = 0.62; a < 0.89; a += 0.022) for (let b = 0.9; b < 0.945; b += 0.014) { x.beginPath(); x.arc(U(a), V(b), S * 0.004, 0, Math.PI * 2); x.fill(); }
  rr(0.43, 0.962, 0.57, 0.99, 0.02); x.fillStyle = lin(0, 0.962, 0, 0.99, '#8a8e95', '#3d4045'); x.fill(); rr(0.46, 0.971, 0.54, 0.981, 0.02); x.fillStyle = '#0a0a0b'; x.fill();

  // screws, with a little shine and a pentalobe in the middle
  const screw = (u, v) => { const g = x.createRadialGradient(U(u) - S * 0.004, V(v) - S * 0.004, 0, U(u), V(v), S * 0.012); g.addColorStop(0, '#c9ccd1'); g.addColorStop(1, '#4a4d52');
    x.fillStyle = g; x.beginPath(); x.arc(U(u), V(v), S * 0.011, 0, Math.PI * 2); x.fill(); x.fillStyle = '#1a1b1d'; x.beginPath(); x.arc(U(u), V(v), S * 0.0045, 0, Math.PI * 2); x.fill(); };
  for (const p of [[0.08, 0.055], [0.92, 0.055], [0.1, 0.285], [0.33, 0.29], [0.07, 0.865], [0.93, 0.965], [0.07, 0.97], [0.5, 0.86]]) screw(p[0], p[1]);

  // a soft dark edge all round, so the light seems to fall in from the hole
  const vg = x.createRadialGradient(w / 2, h / 2, S * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
  x.fillStyle = vg; x.fillRect(0, 0, w, h);

  // the little lights: on the board, by the power chip, at the camera, at the cable's end, by the port
  const lights = [
    { u: 0.27, v: 0.215, color: '#5dff9a' }, { u: 0.84, v: 0.105, color: '#ffb347' }, { u: 0.635, v: 0.022, color: '#7aa8ff' },
    { u: 0.9, v: 0.33, color: '#5dff9a' }, { u: 0.4, v: 0.976, color: '#ffffff' }, { u: 0.12, v: 0.12, color: '#ff6b5a' },
  ];
  for (const l of lights) { x.fillStyle = '#1a1a1a'; x.fillRect(U(l.u) - S * 0.006, V(l.v) - S * 0.004, S * 0.012, S * 0.008); }   // their tiny housings
  return { canvas: c, lights };
}
