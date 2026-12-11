// Grań: the music, made in code (Web Audio), nothing downloaded. One steady tempo, five layers the flow level opens one by one:
// 1 wind and wheels (the wheels click on the beat), 2 the beat, 3 the bass, 4 the melody, 5 the choir.
// The game reads its beat from here (time()), so a landing on the beat is a landing on what you hear.
export const BPM = 96, BEAT = 60 / BPM, STEP = BEAT / 4, BAR = BEAT * 4;

// four bars, a soft loop: Dmaj9, Bm9, Gmaj9, A6/9 (root in Hz, chord tones in semitones above it)
const CHORDS = [
  { root: 73.42, tones: [0, 4, 7, 11, 14] },
  { root: 61.74, tones: [0, 3, 7, 10, 14] },
  { root: 49.00, tones: [0, 4, 7, 11, 14] },
  { root: 55.00, tones: [0, 4, 7, 9, 14] },
];
const D4 = 293.66, PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];   // D major pentatonic from D4, two octaves
const hz = (f, semis) => f * Math.pow(2, semis / 12);

// the melody: one four-bar motif, made once from a fixed seed so it comes back the same each time round
function motif() {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const bars = [];
  const rhythm = [[0, 3, 6, 10, 12], [0, 4, 6, 9, 14], [0, 3, 6, 8, 12], [2, 6, 10, 13]];
  let idx = 4;
  for (let b = 0; b < 4; b++) {
    const notes = [];
    for (const st of rhythm[b]) { idx = Math.max(1, Math.min(PENTA.length - 2, idx + Math.round((rnd() - 0.45) * 3))); notes.push({ st, n: PENTA[idx], len: rnd() < 0.3 ? 3 : 1.6 }); }
    bars.push(notes);
  }
  return bars;
}

export function createAudio() {
  let ctx = null, out, comp, verb, verbSend, delay, delaySend, noise, timer = 0, t0 = 0, nextT = 0, step = 0;
  const lay = [];               // layer gains 0..4
  let level = 1, muted = false, fakeT0 = performance.now() / 1000;
  let wind, windF, wheels, wheelsF, air;
  const MOT = motif();
  const st = { speed: 0, onFace: false, arc: 0, vmax: 20 };

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
    out = ctx.createGain(); out.gain.value = muted ? 0 : 0.85; out.connect(comp); comp.connect(ctx.destination);
    // the room: a made-up impulse, 2.6 s of decaying noise, a little different left and right
    const len = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < 300 ? i / 300 : 1); }
    verb = ctx.createConvolver(); verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.5; verb.connect(vg); vg.connect(out);
    verbSend = ctx.createGain(); verbSend.connect(verb);
    // a dotted-eighth echo for the melody, darkened as it repeats
    delay = ctx.createDelay(1); delay.delayTime.value = STEP * 3; const fb = ctx.createGain(); fb.gain.value = 0.34; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    delay.connect(lp); lp.connect(fb); fb.connect(delay); const dOut = ctx.createGain(); dOut.gain.value = 0.42; lp.connect(dOut); dOut.connect(out); dOut.connect(verbSend);
    delaySend = ctx.createGain(); delaySend.connect(delay);
    for (let i = 0; i < 5; i++) { const g = ctx.createGain(); g.gain.value = i < level ? 1 : 0; g.connect(out); lay.push(g); }
    // white noise, two seconds, looped wherever a hiss is needed
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const loopNoise = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(); return s; };
    // wind: a slow band of noise that opens with speed; air: a higher rush while you fly and carve arcs
    windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.Q.value = 0.6; windF.frequency.value = 500; wind = ctx.createGain(); wind.gain.value = 0.0;
    loopNoise().connect(windF); windF.connect(wind); wind.connect(lay[0]);
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.11; lfoG.gain.value = 180; lfo.connect(lfoG); lfoG.connect(windF.frequency); lfo.start();
    const airF = ctx.createBiquadFilter(); airF.type = 'highpass'; airF.frequency.value = 1400; air = ctx.createGain(); air.gain.value = 0; loopNoise().connect(airF); airF.connect(air); air.connect(lay[0]);
    // wheels on stone: a low rumble that follows the speed
    wheelsF = ctx.createBiquadFilter(); wheelsF.type = 'lowpass'; wheelsF.frequency.value = 260; const wb = ctx.createBiquadFilter(); wb.type = 'peaking'; wb.frequency.value = 120; wb.gain.value = 8;
    wheels = ctx.createGain(); wheels.gain.value = 0; loopNoise().connect(wheelsF); wheelsF.connect(wb); wb.connect(wheels); wheels.connect(lay[0]);
    t0 = ctx.currentTime + 0.12; nextT = t0; step = 0;
    timer = setInterval(pump, 25);
  }

  // ---- voices -------------------------------------------------------------------------------------------------------------
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  function burst(t, dur, type, f, q, peak, dest, send = 0) {
    const s = ctx.createBufferSource(); s.buffer = noise; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); env(g, t, 0.002, peak, dur); s.connect(fl); fl.connect(g); g.connect(dest); if (send) { const sg = ctx.createGain(); sg.gain.value = send; g.connect(sg); sg.connect(verbSend); }
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  function kick(t, peak) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(132, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    env(g, t, 0.003, peak, 0.34); o.connect(g); g.connect(lay[1]); o.start(t); o.stop(t + 0.42);
  }
  function bass(t, f, dur, peak) {
    const o = ctx.createOscillator(), s = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f; s.type = 'sine'; s.frequency.value = f / 2; lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.02); g.gain.setTargetAtTime(peak * 0.55, t + 0.06, 0.12); g.gain.setTargetAtTime(0.0001, t + dur, 0.06);
    o.connect(lp); s.connect(lp); lp.connect(g); g.connect(lay[2]); o.start(t); s.start(t); o.stop(t + dur + 0.4); s.stop(t + dur + 0.4);
  }
  function pluck(t, f, dur, peak) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2; o2.detune.value = 4; lp.type = 'lowpass'; lp.frequency.setValueAtTime(3800, t); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(lp); o.connect(lp); lp.connect(g); env(g, t, 0.006, peak, dur);
    g.connect(lay[3]); const ds = ctx.createGain(); ds.gain.value = 0.6; g.connect(ds); ds.connect(delaySend); const vs = ctx.createGain(); vs.gain.value = 0.5; g.connect(vs); vs.connect(verbSend);
    o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
  }
  function pad(t, freqs, dur, peak) {
    const bus = ctx.createGain(), lp = ctx.createBiquadFilter(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), mix = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 1700; f1.type = 'bandpass'; f1.frequency.value = 760; f1.Q.value = 3; f2.type = 'bandpass'; f2.frequency.value = 1180; f2.Q.value = 4;   // an "ah", roughly
    bus.connect(lp); lp.connect(f1); lp.connect(f2); const dry = ctx.createGain(); dry.gain.value = 0.35; lp.connect(dry);
    f1.connect(mix); f2.connect(mix); dry.connect(mix);
    mix.gain.setValueAtTime(0.0001, t); mix.gain.exponentialRampToValueAtTime(peak, t + 0.9); mix.gain.setValueAtTime(peak, t + dur - 0.2); mix.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.2);
    mix.connect(lay[4]); const vs = ctx.createGain(); vs.gain.value = 0.9; mix.connect(vs); vs.connect(verbSend);
    const oscs = [];
    for (const f of freqs) for (const dt of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt + (Math.random() - 0.5) * 3; o.connect(bus); oscs.push(o); }
    bus.gain.value = 0.06; for (const o of oscs) { o.start(t); o.stop(t + dur + 1.4); }
  }
  function bell(t, f, peak) {
    for (const [m, a, d] of [[1, 1, 1.8], [2.76, 0.4, 0.9], [5.4, 0.18, 0.5]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * m; env(g, t, 0.004, peak * a, d);
      o.connect(g); g.connect(out); const vs = ctx.createGain(); vs.gain.value = 0.7; g.connect(vs); vs.connect(verbSend); o.start(t); o.stop(t + d + 0.1);
    }
  }

  // ---- the sequencer: sixteen steps a bar, scheduled a little ahead ---------------------------------------------------------
  function pump() {
    if (!ctx) return;
    while (nextT < ctx.currentTime + 0.14) { play(step, nextT); nextT += STEP; step++; }
  }
  function play(i, t) {
    const s = i % 16, bar = Math.floor(i / 16), ch = CHORDS[bar % 4];
    // layer 1: the wheels click on the beat while they roll
    if (s % 4 === 0 && st.onFace) burst(t, 0.035, 'bandpass', 2600, 3, 0.05 + 0.08 * Math.min(1, st.speed / st.vmax), lay[0]);
    // layer 2: the beat
    if (s === 0 || s === 8 || (s === 11 && bar % 2 === 1)) kick(t, s === 11 ? 0.45 : 0.75);
    if (s === 4 || s === 12) burst(t, 0.07, 'bandpass', 1900, 5, 0.28, lay[1], 0.25);
    if (s % 2 === 0 && s !== 0 && s !== 8) burst(t, 0.03, 'highpass', 7200, 1, s % 4 === 2 ? 0.16 : 0.08, lay[1]);
    // layer 3: the bass
    if (s === 0) bass(t, ch.root, STEP * 5, 0.5);
    if (s === 6) bass(t, ch.root * 2, STEP * 2, 0.22);
    if (s === 10) bass(t, hz(ch.root, 7), STEP * 3, 0.4);
    if (s === 14) bass(t, ch.root, STEP * 1.5, 0.32);
    // layer 4: the melody, the same four bars each time round
    for (const n of MOT[bar % 4]) if (n.st === s) pluck(t, hz(D4, n.n), STEP * n.len * 2.2, 0.2);
    // layer 5: the choir, one chord a bar
    if (s === 0) pad(t, [hz(ch.root * 4, ch.tones[1]), hz(ch.root * 4, ch.tones[2]), hz(ch.root * 4, ch.tones[4]), ch.root * 2], BAR, 0.5);
  }

  // ---- what the game calls --------------------------------------------------------------------------------------------------
  const api = {
    start() { if (!ctx) build(); else if (ctx.state !== 'running') ctx.resume(); },
    get running() { return !!ctx && ctx.state === 'running'; },
    // the music's clock as you hear it: seconds since the first bar, the output delay taken off
    time() { return ctx && ctx.state === 'running' ? ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0.02) - t0 : performance.now() / 1000 - fakeT0; },
    setLevel(n) {
      n = Math.max(1, Math.min(5, n)); if (n === level) return; const up = n > level; level = n; if (!ctx) return;
      const now = ctx.currentTime, nextBar = t0 + Math.ceil((now - t0) / BAR) * BAR;
      lay.forEach((g, i) => { const on = i < level ? 1 : 0; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now);
        if (up && on) g.gain.setTargetAtTime(1, Math.max(now, nextBar - 0.05), 0.25); else g.gain.setTargetAtTime(on, now, on ? 0.3 : 0.7); });
    },
    // every frame: the hiss and rumble follow the ride
    update(speed, onFace, arc, vmax) {
      st.speed = speed; st.onFace = onFace; st.arc = arc; st.vmax = vmax; if (!ctx) return;
      const k = Math.min(1, speed / vmax), now = ctx.currentTime;
      wind.gain.setTargetAtTime(0.05 + 0.16 * k * k, now, 0.3); windF.frequency.setTargetAtTime(380 + 700 * k, now, 0.4);
      wheels.gain.setTargetAtTime(onFace ? 0.08 + 0.34 * k : 0, now, onFace ? 0.05 : 0.03); wheelsF.frequency.setTargetAtTime(200 + 260 * k, now, 0.2);
      air.gain.setTargetAtTime(onFace ? 0 : 0.03 + 0.07 * arc, now, 0.12);
    },
    // one-shots
    land(grade) {
      if (!ctx) return; const t = ctx.currentTime + 0.005;
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.16); env(g, t, 0.004, grade === 'sketchy' ? 0.5 : 0.35, 0.22); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
      burst(t, grade === 'sketchy' ? 0.35 : 0.14, 'lowpass', 900, 0.7, grade === 'sketchy' ? 0.5 : 0.28, out);
      if (grade === 'perfect') { const ch = CHORDS[Math.floor(Math.max(0, api.time()) / BAR) % 4]; bell(t, hz(ch.root * 8, ch.tones[2]), 0.16); bell(t + 0.07, hz(ch.root * 8, ch.tones[4]), 0.1); }
    },
    levelUp() { if (!ctx) return; const t = ctx.currentTime; const ch = CHORDS[Math.floor(Math.max(0, api.time()) / BAR) % 4]; [0, 1, 2].forEach(i => bell(t + i * STEP, hz(ch.root * 8, ch.tones[i + 1]), 0.08)); },
    fall() {
      if (!ctx) return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(160, t + 0.7);
      env(g, t, 0.05, 0.35, 0.7); s.connect(f); f.connect(g); g.connect(out); g.connect(verbSend); s.start(t); s.stop(t + 0.9);
    },
    flag() { if (!ctx) return; const t = ctx.currentTime; bell(t, 587.3, 0.1); bell(t + STEP, 880, 0.1); bell(t + STEP * 2, 1174.7, 0.08); },
    setMuted(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.05); },
    get muted() { return muted; },
    stop() { if (timer) clearInterval(timer); if (ctx) ctx.close(); ctx = null; },
  };
  return api;
}
