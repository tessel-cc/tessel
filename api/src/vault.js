// Provider keys are sealed with AES-256-GCM before they are stored.
// The 32-byte master key lives only in the Worker secret TESSEL_MASTER_KEY.
// The user id and provider id are bound in as associated data, so a sealed
// key copied to another user or provider no longer opens.

import { HttpError, b64encode, b64decode, utf8, fromUtf8 } from './util.js';

let cached = { raw: null, key: null };

async function masterKey(env) {
  const raw = env.TESSEL_MASTER_KEY;
  if (!raw) throw new HttpError(503, 'Provider keys are not available yet: the server has no encryption key.', 'not_configured');
  if (cached.raw === raw) return cached.key;
  let bytes;
  try {
    bytes = b64decode(raw.trim());
  } catch {
    bytes = new Uint8Array(0);
  }
  if (bytes.length !== 32) throw new HttpError(503, 'Provider keys are not available: the server encryption key is not 32 bytes.', 'not_configured');
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  cached = { raw, key };
  return key;
}

const aad = (userId, providerId) => utf8(`tessel-provider-key|${userId}|${providerId}`);

export async function seal(env, userId, providerId, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(userId, providerId) }, await masterKey(env), utf8(secret)));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return 'v1.' + b64encode(out);
}

export async function unseal(env, userId, providerId, sealed) {
  if (!String(sealed).startsWith('v1.')) throw new HttpError(500, 'A stored provider key has an unknown format.', 'vault_error');
  const all = b64decode(sealed.slice(3));
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: aad(userId, providerId) }, await masterKey(env), all.subarray(12));
    return fromUtf8(new Uint8Array(pt));
  } catch {
    throw new HttpError(500, 'A stored provider key could not be opened. Remove it and add it again in the console.', 'vault_error');
  }
}

// What a provider key must look like before it is stored.
export function checkSecret(secret) {
  if (typeof secret !== 'string') return 'Send the key as a string in "key".';
  const s = secret.trim();
  if (s.length < 8 || s.length > 1000) return 'That does not look like an API key: it should be 8 to 1000 characters.';
  if (/[\s\u0000-\u001f\u007f]/.test(s)) return 'An API key cannot contain spaces or control characters.';
  return null;
}

export const hint = (s) => '…' + s.trim().slice(-4);
