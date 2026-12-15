// Iskra pins: the sheets Jarek pins in Iskra, kept for the lab's Notes wall.
// GET  /api/pins              → the list (public: it is lab content)
// POST /api/pins {action:'pin', pin} | {action:'unpin', id}   (needs the header x-pins-key = PINS_KEY)
import { getStore } from '@netlify/blobs';

const ORIGINS = ['https://vod123qwe.github.io', 'http://localhost:8804', 'http://127.0.0.1:8804'];
const MAX = 1000, KINDS = ['pick', 'technique', 'view', 'wild'];
const cors = req => { const o = req.headers.get('origin'); return { 'access-control-allow-origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-pins-key', vary: 'origin' }; };
const json = (req, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors(req) } });
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
// (only the fields a sheet has, trimmed, so nothing else can be stored)
function clean(p) {
  if (!p || typeof p !== 'object' || !/^\d{4}-\d{2}-\d{2}#\d{1,2}$/.test(p.id || '')) return null;
  const link = str(p.link, 500);
  return { id: p.id, date: p.id.slice(0, 10), kind: KINDS.includes(p.kind) ? p.kind : 'pick', art: str(p.art, 40), title: str(p.title, 160), what: str(p.what, 1200), you: str(p.you, 1200),
    source: str(p.source, 160), link: /^https:\/\//.test(link) ? link : '', pinnedAt: Number.isFinite(p.pinnedAt) ? p.pinnedAt : Date.now() };
}

export default async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const store = getStore({ name: 'iskra', consistency: 'strong' });
  const list = (await store.get('pins', { type: 'json' })) || [];
  if (req.method === 'GET') return json(req, list);
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);
  const key = process.env.PINS_KEY;
  if (!key || req.headers.get('x-pins-key') !== key) return json(req, { error: 'key' }, 401);
  let body; try { body = await req.json(); } catch { return json(req, { error: 'body' }, 400); }
  let next = list;
  if (body.action === 'pin') { const p = clean(body.pin); if (!p) return json(req, { error: 'pin' }, 400); next = [...list.filter(q => q.id !== p.id), p].slice(-MAX); }
  else if (body.action === 'unpin') { next = list.filter(q => q.id !== body.id); }
  else return json(req, { error: 'action' }, 400);
  await store.setJSON('pins', next);
  return json(req, next);
};

export const config = { path: '/api/pins' };
