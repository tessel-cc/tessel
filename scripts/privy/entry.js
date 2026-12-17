// Tessel Privy bridge: mounts Privy in a detached React root and exposes a
// tiny imperative API to the plain-JS site (assets/js/wallet.js).
//
//   start({ appId, config, onChange, onError }) -> api
//   api.sendCode(email)       email a 6-digit code (Privy sends it)
//   api.loginWithCode(code)   sign in with that code
//   api.login()               sign in with a wallet (Privy's wallet modal)
//   api.linkWallet()          add a wallet to a signed-in account
//   api.logout()
//   api.getAccessToken()      a short-lived Privy access token (JWT) for api.tessel.cc
//   onChange({ ready, authenticated, userId, email, address, wallet, chain })
import { createElement as h, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivyProvider, usePrivy, useWallets, useLoginWithEmail } from '@privy-io/react-auth';

function Bridge({ api, onChange }) {
  const privy = usePrivy();
  const { wallets, ready: walletsReady } = useWallets();
  const emailFlow = useLoginWithEmail();
  const ref = useRef(privy);
  const mail = useRef(emailFlow);
  ref.current = privy;
  mail.current = emailFlow;

  // keep the imperative API pointed at the latest hook values
  api.login = () => ref.current.login({ loginMethods: ['wallet'] });
  api.linkWallet = () => ref.current.linkWallet();
  api.logout = () => ref.current.logout();
  api.sendCode = (email) => mail.current.sendCode({ email });
  api.loginWithCode = (code) => mail.current.loginWithCode({ code });
  api.getAccessToken = () => ref.current.getAccessToken();

  const user = privy.user;
  const linked = user && user.wallet ? user.wallet : null;
  const live = wallets.find((w) => linked && w.address.toLowerCase() === linked.address.toLowerCase()) || null;
  const address = linked ? linked.address : null;
  const wallet = live ? live.walletClientType || live.connectorType || '' : linked ? linked.walletClientType || '' : '';
  const chain = live && live.chainId ? String(live.chainId) : '';
  const userId = user ? user.id : null;
  const email = user && user.email ? user.email.address : null;

  useEffect(() => {
    onChange({ ready: privy.ready && walletsReady, authenticated: privy.authenticated, userId, email, address, wallet, chain });
  }, [privy.ready, walletsReady, privy.authenticated, userId, email, address, wallet, chain]);
  return null;
}

export function start({ appId, config, onChange, onError }) {
  const host = document.createElement('div');
  host.setAttribute('data-wallet-root', '');
  document.body.appendChild(host);
  const api = { login() {}, linkWallet() {}, logout() {}, sendCode() {}, loginWithCode() {}, async getAccessToken() { return null; } };
  const root = createRoot(host, { onRecoverableError: (e) => onError && onError(e) });
  root.render(h(PrivyProvider, { appId, config }, h(Bridge, { api, onChange })));
  return api;
}
