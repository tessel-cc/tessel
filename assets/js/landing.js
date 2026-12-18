/* Tessel — landing page behaviour: hero rings and receipt lookup, market
   board and globe, privacy & security walkthrough, receipt map, developer
   commands, model table, code tabs, FAQ and the closing map.               */
(function () {
  'use strict';
  const T = window.Tessel;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = T.reduce;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ------------------------------------------------------------------
     Vendor glyphs (simplified marks, drawn here)
     ------------------------------------------------------------------ */
  const burst = (() => {
    let p = '';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, l = i % 2 ? 7.2 : 9.6;
      p += `M12 12L${(12 + Math.cos(a) * l).toFixed(2)} ${(12 + Math.sin(a) * l).toFixed(2)}`;
    }
    return p;
  })();
  const knot = (() => {
    let s = '';
    for (let i = 0; i < 6; i++) s += `<ellipse cx="12" cy="8.2" rx="3.4" ry="5.6" transform="rotate(${i * 60} 12 12)"/>`;
    return s;
  })();
  const LOGO = {
    anthropic: `<svg viewBox="0 0 24 24"><path d="${burst}" stroke="#d97757" stroke-width="2.3" stroke-linecap="round"/></svg>`,
    openai: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35">${knot}</svg>`,
    google: '<svg viewBox="0 0 24 24"><path d="M21.6 12.2c0-.7-.1-1.3-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" fill="#4285f4"/><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" fill="#34a853"/><path d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9z" fill="#fbbc05"/><path d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.7 9.4 5.9 12 5.9z" fill="#ea4335"/></svg>',
    zai: '<svg viewBox="0 0 24 24"><path d="M5 5h14v2.6L9.2 17H19v2.4H5v-2.6L14.8 7.4H5z" fill="currentColor"/></svg>',
    kimi: '<svg viewBox="0 0 24 24"><path d="M5 4.5h3v6.2l5.6-6.2h3.7l-6.1 6.7 6.6 8.3h-3.8l-4.8-6.2L8 14.6v4.9H5z" fill="currentColor"/><circle cx="19.2" cy="5.4" r="1.6" fill="currentColor"/></svg>',
  };
  const mono = (ch) => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" stroke-width="1.3"/><text x="12" y="16.1" text-anchor="middle" font-family="Geist, system-ui, sans-serif" font-size="11" font-weight="600" fill="currentColor">${ch}</text></svg>`;
  Object.assign(LOGO, { deepseek: mono('D'), qwen: mono('Q'), minimax: mono('M'), xai: mono('x'), meta: mono('M'), mistral: mono('M') });
  const logo = (k) => LOGO[k] || mono('·');
  const lg = (k) => `<i class="lg">${logo(k)}</i>`;

  const ICON = {
    spin: '<svg class="sic ic-spin" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">' +
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2, x1 = 10 + Math.cos(a) * 4.2, y1 = 10 + Math.sin(a) * 4.2, x2 = 10 + Math.cos(a) * 7.4, y2 = 10 + Math.sin(a) * 7.4;
        return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" opacity="${(0.25 + (i / 8) * 0.75).toFixed(2)}"/>`;
      }).join('') + '</svg>',
    ok: '<svg class="sic" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#2f6b4a"/><path d="M6.4 10.2l2.4 2.4 4.8-5" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    wait: '<svg class="sic" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.4" fill="none" stroke="#b6afa1" stroke-width="1.2" stroke-dasharray="2.2 2.2"/></svg>',
    receipt: '<svg class="sic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M6.6 10.2l2.3 2.3 4.6-4.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    match: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="10" cy="10" r="7.6"/><path d="M6.7 10.2l2.2 2.2 4.4-4.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    miss: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="10" cy="10" r="7.6"/><path d="M7.4 7.4l5.2 5.2M12.6 7.4l-5.2 5.2" stroke-linecap="round"/></svg>',
  };

  /* ------------------------------------------------------------------
     Tabs with a sliding thumb
     ------------------------------------------------------------------ */
  function makeTabs(root, items, onSelect, start = 0) {
    const thumb = root.querySelector('.thumb');
    let btns = $$('button', root);
    if (items) {
      btns.forEach((b) => b.remove());
      btns = items.map((html, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.innerHTML = html;
        root.appendChild(b);
        return b;
      });
    }
    let cur = -1;
    const place = () => {
      const b = btns[cur];
      if (!b) return;
      thumb.style.width = b.offsetWidth + 'px';
      thumb.style.transform = `translateX(${b.offsetLeft}px)`;
    };
    const select = (i, user) => {
      cur = i;
      btns.forEach((b, j) => {
        b.setAttribute('aria-selected', String(j === i));
        b.tabIndex = j === i ? 0 : -1;
      });
      place();
      onSelect && onSelect(i, user);
    };
    btns.forEach((b, i) => b.addEventListener('click', () => select(i, true)));
    root.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const n = (cur + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
      select(n, true);
      btns[n].focus();
    });
    new ResizeObserver(place).observe(root);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    select(start, false);
    return { select, place, get index() { return cur; } };
  }

  const pad = (n) => String(n).padStart(2, '0');
  const SAMPLE_ID = '4b9e02c7d1fa';

  /* ==================================================================
     HERO — 3D rings, public-offer count, receipt lookup
     ================================================================== */
  const hero = $('[data-hero]');
  if (hero) {
    // the counts come from assets/data/market.js (public provider price lists)
    const tot = T.market && T.market.totals;
    if (tot) {
      $('#hsCount').textContent = tot.offers.toLocaleString('en-US');
      $('#hsProv').textContent = tot.providers;
      $('#hsPrice').textContent = '$' + (+tot.median_low).toFixed(2);
      const hm = $('#hsModels'); if (hm) hm.textContent = tot.models;
      const hp = $('#hsProvShown'); if (hp) hp.textContent = tot.providers_shown;
    }
    if (window.TesselArcs) window.TesselArcs.mount($('#arcs'), {});

    $('#lookup').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = $('#lookupId');
      const id = inp.value.trim();
      if (!id || id.toLowerCase() === SAMPLE_ID) { T.showReceipt && T.showReceipt(null); return; }
      if (!/^req_[A-Za-z0-9]{8,40}$/.test(id)) { inp.focus(); T.toast('A receipt ID starts with req_. Find yours in Console → Activity, or in the x-tessel-receipt header.'); return; }
      const ready = T.api && T.auth && T.auth.signedIn() && (await T.api.ready());
      if (!ready) { T.toast('Sign in to look up your own receipts. Showing the example instead.'); T.showReceipt && T.showReceipt(null); return; }
      try { const r = await T.api.receipt(id); T.showReceipt && T.showReceipt(r); }
      catch (err) { T.toast((err && err.message) || 'No receipt with that ID on your account.'); }
    });
  }

  /* ==================================================================
     MARKET — board + globe
     ================================================================== */
  // Real list prices from models.dev (assets/data/market.js). Pins on the globe
  // are placed for legibility: providers don't publish where a request runs.
  const MK = T.market;
  const YOU = { lat: 37.8, lon: -122.3 };
  const SLOTS = [
    { view: { lon: -84, lat: 14 }, at: [[50.1, 8.7], [45.5, -73.6], [-23.5, -46.6], [19.4, -99.1, 1]] },
    { view: { lon: -38, lat: 18 }, at: [[45.5, -73.6], [-26.2, 28.0, 1], [51.5, -0.1], [-12.0, -77.0]] },
    { view: { lon: -168, lat: 22 }, at: [[-33.9, 151.2], [1.3, 103.8], [35.7, 139.7], [37.6, 127.0, 1]] },
    { view: { lon: -102, lat: 30 }, at: [[32.8, -96.8], [38.9, -77.5, 1], [19.4, -99.1], [41.9, -87.6, 1]] },
  ];
  const usd = (p) => '$' + (p >= 0.1 ? p.toFixed(2) : String(+p.toFixed(3)));
  const money = usd;
  const pctBelow = (m) => (m.official && m.low.in < m.official.in ? Math.round((1 - m.low.in / m.official.in) * 100) : 0);
  // Board rows: the two cheapest offers at or under the maker's price, the maker
  // itself, and one offer above the maker's price (which can't win). Four at most.
  const boardRows = (m) => {
    const off = m.official;
    const ok = m.offers.filter((o) => !off || o.in <= off.in);
    const over = m.offers.filter((o) => off && o.in > off.in);
    const maker = off && ok.find((o) => o.p === off.p);
    const rows = ok.filter((o) => o !== maker).slice(0, maker ? 2 : 3);
    if (maker) rows.push(maker);
    if (over.length) rows.push(over[0]);
    for (const o of ok) { if (rows.length >= 4) break; if (!rows.includes(o)) rows.push(o); }
    return rows.slice(0, 4).map((o) => ({ ...o, skip: !!(off && o.in > off.in), maker: !!(off && o.p === off.p) }));
  };
  const MODELS = MK ? MK.board.map((id, i) => {
    const m = T.marketModel(id), slot = SLOTS[i % SLOTS.length];
    const rows = boardRows(m);
    // list them out of price order so the sort step has work to do
    const listed = rows.length > 2 ? [rows[1], rows[rows.length - 1], rows[0], ...rows.slice(2, -1)] : rows;
    return {
      name: m.name, v: m.v, official: m.official, view: slot.view,
      offers: listed.map((o, k) => ({ ...o, lat: slot.at[k][0], lon: slot.at[k][1], left: !!slot.at[k][2] })),
    };
  }) : [];
  const market = $('#market');
  if (market && MODELS.length) {
    const offersEl = $('#offers');
    const official = $('#official');
    const gName = $('#gName'), gLogo = $('#gLogo');
    const asOf = $('#marketAsOf');
    if (asOf) asOf.textContent = T.marketAsOf();
    const globe = window.TesselGeo.Globe($('#globe'), $('#gTags'), { step: T.isMobile() ? 1.5 : 1.1, r: 0.5, cx: 0.5, cy: 0.54, ...MODELS[0].view });
    let token = 0, cur = 0, started = false, inView = false, timer = 0;
    const offLabel = (m) => (m.official ? `${m.official.p} ${money(m.official.in)}` : 'none listed');

    const layout = (rows) => {
      let y = 0;
      rows.forEach((r) => {
        r.el.style.transform = `translateY(${y}px)`;
        y += r.el.offsetHeight;
      });
    };

    const run = async (i, my) => {
      const m = MODELS[i];
      cur = i;
      official.textContent = offLabel(m);
      gName.textContent = m.name;
      gLogo.innerHTML = logo(m.v);
      globe.route(null);
      globe.goTo(m.view.lon, m.view.lat, 1500);
      globe.setTags([{ you: true, ...YOU }, ...m.offers.map((o) => ({ name: esc(o.p), price: money(o.in), lat: o.lat, lon: o.lon, left: o.left }))]);

      // fade the old rows out, then lay out the new ones in their listed order
      $$('li', offersEl).forEach((li) => li.classList.add('gone'));
      await sleep(reduce() ? 0 : 320);
      if (my !== token) return;
      offersEl.innerHTML = '';
      const rows = m.offers.map((o) => {
        const li = document.createElement('li');
        li.className = 'gone';
        const save = m.official && o.in < m.official.in ? `${Math.round((1 - o.in / m.official.in) * 100)}% below ${esc(m.official.p)}’s price` : 'the maker’s own price';
        const verdict = o.skip ? `Above ${esc(m.official.p)}’s price` : o.maker ? 'Maker’s price' : 'At or under the maker’s price';
        li.innerHTML = `<span class="mark" aria-hidden="true"></span><span class="who">${esc(o.p)}<span class="chip">lowest</span></span><span class="verdict">${verdict}</span><span class="amt">${money(o.in)}</span><span class="wbox"><span>${esc(o.p)} lists the lowest price</span><b>${money(o.in)} / M input · ${save}</b></span><i class="line"></i>`;
        if (o.skip) li.querySelector('.mark').style.visibility = 'hidden';
        offersEl.appendChild(li);
        return { o, el: li };
      });
      layout(rows);
      rows.forEach((r, k) => setTimeout(() => my === token && r.el.classList.remove('gone'), reduce() ? 0 : 80 * k));
      await sleep(reduce() ? 0 : 900);
      if (my !== token) return;

      // check each offer against the maker's price
      const elig = rows.filter((r) => !r.o.skip);
      elig.forEach((r) => r.el.classList.add('spin'));
      await sleep(reduce() ? 0 : 1100);
      if (my !== token) return;
      elig.forEach((r) => { r.el.classList.remove('spin'); r.el.classList.add('checked'); });
      rows.filter((r) => r.o.skip).forEach((r) => r.el.classList.add('over'));
      await sleep(reduce() ? 0 : 450);
      if (my !== token) return;

      // sort: cheapest eligible first (the maker wins a tie), offers above the maker's price last
      const sorted = [...elig].sort((a, b) => a.o.in - b.o.in || (b.o.maker ? 1 : 0) - (a.o.maker ? 1 : 0)).concat(rows.filter((r) => r.o.skip));
      layout(sorted);
      await sleep(reduce() ? 0 : 750);
      if (my !== token) return;

      // mark the lowest
      const win = sorted[0];
      win.el.classList.add('win');
      await sleep(reduce() ? 0 : 250);
      if (my !== token) return;
      win.el.classList.add('open');
      layout(sorted);
      globe.route(YOU, { lat: win.o.lat, lon: win.o.lon });
      await sleep(reduce() ? 0 : 1100);
      if (my !== token) return;
      const tag = globe.tag(esc(win.o.p));
      if (tag) { tag.el.classList.add('win'); tag.stem.classList.add('win'); }
      m.offers.forEach((o) => {
        if (o !== win.o) { const t2 = globe.tag(esc(o.p)); if (t2) t2.el.style.filter = 'none'; }
      });
      queueNext(my);
    };
    const queueNext = (my) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (my !== token) return;
        if (!inView) { started = false; return; }
        tabs.select((cur + 1) % MODELS.length, false);
      }, reduce() ? 9000 : 4200);
    };
    const tabs = makeTabs($('.tabs', market), MODELS.map((m) => `${lg(m.v)}<span>${esc(m.name)}</span>`), (i, user) => {
      if (!started && !user) return;
      started = true;
      token++;
      clearTimeout(timer);
      run(i, token);
    });
    $$('.tabs button', market).forEach((b, i) => b.setAttribute('aria-label', MODELS[i].name));
    T.onView($('#board'), (vis) => {
      inView = vis;
      if (vis && !started) { started = true; token++; run(tabs.index, token); }
    }, 0.3, false);
    // initial (static) state before the animation starts
    official.textContent = offLabel(MODELS[0]);
    gName.textContent = MODELS[0].name;
    gLogo.innerHTML = logo(MODELS[0].v);
  }

  /* ==================================================================
     PRIVACY & SECURITY — five parts, raw vs. protected
     ================================================================== */
  const hist = (vals, bad) => `<span class="hist">${vals.map((v, i) => `<i style="height:${v}%"${bad && bad.includes(i) ? ' class="d"' : ''}></i>`).join('')}</span>`;
  const FP = [30, 46, 62, 40, 54, 100, 70, 44, 34];
  const FPG = [22, 58, 30, 72, 36, 62, 88, 30, 50];
  const PART_ICONS = [
    '<svg class="pic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="4" y="8.5" width="12" height="9" rx="1.6"/><path d="M6.8 8.5V6.2a3.2 3.2 0 0 1 6.4 0v2.3"/></svg>',
    '<svg class="pic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="7" cy="10" r="3.2"/><path d="M10.2 10H17.5M15 10v2.6M13 10v2"/></svg>',
    '<svg class="pic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M4 3.5h8.5L16 7v9.5H4z"/><path d="M12.5 3.5V7H16"/><path d="M3 3l14 14"/></svg>',
    '<svg class="pic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c2 2.2 2.8 4.5 2.8 7s-.8 4.8-2.8 7c-2-2.2-2.8-4.5-2.8-7S8 5.2 10 3z"/></svg>',
    '<svg class="pic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M4.5 6h11M8 6V4.2h4V6M6 6l.8 10.5h6.4L14 6"/></svg>',
  ];
  const PARTS = [
    {
      t: 'Sealed provider keys',
      d: 'Your provider keys are encrypted with AES-256-GCM before they are stored. Only their last four characters are ever shown again.',
      raw: `<p class="phead">You paste</p><ul class="rowlist kv"><li><span>Provider</span><span>DeepInfra</span></li><li><span>Key</span><span><mark>di_7Hq2c9Lw4Rk8Vt0p3XyA</mark></span></li></ul>`,
      safe: `<p class="phead">Tessel stores</p><ul class="rowlist kv"><li><span>Provider</span><span>DeepInfra</span></li><li><span>Sealed</span><span class="cipher">9f2c e17a 04b6 d3c1</span></li><li><span>Shown</span><span>••••3XyA</span></li></ul>`,
    },
    {
      t: 'Hashed Tessel keys',
      d: 'A Tessel API key is shown once, when you create it. Tessel keeps only its SHA-256 hash, so a stolen database holds no usable keys.',
      raw: `<p class="phead">You copy, once</p><p class="mono"><mark>tsl_8KqP2v7Lm4Rt9Wz1Nc6Yb3</mark></p>`,
      safe: `<p class="phead">Tessel keeps</p><p class="mono">sha256<br><span class="cipher">3a8d 51c0 7e29 b4f6<br>0c1e 92ad 6b37 e5d8</span></p>`,
    },
    {
      t: 'No prompt storage',
      d: 'Prompts and replies pass straight through to the provider and back. Tessel keeps a receipt with metadata, never the text.',
      raw: `<p class="phead">Passes through</p><ul class="rowlist kv"><li><span>Prompt</span><span>Review contract.md</span></li><li><span>Reply</span><span>Renews on 1 March</span></li><li><span>Model</span><span>zai/glm-5.3</span></li><li><span>Tokens</span><span>1,204 in · 386 out</span></li></ul>`,
      safe: `<p class="phead">Tessel keeps</p><ul class="rowlist kv"><li class="gone">Prompt not stored</li><li class="gone">Reply not stored</li><li><span>Model</span><span>zai/glm-5.3</span></li><li><span>Tokens</span><span>1,204 in · 386 out</span></li></ul>`,
    },
    {
      t: 'Fixed provider addresses',
      d: 'Each key only ever goes to its own provider’s address, fixed in the gateway’s code. No request can send it anywhere else.',
      raw: `<p class="phead">A request asks for</p><ul class="rowlist kv"><li><span>Provider</span><span>groq</span></li><li><span>Send to</span><span><mark>evil.example/v1</mark></span></li></ul>`,
      safe: `<p class="phead">Tessel sends to</p><ul class="rowlist kv"><li><span>Provider</span><span>groq</span></li><li><span>Address</span><span>api.groq.com</span></li><li class="gone">Other addresses ignored</li></ul>`,
    },
    {
      t: 'One-step delete',
      d: 'Delete account in Settings removes your Tessel keys, provider keys and receipts at once. No IP addresses are stored.',
      raw: `<p class="phead">Your account</p><ul class="rowlist"><li>2 Tessel keys</li><li>3 provider keys</li><li>148 receipts</li></ul>`,
      safe: `<p class="phead">After Delete account</p><ul class="rowlist"><li class="gone">Tessel keys deleted</li><li class="gone">Provider keys deleted</li><li class="gone">Receipts deleted</li></ul>`,
    },
  ];
  const trust = $('#security');
  if (trust) {
    const pnav = $('#pnav'), parts = $('#parts'), rail = $('#srail'), stage = $('#stage');
    PARTS.forEach((p, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" aria-pressed="false" aria-controls="part-${i}"><b>${pad(i + 1)}</b><span>${p.t}</span><i class="pbar" aria-hidden="true"><i></i></i></button>`;
      pnav.appendChild(li);
      const el = document.createElement('article');
      el.className = 'part';
      el.id = 'part-' + i;
      el.innerHTML = `<h3>${PART_ICONS[i]}<span>${p.t}</span></h3><p class="desc">${p.d}</p><div class="cmp" role="img" aria-label="${esc(p.t)}: before and after"><div class="raw">${p.raw}</div><div class="safe">${p.safe}</div><i class="seam" aria-hidden="true"></i></div>`;
      parts.appendChild(el);
    });
    const lis = $$('li', pnav), els = $$('.part', parts), cmps = els.map((p) => $('.cmp', p));
    const PER = 6800; // per part: a pause, the wipe from raw to protected, then a pause
    let cur = 0, t0 = performance.now(), raf = 0, vis = false, held = false;
    const set = (i) => {
      cur = i; t0 = performance.now();
      lis.forEach((l, j) => { l.classList.toggle('on', j === i); $('button', l).setAttribute('aria-pressed', String(j === i)); $('.pbar i', l).style.width = '0'; });
      els.forEach((p, j) => p.classList.toggle('on', j === i));
      cmps[i].style.setProperty('--s', reduce() ? 1 : 0);
      // phones show the parts as a scrolling pill row: keep the active pill in view (row only, never the page)
      if (pnav.scrollWidth > pnav.clientWidth + 1) {
        const left = pnav.scrollLeft + lis[i].getBoundingClientRect().left - pnav.getBoundingClientRect().left - 18;
        pnav.scrollTo({ left: Math.max(0, left), behavior: reduce() ? 'auto' : 'smooth' });
      }
    };
    const frame = (now) => {
      raf = 0;
      const e = now - t0;
      const s = reduce() ? 1 : T.easeInOut(T.clamp((e - 1000) / 2100));
      cmps[cur].style.setProperty('--s', s.toFixed(4));
      rail.style.width = (s * 100).toFixed(1) + '%';
      $('.pbar i', lis[cur]).style.width = (reduce() ? 100 : T.clamp(e / PER) * 100).toFixed(1) + '%';
      if (!reduce() && !held && e > PER) set((cur + 1) % PARTS.length);
      if (vis && !reduce()) raf = requestAnimationFrame(frame);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    lis.forEach((l, i) => $('button', l).addEventListener('click', () => { set(i); kick(); }));
    stage.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') held = true; });
    stage.addEventListener('pointerleave', () => {
      held = false;
      if (performance.now() - t0 > PER) t0 = performance.now() - PER + 1800;
    });
    set(0);
    T.onView(trust, (v) => { vis = v; if (v) { if (performance.now() - t0 > PER) set(cur); kick(); } }, 0.2, false);
  }

  /* ==================================================================
     RECEIPT — request journey map + status list
     ================================================================== */
  const recEl = $('#rec');
  if (recEl) {
    const svg = $('#flow');
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs, parent) => {
      const e = document.createElementNS(NS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(e);
      return e;
    };
    const cam = mk('g', {});
    const G = (cls) => mk('g', { class: 'g ' + (cls || '') }, cam);
    const BY = [170, 300, 430], PY = [180, 300, 420];
    // groups by stage
    const gReq = G(), gMask = G(), gMaskSub = G(), gRoute = G(), gCheck = G(), gEnd = G();
    const lines = [];
    const line = (d, g, dim) => {
      const p = mk('path', { d, class: 'ln' + (dim ? ' dim' : '') }, g);
      lines.push(p);
      return p;
    };
    const dot = (x, y, g, dim, r = 4) => mk('circle', { cx: x, cy: y, r, class: 'nd' + (dim ? ' dim' : '') }, g);
    const text = (x, y, s, g, cls, anchor) => {
      const t = mk('text', { x, y, class: cls || '' }, g);
      t.style.textAnchor = anchor || 'middle';
      t.textContent = s;
      return t;
    };
    // request
    dot(120, 300, gReq, false, 4.5);
    text(104, 305, 'Your request', gReq, '', 'end');
    // mask: three boxes
    const BOX = [['Tessel key', 'hash matched'], ['Provider keys', 'unsealed'], ['Prompt', 'not stored']];
    const reqLines = BY.map((y) => line(`M120 300C210 300 210 ${y} 300 ${y}`, gMask));
    BY.forEach((y, i) => {
      mk('rect', { x: 300, y: y - 34, width: 120, height: 68, rx: 7, class: 'nb' }, gMask);
      dot(300, y, gMask); dot(420, y, gMask);
      text(360, y + (1), BOX[i][0], gMask);
      text(360, y + 20, BOX[i][1], gMaskSub, 's');
    });
    // route
    const cleanLines = BY.map((y) => line(`M420 ${y}C480 ${y} 480 300 540 300`, gRoute));
    dot(540, 300, gRoute);
    text(540, 326, 'by price', gRoute, 's');
    const PROV = [['Provider A', 'answered', false], ['Provider B', '429 · skipped', true], ['Provider C', 'above list', true]];
    const provLines = PY.map((y, i) => line(`M540 300C600 300 600 ${y} 650 ${y}`, gRoute, PROV[i][2]));
    const provSub = [];
    PY.forEach((y, i) => {
      mk('circle', { cx: 700, cy: y, r: 50, class: 'nb' + (PROV[i][2] ? ' dim' : '') }, gRoute);
      dot(650, y, gRoute, PROV[i][2]); dot(750, y, gRoute, PROV[i][2]);
      text(700, y + 1, PROV[i][0], gRoute, PROV[i][2] ? 'dim' : '');
      provSub.push(text(700, y + 19, PROV[i][1], gRoute, 's' + (PROV[i][2] ? ' dim' : '')));
    });
    // check: reply
    const replyLine = line('M750 180C815 180 815 300 880 300', gCheck);
    dot(880, 300, gCheck, false, 4.5);
    text(894, 305, 'Reply', gCheck, '', 'start');
    const replySub = text(894, 323, '812 ms', gCheck, 's', 'start');
    // receipt
    const endLine = line('M880 300L946 300', gEnd);
    mk('circle', { cx: 960, cy: 300, r: 13, class: 'okc' }, gEnd);
    mk('path', { d: 'M954 300.5l4 4 7.4-8', fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, gEnd);
    const pulse = mk('circle', { r: 4.5, class: 'pulse', opacity: 0 }, cam);

    lines.forEach((p) => {
      const L = p.getTotalLength();
      p.style.strokeDasharray = L;
      p.style.strokeDashoffset = L;
      p._len = L;
    });
    const drawLines = (arr, ms = 800, delay = 0) => arr.forEach((p, k) => {
      p.style.transition = `stroke-dashoffset ${ms}ms cubic-bezier(.65,0,.35,1) ${delay + k * 90}ms`;
      p.style.strokeDashoffset = 0;
    });
    const show = (g, on, ms = 500) => { g.style.transition = `opacity ${ms}ms ease`; g.style.opacity = on ? 1 : 0; };

    // camera
    let W = 0, H = 0, k = 1;
    let camNow = { x: 220, y: 300, s: 1.4 }, camFrom = camNow, camTo = camNow, camT0 = 0, camDur = 1;
    const sizeMap = () => {
      const r = svg.getBoundingClientRect();
      W = r.width; H = r.height;
      k = H / 600;
      svg.setAttribute('viewBox', `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`);
    };
    const STAGE_CAM = (i) => {
      const b = Math.min(0.95, W / k / 700);
      return [
        { x: 230, y: 300, s: 1.45 * b },
        { x: 300, y: 300, s: 1.15 * b },
        { x: 540, y: 300, s: 0.98 * b },
        { x: 720, y: 290, s: 1.08 * b },
        { x: 540, y: 300, s: Math.min(0.92, (W / k) / 1010) },
      ][i];
    };
    const moveCam = (c, ms) => { camFrom = { ...camNow }; camTo = c; camT0 = performance.now(); camDur = reduce() ? 1 : ms; };
    let pulsePath = null, pulseT0 = 0;
    const frame = (now) => {
      const e = T.easeInOut(T.clamp((now - camT0) / camDur));
      camNow = { x: T.lerp(camFrom.x, camTo.x, e), y: T.lerp(camFrom.y, camTo.y, e), s: T.lerp(camFrom.s, camTo.s, e) };
      if (Number.isFinite(camNow.s * k) && Number.isFinite(camNow.x)) cam.setAttribute('transform', `translate(${(W / 2).toFixed(1)} ${(H / 2 + (T.isMobile() ? 10 : 18)).toFixed(1)}) scale(${(camNow.s * k).toFixed(4)}) translate(${(-camNow.x).toFixed(1)} ${(-camNow.y).toFixed(1)})`);
      if (pulsePath) {
        const ph = ((now - pulseT0) / 1500) % 1;
        const pt = pulsePath.getPointAtLength(ph * pulsePath._len);
        pulse.setAttribute('cx', pt.x); pulse.setAttribute('cy', pt.y);
        pulse.setAttribute('opacity', Math.sin(ph * Math.PI).toFixed(2));
      } else pulse.setAttribute('opacity', 0);
    };
    let camRaf = 0, camOn = false;
    const loop = (now) => { frame(now); camRaf = camOn ? requestAnimationFrame(loop) : 0; };

    // status list
    const steps = $$('#msteps li');
    const stitle = $('#stitle'), sicon = $('.shead .sic');
    const slist = $('#slist');
    const SAMPLE = [
      { who: 'You sent', val: 'zai/glm-5.3 · OpenAI protocol' },
      { who: 'Keys checked', det: '<span class="sgot"><span class="m">Tessel key <mark>hash matched</mark><br>3 provider keys for this model</span></span><span class="snote">Prompt passed through, not stored</span>' },
      { who: 'Route', val: 'Price · 2 offers at or under list' },
      { who: 'Provider', val: 'Provider A · after a 429 from B' },
      { who: 'Cost at list price', val: '$0.00061' },
    ];
    let lis = [];
    const fill = (items) => {
      slist.innerHTML = items.map((it) => `<li><span class="si">${ICON.spin}</span><span class="swho">${it.who}</span><span class="sval">${it.val || ''}</span>${it.det ? `<span class="sdet">${it.det}</span>` : ''}</li>`).join('');
      lis = $$('li', slist);
    };
    fill(SAMPLE);
    const setTitle = (s, icon) => { stitle.textContent = s; sicon.outerHTML; const h = $('.shead .sbt'); h.querySelector('.sic').outerHTML = icon; };
    const item = (i, state) => {
      const li = lis[i];
      li.classList.add('show');
      li.classList.toggle('ok', state === 'ok');
      li.querySelector('.si').innerHTML = state === 'ok' ? ICON.ok : ICON.spin;
    };
    const stepUI = (i, ms) => {
      steps.forEach((s, j) => {
        s.classList.toggle('now', j === i);
        s.classList.toggle('done', j < i);
        const bar = s.querySelector('i') || s.appendChild(document.createElement('i'));
        bar.style.transition = 'none';
        if (j < i) bar.style.width = '100%';
        else if (j > i) bar.style.width = '0';
        else {
          bar.style.width = '0';
          bar.getBoundingClientRect();
          bar.style.transition = `width ${ms}ms linear`;
          bar.style.width = '100%';
        }
      });
    };
    const reset = () => {
      [gReq, gMask, gMaskSub, gRoute, gCheck, gEnd].forEach((g) => { g.style.transition = 'none'; g.style.opacity = 0; });
      lines.forEach((p) => { p.style.transition = 'none'; p.style.strokeDashoffset = p._len; });
      lis.forEach((li) => { li.classList.remove('show', 'ok'); li.querySelector('.si').innerHTML = ICON.spin; });
      provSub.forEach((t) => (t.style.opacity = 1));
      pulsePath = null;
    };
    const DUR = [2200, 3000, 2800, 2600, 3600];
    let rtoken = 0, running = false;
    const STAGES = [
      async (my) => {
        setTitle('Sending request…', ICON.spin);
        show(gReq, 1, 600);
        moveCam(STAGE_CAM(0), 900);
        await sleep(700);
        if (my !== rtoken) return;
        item(0, 'spin');
      },
      async (my) => {
        setTitle('Checking your keys…', ICON.spin);
        moveCam(STAGE_CAM(1), 1300);
        show(gMask, 1, 500);
        drawLines(reqLines, 900);
        pulsePath = reqLines[1]; pulseT0 = performance.now();
        item(0, 'ok');
        await sleep(900);
        if (my !== rtoken) return;
        item(1, 'spin');
        await sleep(800);
        if (my !== rtoken) return;
        show(gMaskSub, 1, 600);
      },
      async (my) => {
        setTitle('Routing by price…', ICON.spin);
        moveCam(STAGE_CAM(2), 1400);
        show(gRoute, 1, 600);
        drawLines(cleanLines, 800);
        drawLines(provLines, 800, 700);
        pulsePath = provLines[0]; pulseT0 = performance.now();
        item(1, 'ok');
        await sleep(1000);
        if (my !== rtoken) return;
        item(2, 'spin');
      },
      async (my) => {
        setTitle('Waiting for the reply…', ICON.spin);
        moveCam(STAGE_CAM(3), 1300);
        show(gCheck, 1, 500);
        drawLines([replyLine], 900);
        pulsePath = replyLine; pulseT0 = performance.now();
        item(2, 'ok');
        await sleep(800);
        if (my !== rtoken) return;
        item(3, 'spin');
      },
      async (my) => {
        setTitle('Writing the receipt…', ICON.spin);
        item(3, 'ok');
        await sleep(500);
        if (my !== rtoken) return;
        item(4, 'spin');
        moveCam(STAGE_CAM(4), 1500);
        show(gEnd, 1, 500);
        drawLines([endLine], 500);
        pulsePath = null;
        await sleep(1300);
        if (my !== rtoken) return;
        item(4, 'ok');
        setTitle('Receipt', ICON.receipt);
      },
    ];
    const cycle = async (my, from = 0) => {
      for (let i = from; i < STAGES.length; i++) {
        if (my !== rtoken) return;
        stepUI(i, DUR[i]);
        STAGES[i](my);
        await sleep(DUR[i]);
      }
      if (my !== rtoken) return;
      await sleep(2200);
      if (my !== rtoken) return;
      // fade out and start over
      [gReq, gMask, gMaskSub, gRoute, gCheck, gEnd].forEach((g) => show(g, 0, 600));
      await sleep(700);
      if (my !== rtoken) return;
      reset();
      camNow = STAGE_CAM(0); camFrom = camNow; camTo = camNow;
      if (running) cycle(my, 0);
    };
    const fastForward = (to) => {
      // jump straight to a stage (used by the step tabs and reduced motion)
      rtoken++;
      const my = rtoken;
      reset();
      [gReq, gMask, gMaskSub, gRoute, gCheck, gEnd].slice(0, to + 1 + (to >= 1 ? 1 : 0)).forEach((g) => { g.style.opacity = 1; });
      if (to >= 1) lines.forEach((p) => { if (reqLines.includes(p)) p.style.strokeDashoffset = 0; });
      if (to >= 2) [...cleanLines, ...provLines].forEach((p) => (p.style.strokeDashoffset = 0));
      if (to >= 3) replyLine.style.strokeDashoffset = 0;
      if (to >= 4) endLine.style.strokeDashoffset = 0;
      for (let i = 0; i < to; i++) item(i, 'ok');
      camNow = STAGE_CAM(to); camFrom = camNow; camTo = camNow;
      return my;
    };
    steps.forEach((s, i) => s.addEventListener('click', () => {
      const my = fastForward(Math.max(0, i - 1));
      running = true;
      cycle(my, i);
    }));
    sizeMap();
    new ResizeObserver(() => { sizeMap(); camNow = { ...camTo, ...STAGE_CAM(Math.max(0, steps.findIndex((s) => s.classList.contains('now')))) }; camFrom = camNow; camTo = camNow; frame(performance.now()); }).observe(svg);
    reset();
    camNow = STAGE_CAM(0); camFrom = camNow; camTo = camNow;
    frame(performance.now());
    T.onView(recEl, (vis) => {
      if (vis) {
        camOn = true;
        if (!camRaf) camRaf = requestAnimationFrame(loop);
        if (!running) {
          running = true;
          if (reduce()) { fastForward(4); item(4, 'ok'); setTitle('Receipt', ICON.receipt); frame(performance.now()); }
          else { rtoken++; cycle(rtoken, 0); }
        }
      } else {
        camOn = false;
        running = false;
        rtoken++;
      }
    }, 0.25, false);

    const smeta = $('#smeta');
    const when = (ts) => T.utcDate(ts) + ' ' + T.utcTime(ts, true);
    T.showReceipt = (row) => {
      if (row) {
        // a receipt from the Tessel API (GET /v1/receipts/{id})
        const mm = T.marketModel(row.model), name = mm ? mm.name : String(row.model || '');
        const u = row.usage || {};
        const tin = Math.round(+u.prompt_tokens || 0), tout = Math.round(+u.completion_tokens || 0);
        const tries = (row.attempts || []).length;
        const cost = row.cost_usd == null ? '—' : '$' + (+row.cost_usd).toPrecision(2).replace(/^(\d)\./, '$1.');
        fill([
          { who: 'You sent', val: `${esc(name)} · ${esc(row.protocol || 'openai')} protocol` },
          { who: 'Keys checked', val: 'Prompt not stored' },
          { who: 'Route', val: `${esc(row.route || 'price')} · ${(row.considered || []).length || 1} offer${(row.considered || []).length === 1 ? '' : 's'}` },
          { who: 'Provider', val: `${esc(row.provider ? row.provider.name || row.provider : '—')}${tries > 1 ? ` · after ${tries - 1} failover${tries > 2 ? 's' : ''}` : ''}` },
          { who: 'Cost at list price', val: `${cost} · ${tin.toLocaleString('en-US')} in · ${tout.toLocaleString('en-US')} out` },
        ]);
        smeta.textContent = `${row.id} · ${when(row.created || Date.now())}`;
      } else {
        fill(SAMPLE);
        smeta.textContent = `${SAMPLE_ID} · 17 Dec 2026 09:41:07 UTC`;
      }
      reset();
      camNow = STAGE_CAM(0); camFrom = camNow; camTo = camNow;
      camOn = true;
      if (!camRaf) camRaf = requestAnimationFrame(loop);
      rtoken++;
      running = true;
      if (reduce()) { fastForward(4); item(4, 'ok'); setTitle('Receipt', ICON.receipt); frame(performance.now()); }
      else cycle(rtoken, 0);
      $('#record').scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
      T.toast(row ? 'Your receipt' : 'Showing the example receipt');
    };
  }

  /* ==================================================================
     DEVELOPERS — code tabs + agent prompt
     ================================================================== */
  const CODE = {
    Python: [
      ['import os'],
      ['from openai import OpenAI'],
      [''],
      ['client = OpenAI('],
      ['    base_url="https://api.tessel.cc/v1",', '01', 'Endpoint'],
      ['    api_key=os.environ["TESSEL_API_KEY"],', '02', 'API key'],
      [')'],
      [''],
      ['stream = client.chat.completions.create('],
      ['    model="anthropic/claude-haiku-5.5",', '03', 'Model'],
      ['    messages=messages,'],
      ['    tools=tools,'],
      ['    stream=True,'],
      [')'],
    ],
    TypeScript: [
      ['import OpenAI from "openai";'],
      [''],
      ['const client = new OpenAI({'],
      ['  baseURL: "https://api.tessel.cc/v1",', '01', 'Endpoint'],
      ['  apiKey: process.env.TESSEL_API_KEY,', '02', 'API key'],
      ['});'],
      [''],
      ['const stream = await client.chat.completions.create({'],
      ['  model: "anthropic/claude-haiku-5.5",', '03', 'Model'],
      ['  messages,'],
      ['  tools,'],
      ['  stream: true,'],
      ['});'],
    ],
    curl: [
      ['curl https://api.tessel.cc/v1/chat/completions \\', '01', 'Endpoint'],
      ['  -H "Authorization: Bearer $TESSEL_API_KEY" \\', '02', 'API key'],
      ['  -H "Content-Type: application/json" \\'],
      ["  -d '{"],
      ['    "model": "anthropic/claude-haiku-5.5",', '03', 'Model'],
      ['    "messages": [{"role": "user", "content": "Hello"}],'],
      ['    "stream": true'],
      ["  }'"],
    ],
  };
  // The API address follows <meta name="tessel-api"> (see assets/js/api.js).
  const API_BASE = ((document.querySelector('meta[name="tessel-api"]') || {}).content || '').trim().replace(/\/+$/, '') || 'https://api.tessel.cc';
  const apiUrl = (s) => s.split('https://api.tessel.cc').join(API_BASE);
  for (const k of Object.keys(CODE)) CODE[k] = CODE[k].map(([t, ...rest]) => [apiUrl(t), ...rest]);
  document.querySelectorAll('#developers .cmd[data-api]').forEach((b) => {
    const url = API_BASE + b.dataset.api;
    b.dataset.copy = 'litellm' in b.dataset ? `model: openai/anthropic/claude-haiku-5.5\napi_base: ${url}` : url;
    b.textContent = 'litellm' in b.dataset ? `api_base: ${url}` : url;
  });
  const PROMPTS = [
    `Set up Tessel as the model provider for this coding agent. Its OpenAI-compatible base URL is ${API_BASE}/v1 and its Anthropic base URL is ${API_BASE}. My key is in the TESSEL_API_KEY environment variable: never print it or write it to a file. Use the model zai/glm-5.3 unless I name another, then send one test request and show me the x-tessel-provider and x-tessel-receipt headers.`,
    `Remove Tessel as the model provider for this coding agent. Delete the base URL ${API_BASE} and every reference to TESSEL_API_KEY from its settings, and restore the provider settings it had before. Never print the key.`,
  ];
  const dev = $('#developers');
  if (dev) {
    const pre = $('#pre');
    const langs = Object.keys(CODE);
    const hl = (s) => esc(s).replace(/(&quot;[^&]*?&quot;|"[^"]*")/g, '<b>$1</b>');
    let lang = 0;
    const render = (i, flash) => {
      lang = i;
      pre.innerHTML = CODE[langs[i]].map(([src, n, lab]) => `<span class="l${n ? ' new' : ''}${n && flash ? ' flash' : ''}"><span>${hl(src) || ' '}</span>${n ? `<em><b>${n}</b>${lab}</em>` : ''}</span>`).join('');
    };
    makeTabs($('#langTabs'), langs, (i, user) => render(i, user));
    $('#copyCode').addEventListener('click', () => T.copy(CODE[langs[lang]].map((l) => l[0]).join('\n'), 'Code copied'));

    const ptext = $('#promptText');
    let pi = 0, typing = 0;
    const typeIn = (s) => {
      cancelAnimationFrame(typing);
      if (reduce()) { ptext.textContent = s; return; }
      const t0 = performance.now();
      const step = (now) => {
        const n = Math.min(s.length, Math.floor((now - t0) / 9));
        ptext.textContent = s.slice(0, n);
        if (n < s.length) typing = requestAnimationFrame(step);
      };
      typing = requestAnimationFrame(step);
    };
    makeTabs($('#agentTabs'), null, (i, user) => { pi = i; user ? typeIn(PROMPTS[i]) : (ptext.textContent = PROMPTS[i]); });
    const copyPrompt = (e) => { e && e.stopPropagation(); T.copy(PROMPTS[pi], 'Prompt copied'); };
    $('#prompt').addEventListener('click', copyPrompt);
    $('#prompt').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); copyPrompt(); } });
    $('#copyPrompt').addEventListener('click', copyPrompt);

    // one-line commands copy on click
    $$('.cmd[data-copy]', dev).forEach((b) => b.addEventListener('click', () => T.copy(b.dataset.copy, 'Copied')));

    // every model, one key
    const rows = $('#mrows');
    if (rows) {
      const list = MK ? MK.table.map((id) => T.marketModel(id)) : [];
      rows.innerHTML = list.map((m) => {
        const pct = pctBelow(m), off = m.official;
        const offCell = off ? `${usd(off.in)}<small>${esc(off.p)}</small>` : '<span class="muted">—</span><small>Open weights</small>';
        const sv = off ? `<span class="sbar"><i style="width:${pct ? Math.max(2, pct) : 0}%"></i></span><em>${pct}%</em>` : '<span class="sbar"><i style="width:0"></i></span><em>—</em>';
        return `<tr><td><span class="mn">${lg(m.v)}<b>${esc(m.name)}</b></span><small>${esc(m.id)} · ${m.offers.length} provider${m.offers.length === 1 ? '' : 's'}</small></td><td class="r num">${offCell}</td><td class="r num"><b>${usd(m.low.in)}</b><small>${esc(m.low.p)}</small><small class="mob">${off ? (pct ? pct + '% below' : 'same price') : 'no maker price'}</small></td><td class="sv">${sv}</td></tr>`;
      }).join('');
      const best = Math.max(0, ...list.map(pctBelow));
      $('#mcount').textContent = `${list.length} models · ${MK ? MK.totals.providers_shown : 0} providers · up to ${best}% below the maker’s price`;
      const asOf2 = $('#tableAsOf');
      if (asOf2) asOf2.textContent = T.marketAsOf();
    }
  }

  /* ==================================================================
     FAQ — animated accordion
     ================================================================== */
  $$('.faq details').forEach((d) => {
    const sum = $('summary', d), ans = $('.ans', d);
    sum.addEventListener('click', (e) => {
      e.preventDefault();
      if (reduce()) { d.open = !d.open; return; }
      if (d.open) {
        const h = ans.offsetHeight;
        ans.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.23,1,.32,1)' }).onfinish = () => (d.open = false);
        d.classList.add('closing');
        sum.setAttribute('data-closing', '');
        requestAnimationFrame(() => d.removeAttribute('open') || (d.open = true));
        setTimeout(() => { d.open = false; d.classList.remove('closing'); }, 320);
      } else {
        d.open = true;
        const h = ans.offsetHeight;
        ans.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.23,1,.32,1)' });
      }
    });
  });

  /* the $TESSEL contract address: copy button */
  document.querySelectorAll('[data-copy-ca]').forEach((b) => b.addEventListener('click', async () => {
    await T.copy(b.dataset.copyCa, 'Contract address copied');
    b.textContent = 'Copied'; b.classList.add('done');
    setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('done'); }, 1600);
  }));

  /* ==================================================================
     CLOSE — flat dot map
     ================================================================== */
  const cmap = $('#cmap');
  if (cmap && window.TesselGeo) {
    const mob = T.isMobile();
    window.TesselGeo.FlatMap(cmap, mob ? { w: 1.5, right: -0.25, top: 0.5, cols: 110 } : { w: 0.86, right: 0.07, top: 0.5, cols: 190 });
  }
})();
