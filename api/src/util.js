// Small helpers shared by the gateway: responses, errors, ids, encodings.

export const VERSION = '0.1.0';

export class HttpError extends Error {
  constructor(status, message, code = null, extra = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const TYPES = { 400: 'invalid_request_error', 401: 'authentication_error', 403: 'permission_error', 404: 'not_found_error', 409: 'invalid_request_error', 413: 'invalid_request_error', 429: 'rate_limit_error' };

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

// Errors use the OpenAI shape, so existing SDKs show them as they are.
export function errorResponse(status, message, code = null, extra = null, headers = {}) {
  const type = TYPES[status] || (status >= 500 ? 'api_error' : 'invalid_request_error');
  return json({ error: { message, type, code, ...(extra || {}) } }, status, headers);
}

// Times are always UTC, ISO 8601, without milliseconds.
export const nowIso = (ms = Date.now()) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export function randomString(n) {
  // rejection sampling keeps every character equally likely
  let out = '';
  while (out.length < n) {
    for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) {
      if (b < 248 && out.length < n) out += B62[b % 62];
    }
  }
  return out;
}
export const randomId = (prefix, n = 20) => prefix + randomString(n);

const enc = new TextEncoder();
export const utf8 = (s) => enc.encode(s);
export const fromUtf8 = (b) => new TextDecoder().decode(b);

export async function sha256Hex(s) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(s)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function b64encode(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64decode(str) {
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
export function b64urlDecode(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  return b64decode(s + '='.repeat((4 - (s.length % 4)) % 4));
}

export async function readJson(req, maxBytes) {
  const declared = Number(req.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new HttpError(413, `The request body is larger than ${Math.round(maxBytes / 1048576)} MB.`, 'body_too_large');
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) throw new HttpError(413, `The request body is larger than ${Math.round(maxBytes / 1048576)} MB.`, 'body_too_large');
  if (!buf.byteLength) return null;
  try {
    return JSON.parse(fromUtf8(new Uint8Array(buf)));
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON.', 'invalid_json');
  }
}

export const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);

// Only loopback URLs are accepted for test-only settings, so a stray
// variable in production can never send keys or trust to another host.
export const isLoopback = (u) => /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(String(u || ''));
