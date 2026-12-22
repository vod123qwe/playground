// The visitor's own pictures: a file becomes a square texture with the photo in the middle, and its greys come from the depth model or from a grey map of theirs.
import * as THREE from 'three';
import { N, formOf, lay } from './relief.js';

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export const open = (file) => createImageBitmap(file, { imageOrientation: 'from-image' });
export function asPhoto(img, most) {   // → { photo, form, wide }
  const form = formOf(img.width, img.height), wide = Math.round(Math.min(most, Math.max(512, Math.max(img.width / form[0], img.height / form[1])))), c = canvas(wide, wide), x = c.getContext('2d');
  const w = form[0] * wide, h = form[1] * wide, l = (wide - w) / 2, t = (wide - h) / 2; x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(l, t, w, h);
  for (const k of [24, 12, 6, 3, 1]) x.drawImage(img, l - k, t - k, w + 2 * k, h + 2 * k);   // (a little of it past the edge, so the edge has no seam)
  x.drawImage(img, l, t, w, h);
  const photo = new THREE.CanvasTexture(c); photo.colorSpace = THREE.SRGBColorSpace; photo.anisotropy = 8; return { photo, form, wide };
}
const small = (img, most) => { const k = Math.min(1, most / Math.max(img.width, img.height)), c = canvas(Math.max(2, Math.round(img.width * k)), Math.max(2, Math.round(img.height * k))), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height); };
export function asGrey(img, form) { const { data: d, width: w, height: h } = small(img, 1024); return lay(w, h, (i) => (d[i * 4] * .2126 + d[i * 4 + 1] * .7152 + d[i * 4 + 2] * .0722) / 255, form); }

let worker = null, last = 0; const jobs = new Map();
function hire() {
  worker = new Worker(new URL('./depth-worker.js' + (location.search.includes('cpu') ? '?cpu' : ''), import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: m }) => { const j = jobs.get(m.id); if (!j) return; if (m.step) return j.tell(m); jobs.delete(m.id); m.error ? j.no(new Error(m.error)) : j.yes(m); };
  worker.onerror = (e) => { for (const j of jobs.values()) j.no(new Error(e.message || 'worker')); jobs.clear(); worker = null; };
}
export async function depth(img, form, tell) {   // → the greys, 0 the farthest … 1 the nearest
  if (!worker) hire(); const { data, width: w, height: h } = small(img, 770), id = ++last;
  const r = await new Promise((yes, no) => { jobs.set(id, { yes, no, tell }); worker.postMessage({ id, rgba: data, w, h }, [data.buffer]); });
  const s = Float32Array.from(r.data).sort(), a = s[Math.floor(s.length * .004)], b = s[Math.floor(s.length * .996)], k = 1 / Math.max(1e-6, b - a);   // (a few stray pixels do not set the scale)
  return { raw: lay(r.w, r.h, (i) => Math.min(1, Math.max(0, (r.data[i] - a) * k)), form), on: r.on, ms: r.ms };
}
