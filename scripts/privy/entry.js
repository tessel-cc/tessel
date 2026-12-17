// Tessel wallet bridge: mounts Privy in a detached React root and exposes a
// tiny imperative API to the plain-JS site (assets/js/wallet.js).
import { createElement as h, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivyProvider, usePrivy, useWallets } from '@privy-io/react-auth';

function Bridge({ api, onChange }) {
  const privy = usePrivy();
  const { wallets, ready: walletsReady } = useWallets();
  const ref = useRef(privy);
  ref.current = privy;

  // keep the imperative API pointed at the latest hook values
  api.login = () => ref.current.login({ loginMethods: ['wallet'] });
  api.logout = () => ref.current.logout();

  const linked = privy.user && privy.user.wallet ? privy.user.wallet : null;
  const live = wallets.find((w) => linked && w.address.toLowerCase() === linked.address.toLowerCase()) || null;
  const address = linked ? linked.address : null;
  const wallet = live ? live.walletClientType || live.connectorType || '' : linked ? linked.walletClientType || '' : '';
  const chain = live && live.chainId ? String(live.chainId) : '';

  useEffect(() => {
    onChange({ ready: privy.ready && walletsReady, authenticated: privy.authenticated, address, wallet, chain });
  }, [privy.ready, walletsReady, privy.authenticated, address, wallet, chain]);
  return null;
}

export function start({ appId, config, onChange, onError }) {
  const host = document.createElement('div');
  host.setAttribute('data-wallet-root', '');
  document.body.appendChild(host);
  const api = { login() {}, logout() {} };
  const root = createRoot(host, { onRecoverableError: (e) => onError && onError(e) });
  root.render(h(PrivyProvider, { appId, config }, h(Bridge, { api, onChange })));
  return api;
}
