/* Tessel — Connect wallet (Privy)
   The Privy SDK is bundled in assets/vendor/privy/ and is loaded only when a
   visitor clicks "Connect wallet", or on page load if they connected before.
   Login is wallet-only: the visitor picks a wallet, connects and signs a short
   message, and Privy keeps the session. Nothing here touches the site's own
   sign-in or data. */
(() => {
  const T = window.Tessel;
  const APP_ID = 'cmxrywruv009a0glbl8piznpc';
  const SRC = 'assets/vendor/privy/tessel-privy.js';
  const KEY = 'tessel.wallet';

  let api = null;
  let loading = null;
  let pending = false; // open the Privy modal as soon as it is ready
  let seen = false;    // first ready state seen (no toast for a restored session)
  let state = { ready: false, authenticated: false, address: null, wallet: '', chain: '' };

  const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NAMES = { metamask: 'MetaMask', coinbase_wallet: 'Coinbase Wallet', base_account: 'Base Account', rainbow: 'Rainbow', phantom: 'Phantom', zerion: 'Zerion', okx_wallet: 'OKX Wallet', wallet_connect: 'WalletConnect', wallet_connect_v2: 'WalletConnect', uniswap: 'Uniswap Wallet', cryptocom: 'Crypto.com', injected: 'Browser wallet', unknown: 'Wallet' };
  const CHAINS = { 'eip155:1': 'Ethereum', 'eip155:8453': 'Base', 'eip155:10': 'Optimism', 'eip155:42161': 'Arbitrum', 'eip155:137': 'Polygon', 'eip155:56': 'BNB Chain', 'eip155:11155111': 'Sepolia' };
  const label = (w) => NAMES[w] || (w ? w.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Wallet');
  const chainName = (c) => CHAINS[c] || (c ? 'Chain ' + c.replace(/^eip155:/, '') : '');

  // the brand mark, with its colours written in, for the Privy modal header
  const logo = () => 'data:image/svg+xml;utf8,' + encodeURIComponent(
    T.MARK.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="44" ')
      .replace('fill="currentColor"', 'fill="#1b1a16"').replace(/class="acc"/g, 'fill="#2f6b4a"')
  );

  const config = () => ({
    loginMethods: ['wallet'],
    appearance: {
      theme: '#faf8f3',
      accentColor: '#2f6b4a',
      logo: logo(),
      landingHeader: 'Connect a wallet',
      loginMessage: 'Pick a wallet to connect to Tessel.',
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
    pending = false;
    render();
    T.toast(why);
  };

  const load = () => {
    if (loading) return loading;
    if (location.protocol === 'file:') return Promise.reject(new Error('file'));
    render();
    loading = import(new URL(SRC, document.baseURI).href)
      .then((m) => {
        api = m.start({
          appId: APP_ID,
          config: config(),
          onChange: (s) => {
            const was = state.authenticated;
            state = s;
            if (s.authenticated) localStorage.setItem(KEY, '1');
            else if (s.ready) localStorage.removeItem(KEY);
            if (s.ready && pending) { pending = false; api.login(); }
            if (!was && s.authenticated && s.address && s.ready && seen) T.toast('Wallet connected: ' + short(s.address));
            seen = s.ready || seen;
            render();
          },
          onError: () => {},
        });
        return api;
      });
    loading.catch(() => fail('The wallet module could not load here. Open tessel.cc to connect a wallet.'));
    return loading;
  };
  const connect = () => {
    if (state.ready && api) { api.login(); return; }
    pending = true;
    load().catch(() => {});
    render();
    // if Privy never answers (blocked network, wrong origin), give the button back
    setTimeout(() => { if (pending && !state.ready) fail('Wallet sign-in is taking too long. Check your connection and try again.'); }, 20000);
  };

  const disconnect = async () => {
    closeMenu();
    try { await api.logout(); } catch (e) { /* already gone */ }
    localStorage.removeItem(KEY);
    T.toast('Wallet disconnected');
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
      </div>
      <button type="button" role="menuitem" data-w="copy">Copy address</button>
      <a role="menuitem" href="https://etherscan.io/address/${esc(a)}" target="_blank" rel="noopener">View on Etherscan <small>↗</small></a>
      <button type="button" role="menuitem" data-w="out">Disconnect</button>`;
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
    if (b.dataset.w === 'out') disconnect();
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wallet]');
    if (b) {
      e.preventDefault();
      e.stopPropagation();
      const nav = b.closest('.nav');
      if (b.closest('.menu') && nav) { nav.classList.remove('open'); const mb = nav.querySelector('.menu-btn'); mb && mb.setAttribute('aria-expanded', 'false'); }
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

  // a visitor who connected before gets their session back without a click
  if (localStorage.getItem(KEY) && location.protocol !== 'file:') {
    const go = () => load().catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2500 }); else setTimeout(go, 1200);
  }

  T.wallet = { connect, disconnect, get state() { return { ...state }; } };
})();
