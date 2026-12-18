/* Tessel — client for the Tessel API gateway (see api/ in the repository).
   The console uses it only when the gateway answers GET /v1/health; until then
   the console keeps working from this browser alone, as before.
   The API address comes from <meta name="tessel-api">; while it is empty the
   console does not call any API. */
(() => {
  const T = window.Tessel;
  const meta = document.querySelector('meta[name="tessel-api"]');
  const BASE = String(window.TESSEL_API_BASE || (meta && meta.content) || '').trim().replace(/\/+$/, '');
  let probe = null;
  let providersList = null;

  // Inside Claude (the artifact) the site uses the viewer's Claude account, not the gateway.
  const inClaude = () => new Promise((res) => {
    const check = () => !!(window.claude && typeof window.claude.use === 'function');
    // our own site and local copies are never inside Claude: no need to wait for the runtime check
    if (check() || /(^|\.)tessel\.cc$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) || !T.live || !T.live.on) return res(check());
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(timer); res(check()); } };
    const timer = setTimeout(finish, 6000);
    T.live.on(() => { if (T.live.mode !== 'pending') finish(); });
  });

  const fail = (status, message, code, extra) => Object.assign(new Error(message), { status, code: code || null, ...(extra || {}) });

  async function readError(r) {
    let d = null;
    try { d = await r.json(); } catch (e) { /* not JSON */ }
    const e = d && d.error ? d.error : {};
    return fail(r.status, e.message || `The Tessel API answered ${r.status}.`, e.code, { providers: e.providers, receipt: e.receipt || r.headers.get('x-tessel-receipt') });
  }

  const A = {
    base: BASE,
    live: false,
    health: null,

    // true once the gateway answers and can store provider keys
    ready(force) {
      if (probe && !force) return probe;
      probe = (async () => {
        if (!BASE || location.protocol === 'file:') return (A.live = false);
        if (await inClaude()) { A.inClaude = true; return (A.live = false); }
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 5000);
        try {
          const r = await fetch(BASE + '/v1/health', { signal: ctl.signal, cache: 'no-store' });
          const d = await r.json();
          A.health = d;
          A.live = !!(r.ok && d && d.byok && d.encryption && d.database);
        } catch (e) {
          A.health = null;
          A.live = false;
        } finally {
          clearTimeout(timer);
        }
        return A.live;
      })().then((v) => { A.checked = true; return v; });
      return probe;
    },

    async token() {
      const t = T.privy && T.privy.token ? await T.privy.token().catch(() => null) : null;
      if (!t) throw fail(401, 'Your sign-in has ended. Sign in again to use the API.', 'invalid_session');
      return t;
    },

    async req(method, path, body) {
      const headers = { authorization: 'Bearer ' + (await A.token()) };
      if (body !== undefined) headers['content-type'] = 'application/json';
      let r;
      try {
        r = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, cache: 'no-store' });
      } catch (e) {
        throw fail(0, 'The Tessel API could not be reached. Check your connection and try again.', 'network');
      }
      if (!r.ok) throw await readError(r);
      return r.json();
    },

    account: () => A.req('GET', '/v1/account'),
    deleteAccount: () => A.req('DELETE', '/v1/account'),
    activity: (n = 200) => A.req('GET', '/v1/account/activity?limit=' + n),
    receipt: (id) => A.req('GET', '/v1/receipts/' + encodeURIComponent(id)),
    createKey: (name) => A.req('POST', '/v1/account/keys', { name }),
    revokeKey: (id) => A.req('DELETE', '/v1/account/keys/' + encodeURIComponent(id)),
    putProvider: (id, key) => A.req('PUT', '/v1/account/providers/' + encodeURIComponent(id), { key }),
    delProvider: (id) => A.req('DELETE', '/v1/account/providers/' + encodeURIComponent(id)),
    checkProvider: (id) => A.req('POST', '/v1/account/providers/' + encodeURIComponent(id) + '/check'),

    async providers() {
      if (providersList) return providersList;
      const r = await fetch(BASE + '/v1/providers');
      if (!r.ok) throw await readError(r);
      providersList = (await r.json()).data;
      return providersList;
    },

    // Streams a chat reply. onText gets the text so far.
    // Resolves with { text, usage, model, provider, providerModel, receipt, ms, ttft }.
    async chat(body, { signal, onText } = {}) {
      const t0 = performance.now();
      const r = await fetch(BASE + '/v1/chat/completions', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + (await A.token()), 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, stream: true }),
        signal,
      });
      if (!r.ok) throw await readError(r);
      const out = { text: '', usage: null, model: r.headers.get('x-tessel-model'), provider: r.headers.get('x-tessel-provider'), providerModel: r.headers.get('x-tessel-provider-model'), receipt: r.headers.get('x-tessel-receipt'), ttft: null, ms: 0 };
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const s = line.slice(5).trim();
          if (!s || s === '[DONE]') continue;
          let c;
          try { c = JSON.parse(s); } catch (e) { continue; }
          if (c.error) throw fail(502, (c.error && c.error.message) || 'The provider stopped with an error.', 'stream_error');
          if (c.usage) out.usage = c.usage;
          const d = c.choices && c.choices[0] && c.choices[0].delta;
          if (d && typeof d.content === 'string' && d.content) {
            if (out.ttft == null) out.ttft = Math.round(performance.now() - t0);
            out.text += d.content;
            if (onText) onText({ text: out.text });
          }
        }
      }
      out.ms = Math.round(performance.now() - t0);
      return out;
    },
  };

  T.api = A;
  if (BASE) A.ready(); // start the health check early, so pages that show it rarely wait
})();
