/* The song shelf for Drums: songs written as notes, turned into real MIDI files in the browser (so they go the same way as a file
   you load), a small General MIDI synth for the band that plays under you, and your own files from songs-private/ (kept out of git).
   Songs on the shelf are either written for the lab (Gated '84, Disco Night) or in the public domain (Ode to Joy, When the Saints).
   window.SONGS = { list, midi(song) -> ArrayBuffer, Synth(ctx, out), privateFiles() -> Promise<[{ name, url }]> } */
(() => {
  // ---------- a tiny MIDI writer: format 1, 480 ticks a beat; parts = [{ name, ch, prog, notes: [[beat, midi, beats, vel 0..1]] }] ----------
  const PPQ = 480;
  const vlq = n => { const out = [n & 127]; while ((n >>= 7)) out.unshift((n & 127) | 128); return out; };
  const text = s => [...new TextEncoder().encode(s)];
  function track(events) {   // events: [tick, bytes]
    events.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    const body = []; let last = 0;
    for (const [t, bytes] of events) { body.push(...vlq(t - last), ...bytes); last = t; }
    body.push(0, 0xFF, 0x2F, 0);
    return [0x4D, 0x54, 0x72, 0x6B, (body.length >>> 24) & 255, (body.length >>> 16) & 255, (body.length >>> 8) & 255, body.length & 255, ...body];
  }
  function midi(song) {
    const us = Math.round(6e7 / song.bpm), name = text(song.title);
    const tracks = [track([[0, [0xFF, 0x03, ...vlq(name.length), ...name], 0], [0, [0xFF, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255], 0], [0, [0xFF, 0x58, 4, 4, 2, 24, 8], 0]])];
    for (const p of song.parts) {
      const nm = text(p.name), ev = [[0, [0xFF, 0x03, ...vlq(nm.length), ...nm], 0]];
      if (p.ch !== 9) ev.push([0, [0xC0 | p.ch, p.prog || 0], 0]);
      for (const [b, m, len, v] of p.notes) {
        const t0 = Math.round(b * PPQ), t1 = Math.max(t0 + 1, Math.round((b + len) * PPQ) - 2);
        ev.push([t0, [0x90 | p.ch, m, Math.max(1, Math.min(127, Math.round(v * 127)))], 1], [t1, [0x80 | p.ch, m, 0], 0]);
      }
      tracks.push(track(ev));
    }
    const head = [0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (PPQ >> 8) & 255, PPQ & 255];
    return new Uint8Array([...head, ...tracks.flat()]).buffer;
  }

  // ---------- helpers for writing songs ----------
  const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const note = s => { const m = /^([A-G])(#|b)?(-?\d)$/.exec(s); return 12 * (+m[3] + 1) + N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
  const K = { kick: 36, snare: 38, hat: 42, open: 46, crash: 49, ride: 51, t1: 50, t2: 48, t3: 45, f1: 43, clap: 39 };
  // a melody as 'E5:1 E5:1 F5:1 G5:1 ...' (rest '-:1'); returns notes from a start beat
  const line = (src, start = 0, vel = .8) => { const out = []; let b = start; for (const tok of src.trim().split(/\s+/)) { const [p, l] = tok.split(':'); const len = +l; if (p !== '-') out.push([b, note(p), len * .95, vel]); b += len; } return out; };
  // chords: one chord a bar, as note names; held as a pad, or struck on given beats
  const chords = (list, bars, { hits = [0], len = 4, vel = .5 } = {}) => { const out = []; for (let i = 0; i < bars; i++) { const c = list[i % list.length]; for (const h of hits) for (const s of c) out.push([i * 4 + h, note(s), len, vel]); } return out; };

  // ---------- the shelf ----------
  // Gated '84 (written for the lab): a mid-tempo eighties groove, big snare on 2 and 4, a tom roll every fourth bar, synth bass and pads
  function gated() {
    const bars = 16, d = [], prog = [['A2', 'A3'], ['F2', 'F3'], ['C3', 'C4'], ['G2', 'G3']];
    for (let i = 0; i < bars; i++) { const o = i * 4, fill = i % 4 === 3;
      if (i % 4 === 0) d.push([o, K.crash, 1, .9]);
      d.push([o, K.kick, .5, .95], [o + 1.5, K.kick, .5, .7], [o + 2.5, K.kick, .5, .85]);
      d.push([o + 1, K.snare, .5, 1]);
      if (!fill) { d.push([o + 3, K.snare, .5, 1]); for (let h = 0; h < 8; h++) d.push([o + h / 2, K.hat, .25, h % 2 ? .45 : .7]); }
      else { for (let h = 0; h < 4; h++) d.push([o + h / 2, K.hat, .25, .6]); [K.t1, K.t1, K.t2, K.t2, K.t3, K.t3, K.f1, K.f1].forEach((t, k) => d.push([o + 2 + k / 4, t, .25, .7 + k * .03])); }
    }
    const bass = []; for (let i = 0; i < bars; i++) { const r = note(prog[i % 4][0]); for (let h = 0; h < 8; h++) bass.push([i * 4 + h / 2, h === 6 ? r + 12 : r, .45, h % 2 ? .6 : .85]); }
    const pad = chords([['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4']], bars, { len: 3.9, vel: .38 });
    const mel = line('E5:1.5 D5:.5 C5:1 A4:1 | C5:1.5 A4:.5 F4:2 | G4:1 C5:1 E5:1 G5:1 | F5:1.5 E5:.5 D5:2'.replace(/\|/g, ''), 16, .75).concat(line('E5:1.5 D5:.5 C5:1 A4:1 C5:1.5 A4:.5 F4:2 G4:1 C5:1 E5:1 D5:1 C5:4', 48, .75));
    return { id: 'gated-84', title: "Gated '84", style: 'Eighties · 98 bpm', bpm: 98, by: 'Written for the lab',
      parts: [{ name: 'Drums', ch: 9, notes: d }, { name: 'Bass', ch: 0, prog: 38, notes: bass }, { name: 'Pad', ch: 1, prog: 89, notes: pad }, { name: 'Melody', ch: 2, prog: 4, notes: mel }] };
  }
  // Disco Night (written for the lab): four on the floor, open hat on the off-beat, octave bass, string stabs
  function disco() {
    const bars = 16, d = [], prog = [['D2'], ['G2'], ['C2'], ['F2']];
    for (let i = 0; i < bars; i++) { const o = i * 4;
      if (i % 8 === 0) d.push([o, K.crash, 1, .85]);
      for (let b = 0; b < 4; b++) { d.push([o + b, K.kick, .5, .95], [o + b + .5, K.open, .25, .6], [o + b, K.hat, .25, .45], [o + b + .25, K.hat, .25, .3], [o + b + .75, K.hat, .25, .3]); }
      d.push([o + 1, K.snare, .5, .9], [o + 3, K.snare, .5, .9], [o + 1, K.clap, .5, .6], [o + 3, K.clap, .5, .6]);
    }
    const bass = []; for (let i = 0; i < bars; i++) { const r = note(prog[i % 4][0]); for (let h = 0; h < 8; h++) bass.push([i * 4 + h / 2, h % 2 ? r + 12 : r, .4, h % 2 ? .7 : .9]); }
    const str = chords([['D4', 'F4', 'A4'], ['G3', 'Bb3', 'D4'], ['C4', 'E4', 'G4'], ['F3', 'A3', 'C4']], bars, { hits: [.5, 1.5, 2.5, 3.5], len: .35, vel: .42 });
    const mel = line('A5:1 F5:.5 D5:.5 A5:1 G5:1 F5:1.5 E5:.5 D5:2 | E5:1 G5:1 C6:1 Bb5:1 A5:2 - :2'.replace(/\|/g, '').replace('- :2', '-:2'), 32, .75);
    return { id: 'disco-night', title: 'Disco Night', style: 'Disco · 118 bpm', bpm: 118, by: 'Written for the lab',
      parts: [{ name: 'Drums', ch: 9, notes: d }, { name: 'Bass', ch: 0, prog: 33, notes: bass }, { name: 'Strings', ch: 1, prog: 48, notes: str }, { name: 'Melody', ch: 2, prog: 4, notes: mel }] };
  }
  // Ode to Joy (Beethoven, public domain): the theme on the xylophone, a light rock beat, bass and piano under it
  function ode() {
    const a = 'E5:1 E5:1 F5:1 G5:1 G5:1 F5:1 E5:1 D5:1 C5:1 C5:1 D5:1 E5:1';
    const theme = `${a} E5:1.5 D5:.5 D5:2 ${a} D5:1.5 C5:.5 C5:2 D5:1 D5:1 E5:1 C5:1 D5:1 E5:.5 F5:.5 E5:1 C5:1 D5:1 E5:.5 F5:.5 E5:1 D5:1 C5:1 D5:1 G4:2 ${a} D5:1.5 C5:.5 C5:2`;
    const mel = line(theme, 4, .85), bars = 17, d = [];
    for (let i = 1; i < bars; i++) { const o = i * 4; if (i === 1 || i === 9) d.push([o, K.crash, 1, .8]);
      d.push([o, K.kick, .5, .85], [o + 2, K.kick, .5, .8], [o + 1, K.snare, .5, .8], [o + 3, K.snare, .5, .8]); for (let h = 0; h < 8; h++) d.push([o + h / 2, K.hat, .25, h % 2 ? .35 : .55]); }
    d.push([0, 37, .5, .6], [1, 37, .5, .6], [2, 37, .5, .6], [3, 37, .5, .6]);   // (sticks count you in)
    const ch = [['C3', 'E3', 'G3'], ['G2', 'B2', 'D3'], ['C3', 'E3', 'G3'], ['G2', 'B2', 'D3']];
    const bass = [], piano = [];
    for (let i = 1; i < bars; i++) { const c = ch[(i - 1) % 4]; bass.push([i * 4, note(c[0]) - 12, 1.9, .8], [i * 4 + 2, note(c[2]) - 12, 1.9, .7]); for (const s of c) piano.push([i * 4, note(s) + 12, 1.8, .4], [i * 4 + 2, note(s) + 12, 1.8, .32]); }
    return { id: 'ode-to-joy', title: 'Ode to Joy', style: 'Beethoven · 112 bpm', bpm: 112, by: 'Public domain',
      parts: [{ name: 'Drums', ch: 9, notes: d }, { name: 'Bass', ch: 0, prog: 32, notes: bass }, { name: 'Piano', ch: 1, prog: 0, notes: piano }, { name: 'Melody', ch: 2, prog: 4, notes: mel }] };
  }
  // When the Saints Go Marching In (traditional, public domain): a march beat with a swing, tuba bass, the tune on top
  function saints() {
    const tune = 'C5:1 E5:1 F5:1 G5:5 C5:1 E5:1 F5:1 G5:5 C5:1 E5:1 F5:1 G5:2 E5:2 C5:2 E5:2 D5:6 E5:1 E5:1 D5:1 C5:3 C5:1 E5:2 G5:2 G5:1 F5:5 E5:1 F5:1 G5:2 E5:2 C5:2 D5:2 C5:6';
    const mel = line(tune, 3, .85), bars = 14, d = [];
    for (let i = 1; i < bars + 1; i++) { const o = i * 4; if (i === 1) d.push([o, K.crash, 1, .8]);
      d.push([o, K.kick, .5, .9], [o + 2, K.kick, .5, .8], [o + 1, K.snare, .5, .75], [o + 3, K.snare, .5, .8], [o + 3.66, K.snare, .33, .4]);
      for (let b = 0; b < 4; b++) d.push([o + b, K.ride, .5, .55], [o + b + .66, K.ride, .33, .4]); }
    const ch = [['C3'], ['C3'], ['C3'], ['G2'], ['G2'], ['G2'], ['C3'], ['C3'], ['F2'], ['F2'], ['C3'], ['G2'], ['C3'], ['C3']], bass = [], horn = [];
    ch.forEach(([r], i) => { const m = note(r) - 12; bass.push([(i + 1) * 4, m, .9, .85], [(i + 1) * 4 + 2, m + 7, .9, .7]); horn.push([(i + 1) * 4 + 1, m + 28, .4, .35], [(i + 1) * 4 + 3, m + 28, .4, .35]); });
    return { id: 'saints', title: 'When the Saints', style: 'Traditional · 132 bpm', bpm: 132, by: 'Public domain',
      parts: [{ name: 'Drums', ch: 9, notes: d }, { name: 'Tuba', ch: 0, prog: 58, notes: bass }, { name: 'Brass', ch: 1, prog: 61, notes: horn }, { name: 'Melody', ch: 2, prog: 4, notes: mel }] };
  }
  // (a speed-up: every note's beat goes through a curve, so the same bars come round faster each time; tempo stays one number in the file)
  const warp = (notes, f) => notes.map(([b, m, l, v]) => { const s = f(b), e = f(b + l); return [s, m, Math.max(.05, e - s), v]; });

  // The Entertainer (Scott Joplin, 1902, public domain): the rag's famous opening on the xylophone, an oom-pah piano and bass, brushes
  function entertainer() {
    const A = 'D5:.25 D#5:.25 E5:.25 C6:.5 E5:.25 C6:.5 E5:.25 C6:1.75';
    const tune = `${A} C6:.25 D6:.25 D#6:.25 E6:.25 C6:.25 D6:.25 E6:.5 B5:.25 D6:.5 C6:1.75 ${A} A5:.25 G5:.25 F#5:.25 A5:.25 C6:.25 E6:.5 D6:.25 C6:.25 A5:.25 D6:2 ${A} C6:.25 D6:.25 D#6:.25 E6:.25 C6:.25 D6:.25 E6:.5 B5:.25 D6:.5 C6:2.25`;
    const mel = line(tune, 4 - .75, .85), bars = 9, d = [], bass = [], piano = [];
    const ch = [['C3', ['E4', 'G4', 'C5']], ['C3', ['E4', 'G4', 'C5']], ['G2', ['F4', 'G4', 'B4']], ['C3', ['E4', 'G4', 'C5']], ['C3', ['E4', 'G4', 'C5']], ['A2', ['E4', 'A4', 'C5']], ['D3', ['F#4', 'A4', 'C5']], ['G2', ['F4', 'G4', 'B4']], ['C3', ['E4', 'G4', 'C5']]];
    ch.forEach(([r, c], k) => { const o = (k + 1) * 4, m = note(r);
      bass.push([o, m - 12, .9, .8], [o + 2, m - 5, .9, .7]);
      for (const s of c) piano.push([o + 1, note(s), .45, .38], [o + 3, note(s), .45, .38]);
      d.push([o, K.kick, .5, .6], [o + 2, K.kick, .5, .5], [o + 1, K.snare, .25, .32], [o + 3, K.snare, .25, .32]); for (let b = 0; b < 4; b++) d.push([o + b, K.ride, .5, .4], [o + b + .5, K.hat, .25, .25]); });
    return { id: 'entertainer', title: 'The Entertainer', style: 'Ragtime · 92 bpm', bpm: 92, by: 'Scott Joplin, public domain', best: 'Xylophone',
      parts: [{ name: 'Drums', ch: 9, notes: d }, { name: 'Bass', ch: 0, prog: 32, notes: bass }, { name: 'Piano', ch: 1, prog: 0, notes: piano }, { name: 'Melody', ch: 2, prog: 4, notes: mel }] };
  }

  // In the Hall of the Mountain King (Edvard Grieg, 1875, public domain): the creeping theme, four times round, faster and louder
  const KING = 'B3:.5 C#4:.5 D4:.5 E4:.5 F#4:.5 D4:.5 F#4:1 F4:.5 C#4:.5 F4:1 E4:.5 C4:.5 E4:1 B3:.5 C#4:.5 D4:.5 E4:.5 F#4:.5 D4:.5 F#4:.5 B4:.5 A4:.5 F#4:.5 D4:.5 F#4:.5 A4:2';
  const kingRoots = ['B1', 'F#1', 'B1', 'F#1'];
  function mountain() {
    const passes = 4, mel = [], bass = [], d = [];
    for (let k = 0; k < passes; k++) { const o = k * 16, up = k >= 2 ? 12 : 0, vel = .55 + k * .12;
      mel.push(...line(KING, o, vel).map(([b, m, l, v]) => [b, m + 24 + up, l, v]));
      kingRoots.forEach((r, i) => { for (let h = 0; h < 4; h++) bass.push([o + i * 4 + h, note(r) + (h % 2 ? 7 : 0), .4, .5 + k * .1]); });
      for (let b = 0; b < 16; b++) { d.push([o + b, K.kick, .25, .35 + k * .15]); if (k >= 1 && b % 2) d.push([o + b, K.snare, .25, .25 + k * .15]); if (k >= 2) d.push([o + b + .5, K.hat, .25, .3]); }
      if (k === passes - 1) d.push([o + 16, K.crash, 2, 1], [o + 16, K.kick, 1, 1]); }
    // the tempo climbs from 92 to about 176 bpm: each pass takes less time than the one before
    const R = [1, 1.3, 1.6, 1.9], S = [0, 16, 16 + 16 / 1.3, 16 + 16 / 1.3 + 16 / 1.6], f = b => { const k = Math.min(3, Math.floor(b / 16)); return S[k] + (b - 16 * k) / R[k]; };
    return { id: 'mountain-king', title: 'Hall of the Mountain King', style: 'Grieg · 92 → 176 bpm', bpm: 92, by: 'Edvard Grieg, public domain', best: 'Xylophone',
      parts: [{ name: 'Drums', ch: 9, notes: warp(d, f) }, { name: 'Bass', ch: 0, prog: 45, notes: warp(bass, f) }, { name: 'Melody', ch: 2, prog: 4, notes: warp(mel, f) }] };
  }
  // Mountain King Rock (the same theme of Grieg's, arranged for the lab): a quiet start, a gated eighties beat, a double-kick finale
  function mountainRock() {
    const passes = 4, d = [], bass = [], gtr = [], mel = [];
    for (let k = 0; k < passes; k++) { const o = k * 16;
      mel.push(...line(KING, o, .7).map(([b, m, l, v]) => [b, m + 12, l, v]));
      kingRoots.forEach((r, i) => { for (let h = 0; h < 8; h++) bass.push([o + i * 4 + h / 2, note(r) + 12, .45, k ? .85 : .5]); if (k >= 1) for (const s of [0, 7, 12]) gtr.push([o + i * 4, note(r) + 24 + s, 3.8, .45]); });
      for (let bar = 0; bar < 4; bar++) { const b0 = o + bar * 4, fill = bar === 3 && k < 3;
        if (k === 0) { d.push([b0, K.kick, .5, .6]); for (let h = 0; h < 8; h++) d.push([b0 + h / 2, K.hat, .25, .35]); continue; }
        if (bar === 0) d.push([b0, K.crash, 1, .9]);
        d.push([b0, K.kick, .5, .95], [b0 + 2.5, K.kick, .5, .85], [b0 + 1, K.snare, .5, 1]);
        if (k === 3) for (let h = 0; h < 16; h++) d.push([b0 + h / 4, K.kick, .2, .6 + (h % 4 ? 0 : .3)]);
        if (fill) { [K.t1, K.t1, K.t2, K.t2, K.t3, K.t3, K.f1, K.f1].forEach((t, j) => d.push([b0 + 2 + j / 4, t, .25, .75 + j * .03])); }
        else { d.push([b0 + 3, K.snare, .5, 1]); for (let h = 0; h < 8; h++) d.push([b0 + h / 2, k === 3 ? K.ride : K.hat, .25, h % 2 ? .45 : .7]); } } }
    d.push([64, K.crash, 2, 1], [64, K.kick, 1, 1], [64, K.f1, 1, .9]);
    return { id: 'mountain-rock', title: 'Mountain King Rock', style: 'Grieg as eighties rock · 132 bpm', bpm: 132, by: 'Grieg, public domain; arranged for the lab', best: 'Drums',
      parts: [{ name: 'Drums', ch: 9, notes: d }, { name: 'Bass', ch: 0, prog: 34, notes: bass }, { name: 'Guitar', ch: 1, prog: 30, notes: gtr }, { name: 'Melody', ch: 2, prog: 81, notes: mel }] };
  }

  // William Tell Overture, the finale (Gioachino Rossini, 1829, public domain): the gallop, da-da-dum on the snare and the kick
  function tell() {
    const g = 'G4:.5 G4:.25 G4:.25 ', gal = g + g + 'G4:.5 G4:.25 G4:.25 C5:.5 D5:.5 E5:1.5 -:.5 ';
    const tune = gal + g + g + 'G4:.5 G4:.25 G4:.25 C5:.5 E5:.5 D5:1.5 -:.5 ' + g + g + 'G4:.5 G4:.25 G4:.25 C5:.5 D5:.5 E5:1 C5:.5 E5:.5 G5:1.5 F5:.5 D5:.5 B4:.5 C5:2';
    const mel = line(tune + ' -:2 ' + tune, 4, .85), d = [], bass = [], brass = [];   // (the gallop twice)
    const end = mel[mel.length - 1][0] + 2, bars = Math.ceil(end / 4);
    for (let i = 1; i < bars; i++) { const o = i * 4, r = [note('C2'), note('C2'), note('G1'), note('C2')][(i - 1) % 4];
      if (i % 4 === 1) d.push([o, K.crash, 1, .9]);
      for (let b = 0; b < 4; b++) { d.push([o + b, K.kick, .25, .9], [o + b + .5, K.snare, .2, .55], [o + b + .75, K.snare, .2, .45], [o + b, K.hat, .2, .5]); bass.push([o + b, r + (b % 2 ? 7 : 0), .45, .8]); }
      d.push([o + 1, K.snare, .4, 1], [o + 3, K.snare, .4, 1]);
      for (const s of [12, 16, 19]) brass.push([o, r + 24 + s, .4, .45], [o + 2, r + 24 + s, .4, .4]); }
    d.push([0, 37, .5, .6], [1, 37, .5, .6], [2, 37, .5, .6], [3, 37, .5, .6]);
    return { id: 'william-tell', title: 'William Tell Gallop', style: 'Rossini · 150 bpm', bpm: 150, by: 'Gioachino Rossini, public domain', best: 'Drums',
      parts: [{ name: 'Drums', ch: 9, notes: d }, { name: 'Bass', ch: 0, prog: 33, notes: bass }, { name: 'Brass', ch: 1, prog: 61, notes: brass }, { name: 'Melody', ch: 2, prog: 56, notes: mel }] };
  }

  const list = [gated(), mountainRock(), tell(), disco(), entertainer(), mountain(), ode(), saints()];
  // (which instrument each suits best: shown on the shelf)
  for (const s of list) s.best = s.best || ({ 'gated-84': 'Drums', 'disco-night': 'Drums', 'ode-to-joy': 'Xylophone', saints: 'Xylophone' })[s.id] || 'Drums';

  // ---------- the band: a small synth for General MIDI programs (families, not exact instruments) ----------
  function Synth(ctx, out) {
    const bus = ctx.createGain(); bus.gain.value = .55; bus.connect(out);
    const fam = p => p < 8 ? 'keys' : p < 16 ? 'bell' : p < 24 ? 'organ' : p < 32 ? 'guitar' : p < 40 ? 'bass' : p < 56 ? 'strings' : p < 64 ? 'brass' : p < 80 ? 'reed' : p < 88 ? 'lead' : p < 96 ? 'pad' : 'keys';
    const TONE = {   // wave, attack, decay to, release, lowpass, gain
      keys: ['triangle', .004, .35, .25, 3200, .5], bell: ['sine', .002, .2, .6, 6000, .45], organ: ['square', .01, .8, .08, 1800, .22],
      guitar: ['sawtooth', .004, .25, .15, 2200, .3], bass: ['sawtooth', .006, .55, .08, 700, .6], strings: ['sawtooth', .12, .8, .35, 2600, .2],
      brass: ['sawtooth', .04, .7, .12, 1900, .28], reed: ['square', .03, .7, .1, 2000, .2], lead: ['square', .01, .7, .1, 2600, .2], pad: ['sawtooth', .3, .85, .6, 1500, .16] };
    const voices = new Set();
    return {
      bus,
      note(n, at, speed = 1) {
        const [wave, a, sus, rel, lp, g] = TONE[fam(n.prog)], t0 = ctx.currentTime + at, len = Math.max(.06, n.d / speed);
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), v = ctx.createGain();
        o.type = wave; o.frequency.value = 440 * Math.pow(2, (n.m - 69) / 12); if (wave === 'sawtooth' && fam(n.prog) === 'strings') o.detune.value = (Math.random() - .5) * 14;
        f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = .7;
        const peak = g * (.35 + .65 * n.vel) * .32;
        v.gain.setValueAtTime(0, t0); v.gain.linearRampToValueAtTime(peak, t0 + a); v.gain.setTargetAtTime(peak * sus, t0 + a, .18);
        v.gain.setTargetAtTime(0, t0 + len, rel / 3);
        o.connect(f); f.connect(v); v.connect(bus); o.start(t0); o.stop(t0 + len + rel + .1);
        voices.add(o); o.onended = () => voices.delete(o);
      },
      hush() { for (const o of voices) try { o.stop(); } catch (e) {} voices.clear(); },
    };
  }

  // ---------- your own files: whatever .mid sits in songs-private/ (served by the local server; never in git, never on the public page) ----------
  // where each file came from: songs-private/sources.json = { "file.mid": { "title": "…", "from": "https://…", "licence": "personal use only" } }
  async function privateFiles() {
    try {
      const r = await fetch('songs-private/', { cache: 'no-store' }); if (!r.ok) return [];
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      let src = {}; try { const s = await fetch('songs-private/sources.json', { cache: 'no-store' }); if (s.ok) src = await s.json(); } catch (e) {}
      return [...doc.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => /\.(mid|midi)$/i.test(h)).map(h => {
        const file = decodeURIComponent(h), m = src[file] || {};
        return { name: m.title || file.replace(/\.(mid|midi)$/i, ''), url: 'songs-private/' + h, from: m.from || '', licence: m.licence || 'source not noted' };
      });
    } catch (e) { return []; }
  }
  window.SONGS = { list, midi, Synth, privateFiles };
})();
