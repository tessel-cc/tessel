/* Tessel — Tessel Chat (#chat): a free chat answered by Claude, paid for by
   Tessel. It talks to POST /v1/free-chat on the gateway (api/src/freechat.js).
   The conversation is kept only in this browser (localStorage); the gateway
   keeps counts, never the text. The Chat links stay hidden until the gateway
   says chat is open. */
(function () {
  'use strict';
  const T = window.Tessel;
  if (!T) return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STORE = 'tessel.chat';
  const MAX_CHARS = 4000;
  const base = () => (T.api && T.api.base) || 'https://api.tessel.cc';

  const SUGGEST = [
    ['Explain how Tessel finds the cheapest provider', 'How does Tessel find the cheapest provider for a model? Explain it simply.'],
    ['Write a friendly follow-up email', 'Write a short, friendly follow-up email to a client who has not replied to my proposal for a week.'],
    ['Help me fix a Python error', 'I get "TypeError: \'NoneType\' object is not subscriptable" in Python. What usually causes it and how do I fix it?'],
    ['Plan three days to learn SQL', 'Give me a three-day plan to learn the basics of SQL, with one small exercise per day.'],
  ];

  /* ---------------- Markdown, escaped first ---------------- */
  const inline = (s) => s
    .replace(/`([^`\n]+)`/g, (m, c) => `<code>${c}</code>`)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, t, u) => `<a href="${u}" target="_blank" rel="noopener nofollow">${t}</a>`)
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?'"])/g, (m, p, u) => `${p}<a href="${u}" target="_blank" rel="noopener nofollow">${u}</a>`);

  function md(src) {
    const lines = esc(src).split('\n');
    const out = [];
    let i = 0;
    const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
    const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
    while (i < lines.length) {
      const l = lines[i];
      const fence = /^\s*```\s*([\w+#.-]*)\s*$/.exec(l);
      if (fence) {
        const code = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i++]);
        i++;
        out.push(`<div class="cc-code"><div class="cc-bar"><span>${fence[1] || 'code'}</span><button type="button" data-copy>Copy</button></div><pre><code>${code.join('\n')}</code></pre></div>`);
        continue;
      }
      if (!l.trim()) { i++; continue; }
      const h = /^(#{1,4})\s+(.*)$/.exec(l);
      if (h) { const n = Math.min(4, h[1].length + 1); out.push(`<h${n}>${inline(h[2])}</h${n}>`); i++; continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (l.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const head = cells(l);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
        out.push(`<div class="cc-table"><table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      if (/^\s*&gt;\s?/.test(l)) {
        const q = [];
        while (i < lines.length && /^\s*&gt;\s?/.test(lines[i])) q.push(lines[i++].replace(/^\s*&gt;\s?/, ''));
        out.push(`<blockquote>${inline(q.join('<br>'))}</blockquote>`);
        continue;
      }
      const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l);
      if (li) {
        const ordered = /\d/.test(li[2]);
        const items = [];
        while (i < lines.length) {
          const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
          if (m && /\d/.test(m[2]) === ordered) { items.push({ deep: m[1].length >= 2, t: m[3] }); i++; }
          else if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) { items[items.length - 1].t += ' ' + lines[i].trim(); i++; }
          else break;
        }
        const tag = ordered ? 'ol' : 'ul';
        out.push(`<${tag}>${items.map((x) => `<li${x.deep ? ' class="deep"' : ''}>${inline(x.t)}</li>`).join('')}</${tag}>`);
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^\s*```/.test(lines[i]) && !/^(#{1,4})\s/.test(lines[i]) && !/^(\s*)([-*+]|\d+[.)])\s+/.test(lines[i]) && !/^\s*&gt;/.test(lines[i])) para.push(lines[i++]);
      out.push(`<p>${inline(para.join('<br>'))}</p>`);
    }
    return out.join('');
  }

  /* ---------------- state ---------------- */
  let msgs = [];
  let status = null;
  let busy = null; // AbortController while a reply streams
  let root = null;

  const load = () => {
    try {
      const d = JSON.parse(localStorage.getItem(STORE) || 'null');
      msgs = d && Array.isArray(d.messages) ? d.messages.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string') : [];
    } catch (e) { msgs = []; }
  };
  const save = () => {
    try { localStorage.setItem(STORE, JSON.stringify({ messages: msgs.slice(-60).map(({ role, content, note }) => ({ role, content, note })) })); } catch (e) {}
  };

  async function token() {
    try {
      if (!T.privy || !T.privy.remembered()) return null;
      return await Promise.race([T.privy.token(), new Promise((r) => setTimeout(() => r(null), 2500))]);
    } catch (e) { return null; }
  }

  async function headers() {
    const h = { 'content-type': 'application/json' };
    const t = await token();
    if (t) h.authorization = 'Bearer ' + t;
    return h;
  }

  /* ---------------- view ---------------- */
  const html = () => `
  <div class="cc-page">
    <div class="cc-shell">
      <header class="cc-head">
        <div class="cc-id"><span class="cc-mark">${T.mark()}</span><div><h1>Tessel Chat</h1><p data-sub>Free AI chat, answered by Claude from Anthropic.</p></div></div>
        <div class="cc-acts"><span class="cc-left" data-left hidden></span><button class="btn line cc-new" type="button" data-new>${T.icon('plus')}New chat</button></div>
      </header>
      <div class="cc-log" data-log aria-live="polite"></div>
      <div class="cc-dock">
        <form class="cc-box" data-form>
          <label class="sr-only" for="ccInput">Message</label>
          <textarea id="ccInput" rows="1" maxlength="${MAX_CHARS}" placeholder="Message Claude…" autocomplete="off" spellcheck="true"></textarea>
          <button class="cc-send" type="submit" aria-label="Send" data-send>${T.icon('up')}</button>
          <button class="cc-stop" type="button" aria-label="Stop" data-stop hidden>${T.icon('stop')}</button>
        </form>
        <p class="cc-fine" data-fine>Claude can make mistakes, so check important answers. Don’t share passwords or private details. Your chat stays in this browser. <a href="#privacy">Privacy</a></p>
      </div>
    </div>
  </div>`;

  const emptyHTML = () => `
    <div class="cc-empty">
      <h2>What can I help <em>with?</em></h2>
      <p>Ask anything. Tessel pays for these messages, so there is no key and no card.</p>
      <div class="cc-chips">${SUGGEST.map(([t], n) => `<button type="button" class="cc-chip" data-suggest="${n}">${esc(t)}</button>`).join('')}</div>
    </div>`;

  const closedHTML = (title, text) => `
    <div class="cc-empty cc-closed">
      <h2>${title}</h2>
      <p>${text}</p>
      <div class="cc-chips"><a class="btn line" href="https://x.com/tesselcc_" target="_blank" rel="noopener">Follow @tesselcc_</a><a class="btn line" href="#top">Back to Tessel</a></div>
    </div>`;

  const msgHTML = (m, n) => m.role === 'user'
    ? `<div class="cc-msg me" data-n="${n}"><div class="cc-bubble">${esc(m.content).replace(/\n/g, '<br>')}</div></div>`
    : `<div class="cc-msg ai" data-n="${n}"><span class="cc-av">${T.mark()}</span><div class="cc-body">${m.content ? `<div class="cc-md">${md(m.content)}</div>` : ''}${m.note ? `<p class="cc-note">${esc(m.note)}</p>` : ''}${m.content ? `<div class="cc-tools"><button type="button" data-copymsg="${n}">${T.icon('copy')}Copy</button></div>` : ''}</div></div>`;

  function paint() {
    const log = $('[data-log]', root);
    if (status && !status.enabled) { log.innerHTML = closedHTML('Tessel Chat isn’t open <em>yet.</em>', 'It opens here soon. Follow @tesselcc_ to hear when it does.'); lock(true); return; }
    if (status === false) { log.innerHTML = closedHTML('Tessel Chat can’t be reached.', 'The Tessel API did not answer. Check your connection and reload the page.'); lock(true); return; }
    lock(false);
    log.innerHTML = msgs.length ? msgs.map(msgHTML).join('') : emptyHTML();
  }

  function lock(on) {
    const ta = $('#ccInput', root);
    ta.disabled = on;
    $('[data-send]', root).disabled = on;
  }

  function showLeft() {
    const el = $('[data-left]', root);
    const sub = $('[data-sub]', root);
    if (!status || !status.enabled) { el.hidden = true; return; }
    sub.innerHTML = `Free AI chat, answered by <b>${esc(status.model_name)}</b> from Anthropic.`;
    el.hidden = false;
    const left = status.remaining;
    el.textContent = !status.open ? 'Closed until 00:00 UTC' : `${left} free message${left === 1 ? '' : 's'} left today`;
    el.classList.toggle('low', status.open && left <= 3);
    const quota = !status.open ? '<b>Tessel Chat has used today’s budget.</b> It opens again at 00:00 UTC.'
      : `<b>${left} of ${status.limit} free messages left today.</b>${status.signed_in ? '' : ' <a href="#signin">Sign in</a> for more.'}`;
    $('[data-fine]', root).innerHTML = `${quota} Claude can make mistakes<span class="cc-long">, so check important answers. Don’t share passwords or private details. Your chat stays in this browser</span>. <a href="#privacy">Privacy</a>`;
  }

  // whole: redraw the conversation too (on opening the page), not only the count
  async function refresh(whole = true) {
    try {
      const r = await fetch(base() + '/v1/free-chat', { headers: await headers(), cache: 'no-store' });
      status = r.ok ? await r.json() : (whole ? false : status);
    } catch (e) { if (whole) status = false; }
    showLeft();
    if (!whole) return;
    paint();
    if (msgs.length) scrollEnd(true);
    else window.scrollTo(0, 0);
  }

  const scrollEnd = (now) => {
    const nearEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 220;
    if (now || nearEnd) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: now ? 'auto' : 'smooth' });
  };

  function notice(text, retry) {
    const log = $('[data-log]', root);
    const el = document.createElement('div');
    el.className = 'cc-err';
    el.innerHTML = `${T.icon('alert')}<span>${esc(text)}</span>${retry ? '<button type="button" data-retry>Try again</button>' : ''}`;
    log.appendChild(el);
    scrollEnd(true);
  }

  function setBusy(on) {
    $('[data-send]', root).hidden = on;
    $('[data-stop]', root).hidden = !on;
    root.classList.toggle('cc-busy', on);
  }

  /* ---------------- send ---------------- */
  async function send(text) {
    if (busy) return;
    if (text != null) {
      text = text.trim();
      if (!text) return;
      if (!msgs.length) $('[data-log]', root).innerHTML = '';
      msgs.push({ role: 'user', content: text.slice(0, MAX_CHARS) });
      save();
      $('[data-log]', root).insertAdjacentHTML('beforeend', msgHTML(msgs[msgs.length - 1], msgs.length - 1));
    }
    $('.cc-err', root) && $('.cc-err', root).remove();
    const history = msgs.filter((m) => m.content).map(({ role, content }) => ({ role, content }));
    const log = $('[data-log]', root);
    const wrap = document.createElement('div');
    wrap.className = 'cc-msg ai pending';
    wrap.innerHTML = `<span class="cc-av">${T.mark()}</span><div class="cc-body"><div class="cc-think"><i></i><i></i><i></i><span>Thinking</span></div><div class="cc-md"></div></div>`;
    log.appendChild(wrap);
    scrollEnd(true);
    busy = new AbortController();
    setBusy(true);
    let reply = '', end = null, failed = null, raf = 0;
    const out = $('.cc-md', wrap);
    const draw = () => { raf = 0; out.innerHTML = md(reply); scrollEnd(); };
    try {
      const r = await fetch(base() + '/v1/free-chat', { method: 'POST', headers: await headers(), body: JSON.stringify({ messages: history }), signal: busy.signal });
      if (!r.ok || !/event-stream/.test(r.headers.get('content-type') || '')) {
        let d = null;
        try { d = await r.json(); } catch (e) {}
        const e = (d && d.error) || {};
        failed = { message: e.message || `Tessel Chat answered ${r.status}.`, code: e.code };
      } else {
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let k;
          while ((k = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, k);
            buf = buf.slice(k + 2);
            if (!chunk.startsWith('data: ')) continue;
            let ev;
            try { ev = JSON.parse(chunk.slice(6)); } catch (e) { continue; }
            if (ev.t) {
              if (!reply) wrap.classList.remove('pending');
              reply += ev.t;
              if (!raf) raf = requestAnimationFrame(draw);
            } else if (ev.done) end = ev;
            else if (ev.error) failed = { message: ev.error, code: ev.code };
          }
        }
      }
    } catch (e) {
      if (e.name === 'AbortError') end = { stop: 'stopped' };
      else failed = { message: 'Tessel Chat could not be reached. Check your connection and try again.' };
    }
    if (raf) cancelAnimationFrame(raf);
    busy = null;
    setBusy(false);

    if (reply) {
      const note = end && end.stop === 'max_tokens' ? 'The reply was cut short at the length limit. Ask Claude to continue.'
        : end && end.stop === 'stopped' ? 'Stopped.'
        : failed ? 'The reply stopped early: ' + failed.message : '';
      msgs.push({ role: 'assistant', content: reply, note });
    } else if (end && end.stop === 'refusal') {
      msgs.push({ role: 'assistant', content: '', note: 'Claude can’t help with that request. Try asking another way.' });
    }
    save();
    wrap.remove();
    if (reply || (end && end.stop === 'refusal')) log.insertAdjacentHTML('beforeend', msgHTML(msgs[msgs.length - 1], msgs.length - 1));
    if (end && typeof end.remaining === 'number' && status) { status.remaining = end.remaining; showLeft(); }
    if (failed && !reply) {
      const again = !/limit|budget|paused|off/i.test(failed.code || '');
      // no answer is coming today: hand the message back so it isn't lost
      if (!again && msgs.length && msgs[msgs.length - 1].role === 'user') {
        const last = msgs.pop();
        save();
        const el = log.querySelector(`.cc-msg.me[data-n="${msgs.length}"]`);
        if (el) el.remove();
        const ta = $('#ccInput', root);
        if (!ta.value) { ta.value = last.content; grow(ta); }
        if (!msgs.length) log.innerHTML = emptyHTML();
      }
      notice(failed.message, again);
      if (failed.code === 'free_chat_limit' || failed.code === 'free_chat_budget') refresh(false);
    }
    scrollEnd(true);
    if (!busy) $('#ccInput', root).focus({ preventScroll: true });
  }

  function newChat() {
    if (busy) busy.abort();
    msgs = [];
    save();
    paint();
    $('#ccInput', root).focus();
  }

  function grow(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 220) + 'px';
  }

  function wire() {
    const form = $('[data-form]', root);
    const ta = $('#ccInput', root);
    ta.addEventListener('input', () => grow(ta));
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (busy || ta.disabled || !ta.value.trim()) return;
      const text = ta.value;
      ta.value = '';
      grow(ta);
      send(text);
    });
    $('[data-stop]', root).addEventListener('click', () => busy && busy.abort());
    $('[data-new]', root).addEventListener('click', newChat);
    root.addEventListener('click', (e) => {
      const s = e.target.closest('[data-suggest]');
      if (s) { send(SUGGEST[+s.dataset.suggest][1]); return; }
      if (e.target.closest('[data-retry]')) { send(null); return; }
      const cp = e.target.closest('[data-copy]');
      if (cp) {
        const code = cp.closest('.cc-code').querySelector('code').textContent;
        navigator.clipboard && navigator.clipboard.writeText(code).then(() => { cp.textContent = 'Copied'; setTimeout(() => (cp.textContent = 'Copy'), 1400); });
        return;
      }
      const cm = e.target.closest('[data-copymsg]');
      if (cm) {
        const m = msgs[+cm.dataset.copymsg];
        if (m && navigator.clipboard) navigator.clipboard.writeText(m.content).then(() => T.toast && T.toast('Copied'));
      }
    });
  }

  T.view('chat', {
    chrome: 'site',
    title: () => 'Tessel Chat',
    render(el) {
      root = el;
      load();
      el.innerHTML = html();
      wire();
      paint();
    },
    show() {
      refresh();
      setTimeout(() => { const ta = $('#ccInput', root); if (ta && !ta.disabled && window.matchMedia('(min-width: 960px)').matches) ta.focus({ preventScroll: true }); }, 60);
      return true;
    },
  });

  /* ---------------- Chat links: shown once the gateway says chat is open ---------------- */
  const reveal = () => document.querySelectorAll('[data-chat-nav]').forEach((a) => (a.hidden = false));
  if (T.api && T.api.ready) {
    T.api.ready().then(() => { if (T.api.health && T.api.health.free_chat) reveal(); }).catch(() => {});
  }
})();
