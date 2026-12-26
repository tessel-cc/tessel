// Tessel API gateway: a Cloudflare Worker with a D1 database.
//
// Public:   GET /v1/health, GET /v1/models, GET /v1/providers, GET /v1/stats
// tessel.cc: GET|POST /v1/free-chat                  (Tessel Chat, see freechat.js)
// API key or console sign-in:
//           POST /v1/chat/completions                 (OpenAI)
//           POST /v1/messages                         (Anthropic)
//           POST /v1beta/models/{model}:generateContent, :streamGenerateContent (Gemini)
//           GET /v1/receipts/:id
// Console sign-in only (tessel.cc):
//           GET /v1/account, DELETE /v1/account
//           POST /v1/account/keys, DELETE /v1/account/keys/:id
//           PUT|DELETE /v1/account/providers/:provider, POST /v1/account/providers/:provider/check
//           GET /v1/account/activity

import { HttpError, json, errorResponse, nowIso, randomString, randomId, sha256Hex, readJson, VERSION } from './util.js';
import { authenticate, ensureUser } from './auth.js';
import { seal, unseal, checkSecret, hint } from './vault.js';
import { market, makerPrice } from './market.js';
import { provider, providerIds } from './providers.js';
import { chatCompletions } from './chat.js';
import { anthropicMessages, anthropicError } from './anthropic.js';
import { geminiGenerate, geminiError } from './gemini.js';
import { publicStats } from './stats.js';
import { freeChat, freeChatStatus, freeChatEnabled } from './freechat.js';

const MAX_KEYS = 25;
const KEEP_DAYS = 30;

// ---------- CORS
// The account routes answer only the console's own origins. The model API
// answers any origin: it is authorised by a bearer key, never by cookies.
function cors(req, env, path) {
  const origin = req.headers.get('origin');
  const h = {
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'access-control-expose-headers': 'x-tessel-receipt, x-tessel-model, x-tessel-provider, x-tessel-provider-model, x-tessel-route, x-tessel-cost-usd',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
  if (path.startsWith('/v1/account') || path === '/v1/free-chat') {
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (origin && allowed.includes(origin)) h['access-control-allow-origin'] = origin;
    h['access-control-allow-headers'] = 'authorization, content-type';
  } else {
    h['access-control-allow-origin'] = '*';
    h['access-control-allow-headers'] = req.headers.get('access-control-request-headers') || 'authorization, content-type';
  }
  return h;
}

// ---------- public
async function health(env) {
  const out = { ok: true, version: VERSION, time: nowIso(), byok: true };
  try {
    const M = await market(env);
    out.market = { hash: M.data.hash, fetched: M.data.fetched, models: M.data.models.length };
  } catch {
    out.ok = false;
    out.market = null;
  }
  out.encryption = !!env.TESSEL_MASTER_KEY;
  out.protocols = ['openai', 'anthropic', 'gemini'];
  out.routes = ['price', 'speed', 'reliability', 'balanced'];
  out.free_chat = freeChatEnabled(env);
  try {
    await env.DB.prepare('SELECT 1').first();
    out.database = true;
  } catch {
    out.ok = false;
    out.database = false;
  }
  return json(out, out.ok ? 200 : 503);
}

async function models(env) {
  const M = await market(env);
  const created = (d) => (d ? Math.floor(Date.parse(d + 'T00:00:00Z') / 1000) || 0 : 0);
  return json({
    object: 'list',
    data: M.data.models.map((m) => ({
      id: m.id,
      object: 'model',
      created: created(m.released),
      owned_by: m.maker || 'open weights',
      name: m.name,
      context_length: m.ctx || null,
      open_weights: !!m.open,
      maker_price: m.official ? { provider: m.official.p, input: m.official.in, output: m.official.out } : null,
      offers: m.offers.map((o) => ({
        provider: o.pid || null, name: o.p, model: o.mid || null,
        input: o.in, output: o.out, cache_read: o.cache ?? null, context_length: o.ctx || null,
        byok: !!(o.pid && o.mid && provider(env, o.pid)),
        eligible: makerPrice(m) == null || o.in <= makerPrice(m),
      })),
    })),
    prices: { unit: 'USD per 1M tokens', source: 'models.dev', fetched: M.data.fetched, hash: M.data.hash },
  }, 200, { 'cache-control': 'public, max-age=120' });
}

function providers(env) {
  return json({
    object: 'list',
    data: providerIds(env).map((id) => ({ id, name: provider(env, id).name, host: new URL(provider(env, id).base).host })),
  }, 200, { 'cache-control': 'public, max-age=600' });
}

// ---------- receipts
function receiptOut(env, r) {
  const parse = (s) => {
    try {
      return JSON.parse(s || '[]');
    } catch {
      return [];
    }
  };
  return {
    id: r.id,
    object: 'tessel.receipt',
    created: r.created_at,
    model: r.model,
    provider: r.provider ? { id: r.provider, name: (provider(env, r.provider) || {}).name || r.provider } : null,
    provider_model: r.provider_model,
    status: r.status,
    stream: !!r.stream,
    route: r.route || 'price',
    protocol: r.protocol || 'openai',
    usage: r.tokens_in == null ? null : { prompt_tokens: r.tokens_in, completion_tokens: r.tokens_out, cached_tokens: r.tokens_cached },
    list_price: r.price_in == null ? null : { input: r.price_in, output: r.price_out, cache_read: r.price_cache, unit: 'USD per 1M tokens' },
    cost_usd: r.cost_usd,
    cost_note: 'Worked out from the provider\'s public list price. You pay the provider directly with your own key.',
    latency_ms: r.ms,
    first_token_ms: r.ttft_ms,
    attempts: parse(r.attempts),
    considered: parse(r.considered),
    prices_hash: r.market,
    note: r.note || null,
    api_key: r.key_id || null,
  };
}

async function receipt(env, who, id) {
  const r = await env.DB.prepare('SELECT * FROM requests WHERE id = ? AND user_id = ?').bind(id, who.userId).first();
  if (!r) throw new HttpError(404, 'No receipt with that id on your account.', 'receipt_not_found');
  return json(receiptOut(env, r));
}

// ---------- account (console)
async function account(env, who) {
  await ensureUser(env, who.userId);
  const [user, keys, provs, used] = await env.DB.batch([
    env.DB.prepare('SELECT id, created_at FROM users WHERE id = ?').bind(who.userId),
    env.DB.prepare('SELECT id, name, hint, created_at, last_used_at FROM api_keys WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC').bind(who.userId),
    env.DB.prepare('SELECT provider, hint, created_at FROM provider_keys WHERE user_id = ? ORDER BY provider').bind(who.userId),
    env.DB.prepare('SELECT COUNT(*) AS requests, COALESCE(SUM(cost_usd), 0) AS cost_usd, COALESCE(SUM(tokens_in), 0) AS tokens_in, COALESCE(SUM(tokens_out), 0) AS tokens_out FROM requests WHERE user_id = ? AND created_at >= ?').bind(who.userId, nowIso(Date.now() - KEEP_DAYS * 864e5)),
  ]);
  return json({
    user: user.results[0],
    keys: keys.results,
    providers: provs.results.map((p) => ({ ...p, name: (provider(env, p.provider) || {}).name || p.provider })),
    usage_30d: used.results[0],
  });
}

async function createKey(req, env, who) {
  await ensureUser(env, who.userId);
  const body = (await readJson(req, 4096)) || {};
  const name = String(body.name || 'API key').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60) || 'API key';
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ? AND revoked_at IS NULL').bind(who.userId).first();
  if (n.n >= MAX_KEYS) throw new HttpError(409, `You can have up to ${MAX_KEYS} API keys. Revoke one first.`, 'too_many_keys');
  const key = 'tsl_' + randomString(40);
  const row = { id: randomId('key_', 16), name, hint: 'tsl_…' + key.slice(-4), created_at: nowIso() };
  await env.DB.prepare('INSERT INTO api_keys (id, user_id, name, hint, hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(row.id, who.userId, row.name, row.hint, await sha256Hex(key), row.created_at).run();
  return json({ ...row, last_used_at: null, key, note: 'This is the only time the full key is shown. Store it somewhere safe.' }, 201);
}

async function revokeKey(env, who, id) {
  const r = await env.DB.prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL').bind(nowIso(), id, who.userId).run();
  if (!r.meta.changes) throw new HttpError(404, 'No active API key with that id.', 'key_not_found');
  return json({ id, revoked: true });
}

function knownProvider(env, id) {
  const p = provider(env, id);
  if (!p) throw new HttpError(404, `Tessel can't call "${id}" with your own key. GET /v1/providers lists the ones it can.`, 'unknown_provider');
  return p;
}

async function putProviderKey(req, env, who, id) {
  const p = knownProvider(env, id);
  await ensureUser(env, who.userId);
  const body = (await readJson(req, 8192)) || {};
  const problem = checkSecret(body.key);
  if (problem) throw new HttpError(400, problem, 'invalid_key');
  const secret = body.key.trim();
  const sealed = await seal(env, who.userId, id, secret);
  const row = { provider: id, name: p.name, hint: hint(secret), created_at: nowIso() };
  await env.DB.prepare(
    `INSERT INTO provider_keys (user_id, provider, secret, hint, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, provider) DO UPDATE SET secret = excluded.secret, hint = excluded.hint, created_at = excluded.created_at`,
  ).bind(who.userId, id, sealed, row.hint, row.created_at).run();
  return json(row);
}

async function deleteProviderKey(env, who, id) {
  const r = await env.DB.prepare('DELETE FROM provider_keys WHERE user_id = ? AND provider = ?').bind(who.userId, id).run();
  if (!r.meta.changes) throw new HttpError(404, 'You have no key stored for that provider.', 'key_not_found');
  return json({ provider: id, deleted: true });
}

// Asks the provider to list its models with the stored key: a cheap way to
// see whether the key works, without spending tokens.
async function checkProviderKey(env, who, id) {
  const p = knownProvider(env, id);
  const row = await env.DB.prepare('SELECT secret FROM provider_keys WHERE user_id = ? AND provider = ?').bind(who.userId, id).first();
  if (!row) throw new HttpError(404, 'You have no key stored for that provider.', 'key_not_found');
  const secret = await unseal(env, who.userId, id, row.secret);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15e3);
  const t = Date.now();
  try {
    const r = await fetch(p.base + '/models', { headers: { authorization: 'Bearer ' + secret, accept: 'application/json', 'user-agent': 'tessel-gateway/' + VERSION }, signal: ctl.signal });
    await r.arrayBuffer().catch(() => null);
    return json({ provider: id, ok: r.ok, status: r.status, ms: Date.now() - t,
      message: r.ok ? `${p.name} accepted the key.` : r.status === 401 || r.status === 403 ? `${p.name} refused the key (${r.status}).` : `${p.name} answered ${r.status}. The key may still work for chat.` });
  } catch {
    return json({ provider: id, ok: false, status: 0, ms: Date.now() - t, message: `${p.name} did not answer in time.` });
  } finally {
    clearTimeout(timer);
  }
}

async function activity(env, who, url) {
  const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit')) || 50));
  const r = await env.DB.prepare(
    `SELECT id, created_at, key_id, model, provider, provider_model, status, stream, tokens_in, tokens_out, tokens_cached, cost_usd, ms, ttft_ms
     FROM requests WHERE user_id = ? ORDER BY created_at DESC, id LIMIT ?`,
  ).bind(who.userId, limit).all();
  return json({ object: 'list', data: r.results });
}

async function deleteAccount(env, who) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM requests WHERE user_id = ?').bind(who.userId),
    env.DB.prepare('DELETE FROM provider_keys WHERE user_id = ?').bind(who.userId),
    env.DB.prepare('DELETE FROM api_keys WHERE user_id = ?').bind(who.userId),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(who.userId),
  ]);
  return json({ deleted: true });
}

// ---------- routing
async function route(req, env, ctx, url) {
  const { pathname: p } = url;
  const m = req.method;
  let g;

  if (m === 'GET' && (p === '/' || p === '/v1')) {
    return json({ name: 'Tessel API', version: VERSION, docs: 'https://tessel.cc/#docs', models: '/v1/models', health: '/v1/health' });
  }
  if (m === 'GET' && p === '/v1/health') return health(env);
  if (m === 'GET' && p === '/v1/models') return models(env);
  if (m === 'GET' && p === '/v1/providers') return providers(env);
  if (m === 'GET' && p === '/v1/stats') return json(await publicStats(env), 200, { 'cache-control': 'public, max-age=60' });

  if (p === '/v1/free-chat') {
    if (m === 'GET') return freeChatStatus(req, env);
    if (m === 'POST') return freeChat(req, env, ctx);
    throw new HttpError(405, 'Use GET or POST.', 'method_not_allowed');
  }
  if (p === '/v1/chat/completions') {
    if (m !== 'POST') throw new HttpError(405, 'Use POST.', 'method_not_allowed');
    return chatCompletions(req, env, ctx, await authenticate(req, env, 'any'));
  }
  if (p === '/v1/messages') {
    if (m !== 'POST') throw new HttpError(405, 'Use POST.', 'method_not_allowed');
    return anthropicMessages(req, env, ctx, await authenticate(req, env, 'any'));
  }
  if ((g = /^\/v1(?:beta)?\/models\/(.+):(generateContent|streamGenerateContent)$/.exec(p))) {
    if (m !== 'POST') throw new HttpError(405, 'Use POST.', 'method_not_allowed');
    return geminiGenerate(req, env, ctx, await authenticate(req, env, 'any'), decodeURIComponent(g[1]), g[2], url);
  }
  if (m === 'GET' && (g = /^\/v1\/receipts\/(req_[A-Za-z0-9]{8,40})$/.exec(p))) {
    return receipt(env, await authenticate(req, env, 'any'), g[1]);
  }

  if (p === '/v1/account' || p.startsWith('/v1/account/')) {
    const who = await authenticate(req, env, 'session');
    if (p === '/v1/account' && m === 'GET') return account(env, who);
    if (p === '/v1/account' && m === 'DELETE') return deleteAccount(env, who);
    if (p === '/v1/account/activity' && m === 'GET') return activity(env, who, url);
    if (p === '/v1/account/keys' && m === 'POST') return createKey(req, env, who);
    if ((g = /^\/v1\/account\/keys\/(key_[A-Za-z0-9]{8,40})$/.exec(p)) && m === 'DELETE') return revokeKey(env, who, g[1]);
    if ((g = /^\/v1\/account\/providers\/([a-z0-9.-]{2,40})$/.exec(p))) {
      if (m === 'PUT') return putProviderKey(req, env, who, g[1]);
      if (m === 'DELETE') return deleteProviderKey(env, who, g[1]);
    }
    if ((g = /^\/v1\/account\/providers\/([a-z0-9.-]{2,40})\/check$/.exec(p)) && m === 'POST') return checkProviderKey(env, who, g[1]);
  }
  throw new HttpError(404, `No such endpoint: ${m} ${p}`, 'not_found');
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const h = cors(req, env, url.pathname);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    let res;
    try {
      res = await route(req, env, ctx, url);
    } catch (e) {
      const known = e instanceof HttpError;
      if (!known) console.error('unhandled', e && e.stack ? e.stack : String(e));
      const status = known ? e.status : 500;
      const message = known ? e.message : 'Something went wrong in the Tessel gateway.';
      const extra = known ? e.extra || null : null;
      const code = known ? e.code : 'internal_error';
      const rh = extra && extra.receipt ? { 'x-tessel-receipt': extra.receipt } : {};
      // each protocol gets errors in its own shape, so its SDK shows them as they are
      if (url.pathname === '/v1/messages') res = json(anthropicError(status, message, { code, ...(extra || {}) }), status, rh);
      else if (/^\/v1(beta)?\/models\/.+:/.test(url.pathname)) res = json(geminiError(status, message, { reason: code, ...(extra || {}) }), status, rh);
      else res = errorResponse(status, message, code, extra, rh);
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(h)) out.headers.set(k, v);
    out.headers.set('x-content-type-options', 'nosniff');
    return out;
  },

  // Daily: receipts and provider statistics are kept for 30 days.
  async scheduled(event, env) {
    const cut = nowIso(Date.now() - KEEP_DAYS * 864e5);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM requests WHERE created_at < ?').bind(cut),
      env.DB.prepare('DELETE FROM provider_stats WHERE day < ?').bind(cut.slice(0, 10)),
      // Tessel Chat: per-visitor counts go after two days, daily totals after 30
      env.DB.prepare("DELETE FROM free_chat_usage WHERE day < ? AND who <> '*'").bind(nowIso(Date.now() - 2 * 864e5).slice(0, 10)),
      env.DB.prepare('DELETE FROM free_chat_usage WHERE day < ?').bind(cut.slice(0, 10)),
    ]);
  },
};
