/* Tessel — Blog (#blog, #blog-<post>) and Legal (#terms, #privacy, #dpa) views. */
(function () {
  'use strict';
  const T = window.Tessel;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ------------------------------------------------------------------ blog */
  const POSTS = [
    { id: 'grain', href: 'grain', cls: 'dark', tag: 'Research', date: 'Dec 9, 2026', t: 'Introducing Grain', d: 'A 128 MB privacy model that runs on your machine and masks credentials before any request leaves it.' },
    { id: 'market', cls: 'lite', tag: 'Company', date: 'Nov 18, 2026', t: 'Why inference should be an open market', d: 'Prices for the same model differ by an order of magnitude. Here is how Tessel lets them compete.',
      body: `<p class="lead">The same open-weight model is served by dozens of providers, at prices that can differ by more than ten times. Most of that spread survives because switching is hard and trust is scarce.</p>
<p>Tessel turns inference into a market. Providers post a price for each model they serve, and every request is routed to the best offer that meets your settings for price, speed and reliability. You pay what the winning provider asked, never more than the model’s official list price.</p>
<h2>Trust is the bottleneck</h2>
<p>Coding agents send keys, configs and customer data along with every prompt. That is why most teams stick with a few incumbents, even when a smaller host is faster or cheaper. The Tessel client masks sensitive values on your machine first, so the provider never needs to be trusted with them.</p>
<h2>What changes for developers</h2>
<ul class="dots"><li><b>One API.</b> Point any OpenAI-compatible SDK at Tessel and keep your code.</li><li><b>Fair prices.</b> Offers compete per request, in the open.</li><li><b>A receipt for every call.</b> See which provider ran it, what it cost, and what was masked.</li></ul>
<h2>What changes for providers</h2>
<p>Any host that passes Tessel’s checks can list models and win traffic on merit: latency, uptime, quality and price. Read the <a href="#docs-p-overview">provider docs</a> to get started.</p>` },
    { id: 'privacy', tag: 'Product', date: 'Oct 30, 2026', t: 'How Tessel keeps prompts private', d: 'Local masking, deterministic placeholders and a fingerprint vault: the three layers between your agent and the network.',
      body: `<p class="lead">Every request that passes through the Tessel client is inspected on your machine before it goes anywhere. Here is what happens in those few milliseconds.</p>
<h2>1. Rules and the vault</h2>
<p>Built-in rules catch structured secrets such as vendor-prefixed API keys, JWTs and private-key blocks. Values you register in the local fingerprint vault are matched exactly, whatever their format.</p>
<h2>2. Grain</h2>
<p>The remaining text is scanned by <a href="#grain">Grain</a>, a small model trained to tell real credentials and personal data apart from harmless look-alikes like commit hashes and public keys.</p>
<h2>3. Placeholders and restore</h2>
<p>Sensitive values are replaced with deterministic placeholders, so prompt caching keeps working. When the reply streams back, the client restores the originals locally. The provider only ever sees placeholders.</p>
<p>Read more in <a href="#docs-local-privacy">Local privacy</a>.</p>` },
    { id: 'providers', tag: 'Providers', date: 'Oct 8, 2026', t: 'Becoming a Tessel provider', d: 'Connect an endpoint, set your prices, pass the checks and start earning from day one.',
      body: `<p class="lead">If you run GPUs and serve open-weight models, Tessel can send you traffic without a sales cycle.</p>
<h2>How listing works</h2>
<p>Register an OpenAI-compatible endpoint, choose the models you serve and set a price at or below each model’s official rate. Tessel runs a short battery of checks for correctness, latency and throughput before your offers go live.</p>
<h2>How you win requests</h2>
<p>Each request goes to the best eligible offer for the buyer’s settings. Faster, cheaper and more reliable endpoints win more often; nothing else counts.</p>
<p>Start in the console: <a href="#provide-setup">Set up a node</a>.</p>` },
    { id: 'receipts', tag: 'Product', date: 'Sep 16, 2026', t: 'A receipt for every request', d: 'Which provider ran it, what it cost, what was masked. Every call, on the record.',
      body: `<p class="lead">Opaque routing makes it hard to trust a marketplace. So every Tessel request will come with a receipt.</p>
<p>The receipt lists what you sent (with sensitive values masked), the provider that received it, the model that was requested and served, the price per million tokens and the final charge. You can see receipts in <a href="#app-activity">Activity</a> and export them as CSV.</p>` },
  ];

  const blogList = () => `<div class="sheet"><header class="pghead"><h1>Blog</h1><p>Design notes on how Tessel is being built. The features they describe are in development.</p></header>
    <div class="posts">${POSTS.map((p) => `<a class="post ${p.cls || ''}" href="#${p.href || 'blog-' + p.id}"><small>${p.tag} · Design note</small><div><h3>${p.t}</h3><p>${p.d}</p><span class="go">Read <i>→</i></span></div></a>`).join('')}</div></div>${T.footerHTML()}`;

  const blogPost = (p) => `<div class="sheet blogpost"><header class="pghead"><a class="back" href="#blog">← All posts</a><small>${p.tag} · Design note</small><h1>${p.t}</h1></header>
    <article class="art">${p.body}<p class="sample">Tessel is in development. This note describes how the product is designed to work, not features that are live today.</p></article></div>${T.footerHTML()}`;

  T.view('blog', {
    chrome: 'site',
    title: (r) => { const p = POSTS.find((x) => x.id === r.sub); return p ? p.t : 'Blog'; },
    render() {},
    show(sub, r, root) {
      const p = POSTS.find((x) => x.id === sub && x.body);
      root.innerHTML = p ? blogPost(p) : blogList();
      return false;
    },
  });

  /* ------------------------------------------------------------------ legal */
  const NOTE = '<p class="demo">Draft, not in effect. Tessel’s paid service has not launched, and this text has not been reviewed by a lawyer. What applies today is the note “Today” at the end of the Privacy Policy.</p>';
  const LEGAL = {
    terms: { t: 'Terms of Use', body: `
<h3>1. Using Tessel</h3><p>Tessel gives you access to AI models served by independent providers through a single API, a web console and a local client. You must be old enough to form a binding contract where you live and must keep your account and API keys secure.</p>
<h3>2. Acceptable use</h3><ul><li>Do not use Tessel to break the law, infringe others’ rights or harm people.</li><li>Do not attempt to probe, overload or reverse-engineer the service or providers’ endpoints.</li><li>Follow the usage policies of the model developers whose models you call.</li></ul>
<h3>3. Credits and billing</h3><p>Usage is charged per token at the price of the provider that served each request, never above the model’s official list price. Credits are prepaid and non-refundable except where required by law.</p>
<h3>4. Providers</h3><p>Providers are independent businesses. Tessel checks them before listing and monitors their performance, but does not control their infrastructure.</p>
<h3>5. Your content</h3><p>You keep all rights to your prompts and outputs. You grant Tessel only the rights needed to route requests and operate the service.</p>
<h3>6. Changes and termination</h3><p>We may update these terms with notice. You may close your account at any time from Settings.</p>
<h3>7. Disclaimer</h3><p>The service is provided “as is”. Model outputs can be wrong; review them before relying on them.</p>` },
    privacy: { t: 'Privacy Policy', body: `
<h3>What we collect</h3><ul><li><b>Account data:</b> your name, email address and organization.</li><li><b>Usage data:</b> request metadata such as model, provider, token counts, latency and cost.</li><li><b>Billing data:</b> handled by our payment processor; we do not store card numbers.</li></ul>
<h3>What we do not collect</h3><p>When you use the Tessel client, sensitive values are masked on your machine before a request is sent. Tessel does not store prompt or completion content by default.</p>
<h3>How we use data</h3><p>To run and secure the service, route requests, bill usage, prevent abuse and improve routing quality.</p>
<h3>Sharing</h3><p>The provider that serves a request receives the (masked) request needed to answer it. We do not sell personal data.</p>
<h3>Your choices</h3><p>You can export or delete your account data from Settings, and contact us with any privacy question.</p>
<h3>Today</h3><p>Sign-in is handled by <a href="https://www.privy.io" target="_blank" rel="noopener">Privy</a>, which receives the email address or wallet address you sign in with, under <a href="https://www.privy.io/privacy-policy" target="_blank" rel="noopener">its privacy policy</a>. Console data you create (keys, activity, team, settings) stays in your own browser, under your account. The site uses no analytics or advertising cookies. Model prices come from the public models.dev catalog.</p>` },
    dpa: { t: 'Data Processing Addendum', body: `
<h3>1. Scope</h3><p>This addendum applies when Tessel processes personal data on behalf of a customer under the Terms of Use.</p>
<h3>2. Roles</h3><p>The customer is the controller; Tessel is the processor. Providers that serve requests act as sub-processors.</p>
<h3>3. Instructions</h3><p>Tessel processes personal data only to provide the service and as documented by the customer.</p>
<h3>4. Security</h3><ul><li>Encryption in transit and at rest.</li><li>Local masking of sensitive values before requests leave the customer’s machine when the client is used.</li><li>Access controls, logging and regular review of providers.</li></ul>
<h3>5. Sub-processors</h3><p>Tessel keeps a list of sub-processors and gives notice before adding new ones.</p>
<h3>6. Assistance and deletion</h3><p>Tessel helps customers answer data-subject requests and deletes customer personal data at the end of the service, unless law requires otherwise.</p>` },
  };

  T.view('legal', {
    chrome: 'site',
    title: (r) => (LEGAL[r.base] || LEGAL.terms).t,
    render(root) {
      root.innerHTML = `<div class="sheet"><header class="pghead"><h1 data-lt></h1></header>
        <div class="legal"><nav aria-label="Legal">${Object.entries(LEGAL).map(([k, v]) => `<a href="#${k}" data-k="${k}">${v.t}</a>`).join('')}</nav><article data-lb></article></div></div>${T.footerHTML()}`;
    },
    show(sub, r, root) {
      const k = LEGAL[r.base] ? r.base : 'terms', L = LEGAL[k];
      $('[data-lt]', root).textContent = L.t;
      $('[data-lb]', root).innerHTML = `<p class="upd">Last updated December 1, 2026</p>${NOTE}${L.body}`;
      $$('.legal nav a', root).forEach((a) => a.classList.toggle('on', a.dataset.k === k));
      return false;
    },
  });
})();
