/* Tessel — live services.
   When the page runs inside Claude (published artifact), it uses:
     user   → who is signed in (the viewer's Claude account)
     db     → the console's data, private to each person (data/users/<id>/…)
     sample → real model responses for the Playground and Compare
   Opened anywhere else, it falls back to a local preview that keeps data in
   this browser only.                                                        */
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
  const local = {
    async account() { return ls.get('tessel.acct'); },
    async saveAccount(a) { ls.set('tessel.acct', a); },
    async deleteAccount() { ls.del('tessel.acct'); ['keys', 'activity', 'ledger', 'team', 'nodes'].forEach((n) => ls.del('tessel.list.' + n)); },
    async list(name) { return (ls.get('tessel.list.' + name) || []).slice().sort((a, b) => (b.created || 0) - (a.created || 0)); },
    async put(name, id, obj) { const arr = (ls.get('tessel.list.' + name) || []).filter((x) => x.id !== id); arr.push({ ...obj, id }); ls.set('tessel.list.' + name, arr); },
    async del(name, id) { ls.set('tessel.list.' + name, (ls.get('tessel.list.' + name) || []).filter((x) => x.id !== id)); },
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
    signedIn() { return !!auth.account && !ls.get('tessel.signedout'); },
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
          via: extra.via || (L.mode === 'live' ? 'claude' : 'email'),
          org: extra.org || 'Personal',
          settings: { routing: 'price', fallbacks: [], maxPrice: '', dataPolicy: 'strict', notify: true },
        };
        await T.store.saveAccount(a);
        // every new account starts with trial credits
        await T.store.put('ledger', 'trial', { created: Date.now(), amount: 5, kind: 'Trial credits', note: 'Welcome to Tessel' });
      }
      auth.account = a;
      emit();
      return a;
    },
    signOut() { ls.set('tessel.signedout', 1); emit(); },
    async update(patch) {
      const a = { ...(auth.account || {}), ...patch };
      await T.store.saveAccount(a);
      auth.account = a;
      emit();
      return a;
    },
    async destroy() { await T.store.deleteAccount(); auth.account = null; emit(); },
    displayName() { return (L.me && L.me.name) || (auth.account && auth.account.email) || 'You'; },
    displayEmail() { return (auth.account && auth.account.email) || (L.me && L.me.email) || ''; },
  });

  /* ---------------- ask a model (Playground / Compare) ---------------- */
  T.ask = async (input, opts = {}) => {
    if (!L.sample) throw { code: 'unavailable', message: 'Model replies are not connected on this preview site yet.' };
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
      L.note = 'Local preview: your console is kept in this browser only.';
    }
    await auth.load();
  };
  auth.ready = start();
})();
