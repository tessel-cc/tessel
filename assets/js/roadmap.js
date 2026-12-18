/* Tessel — Roadmap (#roadmap, #roadmap-<item>).
   The landing page shows only what is live. Everything planned is listed
   here, with what each item still needs before it can ship. */
(function () {
  'use strict';
  const T = window.Tessel;
  if (!T) return;
  const $ = (s, r = document) => r.querySelector(s);

  const LIVE = [
    ['Model prices', 'Every provider’s public list price, refreshed hourly'],
    ['Sign-in', 'Emailed code or wallet, through Privy'],
    ['The API', 'OpenAI, Anthropic and Gemini protocols on your own provider keys'],
    ['Routing', 'Price, speed, reliability or balanced, measured from real requests'],
    ['Failover', 'Up to three providers per request'],
    ['Receipts', 'Every request, every attempt, kept 30 days'],
    ['Console', 'API keys, provider keys, Activity, Usage and the Playground'],
  ];

  const ITEMS = [
    { id: 'address', when: 'Next', t: 'api.tessel.cc',
      d: 'The API moves to its own address on tessel.cc. It answers at tessel-api.tessel-cc.workers.dev today, and that address keeps working after the move.',
      needs: 'The tessel.cc DNS moved to Cloudflare.' },
    { id: 'credits', when: 'Next', t: 'Credits and payments',
      d: 'One prepaid balance for every provider: top up by card, pay per request at the provider’s price, and set a hard spending cap on each key. Tessel buys the inference for you, so you no longer need an account at each provider.',
      needs: 'A payment processor and provider accounts that Tessel pays for.' },
    { id: 'token', when: 'Next', t: '$TESSEL utilities',
      d: 'Pay for credits in $TESSEL at 30% off, and lock it for higher limits, in the Console. Both switch on when the contract address is published.',
      needs: 'The contract address, and credits.', link: ['#token', 'About $TESSEL'] },
    { id: 'network', when: 'Later', t: 'Provider network and payouts',
      d: 'Independent GPU hosts list their own models and prices and win traffic on price, speed and reliability. Payouts settle weekly, minus a 5% market fee. $TESSEL bonds and voting open with it.',
      needs: 'Credits, the model tests below and a payout partner.' },
    { id: 'tests', when: 'Later', t: 'Model tests',
      d: 'Hidden test prompts compare each provider’s answers with how the model is known to behave, to catch swapped, quantized or downgraded models and drop them from routing.',
      needs: 'Reference answers for each model and a budget for test traffic.' },
    { id: 'grain', when: 'Later', t: 'Grain and the Tessel client',
      d: 'A small model that masks keys, emails and passwords on your machine before a prompt is sent, inside a desktop client that also sets up your coding tools.',
      needs: 'Training and evaluation, then a signed client for macOS and Linux.', link: ['#grain', 'Read the Grain design'] },
    { id: 'tee', when: 'Later', t: 'Confidential gateway',
      d: 'The gateway runs inside a trusted execution environment, with an attestation you can check, so not even Tessel can read a prompt in transit.',
      needs: 'Confidential-computing hardware and a reproducible build.' },
    { id: 'scanner', when: 'Later', t: 'Security scanner',
      d: 'Tool calls in replies are checked against the tools your agent declared, and undeclared calls are held before your agent runs them.',
      needs: 'Built into the gateway; nothing outside Tessel.' },
    { id: 'team', when: 'Later', t: 'Team workspaces',
      d: 'Shared keys, usage and roles for the people you work with, with emailed invites.',
      needs: 'An email sending service.' },
  ];

  const item = (x) => `<article class="rm-item" id="roadmap-${x.id}">
      <div class="rm-top"><span class="rm-when ${x.when === 'Next' ? 'next' : ''}">${x.when}</span><h3>${x.t}</h3></div>
      <p>${x.d}</p>
      <p class="rm-needs"><b>Needs</b>${x.needs}</p>
      ${x.link ? `<a class="rm-link" href="${x.link[0]}">${x.link[1]} <i>→</i></a>` : ''}
    </article>`;

  const html = () => `<div class="sheet rm">
    <header class="pghead"><h1>Roadmap</h1><p>Everything on the main page is live today. This is what comes next, and what each part still needs before it ships.</p></header>
    <section class="wrap rm-live" aria-label="Live today">
      <h2 class="rm-h">Live today</h2>
      <ul>${LIVE.map(([n, d]) => `<li><i aria-hidden="true"></i><b>${n}</b><span>${d}</span></li>`).join('')}</ul>
    </section>
    <section class="wrap rm-list" aria-label="Next">
      <h2 class="rm-h">Next</h2>
      <div class="rm-grid">${ITEMS.filter((x) => x.when === 'Next').map(item).join('')}</div>
    </section>
    <section class="wrap rm-list" aria-label="Later">
      <h2 class="rm-h">Later</h2>
      <div class="rm-grid">${ITEMS.filter((x) => x.when === 'Later').map(item).join('')}</div>
    </section>
    <section class="wrap rm-feats" aria-label="Planned features in 3D">
      <h2 class="h2">Planned features, shown in 3D. <em>Each scene shows how the feature is designed to work.</em></h2>
      <div class="fx-grid" data-rm-fx></div>
    </section>
    <p class="wrap rm-foot">Dates aren’t promised. Follow <a href="https://x.com/usetesselcc" target="_blank" rel="noopener">@usetesselcc</a> for launches, or read the code on <a href="https://github.com/tessel-cc/tessel" target="_blank" rel="noopener">GitHub</a>.</p>
  </div>${T.footerHTML()}`;

  T.view('roadmap', {
    chrome: 'site',
    title: (r) => { const x = ITEMS.find((i) => i.id === r.sub); return x ? x.t + ' — Roadmap' : 'Roadmap'; },
    render(root) {
      root.innerHTML = html();
      $('[data-year]', root) && ($('[data-year]', root).textContent = new Date().getUTCFullYear());
      if (T.featureGrid) T.featureGrid($('[data-rm-fx]', root), ['mask', 'guard', 'tee', 'fp', 'globe']);
    },
    show(sub, r, root) {
      const el = sub && root.querySelector('#roadmap-' + CSS.escape(sub));
      if (!el) return false;
      requestAnimationFrame(() => {
        window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 110);
        el.classList.remove('rm-flash'); void el.offsetWidth; el.classList.add('rm-flash');
      });
      return true;
    },
  });
})();
