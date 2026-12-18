// POST /v1beta/models/{model}:generateContent and :streamGenerateContent: the
// Gemini protocol.
//
// The request is translated to OpenAI Chat Completions, routed like any other
// (chat.js), and the reply is translated back. Streaming answers use
// server-sent events (?alt=sse, as the Google SDKs ask for); without it the
// whole reply comes back as a one-item JSON array. Text, images, function
// declarations, calls and responses are carried over. Gemini-only options
// (safety settings, cached content, thinking) are not sent on.

import { HttpError, readJson, randomId } from './util.js';
import { chatCompletions } from './chat.js';

const MAX_BODY = 4 * 1048576;

const FINISH = { stop: 'STOP', length: 'MAX_TOKENS', tool_calls: 'STOP', function_call: 'STOP', content_filter: 'SAFETY' };

function parseArgs(s) {
  try {
    const v = JSON.parse(s || '{}');
    return v && typeof v === 'object' ? v : { value: v };
  } catch {
    return { raw: String(s || '') };
  }
}

const textParts = (parts) => (Array.isArray(parts) ? parts.filter((p) => p && typeof p.text === 'string').map((p) => p.text).join('\n') : '');

// Gemini request -> OpenAI request
export function toOpenAI(g, model, stream) {
  if (!g || typeof g !== 'object' || Array.isArray(g)) throw new HttpError(400, 'The request body must be a JSON object.', 'invalid_body');
  if (!Array.isArray(g.contents) || !g.contents.length) throw new HttpError(400, 'Set "contents" to a non-empty array.', 'missing_contents');

  const messages = [];
  const sys = g.systemInstruction || g.system_instruction;
  const sysText = sys ? (typeof sys === 'string' ? sys : textParts(sys.parts)) : '';
  if (sysText) messages.push({ role: 'system', content: sysText });

  // Gemini matches a function response to its call by name: give each call an
  // id, and hand the ids back out in order.
  const pending = new Map(); // name -> [ids]
  let n = 0;
  for (const c of g.contents) {
    const parts = Array.isArray(c && c.parts) ? c.parts : [];
    if (c.role === 'model') {
      const text = parts.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('');
      const calls = parts.filter((p) => p.functionCall).map((p) => {
        const id = 'call_' + ++n;
        const name = p.functionCall.name;
        pending.set(name, [...(pending.get(name) || []), id]);
        return { id, type: 'function', function: { name, arguments: JSON.stringify(p.functionCall.args || {}) } };
      });
      messages.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
      continue;
    }
    const out = [];
    for (const p of parts) {
      if (p.functionResponse) {
        const name = p.functionResponse.name;
        const ids = pending.get(name) || [];
        const id = ids.shift() || 'call_' + ++n;
        pending.set(name, ids);
        messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify(p.functionResponse.response ?? {}) });
      } else if (typeof p.text === 'string') out.push({ type: 'text', text: p.text });
      else if (p.inlineData || p.inline_data) {
        const d = p.inlineData || p.inline_data;
        out.push({ type: 'image_url', image_url: { url: `data:${d.mimeType || d.mime_type || 'image/png'};base64,${d.data}` } });
      } else if (p.fileData || p.file_data) {
        const d = p.fileData || p.file_data;
        out.push({ type: 'image_url', image_url: { url: d.fileUri || d.file_uri } });
      }
    }
    if (out.length) messages.push({ role: 'user', content: out.every((p) => p.type === 'text') ? out.map((p) => p.text).join('\n') : out });
  }

  const o = { model, messages };
  const cfg = g.generationConfig || g.generation_config || {};
  if (cfg.temperature != null) o.temperature = cfg.temperature;
  if (cfg.topP != null) o.top_p = cfg.topP;
  const max = cfg.maxOutputTokens ?? cfg.max_output_tokens;
  if (max != null) o.max_tokens = max;
  const stop = cfg.stopSequences || cfg.stop_sequences;
  if (Array.isArray(stop) && stop.length) o.stop = stop.slice(0, 4);
  if (cfg.seed != null) o.seed = cfg.seed;
  if (cfg.responseMimeType === 'application/json') o.response_format = { type: 'json_object' };
  if (stream) o.stream = true;

  const decls = (Array.isArray(g.tools) ? g.tools : []).flatMap((t) => t.functionDeclarations || t.function_declarations || []);
  if (decls.length) {
    o.tools = decls.map((d) => ({ type: 'function', function: { name: d.name, description: d.description || '', parameters: d.parameters || d.parametersJsonSchema || { type: 'object', properties: {} } } }));
    const fc = (g.toolConfig || g.tool_config || {}).functionCallingConfig || {};
    if (fc.mode === 'NONE') o.tool_choice = 'none';
    else if (fc.mode === 'ANY') o.tool_choice = Array.isArray(fc.allowedFunctionNames) && fc.allowedFunctionNames.length === 1 ? { type: 'function', function: { name: fc.allowedFunctionNames[0] } } : 'required';
    else if (fc.mode === 'AUTO') o.tool_choice = 'auto';
  }
  return o;
}

const usageMeta = (u) =>
  u ? { promptTokenCount: Number(u.prompt_tokens) || 0, candidatesTokenCount: Number(u.completion_tokens) || 0, totalTokenCount: (Number(u.prompt_tokens) || 0) + (Number(u.completion_tokens) || 0),
    ...(u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens ? { cachedContentTokenCount: Number(u.prompt_tokens_details.cached_tokens) } : {}) } : undefined;

// OpenAI reply -> Gemini reply
export function fromOpenAI(d, model) {
  const ch = (d.choices && d.choices[0]) || {};
  const msg = ch.message || {};
  const parts = [];
  if (msg.content) parts.push({ text: typeof msg.content === 'string' ? msg.content : '' });
  for (const c of msg.tool_calls || []) parts.push({ functionCall: { name: c.function && c.function.name, args: parseArgs(c.function && c.function.arguments) } });
  return {
    candidates: [{ content: { role: 'model', parts }, finishReason: FINISH[ch.finish_reason] || 'STOP', index: 0 }],
    usageMetadata: usageMeta(d.usage),
    modelVersion: model,
    responseId: String(d.id || randomId('', 20)),
    ...(d.tessel ? { tessel: d.tessel } : {}),
  };
}

// OpenAI SSE -> Gemini SSE. Text goes out as it comes; a function call goes
// out whole, once its arguments are complete.
export function streamFromOpenAI(body, model, rid) {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let buf = '';
  const calls = new Map(); // index -> { name, args }
  let finish = null;
  let usage = null;
  let ended = false;
  const send = (c, obj) => c.enqueue(enc.encode(`data: ${JSON.stringify({ ...obj, modelVersion: model, responseId: rid })}\r\n\r\n`));
  const end = (c) => {
    if (ended) return;
    ended = true;
    const parts = [...calls.values()].map((t) => ({ functionCall: { name: t.name, args: parseArgs(t.args) } }));
    send(c, { candidates: [{ content: { role: 'model', parts: parts.length ? parts : [{ text: '' }] }, finishReason: FINISH[finish] || 'STOP', index: 0 }], usageMetadata: usageMeta(usage) });
  };
  const chunk = (c, d) => {
    if (d.usage && typeof d.usage === 'object') usage = d.usage;
    const ch = d.choices && d.choices[0];
    if (!ch) return;
    const delta = ch.delta || {};
    if (typeof delta.content === 'string' && delta.content) send(c, { candidates: [{ content: { role: 'model', parts: [{ text: delta.content }] }, index: 0 }] });
    for (const t of delta.tool_calls || []) {
      const k = t.index ?? 0;
      const cur = calls.get(k) || { name: '', args: '' };
      if (t.function && t.function.name) cur.name = t.function.name;
      if (t.function && t.function.arguments) cur.args += t.function.arguments;
      calls.set(k, cur);
    }
    if (ch.finish_reason) finish = ch.finish_reason;
  };
  const lines = (c, text) => {
    buf += text;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const v = line.slice(5).trim();
      if (v === '[DONE]') {
        end(c);
        continue;
      }
      try {
        chunk(c, JSON.parse(v));
      } catch {}
    }
  };
  return body.pipeThrough(
    new TransformStream({
      transform(bytes, c) {
        lines(c, dec.decode(bytes, { stream: true }));
      },
      flush(c) {
        lines(c, dec.decode() + '\n');
        end(c);
      },
    }),
  );
}

export async function geminiGenerate(req, env, ctx, who, model, method, url) {
  const g = await readJson(req, MAX_BODY);
  const stream = method === 'streamGenerateContent';
  const body = toOpenAI(g, model, stream);
  const res = await chatCompletions(req, env, ctx, who, { body, protocol: 'gemini' });
  const headers = new Headers(res.headers);
  const served = res.headers.get('x-tessel-model') || model;
  if (!stream) {
    const d = await readReply(res);
    headers.set('content-type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(fromOpenAI(d, served)), { status: 200, headers });
  }
  const rid = res.headers.get('x-tessel-receipt') || randomId('req_', 24);
  if (url.searchParams.get('alt') === 'sse') {
    headers.set('content-type', 'text/event-stream; charset=utf-8');
    return new Response(streamFromOpenAI(res.body, served, rid), { status: 200, headers });
  }
  // no alt=sse: collect the stream, answer with a JSON array
  const text = await new Response(streamFromOpenAI(res.body, served, rid)).text();
  const items = text.split(/\r?\n\r?\n/).map((x) => x.trim()).filter((x) => x.startsWith('data:')).map((x) => JSON.parse(x.slice(5)));
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(items), { status: 200, headers });
}

export async function readReply(res) {
  try {
    return JSON.parse(await res.text());
  } catch {
    throw new HttpError(502, "The provider's reply could not be read.", 'bad_provider_reply');
  }
}

const STATUS = { 400: 'INVALID_ARGUMENT', 401: 'UNAUTHENTICATED', 403: 'PERMISSION_DENIED', 404: 'NOT_FOUND', 409: 'ABORTED', 413: 'INVALID_ARGUMENT', 429: 'RESOURCE_EXHAUSTED', 499: 'CANCELLED', 500: 'INTERNAL', 501: 'UNIMPLEMENTED', 502: 'UNAVAILABLE', 503: 'UNAVAILABLE', 504: 'DEADLINE_EXCEEDED' };

export function geminiError(status, message, extra) {
  return { error: { code: status, message, status: STATUS[status] || (status >= 500 ? 'INTERNAL' : 'INVALID_ARGUMENT'), ...(extra ? { details: [{ '@type': 'type.googleapis.com/tessel.ErrorInfo', ...extra }] } : {}) } };
}
