// POST /v1/chat/completions: OpenAI-compatible, routed over the providers the
// caller has their own keys for (BYOK). The Anthropic and Gemini protocols
// (anthropic.js, gemini.js) translate their requests and come through here too.
//
// 1. Find the model (and any X-Tessel-Fallbacks models) in the price data.
// 2. Keep the offers of providers the caller has a key for, priced at or under
//    the model maker's own price (and under X-Tessel-Max-Price if set),
//    cheapest input price first. The maker wins a tie.
// 3. Order them by the route (X-Tessel-Route): price as above, or speed,
//    reliability or balanced, from the last 7 days of measured requests
//    (stats.js). Fallback models stay behind the model you asked for.
// 4. Call them in that order, at most three, moving on when a provider is
//    down, rate-limited or refuses the key.
// 5. Pass the reply through unchanged (streamed or not) and write a receipt:
//    model, provider, route, tokens, list prices and the cost at those prices.
//    Prompts and replies are never stored.

import { HttpError, errorResponse, nowIso, randomId, readJson, list, VERSION } from './util.js';
import { market, findModel, makerPrice } from './market.js';
import { provider } from './providers.js';
import { unseal } from './vault.js';
import { performance, order, sampleStatement } from './stats.js';

const MAX_BODY = 4 * 1048576;
const MAX_ATTEMPTS = 3;
const MOVE_ON = new Set([401, 402, 403, 404, 408, 409, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 529]);
const ROUTES = new Set(['price', 'speed', 'reliability', 'balanced']);

// A simple per-isolate limit, so one key can't run away with the Worker.
const BUCKETS = new Map();
function allow(userId, perMinute) {
  const now = Date.now();
  let b = BUCKETS.get(userId);
  if (!b || now - b.t > 60e3) b = { n: 0, t: now };
  b.n++;
  BUCKETS.set(userId, b);
  if (BUCKETS.size > 10000) BUCKETS.clear();
  return b.n <= perMinute;
}

const round = (v, d = 8) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);

export function costOf(usage, offer) {
  if (!usage || typeof usage !== 'object') return null;
  const tin = Number(usage.prompt_tokens) || 0;
  const tout = Number(usage.completion_tokens) || 0;
  const cached = Math.min(tin, Number(usage.prompt_tokens_details && usage.prompt_tokens_details.cached_tokens) || 0);
  const cachePrice = offer.cache != null ? offer.cache : offer.in;
  return round(((tin - cached) * offer.in + cached * cachePrice + tout * offer.out) / 1e6);
}

function options(req) {
  const route = (req.headers.get('x-tessel-route') || 'price').trim().toLowerCase();
  if (!ROUTES.has(route)) throw new HttpError(400, 'X-Tessel-Route must be price, speed, reliability or balanced.', 'invalid_route');
  let maxPrice = null;
  const mp = req.headers.get('x-tessel-max-price');
  if (mp != null && mp !== '') {
    maxPrice = Number(mp);
    if (!(maxPrice > 0)) throw new HttpError(400, 'X-Tessel-Max-Price must be a price in USD per 1M input tokens, like 0.5.', 'invalid_max_price');
  }
  const only = list(req.headers.get('x-tessel-providers')).map((s) => s.toLowerCase());
  return { route, maxPrice, only: only.length ? only : null, fallbacks: list(req.headers.get('x-tessel-fallbacks')).slice(0, 3) };
}

function buildPlan(env, M, names, keyed, opt, perf) {
  const groups = [];
  let first = null;
  const unknown = [];
  for (const name of names) {
    const model = findModel(M, name);
    if (!model) {
      unknown.push(name);
      continue;
    }
    first = first || model;
    const maker = makerPrice(model);
    // cheapest first: input price, then output price (stable, so ties keep the market order)
    const offers = [...model.offers].sort((a, b) => a.in - b.in || a.out - b.out);
    const steps = [];
    for (const o of offers) {
      if (!o.pid || !o.mid || !provider(env, o.pid) || !keyed.has(o.pid)) continue;
      if (opt.only && !opt.only.includes(o.pid)) continue;
      if (maker != null && o.in > maker) continue; // never above the maker's own price
      if (opt.maxPrice != null && o.in > opt.maxPrice) continue;
      steps.push({ model, offer: o });
    }
    groups.push(order(steps, opt.route, perf));
  }
  const all = groups.flat();
  return { steps: all.slice(0, MAX_ATTEMPTS), considered: all.slice(0, 8), first, unknown };
}

const usd = (v) => '$' + Number(v).toFixed(v < 0.1 ? 3 : 2);

// Why nothing could be routed, in words the caller can act on.
function noRoute(env, model, keyed, opt) {
  const maker = makerPrice(model);
  const callable = model.offers.filter((o) => o.pid && o.mid && provider(env, o.pid));
  if (!callable.length) return new HttpError(400, `Tessel can't call any provider of ${model.name} with your own key yet.`, 'no_supported_provider');
  const fair = callable.filter((o) => maker == null || o.in <= maker);
  const names = fair.slice(0, 5).map((o) => `${o.p} (${o.pid}, ${usd(o.in)}/M input)`).join(', ');
  const withKey = callable.filter((o) => keyed.has(o.pid));
  if (!withKey.length) {
    return new HttpError(400, `You have no provider key that can serve ${model.name}. Add your key for one of these providers in the console at https://tessel.cc/#app-keys: ${names}.`, 'no_provider_key', { providers: fair.map((o) => o.pid) });
  }
  if (opt.only && !withKey.some((o) => opt.only.includes(o.pid))) {
    return new HttpError(400, `None of the providers in X-Tessel-Providers has your key and serves ${model.name}.`, 'no_allowed_provider');
  }
  if (!withKey.some((o) => maker == null || o.in <= maker)) {
    return new HttpError(400, `Your keys for ${model.name} are all priced above the maker's own price (${model.official.p}, ${usd(maker)}/M input). Tessel never routes above it. Add a key for one of: ${names}.`, 'above_maker_price', { providers: fair.map((o) => o.pid) });
  }
  return new HttpError(400, `None of your providers lists ${model.name} at or under X-Tessel-Max-Price (${usd(opt.maxPrice)}/M input).`, 'over_max_price');
}

async function callProvider(prov, secret, body, stream) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), stream ? 60e3 : 300e3);
  const t = Date.now();
  try {
    const res = await fetch(prov.base + '/chat/completions', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + secret,
        'content-type': 'application/json',
        accept: stream ? 'text/event-stream' : 'application/json',
        'user-agent': 'tessel-gateway/' + VERSION,
      },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    return { res, ms: Date.now() - t, done: () => clearTimeout(timer) };
  } catch {
    clearTimeout(timer);
    return { res: null, ms: Date.now() - t, error: ctl.signal.aborted ? 'timed out' : 'could not connect', done() {} };
  }
}

// The provider's own error message, trimmed.
async function providerMessage(res) {
  const text = (await res.text().catch(() => '')).slice(0, 4000);
  try {
    const d = JSON.parse(text);
    const m = (d.error && (d.error.message || d.error)) || d.message || d.detail || text;
    return String(typeof m === 'string' ? m : JSON.stringify(m)).slice(0, 300);
  } catch {
    return text.replace(/\s+/g, ' ').trim().slice(0, 300) || res.statusText || 'no message';
  }
}

// Watches an SSE stream for the usage block (sent in the last chunk) without
// touching the bytes the caller receives. Only lines that carry usage are parsed.
function usageWatcher() {
  const dec = new TextDecoder();
  let tail = '';
  let usage = null;
  const scan = (text) => {
    const s = tail + text;
    const cut = s.lastIndexOf('\n');
    if (cut < 0) {
      tail = s.length > 65536 ? '' : s;
      return;
    }
    tail = s.slice(cut + 1);
    if (s.indexOf('"usage"') < 0) return;
    for (const line of s.slice(0, cut).split('\n')) {
      if (line.indexOf('"usage"') < 0 || !line.startsWith('data:')) continue;
      try {
        const d = JSON.parse(line.slice(5).trim());
        if (d && d.usage && typeof d.usage === 'object') usage = d.usage;
      } catch {}
    }
  };
  return {
    push: (bytes) => scan(dec.decode(bytes, { stream: true })),
    end: () => scan(dec.decode() + '\n'),
    get usage() {
      return usage;
    },
  };
}

// pre: { body, protocol } when another protocol has already read and
// translated the request.
export async function chatCompletions(req, env, ctx, who, pre = {}) {
  const t0 = Date.now();
  if (!allow(who.userId, Number(env.RATE_PER_MINUTE) || 120)) throw new HttpError(429, 'Too many requests. Slow down and try again in a minute.', 'rate_limited');
  const opt = options(req);
  const protocol = pre.protocol || 'openai';
  const body = pre.body || (await readJson(req, MAX_BODY));
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'The request body must be a JSON object.', 'invalid_body');
  if (typeof body.model !== 'string' || !body.model.trim()) throw new HttpError(400, 'Set "model", for example "zai/glm-5.3". GET /v1/models lists every model.', 'missing_model');
  if (!Array.isArray(body.messages) || !body.messages.length) throw new HttpError(400, 'Set "messages" to a non-empty array.', 'missing_messages');
  if (body.n != null && body.n !== 1) throw new HttpError(400, 'Only n = 1 is supported.', 'unsupported_n');

  const M = await market(env);
  const rows = (await env.DB.prepare('SELECT provider, secret FROM provider_keys WHERE user_id = ?').bind(who.userId).all()).results || [];
  const sealed = new Map(rows.map((r) => [r.provider, r.secret]));
  const keyed = new Set(sealed.keys());
  const names = [body.model, ...opt.fallbacks];
  const perf = opt.route === 'price' ? {} : await performance(env);
  const plan = buildPlan(env, M, names, keyed, opt, perf);
  if (!plan.first) throw new HttpError(404, `Tessel doesn't list a model called "${body.model}". GET /v1/models lists every model.`, 'model_not_found');
  if (!plan.steps.length) throw noRoute(env, plan.first, keyed, opt);

  const stream = body.stream === true;
  const rid = randomId('req_', 24);
  const attempts = [];
  const samples = []; // for provider_stats: how each attempt went
  const perfOut = (p) => (p ? { success_rate: Math.round(((p.ok + 1) / (p.ok + p.fails + 2)) * 1000) / 1000, first_token_ms: p.ttft != null ? Math.round(p.ttft) : null, tokens_per_second: p.tps != null ? Math.round(p.tps * 10) / 10 : null } : null);
  const receipt = {
    id: rid, userId: who.userId, keyId: who.keyId, model: plan.first.id, stream, market: M.data.hash, route: opt.route, protocol,
    considered: plan.considered.map((s) => ({ model: s.model.id, provider: s.offer.pid, input: s.offer.in, output: s.offer.out, ...(opt.route !== 'price' ? { measured: perfOut(s.perf) } : {}) })),
  };
  const save = (extra) => ctx.waitUntil(record(env, { ...receipt, ...extra, attempts, samples, ms: Date.now() - t0 }));
  const fail = (model, offer, status) => samples.push({ provider: offer.pid, model: model.id, ok: false, status });

  for (const { model, offer } of plan.steps) {
    const prov = provider(env, offer.pid);
    let secret;
    try {
      secret = await unseal(env, who.userId, offer.pid, sealed.get(offer.pid));
    } catch (e) {
      attempts.push({ provider: offer.pid, status: 0, ms: 0, error: 'stored key could not be opened' });
      continue;
    }
    const up = { ...body, model: offer.mid };
    let addedUsage = false;
    if (stream && !(body.stream_options && typeof body.stream_options === 'object' && 'include_usage' in body.stream_options)) {
      up.stream_options = { ...(body.stream_options || {}), include_usage: true };
      addedUsage = true;
    }
    let ta = Date.now();
    let call = await callProvider(prov, secret, up, stream);
    if (call.res && call.res.status === 400 && addedUsage) {
      // some providers reject stream_options: try once more without it
      await call.res.text().catch(() => '');
      call.done();
      delete up.stream_options;
      ta = Date.now();
      call = await callProvider(prov, secret, up, stream);
    }
    const { res } = call;
    if (!res) {
      attempts.push({ provider: offer.pid, status: 0, ms: call.ms, error: call.error });
      fail(model, offer, 0);
      continue;
    }
    if (!res.ok) {
      const message = await providerMessage(res);
      call.done();
      attempts.push({ provider: offer.pid, status: res.status, ms: call.ms, error: message });
      fail(model, offer, res.status);
      if (MOVE_ON.has(res.status)) continue;
      // the request itself was refused (400, 413, 422 …): moving on won't help
      save({ model: model.id, provider: offer.pid, providerModel: offer.mid, status: res.status, offer });
      throw new HttpError(res.status, `${prov.name}: ${message}`, 'provider_error', { provider: offer.pid, receipt: rid });
    }

    attempts.push({ provider: offer.pid, status: res.status, ms: call.ms });
    const headers = {
      'x-tessel-receipt': rid,
      'x-tessel-model': model.id,
      'x-tessel-provider': offer.pid,
      'x-tessel-provider-model': offer.mid,
      'x-tessel-route': opt.route,
      'cache-control': 'no-store',
    };
    const base = { model: model.id, provider: offer.pid, providerModel: offer.mid, status: 200, offer };

    if (!stream) {
      let text;
      try {
        text = await res.text();
      } finally {
        call.done();
      }
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {}
      const usage = data && data.usage;
      const cost = costOf(usage, offer);
      samples.push({ provider: offer.pid, model: model.id, ok: true, genMs: Date.now() - ta, genTokens: usage ? Number(usage.completion_tokens) || 0 : 0 });
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        data.tessel = { receipt: rid, model: model.id, provider: offer.pid, provider_model: offer.mid, cost_usd: cost };
        text = JSON.stringify(data);
      }
      if (cost != null) headers['x-tessel-cost-usd'] = String(cost);
      save({ ...base, usage, cost });
      return new Response(text, { status: 200, headers: { ...headers, 'content-type': 'application/json; charset=utf-8' } });
    }

    call.done(); // headers are in: the stream may run as long as it needs
    const watch = usageWatcher();
    const reader = res.body.getReader();
    let ttft = null;
    let firstAt = null;
    let finished = false;
    const finish = (status, note) => {
      if (finished) return;
      finished = true;
      watch.end();
      const usage = watch.usage;
      if (status === 200 && !note) {
        samples.push({ provider: offer.pid, model: model.id, ok: true, ttft: firstAt ? firstAt - ta : 0, genMs: firstAt ? Date.now() - firstAt : 0, genTokens: usage ? Number(usage.completion_tokens) || 0 : 0 });
      } else if (status === 200) {
        fail(model, offer, 0); // the provider broke off the stream
      }
      save({ ...base, status, usage, cost: costOf(usage, offer), ttft, note });
    };
    const out = new ReadableStream({
      async pull(c) {
        try {
          const { value, done } = await reader.read();
          if (done) {
            c.close();
            finish(200);
            return;
          }
          if (ttft == null) {
            firstAt = Date.now();
            ttft = firstAt - t0;
          }
          watch.push(value);
          c.enqueue(value);
        } catch (e) {
          finish(200, 'stream interrupted by the provider');
          c.error(e);
        }
      },
      cancel(reason) {
        reader.cancel(reason).catch(() => {});
        finish(499, 'closed by the caller');
      },
    });
    return new Response(out, {
      status: 200,
      headers: { ...headers, 'content-type': res.headers.get('content-type') || 'text/event-stream; charset=utf-8', 'x-accel-buffering': 'no' },
    });
  }

  // every provider failed
  const last = attempts[attempts.length - 1] || {};
  const status = last.status === 429 ? 429 : attempts.every((a) => a.error === 'timed out') ? 504 : 502;
  const what = attempts.map((a) => `${a.provider} ${a.status ? 'answered ' + a.status : a.error}${a.status && a.error ? ' (' + a.error + ')' : ''}`).join('; ');
  save({ model: plan.first.id, provider: null, providerModel: null, status, offer: null });
  throw new HttpError(status, `No provider could serve this request: ${what}.`, 'all_providers_failed', { receipt: rid, attempts });
}

async function record(env, r) {
  const u = r.usage && typeof r.usage === 'object' ? r.usage : null;
  const o = r.offer || {};
  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO requests (id, user_id, key_id, created_at, model, provider, provider_model, status, stream,
          tokens_in, tokens_out, tokens_cached, price_in, price_out, price_cache, cost_usd, ms, ttft_ms, attempts, considered, market, note, route, protocol)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        r.id, r.userId, r.keyId, nowIso(), r.model, r.provider || null, r.providerModel || null, r.status, r.stream ? 1 : 0,
        u ? Number(u.prompt_tokens) || 0 : null, u ? Number(u.completion_tokens) || 0 : null,
        u && u.prompt_tokens_details ? Number(u.prompt_tokens_details.cached_tokens) || 0 : null,
        o.in ?? null, o.out ?? null, o.cache ?? null, r.cost ?? null, r.ms ?? null, r.ttft ?? null,
        JSON.stringify(r.attempts || []), JSON.stringify(r.considered || []), r.market || null, r.note || null,
        r.route || 'price', r.protocol || 'openai',
      ),
      ...(r.keyId ? [env.DB.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?').bind(nowIso(), r.keyId)] : []),
      ...(r.samples || []).map((x) => sampleStatement(env, x)).filter(Boolean),
    ]);
  } catch (e) {
    console.error('receipt not saved', r.id, String(e && e.message));
  }
}
