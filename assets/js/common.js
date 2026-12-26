/* Tessel — shared behaviour: logo, navigation, sign-in overlay, footer,
   scroll-driven word fill, toasts and small helpers. No dependencies. */
(function () {
  'use strict';

  const T = (window.Tessel = window.Tessel || {});
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  T.reduce = reduce;
  T.clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  T.lerp = (a, b, t) => a + (b - a) * t;
  T.easeOut = (t) => 1 - Math.pow(1 - T.clamp(t), 3);
  T.easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  T.isMobile = () => window.matchMedia('(max-width: 959px)').matches;

  /* ---------- brand ---------- */
  // The Orbit mark: a planet (currentColor) with a purple ring. The gap where
  // the ring passes in front is cut with a mask, so it sits on any background;
  // each copy gets its own mask id.
  let markN = 0;
  T.mark = () => {
    const id = 'tmk' + ++markN;
    const front = 'M92.65 34.77A46 15 -22 0 1 7.35 69.23', back = 'M7.35 69.23A46 15 -22 0 1 92.65 34.77';
    return (
      '<svg viewBox="2 22 96 60" aria-hidden="true" fill="currentColor">' +
      `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">` +
      `<rect width="100" height="100" fill="#fff"/><path d="${front}" fill="none" stroke="#000" stroke-width="14"/></mask></defs>` +
      `<path class="acc" d="${back}" fill="none" stroke="#8a63d2" stroke-width="7" stroke-linecap="round"/>` +
      `<circle cx="50" cy="52" r="27" mask="url(#${id})"/>` +
      `<path class="acc" d="${front}" fill="none" stroke="#8a63d2" stroke-width="7" stroke-linecap="round"/>` +
      '</svg>'
    );
  };
  // Times on the site are always English and always UTC, labelled as such,
  // whatever language or time zone the visitor's browser uses.
  const UTC = { timeZone: 'UTC' };
  T.utcDate = (t) => new Date(t).toLocaleDateString('en-GB', { ...UTC, day: 'numeric', month: 'short', year: 'numeric' });
  T.utcTime = (t, sec = false) => new Date(t).toLocaleTimeString('en-GB', { ...UTC, hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) }) + ' UTC';
  T.utcStamp = (t, sec = false) => new Date(t).toLocaleDateString('en-GB', { ...UTC, day: 'numeric', month: 'short' }) + ' ' + T.utcTime(t, sec);

  /* ---------- market data: assets/data/market.js, built from models.dev by scripts/build_market.py ---------- */
  T.market = window.TESSEL_MARKET || null;
  T.marketAsOf = () => (T.market ? T.utcDate(T.market.fetched) + ', ' + T.utcTime(T.market.fetched) : '');
  T.marketModel = (id) => (T.market ? T.market.models.find((m) => m.id === id) : null);

  T.NAME = 'Tessel';
  T.logoHTML = () => `<span class="logo">${T.mark()}<b>Tessel</b></span>`;
  document.querySelectorAll('[data-logo]').forEach((el) => (el.innerHTML = T.logoHTML()));
  document.querySelectorAll('[data-mark]').forEach((el) => (el.innerHTML = T.mark()));

  /* ---------- toast ---------- */
  let toastEl, toastTimer;
  T.toast = (msg) => {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
  };

  T.copy = async (text, msg = 'Copied to clipboard') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      ta.remove();
    }
    T.toast(msg);
  };

  /* ---------- session (demo: stored in this browser only) ---------- */
  T.session = {
    get() {
      try { return JSON.parse(localStorage.getItem('tessel.session') || 'null'); } catch (e) { return null; }
    },
    set(s) { localStorage.setItem('tessel.session', JSON.stringify(s)); },
    clear() { localStorage.removeItem('tessel.session'); },
  };

  /* ---------- theme (app + docs) ---------- */
  T.applyTheme = (mode) => {
    let m = mode;
    if (!m) { try { m = localStorage.getItem('tessel.theme'); } catch (e) {} }
    m = m || 'system';
    const host = document.documentElement.getAttribute('data-theme'); // set by the Claude viewer, if any
    const sys = host === 'dark' || host === 'light' ? host === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    const dark = m === 'dark' || (m === 'system' && sys);
    document.documentElement.dataset.ui = dark ? 'dark' : 'light';
    document.querySelectorAll('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === m)));
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme-set]');
    if (!b) return;
    try { localStorage.setItem('tessel.theme', b.dataset.themeSet); } catch (e) {}
    T.applyTheme(b.dataset.themeSet);
  });
  T.applyTheme();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => T.applyTheme());
  new MutationObserver(() => T.applyTheme()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- navigation ---------- */
  const nav = document.querySelector('.nav');
  if (nav) {
    const menuBtn = nav.querySelector('.menu-btn');
    const compactAt = () => {
      const h = [...document.querySelectorAll('[data-hero]')].find((x) => x.offsetParent !== null);
      return h ? h.offsetHeight * 0.35 : 40;
    };
    const onScroll = () => nav.classList.toggle('compact', window.scrollY > compactAt());
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    if (menuBtn) {
      menuBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const open = !nav.classList.contains('open');
        nav.classList.toggle('open', open);
        menuBtn.setAttribute('aria-expanded', String(open));
      });
    }
    document.addEventListener('click', (e) => {
      if (!nav.contains(e.target) && nav.classList.contains('open')) {
        nav.classList.remove('open');
        menuBtn && menuBtn.setAttribute('aria-expanded', 'false');
      }
    });
    nav.querySelectorAll('.menu a').forEach((a) =>
      a.addEventListener('click', () => {
        nav.classList.remove('open');
        menuBtn && menuBtn.setAttribute('aria-expanded', 'false');
      })
    );
  }

  /* smooth in-page anchors (also from other pages via #hash) */
  T.scrollToId = (id, smooth = true) => {
    const el = document.getElementById(id);
    if (!el) return false;
    // a FAQ entry opens when you jump to it
    const det = el.querySelector(':scope > details');
    if (det) det.open = true;
    // leave room under the fixed header: data-offset, else the element's own scroll-margin-top
    const off = el.dataset.offset ? +el.dataset.offset : parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - off);
    window.scrollTo({ top, behavior: smooth && !reduce() ? 'smooth' : 'auto' });
    return true;
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const id = a.getAttribute('href').slice(1);
    if (!id || id === 'signin') return;
    e.preventDefault();
    if (T.go) T.go(id);
    else if (T.scrollToId(id)) history.replaceState(null, '', '#' + id);
  });

  /* ---------- scroll-driven word fill ---------- */
  T.splitWords = (root) => {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((p) => {
            if (!p) return;
            if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(p));
            else {
              const s = document.createElement('span');
              s.className = 'w';
              s.textContent = p;
              frag.appendChild(s);
            }
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && !n.classList.contains('w')) walk(n);
      });
    };
    walk(root);
    return [...root.querySelectorAll('.w')];
  };
  const fills = [];
  T.registerFill = (el, opts = {}) => {
    const words = T.splitWords(el);
    fills.push({ el, words, start: opts.start ?? 0.92, end: opts.end ?? 0.45 });
  };
  const runFills = () => {
    const vh = window.innerHeight;
    for (const f of fills) {
      const r = f.el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) continue;
      // progress 0 when element top reaches start*vh, 1 when its bottom reaches end*vh
      const a = vh * f.start, b = vh * f.end;
      const span = a - b + r.height;
      const p = T.clamp((a - r.top) / span);
      const n = f.words.length;
      const pos = p * (n + 3);
      for (let i = 0; i < n; i++) {
        const w = T.clamp(pos - i, 0, 1);
        f.words[i].style.setProperty('--p', reduce() ? 1 : w.toFixed(3));
      }
    }
  };
  document.querySelectorAll('[data-fill]').forEach((el) => T.registerFill(el));
  let fillRaf = 0;
  const queueFill = () => {
    if (fillRaf) return;
    fillRaf = requestAnimationFrame(() => {
      fillRaf = 0;
      runFills();
    });
  };
  window.addEventListener('scroll', queueFill, { passive: true });
  window.addEventListener('resize', queueFill);
  T.refreshFills = runFills;
  requestAnimationFrame(runFills);

  /* ---------- reveal on view ---------- */
  T.onView = (el, cb, threshold = 0.25, once = true) => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => {
        if (en.isIntersecting) {
          cb(true, en);
          if (once) io.disconnect();
        } else if (!once) cb(false, en);
      }),
      { threshold }
    );
    io.observe(el);
    return io;
  };
  document.querySelectorAll('[data-reveal]').forEach((el) => T.onView(el, () => el.classList.add('is-in'), 0.15));

  /* ---------- footer contact popover ---------- */
  const pop = document.createElement('div');
  pop.className = 'pop';
  pop.setAttribute('role', 'menu');
  pop.innerHTML = [['General', 'hello@tessel.cc'], ['Providers', 'providers@tessel.cc'], ['Security', 'security@tessel.cc']]
    .map(([k, v]) => `<button type="button" role="menuitem" data-mail="${v}">${k} <small>${v}</small></button>`).join('');
  document.body.appendChild(pop);
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-contact]');
    const m = e.target.closest('[data-mail]');
    if (m) { T.copy(m.dataset.mail, 'Email address copied: ' + m.dataset.mail); pop.classList.remove('open'); return; }
    if (btn) {
      e.stopPropagation();
      const r = btn.getBoundingClientRect();
      const ph = pop.offsetHeight || 140, pw = pop.offsetWidth || 240;
      const below = r.bottom + 8 + ph <= window.innerHeight;
      pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8)) + 'px';
      pop.style.top = (below ? r.bottom + 8 : Math.max(8, r.top - ph - 8)) + 'px';
      pop.classList.toggle('open');
      return;
    }
    if (!pop.contains(e.target)) pop.classList.remove('open');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') pop.classList.remove('open'); });
  window.addEventListener('scroll', () => pop.classList.remove('open'), { passive: true });
  window.addEventListener('hashchange', () => pop.classList.remove('open'));

  /* ---------- sign-in form (shared by the overlay and the console) ---------- */
  const ICON_G = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.8 10.2H12v3.9h5.6c-.5 2.6-2.8 4.1-5.6 4.1a6.2 6.2 0 1 1 4-10.9l2.9-2.8A10.2 10.2 0 1 0 12 22.2c5.9 0 9.8-4.1 9.8-9.9 0-.7-.1-1.4-.2-2.1z"/></svg>';
  const ICON_GH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.8a10.2 10.2 0 0 0-3.2 19.9c.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.2-3.4-1.2-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.4 1.1 3 .8.1-.7.4-1.1.6-1.3-2.3-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .9-.3 2.8 1a9.6 9.6 0 0 1 5.1 0c1.9-1.3 2.8-1 2.8-1 .6 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10.2 10.2 0 0 0 12 1.8z"/></svg>';
  T.ICON_G = ICON_G;
  T.ICON_GH = ICON_GH;

  const ICON_WALLET = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16" height="11" rx="2.2"/><circle cx="16" cy="13.5" r="1.2" fill="currentColor" stroke="none"/></svg>';
  T.authFormHTML = (opts = {}) => `
    ${opts.title === false ? '' : `<h2 id="auth-title">Sign in or create an account</h2>`}
    <p class="sub">New to Tessel? Sign in with your email or a wallet and we’ll create your account.</p>
    <button type="button" class="oauth" data-wallet-login>${ICON_WALLET}<span>Continue with a wallet</span></button>
    <div class="or">or</div>
    <form novalidate>
      <label for="${opts.id || 'au'}-email">Email address</label>
      <input id="${opts.id || 'au'}-email" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>
      <div data-code hidden>
        <label for="${opts.id || 'au'}-code">6-digit code</label>
        <input id="${opts.id || 'au'}-code" inputmode="numeric" maxlength="6" name="code" placeholder="123456" autocomplete="one-time-code">
      </div>
      <button class="go" type="submit" disabled>Email me a code</button>
    </form>
    <button type="button" class="passkey" data-restart hidden>Use a different email or send a new code</button>
    <p class="note" aria-live="polite"></p>
    <p class="terms">Sign-in is handled by <a href="https://www.privy.io" target="_blank" rel="noopener">Privy</a>. By continuing, you agree to the <a href="#terms">Terms of Use</a> and the <a href="#privacy">Privacy Policy</a>.</p>`;

  /* Inside Claude the viewer is already signed in: Tessel uses that account. */
  T.liveAuthHTML = (opts = {}) => {
    const me = (T.live && T.live.me) || {};
    const name = me.name || 'your Claude account';
    return `
    ${opts.title === false ? '' : `<h2 id="auth-title">Sign in or create an account</h2>`}
    <p class="sub">Tessel signs you in with the account you use for Claude. New here? We’ll create your Tessel account with $5 in trial credits.</p>
    <div class="who"><img alt="" src="${me.avatarUrl || ''}"><span><b class="nm"></b><small class="em"></small></span></div>
    <button class="go" type="button" data-live-go>Continue</button>
    <p class="note" aria-live="polite">${T.live && T.live.note ? '' : ''}</p>
    <p class="terms">By continuing, you agree to the <a href="#terms">Terms of Use</a> and the <a href="#privacy">Privacy Policy</a>.</p>`;
  };
  T.renderAuth = (root, opts = {}, onDone) => {
    const live = T.live && T.live.mode === 'live';
    if (!live) {
      root.innerHTML = T.authFormHTML(opts);
      return T.wireAuthForm(root, onDone);
    }
    root.innerHTML = T.liveAuthHTML(opts);
    const me = T.live.me || {};
    root.querySelector('.nm').textContent = me.name || 'Claude account';
    root.querySelector('.em').textContent = me.email || 'Signed in to Claude';
    if (!me.avatarUrl) root.querySelector('.who img').remove();
    const go = root.querySelector('[data-live-go]');
    go.textContent = me.name ? 'Continue as ' + me.name.split(' ')[0] : 'Continue';
    const note = root.querySelector('.note');
    go.addEventListener('click', () => {
      go.disabled = true;
      note.textContent = 'Signing you in…';
      T.auth.signIn({ email: me.email || '', via: 'claude' })
        .then(() => {
          note.textContent = T.authBack ? 'Signed in.' : 'Signed in. Opening your console…';
          setTimeout(() => (onDone ? onDone() : T.go('app-keys')), 350);
        })
        .catch(() => { go.disabled = false; note.textContent = 'We could not save your account just now. Please try again.'; });
    });
    return { placeThumb() {}, focus: () => go.focus() };
  };

  T.wireAuthForm = (root, onDone) => {
    const form = root.querySelector('form');
    const email = form.querySelector('input[type=email]');
    const codeBox = form.querySelector('[data-code]');
    const go = form.querySelector('.go');
    const note = root.querySelector('.note');
    const restart = root.querySelector('[data-restart]');
    const walletBtn = root.querySelector('[data-wallet-login]');
    let stage = 'email', busy = false;
    const valid = () => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim());
    const sync = () => { go.disabled = busy || (stage === 'code' ? !/^\d{6}$/.test(form.code.value.trim()) : !valid()); };
    const why = (e) => {
      const m = String((e && (e.message || e.error)) || '').replace(/\s+/g, ' ').trim();
      return m && m.length < 160 ? m : '';
    };
    const done = () => {
      note.textContent = T.authBack ? 'Signed in.' : 'Signed in. Opening your console…';
      setTimeout(() => (onDone ? onDone() : T.go ? T.go('app-keys') : (location.hash = 'app-keys')), 450);
    };
    const reset = () => {
      stage = 'email'; busy = false;
      codeBox.hidden = true; form.code.value = '';
      email.readOnly = false; restart.hidden = true;
      go.textContent = 'Email me a code';
      note.textContent = '';
      sync(); email.focus();
    };
    form.addEventListener('input', sync);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (go.disabled) return;
      if (!T.privy) { note.textContent = 'Sign-in is not available on this page.'; return; }
      if (location.protocol === 'file:') { note.textContent = T.privy.fileMessage; return; }
      busy = true; sync();
      if (stage === 'email') {
        const who = email.value.trim();
        note.textContent = 'Sending a code…';
        try {
          await T.privy.sendCode(who);
          stage = 'code';
          codeBox.hidden = false;
          email.readOnly = true;
          restart.hidden = false;
          go.textContent = 'Verify code';
          note.textContent = `We emailed a 6-digit code to ${who}. It can take a minute; check your spam folder too.`;
          busy = false; sync();
          form.code.focus();
        } catch (err) {
          busy = false; sync();
          note.textContent = 'We couldn’t send a code. ' + (why(err) || 'Check the address and try again.');
        }
        return;
      }
      note.textContent = 'Checking the code…';
      try {
        await T.privy.loginWithCode(form.code.value.trim());
        if (await T.auth.wait(15000)) done();
        else { busy = false; sync(); note.textContent = 'You’re signed in, but your console didn’t open. Reload the page.'; }
      } catch (err) {
        busy = false; sync();
        note.textContent = 'That code didn’t work. ' + (why(err) || 'Check it and try again, or send a new one.');
        form.code.select();
      }
    });
    restart.addEventListener('click', reset);
    walletBtn.addEventListener('click', async () => {
      if (!T.privy) { note.textContent = 'Sign-in is not available on this page.'; return; }
      if (location.protocol === 'file:') { note.textContent = T.privy.fileMessage; return; }
      note.textContent = 'Opening your wallet options…';
      walletBtn.disabled = true;
      try {
        await T.privy.loginWallet();
        note.textContent = 'Pick a wallet and sign the message to continue.';
        if (await T.auth.wait(180000)) done();
        else note.textContent = '';
      } catch (err) {
        note.textContent = why(err) || 'The wallet sign-in didn’t finish. Try again.';
      }
      walletBtn.disabled = false;
    });
    return { placeThumb() {}, focus: () => email.focus() };
  };

  /* overlay */
  const auth = document.querySelector('.auth');
  if (auth) {
    const box = auth.querySelector('.auth-form');
    // back to Tessel Chat if sign-in started there, otherwise on to the console
    const signedIn = () => { const back = T.authBack; close(); T.authBack = false; T.go ? T.go(back ? 'chat' : 'app-keys') : (location.hash = back ? 'chat' : 'app-keys'); };
    let ctl = T.renderAuth(box, { id: 'ov' }, signedIn);
    if (T.live) T.live.on(() => { if (!auth.classList.contains('open')) ctl = T.renderAuth(box, { id: 'ov' }, signedIn); });
    let signal = null, lastFocus = null, prevHash = '';
    const open = () => {
      lastFocus = document.activeElement;
      auth.classList.add('open');
      auth.setAttribute('aria-hidden', 'false');
      document.documentElement.style.overflow = 'hidden';
      ctl.placeThumb();
      setTimeout(() => ctl.focus(), 60);
      const scene = () => {
        const c = auth.querySelector('.scene canvas');
        if (c && window.TesselArcs && !signal) signal = window.TesselArcs.mount(c, { compact: true, observe: false });
        if (auth.classList.contains('open')) signal && signal.resume && signal.resume();
      };
      if (window.TesselArcs || document.readyState !== 'loading') scene();
      else document.addEventListener('DOMContentLoaded', scene, { once: true });
    };
    const close = () => {
      auth.classList.remove('open');
      auth.setAttribute('aria-hidden', 'true');
      document.documentElement.style.overflow = '';
      signal && signal.pause && signal.pause();
      if (location.hash === '#signin') history.replaceState(null, '', (prevHash || location.pathname + location.search));
      lastFocus && lastFocus.focus && lastFocus.focus();
    };
    T.openAuth = open;
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-signin], a[href="#signin"]');
      if (!a) return;
      e.preventDefault();
      if (T.auth && T.auth.signedIn() && a.dataset.signin !== 'force') {
        T.go ? T.go('app-keys') : (location.hash = 'app-keys');
        return;
      }
      prevHash = location.hash === '#signin' ? '' : location.hash;
      T.authBack = prevHash === '#chat';
      history.replaceState(null, '', '#signin');
      open();
    });
    auth.querySelector('.close').addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && auth.classList.contains('open')) close(); });
    if (location.hash === '#signin') open();
  }

  /* "Sign in" becomes "Console" once signed in */
  const relabel = () => {
    const on = T.auth && T.auth.signedIn();
    document.querySelectorAll('[data-signin]').forEach((a) => {
      a.textContent = on ? 'Console' : 'Sign in';
      a.setAttribute('href', on ? '#app-keys' : '#signin');
    });
  };
  if (T.live) T.live.on(relabel);

  /* footer year */
  document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));
})();
