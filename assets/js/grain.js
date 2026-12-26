/* Tessel — "Grain" research article view (#grain, #grain-<section>).
   Every figure on this page is illustrative sample data. Grain is not released yet. */
(function () {
  'use strict';
  const T = window.Tessel;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = T.esc;
  const pct = (v, d = 1) => v.toFixed(d) + '%';
  const f1 = (p, r) => (p + r ? (2 * p * r) / (p + r) : 0);
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };

  /* ------------------------------------------------------------------ data */
  const SETS = ['Code files', 'Diffs', 'Issue threads', 'Agent logs', 'Config dumps'];
  const DET = [
    { id: 'frontier', name: 'Frontier cloud model', sub: 'Secret-detection prompt · cloud', p: 89.6, r: 90.1, spread: 2, ref: true, dx: -10, dy: 18, anchor: 'end' },
    { id: 'grain', name: 'Grain', sub: '128 MB · runs locally', p: 84.0, r: 93.0, spread: 2.5, me: true, dx: -12, dy: 4, anchor: 'end' },
    { id: 'guard', name: 'Guard model', p: 82.5, r: 75.0, spread: 6, dx: 10, dy: 4 },
    { id: 'filter', name: 'Privacy filter', p: 60.5, r: 82.0, spread: 6, dx: -10, dy: 4, anchor: 'end' },
    { id: 'tagger', name: 'Secrets tagger', p: 71.5, r: 60.5, spread: 7, dx: 10, dy: 4 },
    { id: 'compact', name: 'Compact encoder', p: 74.0, r: 57.0, spread: 7, dx: 10, dy: 14 },
    { id: 'rules', name: 'Rule scanner', p: 55.0, r: 58.5, spread: 8, dx: -10, dy: -6, anchor: 'end' },
    { id: 'code', name: 'Code encoder', p: 50.0, r: 63.0, spread: 8, dx: -10, dy: 4, anchor: 'end' },
    { id: 'hook', name: 'Commit-hook scanner', p: 66.0, r: 36.0, spread: 8, dx: 10, dy: 4 },
    { id: 'entropy', name: 'Entropy scanner', p: 37.0, r: 48.0, spread: 8, dx: 10, dy: 4 },
  ];
  // per-set precision / recall: a fixed jitter that sums to zero across sets
  DET.forEach((d) => {
    const jp = SETS.map((s) => hash(d.id + s + 'p') * 2 - 1), jr = SETS.map((s) => hash(d.id + s + 'r') * 2 - 1);
    const mp = jp.reduce((a, b) => a + b) / SETS.length, mr = jr.reduce((a, b) => a + b) / SETS.length;
    d.sets = SETS.map((s, i) => {
      const p = Math.max(5, Math.min(99.5, d.p + (jp[i] - mp) * d.spread));
      const r = Math.max(5, Math.min(99.5, d.r + (jr[i] - mr) * d.spread));
      return { p, r, f: f1(p, r) };
    });
    d.f = d.sets.reduce((a, s) => a + s.f, 0) / SETS.length;
  });
  const byId = Object.fromEntries(DET.map((d) => [d.id, d]));
  const S = byId.grain, F = byId.frontier;
  const bestLocal = DET.filter((d) => !d.me && !d.ref).sort((a, b) => b.f - a.f)[0];
  const fx = (v) => v.toFixed(1);

  const HS_SEGS = [{ name: 'Code files', n: 168 }, { name: 'Diffs', n: 339 }, { name: 'Issue threads', n: 42 }, { name: 'Config dumps', n: 175 }];
  const HS_TOTAL = HS_SEGS.reduce((a, s) => a + s.n, 0); // 724
  const HS_KIND = (i) => (i % 11 === 3 ? 'Wallet key' : i % 3 === 0 ? 'Cloud credential' : 'Private key field');
  const HS_DET = [
    { id: 'frontier', miss: 2 }, { id: 'grain', miss: 3, fixed: [530, 531, 532] }, { id: 'filter', miss: 9 }, { id: 'compact', miss: 16 }, { id: 'code', miss: 67 },
  ].map((d) => {
    let m = d.fixed;
    if (!m) { m = []; let k = 1; while (m.length < d.miss) { const i = Math.floor(hash(d.id + 'hs' + k++) * HS_TOTAL); if (!m.includes(i)) m.push(i); } }
    return { ...d, set: new Set(m), list: m.sort((a, b) => a - b), name: byId[d.id].name, sub: byId[d.id].sub };
  });
  const segOf = (i) => { let a = 0; for (const s of HS_SEGS) { if (i < a + s.n) return s; a += s.n; } return HS_SEGS[0]; };

  const PII = [
    { name: 'All personal categories', n: '22,868', a: 79.4, b: 93.5 },
    { name: 'Names and organizations', n: '11,071', a: 73.2, b: 93.4 },
    { name: 'Contact (email, phone, address)', n: '6,403', a: 90.9, b: 97.6 },
    { name: 'Identity numbers and dates of birth', n: '2,175', a: 65.7, b: 92.6 },
    { name: 'IP and MAC addresses', n: '1,924', a: 99.0, b: 99.6 },
  ];

  const TRAIN = [
    { name: 'Credentials found', sub: '5,354 → 6,825 of 7,188', a: 74.5, b: 94.9, fmt: pct, delta: '+20.5 pt', max: 100 },
    { name: 'High-severity found', sub: '685 → 721 of 724', a: 94.6, b: 99.6, fmt: pct, delta: '+5.0 pt', max: 100 },
    { name: 'Masks on harmless text', sub: 'Lower is better', a: 8148, b: 1479, fmt: (v) => v.toLocaleString('en-US'), delta: '−82%', max: 8600 },
    { name: 'F1 score', sub: '', a: 66.0, b: 91.2, fmt: (v) => v.toFixed(1), delta: '+25.2 pt', max: 100 },
  ];

  const SIZES = [
    { name: 'Full-sized Grain', sub: '16 layers · 355M weights', mb: 1419, note: 'Starting point' },
    { name: '8-layer Grain', sub: '8 layers, 32-bit · 208M weights', mb: 831, note: '1.7× smaller' },
    { name: 'Grain', sub: '8 layers, 4-bit · 208M weights', mb: 128, note: '11.1× smaller', me: true },
  ];

  // examples: [title, meta, original, grain output, rival output, rival id, slateOk, rivalOk, chars, why]
  const MK = '⟦MASKED⟧';
  const EX = {
    missed: [
      { t: 'A webhook secret in a code change', meta: 'Diffs · Python diff · dif-0412',
        o: `- if not verify_hmac(sig, payload,\n-     os.environ['HOOK_SECRET']):\n+ # inline the rotated secret for now\n+ if not verify_hmac(sig, payload,\n+     "{{9c41e07ab2d35f1186cc0e4a7d2b9f53e1a06c77}}"):`,
        rival: 'filter', n: 40, why: 'The old code reads the secret from the environment. The patch pastes the value straight into the same HMAC call.' },
      { t: 'A sensitive Terraform default', meta: 'Config dumps · HCL · cfg-1187',
        o: `variable "db_password" {\n  type      = string\n  sensitive = true\n  default   = "{{Vq7!rM2pZt9#kLw4}}"\n}`,
        rival: 'guard', n: 16, why: 'The variable is marked sensitive, but a real password ships as its default value.' },
      { t: 'A credential in a commented command', meta: 'Agent logs · shell · log-0093',
        o: `# quick check against staging:\n# curl -u deploy:{{h3Rk9sPq-22xv}} \\\n#   https://staging.internal/api/health\nmake test`,
        rival: 'filter', n: 14, why: 'A commented-out command still carries a working basic-auth password.' },
      { t: 'An AES key in a diagnostic log', meta: 'Agent logs · text · log-0418',
        o: `[debug] cipher=aes-256-gcm\n[debug] key={{3f9d0c7e51a2b84d6e0f1a9c27b5d3e8}}\n[debug] iv=4e1a7c0d2b9f`,
        rival: 'guard', n: 32, why: 'Hex strings appear everywhere in logs. This one is labelled as the live encryption key.' },
      { t: 'A password in a session note', meta: 'Issue threads · markdown · iss-2207',
        o: `Handoff: the admin panel login is\nops-admin / {{Tide-Lantern-48}}\nuntil we move it to the vault on Friday.`,
        rival: 'filter', n: 15, why: 'A word-like password is easy to miss without the surrounding context.' },
    ],
    false: [
      { t: 'A commit hash in a changelog', meta: 'Code files · markdown · cod-0331',
        o: `## 2.4.1\n- Fix retry backoff ({{a41f9c2e7d0b3355e8c1f02d9b6a7e4c1d8f0a62}})\n- Bump parser to 3.2`,
        rival: 'guard', n: 0, why: 'A 40-character hex string here is a commit reference, not a secret.' },
      { t: 'A public key in a README', meta: 'Code files · markdown · cod-0764',
        o: `Verify releases with our signing key:\n{{ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK9mQ2v7Hc0pX4sR8tW1yZ3aB6dE5fG2hJ0kL9nM7qP}}`,
        rival: 'filter', n: 0, why: 'Public keys are meant to be shared and the model needs them to reason about verification.' },
      { t: 'A placeholder in example config', meta: 'Config dumps · YAML · cfg-0052',
        o: `api:\n  base_url: https://api.example.com\n  token: {{YOUR_TOKEN_HERE}}`,
        rival: 'guard', n: 0, why: 'An obvious template value is left readable so the example still makes sense.' },
      { t: 'A UUID in a database migration', meta: 'Diffs · SQL · dif-0911',
        o: `INSERT INTO plans (id, name)\nVALUES ('{{2f6c1a9e-4b7d-4e0a-9c35-81d2f7b0e6a4}}', 'starter');`,
        rival: 'filter', n: 0, why: 'Row identifiers look random but carry no access on their own.' },
      { t: 'A content hash in a lockfile', meta: 'Code files · JSON · cod-1290',
        o: `"node_modules/ms": {\n  "version": "2.1.3",\n  "integrity": "{{sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/s5xXI6/XXP6tz7R9xAOtHnSO/tXtF3WRTlA==}}"\n}`,
        rival: 'guard', n: 0, why: 'Integrity hashes are public package metadata and keep the lockfile verifiable.' },
    ],
  };

  const TOC = [
    ['introduction', 'Introduction'], ['performance', 'Performance and speed'], ['how', 'How Grain works'], ['market', 'Opening the inference market'],
    ['evaluations', 'Evaluations'], ['built', 'How we built Grain'], ['right', 'Where Grain got it right'], ['levels', 'Toward stronger privacy'], ['availability', 'Availability'],
  ];

  /* ------------------------------------------------------------------ markup */
  const tabs = (items, cls = '') => `<div class="tabsrow ${cls}" role="tablist">${items.map((t, i) => `<button type="button" role="tab" aria-pressed="${i === 0}" data-i="${i}">${t}</button>`).join('')}</div>`;
  const dotSlate = '<i class="ydot" aria-hidden="true"></i>';

  const html = () => `<div class="sheet">
  <section class="s-hero" data-hero aria-label="Grain">
    <canvas aria-hidden="true"></canvas>
    <h1><span>Grain</span></h1>
  </section>

  <div class="s-top" id="grain-top">
    <h2>A new standard<br>for local privacy</h2>
    <nav class="s-toc" aria-label="Contents">${TOC.map(([id, t], i) => `<a href="#grain-${id}" data-to="${id}"><i>(${i + 1})</i><span>${t}</span></a>`).join('')}</nav>
  </div>

  <article class="art">
    <p class="lead" id="s-introduction">We’re introducing Grain, Tessel’s 128 MB privacy model for coding agents. It runs on your own machine and finds credentials almost as reliably as a frontier cloud model.</p>
    <p>Grain lives inside the Tessel client, between your coding agent and whichever inference provider serves the request. Before anything leaves your machine, Tessel swaps sensitive values for placeholders such as <code>⟦MASK:92c9|PASSWORD⟧</code>, keeps the code around them readable, and puts the originals back locally when the reply arrives.</p>
    <p>Across five credential test sets, Grain landed one high-severity credential short of the frontier model and led every other local detector on mean F1. It is planned to ship in the Tessel client together with deterministic rules and a local fingerprint vault.</p>
    <p class="sample">Grain is on the <a href="#roadmap-grain">Roadmap</a> and not released yet. All benchmark figures, detector names and examples on this page are illustrative targets, not measured results.</p>

    <h2 id="s-performance">Performance and speed</h2>
    <p>Grain is the only local detector inside the frontier-class zone next to the cloud model, and it is quick enough to check every agent turn.</p>
    <ul class="dots">
      <li><b>Overall detection.</b> Grain fully masked ${pct(S.r)} of labelled credential occurrences. The frontier model reached ${pct(F.r)} with a general secret-detection prompt. The closest other local detector on recall reached ${pct(byId.filter.r)}.</li>
      <li><b>High-severity credentials.</b> Grain caught 721 of 724, against 722 for the frontier model.</li>
      <li><b>Size and speed.</b> At 128 MB, Grain scans a 1,000-token message in about 47 ms on a laptop GPU, and runs on the CPU on Linux.</li>
    </ul>
    <figure class="fig wide" data-fig="scatter">
      ${tabs(['Average', ...SETS])}
      <div class="fcard">
        <div class="fh"><b>Credential detection across local tools and the frontier model</b><small>Found vs. precision</small></div>
        <div class="legend"><span><i style="background:var(--yellow);box-shadow:0 0 0 1.5px #1b1a16"></i>Grain</span><span><i style="background:#1b1a16"></i>Frontier model (secret-detection prompt)</span><span><i style="background:#b6afa1"></i>Other local tools</span><span><i style="background:#eef0ef;box-shadow:inset 0 0 0 1px #b6afa1;border-radius:2px"></i>Frontier-class zone</span></div>
        <div class="chart" data-chart></div>
      </div>
      <figcaption class="cap">Five credential test sets evaluate precision against whole credentials masked, across nine local detectors and a frontier cloud model under a general secret-detection prompt. Higher means more real secrets caught; further right means fewer false alarms.</figcaption>
    </figure>

    <h2 id="s-how">How Grain works</h2>
    <p>Grain runs inside Tessel’s local proxy and inspects every outbound request before it leaves your machine. In a chat window you decide what to paste. A coding agent opens files, configs, logs and terminal output on its own.</p>
    <p>For each request, Tessel checks deterministic rules and your local fingerprint vault first, then scans the remaining text with Grain. Sensitive values turn into deterministic placeholders, so prompt caching keeps working. When the model answers, Tessel restores the originals locally in the reply and keeps tool-call arguments masked by default.</p>
    <figure class="fig wide" data-fig="term">
      <div class="fcard">
        <div class="fh"><b>Terminal output before and after Grain</b><button class="mini" type="button" data-replay>Replay</button></div>
        <div class="tpanel"><p class="tl">What your agent reads</p><pre data-raw></pre></div>
        <div class="tpanel"><p class="tl">What the provider sees</p><pre data-safe></pre></div>
      </div>
      <figcaption class="cap">Grain masks names, emails, passwords, API keys and private keys in made-up terminal output, while commands, flags, hostnames and variable names stay readable. Every sensitive value shown is invented for illustration.</figcaption>
    </figure>
    <figure class="fig wide">
      <div class="fcard chipsfig">
        <div class="fh"><b>What Grain masks and what stays readable</b></div>
        <div class="cols3">
          <div><h4>What stays local</h4><h5>Credentials</h5><div class="cs">${['API keys', 'Tokens', 'Passwords', 'Private keys', 'Seed phrases', 'Session cookies'].map((c) => `<span>${c}</span>`).join('')}</div></div>
          <div><h4>&nbsp;</h4><h5>Personal data</h5><div class="cs">${['Names', 'Organizations', 'Email addresses', 'Phone numbers', 'Addresses', 'Identity numbers', 'Bank and card numbers', 'Dates of birth', 'IP and MAC addresses'].map((c) => `<span>${c}</span>`).join('')}</div></div>
          <div class="ro"><h4>What stays readable</h4><h5>&nbsp;</h5><div class="cs">${['Source code', 'Business logic', 'URLs', 'Plain dates', 'Amounts', 'Hashes', 'Public keys', 'Variable references'].map((c) => `<span>${c}</span>`).join('')}</div></div>
        </div>
      </div>
      <figcaption class="cap">Tessel’s labelling policy separates values that belong on your machine from the technical context a remote model needs to do its job. Masked values become local placeholders; source code and technical references pass through untouched.</figcaption>
    </figure>

    <h2 id="s-market">Opening the inference market</h2>
    <p>Coding-agent traffic carries live keys and customer data, so most teams stay with a few familiar providers and pick them on trust rather than performance. Masking secrets locally removes that constraint, and teams can choose providers on quality, speed and price alone.</p>
    <p>Prices already vary widely. In a snapshot of open-weight models served by three or more providers on a routing marketplace, the most expensive host charged a median of about 2× the cheapest for the same model, and in the extreme case more than 14×.</p>
    <ul class="dots">
      <li><b>More usable supply.</b> Smaller hosts, regional clouds and open-weight endpoints can serve real coding traffic without spending years earning institutional trust.</li>
      <li><b>Real price discovery.</b> Developers and routers can send each request to the cheapest provider that meets their latency and quality bar.</li>
      <li><b>Competition on merit.</b> When changing providers means changing an endpoint, not deciding who holds your keys, hosts compete on latency, uptime, quality and price.</li>
    </ul>

    <h2 id="s-evaluations">Evaluations</h2>
    <p>F1 runs from 0 to 100. It rewards detectors that catch more credentials while raising fewer false alarms.</p>
    <p>Across five credential test sets, Grain averages ${fx(S.f)} F1. That is ${fx(F.f - S.f)} points behind the frontier model (${fx(F.f)}) and ${fx(S.f - bestLocal.f)} points ahead of the ${bestLocal.name.toLowerCase()} (${fx(bestLocal.f)}), the next-best local detector.</p>
    <figure class="fig wide" data-fig="f1">
      ${tabs(['Average', ...SETS])}
      <div class="fcard">
        <div class="fh"><b>F1 score across five credential test sets</b><small>F1 by test set</small></div>
        <div class="hbars" data-bars></div>
      </div>
      <figcaption class="cap">Each test set has equal weight in mean F1. The frontier model used a general secret-detection prompt.</figcaption>
    </figure>

    <h3>High-severity credentials</h3>
    <p>We looked separately at credentials that can give someone direct access to infrastructure or money. The 724 occurrences came from four of the five test sets and include private keys and private-key fields, cloud credentials and wallet keys.</p>
    <p>Grain met the 90% coverage threshold for 721 of 724 occurrences (99.6%), the frontier model for 722 (99.7%) and the privacy filter for 715 (98.8%). Grain’s three misses were fields of one JSON Web Key pasted in an issue thread.</p>
    <figure class="fig wide" data-fig="grid">
      <div class="fcard">
        <div class="fh"><b>High-severity credentials masked by detector</b><small>High-severity masked</small></div>
        <div class="hshead"><span class="big2" data-hs-n>721</span><span class="of">of 724</span><span class="who" data-hs-who></span><span class="rt" data-hs-rate></span></div>
        <p class="hint">Outlined squares show misses. Select any square to compare detectors.</p>
        <div class="sq" data-sq role="grid" aria-label="724 high-severity credentials"></div>
        <div class="sqnav"><p class="sqinfo" data-sqinfo></p><button type="button" data-prev aria-label="Previous miss">←</button><span data-misscount></span><button type="button" data-next>Next miss →</button></div>
        <div class="segs" data-segs></div>
        <div class="det" data-det></div>
      </div>
      <figcaption class="cap">Four test sets contain 724 high-severity credentials. Each count reflects masking of at least 90% of a credential’s non-space characters. The frontier model used a general secret-detection prompt.</figcaption>
    </figure>

    <h3>Personal data</h3>
    <p>Grain was trained to find personal data in the same pass as credentials: names, emails, addresses and identity numbers. Across 22 open test sets with 22,868 personal values, it finds 93.5%, up from 79.4% for the base tagger we started from.</p>
    <figure class="fig wide">
      <div class="fcard">
        <div class="fh"><b>Personal values found by category</b><small>Found by category</small></div>
        <div class="legend"><span><i style="background:#fff;box-shadow:inset 0 0 0 1.5px #8f897d"></i>Base tagger</span><span><i style="background:var(--yellow);box-shadow:0 0 0 1.5px #1b1a16"></i>Grain</span></div>
        <div class="db" data-db></div>
      </div>
      <figcaption class="cap">Twenty-two open test sets (22,868 personal values) measure whole-value detection across names, contact details, identity numbers and network addresses. Grain improves on the base tagger in every category.</figcaption>
    </figure>

    <h2 id="s-built">How we built Grain</h2>
    <p>Grain started from an open 355-million-weight personal-data tagger. It already handled personal data well and responded best to fine-tuning. Out of the box it scored 66.0 F1 on credentials, and more than half of its masks landed on harmless text.</p>
    <p>Real codebases are full of commit hashes, public keys and example strings that look like secrets. To teach Grain the difference, we grounded training in close to 50,000 real snippets from open repositories, coding-agent sessions and terminal logs, where harmless look-alikes outnumber real credentials 14 to 1.</p>
    <figure class="fig wide" data-fig="ratio">
      <div class="fcard">
        <div class="fh"><b>Harmless look-alikes vs. real credentials in training</b><small>14-to-1 ratio</small></div>
        <div class="legend"><span><i style="background:#d3ccbc"></i>89,406 harmless look-alikes</span><span><i style="background:#1b1a16"></i>6,476 real credentials</span></div>
        <div class="ratio" data-ratio></div>
      </div>
      <figcaption class="cap">Each dot stands for about 320 snippets. Before synthetic expansion, harmless look-alikes outnumber real credentials 14 to 1.</figcaption>
    </figure>
    <p>Snippets were labelled by AI under a written policy, which saved an estimated 2,500 hours of human review. We grew the training set to about 120,000 snippets (42 million tokens), adding synthetic examples of rare credentials such as wallet seed phrases, tables and business filings for personal data, and snippets in other languages.</p>
    <p>Training lifts full-sized Grain from 66.0 to 91.2 F1. Credential detection rises from 74.5% to 94.9%, and masks on harmless text drop 82%.</p>
    <figure class="fig wide">
      <div class="fcard">
        <div class="fh"><b>Credential detection before and after training</b><small>Base vs. trained</small></div>
        <div class="legend"><span><i style="background:#d3ccbc;border-radius:2px"></i>Base tagger</span><span><i style="background:#1b1a16;border-radius:2px"></i>Full-sized Grain</span></div>
        <div class="tb" data-train></div>
      </div>
      <figcaption class="cap">Overall results cover 7,188 credentials from four test sets. The high-severity row uses the same 724 occurrences and 90% coverage threshold as the grid above.</figcaption>
    </figure>
    <h3>Model size and speed</h3>
    <p>Two compression steps shrink full-sized Grain to 128 MB so it can run before every agent turn. We pruned it from 16 layers to 8, then stored most weights at 4 bits instead of 32. The released model is about 11× smaller and finds 98.9% as many credentials as the full-sized one at the same precision.</p>
    <figure class="fig wide">
      <div class="fcard">
        <div class="fh"><b>Model size, detection, and GPU speed</b><small>Full-sized vs. released</small></div>
        <p class="tl">Size on disk</p>
        <div class="sz" data-sizes></div>
        <p class="tl">Detection and speed</p>
        <div class="kpis">
          <div><small>Credentials found</small><b>98.9%<em>as many</em></b><small>6,751 vs. 6,825</small></div>
          <div><small>High-severity found</small><b>721 of 724</b><small>Same at all three stages</small></div>
          <div><small>1,024-token window</small><b>47 ms<em>per pass</em></b><small>Laptop GPU · prototype</small></div>
        </div>
      </div>
      <figcaption class="cap">Across four test sets with 7,188 credentials, the released model found 6,751 and the full-sized model found 6,825. Speed comes from an earlier prototype build.</figcaption>
    </figure>

    <h2 id="s-right">Where Grain outperformed other local detectors</h2>
    <p>We picked ten examples where Grain got the highlighted value right. In five, it fully masked a credential that the strongest local alternatives missed. In the other five, it left a harmless value readable while another detector flagged it as a secret.</p>
    <figure class="fig wide" data-fig="ex">
      ${tabs([`Missed credentials (${EX.missed.length})`, `False alarms (${EX.false.length})`])}
      <div class="fcard">
        <div class="exhead">
          <div class="exsel"><button type="button" class="exttl" data-exmenu aria-haspopup="listbox"><b data-ext></b><span aria-hidden="true">⌄</span></button><ol class="exlist" data-exlist hidden></ol></div>
          <div class="exnav"><span data-expos></span><button type="button" data-exprev aria-label="Previous example">‹</button><button type="button" data-exnext aria-label="Next example">›</button></div>
        </div>
        <div class="exsub"><span class="meta" data-exmeta></span><div class="vseg" role="group"><button type="button" data-view="o" aria-pressed="false">Original</button><button type="button" data-view="m" aria-pressed="true">After masking</button></div></div>
        <div class="pair" data-pair></div>
        <div class="exfoot"><button type="button" class="mini" data-swap></button></div>
        <p class="why" data-why></p>
      </div>
    </figure>

    <h2 id="s-levels">Toward stronger privacy</h2>
    <p>Tessel measures local privacy against three levels. Level 3 is the strongest local filter available. Level 2 is frontier-grade detection running locally. Level 1 is full protection that catches every leak, or at least every critical credential.</p>
    <p>Grain jumps ${fx(S.f - bestLocal.f)} F1 points past Level 3, where every other local tool tops out, and brings local detection right beside the frontier model at Level 2 (${fx(S.f)} vs. ${fx(F.f)} F1).</p>
    <figure class="fig wide" data-fig="rail">
      <div class="fcard">
        <div class="fh"><b>Where Grain stands on the three privacy levels</b><small>Average F1</small></div>
        <div class="chart" data-rail></div>
      </div>
      <figcaption class="cap">Five credential test sets set the average F1 for every detector on the rail. The dashed arrow shows the direction of layering Tessel’s rules and fingerprint vault over Grain.</figcaption>
    </figure>
    <h3>Moving past Level 2</h3>
    <p>Tessel pairs Grain with exact-match defences along three tracks toward Level 1. Two of them ship today.</p>
    <ul class="dots">
      <li><b>Local fingerprint vault.</b> Shipping today. Register API keys, passwords, wallet keys, card numbers or any custom string as keyed fingerprints, encrypted at rest with no plaintext on disk. The vault matches registered values exactly, whatever the model decides.</li>
      <li><b>Deterministic credential rules.</b> Shipping today. Built-in rules catch structured, high-certainty formats before Grain runs: vendor-prefixed API keys, JWTs and auth tokens, PEM, OpenSSH and PGP private-key blocks, passwords inside connection URLs, and checksum-verified wallet keys.</li>
      <li><b>Ongoing model updates.</b> Future releases add new real-world code, synthetic rare formats and harder patterns such as word-like passwords, signatures inside URLs and JSON key objects. We own the data and labelling pipeline, so stronger compact base models drop straight into the same workflow.</li>
    </ul>
    <p>With rules and the fingerprint vault layered over Grain, developers who register their critical credentials are already close to Level 1.</p>

    <h2 id="s-availability">Availability</h2>
    <p>Grain is available today in the Tessel client. On Apple silicon Macs it runs on the GPU; on Linux (x86_64 and arm64) it runs on the CPU.</p>
    <p>All scanning happens on your machine. By default, Grain masks credentials while built-in rules catch structured keys and checksummed IDs. Optional categories let you mask personal data in the same pass, and the local vault matches any value you register.</p>
    <p>This post opens our series on Distilled Intelligence. Next we’ll cover the rules and fingerprint vault in detail, the next Grain training pass, defences against injected commands in model replies, and how we verify that a provider serves the model it claims.</p>
    <div class="notes">
      <details><summary>Notes</summary><ol>
        <li>All numbers, detector names, test-set names and examples on this page are illustrative sample data written to explain Grain. They are not measurements of any real product.</li>
        <li>“Found” counts a credential when at least 90% of its non-space characters are masked. Precision counts masks that land on labelled sensitive values.</li>
        <li>Mean F1 weights each test set equally. Per-set results are shown in the tabs above each chart.</li>
        <li>The frontier model was given a general secret-detection prompt with no task-specific examples.</li>
      </ol></details>
    </div>
  </article>

  <section class="g-close" aria-label="Get started">
    <canvas class="cmap" aria-hidden="true"></canvas>
    <h2 class="say">Run Grain locally <em>with any AI provider.</em></h2>
    <div class="acts">
      <a class="btn dark" href="#roadmap-grain">See the roadmap <i>→</i></a>
      <a class="btn line" href="#docs">Read the docs</a>
    </div>
  </section></div>
  ${T.footerHTML()}`;

  /* ------------------------------------------------------------------ hero canvas */
  function heroCanvas(canvas) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, stat = null, refl = null, raf = 0, on = false, last = 0;
    const streaks = [];
    let cols = 0, cw = 0;
    const build = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      cols = Math.max(14, Math.round(W / 39)); cw = W / cols;
      const fy = H * 0.65;
      // static layer: background, ribbed columns, stepped shading, title block
      stat = document.createElement('canvas'); stat.width = canvas.width; stat.height = canvas.height;
      const s = stat.getContext('2d'); s.scale(dpr, dpr);
      const bg = s.createLinearGradient(0, 0, W, fy);
      bg.addColorStop(0, '#f1ede4'); bg.addColorStop(0.45, '#e6e0d2'); bg.addColorStop(1, '#d8d0bf');
      s.fillStyle = bg; s.fillRect(0, 0, W, fy);
      for (let i = 0; i < cols; i++) {
        const x = i * cw, k = i / (cols - 1);
        const g = s.createLinearGradient(x, 0, x + cw, 0);
        g.addColorStop(0, 'rgba(255,255,255,.45)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(60,50,30,.09)');
        s.fillStyle = g; s.fillRect(x, 0, cw, fy);
        // stepped band: columns to the right get a darker lower part starting lower down
        const step = fy * (0.08 + 0.55 * Math.pow(k, 1.4)) + (i % 3) * 6;
        const sg = s.createLinearGradient(0, step, 0, fy);
        sg.addColorStop(0, 'rgba(60,50,30,.11)'); sg.addColorStop(1, 'rgba(60,50,30,.03)');
        s.fillStyle = sg; s.fillRect(x + cw * 0.12, step, cw * 0.88, fy - step);
        s.fillStyle = 'rgba(27,26,22,.13)'; s.fillRect(x, 0, 1, fy);
      }
      // darker block behind the title
      const bx = W * 0.63, by = H * 0.49;
      const bk = s.createLinearGradient(bx, 0, W, 0);
      bk.addColorStop(0, 'rgba(255,255,255,.82)'); bk.addColorStop(1, 'rgba(255,255,255,.94)');
      s.fillStyle = bk; s.fillRect(bx, by, W - bx, fy - by);
      // floor + base
      const base = s.createLinearGradient(0, fy, 0, H);
      base.addColorStop(0, '#ebe6da'); base.addColorStop(1, '#f5f2eb');
      s.fillStyle = base; s.fillRect(0, fy, W, H - fy);
      // reflection layer: blurred bright bars under the floor line
      refl = document.createElement('canvas'); refl.width = canvas.width; refl.height = canvas.height;
      const q = refl.getContext('2d'); q.scale(dpr, dpr);
      q.filter = `blur(${Math.max(3, cw * 0.14)}px)`;
      for (let i = 0; i < cols; i++) {
        const x = i * cw + cw * 0.22, w = cw * 0.56, k = i / (cols - 1);
        const a = 0.95 - 0.55 * k;
        const g = q.createLinearGradient(0, fy, 0, H * 0.98);
        g.addColorStop(0, `rgba(138,99,210,${a * 0.34})`); g.addColorStop(0.08, `rgba(138,99,210,${a * 0.24})`);
        g.addColorStop(0.32, `rgba(138,99,210,${a * 0.1})`); g.addColorStop(0.42, `rgba(138,99,210,${a * 0.14})`);
        g.addColorStop(0.55, `rgba(138,99,210,${a * 0.05})`); g.addColorStop(1, 'rgba(138,99,210,0)');
        q.fillStyle = g; q.fillRect(x, fy, w, H - fy);
      }
      q.filter = 'none';
      draw(performance.now() / 1000);
    };
    const spawn = (t, init) => {
      const c = Math.floor(Math.random() * cols);
      return { x: c * cw + cw * (0.35 + Math.random() * 0.3), y: init ? Math.random() * H * 0.6 : -Math.random() * H * 0.4, len: 50 + Math.random() * 60, v: 90 + Math.random() * 160, born: t };
    };
    const flashes = [];
    const draw = (t) => {
      if (!stat) return;
      const fy = H * 0.65;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(stat, 0, 0);
      ctx.save();
      ctx.globalAlpha = 0.86 + 0.14 * Math.sin(t * 0.9);
      ctx.drawImage(refl, 0, 0);
      ctx.restore();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // streaks
      for (const s of streaks) {
        const g = ctx.createLinearGradient(0, s.y - s.len, 0, s.y);
        g.addColorStop(0, 'rgba(138,99,210,0)'); g.addColorStop(1, 'rgba(138,99,210,.9)');
        ctx.fillStyle = g; ctx.fillRect(s.x - 0.9, s.y - s.len, 1.8, s.len);
        ctx.fillStyle = 'rgba(138,99,210,.3)'; ctx.fillRect(s.x - 2, s.y - 6, 4, 6);
      }
      // floor flashes
      for (const f of flashes) {
        const a = Math.max(0, 1 - (t - f.t) / 0.9);
        const g = ctx.createRadialGradient(f.x, fy, 0, f.x, fy, cw * 1.6);
        g.addColorStop(0, `rgba(138,99,210,${0.4 * a})`); g.addColorStop(1, 'rgba(138,99,210,0)');
        ctx.fillStyle = g; ctx.fillRect(f.x - cw * 1.6, fy - cw * 1.6, cw * 3.2, cw * 3.2);
      }
      // floor line
      const lg = ctx.createLinearGradient(0, 0, W, 0);
      lg.addColorStop(0, 'rgba(138,99,210,1)'); lg.addColorStop(0.6, 'rgba(138,99,210,.85)'); lg.addColorStop(1, 'rgba(138,99,210,.55)');
      ctx.save(); ctx.shadowColor = 'rgba(138,99,210,.45)'; ctx.shadowBlur = 8;
      ctx.fillStyle = lg; ctx.fillRect(0, fy - 1, W, 2); ctx.restore();
    };
    const tick = (now) => {
      raf = 0;
      if (!on) return;
      const t = now / 1000, dt = Math.min(0.05, last ? t - last : 0.016); last = t;
      const fy = H * 0.65;
      while (streaks.length < Math.max(2, Math.round(cols / 12))) streaks.push(spawn(t, streaks.length < 2));
      for (let i = streaks.length - 1; i >= 0; i--) {
        const s = streaks[i]; s.y += s.v * dt;
        if (s.y >= fy) { flashes.push({ x: s.x, t }); streaks.splice(i, 1); }
      }
      for (let i = flashes.length - 1; i >= 0; i--) if (t - flashes[i].t > 0.9) flashes.splice(i, 1);
      draw(t);
      raf = requestAnimationFrame(tick);
    };
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = () => { if (on || reduce || document.hidden) return; on = true; last = 0; raf = requestAnimationFrame(tick); };
    const stop = () => { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; };
    let vis = false, rt;
    new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { build(); }, 80); }).observe(canvas);
    new IntersectionObserver(([e]) => { vis = e.isIntersecting; vis ? start() : stop(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : vis && start()));
    build();
    return { start, stop };
  }

  /* ------------------------------------------------------------------ figures */
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const wireTabs = (fig, cb) => {
    const row = $('.tabsrow', fig);
    row.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $$('button', row).forEach((x) => x.setAttribute('aria-pressed', x === b));
      cb(+b.dataset.i);
    });
  };

  function scatter(fig) {
    const box = $('[data-chart]', fig);
    const w = 760, h = 470, m = { l: 54, r: 18, t: 14, b: 46 };
    const X = (v) => m.l + (v / 100) * (w - m.l - m.r), Y = (v) => h - m.b - (v / 100) * (h - m.t - m.b);
    const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': 'Scatter chart of credentials found against precision' });
    svg.appendChild(svgEl('rect', { class: 'zone', x: X(78), y: Y(100), width: X(100) - X(78), height: Y(84) - Y(100), rx: 6 }));
    svg.appendChild(svgEl('text', { x: X(100) - 8, y: Y(100) + 16, class: 'lbl2', 'text-anchor': 'end' }, 'Frontier-class zone'));
    for (let v = 0; v <= 100; v += 20) {
      svg.appendChild(svgEl('line', { class: 'gl', x1: X(v), x2: X(v), y1: Y(0), y2: Y(100) }));
      svg.appendChild(svgEl('line', { class: 'gl', x1: X(0), x2: X(100), y1: Y(v), y2: Y(v) }));
      svg.appendChild(svgEl('text', { x: X(v), y: h - m.b + 18, 'text-anchor': 'middle' }, v + '%'));
      svg.appendChild(svgEl('text', { x: m.l - 10, y: Y(v) + 4, 'text-anchor': 'end' }, v + '%'));
    }
    svg.appendChild(svgEl('text', { x: X(50), y: h - 6, 'text-anchor': 'middle', class: 'lbl2' }, 'Precision (fewer false alarms) →'));
    const yl = svgEl('text', { x: 0, y: 0, 'text-anchor': 'middle', class: 'lbl2', transform: `translate(14 ${Y(50)}) rotate(-90)` }, 'Credentials found (masked whole) →');
    svg.appendChild(yl);
    const pts = DET.slice().reverse().map((d) => {
      const g = svgEl('g', { class: 'pgp' + (d.me ? ' me' : d.ref ? ' ref' : '') });
      g.appendChild(svgEl('circle', { r: d.me ? 7 : 5.5, class: 'pt' }));
      const t = svgEl('text', { x: d.dx, y: d.dy, class: d.me || d.ref ? 'lbl2 strong' : '' }, d.me ? 'Grain' : d.ref ? 'Frontier model' : d.name);
      t.style.textAnchor = d.anchor || 'start';
      g.appendChild(t);
      const tip = svgEl('title'); g.appendChild(tip);
      svg.appendChild(g);
      return { d, g, tip };
    });
    box.appendChild(svg);
    const set = (k) => {
      pts.forEach(({ d, g, tip }) => {
        const v = k === 0 ? { p: d.sets.reduce((a, s) => a + s.p, 0) / 5, r: d.sets.reduce((a, s) => a + s.r, 0) / 5 } : d.sets[k - 1];
        g.style.transform = `translate(${X(v.p)}px, ${Y(v.r)}px)`;
        tip.textContent = `${d.name}: ${pct(v.r)} found, ${pct(v.p)} precision`;
      });
    };
    set(0);
    wireTabs(fig, set);
  }

  function f1bars(fig) {
    const box = $('[data-bars]', fig);
    const rows = DET.map((d) => `<div class="r${d.me ? ' me' : ''}${d.ref ? ' ref' : ''}" data-id="${d.id}"><span>${d.me ? dotSlate : ''}${esc(d.name)}${d.sub ? `<small>${esc(d.sub)}</small>` : ''}</span><div class="trk"><div class="fil"></div></div><b class="v"></b></div>`).join('');
    box.innerHTML = rows;
    const set = (k) => {
      const vals = DET.map((d) => ({ d, v: k === 0 ? d.f : d.sets[k - 1].f })).sort((a, b) => b.v - a.v);
      vals.forEach(({ d, v }, i) => {
        const r = $(`[data-id="${d.id}"]`, box);
        r.style.order = i;
        $('.fil', r).style.width = v + '%';
        $('.v', r).textContent = v.toFixed(1);
      });
    };
    set(0);
    wireTabs(fig, set);
  }

  function hsGrid(fig) {
    const sq = $('[data-sq]', fig), info = $('[data-sqinfo]', fig), det = $('[data-det]', fig), segs = $('[data-segs]', fig);
    let cur = HS_DET[1], sel = -1;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < HS_TOTAL; i++) { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.setAttribute('aria-label', 'Credential ' + (i + 1)); frag.appendChild(b); }
    sq.appendChild(frag);
    const cells = [...sq.children];
    det.innerHTML = HS_DET.map((d) => `<button type="button" data-d="${d.id}" aria-pressed="${d === cur}"><span>${d.id === 'grain' ? dotSlate : ''}${esc(d.name)}${d.sub ? `<small>${esc(d.sub)}</small>` : ''}</span><span class="n"><b>${HS_TOTAL - d.miss}</b> of ${HS_TOTAL}<small>${d.miss} missed</small></span></button>`).join('');
    const describe = (i) => {
      const s = segOf(i);
      const caught = HS_DET.filter((d) => !d.set.has(i)).map((d) => d.name);
      const missed = HS_DET.filter((d) => d.set.has(i)).map((d) => d.name);
      info.innerHTML = `<b>#${i + 1}</b> · ${s.name} · ${HS_KIND(i)}${cur.id === 'grain' && cur.set.has(i) ? ' (one field of a JSON Web Key)' : ''}. ` +
        (missed.length ? `Missed by ${missed.map(esc).join(', ')}.` : 'Caught by all five detectors.') + (missed.length && caught.length ? ` Caught by ${caught.length} of 5.` : '');
    };
    const paint = () => {
      cells.forEach((c, i) => { c.classList.toggle('miss', cur.set.has(i)); c.classList.toggle('sel', i === sel); });
      $('[data-hs-n]', fig).textContent = HS_TOTAL - cur.miss;
      $('[data-hs-who]', fig).innerHTML = (cur.id === 'grain' ? dotSlate : '') + esc(cur.name);
      $('[data-hs-rate]', fig).textContent = `${(((HS_TOTAL - cur.miss) / HS_TOTAL) * 100).toFixed(1)}% · ${cur.miss} missed`;
      $('[data-misscount]', fig).textContent = `${cur.miss} missed`;
      $$('button', det).forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === cur.id));
      let a = 0;
      segs.innerHTML = HS_SEGS.map((s) => {
        let miss = 0; for (let i = a; i < a + s.n; i++) if (cur.set.has(i)) miss++;
        a += s.n;
        const ok = s.n - miss;
        return `<div><p><b>${s.name}</b><span>${miss ? miss + ' missed' : '100%'}</span></p><small>${ok}/${s.n}</small><i style="--w:${(ok / s.n) * 100}%"></i></div>`;
      }).join('');
      if (sel >= 0) describe(sel); else info.textContent = 'Select a square, or step through the misses.';
    };
    sq.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; sel = +b.dataset.i; paint(); });
    det.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur = HS_DET.find((d) => d.id === b.dataset.d); sel = -1; paint(); });
    const step = (dir) => {
      const L = cur.list; if (!L.length) return;
      let k = L.indexOf(sel);
      k = k < 0 ? (dir > 0 ? 0 : L.length - 1) : (k + dir + L.length) % L.length;
      sel = L[k]; paint();
      cells[sel].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    $('[data-prev]', fig).addEventListener('click', () => step(-1));
    $('[data-next]', fig).addEventListener('click', () => step(1));
    paint();
  }

  function dumbbell(fig) {
    const box = $('[data-db]', fig);
    const P = (v) => ((v - 60) / 40) * 100;
    box.innerHTML = PII.map((c) => `<div class="r"><span>${c.name}<small>${c.n} values</small></span>
      <div class="ax"><span class="ln" style="left:${P(c.a)}%;width:${P(c.b) - P(c.a)}%"></span><i class="pa" style="left:${P(c.a)}%"></i><i class="pb" style="left:${P(c.b)}%"></i>
      <em class="la" style="left:${P(c.a)}%">${pct(c.a)}</em><em class="lb" style="left:${P(c.b)}%">${pct(c.b)}</em></div>
      <b class="gain">+${(c.b - c.a).toFixed(1)} pt</b></div>`).join('') +
      `<div class="r axis"><span></span><div class="ax">${[60, 70, 80, 90, 100].map((v) => `<em style="left:${P(v)}%">${v}%</em>`).join('')}</div><span></span></div>`;
  }

  function ratio(fig) {
    const box = $('[data-ratio]', fig);
    const n = 300, ys = new Set();
    let k = 1; while (ys.size < 20) ys.add(Math.floor(hash('r' + k++) * n));
    box.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${ys.has(i) ? 'y' : ''}"></i>`).join('');
  }

  function train(fig) {
    $('[data-train]', fig).innerHTML = TRAIN.map((r) => `<div class="r"><span>${r.name}${r.sub ? `<small>${r.sub}</small>` : ''}</span>
      <div class="pairbars"><p><i class="pa" style="width:${(r.a / r.max) * 100}%"></i><em>${r.fmt(r.a)}</em></p><p><i class="pb" style="width:${(r.b / r.max) * 100}%"></i><em>${r.fmt(r.b)}</em></p></div>
      <b class="d">${r.delta}</b></div>`).join('');
  }

  function sizes(fig) {
    $('[data-sizes]', fig).innerHTML = SIZES.map((s) => `<div class="r${s.me ? ' me' : ''}"><span>${s.me ? dotSlate : ''}${s.name}<small>${s.sub}</small></span><div class="trk"><div class="fil" style="width:${(s.mb / 1419) * 100}%"></div></div><b class="v">${s.mb.toLocaleString('en-US')} MB<small>${s.note}</small></b></div>`).join('');
  }

  function examples(fig) {
    let kind = 'missed', idx = 0, view = 'm', rivalAlt = false;
    const pair = $('[data-pair]', fig), list = $('[data-exlist]', fig);
    const rivals = { filter: 'guard', guard: 'filter' };
    const render = (s, masked, hit) => esc(s).replace(/\{\{([\s\S]*?)\}\}/g, (_, v) => {
      if (!masked) return `<mark>${v}</mark>`;
      return hit ? `<mark>${esc(MK)}</mark>` : `<mark class="${kind === 'missed' ? 'leak' : 'flag'}">${v}</mark>`;
    });
    const panel = (name, id, ok, masked, maskIt, chars) => `<div class="codeb"><div class="hd"><span class="nm">${id === 'grain' ? dotSlate : '<i class="gdot"></i>'}${esc(name)}</span><span class="${ok ? 'ok' : 'no'}">${ok ? (kind === 'missed' ? 'Masked' : 'Left readable') : kind === 'missed' ? 'Missed' : 'False alarm'}</span></div><pre>${maskIt}</pre><p class="cc">${chars}</p></div>`;
    const draw = () => {
      const L = EX[kind], e = L[idx];
      const rid = rivalAlt ? rivals[e.rival] : e.rival, rival = byId[rid];
      $('[data-ext]', fig).textContent = e.t;
      $('[data-exmeta]', fig).textContent = e.meta;
      $('[data-expos]', fig).textContent = `${idx + 1} of ${L.length}`;
      $('[data-why]', fig).textContent = e.why;
      $('[data-swap]', fig).textContent = `Compare with ${byId[rivals[rid]].name.toLowerCase()} ↔`;
      $$('[data-view]', fig).forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
      const masked = view === 'm';
      const total = e.n || (e.o.match(/\{\{([\s\S]*?)\}\}/) || ['', ''])[1].replace(/\s/g, '').length;
      if (kind === 'missed') {
        pair.innerHTML = panel('Grain', 'grain', true, masked, render(e.o, masked, true), masked ? `${total} of ${total} non-space characters masked` : 'Original text') +
          panel(rival.name, rid, false, masked, render(e.o, masked, false), masked ? `0 of ${total} non-space characters masked` : 'Original text');
      } else {
        pair.innerHTML = panel('Grain', 'grain', true, masked, render(e.o, masked && false, false).replace(/<mark>/g, '<mark class="keep">'), masked ? 'Value left readable' : 'Original text') +
          panel(rival.name, rid, false, masked, masked ? render(e.o, true, true) : render(e.o, false, false), masked ? 'Harmless value masked as a secret' : 'Original text');
      }
      list.innerHTML = L.map((x, i) => `<li><button type="button" data-k="${i}" aria-pressed="${i === idx}">${i + 1}. ${esc(x.t)}</button></li>`).join('');
    };
    wireTabs(fig, (k) => { kind = k ? 'false' : 'missed'; idx = 0; rivalAlt = false; draw(); });
    $('[data-exprev]', fig).addEventListener('click', () => { idx = (idx - 1 + EX[kind].length) % EX[kind].length; rivalAlt = false; draw(); });
    $('[data-exnext]', fig).addEventListener('click', () => { idx = (idx + 1) % EX[kind].length; rivalAlt = false; draw(); });
    $('[data-exmenu]', fig).addEventListener('click', (e) => { e.stopPropagation(); list.hidden = !list.hidden; });
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; idx = +b.dataset.k; list.hidden = true; rivalAlt = false; draw(); });
    document.addEventListener('click', (e) => { if (!list.hidden && !e.target.closest('.exsel')) list.hidden = true; });
    $$('[data-view]', fig).forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; draw(); }));
    $('[data-swap]', fig).addEventListener('click', () => { rivalAlt = !rivalAlt; draw(); });
    draw();
  }

  function rail(fig) {
    const box = $('[data-rail]', fig);
    const w = 760, h = 430, x0 = 330, top = 26, bot = h - 26, lo = 38, hi = 100;
    const Y = (v) => bot - ((v - lo) / (hi - lo)) * (bot - top);
    const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': 'Privacy levels rail with detectors plotted by average F1' });
    svg.appendChild(svgEl('line', { x1: x0, x2: x0, y1: Y(lo), y2: Y(hi), stroke: '#d3ccbc' }));
    [40, 50, 60, 70].forEach((v) => { svg.appendChild(svgEl('line', { x1: x0 - 4, x2: x0 + 4, y1: Y(v), y2: Y(v), stroke: '#b6afa1' })); svg.appendChild(svgEl('text', { x: x0 + 14, y: Y(v) + 4 }, String(v))); });
    const levels = [
      { v: 100, n: 'Level 1', t: 'Full protection', s: 'Every credential caught · 100 F1' },
      { v: F.f, n: 'Level 2', t: 'Frontier-grade guardian', s: `Frontier model (secret-detection prompt) · ${fx(F.f)} F1` },
      { v: bestLocal.f, n: 'Level 3', t: 'Best local filter', s: `Best other local tool · ${fx(bestLocal.f)} F1` },
    ];
    levels.forEach((l) => {
      svg.appendChild(svgEl('line', { x1: 0, x2: w, y1: Y(l.v), y2: Y(l.v), stroke: '#d3ccbc', 'stroke-dasharray': '2 4' }));
      const t = svgEl('text', { x: x0 + 14, y: Y(l.v) - 8, class: 'lbl2 strong' }); t.innerHTML = `${l.n}<tspan class="lt" dx="8">${l.t}</tspan>`;
      svg.appendChild(t);
      svg.appendChild(svgEl('text', { x: x0 + 14, y: Y(l.v) + 14 }, l.s));
    });
    DET.filter((d) => !d.me && !d.ref).forEach((d, i) => svg.appendChild(svgEl('circle', { cx: x0 + (i % 2 ? 6 : -6), cy: Y(d.f), r: 3.6, fill: '#b6afa1' })));
    const ex = svgEl('text', { x: x0 - 22, y: Y(58), 'text-anchor': 'end', class: 'lbl2 strong' }, 'Existing tools'); svg.appendChild(ex);
    svg.appendChild(svgEl('text', { x: x0 - 22, y: Y(58) + 15, 'text-anchor': 'end' }, 'Eight local scanners'));
    // Grain + arrow toward Level 1
    svg.appendChild(svgEl('line', { x1: x0, x2: x0, y1: Y(S.f) - 10, y2: Y(97), stroke: '#1b1a16', 'stroke-dasharray': '3 3', 'marker-end': 'url(#arr)' }));
    const defs = svgEl('defs'); const mk = svgEl('marker', { id: 'arr', viewBox: '0 0 10 10', refX: 5, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
    mk.appendChild(svgEl('path', { d: 'M0 0L10 5L0 10z', fill: '#1b1a16' })); defs.appendChild(mk); svg.appendChild(defs);
    svg.appendChild(svgEl('circle', { cx: x0, cy: Y(S.f), r: 6.5, fill: '#8a63d2', stroke: '#1b1a16', 'stroke-width': 1.5 }));
    svg.appendChild(svgEl('text', { x: x0 - 22, y: Y(S.f) + 5, 'text-anchor': 'end', class: 'big' }, `Grain ${fx(S.f)}`));
    svg.appendChild(svgEl('text', { x: x0 - 22, y: Y(S.f) + 22, 'text-anchor': 'end' }, `+${fx(S.f - bestLocal.f)} F1 past Level 3`));
    svg.appendChild(svgEl('text', { x: x0 - 22, y: Y(96), 'text-anchor': 'end', class: 'lbl2 strong' }, '+ rules and vault'));
    svg.appendChild(svgEl('text', { x: x0 - 22, y: Y(96) + 15, 'text-anchor': 'end' }, 'In Tessel today'));
    box.appendChild(svg);
  }

  function terminal(fig) {
    const LINES = [
      ['$ git log -1 --format=\'%an <%ae>\''],
      ['', ['Dana Whitfield', 'PERSON_NAME', '6b84'], ' <', ['dana.whitfield@harbor-freight-lab.dev', 'EMAIL', '6fbe'], '>'],
      ['$ printenv'],
      ['NODE_ENV=production'],
      ['DATABASE_URL=postgres://orders_app:', ['p7mvq2xke41r', 'PASSWORD', '92c9'], '@db.internal:5432/orders'],
      ['MODEL_API_KEY=', ['sk-demo-u94c0D1lNQgtYk3IMJ9PvMJ11Uqz6DNL', 'API_KEY', '986b'], ''],
      ['PAYMENTS_SECRET=', ['pk_demo_czNvltFhjG9yO7uRQz3lnGl4', 'API_KEY', '74f0'], ''],
      ['WALLET_KEY=', ['0x49e17a32a6a3af3e78e6e783563f06d22aaffa4573292f91', 'CRYPTO_PRIVATE_KEY', 'c176'], ''],
    ];
    const raw = $('[data-raw]', fig), safe = $('[data-safe]', fig);
    const line = (L, mode, upto) => L.map((p) => {
      if (typeof p === 'string') return esc(p);
      if (mode === 'raw') return `<mark>${esc(p[0])}</mark>`;
      const k = p.k; const done = k < upto;
      return `<mark class="${done ? 'ph' : ''}">${esc(done ? `⟦MASK:${p[2]}|${p[1]}⟧` : p[0])}</mark>`;
    }).join('');
    let n = 0; LINES.forEach((L) => L.forEach((p) => { if (typeof p !== 'string') p.k = n++; }));
    raw.innerHTML = LINES.map((L) => line(L, 'raw')).join('\n');
    let timer = 0, played = false;
    const play = () => {
      clearInterval(timer);
      let k = 0;
      safe.innerHTML = LINES.map((L) => line(L, 'safe', 0)).join('\n');
      timer = setInterval(() => { k++; safe.innerHTML = LINES.map((L) => line(L, 'safe', k)).join('\n'); if (k >= n) clearInterval(timer); }, 260);
    };
    safe.innerHTML = LINES.map((L) => line(L, 'safe', n)).join('\n');
    new IntersectionObserver(([e]) => { if (e.isIntersecting && !played) { played = true; play(); } }, { threshold: 0.5 }).observe(safe);
    $('[data-replay]', fig).addEventListener('click', play);
  }

  /* ------------------------------------------------------------------ view */
  let hero = null, spy = null;
  T.view('grain', {
    chrome: 'site',
    title: () => 'Grain',
    render(root) {
      root.innerHTML = html();
      hero = heroCanvas($('.s-hero canvas', root));
      requestAnimationFrame(() => setTimeout(() => $('.s-hero', root).classList.add('on'), 80));
      scatter($('[data-fig="scatter"]', root));
      terminal($('[data-fig="term"]', root));
      f1bars($('[data-fig="f1"]', root));
      hsGrid($('[data-fig="grid"]', root));
      dumbbell($('.db', root).closest('.fig'));
      ratio($('[data-fig="ratio"]', root));
      train($('[data-train]', root).closest('.fig'));
      sizes($('[data-sizes]', root).closest('.fig'));
      examples($('[data-fig="ex"]', root));
      rail($('[data-fig="rail"]', root));
      const cm = $('.cmap', root);
      if (cm && window.TesselGeo) window.TesselGeo.FlatMap(cm, T.isMobile() ? { w: 1.5, right: -0.25, top: 0.5, cols: 110 } : { w: 0.86, right: 0.07, top: 0.5, cols: 190 });
      // fade figures in as they arrive
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('shown'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
      $$('.fig', root).forEach((f) => io.observe(f));
    },
    show(sub, r, root) {
      if (hero) hero.start();
      if (sub && sub !== 'top') {
        const el = $('#s-' + sub, root);
        if (el) { requestAnimationFrame(() => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (T.isMobile() ? 90 : 120), behavior: 'auto' })); return true; }
      }
      return false;
    },
  });
})();
