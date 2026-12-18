/* Tessel — live services.
   When the page runs inside Claude (published artifact), it uses:
     user   → who is signed in (the viewer's Claude account)
     db     → the console's data, private to each person (data/users/<id>/…)
     sample → real model responses for the Playground and Compare
   Opened anywhere else (tessel.cc), people sign in with Privy: an emailed
   code or a wallet (assets/js/wallet.js). Their console data is kept in this
   browser, under their Privy account, until the Tessel API is open.         */
(function () {
  'use strict';
  const T = (window.Tessel = window.Tessel || {});
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => { try { f(L); } catch (e) { console.error(e); } });

  const L = (T.live = {
    mode: 'pending',      // pending | live | local
    canWrite: true,
    me: null,             // { id, name, email, avatarUrl, color }
    db: null, user: null, sample: null,
    note: '',
    on(f) { listeners.add(f); if (L.mode !== 'pending') f(L); return () => listeners.delete(f); },
  });

  /* ---------------- local fallback store ---------------- */
  const mem = {};
  const ls = {
    get(k) { try { const v = localStorage.getItem(k); return v == null ? mem[k] ?? null : JSON.parse(v); } catch (e) { return mem[k] ?? null; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) {} },
  };
  // Each Privy account gets its own keys; with nobody signed in there is nothing to read.
  const ns = () => (L.me && L.me.id ? 'tessel.u.' + L.me.id + '.' : null);
  const local = {
    async account() { return ns() ? ls.get(ns() + 'acct') : null; },
    async saveAccount(a) { if (ns()) ls.set(ns() + 'acct', a); },
    async deleteAccount() { if (!ns()) return; ls.del(ns() + 'acct'); ['keys', 'activity', 'ledger', 'team', 'nodes'].forEach((n) => ls.del(ns() + 'list.' + n)); },
    async list(name) { return ns() ? (ls.get(ns() + 'list.' + name) || []).slice().sort((a, b) => (b.created || 0) - (a.created || 0)) : []; },
    async put(name, id, obj) { if (!ns()) return; const k = ns() + 'list.' + name; const arr = (ls.get(k) || []).filter((x) => x.id !== id); arr.push({ ...obj, id }); ls.set(k, arr); },
    async del(name, id) { if (!ns()) return; const k = ns() + 'list.' + name; ls.set(k, (ls.get(k) || []).filter((x) => x.id !== id)); },
  };

  /* ---------------- db store (private per person) ---------------- */
  const withTimeout = (p, ms = 10000) => Promise.race([p, sleep(ms).then(() => { throw { code: 'timeout', message: 'The data could not be reached yet.' }; })]);
  const remote = {
    acct() { return L.db.doc('data/users/' + L.me.id + '/account'); },
    async account() { const s = await withTimeout(remote.acct().get()); return s.exists ? { ...s.data() } : null; },
    async saveAccount(a) { await remote.acct().set(JSON.parse(JSON.stringify(a))); },
    async deleteAccount() {
      for (const n of ['keys', 'activity', 'ledger', 'team', 'nodes']) {
        const snap = await remote.acct().collection(n).get();
        for (const d of snap.docs) await remote.acct().collection(n).doc(d.id).delete();
      }
      await remote.acct().delete();
    },
    async list(name) {
      const snap = await withTimeout(remote.acct().collection(name).get());
      return snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (b.created || 0) - (a.created || 0));
    },
    async put(name, id, obj) { await remote.acct().collection(name).doc(id).set(JSON.parse(JSON.stringify(obj))); },
    async del(name, id) { await remote.acct().collection(name).doc(id).delete(); },
  };

  /* The store used by the console. Every write falls back to the local store
     if the platform refuses it (for example a view-only share).            */
  const guard = (fn) => async (...a) => {
    if (L.mode !== 'live' || !L.canWrite) return local[fn](...a);
    try { return await remote[fn](...a); }
    catch (e) {
      if (/^(put|del|saveAccount|deleteAccount)$/.test(fn) && e && (e.code === 'invalid_argument' || e.code === 'not_granted' || e.code === 'revoked')) {
        L.canWrite = false;
        L.note = 'You can view this page but not save to it, so your console is kept in this browser only.';
        emit();
        return local[fn](...a);
      }
      throw e;
    }
  };
  T.store = {
    account: guard('account'), saveAccount: guard('saveAccount'), deleteAccount: guard('deleteAccount'),
    list: guard('list'), put: guard('put'), del: guard('del'),
  };

  /* ---------------- auth (who is signed in to Tessel) ---------------- */
  const auth = (T.auth = {
    account: null,
    ready: null,
    signedIn() { return L.mode === 'live' ? !!auth.account && !ls.get('tessel.signedout') : !!(auth.account && L.me && L.me.id); },
    async load() {
      try { auth.account = await T.store.account(); }
      catch (e) { auth.account = null; L.note = 'Your console data could not be reached yet. Try again in a moment.'; }
      emit();
      return auth.account;
    },
    async signIn(extra = {}) {
      ls.del('tessel.signedout');
      let a = auth.account;
      if (!a) {
        a = {
          created: Date.now(),
          email: extra.email || (L.me && L.me.email) || '',
          wallet: extra.wallet || (L.me && L.me.wallet) || '',
          via: extra.via || (L.mode === 'live' ? 'claude' : 'email'),
          org: extra.org || 'Personal',
          settings: { routing: 'price', fallbacks: [], maxPrice: '', dataPolicy: 'strict', notify: true },
        };
        await T.store.saveAccount(a);
      }
      auth.account = a;
      emit();
      return a;
    },
    async signOut() {
      if (L.mode === 'live') { ls.set('tessel.signedout', 1); emit(); return; }
      try { if (T.privy) await T.privy.logout(); } catch (e) { /* already signed out */ }
      await auth.fromPrivy({ authenticated: false });
    },
    /* Privy said who is signed in (wallet.js calls this on every change). */
    async fromPrivy(s) {
      if (L.mode !== 'local') return; // in Claude the Claude account is used; while starting, start() asks Privy itself
      const id = s && s.authenticated ? s.userId : null;
      const short = (x) => (x ? x.slice(0, 6) + '…' + x.slice(-4) : '');
      if (!id) {
        if (!L.me && !auth.account) return;
        L.me = null; auth.account = null; emit(); return;
      }
      const me = { id, email: s.email || '', wallet: s.address || '', name: s.email || short(s.address) || 'You' };
      const same = L.me && L.me.id === id;
      L.me = me;
      if (!same) auth.account = await T.store.account();
      if (!auth.account) await auth.signIn({ email: me.email, wallet: me.wallet, via: s.email ? 'email' : 'wallet' });
      else if ((me.email && auth.account.email !== me.email) || (me.wallet && auth.account.wallet !== me.wallet)) await auth.update({ email: me.email || auth.account.email, wallet: me.wallet || auth.account.wallet });
      else emit();
    },
    /* resolves true once someone is signed in, false after ms */
    wait(ms = 20000) {
      return new Promise((res) => {
        if (auth.signedIn()) return res(true);
        const t = setTimeout(() => { off(); res(false); }, ms);
        const off = L.on(() => { if (auth.signedIn()) { clearTimeout(t); off(); res(true); } });
      });
    },
    async update(patch) {
      const a = { ...(auth.account || {}), ...patch };
      await T.store.saveAccount(a);
      auth.account = a;
      emit();
      return a;
    },
    async destroy() { await T.store.deleteAccount(); auth.account = null; if (L.mode === 'local') { await auth.signOut(); return; } emit(); },
    displayName() { return (L.me && L.me.name) || (auth.account && auth.account.email) || 'You'; },
    displayEmail() { return (auth.account && auth.account.email) || (L.me && L.me.email) || ''; },
  });

  /* ---------------- ask a model (Playground / Compare) ---------------- */
  T.ask = async (input, opts = {}) => {
    if (!L.sample) throw { code: 'unavailable', message: 'Model replies come from the Tessel API with your own provider keys. Sign in and add a key on the API keys page.' };
    return L.sample(input, { cache: false, ...opts });
  };

  /* ---------------- detect the runtime ---------------- */
  const getUse = async () => {
    for (let i = 0; i < 25; i++) {
      if (window.claude && typeof window.claude.use === 'function') return window.claude.use.bind(window.claude);
      await sleep(i < 5 ? 40 : 120);
    }
    return null;
  };
  const start = async () => {
    const use = await getUse();
    if (use) {
      const safe = (n) => Promise.resolve(use(n)).catch(() => null);
      const [user, db, sample] = await Promise.all([safe('user'), safe('db'), safe('sample')]);
      L.user = user; L.db = db; L.sample = sample;
      if (user) {
        try { L.me = await user.me(); } catch (e) { L.me = null; }
      }
      if (db && L.me && L.me.id) {
        L.mode = 'live';
        try { const c = await user.can('data.write'); if (c === false) { /* own subtree follows its own rule; try writes and fall back */ } } catch (e) {}
      } else {
        L.mode = 'local';
        if (!(L.me && L.me.id)) L.note = 'Sign in to Claude to keep your console between visits.';
      }
    } else {
      L.mode = 'local';
      L.note = '';
      // someone who signed in before gets their Privy session back
      if (T.privy && T.privy.remembered()) {
        const st = await T.privy.restore(9000);
        if (st && st.authenticated) { await auth.fromPrivy(st); return; }
      }
    }
    await auth.load();
  };
  auth.ready = start();
})();
