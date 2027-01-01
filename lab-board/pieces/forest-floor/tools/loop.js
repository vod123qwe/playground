// (a picture at rest is not drawn any more, so its last frame is kept)
// Forest Floor, for checking only: one stage of ?tech= as raw 520 x 390 frames in a single file, for the Techniques page (works in a hidden window too, where pictures one by one are slow).
//   await import('./tools/loop.js'); await ffLoop('sleep', 210, 30)   (crop 0.5: the middle half, so that single pixels can be seen)   then: python tools/loop.py <folder> sleep sleeping-leaves
window.ffLoop = async (name, n = 210, before = 0, { to = 'http://localhost:8871/', crop = 1, cy = 0.5 } = {}) => {
  while (!window.__ready) await new Promise((r) => setTimeout(r, 100)); window.__halt = true; const { E, step } = window.__ff, W = 520, H = 390, c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(W * H * 3 * n); x.imageSmoothingQuality = 'high'; let o = 0;
  for (let i = -before; i < n; i++) { step(1 / 30); if (i >= 0) { const cw = E.canvas.width * crop, ch = cw * 3 / 4; if (!E.asleep) x.drawImage(E.canvas, (E.canvas.width - cw) / 2, (E.canvas.height - ch) * cy, cw, ch, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data; for (let k = 0; k < d.length; k += 4) { out[o++] = d[k]; out[o++] = d[k + 1]; out[o++] = d[k + 2]; } } await E.dev.queue.onSubmittedWorkDone(); }
  await fetch(to + 'loop_' + name + '.png', { method: 'POST', body: out }); return n;
};
