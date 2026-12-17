// The price data: the same market.json that tessel.cc shows, built hourly from
// the models.dev catalog by scripts/build_market.py. Cached for five minutes.

import { HttpError } from './util.js';

let M = null; // { data, at, byId, byShort }
let lastTry = 0;

function index(data) {
  const byId = new Map(), byShort = new Map(), seen = new Map();
  for (const m of data.models) {
    byId.set(m.id.toLowerCase(), m);
    const short = m.id.split('/').pop().toLowerCase();
    seen.set(short, (seen.get(short) || 0) + 1);
    byShort.set(short, m);
  }
  for (const [k, n] of seen) if (n > 1) byShort.delete(k); // ambiguous short names need the full id
  return { data, at: Date.now(), byId, byShort };
}

export async function market(env) {
  if (M && Date.now() - M.at < 300e3) return M;
  if (M && Date.now() - lastTry < 60e3) return M; // a refresh just failed: keep the old copy a little longer
  lastTry = Date.now();
  try {
    const r = await fetch(env.MARKET_URL, { headers: { accept: 'application/json' }, cf: { cacheTtl: 120 } });
    if (!r.ok) throw new Error('status ' + r.status);
    const data = await r.json();
    if (!data || !Array.isArray(data.models) || !data.models.length) throw new Error('no models');
    M = index(data);
  } catch (e) {
    if (!M) throw new HttpError(503, 'Model prices could not be loaded. Try again in a minute.', 'market_unavailable');
  }
  return M;
}

export function findModel(m, name) {
  const n = String(name || '').trim().toLowerCase();
  return m.byId.get(n) || m.byShort.get(n) || null;
}

export const makerPrice = (model) => (model.official ? model.official.in : null);
