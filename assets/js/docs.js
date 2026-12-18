/* Tessel — documentation (User Docs and Provider Docs). */
(function () {
  'use strict';
  const T = window.Tessel;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // The API address follows <meta name="tessel-api"> (see assets/js/api.js).
  const API = ((document.querySelector('meta[name="tessel-api"]') || {}).content || '').trim().replace(/\/+$/, '') || 'https://api.tessel.cc';
  const code = (lang, src) => `<div class="pre"><div class="pre-h"><span>${lang}</span><button class="b sm ghost" type="button" data-copy-code>${T.icon('copy')}Copy</button></div><pre><code>${T.esc(src)}</code></pre></div>`;
  const callout = (html, icon = 'alert') => `<div class="callout">${T.icon(icon)}<p>${html}</p></div>`;

  const USER = [
    { g: 'Get Started', items: [
      { id: 'overview', icon: 'book', title: 'Overview', h1: 'Tessel Documentation',
        lead: '<b>Tessel</b> is an open market for AI model inference and a single API gateway for developers and designers who build with AI. With one <b>API key</b> you can call frontier and specialised models through the OpenAI, Anthropic and Google Gemini APIs you already know.',
        html: `<p>Independent providers compete on price, speed and reliability for the same models. Tessel doesn’t ask you to trust their promises: it uses technical safeguards — confidential TEE execution, model fingerprinting and local privacy protection — to keep your data private and to check that every request reaches the exact model you asked for.</p>
<h2 id="direct-vs-client">Direct API vs. Tessel Client</h2>
<p>Both paths share the same core: OpenAI, Anthropic and Gemini compatibility, routing you can tune (speed, price, reliability and more), a zero-retention confidential TEE gateway and model authenticity checks. The Tessel Client is an optional upgrade, and any workflow on the direct API can switch to it at any time.</p>
<ul><li><b>Direct API</b> (<code>${API}</code>): nothing to install on your machine, without the local client features.</li>
<li><b>With the Tessel Client</b> (<code>http://127.0.0.1:8784</code>, recommended): a light background service that adds four things to the workflows you already have:
<ul><li><b>Clean CLI launchers:</b> start tools with <code>tessel cc</code>, <code>tessel codex</code> or <code>tessel opencode</code> without touching their config files.</li>
<li><b>Local privacy masking:</b> passwords, API keys and personal details are masked before they leave your machine and restored in streamed replies.</li>
<li><b>Automatic TEE verification:</b> the client checks the confidential channel’s attestation and transit integrity on your machine.</li>
<li><b>Smart provider routing:</b> picks a routing mode for each task, with a clear view of each session’s cost and performance.</li></ul></li></ul>
<h2 id="documentation">Documentation</h2>
<div class="cards">
<a class="card" href="#docs-quickstart"><b>${T.icon('play')}Quickstart</b><span>Sign in, create an API key and send your first request in minutes.</span></a>
<a class="card" href="#docs-byok"><b>${T.icon('key')}Bring Your Own Keys</b><span>Use your own provider keys; Tessel picks the cheapest one for each request.</span></a>
<a class="card" href="#docs-install"><b>${T.icon('term')}Install &amp; Launch</b><span>Install the Tessel Client, connect your key and launch CLI tools cleanly.</span></a>
<a class="card" href="#docs-local-privacy"><b>${T.icon('mask')}Local Privacy Protection</b><span>Masking and restoring, history scanning, your Privacy Vault and filter rules.</span></a>
<a class="card" href="#docs-routing"><b>${T.icon('route')}Smart Provider Routing</b><span>How routing modes are chosen and how to read each session.</span></a>
<a class="card" href="#docs-agents"><b>${T.icon('plug')}AI Coding Tools &amp; Agents</b><span>Connect Claude Code, Codex, OpenCode, Gemini CLI and more.</span></a>
<a class="card" href="#docs-sdk"><b>${T.icon('code')}SDK &amp; Multi-Protocol API</b><span>Endpoints, the model catalog, fallbacks, SDK examples and headers.</span></a>
<a class="card" href="#docs-gateways"><b>${T.icon('layers')}Local Gateways</b><span>Use Tessel through LiteLLM and other local gateways.</span></a>
<a class="card" href="#docs-errors"><b>${T.icon('alert')}Errors</b><span>Error shapes by protocol, retry headers and status codes.</span></a>
<a class="card" href="#docs-pricing"><b>${T.icon('coins')}Pricing &amp; Billing</b><span>Open-market prices, effective price, billing protection and payment.</span></a>
<a class="card" href="#docs-privacy-security"><b>${T.icon('shield')}Privacy, Security &amp; Model Authenticity</b><span>How data and models are protected on your machine, on Tessel and at the host.</span></a>
<a class="card" href="#docs-metrics"><b>${T.icon('pulse')}Model Metrics &amp; Request Logs</b><span>Console metrics, the Activity log and short retention rules.</span></a>
</div>` },
      { id: 'quickstart', icon: 'play', title: 'Quickstart', h1: 'Quickstart',
        lead: 'Create an API key and send your first request through Tessel in about two minutes.',
        html: `<h2 id="account">1. Create an account</h2>
<p>Open the <a href="#app-keys">Console</a> and sign in with an email code or a wallet. Until payments open, add your own provider keys on the same page: see <a href="#docs-byok">Bring Your Own Keys</a>.</p>
<h2 id="key">2. Create an API key</h2>
<p>In <a href="#app-keys">API keys</a>, choose <b>Create key</b>, give it a name and copy it. Keys are shown once; store yours in an environment variable:</p>
${code('bash', 'export TESSEL_API_KEY="tsl_…"')}
<h2 id="first-request">3. Send a request</h2>
<p>Tessel speaks the OpenAI Chat Completions API, so any OpenAI SDK works once you change the base URL:</p>
${code('python', `from openai import OpenAI
import os

client = OpenAI(
    base_url="${API}/v1",
    api_key=os.environ["TESSEL_API_KEY"],
)

reply = client.chat.completions.create(
    model="anthropic/claude-haiku-5.5",
    messages=[{"role": "user", "content": "Say hello in five languages."}],
)
print(reply.choices[0].message.content)`)}
${code('curl', `curl ${API}/v1/chat/completions \\
  -H "Authorization: Bearer $TESSEL_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "anthropic/claude-haiku-5.5", "messages": [{"role": "user", "content": "Hello"}]}'`)}
<h2 id="next">4. What next</h2>
<ul><li>Try models side by side in <a href="#app-compare">Compare</a> or chat in the <a href="#app-playground">Playground</a>.</li>
<li>Install the <a href="#docs-install">Tessel Client</a> for local privacy masking.</li>
<li>Set your routing priorities and fallbacks in <a href="#app-settings">Settings</a>.</li></ul>` },
      { id: 'byok', icon: 'key', title: 'Bring Your Own Keys', h1: 'Bring Your Own Keys',
        lead: 'The first part of the Tessel API: use your own provider keys, and Tessel sends each request to the cheapest provider you hold a key for.',
        html: `<h2 id="how">How it works</h2>
<ol class="steps"><li><b>Add your provider keys</b> in <a href="#app-keys">API keys</a>: DeepInfra, Groq, Z.AI, Together AI or any of the others listed below. Each key is encrypted before it is stored, and only its last four characters are ever shown again.</li>
<li><b>Create a Tessel API key</b> on the same page and use it with any OpenAI SDK.</li>
<li><b>Send a request.</b> Tessel looks up the public list prices for that model, skips providers you hold no key for and anything above the maker’s own price, and calls the cheapest provider with your key. If it fails, the next one is tried, up to three.</li>
<li><b>Check the receipt.</b> Every request gets one: who answered, the model id they used, tokens, the list prices and the cost.</li></ol>
${callout('Each provider bills you directly, on your own account with them. Tessel does not resell inference and charges nothing for this.', 'coins')}
<h2 id="request">Send a request</h2>
${code('python', `import os
from openai import OpenAI

client = OpenAI(base_url="${API}/v1", api_key=os.environ["TESSEL_API_KEY"])
reply = client.chat.completions.create(
    model="zai/glm-5.3",
    messages=[{"role": "user", "content": "Say hello in five words."}],
)
print(reply.choices[0].message.content)
print(reply.tessel)  # receipt, provider, provider_model, cost_usd`)}
<p>Model ids are the ones on the <a href="#app-models">Models</a> page, such as <code>zai/glm-5.3</code>, <code>openai/gpt-oss-120b</code> or <code>moonshot/kimi-k3</code>. A short id like <code>glm-5.3</code> works when it is unique. Chat Completions is the only protocol today; streaming works.</p>
<h2 id="headers">Headers</h2>
<table><thead><tr><th>Header</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>X-Tessel-Providers</code></td><td>Only use these providers, for example <code>deepinfra,groq</code></td></tr>
<tr><td><code>X-Tessel-Max-Price</code></td><td>Highest input price you accept, USD per 1M tokens</td></tr>
<tr><td><code>X-Tessel-Fallbacks</code></td><td>Other models to try, in order, if every provider of the first fails (at most 3)</td></tr>
<tr><td><code>X-Tessel-Route</code></td><td>Only <code>price</code> is applied today; other values route by price and say so in <code>x-tessel-note</code></td></tr></tbody></table>
<p>Every reply carries <code>x-tessel-receipt</code>, <code>x-tessel-provider</code> and <code>x-tessel-provider-model</code>. Open a receipt with <code>GET ${API}/v1/receipts/{id}</code> or in <a href="#app-activity">Activity</a>.</p>
<h2 id="providers">Providers</h2>
<p>Anthropic, OpenAI, Google AI Studio, xAI, DeepSeek, Moonshot AI, Z.AI, MiniMax, Alibaba Cloud, Mistral AI, DeepInfra, Together AI, Fireworks AI, Groq, Cerebras, SambaNova, Nebius, Baseten, Novita AI, SiliconFlow, Crusoe, Chutes, Friendli, CoreWeave, DigitalOcean, Scaleway, OVHcloud, Vultr, Wafer, IO.NET, Tenstorrent, Inceptron, Doubleword, Ambient, GMI Cloud, Huawei Cloud, Tencent Cloud and HPC-AI. Amazon Bedrock, Azure, Google Vertex AI and Modal are not supported yet.</p>
<h2 id="data">What is stored</h2>
<ul><li>Tessel API keys: only a hash.</li><li>Provider keys: encrypted with AES-256-GCM; the encryption key is a server secret.</li><li>Requests: the receipt only, never your prompt or the reply, kept for 30 days.</li></ul>
<p>Deleting your account in <a href="#app-settings">Settings</a> removes all of it at once. The gateway’s code is open: see <a href="https://github.com/tessel-cc/tessel/tree/main/api" target="_blank" rel="noopener">api/ on GitHub</a>.</p>` },
    ] },
    { g: 'Tessel Client', items: [
      { id: 'install', icon: 'term', title: 'Install & Launch', h1: 'Install & Launch',
        lead: 'The Tessel Client is a small background service. It masks private data locally, verifies the confidential channel and launches your coding tools without editing their config.',
        html: `<h2 id="install-client">Install</h2>
${code('macOS / Linux', 'curl -fsSL https://tessel.cc/install.sh | sh')}
${code('Windows (PowerShell)', 'irm https://tessel.cc/install.ps1 | iex')}
<p>The installer adds the <code>tessel</code> command and starts the service on <code>http://127.0.0.1:8784</code>.</p>
<h2 id="connect">Connect your API key</h2>
${code('bash', 'tessel login            # opens the Console to approve this device\ntessel status           # shows the key, the TEE check and the routing mode')}
${callout('Your key is kept in the operating system’s keychain. The client never writes it to tool config files.', 'key')}
<h2 id="launch">Launch tools</h2>
<table><thead><tr><th>Command</th><th>Starts</th></tr></thead><tbody>
<tr><td><code>tessel cc</code></td><td>Claude Code, pointed at the local gateway</td></tr>
<tr><td><code>tessel codex</code></td><td>Codex CLI</td></tr>
<tr><td><code>tessel opencode</code></td><td>OpenCode</td></tr>
<tr><td><code>tessel gemini</code></td><td>Gemini CLI</td></tr>
<tr><td><code>tessel env</code></td><td>Prints the variables to set up any other tool by hand</td></tr></tbody></table>
<h2 id="manual">Manual setup</h2>
<p>Any OpenAI-, Anthropic- or Gemini-compatible tool can use the client directly. Point it at <code>http://127.0.0.1:8784/v1</code> and use any non-empty key: the client adds your real key on the way out.</p>` },
      { id: 'local-privacy', icon: 'mask', title: 'Local Privacy Protection', h1: 'Local Privacy Protection',
        lead: 'A small model in the Tessel Client finds sensitive values in your prompts and swaps them for placeholders before anything leaves your machine.',
        html: `<h2 id="masking">Masking and restoring</h2>
<p>API keys, passwords, names, emails, phone numbers and addresses are replaced with typed placeholders such as <code>[API_KEY_1]</code> or <code>[EMAIL_1]</code>. When the reply streams back, the client puts the real values back in place, so your tools see the original text.</p>
<table><thead><tr><th>You write</th><th>Provider receives</th></tr></thead><tbody>
<tr><td><code>sk-live-4f9a2c71d0e8</code></td><td><code>[API_KEY_1]</code></td></tr>
<tr><td><code>Maya Chen</code></td><td><code>[NAME_1]</code></td></tr>
<tr><td><code>maya@northwind.co</code></td><td><code>[EMAIL_1]</code></td></tr></tbody></table>
<h2 id="history">History scanning</h2><p>Long agent sessions resend earlier turns. The client scans the whole conversation each time, so a secret pasted ten turns ago is still masked.</p>
<h2 id="vault">Privacy Vault</h2><p>The mapping between placeholders and real values stays in an encrypted vault on your machine and is cleared when the session ends.</p>
<h2 id="rules">Filter rules</h2>
${code('toml', '# ~/.tessel/filters.toml\n[[rule]]\nname = "internal hosts"\npattern = "\\\\b[a-z0-9-]+\\\\.corp\\\\.example\\\\b"\nreplace = "HOST"')}
<p>Read how the model behind masking was built in the <a href="#grain">Grain research article</a>.</p>` },
      { id: 'routing', icon: 'route', title: 'Smart Provider Routing', h1: 'Smart Provider Routing',
        lead: 'Each session is matched to one provider when it starts. Your priorities decide which provider wins.',
        html: `<h2 id="modes">Routing modes</h2>
<table><thead><tr><th>Mode</th><th>Ranks providers by</th><th>Good for</th></tr></thead><tbody>
<tr><td><b>Price</b></td><td>Lowest effective price</td><td>Batch jobs, evals</td></tr>
<tr><td><b>Speed</b></td><td>Time to first token and tokens per second</td><td>Chat, autocomplete</td></tr>
<tr><td><b>Reliability</b></td><td>Success rate over the last hour</td><td>Long agent runs</td></tr>
<tr><td><b>Balanced</b></td><td>A weighted mix of all three</td><td>Everything else</td></tr></tbody></table>
<h2 id="sessions">Sticky sessions</h2><p>A session stays with its provider so prompt caches keep working. If the provider fails, Tessel moves the session to the next eligible provider of the same model.</p>
<h2 id="fallbacks">Fallback models</h2><p>Only when you list fallbacks will Tessel switch models. It tries them in order; with none listed it returns an error instead.</p>
${code('json', '{\n  "model": "anthropic/claude-sonnet-5.5",\n  "tessel": { "route": "speed", "fallbacks": ["anthropic/claude-haiku-5.5"], "max_price": 1.2 }\n}')}` },
    ] },
    { g: 'Integrations', items: [
      { id: 'agents', icon: 'plug', title: 'AI Coding Tools & Agents', h1: 'AI Coding Tools & Agents',
        lead: 'Use Tessel with the coding agents and design tools you already run.',
        html: `<h2 id="let-agent">Let your agent set it up</h2><p>Paste this prompt into your coding agent:</p>
${code('prompt', `Set up Tessel as the model provider for this coding agent. Follow ${API}/v1/setup/agent.md step by step. Ask me for a setup code when you need one. Never print or paste the API key anywhere.`)}
<h2 id="tools">Supported tools</h2>
<table><thead><tr><th>Tool</th><th>Protocol</th><th>Setup</th></tr></thead><tbody>
<tr><td>Claude Code</td><td>Anthropic Messages</td><td><code>tessel cc</code> or <code>ANTHROPIC_BASE_URL=${API}</code></td></tr>
<tr><td>Codex CLI</td><td>OpenAI Responses</td><td><code>tessel codex</code></td></tr>
<tr><td>OpenCode</td><td>OpenAI Chat</td><td><code>tessel opencode</code></td></tr>
<tr><td>Gemini CLI</td><td>Gemini</td><td><code>tessel gemini</code></td></tr>
<tr><td>Cursor, Zed, Cline</td><td>OpenAI Chat</td><td>Custom base URL <code>${API}/v1</code></td></tr></tbody></table>
<h2 id="cleanup">Clean up</h2><p>To remove Tessel from an agent, use the Clean up prompt on the <a href="#developers">landing page</a> or run <code>tessel unlink</code>.</p>` },
      { id: 'sdk', icon: 'code', title: 'SDK & Multi-Protocol API', h1: 'SDK & Multi-Protocol API',
        lead: 'One key works across three protocols. Pick the one your code already speaks.',
        html: `<h2 id="endpoints">Endpoints</h2>
<table><thead><tr><th>Protocol</th><th>Endpoint</th></tr></thead><tbody>
<tr><td>OpenAI Chat Completions</td><td><code>POST ${API}/v1/chat/completions</code></td></tr>
<tr><td>OpenAI Responses</td><td><code>POST ${API}/v1/responses</code></td></tr>
<tr><td>Anthropic Messages</td><td><code>POST ${API}/v1/messages</code></td></tr>
<tr><td>Gemini</td><td><code>POST ${API}/v1beta/models/{model}:generateContent</code></td></tr>
<tr><td>Model list</td><td><code>GET ${API}/v1/models</code></td></tr></tbody></table>
<h2 id="models">Model names</h2><p>Models are named <code>vendor/model</code>, for example <code>anthropic/claude-haiku-5.5</code>, <code>openai/gpt-6-luna</code>, <code>zai/glm-5.3-flash</code> or <code>moonshot/kimi-k3</code>. See every model and its live price in <a href="#app-models">Models</a>.</p>
<h2 id="typescript">TypeScript</h2>
${code('typescript', `import OpenAI from "openai";

const client = new OpenAI({ baseURL: "${API}/v1", apiKey: process.env.TESSEL_API_KEY });
const stream = await client.chat.completions.create({
  model: "anthropic/claude-haiku-5.5",
  messages: [{ role: "user", content: "Write a haiku about routing." }],
  stream: true,
});
for await (const chunk of stream) process.stdout.write(chunk.choices[0]?.delta?.content ?? "");`)}
<h2 id="headers">Routing headers</h2>
<table><thead><tr><th>Header</th><th>Values</th></tr></thead><tbody>
<tr><td><code>X-Tessel-Route</code></td><td><code>price</code>, <code>speed</code>, <code>reliability</code>, <code>balanced</code></td></tr>
<tr><td><code>X-Tessel-Max-Price</code></td><td>Highest input price per 1M tokens, in USD</td></tr>
<tr><td><code>X-Tessel-Fallbacks</code></td><td>Comma-separated model names, in order</td></tr></tbody></table>` },
      { id: 'gateways', icon: 'layers', title: 'Local Gateways', h1: 'Local Gateways',
        lead: 'Already route traffic through a local gateway? Add Tessel as an upstream.',
        html: `<h2 id="litellm">LiteLLM</h2>
${code('yaml', `model_list:
  - model_name: haiku
    litellm_params:
      model: openai/anthropic/claude-haiku-5.5
      api_base: ${API}/v1
      api_key: os.environ/TESSEL_API_KEY`)}
<h2 id="switchers">Config switchers</h2><p>Tools that switch provider profiles for Claude Code or Codex can use Tessel as one more profile: set the base URL to <code>${API}</code> and the key to your Tessel key.</p>
${callout('Masking happens in the Tessel Client. If your gateway sits between your tools and the client, point the gateway at <code>http://127.0.0.1:8784</code> to keep it.')}` },
      { id: 'errors', icon: 'alert', title: 'Errors', h1: 'Errors',
        lead: 'Errors follow the shape of the protocol you called, with Tessel’s details added.',
        html: `<h2 id="shape">Error shape</h2>
${code('json', '{\n  "error": {\n    "type": "no_eligible_provider",\n    "message": "No provider of anthropic/claude-opus-5.5 is under your max price.",\n    "tessel": { "request_id": "4b9e02c7d1fa", "retry_after": 12 }\n  }\n}')}
<h2 id="codes">Status codes</h2>
<table><thead><tr><th>Status</th><th>Type</th><th>What to do</th></tr></thead><tbody>
<tr><td>400</td><td><code>invalid_request</code></td><td>Fix the request body.</td></tr>
<tr><td>401</td><td><code>invalid_api_key</code></td><td>Check the key, or create a new one.</td></tr>
<tr><td>402</td><td><code>insufficient_credits</code></td><td>Add credits in the Console.</td></tr>
<tr><td>404</td><td><code>model_not_found</code></td><td>Check the model name in Models.</td></tr>
<tr><td>429</td><td><code>rate_limited</code></td><td>Wait for <code>Retry-After</code> seconds.</td></tr>
<tr><td>503</td><td><code>no_eligible_provider</code></td><td>Raise your max price or add fallbacks.</td></tr>
<tr><td>504</td><td><code>provider_timeout</code></td><td>Retry; the session moves to another provider.</td></tr></tbody></table>` },
    ] },
    { g: 'Platform', items: [
      { id: 'pricing', icon: 'coins', title: 'Pricing & Billing', h1: 'Pricing & Billing',
        lead: 'Providers set their own prices. You pay the price of the provider that served each request, never more than the vendor’s official rate.',
        html: `<h2 id="open-market">Open-market prices</h2><p>Every model page shows the official vendor price next to the live offers. The Market on the <a href="#market">landing page</a> shows how one session is matched.</p>
<h2 id="effective">Effective price</h2><p>Effective price counts cached tokens, retries and output length, so you can compare providers on what you actually pay.</p>
<h2 id="protection">Billing protection</h2><ul><li>Failed requests are not charged.</li><li>Requests that fail a model check are refunded automatically.</li><li>You can set a hard spending limit per key.</li></ul>
<h2 id="credits">Credits</h2><p>Tessel is prepaid. Add credits in <a href="#app-credits">Credits</a>; each request’s charge appears in <a href="#app-activity">Activity</a>.</p>` },
      { id: 'privacy-security', icon: 'shield', title: 'Privacy, Security & Model Authenticity', h1: 'Privacy, Security & Model Authenticity',
        lead: 'Distillation opens the market: the less trust you need, the more providers can compete. Here is how Tessel reduces the trust you need at each step.',
        html: `<h2 id="privacy-filter">Privacy filter</h2><p>A local model in the Tessel Client masks sensitive data before it leaves your machine. See <a href="#docs-local-privacy">Local Privacy Protection</a>.</p>
<h2 id="confidential-routing">Confidential routing</h2><p>Requests and responses pass through a gateway that runs in a trusted execution environment (TEE). Tessel’s own staff can see metadata such as model and token counts, never contents. The client verifies the TEE’s attestation on every connection.</p>
<h2 id="hidden-identity">Hidden identity</h2><p>Providers receive the request without your account, IP address or location.</p>
<h2 id="model-authenticity">Model authenticity</h2><p>Tessel sends hidden test prompts to every provider and compares their outputs with the model’s fingerprint. Providers that serve a different, quantized or downgraded model are excluded and their charges refunded. The tests check behaviour, not weights.</p>
<h2 id="security-scanner">Security scanner</h2><p>Tool calls in replies are compared with the tools your agent declared. Undeclared or suspicious calls are flagged before your agent runs them.</p>
<h2 id="trust-models">Trust models</h2>
<table><thead><tr><th>Party</th><th>Sees</th><th>Never sees</th></tr></thead><tbody>
<tr><td>Your machine</td><td>Everything</td><td>—</td></tr>
<tr><td>Tessel</td><td>Model, token counts, price</td><td>Prompt and reply contents</td></tr>
<tr><td>Provider</td><td>Masked prompt and reply</td><td>Your identity, IP, masked values</td></tr></tbody></table>` },
      { id: 'metrics', icon: 'pulse', title: 'Model Metrics & Request Logs', h1: 'Model Metrics & Request Logs',
        lead: 'What the Console measures, what the Activity log keeps and for how long.',
        html: `<h2 id="metrics-def">Model metrics</h2><table><thead><tr><th>Metric</th><th>Meaning</th></tr></thead><tbody>
<tr><td>TTFT</td><td>Time to first token, median over the last hour</td></tr>
<tr><td>Throughput</td><td>Output tokens per second after the first token</td></tr>
<tr><td>Uptime</td><td>Share of requests that succeeded on the first provider</td></tr>
<tr><td>Effective price</td><td>What requests actually cost per 1M input tokens</td></tr></tbody></table>
<h2 id="activity">Activity log</h2><p>Each request records its time, model, provider, tokens, latency and charge. Prompt and reply contents are not stored by Tessel.</p>
<h2 id="retention">Retention and deletion</h2><p>Activity rows are kept for 30 days. You can delete any row, or clear the whole log, from <a href="#app-activity">Activity</a>.</p>` },
    ] },
  ];
  const PROV = [
    { g: 'Get Started', items: [
      { id: 'p-overview', icon: 'book', title: 'Provider overview', h1: 'Provide on Tessel',
        lead: 'Sell inference on an open market. Set your price, pass the model tests and get matched with buyers automatically.',
        html: `<h2 id="how">How it works</h2><ol class="steps"><li><b>Register a node</b> with the models you serve and your prices.</li><li><b>Pass the tests.</b> Tessel checks that your model matches its fingerprint and that your endpoint is healthy.</li><li><b>Get matched.</b> Sessions route to you when you are the best offer for a buyer’s priorities.</li><li><b>Get paid</b> for every successful request, weekly.</li></ol>
<p>Ready? Start in <a href="#provide-setup">Provide → Set up</a>.</p>` },
      { id: 'p-requirements', icon: 'server', title: 'Requirements', h1: 'Requirements',
        lead: 'What a node needs before it can receive traffic.',
        html: `<h2 id="hardware">Hardware</h2><ul><li>GPUs with confidential computing support for TEE routing (optional, but TEE nodes rank higher).</li><li>A stable public HTTPS endpoint with TLS 1.3.</li></ul>
<h2 id="software">Software</h2><ul><li>An OpenAI-compatible server (vLLM, SGLang, TensorRT-LLM or your own).</li><li>The <code>tessel-node</code> agent, which reports health and runs attestation.</li></ul>
<h2 id="policy">Policy</h2><ul><li>No logging of prompt or reply contents.</li><li>Serve the exact model and precision you list.</li></ul>` },
    ] },
    { g: 'Operate', items: [
      { id: 'p-node', icon: 'term', title: 'Run a node', h1: 'Run a node',
        lead: 'Install the node agent and connect it to your account.',
        html: `<h2 id="install-node">Install</h2>${code('bash', 'curl -fsSL https://tessel.cc/node.sh | sh\ntessel-node login --code <setup-code>\ntessel-node serve --upstream http://localhost:8000/v1')}
<h2 id="health">Health checks</h2><p>The agent answers health probes every 30 seconds and reports latency and queue depth. Nodes that fail three probes in a row stop receiving new sessions until they recover.</p>` },
      { id: 'p-pricing', icon: 'coins', title: 'Pricing & payouts', h1: 'Pricing & payouts',
        lead: 'You set prices per model, per 1M input and output tokens.',
        html: `<h2 id="set-prices">Setting prices</h2><p>Prices can change at any time and apply to new sessions. You can never charge more than the vendor’s official price.</p>
<h2 id="payouts">Payouts</h2><p>Earnings settle weekly, minus Tessel’s 5% market fee. Refunds for failed model checks are deducted from that week’s earnings.</p>` },
      { id: 'p-tests', icon: 'shield', title: 'Model tests', h1: 'Model tests & attestation',
        lead: 'How Tessel checks that you serve the model you list.',
        html: `<h2 id="fingerprint">Fingerprints</h2><p>Hidden prompts are mixed into normal traffic. Their output distributions are compared with each model’s reference fingerprint. A mismatch excludes the node from that model until it passes again.</p>
<h2 id="tee">Attestation</h2><p>TEE nodes publish an attestation report that the Tessel Client verifies before sending a request.</p>` },
    ] },
  ];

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
        tabs: [{ id: 'user', label: 'User Docs', href: 'docs' }, { id: 'provider', label: 'Provider Docs', href: 'docs-p-overview' }],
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
      const live = !!(T.api && T.api.live);
      if (p.id === 'byok') {
        if (!live && T.api && T.api.base && !T.api.checked) return `<p class="dsoon"><span class="soon">Checking</span> Checking whether the gateway answers…</p>`;
        return live
          ? `<p class="dsoon"><span class="soon on">Live</span> The gateway is open for bring-your-own-keys use at <code>${T.esc(T.api.base)}</code>.</p>`
          : T.api && T.api.inClaude && T.api.base
            ? `<p class="dsoon"><span class="soon on">Live</span> The gateway runs at <code>${T.esc(T.api.base)}</code> for <a href="https://tessel.cc/#docs-byok" target="_blank" rel="noopener">tessel.cc</a>. This copy of the site, inside Claude, uses your Claude account instead.</p>`
            : `<p class="dsoon"><span class="soon">In development</span> The gateway is not reachable from this page right now. This page describes how it works.</p>`;
      }
      return live
        ? `<p class="dsoon"><span class="soon">In development</span> Most of what these docs describe is not open yet. Live today: model prices, and the API with your own provider keys (see <a href="#docs-byok">Bring Your Own Keys</a>).</p>`
        : `<p class="dsoon"><span class="soon">In development</span> The Tessel API and client are not open yet. These docs describe how they will work. Model prices on the <a href="#app-models">Models</a> page are live.</p>`;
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
