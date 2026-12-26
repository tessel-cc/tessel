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
    if (u.pathname === '/anthropic/v1/messages') return anthropicMock(req, res, raw, u);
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
    const tool = Array.isArray(body.tools) && body.tools.length ? body.tools[0].function.name : null;
    if (tool && body.stream) {
      const chunks = [
        { id, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', tool_calls: [{ index: 0, id: 'call_mock1', type: 'function', function: { name: tool, arguments: '' } }] } }] },
        { id, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '{"city":' } }] } }] },
        { id, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '"Paris"}' } }] } }] },
        { id, object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] },
      ];
      if (body.stream_options && body.stream_options.include_usage) chunks.push({ id, object: 'chat.completion.chunk', choices: [], usage });
      return sse(res, chunks);
    }
    if (tool) {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ id, object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: null, tool_calls: [{ id: 'call_mock1', type: 'function', function: { name: tool, arguments: '{"city":"Paris"}' } }] }, finish_reason: 'tool_calls' }], usage }));
    }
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

// ---------- mock Anthropic Messages API, for Tessel Chat
const ANTHROPIC_KEY = 'sk-ant-test-0000';
const ant = { mode: 'ok', seen: [] };
function anthropicMock(req, res, raw, u) {
  const body = JSON.parse(raw || '{}');
  ant.seen.push({ headers: req.headers, body, query: u.search });
  const err = (code, type, message) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify({ type: 'error', error: { type, message } })); };
  const key = req.headers['x-api-key'] || (/^Bearer (\S+)$/.exec(req.headers.authorization || '') || [])[1];
  if (process.env.DEBUG_ANT) console.error('ANT', u.search, JSON.stringify(req.headers));
  if (key !== ANTHROPIC_KEY || ant.mode === '401') return err(401, 'authentication_error', 'invalid x-api-key');
  if (ant.mode === 'credit') return err(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.');
  if (ant.mode === '529') return err(529, 'overloaded_error', 'Overloaded');
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const ev = [
    ['message_start', { type: 'message_start', message: { id: 'msg_test1', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 20, output_tokens: 1 } } }],
    ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }],
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig' } }],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ['content_block_start', { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } }],
    ['content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Hello' } }],
    ['content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: ' there' } }],
    ['content_block_stop', { type: 'content_block_stop', index: 1 }],
    ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 100 } }],
    ['message_stop', { type: 'message_stop' }],
  ];
  let i = 0;
  const tick = () => {
    if (i < ev.length) { const [name, data] = ev[i++]; res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`); setTimeout(tick, 10); }
    else res.end();
  };
  tick();
}

// Posts to Tessel Chat and reads the event stream back.
async function chat(messages, { origin = 'https://tessel.cc', token, base = BASE } = {}) {
  const h = { 'content-type': 'application/json' };
  if (origin) h.origin = origin;
  if (token) h.authorization = 'Bearer ' + token;
  const r = await fetch(base + '/v1/free-chat', { method: 'POST', headers: h, body: JSON.stringify({ messages }) });
  const text = await r.text();
  if (!/event-stream/.test(r.headers.get('content-type') || '')) {
    let data = null;
    try { data = JSON.parse(text); } catch {}
    return { status: r.status, data, text, headers: r.headers };
  }
  const events = text.split('\n\n').filter((x) => x.startsWith('data: ')).map((x) => JSON.parse(x.slice(6)));
  return { status: r.status, events, reply: events.filter((e) => e.t).map((e) => e.t).join(''), end: events[events.length - 1], text, headers: r.headers };
}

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
function d1(sql, state = STATE) {
  const out = execFileSync('node', [WRANGLER, 'd1', 'execute', 'tessel-api', '--local', '--persist-to', state, '--json', '--command', sql], { cwd: API, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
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
    ANTHROPIC_API_KEY: ANTHROPIC_KEY, ANTHROPIC_BASE_URL: `http://127.0.0.1:${MOCK_PORT}/anthropic`,
    FREE_CHAT_PER_VISITOR: '3', FREE_CHAT_PER_USER: '5', FREE_CHAT_DAILY_USD: '1',
  };
  let log = '';
  const start = async (port, state, extra = {}) => {
    const args = [WRANGLER, 'dev', '--local', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', state, '--show-interactive-dev-session=false'];
    for (const [k, v] of Object.entries({ ...vars, ...extra })) args.push('--var', `${k}:${v}`);
    const dev = spawn('node', args, { cwd: API, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    dev.stdout.on('data', (c) => (log += c));
    dev.stderr.on('data', (c) => (log += c));
    for (let i = 0; i < 120; i++) {
      try { if ((await fetch(`http://127.0.0.1:${port}/v1/health`)).status) break; } catch {}
      await sleep(500);
    }
    return dev;
  };
  // The second Worker runs Tessel Chat on Claude Opus 5.6, to cover refusal fallbacks.
  const STATE2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tessel-api-test-'));
  let dev, dev2;
  try {
    dev = await start(PORT, STATE);
    await suite();
    execFileSync('node', [WRANGLER, 'd1', 'execute', 'tessel-api', '--local', '--persist-to', STATE2, '--file', 'schema.sql'], { cwd: API, stdio: 'ignore' });
    dev2 = await start(PORT + 1, STATE2, { FREE_CHAT_MODEL: 'claude-opus-5-6' });
    await opusSuite(`http://127.0.0.1:${PORT + 1}`, STATE2);
  } catch (e) {
    check('suite ran to the end', false, e.stack);
  } finally {
    if (dev) dev.kill('SIGTERM');
    if (dev2) dev2.kill('SIGTERM');
    mock.close();
  }
  console.log(results.join('\n'));
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log('\n--- wrangler log (tail) ---\n' + log.split('\n').slice(-40).join('\n'));
    process.exitCode = 1;
  }
  fs.rmSync(STATE, { recursive: true, force: true });
  fs.rmSync(STATE2, { recursive: true, force: true });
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
  check('free chat: served by the cheapest provider you hold a key for', r.status === 200 && r.headers.get('x-tessel-provider') === 'mock-b' && r.data.choices[0].message.content === 'Hello from B', r.text);
  check('free chat: provider got its own model id, your key, your parameters', seen.b.length === 1 && seen.b[0].body.model === 'echo-b' && seen.b[0].auth === 'Bearer ' + KEYS.b && seen.b[0].body.temperature === 0.2);
  check('free chat: cost worked out from list prices, cached tokens at the cache price', r.data.tessel && r.data.tessel.cost_usd === cost1 && r.headers.get('x-tessel-cost-usd') === String(cost1), JSON.stringify(r.data && r.data.tessel));
  check('free chat: provider cookies are not passed on', !r.headers.get('set-cookie'));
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
  // routing by speed and reliability, from measured requests
  const today = new Date().toISOString().slice(0, 10);
  const samplesB = d1("SELECT ok, fails FROM provider_stats WHERE provider = 'mock-b' AND model = 'test/echo-1'")[0];
  check('stats: each attempt is counted, failures included', samplesB && samplesB.ok >= 1 && samplesB.fails >= 2, JSON.stringify(samplesB));
  check('stats: no user, key, prompt or reply in them', !JSON.stringify(d1('SELECT * FROM provider_stats')).match(/did:privy|tsl_|Say hello|Hello from/));
  d1(`INSERT INTO provider_stats (provider, model, day, ok, fails, ttft_ms, ttft_n, gen_ms, gen_tokens) VALUES
      ('mock-b', 'test/echo-1', '${today}', 20, 30, 60000, 20, 200000, 4000),
      ('mock', 'test/echo-1', '${today}', 60, 0, 12000, 60, 30000, 6000)
      ON CONFLICT (provider, model, day) DO UPDATE SET ok = ok + excluded.ok, fails = fails + excluded.fails,
      ttft_ms = ttft_ms + excluded.ttft_ms, ttft_n = ttft_n + excluded.ttft_n, gen_ms = gen_ms + excluded.gen_ms, gen_tokens = gen_tokens + excluded.gen_tokens`);
  r = await call('POST', '/v1/chat/completions', { token: K, headers: { 'x-tessel-route': 'reliability' }, body: { model: 'test/echo-1', messages: msgs } });
  check('route reliability: the provider that fails least goes first', r.status === 200 && r.headers.get('x-tessel-provider') === 'mock' && r.headers.get('x-tessel-route') === 'reliability', r.text);
  await sleep(400);
  const relR = await call('GET', '/v1/receipts/' + r.headers.get('x-tessel-receipt'), { token: K });
  check('route: the receipt names the route and what was measured', relR.data.route === 'reliability' && relR.data.considered[0].provider === 'mock' && relR.data.considered[0].measured && relR.data.considered[0].measured.success_rate > 0.9, relR.text);
  r = await call('POST', '/v1/chat/completions', { token: K, headers: { 'x-tessel-route': 'speed' }, body: { model: 'test/echo-1', messages: msgs } });
  check('route speed: the fastest measured provider goes first', r.status === 200 && r.headers.get('x-tessel-provider') === 'mock' && r.headers.get('x-tessel-route') === 'speed', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, headers: { 'x-tessel-route': 'balanced' }, body: { model: 'test/echo-1', messages: msgs } });
  check('route balanced: price, speed and reliability together', r.status === 200 && r.headers.get('x-tessel-route') === 'balanced', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, body: { model: 'test/echo-1', messages: msgs } });
  check('route price is still the default', r.status === 200 && r.headers.get('x-tessel-provider') === 'mock-b' && r.headers.get('x-tessel-route') === 'price', r.text);
  r = await call('POST', '/v1/chat/completions', { token: K, headers: { 'x-tessel-route': 'fastest' }, body: { model: 'test/echo-1', messages: msgs } });
  check('an unknown route: 400', r.status === 400 && r.data.error.code === 'invalid_route', r.text);
  r = await call('GET', '/v1/stats');
  const st = r.data && r.data.data.find((x) => x.provider === 'mock' && x.model === 'test/echo-1');
  check('GET /v1/stats: public success rate, first token and speed', r.status === 200 && st && st.success_rate > 0.95 && st.first_token_ms === 200 && st.tokens_per_second > 100 && !('ok' in st), r.text.slice(0, 300));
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

  // Anthropic Messages protocol
  const AH = { 'x-api-key': K, 'anthropic-version': '2023-06-01' };
  seen.b.length = 0;
  r = await call('POST', '/v1/messages', { headers: AH, body: { model: 'test/echo-1', max_tokens: 100, system: 'Be brief', messages: [{ role: 'user', content: 'Say hello' }] } });
  check('anthropic: a reply in the Messages shape', r.status === 200 && r.data.type === 'message' && r.data.role === 'assistant' && r.data.content[0].type === 'text' && r.data.content[0].text === 'Hello from B' && r.data.stop_reason === 'end_turn', r.text);
  check('anthropic: usage in input and output tokens', r.data && r.data.usage.input_tokens === 12 && r.data.usage.output_tokens === 5, r.text);
  check('anthropic: system prompt and max_tokens reach the provider', seen.b[0] && seen.b[0].body.messages[0].role === 'system' && seen.b[0].body.messages[0].content === 'Be brief' && seen.b[0].body.max_tokens === 100 && seen.b[0].auth === 'Bearer ' + KEYS.b);
  check('anthropic: routed and receipted like any request', r.headers.get('x-tessel-provider') === 'mock-b' && /^req_/.test(r.headers.get('x-tessel-receipt') || ''));
  await sleep(400);
  r = await call('GET', '/v1/receipts/' + r.headers.get('x-tessel-receipt'), { token: K });
  check('anthropic: the receipt names the protocol', r.data && r.data.protocol === 'anthropic', r.text);
  r = await call('POST', '/v1/messages', { headers: AH, body: { model: 'test/echo-1', messages: [{ role: 'user', content: 'hi' }] } });
  check('anthropic: errors in the Anthropic shape', r.status === 400 && r.data.type === 'error' && r.data.error.type === 'invalid_request_error' && /max_tokens/.test(r.data.error.message), r.text);
  r = await call('POST', '/v1/messages', { headers: { 'anthropic-version': '2023-06-01' }, body: { model: 'test/echo-1', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] } });
  check('anthropic: no key is a 401 authentication_error', r.status === 401 && r.data.error.type === 'authentication_error', r.text);
  let ar = await fetch(BASE + '/v1/messages', { method: 'POST', headers: { ...AH, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'test/echo-1', max_tokens: 50, stream: true, messages: [{ role: 'user', content: 'Say hello' }] }) });
  let at = await ar.text();
  let evs = at.split('\n\n').filter((x) => x.includes('data:')).map((x) => JSON.parse(x.split('\n').find((l) => l.startsWith('data:')).slice(5)));
  const atext = evs.filter((e) => e.type === 'content_block_delta').map((e) => e.delta.text).join('');
  const mdelta = evs.find((e) => e.type === 'message_delta');
  check('anthropic stream: message_start, text deltas, message_delta, message_stop', ar.status === 200 && evs[0].type === 'message_start' && atext === 'Hello from B' && mdelta && mdelta.delta.stop_reason === 'end_turn' && mdelta.usage.output_tokens === 5 && evs[evs.length - 1].type === 'message_stop', at.slice(0, 400));
  const tools = [{ name: 'get_weather', description: 'Weather for a city', input_schema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] } }];
  seen.b.length = 0;
  r = await call('POST', '/v1/messages', { headers: AH, body: { model: 'test/echo-1', max_tokens: 50, tools, tool_choice: { type: 'any' }, messages: [
    { role: 'user', content: 'Weather in Paris?' },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_1', name: 'get_weather', input: { city: 'Paris' } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'Sunny' }] },
  ] } });
  check('anthropic tools: a tool call comes back as a tool_use block', r.status === 200 && r.data.stop_reason === 'tool_use' && r.data.content[0].type === 'tool_use' && r.data.content[0].name === 'get_weather' && r.data.content[0].input.city === 'Paris', r.text);
  const sentB = seen.b[0] && seen.b[0].body;
  check('anthropic tools: tools, tool_choice and tool results are translated', sentB && sentB.tools[0].function.name === 'get_weather' && sentB.tool_choice === 'required' && sentB.messages[1].tool_calls[0].id === 'toolu_1' && sentB.messages[2].role === 'tool' && sentB.messages[2].tool_call_id === 'toolu_1' && sentB.messages[2].content === 'Sunny', JSON.stringify(sentB && sentB.messages));
  ar = await fetch(BASE + '/v1/messages', { method: 'POST', headers: { ...AH, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'test/echo-1', max_tokens: 50, stream: true, tools, messages: [{ role: 'user', content: 'Weather in Paris?' }] }) });
  at = await ar.text();
  evs = at.split('\n\n').filter((x) => x.includes('data:')).map((x) => JSON.parse(x.split('\n').find((l) => l.startsWith('data:')).slice(5)));
  const tstart = evs.find((e) => e.type === 'content_block_start');
  const pj = evs.filter((e) => e.type === 'content_block_delta' && e.delta.type === 'input_json_delta').map((e) => e.delta.partial_json).join('');
  check('anthropic stream tools: tool_use block with input_json_delta', tstart && tstart.content_block.type === 'tool_use' && tstart.content_block.name === 'get_weather' && pj === '{"city":"Paris"}' && evs.find((e) => e.type === 'message_delta').delta.stop_reason === 'tool_use', at.slice(0, 500));

  // Gemini protocol
  const GH = { 'x-goog-api-key': K };
  seen.b.length = 0;
  r = await call('POST', '/v1beta/models/test%2Fecho-1:generateContent', { headers: GH, body: { contents: [{ role: 'user', parts: [{ text: 'Say hello' }] }], systemInstruction: { parts: [{ text: 'Be brief' }] }, generationConfig: { maxOutputTokens: 50, temperature: 0.1 } } });
  check('gemini: a reply in the generateContent shape', r.status === 200 && r.data.candidates[0].content.role === 'model' && r.data.candidates[0].content.parts[0].text === 'Hello from B' && r.data.candidates[0].finishReason === 'STOP', r.text);
  check('gemini: usageMetadata', r.data && r.data.usageMetadata.promptTokenCount === 12 && r.data.usageMetadata.candidatesTokenCount === 5, r.text);
  check('gemini: system instruction and generation config reach the provider', seen.b[0] && seen.b[0].body.messages[0].content === 'Be brief' && seen.b[0].body.max_tokens === 50 && seen.b[0].body.temperature === 0.1);
  r = await call('POST', '/v1beta/models/test/echo-1:generateContent?key=' + K, { body: { contents: [{ parts: [{ text: 'Say hello' }] }] } });
  check('gemini: the key as ?key=, the model id with a plain slash', r.status === 200 && r.data.candidates[0].content.parts[0].text === 'Hello from B', r.text);
  await sleep(400);
  r = await call('GET', '/v1/receipts/' + r.headers.get('x-tessel-receipt'), { token: K });
  check('gemini: the receipt names the protocol', r.data && r.data.protocol === 'gemini', r.text);
  let gr = await fetch(BASE + '/v1beta/models/test%2Fecho-1:streamGenerateContent?alt=sse', { method: 'POST', headers: { ...GH, 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Say hello' }] }] }) });
  let gt = await gr.text();
  let gev = gt.split(/\r?\n\r?\n/).filter((x) => x.startsWith('data:')).map((x) => JSON.parse(x.slice(5)));
  const gtext = gev.map((e) => e.candidates[0].content.parts.map((p) => p.text || '').join('')).join('');
  const glast = gev[gev.length - 1];
  check('gemini stream (alt=sse): text chunks, then finishReason and usage', gr.status === 200 && /event-stream/.test(gr.headers.get('content-type')) && gtext === 'Hello from B' && glast.candidates[0].finishReason === 'STOP' && glast.usageMetadata.candidatesTokenCount === 5, gt.slice(0, 400));
  r = await call('POST', '/v1beta/models/test%2Fecho-1:streamGenerateContent', { headers: GH, body: { contents: [{ role: 'user', parts: [{ text: 'Say hello' }] }] } });
  check('gemini stream without alt=sse: a JSON array', r.status === 200 && Array.isArray(r.data) && r.data.length >= 2, r.text.slice(0, 300));
  const gtools = [{ functionDeclarations: [{ name: 'get_weather', description: 'Weather for a city', parameters: { type: 'object', properties: { city: { type: 'string' } } } }] }];
  seen.b.length = 0;
  r = await call('POST', '/v1beta/models/test%2Fecho-1:generateContent', { headers: GH, body: { tools: gtools, contents: [
    { role: 'user', parts: [{ text: 'Weather in Paris?' }] },
    { role: 'model', parts: [{ functionCall: { name: 'get_weather', args: { city: 'Paris' } } }] },
    { role: 'user', parts: [{ functionResponse: { name: 'get_weather', response: { sky: 'sunny' } } }] },
  ] } });
  check('gemini tools: a function call comes back as functionCall', r.status === 200 && r.data.candidates[0].content.parts[0].functionCall.name === 'get_weather' && r.data.candidates[0].content.parts[0].functionCall.args.city === 'Paris', r.text);
  const gsent = seen.b[0] && seen.b[0].body;
  check('gemini tools: declarations, calls and responses are matched up', gsent && gsent.tools[0].function.name === 'get_weather' && gsent.messages[1].tool_calls[0].id === gsent.messages[2].tool_call_id && gsent.messages[2].content === '{"sky":"sunny"}', JSON.stringify(gsent && gsent.messages));
  r = await call('POST', '/v1beta/models/nope%2Fnone:generateContent', { headers: GH, body: { contents: [{ parts: [{ text: 'hi' }] }] } });
  check('gemini: errors in the Google shape', r.status === 404 && r.data.error.code === 404 && r.data.error.status === 'NOT_FOUND', r.text);
  r = await call('POST', '/v1beta/models/test%2Fecho-1:generateContent', { body: { contents: [{ parts: [{ text: 'hi' }] }] } });
  check('gemini: no key is UNAUTHENTICATED', r.status === 401 && r.data.error.status === 'UNAUTHENTICATED', r.text);
  r = await call('POST', '/v1/chat/completions', { headers: { 'x-api-key': 'tsl_' + 'x'.repeat(40) }, body: { model: 'test/echo-1', messages: msgs } });
  check('a wrong key in x-api-key is refused', r.status === 401 && r.data.error.code === 'invalid_api_key', r.text);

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
  await freeChatSuite(S);
  r = await call('GET', '/v1/nope');
  check('unknown endpoint: 404 in the OpenAI error shape', r.status === 404 && r.data.error.type === 'not_found_error', r.text);
}

async function freeChatSuite(S) {
  const day = new Date().toISOString().slice(0, 10);
  const hi = [{ role: 'user', content: 'Hi there' }];
  let r = await call('GET', '/v1/health');
  check('free chat: health says Tessel Chat is on', r.status === 200 && r.data.free_chat === true && r.data.version === '0.3.0', r.text);
  r = await call('GET', '/v1/free-chat', { headers: { origin: 'https://tessel.cc' } });
  check('free chat: status for a visitor', r.status === 200 && r.data.enabled && r.data.open && r.data.model === 'claude-haiku-5-5' && r.data.model_name === 'Claude Haiku 5.5' && !r.data.signed_in && r.data.limit === 3 && r.data.remaining === 3 && /T00:00:00Z$/.test(r.data.resets_at), r.text);
  check('free chat: only tessel.cc gets CORS', r.headers.get('access-control-allow-origin') === 'https://tessel.cc');

  let c = await chat(hi, { origin: null });
  check('free chat: no Origin is refused', c.status === 403 && c.data.error.code === 'origin_not_allowed', c.text);
  c = await chat(hi, { origin: 'https://evil.example' });
  check('free chat: another site is refused', c.status === 403, c.text);
  c = await chat([{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello' }]);
  check('free chat: the last message must be the visitor’s', c.status === 400 && c.data.error.code === 'invalid_request', c.text);
  c = await chat([{ role: 'user', content: 'x'.repeat(4001) }]);
  check('free chat: a message over 4,000 characters is refused', c.status === 413 && c.data.error.code === 'message_too_long', c.text);
  check('free chat: refused requests do not count', d1(`SELECT COUNT(*) AS n FROM free_chat_usage`)[0].n === 0);

  ant.seen.length = 0;
  c = await chat(hi);
  const sent = ant.seen[0];
  check('free chat: streams the reply, then done with what is left', c.status === 200 && c.reply === 'Hello there' && c.end.done && c.end.stop === 'end_turn' && c.end.remaining === 2, c.text);
  check('free chat: calls the Messages API with Tessel’s key, no fallback beta on Haiku', sent && (sent.headers['x-api-key'] === ANTHROPIC_KEY || sent.headers.authorization === 'Bearer ' + ANTHROPIC_KEY) && !/server-side-fallback/.test(sent.headers['anthropic-beta'] || ''), JSON.stringify(sent && sent.headers));
  check('free chat: Claude Haiku 5.5, low effort, streaming, capped reply', sent && sent.body.model === 'claude-haiku-5-5' && sent.body.output_config.effort === 'low' && !('fallbacks' in sent.body) && sent.body.stream === true && sent.body.max_tokens === 4096 && !('temperature' in sent.body) && !('thinking' in sent.body), JSON.stringify(sent && sent.body).slice(0, 300));
  check('free chat: system prompt and the conversation as sent', sent && /Tessel Chat/.test(sent.body.system) && sent.body.messages.length === 1 && sent.body.messages[0].content === 'Hi there', JSON.stringify(sent && sent.body.messages));
  await sleep(300);
  let all = d1(`SELECT * FROM free_chat_usage WHERE who = '*'`)[0];
  check('free chat: the day’s total counts tokens and cost, not text', all && all.day === day && all.messages === 1 && all.tokens_in === 20 && all.tokens_out === 100 && Math.abs(all.cost_usd - 0.000052) < 1e-12 && !JSON.stringify(all).includes('Hi there'), JSON.stringify(all));
  const vis = d1(`SELECT * FROM free_chat_usage WHERE who LIKE 'v:%'`);
  check('free chat: the visitor is a hash, with one message', vis.length === 1 && /^v:[0-9a-f]{32}$/.test(vis[0].who) && vis[0].messages === 1, JSON.stringify(vis));

  // history: the newest 20 messages, starting with the visitor
  ant.seen.length = 0;
  const long = [];
  for (let i = 0; i < 31; i++) long.push({ role: i % 2 ? 'assistant' : 'user', content: 'turn ' + i });
  c = await chat(long);
  const lm = ant.seen[0] && ant.seen[0].body.messages;
  check('free chat: history is trimmed to the newest turns and starts with the visitor', c.status === 200 && lm && lm.length <= 20 && lm[0].role === 'user' && lm[lm.length - 1].content === 'turn 30', JSON.stringify(lm && lm.map((x) => x.content)));

  c = await chat(hi);
  check('free chat: third message of three', c.status === 200 && c.end.remaining === 0, c.text);
  c = await chat(hi);
  check('free chat: the daily limit is kept, with a sign-in hint', c.status === 429 && c.data.error.code === 'free_chat_limit' && /Sign in/.test(c.data.error.message), c.text);
  r = await call('GET', '/v1/free-chat', { headers: { origin: 'https://tessel.cc' } });
  check('free chat: status shows none left', r.data.remaining === 0 && r.data.used === 3, r.text);

  // signed in: its own, higher limit
  r = await call('GET', '/v1/free-chat', { token: S, headers: { origin: 'https://tessel.cc' } });
  check('free chat: a signed-in user has a higher limit', r.status === 200 && r.data.signed_in && r.data.limit === 5 && r.data.remaining === 5, r.text);
  c = await chat(hi, { token: S });
  check('free chat: a signed-in user can chat after the visitor limit', c.status === 200 && c.end.remaining === 4, c.text);
  const users = d1(`SELECT who FROM free_chat_usage WHERE who LIKE 'u:%'`);
  check('free chat: users are stored as a hash, not their id', users.length === 1 && !users[0].who.includes('did:privy'), JSON.stringify(users));

  // the API refuses the key, or there is no credit left: paused, and the message is given back
  ant.mode = '401';
  c = await chat(hi, { token: S });
  check('free chat: a refused key pauses chat without saying why', c.status === 503 && c.data.error.code === 'free_chat_paused' && !/x-api-key|sk-ant/.test(c.text), c.text);
  ant.mode = 'credit';
  c = await chat(hi, { token: S });
  check('free chat: no credit left also pauses chat', c.status === 503 && c.data.error.code === 'free_chat_paused', c.text);
  ant.mode = 'ok';
  await sleep(300);
  r = await call('GET', '/v1/free-chat', { token: S, headers: { origin: 'https://tessel.cc' } });
  check('free chat: failed calls do not use up messages', r.data.remaining === 4, r.text);

  // the daily budget for everyone
  d1(`UPDATE free_chat_usage SET cost_usd = 1.5 WHERE who = '*'`);
  c = await chat(hi, { token: S });
  check('free chat: closes when the day’s budget is spent', c.status === 429 && c.data.error.code === 'free_chat_budget' && /00:00 UTC/.test(c.data.error.message), c.text);
  r = await call('GET', '/v1/free-chat', { token: S, headers: { origin: 'https://tessel.cc' } });
  check('free chat: status says closed for today', r.data.enabled && r.data.open === false, r.text);
  d1(`UPDATE free_chat_usage SET cost_usd = 0 WHERE who = '*'`);
}

// Tessel Chat set to Claude Opus 5.6: the request asks for Anthropic's server-side refusal fallbacks.
async function opusSuite(base, state) {
  let r = await fetch(base + '/v1/free-chat', { headers: { origin: 'https://tessel.cc' } }).then((x) => x.json());
  check('free chat on Opus 5.6: status names the model', r.model === 'claude-opus-5-6' && r.model_name === 'Claude Opus 5.6', JSON.stringify(r));
  ant.mode = 'ok';
  ant.seen.length = 0;
  const c = await chat([{ role: 'user', content: 'Hi there' }], { base });
  const sent = ant.seen[0];
  check('free chat on Opus 5.6: replies', c.status === 200 && c.reply === 'Hello there' && c.end.done, c.text);
  check('free chat on Opus 5.6: sends the fallback beta and fallbacks: "default"', sent && sent.body.model === 'claude-opus-5-6' && sent.body.fallbacks === 'default' && /server-side-fallback-2026-07-01/.test(sent.headers['anthropic-beta'] || ''), JSON.stringify(sent && { beta: sent.headers['anthropic-beta'], fallbacks: sent.body.fallbacks }));
  await sleep(300);
  const all = d1(`SELECT * FROM free_chat_usage WHERE who = '*'`, state)[0];
  check('free chat on Opus 5.6: cost at Opus prices', all && Math.abs(all.cost_usd - 0.00208) < 1e-9, JSON.stringify(all));
}

main();
