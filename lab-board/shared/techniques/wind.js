/* One wind for everything: one technique, used by the pieces themselves (Forest Floor). Change it here and every piece gets it. An ES module without drawing.
   Gusts travel over the ground as a few overlapping waves. Everything that should move asks the same small function how hard it blows at its own place and moment,
   so the near leaf bends before the far one and the whole scene moves as if in one air. The processor and the graphics card work out the same number.

   gust(x, z, t)     0.1 (still air) .. 1 (the middle of a gust), x and z on the ground, t in seconds
   GUST              the same in WGSL: put it in a shader and call gust(p.xz, t)
   WIND              the direction it blows, [x, z], length 1
   spring(s, goal, hz, damp, dt)   lets s.o (an offset, [x, y, z]) swing towards goal; s.v is its speed. hz how stiff, damp 0.1 sways long .. 1 no swaying

   A stalk:  const g = gust(x, z, t) * strength;  spring(s, [WIND[0] * g * 0.15, 0, WIND[1] * g * 0.15], 1.7, 0.15, dt)
   Give neighbours a slightly different hz, otherwise they nod together like a machine. */
export const WIND = [0.83, -0.56];

export function gust(x, z, t) {
  const a = (x * WIND[0] + z * WIND[1]) * 0.42 - t * 1.25, b = (z * WIND[0] - x * WIND[1]) * 0.30 + t * 0.37;   // along the wind, and slowly across it
  const s = Math.sin(a) + 0.6 * Math.sin(a * 1.83 + b * 1.3 + 1.7) + 0.4 * Math.sin(b * 2.1 - a * 0.47 + 0.6), k = Math.min(1, Math.max(0, (s + 0.7) / 2.5));
  return 0.10 + 0.90 * k * k * (3 - 2 * k);
}

export const GUST = /* wgsl */`
fn gust(p: vec2f, t: f32) -> f32 {
  let d = vec2f(${WIND[0]}, ${WIND[1]}); let a = dot(p, d) * 0.42 - t * 1.25; let b = (p.y * d.x - p.x * d.y) * 0.30 + t * 0.37;
  return 0.10 + 0.90 * smoothstep(0.0, 1.0, (sin(a) + 0.6 * sin(a * 1.83 + b * 1.3 + 1.7) + 0.4 * sin(b * 2.1 - a * 0.47 + 0.6) + 0.7) / 2.5);
}`;

export function spring(s, goal, hz, damp, dt) {
  const w = Math.PI * 2 * hz, n = Math.max(1, Math.ceil(dt * w / 0.45)), h = dt / n;   // (small enough steps for it never to blow up, however late the frame is)
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { s.v[a] += (w * w * (goal[a] - s.o[a]) - 2 * damp * w * s.v[a]) * h; s.o[a] += s.v[a] * h; }
}
