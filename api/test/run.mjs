// End-to-end tests for the gateway, run against `wrangler dev` with a local D1
// database and two mock OpenAI-compatible providers. No real provider is called
// and no real key is used.
//
//   cd api && npm install && npm test
//
// WRANGLER=/path/to/wrangler.js overrides the wrangler from node_modules.

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API = path.resolve(HERE, '..');
const WRANGLER = process.env.WRANGLER || path.join(API, 'node_modules/wrangler/bin/wrangler.js');
const MOCK_PORT = 9911, PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;
const APP_ID = 'cmxrywruv009a0glbl8piznpc';
const STATE = fs.mkdtempSync(path.join(os.tmpdir(), 'tessel-api-test-'));

// ---------- test signing key, standing in for Privy's
const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const JWK = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key-1', alg: 'ES256', use: 'sig' };
const b64u = (b) => Buffer.from(b).toString('base64url');
function jwt(claims = {}, { kid = 'test-key-1', key = privateKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }));
  const body = b64u(JSON.stringify({ iss: 'privy.io', aud: APP_ID, sub: 'did:privy:testuser0001', sid: 's1', iat: now, exp: now + 3600, ...claims }));
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64u(sig)}`;
}

// ---------- price data used in the tests
const real = JSON.parse(fs.readFileSync(path.join(API, '../assets/data/market.json'), 'utf8'));
const MARKET = {
  ...real,
  hash: 'testhash0001',
  models: [
    { id: 'test/echo-1', name: 'Echo 1', maker: 'Mock provider A', open: true, ctx: 8192,
      official: { p: 'Mock provider A', in: 1.0, out: 2.0 }, low: { p: 'Mock provider B', in: 0.2, out: 0.4 },
      offers: [
        { p: 'Mock provider B', pid: 'mock-b', mid: 'echo-b', in: 0.2, out: 0.4, cache: 0.05, ctx: 8192 },
        { p: 'DeepInfra', pid: 'deepinfra', mid: 'echo/one', in: 0.5, out: 1.0, ctx: 8192 },
        { p: 'Mock provider A', pid: 'mock', mid: 'echo-a', in: 1.0, out: 2.0, ctx: 8192 },
        { p: 'Amazon Bedrock', pid: 'amazon-bedrock', mid: 'echo.one', in: 1.0, out: 2.0, ctx: 8192 },
      ] },
    { id: 'test/pricey', name: 'Pricey', maker: 'DeepInfra', open: true, ctx: 8192,
      official: { p: 'DeepInfra', in: 0.3, out: 0.6 }, low: { p: 'DeepInfra', in: 0.3, out: 0.6 },
      offers: [
        { p: 'DeepInfra', pid: 'deepinfra', mid: 'pricey', in: 0.3, out: 0.6 },
        { p: 'Mock provider A', pid: 'mock', mid: 'pricey-a', in: 0.5, out: 1.0 },
      ] },
    ...real.models,
  ],
};

// ---------- mock providers: A at /a, B at /b
const KEYS = { a: 'sk-test-aaaa1111', b: 'sk-test-bbbb2222' };
const mode = { a: 'ok', b: 'ok' };
const seen = { a: [], b: [] };
function sse(res, chunks) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  let i = 0;
  const tick = () => {
    if (i < chunks.length) { res.write(`data: ${JSON.stringify(chunks[i++])}\n\n`); setTimeout(tick, 15); }
    else { res.end('data: [DONE]\n\n'); }
  };
  tick();
}
const mock = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/market.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(MARKET)); }
    if (u.pathname === '/jwks.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ keys: [JWK] })); }
    const m = /^\/(a|b)\/(chat\/completions|models)$/.exec(u.pathname);
    if (!m) { res.writeHead(404); return res.end('not found'); }
    const who = m[1];
    const auth = req.headers.authorization;
    if (m[2] === 'models') {
      res.writeHead(auth === 'Bearer ' + KEYS[who] ? 200 : 401, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ data: [] }));
    }
    const body = JSON.parse(raw || '{}');
    seen[who].push({ auth, body, headers: req.headers });
    const err = (code, message) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message } })); };
    if (auth !== 'Bearer ' + KEYS[who]) return err(401, 'Invalid API key');
    const md = mode[who];
    if (md === '500') return err(500, 'upstream exploded');
    if (md === '503') return err(503, 'overloaded');
    if (md === '429') return err(429, 'slow down');
    if (md === '400') return err(400, 'messages[0].content is too long');
    if (md === 'no_so' && body.stream_options) return err(400, 'Unknown field: stream_options');
    const id = 'cmpl-' + who;
    const usage = { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17, prompt_tokens_details: { cached_tokens: who === 'b' ? 4 : 0 } };
    if (body.stream) {
      const chunks = ['Hel', 'lo ', 'from ', who.toUpperCase()].map((t) => ({ id, object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: t } }] }));
      chunks.push({ id, object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
      if (body.stream_options && body.stream_options.include_usage) chunks.push({ id, object: 'chat.completion.chunk', model: body.model, choices: [], usage });
      return sse(res, chunks);
    }
    res.writeHead(200, { 'content-type': 'application/json', 'set-cookie': 'tracking=1' });
    res.end(JSON.stringify({ id, object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: 'Hello from ' + who.toUpperCase() }, finish_reason: 'stop' }], usage }));
  });
});

// ---------- tiny test runner
let passed = 0, failed = 0;
const results = [];
function check(name, cond, detail = '') {
  if (cond) passed++; else failed++;
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || !detail ? '' : '  ->  ' + detail}`);
}
async function call(method, p, { token, body, headers = {}, raw } = {}) {
  const h = { ...headers };
  if (token) h.authorization = 'Bearer ' + token;
  if (body !== undefined) h['content-type'] = 'application/json';
  const r = await fetch(BASE + p, { method, headers: h, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { status: r.status, headers: r.headers, data, text };
}
function d1(sql) {
  const out = execFileSync('node', [WRANGLER, 'd1', 'execute', 'tessel-api', '--local', '--persist-to', STATE, '--json', '--command', sql], { cwd: API, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out)[0].results;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await new Promise((r) => mock.listen(MOCK_PORT, '127.0.0.1', r));
  execFileSync('node', [WRANGLER, 'd1', 'execute', 'tessel-api', '--local', '--persist-to', STATE, '--file', 'schema.sql'], { cwd: API, stdio: 'ignore' });
  const master = crypto.randomBytes(32).toString('base64');
  const vars = {
    DEV_PROVIDER_URL: `http://127.0.0.1:${MOCK_PORT}`, PRIVY_JWKS_URL: `http://127.0.0.1:${MOCK_PORT}/jwks.json`,
    MARKET_URL: `http://127.0.0.1:${MOCK_PORT}/market.json`, TESSEL_MASTER_KEY: master, ALLOWED_ORIGINS: 'https://tessel.cc',
  };
  const args = [WRANGLER, 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', STATE, '--show-interactive-dev-session=false'];
  for (const [k, v] of Object.entries(vars)) args.push('--var', `${k}:${v}`);
  const dev = spawn('node', args, { cwd: API, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  dev.stdout.on('data', (c) => (log += c));
  dev.stderr.on('data', (c) => (log += c));
  try {
    for (let i = 0; i < 120; i++) {
      try { if ((await fetch(BASE + '/v1/health')).status) break; } catch {}
      await sleep(500);
    }
    await suite();
  } catch (e) {
    check('suite ran to the end', false, e.stack);
  } finally {
    dev.kill('SIGTERM');
    mock.close();
  }
  console.log(results.join('\n'));
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log('\n--- wrangler log (tail) ---\n' + log.split('\n').slice(-40).join('\n'));
    process.exitCode = 1;
  }
  fs.rmSync(STATE, { recursive: true, force: true });
}

async function suite() {
  const S = jwt();
  const msgs = [{ role: 'user', content: 'Say hello' }];

  // public
  let r = await call('GET', '/v1/health');
  check('health is ok with prices, database and encryption', r.status === 200 && r.data.ok && r.data.database && r.data.encryption && r.data.market.hash === 'testhash0001', r.text);
  r = await call('GET', '/v1/models');
  const echo = r.data && r.data.data.find((m) => m.id === 'test/echo-1');
  check('models lists every model with offers', r.status === 200 && r.data.data.length === MARKET.models.length && echo && echo.offers.length === 4, r.text.slice(0, 200));
  check('models marks which offers can be called with your key', echo && echo.offers.find((o) => o.provider === 'mock-b').byok && !echo.offers.find((o) => o.provider === 'amazon-bedrock').byok);
  r = await call('GET', '/v1/providers');
  check('providers lists the callable providers', r.status === 200 && r.data.data.some((p) => p.id === 'deepinfra' && p.host === 'api.deepinfra.com') && r.data.data.some((p) => p.id === 'mock'));

  // auth
  r = await call('POST', '/v1/chat/completions', { body: { model: 'test/echo-1', messages: msgs } });
  check('no key: 401 in the OpenAI error shape', r.status === 401 && r.data.error.code === 'missing_api_key' && r.data.error.type === 'authentication_error', r.text);
  r = await call('GET', '/v1/account', { token: jwt({}, { key: crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey }) });
  check('a token signed by another key is refused', r.status === 401 && r.data.error.code === 'invalid_session', r.text);
  r = await call('GET', '/v1/account', { token: jwt({ exp: Math.floor(Date.now() / 1000) - 120 }) });
  check('an expired token is refused', r.status === 401, r.text);
  r = await call('GET', '/v1/account', { token: jwt({ aud: 'some-other-app' }) });
  check('a token for another Privy app is refused', r.status === 401, r.text);
  r = await call('GET', '/v1/account', { token: jwt({ iss: 'example.com' }) });
  check('a token from another issuer is refused', r.status === 401, r.text);
  r = await call('GET', '/v1/account', { token: jwt({}, { kid: 'unknown-kid' }) });
  check('a token with an unknown key id is refused', r.status === 401, r.text);
  r = await call('GET', '/v1/account', { token: S });
  check('account: created on first sign-in, empty', r.status === 200 && r.data.user.id === 'did:privy:testuser0001' && r.data.keys.length === 0 && r.data.providers.length === 0, r.text);

  // CORS
  let o = await fetch(BASE + '/v1/account', { method: 'OPTIONS', headers: { origin: 'https://tessel.cc', 'access-control-request-method': 'GET' } });
  check('CORS: account answers tessel.cc', o.headers.get('access-control-allow-origin') === 'https://tessel.cc');
  o = await fetch(BASE + '/v1/account', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' } });
  check('CORS: account does not answer other sites', !o.headers.get('access-control-allow-origin'));
  o = await fetch(BASE + '/v1/chat/completions', { method: 'OPTIONS', headers: { origin: 'https://someapp.example', 'access-control-request-headers': 'authorization, content-type, x-stainless-os' } });
  check('CORS: the model API answers any site and SDK headers', o.headers.get('access-control-allow-origin') === '*' && /x-stainless-os/.test(o.headers.get('access-control-allow-headers')));

  // API keys
  r = await call('POST', '/v1/account/keys', { token: S, body: { name: 'Laptop' } });
  const K = r.data && r.data.key;
  check('create key: full key shown once', r.status === 201 && /^tsl_[0-9A-Za-z]{40}$/.test(K) && r.data.hint === 'tsl_…' + K.slice(-4), r.text);
  const keyId = r.data && r.data.id;
  r = await call('GET', '/v1/account', { token: S });
  check('account lists the key without the full key', r.data.keys.length === 1 && !JSON.stringify(r.data).includes(K));
  const stored = d1('SELECT hash FROM api_keys');
  check('only a hash of the key is stored', stored.length === 1 && stored[0].hash === crypto.createHash('sha256').update(K).digest('hex') && !JSON.stringify(stored).includes(K));
  r = await call('GET', '/v1/account', { token: K });
  check('an API key cannot open the account', r.status === 403 && r.data.error.code === 'session_required', r.text);

  // no provider keys yet
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/echo-1', messages: msgs } });
  check('no provider key: says which providers to add, cheapest first', r.status === 400 && r.data.error.code === 'no_provider_key' && r.data.error.providers.join() === 'mock-b,deepinfra,mock', r.text);

  // provider keys
  r = await call('PUT', '/v1/account/providers/mock', { token: S, body: { key: KEYS.a } });
  check('store provider key A', r.status === 200 && r.data.hint === '…' + KEYS.a.slice(-4), r.text);
  r = await call('PUT', '/v1/account/providers/mock-b', { token: S, body: { key: 'sk-wrong-key-0000' } });
  r = await call('POST', '/v1/account/providers/mock-b/check', { token: S });
  check('check: a wrong key is reported as refused', r.status === 200 && r.data.ok === false && r.data.status === 401, r.text);
  r = await call('PUT', '/v1/account/providers/mock-b', { token: S, body: { key: KEYS.b } });
  check('replace provider key B', r.status === 200 && r.data.hint === '…2222', r.text);
  r = await call('POST', '/v1/account/providers/mock-b/check', { token: S });
  check('check: the right key is accepted', r.data && r.data.ok === true && r.data.status === 200, r.text);
  r = await call('PUT', '/v1/account/providers/mock', { token: S, body: { key: 'has spaces in it' } });
  check('a key with spaces is refused', r.status === 400 && r.data.error.code === 'invalid_key', r.text);
  r = await call('PUT', '/v1/account/providers/evil.example', { token: S, body: { key: 'sk-abcdefgh' } });
  check('an unknown provider is refused', r.status === 404 && r.data.error.code === 'unknown_provider', r.text);
  const sealedRows = d1('SELECT provider, secret, hint FROM provider_keys ORDER BY provider');
  check('provider keys are stored sealed, never in plain text', sealedRows.length === 2 && sealedRows.every((x) => x.secret.startsWith('v1.')) && !JSON.stringify(sealedRows).includes('sk-test'));
  r = await call('GET', '/v1/account', { token: S });
  check('account lists provider keys by hint only', r.data.providers.length === 2 && !JSON.stringify(r.data).includes('sk-test'), r.text);

  // routing
  seen.a.length = seen.b.length = 0;
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/echo-1', messages: msgs, temperature: 0.2 } });
  const cost1 = Math.round((((12 - 4) * 0.2 + 4 * 0.05 + 5 * 0.4) / 1e6) * 1e8) / 1e8;
  check('chat: served by the cheapest provider you hold a key for', r.status === 200 && r.headers.get('x-tessel-provider') === 'mock-b' && r.data.choices[0].message.content === 'Hello from B', r.text);
  check('chat: provider got its own model id, your key, your parameters', seen.b.length === 1 && seen.b[0].body.model === 'echo-b' && seen.b[0].auth === 'Bearer ' + KEYS.b && seen.b[0].body.temperature === 0.2);
  check('chat: cost worked out from list prices, cached tokens at the cache price', r.data.tessel && r.data.tessel.cost_usd === cost1 && r.headers.get('x-tessel-cost-usd') === String(cost1), JSON.stringify(r.data && r.data.tessel));
  check('chat: provider cookies are not passed on', !r.headers.get('set-cookie'));
  const rid = r.headers.get('x-tessel-receipt');
  await sleep(400);
  r = await call('GET', '/v1/receipts/' + rid, { token: K });
  check('receipt: model, provider, tokens, list price and cost', r.status === 200 && r.data.provider.id === 'mock-b' && r.data.provider_model === 'echo-b' && r.data.usage.prompt_tokens === 12 && r.data.usage.cached_tokens === 4 && r.data.list_price.input === 0.2 && r.data.cost_usd === cost1 && r.data.considered.length === 2, r.text);
  r = await call('GET', '/v1/receipts/' + rid, { token: jwt({ sub: 'did:privy:someoneelse01' }) });
  check('receipt: hidden from other users', r.status === 404, r.text);
  const reqRow = d1(`SELECT * FROM requests WHERE id = '${rid}'`)[0];
  check('receipt: no prompt or reply text is stored', reqRow && !JSON.stringify(reqRow).includes('Say hello') && !JSON.stringify(reqRow).includes('Hello from'));
  check('key: last use is recorded', d1(`SELECT last_used_at FROM api_keys WHERE id = '${keyId}'`)[0].last_used_at !== null);

  // fallback
  for (const [m, label] of [['500', 'is down (500)'], ['429', 'is rate-limited (429)']]) {
    mode.b = m;
    r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/echo-1', messages: msgs } });
    check(`fallback: moves on when the cheapest provider ${label}`, r.status === 200 && r.headers.get('x-tessel-provider') === 'mock', r.text);
  }
  await sleep(300);
  r = await call('GET', '/v1/receipts/' + r.headers.get('x-tessel-receipt'), { token: S });
  check('fallback: the receipt lists every attempt', r.data.attempts.length === 2 && r.data.attempts[0].provider === 'mock-b' && r.data.attempts[0].status === 429 && r.data.attempts[1].status === 200, r.text);
  mode.b = '400';
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/echo-1', messages: msgs } });
  check('a refused request is not retried elsewhere, with the provider message', r.status === 400 && r.data.error.code === 'provider_error' && /Mock provider B: messages\[0\]/.test(r.data.error.message) && r.headers.get('x-tessel-receipt'), r.text);
  mode.a = '503'; mode.b = '503';
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/echo-1', messages: msgs } });
  check('every provider down: 502 with what each answered', r.status === 502 && r.data.error.code === 'all_providers_failed' && r.data.error.attempts.length === 2, r.text);
  mode.a = mode.b = 'ok';

  // routing options
  r = await call('POST', '/v1/chat/completions', { token: K, headers: { 'x-tessel-providers': 'mock' }, body: { model: 'test/echo-1', messages: msgs } });
  check('X-Tessel-Providers limits the providers', r.status === 200 && r.headers.get('x-tessel-provider') === 'mock', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, headers: { 'x-tessel-max-price': '0.1' }, body: { model: 'test/echo-1', messages: msgs } });
  check('X-Tessel-Max-Price below every offer: clear error', r.status === 400 && r.data.error.code === 'over_max_price', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, headers: { 'x-tessel-fallbacks': 'test/echo-1' }, body: { model: 'nope/none', messages: msgs } });
  check('X-Tessel-Fallbacks: an unknown first model falls back', r.status === 200 && r.headers.get('x-tessel-model') === 'test/echo-1', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'echo-1', messages: msgs } });
  check('short model names work when they are unique', r.status === 200 && r.headers.get('x-tessel-model') === 'test/echo-1', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, headers: { 'x-tessel-route': 'speed' }, body: { model: 'test/echo-1', messages: msgs } });
  check('X-Tessel-Route speed: still price, and says so', r.status === 200 && r.headers.get('x-tessel-route') === 'price' && /Only price/.test(r.headers.get('x-tessel-note') || ''), r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/pricey', messages: msgs } });
  check('never above the maker\'s price', r.status === 400 && r.data.error.code === 'above_maker_price', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'nope/none', messages: msgs } });
  check('unknown model: 404', r.status === 404 && r.data.error.code === 'model_not_found', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, raw: '{not json' });
  check('invalid JSON: 400', r.status === 400 && r.data.error.code === 'invalid_json', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/echo-1', messages: [{ role: 'user', content: 'x'.repeat(4.2 * 1048576) }] } });
  check('a body over 4 MB: 413', r.status === 413, r.text.slice(0, 200));

  // streaming
  seen.b.length = 0;
  const t = Date.now();
  let sr = await fetch(BASE + '/v1/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + K, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'test/echo-1', messages: msgs, stream: true }) });
  const sText = await sr.text();
  const content = sText.split('\n').filter((l) => l.startsWith('data: {')).map((l) => JSON.parse(l.slice(6))).map((c) => (c.choices[0] && c.choices[0].delta.content) || '').join('');
  check('stream: passed through as SSE, chunk by chunk', sr.status === 200 && /text\/event-stream/.test(sr.headers.get('content-type')) && content === 'Hello from B' && sText.trim().endsWith('data: [DONE]'), sText.slice(0, 300));
  check('stream: usage requested from the provider', seen.b[0] && seen.b[0].body.stream_options && seen.b[0].body.stream_options.include_usage === true);
  await sleep(500);
  r = await call('GET', '/v1/receipts/' + sr.headers.get('x-tessel-receipt'), { token: K });
  check('stream: receipt has tokens, cost and time to first token', r.data && r.data.stream && r.data.usage && r.data.usage.completion_tokens === 5 && r.data.cost_usd === cost1 && r.data.first_token_ms > 0 && r.data.first_token_ms <= Date.now() - t, r.text);
  mode.b = 'no_so';
  sr = await fetch(BASE + '/v1/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + K, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'test/echo-1', messages: msgs, stream: true }) });
  const s2 = await sr.text();
  check('stream: a provider that rejects stream_options is asked again without it', sr.status === 200 && sr.headers.get('x-tessel-provider') === 'mock-b' && s2.includes('from '), s2.slice(0, 200));
  mode.b = 'ok';

  // activity, revoke, delete
  r = await call('GET', '/v1/account/activity?limit=5', { token: S });
  check('activity: newest first, metadata only', r.status === 200 && r.data.data.length === 5 && r.data.data[0].created_at >= r.data.data[4].created_at && !('attempts' in r.data.data[0]), r.text.slice(0, 200));
  r = await call('DELETE', '/v1/account/keys/' + keyId, { token: S });
  check('revoke key', r.status === 200 && r.data.revoked, r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/echo-1', messages: msgs } });
  check('a revoked key stops working', r.status === 401 && r.data.error.code === 'invalid_api_key', r.text);
  r = await call('POST', '/v1/chat/completions', { token: S, body: { model: 'test/echo-1', messages: msgs } });
  check('the console can call the API with its sign-in', r.status === 200, r.text);
  r = await call('DELETE', '/v1/account/providers/mock', { token: S });
  check('remove a provider key', r.status === 200 && r.data.deleted, r.text);
  r = await call('DELETE', '/v1/account', { token: S });
  const left = ['users', 'api_keys', 'provider_keys', 'requests'].map((tb) => d1(`SELECT COUNT(*) AS n FROM ${tb}`)[0].n);
  check('delete account removes everything', r.status === 200 && left.every((n) => n === 0), JSON.stringify(left));
  r = await call('GET', '/v1/nope');
  check('unknown endpoint: 404 in the OpenAI error shape', r.status === 404 && r.data.error.type === 'not_found_error', r.text);
}

main();
