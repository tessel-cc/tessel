// Tessel Chat: a free chat on tessel.cc, answered by Claude and paid for by
// Tessel's own Anthropic API key (the ANTHROPIC_API_KEY secret).
//
//   GET  /v1/free-chat   whether chat is open, and how many messages are left today
//   POST /v1/free-chat   { messages: [{ role: 'user' | 'assistant', content: '...' }] }
//                        answers as a stream of server-sent events:
//                          data: {"t":"..."}                       reply text
//                          data: {"done":true,"stop":"end_turn","remaining":12}
//                          data: {"error":"...","code":"..."}      if it breaks mid-reply
//
// What keeps the bill in check:
//  - a daily message limit per visitor (hashed network address) and per signed-in user
//  - a daily budget in US dollars for all visitors together, worked out from the
//    token counts the API returns
//  - short messages, a short history and a capped reply length
//  - only tessel.cc may call it from a browser
//
// No message text is stored. D1 keeps counts only: messages, tokens and cost per
// day, per hashed visitor or user and for everyone together.

import Anthropic from '@anthropic-ai/sdk';
import { HttpError, json, nowIso, sha256Hex, readJson, list, isLoopback } from './util.js';
import { verifyPrivy } from './auth.js';

const MAX_MESSAGES = 20; // most recent messages sent with each request
const MAX_USER_CHARS = 4000; // one message from the visitor
const MAX_REPLY_CHARS = 12000; // one earlier reply sent back as history
const MAX_TOTAL_CHARS = 32000; // the whole history
const PER_MINUTE = 6;

// Model names shown on the page.
const NAMES = {
  'claude-opus-5-6': 'Claude Opus 5.6',
  'claude-opus-5-5': 'Claude Opus 5.5',
  'claude-sonnet-5-6': 'Claude Sonnet 5.6',
  'claude-haiku-5-5': 'Claude Haiku 5.5',
};

// Anthropic list prices, USD per 1M tokens (input, output). Used only to keep
// the daily budget; an unknown model is priced high so the budget errs safe.
const PRICES = [
  ['claude-fable-5-2', 8, 40],
  ['claude-opus-5-6', 4, 20],
  ['claude-opus-5-5', 4, 20],
  ['claude-opus-5', 5, 25],
  ['claude-opus-4-8', 5, 25],
  ['claude-sonnet-5', 2, 10], // 5, 5.5 and 5.6
  ['claude-haiku-5-5', 0.1, 0.5], // prompts up to 100K tokens; chat prompts stay far below
];
const UNKNOWN_PRICE = [10, 50];

// Models that take server-side refusal fallbacks (Claude Haiku 5.5 has none).
const FALLBACK_MODELS = new Set(['claude-opus-5-6', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-6', 'claude-sonnet-5-5', 'claude-fable-5-2', 'claude-fable-5-1']);

const settings = (env) => ({
  model: String(env.FREE_CHAT_MODEL || 'claude-haiku-5-5'),
  effort: String(env.FREE_CHAT_EFFORT || 'low'),
  maxTokens: Math.max(256, Number(env.FREE_CHAT_MAX_TOKENS) || 4096),
  dailyUsd: Math.max(0, Number(env.FREE_CHAT_DAILY_USD ?? 5)),
  perVisitor: Math.max(0, Number(env.FREE_CHAT_PER_VISITOR) || 15),
  perUser: Math.max(0, Number(env.FREE_CHAT_PER_USER) || 50),
});

export const freeChatEnabled = (env) => !!env.ANTHROPIC_API_KEY && String(env.FREE_CHAT || 'on') !== 'off';

function priceOf(model) {
  const m = String(model || '');
  const hit = PRICES.find(([id]) => m === id || m.startsWith(id + '-') || (id === 'claude-sonnet-5' && /^claude-sonnet-5(-\d)?$/.test(m)));
  return hit ? [hit[1], hit[2]] : UNKNOWN_PRICE;
}

function costOf(u, model) {
  const [pin, pout] = priceOf(model);
  const input = (u.input_tokens || 0) * pin + (u.cache_creation_input_tokens || 0) * pin * 1.25 + (u.cache_read_input_tokens || 0) * pin * 0.1;
  return (input + (u.output_tokens || 0) * pout) / 1e6;
}

// Every attempt is billed, a declined one included, so add them all up.
function usageOf(msg, requested) {
  const u = (msg && msg.usage) || {};
  const parts = Array.isArray(u.iterations) && u.iterations.length ? u.iterations : [u];
  let tin = 0, tout = 0, cost = 0;
  for (const p of parts) {
    tin += (p.input_tokens || 0) + (p.cache_creation_input_tokens || 0) + (p.cache_read_input_tokens || 0);
    tout += p.output_tokens || 0;
    cost += costOf(p, p.model || (msg && msg.model) || requested);
  }
  return { tin, tout, cost };
}

const today = () => nowIso().slice(0, 10);
const tomorrow = () => new Date(Date.parse(today() + 'T00:00:00Z') + 864e5).toISOString().replace(/\.\d{3}Z$/, 'Z');

// Browsers may call this only from tessel.cc, so no other site can spend its budget.
function checkOrigin(req, env) {
  const origin = req.headers.get('origin');
  if (!origin || !list(env.ALLOWED_ORIGINS).includes(origin)) throw new HttpError(403, 'Tessel Chat works only on tessel.cc.', 'origin_not_allowed');
}

// Who is asking: a signed-in user (higher limit) or a visitor, known only by a
// hash of their network address that changes every day.
async function identify(req, env, cfg) {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get('authorization') || '');
  if (m && !m[1].startsWith('tsl_')) {
    const sub = await verifyPrivy(m[1], env).catch(() => null);
    if (sub) return { who: 'u:' + (await sha256Hex('free-chat:user:' + sub)).slice(0, 32), signedIn: true, limit: cfg.perUser };
  }
  const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || 'unknown';
  const salt = env.TESSEL_MASTER_KEY || 'tessel-free-chat';
  return { who: 'v:' + (await sha256Hex(`free-chat:${salt}:${today()}:${ip}`)).slice(0, 32), signedIn: false, limit: cfg.perVisitor };
}

const BUCKETS = new Map();
function burst(who) {
  const now = Date.now();
  let b = BUCKETS.get(who);
  if (!b || now - b.t > 60e3) b = { n: 0, t: now };
  b.n++;
  BUCKETS.set(who, b);
  if (BUCKETS.size > 10000) BUCKETS.clear();
  return b.n <= PER_MINUTE;
}

async function row(env, who) {
  return (await env.DB.prepare('SELECT messages, cost_usd FROM free_chat_usage WHERE day = ? AND who = ?').bind(today(), who).first()) || { messages: 0, cost_usd: 0 };
}

// The conversation as the API takes it: text only, roles in turn, the newest
// messages kept, starting with the visitor and ending with them.
function cleanMessages(body) {
  if (!body || !Array.isArray(body.messages) || !body.messages.length) throw new HttpError(400, 'Send "messages": a list of { role, content }.', 'invalid_request');
  let msgs = body.messages.slice(-MAX_MESSAGES).map((x) => {
    const role = x && x.role === 'assistant' ? 'assistant' : x && x.role === 'user' ? 'user' : null;
    const content = typeof (x && x.content) === 'string' ? x.content.trim() : '';
    if (!role) throw new HttpError(400, 'Each message needs a role of "user" or "assistant".', 'invalid_request');
    return { role, content };
  }).filter((x) => x.content);
  const last = msgs[msgs.length - 1];
  if (!last || last.role !== 'user') throw new HttpError(400, 'The last message must be yours.', 'invalid_request');
  if (last.content.length > MAX_USER_CHARS) throw new HttpError(413, `Keep a message under ${MAX_USER_CHARS.toLocaleString('en-US')} characters.`, 'message_too_long');
  msgs = msgs.map((x) => ({ ...x, content: x.content.slice(0, x.role === 'user' ? MAX_USER_CHARS : MAX_REPLY_CHARS) }));
  // drop the oldest turns until the history fits
  const size = () => msgs.reduce((n, x) => n + x.content.length, 0);
  while (msgs.length > 1 && size() > MAX_TOTAL_CHARS) msgs.shift();
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  // the API takes turns in order: merge any two in a row from the same side
  const out = [];
  for (const x of msgs) {
    const prev = out[out.length - 1];
    if (prev && prev.role === x.role) prev.content += '\n\n' + x.content;
    else out.push({ ...x });
  }
  return out;
}

function systemPrompt() {
  return `You are Claude, an AI assistant made by Anthropic, answering in Tessel Chat, a free chat on tessel.cc. Tessel pays for these conversations so that anyone can use them.

Help with whatever the person asks: writing, coding, maths, learning, planning and everyday questions. Reply in the language they write in. Keep answers clear and no longer than they need to be, unless the person asks for depth. Use Markdown for lists, tables and code.

If you are asked about Tessel: Tessel is the open market for AI inference. It lists every provider's public price for the same model, refreshed hourly, and its API at api.tessel.cc sends each request, on the developer's own provider keys, to the cheapest, fastest or most reliable provider. The API speaks the OpenAI, Anthropic and Gemini protocols, adds no markup and keeps a receipt for every request. The docs are at tessel.cc/#docs and planned work is at tessel.cc/#roadmap. Tessel's token is $TESSEL, live on Base. Its official contract address is 0xF699926f41123DB762fEaFfA49155fc217f3cccc, posted on tessel.cc and on X at @tesselcc_. Never give investment advice or price predictions for any token, and never invent features, dates or contract addresses.

The current date is ${today()} (UTC).`;
}

function client(env) {
  const base = isLoopback(env.ANTHROPIC_BASE_URL) ? env.ANTHROPIC_BASE_URL : undefined; // test suite only
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: base, maxRetries: 1, timeout: 120e3 });
}

// What the visitor is told when the API call fails. Nothing about the key or
// the account behind it is passed on.
function apiFailure(e) {
  const status = e && typeof e.status === 'number' ? e.status : 0;
  if (status === 429) return new HttpError(429, 'Tessel Chat is busy right now. Try again in a minute.', 'free_chat_busy');
  if (status === 529 || status === 503 || status === 500) return new HttpError(503, 'Claude is overloaded right now. Try again in a minute.', 'free_chat_busy');
  if (status === 401 || status === 403 || (status === 400 && /credit|billing|balance/i.test(String(e.message)))) {
    console.error('free chat: the Anthropic key was refused', status);
    return new HttpError(503, 'Tessel Chat is paused for now. Try again later.', 'free_chat_paused');
  }
  if (status === 400) return new HttpError(400, 'Claude could not take this conversation. Start a new chat and try again.', 'free_chat_rejected');
  console.error('free chat: API call failed', status, e && e.message);
  return new HttpError(502, 'Claude could not be reached. Try again in a minute.', 'free_chat_unreachable');
}

export async function freeChatStatus(req, env) {
  const cfg = settings(env);
  const on = freeChatEnabled(env);
  const me = await identify(req, env, cfg);
  const [mine, all] = on ? await Promise.all([row(env, me.who), row(env, '*')]) : [{ messages: 0 }, { cost_usd: 0 }];
  return json({
    enabled: on,
    open: on && all.cost_usd < cfg.dailyUsd,
    model: cfg.model,
    model_name: NAMES[cfg.model] || cfg.model,
    signed_in: me.signedIn,
    limit: me.limit,
    used: Math.min(mine.messages, me.limit),
    remaining: Math.max(0, me.limit - mine.messages),
    resets_at: tomorrow(),
  }, 200, { 'cache-control': 'no-store' });
}

export async function freeChat(req, env, ctx) {
  if (!freeChatEnabled(env)) throw new HttpError(503, 'Tessel Chat is not open yet.', 'free_chat_off');
  checkOrigin(req, env);
  const cfg = settings(env);
  const messages = cleanMessages(await readJson(req, 256 * 1024));
  const me = await identify(req, env, cfg);
  if (!burst(me.who)) throw new HttpError(429, 'You are sending messages very fast. Wait a moment and try again.', 'rate_limited');

  const day = today();
  const all = await row(env, '*');
  if (all.cost_usd >= cfg.dailyUsd) throw new HttpError(429, 'Tessel Chat has used today’s budget. It opens again at 00:00 UTC.', 'free_chat_budget', { resets_at: tomorrow() });
  // count the message first, so two tabs at once can't pass the limit
  const took = await env.DB.prepare(
    `INSERT INTO free_chat_usage (day, who, messages) VALUES (?, ?, 1)
     ON CONFLICT (day, who) DO UPDATE SET messages = messages + 1 WHERE messages < ?
     RETURNING messages`,
  ).bind(day, me.who, me.limit).first();
  if (!took || me.limit <= 0) {
    const more = me.signedIn ? '' : ' Sign in for more messages.';
    throw new HttpError(429, `You have used today’s ${me.limit} free messages. They come back at 00:00 UTC.${more}`, 'free_chat_limit', { resets_at: tomorrow(), signed_in: me.signedIn });
  }
  const remaining = Math.max(0, me.limit - took.messages);
  const giveBack = () => env.DB.prepare('UPDATE free_chat_usage SET messages = MAX(messages - 1, 0) WHERE day = ? AND who = ?').bind(day, me.who).run();

  const params = {
    model: cfg.model,
    max_tokens: cfg.maxTokens,
    system: systemPrompt(),
    messages,
    output_config: { effort: cfg.effort },
  };
  if (FALLBACK_MODELS.has(cfg.model)) {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default'; // a declined request is retried on the model Anthropic recommends
  }

  const stream = client(env).beta.messages.stream(params);
  const events = stream[Symbol.asyncIterator]();
  let first;
  try {
    first = await events.next(); // opens the call, so a refused key or an overload is a plain HTTP error
  } catch (e) {
    ctx.waitUntil(giveBack());
    throw apiFailure(e);
  }

  const enc = new TextEncoder();
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter();
  const send = (obj) => w.write(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
  const handle = async (ev) => {
    if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta' && ev.delta.text) await send({ t: ev.delta.text });
  };

  let recorded = false;
  const record = async (final) => {
    if (recorded || !final) return;
    recorded = true;
    const u = usageOf(final, cfg.model);
    const upsert = `INSERT INTO free_chat_usage (day, who, messages, tokens_in, tokens_out, cost_usd) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (day, who) DO UPDATE SET messages = messages + excluded.messages, tokens_in = tokens_in + excluded.tokens_in,
        tokens_out = tokens_out + excluded.tokens_out, cost_usd = cost_usd + excluded.cost_usd`;
    await env.DB.batch([
      env.DB.prepare(upsert).bind(day, me.who, 0, u.tin, u.tout, u.cost),
      env.DB.prepare(upsert).bind(day, '*', 1, u.tin, u.tout, u.cost),
    ]);
  };

  ctx.waitUntil((async () => {
    try {
      if (!first.done) await handle(first.value);
      for (;;) {
        const n = await events.next();
        if (n.done) break;
        await handle(n.value);
      }
      const final = await stream.finalMessage();
      await record(final);
      await send({ done: true, stop: final.stop_reason, model: final.model, remaining });
    } catch (e) {
      // the API failed mid-reply, or the visitor closed the page: stop the call
      // so nothing more is spent, and count what was used
      try { stream.abort(); } catch {}
      try { await record(stream.currentMessage); } catch {}
      const f = apiFailure(e);
      await send({ error: f.message, code: f.code }).catch(() => {});
    } finally {
      await w.close().catch(() => {});
    }
  })());

  return new Response(readable, {
    status: 200,
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  });
}
