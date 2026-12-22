// The depth of a photo, worked out on this device: Depth Anything V2 Small (Apache 2.0) through Transformers.js, off the main thread.
// In: { id, rgba, w, h }. Out: { id, step: 'model', part } while the model comes down, then { id, w, h, data } (bigger = nearer) or { id, error }.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2', MODEL = 'onnx-community/depth-anything-v2-small';
let ready = null, on = null;
async function get(tell) {
  const { pipeline } = await import(LIB), sizes = {}, note = (e) => { if (e.status === 'progress' && /onnx/.test(e.file) && e.total) { sizes[e.file] = [e.loaded, e.total]; const l = Object.values(sizes); tell(l.reduce((n, x) => n + x[0], 0) / l.reduce((n, x) => n + x[1], 0)); } };
  let gpu = false; if (!self.location.search.includes('cpu')) try { gpu = !!(await navigator.gpu?.requestAdapter())?.features.has('shader-f16'); } catch { }
  if (gpu) try { const p = await pipeline('depth-estimation', MODEL, { device: 'webgpu', dtype: 'q4f16', progress_callback: note }); on = 'webgpu'; return p; } catch { }
  const p = await pipeline('depth-estimation', MODEL, { device: 'wasm', dtype: 'q8', progress_callback: note }); on = 'wasm';
  const size = p.processor?.image_processor?.size ?? p.processor?.size; if (size) size.width = size.height = 392;   // (no graphics card: a smaller look, about twice as fast)
  return p;
}
let line = Promise.resolve();
onmessage = ({ data: { id, rgba, w, h } }) => { line = line.then(async () => {
  try {
    ready ??= get((part) => postMessage({ id, step: 'model', part })).catch((e) => { ready = null; throw e; });
    const p = await ready, { RawImage } = await import(LIB); postMessage({ id, step: 'look' }); const t = performance.now();
    const { predicted_depth: d } = await p(new RawImage(rgba, w, h, 4)), [H, W] = d.dims.slice(-2), data = Float32Array.from(d.data);
    postMessage({ id, w: W, h: H, data, on, ms: Math.round(performance.now() - t) }, [data.buffer]);
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
}); };
