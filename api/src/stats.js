// Provider performance, measured from the requests sent through Tessel.
//
// Every attempt adds to one row per provider, model and UTC day: answered or
// failed, time to first token (streamed answers) and output speed. Counts and
// times only: no user, key, prompt or reply. Routing reads the last 7 days.

import { nowIso } from './util.js';

export const WINDOW_DAYS = 7;
const TYPICAL_REPLY = 300; // output tokens, to weigh first-token time against speed
const CACHE_MS = 60e3;

// Failures that say something about the provider. A refused key (401, 402, 403)
// or a refused request (400, 413, 422) says something about the caller instead.
const PROVIDER_FAULT = new Set([0, 404, 408, 409, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 529]);

const day = (ms = Date.now()) => nowIso(ms).slice(0, 10);

// sample: { provider, model, ok, status, ttft, genMs, genTokens }
export function sampleStatement(env, s) {
  if (!s.provider || !s.model) return null;
  const fail = !s.ok && PROVIDER_FAULT.has(Number(s.status) || 0);
  if (!s.ok && !fail) return null;
  const ttft = s.ok && s.ttft > 0 ? Math.round(s.ttft) : 0;
  const gen = s.ok && s.genTokens >= 8 && s.genMs >= 50 ? [Math.round(s.genMs), Math.round(s.genTokens)] : [0, 0];
  return env.DB.prepare(
    `INSERT INTO provider_stats (provider, model, day, ok, fails, ttft_ms, ttft_n, gen_ms, gen_tokens)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (provider, model, day) DO UPDATE SET
       ok = ok + excluded.ok, fails = fails + excluded.fails,
       ttft_ms = ttft_ms + excluded.ttft_ms, ttft_n = ttft_n + excluded.ttft_n,
       gen_ms = gen_ms + excluded.gen_ms, gen_tokens = gen_tokens + excluded.gen_tokens`,
  ).bind(s.provider, s.model, day(), s.ok ? 1 : 0, fail ? 1 : 0, ttft, ttft ? 1 : 0, gen[0], gen[1]);
}

let CACHE = { at: 0, rows: null };

// { 'provider|model': { ok, fails, ttft, tps } } over the last WINDOW_DAYS
export async function performance(env) {
  if (CACHE.rows && Date.now() - CACHE.at < CACHE_MS) return CACHE.rows;
  const since = day(Date.now() - (WINDOW_DAYS - 1) * 864e5);
  const out = {};
  try {
    const r = await env.DB.prepare(
      `SELECT provider, model, SUM(ok) AS ok, SUM(fails) AS fails, SUM(ttft_ms) AS ttft_ms, SUM(ttft_n) AS ttft_n,
              SUM(gen_ms) AS gen_ms, SUM(gen_tokens) AS gen_tokens
       FROM provider_stats WHERE day >= ? GROUP BY provider, model`,
    ).bind(since).all();
    for (const x of r.results || []) {
      out[x.provider + '|' + x.model] = {
        ok: x.ok, fails: x.fails,
        ttft: x.ttft_n ? x.ttft_ms / x.ttft_n : null,
        tps: x.gen_ms ? (x.gen_tokens * 1000) / x.gen_ms : null,
      };
    }
  } catch (e) {
    console.error('stats not read', String(e && e.message));
  }
  CACHE = { at: Date.now(), rows: out };
  return out;
}
export const forgetCache = () => (CACHE = { at: 0, rows: null });

// Success rate with one imagined success and one imagined failure, so a
// provider with no history sits in the middle rather than at either end.
export const successRate = (p) => (p ? (p.ok + 1) / (p.ok + p.fails + 2) : 0.5);

// Expected seconds for a typical reply; null when nothing was measured.
export function expectedSeconds(p, fallbackTtft) {
  if (!p || (p.ttft == null && p.tps == null)) return null;
  const ttft = (p.ttft != null ? p.ttft : fallbackTtft) / 1000;
  return p.tps ? ttft + TYPICAL_REPLY / p.tps : null;
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Orders priced steps ({ model, offer }) for a route. Steps arrive cheapest first.
// - price: as they are.
// - speed: fastest expected reply first; unmeasured offers count as the median.
// - reliability: highest success rate first, then cheapest.
// - balanced: price, speed and reliability ranks, weighted 2:1:1.
export function order(steps, route, perf) {
  if (route === 'price' || steps.length < 2) return steps.map((s) => ({ ...s, perf: perf[s.offer.pid + '|' + s.model.id] || null }));
  const rows = steps.map((s, i) => ({ ...s, i, perf: perf[s.offer.pid + '|' + s.model.id] || null }));
  const ttftMed = median(rows.map((r) => r.perf && r.perf.ttft).filter((v) => v != null)) ?? 800;
  for (const r of rows) r.secs = expectedSeconds(r.perf, ttftMed);
  const secsMed = median(rows.map((r) => r.secs).filter((v) => v != null));
  for (const r of rows) {
    r.speed = r.secs ?? secsMed ?? 0; // lower is faster
    r.rel = successRate(r.perf); // higher is better
  }
  const rank = (key, dir) => {
    const sorted = [...rows].sort((a, b) => dir * (a[key] - b[key]) || a.i - b.i);
    const out = new Map();
    sorted.forEach((r, k) => out.set(r, k));
    return out;
  };
  let sorted;
  if (route === 'speed') sorted = [...rows].sort((a, b) => a.speed - b.speed || a.i - b.i);
  else if (route === 'reliability') sorted = [...rows].sort((a, b) => b.rel - a.rel || a.i - b.i);
  else {
    const rs = rank('speed', 1), rr = rank('rel', -1);
    const score = (r) => 2 * r.i + rs.get(r) + rr.get(r);
    sorted = [...rows].sort((a, b) => score(a) - score(b) || a.i - b.i);
  }
  return sorted.map(({ i, secs, speed, rel, ...s }) => s);
}

// Public view for GET /v1/stats: only pairs with at least five answers.
export async function publicStats(env) {
  const perf = await performance(env);
  const data = [];
  for (const [k, p] of Object.entries(perf)) {
    const n = p.ok + p.fails;
    if (p.ok < 5) continue;
    const [provider, model] = k.split('|');
    data.push({
      model, provider,
      success_rate: Math.round((p.ok / n) * 1000) / 1000,
      first_token_ms: p.ttft != null ? Math.round(p.ttft) : null,
      tokens_per_second: p.tps != null ? Math.round(p.tps * 10) / 10 : null,
    });
  }
  data.sort((a, b) => a.model.localeCompare(b.model) || b.success_rate - a.success_rate);
  return { object: 'list', window_days: WINDOW_DAYS, data };
}
