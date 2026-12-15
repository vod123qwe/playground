// Iskra pins, shared by the pad and the lab's Notes wall. Pins are kept in this browser at once, and sent to the small save service
// (Netlify) when this device has the write key. The key arrives once through a link ending in #key=…; it stays in this browser only.
window.Pins = (() => {
  const API = 'https://iskra-pins-d6f0e3.netlify.app/api/pins', PK = 'iskra.pins', KK = 'iskra.key';
  const m = location.hash.match(/key=([\w-]+)/); if (m) { try { localStorage.setItem(KK, m[1]); } catch { } history.replaceState(null, '', location.pathname + location.search); }
  const key = () => { try { return localStorage.getItem(KK); } catch { return null; } };
  const read = () => { try { return JSON.parse(localStorage.getItem(PK) || '[]'); } catch { return []; } };
  const write = l => { try { localStorage.setItem(PK, JSON.stringify(l)); } catch { } };
  async function post(body) { const k = key(); if (!k) return null; const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', 'x-pins-key': k }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(r.status); return r.json(); }
  // (the service is the truth: a pin it once had and has no more was unpinned elsewhere; a pin it never had still goes up)
  async function sync() { let remote; try { const r = await fetch(API, { cache: 'no-store' }); if (!r.ok) return read(); remote = await r.json(); } catch { return read(); }
    const ids = new Set(remote.map(p => p.id)); let local = read().filter(p => !p.s || ids.has(p.id));
    if (key()) for (const p of local.filter(p => !p.s)) { try { await post({ action: 'pin', pin: p }); ids.add(p.id); remote.push(p); } catch { } }
    const merged = [...remote.map(p => ({ ...p, s: 1 })), ...local.filter(p => !ids.has(p.id))]; write(merged); return merged; }
  function pin(p) { write([...read().filter(q => q.id !== p.id), p]);
    post({ action: 'pin', pin: p }).then(r => { if (r) write(read().map(q => q.id === p.id ? { ...q, s: 1 } : q)); }).catch(() => { }); }
  function unpin(id) { write(read().filter(q => q.id !== id)); post({ action: 'unpin', id }).catch(() => { }); }
  const setKey = k => { try { localStorage.setItem(KK, k.trim()); } catch { } };
  // (inside the lab, links that lead to the other space ask the lab to switch tabs instead)
  const inLab = window.top !== window && new URLSearchParams(location.search).get('in') === 'lab';
  if (inLab) document.addEventListener('click', e => { const a = e.target.closest('a[data-lab]'); if (!a) return; e.preventDefault(); parent.postMessage({ lab: a.dataset.lab }, location.origin); });
  return { read, sync, pin, unpin, setKey, inLab, hasKey: () => !!key() };
})();
