// POST /v1/messages: the Anthropic Messages protocol.
//
// The request is translated to OpenAI Chat Completions, routed like any other
// (chat.js), and the reply is translated back, streamed or not. Text, images,
// tools and tool results are carried over. Extended thinking and Anthropic-only
// options (top_k, metadata, cache_control) are not sent on.

import { HttpError, readJson, randomId } from './util.js';
import { chatCompletions } from './chat.js';
import { readReply } from './gemini.js';

const MAX_BODY = 4 * 1048576;

const STOP = { stop: 'end_turn', length: 'max_tokens', tool_calls: 'tool_use', function_call: 'tool_use', content_filter: 'refusal' };
const stopReason = (f) => (f ? STOP[f] || 'end_turn' : null);

const textOf = (content) =>
  typeof content === 'string' ? content : Array.isArray(content) ? content.filter((b) => b && b.type === 'text').map((b) => b.text || '').join('\n') : '';

function imagePart(b) {
  const src = b.source || {};
  if (src.type === 'base64' && src.data) return { type: 'image_url', image_url: { url: `data:${src.media_type || 'image/png'};base64,${src.data}` } };
  if (src.type === 'url' && src.url) return { type: 'image_url', image_url: { url: src.url } };
  throw new HttpError(400, 'An image block needs a base64 or url source.', 'invalid_image');
}

// Anthropic request -> OpenAI request
export function toOpenAI(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) throw new HttpError(400, 'The request body must be a JSON object.', 'invalid_body');
  if (typeof a.model !== 'string' || !a.model.trim()) throw new HttpError(400, 'Set "model", for example "zai/glm-5.3". GET /v1/models lists every model.', 'missing_model');
  if (!Array.isArray(a.messages) || !a.messages.length) throw new HttpError(400, 'Set "messages" to a non-empty array.', 'missing_messages');
  if (!(Number(a.max_tokens) > 0)) throw new HttpError(400, 'Set "max_tokens", as the Anthropic protocol requires.', 'missing_max_tokens');

  const messages = [];
  const system = textOf(a.system);
  if (system) messages.push({ role: 'system', content: system });

  for (const m of a.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) throw new HttpError(400, 'Each message needs a role of "user" or "assistant".', 'invalid_message');
    if (typeof m.content === 'string') {
      messages.push({ role: m.role, content: m.content });
      continue;
    }
    if (!Array.isArray(m.content)) throw new HttpError(400, 'Message content must be a string or an array of blocks.', 'invalid_message');
    if (m.role === 'assistant') {
      const text = m.content.filter((b) => b.type === 'text').map((b) => b.text || '').join('');
      const calls = m.content.filter((b) => b.type === 'tool_use').map((b) => ({
        id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) },
      }));
      messages.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
      continue;
    }
    // user: tool results become "tool" messages, the rest one user message
    const parts = [];
    for (const b of m.content) {
      if (!b) continue;
      if (b.type === 'tool_result') {
        const c = typeof b.content === 'string' ? b.content : textOf(b.content);
        messages.push({ role: 'tool', tool_call_id: b.tool_use_id, content: (b.is_error ? 'Error: ' : '') + c });
      } else if (b.type === 'text') parts.push({ type: 'text', text: b.text || '' });
      else if (b.type === 'image') parts.push(imagePart(b));
      else if (b.type === 'document') throw new HttpError(400, 'Document blocks are not supported. Send the text instead.', 'unsupported_block');
    }
    if (parts.length) messages.push({ role: 'user', content: parts.every((p) => p.type === 'text') ? parts.map((p) => p.text).join('\n') : parts });
  }

  const o = { model: a.model, messages, max_tokens: Number(a.max_tokens) };
  if (a.temperature != null) o.temperature = a.temperature;
  if (a.top_p != null) o.top_p = a.top_p;
  if (Array.isArray(a.stop_sequences) && a.stop_sequences.length) o.stop = a.stop_sequences.slice(0, 4);
  if (a.stream === true) o.stream = true;
  if (Array.isArray(a.tools) && a.tools.length) {
    o.tools = a.tools
      .filter((t) => t && t.name && (!t.type || t.type === 'custom'))
      .map((t) => ({ type: 'function', function: { name: t.name, description: t.description || '', parameters: t.input_schema || { type: 'object', properties: {} } } }));
    if (!o.tools.length) delete o.tools;
  }
  const tc = a.tool_choice;
  if (tc && o.tools) {
    if (tc.type === 'auto') o.tool_choice = 'auto';
    else if (tc.type === 'any') o.tool_choice = 'required';
    else if (tc.type === 'none') o.tool_choice = 'none';
    else if (tc.type === 'tool' && tc.name) o.tool_choice = { type: 'function', function: { name: tc.name } };
    if (tc.disable_parallel_tool_use) o.parallel_tool_calls = false;
  }
  return o;
}

function parseArgs(s) {
  try {
    const v = JSON.parse(s || '{}');
    return v && typeof v === 'object' ? v : { value: v };
  } catch {
    return { raw: String(s || '') };
  }
}

// OpenAI reply -> Anthropic message
export function fromOpenAI(d, model) {
  const ch = (d.choices && d.choices[0]) || {};
  const msg = ch.message || {};
  const content = [];
  if (msg.content) content.push({ type: 'text', text: typeof msg.content === 'string' ? msg.content : textOf(msg.content) });
  for (const c of msg.tool_calls || []) {
    content.push({ type: 'tool_use', id: c.id || randomId('toolu_', 24), name: c.function && c.function.name, input: parseArgs(c.function && c.function.arguments) });
  }
  const u = d.usage || {};
  return {
    id: 'msg_' + String(d.id || randomId('', 24)).replace(/[^A-Za-z0-9_-]/g, '').slice(-32),
    type: 'message',
    role: 'assistant',
    model,
    content,
    stop_reason: stopReason(ch.finish_reason) || 'end_turn',
    stop_sequence: null,
    usage: {
      input_tokens: Number(u.prompt_tokens) || 0,
      output_tokens: Number(u.completion_tokens) || 0,
      cache_read_input_tokens: Number(u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || 0,
    },
    ...(d.tessel ? { tessel: d.tessel } : {}),
  };
}

// OpenAI SSE -> Anthropic SSE
export function streamFromOpenAI(body, model, rid) {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let buf = '';
  let started = false;
  let block = -1; // index of the open content block
  let open = null; // 'text' | 'tool:<openai index>'
  const tools = new Map(); // openai tool index -> anthropic block index
  let finish = null;
  let usage = null;
  let ended = false;

  const ev = (c, type, data) => c.enqueue(enc.encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`));
  const start = (c) => {
    if (started) return;
    started = true;
    ev(c, 'message_start', { message: { id: 'msg_' + rid.replace(/^req_/, ''), type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } } });
    ev(c, 'ping', {});
  };
  const close = (c) => {
    if (open == null) return;
    ev(c, 'content_block_stop', { index: block });
    open = null;
  };
  const end = (c) => {
    if (ended) return;
    ended = true;
    start(c);
    close(c);
    ev(c, 'message_delta', {
      delta: { stop_reason: stopReason(finish) || 'end_turn', stop_sequence: null },
      usage: { input_tokens: usage ? Number(usage.prompt_tokens) || 0 : 0, output_tokens: usage ? Number(usage.completion_tokens) || 0 : 0 },
    });
    ev(c, 'message_stop', {});
  };
  const chunk = (c, d) => {
    start(c);
    if (d.usage && typeof d.usage === 'object') usage = d.usage;
    const ch = d.choices && d.choices[0];
    if (!ch) return;
    const delta = ch.delta || {};
    if (typeof delta.content === 'string' && delta.content) {
      if (open !== 'text') {
        close(c);
        block++;
        open = 'text';
        ev(c, 'content_block_start', { index: block, content_block: { type: 'text', text: '' } });
      }
      ev(c, 'content_block_delta', { index: block, delta: { type: 'text_delta', text: delta.content } });
    }
    for (const t of delta.tool_calls || []) {
      const k = t.index ?? 0;
      if (!tools.has(k)) {
        close(c);
        block++;
        tools.set(k, block);
        open = 'tool:' + k;
        ev(c, 'content_block_start', { index: block, content_block: { type: 'tool_use', id: t.id || randomId('toolu_', 24), name: (t.function && t.function.name) || '', input: {} } });
      }
      const args = t.function && t.function.arguments;
      if (args && open === 'tool:' + k) ev(c, 'content_block_delta', { index: tools.get(k), delta: { type: 'input_json_delta', partial_json: args } });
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

export async function anthropicMessages(req, env, ctx, who) {
  const a = await readJson(req, MAX_BODY);
  const body = toOpenAI(a);
  const res = await chatCompletions(req, env, ctx, who, { body, protocol: 'anthropic' });
  const headers = new Headers(res.headers);
  const model = res.headers.get('x-tessel-model') || a.model;
  if (!body.stream) {
    const d = await readReply(res);
    headers.set('content-type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(fromOpenAI(d, model)), { status: 200, headers });
  }
  headers.set('content-type', 'text/event-stream; charset=utf-8');
  return new Response(streamFromOpenAI(res.body, model, res.headers.get('x-tessel-receipt') || randomId('req_', 24)), { status: 200, headers });
}

const TYPES = { 400: 'invalid_request_error', 401: 'authentication_error', 403: 'permission_error', 404: 'not_found_error', 413: 'request_too_large', 429: 'rate_limit_error', 529: 'overloaded_error' };

export function anthropicError(status, message, extra) {
  return { type: 'error', error: { type: TYPES[status] || (status >= 500 ? 'api_error' : 'invalid_request_error'), message, ...(extra || {}) } };
}
