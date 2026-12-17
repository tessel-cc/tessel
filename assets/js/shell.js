/* Tessel — single-page router and the shared docs/console shell.
   Routes are plain hashes: #grain, #docs, #docs-quickstart, #app-keys,
   #provide-setup, #blog, #terms … Anything else is a landing-page anchor. */
(function () {
  'use strict';
  const T = window.Tessel;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  T.esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- icons (20px line icons) ---------------- */
  const P = {
    book: 'M3.5 4.5h4.2c1.3 0 2.3 1 2.3 2.3v9.7c0-1-.8-1.8-1.8-1.8H3.5zM16.5 4.5h-4.2c-1.3 0-2.3 1-2.3 2.3v9.7c0-1 .8-1.8 1.8-1.8h4.7z',
    play: 'M6 4.2v11.6L15.5 10z',
    term: 'M4 6l4 4-4 4M10 15h6',
    mask: 'M4 4h12v12H4zM7 7l6 6M13 7l-6 6',
    route: 'M5 5.5a1.5 1.5 0 1 0 0 .01M5 7v1.5a2 2 0 0 0 2 2h6a2 2 0 0 1 2 2V14M15 15.5a1.5 1.5 0 1 0 0 .01M10 5.5h5',
    plug: 'M7 3v4M13 3v4M5 7h10v2.5a5 5 0 0 1-10 0zM10 14.5V17',
    code: 'M7 6l-4 4 4 4M13 6l4 4-4 4',
    layers: 'M10 3l7 3.5-7 3.5-7-3.5zM3 10l7 3.5 7-3.5M3 13.5L10 17l7-3.5',
    alert: 'M10 3a7 7 0 1 0 .01 0zM10 6.5v4.2M10 13.3v.2',
    coins: 'M8 4a4.5 4.5 0 1 0 .01 0zM12.5 7.6A4.5 4.5 0 1 1 8.6 13',
    shield: 'M10 2.8l6 2.4v4.6c0 3.8-2.6 6.4-6 7.6-3.4-1.2-6-3.8-6-7.6V5.2z',
    pulse: 'M2.5 10h3l2-5 3.5 10 2-5h4.5',
    sun: 'M10 6.6a3.4 3.4 0 1 0 .01 0zM10 2v1.6M10 16.4V18M2 10h1.6M16.4 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1',
    monitor: 'M3 4.5h14v9H3zM7 16.5h6M10 13.5v3',
    moon: 'M15.5 12.5A6.5 6.5 0 0 1 7.5 4.5a6.5 6.5 0 1 0 8 8z',
    search: 'M9 3.5a5.5 5.5 0 1 0 .01 0zM13 13l3.5 3.5',
    side: 'M3.5 4h13v12h-13zM8 4v12M5.5 8.5L4.6 10l.9 1.5',
    chev: 'M8 5l5 5-5 5',
    globe: 'M10 3a7 7 0 1 0 .01 0zM3 10h14M10 3c2 2.2 2.8 4.6 2.8 7s-.8 4.8-2.8 7c-2-2.2-2.8-4.6-2.8-7S8 5.2 10 3z',
    copy: 'M7 7h9v9H7zM13 7V4H4v9h3',
    compare: 'M6 3.5a1.5 1.5 0 1 0 .01 0zM14 13.5a1.5 1.5 0 1 0 .01 0zM6 5v10M14 15V5h-4M11.5 3L10 5l1.5 2',
    key: 'M12.5 3.5a4 4 0 1 0 .01 0zM9.6 10.4L3.5 16.5M5.5 14.5l1.5 1.5M7 13l1.5 1.5',
    users: 'M7.5 4a3 3 0 1 0 .01 0zM2.5 16c.5-2.6 2.5-4.3 5-4.3s4.5 1.7 5 4.3M13 4.2a3 3 0 0 1 0 5.6M14.5 12c1.6.5 2.7 1.9 3 4',
    gear: 'M10 7.2a2.8 2.8 0 1 0 .01 0zM10 2.5l1.3 1.8 2.2-.4.6 2.1 2 1-.6 2.1 1 2-1.8 1.2.1 2.2-2.2.3-1 2-2-.9-1.6 1.6-1.6-1.6-2 .9-1-2-2.2-.3.1-2.2L2.4 11l1-2-.6-2.1 2-1 .6-2.1 2.2.4z',
    server: 'M3.5 4h13v5h-13zM3.5 11h13v5h-13zM6 6.5h.1M6 13.5h.1',
    heart: 'M10 16.5S3 12.6 3 7.8A3.5 3.5 0 0 1 10 6a3.5 3.5 0 0 1 7 1.8c0 4.8-7 8.7-7 8.7zM3.5 10h3l1.3-2 2 4 1.2-2h5.5',
    wrench: 'M12.5 3.5a3.8 3.8 0 0 0-3.4 5.3L3.5 14.4l2.1 2.1 5.6-5.6a3.8 3.8 0 0 0 5.3-3.4l-2.2 2.2-2-.4-.4-2z',
    chart: 'M3.5 16.5h13M5.5 13.5v-3M9 13.5V6.5M12.5 13.5v-5M16 13.5V4.5',
    plus: 'M10 4v12M4 10h12',
    x: 'M5 5l10 10M15 5L5 15',
    out: 'M8 4H4.5v12H8M12 6.5L15.5 10 12 13.5M15.5 10H7.5',
    up: 'M10 16V4M5 9l5-5 5 5',
    check: 'M4.5 10.5l3.5 3.5 7.5-8',
    send: 'M3.5 10L16.5 4l-4 12.5-2.8-5.2z',
    stop: 'M6 6h8v8H6z',
    trash: 'M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10',
    menu: 'M3.5 6h13M3.5 10h13M3.5 14h13',
    ext: 'M11 4h5v5M16 4l-7 7M14 11.5V16H4V6h4.5',
  };
  T.icon = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 20 20" aria-hidden="true"><path d="${P[n] || ''}"/></svg>`;

  /* ---------------- views ---------------- */
  const VIEWS = {};
  T.view = (name, def) => { VIEWS[name] = def; };
  const ALIAS = { app: 'console', provide: 'console', terms: 'legal', privacy: 'legal', dpa: 'legal' };
  const landing = $('#main');
  const navbar = $('.navbar');
  const holder = $('#views');
  const roots = {};
  let current = 'landing', landingY = 0;

  const parse = (h) => {
    const full = decodeURIComponent(String(h || '').replace(/^#/, ''));
    const base = full.split('-')[0];
    const v = ALIAS[base] || base;
    if (VIEWS[v]) return { view: v, base, sub: full.slice(base.length + 1), full };
    return { view: 'landing', anchor: full };
  };

  const show = (r, opts = {}) => {
    if (r.view === 'landing') {
      if (current !== 'landing') {
        Object.values(roots).forEach((el) => (el.hidden = true));
        landing.hidden = false;
        navbar.hidden = false;
        document.documentElement.classList.remove('themed', 'in-view');
        document.title = 'Tessel — The open market for AI inference';
        current = 'landing';
        window.scrollTo(0, landingY);
      }
      if (r.anchor && r.anchor !== 'signin') requestAnimationFrame(() => T.scrollToId(r.anchor, !opts.initial));
      window.dispatchEvent(new Event('scroll'));
      return;
    }
    const def = VIEWS[r.view];
    if (current === 'landing') landingY = window.scrollY;
    let root = roots[r.view];
    if (!root) {
      root = roots[r.view] = document.createElement('div');
      root.className = 'view v-' + r.view;
      root.dataset.view = r.view;
      holder.appendChild(root);
      def.render(root);
    }
    const changed = current !== r.view;
    landing.hidden = true;
    Object.entries(roots).forEach(([k, el]) => (el.hidden = k !== r.view));
    navbar.hidden = def.chrome !== 'site';
    document.documentElement.classList.toggle('themed', !!def.themed);
    document.documentElement.classList.add('in-view');
    if (def.themed) T.applyTheme();
    current = r.view;
    const keep = def.show ? def.show(r.sub, r, root, changed) : false;
    document.title = (def.title ? def.title(r) : r.view) + ' · Tessel';
    if (!keep) window.scrollTo(0, 0);
    window.dispatchEvent(new Event('scroll'));
  };

  T.route = () => parse(location.hash);
  T.go = (id) => {
    const r = parse(id);
    if (r.view === 'landing' && current === 'landing') {
      if (T.scrollToId(r.anchor)) history.replaceState(null, '', '#' + id);
      return;
    }
    if (location.hash === '#' + id) show(r);
    else location.hash = id;
  };
  window.addEventListener('hashchange', () => { if (location.hash !== '#signin') show(parse(location.hash)); });

  /* footer copy for the site-chrome views */
  T.footerHTML = () => {
    const f = $('#foot');
    return f ? f.outerHTML.replace(' id="foot"', '') : '';
  };

  /* ---------------- shared docs / console shell ---------------- */
  T.shellHTML = ({ tabs, tab, search, nav, crumbs }) => `
    <aside class="side" aria-label="Sidebar">
      <div class="side-top"><a class="side-logo" href="#top" aria-label="Tessel home">${T.logoHTML()}</a>
        <button class="icon-btn side-close" type="button" aria-label="Close sidebar">${T.icon('side')}</button></div>
      <div class="side-tabs seg2" role="tablist">${tabs.map((t) => `<a role="tab" href="#${t.href}" aria-selected="${t.id === tab}">${t.label}</a>`).join('')}</div>
      <button class="side-search" type="button" data-search>${T.icon('search')}<span>${search}</span><kbd>⌘</kbd><kbd>K</kbd></button>
      <nav class="side-nav">${nav}</nav>
      <div class="theme-sw" role="group" aria-label="Theme">
        <button type="button" data-theme-set="light">${T.icon('sun')}Light</button>
        <button type="button" data-theme-set="system">${T.icon('monitor')}System</button>
        <button type="button" data-theme-set="dark">${T.icon('moon')}Dark</button>
      </div>
    </aside>
    <div class="side-scrim"></div>
    <main class="panel" tabindex="-1">
      <header class="bar">
        <button class="icon-btn side-open" type="button" aria-label="Open sidebar">${T.icon('menu')}</button>
        <nav class="crumbs" aria-label="Breadcrumb">${crumbs || ''}</nav>
        <div class="bar-end"></div>
      </header>
      <div class="panel-body"></div>
    </main>`;

  T.navGroups = (groups, active) => groups.map((g) => `
    ${g.title ? `<p class="nav-h">${g.title}</p>` : ''}
    <ul>${g.items.map((it) => `<li><a href="#${it.href}" class="${it.href === active ? 'on' : ''}" data-href="${it.href}">${T.icon(it.icon)}<span>${it.label}</span></a></li>`).join('')}</ul>`).join('');

  T.wireShell = (root, { items, onPick }) => {
    const side = $('.side', root);
    const open = () => root.classList.add('side-on');
    const close = () => root.classList.remove('side-on');
    $('.side-open', root).addEventListener('click', open);
    $('.side-close', root).addEventListener('click', () => (T.isMobile() ? close() : root.classList.toggle('side-min')));
    $('.side-scrim', root).addEventListener('click', close);
    side.addEventListener('click', (e) => { if (e.target.closest('a') && T.isMobile()) close(); });
    // ⌘K quick search
    const dlg = document.createElement('div');
    dlg.className = 'qs';
    dlg.hidden = true;
    dlg.innerHTML = `<div class="qs-box" role="dialog" aria-modal="true" aria-label="Search"><label class="qs-in">${T.icon('search')}<input type="search" placeholder="${$('[data-search] span', root).textContent}" aria-label="Search"></label><ul class="qs-list" role="listbox"></ul><p class="qs-foot"><span>↑↓ to move</span><span>↵ to open</span><span>esc to close</span></p></div>`;
    root.appendChild(dlg);
    const inp = $('input', dlg), list = $('.qs-list', dlg);
    let sel = 0, hits = [];
    const render = () => {
      const q = inp.value.trim().toLowerCase();
      hits = items().filter((it) => !q || (it.label + ' ' + (it.text || '')).toLowerCase().includes(q)).slice(0, 9);
      sel = Math.min(sel, Math.max(0, hits.length - 1));
      list.innerHTML = hits.length ? hits.map((h, i) => `<li role="option" aria-selected="${i === sel}" data-i="${i}">${T.icon(h.icon || 'book')}<span><b>${T.esc(h.label)}</b>${h.group ? `<small>${T.esc(h.group)}</small>` : ''}</span></li>`).join('') : '<li class="none">No results</li>';
    };
    const openQ = () => { dlg.hidden = false; inp.value = ''; sel = 0; render(); setTimeout(() => inp.focus(), 20); };
    const closeQ = () => { dlg.hidden = true; };
    const pick = (h) => { closeQ(); if (h) (onPick ? onPick(h) : T.go(h.href)); };
    $('[data-search]', root).addEventListener('click', openQ);
    inp.addEventListener('input', () => { sel = 0; render(); });
    list.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) pick(hits[+li.dataset.i]); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) closeQ(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); render(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); render(); e.preventDefault(); }
      else if (e.key === 'Enter') pick(hits[sel]);
      else if (e.key === 'Escape') closeQ();
    });
    document.addEventListener('keydown', (e) => {
      if (root.hidden) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); dlg.hidden ? openQ() : closeQ(); }
      else if (e.key === 'Escape' && !dlg.hidden) closeQ();
    });
    return { setActive(href) { $$('.side-nav a', root).forEach((a) => a.classList.toggle('on', a.dataset.href === href)); } };
  };

  /* ---------------- boot ---------------- */
  const boot = () => {
    const r = parse(location.hash);
    if (location.hash === '#signin') return;
    show(r, { initial: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
