/* Tessel — dot globe (market) and flat dot map (closing panel).
   Land comes from assets/data/land.js (720x360 bitmap).                     */
(function () {
  'use strict';
  const D2R = Math.PI / 180;
  let landBits = null;
  const land = (lat, lon) => {
    if (!landBits) {
      const s = atob(window.LAND.b);
      landBits = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) landBits[i] = s.charCodeAt(i);
    }
    const W = window.LAND.w, H = window.LAND.h;
    let x = Math.floor(((lon + 180) / 360) * W);
    x = ((x % W) + W) % W;
    const y = Math.min(H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * H)));
    const i = y * W + x;
    return (landBits[i >> 3] >> (i & 7)) & 1;
  };
  const ih = (a, b) => {
    let n = (a * 374761393 + b * 668265263) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const angLerp = (a, b, t) => {
    let d = ((b - a + 540) % 360) - 180;
    return a + d * t;
  };

  /* ======================= Globe ======================= */
  function Globe(canvas, tagLayer, opts = {}) {
    const ctx = canvas.getContext('2d');
    const pts = [];
    const step = opts.step ?? 1.2;
    for (let lat = -84; lat <= 84; lat += step) {
      const ring = Math.max(1, Math.round((360 * Math.cos(lat * D2R)) / step));
      for (let k = 0; k < ring; k++) {
        const lon = -180 + (k + 0.5 * ((Math.round(lat / step)) & 1)) * (360 / ring);
        if (!land(lat, lon)) continue;
        const hgt = 0.006 + 0.03 * Math.pow(ih(Math.round(lat * 10), Math.round(lon * 10)), 3);
        const cl = Math.cos(lat * D2R);
        pts.push([cl * Math.cos(lon * D2R), Math.sin(lat * D2R), cl * Math.sin(lon * D2R), hgt]);
      }
    }
    let W = 0, H = 0, dpr = 1, R = 0, cx = 0, cy = 0;
    let view = { lon: opts.lon ?? -70, lat: opts.lat ?? 18 };
    let from = { ...view }, to = { ...view }, tStart = 0, tDur = 1;
    let tags = [], route = null, raf = 0, running = false, visible = false, spin = 0;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const s = Math.min(W, H);
      R = s * (opts.r ?? 0.6);
      cx = W * (opts.cx ?? 0.52);
      cy = H * (opts.cy ?? 0.56);
    };

    // orthographic projection with view centre (lon0, lat0)
    const proj = (lat, lon, lift = 0) => {
      const l0 = (view.lon + spin) * D2R, p0 = view.lat * D2R;
      const p = lat * D2R, l = lon * D2R;
      const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l - l0);
      const X = Math.cos(p) * Math.sin(l - l0);
      const Y = Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l - l0);
      const k = R * (1 + lift);
      return [cx + X * k, cy - Y * k, cosc];
    };

    const LV = 9;
    const buckets = Array.from({ length: LV }, () => []);
    const draw = (now) => {
      if (tDur > 0) {
        const k = Math.min(1, (now - tStart) / tDur);
        const e = ease(k);
        view.lon = angLerp(from.lon, to.lon, e);
        view.lat = from.lat + (to.lat - from.lat) * e;
      }
      spin = Math.sin(now / 9000) * 2.2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const l0 = (view.lon + spin) * D2R, p0 = view.lat * D2R;
      const sl0 = Math.sin(l0), cl0 = Math.cos(l0), sp0 = Math.sin(p0), cp0 = Math.cos(p0);
      for (const b of buckets) b.length = 0;
      for (const q of pts) {
        // rotate: q = [cos(lat)cos(lon), sin(lat), cos(lat)sin(lon)]
        const cosDl = q[0] * cl0 + q[2] * sl0;         // cos(lat)·cos(lon-l0)
        const sinDl = q[2] * cl0 - q[0] * sl0;         // cos(lat)·sin(lon-l0)
        const cosc = sp0 * q[1] + cp0 * cosDl;
        if (cosc < -0.02) continue;
        const X = sinDl, Y = cp0 * q[1] - sp0 * cosDl;
        const a = Math.min(1, 0.16 + 0.62 * Math.pow(Math.max(cosc, 0), 0.6) + (1 - cosc) * 0.22);
        const k = Math.min(LV - 1, Math.floor(a * LV));
        const x0 = cx + X * R, y0 = cy - Y * R, h = 1 + q[3] * (2.6 - 1.4 * cosc);
        buckets[k].push(x0, y0, cx + X * R * h, cy - Y * R * h);
      }
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1, Math.min(W, H) / 520);
      for (let k = 0; k < LV; k++) {
        const b = buckets[k];
        if (!b.length) continue;
        ctx.strokeStyle = `rgba(52,49,42,${((k + 0.5) / LV * 0.7).toFixed(3)})`;
        ctx.beginPath();
        for (let i = 0; i < b.length; i += 4) {
          ctx.moveTo(b[i], b[i + 1]);
          const dx = b[i + 2] - b[i], dy = b[i + 3] - b[i + 1];
          if (dx * dx + dy * dy < 0.6) ctx.lineTo(b[i] + 0.6, b[i + 1] + 0.01);
          else ctx.lineTo(b[i + 2], b[i + 3]);
        }
        ctx.stroke();
      }
      drawRoute(now);
      placeTags();
    };

    /* tags (HTML pills positioned over the canvas) */
    const setTags = (list) => {
      tagLayer.innerHTML = '';
      tags = list.map((t) => {
        const el = document.createElement('span');
        el.className = 'gtag' + (t.you ? ' you' : '') + (t.cls ? ' ' + t.cls : '');
        el.innerHTML = t.you ? '<b>You</b><i class="ring"></i>' : `<b>${t.name}</b><i>${t.price}</i>`;
        tagLayer.appendChild(el);
        return { ...t, el, stem: document.createElement('i') };
      });
      tags.forEach((t) => {
        if (t.you) return;
        t.stem.className = 'gstem' + (t.cls ? ' ' + t.cls : '');
        tagLayer.appendChild(t.stem);
      });
    };
    const placeTags = () => {
      for (const t of tags) {
        const [x, y, c] = proj(t.lat, t.lon);
        const vis = c > 0.12;
        const op = vis ? Math.min(1, (c - 0.12) / 0.15) : 0;
        if (t.you) {
          t.el.style.transform = `translate(${x - t.el.offsetWidth + 10}px, ${y - t.el.offsetHeight / 2}px)`;
        } else {
          const lift = t.up ?? 34;
          t.el.style.transform = `translate(${x - (t.left ? t.el.offsetWidth - 8 : 8)}px, ${y - lift - t.el.offsetHeight}px)`;
          t.stem.style.transform = `translate(${x}px, ${y - lift}px)`;
          t.stem.style.height = lift + 'px';
          t.stem.style.opacity = op;
        }
        t.el.style.opacity = op;
      }
    };

    /* route arc from "You" to the selected provider */
    const slerp = (a, b, t) => {
      const v = (lat, lon) => [Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), Math.cos(lat * D2R) * Math.sin(lon * D2R)];
      const A = v(a.lat, a.lon), B = v(b.lat, b.lon);
      const dot = Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]));
      const om = Math.acos(dot) || 1e-6;
      const s1 = Math.sin((1 - t) * om) / Math.sin(om), s2 = Math.sin(t * om) / Math.sin(om);
      const P = [A[0] * s1 + B[0] * s2, A[1] * s1 + B[1] * s2, A[2] * s1 + B[2] * s2];
      return { lat: Math.asin(P[1]) / D2R, lon: Math.atan2(P[2], P[0]) / D2R, om };
    };
    const drawRoute = (now) => {
      if (!route) return;
      const k = Math.min(1, (now - route.t0) / 1300);
      const e = ease(k);
      const N = 90, pts2 = [];
      for (let i = 0; i <= N; i++) {
        const s = (i / N) * e;
        const g = slerp(route.a, route.b, s);
        const lift = 0.04 + Math.sin(Math.PI * (i / N)) * Math.min(0.32, g.om * 0.22);
        pts2.push(proj(g.lat, g.lon, lift * e + (1 - e) * lift));
      }
      ctx.save();
      ctx.strokeStyle = 'rgba(138,99,210,.95)';
      ctx.lineWidth = Math.max(1.2, Math.min(W, H) / 420);
      ctx.shadowColor = 'rgba(138,99,210,.35)';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      pts2.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
      // endpoints
      const [ax, ay] = proj(route.a.lat, route.a.lon), [bx, by] = pts2[pts2.length - 1];
      ctx.fillStyle = '#8a63d2';
      ctx.beginPath(); ctx.arc(ax, ay, 2.6, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(bx, by, 3.2, 0, 6.283); ctx.fill();
      // travelling pulse
      if (k >= 1) {
        const ph = ((now - route.t0 - 1300) / 2200) % 1;
        const idx = Math.floor(ph * N);
        const p = pts2[idx];
        const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 9);
        g.addColorStop(0, 'rgba(169,139,234,1)');
        g.addColorStop(1, 'rgba(138,99,210,0)');
        ctx.shadowBlur = 0;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p[0], p[1], 9, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    };

    const loop = (now) => {
      raf = 0;
      if (!running) return;
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || !visible || document.hidden) return;
      running = true;
      raf = requestAnimationFrame(loop);
    };
    const stop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };

    resize();
    new ResizeObserver(() => { resize(); draw(performance.now()); }).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

    return {
      goTo(lon, lat, ms = 1400) {
        from = { ...view };
        to = { lon, lat };
        tStart = performance.now();
        tDur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : ms;
      },
      setTags,
      tag(name) { return tags.find((t) => t.name === name); },
      route(a, b) { route = a ? { a, b, t0: performance.now() } : null; },
      redraw() { draw(performance.now()); },
    };
  }

  /* ======================= Flat dot map ======================= */
  function FlatMap(canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, dots = [], raf = 0, running = false, visible = false, last = 0;
    const build = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const latTop = opts.latTop ?? 78, latBot = opts.latBot ?? -56;
      // fit width; map keeps 2:1-ish proportion
      const mapW = W * (opts.w ?? 0.68);
      const mapH = mapW * ((latTop - latBot) / 360);
      const ox = W - mapW - W * (opts.right ?? 0.0), oy = (H - mapH) * (opts.top ?? 0.5);
      const step = Math.max(5, mapW / (opts.cols ?? 150));
      dots = [];
      for (let y = oy + step / 2; y < oy + mapH; y += step) {
        const lat = latTop - ((y - oy) / mapH) * (latTop - latBot);
        for (let x = ox + step / 2; x < ox + mapW; x += step) {
          const lon = -180 + ((x - ox) / mapW) * 360;
          if (!land(lat, lon)) continue;
          const s = ih(Math.round(x * 7), Math.round(y * 13));
          dots.push({ x, y, s, hot: s > 0.985 });
        }
      }
      draw(performance.now() / 1000);
    };
    const vn = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const a = ih(xi, yi), b = ih(xi + 1, yi), c = ih(xi, yi + 1), d = ih(xi + 1, yi + 1);
      return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
    };
    const draw = (t) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const rad = Math.max(0.7, W / 1300);
      const LV = 8, b = Array.from({ length: LV }, () => []), hot = [];
      for (const d of dots) {
        const n = vn(d.x / 140 + t * 0.06, d.y / 140 - t * 0.04) * 0.7 + vn(d.x / 50 - t * 0.1, d.y / 50) * 0.3;
        const fadeL = Math.min(1, Math.max(0, (d.x - W * 0.3) / (W * 0.25)));
        const a = (0.1 + Math.pow(n, 2.2) * 0.85) * (0.35 + 0.65 * fadeL);
        if (d.hot) hot.push(d);
        b[Math.min(LV - 1, Math.floor(a * LV))].push(d.x, d.y);
      }
      for (let k = 0; k < LV; k++) {
        if (!b[k].length) continue;
        ctx.fillStyle = `rgba(52,49,42,${((k + 0.5) / LV * 0.8).toFixed(3)})`;
        ctx.beginPath();
        for (let i = 0; i < b[k].length; i += 2) { ctx.moveTo(b[k][i] + rad, b[k][i + 1]); ctx.arc(b[k][i], b[k][i + 1], rad, 0, 6.283); }
        ctx.fill();
      }
      for (const d of hot) {
        const p = (Math.sin(t * 1.6 + d.s * 40) + 1) / 2;
        ctx.fillStyle = `rgba(138,99,210,${(0.35 + 0.65 * p).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(d.x, d.y, rad * 1.25, 0, 6.283); ctx.fill();
        if (p > 0.7) {
          ctx.fillStyle = `rgba(138,99,210,${((p - 0.7) * 0.5).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(d.x, d.y, rad * 4, 0, 6.283); ctx.fill();
        }
      }
    };
    const loop = (now) => {
      raf = 0;
      if (!running) return;
      if (now - last > 40) { draw(now / 1000); last = now; }
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || !visible || document.hidden) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      running = true; raf = requestAnimationFrame(loop);
    };
    const stop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };
    build();
    let rt;
    new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(build, 100); }).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    return { rebuild: build };
  }

  window.TesselGeo = { Globe, FlatMap, land };
})();
