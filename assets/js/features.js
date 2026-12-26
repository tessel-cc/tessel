/* Tessel — "Features": small 3D scenes drawn on 2D canvas.
   Each scene runs the feature it describes. Drag a scene to turn it,
   click it (or its button) to run it again. The landing page shows the
   live features (#fx-grid); the Roadmap shows the planned ones, through
   T.featureGrid(el, keys).                                               */
(function () {
  'use strict';
  const T = window.Tessel;
  if (!T) return;

  const TAU = Math.PI * 2;
  const clamp = T.clamp, lerp = T.lerp;
  const reduce = () => (typeof T.reduce === 'function' ? T.reduce() : false);
  const WHITE = [255, 255, 255], PAPER = [250, 248, 243], SOFT = [226, 220, 207], DIM = [190, 183, 168], FG = [27, 26, 22];
  const YEL = [138, 99, 210], RED = [181, 67, 31], GRN = [92, 158, 118], INK = [27, 26, 22];
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${+a.toFixed(3)})`;
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const rand = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const R = rand(20261217);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(R() * 16)]).join('');
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

  /* ==================================================================
     A tiny 3D view: yaw/pitch camera, perspective, a painter's queue.
     World is y-up. View space: camera at z = -dist looking along +z.
     ================================================================== */
  class View {
    constructor(canvas) {
      this.c = canvas; this.ctx = canvas.getContext('2d');
      this.q = []; this.dist = 8; this.zoom = 1; this.ox = 0; this.oy = 0;
      this.L = norm([-0.35, 0.85, -0.45]);
      this.cam(0, 0.4);
    }
    size() {
      const r = this.c.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
      this.W = Math.max(1, r.width); this.H = Math.max(1, r.height); this.dpr = dpr;
      this.cx = this.W / 2 + this.ox * this.W; this.cy = this.H / 2 + this.oy * this.H;
      this.f = Math.min(this.W, this.H * 1.45) * this.zoom;
      this.k0 = this.f / this.dist;
      this.fs = clamp(Math.round(this.W / 42), 9, 12);
    }
    cam(yaw, pitch) { this.ca = Math.cos(yaw); this.sa = Math.sin(yaw); this.cp = Math.cos(pitch); this.sp = Math.sin(pitch); }
    rv(x, y, z) {
      const X = x * this.ca + z * this.sa; let Z = -x * this.sa + z * this.ca;
      const Y = y * this.cp + Z * this.sp; Z = -y * this.sp + Z * this.cp;
      return [X, Y, Z];
    }
    pv(v) { const k = this.f / (this.dist + v[2]); return { x: this.cx + v[0] * k, y: this.cy - v[1] * k, z: v[2], k }; }
    p(x, y, z) { return this.pv(this.rv(x, y, z)); }
    begin() {
      const c = this.ctx;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.clearRect(0, 0, this.W, this.H);
      this.q.length = 0;
    }
    push(z, fn) { this.q.push({ z, fn }); }
    flush() {
      this.q.sort((a, b) => b.z - a.z);
      const c = this.ctx;
      for (const it of this.q) it.fn(c);
      this.q.length = 0;
    }
    /* depth cue: 1 near, ~0.3 far, for a scene of radius r */
    cue(z, r = 2.5) { return clamp(0.3 + 0.7 * (1 - (z + r) / (2 * r))); }

    dot(x, y, z, r, col, bias = 0) {
      const p = this.p(x, y, z);
      if (p.k <= 0) return p;
      const rr = Math.max(0.5, r * p.k / this.k0);
      this.push(p.z + bias, (c) => { c.fillStyle = col; c.beginPath(); c.arc(p.x, p.y, rr, 0, TAU); c.fill(); });
      return p;
    }
    seg(a, b, col, w = 1, bias = 0) {
      const p = this.p(a[0], a[1], a[2]), q = this.p(b[0], b[1], b[2]);
      this.push((p.z + q.z) / 2 + bias, (c) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); });
    }
    line(pts, col, w = 1, bias = 0, close = false) {
      const P = pts.map((a) => this.p(a[0], a[1], a[2]));
      const z = P.reduce((s, p) => s + p.z, 0) / P.length;
      this.push(z + bias, (c) => {
        c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath();
        P.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
        if (close) c.closePath();
        c.stroke();
      });
    }
    quad(pts, fill, stroke, w = 1, bias = 0) {
      const P = pts.map((a) => this.p(a[0], a[1], a[2]));
      const z = P.reduce((s, p) => s + p.z, 0) / P.length;
      this.push(z + bias, (c) => {
        c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath();
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
      });
    }
    /* labels sit on top of the geometry; dy nudges them in screen pixels */
    text(x, y, z, str, col, size, align = 'center', dy = 0) {
      const p = this.p(x, y, z);
      const fs = size || this.fs;
      this.push(p.z - 50, (c) => { c.font = `${fs}px ${MONO}`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(str, p.x, p.y + dy); });
    }
    /* shaded box. o: {x,y,z,w,h,d,c,a,top,bot,edge,lw,rx,ry,bias} */
    box(o) {
      const hw = o.w / 2, hh = o.h / 2, hd = o.d / 2;
      const rx = o.rx || 0, ry = o.ry || 0;
      const crx = Math.cos(rx), srx = Math.sin(rx), cry = Math.cos(ry), sry = Math.sin(ry);
      const loc = (x, y, z) => {
        const y1 = y * crx - z * srx, z1 = y * srx + z * crx;
        return [x * cry + z1 * sry, y1, -x * sry + z1 * cry];
      };
      const V = [];
      for (let i = 0; i < 8; i++) {
        const l = loc(i & 4 ? hw : -hw, i & 2 ? hh : -hh, i & 1 ? hd : -hd);
        V.push(this.rv(l[0] + o.x, l[1] + o.y, l[2] + o.z));
      }
      const a = o.a == null ? 1 : o.a;
      for (const [ids, nx, ny, nz] of BOX_FACES) {
        const nl = loc(nx, ny, nz), n = this.rv(nl[0], nl[1], nl[2]);
        let cxv = 0, cyv = 0, czv = 0;
        for (const i of ids) { cxv += V[i][0]; cyv += V[i][1]; czv += V[i][2]; }
        cxv /= 4; cyv /= 4; czv /= 4;
        if (n[0] * cxv + n[1] * cyv + n[2] * (czv + this.dist) >= 0) continue;
        const L = this.L, s = 0.46 + 0.54 * Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
        const base = ny > 0 ? (o.top || o.c) : ny < 0 ? (o.bot || o.c) : o.c;
        const fill = rgba([base[0] * s, base[1] * s, base[2] * s], a);
        const P = ids.map((i) => this.pv(V[i]));
        const edge = o.edge || 'rgba(27,26,22,.13)', lw = o.lw || 1;
        this.push(czv + (o.bias || 0), (c) => {
          c.beginPath(); c.moveTo(P[0].x, P[0].y); c.lineTo(P[1].x, P[1].y); c.lineTo(P[2].x, P[2].y); c.lineTo(P[3].x, P[3].y); c.closePath();
          c.fillStyle = fill; c.fill();
          if (edge) { c.strokeStyle = edge; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); }
        });
      }
    }
    wire(x, y, z, s, col, w = 1) {
      const h = s / 2, P = [];
      for (let i = 0; i < 8; i++) P.push([x + (i & 4 ? h : -h), y + (i & 2 ? h : -h), z + (i & 1 ? h : -h)]);
      for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) this.seg(P[i], P[i | b], col, w);
      return P;
    }
    /* dotted floor, drawn straight away (it never covers anything) */
    floor(y, rx, rz, step, a, round = false) {
      const c = this.ctx;
      for (let x = -rx; x <= rx + 1e-6; x += step) for (let z = -rz; z <= rz + 1e-6; z += step) {
        if (round && x * x + z * z > rx * rx) continue;
        const p = this.p(x, y, z); if (p.k <= 0) continue;
        c.fillStyle = rgba(FG, a * this.cue(p.z, Math.max(rx, rz)));
        c.fillRect(p.x - 0.7, p.y - 0.7, 1.4, 1.4);
      }
    }
  }
  const BOX_FACES = [
    [[4, 5, 7, 6], 1, 0, 0], [[0, 1, 3, 2], -1, 0, 0],
    [[2, 3, 7, 6], 0, 1, 0], [[0, 1, 5, 4], 0, -1, 0],
    [[1, 3, 7, 5], 0, 0, 1], [[0, 2, 6, 4], 0, 0, -1],
  ];
  const bez = (a, c, b, u) => { const v = 1 - u; return [v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1], v * v * a[2] + 2 * v * u * c[2] + u * u * b[2]]; };

  /* ==================================================================
     The ten scenes
     ================================================================== */
  const SCENES = {};

  /* 01 — Smart routing ------------------------------------------------ */
  const MODES = ['Price', 'Speed', 'Reliability', 'Balanced'];
  SCENES.route = {
    pitch: 0.52, spin: 0.16, zoom: 1.02, oy: 0.07, every: 5,
    init(S) {
      S.P = [['A', 0.52, 96, 0.998], ['B', 0.41, 74, 0.990], ['C', 0.63, 168, 0.996], ['D', 0.45, 131, 0.981], ['E', 0.58, 112, 0.999], ['F', 0.39, 61, 0.972], ['G', 0.44, 142, 0.993]]
        .map(([n, price, tps, ok], i) => ({ n, price, tps, ok, a: (i / 7) * TAU + 0.35, h: 0.3, H: 0.3, lit: 0 }));
      S.m = -1; this.poke(S);
    },
    poke(S) {
      S.m = (S.m + 1) % 4;
      const minP = Math.min(...S.P.map((p) => p.price)), maxT = Math.max(...S.P.map((p) => p.tps));
      const sc = S.P.map((p) => {
        const sp = minP / p.price, st = p.tps / maxT, sr = clamp((p.ok - 0.965) / 0.035);
        return [sp, st, sr, (sp + st + sr) / 3][S.m];
      });
      const lo = Math.min(...sc), hi = Math.max(...sc);
      S.P.forEach((p, i) => { p.H = 0.32 + 1.45 * (sc[i] - lo) / (hi - lo || 1); });
      S.best = sc.indexOf(hi); S.win = -1; S.scan = 0;
      S.say(`Ranking 7 providers by ${MODES[S.m].toLowerCase()}…`);
    },
    update(S, dt) {
      S.scan = Math.min(1, S.scan + dt / 1.4);
      const beam = S.scan * TAU + 0.05;
      S.P.forEach((p) => {
        p.h += (p.H - p.h) * Math.min(1, dt * 4);
        const d = ((beam - p.a) % TAU + TAU) % TAU;
        p.lit = S.scan < 1 && d < 0.6 ? 1 : Math.max(0, p.lit - dt * 2.5);
      });
      if (S.scan >= 1 && S.win < 0) {
        S.win = S.best; const p = S.P[S.win];
        S.say(`Priority: ${MODES[S.m]} → Provider ${p.n} · $${p.price.toFixed(2)}/M · ${p.tps} tok/s · ${(p.ok * 100).toFixed(1)}% success`);
      }
    },
    draw(S, v) {
      const Y0 = -0.9, Rr = 2.1;
      v.floor(Y0, 2.7, 2.7, 0.27, 0.32, true);
      for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU; v.dot(Math.cos(a) * Rr, Y0, Math.sin(a) * Rr, 1, 'rgba(27,26,22,.35)', 0.05); }
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const hh = 0.16 + ((i + j + 2) % 2) * 0.12;
        v.box({ x: i * 0.21, y: Y0 + hh / 2, z: j * 0.21, w: 0.17, h: hh, d: 0.17, c: !i && !j && S.win >= 0 ? YEL : PAPER });
      }
      const hub = [0, Y0 + 0.32, 0];
      if (S.scan < 1) {
        const a = S.scan * TAU + 0.05;
        v.seg(hub, [Math.cos(a) * Rr, Y0 + 0.05, Math.sin(a) * Rr], rgba(YEL, 0.85), 1.4);
      }
      S.P.forEach((p, i) => {
        const x = Math.cos(p.a) * Rr, z = Math.sin(p.a) * Rr;
        const win = i === S.win;
        const c = win ? YEL : mix(SOFT, WHITE, p.lit);
        v.box({ x, y: Y0 + p.h / 2, z, w: 0.36, h: p.h, d: 0.36, c, edge: p.lit > 0.2 ? rgba(YEL, 0.8 * p.lit) : null });
        v.text(x * 1.2, Y0, z * 1.2, p.n, win ? '#7a52c8' : 'rgba(27,26,22,.6)');
        if (win) {
          const top = [x, Y0 + p.h + 0.02, z];
          v.seg(hub, top, rgba(YEL, 0.9), 1.6, 0.02);
          for (let k = 0; k < 3; k++) {
            const u = (S.t * 0.7 + k / 3) % 1;
            v.dot(lerp(hub[0], top[0], u), lerp(hub[1], top[1], u), lerp(hub[2], top[2], u), 2.6, '#8a63d2', -0.05);
          }
          v.text(x, Y0 + p.h + 0.34, z, `$${p.price.toFixed(2)}`, '#7a52c8');
        }
      });
    },
  };

  /* 02 — Local masking with Grain ------------------------------------- */
  const SECRETS = ['API key', 'email', 'password', 'IP address', 'card number', 'access token', 'phone number'];
  SCENES.mask = {
    pitch: 0.88, sway: 0.42, yaw0: 0, zoom: 1.2, oy: 0.02, every: 6.5,
    init(S) {
      S.tiles = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) S.tiles.push({ x: (c - 2.5) * 0.66, z: (r - 1.5) * 0.47, a: 0, sec: false, hit: false, len: 0.12 + R() * 0.24 });
      this.poke(S);
    },
    poke(S) {
      S.tiles.forEach((t) => { t.sec = false; t.hit = false; t.kind = ''; });
      const idx = [...S.tiles.keys()].sort(() => R() - 0.5).slice(0, 4 + Math.floor(R() * 3));
      const kinds = [...SECRETS].sort(() => R() - 0.5);
      idx.forEach((i, k) => { S.tiles[i].sec = true; S.tiles[i].kind = kinds[k % kinds.length]; });
      S.n = idx.length; S.masked = 0; S.sx = -2.7; S.done = false; S.found = [];
      S.say('Scanning the prompt on your machine…');
    },
    update(S, dt) {
      if (!S.done) {
        S.sx += dt * 1.6;
        S.tiles.forEach((t) => {
          if (t.sec && !t.hit && S.sx > t.x) { t.hit = true; S.masked++; S.found.push(t.kind); S.say(`Masked ${t.kind} → {{secret_${S.masked}}} · ${S.masked} of ${S.n} so far`); }
        });
        if (S.sx > 2.8) { S.done = true; S.say(`${S.tiles.length} tokens checked locally · ${S.n} secrets masked · 0 sent in clear`); }
      }
      S.tiles.forEach((t) => { t.a += ((t.hit ? Math.PI : 0) - t.a) * Math.min(1, dt * 7); });
    },
    draw(S, v) {
      v.floor(-0.12, 2.3, 1.25, 0.23, 0.32);
      S.tiles.forEach((t) => {
        const lift = 0.28 * Math.sin(clamp(t.a / Math.PI) * Math.PI);
        v.box({ x: t.x, y: lift, z: t.z, w: 0.56, h: 0.07, d: 0.36, rx: t.a, c: [226, 220, 207], top: [252, 251, 247], bot: YEL });
        if (t.a < 0.15) v.seg([t.x - 0.2, 0.04, t.z], [t.x - 0.2 + t.len, 0.04, t.z], rgba(INK, 0.5), 1.3, -0.02);
        if (t.a > Math.PI - 0.15) v.seg([t.x - 0.12, 0.04, t.z], [t.x + 0.12, 0.04, t.z], rgba(INK, 0.55), 1.3, -0.02);
      });
      if (!S.done) {
        const x = S.sx, z0 = -1.15, z1 = 1.15;
        v.quad([[x, -0.1, z0], [x, -0.1, z1], [x, 0.75, z1], [x, 0.75, z0]], rgba(YEL, 0.1), null, 1, 0);
        v.seg([x, -0.1, z0], [x, -0.1, z1], rgba(YEL, 0.95), 1.6, -0.1);
        v.seg([x, 0.75, z0], [x, 0.75, z1], rgba(YEL, 0.45), 1, -0.1);
      }
    },
  };

  /* 03 — Confidential gateway (TEE) ----------------------------------- */
  SCENES.tee = {
    pitch: 0.34, spin: 0.22, yaw0: 0.5, zoom: 0.92, every: 6,
    init(S) {
      S.parts = Array.from({ length: 22 }, (_, i) => ({ u: i / 22, y: (R() - 0.5) * 0.7, z: (R() - 0.5) * 0.7 }));
      S.att = -1; S.hold = 0;
      S.base = 'Tessel sees the model and token count · contents visible: 0 bytes';
      S.say(S.base);
    },
    poke(S) { S.att = 0; S.say('Checking the gateway’s attestation…'); },
    update(S, dt) {
      S.parts.forEach((p) => { p.u = (p.u + dt * 0.14) % 1; });
      if (S.att >= 0) {
        S.att += dt / 1.3;
        if (S.att >= 1) { S.att = -1; S.hold = 3.5; S.say(`Attestation verified · measurement ${hex(4)}…${hex(4)} matches the published build`); }
      } else if (S.hold > 0) { S.hold -= dt; if (S.hold <= 0) S.say(S.base); }
    },
    draw(S, v) {
      v.floor(-1.25, 3.2, 1.2, 0.3, 0.22);
      v.seg([-2.85, 0, 0], [2.85, 0, 0], 'rgba(27,26,22,.18)', 1, 0.3);
      v.box({ x: -3.15, y: 0, z: 0, w: 0.46, h: 0.46, d: 0.46, c: PAPER });
      v.box({ x: 3.15, y: 0, z: 0, w: 0.46, h: 0.46, d: 0.46, c: PAPER });
      v.text(-3.15, -0.48, 0, 'you', 'rgba(27,26,22,.7)');
      v.text(3.15, -0.48, 0, 'provider', 'rgba(27,26,22,.7)');
      const P = v.wire(0, 0, 0, 2.2, 'rgba(27,26,22,.42)', 1);
      P.forEach((q) => v.dot(q[0], q[1], q[2], 1.8, 'rgba(27,26,22,.7)'));
      v.box({ x: 0, y: 0, z: 0, w: 0.95, h: 0.95, d: 0.95, c: YEL, a: 0.14, edge: rgba(YEL, 0.9), lw: 1.1 });
      v.text(0, 1.42, 0, 'TEE gateway', 'rgba(27,26,22,.75)');
      S.parts.forEach((p) => {
        const x = -2.85 + p.u * 5.7;
        const inner = Math.abs(x) < 0.47, inCube = Math.abs(x) < 1.1;
        const sq = inCube ? 0.55 : 1;
        const y = p.y * sq, z = p.z * sq;
        if (inner) v.dot(x, y * 0.6, z * 0.6, 2.8, 'rgba(27,26,22,.95)');
        else v.dot(x, y, z, 1.9, rgba(YEL, 0.9));
      });
      if (S.att >= 0) {
        const y = -1.1 + T.easeInOut(S.att) * 2.2, h = 1.16;
        v.line([[-h, y, -h], [h, y, -h], [h, y, h], [-h, y, h]], rgba(YEL, 0.95), 1.6, -0.2, true);
      }
    },
  };

  /* 04 — Model authenticity ------------------------------------------- */
  const REF = Array.from({ length: 14 }, (_, i) => 0.25 + 1.05 * Math.abs(Math.sin(i * 1.7) * 0.75 + Math.sin(i * 0.55 + 1) * 0.45));
  const FP_PROV = [
    ['Provider 2', 0.025, ''], ['Provider 5', 0.035, ''], ['Provider 7', 0.55, 'serves a 4-bit quantized copy'],
    ['Provider 3', 0.02, ''], ['Provider 9', 0.7, 'serves a smaller model'],
  ];
  SCENES.fp = {
    pitch: 0.5, sway: 0.4, yaw0: -0.45, zoom: 1.12, oy: 0.06, every: 4.6,
    init(S) { S.k = -1; S.h = REF.map(() => 0.2); this.poke(S); },
    poke(S) {
      S.k = (S.k + 1) % FP_PROV.length;
      const [name, dev, why] = FP_PROV[S.k];
      S.tgt = REF.map((r, i) => {
        const n = Math.sin(i * 12.9898 + S.k * 78.233) * 43758.5453; const noise = (n - Math.floor(n)) * 2 - 1;
        return why ? lerp(r, 0.25 + 1.1 * Math.abs(Math.cos(i * 1.13 + S.k)), dev) : r * (1 + dev * noise);
      });
      const diff = S.tgt.reduce((s, h, i) => s + Math.abs(h - REF[i]), 0) / REF.reduce((s, r) => s + r, 0);
      S.sim = clamp(1 - diff * 0.6, 0, 1); S.bad = !!why; S.why = why; S.name = name; S.ph = 0; S.told = false;
      S.say(`Sending hidden test prompts to ${name}…`);
    },
    update(S, dt) {
      S.ph = Math.min(1.4, S.ph + dt / 1.3);
      S.h = S.h.map((h, i) => {
        const go = clamp(S.ph * 1.4 - i / REF.length * 0.6);
        return h + ((go > 0 ? S.tgt[i] : 0.12) - h) * Math.min(1, dt * 6);
      });
      if (S.ph >= 1 && !S.told) {
        S.told = true;
        S.say(S.bad ? `${S.name} · similarity ${S.sim.toFixed(2)} · ${S.why} · removed, charges refunded` : `${S.name} · similarity ${S.sim.toFixed(3)} · matches the fingerprint · stays in routing`);
      }
    },
    draw(S, v) {
      const Y0 = -0.75, n = REF.length, gap = 0.31;
      v.floor(Y0, 2.4, 1.1, 0.24, 0.28);
      const done = S.ph >= 1;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * gap;
        v.box({ x, y: Y0 + REF[i] / 2, z: 0.42, w: 0.18, h: REF[i], d: 0.18, c: DIM });
        const h = S.h[i];
        const col = done && S.bad ? RED : PAPER;
        v.box({ x, y: Y0 + h / 2, z: -0.32, w: 0.18, h, d: 0.18, c: col, top: done ? (S.bad ? RED : GRN) : null });
        const off = Math.abs(h - REF[i]) > 0.18;
        v.seg([x, Y0 + h, -0.32], [x, Y0 + REF[i], 0.42], done && off && S.bad ? rgba(RED, 0.75) : 'rgba(27,26,22,.16)', 1, -0.01);
      }
      v.text(-((n - 1) / 2) * gap - 0.2, Y0 + 0.02, 0.42, 'fingerprint', 'rgba(27,26,22,.55)', null, 'right');
      v.text(-((n - 1) / 2) * gap - 0.2, Y0 + 0.02, -0.32, S.name, done && S.bad ? '#b5431f' : 'rgba(27,26,22,.85)', null, 'right');
    },
  };

  /* 05 — Automatic failover ------------------------------------------- */
  SCENES.fail = {
    pitch: 0.46, sway: 0.42, yaw0: 0.28, zoom: 1.16, oy: 0.05, every: 6,
    init(S) {
      S.N = [{ n: 'A', z: -1.1, down: 0 }, { n: 'B', z: 0, down: 0 }, { n: 'C', z: 1.1, down: 0 }];
      S.act = 0; S.pk = []; S.drop = []; S.gen = 0;
      S.say('Requests go to Provider A, the cheapest you hold a key for');
    },
    poke(S) {
      const from = S.N[S.act];
      from.down = 1;
      S.pk.forEach((p) => { if (p.to === S.act) S.drop.push({ p: bez(...this.path(S, p.to), p.u), life: 1 }); });
      S.pk = S.pk.filter((p) => p.to !== S.act);
      let nx = S.act;
      for (let k = 1; k <= 3; k++) { const j = (S.act + k) % 3; if (!S.N[j].down) { nx = j; break; } }
      S.act = nx;
      const ms = 140 + Math.floor(R() * 90);
      S.say(`Provider ${from.n} answered 503 · request moved to ${S.N[nx].n} in ${ms} ms · both attempts on the receipt`);
    },
    path(S, i) { const z = S.N[i].z; return [[-2.0, 0, 0], [0, 0.95, z * 0.5], [1.72, 0, z]]; },
    update(S, dt) {
      S.N.forEach((n) => { if (n.down) n.down = Math.max(0, n.down - dt / 5.5); });
      S.gen -= dt;
      if (S.gen <= 0) { S.gen = 0.24; S.pk.push({ u: 0, to: S.act }); }
      S.pk.forEach((p) => { p.u += dt * 0.85; });
      S.pk = S.pk.filter((p) => p.u < 1);
      S.drop.forEach((d) => { d.life -= dt * 1.4; d.p[1] -= dt * 1.2; });
      S.drop = S.drop.filter((d) => d.life > 0);
    },
    draw(S, v) {
      v.floor(-0.45, 2.8, 1.6, 0.28, 0.24);
      v.box({ x: -2.3, y: 0, z: 0, w: 0.56, h: 0.56, d: 0.56, c: PAPER });
      v.text(-2.3, -0.55, 0, 'your app', 'rgba(27,26,22,.7)');
      S.N.forEach((n, i) => {
        const [a, c, b] = this.path(S, i);
        const pts = []; for (let k = 0; k <= 18; k++) pts.push(bez(a, c, b, k / 18));
        const on = i === S.act;
        v.line(pts, on ? rgba(YEL, 0.9) : n.down ? rgba(RED, 0.25) : 'rgba(27,26,22,.16)', on ? 1.6 : 1, 0.05);
        const shake = n.down > 0.9 ? Math.sin(S.t * 60) * 0.04 : 0;
        const col = n.down ? mix(PAPER, RED, Math.min(1, n.down * 1.6)) : PAPER;
        v.box({ x: 2.0 + shake, y: -0.12 * Math.min(1, n.down * 3), z: n.z, w: 0.5, h: 0.5, d: 0.5, c: col, top: on ? YEL : null });
        v.text(2.0, -0.52, n.z, n.down ? `${n.n} · down` : n.n, n.down ? '#b5431f' : on ? '#7a52c8' : 'rgba(27,26,22,.65)');
      });
      v.text(2.0, 0.62, 0, 'same model', 'rgba(27,26,22,.5)', null, 'center', -14);
      S.pk.forEach((p) => { const q = bez(...this.path(S, p.to), p.u); v.dot(q[0], q[1], q[2], 2.4, '#8a63d2', -0.05); });
      S.drop.forEach((d) => v.dot(d.p[0], d.p[1], d.p[2], 2.2, rgba(RED, d.life), -0.05));
    },
  };

  /* 06 — Open price market -------------------------------------------- */
  const MK = [['Sonnet 5.5', 2.0], ['GPT-6.3 Astra', 2.47], ['Gemini 4 Carbon', 3.98], ['Kimi K3', 0.6], ['GLM 5.3 Flash', 0.07]];
  SCENES.market = {
    pitch: 0.55, sway: 0.4, yaw0: -0.5, zoom: 1.08, oy: 0.06,
    init(S) {
      S.rows = MK.map(([name, base]) => ({ name, base, o: Array.from({ length: 6 }, () => ({ p: base, h: 0.2 })) }));
      S.focus = 0; S.tick = 0; this.poke(S);
    },
    poke(S) {
      S.rows.forEach((r) => r.o.forEach((o) => { o.p = r.base * (0.82 + R() * 0.75); }));
      S.tick = 0; this.tell(S);
    },
    tell(S) {
      const r = S.rows[S.focus], ps = r.o.map((o) => o.p);
      const lo = Math.min(...ps), hi = Math.max(...ps), j = ps.indexOf(lo);
      const f = (x) => (x < 1 ? x.toFixed(3) : x.toFixed(2));
      S.say(`${r.name} · 6 offers from $${f(lo)} to $${f(hi)}/M · cheapest: Provider ${j + 1}`);
    },
    update(S, dt) {
      S.tick += dt;
      if (S.tick > 1.7) {
        S.tick = 0;
        const r = pick(S.rows), o = pick(r.o);
        o.p = clamp(o.p * (0.88 + R() * 0.24), r.base * 0.7, r.base * 1.7);
        S.focus = (S.focus + 1) % S.rows.length; this.tell(S);
      }
      S.rows.forEach((r) => { const mx = Math.max(...r.o.map((o) => o.p)); r.o.forEach((o) => { const H = 0.22 + 1.25 * (o.p / mx); o.h += (H - o.h) * Math.min(1, dt * 5); }); });
    },
    draw(S, v) {
      const Y0 = -0.8;
      v.floor(Y0, 1.9, 1.6, 0.24, 0.26);
      S.rows.forEach((r, i) => {
        const z = (i - 2) * 0.6, ps = r.o.map((o) => o.p), lo = ps.indexOf(Math.min(...ps)), f = i === S.focus;
        r.o.forEach((o, j) => {
          const x = (j - 2.5) * 0.6;
          const c = j === lo ? YEL : f ? WHITE : SOFT;
          v.box({ x, y: Y0 + o.h / 2, z, w: 0.34, h: o.h, d: 0.34, c, a: f || j === lo ? 1 : 0.92 });
          if (f && j === lo) v.text(x, Y0 + o.h + 0.25, z, `$${o.p < 1 ? o.p.toFixed(3) : o.p.toFixed(2)}`, '#7a52c8');
        });
        v.text(-2.0, Y0 + 0.03, z, r.name, f ? 'rgba(27,26,22,.95)' : 'rgba(27,26,22,.5)', null, 'right');
      });
    },
  };

  /* 07 — Global provider network -------------------------------------- */
  const D2R = Math.PI / 180;
  const ll = (lat, lon) => [Math.cos(lat * D2R) * Math.sin(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.cos(lon * D2R)];
  const NODES = [['Virginia', 38.9, -77.4], ['Oregon', 45.6, -122.7], ['São Paulo', -23.5, -46.6], ['Frankfurt', 50.1, 8.7], ['London', 51.5, -0.1], ['Mumbai', 19.1, 72.9], ['Singapore', 1.35, 103.8], ['Tokyo', 35.7, 139.7], ['Sydney', -33.9, 151.2], ['Jakarta', -6.2, 106.8], ['Johannesburg', -26.2, 28.0]];
  const USERS = [['Lagos', 6.5, 3.4], ['Mexico City', 19.4, -99.1], ['Seoul', 37.6, 127.0], ['Paris', 48.9, 2.35], ['Toronto', 43.7, -79.4], ['Nairobi', -1.3, 36.8], ['Bangkok', 13.8, 100.5], ['Buenos Aires', -34.6, -58.4], ['Manila', 14.6, 121.0], ['Istanbul', 41.0, 29.0], ['Bandung', -6.9, 107.6], ['Auckland', -36.8, 174.8], ['Chicago', 41.9, -87.6], ['Cairo', 30.0, 31.2]];
  let LANDPTS = null;
  const landPts = () => {
    if (LANDPTS) return LANDPTS;
    LANDPTS = [];
    const N = 5600, ga = Math.PI * (3 - Math.sqrt(5)), land = window.TesselGeo && window.TesselGeo.land;
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), th = i * ga;
      const x = r * Math.cos(th), z = r * Math.sin(th);
      const lat = Math.asin(y) / D2R, lon = Math.atan2(x, -z) / D2R;
      if (!land || land(lat, lon)) LANDPTS.push([x, y, z]);
    }
    return LANDPTS;
  };
  SCENES.globe = {
    pitch: 0.3, spin: 0.05, zoom: 1.05, every: 4.2,
    init(S) { S.last = -1; S.turnYaw = null; this.poke(S); },
    poke(S) {
      let u; do { u = Math.floor(R() * USERS.length); } while (u === S.last);
      S.last = u;
      const [name, lat, lon] = USERS[u], a = ll(lat, lon);
      let best = 0, bd = -2;
      NODES.forEach((n, i) => { const b = ll(n[1], n[2]); const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; if (d > bd) { bd = d; best = i; } });
      const km = Math.acos(clamp(bd, -1, 1)) * 6371;
      S.req = { from: name, to: NODES[best][0], a, b: ll(NODES[best][1], NODES[best][2]), u: 0, km };
      S.turnYaw = lon * D2R; S.turnPitch = clamp(lat * D2R * 0.75, -0.45, 0.85);
      S.say(`Request from ${name} · finding the nearest node that serves the model…`);
      S.told = false;
    },
    update(S, dt) {
      if (S.turnYaw != null && !S.drag) {
        const d = angDiff(S.turnYaw, S.yaw); S.yaw += d * Math.min(1, dt * 2.2);
        S.pitch += (S.turnPitch - S.pitch) * Math.min(1, dt * 2.2);
        if (Math.abs(d) < 0.01) S.turnYaw = null;
      }
      const q = S.req; q.u = Math.min(1, q.u + dt / 1.4);
      if (q.u >= 1 && !S.told) { S.told = true; S.say(`${q.from} → node in ${q.to} · ${fmt(q.km)} km · about ${Math.round(8 + q.km / 190)} ms`); }
    },
    draw(S, v) {
      const RAD = 1.85, c = v.ctx;
      const o = v.p(0, 0, 0), rr = RAD * o.k;
      c.strokeStyle = 'rgba(27,26,22,.14)'; c.lineWidth = 1; c.beginPath(); c.arc(o.x, o.y, rr, 0, TAU); c.stroke();
      const g = c.createRadialGradient(o.x - rr * 0.3, o.y - rr * 0.35, rr * 0.1, o.x, o.y, rr);
      g.addColorStop(0, 'rgba(27,26,22,.07)'); g.addColorStop(1, 'rgba(27,26,22,0)');
      c.fillStyle = g; c.beginPath(); c.arc(o.x, o.y, rr, 0, TAU); c.fill();
      const pts = landPts();
      for (let pass = 0; pass < 2; pass++) {
        c.fillStyle = pass ? 'rgba(27,26,22,.78)' : 'rgba(27,26,22,.12)';
        for (const q of pts) {
          const w = v.rv(q[0] * RAD, q[1] * RAD, q[2] * RAD);
          if ((w[2] < 0) !== !!pass) continue;
          const p = v.pv(w); const s = pass ? 1.5 : 1.1;
          c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        }
      }
      NODES.forEach((n) => {
        const b = ll(n[1], n[2]); const w = v.rv(b[0] * RAD, b[1] * RAD, b[2] * RAD);
        v.dot(b[0] * RAD, b[1] * RAD, b[2] * RAD, 2.6, w[2] < 0 ? '#8a63d2' : 'rgba(138,99,210,.3)');
      });
      const q = S.req, steps = 36, end = Math.max(1, Math.round(steps * T.easeOut(q.u)));
      const om = Math.acos(clamp(q.a[0] * q.b[0] + q.a[1] * q.b[1] + q.a[2] * q.b[2], -1, 1)) || 1e-4;
      const at = (s) => {
        const k1 = Math.sin((1 - s) * om) / Math.sin(om), k2 = Math.sin(s * om) / Math.sin(om);
        const lift = RAD * (1 + 0.08 + 0.32 * Math.sin(Math.PI * s) * Math.min(1, om));
        return [(q.a[0] * k1 + q.b[0] * k2) * lift, (q.a[1] * k1 + q.b[1] * k2) * lift, (q.a[2] * k1 + q.b[2] * k2) * lift];
      };
      for (let i = 0; i < end; i++) {
        const A = at(i / steps), B = at((i + 1) / steps), z = v.rv(A[0], A[1], A[2])[2];
        v.seg(A, B, rgba(YEL, z < 0.6 ? 0.95 : 0.3), 1.6, -0.3);
      }
      const head = at(end / steps);
      if (q.u < 1) v.dot(head[0], head[1], head[2], 3, '#8a63d2', -0.4);
      v.dot(q.a[0] * RAD, q.a[1] * RAD, q.a[2] * RAD, 3.2, '#1b1a16', -0.35);
      const ring = 0.12 + ((S.t * 0.8) % 1) * 0.25;
      v.dot(q.a[0] * RAD, q.a[1] * RAD, q.a[2] * RAD, ring * 40, `rgba(27,26,22,${(0.25 * (1 - ((S.t * 0.8) % 1))).toFixed(3)})`, 0.05);
      const fa = v.rv(q.a[0] * RAD, q.a[1] * RAD, q.a[2] * RAD);
      if (fa[2] < 0) v.text(q.a[0] * RAD * 1.12, q.a[1] * RAD * 1.12 + 0.12, q.a[2] * RAD * 1.12, q.from, 'rgba(27,26,22,.9)', null, 'center', -10);
      const fb = v.rv(q.b[0] * RAD, q.b[1] * RAD, q.b[2] * RAD);
      if (fb[2] < 0 && q.u >= 1) v.text(q.b[0] * RAD * 1.12, q.b[1] * RAD * 1.12 - 0.12, q.b[2] * RAD * 1.12, q.to, '#7a52c8', null, 'center', 12);
    },
  };

  /* 08 — Receipts ----------------------------------------------------- */
  // example receipts, priced at each model's lowest public list price (assets/data/market.js)
  const RC_SRC = (T.market && T.market.models.length ? T.market.models : [{ id: 'zai/glm-5.3', low: { in: 0.2 } }]).slice(0, 8);
  const RC_MODELS = RC_SRC.map((m) => m.id.split('/').pop());
  const RC_PRICE = Object.fromEntries(RC_SRC.map((m) => [m.id.split('/').pop(), m.low.in]));
  SCENES.receipt = {
    pitch: 0.55, spin: 0.2, zoom: 1.3, oy: 0.1, every: 3.1,
    init(S) {
      S.sl = []; S.id = 4120;
      for (let i = 0; i < 3; i++) { this.add(S, true); }
      this.tell(S);
    },
    add(S, settled) {
      const m = pick(RC_MODELS), tok = 300 + Math.floor(R() * 2600);
      const d = { id: ++S.id, m, prov: 1 + Math.floor(R() * 9), tok, cost: (tok * RC_PRICE[m]) / 1e6 };
      const live = S.sl.filter((s) => !s.out);
      const slab = { y: settled ? -1 + live.length * 0.15 : 2.8, vy: 0, x: 0, a: 1, d, lines: [0.35 + R() * 0.5, 0.25 + R() * 0.5, 0.3 + R() * 0.4] };
      S.sl.push(slab);
      if (live.length + 1 > 7) live[0].out = true;
    },
    tell(S) {
      const d = S.sl[S.sl.length - 1].d;
      S.say(`Receipt #${d.id} · ${d.m} · Provider ${d.prov} · ${fmt(d.tok)} tokens · $${d.cost.toFixed(5)} at list price`);
    },
    poke(S) { this.add(S, false); this.tell(S); },
    update(S, dt) {
      let k = 0;
      S.sl.forEach((s) => {
        if (s.out) { s.x -= dt * 4.5; s.a -= dt * 1.6; return; }
        const tgt = -1 + k * 0.15; k++;
        s.vy -= 11 * dt; s.y += s.vy * dt;
        if (s.y < tgt) { s.y = tgt; s.vy = Math.abs(s.vy) > 1 ? -s.vy * 0.22 : 0; }
      });
      S.sl = S.sl.filter((s) => s.a > 0);
    },
    draw(S, v) {
      v.floor(-1.08, 1.9, 1.9, 0.27, 0.28, true);
      S.sl.forEach((s) => {
        const a = clamp(s.a), top = s.y + 0.05;
        v.box({ x: s.x, y: s.y, z: 0, w: 1.9, h: 0.1, d: 1.25, c: PAPER, a });
        s.lines.forEach((l, i) => { const z = -0.32 + i * 0.22; v.seg([s.x - 0.75, top + 0.002, z], [s.x - 0.75 + l * 1.2, top + 0.002, z], rgba(INK, 0.4 * a), 1.2, -0.02); });
        v.quad([[s.x + 0.5, top + 0.003, 0.2], [s.x + 0.75, top + 0.003, 0.2], [s.x + 0.75, top + 0.003, 0.45], [s.x + 0.5, top + 0.003, 0.45]], rgba(YEL, a), null, 1, -0.025);
      });
    },
  };

  /* 09 — Prompt caching ----------------------------------------------- */
  SCENES.cache = {
    pitch: 0.5, spin: 0.15, zoom: 1.08, oy: 0.1, every: 2.6,
    init(S) { S.pl = []; S.turn = 0; S.total = 0; S.cached = 0; S.scan = 2; this.poke(S); },
    poke(S) {
      const live = S.pl.filter((p) => !p.out);
      if (live.length >= 8) {
        live.forEach((p) => { p.out = true; });
        S.turn = 0; S.total = 0;
      }
      S.turn++;
      const tok = S.turn === 1 ? 1840 : 380 + Math.floor(R() * 520);
      S.cached = S.total; S.total += tok;
      const n = S.pl.filter((p) => !p.out).length;
      S.pl.push({ y: 2.4, tgt: -1.05 + n * 0.21, hot: 0, a: 1, fresh: true });
      S.scan = 0;
      if (S.turn === 1) S.say(`Turn 1 · ${fmt(tok)} input tokens · nothing cached yet`);
      else S.say(`Turn ${S.turn} · ${fmt(S.cached)} of ${fmt(S.total)} input tokens from cache · effective price −${Math.round((S.cached * 0.9 / S.total) * 100)}%`);
    },
    update(S, dt) {
      S.scan += dt / 0.9;
      const live = S.pl.filter((p) => !p.out);
      live.forEach((p, i) => {
        p.y += (p.tgt - p.y) * Math.min(1, dt * 6);
        const cached = i < live.length - 1;
        const lvl = -1.05 + S.scan * (live.length - 1) * 0.21;
        if (cached && S.scan <= 1.2 && lvl >= p.tgt - 0.02) p.hot = 1;
        p.hot = cached ? Math.max(0.45, p.hot - dt * 0.6) : 0;
      });
      S.pl.forEach((p) => { if (p.out) { p.y += dt * 2.4; p.a -= dt * 1.8; } });
      S.pl = S.pl.filter((p) => p.a > 0);
    },
    draw(S, v) {
      v.floor(-1.15, 1.9, 1.9, 0.27, 0.26, true);
      const live = S.pl.filter((p) => !p.out);
      S.pl.forEach((p) => {
        const a = clamp(p.a);
        const top = p.hot ? mix([252, 251, 247], YEL, p.hot * 0.85) : [252, 251, 247];
        v.box({ x: 0, y: p.y, z: 0, w: 1.8, h: 0.07, d: 1.8, c: PAPER, top, a, edge: p.hot ? rgba(YEL, 0.6 * p.hot * a) : null });
      });
      if (S.scan <= 1 && live.length > 1) {
        const y = -1.05 + S.scan * (live.length - 1) * 0.21 + 0.06, h = 1.0;
        v.line([[-h, y, -h], [h, y, -h], [h, y, h], [-h, y, h]], rgba(YEL, 0.9), 1.4, -0.3, true);
      }
      if (live.length) v.text(1.25, live[live.length - 1].y + 0.02, -0.9, 'new', 'rgba(27,26,22,.7)', null, 'left');
      if (live.length > 1) v.text(1.25, live[0].y + 0.02, -0.9, 'cached', '#7a52c8', null, 'left');
    },
  };

  /* 10 — Security scanner --------------------------------------------- */
  const DECL = ['read_file', 'search_code', 'edit_file', 'run_tests', 'list_dir'];
  const BAD = [['run_shell', 'curl … | sh'], ['send_http', 'posts .env to an unknown host'], ['delete_branch', 'not in the tool list']];
  SCENES.guard = {
    pitch: 0.48, sway: 0.4, yaw0: 0.32, zoom: 1.02, oy: 0.04,
    init(S) { S.it = []; S.gen = 0.2; S.chk = 0; S.held = 0; S.force = false; S.gate = 0; S.gateBad = false; S.say('Watching tool calls in replies…'); },
    poke(S) { S.force = true; S.gen = 0; S.say('Injecting an undeclared tool call into the reply…'); },
    update(S, dt) {
      S.gen -= dt;
      if (S.gen <= 0) {
        S.gen = 1.15;
        const forced = S.force, bad = forced || R() < 0.18; S.force = false;
        const b = pick(BAD);
        S.it.push({ x: forced ? -1.3 : -3.1, z: 0, bad, name: bad ? b[0] : pick(DECL), why: b[1], st: 0, a: forced ? 0.999 : 1 });
      }
      S.gate = Math.max(0, S.gate - dt * 2);
      if (S.stick > 0) S.stick -= dt;
      S.it.forEach((o) => {
        if (o.st === 0) {
          o.x += dt * 1.15;
          if (o.x >= 0) {
            o.st = o.bad ? 2 : 1; S.chk++; S.gate = 1; S.gateBad = o.bad;
            if (o.bad) { S.held++; S.stick = 3; S.say(`${o.name} ✗ not declared (${o.why}) · held before your agent runs it`); }
            else if (!(S.stick > 0)) S.say(`${o.name} ✓ declared tool · passed to your agent · ${S.chk} checked, ${S.held} held`);
          }
        } else if (o.st === 1) { o.x += dt * 1.15; if (o.x > 2.75) o.a -= dt * 4; }
        else { o.z += (1.35 - o.z) * Math.min(1, dt * 4); o.x += (0.35 + (o.slot || 0) * 0.42 - o.x) * Math.min(1, dt * 3); }
      });
      const held = S.it.filter((o) => o.st === 2);
      if (held.length > 3) held[0].a -= dt * 2;
      held.forEach((o, i) => { o.slot = i; });
      S.it = S.it.filter((o) => o.a > 0);
    },
    draw(S, v) {
      const Y0 = -0.2;
      v.floor(Y0 - 0.02, 3.2, 1.9, 0.3, 0.2);
      for (const z of [-0.3, 0.3]) v.seg([-3.2, Y0, z], [2.7, Y0, z], 'rgba(27,26,22,.3)', 1, 0.2);
      const off = (S.t * 1.15) % 0.4;
      for (let x = -3.2 + off; x < 2.7; x += 0.4) v.seg([x, Y0, -0.3], [x, Y0, 0.3], 'rgba(27,26,22,.12)', 1, 0.25);
      const gc = S.gate > 0 ? mix([244, 241, 233], S.gateBad ? RED : YEL, S.gate) : [244, 241, 233];
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * TAU;
        v.dot(0, Y0 + 0.5 + Math.sin(a) * 0.62, Math.cos(a) * 0.62, 1.7, rgba(gc, 0.55 + 0.45 * S.gate));
      }
      v.text(0, Y0 + 1.32, 0, 'scanner', 'rgba(27,26,22,.6)');
      v.box({ x: 3.05, y: Y0 + 0.3, z: 0, w: 0.6, h: 0.6, d: 0.6, c: PAPER, top: YEL });
      v.text(3.05, Y0 - 0.25, 0, 'agent', 'rgba(27,26,22,.7)');
      const tr = [[0.05, Y0, 1.0], [1.45, Y0, 1.0], [1.45, Y0, 1.7], [0.05, Y0, 1.7]];
      v.line(tr, rgba(RED, 0.55), 1, 0.2, true);
      v.text(1.65, Y0 + 0.02, 1.35, 'held', '#b5431f', null, 'left');
      S.it.forEach((o) => {
        const a = clamp(o.a);
        const x = o.x;
        const col = o.st === 0 ? SOFT : o.st === 1 ? PAPER : RED;
        v.box({ x, y: Y0 + 0.17, z: o.z, w: 0.3, h: 0.3, d: 0.3, c: col, top: o.st === 1 ? GRN : null, a });
        if ((o.st === 0 && o.x > -1.7) || (o.st === 1 && o.x < 1.6)) v.text(x, Y0 + 0.55, o.z, o.name, rgba(o.st === 1 ? YEL : FG, 0.85 * a));
      });
    },
  };

  /* ==================================================================
     Cards
     ================================================================== */
  const FEATS = [
    { k: 'route', w: 3, t: 'Routing you choose', fn: 'Each request goes to the provider that fits your route: lowest price, fastest replies, highest success rate, or a balance of the three, measured from real requests.', run: 'Change priority', href: '#docs-routing-modes', more: 'Routing modes', label: 'Seven provider bars in a ring around the Tessel router. Bar height is each provider’s score for the current priority, and the winner turns purple.' },
    { k: 'mask', w: 3, t: 'Local masking with Grain', fn: 'Grain runs on your machine and swaps API keys, emails and passwords for placeholders before a prompt is sent. Replies are restored locally.', run: 'Scan again', href: '#grain', more: 'Meet Grain', label: 'A grid of prompt tokens. A scan line passes over it and the tokens holding secrets flip over to purple placeholders.' },
    { k: 'tee', w: 2, t: 'Confidential gateway', fn: 'Requests pass through a gateway inside a trusted execution environment. Tessel sees the model and token count, never the contents.', run: 'Verify attestation', href: '#roadmap-tee', more: 'On the roadmap', label: 'Sealed requests travel from you through a wireframe gateway to a provider. They open only inside the purple enclave at its centre.' },
    { k: 'fp', w: 2, t: 'Model authenticity', fn: 'Hidden test prompts compare each provider’s output with the model’s fingerprint. Quantized or swapped models are removed and refunded.', run: 'Test next provider', href: '#roadmap-tests', more: 'On the roadmap', label: 'Two rows of bars: the model’s reference fingerprint at the back and a provider’s answers in front. Matching rows pass, mismatched rows turn red.' },
    { k: 'fail', w: 2, t: 'Automatic failover', fn: 'If a provider is down, overloaded or rate-limited, the same request moves to the next eligible provider, up to three. The receipt lists every attempt.', run: 'Fail a provider', href: '#docs-routing-sessions', more: 'Failover', label: 'Your app sends a stream of requests to one of three providers. When that provider turns red, the stream switches to the next one.' },
    { k: 'market', w: 2, t: 'Open price market', fn: 'Providers set their own prices for each model. Tessel reads every public list price each hour, and the cheapest offer you hold a key for wins on the price route.', run: 'Refresh prices', href: '#app-models', more: 'Browse models', label: 'A landscape of price bars, one row per model and one bar per provider offer. The cheapest offer in each row is purple.' },
    { k: 'globe', w: 2, t: 'Global provider network', fn: 'Independent providers will run nodes around the world and list them on Tessel. Each request would go to a nearby node that serves your model.', run: 'New request', href: '#roadmap-network', more: 'On the roadmap', label: 'A dotted globe with provider nodes in purple. An arc travels from a user’s city to the nearest node.' },
    { k: 'receipt', w: 2, t: 'Receipts for every request', fn: 'Each request leaves a receipt: the provider and model id that served it, the route, tokens, list price, cost and every attempt. Never your prompt.', run: 'Send a request', href: '#app-activity', more: 'Open activity', label: 'Receipt slabs drop onto a growing stack, each stamped in green once the provider’s tests pass.' },
    { k: 'cache', w: 3, t: 'Prompt caching', fn: 'On the price route the same provider keeps winning while prices hold, so earlier turns are read from its prompt cache, at its cache price where it lists one.', run: 'Next turn', href: '#docs-pricing-effective', more: 'What a request costs', label: 'Plates stack up, one per conversation turn. Earlier plates glow purple as they are served from the provider’s cache.' },
    { k: 'guard', w: 3, t: 'Security scanner', fn: 'Tool calls in replies are checked against the tools your agent declared. Undeclared or suspicious calls are held before your agent runs them.', run: 'Inject a bad call', href: '#roadmap-scanner', more: 'On the roadmap', label: 'Tool calls ride a conveyor through a scanner ring. Declared calls continue to the agent; undeclared ones turn red and move to a held tray.' },
  ];

  const cardHTML = (f, i) => `
    <article class="fx-card fx-w${f.w}" data-k="${f.k}">
      <div class="fx-scene">
        <canvas role="img" aria-label="${T.esc ? T.esc(f.label) : f.label}"></canvas>
        <span class="fx-no">${String(i + 1).padStart(2, '0')}</span>
        <span class="fx-hint" aria-hidden="true">Drag to turn · click to run</span>
      </div>
      <div class="fx-body">
        <h3>${f.t}</h3>
        <p class="fx-fn">${f.fn}</p>
        <p class="fx-out"><i aria-hidden="true"></i><span></span></p>
        <div class="fx-act">
          <button class="btn dark fx-run" type="button">${f.run}</button>
          <a class="fx-more" href="${f.href}">${f.more} <i>→</i></a>
        </div>
      </div>
    </article>`;

  /* ==================================================================
     Runner: one RAF loop for the scenes that are on screen
     ================================================================== */
  const all = [];
  let raf = 0, lastT = 0;
  const LIVE = ['route', 'cache', 'fail', 'market', 'receipt'];

  function make(card) {
    const def = SCENES[card.dataset.k];
    const cv = card.querySelector('canvas');
    const v = new View(cv);
    v.dist = def.dist || 8; v.zoom = def.zoom || 1; v.ox = def.ox || 0; v.oy = def.oy || 0;
    const S = {
      v, def, card, t: 0, vis: false, dirty: true,
      yaw: def.yaw0 || 0, pitch: def.pitch == null ? 0.45 : def.pitch, po: 0, sw: 0,
      tilt: [0, 0], tiltT: [0, 0], lastPoke: 0, userAt: -99,
      out: card.querySelector('.fx-out span'),
    };
    S.say = (s) => { if (S._s !== s) { S._s = s; S.out.textContent = s; } };
    def.init(S);
    const run = (user) => {
      def.poke(S); S.lastPoke = S.t;
      if (user) S.userAt = S.t;
      if (reduce()) settle(S);
      else kick();
    };
    S.run = run;

    card.querySelector('.fx-run').addEventListener('click', () => run(true));
    cv.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      S.down = { x: e.clientX, y: e.clientY, yaw: S.yaw, po: S.po, id: e.pointerId, moved: false };
    });
    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect();
      if (e.pointerType === 'mouse') S.tiltT = [((e.clientX - r.left) / r.width - 0.5) * 0.22, ((e.clientY - r.top) / r.height - 0.5) * 0.12];
      const d = S.down;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) > 5) {
        d.moved = true; S.drag = true; card.classList.add('fx-grab');
        try { cv.setPointerCapture(e.pointerId); } catch (_) { /* capture is optional */ }
      }
      if (d.moved) {
        S.yaw = d.yaw + dx * 0.011;
        S.po = clamp(d.po + dy * 0.005, -0.35, 0.45);
        S.userAt = S.t;
        if (reduce()) draw(S);
      }
    });
    const up = (e) => {
      const d = S.down; if (!d) return;
      if (!d.moved && e.type === 'pointerup') run(true);
      S.down = null; S.drag = false; card.classList.remove('fx-grab');
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { S.tiltT = [0, 0]; });
    return S;
  }

  function step(S, dt) {
    const d = S.def;
    S.t += dt;
    if (!S.drag) {
      if (d.spin) S.yaw += d.spin * dt;
      S.po *= Math.pow(0.35, dt);
    }
    if (d.sway) S.sw = Math.sin(S.t * 0.32) * d.sway;
    S.tilt[0] += (S.tiltT[0] - S.tilt[0]) * Math.min(1, dt * 4);
    S.tilt[1] += (S.tiltT[1] - S.tilt[1]) * Math.min(1, dt * 4);
    if (d.every && !reduce() && S.t - S.lastPoke > d.every && S.t - S.userAt > 9) { d.poke(S); S.lastPoke = S.t; }
    d.update(S, dt);
  }

  function draw(S) {
    const v = S.v;
    if (S.dirty) { v.size(); S.dirty = false; }
    v.cam(S.yaw + S.sw + S.tilt[0], clamp(S.pitch + S.po + S.tilt[1], -0.3, 1.3));
    v.begin();
    S.def.draw(S, v);
    v.flush();
  }

  /* reduced motion: jump to the end of the animation and draw one frame */
  function settle(S) { for (let i = 0; i < 120; i++) step(S, 1 / 30); draw(S); }

  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)); lastT = now;
    let any = false;
    for (const S of all) if (S.vis) { step(S, dt); draw(S); any = true; }
    if (any && !reduce()) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf && !reduce()) { lastT = performance.now(); raf = requestAnimationFrame(loop); } }

  const io = new IntersectionObserver((es) => {
    es.forEach((e) => {
      const S = all.find((s) => s.card === e.target);
      if (!S) return;
      S.vis = e.isIntersecting;
      if (S.vis) { S.dirty = true; if (reduce()) settle(S); else kick(); }
    });
  }, { rootMargin: '120px 0px' });
  const ro = window.ResizeObserver ? new ResizeObserver(() => all.forEach((S) => { S.dirty = true; })) : null;

  // Fill el with the cards for keys and start their scenes. Cards dropped
  // from the page (a view re-rendered) are let go on the next call.
  T.featureGrid = (el, keys) => {
    if (!el) return;
    for (let i = all.length - 1; i >= 0; i--) if (!all[i].card.isConnected) { io.unobserve(all[i].card); all.splice(i, 1); }
    el.innerHTML = keys.map((k, i) => cardHTML(FEATS.find((f) => f.k === k), i)).join('');
    el.querySelectorAll('.fx-card').forEach((card) => {
      const S = make(card);
      all.push(S);
      io.observe(card);
      if (ro) ro.observe(card.querySelector('.fx-scene'));
    });
  };
  T.featureGrid(document.getElementById('fx-grid'), LIVE);

  let rt = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { all.forEach((S) => { S.dirty = true; if (S.vis && reduce()) draw(S); }); }, 80);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => all.forEach((S) => { if (S.vis && reduce()) draw(S); }));
})();

/* Tessel — hero rings: concentric arcs of small dots, set in 3D and leaning
   back, with purple requests travelling along the inner ones. Each request
   that reaches the far end is counted. Drag to turn the rings, click to send
   a burst. A smaller copy sits behind the sign-in form.                     */
(function () {
  'use strict';
  /* Hero scene: a dotted wireframe dome (rings and ribs) on a dotted plaza,
     turning slowly in 3D. Each request is a glossy purple bead that arcs over the
     dome from one point on the rim to another; the ring under it lights up and a
     ripple marks where it lands. Drag turns and tilts the dome, a click sends a
     burst of requests.
     API (unchanged): TesselArcs.mount(canvas, { compact, observe, interactive, onArrive }) */
  const TAU = Math.PI * 2;
  const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* glossy bead with a soft halo, drawn once: the sphere's radius is 1/6 of the sprite */
  let bead = null;
  const beadSprite = () => {
    if (bead) return bead;
    bead = document.createElement('canvas');
    bead.width = bead.height = 96;
    const c = bead.getContext('2d');
    let g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, 'rgba(138,99,210,.30)'); g.addColorStop(0.4, 'rgba(138,99,210,.10)'); g.addColorStop(1, 'rgba(138,99,210,0)');
    c.fillStyle = g; c.fillRect(0, 0, 96, 96);
    g = c.createRadialGradient(43, 42, 0.5, 48, 48, 16);
    g.addColorStop(0, '#f1ebfc'); g.addColorStop(0.22, '#a98bea'); g.addColorStop(0.62, '#8a63d2'); g.addColorStop(1, '#3b2470');
    c.fillStyle = g; c.beginPath(); c.arc(48, 48, 16, 0, TAU); c.fill();
    return bead;
  };

  function mount(canvas, o = {}) {
    if (!canvas || !canvas.getContext) return null;
    const ctx = canvas.getContext('2d');
    const compact = !!o.compact;

    /* ---- world (y up): every dot is fixed in the world, the camera turns ---- */
    const HS = 0.7;                          // dome height / radius: a broad cupola
    const NL = compact ? 8 : 11;             // rings, rim first
    const TOP = 1.32;                        // latitude of the highest ring (the oculus)
    const NRIB = compact ? 12 : 16;          // meridian ribs
    const STEP = compact ? 0.06 : 0.042;     // spacing of the dots along rings and ribs
    const PLAZA = compact ? [1.26, 1.62] : [1.26, 1.62, 2.05];
    const wx = [], wy = [], wz = [], fade = [];
    const rings = []; // { phi, start, n } for lighting the ring under a bead
    const pt = (phi, a, r) => [Math.cos(phi) * Math.cos(a) * r, HS * Math.sin(phi) * r, Math.cos(phi) * Math.sin(a) * r];
    for (let i = 0; i < NL; i++) {
      const phi = (i / (NL - 1)) * TOP;
      const n = Math.max(12, Math.round((TAU * Math.cos(phi)) / STEP));
      rings.push({ phi, start: wx.length, n });
      for (let j = 0; j < n; j++) { const p = pt(phi, (j / n) * TAU, 1); wx.push(p[0]); wy.push(p[1]); wz.push(p[2]); fade.push(1); }
    }
    for (let k = 0; k < NRIB; k++) {
      const a = (k / NRIB) * TAU;
      // ribs run between the rings, from the rim up to the oculus
      const m = Math.round((TOP * 1.0) / STEP);
      for (let j = 1; j < m; j++) {
        const phi = (j / m) * TOP;
        if (Math.abs(phi * (NL - 1) / TOP - Math.round(phi * (NL - 1) / TOP)) < 0.12) continue; // skip where a ring already is
        const p = pt(phi, a, 1); wx.push(p[0]); wy.push(p[1]); wz.push(p[2]); fade.push(0.9);
      }
    }
    for (const r of PLAZA) {
      const n = Math.round((TAU * r) / (STEP * 1.7));
      const f = 0.75 * (1 - (r - PLAZA[0]) / (PLAZA[PLAZA.length - 1] - PLAZA[0] + 0.6));
      for (let j = 0; j < n; j++) { const a = (j / n) * TAU; wx.push(Math.cos(a) * r); wy.push(0); wz.push(Math.sin(a) * r); fade.push(f); }
    }
    const N = wx.length;
    const glow = new Float32Array(N);
    const sx = new Float32Array(N), sy = new Float32Array(N), sk = new Float32Array(N), sz = new Float32Array(N);

    let seed = 11;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const parts = [], ripples = [];
    const add = (fast, extra, s0) => parts.push({
      a1: rnd() * TAU,
      d: (rnd() < 0.5 ? -1 : 1) * (0.9 + rnd() * 1.6),
      pk: 0.4 + rnd() * 0.85,
      s: s0 || 0,
      sp: fast ? 0.5 + rnd() * 0.3 : 0.15 + rnd() * 0.09,
      sz: 0.85 + rnd() * 0.4,
      extra: !!extra,
    });
    const STEADY = compact ? 8 : 14;
    for (let i = 0; i < STEADY; i++) add(false, false, rnd());

    /* ---- camera ---- */
    const D = 4.8, TY = 0.22, EL = 0.33;
    let W = 1, H = 1, dpr = 1, F = 1, cx = 0, cy = 0, dirty = true;
    let el = EL, yaw = 0.6, auto = 0, spin = 0, vel = 0, uPitch = 0, hover = [0, 0], hoverT = [0, 0], t = 0;
    let cyw = 1, syw = 0, ce = 1, se = 0;
    const setCam = () => { cyw = Math.cos(yaw); syw = Math.sin(yaw); ce = Math.cos(el); se = Math.sin(el); };
    // world (x, y, z) -> screen; the camera looks down at the dome from the front (+z)
    const projW = (x, y, z, out) => {
      const X = x * cyw - z * syw, Z = x * syw + z * cyw, Y = y - TY;
      const Yc = Y * ce - Z * se, Zc = Y * se + Z * ce;
      const k = F / (D - Zc);
      out.x = cx + X * k; out.y = cy - Yc * k; out.k = k; out.z = Zc;
      return out;
    };
    const onDome = (phi, a, r, out) => projW(Math.cos(phi) * Math.cos(a) * r, HS * Math.sin(phi) * r, Math.cos(phi) * Math.sin(a) * r, out);

    const size = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      const w = Math.round(W * dpr), h = Math.round(H * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      // extents of the dome at the resting camera, with F = 1 around the origin
      const keep = [yaw, el];
      yaw = 0; el = EL; setCam(); F = 1; cx = 0; cy = 0;
      const q = {};
      let ex = 0, top = 1e9, bot = -1e9;
      for (let i = 0; i <= 8; i++) {
        for (let j = 0; j < 48; j++) {
          onDome((i / 8) * (Math.PI / 2), (j / 48) * TAU, 1, q);
          ex = Math.max(ex, Math.abs(q.x)); top = Math.min(top, q.y); bot = Math.max(bot, q.y);
        }
      }
      [yaw, el] = keep;
      const mob = W < 640;
      const fw = compact ? 0.3 : mob ? 0.56 : 0.42, fh = compact ? 0.56 : 0.97;
      F = Math.min((W * fw) / ex, (H * fh) / (bot - top));
      cx = W / 2;
      cy = (compact ? H * 0.7 : H + (mob ? 4 : 10)) - bot * F; // the front rim tucks just under the bottom edge
      dirty = false;
    };

    const q = {}, q2 = {};
    const sprite = beadSprite();
    const pathAt = (p, s, out) => onDome(p.pk * Math.sin(Math.PI * s), p.a1 + p.d * s, 1.04, out);
    const BUCKETS = 16;
    const bucket = Array.from({ length: BUCKETS }, () => []);

    const drawDots = (front, k0, base) => {
      for (const b of bucket) b.length = 0;
      for (let i = 0; i < N; i++) {
        if ((sz[i] >= 0) !== front) continue;
        if (glow[i] > 0.04) continue; // lit dots are drawn on their own
        const depth = clamp((sz[i] + 1.1) / 2.2, 0, 1);
        const a = (0.07 + 0.66 * Math.pow(depth, 1.4)) * fade[i];
        const bi = Math.min(BUCKETS - 1, Math.round(a * 20));
        if (bi <= 0) continue;
        bucket[bi].push(i);
      }
      for (let b = 1; b < BUCKETS; b++) {
        const list = bucket[b];
        if (!list.length) continue;
        ctx.fillStyle = `rgba(104,98,87,${(b / 20).toFixed(3)})`;
        ctx.beginPath();
        for (const i of list) {
          const depth = clamp((sz[i] + 1.1) / 2.2, 0, 1);
          const rr = base * (sk[i] / k0) * (0.62 + 0.38 * depth);
          ctx.moveTo(sx[i] + rr, sy[i]);
          ctx.arc(sx[i], sy[i], rr, 0, TAU);
        }
        ctx.fill();
      }
      // lit dots: purple, a little larger
      for (let i = 0; i < N; i++) {
        const g = glow[i];
        if (g <= 0.04 || (sz[i] >= 0) !== front) continue;
        const depth = clamp((sz[i] + 1.1) / 2.2, 0, 1);
        const rr = base * (sk[i] / k0) * (0.62 + 0.38 * depth) * (1 + g * 0.9);
        ctx.fillStyle = `rgba(138,99,210,${(0.25 + g * (0.35 + 0.4 * depth)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(sx[i], sy[i], rr, 0, TAU); ctx.fill();
      }
    };

    const drawParts = (front, k0, base) => {
      ctx.lineCap = 'butt';
      for (const p of parts) {
        if (p.s <= 0) continue;
        pathAt(p, p.s, q);
        if ((q.z >= -0.15) !== front) continue;
        const depth = clamp((q.z + 1.2) / 2.4, 0, 1);
        const dim = 0.4 + 0.6 * depth;
        const edge = clamp(Math.sin(Math.PI * p.s) * 5, 0, 1); // grow in at take-off, shrink at landing
        const rr = base * 3.5 * p.sz * (q.k / k0) * (0.55 + 0.45 * edge);
        // trail: a fading ribbon along the arc just flown
        let px = q.x, py = q.y;
        const TR = 24;
        for (let k = 1; k <= TR; k++) {
          const s2 = p.s - k * 0.0105;
          if (s2 <= 0) break;
          pathAt(p, s2, q2);
          const f = 1 - k / TR;
          ctx.strokeStyle = `rgba(138,99,210,${(f * f * 0.6 * dim * edge).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.5, rr * 0.8 * f);
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(q2.x, q2.y); ctx.stroke();
          px = q2.x; py = q2.y;
        }
        const hs = rr * 6;
        ctx.globalAlpha = dim * edge;
        ctx.drawImage(sprite, q.x - hs / 2, q.y - hs / 2, hs, hs);
        ctx.globalAlpha = 1;
      }
    };

    const draw = () => {
      if (dirty) size();
      setCam();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const k0 = F / D;
      const base = compact ? 0.95 : W < 640 ? 0.95 : 1.05;
      for (let i = 0; i < N; i++) { projW(wx[i], wy[i], wz[i], q); sx[i] = q.x; sy[i] = q.y; sk[i] = q.k; sz[i] = q.z; }
      drawDots(false, k0, base);
      drawParts(false, k0, base);
      // landing ripples on the floor
      ctx.lineWidth = 1.1;
      for (const r of ripples) {
        const u = r.t / 1.2;
        const rho = 0.015 + 0.075 * Math.pow(u, 0.6);
        const x0 = Math.cos(r.a) * 1.04, z0 = Math.sin(r.a) * 1.04;
        ctx.strokeStyle = `rgba(138,99,210,${(Math.pow(1 - u, 2) * 0.55).toFixed(3)})`;
        ctx.beginPath();
        for (let k = 0; k <= 30; k++) {
          const th = (k / 30) * TAU;
          projW(x0 + Math.cos(th) * rho, 0, z0 + Math.sin(th) * rho, q);
          if (k) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
        }
        ctx.stroke();
      }
      drawDots(true, k0, base);
      drawParts(true, k0, base);
    };

    // light a short stretch of the ring under a bead
    const light = (p) => {
      const phi = p.pk * Math.sin(Math.PI * p.s), a = p.a1 + p.d * p.s;
      const i = Math.round((phi / TOP) * (NL - 1));
      if (i < 0 || i >= NL || Math.abs(rings[i].phi - phi) > (TOP / (NL - 1)) * 0.5) return;
      const R = rings[i];
      const j = Math.round((((a % TAU) + TAU) % TAU) / TAU * R.n);
      for (let d = -2; d <= 2; d++) {
        const idx = R.start + (((j + d) % R.n) + R.n) % R.n;
        glow[idx] = Math.max(glow[idx], 1 - Math.abs(d) * 0.3);
      }
    };

    const step = (dt) => {
      t += dt;
      hover[0] += (hoverT[0] - hover[0]) * Math.min(1, dt * 3);
      hover[1] += (hoverT[1] - hover[1]) * Math.min(1, dt * 3);
      if (!drag) { spin += vel * dt; vel *= Math.pow(0.12, dt); uPitch *= Math.pow(0.45, dt); }
      auto += dt * 0.07;
      yaw = 0.6 + auto + spin + hover[0];
      el = clamp(EL + Math.sin(t * 0.17) * 0.018 + uPitch + hover[1], 0.14, 0.62);
      const fall = dt * 1.2;
      for (let i = 0; i < N; i++) if (glow[i]) glow[i] = Math.max(0, glow[i] - fall);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.s += p.sp * dt;
        if (p.s < 1) { light(p); continue; }
        parts.splice(i, 1);
        ripples.push({ a: p.a1 + p.d, t: 0 });
        o.onArrive && o.onArrive(1);
        if (!p.extra) add(false, false, 0);
      }
      for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].t += dt; if (ripples[i].t > 1.2) ripples.splice(i, 1); }
    };

    let raf = 0, last = 0, visible = o.observe === false, paused = false, drag = null;
    const running = () => visible && !paused && !reduced() && !document.hidden;
    const loop = (now) => {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      step(dt); draw();
      if (running()) raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf && running()) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    const still = () => { for (let i = 0; i < 30; i++) step(1 / 30); ripples.length = 0; draw(); };

    const burst = (n = compact ? 6 : 10) => {
      for (let i = 0; i < n; i++) add(true, true, 0.001 + i * 0.012);
      if (reduced()) { // no motion: count them straight away
        parts.filter((p) => p.extra).forEach((p) => { p.s = 0.999; });
        step(0.05); ripples.length = 0; draw();
      } else kick();
    };

    if (o.interactive !== false && !compact) {
      let lx = 0, lt = 0;
      canvas.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        drag = { x: e.clientX, y: e.clientY, spin, pitch: uPitch, id: e.pointerId, moved: false };
        lx = e.clientX; lt = performance.now(); vel = 0;
      });
      canvas.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        if (e.pointerType === 'mouse') hoverT = [((e.clientX - r.left) / r.width - 0.5) * 0.14, ((e.clientY - r.top) / r.height - 0.5) * 0.05];
        if (!drag || drag.id !== e.pointerId) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; canvas.classList.add('grab'); try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* optional */ } }
        if (drag.moved) {
          spin = drag.spin + dx * 0.006;
          uPitch = clamp(drag.pitch + dy * 0.0022, -0.2, 0.26);
          const now = performance.now();
          if (now > lt) { vel = clamp(((e.clientX - lx) * 0.006) / ((now - lt) / 1000), -3, 3); lx = e.clientX; lt = now; }
          if (reduced()) { step(0); draw(); }
        }
      });
      const up = (e) => {
        if (!drag) return;
        if (!drag.moved && e.type === 'pointerup') burst();
        if (performance.now() - lt > 120) vel = 0;
        drag = null; canvas.classList.remove('grab');
        kick();
      };
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('pointerleave', () => { hoverT = [0, 0]; });
    }

    if (window.ResizeObserver) new ResizeObserver(() => { dirty = true; if (!running()) draw(); }).observe(canvas);
    else window.addEventListener('resize', () => { dirty = true; if (!running()) draw(); });
    if (o.observe !== false && window.IntersectionObserver) {
      new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) kick(); }, { rootMargin: '80px 0px' }).observe(canvas);
    } else visible = true;
    document.addEventListener('visibilitychange', kick);

    still();
    kick();
    return {
      burst,
      pause() { paused = true; },
      resume() { paused = false; dirty = true; if (reduced()) still(); else kick(); },
    };
  }

  window.TesselArcs = { mount };
})();
