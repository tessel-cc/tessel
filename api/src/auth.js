// Who is calling: a Tessel API key (tsl_…) or a Privy session token from the
// console on tessel.cc. API keys are stored only as SHA-256 hashes.

import { HttpError, sha256Hex, b64urlDecode, fromUtf8, utf8, nowIso, isLoopback } from './util.js';

const JWKS = { keys: null, at: 0 };

async function jwks(env, fresh = false) {
  if (!fresh && JWKS.keys && Date.now() - JWKS.at < 3600e3) return JWKS.keys;
  const url = isLoopback(env.PRIVY_JWKS_URL)
    ? env.PRIVY_JWKS_URL // test suite only
    : `https://auth.privy.io/api/v1/apps/${encodeURIComponent(env.PRIVY_APP_ID)}/jwks.json`;
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new HttpError(503, 'Sign-in keys could not be loaded. Try again in a minute.', 'auth_unavailable');
  const d = await r.json();
  JWKS.keys = Array.isArray(d.keys) ? d.keys : [];
  JWKS.at = Date.now();
  return JWKS.keys;
}

// Verifies a Privy access token (ES256 JWT) and returns the user id (did:privy:…).
export async function verifyPrivy(token, env) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = JSON.parse(fromUtf8(b64urlDecode(parts[0])));
    payload = JSON.parse(fromUtf8(b64urlDecode(parts[1])));
  } catch {
    return null;
  }
  if (!header || header.alg !== 'ES256' || !header.kid) return null;
  let jwk = (await jwks(env)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await jwks(env, true)).find((k) => k.kid === header.kid); // keys rotated
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256') return null;
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  let sig;
  try {
    sig = b64urlDecode(parts[2]);
  } catch {
    return null;
  }
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, utf8(parts[0] + '.' + parts[1]));
  if (!ok) return null;
  const now = Date.now() / 1000;
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (payload.iss !== 'privy.io' || !aud.includes(env.PRIVY_APP_ID)) return null;
  if (typeof payload.exp !== 'number' || payload.exp < now - 30) return null;
  if (typeof payload.nbf === 'number' && payload.nbf > now + 30) return null;
  if (typeof payload.sub !== 'string' || !/^did:privy:[A-Za-z0-9_-]{6,80}$/.test(payload.sub)) return null;
  return payload.sub;
}

// The key comes as "Authorization: Bearer <key>" (OpenAI, the console), or the
// way the Anthropic and Gemini SDKs send it: "x-api-key", "x-goog-api-key" or
// "?key=". Console sign-ins only ever use the Authorization header.
function credential(req) {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get('authorization') || '');
  if (m) return { token: m[1], how: 'bearer' };
  const other = (req.headers.get('x-api-key') || req.headers.get('x-goog-api-key') || new URL(req.url).searchParams.get('key') || '').trim();
  if (/^tsl_[0-9A-Za-z]{20,80}$/.test(other)) return { token: other, how: 'api-key' };
  throw new HttpError(401, 'Missing API key. Send it as "Authorization: Bearer <key>" (or "x-api-key" for the Anthropic protocol, "x-goog-api-key" for Gemini). Create a key in the console at https://tessel.cc/#app-keys.', 'missing_api_key');
}

// mode: 'any' (API key or session) or 'session' (console only)
export async function authenticate(req, env, mode = 'any') {
  const { token, how } = credential(req);
  if (token.startsWith('tsl_')) {
    if (mode === 'session') throw new HttpError(403, 'This needs your Tessel sign-in, not an API key. Use the console at https://tessel.cc/#app-keys.', 'session_required');
    const row = await env.DB.prepare('SELECT id, user_id FROM api_keys WHERE hash = ? AND revoked_at IS NULL').bind(await sha256Hex(token)).first();
    if (!row) throw new HttpError(401, 'This API key is not valid or was revoked.', 'invalid_api_key');
    return { userId: row.user_id, keyId: row.id };
  }
  if (how !== 'bearer') throw new HttpError(401, 'This API key is not valid.', 'invalid_api_key');
  const sub = await verifyPrivy(token, env);
  if (!sub) throw new HttpError(401, 'Your sign-in is not valid or has expired. Sign in again at https://tessel.cc/#signin.', 'invalid_session');
  return { userId: sub, keyId: null };
}

export async function ensureUser(env, userId) {
  await env.DB.prepare('INSERT OR IGNORE INTO users (id, created_at) VALUES (?, ?)').bind(userId, nowIso()).run();
}
