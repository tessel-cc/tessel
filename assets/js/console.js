/* Tessel — Console (Models, Compare, Playground, Activity, Credits, API keys,
   Team, Settings, Status) and Provide (Set up, Nodes, Earnings).
   Data lives in T.store (private per person when published in Claude).
   Playground and Compare get real replies through T.ask.                    */
(function () {
  'use strict';
  const T = window.Tessel;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const E = (v) => T.esc(v);
  const rid = (n = 12) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((b) => (b % 36).toString(36)).join(''); };
  const hex = (n = 8) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, n); };
  const usd = (v, d = 2) => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(d);
  const usdSmart = (v) => (Math.abs(v) < 0.01 && v !== 0 ? usd(v, 5) : usd(v, 2));
  const when = (t) => T.utcStamp(t);
  const ago = (t) => { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' d ago'; };
  const tok = (s) => Math.max(1, Math.round(String(s || '').length / 4));

  /* ---------------- model catalog ---------------- */
  const V = {
    anthropic: '<svg viewBox="0 0 24 24"><path d="M12 12L21.6 12M12 12L18.2 15.6M12 12L16.8 20.3M12 12L12 19.2M12 12L7.2 20.3M12 12L5.8 15.6M12 12L2.4 12M12 12L5.8 8.4M12 12L7.2 3.7M12 12L12 4.8M12 12L16.8 3.7M12 12L18.2 8.4" stroke="#d97757" stroke-width="2.3" stroke-linecap="round"/></svg>',
    openai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35"><ellipse cx="12" cy="8.2" rx="3.4" ry="5.6"/><ellipse cx="12" cy="8.2" rx="3.4" ry="5.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="8.2" rx="3.4" ry="5.6" transform="rotate(120 12 12)"/><ellipse cx="12" cy="8.2" rx="3.4" ry="5.6" transform="rotate(180 12 12)"/><ellipse cx="12" cy="8.2" rx="3.4" ry="5.6" transform="rotate(240 12 12)"/><ellipse cx="12" cy="8.2" rx="3.4" ry="5.6" transform="rotate(300 12 12)"/></svg>',
    google: '<svg viewBox="0 0 24 24"><path d="M21.6 12.2c0-.7-.1-1.3-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" fill="#4285f4"/><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" fill="#34a853"/><path d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9z" fill="#fbbc05"/><path d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.7 9.4 5.9 12 5.9z" fill="#ea4335"/></svg>',
    zai: '<svg viewBox="0 0 24 24"><path d="M5 5h14v2.6L9.2 17H19v2.4H5v-2.6L14.8 7.4H5z" fill="currentColor"/></svg>',
    moonshot: '<svg viewBox="0 0 24 24"><path d="M5 4.5h3v6.2l5.6-6.2h3.7l-6.1 6.7 6.6 8.3h-3.8l-4.8-6.2L8 14.6v4.9H5z" fill="currentColor"/><circle cx="19.2" cy="5.4" r="1.6" fill="currentColor"/></svg>',
  };
  const mono = (ch) => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" stroke-width="1.3"/><text x="12" y="16.1" text-anchor="middle" font-family="Geist, system-ui, sans-serif" font-size="11" font-weight="600" fill="currentColor">${ch}</text></svg>`;
  Object.assign(V, { kimi: V.moonshot, deepseek: mono('D'), qwen: mono('Q'), minimax: mono('M'), xai: mono('x') });
  // Real models and public list prices from assets/data/market.js (models.dev).
  // oin/oout: the maker's own price, or the lowest listed price for open models
  // with no maker price. Offers carry no speed or uptime: nobody publishes them.
  const M = ((T.market && T.market.models) || []).map((m) => {
    const ref = m.official || m.low;
    const tier = ref.in <= 0.3 ? 'quick' : ref.in <= 2.5 ? 'default' : 'complex';
    const offers = m.offers.map((o) => ({ id: o.p, pin: o.in, pout: o.out, cache: o.cache, ctx: o.ctx, maker: !!(m.official && o.p === m.official.p) }));
    return { id: m.id, name: m.name, v: m.v, oin: ref.in, oout: ref.out, maker: m.official ? m.official.p : null, open: m.open, ctx: Math.round((m.ctx || 0) / 1000), tier, low: m.low.in, lowBy: m.low.p, offers, claude: m.v === 'anthropic' };
  });
  const model = (id) => M.find((m) => m.id === id) || M[0];
  const lgo = (m) => `<span class="lgo">${V[m.v]}</span>`;
  const pickOffer = (m, route) => {
    // Providers publish prices, not speed or uptime, so every mode ranks on price for now.
    const o = m.offers.filter((x) => x.pin <= m.oin).sort((a, b) => a.pin - b.pin || (b.maker ? 1 : 0) - (a.maker ? 1 : 0));
    return o[0] || m.offers[0];
  };
  T.catalog = M;

  /* ---------------- navigation ---------------- */
  const CON = [
    { items: [
      { href: 'app-models', icon: 'layers', label: 'Models' },
      { href: 'app-compare', icon: 'compare', label: 'Compare' },
      { href: 'app-playground', icon: 'term', label: 'Playground' },
      { href: 'app-activity', icon: 'pulse', label: 'Activity' },
      { href: 'app-credits', icon: 'coins', label: 'Credits' },
      { href: 'app-keys', icon: 'key', label: 'API keys' },
    ] },
    { title: 'Workspace', items: [{ href: 'app-team', icon: 'users', label: 'Team' }, { href: 'app-settings', icon: 'gear', label: 'Settings' }] },
    { title: 'Resources', items: [{ href: 'docs', icon: 'book', label: 'User Docs' }, { href: 'docs-p-overview', icon: 'server', label: 'Provider Docs' }, { href: 'app-status', icon: 'heart', label: 'Status' }] },
  ];
  const PRO = [
    { items: [{ href: 'provide-setup', icon: 'wrench', label: 'Set up' }, { href: 'provide-nodes', icon: 'server', label: 'Nodes' }, { href: 'provide-earnings', icon: 'chart', label: 'Earnings' }] },
    { title: 'Resources', items: [{ href: 'docs-p-overview', icon: 'book', label: 'Provider Docs' }, { href: 'app-status', icon: 'heart', label: 'Status' }] },
  ];
  const TITLES = { models: 'Models', compare: 'Compare', playground: 'Playground', activity: 'Activity', credits: 'Credits', keys: 'API keys', team: 'Team', settings: 'Settings', status: 'Status', setup: 'Set up', nodes: 'Nodes', earnings: 'Earnings' };
  const PUBLIC = new Set(['models', 'status']);

  /* ---------------- data helpers ---------------- */
  const data = { keys: [], activity: [], ledger: [], team: [], nodes: [] };
  const load = async (...names) => { for (const n of names) { try { data[n] = await T.store.list(n); } catch (e) { data[n] = data[n] || []; } } };
  const balance = () => data.ledger.reduce((s, x) => s + (+x.amount || 0), 0) - data.activity.reduce((s, x) => s + (+x.cost || 0), 0);
  const logRequest = async (row) => {
    const id = Date.now().toString(36) + rid(4);
    const rec = { created: Date.now(), ...row };
    await T.store.put('activity', id, rec);
    data.activity.unshift({ ...rec, id });
    // keep the log short: 200 rows
    if (data.activity.length > 200) {
      const old = data.activity.splice(200);
      for (const o of old) { try { await T.store.del('activity', o.id); } catch (e) {} }
    }
  };

  /* ---------------- modal ---------------- */
  const modal = (html, wire) => {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true">${html}</div>`;
    view.root.appendChild(m);
    const esc = (e) => { if (e.key === 'Escape') close(); };
    const close = () => { m.remove(); document.removeEventListener('keydown', esc); window.removeEventListener('hashchange', close); };
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', esc);
    window.addEventListener('hashchange', close);
    wire && wire(m, close);
    setTimeout(() => { const f = m.querySelector('input, select, textarea, button.pri'); f && f.focus(); }, 30);
    return close;
  };
  const confirmBox = (title, body, label, fn) => modal(`<h3>${title}</h3><p class="muted">${body}</p><div class="acts"><button class="b ghost" type="button" data-close>Cancel</button><button class="b pri red" type="button" data-ok>${label}</button></div>`, (m, close) => {
    $('[data-ok]', m).addEventListener('click', async () => { $('[data-ok]', m).disabled = true; try { await fn(); } finally { close(); } });
  });

  /* ---------------- pages ---------------- */
  const head = (t, sub, actions = '') => `<div class="chead"><div><h1 class="ch1">${t}</h1>${sub ? `<p class="csub">${sub}</p>` : ''}</div>${actions ? `<div class="toolbar">${actions}</div>` : ''}</div>`;
  const liveBanner = () => {
    const L = T.live;
    const api = 'The Tessel API is not open yet, so keys, activity and nodes here are not used for real requests.';
    const where = L.mode === 'live' ? (L.canWrite ? '' : L.note) : 'Your console is saved in this browser, under your account.';
    return `<p class="banner">${T.icon('alert')}<span>${E([where, api].filter(Boolean).join(' '))}</span></p>`;
  };

  const PAGES = {
    /* ---------- Models ---------- */
    async models(el) {
      el.innerHTML = head('Models', `Public list prices from each provider, next to the maker’s own price. Per 1M tokens, via models.dev · ${E(T.marketAsOf() || 'updated hourly')}.`) +
        `<div class="toolbar"><input class="in" type="search" placeholder="Filter models" aria-label="Filter models" data-q><div class="seg3" role="group" aria-label="Weights">${['All', 'Closed', 'Open weights'].map((v, i) => `<button type="button" aria-pressed="${i === 0}" data-v="${v}">${v}</button>`).join('')}</div></div>
        <div class="card2 scroll-x"><table class="tbl"><thead><tr><th>Model</th><th>Context</th><th class="r">Maker’s input</th><th class="r">Lowest</th><th class="r">Below maker</th><th class="r">Providers</th><th>Lowest from</th></tr></thead><tbody></tbody></table></div>`;
      const tb = $('tbody', el);
      let q = '', vend = 'All';
      const pct = (m) => (m.maker && m.low < m.oin ? Math.round((1 - m.low / m.oin) * 100) : 0);
      const draw = () => {
        const rows = M.filter((m) => (vend === 'All' || (vend === 'Closed' ? !m.open : m.open)) && (!q || (m.name + m.id).toLowerCase().includes(q)));
        tb.innerHTML = rows.map((m) => `<tr class="click" data-m="${m.id}"><td><div class="mdl">${lgo(m)}<div><b>${E(m.name)}</b><small>${E(m.id)}</small></div></div></td><td>${m.ctx}K</td><td class="r num">${m.maker ? usd(m.oin) : '—'}</td><td class="r num"><b>${usdSmart(m.low)}</b></td><td class="r">${m.maker ? `<span class="chip ${pct(m) ? 'ok' : ''}">${pct(m)}%</span>` : '—'}</td><td class="r num">${m.offers.length}</td><td>${E(m.lowBy)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No models match.</td></tr>';
      };
      draw();
      $('[data-q]', el).addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
      $$('[data-v]', el).forEach((b) => b.addEventListener('click', () => { vend = b.dataset.v; $$('[data-v]', el).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); draw(); }));
      tb.addEventListener('click', (e) => {
        const tr = e.target.closest('[data-m]');
        if (!tr) return;
        const m = model(tr.dataset.m);
        modal(`<div class="mdl">${lgo(m)}<div><h3>${m.name}</h3><small>${m.id} · ${m.ctx}K context</small></div></div>
          <p class="muted">${m.maker ? `${E(m.maker)}’s own price: ${usd(m.oin)} input · ${usd(m.oout)} output per 1M tokens.` : 'Open weights. The maker doesn’t sell this model through its own API.'} Public list prices via models.dev.</p>
          <div class="scroll-x"><table class="tbl"><thead><tr><th>Provider</th><th class="r">Input</th><th class="r">Output</th><th class="r">Cache read</th><th class="r">Context</th></tr></thead><tbody>
          ${[...m.offers].sort((a, b) => a.pin - b.pin).map((o, i) => `<tr><td>${E(o.id)} ${i === 0 ? '<span class="chip yel">lowest</span>' : ''} ${o.maker ? '<span class="chip">maker</span>' : ''}</td><td class="r num">${usdSmart(o.pin)}</td><td class="r num">${usdSmart(o.pout)}</td><td class="r num">${o.cache != null ? usdSmart(o.cache) : '—'}</td><td class="r num">${o.ctx ? Math.round(o.ctx / 1000) + 'K' : '—'}</td></tr>`).join('')}</tbody></table></div>
          <div class="acts"><button class="b ghost" type="button" data-close>Close</button><a class="b pri" href="#app-playground" data-close data-try="${m.id}">Try in Playground</a></div>`, (box) => {
          $('[data-try]', box).addEventListener('click', () => { try { sessionStorage.setItem('tessel.pgModel', m.id); } catch (e) {} });
        });
      });
    },

    /* ---------- Playground ---------- */
    async playground(el) {
      await load('ledger', 'activity');
      let mid = M[0].id;
      try { mid = sessionStorage.getItem('tessel.pgModel') || mid; } catch (e) {}
      const st = view.pg || (view.pg = { msgs: [], model: mid, route: (T.auth.account && T.auth.account.settings && T.auth.account.settings.routing) || 'price', system: '' });
      st.model = mid || st.model;
      el.innerHTML = head('Playground', 'Chat with any model on the market. Each reply is charged at the price of the provider that wins the session.') + liveBanner() +
        `<div class="pg2"><section class="chat" aria-label="Conversation"><div class="msgs" aria-live="polite"></div>
          <form class="compose"><textarea rows="1" placeholder="Message the model…" aria-label="Message" id="pgIn"></textarea><button class="b pri" type="submit" data-send>${T.icon('send')}<span>Send</span></button></form></section>
        <aside class="card2 opts"><label class="fld"><span>Model</span><select id="pgModel">${M.map((m) => `<option value="${m.id}">${m.name}</option>`).join('')}</select></label>
          <label class="fld"><span>Route by</span><select id="pgRoute"><option value="price">Price</option><option value="speed">Speed</option><option value="reliability">Reliability</option><option value="balanced">Balanced</option></select></label>
          <label class="fld"><span>System prompt</span><textarea id="pgSys" placeholder="Optional instructions"></textarea></label>
          <div class="fld"><span>Session</span><small data-sess></small></div>
          <div class="fld"><span>Credits</span><small data-bal></small></div>
          <button class="b ghost" type="button" data-clear>${T.icon('trash')}Clear chat</button>
          <p class="muted" style="font-size:12.5px">${T.live && T.live.sample ? 'Replies are generated live by Claude through your Claude account. Non-Claude models here are answered by the closest Claude model; providers and charges are worked out from real list prices.' : 'Model replies are not connected yet: they open with the Tessel API. Providers and charges shown here are worked out from real list prices.'}</p></aside></div>`;
      const box = $('.msgs', el), inp = $('#pgIn', el), sel = $('#pgModel', el), rsel = $('#pgRoute', el), sys = $('#pgSys', el);
      sel.value = st.model; rsel.value = st.route; sys.value = st.system;
      const sess = () => { const m = model(sel.value), o = pickOffer(m, rsel.value); $('[data-sess]', el).textContent = `${o.id} · ${usdSmart(o.pin)} / M input (list price)`; };
      const bal = () => { $('[data-bal]', el).textContent = usd(balance()) + ' left'; };
      const msgEl = (m) => {
        const d = document.createElement('div');
        d.className = 'msg ' + (m.role === 'user' ? 'user' : 'asst') + (m.err ? ' err' : '');
        d.textContent = m.content;
        if (m.meta) { const meta = document.createElement('div'); meta.className = 'meta'; m.meta.forEach((x) => { const c = document.createElement('span'); c.className = 'chip'; c.textContent = x; meta.appendChild(c); }); d.appendChild(meta); }
        return d;
      };
      const drawAll = () => {
        box.innerHTML = '';
        if (!st.msgs.length) box.innerHTML = `<div class="empty"><b>Start a conversation</b>Ask anything. Try “Explain open-market inference in two sentences.”</div>`;
        st.msgs.forEach((m) => box.appendChild(msgEl(m)));
        box.scrollTop = box.scrollHeight;
      };
      drawAll(); sess(); bal();
      sel.addEventListener('change', () => { st.model = sel.value; sess(); });
      rsel.addEventListener('change', () => { st.route = rsel.value; sess(); });
      sys.addEventListener('input', () => (st.system = sys.value));
      $('[data-clear]', el).addEventListener('click', () => { st.msgs = []; drawAll(); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('.compose', el).requestSubmit(); } });
      inp.addEventListener('input', () => { inp.style.height = 'auto'; inp.style.height = Math.min(200, inp.scrollHeight) + 'px'; });
      let busy = null;
      $('.compose', el).addEventListener('submit', async (e) => {
        e.preventDefault();
        if (busy) { busy.abort(); return; }
        const text = inp.value.trim();
        if (!text) return;
        if (balance() <= 0) { T.toast('You are out of credits. Add credits to keep going.'); return; }
        const m = model(sel.value), o = pickOffer(m, rsel.value);
        st.msgs.push({ role: 'user', content: text });
        inp.value = ''; inp.style.height = '';
        const reply = { role: 'assistant', content: '…' };
        st.msgs.push(reply);
        drawAll();
        const out = box.lastElementChild;
        const btn = $('[data-send]', el);
        busy = new AbortController();
        btn.innerHTML = `${T.icon('stop')}<span>Stop</span>`;
        const t0 = performance.now();
        let first = 0;
        const history = st.msgs.slice(0, -1).filter((x) => !x.err).map((x) => ({ role: x.role, content: x.content }));
        if (st.system.trim()) history[0] = { role: 'user', content: `Instructions for this conversation: ${st.system.trim()}\n\n${history[0].content}` };
        try {
          const r = await T.ask(history, { modelTier: m.tier, signal: busy.signal, onText: ({ text: t }) => { if (!first) first = performance.now(); out.textContent = t; box.scrollTop = box.scrollHeight; } });
          reply.content = r.text || '(no text)';
          const ms = Math.round(performance.now() - t0), tin = tok(history.map((x) => x.content).join(' ')), tout = tok(reply.content);
          const cost = (tin * o.pin + tout * o.pout) / 1e6;
          reply.meta = [m.name, o.id, `${tin} in · ${tout} out`, `${ms} ms`, usdSmart(cost)];
          await logRequest({ model: m.id, provider: o.id, tin, tout, ms, ttft: first ? Math.round(first - t0) : ms, cost, source: 'Playground', status: 200 });
        } catch (err) {
          if (err && err.name === 'AbortError') { reply.content = out.textContent.replace(/^…$/, '') || 'Stopped.'; }
          else { reply.content = err && err.code === 'rate_limited' ? 'Too many requests right now. Wait a moment and try again.' : (err && err.message) || 'The request failed.'; reply.err = true; }
        } finally {
          busy = null;
          btn.innerHTML = `${T.icon('send')}<span>Send</span>`;
          drawAll(); bal();
        }
      });
    },

    /* ---------- Compare ---------- */
    async compare(el) {
      await load('ledger', 'activity');
      const st = view.cmp || (view.cmp = { a: 'anthropic/claude-haiku-5.5', b: 'anthropic/claude-sonnet-5.5', prompt: '' });
      const col = (k) => `<section class="cmpcol" data-col="${k}"><label class="fld"><span>Model ${k.toUpperCase()}</span><select data-sel="${k}">${M.map((m) => `<option value="${m.id}">${m.name}</option>`).join('')}</select></label><div class="kv" data-kv></div><div class="out" data-out><span class="muted">The reply appears here.</span></div></section>`;
      el.innerHTML = head('Compare', 'Send one prompt to two models and compare quality, speed and cost.') + liveBanner() +
        `<form class="card2" data-form><label class="fld"><span>Prompt</span><textarea id="cmpIn" placeholder="For example: Summarise the trade-offs of open-market inference in three bullet points."></textarea></label><div class="toolbar" style="margin:12px 0 0"><button class="b pri" type="submit">${T.icon('send')}Run both</button><span class="muted" data-cbal></span></div></form>
        <div class="cmpg" style="margin-top:12px">${col('a')}${col('b')}</div>`;
      $('[data-sel="a"]', el).value = st.a; $('[data-sel="b"]', el).value = st.b; $('#cmpIn', el).value = st.prompt;
      const kv = (k, m) => { const o = pickOffer(m, 'price'); $(`[data-col="${k}"] [data-kv]`, el).innerHTML = `<span class="chip">${E(o.id)}</span><span class="chip">${usdSmart(o.pin)} / M in</span>`; };
      ['a', 'b'].forEach((k) => { const s = $(`[data-sel="${k}"]`, el); kv(k, model(s.value)); s.addEventListener('change', () => { st[k] = s.value; kv(k, model(s.value)); }); });
      $('[data-cbal]', el).textContent = usd(balance()) + ' in credits';
      $('#cmpIn', el).addEventListener('input', (e) => (st.prompt = e.target.value));
      $('[data-form]', el).addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = $('#cmpIn', el).value.trim();
        if (!text) return;
        if (balance() <= 0) { T.toast('You are out of credits. Add credits to keep going.'); return; }
        const btn = $('[type=submit]', el);
        btn.disabled = true;
        await Promise.all(['a', 'b'].map(async (k) => {
          const m = model($(`[data-sel="${k}"]`, el).value), o = pickOffer(m, 'price');
          const out = $(`[data-col="${k}"] [data-out]`, el);
          out.textContent = 'Waiting for the first token…';
          const t0 = performance.now();
          let first = 0;
          try {
            const r = await T.ask(text, { modelTier: m.tier, onText: ({ text: t }) => { if (!first) first = performance.now(); out.textContent = t; } });
            out.textContent = r.text;
            const ms = Math.round(performance.now() - t0), tin = tok(text), tout = tok(r.text), cost = (tin * o.pin + tout * o.pout) / 1e6;
            $(`[data-col="${k}"] [data-kv]`, el).innerHTML = [o.id, `${first ? Math.round(first - t0) : ms} ms first token`, `${ms} ms total`, `${tin} in · ${tout} out`, usdSmart(cost)].map((x) => `<span class="chip">${E(x)}</span>`).join('');
            await logRequest({ model: m.id, provider: o.id, tin, tout, ms, ttft: first ? Math.round(first - t0) : ms, cost, source: 'Compare', status: 200 });
          } catch (err) {
            out.textContent = err && err.code === 'rate_limited' ? 'Too many requests right now. Try again shortly.' : (err && err.message) || 'The request failed.';
          }
        }));
        btn.disabled = false;
        $('[data-cbal]', el).textContent = usd(balance()) + ' in credits';
      });
    },

    /* ---------- Activity ---------- */
    async activity(el) {
      await load('activity');
      const draw = () => {
        const rows = data.activity;
        const spent = rows.reduce((s, r) => s + (+r.cost || 0), 0);
        const avg = rows.length ? Math.round(rows.reduce((s, r) => s + (+r.ms || 0), 0) / rows.length) : 0;
        el.innerHTML = head('Activity', 'Every request with its model, provider, tokens, latency and charge. Prompt and reply contents are never stored.', `<button class="b ghost" type="button" data-csv>${T.icon('copy')}Copy CSV</button><button class="b ghost red" type="button" data-wipe ${rows.length ? '' : 'disabled'}>${T.icon('trash')}Clear log</button>`) + liveBanner() +
          `<div class="grid4" style="margin-bottom:12px"><div class="stat"><small>Requests</small><b>${rows.length}</b></div><div class="stat"><small>Spent</small><b>${usdSmart(spent)}</b></div><div class="stat"><small>Tokens</small><b>${rows.reduce((s, r) => s + (+r.tin || 0) + (+r.tout || 0), 0).toLocaleString('en-US')}</b></div><div class="stat"><small>Avg. latency</small><b>${avg} ms</b></div></div>
          <div class="card2 scroll-x">${rows.length ? `<table class="tbl"><thead><tr><th>Time</th><th>Model</th><th>Provider</th><th>Source</th><th class="r">Tokens</th><th class="r">Latency</th><th class="r">Charge</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td class="num">${when(r.created)}</td><td>${E(model(r.model).name)}</td><td class="mono">${E(r.provider)}</td><td>${E(r.source || 'API')}</td><td class="r num">${(+r.tin || 0)} / ${(+r.tout || 0)}</td><td class="r num">${+r.ms || 0} ms</td><td class="r num">${usdSmart(+r.cost || 0)}</td><td class="r"><button class="icon-btn" type="button" aria-label="Delete row" data-del="${E(r.id)}">${T.icon('trash')}</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty"><b>No requests yet</b>Send a message in the <a href="#app-playground">Playground</a> or run a <a href="#app-compare">Compare</a>.</div>`}</div>`;
        $$('[data-del]', el).forEach((b) => b.addEventListener('click', async () => { await T.store.del('activity', b.dataset.del); data.activity = data.activity.filter((x) => x.id !== b.dataset.del); draw(); }));
        $('[data-csv]', el).addEventListener('click', () => T.copy(['time,model,provider,source,tokens_in,tokens_out,latency_ms,charge_usd', ...rows.map((r) => [new Date(r.created).toISOString(), r.model, r.provider, r.source, r.tin, r.tout, r.ms, (+r.cost || 0).toFixed(6)].join(','))].join('\n'), 'CSV copied'));
        $('[data-wipe]', el).addEventListener('click', () => confirmBox('Clear the activity log?', 'This deletes every row. Charges already made stay on your balance.', 'Clear log', async () => { for (const r of data.activity) await T.store.del('activity', r.id); data.activity = []; draw(); }));
      };
      draw();
    },

    /* ---------- Credits ---------- */
    async credits(el) {
      await load('ledger', 'activity');
      const draw = () => {
        const days = 14, now = new Date(); now.setUTCHours(0, 0, 0, 0);
        const buckets = Array.from({ length: days }, (_, i) => ({ t: now.getTime() - (days - 1 - i) * 864e5, v: 0 }));
        data.activity.forEach((r) => { const b = buckets.find((x) => r.created >= x.t && r.created < x.t + 864e5); if (b) b.v += +r.cost || 0; });
        const max = Math.max(...buckets.map((b) => b.v), 1e-9);
        const spent = data.activity.reduce((s, r) => s + (+r.cost || 0), 0);
        el.innerHTML = head('Credits', 'Tessel is prepaid. Requests draw from your balance at the price of the provider that served them.', `<button class="b pri" type="button" data-add>${T.icon('plus')}Add credits</button>`) + liveBanner() +
          `<div class="grid3" style="margin-bottom:12px"><div class="stat"><small>Balance</small><b>${usd(balance())}</b></div><div class="stat"><small>Spent so far</small><b>${usdSmart(spent)}</b></div><div class="stat"><small>Saved vs. official prices</small><b>${usdSmart(data.activity.reduce((s, r) => { const m = model(r.model); return s + ((+r.tin || 0) * m.oin + (+r.tout || 0) * m.oout) / 1e6 - (+r.cost || 0); }, 0))}</b></div></div>
          <div class="card2"><h3>Spend, last 14 days</h3><div class="spark">${buckets.map((b) => `<i style="height:${Math.max(2, (b.v / max) * 100)}%" title="${T.utcDate(b.t)} · ${usdSmart(b.v)}"></i>`).join('')}</div><div class="spark-x"><span>${T.utcDate(buckets[0].t).replace(/ \d{4}$/, '')}</span><span>Today</span></div></div>
          <div class="card2 scroll-x"><h3>Transactions</h3><p>Credits added to this account.</p><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Note</th><th class="r">Amount</th></tr></thead><tbody>${data.ledger.map((x) => `<tr><td>${when(x.created)}</td><td>${E(x.kind)}</td><td class="muted">${E(x.note || '')}</td><td class="r num">${usd(+x.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No transactions yet.</td></tr>'}</tbody></table></div>`;
        $('[data-add]', el).addEventListener('click', () => modal(`<h3>Add credits</h3><p class="muted">Payments open with the API. Until then you can add test credits, which are not money, to try the Playground and Compare.</p><div class="seg3" role="group">${[10, 25, 100].map((v, i) => `<button type="button" aria-pressed="${i === 0}" data-amt="${v}">$${v}</button>`).join('')}</div><div class="acts"><button class="b ghost" type="button" data-close>Cancel</button><button class="b pri" type="button" data-go>Add test credits</button></div>`, (m, close) => {
          let amt = 10;
          $$('[data-amt]', m).forEach((b) => b.addEventListener('click', () => { amt = +b.dataset.amt; $$('[data-amt]', m).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
          $('[data-go]', m).addEventListener('click', async () => {
            const id = 'c' + Date.now().toString(36);
            const rec = { created: Date.now(), amount: amt, kind: 'Test credits', note: 'Added in the console' };
            await T.store.put('ledger', id, rec);
            data.ledger.unshift({ ...rec, id });
            close(); draw(); T.toast(`$${amt} in test credits added`);
          });
        }));
      };
      draw();
    },

    /* ---------- API keys ---------- */
    async keys(el) {
      await load('keys');
      const draw = () => {
        el.innerHTML = head('API keys', 'Keys authenticate your requests to the Tessel API. A key is shown once, when you create it.', `<button class="b pri" type="button" data-new>${T.icon('plus')}Create key</button>`) + liveBanner() +
          `<div class="card2 scroll-x">${data.keys.length ? `<table class="tbl"><thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Spending limit</th><th>Last used</th><th></th></tr></thead><tbody>${data.keys.map((k) => `<tr><td><b style="font-weight:500">${E(k.name)}</b></td><td class="mono">${E(k.prefix)}…${E(k.last4)}</td><td>${when(k.created)}</td><td>${k.limit ? usd(+k.limit) + ' / month' : 'None'}</td><td class="muted">${k.used ? ago(k.used) : 'Never'}</td><td class="r"><button class="b sm ghost red" type="button" data-revoke="${E(k.id)}">Revoke</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty"><b>No API keys yet</b>Create a key to call Tessel from your code. <br><br><button class="b pri" type="button" data-new2>${T.icon('plus')}Create key</button></div>`}</div>
          <div class="card2"><h3>Use your key</h3><p>Set it as <code>TESSEL_API_KEY</code> and point any OpenAI SDK at <code>https://api.tessel.cc/v1</code>. See the <a href="#docs-quickstart">Quickstart</a>.</p><p class="muted" style="font-size:13px;margin:0">The API at api.tessel.cc is not open yet, so this key is saved in your console but does not work for real requests.</p></div>`;
        const create = () => modal(`<h3>Create API key</h3><label class="fld"><span>Name</span><input id="kName" placeholder="For example: laptop, CI, staging" maxlength="48"></label><label class="fld"><span>Monthly spending limit (USD)</span><input id="kLim" type="number" min="0" step="1" placeholder="No limit"><small>Requests stop when the key reaches its limit.</small></label><div class="acts"><button class="b ghost" type="button" data-close>Cancel</button><button class="b pri" type="button" data-go>Create key</button></div>`, (m, close) => {
          $('[data-go]', m).addEventListener('click', async () => {
            const name = $('#kName', m).value.trim() || 'Untitled key';
            const secret = 'tsl-live-' + rid(32);
            const id = 'k' + Date.now().toString(36);
            const rec = { created: Date.now(), name, prefix: secret.slice(0, 13), last4: secret.slice(-4), limit: $('#kLim', m).value || '' };
            $('[data-go]', m).disabled = true;
            await T.store.put('keys', id, rec);
            data.keys.unshift({ ...rec, id });
            const box = $('.modal-box', m);
            box.innerHTML = `<h3>Copy your new key</h3><p class="muted">This is the only time it is shown. Store it somewhere safe, such as a password manager or your environment.</p><div class="keybox"><span></span><button class="b sm" type="button" data-cp>${T.icon('copy')}Copy</button></div><div class="acts"><button class="b pri" type="button" data-close>Done</button></div>`;
            $('.keybox span', box).textContent = secret;
            $('[data-cp]', box).addEventListener('click', () => T.copy(secret, 'Key copied'));
            draw();
          });
        });
        $$('[data-new], [data-new2]', el).forEach((b) => b.addEventListener('click', create));
        $$('[data-revoke]', el).forEach((b) => b.addEventListener('click', () => confirmBox('Revoke this key?', 'Requests that use it will fail at once. This cannot be undone.', 'Revoke key', async () => { await T.store.del('keys', b.dataset.revoke); data.keys = data.keys.filter((k) => k.id !== b.dataset.revoke); draw(); })));
      };
      draw();
    },

    /* ---------- Team ---------- */
    async team(el) {
      await load('team');
      const me = T.live.me || {};
      const draw = () => {
        el.innerHTML = head('Team', 'Share credits and keys with the people you work with.', `<button class="b pri" type="button" data-inv>${T.icon('plus')}Invite member</button>`) + liveBanner() +
          `<div class="card2 scroll-x"><table class="tbl"><thead><tr><th>Member</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
          <tr><td><div class="mdl"><span class="lgo">${me.avatarUrl ? `<img alt="" src="${E(me.avatarUrl)}" style="width:34px;height:34px;border-radius:9px">` : T.icon('users')}</span><div><b data-myname></b><small data-myemail></small></div></div></td><td>Owner</td><td><span class="chip ok">Active</span></td><td></td></tr>
          ${data.team.map((t) => `<tr><td><div class="mdl"><span class="lgo">${T.icon('users')}</span><div><b>${E(t.email)}</b><small>Invited ${ago(t.created)}</small></div></div></td><td><select class="in" style="height:32px;width:auto;font-size:14px" data-role="${E(t.id)}">${['Admin', 'Developer', 'Billing', 'Viewer'].map((r) => `<option ${r === t.role ? 'selected' : ''}>${r}</option>`).join('')}</select></td><td><span class="chip">Invite pending</span></td><td class="r"><button class="b sm ghost red" type="button" data-rm="${E(t.id)}">Remove</button></td></tr>`).join('')}
          </tbody></table></div><p class="muted" style="font-size:13px;margin-top:12px">Invites are saved with your console. Tessel does not send invite emails yet.</p>`;
        $('[data-myname]', el).textContent = T.auth.displayName();
        $('[data-myemail]', el).textContent = T.auth.displayEmail();
        $('[data-inv]', el).addEventListener('click', () => modal(`<h3>Invite a member</h3><label class="fld"><span>Email address</span><input id="tMail" type="email" placeholder="name@company.com"></label><label class="fld"><span>Role</span><select id="tRole"><option>Developer</option><option>Admin</option><option>Billing</option><option>Viewer</option></select></label><p class="note muted" style="font-size:13px"></p><div class="acts"><button class="b ghost" type="button" data-close>Cancel</button><button class="b pri" type="button" data-go>Send invite</button></div>`, (m, close) => {
          $('[data-go]', m).addEventListener('click', async () => {
            const email = $('#tMail', m).value.trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { $('.note', m).textContent = 'Enter a valid email address.'; return; }
            const id = 't' + Date.now().toString(36);
            const rec = { created: Date.now(), email, role: $('#tRole', m).value };
            await T.store.put('team', id, rec);
            data.team.unshift({ ...rec, id });
            close(); draw(); T.toast('Invite saved');
          });
        }));
        $$('[data-role]', el).forEach((s) => s.addEventListener('change', async () => { const t = data.team.find((x) => x.id === s.dataset.role); t.role = s.value; const { id, ...rest } = t; await T.store.put('team', id, rest); T.toast('Role updated'); }));
        $$('[data-rm]', el).forEach((b) => b.addEventListener('click', () => confirmBox('Remove this member?', 'They lose access to this workspace.', 'Remove', async () => { await T.store.del('team', b.dataset.rm); data.team = data.team.filter((t) => t.id !== b.dataset.rm); draw(); })));
      };
      draw();
    },

    /* ---------- Settings ---------- */
    async settings(el) {
      const a = T.auth.account || {};
      const s = a.settings || {};
      el.innerHTML = head('Settings', 'Your profile, routing defaults and privacy preferences.') + liveBanner() +
        `<form class="card2" data-prof><h3>Profile</h3><p>Shown on receipts and invites.</p><div class="formgrid"><label class="fld"><span>Name</span><input id="sName" disabled></label><label class="fld"><span>Contact email</span><input id="sMail" type="email"></label><label class="fld full"><span>Organization</span><input id="sOrg" maxlength="60"></label></div></form>
        <form class="card2" data-route><h3>Routing defaults</h3><p>Used when a request doesn’t set its own routing.</p><div class="formgrid">
          <label class="fld"><span>Route by</span><select id="sRoute"><option value="price">Price</option><option value="speed">Speed</option><option value="reliability">Reliability</option><option value="balanced">Balanced</option></select></label>
          <label class="fld"><span>Max input price per 1M tokens</span><input id="sMax" type="number" min="0" step="0.01" placeholder="No limit"></label>
          <label class="fld full"><span>Fallback models, in order</span><select id="sFall" multiple size="4">${M.map((m) => `<option value="${m.id}">${m.name}</option>`).join('')}</select><small>Hold Ctrl or ⌘ to pick several. With none, Tessel returns an error instead of switching models.</small></label></div></form>
        <form class="card2" data-priv><h3>Privacy</h3><p>How strictly requests are handled.</p><div class="opts">
          <label class="chk"><input type="checkbox" id="sTee"> Only route to providers running in a TEE</label>
          <label class="chk"><input type="checkbox" id="sStrict"> Block requests when the Tessel Client is not masking</label>
          <label class="chk"><input type="checkbox" id="sNotify"> Email me when a provider fails a model test I was routed to</label></div></form>
        <div class="toolbar" style="margin-top:12px"><button class="b pri" type="button" data-save>Save changes</button><span class="muted" data-saved></span></div>
        <div class="card2" style="margin-top:24px"><h3>Account</h3><p>Signed in as <b data-who></b>.</p><div class="toolbar"><button class="b ghost" type="button" data-out>${T.icon('out')}Sign out</button><button class="b ghost red" type="button" data-del>${T.icon('trash')}Delete account</button></div></div>`;
      $('#sName', el).value = T.auth.displayName();
      $('#sMail', el).value = a.email || '';
      $('#sOrg', el).value = a.org || 'Personal';
      $('#sRoute', el).value = s.routing || 'price';
      $('#sMax', el).value = s.maxPrice || '';
      [...$('#sFall', el).options].forEach((o) => (o.selected = (s.fallbacks || []).includes(o.value)));
      $('#sTee', el).checked = !!s.tee; $('#sStrict', el).checked = s.dataPolicy === 'strict'; $('#sNotify', el).checked = s.notify !== false;
      $('[data-who]', el).textContent = T.auth.displayEmail() || T.auth.displayName();
      $('[data-save]', el).addEventListener('click', async () => {
        const mail = $('#sMail', el).value.trim();
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) { $('[data-saved]', el).textContent = 'Enter a valid email address.'; return; }
        $('[data-save]', el).disabled = true;
        await T.auth.update({ email: mail, org: $('#sOrg', el).value.trim() || 'Personal', settings: { routing: $('#sRoute', el).value, maxPrice: $('#sMax', el).value, fallbacks: [...$('#sFall', el).selectedOptions].map((o) => o.value), tee: $('#sTee', el).checked, dataPolicy: $('#sStrict', el).checked ? 'strict' : 'standard', notify: $('#sNotify', el).checked } });
        $('[data-save]', el).disabled = false;
        $('[data-saved]', el).textContent = 'Saved ' + T.utcTime(Date.now());
      });
      $('[data-out]', el).addEventListener('click', () => { T.auth.signOut(); T.go('top'); });
      $('[data-del]', el).addEventListener('click', () => confirmBox('Delete your Tessel account?', 'This deletes your keys, activity, team and nodes, and signs you out. It cannot be undone.', 'Delete account', async () => { await T.auth.destroy(); Object.keys(data).forEach((k) => (data[k] = [])); T.toast('Account deleted'); T.go('top'); }));
    },

    /* ---------- Status (live checks of this page's own services) ---------- */
    async status(el) {
      const L = T.live;
      // what exists today, and what is still being built (no invented uptime)
      const PARTS = [
        ['Model prices', 'live', 'Public list prices via models.dev, refreshed hourly'],
        ['Sign-in', 'live', L.mode === 'live' ? 'Your Claude account' : 'Privy: emailed code or wallet'],
        ['Console', 'live', L.mode === 'live' ? 'Saved to your account' : 'Saved in this browser, per account'],
        ['API gateway (api.tessel.cc)', 'dev', 'Not launched'],
        ['Router', 'dev', 'Not launched'],
        ['Payments', 'dev', 'Not launched'],
        ['Tessel client and Grain', 'dev', 'Not released'],
        ['Confidential (TEE) gateway', 'dev', 'Not launched'],
        ['Model tests and receipts', 'dev', 'Not launched'],
        ['Provider network', 'dev', 'Not launched'],
      ];
      el.innerHTML = head('Status', 'Checks run in your browser, and the state of each part of Tessel.') +
        `<div class="card2"><h3>Live checks</h3><p>Run in your browser just now.</p><table class="tbl"><tbody data-live></tbody></table><div class="toolbar" style="margin:12px 0 0"><button class="b ghost" type="button" data-rerun>Run again</button></div></div>
        <div class="card2 scroll-x"><h3>Parts of Tessel</h3><p>What is live today and what is still in development.</p><table class="tbl"><tbody>${PARTS.map(([n, st, d]) => `<tr><td><span class="dot ${st === 'live' ? '' : 'warn'}"></span>&nbsp;&nbsp;${E(n)}</td><td>${st === 'live' ? '<span class="chip ok">Live</span>' : '<span class="chip">In development</span>'}</td><td class="muted">${E(d)}</td></tr>`).join('')}</tbody></table></div>`;
      const run = async () => {
        const rows = [];
        const t = async (name, fn) => { const t0 = performance.now(); try { const v = await fn(); rows.push([name, true, Math.round(performance.now() - t0) + '\u00a0ms', v || '']); } catch (e) { rows.push([name, false, '', (e && e.message) || 'Not available']); } };
        await t('Model prices', async () => {
          if (!T.market) throw new Error('Price data missing');
          const age = (Date.now() - Date.parse(T.market.fetched)) / 3600e3;
          if (age > 26) throw new Error('Last updated ' + T.marketAsOf());
          return 'Updated ' + T.marketAsOf();
        });
        await t('Sign-in', async () => {
          if (L.mode === 'live') { if (!(L.me && L.me.id)) throw new Error('Not signed in to Claude'); return 'Claude account'; }
          if (location.protocol === 'file:') throw new Error('Works on tessel.cc');
          return T.auth.signedIn() ? 'Signed in as ' + T.auth.displayName() : 'Available';
        });
        await t('Console data', async () => { await T.store.account(); return L.mode === 'live' ? (L.canWrite ? 'Read and write' : 'Read only') : 'This browser'; });
        await t('Model responses', async () => { if (!L.sample) throw new Error('Opens with the API'); return 'Available through Claude'; });
        $('[data-live]', el).innerHTML = rows.map(([n, ok, ms, v]) => `<tr><td><span class="dot ${ok ? '' : 'off'}"></span>&nbsp;&nbsp;${E(n)}</td><td>${ok ? '<span class="chip ok">Operational</span>' : '<span class="chip">Unavailable</span>'}</td><td class="muted">${E(v)}</td><td class="r num muted">${E(ms)}</td></tr>`).join('');
      };
      $('[data-rerun]', el).addEventListener('click', run);
      run();
    },

    /* ---------- Provide: Set up ---------- */
    async setup(el) {
      const st = view.wiz || (view.wiz = { step: 0, node: { name: '', region: 'us-east', url: 'https://', gpu: 'H200', tee: true, models: {} }, code: hex(6).toUpperCase() });
      const steps = ['Node details', 'Models & prices', 'Install the agent', 'Review & save'];
      const draw = () => {
        const n = st.node;
        let body = '';
        if (st.step === 0) body = `<div class="card2"><h3>Node details</h3><p>Where your endpoint runs.</p><div class="formgrid">
          <label class="fld"><span>Node name</span><input id="nName" maxlength="40" placeholder="For example: fra-h200-01"></label>
          <label class="fld"><span>Region</span><select id="nRegion">${['us-east', 'us-west', 'eu-central', 'eu-west', 'ap-northeast', 'ap-southeast', 'sa-east'].map((r) => `<option>${r}</option>`).join('')}</select></label>
          <label class="fld full"><span>Endpoint URL</span><input id="nUrl" placeholder="https://inference.example.com/v1"><small>An OpenAI-compatible endpoint over HTTPS.</small></label>
          <label class="fld"><span>GPU</span><select id="nGpu">${['H200', 'H100', 'B200', 'MI325X', 'L40S'].map((g) => `<option>${g}</option>`).join('')}</select></label>
          <label class="chk" style="align-self:end"><input type="checkbox" id="nTee"> Confidential computing (TEE)</label></div></div>`;
        if (st.step === 1) body = `<div class="card2 scroll-x"><h3>Models & prices</h3><p>Pick the models you serve and set your input price per 1M tokens. It can’t be above the official price.</p><table class="tbl"><thead><tr><th></th><th>Model</th><th class="r">Official</th><th class="r">Lowest offer</th><th class="r">Your price</th></tr></thead><tbody>${M.map((m) => `<tr><td><input type="checkbox" data-mchk="${m.id}" ${n.models[m.id] != null ? 'checked' : ''} aria-label="Serve ${m.name}"></td><td><div class="mdl">${lgo(m)}<b>${m.name}</b></div></td><td class="r num">${usd(m.oin)}</td><td class="r num">${usdSmart(m.low)}</td><td class="r"><input class="in" style="width:110px;height:34px;text-align:right" type="number" min="0" step="0.001" data-mprice="${m.id}" value="${n.models[m.id] ?? ''}" placeholder="${(m.low * 0.98).toFixed(3)}"></td></tr>`).join('')}</tbody></table></div>`;
        if (st.step === 2) body = `<div class="card2"><h3>Install the agent</h3><p>Run this on the machine that serves your endpoint. The setup code links the node to your account.</p><div class="term"><span class="d"># install</span>\ncurl -fsSL https://tessel.cc/node.sh | sh\n\n<span class="d"># link this node</span>\ntessel-node login --code <span class="y">${st.code}</span>\ntessel-node serve --upstream ${E(n.url || 'https://…')} --name ${E(n.name || 'my-node')}</div><div class="toolbar" style="margin:12px 0 0"><button class="b ghost" type="button" data-cpcmd>${T.icon('copy')}Copy commands</button></div><p class="muted" style="font-size:13px;margin:6px 0 0">The node agent is not published yet, so these commands don’t work today. Your node is saved as waiting for its agent; health checks and model tests start when it connects.</p></div>`;
        if (st.step === 3) { const ms = Object.entries(n.models); body = `<div class="card2"><h3>Review</h3><p>Check the details, then save the node.</p><table class="tbl"><tbody><tr><td class="muted">Name</td><td>${E(n.name)}</td></tr><tr><td class="muted">Region</td><td>${E(n.region)}</td></tr><tr><td class="muted">Endpoint</td><td class="mono">${E(n.url)}</td></tr><tr><td class="muted">GPU</td><td>${E(n.gpu)} ${n.tee ? '<span class="chip">TEE</span>' : ''}</td></tr><tr><td class="muted">Models</td><td>${ms.map(([id, p]) => `${E(model(id).name)} at ${usdSmart(+p)}`).join('<br>') || '—'}</td></tr></tbody></table></div>`; }
        el.innerHTML = head('Set up', 'Register a node, set your prices and connect the agent.') + liveBanner() +
          `<div class="wiz"><nav class="wsteps" aria-label="Steps">${steps.map((s, i) => `<button type="button" class="${i === st.step ? 'on' : ''} ${i < st.step ? 'done' : ''}" data-step="${i}"><i>${i < st.step ? '✓' : i + 1}</i>${s}</button>`).join('')}</nav>
          <div class="wbody">${body}<p class="note muted" data-err style="font-size:13.5px"></p><div class="toolbar">${st.step ? '<button class="b ghost" type="button" data-back>Back</button>' : ''}<button class="b pri" type="button" data-next>${st.step === 3 ? 'Save node' : 'Continue'}</button></div></div></div>`;
        if (st.step === 0) { $('#nName', el).value = n.name; $('#nRegion', el).value = n.region; $('#nUrl', el).value = n.url; $('#nGpu', el).value = n.gpu; $('#nTee', el).checked = n.tee; }
        if (st.step === 2) $('[data-cpcmd]', el).addEventListener('click', () => T.copy(`curl -fsSL https://tessel.cc/node.sh | sh\ntessel-node login --code ${st.code}\ntessel-node serve --upstream ${n.url} --name ${n.name}`, 'Commands copied'));
        const err = (m) => ($('[data-err]', el).textContent = m);
        const collect = () => {
          if (st.step === 0) {
            n.name = $('#nName', el).value.trim(); n.region = $('#nRegion', el).value; n.url = $('#nUrl', el).value.trim(); n.gpu = $('#nGpu', el).value; n.tee = $('#nTee', el).checked;
            if (!n.name) return 'Give your node a name.';
            try { const u = new URL(n.url); if (u.protocol !== 'https:') return 'The endpoint must use HTTPS.'; } catch (e) { return 'Enter a valid endpoint URL.'; }
          }
          if (st.step === 1) {
            const ms = {};
            for (const c of $$('[data-mchk]', el)) {
              if (!c.checked) continue;
              const m = model(c.dataset.mchk), v = $(`[data-mprice="${m.id}"]`, el).value;
              const p = v === '' ? +(m.low * 0.98).toFixed(3) : +v;
              if (!(p > 0)) return `Set a price for ${m.name}.`;
              if (p > m.oin) return `${m.name}: your price can’t be above the official ${usd(m.oin)}.`;
              ms[m.id] = p;
            }
            if (!Object.keys(ms).length) return 'Pick at least one model.';
            n.models = ms;
          }
          return '';
        };
        $$('[data-step]', el).forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.step; if (i < st.step) { st.step = i; draw(); } }));
        const back = $('[data-back]', el);
        back && back.addEventListener('click', () => { st.step--; draw(); });
        $('[data-next]', el).addEventListener('click', async () => {
          const e = collect();
          if (e) { err(e); return; }
          if (st.step < 3) { st.step++; draw(); return; }
          const id = 'n' + Date.now().toString(36);
          await T.store.put('nodes', id, { created: Date.now(), ...JSON.parse(JSON.stringify(n)), status: 'waiting', code: st.code });
          view.wiz = null;
          T.toast('Node saved');
          T.go('provide-nodes');
        });
      };
      draw();
    },

    /* ---------- Provide: Nodes ---------- */
    async nodes(el) {
      await load('nodes');
      const draw = () => {
        el.innerHTML = head('Nodes', 'Your registered endpoints and their state.', `<a class="b pri" href="#provide-setup">${T.icon('plus')}Add node</a>`) + liveBanner() +
          `<div class="card2 scroll-x">${data.nodes.length ? `<table class="tbl"><thead><tr><th>Node</th><th>Region</th><th>Models</th><th>Status</th><th>Setup code</th><th></th></tr></thead><tbody>${data.nodes.map((n) => `<tr><td><b style="font-weight:500">${E(n.name)}</b><br><small class="muted mono">${E(n.url)}</small></td><td>${E(n.region)}</td><td>${Object.keys(n.models || {}).map((id) => E(model(id).name)).join(', ')}</td><td><span class="dot warn"></span> Waiting for agent</td><td class="mono">${E(n.code)}</td><td class="r"><button class="b sm ghost red" type="button" data-rm="${E(n.id)}">Remove</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty"><b>No nodes yet</b>Register your first endpoint to start selling inference.<br><br><a class="b pri" href="#provide-setup">Set up a node</a></div>`}</div>`;
        $$('[data-rm]', el).forEach((b) => b.addEventListener('click', () => confirmBox('Remove this node?', 'It stops receiving new sessions.', 'Remove node', async () => { await T.store.del('nodes', b.dataset.rm); data.nodes = data.nodes.filter((n) => n.id !== b.dataset.rm); draw(); })));
      };
      draw();
    },

    /* ---------- Provide: Earnings ---------- */
    async earnings(el) {
      await load('nodes');
      el.innerHTML = head('Earnings', 'What your nodes have earned. Payouts settle weekly, minus the 5% market fee.') + liveBanner() +
        `<div class="grid3" style="margin-bottom:12px"><div class="stat"><small>This week</small><b>$0.00</b></div><div class="stat"><small>Pending payout</small><b>$0.00</b></div><div class="stat"><small>Nodes online</small><b>0 / ${data.nodes.length}</b></div></div>
        <div class="card2"><div class="empty"><b>No earnings yet</b>${data.nodes.length ? 'Your nodes earn once their agent connects and they pass the model tests.' : 'Add a node to start earning.'}<br><br><a class="b ghost" href="#${data.nodes.length ? 'provide-nodes' : 'provide-setup'}">${data.nodes.length ? 'View nodes' : 'Set up a node'}</a></div></div>`;
    },
  };

  /* ---------------- the view ---------------- */
  const view = {
    themed: true,
    title: (r) => TITLES[r.sub] || (r.base === 'provide' ? 'Set up' : 'API keys'),
    render(root) {
      this.root = root;
      root.innerHTML = T.shellHTML({
        tabs: [{ id: 'app', label: 'Console', href: 'app-models' }, { id: 'provide', label: 'Provide', href: 'provide-setup' }],
        tab: 'app', search: 'Jump to…', nav: '',
      });
      this.shell = T.wireShell(root, {
        items: () => [...CON, ...PRO].flatMap((g) => g.items.map((it) => ({ ...it, group: (PRO.includes(g) ? 'Provide' : 'Console') + (g.title ? ' · ' + g.title : '') }))).concat(M.map((m) => ({ label: m.name, href: 'app-models', icon: 'layers', group: 'Model · ' + m.id }))),
      });
      $('.bar-end', root).innerHTML = '<span class="who-chip"></span>';
      T.live.on(() => { if (!root.hidden && this.r) this.show(this.r.sub, this.r); });
    },
    show(sub, r) {
      this.r = r;
      const root = this.root;
      const prov = r.base === 'provide';
      const page = sub || (prov ? 'setup' : 'keys');
      const groups = prov ? PRO : CON;
      $('.side-nav', root).innerHTML = T.navGroups(groups, (prov ? 'provide-' : 'app-') + page);
      $$('.side-tabs a', root).forEach((a, i) => a.setAttribute('aria-selected', String((i === 1) === prov)));
      $('.crumbs', root).innerHTML = `<a class="lvl1" href="#${prov ? 'provide-setup' : 'app-models'}">${prov ? 'Provide' : 'Console'}</a>${T.icon('chev')}<span class="cur"></span>`;
      const body = $('.panel-body', root);
      const L = T.live;
      const signed = T.auth.signedIn();
      $('.who-chip', root).innerHTML = signed ? `<a class="b ghost hide-m" href="#app-settings">${T.icon('users')}<span></span></a>` : '';
      if (signed) $('.who-chip span', root).textContent = T.auth.displayName();
      const fn = PAGES[page];
      if (!fn) { $('.crumbs .cur', root).textContent = 'Not found'; body.innerHTML = `<div class="cwrap">${head('Page not found', 'That console page doesn’t exist.')}<a class="b pri" href="#app-keys">Go to API keys</a></div>`; return false; }
      if (L.mode === 'pending' && !PUBLIC.has(page)) {
        $('.crumbs .cur', root).textContent = TITLES[page];
        body.innerHTML = `<div class="cwrap"><h1 class="ch1">${TITLES[page]}</h1><p class="csub">Loading your console…</p></div>`;
        return false;
      }
      if (!signed && !PUBLIC.has(page)) {
        $('.crumbs .cur', root).textContent = 'Sign in or create an account';
        body.innerHTML = `<div class="cwrap"><h1 class="ch1">Sign in or create an account</h1><div class="signin-card"><div class="auth-form"></div></div></div>`;
        const ctl = T.renderAuth($('.auth-form', body), { title: false, id: 'cs' }, () => this.show(sub, r));
        setTimeout(() => ctl && ctl.placeThumb && ctl.placeThumb(), 30);
        return false;
      }
      $('.crumbs .cur', root).textContent = TITLES[page];
      body.innerHTML = '<div class="cwrap"></div>';
      Promise.resolve(fn($('.cwrap', body))).catch((e) => {
        console.error(e);
        $('.cwrap', body).insertAdjacentHTML('beforeend', `<p class="banner">${T.icon('alert')}<span>Your console data could not be reached. Check your connection and open this page again.</span></p>`);
      });
      return false;
    },
  };
  T.view('console', view);
})();
