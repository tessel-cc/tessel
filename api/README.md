# Tessel API gateway (bring your own keys)

One API over the providers you already pay. It sends each request to the provider that fits your route (**the lowest price, the fastest replies, the highest success rate, or a balance of the three**) among those you hold a key for, and speaks three protocols: OpenAI Chat Completions, Anthropic Messages and Gemini `generateContent`. It runs as a [Cloudflare Worker](https://developers.cloudflare.com/workers/) with a [D1](https://developers.cloudflare.com/d1/) database.

Tessel does not resell anything here. You add your own keys for the providers you already use (DeepInfra, Groq, Z.AI and so on). Tessel compares their public list prices for the model you ask for, calls the one your route picks with **your** key and gives you a receipt. Each provider bills you directly.

> [!NOTE]
> **Status.** Version 0.2.0, live at **`https://api.tessel.cc`**, the address in `<meta name="tessel-api">` in [`index.html`](../index.html). The Worker's own address, `https://tessel-api.tessel-cc.workers.dev`, answers too.
>
> Checked against the live deployment: health, models, providers, statistics, the errors for a missing or wrong key or sign-in, CORS and unknown endpoints. All three protocols, the four routes, retries, streaming, sealing and receipts are covered by the [tests](#tests) against mock providers. The Anthropic and Gemini protocols and the speed, reliability and balanced routes have not yet been tried against a real provider.

---

## Contents

1. [How a request is routed](#how-a-request-is-routed)
2. [Endpoints](#endpoints)
3. [Use it from code](#use-it-from-code)
4. [Request headers](#request-headers)
5. [What comes back](#what-comes-back)
6. [Errors](#errors)
7. [Supported providers](#supported-providers)
8. [Security and data](#security-and-data)
9. [Limits](#limits)
10. [Run it locally](#run-it-locally)
11. [Tests](#tests)
12. [Deploy](#deploy)
13. [Tessel Chat](#tessel-chat)
14. [Files](#files)

---

## How a request is routed

1. **Find the model.** `model` is a Tessel model id such as `zai/glm-5.3`, or its short form `glm-5.3` when that is unique. The list comes from the site's price data, [`assets/data/market.json`](../assets/data/market.json), built hourly from [models.dev](https://models.dev).
2. **Collect the offers.** Every provider that lists the model, with its input, output and cache prices per 1M tokens and the model id it uses in its own API.
3. **Keep the eligible ones.** An offer is eligible when
   - the gateway can call that provider (see [Supported providers](#supported-providers)),
   - you have saved a key for it,
   - it is in your `X-Tessel-Providers` list, if you sent one,
   - its input price is not above the model maker's own price, and
   - its input price is not above your `X-Tessel-Max-Price`, if you sent one.
4. **Order them by your route** (`X-Tessel-Route`, see [Routes](#routes) below). On `price`, the default: input price first, then output price, with the maker winning a tie.
5. **Call the first.** The provider's model id replaces Tessel's, and your key for that provider is used. If the provider is down, rate-limited, refuses the key or does not know the model (HTTP 401, 402, 403, 404, 408, 409, 425, 429, 5xx, or a timeout), the next offer is tried. At most three providers are tried per request. A request the provider refuses for its content (other 4xx) is returned to you as it is, and not retried elsewhere.
6. **Fallback models.** Models listed in `X-Tessel-Fallbacks` are tried, in the same route order, after the offers for `model`, within the same limit of three attempts. Tessel never switches models unless you list fallbacks. If `model` itself is unknown, the first fallback Tessel knows is used instead.
7. **Write the receipt.** Who answered, the route, the prices used, tokens, cost, time to first token, every attempt and the offers considered (with their measured figures on routes other than `price`).

Every route keeps the same eligibility rules, so no route ever picks an offer above the maker's price or your `X-Tessel-Max-Price`.

### Routes

| `X-Tessel-Route` | Order |
|---|---|
| `price` (default) | Lowest input price first, then output price. While prices hold the same provider keeps winning, so its prompt cache keeps working. |
| `speed` | Shortest expected time for a typical reply (300 output tokens): time to first token plus 300 tokens at the measured output speed. Offers with nothing measured count as the median of the others. |
| `reliability` | Highest success rate first, then cheapest. |
| `balanced` | The price, speed and reliability ranks added up, with price counted twice. |

**What is measured.** Every attempt made through Tessel adds to one row per provider, model and UTC day: whether it was answered, its time to first token (streamed answers) and its output tokens per second. Routing reads the last 7 days. A provider counts as failing when it is down, overloaded, rate-limited or times out (0, 404, 408, 409, 425, 429 and 5xx); a refused key or a refused request counts against neither side. A success rate starts from one imagined success and one imagined failure, so a provider with no history sits in the middle rather than at either end. The rows hold counts and times only: no user, key, prompt or reply. They are public at `GET /v1/stats`, for pairs with at least five answers, and deleted after 30 days.

---

## Endpoints

| Method and path | Auth | What it does |
|---|---|---|
| `GET /v1/health` | none | `ok`, `version`, and whether the price data, encryption and database are ready. The site calls this to decide whether to use the gateway. |
| `GET /v1/models` | none | OpenAI-style model list. Each model has its maker's price and its offers, with prices per 1M tokens, the provider's own model id, `byok: true` when the gateway can call that provider, and `eligible: true` when the offer is not above the maker's price. |
| `GET /v1/providers` | none | Every provider the gateway can call, with its name. |
| `GET /v1/stats` | none | Measured success rate, time to first token and output speed per provider and model over the last 7 days, for pairs with at least five answers. |
| `POST /v1/chat/completions` | key or session | OpenAI Chat Completions, streaming or not. |
| `POST /v1/messages` | key or session | Anthropic Messages, streaming or not. Text, images, tools and tool results are carried over; extended thinking and Anthropic-only options (`top_k`, `metadata`, `cache_control`) are not sent on. |
| `POST /v1beta/models/{model}:generateContent` | key or session | Gemini. `:streamGenerateContent?alt=sse` streams. Text, images, function declarations, calls and responses are carried over; safety settings, cached content and thinking are not sent on. `/v1/models/…` works too. |
| `GET /v1/receipts/{id}` | key or session | One receipt, only for its owner. |
| `GET /v1/free-chat` | none, or session | [Tessel Chat](#tessel-chat): whether it is open, the model, and how many free messages you have left today. |
| `POST /v1/free-chat` | none, or session; tessel.cc only | Tessel Chat: `{"messages": [{"role": "user", "content": "…"}]}`, answered by Claude as a stream of server-sent events. |
| `GET /v1/account` | session | You, your Tessel API keys, your provider keys (last four characters only) and usage over 30 days. |
| `DELETE /v1/account` | session | Deletes your account, keys, provider keys and receipts. |
| `GET /v1/account/activity?limit=50` | session | Your latest receipts (at most 200). |
| `POST /v1/account/keys` | session | Creates a Tessel API key, `{"name": "…"}`. The full key is in this reply only. |
| `DELETE /v1/account/keys/{id}` | session | Revokes a Tessel API key. |
| `PUT /v1/account/providers/{provider}` | session | Saves your key for a provider, `{"key": "…"}`. |
| `DELETE /v1/account/providers/{provider}` | session | Removes it. |
| `POST /v1/account/providers/{provider}/check` | session | Calls the provider's `GET /models` with your saved key and says whether it worked. |

**Auth.** Send `Authorization: Bearer <token>`. For the Anthropic and Gemini protocols a Tessel API key also works the way their SDKs send it: `x-api-key`, `x-goog-api-key` or `?key=`.

- A **Tessel API key** (`tsl_` followed by 40 letters and digits) works for the three chat protocols, receipts and the model list.
- A **session** is a Privy access token from signing in on [tessel.cc](https://tessel.cc). The console sends it for you. Account endpoints accept only a session, so a leaked API key cannot read or change your provider keys.

---

## Use it from code

Create a Tessel API key and add at least one provider key in the console, on [API keys](https://tessel.cc/#app-keys). Then any OpenAI SDK works:

```python
import os
from openai import OpenAI

client = OpenAI(base_url="https://api.tessel.cc/v1", api_key=os.environ["TESSEL_API_KEY"])
reply = client.chat.completions.create(
    model="zai/glm-5.3",
    messages=[{"role": "user", "content": "Say hello in five words."}],
    extra_headers={"X-Tessel-Max-Price": "0.5"},
)
print(reply.choices[0].message.content)
print(reply.tessel)  # {'receipt': ..., 'provider': ..., 'provider_model': ..., 'cost_usd': ...}
```

```bash
curl https://api.tessel.cc/v1/chat/completions \
  -H "Authorization: Bearer $TESSEL_API_KEY" \
  -H "Content-Type: application/json" \
  -H "X-Tessel-Providers: deepinfra,groq" \
  -H "X-Tessel-Route: speed" \
  -d '{"model": "openai/gpt-oss-120b", "stream": true, "messages": [{"role": "user", "content": "Hi"}]}'
```

The Anthropic SDK takes the address without `/v1`:

```python
import os
import anthropic

client = anthropic.Anthropic(base_url="https://api.tessel.cc", api_key=os.environ["TESSEL_API_KEY"])
reply = client.messages.create(
    model="moonshot/kimi-k3",
    max_tokens=200,
    messages=[{"role": "user", "content": "Say hello in five words."}],
)
print(reply.content[0].text)
```

And so does the Google Gen AI SDK:

```python
import os
from google import genai

client = genai.Client(api_key=os.environ["TESSEL_API_KEY"], http_options={"base_url": "https://api.tessel.cc"})
reply = client.models.generate_content(model="deepseek/deepseek-v4-pro", contents="Say hello in five words.")
print(reply.text)
```

The model is always a Tessel model id from `GET /v1/models`, whichever protocol you use.

---

## Request headers

| Header | Values | Default |
|---|---|---|
| `X-Tessel-Route` | `price`, `speed`, `reliability`, `balanced` (see [Routes](#routes)) | `price` |
| `X-Tessel-Max-Price` | Highest input price you accept, in USD per 1M tokens, for example `0.5` | none |
| `X-Tessel-Providers` | Comma-separated provider ids to allow, for example `deepinfra,groq` | all you hold keys for |
| `X-Tessel-Fallbacks` | Comma-separated model ids to try, in order, if every offer for `model` fails (at most 3) | none |

On the OpenAI protocol the body is passed on to the provider as you sent it, apart from `model`; the Anthropic and Gemini protocols are translated to it first. For a stream the gateway asks for usage at the end (`stream_options.include_usage`) so it can price the request; if a provider refuses that option, the request is sent again without it. `n` above 1 is refused.

---

## What comes back

The provider's reply, with these headers:

| Header | Example |
|---|---|
| `x-tessel-receipt` | `req_7Qm2…` |
| `x-tessel-model` | `zai/glm-5.3` |
| `x-tessel-provider` | `deepinfra` |
| `x-tessel-provider-model` | `zai-org/GLM-5.3` |
| `x-tessel-route` | `price` |
| `x-tessel-cost-usd` | `0.0000048` (not for streams: the cost is known only at the end; read it from the receipt) |

A reply that is not streamed also gets a `tessel` object:

```json
"tessel": { "receipt": "req_7Qm2…", "model": "zai/glm-5.3", "provider": "deepinfra", "provider_model": "zai-org/GLM-5.3", "cost_usd": 0.0000048 }
```

**Cost** is worked out from the provider's list prices and the token counts it reports, with cached input tokens at the cache price. It is an estimate: your provider's invoice is what you pay.

---

## Errors

Errors come in each protocol's own shape, so its SDK shows them as they are: OpenAI `{"error": {"message", "type", "code"}}` on `/v1/chat/completions` and the other endpoints, Anthropic `{"type": "error", "error": {"type", "message"}}` on `/v1/messages`, and Google `{"error": {"code", "message", "status"}}` on the Gemini paths. The codes below are in each.

| Status | `code` | When |
|---|---|---|
| 400 | `missing_model`, `missing_messages`, `unsupported_n`, `invalid_json`, `invalid_max_price`, `invalid_route` | The request is not usable. |
| 400 | `missing_max_tokens`, `invalid_message`, `invalid_image`, `unsupported_block`, `missing_contents` | An Anthropic or Gemini request is not usable. |
| 400 | `no_provider_key` | You hold no key for any provider of this model. `error.providers` lists the ones that would work. |
| 400 | `no_supported_provider` | No provider of this model can be called by the gateway yet. |
| 400 | `no_allowed_provider`, `over_max_price`, `above_maker_price` | Your `X-Tessel-Providers` or `X-Tessel-Max-Price` left nothing, or every offer costs more than the maker's own price. |
| 401 | `missing_api_key`, `invalid_api_key`, `invalid_session` | No key, an unknown or revoked key, or an expired sign-in. |
| 403 | `session_required` | Account endpoints need a session, not an API key. |
| 404 | `model_not_found`, `not_found` | Unknown model or endpoint. |
| 413 | `body_too_large` | The body is over 4 MB. |
| 429 | `rate_limited` | Over the per-minute limit. |
| 4xx | `provider_error` | The provider refused the request; its message is passed on. |
| 502, 429, 504 | `all_providers_failed` | Every attempt failed. 429 when the last one was rate-limited, 504 when all timed out. |
| 503 | `not_configured`, `market_unavailable` | The gateway is missing its master key, or has never loaded the price data. |

Failed requests that reached a provider still get a receipt (`x-tessel-receipt`), so you can see what was tried.

---

## Supported providers

The gateway calls providers through their OpenAI-compatible endpoints with `Authorization: Bearer <your key>`. The ids are the [models.dev](https://models.dev) provider ids.

| id | Provider | id | Provider |
|---|---|---|---|
| `anthropic` | Anthropic | `crusoe` | Crusoe |
| `openai` | OpenAI | `chutes` | Chutes |
| `google` | Google AI Studio | `friendli` | Friendli |
| `xai` | xAI | `wandb` | CoreWeave |
| `deepseek` | DeepSeek | `digitalocean` | DigitalOcean |
| `moonshotai` | Moonshot AI | `scaleway` | Scaleway |
| `zai` | Z.AI | `ovhcloud` | OVHcloud |
| `minimax` | MiniMax | `vultr` | Vultr |
| `alibaba` | Alibaba Cloud | `wafer.ai` | Wafer |
| `mistral` | Mistral AI | `io-net` | IO.NET |
| `deepinfra` | DeepInfra | `tenstorrent` | Tenstorrent |
| `togetherai` | Together AI | `inceptron` | Inceptron |
| `fireworks-ai` | Fireworks AI | `doubleword` | Doubleword |
| `groq` | Groq | `ambient` | Ambient |
| `cerebras` | Cerebras | `gmicloud` | GMI Cloud |
| `sambanova` | SambaNova | `huawei-maas` | Huawei Cloud |
| `nebius` | Nebius | `tencent-tokenhub` | Tencent Cloud |
| `baseten` | Baseten | `hpc-ai` | HPC-AI |
| `novita-ai` | Novita AI | | |

The base URLs are in [`src/providers.js`](src/providers.js). **Not supported yet:** Amazon Bedrock, Azure, Google Vertex AI, Cloudflare Workers AI and Modal, which need request signing or per-account URLs. Their offers still show on the Models page but are never chosen.

**Why not OpenRouter?** Its terms do not allow using it to build a competing service. Tessel calls providers directly instead.

---

## Security and data

- **Tessel API keys** are stored only as a SHA-256 hash, plus a hint (`tsl_…abcd`). The full key is shown once.
- **Provider keys** are sealed with AES-256-GCM before they are written to D1. The 256-bit master key is a Worker secret (`TESSEL_MASTER_KEY`), never in the code or the database. Each sealed key is bound to its user and provider (additional authenticated data `tessel-provider-key|<user>|<provider>`), so a sealed value copied to another row does not open. Only the last four characters are ever sent back.
- **Sign-in** tokens are Privy ES256 JWTs, checked against Privy's published keys (JWKS) for this app: signature, issuer `privy.io`, audience = the app id, expiry and user id.
- **No prompts or replies are stored.** A receipt holds the model, provider, route, protocol, status, token counts, prices, cost, timings, the attempts and the offers considered. Receipts are deleted after 30 days by a daily job at 03:23 UTC.
- **Provider statistics** hold counts and times per provider, model and UTC day only, with no user or key, and are deleted after 30 days by the same job.
- **Provider calls** carry only your key, `content-type`, `accept` and a `user-agent` of `tessel-gateway/<version>`. Your own headers, cookies and IP are not passed on.
- **CORS.** `/v1/account*` answers only `https://tessel.cc` and `https://www.tessel.cc`. Other endpoints allow any origin, since they need a key.
- **Deleting your account** (Settings in the console, or `DELETE /v1/account`) removes your user, API keys, provider keys and receipts at once.

---

## Limits

| | |
|---|---|
| Request body | 4 MB |
| Providers tried per request | 3 |
| Fallback models | 3 |
| Tessel API keys per account | 25 |
| Requests per minute per account | 120 (`RATE_PER_MINUTE`), counted per Worker instance |
| Upstream timeout | 60 s for a stream to start, 300 s for a full reply |
| Receipts kept | 30 days |

---

## Run it locally

Needs Node.js 20 or later.

```bash
cd api
npm install
npm run db:local
```

Create `api/.dev.vars` (it is ignored by git) with a throwaway master key:

```bash
printf 'TESSEL_MASTER_KEY=%s\n' "$(openssl rand -base64 32)" > .dev.vars
```

```bash
npm run dev
```

The gateway listens on <http://localhost:8787>. To point a local copy of the site at it, open the site with `window.TESSEL_API_BASE = "http://localhost:8787"` set before `assets/js/api.js` loads, or put the address in `<meta name="tessel-api">`. Sign-in through Privy works only on the domains allowed in the Privy dashboard.

---

## Tests

```bash
cd api
npm test
```

[`test/run.mjs`](test/run.mjs) starts `wrangler dev` with a local D1 database, two mock providers, a test signing key standing in for Privy and a small test price list, then runs 91 checks end to end: health, models, sign-in token checks, CORS, API keys (hashed, shown once, revoked), provider keys (sealed, checked, replaced, removed), routing to the cheapest key, the speed, reliability and balanced routes on measured statistics, `GET /v1/stats`, moving on when a provider fails, refused requests, the provider and price headers, fallback models, never above the maker's price, the 4 MB limit, streaming with usage and time to first token, the Anthropic Messages and Gemini protocols (plain, streamed, tools and their error shapes), receipts and their privacy, and account deletion. The mock providers and the test signing key are accepted only from `127.0.0.1` or `localhost` addresses.

---

## Deploy

You need a Cloudflare account (the free plan is enough to start) and Node.js.

**1. Sign in and create the database.**

```bash
cd api
npm install
npx wrangler login
npx wrangler d1 create tessel-api
```

Copy the `database_id` it prints into [`wrangler.toml`](wrangler.toml).

**2. Create the tables.**

```bash
npm run db:remote
```

**3. Set the master key.** It never appears on screen or in a file:

```bash
openssl rand -base64 32 | npx wrangler secret put TESSEL_MASTER_KEY
```

Keep a copy in a password manager. If it is lost, saved provider keys cannot be opened and users must add them again.

**4. Deploy.**

`wrangler.toml` serves the Worker on `api.tessel.cc` (step 6), which works only on the Cloudflare account that holds the tessel.cc zone. On any other account, put a `#` in front of the `routes` line first.

```bash
npm run deploy
```

Wrangler prints the address, `https://tessel-api.<your-subdomain>.workers.dev`. An account without a workers.dev subdomain gets one when you first open **Workers & Pages** in the dashboard, often named after your email address; to pick your own name first, change it under **Workers & Pages → Settings**. A new subdomain can take a few minutes before it answers over HTTPS. Check it with `curl <address>/v1/health`: `ok`, `encryption` and `database` should all be `true`.

**5. Point the site at it.** Put the address in [`index.html`](../index.html):

```html
<meta name="tessel-api" content="https://tessel-api.<your-subdomain>.workers.dev">
```

Commit and push. The console's API keys, Playground, Compare, Activity and Usage pages switch to the gateway for signed-in users.

**6. Serve it on api.tessel.cc.** This is how the live gateway is set up. A Worker custom domain needs the domain's DNS on Cloudflare:

1. Add `tessel.cc` as a site in Cloudflare (free plan). Cloudflare copies the existing DNS records; check that the GitHub Pages records are there (`A` records for `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, the matching `AAAA` records and `CNAME www → tessel-cc.github.io`), set to **DNS only**. Proxied records would get in the way of the HTTPS certificate GitHub Pages issues for tessel.cc.
2. At Spaceship, replace the nameservers with the two Cloudflare gives you (with DNSSEC off).
3. When the zone is active, run `npm run deploy` with the `routes` line in `wrangler.toml`. Wrangler adds the `api.tessel.cc` record and its certificate itself.
4. Set `<meta name="tessel-api" content="https://api.tessel.cc">` and push.

The GitHub Pages custom domain stays `tessel.cc`. `api.tessel.cc` belongs to the Worker only; setting it as the Pages custom domain takes the site offline.

With the DNS on Cloudflare, Cloudflare Email Routing can also forward `hello@`, `providers@` and `security@tessel.cc` to your own inbox.

**Plan.** Streaming replies are cheap in CPU time, but a busy gateway will outgrow the free plan's daily request limit. Workers Paid lifts it.

---

## Tessel Chat

A free chat on [tessel.cc/#chat](https://tessel.cc/#chat), answered by Claude through the [Anthropic SDK](https://github.com/anthropics/anthropic-sdk-typescript) and paid for from Tessel's own Claude API credits ([`src/freechat.js`](src/freechat.js)). Visitors need no key and no account.

**Switch it on.** Create an API key in the [Claude Console](https://platform.claude.com) (Settings → API keys) and add credits under Billing. A claude.ai subscription does not cover API use. Then save the key as a Worker secret, either in the Cloudflare dashboard (Workers & Pages → tessel-api → Settings → Variables and Secrets → Add → Secret, named `ANTHROPIC_API_KEY`) or with:

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

`GET /v1/health` then reports `"free_chat": true`, and the site shows its Chat links. Delete the secret, or set `FREE_CHAT = "off"`, to close chat again.

**What keeps the bill in check.** All of these are `[vars]` in [`wrangler.toml`](wrangler.toml):

| Setting | Default | What it does |
|---|---|---|
| `FREE_CHAT_MODEL` | `claude-haiku-5-5` | The Claude model that answers. Claude Haiku 5.5 costs about $0.0005 a message; `claude-opus-5-6` answers harder questions better at about 40 times the price. |
| `FREE_CHAT_EFFORT` | `low` | How much the model thinks before it answers. |
| `FREE_CHAT_MAX_TOKENS` | `4096` | The longest reply, thinking included. |
| `FREE_CHAT_DAILY_USD` | `5` | The most all visitors together may spend in a UTC day, worked out from the token counts the API returns. Chat closes until 00:00 UTC when it is reached. |
| `FREE_CHAT_PER_VISITOR` | `15` | Messages per visitor per UTC day. |
| `FREE_CHAT_PER_USER` | `50` | Messages per signed-in user per UTC day. |

Each message is at most 4,000 characters, only the newest 20 messages of a conversation are sent, and only tessel.cc may call the chat from a browser. A spend limit on the key's workspace in the Claude Console is a good second guard.

**Data.** No message text is stored. D1 keeps counts per UTC day in `free_chat_usage`: messages, tokens and cost for everyone together, and per visitor under a hash of their network address that changes daily (or a hash of their user id when signed in). Per-visitor rows are deleted after two days. Anthropic receives the conversation to answer it.

**Model notes.** Claude Haiku 5.5 thinks before it answers when it needs to; only the answer is streamed to the page. When a safety classifier declines a request, the page says so; Haiku has no server-side fallback. With `FREE_CHAT_MODEL` set to an Opus, Sonnet or Fable model, the gateway turns on Anthropic's server-side refusal fallbacks (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`), so a declined request can be answered by another Claude model. Claude Opus 5.6 needs 30-day data retention on the Anthropic account (not zero data retention).

---

## Files

```
api/
├── wrangler.toml      Worker settings, D1 binding, daily cron, public vars
├── schema.sql         D1 tables: users, api_keys, provider_keys, requests, provider_stats, free_chat_usage
├── package.json
├── src/
│   ├── index.js       router, CORS, health, models, stats, account, keys, receipts
│   ├── chat.js        /v1/chat/completions: routing, retries, streaming, receipts
│   ├── anthropic.js   /v1/messages: Anthropic Messages to and from Chat Completions
│   ├── gemini.js      Gemini generateContent to and from Chat Completions
│   ├── stats.js       measured success rate and speed, route ordering, /v1/stats
│   ├── freechat.js    /v1/free-chat: Tessel Chat on Claude, daily limits and budget
│   ├── providers.js   provider ids, names and OpenAI-compatible base URLs
│   ├── market.js      loads and caches the price data
│   ├── auth.js        Tessel API keys and Privy JWT checks
│   ├── vault.js       AES-256-GCM sealing of provider keys
│   └── util.js        errors, JSON, ids, hashing
└── test/
    └── run.mjs        end-to-end tests with mock providers and a mock Anthropic API
```
