<div align="center">

<img src="brand/x/tessel-x-avatar.png" width="88" alt="Tessel mark: a three by three grid of rounded squares, three of them green">

# Tessel

**The open market for AI inference.**

Tessel sends every request to the provider that fits your priorities, keeps your prompts private and leaves a receipt you can check. Built on Distilled Intelligence.

[tessel.cc](https://tessel.cc) · [X @usetesselcc](https://x.com/usetesselcc) · [Docs](https://tessel.cc/#docs) · [Grain](https://tessel.cc/#grain) · [Console](https://tessel.cc/#app-models)

<img src="docs/media/gif/hero.gif" width="760" alt="The Tessel hero: a large dome of small dots in 3D standing on rings of dots, with green arcs between points on it and a card below with the number of public price offers">

</div>

> [!NOTE]
> **Tessel is in development.** Some of it is live today and most of it is not built yet. The site says which is which: anything not built yet carries an **In development** label.
>
> **Live today**
> - **Model prices.** Each provider's public list price for 16 models, from the [models.dev](https://models.dev) catalog, refreshed every hour.
> - **Sign-in.** An email code or a wallet, run by [Privy](https://privy.io).
> - **The console.** Your keys, activity, team and settings, saved in your browser under your account.
> - **The Status page**, with checks that run in your browser.
> - **The API, with your own provider keys**, at `https://tessel-api.tessel-cc.workers.dev/v1`. OpenAI Chat Completions on Cloudflare Workers: you save keys for the providers you use, and each request goes to the cheapest one you hold a key for, with a receipt. See [API gateway (bring your own keys)](#api-gateway-bring-your-own-keys).
>
> **In development**
> - Routing by speed and reliability, the Anthropic and Gemini protocols, and the `api.tessel.cc` address.
> - Hidden model tests and the confidential (TEE) gateway.
> - Payments and credits.
> - The Tessel client, Grain, and the provider network.
> - The `$TESSEL` utility token on Robinhood Chain. Its contract address (CA) is not published yet; the utilities switch on after it is.
>
> Scenes, figures and examples in the parts marked *In development* are illustrations of how Tessel will work, not measurements.

---

## Contents

1. [What Tessel is](#what-tessel-is)
2. [The 3D hero](#the-3d-hero)
3. [A tour of the landing page](#a-tour-of-the-landing-page)
4. [Ten features in 3D](#ten-features-in-3d)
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

Tessel is being built as a marketplace and a single API for AI model inference. This is the plan:

- **One key, every model.** You call frontier and open models through the OpenAI, Anthropic and Google Gemini APIs you already use. Point your SDK at `https://api.tessel.cc/v1` and pick a model.
- **Providers compete.** Independent providers set their own price for each model. Tessel routes each session to the provider that best fits your priority: lowest price, fastest tokens, highest success rate, or a balance of all three.
- **Less trust needed.** *Grain*, a small privacy model that runs on your machine, masks secrets before a prompt leaves it. A confidential gateway inside a trusted execution environment hides the rest, so providers never see who you are.
- **Proof, not promises.** Hidden test prompts check that every provider serves the real, full-precision model. Every request leaves a receipt: the model and provider that served it, the tests it passed and exactly what you paid.
- **Distilled Intelligence.** Distillation makes strong models small enough for many providers to serve. The less trust you need, the more providers can compete, and the cheaper inference gets.

The site explains the plan and lets you try each idea in a 3D scene. The parts that are live today are real: model prices from public lists, sign-in and the console.

---

## The 3D hero

<table>
<tr>
<td width="68%"><img src="docs/media/gif/hero.gif" alt="Desktop hero: the dotted dome turns slowly while green requests arc across it and the counter climbs"></td>
<td width="32%"><img src="docs/media/gif/hero-mobile.gif" alt="Phone hero: the same dome, smaller, under the headline"></td>
</tr>
<tr>
<td>Desktop · <a href="docs/media/video/hero.mp4">full video (MP4, 11.6 s)</a></td>
<td>Phone · <a href="docs/media/video/hero-mobile.mp4">video (MP4)</a></td>
</tr>
</table>

**What you see.** A large dome made only of small dots stands on three rings of dots, like a building on a plaza. The dome is drawn as a dotted wireframe: 11 horizontal rings and 16 ribs from the rim to the crown. The camera turns slowly around it and tilts a little, so the near side of the dome is darker and sharper and the far side fades away.

**What moves.** Each green bead is a request. It leaves one point on the dome (a provider), arcs over the surface along a great-circle path with a fading trail, and lands on another point. When it lands:

- the dots of the nearest ring light up green for a moment,
- a small ripple spreads from the landing point,
- the counter below the dome (**Routed last hour**) goes up by one.

About fourteen requests are in the air at any time (eight in the small version on the sign-in page).

**What you can do.**

| Action | Result |
|---|---|
| Drag left or right | Turns the dome. It keeps spinning with inertia when you let go. |
| Drag up or down | Tilts the camera between a low and a high view. |
| Click or tap | Sends a burst of ten requests at once. |

**How it is drawn.** Plain Canvas 2D, no WebGL and no libraries. Every dot has a fixed position in a small 3D world. Each frame, the dots are rotated by the camera's yaw and elevation, projected with perspective and sorted into sixteen alpha buckets. Each bucket is filled in one pass, so thousands of dots cost only sixteen draw calls. The beads are a pre-rendered glossy sprite. The scene fits itself to the screen (it is wider and lower on a phone) and runs at 60 fps on desktop and phone in testing. It pauses when it is off screen, and with *reduced motion* on it shows a still frame and a click counts instantly.

The scene lives in [`assets/js/features.js`](assets/js/features.js) as `TesselArcs.mount(canvas, { compact, observe, interactive, onArrive })`, which returns `{ burst, pause, resume }`. A smaller version of the same scene is used on the sign-in page.

---

## A tour of the landing page

The landing page is one long page with a fixed header. Every link in the header and footer scrolls to its section and stops just under the header.

### 1. Hero

<img src="docs/media/screens/01-hero.png" alt="Hero section: the headline 'The open market for AI inference.', a short line of copy, the dotted dome and the routed-requests counter">

The headline, one sentence about what Tessel does, a short note on what works today (with a link to the *What works today* answer in the FAQ), the 3D dome and a card with the number of public price offers in the catalog. Under the dome:

- two short columns introduce **The open market** and **Distilled intelligence**,
- **Get early access** and **Become a provider**,
- a receipt lookup. Receipts come with the API, so it opens the example receipt: try `4b9e02c7d1fa` and the page scrolls to the receipt section,
- four figures, all from the price data: the number of models priced from public lists, the number of providers compared, 1 hour between price updates and $0 to sign up,
- two logo links: **X** ([@usetesselcc](https://x.com/usetesselcc)) and **GitHub** (this repository).

### 2. One key for everything you buy from AI

<img src="docs/media/screens/02-statement.png" alt="Four short blocks: Buy, Protect, Verify, Prove">

Four short promises, each one line long: **Buy** (models from many providers on one OpenAI-compatible key), **Protect** (secrets masked before they leave your machine, contents hidden by a confidential gateway), **Verify** (hidden tests check every provider for swapped or quantized models) and **Prove** (every request leaves a receipt).

### 3. Start from where you are today

<img src="docs/media/screens/03-starts.png" alt="Four cards: No API key yet, Already on an OpenAI SDK, Using a coding agent, Behind a local gateway">

Four starting points, each with a link to the right guide: no API key yet, already on an OpenAI SDK, using a coding agent, or running behind a local gateway such as LiteLLM.

### 4. Market: buy on your terms

<img src="docs/media/screens/04-market.png" alt="The market section: a priority picker, an order book of provider offers for the chosen model and a dotted globe of providers">

<table>
<tr>
<td width="50%"><img src="docs/media/gif/market-board.gif" alt="The order book: provider offers re-sort as prices change and the winning offer is marked"></td>
<td width="50%"><img src="docs/media/gif/market-globe.gif" alt="The dotted globe: provider nodes in green with request arcs between them"></td>
</tr>
<tr>
<td>Order book · <a href="docs/media/video/market-board.mp4">MP4</a></td>
<td>Provider globe · <a href="docs/media/video/market-globe.mp4">MP4</a></td>
</tr>
</table>

This section uses **real list prices**. Pick a model from the chips (GLM 5.3, DeepSeek V4 Pro, Kimi K3 and MiniMax M3). The board shows up to four offers for it: the two cheapest providers, the model maker's own price, and one provider that charges more than the maker. Each row says whether it is *at or under the maker's price*, *the maker's price*, or *above* it; offers above the maker's price can't win and are struck through. The cheapest eligible offer is marked *lowest*, with how far below the maker's price it is. The foot of the board names the source (models.dev) and the time of the last update, in UTC.

The globe shows the same offers with their prices. Its pins are illustrative: the catalog does not say where each provider's servers are.

Three short notes close the section: **Any model**, **Your priorities** (routing on price is live; speed, reliability and a balance of the three are in development) and **Never more than list** (you will never pay more than the maker's official rate). [Full section video (MP4)](docs/media/video/market.mp4).

### 5. Privacy and security

<img src="docs/media/screens/05-privacy.png" alt="Distillation opens the market: five tabs (Privacy filter, Confidential routing, Hidden identity, Model authenticity, Security scanner) and a demo panel">

<img src="docs/media/gif/privacy.gif" width="680" alt="The privacy filter demo: an API key, a name, an email and a phone number in a prompt are swapped for green placeholders">

*Distillation opens the market. The less trust you need, the more providers can compete.* Five tabs, each with a small live demo:

| Tab | What the demo shows |
|---|---|
| Privacy filter | *You write* a prompt with an API key, a name, an email and a phone number. *Provider receives* the same prompt with `[API_KEY_1]`, `[NAME_1]`, `[EMAIL_1]` and `[PHONE_1]` in their place. |
| Confidential routing | *Inside the gateway* the request and the response are readable. *Tessel sees* only ciphertext plus the model and token counts. |
| Hidden identity | Your email, IP address and location leave your app. The provider gets only the model and the request: account, IP and location are removed. |
| Model authenticity | The model's reference fingerprint next to two providers' answers to hidden tests. Provider A matches; Provider B doesn't and is removed. |
| Security scanner | A reply asks to call `run_shell`, but your agent only declared `run_tests`. The scanner marks it *Not declared* and holds it. |

The tabs advance on their own and a progress line shows the time left. Click any tab to jump to it.

### 6. See behind the API: a receipt for every request

<img src="docs/media/screens/06-receipt.png" alt="The receipt section: a receipt card with You sent, Provider received, Model requested, Provider and Charge, and a flow diagram from request to reply">

<img src="docs/media/gif/receipt.gif" width="680" alt="The request flow: a request is masked, routed to one of three providers, checked and returned, and a receipt is written">

A receipt shows what you sent, what the provider received (with secrets masked), the model you asked for, the provider that served it, the tests it passed and the charge. Below it, a flow diagram replays the life of a request: mask → route → check → receipt. The receipt lookup in the hero opens a receipt here. All times are shown in UTC.

### 7. Ten features, shown in 3D

<img src="docs/media/screens/07-features.png" alt="A grid of ten feature cards, each with a 3D scene, a title, a short description, an action button and a link">

Marked *In development*. Ten cards, each with its own interactive 3D scene that shows how a planned feature will work. See [Ten features in 3D](#ten-features-in-3d) below.

### 8. Developers: connect in one step

<img src="docs/media/screens/08-developers.png" alt="Four ways to connect: The Tessel client, OpenAI-compatible API, Let your agent do it, Add an upstream; and a banner for GPU owners">

Marked *In development*. Four ways in, each with a command or snippet you can copy. The API card works today with your own provider keys; the client is not out yet, so the install command is shown but not live: its button explains that the installer is not published yet. The base URL in this section follows `<meta name="tessel-api">`.

- **The Tessel client** (macOS and Linux): `curl -fsSL https://tessel.cc/install.sh | sh`
- **OpenAI-compatible API**: base URL `https://tessel-api.tessel-cc.workers.dev/v1` (Chat Completions, with your own provider keys)
- **Let your agent do it**: a prompt you paste into Claude Code, Codex or another coding agent, with a tab to remove Tessel again
- **Add an upstream**: `api_base: https://tessel-api.tessel-cc.workers.dev/v1` for LiteLLM and other gateways

A banner at the end invites GPU owners to become providers.

### 9. Every model, one key · The whole switch is three lines

<img src="docs/media/screens/09-models-and-code.png" alt="A table of nine models with official price, price on Tessel and the saving; and a code panel showing the three changed lines">

The model table uses the real price data: for nine models it shows the maker's own input price (or *Open weights* when the maker sells no API), the lowest public list price and who lists it, and how far below the maker's price that is, as a bar. Its foot names models.dev and the time of the last update. The code panel shows the switch in Python, TypeScript and curl. The three lines that change (base URL, key and model) are highlighted.

### 10. Pay, provide, the token and who it is for

<img src="docs/media/screens/10-pay-provide-who.png" alt="Top up once, spend on any model; Your GPUs on an open market, with a 5 percent fee; Who it's for: three cards">

- **Top up once. Spend on any model.** *In development.* Prepaid credits, pay only for what works, hard caps per key.
- **Your GPUs, on an open market.** *In development.* Register a node, set your price, pass the tests. Tessel plans to keep a 5% market fee.
- **$TESSEL, a token you use.** *In development.* The planned utility token, on Robinhood Chain: pay for credits at 30% below the card price, lock it for higher limits, and, for providers, post it as a bond that is cut for overcharging or failed tests. Holders vote on which models and providers are listed next. A card shows the ticker, the contract address (CA) as *Coming soon*, the network as Robinhood Chain (EVM, chain ID 4663) and the status. The utilities switch on after the CA is published. The section also says what the token is not: no share of revenue, no staking yield, no promised buybacks or price, and never required to use Tessel.
- **Who it's for.** People who build apps, people who run agents, and people who have GPUs.

### 11. Questions, briefly · Intelligence must never be rationed

<img src="docs/media/screens/11-faq-and-close.png" alt="Six questions in an accordion and the closing line 'Intelligence must never be rationed.' over a dotted world map">

<img src="docs/media/gif/close.gif" width="680" alt="The closing panel: a flat dotted world map with green requests travelling between cities">

Short answers, starting with **What works today?** (open by default, with the lists of what is live and what is in development), then the closing line over a flat dotted world map.

### 12. Footer

<img src="docs/media/screens/12-footer.png" alt="Footer: the Tessel logo and tagline, and four columns: Product, Developers, Company (with Contact, X @usetesselcc and GitHub) and Legal">

Product, Developers, Company and Legal links. **Contact** opens a small menu that copies `hello@`, `providers@` or `security@tessel.cc`. **X · @usetesselcc** links to the X account and **GitHub** to this repository.

---

## Ten features in 3D

Every card has a small 3D scene drawn on a canvas. **Drag a scene to turn it. Click the scene, or the button, to run it again.** A line of output under the description reports what just happened. The features are in development: the scenes illustrate how they will work, and the receipts scene uses real list prices to work out its charges.

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/media/gif/feature-01-route.gif" alt="Smart routing scene">
<h4>01 · Smart routing</h4>
<p><b>The scene:</b> seven provider bars stand in a ring around the Tessel router. Each bar's height is that provider's score for the current priority, and the winner turns green.</p>
<p><b>The feature:</b> every session goes to the provider that best fits your priority: lowest price, fastest tokens, highest success rate, or a balance of all three.</p>
<p><b>Button:</b> <i>Change priority</i> · <a href="docs/media/video/feature-01-route.mp4">MP4</a></p>
</td>
<td width="50%" valign="top">
<img src="docs/media/gif/feature-02-mask.gif" alt="Local masking scene">
<h4>02 · Local masking with Grain</h4>
<p><b>The scene:</b> a grid of prompt tokens. A scan line passes over it, and the tokens that hold secrets flip over to green placeholders.</p>
<p><b>The feature:</b> Grain runs on your machine and swaps API keys, emails and passwords for placeholders before a prompt is sent. Replies are restored locally.</p>
<p><b>Button:</b> <i>Scan again</i> · <a href="docs/media/video/feature-02-mask.mp4">MP4</a></p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/gif/feature-03-tee.gif" alt="Confidential gateway scene">
<h4>03 · Confidential gateway</h4>
<p><b>The scene:</b> sealed requests travel from you through a wireframe gateway to a provider. They open only inside the green enclave at its centre.</p>
<p><b>The feature:</b> requests pass through a gateway inside a trusted execution environment. Tessel sees the model and the token count, never the contents.</p>
<p><b>Button:</b> <i>Verify attestation</i> · <a href="docs/media/video/feature-03-tee.mp4">MP4</a></p>
</td>
<td valign="top">
<img src="docs/media/gif/feature-04-fp.gif" alt="Model authenticity scene">
<h4>04 · Model authenticity</h4>
<p><b>The scene:</b> two rows of bars, the model's reference fingerprint at the back and a provider's answers in front. Matching rows pass and mismatched rows turn red.</p>
<p><b>The feature:</b> hidden test prompts compare each provider's output with the model's fingerprint. Quantized or swapped models are removed and refunded.</p>
<p><b>Button:</b> <i>Test next provider</i> · <a href="docs/media/video/feature-04-fp.mp4">MP4</a></p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/gif/feature-05-fail.gif" alt="Automatic failover scene">
<h4>05 · Automatic failover</h4>
<p><b>The scene:</b> your app sends a stream of requests to one of three providers. When that provider turns red, the stream switches to the next one.</p>
<p><b>The feature:</b> if a provider fails mid-session, Tessel moves you to the next eligible provider of the same model. Your app never sees the error.</p>
<p><b>Button:</b> <i>Fail a provider</i> · <a href="docs/media/video/feature-05-fail.mp4">MP4</a></p>
</td>
<td valign="top">
<img src="docs/media/gif/feature-06-market.gif" alt="Open price market scene">
<h4>06 · Open price market</h4>
<p><b>The scene:</b> a landscape of price bars, one row per model and one bar per provider offer. The cheapest offer in each row is green.</p>
<p><b>The feature:</b> providers set their own price for each model. Offers change all the time, and the cheapest eligible one wins when you route on price.</p>
<p><b>Button:</b> <i>Refresh prices</i> · <a href="docs/media/video/feature-06-market.mp4">MP4</a></p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/gif/feature-07-globe.gif" alt="Global provider network scene">
<h4>07 · Global provider network</h4>
<p><b>The scene:</b> a dotted globe with provider nodes in green. An arc travels from a user's city to the nearest node.</p>
<p><b>The feature:</b> providers run nodes around the world. Each request goes to a nearby node that serves your model, so latency stays low.</p>
<p><b>Button:</b> <i>New request</i> · <a href="docs/media/video/feature-07-globe.mp4">MP4</a></p>
</td>
<td valign="top">
<img src="docs/media/gif/feature-08-receipt.gif" alt="Receipts scene">
<h4>08 · Receipts for every request</h4>
<p><b>The scene:</b> receipt slabs drop onto a growing stack, and each is stamped green once the provider's tests pass.</p>
<p><b>The feature:</b> each request leaves a receipt: which model and provider served it, how they were tested and exactly what you paid.</p>
<p><b>Button:</b> <i>Send a request</i> · <a href="docs/media/video/feature-08-receipt.mp4">MP4</a></p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/gif/feature-09-cache.gif" alt="Prompt caching scene">
<h4>09 · Prompt caching</h4>
<p><b>The scene:</b> plates stack up, one per conversation turn. Earlier plates glow green as they are served from the provider's cache.</p>
<p><b>The feature:</b> sessions stay with one provider, so earlier turns are served from its cache. Cached input tokens cost a tenth of new ones.</p>
<p><b>Button:</b> <i>Next turn</i> · <a href="docs/media/video/feature-09-cache.mp4">MP4</a></p>
</td>
<td valign="top">
<img src="docs/media/gif/feature-10-guard.gif" alt="Security scanner scene">
<h4>10 · Security scanner</h4>
<p><b>The scene:</b> tool calls ride a conveyor through a scanner ring. Declared calls continue to the agent. Undeclared ones turn red and move to a held tray.</p>
<p><b>The feature:</b> tool calls in replies are checked against the tools your agent declared. Undeclared or suspicious calls are held before your agent runs them.</p>
<p><b>Button:</b> <i>Inject a bad call</i> · <a href="docs/media/video/feature-10-guard.mp4">MP4</a></p>
</td>
</tr>
</table>

**How the scenes work.** All ten share one small 3D engine in [`assets/js/features.js`](assets/js/features.js): a `View` with a camera (yaw, pitch, distance and zoom), perspective projection, and helpers for boxes, bars, rings, arcs and text labels that are depth-sorted and drawn with Canvas 2D. Each scene is a plain object with `init`, `poke` (run once more) and `frame` (draw). One `requestAnimationFrame` loop runs only the scenes that are on screen. The mouse adds a slight tilt and a drag turns the scene. When you let go, the scene carries on with its slow idle turn, and its automatic runs start again nine seconds after your last click or drag.

---

## The other pages

The site is a single page with hash routes, so every page below has its own link.

### Grain: the privacy model · [`#grain`](https://tessel.cc/#grain)

<table>
<tr>
<td width="50%"><img src="docs/media/screens/20-grain.png" alt="The Grain page header: a wall of tall cream bars with the word Grain over a fading green band"></td>
<td width="50%"><img src="docs/media/screens/21-grain-evaluations.png" alt="Grain evaluations: F1 scores across five credential test sets, Grain at 88.3 next to a frontier cloud model and other detectors"></td>
</tr>
</table>

<img src="docs/media/gif/grain.gif" width="680" alt="The Grain page intro animation">

Grain is the small model planned for the Tessel client, to find and mask secrets on your machine. It is in development and not released, and every figure on the page is illustrative. The page reads like a launch post: *A new standard*, *Performance and speed*, *How Grain works*, *Opening the inference market*, *Evaluations* (F1 across five credential test sets, with a tab per set), *How we built Grain*, *Where Grain outperformed other local detectors*, *Toward stronger privacy*, *Availability* and *Run Grain locally*. [Video (MP4)](docs/media/video/grain.mp4).

### Docs · [`#docs`](https://tessel.cc/#docs)

<table>
<tr>
<td width="50%"><img src="docs/media/screens/22-docs.png" alt="Documentation overview with a sidebar of guides and an On this page index"></td>
<td width="50%"><img src="docs/media/screens/23-docs-routing-modes.png" alt="The routing modes guide: a table of modes (Price, Speed, Reliability, Balanced), sticky sessions and fallback models"></td>
</tr>
</table>

Two sets of guides, **User Docs** and **Provider Docs**, with search, an *On this page* index and a **Copy Markdown** button on every page. Each page opens with a note on what is live today (model prices, and the API with your own provider keys); the rest of the docs describe how the client and the other parts will work.

- **User Docs:** Overview, Quickstart, Install & Launch, Local Privacy Protection, Smart Provider Routing, AI Coding Tools & Agents, SDK & Multi-Protocol API, Local Gateways, Errors, Pricing & Billing, Privacy, Security & Model Authenticity, Model Metrics & Request Logs.
- **Provider Docs:** Provider overview, Requirements, Run a node, Pricing & payouts, Model tests.

### Console · [`#app-models`](https://tessel.cc/#app-models)

<table>
<tr>
<td width="50%"><img src="docs/media/screens/24-console-models.png" alt="Console Models page: a table of models with context length, official price, price on Tessel, saving, provider count and time to first token"></td>
<td width="50%"><img src="docs/media/screens/25-console-playground.png" alt="Console Playground: a chat area, a model picker, a route-by picker, a system prompt and session details"></td>
</tr>
</table>

The developer console has **Models**, **Compare**, **Playground**, **Activity**, **Credits**, **API keys**, **Team**, **Settings** and **Status**, plus a command menu (`⌘K` / `Ctrl+K`) and light, system and dark themes. All times in the console are shown in UTC.

- **Models** is live: the same price data as the landing page, with each model's context length, the maker's input price, the lowest list price, how far below the maker that is, the number of providers and who is cheapest. Filter by closed or open-weights models; click a model for every provider's input, output and cache-read prices.
- **Status** checks, in your browser, that the price data loads and how old it is, that sign-in is reachable and that console data can be saved. A second table lists each part of Tessel as *Live* or *In development*.
- **API keys**, **Playground**, **Compare**, **Activity** and **Credits** use the live API gateway for signed-in users: real provider keys, real replies with receipts, and usage over 30 days (see [API gateway](#api-gateway-bring-your-own-keys)).
- **Team**, **Settings** and nodes are still saved in your browser under your account, and those pages say so. Test credits are not money.

### Provider area · [`#provide-setup`](https://tessel.cc/#provide-setup)

<img src="docs/media/screens/26-provider-setup.png" alt="Provider setup: a four-step form for node details, models and prices, installing the agent, and review">

Register a node in four steps (node details, models and prices, install the agent, review), then follow it under **Nodes** and **Earnings**. The node agent is not published yet, so a node is saved as *waiting for its agent*.

### Blog, legal and sign-in

<table>
<tr>
<td width="33%"><img src="docs/media/screens/27-blog.png" alt="Blog index with five posts"></td>
<td width="33%"><img src="docs/media/screens/28-terms.png" alt="Terms of Use page with a side index"></td>
<td width="33%"><img src="docs/media/screens/29-signin.png" alt="Sign-in page: the dotted dome on the left and the sign-in form on the right"></td>
</tr>
<tr>
<td><a href="https://tessel.cc/#blog"><code>#blog</code></a>: five design notes, from <i>Introducing Grain</i> to <i>A receipt for every request</i></td>
<td><a href="https://tessel.cc/#terms"><code>#terms</code></a>, <a href="https://tessel.cc/#privacy"><code>#privacy</code></a>, <a href="https://tessel.cc/#dpa"><code>#dpa</code></a>: drafts, not in effect and not reviewed by a lawyer</td>
<td><a href="https://tessel.cc/#signin"><code>#signin</code></a>: a wallet, or a code sent to your email (Privy)</td>
</tr>
</table>

<img src="docs/media/gif/signin.gif" width="680" alt="The sign-in page: the small dotted dome turns while the form waits for an email">

---

## On a phone

<table>
<tr>
<td width="25%"><img src="docs/media/screens/30-phone-hero.png" alt="Phone: hero with the headline and the dome"></td>
<td width="25%"><img src="docs/media/screens/31-phone-menu.png" alt="Phone: the open menu with every section, Sign in and Connect wallet"></td>
<td width="25%"><img src="docs/media/screens/32-phone-feature.png" alt="Phone: a feature card with its 3D scene"></td>
<td width="25%"><img src="docs/media/screens/33-phone-privacy.png" alt="Phone: the privacy section with its tab pills"></td>
</tr>
<tr>
<td>Hero</td><td>Menu</td><td>Feature card</td><td>Privacy tabs</td>
</tr>
</table>

Below 960 px the header becomes a logo, **Early access** and a menu button. The menu holds every section, **Sign in** and **Connect wallet**. Feature cards stack in one column. The privacy tab pills scroll sideways and keep the active pill in view. There is no sideways scrolling anywhere else on the page.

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
| Look | Cream modal (`#faf8f3`), green accent (`#2f6b4a`), the Tessel mark as its logo |
| Code | [`assets/js/wallet.js`](assets/js/wallet.js) (site side), [`scripts/privy/entry.js`](scripts/privy/entry.js) (Privy bridge), the sign-in form in [`assets/js/common.js`](assets/js/common.js) |
| Bundle | [`assets/vendor/privy/`](assets/vendor/privy) (React 18.3.1 and `@privy-io/react-auth` 3.53.1, built with esbuild) |

**The sign-in form** (`#signin`, and the overlay from **Sign in**) has two ways in:

1. **Email.** Type an address and press **Email me a code**. Privy emails a 6-digit code; type it in and you are signed in. A wrong code is refused, and Privy allows a few tries per code. **Use a different email or send a new code** starts over.
2. **Continue with a wallet.** Opens Privy's wallet modal. Pick a wallet, connect and sign a short message.

After sign-in the console opens. Signing in with a wallet while already signed in with email links the wallet to the same account.

**Connect wallet** in the header (and in the phone menu) uses the same Privy session. When you are signed in it becomes a pill with a green dot and the short address, for example `0x8A3f…1D2e`. Its menu shows who you are signed in as, the full address, **Copy address**, **View on Etherscan**, **Open console** and **Sign out**.

**Loading.** Nothing from Privy loads with the page, unless you signed in before. The first click on **Email me a code**, **Continue with a wallet** or **Connect wallet** loads the bundle (small files, fetched in parallel). A visitor who signed in before gets their session back on the next visit without a click.

**Privy dashboard settings.** *Login methods*: email and external wallets. *Allowed domains*: `https://tessel.cc` and `https://www.tessel.cc`. Privy refuses any other origin, including `localhost`; to test sign-in locally, add `http://localhost:8765` for a while and remove it again afterwards. Every real sign-in creates a user in the Privy dashboard.

**Rebuild the bundle** after changing `scripts/privy/entry.js` or upgrading Privy:

```bash
cd scripts/privy && npm ci && npm run build
```

The build writes a fresh `assets/vendor/privy/` (entry `tessel-privy.js`). Remove the old chunk files and commit the whole folder.

---

## API gateway (bring your own keys)

The first part of the Tessel API lives in [`api/`](api). It is a [Cloudflare Worker](https://developers.cloudflare.com/workers/) with a D1 database, and its full documentation is in [`api/README.md`](api/README.md).

**What it does.** You save your own keys for the providers you already use (DeepInfra, Groq, Z.AI, Together AI and 34 others) and create a Tessel API key. Then any OpenAI SDK pointed at the gateway works:

```python
import os
from openai import OpenAI

client = OpenAI(base_url="https://tessel-api.tessel-cc.workers.dev/v1", api_key=os.environ["TESSEL_API_KEY"])
client.chat.completions.create(model="zai/glm-5.3", messages=[{"role": "user", "content": "Hi"}])
```

For each request the gateway reads the hourly price data, keeps the providers you hold a key for whose price is not above the model maker's own, calls the cheapest with your key, moves on to the next if it fails (up to three) and writes a receipt. Each provider bills you directly; Tessel resells nothing and charges nothing.

| | |
|---|---|
| Protocol | OpenAI Chat Completions, streaming or not, plus `GET /v1/models` |
| Routing | By list price. `X-Tessel-Providers`, `X-Tessel-Max-Price` and `X-Tessel-Fallbacks` narrow or extend it |
| Receipts | Provider, the provider's model id, tokens, list prices, cost, time to first token and every attempt, at `GET /v1/receipts/{id}` and in the console's Activity |
| Sign-in | Tessel API keys (`tsl_…`, stored as a hash) for code; a Privy session for the console and account endpoints |
| Provider keys | Encrypted with AES-256-GCM; the master key is a Worker secret |
| Stored | No prompts or replies. Receipts are deleted after 30 days |
| Tests | `cd api && npm test`: 60 end-to-end checks against mock providers |

**Status.** Live at `https://tessel-api.tessel-cc.workers.dev`. It moves to `api.tessel.cc` once tessel.cc's DNS is on Cloudflare. The public endpoints, sign-in checks, error replies and CORS were checked against the live deployment; routing, retries, streaming and receipts were tested end to end against mock providers. The first request through a real provider happens when someone adds their own key. [`api/README.md`](api/README.md#deploy) has the deploy steps.

**How the site uses it.** [`assets/js/api.js`](assets/js/api.js) reads the gateway address from `<meta name="tessel-api">` in `index.html`. While that is empty, the site calls no API and the console works from your browser alone. When it holds an address that answers `GET /v1/health`, as it does now, the console's **API keys**, **Playground**, **Compare**, **Activity** and **Credits** pages switch to the gateway for signed-in users: real provider keys, real replies with their receipts, and usage over 30 days. The Status page and the docs say so too.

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

**What leaves your browser.** Your email address or wallet address goes to Privy, which runs sign-in. The page fetches its price data from tessel.cc itself. There are no analytics. When you are signed in, the provider keys you add, your Tessel API keys and your Playground and Compare requests go to the API gateway (see [API gateway](#api-gateway-bring-your-own-keys)); team and node data stay in your browser.

---

## Design

Cream paper, ink text, one deep green accent, a serif for display and a clean sans for everything else.

| Token | Value | Used for |
|---|---|---|
| `--page` | `#f3f0e8` | Page background |
| `--paper` | `#faf8f3` | Cards, popovers, the Privy modal |
| `--paper-2` | `#ebe6da` | Quiet panels |
| `--ink` | `#1b1a16` | Text, dark pills, the logo |
| `--g6` / `--g7` | `#6b665c` / `#45423b` | Secondary text |
| `--bd` / `--bd-2` | `#e3ddd0` / `#d3ccbc` | Borders and rules |
| `--green` | `#2f6b4a` | Accent: live dots, winners, beads, focus rings |
| `--green-bg` | `#e2ece3` | Soft green fills |
| `--red` | `#b5431f` | Failures in the 3D scenes |

**Type.**

- **Instrument Serif** (regular and italic) for headlines.
- **Geist** for text and UI.
- **Geist Mono** for code, numbers, addresses and small labels.

All three are bundled as variable `.woff2` files in [`assets/fonts`](assets/fonts), so no font requests leave the site.

**The mark.** A three-by-three grid of rounded squares. Three of them (top right, middle left and bottom middle) are green: a tessellation with a route through it.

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
| [`assets/js/features.js`](assets/js/features.js) | The hero dome (`TesselArcs`), the 3D engine and the ten feature scenes. |
| [`assets/js/geo.js`](assets/js/geo.js) + [`assets/data/land.js`](assets/data/land.js) | The dotted globe and the flat dotted map, drawn from a 720×360 land bitmap. |
| [`assets/js/landing.js`](assets/js/landing.js) | Landing interactions: counter, market, privacy tabs, receipt lookup, copy buttons, code tabs, model table, FAQ. |
| [`assets/js/grain.js`](assets/js/grain.js) | The Grain page. |
| [`assets/js/docs.js`](assets/js/docs.js) | The docs: content, sidebar, search, *On this page* and Copy Markdown. |
| [`assets/js/console.js`](assets/js/console.js) | The console and the provider area. |
| [`assets/js/pages.js`](assets/js/pages.js) | Blog and legal pages. |
| [`assets/js/wallet.js`](assets/js/wallet.js) | Privy: sign-in, Connect wallet and the account menu. |
| [`assets/data/market.js`](assets/data/market.js) | Price data, written by [`scripts/build_market.py`](scripts/build_market.py). Read through `T.market`. |

**Routes.**

| Route | Page |
|---|---|
| `#` plus a section id (`#market`, `#security`, `#features` …) | The landing page, scrolled to that section |
| `#grain` | Grain |
| `#docs`, `#docs-<page>` (for example `#docs-quickstart`, `#docs-p-node`) | Docs |
| `#app-<page>` (`models`, `compare`, `playground`, `activity`, `credits`, `keys`, `team`, `settings`, `status`) | Console |
| `#provide-<page>` (`setup`, `nodes`, `earnings`) | Provider area |
| `#blog`, `#terms`, `#privacy`, `#dpa`, `#signin` | Blog, legal pages and sign-in |

**Time.** Every date and time on the site is formatted in English and in UTC, and labelled `UTC`, whatever the visitor's language or time zone. The helpers are `T.utcDate`, `T.utcTime` and `T.utcStamp`.

---

## Accessibility and motion

- Every canvas has `role="img"` and a written description of what it shows. The descriptions are the scene text in the [features table](#ten-features-in-3d).
- **Reduced motion.** With *reduce motion* set in the operating system, the 3D scenes show a still frame, buttons still work (they jump to the result), reveals don't animate and auto-advancing tabs stop.
- Scenes pause when they are off screen or the tab is hidden.
- A skip link, visible focus rings in green, real buttons for actions and links for navigation, `aria-expanded` on menus and Escape to close popovers.
- No horizontal scrolling at any width from 320 px up.

---

## Project structure

```
.
├── index.html                  landing page + header/footer + script tags
├── 404.html                    page-not-found page (sends /docs, /privacy … to #docs, #privacy …)
├── robots.txt, sitemap.xml     for search engines
├── api/                        API gateway (Cloudflare Worker + D1), see api/README.md
│   ├── src/                    router, chat routing, providers, auth, key vault
│   ├── schema.sql              D1 tables
│   ├── wrangler.toml           Worker settings
│   └── test/run.mjs            end-to-end tests with mock providers
├── CNAME                       tessel.cc (GitHub Pages custom domain)
├── .nojekyll                   serve files as they are
├── assets/
│   ├── css/                    base · landing · shell (console/docs) · grain
│   ├── js/                     common · live · shell · features · geo · landing
│   │                           grain · docs · console · pages · wallet · api
│   ├── data/
│   │   ├── land.js             world land bitmap for the dotted maps
│   │   ├── market.js / .json   model prices from models.dev (generated)
│   │   └── models-dev-LICENSE.txt
│   ├── fonts/                  Geist, Geist Mono, Instrument Serif + OFL licences
│   ├── og.png                  1200×630 link preview for X and other sites
│   ├── apple-touch-icon.png, favicon-96.png
│   └── vendor/privy/           Privy bundle for sign-in and wallet (built, loaded on demand)
├── brand/
│   ├── hero-3d-preview.png
│   └── x/                      X avatars, headers and previews
├── docs/media/
│   ├── gif/                    looping previews used in this README
│   ├── video/                  full MP4 recordings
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

- `dist/tessel.html`: the whole site in one file, about 730 KB. CSS, JavaScript and fonts are inlined, so it opens from disk with no network requests. Sign-in and Connect wallet are not included in this file.
- `dist/tessel-site.zip`: `index.html` and the full `assets/` folder, sign-in included. Unzip it and serve it from any static host.

`dist/` is not committed.

---

## Deploy to tessel.cc (GitHub Pages)

The repository is ready for GitHub Pages: `CNAME` holds `tessel.cc` and `.nojekyll` makes Pages serve the files as they are.

**1. DNS at the registrar.** tessel.cc is registered with Spaceship.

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

Remove any other `A` record on `@`, such as the registrar's parking page.

**2. Pages settings.** In *Settings → Pages*, set the source to **GitHub Actions**. Set the custom domain to `tessel.cc`, wait for the DNS check to pass, then tick **Enforce HTTPS**. `www.tessel.cc` redirects to `tessel.cc`.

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

Profile: [@usetesselcc](https://x.com/usetesselcc). The files are in [`brand/x/`](brand/x).

<img src="brand/x/preview-header-cream.png" alt="Preview of the X profile with the cream tile header and the ink avatar">

| File | What it is | Size |
|---|---|---|
| [`tessel-x-avatar.png`](brand/x/tessel-x-avatar.png) · [`.svg`](brand/x/tessel-x-avatar.svg) | Avatar: the mark on ink | 800 × 800 |
| [`tessel-x-avatar-cream.png`](brand/x/tessel-x-avatar-cream.png) · [`.svg`](brand/x/tessel-x-avatar-cream.svg) | Avatar: ink and green mark on cream | 800 × 800 |
| [`tessel-x-header-cream.png`](brand/x/tessel-x-header-cream.png) | **Header in use:** a cream field of tiles with the mark's green route through it | 1500 × 500 |
| [`tessel-x-header-ink.png`](brand/x/tessel-x-header-ink.png) | The same tile header on ink | 1500 × 500 |
| [`tessel-x-header-green.png`](brand/x/tessel-x-header-green.png) | Green header | 1500 × 500 |
| [`tessel-x-header-price-board.png`](brand/x/tessel-x-header-price-board.png) | Header styled as a price board | 1500 × 500 |
| [`tessel-x-header-arcs.png`](brand/x/tessel-x-header-arcs.png) | First draft: centred arcs (not used) | 1500 × 500 |
| [`tessel-mark.svg`](brand/x/tessel-mark.svg) | The mark on its own, in ink and green | vector |
| [`preview-profile.png`](brand/x/preview-profile.png), [`preview-header-cream.png`](brand/x/preview-header-cream.png), [`preview-header-tiles.png`](brand/x/preview-header-tiles.png) | Mock-ups of the profile | – |

**Bio** (127 of 160 characters):

> The open market for AI inference. Best price, private by default, a receipt for every request. Built on Distilled Intelligence.

**Website:** `tessel.cc`

---

## Media index

Every recording was made in Chromium at 1440 × 900 (desktop) or as a Pixel 7 (phone), cropped to its subject. GIFs are short looping previews at 10 fps. The MP4s are the full clips (H.264).

| Clip | GIF | MP4 | Length |
|---|---|---|---|
| Hero, desktop | [gif](docs/media/gif/hero.gif) | [mp4](docs/media/video/hero.mp4) | 11.5 s |
| Hero, phone | [gif](docs/media/gif/hero-mobile.gif) | [mp4](docs/media/video/hero-mobile.mp4) | 6.5 s |
| Market (whole section) | [gif](docs/media/gif/market.gif) | [mp4](docs/media/video/market.mp4) | 16.2 s |
| Market order book | [gif](docs/media/gif/market-board.gif) | [mp4](docs/media/video/market-board.mp4) | 16.2 s |
| Market globe | [gif](docs/media/gif/market-globe.gif) | [mp4](docs/media/video/market-globe.mp4) | 16.2 s |
| Privacy tabs | [gif](docs/media/gif/privacy.gif) | [mp4](docs/media/video/privacy.mp4) | 12.2 s |
| Receipt and request flow | [gif](docs/media/gif/receipt.gif) | [mp4](docs/media/video/receipt.mp4) | 14.5 s |
| 01 Smart routing | [gif](docs/media/gif/feature-01-route.gif) | [mp4](docs/media/video/feature-01-route.mp4) | 6.9 s |
| 02 Local masking | [gif](docs/media/gif/feature-02-mask.gif) | [mp4](docs/media/video/feature-02-mask.mp4) | 6.9 s |
| 03 Confidential gateway | [gif](docs/media/gif/feature-03-tee.gif) | [mp4](docs/media/video/feature-03-tee.mp4) | 7.0 s |
| 04 Model authenticity | [gif](docs/media/gif/feature-04-fp.gif) | [mp4](docs/media/video/feature-04-fp.mp4) | 7.2 s |
| 05 Automatic failover | [gif](docs/media/gif/feature-05-fail.gif) | [mp4](docs/media/video/feature-05-fail.mp4) | 7.3 s |
| 06 Open price market | [gif](docs/media/gif/feature-06-market.gif) | [mp4](docs/media/video/feature-06-market.mp4) | 7.0 s |
| 07 Global provider network | [gif](docs/media/gif/feature-07-globe.gif) | [mp4](docs/media/video/feature-07-globe.mp4) | 7.2 s |
| 08 Receipts | [gif](docs/media/gif/feature-08-receipt.gif) | [mp4](docs/media/video/feature-08-receipt.mp4) | 7.2 s |
| 09 Prompt caching | [gif](docs/media/gif/feature-09-cache.gif) | [mp4](docs/media/video/feature-09-cache.mp4) | 7.1 s |
| 10 Security scanner | [gif](docs/media/gif/feature-10-guard.gif) | [mp4](docs/media/video/feature-10-guard.mp4) | 7.0 s |
| Closing map | [gif](docs/media/gif/close.gif) | [mp4](docs/media/video/close.mp4) | 6.0 s |
| Grain page | [gif](docs/media/gif/grain.gif) | [mp4](docs/media/video/grain.mp4) | 7.0 s |
| Sign-in page | [gif](docs/media/gif/signin.gif) | [mp4](docs/media/video/signin.mp4) | 5.5 s |

---

## Credits and licences

- **Fonts.** [Geist and Geist Mono](https://vercel.com/font) © 2023 Vercel, in collaboration with basement.studio. [Instrument Serif](https://github.com/Instrument/instrument-serif) © 2022 The Instrument Serif Project Authors. All three are under the SIL Open Font License 1.1. See [`assets/fonts/Geist-OFL.txt`](assets/fonts/Geist-OFL.txt) and [`assets/fonts/InstrumentSerif-OFL.txt`](assets/fonts/InstrumentSerif-OFL.txt).
- **Map data.** The land bitmap behind the dotted globe and map is derived from [Natural Earth](https://www.naturalearthdata.com) 1:50m (public domain) via world-atlas.
- **Model prices.** From [models.dev](https://models.dev), MIT licence, Copyright (c) 2025 models.dev. The full licence is in [`assets/data/models-dev-LICENSE.txt`](assets/data/models-dev-LICENSE.txt). Prices are each provider's public list price and can be out of date by up to an hour, or longer if the catalog is behind.
- **Sign-in.** [Privy](https://privy.io) (`@privy-io/react-auth`) and [React](https://react.dev), bundled with [esbuild](https://esbuild.github.io). Their licences ship with the packages listed in [`scripts/privy/package-lock.json`](scripts/privy/package-lock.json).
- **Model and provider names** in the market and console are used only to show prices side by side. They belong to their owners. Tessel is not affiliated with them.

No licence has been chosen for the Tessel code, text and brand assets yet. Until one is added, all rights are reserved.
