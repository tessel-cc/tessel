<div align="center">

<img src="brand/x/tessel-x-avatar.png" width="88" alt="Tessel mark: an ink planet with a purple ring around it, on cream">

# Tessel

**The open market for AI inference.**

Tessel compares what every provider charges for the same model and sends each request to the cheapest, fastest or most reliable one you hold a key for, with a receipt you can check.

[tessel.cc](https://tessel.cc) · [X @tesselcc_](https://x.com/tesselcc_) · [Docs](https://tessel.cc/#docs) · [Console](https://tessel.cc/#app-models) · [Roadmap](https://tessel.cc/#roadmap)

<img src="docs/media/gif/hero.gif" width="760" alt="The Tessel hero: a large dome of small dots in 3D standing on rings of dots, with purple arcs between points on it and a card below with the number of public price offers">

</div>

## Quick start

Use Tessel without installing anything. It takes about two minutes.

1. Open [tessel.cc](https://tessel.cc) and **Sign in** with an email code or a wallet.
2. In the console, open **API keys**. Under **Your provider keys**, add a key for a provider you already use (Groq, DeepInfra, Together AI, Z.AI and 34 others).
3. On the same page, select **Create key** to get a Tessel API key (`tsl_…`).
4. Point your SDK at Tessel. Only the base URL and the key change:

```python
from openai import OpenAI

client = OpenAI(base_url="https://api.tessel.cc/v1", api_key="tsl_...")
reply = client.chat.completions.create(
    model="zai/glm-5.3",
    messages=[{"role": "user", "content": "Hi"}],
)
print(reply.choices[0].message.content)
```

Each request goes to the cheapest provider you hold a key for, never above the model maker's own price. Add the header `X-Tessel-Route: speed`, `reliability` or `balanced` to route another way. The reply's `x-tessel-receipt` header names its receipt, which you can open in the console's **Activity**. The Anthropic and Gemini SDKs work too, with the base URL `https://api.tessel.cc`: see [`api/README.md`](api/README.md).

> [!NOTE]
> **Everything on tessel.cc's main page is live.** Planned work is not on it: it is listed on one page, the [Roadmap](https://tessel.cc/#roadmap), with what each item still needs.
>
> **Live**
> - **Model prices.** Each provider's public list price for 16 models, from the [models.dev](https://models.dev) catalog, refreshed every hour.
> - **Sign-in.** An email code or a wallet, run by [Privy](https://privy.io).
> - **The API, on your own provider keys**, at `https://api.tessel.cc`: OpenAI Chat Completions, Anthropic Messages and Gemini `generateContent`, streamed or not, with tools and images.
> - **Routing** by price, speed, reliability or a balance of the three, measured from real requests, never above the model maker's own price.
> - **Failover** across up to three providers per request, and **a receipt for every request** with every attempt on it.
> - **The console**: API keys, provider keys, Activity, Usage, Playground, Compare, Models and Status.
>
> **On the [Roadmap](https://tessel.cc/#roadmap)**
> - Next: credits and payments, and the `$TESSEL` utilities.
> - Later: the provider network and payouts, model tests, Grain and the Tessel client, the confidential (TEE) gateway, the security scanner and team workspaces.
>
> The `$TESSEL` section on the main page is the one exception: the token is live on Base at `0xF699926f41123DB762fEaFfA49155fc217f3cccc`, and its utilities switch on with Tessel credits and the provider network.

---

## Contents

1. [What Tessel is](#what-tessel-is)
2. [The 3D hero](#the-3d-hero)
3. [A tour of the landing page](#a-tour-of-the-landing-page)
4. [Ten feature scenes in 3D](#ten-feature-scenes-in-3d)
5. [The other pages](#the-other-pages)
6. [On a phone](#on-a-phone)
7. [Model prices (models.dev)](#model-prices-modelsdev)
8. [Sign-in and wallet (Privy)](#sign-in-and-wallet-privy)
9. [API gateway (bring your own keys)](#api-gateway-bring-your-own-keys)
10. [Where data lives](#where-data-lives)
11. [Design](#design)
12. [How the code is put together](#how-the-code-is-put-together)
13. [Accessibility and motion](#accessibility-and-motion)
14. [Project structure](#project-structure)
15. [Run it locally](#run-it-locally)
16. [Build a single file](#build-a-single-file)
17. [Deploy to tessel.cc (GitHub Pages)](#deploy-to-tesselcc-github-pages)
18. [Brand assets for X](#brand-assets-for-x)
19. [Media index](#media-index)
20. [Credits and licences](#credits-and-licences)

---

## What Tessel is

Providers list the same open models at very different prices, and the spread is often more than ten times. Tessel is a market view and a single API on top of that:

- **One key, every provider you use.** Save keys for the providers you already pay (DeepInfra, Groq, Together AI, Z.AI and 34 others), create one Tessel key, and point the OpenAI, Anthropic or Gemini SDK at Tessel.
- **Routing you choose.** By price (the default), speed, reliability or a balance of the three. Speed and reliability are measured from real requests over the last 7 days. Tessel never routes above the model maker's own price.
- **Failover.** If a provider is down, overloaded or rate-limited, the same request moves to the next one, up to three.
- **Receipts.** Every request leaves one: the provider and model id that served it, the route, tokens, list price, cost and every attempt. Never the prompt or the reply.
- **No markup.** Each provider bills you on your own account. Tessel charges nothing for routing.

---

## The 3D hero

<table>
<tr>
<td width="68%"><img src="docs/media/gif/hero.gif" alt="Desktop hero: the dotted dome turns slowly while purple requests arc across it"></td>
<td width="32%"><img src="docs/media/gif/hero-mobile.gif" alt="Phone hero: the same dome, smaller, under the headline"></td>
</tr>
<tr>
<td>Desktop</td>
<td>Phone</td>
</tr>
</table>

**What you see.** A large dome made only of small dots stands on three rings of dots, like a building on a plaza. The dome is drawn as a dotted wireframe: 11 horizontal rings and 16 ribs from the rim to the crown. The camera turns slowly around it and tilts a little, so the near side of the dome is darker and sharper and the far side fades away.

**What moves.** Each purple bead is a request. It leaves one point on the dome (a provider), arcs over the surface along a great-circle path with a fading trail, and lands on another point. When it lands the dots of the nearest ring light up purple for a moment and a small ripple spreads from the landing point. Below the dome, a card shows the number of public price offers in the catalog, the number of providers and the median price.

**What you can do.**

| Action | Result |
|---|---|
| Drag left or right | Turns the dome. It keeps spinning with inertia when you let go. |
| Drag up or down | Tilts the camera between a low and a high view. |
| Click or tap | Sends a burst of ten requests at once. |

**How it is drawn.** Plain Canvas 2D, no WebGL and no libraries. Every dot has a fixed position in a small 3D world. Each frame, the dots are rotated by the camera's yaw and elevation, projected with perspective and sorted into sixteen alpha buckets. Each bucket is filled in one pass, so thousands of dots cost only sixteen draw calls. The beads are a pre-rendered glossy sprite. The scene fits itself to the screen (it is wider and lower on a phone), pauses when it is off screen, and with *reduced motion* on it shows a still frame.

The scene lives in [`assets/js/features.js`](assets/js/features.js) as `TesselArcs.mount(canvas, { compact, observe, interactive, onArrive })`, which returns `{ burst, pause, resume }`. A smaller version of the same scene is used on the sign-in page.

---

## A tour of the landing page

The landing page is one long page with a fixed header. Every link in the header and footer scrolls to its section and stops just under the header. Everything on it is live.

### 1. Hero

<img src="docs/media/screens/01-hero.png" alt="Hero section: the headline 'The open market for AI inference.', a short line of copy, a note on what is live and the dotted dome">

The headline, one sentence about what Tessel does, a one-line note on what is live (with a link to *What works today* in the FAQ), the 3D dome and the offers card. Under the dome:

- two short columns: **The open market** and **Your keys, no markup**,
- **Get an API key** and **Read the quickstart**,
- a receipt lookup: paste a receipt id (`req_…`) from your Activity or the `x-tessel-receipt` header to replay it in the receipt section, or try the example `4b9e02c7d1fa`,
- four figures from the price data: models priced, providers compared, 1 hour between price updates and a $0 routing fee,
- two logo links: **X** ([@tesselcc_](https://x.com/tesselcc_)) and **GitHub** (this repository).

### 2. One key for every provider you use

<img src="docs/media/screens/02-statement.png" alt="Four short blocks: Route, Protect, Recover, Prove">

Four short blocks: **Route** (one key over the providers you already pay, by price, speed, reliability or balanced), **Protect** (provider keys sealed with AES-256-GCM, Tessel keys kept as hashes, prompts never stored), **Recover** (failover to the next provider, up to three) and **Prove** (a receipt for every request).

### 3. Start from where you are today

<img src="docs/media/screens/03-starts.png" alt="Four cards: No Tessel key yet, Already on an OpenAI SDK, On the Anthropic or Gemini SDK, Using a coding agent">

Four starting points, each with a link to the right guide: no Tessel key yet (the quickstart), already on an OpenAI SDK, on the Anthropic or Gemini SDK, or using a coding agent.

### 4. Market: buy on your terms

<img src="docs/media/screens/04-market.png" alt="The market section: model chips, an order book of provider offers for the chosen model and a dotted globe of providers">

<table>
<tr>
<td width="50%"><img src="docs/media/gif/market-board.gif" alt="The order book: provider offers for the chosen model, cheapest first, with the maker's price"></td>
<td width="50%"><img src="docs/media/gif/market-globe.gif" alt="The dotted globe: a pin for each provider of the chosen model with its list price"></td>
</tr>
<tr>
<td>Order book</td>
<td>Provider globe</td>
</tr>
</table>

This section uses **real list prices**. Pick a model from the chips (GLM 5.3, DeepSeek V4 Pro, Kimi K3 and MiniMax M3). The board shows up to four offers for it: the two cheapest providers, the model maker's own price, and one provider that charges more than the maker. Each row says whether it is *at or under the maker's price*, *the maker's price*, or *above* it; offers above the maker's price can't win and are struck through. The foot of the board names the source (models.dev) and the time of the last update, in UTC.

The globe shows the same offers with their prices. Its pins are illustrative: the catalog does not say where each provider's servers are.

Three short notes close the section: **Any model**, **Your priorities** (price, speed, reliability or balanced, measured from real requests; on price the same provider keeps winning, so prompt caches keep working) and **Never more than list** (never above the maker's price, and no routing fee).

### 5. Privacy and security

<img src="docs/media/screens/05-privacy.png" alt="Your keys stay sealed. Your prompts are never stored. Five tabs and a before-and-after panel">

<img src="docs/media/gif/privacy.gif" width="680" alt="The privacy tabs: a provider key is pasted, then shown sealed with only its last four characters">

*Your keys stay sealed. Your prompts are never stored.* Five tabs, each a before-and-after of something the gateway does today:

| Tab | Before | After |
|---|---|---|
| Sealed provider keys | The provider key you paste | What is stored: AES-256-GCM ciphertext, shown again only as its last four characters |
| Hashed Tessel keys | The `tsl_…` key you copy once | What Tessel keeps: its SHA-256 hash |
| No prompt storage | Prompt, reply, model and tokens pass through | What is kept: model and tokens; prompt and reply are not stored |
| Fixed provider addresses | A request asks to send the key somewhere else | Tessel sends it only to the provider's own fixed address |
| One-step delete | Your keys, provider keys and receipts | After *Delete account*: all of them gone at once |

The tabs advance on their own and a progress line shows the time left. Click any tab to jump to it. **Read the code** links to [`api/`](api).

### 6. See behind the API: a receipt for every request

<img src="docs/media/screens/06-receipt.png" alt="The receipt section: a receipt card with You sent, Keys checked, Route, Provider and Cost at list price, and a flow diagram from request to reply">

<img src="docs/media/gif/receipt.gif" width="680" alt="The request flow: the Tessel key and provider keys are checked, the request is routed by price, Provider B answers 429 and Provider A answers, and a receipt is written">

A receipt card fills in step by step (*You sent*, *Keys checked*, *Route*, *Provider*, *Cost at list price*) while a flow diagram replays one request: your Tessel key is matched by its hash, your provider keys for the model are unsealed, the prompt passes through without being stored, the offers are ordered by price, the cheapest (Provider B) answers 429 and is skipped, Provider A answers, and Provider C, above the maker's price, is never tried. The hero's lookup replays one of your own receipts here when you are signed in. All times are in UTC.

### 7. Five live features, shown in 3D

<img src="docs/media/screens/07-features.png" alt="A grid of five feature cards, each with a 3D scene, a title, a short description, an action button and a link">

Five cards, each with its own interactive 3D scene: routing, prompt caching, failover, the open price market and receipts. Five more scenes, for planned features, are on the Roadmap page. See [Ten feature scenes in 3D](#ten-feature-scenes-in-3d) below.

### 8. Developers: connect in one step

<img src="docs/media/screens/08-developers.png" alt="Four ways to connect: OpenAI-compatible API, Messages and generateContent, Let your agent do it, Add an upstream">

Four ways in, each with something you can copy. The addresses follow `<meta name="tessel-api">`.

- **OpenAI-compatible API**: base URL `https://api.tessel.cc/v1`
- **Messages and generateContent**: base URL `https://api.tessel.cc` for the Anthropic and Google SDKs
- **Let your agent do it**: a prompt you paste into Claude Code, Codex or another coding agent, with a tab to remove Tessel again
- **Add an upstream**: `api_base: https://api.tessel.cc/v1` for LiteLLM and other gateways

### 9. Every model, one key · The whole switch is three lines

<img src="docs/media/screens/09-models-and-code.png" alt="A table of models with the maker's price, the lowest listed price and the saving; and a code panel showing the three changed lines">

The model table uses the real price data: for each model it shows the maker's own input price (or *Open weights* when the maker sells no API), the lowest public list price and who lists it, and how far below the maker's price that is, as a bar. The code panel shows the switch in Python, TypeScript and curl, with the three lines that change (base URL, key and model) highlighted.

### 10. $TESSEL and who it is for

<img src="docs/media/screens/10-token-and-who.png" alt="The $TESSEL section: a 3D coin, the ticker, the contract address with Copy and Basescan buttons, the network Base, the four uses and how they roll out">

- **$TESSEL, a token you use.** The utility token of the Tessel market, on Base (EVM, chain ID 8453): pay for requests with it at 30% off, lock it for higher limits, and, for providers, post it as a bond. Holders vote on which models and providers are listed next. Its contract address is `0xF699926f41123DB762fEaFfA49155fc217f3cccc` ([Basescan](https://basescan.org/token/0xF699926f41123DB762fEaFfA49155fc217f3cccc)), posted only on tessel.cc and [@tesselcc_](https://x.com/tesselcc_). Pay and Lock arrive with Tessel credits, and bonds and voting with the provider network. The section also says what the token is not: no share of revenue, no staking yield, no promised buybacks or price, and never required to use Tessel. Tessel is not affiliated with Base or Coinbase.
- **Who it's for.** People who build apps, people who run agents, and people who compare providers.

### 11. Questions, briefly · Intelligence must never be rationed

<img src="docs/media/screens/11-faq-and-close.png" alt="Seven questions in an accordion and the closing line 'Intelligence must never be rationed.' over a dotted world map">

<img src="docs/media/gif/close.gif" width="680" alt="The closing panel: a flat dotted world map under the closing line">

Short answers, starting with **What works today?** (open by default), then *Who can see my data?*, *What does Tessel cost?*, *Why route through Tessel?*, *How is a provider chosen?*, fallback models and the token. The closing line sits over a flat dotted world map.

### 12. Footer

<img src="docs/media/screens/12-footer.png" alt="Footer: the Tessel logo and tagline, and four columns: Product, Developers, Company and Legal">

Product (with **Roadmap**), Developers, Company and Legal links. **Contact** opens a small menu that copies `hello@`, `providers@` or `security@tessel.cc`. **X · @tesselcc_** links to the X account and **GitHub** to this repository.

---

## Ten feature scenes in 3D

Every card has a small 3D scene drawn on a canvas. **Drag a scene to turn it. Click the scene, or the button, to run it again.** A line of output under the description reports what just happened. The first five are live and sit on the landing page. The other five are planned; they sit on the [Roadmap](https://tessel.cc/#roadmap) page and show how each feature is designed to work.

**Live, on the landing page**

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/media/gif/feature-01-route.gif" alt="Routing scene">
<h4>01 · Routing you choose</h4>
<p><b>The scene:</b> seven provider bars stand in a ring around the Tessel router. Each bar's height is that provider's score for the current route, and the winner turns purple.</p>
<p><b>The feature:</b> each request goes to the provider that fits your route: lowest price, fastest replies, highest success rate, or a balance of the three, measured from real requests.</p>
<p><b>Button:</b> <i>Change priority</i></p>
</td>
<td width="50%" valign="top">
<img src="docs/media/gif/feature-09-cache.gif" alt="Prompt caching scene">
<h4>02 · Prompt caching</h4>
<p><b>The scene:</b> plates stack up, one per conversation turn. Earlier plates glow purple as they are read from the provider's cache.</p>
<p><b>The feature:</b> on the price route the same provider keeps winning while prices hold, so earlier turns are read from its prompt cache, at its cache price where it lists one.</p>
<p><b>Button:</b> <i>Next turn</i></p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/gif/feature-05-fail.gif" alt="Automatic failover scene">
<h4>03 · Automatic failover</h4>
<p><b>The scene:</b> your app sends a stream of requests to one of three providers. When that provider turns red, the stream switches to the next one.</p>
<p><b>The feature:</b> if a provider is down, overloaded or rate-limited, the same request moves to the next eligible provider, up to three. The receipt lists every attempt.</p>
<p><b>Button:</b> <i>Fail a provider</i></p>
</td>
<td valign="top">
<img src="docs/media/gif/feature-06-market.gif" alt="Open price market scene">
<h4>04 · Open price market</h4>
<p><b>The scene:</b> a landscape of price bars, one row per model and one bar per provider offer. The cheapest offer in each row is purple.</p>
<p><b>The feature:</b> providers set their own price for each model. Tessel reads every public list price each hour, and the cheapest offer you hold a key for wins on the price route.</p>
<p><b>Button:</b> <i>Refresh prices</i></p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/gif/feature-08-receipt.gif" alt="Receipts scene">
<h4>05 · Receipts for every request</h4>
<p><b>The scene:</b> receipt slabs drop onto a growing stack, each with its model, provider, tokens and cost at list price.</p>
<p><b>The feature:</b> each request leaves a receipt: the provider and model id that served it, the route, tokens, list price, cost and every attempt. Never your prompt.</p>
<p><b>Button:</b> <i>Send a request</i></p>
</td>
<td valign="top"></td>
</tr>
</table>

**Planned, on the Roadmap page**

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/media/gif/feature-02-mask.gif" alt="Local masking scene">
<h4>Local masking with Grain</h4>
<p><b>The scene:</b> a grid of prompt tokens. A scan line passes over it, and the tokens that hold secrets flip over to purple placeholders.</p>
<p><b>The design:</b> Grain runs on your machine and swaps API keys, emails and passwords for placeholders before a prompt is sent. Replies are restored locally.</p>
</td>
<td width="50%" valign="top">
<img src="docs/media/gif/feature-10-guard.gif" alt="Security scanner scene">
<h4>Security scanner</h4>
<p><b>The scene:</b> tool calls ride a conveyor through a scanner ring. Declared calls continue to the agent. Undeclared ones turn red and move to a held tray.</p>
<p><b>The design:</b> tool calls in replies are checked against the tools your agent declared, and undeclared calls are held before your agent runs them.</p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/gif/feature-03-tee.gif" alt="Confidential gateway scene">
<h4>Confidential gateway</h4>
<p><b>The scene:</b> sealed requests travel from you through a wireframe gateway to a provider. They open only inside the purple enclave at its centre.</p>
<p><b>The design:</b> requests pass through a gateway inside a trusted execution environment, with an attestation you can check.</p>
</td>
<td valign="top">
<img src="docs/media/gif/feature-04-fp.gif" alt="Model authenticity scene">
<h4>Model tests</h4>
<p><b>The scene:</b> two rows of bars, the model's reference fingerprint at the back and a provider's answers in front. Matching rows pass and mismatched rows turn red.</p>
<p><b>The design:</b> hidden test prompts compare each provider's answers with how the model is known to behave, to catch swapped or quantized models.</p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/gif/feature-07-globe.gif" alt="Global provider network scene">
<h4>Global provider network</h4>
<p><b>The scene:</b> a dotted globe with provider nodes in purple. An arc travels from a user's city to the nearest node.</p>
<p><b>The design:</b> independent providers run nodes around the world and list them on Tessel; each request goes to a nearby node that serves your model.</p>
</td>
<td valign="top"></td>
</tr>
</table>

**How the scenes work.** All ten share one small 3D engine in [`assets/js/features.js`](assets/js/features.js): a `View` with a camera (yaw, pitch, distance and zoom), perspective projection, and helpers for boxes, bars, rings, arcs and text labels that are depth-sorted and drawn with Canvas 2D. Each scene is a plain object with `init`, `poke` (run once more) and `frame` (draw). `T.featureGrid(element, keys)` fills a grid with the cards for the given scenes; the landing page and the Roadmap each call it. One `requestAnimationFrame` loop runs only the scenes that are on screen. The mouse adds a slight tilt and a drag turns the scene. When you let go, the scene carries on with its slow idle turn, and its automatic runs start again nine seconds after your last click or drag.

---

## The other pages

The site is a single page with hash routes, so every page below has its own link.

### Roadmap · [`#roadmap`](https://tessel.cc/#roadmap)

<img src="docs/media/screens/26-roadmap.png" alt="The Roadmap page: a Live today list, then Next cards for credits and payments, and the $TESSEL utilities">

Everything that is planned, in one place. **Live today** lists what runs now. **Next** and **Later** list each planned item with what it does and what it still **needs** before it can ship:

| | Item | Needs |
|---|---|---|
| Next | Credits and payments | A payment processor and provider accounts that Tessel pays for |
| Next | `$TESSEL` utilities | Credits |
| Later | Provider network and payouts (5% market fee) | Credits, model tests and a payout partner |
| Later | Model tests | Reference answers per model and a budget for test traffic |
| Later | Grain and the Tessel client | Training and evaluation, then a signed client for macOS and Linux |
| Later | Confidential gateway | Confidential-computing hardware and a reproducible build |
| Later | Security scanner | Built into the gateway; nothing outside Tessel |
| Later | Team workspaces | An email sending service |

Each item has its own link, such as [`#roadmap-credits`](https://tessel.cc/#roadmap-credits). The page ends with the five planned 3D scenes. Old links to the provider pages (`#provide-…`) open the provider network item, and `#app-credits` opens Usage.

### Docs · [`#docs`](https://tessel.cc/#docs)

<table>
<tr>
<td width="50%"><img src="docs/media/screens/22-docs.png" alt="Documentation overview with a sidebar of guides and an On this page index"></td>
<td width="50%"><img src="docs/media/screens/23-docs-routing-modes.png" alt="The routing guide: who can serve a request, the four routes, how speed and reliability are measured, failover and fallback models"></td>
</tr>
</table>

Docs for what runs today, with search, an *On this page* index and a **Copy Markdown** button on every page. A banner on each page says whether the API answered just now.

- **Get started:** Overview, Quickstart, Bring Your Own Keys.
- **Using the API:** Routing, SDKs & Protocols (OpenAI, Anthropic, Gemini), Coding Tools & Agents, Local Gateways, Errors.
- **Platform:** Pricing, Privacy & Security, Receipts & Activity.

### Console · [`#app-models`](https://tessel.cc/#app-models)

<table>
<tr>
<td width="50%"><img src="docs/media/screens/24-console-models.png" alt="Console Models page: a table of models with context length, the maker's price, the lowest list price, the saving and the number of providers"></td>
<td width="50%"><img src="docs/media/screens/25-console-status.png" alt="Console Status page: live checks run in the browser, and every part of Tessel marked Live"></td>
</tr>
</table>

The developer console has **Models**, **Compare**, **Playground**, **Activity**, **Usage**, **API keys**, **Settings** and **Status**, plus a command menu (`⌘K` / `Ctrl+K`) and light, system and dark themes. All times in the console are shown in UTC.

- **Models**: the same price data as the landing page, with each model's context length, the maker's input price, the lowest list price, how far below the maker that is, the number of providers and who is cheapest. Click a model for every provider's input, output and cache-read prices.
- **API keys**: your Tessel keys (shown once), your provider keys (sealed, with a **Check** button that asks the provider to list its models) and, for every model, the cheapest provider your keys reach.
- **Playground** and **Compare**: real replies through your own provider keys, each with its provider, tokens, time and cost at list price.
- **Activity**: every request with its receipt, kept 30 days, with **Copy CSV**. **Usage**: requests, cost at list price and tokens over 30 days.
- **Settings**: your profile, sign-out and **Delete account**, which removes your keys, provider keys and receipts at once.
- **Status**: checks that run in your browser (price data, sign-in, console data, the API gateway) and the parts of Tessel that run today.

### Grain · [`#grain`](https://tessel.cc/#grain)

<table>
<tr>
<td width="50%"><img src="docs/media/screens/20-grain.png" alt="The Grain page header: a wall of tall cream bars with the word Grain over a fading purple band"></td>
<td width="50%"><img src="docs/media/screens/21-grain-evaluations.png" alt="Grain evaluations: F1 scores across five credential test sets"></td>
</tr>
</table>

<img src="docs/media/gif/grain.gif" width="680" alt="The Grain page intro animation">

The design of Grain, a small model planned for the Tessel client that finds and masks secrets on your machine. It is on the Roadmap, not released, and every figure on the page is an illustrative target. The page reads like a launch post: *A new standard*, *Performance and speed*, *How Grain works*, *Opening the inference market*, *Evaluations*, *How we built Grain*, *Where Grain outperformed other local detectors*, *Toward stronger privacy* and *Availability*. It is linked from the Roadmap, not from the main navigation.

### Blog, legal and sign-in

<table>
<tr>
<td width="33%"><img src="docs/media/screens/27-blog.png" alt="Blog index with five posts"></td>
<td width="33%"><img src="docs/media/screens/28-terms.png" alt="Terms of Use page with a side index"></td>
<td width="33%"><img src="docs/media/screens/29-signin.png" alt="Sign-in page: the dotted dome on the left and the sign-in form on the right"></td>
</tr>
<tr>
<td><a href="https://tessel.cc/#blog"><code>#blog</code></a>: five design notes, from <i>Introducing Grain</i> to <i>A receipt for every request</i>; each says that the Roadmap has what is planned</td>
<td><a href="https://tessel.cc/#terms"><code>#terms</code></a>, <a href="https://tessel.cc/#privacy"><code>#privacy</code></a>, <a href="https://tessel.cc/#dpa"><code>#dpa</code></a>: drafts, not reviewed by a lawyer; the Privacy Policy opens with what applies today</td>
<td><a href="https://tessel.cc/#signin"><code>#signin</code></a>: a wallet, or a code sent to your email (Privy)</td>
</tr>
</table>

<img src="docs/media/gif/signin.gif" width="680" alt="The sign-in page: the small dotted dome turns while the form waits for an email">

---

## On a phone

<table>
<tr>
<td width="25%"><img src="docs/media/screens/30-phone-hero.png" alt="Phone: hero with the headline and the dome"></td>
<td width="25%"><img src="docs/media/screens/31-phone-menu.png" alt="Phone: the open menu with every section, Roadmap, Sign in and Connect wallet"></td>
<td width="25%"><img src="docs/media/screens/32-phone-feature.png" alt="Phone: a feature card with its 3D scene"></td>
<td width="25%"><img src="docs/media/screens/33-phone-privacy.png" alt="Phone: the privacy section with its tab pills"></td>
</tr>
<tr>
<td>Hero</td><td>Menu</td><td>Feature card</td><td>Privacy tabs</td>
</tr>
</table>

Below 960 px the header becomes a logo, **Get an API key** and a menu button. The menu holds every section, the Roadmap, **Sign in** and **Connect wallet**. Feature cards stack in one column. The privacy tab pills scroll sideways and keep the active pill in view. There is no sideways scrolling anywhere else on the page.

---

## Model prices (models.dev)

Every price on the site comes from [models.dev](https://models.dev), an open catalog of AI models and what each provider charges for them (MIT licence). Nothing is made up and nothing is scraped from a provider's site.

| | |
|---|---|
| Source | `https://models.dev/api.json` |
| Builder | [`scripts/build_market.py`](scripts/build_market.py) (Python 3, standard library only) |
| Output | [`assets/data/market.js`](assets/data/market.js) (loaded by the page) and [`assets/data/market.json`](assets/data/market.json) (the same data, for anyone) |
| Refresh | Every hour, by the Pages workflow, before each deploy |
| Licence | [`assets/data/models-dev-LICENSE.txt`](assets/data/models-dev-LICENSE.txt) |

**What the builder does.**

1. Downloads the catalog (or reads a saved copy with `--from api.json`).
2. Keeps only first-party APIs and hosting providers on an allowlist, such as the model makers, Google Vertex AI, Amazon Bedrock, Microsoft Azure, Together, Fireworks, DeepInfra, Groq and Cerebras. Routers and resellers, and free plans listed at $0, are left out, so every price is something you could actually buy.
3. Matches each provider's model IDs to one of 16 models (Claude, GPT, Gemini, Grok, DeepSeek, Kimi, GLM, Qwen, MiniMax, gpt-oss and Gemma), keeps each provider's cheapest listing per model and sorts offers by input price. The model maker wins a tie.
4. For closed models, only the maker and the big clouds that resell them count, because nobody else can serve them.
5. Writes the price per million input and output tokens, cache-read prices where listed, context length, the maker's own price, the lowest offer, totals for the hero, a short hash of the data and the time it was fetched (UTC).
6. Refuses to write anything if fewer than 6 models match, so a broken download never replaces good data.

Run it yourself:

```bash
python3 scripts/build_market.py
```

It prints a summary such as `16 models, 166 offers from 42 providers (catalog: 1359 offers, 50 providers)`.

**Why not OpenRouter?** OpenRouter's terms do not allow using its service to build a competing service or copying its data with scripts. Tessel would be a competitor, so it uses models.dev instead.

---

## Sign-in and wallet (Privy)

Sign-in is real. It uses [Privy](https://privy.io): a visitor signs in with a code sent to their email, or with an Ethereum wallet, and Privy creates their account on the first sign-in.

| | |
|---|---|
| Privy app ID | `cmxrywruv009a0glbl8piznpc` (a public client ID, safe in front-end code) |
| Login methods | Email code, Ethereum wallet |
| Wallets offered | Detected browser wallets, MetaMask, Coinbase Wallet, Rainbow, WalletConnect |
| Look | White modal (`#ffffff`), purple accent (`#7a52c8`), the Tessel mark as its logo |
| Code | [`assets/js/wallet.js`](assets/js/wallet.js) (site side), [`scripts/privy/entry.js`](scripts/privy/entry.js) (Privy bridge), the sign-in form in [`assets/js/common.js`](assets/js/common.js) |
| Bundle | [`assets/vendor/privy/`](assets/vendor/privy) (React 18.3.1 and `@privy-io/react-auth` 3.53.1, built with esbuild) |

**The sign-in form** (`#signin`, and the overlay from **Sign in**) has two ways in:

1. **Email.** Type an address and press **Email me a code**. Privy emails a 6-digit code; type it in and you are signed in. A wrong code is refused, and Privy allows a few tries per code. **Use a different email or send a new code** starts over.
2. **Continue with a wallet.** Opens Privy's wallet modal. Pick a wallet, connect and sign a short message.

After sign-in the console opens. Signing in with a wallet while already signed in with email links the wallet to the same account.

**Connect wallet** in the header (and in the phone menu) uses the same Privy session. When you are signed in it becomes a pill with a purple dot and the short address, for example `0x8A3f…1D2e`. Its menu shows who you are signed in as, the full address, **Copy address**, **View on Etherscan**, **Open console** and **Sign out**.

**Loading.** Nothing from Privy loads with the page, unless you signed in before. The first click on **Email me a code**, **Continue with a wallet** or **Connect wallet** loads the bundle (small files, fetched in parallel). A visitor who signed in before gets their session back on the next visit without a click.

**Privy dashboard settings.** *Login methods*: email and external wallets. *Allowed domains*: `https://tessel.cc` and `https://www.tessel.cc`. Privy refuses any other origin, including `localhost`; to test sign-in locally, add `http://localhost:8765` for a while and remove it again afterwards. Every real sign-in creates a user in the Privy dashboard.

**Rebuild the bundle** after changing `scripts/privy/entry.js` or upgrading Privy:

```bash
cd scripts/privy && npm ci && npm run build
```

The build writes a fresh `assets/vendor/privy/` (entry `tessel-privy.js`). Remove the old chunk files and commit the whole folder.

---

## API gateway (bring your own keys)

The Tessel API lives in [`api/`](api). It is a [Cloudflare Worker](https://developers.cloudflare.com/workers/) with a D1 database, version 0.2.0, and its full documentation is in [`api/README.md`](api/README.md).

**What it does.** You save your own keys for the providers you already use (DeepInfra, Groq, Z.AI, Together AI and 34 others) and create a Tessel API key. Then the OpenAI, Anthropic or Google SDK pointed at the gateway works:

```python
import os
from openai import OpenAI

client = OpenAI(base_url="https://api.tessel.cc/v1", api_key=os.environ["TESSEL_API_KEY"])
client.chat.completions.create(model="zai/glm-5.3", messages=[{"role": "user", "content": "Hi"}])
```

For each request the gateway reads the hourly price data, keeps the providers you hold a key for whose price is not above the model maker's own, orders them by your route, calls the first with your key, moves on to the next if it fails (up to three) and writes a receipt. Each provider bills you directly; Tessel resells nothing and charges nothing.

| | |
|---|---|
| Protocols | OpenAI Chat Completions (`/v1/chat/completions`), Anthropic Messages (`/v1/messages`) and Gemini (`/v1beta/models/{model}:generateContent` and `:streamGenerateContent`), streamed or not, with tools and images |
| Routing | `X-Tessel-Route`: `price` (default), `speed`, `reliability` or `balanced`. Speed and reliability are measured from real requests over the last 7 days and public at `GET /v1/stats`. `X-Tessel-Providers`, `X-Tessel-Max-Price` and `X-Tessel-Fallbacks` narrow or extend it |
| Receipts | Provider, the provider's model id, route, tokens, list prices, cost, time to first token and every attempt, at `GET /v1/receipts/{id}` and in the console's Activity |
| Sign-in | Tessel API keys (`tsl_…`, stored as a hash) for code; a Privy session for the console and account endpoints |
| Provider keys | Encrypted with AES-256-GCM; the master key is a Worker secret |
| Stored | No prompts or replies. Receipts and provider statistics are deleted after 30 days |
| Tests | `cd api && npm test`: 91 end-to-end checks against mock providers |

**Status.** Live at `https://api.tessel.cc`, a custom domain of the Worker; the Worker's own address, `https://tessel-api.tessel-cc.workers.dev`, answers too. The public endpoints, sign-in checks, error replies and CORS were checked against the live deployment. Routing on all four routes, retries, streaming, the three protocols and receipts were tested end to end against mock providers; the Anthropic and Gemini protocols and the speed, reliability and balanced routes have not yet been tried against a real provider. [`api/README.md`](api/README.md#deploy) has the deploy steps.

**How the site uses it.** [`assets/js/api.js`](assets/js/api.js) reads the gateway address from `<meta name="tessel-api">` in `index.html`. While that is empty, the site calls no API and the console works from your browser alone. When it holds an address that answers `GET /v1/health`, as it does now, the console's **API keys**, **Playground**, **Compare**, **Activity** and **Usage** pages use the gateway for signed-in users: real provider keys, real replies with their receipts, and usage over 30 days. The Status page and the docs say so too.

---

## Where data lives

The site has a small data layer, [`assets/js/live.js`](assets/js/live.js), that runs in one of two modes.

| | On tessel.cc | Inside Claude (the artifact) |
|---|---|---|
| Sign-in | Privy: an email code or a wallet | The viewer's Claude account |
| Console data | `localStorage` in this browser, under the signed-in Privy user (`tessel.u.<user id>.acct`, `tessel.u.<user id>.list.*`) | A database, private to each person |
| Playground and Compare replies | From the API gateway, with your own provider keys | Real model replies |
| Docs translation | English only | Live translation |

Two people who sign in on the same browser see separate consoles. Other keys in `localStorage`: `tessel.theme` (light, system or dark), `tessel.session`, `tessel.signedout` and `tessel.wallet` (a flag that you signed in before). Clearing site data resets everything.

**What leaves your browser.** Your email address or wallet address goes to Privy, which runs sign-in. The page fetches its price data from tessel.cc itself. There are no analytics. When you are signed in, the provider keys you add, your Tessel API keys and your Playground and Compare requests go to the API gateway (see [API gateway](#api-gateway-bring-your-own-keys)).

---

## Design

A warm white page, white cards, ink text, one purple accent, a serif for display and a clean sans for everything else.

| Token | Value | Used for |
|---|---|---|
| `--page` | `#fcfbf8` | Page background (warm white) |
| `--paper` | `#ffffff` | Cards, popovers, the Privy modal |
| `--paper-2` | `#f1eee7` | Quiet panels |
| `--ink` | `#1b1a16` | Text, dark pills, the logo |
| `--g6` / `--g7` | `#6b665c` / `#45423b` | Secondary text |
| `--bd` / `--bd-2` | `#e3ddd0` / `#d3ccbc` | Borders and rules |
| `--accent` | `#8a63d2` | Brand purple: the logo, live dots, winners, beads, charts, focus rings |
| `--accent-tx` | `#7a52c8` | Purple text and filled buttons (meets AA contrast on white) |
| `--accent-ink` | `#6343b3` | Hover and strong purple text |
| `--accent-bg` | `#f0eafb` | Soft purple fills |
| `--ok` (console) | `#2f6b4a` | Status only: healthy, passed, live |
| `--red` | `#b5431f` | Failures in the 3D scenes |

**Type.**

- **Instrument Serif** (regular and italic) for headlines.
- **Geist** for text and UI.
- **Geist Mono** for code, numbers, addresses and small labels.

All three are bundled as variable `.woff2` files in [`assets/fonts`](assets/fonts), so no font requests leave the site.

**The mark.** Orbit: an ink planet with a purple ring around it, tilted 22 degrees. The ring passes behind the planet at the top and in front of it at the bottom: one gateway that every model and provider circles. The gap where the ring crosses the planet is cut with a mask, not painted in the page colour, so the mark sits on any background. Next to the name it is set in [`assets/js/common.js`](assets/js/common.js) (`T.mark()`); on its own it is [`brand/x/tessel-mark.svg`](brand/x/tessel-mark.svg) and, for the browser tab, [`assets/favicon.svg`](assets/favicon.svg), which switches to cream and light purple in dark mode.

**Buttons.** Ink pills for the main action, outline pills for the second one, and text links with an arrow for "more".

---

## How the code is put together

No framework, no build step for the site itself. Plain HTML, CSS and JavaScript files, loaded in order.

| File | Role |
|---|---|
| [`index.html`](index.html) | The landing page markup, the header, the footer and the script tags. |
| [`assets/js/common.js`](assets/js/common.js) | The `window.Tessel` namespace (`T`): logo, toasts, copy, theme, header behaviour, `T.scrollToId`, reveal-on-scroll, UTC time formatting, the sign-in form and the contact menu. |
| [`assets/js/live.js`](assets/js/live.js) | Data layer and runtime detection (see [Where data lives](#where-data-lives)). |
| [`assets/js/shell.js`](assets/js/shell.js) | Hash router: shows the landing page or a page view and keeps scroll and focus right. |
| [`assets/js/features.js`](assets/js/features.js) | The hero dome (`TesselArcs`), the 3D engine, the ten feature scenes (five live, five planned) and `T.featureGrid`. |
| [`assets/js/geo.js`](assets/js/geo.js) + [`assets/data/land.js`](assets/data/land.js) | The dotted globe and the flat dotted map, drawn from a 720×360 land bitmap. |
| [`assets/js/landing.js`](assets/js/landing.js) | Landing interactions: offers card, market, privacy tabs, receipt lookup and replay, copy buttons, code tabs, model table, FAQ. |
| [`assets/js/grain.js`](assets/js/grain.js) | The Grain page. |
| [`assets/js/docs.js`](assets/js/docs.js) | The docs: content, sidebar, search, *On this page* and Copy Markdown. |
| [`assets/js/console.js`](assets/js/console.js) | The console. |
| [`assets/js/pages.js`](assets/js/pages.js) | Blog and legal pages. |
| [`assets/js/roadmap.js`](assets/js/roadmap.js) | The Roadmap page: what is live, what is planned and what each item needs. |
| [`assets/js/wallet.js`](assets/js/wallet.js) | Privy: sign-in, Connect wallet and the account menu. |
| [`assets/data/market.js`](assets/data/market.js) | Price data, written by [`scripts/build_market.py`](scripts/build_market.py). Read through `T.market`. |

**Routes.**

| Route | Page |
|---|---|
| `#` plus a section id (`#market`, `#security`, `#features` …) | The landing page, scrolled to that section |
| `#roadmap`, `#roadmap-<item>` (for example `#roadmap-credits`, `#roadmap-tee`) | Roadmap, scrolled to that item |
| `#grain` | Grain |
| `#docs`, `#docs-<page>` (for example `#docs-quickstart`, `#docs-routing`) | Docs |
| `#app-<page>` (`models`, `compare`, `playground`, `activity`, `usage`, `keys`, `settings`, `status`) | Console |
| `#blog`, `#terms`, `#privacy`, `#dpa`, `#signin` | Blog, legal pages and sign-in |

Old links keep working: `#app-credits` opens Usage, `#app-team` opens the team workspaces item on the Roadmap, and `#provide-…` opens the provider network item.

**Time.** Every date and time on the site is formatted in English and in UTC, and labelled `UTC`, whatever the visitor's language or time zone. The helpers are `T.utcDate`, `T.utcTime` and `T.utcStamp`.

---

## Accessibility and motion

- Every canvas has `role="img"` and a written description of what it shows. The descriptions are the scene text in [Ten feature scenes in 3D](#ten-feature-scenes-in-3d).
- **Reduced motion.** With *reduce motion* set in the operating system, the 3D scenes show a still frame, buttons still work (they jump to the result), reveals don't animate and auto-advancing tabs stop.
- Scenes pause when they are off screen or the tab is hidden.
- A skip link, visible focus rings in purple, real buttons for actions and links for navigation, `aria-expanded` on menus and Escape to close popovers.
- No horizontal scrolling at any width from 320 px up.

---

## Project structure

```
.
├── index.html                  landing page + header/footer + script tags
├── 404.html                    page-not-found page (sends /docs, /privacy … to #docs, #privacy …)
├── robots.txt, sitemap.xml     for search engines
├── api/                        API gateway (Cloudflare Worker + D1), see api/README.md
│   ├── src/                    router, routing, OpenAI/Anthropic/Gemini protocols,
│   │                           statistics, providers, auth, key vault
│   ├── schema.sql              D1 tables
│   ├── wrangler.toml           Worker settings
│   └── test/run.mjs            end-to-end tests with mock providers
├── CNAME                       tessel.cc (GitHub Pages custom domain)
├── .nojekyll                   serve files as they are
├── assets/
│   ├── css/                    base · landing · shell (console/docs) · grain
│   ├── js/                     common · live · shell · features · geo · landing
│   │                           grain · docs · console · pages · roadmap · wallet · api
│   ├── data/
│   │   ├── land.js             world land bitmap for the dotted maps
│   │   ├── market.js / .json   model prices from models.dev (generated)
│   │   └── models-dev-LICENSE.txt
│   ├── fonts/                  Geist, Geist Mono, Instrument Serif + OFL licences
│   ├── og.png                  1200×630 link card for X and other sites
│   ├── favicon.svg, favicon-96.png, apple-touch-icon.png
│   └── vendor/privy/           Privy bundle for sign-in and wallet (built, loaded on demand)
├── brand/
│   ├── hero-3d-preview.png
│   └── x/                      the mark, X avatars, the X header and a profile mock-up
├── docs/media/
│   ├── gif/                    looping clips used in this README
│   └── screens/                screenshots (desktop and phone)
└── scripts/
    ├── build_market.py         fetches model prices from models.dev
    ├── build_single.py         builds dist/tessel.html (+ --zip)
    └── privy/                  source and lockfile for the Privy bundle
```

---

## Run it locally

Any static file server works. With Python:

```bash
python3 -m http.server 8765
```

Then open <http://localhost:8765>. Opening `index.html` straight from disk also works for most of the site. Sign-in needs a real `http(s)` origin that is on the Privy app's allowed domains (see [Sign-in and wallet](#sign-in-and-wallet-privy)). To refresh the prices first, run `python3 scripts/build_market.py`.

---

## Build a single file

```bash
python3 scripts/build_single.py --zip
```

- `dist/tessel.html`: the whole site in one file, about 820 KB. CSS, JavaScript and fonts are inlined, so it opens from disk with no network requests. Sign-in and Connect wallet are not included in this file.
- `dist/tessel-site.zip`: `index.html` and the full `assets/` folder, sign-in included. Unzip it and serve it from any static host.

`dist/` is not committed.

---

## Deploy to tessel.cc (GitHub Pages)

The repository is ready for GitHub Pages: `CNAME` holds `tessel.cc` and `.nojekyll` makes Pages serve the files as they are.

**1. DNS.** tessel.cc is registered with Spaceship, and its DNS is on Cloudflare (nameservers `nikon.ns.cloudflare.com` and `shubhi.ns.cloudflare.com`), so the API can run at `api.tessel.cc`. The GitHub Pages records, all set to **DNS only**:

| Type | Host | Value |
|---|---|---|
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| AAAA | `@` | `2606:50c0:8000::153` |
| AAAA | `@` | `2606:50c0:8001::153` |
| AAAA | `@` | `2606:50c0:8002::153` |
| AAAA | `@` | `2606:50c0:8003::153` |
| CNAME | `www` | `tessel-cc.github.io` |

Remove any other `A` record on `@`, such as the registrar's parking page. `api.tessel.cc` is added by Cloudflare for the Worker (see [`api/README.md`](api/README.md#deploy), step 6).

**2. Pages settings.** In *Settings → Pages*, set the source to **GitHub Actions**. Set the custom domain to `tessel.cc` (never `api.tessel.cc`, which belongs to the API), wait for the DNS check to pass, then tick **Enforce HTTPS**. `www.tessel.cc` redirects to `tessel.cc`.

**3. Verify the domain (recommended).** In your GitHub account settings under *Pages*, add `tessel.cc`. GitHub shows a `TXT` record named `_github-pages-challenge-tessel-cc`. Add it at the registrar. Once verified, no other GitHub account can publish to the domain.

**Check DNS** from a terminal:

```bash
dig +short tessel.cc A
```

```bash
dig +short www.tessel.cc CNAME
```

The first should print the four `185.199.x.153` addresses. The second should print `tessel-cc.github.io.`.

---

## Brand assets for X

Profile: [@tesselcc_](https://x.com/tesselcc_). The files are in [`brand/x/`](brand/x).

<img src="brand/x/preview-profile.png" alt="Mock-up of the X profile: a cream header with thin orbit lines around the Orbit mark and the line The open market for AI inference, and the cream Orbit avatar">

| File | What it is | Size |
|---|---|---|
| [`tessel-x-avatar.png`](brand/x/tessel-x-avatar.png) · [`.svg`](brand/x/tessel-x-avatar.svg) | **Avatar in use:** the Orbit mark, ink and purple, on cream | 1000 × 1000 |
| [`tessel-x-avatar-ink.png`](brand/x/tessel-x-avatar-ink.png) · [`.svg`](brand/x/tessel-x-avatar-ink.svg) | Avatar on ink: cream planet, light purple ring | 1000 × 1000 |
| [`tessel-x-header.png`](brand/x/tessel-x-header.png) | **Header in use:** cream, with thin orbit lines around the mark, one request travelling in purple, and the line "The open market for AI inference." Text sits right of the avatar | 3000 × 1000 (3:1) |
| [`tessel-mark.svg`](brand/x/tessel-mark.svg) · [`tessel-mark-on-dark.svg`](brand/x/tessel-mark-on-dark.svg) | The mark on its own, for light and dark backgrounds | vector |
| [`preview-profile.png`](brand/x/preview-profile.png) | Mock-up of the profile with both (not a screenshot) | 1500 × 790 |

**Bio** (127 of 160 characters):

> The open market for AI inference. One key over the providers you already pay, routed by price, speed or reliability, with a receipt for every request.

**Website:** `tessel.cc`

---

## Media index

Every clip was recorded in Chromium from the live site, at 1440 × 900 (desktop) or as a Pixel 7 (phone), and cropped to its subject. The GIFs are short loops at 10 fps. Feature files keep their original numbers; on the site the live scenes are numbered 01 to 05 in the order above.

| Clip | GIF | Length |
|---|---|---|
| Hero, desktop | [hero.gif](docs/media/gif/hero.gif) | 8.0 s |
| Hero, phone | [hero-mobile.gif](docs/media/gif/hero-mobile.gif) | 5.5 s |
| Market (whole section) | [market.gif](docs/media/gif/market.gif) | 7.0 s |
| Market order book | [market-board.gif](docs/media/gif/market-board.gif) | 7.0 s |
| Market globe | [market-globe.gif](docs/media/gif/market-globe.gif) | 7.0 s |
| Privacy tabs | [privacy.gif](docs/media/gif/privacy.gif) | 7.0 s |
| Receipt and request flow | [receipt.gif](docs/media/gif/receipt.gif) | 7.0 s |
| Live · Routing you choose | [feature-01-route.gif](docs/media/gif/feature-01-route.gif) | 5.0 s |
| Live · Prompt caching | [feature-09-cache.gif](docs/media/gif/feature-09-cache.gif) | 5.0 s |
| Live · Automatic failover | [feature-05-fail.gif](docs/media/gif/feature-05-fail.gif) | 5.0 s |
| Live · Open price market | [feature-06-market.gif](docs/media/gif/feature-06-market.gif) | 5.0 s |
| Live · Receipts | [feature-08-receipt.gif](docs/media/gif/feature-08-receipt.gif) | 5.0 s |
| Planned · Local masking | [feature-02-mask.gif](docs/media/gif/feature-02-mask.gif) | 5.0 s |
| Planned · Security scanner | [feature-10-guard.gif](docs/media/gif/feature-10-guard.gif) | 5.0 s |
| Planned · Confidential gateway | [feature-03-tee.gif](docs/media/gif/feature-03-tee.gif) | 5.0 s |
| Planned · Model tests | [feature-04-fp.gif](docs/media/gif/feature-04-fp.gif) | 5.0 s |
| Planned · Global provider network | [feature-07-globe.gif](docs/media/gif/feature-07-globe.gif) | 5.0 s |
| Closing map | [close.gif](docs/media/gif/close.gif) | 5.0 s |
| Grain page | [grain.gif](docs/media/gif/grain.gif) | 5.0 s |
| Sign-in page | [signin.gif](docs/media/gif/signin.gif) | 5.0 s |

The earlier MP4 recordings showed the old site and were not Full HD, so they were removed. Any video made for Tessel from now on is at least 1920 × 1080.

---

## Credits and licences

- **Fonts.** [Geist and Geist Mono](https://vercel.com/font) © 2023 Vercel, in collaboration with basement.studio. [Instrument Serif](https://github.com/Instrument/instrument-serif) © 2022 The Instrument Serif Project Authors. All three are under the SIL Open Font License 1.1. See [`assets/fonts/Geist-OFL.txt`](assets/fonts/Geist-OFL.txt) and [`assets/fonts/InstrumentSerif-OFL.txt`](assets/fonts/InstrumentSerif-OFL.txt).
- **Map data.** The land bitmap behind the dotted globe and map is derived from [Natural Earth](https://www.naturalearthdata.com) 1:50m (public domain) via world-atlas.
- **Model prices.** From [models.dev](https://models.dev), MIT licence, Copyright (c) 2025 models.dev. The full licence is in [`assets/data/models-dev-LICENSE.txt`](assets/data/models-dev-LICENSE.txt). Prices are each provider's public list price and can be out of date by up to an hour, or longer if the catalog is behind.
- **Sign-in.** [Privy](https://privy.io) (`@privy-io/react-auth`) and [React](https://react.dev), bundled with [esbuild](https://esbuild.github.io). Their licences ship with the packages listed in [`scripts/privy/package-lock.json`](scripts/privy/package-lock.json).
- **Model and provider names** in the market and console are used only to show prices side by side. They belong to their owners. Tessel is not affiliated with them.

No licence has been chosen for the Tessel code, text and brand assets yet. Until one is added, all rights are reserved.
