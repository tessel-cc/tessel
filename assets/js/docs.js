/* Tessel — documentation (User Docs and Provider Docs). */
(function () {
  'use strict';
  const T = window.Tessel;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // The API address follows <meta name="tessel-api"> (see assets/js/api.js).
  const API = ((document.querySelector('meta[name="tessel-api"]') || {}).content || '').trim().replace(/\/+$/, '') || 'https://tessel-api.tessel-cc.workers.dev';
  const code = (lang, src) => `<div class="pre"><div class="pre-h"><span>${lang}</span><button class="b sm ghost" type="button" data-copy-code>${T.icon('copy')}Copy</button></div><pre><code>${T.esc(src)}</code></pre></div>`;
  const callout = (html, icon = 'alert') => `<div class="callout">${T.icon(icon)}<p>${html}</p></div>`;

  const USER = [
    { g: 'Get Started', items: [
      { id: 'overview', icon: 'book', title: 'Overview', h1: 'Tessel Documentation',
        lead: '<b>Tessel</b> shows every provider’s public price for the same AI model, side by side, and runs one API that sends each request to the provider that fits your route: the cheapest, the fastest or the most reliable one you hold a key for.',
        html: `<p>Providers list the same open models at very different prices. Tessel reads their public list prices every hour, and its API routes each request over the providers you have your own key for. You pay each provider directly; Tessel charges nothing for routing.</p>
<h2 id="what">What you get</h2>
<ul><li><b>One API, three protocols.</b> OpenAI Chat Completions, Anthropic Messages and Gemini <code>generateContent</code>, streamed or not, with tools and images. Your SDK stays as it is.</li>
<li><b>Routing you choose.</b> By price (the default), speed, reliability or a balance of the three, measured from real requests. Never above the model maker’s own price.</li>
<li><b>Failover.</b> If a provider is down, overloaded or rate-limited, the request moves to the next one, up to three.</li>
<li><b>A receipt for every request.</b> Provider, model, route, tokens, list prices, cost and timing. Never your prompt or the reply.</li>
<li><b>Your keys, sealed.</b> Provider keys are encrypted with AES-256-GCM; Tessel keys are stored only as hashes.</li></ul>
<p>The API answers at <code>${API}/v1</code>.</p>
<h2 id="documentation">Documentation</h2>
<div class="cards">
<a class="card" href="#docs-quickstart"><b>${T.icon('play')}Quickstart</b><span>Sign in, add a provider key, create a Tessel key and send your first request.</span></a>
<a class="card" href="#docs-byok"><b>${T.icon('key')}Bring Your Own Keys</b><span>Which providers work, how keys are stored and what Tessel keeps.</span></a>
<a class="card" href="#docs-routing"><b>${T.icon('route')}Routing</b><span>Price, speed, reliability and balanced routes, limits and fallbacks.</span></a>
<a class="card" href="#docs-sdk"><b>${T.icon('code')}SDKs &amp; Protocols</b><span>OpenAI, Anthropic and Gemini endpoints with examples.</span></a>
<a class="card" href="#docs-agents"><b>${T.icon('plug')}Coding Tools &amp; Agents</b><span>Point any tool that takes a base URL at Tessel.</span></a>
<a class="card" href="#docs-gateways"><b>${T.icon('layers')}Local Gateways</b><span>Add Tessel as an upstream in LiteLLM and similar gateways.</span></a>
<a class="card" href="#docs-errors"><b>${T.icon('alert')}Errors</b><span>Error shapes by protocol, codes and when to retry.</span></a>
<a class="card" href="#docs-pricing"><b>${T.icon('coins')}Pricing</b><span>List prices, what a request costs and who you pay.</span></a>
<a class="card" href="#docs-privacy-security"><b>${T.icon('shield')}Privacy &amp; Security</b><span>What is stored, how it is protected and how to delete it.</span></a>
<a class="card" href="#docs-metrics"><b>${T.icon('pulse')}Receipts &amp; Activity</b><span>Every field on a receipt, the Activity log and provider statistics.</span></a>
</div>
<p>Planned work, such as credits, the provider network and Grain, is on the <a href="#roadmap">Roadmap</a>.</p>` },
      { id: 'quickstart', icon: 'play', title: 'Quickstart', h1: 'Quickstart',
        lead: 'From sign-in to your first routed request in a few minutes.',
        html: `<h2 id="account">1. Sign in</h2>
<p>Open the <a href="#app-keys">Console</a> and sign in with an emailed code or a wallet.</p>
<h2 id="provider-key">2. Add a provider key</h2>
<p>In <a href="#app-keys">API keys</a>, under <b>Your provider keys</b>, paste a key you already have from a provider such as DeepInfra, Groq, Together AI or Z.AI, and press <b>Check</b> to see that the provider accepts it. Add as many as you like: Tessel can only route to providers you hold a key for.</p>
<h2 id="key">3. Create a Tessel API key</h2>
<p>On the same page, choose <b>Create key</b>, give it a name and copy it. It is shown once; keep it in an environment variable:</p>
${code('bash', 'export TESSEL_API_KEY="tsl_…"')}
<h2 id="first-request">4. Send a request</h2>
${code('python', `from openai import OpenAI
import os

client = OpenAI(
    base_url="${API}/v1",
    api_key=os.environ["TESSEL_API_KEY"],
)

reply = client.chat.completions.create(
    model="zai/glm-5.3",
    messages=[{"role": "user", "content": "Say hello in five languages."}],
)
print(reply.choices[0].message.content)
print(reply.tessel)  # receipt id, provider, provider model, cost`)}
${code('curl', `curl ${API}/v1/chat/completions \\
  -H "Authorization: Bearer $TESSEL_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "zai/glm-5.3", "messages": [{"role": "user", "content": "Hello"}]}'`)}
<p>Pick any model id from the <a href="#app-models">Models</a> page. If none of your providers serves it at or below the maker’s price, the error names the providers that do.</p>
<h2 id="next">5. What next</h2>
<ul><li>Open the receipt in <a href="#app-activity">Activity</a>.</li>
<li>Route by speed or reliability: see <a href="#docs-routing">Routing</a>.</li>
<li>Use the Anthropic or Gemini SDK instead: see <a href="#docs-sdk">SDKs &amp; Protocols</a>.</li>
<li>Try models in the <a href="#app-playground">Playground</a>.</li></ul>` },
      { id: 'byok', icon: 'key', title: 'Bring Your Own Keys', h1: 'Bring Your Own Keys',
        lead: 'Tessel routes over the providers you hold a key for. Each one bills you directly, on your own account.',
        html: `<h2 id="how">How it works</h2>
<ol class="steps"><li><b>Add your provider keys</b> in <a href="#app-keys">API keys</a>. Each key is encrypted before it is stored, and only its last four characters are ever shown again.</li>
<li><b>Create a Tessel API key</b> on the same page and use it with your SDK.</li>
<li><b>Send a request.</b> Tessel looks up the public list prices for that model, keeps the providers you hold a key for at or below the maker’s own price, orders them by your route and calls the first with your key. If it fails, the next one is tried, up to three.</li>
<li><b>Check the receipt.</b> Every request gets one: who answered, the model id they used, the route, tokens, list prices and cost.</li></ol>
${callout('Each provider bills you directly, on your own account with them. Tessel does not resell inference and charges nothing for routing.', 'coins')}
<h2 id="providers">Providers</h2>
<p>Anthropic, OpenAI, Google AI Studio, xAI, DeepSeek, Moonshot AI, Z.AI, MiniMax, Alibaba Cloud, Mistral AI, DeepInfra, Together AI, Fireworks AI, Groq, Cerebras, SambaNova, Nebius, Baseten, Novita AI, SiliconFlow, Crusoe, Chutes, Friendli, CoreWeave, DigitalOcean, Scaleway, OVHcloud, Vultr, Wafer, IO.NET, Tenstorrent, Inceptron, Doubleword, Ambient, GMI Cloud, Huawei Cloud, Tencent Cloud and HPC-AI. Amazon Bedrock, Azure, Google Vertex AI and Modal are not supported yet.</p>
<h2 id="check">Checking a key</h2>
<p><b>Check</b> in the console asks the provider to list its models with your key. It spends no tokens. A refused key (401 or 403) is shown as refused; anything else may still work for chat.</p>
<h2 id="data">What is stored</h2>
<ul><li>Tessel API keys: only a SHA-256 hash.</li><li>Provider keys: encrypted with AES-256-GCM; the encryption key is a server secret.</li><li>Requests: the receipt only, never your prompt or the reply, kept for 30 days.</li></ul>
<p>Deleting your account in <a href="#app-settings">Settings</a> removes all of it at once. The gateway’s code is open: see <a href="https://github.com/tessel-cc/tessel/tree/main/api" target="_blank" rel="noopener">api/ on GitHub</a>.</p>` },
    ] },
    { g: 'Using the API', items: [
      { id: 'routing', icon: 'route', title: 'Routing', h1: 'Routing',
        lead: 'Which providers can serve a request, and in what order Tessel tries them.',
        html: `<h2 id="eligible">Who can serve a request</h2>
<p>An offer is eligible when you hold a key for its provider, Tessel can call that provider, and its input price is at or below the model maker’s own price. Two headers narrow it further:</p>
<table><thead><tr><th>Header</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>X-Tessel-Providers</code></td><td>Only these providers, for example <code>deepinfra,groq</code></td></tr>
<tr><td><code>X-Tessel-Max-Price</code></td><td>The highest input price you accept, USD per 1M tokens, for example <code>0.5</code></td></tr></tbody></table>
<h2 id="modes">Routes</h2>
<p>Set the order with <code>X-Tessel-Route</code>. The reply says which route was used in <code>x-tessel-route</code>, and so does the receipt.</p>
<table><thead><tr><th>Route</th><th>Order</th></tr></thead><tbody>
<tr><td><code>price</code> (default)</td><td>Lowest input price first, then lowest output price. The maker wins a tie.</td></tr>
<tr><td><code>speed</code></td><td>Shortest expected time for a typical reply first: time to first token plus 300 output tokens at the measured speed.</td></tr>
<tr><td><code>reliability</code></td><td>Highest success rate first, then lowest price.</td></tr>
<tr><td><code>balanced</code></td><td>Price, speed and reliability ranks together, with price counted twice.</td></tr></tbody></table>
<h2 id="measured">How speed and reliability are measured</h2>
<p>From requests sent through Tessel over the last 7 days, per provider and model: whether each attempt was answered, time to first token on streamed answers, and output tokens per second. A provider counts as failing when it is down, overloaded, rate-limited or times out; a refused key or a refused request counts against neither side. Success rates start from one imagined success and one imagined failure, so a provider with no history sits in the middle. Providers with no measured speed count as the median. The statistics hold counts and times only, never who sent a request. They are public: <code>GET ${API}/v1/stats</code>.</p>
${code('python', `reply = client.chat.completions.with_raw_response.create(
    model="zai/glm-5.3",
    messages=[{"role": "user", "content": "Hello"}],
    extra_headers={"X-Tessel-Route": "speed"},
)
print(reply.headers["x-tessel-route"], reply.headers["x-tessel-provider"])`)}
<h2 id="sessions">Failover</h2>
<p>Tessel calls at most three providers for one request. It moves on when a provider can’t be reached, times out, or answers 401, 402, 403, 404, 408, 409, 425, 429 or 5xx. When a provider refuses the request itself (400, 413, 422), moving on wouldn’t help, so its message comes back to you. Every attempt is listed on the receipt. With the price route the same provider keeps winning while prices hold, so its prompt cache keeps working across turns.</p>
<h2 id="fallbacks">Fallback models</h2>
<p><code>X-Tessel-Fallbacks</code> lists other models to try, in order, if no provider of the first can serve the request, at most three, for example <code>moonshot/kimi-k3,deepseek/deepseek-v4-pro</code>. Fallback models are only tried after the model you asked for.</p>` },
      { id: 'sdk', icon: 'code', title: 'SDKs & Protocols', h1: 'SDKs & Protocols',
        lead: 'Tessel speaks three protocols. Use the SDK you already have and change the base URL and the key.',
        html: `<h2 id="endpoints">Endpoints</h2>
<table><thead><tr><th>Endpoint</th><th>What it is</th></tr></thead><tbody>
<tr><td><code>POST /v1/chat/completions</code></td><td>OpenAI Chat Completions</td></tr>
<tr><td><code>POST /v1/messages</code></td><td>Anthropic Messages</td></tr>
<tr><td><code>POST /v1beta/models/{model}:generateContent</code></td><td>Gemini; <code>:streamGenerateContent?alt=sse</code> streams</td></tr>
<tr><td><code>GET /v1/models</code></td><td>Every model, its maker’s price and every offer</td></tr>
<tr><td><code>GET /v1/providers</code></td><td>Providers Tessel can call with your key</td></tr>
<tr><td><code>GET /v1/stats</code></td><td>Measured success rate, first-token time and speed</td></tr>
<tr><td><code>GET /v1/receipts/{id}</code></td><td>One receipt</td></tr>
<tr><td><code>GET /v1/health</code></td><td>Gateway status</td></tr></tbody></table>
<p>Send your Tessel key as <code>Authorization: Bearer</code>, or the way each SDK sends it: <code>x-api-key</code> for Anthropic, <code>x-goog-api-key</code> or <code>?key=</code> for Gemini. Every request is routed and receipted the same way, whatever the protocol, and errors come back in that protocol’s own shape.</p>
<h2 id="openai">OpenAI</h2>
${code('python', `import os
from openai import OpenAI

client = OpenAI(base_url="${API}/v1", api_key=os.environ["TESSEL_API_KEY"])
stream = client.chat.completions.create(
    model="zai/glm-5.3",
    messages=[{"role": "user", "content": "Write a haiku about routers."}],
    stream=True,
)
for chunk in stream:
    if chunk.choices:
        print(chunk.choices[0].delta.content or "", end="")`)}
${code('typescript', `import OpenAI from "openai";
const client = new OpenAI({ baseURL: "${API}/v1", apiKey: process.env.TESSEL_API_KEY });
const reply = await client.chat.completions.create({
  model: "zai/glm-5.3",
  messages: [{ role: "user", content: "Hello" }],
});
console.log(reply.choices[0].message.content);`)}
<h2 id="anthropic">Anthropic</h2>
${code('python', `import os
import anthropic

client = anthropic.Anthropic(base_url="${API}", api_key=os.environ["TESSEL_API_KEY"])
message = client.messages.create(
    model="zai/glm-5.3",
    max_tokens=512,
    system="Answer in one sentence.",
    messages=[{"role": "user", "content": "What is an inference provider?"}],
)
print(message.content[0].text)`)}
${code('curl', `curl ${API}/v1/messages \\
  -H "x-api-key: $TESSEL_API_KEY" \\
  -H "anthropic-version: 2023-06-01" \\
  -H "content-type: application/json" \\
  -d '{"model": "zai/glm-5.3", "max_tokens": 256, "messages": [{"role": "user", "content": "Hello"}]}'`)}
<p>Text, images, tools and tool results are carried over, streamed or not. Extended thinking, <code>top_k</code>, <code>metadata</code> and cache-control hints are not sent on. Document blocks aren’t supported; send the text instead.</p>
<h2 id="gemini">Gemini</h2>
${code('python', `import os
from google import genai

client = genai.Client(api_key=os.environ["TESSEL_API_KEY"], http_options={"base_url": "${API}"})
reply = client.models.generate_content(model="glm-5.3", contents="Hello")
print(reply.text)`)}
${code('curl', `curl "${API}/v1beta/models/zai%2Fglm-5.3:generateContent" \\
  -H "x-goog-api-key: $TESSEL_API_KEY" \\
  -H "content-type: application/json" \\
  -d '{"contents": [{"role": "user", "parts": [{"text": "Hello"}]}]}'`)}
<p>A model id with a slash goes in the path as <code>zai%2Fglm-5.3</code> or <code>zai/glm-5.3</code>; a unique short id such as <code>glm-5.3</code> works too. Text, inline images, function declarations, calls and responses are carried over. Safety settings, cached content and thinking options are not sent on.</p>
<h2 id="tessel-fields">What Tessel adds</h2>
<p>Every reply carries <code>x-tessel-receipt</code>, <code>x-tessel-model</code>, <code>x-tessel-provider</code>, <code>x-tessel-provider-model</code>, <code>x-tessel-route</code> and, when the provider reports tokens, <code>x-tessel-cost-usd</code>. Replies that aren’t streamed also carry a <code>tessel</code> field with the same.</p>` },
      { id: 'agents', icon: 'plug', title: 'Coding Tools & Agents', h1: 'Coding Tools & Agents',
        lead: 'Any tool that lets you set a base URL and a key for one of the three protocols can use Tessel.',
        html: `<h2 id="openai-tools">Tools on the OpenAI protocol</h2>
<p>Many tools read these variables. Check your tool’s docs for the names it uses, and that it calls Chat Completions; the OpenAI Responses API isn’t served.</p>
${code('bash', `export OPENAI_BASE_URL="${API}/v1"
export OPENAI_API_KEY="$TESSEL_API_KEY"`)}
<h2 id="anthropic-tools">Tools on the Anthropic protocol</h2>
${code('bash', `export ANTHROPIC_BASE_URL="${API}"
export ANTHROPIC_API_KEY="$TESSEL_API_KEY"`)}
<p>Then choose a Tessel model id, such as <code>zai/glm-5.3</code>, as the tool’s model.</p>
<h2 id="prompt">Let your agent set it up</h2>
<p>Paste this into your agent:</p>
${code('text', `Set up Tessel as my model provider. Its OpenAI-compatible base URL is ${API}/v1 and its Anthropic base URL is ${API}. My key is in the TESSEL_API_KEY environment variable: never print it or write it to a file. Use the model zai/glm-5.3 unless I name another. Send one test request and show me the x-tessel-provider and x-tessel-receipt response headers.`)}` },
      { id: 'gateways', icon: 'layers', title: 'Local Gateways', h1: 'Local Gateways',
        lead: 'Keep the gateway you run. Add Tessel as one more upstream.',
        html: `<h2 id="litellm">LiteLLM</h2>
${code('yaml', `model_list:
  - model_name: glm-5.3
    litellm_params:
      model: openai/zai/glm-5.3
      api_base: ${API}/v1
      api_key: os.environ/TESSEL_API_KEY`)}
<p>The <code>openai/</code> prefix tells LiteLLM to use the OpenAI-compatible client; everything after it is the Tessel model id. To set a route, add <code>extra_headers: {"X-Tessel-Route": "speed"}</code> under <code>litellm_params</code>.</p>
<h2 id="others">Other gateways</h2>
<p>Any gateway that accepts an OpenAI-compatible upstream works the same way: base URL <code>${API}/v1</code>, your Tessel key as the bearer token, and a Tessel model id.</p>` },
      { id: 'errors', icon: 'alert', title: 'Errors', h1: 'Errors',
        lead: 'Errors come back in the shape of the protocol you called, with a code you can act on.',
        html: `<h2 id="shapes">Shapes</h2>
${code('json', `// OpenAI: /v1/chat/completions
{"error": {"message": "…", "type": "invalid_request_error", "code": "no_provider_key"}}
// Anthropic: /v1/messages
{"type": "error", "error": {"type": "invalid_request_error", "message": "…", "code": "no_provider_key"}}
// Gemini: /v1beta/models/…
{"error": {"code": 400, "message": "…", "status": "INVALID_ARGUMENT"}}`)}
<h2 id="codes">Codes</h2>
<table><thead><tr><th>Code</th><th>Status</th><th>What to do</th></tr></thead><tbody>
<tr><td><code>missing_api_key</code>, <code>invalid_api_key</code></td><td>401</td><td>Send a valid Tessel key</td></tr>
<tr><td><code>model_not_found</code></td><td>404</td><td>Use an id from <code>GET /v1/models</code></td></tr>
<tr><td><code>no_provider_key</code></td><td>400</td><td>Add a key for one of the providers listed in the error</td></tr>
<tr><td><code>above_maker_price</code></td><td>400</td><td>Your providers for this model all charge more than its maker; add a cheaper one</td></tr>
<tr><td><code>over_max_price</code>, <code>no_allowed_provider</code></td><td>400</td><td>Loosen <code>X-Tessel-Max-Price</code> or <code>X-Tessel-Providers</code></td></tr>
<tr><td><code>invalid_route</code></td><td>400</td><td>Use price, speed, reliability or balanced</td></tr>
<tr><td><code>provider_error</code></td><td>as the provider</td><td>The provider refused the request; its message is included</td></tr>
<tr><td><code>all_providers_failed</code></td><td>502, 504 or 429</td><td>Every provider tried failed; retry later</td></tr>
<tr><td><code>rate_limited</code></td><td>429</td><td>More than 120 requests a minute on one account</td></tr>
<tr><td><code>body_too_large</code></td><td>413</td><td>Keep requests under 4 MB</td></tr></tbody></table>
<p>Errors that happen after routing starts carry <code>x-tessel-receipt</code>, so you can see what each provider answered.</p>` },
    ] },
    { g: 'Platform', items: [
      { id: 'pricing', icon: 'coins', title: 'Pricing', h1: 'Pricing',
        lead: 'Tessel charges nothing for routing. You pay each provider directly, at its own price.',
        html: `<h2 id="prices">Where prices come from</h2>
<p>Each provider’s public list price for each model, from the <a href="https://models.dev" target="_blank" rel="noopener">models.dev</a> catalog, refreshed every hour. The <a href="#app-models">Models</a> page shows every offer beside the maker’s own price.</p>
<h2 id="effective">What a request costs</h2>
<p>Input tokens at the input price, output tokens at the output price, and cached input tokens at the provider’s cache price where it lists one. The receipt shows the cost worked out this way; the provider’s own bill is what you actually pay.</p>
<h2 id="rule">Never above the maker’s price</h2>
<p>Tessel never routes to an offer whose input price is above the model maker’s own price, whatever the route.</p>` },
      { id: 'privacy-security', icon: 'shield', title: 'Privacy & Security', h1: 'Privacy & Security',
        lead: 'What Tessel stores, how it is protected, and how to remove it.',
        html: `<h2 id="prompts">Prompts and replies</h2>
<p>Passed through to the provider you are routed to and back. Never stored or logged by Tessel. The provider handles them under its own terms, on your own account with it.</p>
<h2 id="keys">Keys</h2>
<ul><li><b>Provider keys</b> are sealed with AES-256-GCM before they are stored. Only the last four characters are shown again. A key is only ever sent to its own provider’s fixed address.</li>
<li><b>Tessel API keys</b> are stored as SHA-256 hashes. The full key is shown once, when you create it.</li></ul>
<h2 id="records">Records</h2>
<ul><li><b>Receipts</b>: metadata only, kept for 30 days, then deleted.</li>
<li><b>Provider statistics</b>: counts and times per provider, model and day, with no user or key, kept for 30 days.</li>
<li>No IP addresses are stored.</li></ul>
<h2 id="sign-in">Sign-in</h2>
<p>Sign-in runs on Privy, with an emailed code or a wallet. The gateway checks Privy’s signed tokens and stores your Privy user id, nothing else about you.</p>
<h2 id="delete">Deleting your data</h2>
<p><b>Delete account</b> in <a href="#app-settings">Settings</a> removes your keys, provider keys and receipts at once.</p>
<h2 id="open">Open source</h2>
<p>The site and the gateway are on <a href="https://github.com/tessel-cc/tessel" target="_blank" rel="noopener">GitHub</a>. Report a security issue to security@tessel.cc.</p>` },
      { id: 'metrics', icon: 'pulse', title: 'Receipts & Activity', h1: 'Receipts & Activity',
        lead: 'Every request leaves a receipt. Activity lists them; the statistics sum them up per provider.',
        html: `<h2 id="receipt">A receipt</h2>
<table><thead><tr><th>Field</th><th>What it holds</th></tr></thead><tbody>
<tr><td><code>id</code>, <code>created</code></td><td>The receipt id (also in <code>x-tessel-receipt</code>) and the time, UTC</td></tr>
<tr><td><code>model</code>, <code>provider</code>, <code>provider_model</code></td><td>The Tessel model, who served it and the model id they used</td></tr>
<tr><td><code>route</code>, <code>protocol</code></td><td>How it was routed and which protocol you called</td></tr>
<tr><td><code>usage</code></td><td>Input, output and cached tokens, as the provider reported them</td></tr>
<tr><td><code>list_price</code>, <code>cost_usd</code></td><td>The list prices used and the cost at those prices</td></tr>
<tr><td><code>latency_ms</code>, <code>first_token_ms</code></td><td>Total time and, when streamed, time to first token</td></tr>
<tr><td><code>attempts</code></td><td>Every provider tried, its status and time</td></tr>
<tr><td><code>considered</code></td><td>The eligible offers in route order, with measured numbers for non-price routes</td></tr></tbody></table>
${code('curl', `curl ${API}/v1/receipts/req_… -H "Authorization: Bearer $TESSEL_API_KEY"`)}
<h2 id="activity">Activity</h2>
<p><a href="#app-activity">Activity</a> lists your receipts, newest first. They are kept for 30 days.</p>
<h2 id="stats">Provider statistics</h2>
<p><code>GET /v1/stats</code> gives each provider’s success rate, time to first token and output speed per model over the last 7 days, for pairs with at least five answers.</p>` },
    ] },
  ];

  const PROV = [];

  const ALL = [];
  const index = (groups, kind) => groups.forEach((g) => g.items.forEach((it) => ALL.push({ ...it, group: g.g, kind, href: 'docs-' + it.id })));
  index(USER, 'user');
  index(PROV, 'provider');
  ALL[0].href = 'docs';
  const byId = (id) => ALL.find((p) => p.id === id);
  /* "routing-modes" → the Routing page (anchor "modes"); used for the tab title */
  const pageFor = (sub) => byId(sub) || ALL.find((x) => sub && sub.startsWith(x.id + '-')) || ALL.find((x) => sub && x.html.includes(`id="${sub}"`));

  const LANGS = [['en', 'English'], ['zh', '中文'], ['ja', '日本語'], ['es', 'Español'], ['de', 'Deutsch']];

  T.view('docs', {
    themed: true,
    title: (r) => (pageFor(r.sub) || ALL[0]).title + ' — Docs',
    render(root) {
      root.innerHTML = T.shellHTML({
        tabs: [{ id: 'user', label: 'Docs', href: 'docs' }, { id: 'roadmap', label: 'Roadmap', href: 'roadmap' }],
        tab: 'user', search: 'Search docs…', nav: '',
      });
      $('.bar-end', root).innerHTML = `<div class="lang"><button class="b ghost hide-m" type="button" data-lang>${T.icon('globe')}<span>English</span></button><div class="menu-l" hidden>${LANGS.map(([k, v]) => `<button type="button" data-l="${k}">${v}${k === 'en' ? '' : '<small>Live</small>'}</button>`).join('')}</div></div><a class="b" href="#app-keys">Console</a>`;
      $('.panel-body', root).innerHTML = '<div class="dwrap"><article class="doc"></article><aside class="toc" aria-label="On this page"></aside></div>';
      this.shell = T.wireShell(root, { items: () => ALL.map((p) => ({ label: p.title, group: (p.kind === 'provider' ? 'Provider Docs · ' : 'User Docs · ') + p.group, href: p.href, icon: p.icon, text: p.lead })) });
      this.root = root;
      // language menu
      const lb = $('[data-lang]', root), lm = $('.menu-l', root);
      lb.addEventListener('click', (e) => { e.stopPropagation(); lm.hidden = !lm.hidden; });
      document.addEventListener('click', () => (lm.hidden = true));
      lm.addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (b) this.translate(b.dataset.l, b.textContent.replace('Live', '').trim()); });
      // copy buttons inside the article
      root.addEventListener('click', (e) => {
        const c = e.target.closest('[data-copy-code]');
        if (c) T.copy(c.closest('.pre').querySelector('code').textContent, 'Code copied');
        const md = e.target.closest('[data-copy-md]');
        if (md) T.copy(this.markdown(), 'Markdown copied');
        const top = e.target.closest('[data-top]');
        if (top) { e.preventDefault(); window.scrollTo({ top: 0, behavior: T.reduce() ? 'auto' : 'smooth' }); }
      });
      window.addEventListener('scroll', () => this.spy(), { passive: true });
    },
    banner(p) {
      const base = (T.api && T.api.base) || API;
      if (T.api && T.api.inClaude) return `<p class="dsoon"><span class="soon on">Live</span> The API runs at <code>${T.esc(base)}</code> for <a href="https://tessel.cc/#docs" target="_blank" rel="noopener">tessel.cc</a>. This copy of the site, inside Claude, doesn’t call it.</p>`;
      if (T.api && T.api.checked && !T.api.live) return `<p class="dsoon"><span class="soon on">Live</span> The API runs at <code>${T.esc(base)}</code>. This page couldn’t reach it just now: see <a href="#app-status">Status</a>.</p>`;
      return `<p class="dsoon"><span class="soon on">Live</span> The API answers at <code>${T.esc(base)}/v1</code>.</p>`;
    },
    show(sub) {
      const root = this.root;
      let anchor = '';
      let p = byId(sub);
      if (!p) {
        // "docs-<page>-<section>" deep links, or a section id on any page
        const hit = ALL.find((x) => sub && sub.startsWith(x.id + '-')) || ALL.find((x) => sub && x.html.includes(`id="${sub}"`));
        if (hit) { p = hit; anchor = sub.startsWith(hit.id + '-') ? sub.slice(hit.id.length + 1) : sub; }
      }
      p = p || ALL[0];
      const groups = p.kind === 'provider' ? PROV : USER;
      $('.side-nav', root).innerHTML = T.navGroups(groups.map((g) => ({ title: g.g, items: g.items.map((it) => ({ href: it.id === 'overview' ? 'docs' : 'docs-' + it.id, icon: it.icon, label: it.title })) })), p.href);
      $$('.side-tabs a', root).forEach((a, i) => a.setAttribute('aria-selected', String((i === 0) === (p.kind === 'user'))));
      $('.crumbs', root).innerHTML = `<a class="lvl1" href="${p.kind === 'user' ? '#docs' : '#docs-p-overview'}">${p.kind === 'user' ? 'User Docs' : 'Provider Docs'}</a>${T.icon('chev')}<span class="cur">${T.esc(p.title)}</span>`;
      const list = p.kind === 'provider' ? ALL.filter((x) => x.kind === 'provider') : ALL.filter((x) => x.kind === 'user');
      const i = list.indexOf(p), prev = list[i - 1], next = list[i + 1];
      const art = $('.doc', root);
      art.innerHTML = `<div class="doc-tools"><button class="b ghost" type="button" data-copy-md>${T.icon('copy')}Copy Markdown</button></div><h1>${p.h1}</h1><p class="lead">${p.lead}</p>${this.banner(p)}${p.html}
        <nav class="pager" aria-label="Pages">${prev ? `<a href="#${prev.href}"><small>Previous</small><b>${prev.title}</b></a>` : ''}${next ? `<a class="next" href="#${next.href}"><small>Next</small><b>${next.title}</b></a>` : ''}</nav>`;
      $$('h2[id], h3[id]', art).forEach((h) => { h.insertAdjacentHTML('beforeend', `<a class="hash" href="#docs-${p.id}-${h.id}" aria-label="Link to this section">#</a>`); });
      const hs = $$('h2[id]', art);
      $('.toc', root).innerHTML = hs.length ? `<p>On this page</p><ol>${hs.map((h, k) => `<li><a href="#docs-${p.id}-${h.id}" data-sec="${h.id}"><span>${T.esc(h.firstChild.textContent)}</span><i>${String(k + 1).padStart(2, '0')}</i></a></li>`).join('')}</ol><a class="top" href="#" data-top>${T.icon('up')}Back to top</a>` : '';
      this.page = p;
      if (T.api && !T.api.live) T.api.ready().then(() => { const b = $('.dsoon', art); if (this.page === p && b) b.outerHTML = this.banner(p); });
      this.lang = 'en';
      $('[data-lang] span', root).textContent = 'English';
      if (anchor) {
        requestAnimationFrame(() => { const el = document.getElementById(anchor); if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70); });
        return true;
      }
      requestAnimationFrame(() => this.spy());
      return false;
    },
    spy() {
      const root = this.root;
      if (!root || root.hidden) return;
      const hs = $$('.doc h2[id]', root);
      let cur = hs[0] && hs[0].id;
      hs.forEach((h) => { if (h.getBoundingClientRect().top < 140) cur = h.id; });
      $$('.toc a[data-sec]', root).forEach((a) => a.classList.toggle('on', a.dataset.sec === cur));
    },
    markdown() {
      const art = $('.doc', this.root);
      const out = [];
      const txt = (el) => el.textContent.replace(/#$/, '').trim();
      [...art.children].forEach((el) => {
        const t = el.tagName;
        if (el.classList.contains('doc-tools') || el.classList.contains('pager')) return;
        if (t === 'H1') out.push('# ' + txt(el));
        else if (t === 'H2') out.push('## ' + txt(el));
        else if (t === 'H3') out.push('### ' + txt(el));
        else if (t === 'P') out.push(el.textContent.trim());
        else if (t === 'UL' || t === 'OL') out.push([...el.children].map((li, k) => (t === 'OL' ? k + 1 + '. ' : '- ') + li.textContent.trim().replace(/\s+/g, ' ')).join('\n'));
        else if (el.classList.contains('pre')) out.push('```' + el.querySelector('.pre-h span').textContent.toLowerCase().split(' ')[0] + '\n' + el.querySelector('code').textContent + '\n```');
        else if (t === 'TABLE') {
          const rows = [...el.rows].map((r) => '| ' + [...r.cells].map((c) => c.textContent.trim()).join(' | ') + ' |');
          rows.splice(1, 0, '|' + [...el.rows[0].cells].map(() => ' --- |').join(''));
          out.push(rows.join('\n'));
        } else if (el.classList.contains('cards')) out.push([...el.children].map((a) => `- [${a.querySelector('b').textContent.trim()}](${a.getAttribute('href')}): ${a.querySelector('span').textContent.trim()}`).join('\n'));
        else if (el.classList.contains('callout')) out.push('> ' + el.textContent.trim());
      });
      return out.join('\n\n');
    },
    /* live translation with Claude: text nodes only, never markup */
    async translate(code, label) {
      const root = this.root;
      const btn = $('[data-lang] span', root);
      if (code === 'en') { this.show(this.page.href === 'docs' ? '' : this.page.id); return; }
      if (!(T.live && T.live.sample)) { T.toast('Translation is not available on this site yet. The docs are in English.'); return; }
      const art = $('.doc', root);
      const nodes = [];
      const walk = (n) => n.childNodes.forEach((c) => {
        if (c.nodeType === 3 && c.textContent.trim().length > 1) nodes.push(c);
        else if (c.nodeType === 1 && !/^(PRE|CODE|BUTTON|SVG)$/i.test(c.tagName) && !c.classList.contains('hash') && !c.classList.contains('pre')) walk(c);
      });
      walk(art);
      const src = nodes.map((n) => n.textContent);
      btn.textContent = 'Translating…';
      try {
        const prompt = `Translate each string in this JSON array into ${label}. Keep product names (Tessel, Tessel Client, Grain, model names), code, URLs and placeholders unchanged. Keep leading and trailing spaces. Reply with only a JSON array of the same length, in the same order.\n\n${JSON.stringify(src)}`;
        let arr;
        if (typeof T.live.sample.json === 'function') arr = await T.live.sample.json(prompt, { modelTier: 'quick' });
        else { const r = await T.ask(prompt, { modelTier: 'quick' }); arr = JSON.parse(r.text.slice(r.text.indexOf('['), r.text.lastIndexOf(']') + 1)); }
        if (!Array.isArray(arr)) throw new Error('bad');
        nodes.forEach((n, k) => { if (typeof arr[k] === 'string') n.textContent = arr[k]; });
        btn.textContent = label;
        this.lang = code;
      } catch (e) {
        btn.textContent = 'English';
        T.toast(e && e.code === 'rate_limited' ? 'Too many requests. Try again in a moment.' : 'Translation is not available right now.');
      }
    },
  });
})();
