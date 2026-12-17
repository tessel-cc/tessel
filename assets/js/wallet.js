/* Tessel — sign-in and Connect wallet, both through Privy.
   The Privy SDK is bundled in assets/vendor/privy/ and is loaded only when a
   visitor signs in or clicks "Connect wallet", or on page load if they were
   signed in before. One Privy session covers both: people sign in with a code
   emailed by Privy or with a wallet, and can add a wallet later.
   T.privy is the API the sign-in form (common.js) and the account layer
   (live.js) use; this file also drives the wallet buttons and their menu. */
(() => {
  const T = window.Tessel;
  const APP_ID = 'cmxrywruv009a0glbl8piznpc';
  const SRC = 'assets/vendor/privy/tessel-privy.js';
  const KEY = 'tessel.wallet'; // set while a Privy session exists, so it is restored on the next visit

  let api = null;
  let loading = null;
  let pending = null;  // 'login' | 'link': open the wallet modal as soon as Privy is ready
  let seen = false;    // first ready state seen (no toast for a restored session)
  let state = { ready: false, authenticated: false, userId: null, email: null, address: null, wallet: '', chain: '' };
  const subs = new Set();

  const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NAMES = { metamask: 'MetaMask', coinbase_wallet: 'Coinbase Wallet', base_account: 'Base Account', rainbow: 'Rainbow', phantom: 'Phantom', zerion: 'Zerion', okx_wallet: 'OKX Wallet', wallet_connect: 'WalletConnect', wallet_connect_v2: 'WalletConnect', uniswap: 'Uniswap Wallet', cryptocom: 'Crypto.com', injected: 'Browser wallet', unknown: 'Wallet' };
  const CHAINS = { 'eip155:1': 'Ethereum', 'eip155:8453': 'Base', 'eip155:10': 'Optimism', 'eip155:42161': 'Arbitrum', 'eip155:137': 'Polygon', 'eip155:56': 'BNB Chain', 'eip155:11155111': 'Sepolia' };
  const label = (w) => NAMES[w] || (w ? w.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Wallet');
  const chainName = (c) => CHAINS[c] || (c ? 'Chain ' + c.replace(/^eip155:/, '') : '');
  const mem = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } return null; };

  // the brand mark, with its colours written in, for the Privy modal header
  const logo = () => 'data:image/svg+xml;utf8,' + encodeURIComponent(
    T.MARK.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="44" ')
      .replace('fill="currentColor"', 'fill="#1b1a16"').replace(/class="acc"/g, 'fill="#2f6b4a"')
  );

  const config = () => ({
    loginMethods: ['email', 'wallet'],
    appearance: {
      theme: '#faf8f3',
      accentColor: '#2f6b4a',
      logo: logo(),
      landingHeader: 'Connect a wallet',
      loginMessage: 'Pick a wallet to sign in to Tessel.',
      showWalletLoginFirst: true,
      walletChainType: 'ethereum-only',
      walletList: ['detected_ethereum_wallets', 'metamask', 'coinbase_wallet', 'rainbow', 'wallet_connect'],
    },
    embeddedWallets: { ethereum: { createOnLogin: 'off' }, solana: { createOnLogin: 'off' } },
  });

  /* ---------- buttons ---------- */
  const DOT = '<i class="wdot" aria-hidden="true"></i>';
  const render = () => {
    document.querySelectorAll('[data-wallet]').forEach((b) => {
      const inMenu = b.closest('.menu');
      const on = state.authenticated && state.address;
      b.classList.toggle('is-on', !!on);
      b.classList.toggle('is-busy', !!(pending && !state.ready && !on));
      b.setAttribute('aria-haspopup', on ? 'menu' : 'dialog');
      if (on) {
        b.innerHTML = inMenu ? `Wallet <span class="waddr">${DOT}${short(state.address)}</span>` : `${DOT}<span class="waddr">${short(state.address)}</span>`;
        b.setAttribute('aria-label', 'Wallet ' + state.address + ', open wallet menu');
      } else {
        b.textContent = pending && !state.ready ? 'Opening…' : 'Connect wallet';
        b.removeAttribute('aria-label');
      }
    });
  };

  /* ---------- loading Privy ---------- */
  const fail = (why) => {
    loading = null;
    pending = null;
    render();
    T.toast(why);
  };
  const FILE_MSG = 'Sign-in and wallets work on tessel.cc. Open the site there.';

  const changed = (s) => {
    const was = state;
    state = s;
    if (s.authenticated) mem(KEY, '1');
    else if (s.ready) mem(KEY, null);
    if (s.ready && pending) {
      const what = pending;
      pending = null;
      if (what === 'link' && s.authenticated) api.linkWallet();
      else if (!s.authenticated) api.login();
    }
    if (seen && s.address && s.address !== was.address) T.toast('Wallet connected: ' + short(s.address));
    seen = s.ready || seen;
    render();
    if (s.ready && T.auth && T.auth.fromPrivy) T.auth.fromPrivy(s).catch(() => {});
    subs.forEach((f) => { try { f(s); } catch (e) { /* keep going */ } });
  };

  const load = () => {
    if (loading) return loading;
    if (location.protocol === 'file:') return Promise.reject(new Error(FILE_MSG));
    render();
    loading = import(new URL(SRC, document.baseURI).href)
      .then((m) => {
        api = m.start({ appId: APP_ID, config: config(), onChange: changed, onError: () => {} });
        return api;
      });
    loading.catch(() => fail('Sign-in could not load here. Open tessel.cc to sign in.'));
    return loading;
  };

  // resolves with Privy's state once it is ready (null after ms)
  const ready = (ms = 20000) => new Promise((res, rej) => {
    if (state.ready) return res(state);
    load().catch((e) => rej(e));
    const t = setTimeout(() => { subs.delete(f); res(null); }, ms);
    const f = (s) => { if (s.ready) { clearTimeout(t); subs.delete(f); res(s); } };
    subs.add(f);
  });
  const needReady = async () => {
    const s = await ready();
    if (!s) throw new Error('Sign-in is taking too long. Check your connection and try again.');
    return s;
  };

  const connect = () => {
    if (state.ready && api) { if (state.authenticated) api.linkWallet(); else api.login(); return; }
    pending = state.authenticated ? 'link' : 'login';
    load().catch(() => {});
    render();
    // if Privy never answers (blocked network, wrong origin), give the button back
    setTimeout(() => { if (pending && !state.ready) fail('Wallet sign-in is taking too long. Check your connection and try again.'); }, 20000);
  };

  const signOut = async () => {
    closeMenu();
    if (T.auth && T.auth.signOut) await T.auth.signOut();
    else if (api) await api.logout();
    mem(KEY, null);
    T.toast('Signed out');
  };

  T.privy = {
    get state() { return { ...state }; },
    on(f) { subs.add(f); return () => subs.delete(f); },
    load,
    remembered: () => !!mem(KEY) && location.protocol !== 'file:',
    restore: (ms) => ready(ms).catch(() => null),
    async sendCode(email) { await needReady(); return api.sendCode(email); },
    async loginWithCode(code) { await needReady(); return api.loginWithCode(code); },
    async loginWallet() { const s = await needReady(); return s.authenticated ? api.linkWallet() : api.login(); },
    async logout() { if (!api) { mem(KEY, null); return; } await api.logout(); mem(KEY, null); },
    // a short-lived access token for the Tessel API (null when signed out)
    async token() { const s = await needReady(); return s.authenticated ? api.getAccessToken() : null; },
    fileMessage: FILE_MSG,
  };

  /* ---------- connected menu ---------- */
  const menu = document.createElement('div');
  menu.className = 'pop wpop';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Wallet');
  document.body.appendChild(menu);
  let anchor = null;

  const openMenu = (btn) => {
    const a = state.address;
    const net = chainName(state.chain);
    menu.innerHTML = `
      <div class="whead">
        <small>Connected with ${esc(label(state.wallet))}${net ? ' · ' + esc(net) : ''}</small>
        <code>${esc(a)}</code>
        ${state.email ? `<small>Signed in as ${esc(state.email)}</small>` : ''}
      </div>
      <button type="button" role="menuitem" data-w="copy">Copy address</button>
      <a role="menuitem" href="https://etherscan.io/address/${esc(a)}" target="_blank" rel="noopener">View on Etherscan <small>↗</small></a>
      <a role="menuitem" href="#app-keys">Open console</a>
      <button type="button" role="menuitem" data-w="out">Sign out</button>`;
    anchor = btn;
    const r = btn.getBoundingClientRect();
    menu.classList.add('open');
    const pw = menu.offsetWidth, ph = menu.offsetHeight;
    if (window.innerWidth < 600) {
      menu.style.left = Math.round((window.innerWidth - pw) / 2) + 'px';
      menu.style.top = Math.min(r.bottom + 8, window.innerHeight - ph - 12) + 'px';
    } else {
      menu.style.left = Math.max(8, Math.min(r.right - pw, window.innerWidth - pw - 8)) + 'px';
      menu.style.top = r.bottom + 8 + 'px';
    }
    btn.setAttribute('aria-expanded', 'true');
    const first = menu.querySelector('[role=menuitem]');
    first && first.focus({ preventScroll: true });
  };
  const closeMenu = () => {
    menu.classList.remove('open');
    if (anchor) anchor.setAttribute('aria-expanded', 'false');
    anchor = null;
  };

  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-w]');
    if (!b) { if (e.target.closest('a')) closeMenu(); return; }
    if (b.dataset.w === 'copy') { T.copy(state.address, 'Address copied'); closeMenu(); }
    if (b.dataset.w === 'out') signOut();
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wallet]');
    if (b) {
      e.preventDefault();
      e.stopPropagation();
      const nav = b.closest('.nav');
      if (b.closest('.menu') && nav) { nav.classList.remove('open'); const mb = nav.querySelector('.menu-btn'); mb && mb.setAttribute('aria-expanded', 'false'); }
      if (location.protocol === 'file:') { T.toast(FILE_MSG); return; }
      if (state.authenticated && state.address) { if (menu.classList.contains('open') && anchor === b) closeMenu(); else openMenu(b); }
      else connect();
      return;
    }
    if (!menu.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('open')) { const a = anchor; closeMenu(); a && a.focus(); }
  });
  window.addEventListener('scroll', closeMenu, { passive: true });
  window.addEventListener('hashchange', closeMenu);
  window.addEventListener('resize', closeMenu);

  render();

  T.wallet = { connect, disconnect: signOut, get state() { return { ...state }; } };
})();
