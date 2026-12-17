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
  T.MARK =
    '<svg viewBox="0 0 22 20" aria-hidden="true" fill="currentColor">' +
    '<rect x="0" y="0" width="6" height="6" rx="1.1"/>' +
    '<rect x="8" y="0" width="6" height="6" rx="1.1"/>' +
    '<rect x="16" y="0" width="6" height="6" rx="1.1" class="acc"/>' +
    '<rect x="0" y="7" width="6" height="6" rx="1.1" class="acc"/>' +
    '<rect x="8" y="7" width="6" height="6" rx="1.1"/>' +
    '<rect x="16" y="7" width="6" height="6" rx="1.1"/>' +
    '<rect x="0" y="14" width="6" height="6" rx="1.1"/>' +
    '<rect x="8" y="14" width="6" height="6" rx="1.1" class="acc"/>' +
    '<rect x="16" y="14" width="6" height="6" rx="1.1"/>' +
    '</svg>';
  // Times on the site are always English and always UTC, labelled as such,
  // whatever language or time zone the visitor's browser uses.
  const UTC = { timeZone: 'UTC' };
  T.utcDate = (t) => new Date(t).toLocaleDateString('en-GB', { ...UTC, day: 'numeric', month: 'short', year: 'numeric' });
  T.utcTime = (t, sec = false) => new Date(t).toLocaleTimeString('en-GB', { ...UTC, hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) }) + ' UTC';
  T.utcStamp = (t, sec = false) => new Date(t).toLocaleDateString('en-GB', { ...UTC, day: 'numeric', month: 'short' }) + ' ' + T.utcTime(t, sec);

  T.NAME = 'Tessel';
  T.logoHTML = () => `<span class="logo">${T.MARK}<b>Tessel</b></span>`;
  document.querySelectorAll('[data-logo]').forEach((el) => (el.innerHTML = T.logoHTML()));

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

  T.authFormHTML = (opts = {}) => `
    ${opts.title === false ? '' : `<h2 id="auth-title">Sign in or create an account</h2>`}
    <p class="sub">New to Tessel? Continue with Google, GitHub or email and we’ll create your account.</p>
    <button type="button" class="oauth" data-oauth="Google">${ICON_G}<span>Continue with Google</span></button>
    <button type="button" class="oauth" data-oauth="GitHub">${ICON_GH}<span>Continue with GitHub</span></button>
    <div class="or">or</div>
    <div class="seg" role="tablist" aria-label="Sign-in method">
      <span class="thumb"></span>
      <button type="button" role="tab" aria-selected="true" data-mode="code">Email code</button>
      <button type="button" role="tab" aria-selected="false" data-mode="password">Password</button>
    </div>
    <form novalidate>
      <label for="${opts.id || 'au'}-email">Email address</label>
      <input id="${opts.id || 'au'}-email" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>
      <div data-pw hidden>
        <label for="${opts.id || 'au'}-pw">Password</label>
        <input id="${opts.id || 'au'}-pw" type="password" name="password" placeholder="Your password" autocomplete="current-password">
      </div>
      <div data-code hidden>
        <label for="${opts.id || 'au'}-code">6-digit code</label>
        <input id="${opts.id || 'au'}-code" inputmode="numeric" maxlength="6" name="code" placeholder="123456" autocomplete="one-time-code">
      </div>
      <button class="go" type="submit" disabled>Continue with email</button>
    </form>
    <button type="button" class="passkey" data-passkey>Sign in with a passkey</button>
    <p class="note" aria-live="polite"></p>
    <p class="terms">By continuing, you agree to the <a href="#terms">Terms of Use</a> and the <a href="#privacy">Privacy Policy</a>.</p>`;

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
      root.innerHTML = T.authFormHTML(opts) + (T.live && T.live.mode === 'local' ? '<p class="note local">Local preview: sign-in and your console stay in this browser. Email codes are not sent here; any 6 digits work.</p>' : '');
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
          note.textContent = 'Signed in. Opening your console…';
          setTimeout(() => (onDone ? onDone() : T.go('app-keys')), 350);
        })
        .catch(() => { go.disabled = false; note.textContent = 'We could not save your account just now. Please try again.'; });
    });
    return { placeThumb() {}, focus: () => go.focus() };
  };

  T.wireAuthForm = (root, onDone) => {
    const seg = root.querySelector('.seg');
    const thumb = seg.querySelector('.thumb');
    const tabs = [...seg.querySelectorAll('button')];
    const form = root.querySelector('form');
    const email = form.querySelector('input[type=email]');
    const pwBox = form.querySelector('[data-pw]');
    const codeBox = form.querySelector('[data-code]');
    const go = form.querySelector('.go');
    const note = root.querySelector('.note');
    let mode = 'code', stage = 'email';
    const placeThumb = () => {
      const i = tabs.findIndex((t) => t.dataset.mode === mode);
      const w = (seg.clientWidth - 6) / tabs.length;
      thumb.style.width = w + 'px';
      thumb.style.transform = `translateX(${i * w}px)`;
    };
    const valid = () => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim());
    const sync = () => {
      if (stage === 'code') go.disabled = !/^\d{6}$/.test(form.code.value.trim());
      else if (mode === 'password') go.disabled = !(valid() && form.password.value.length >= 6);
      else go.disabled = !valid();
    };
    tabs.forEach((t) =>
      t.addEventListener('click', () => {
        mode = t.dataset.mode;
        stage = 'email';
        tabs.forEach((x) => x.setAttribute('aria-selected', String(x === t)));
        pwBox.hidden = mode !== 'password';
        codeBox.hidden = true;
        go.textContent = mode === 'password' ? 'Sign in' : 'Continue with email';
        note.textContent = '';
        placeThumb();
        sync();
      })
    );
    form.addEventListener('input', sync);
    const finish = (how) => {
      const who = email.value.trim();
      note.textContent = 'Signing you in…';
      Promise.resolve(T.auth ? T.auth.signIn({ email: who, via: how }) : null)
        .then(() => {
          note.textContent = 'Signed in. Opening your console…';
          setTimeout(() => (onDone ? onDone() : T.go ? T.go('app-keys') : (location.hash = 'app-keys')), 450);
        })
        .catch(() => { note.textContent = 'We could not save your account just now. Please try again.'; });
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (go.disabled) return;
      if (mode === 'code' && stage === 'email') {
        stage = 'code';
        codeBox.hidden = false;
        go.textContent = 'Verify code';
        email.readOnly = true;
        note.textContent = `Codes are not emailed in this preview. Enter any 6 digits to continue as ${email.value.trim()}.`;
        form.code.focus();
        sync();
        return;
      }
      finish('email');
    });
    root.querySelectorAll('[data-oauth]').forEach((b) => b.addEventListener('click', () => {
      if (!T.live || T.live.mode !== 'live') { note.textContent = `${b.textContent.trim().replace(/^Continue with /, '')} sign-in is not connected in this preview. Use your email instead.`; return; }
      finish(b.dataset.oauth);
    }));
    root.querySelector('[data-passkey]').addEventListener('click', () => {
      note.textContent = 'No passkey is registered on this device yet. Sign in with email first, then add one in Settings.';
    });
    requestAnimationFrame(placeThumb);
    window.addEventListener('resize', placeThumb);
    return { placeThumb, focus: () => email.focus() };
  };

  /* overlay */
  const auth = document.querySelector('.auth');
  if (auth) {
    const box = auth.querySelector('.auth-form');
    let ctl = T.renderAuth(box, { id: 'ov' });
    if (T.live) T.live.on(() => { if (!auth.classList.contains('open')) ctl = T.renderAuth(box, { id: 'ov' }); });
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
