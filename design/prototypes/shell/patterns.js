/*
 * Patterns and loaders: the house textures (patterns/index.html) and the loaders (loaders/index.html),
 * drawn on canvas from the theme's tokens, for every screen. shell.js loads this file and patterns.css;
 * a page without the shell (the coach lab) includes both itself. One implementation: lab-effects.js and
 * the labs use this too. Everything is ON by default; the background lab's saved switches override
 * (loader off → still dots / the shell's CSS dots; halftone off → no decorative pictures), and its
 * motion setting beats the system's.
 *
 * DECLARATIVE — mark up a host; it is drawn, and redrawn on resize, theme change and attribute change.
 * A screen that repaints with innerHTML just writes the same markup again.
 *
 *  Loaders. Appear after 300 ms (a repaint with the same data-key, or the same kind and label, keeps its
 *  clock), so quick work never flashes one. Each has its reduced-motion form. Use SHELL.patterns.finish()
 *  to end one: it shows "done" for 400 ms, or nothing when the loader never appeared.
 *   data-loader="bar"   data-value="2" data-max="5"   dot bar, known length (reviewing, importing, downloading)
 *   data-loader="sweep"                              dot bar, unknown length (engine starting, syncing)
 *   data-loader="done"                               dot bar, all lit; holds 400 ms, then the result replaces it
 *   data-loader="coach"                              coach dots, 48×8, until the coach's first words
 *   data-loader="knight"                             halftone knight build-up, 136×160 (first launch / first sync)
 *   data-loader="fingerprint" [data-moves="e2e4 e7e5 …|d2d4 …"]  fingerprint replaying games, 64×64
 *     ("Reading your games": opponent lookups, imports)
 *   size of bar/sweep/done: data-size="lg" (18×3 dots, 144×24, default) | "sm" (10×2, 80×16) | "xs" (6×1, 48×8),
 *     or data-cols / data-rows. Dot pitch is 8 px, dots 4 px.
 *   data-label="Reviewing 2 of 5 games"  a caption after the dots (else put your own text beside the host)
 *   data-key="review-job"                keeps the 300 ms clock across repaints
 *   data-still                           always the reduced-motion form (spec boards)
 *   Legacy hosts upgrade by themselves: [data-dot-loader="starting"] → sweep, [data-dot-loader="analysing"]
 *   + data-progress (0–100) → bar, and the shell's .dots spans → sweep; all 6×1 (48×8) so layouts hold.
 *
 *  Patterns. They fill the host's box (give it a size; patterns.css sets defaults).
 *   data-pattern="dither" data-evals="0.2,0.4,-1.1,…"   ordered-dither eval graph: 4×4 Bayer fill between the
 *       curve and zero, densest at the curve, White's side above, Black's below.
 *       [data-flip] Black at the top · [data-range="5"] fixed ±range (default: the largest swing, min 1)
 *       [data-base="1500"] a rating/value line: the fill grows from this value, the axis fits the data
 *       [data-cursor="18"] the current point (vertical rule + dot) · [data-marks="18:mistake,22:blunder"]
 *       discs in --color-mark-<kind>. SHELL.patterns.indexAt(host, clientX) maps a click to a point.
 *   data-pattern="fingerprint" data-moves="e2e4 e7e5 …" (UCI) or data-squares="64 numbers a8…h1" [data-board]
 *       8×8 dots, each growing with how often a move landed on or left the square
 *   data-pattern="contours" data-evals="…"              one game's eval as terrain (summary art)
 *   data-pattern="backdrop"                              moving contours behind the host's content (sign-in,
 *       first run, no games, offline); content sits on a card above it; still under reduced motion
 *   data-pattern="engraving"                             the knight in engraved lines (empty states)
 *   data-pattern="knight" [data-tone="neutral"]          the halftone knight, still (empty states, cold start)
 *
 * IMPERATIVE — SHELL.patterns (also window.ASH_PATTERNS) sets the same attributes and draws at once:
 *   ditherGraph(el, {evals, flip, range, base, cursor, marks})   fingerprint(el, {moves | squares, board})
 *   fingerprintLoader(el, {games, label})   contours(el, {evals})   contourBackdrop(el)   engraving(el)
 *   halftoneKnight(el, {loader, tone, label})   dotBar(el, {value, max, label, size, key})
 *   dotSweep(el, {label, size, key})   dotDone(el, {label, size})   coachDots(el, {label, key})
 *   finish(el) → Promise (resolves when the result may replace the loader)   indexAt(el, clientX)
 *   refresh()   configure({halftone, loaders, motion})   config
 * Every function returns the host. Colours are re-read from the host's tokens on every theme change
 * (theme-bridge.js fires "ash:theme"; changes to <html>'s style or data-mode count too).
 */
(() => {
  if (window.ASH_PATTERNS) return;

  const KNIGHT =
    "M353.3 763.8C354.0 743.3 356.1 732.9 361.9 720.5C370.7 701.6 384.0 694.2 420.9 687.5C467.6 679.1 535.7 675.3 592.5 678.0C663.5 681.4 712.2 689.6 730.0 701.1C735.9 704.9 742.1 712.1 745.8 719.5C751.4 730.8 755.2 752.0 754.8 769.5L754.5 780.5L553.6 780.8L352.7 781.0L353.3 763.8ZM712.9 673.6C712.2 672.9 688.4 668.1 677.7 666.5C651.0 662.4 607.9 659.2 569.0 658.3C520.6 657.2 453.0 661.9 416.2 669.0C410.5 670.1 404.1 671.0 401.9 671.0L398.0 671.0L398.0 666.4C398.0 657.7 405.4 639.7 414.9 625.5C420.5 617.1 434.5 602.2 446.0 592.6C458.4 582.1 468.0 575.1 491.0 559.5C502.3 551.9 515.8 542.3 521.1 538.3C532.2 529.9 545.8 516.1 551.4 507.7C560.1 494.4 565.8 477.4 566.2 463.0C566.4 456.0 566.3 455.7 563.2 452.9C561.4 451.3 558.9 450.0 557.7 450.0C556.4 450.0 549.5 452.7 542.3 456.0C515.0 468.3 498.7 473.3 460.4 480.9C414.4 490.1 400.2 497.0 370.7 524.2L360.8 533.3L353.2 532.3C329.3 529.1 305.9 511.4 285.7 481.2C279.7 472.2 279.0 470.6 279.0 466.3C279.0 462.2 279.7 460.4 283.8 454.2C293.9 439.2 306.3 425.3 354.5 375.5C368.4 361.2 386.0 342.5 393.8 334.0C401.5 325.5 420.9 305.4 437.0 289.5C453.0 273.6 466.7 259.3 467.5 257.9C468.7 255.7 468.7 252.1 467.5 233.9C466.7 222.1 466.0 212.1 466.0 211.6C466.0 210.2 475.9 211.8 483.7 214.4C501.3 220.4 521.0 231.9 535.6 244.7C542.4 250.7 544.8 252.0 553.0 254.9C627.6 281.2 677.0 316.0 708.5 364.3C719.2 380.8 729.8 405.5 734.9 425.9C743.8 461.1 745.3 505.2 739.4 554.0C737.4 570.9 734.9 587.5 728.5 625.5C725.5 643.1 722.6 661.2 721.9 665.8L720.8 674.0L717.1 674.0C715.0 674.0 713.1 673.8 712.9 673.6ZM312.9 467.7C317.7 464.5 321.6 459.0 323.5 452.7L324.8 448.3L317.8 447.7C309.8 447.0 307.6 447.6 302.6 452.1C298.3 455.8 296.4 459.1 295.1 465.0C294.3 468.7 294.4 469.2 296.3 470.1C300.3 471.7 308.6 470.6 312.9 467.7ZM493.3 362.2C502.6 355.7 505.9 347.1 502.2 338.7C498.3 329.9 486.8 324.7 476.4 327.0C468.4 328.8 463.0 333.5 458.6 342.5C456.3 347.2 453.3 362.7 454.5 363.8C455.8 365.1 464.4 365.8 476.0 365.7C488.4 365.5 488.5 365.5 493.3 362.2Z";
  const VB = [277, 210, 480, 573];
  const PITCH = 8;
  const SIZES = { lg: [18, 3], sm: [10, 2], xs: [6, 1] };
  const APPEAR = 300;
  const HOLD = 400;
  const SAMPLE_GAMES = [
    "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6a5 b3c2 c7c5 d2d4 d8c7 b1d2 c5d4 c3d4 a5c6 d2b3 a6a5 c1e3 a5a4 b3d2 c8d7 a1c1",
    "e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8"
  ];
  const LOADERS = new Set(["bar", "sweep", "done", "coach", "knight", "fingerprint"]);
  const PATTERNS = new Set(["dither", "fingerprint", "contours", "backdrop", "engraving", "knight"]);
  /** what the background lab's halftone switch turns off: pictures, never data or loaders */
  const DECOR = new Set(["backdrop", "engraving", "knight"]);
  const ATTRS = [
    "data-loader", "data-pattern", "data-value", "data-max", "data-label", "data-size", "data-cols", "data-rows",
    "data-evals", "data-flip", "data-range", "data-base", "data-cursor", "data-marks", "data-moves", "data-squares",
    "data-board", "data-tone", "data-dot-loader", "data-progress"
  ];

  const reduceQ = matchMedia("(prefers-reduced-motion: reduce)");
  const cfg = { halftone: true, loaders: true, motion: "system" };
  const reduced = () => cfg.motion === "reduce" || (cfg.motion !== "full" && reduceQ.matches);
  const now = () => performance.now();

  /* ---------- colours: tokens as painted on the host, resolved to something canvas takes ---------- */

  let probeEl = null;
  let px = null;
  const resolved = new Map();
  function resolve(value) {
    if (resolved.has(value)) return resolved.get(value);
    probeEl ??= Object.assign(document.createElement("i"), { hidden: true });
    if (!probeEl.isConnected) document.documentElement.append(probeEl);
    probeEl.style.color = "";
    probeEl.style.color = value;
    const out = getComputedStyle(probeEl).color || value;
    resolved.set(value, out);
    return out;
  }
  const tok = (el, name, fallback = "#808080") => {
    const raw = getComputedStyle(el).getPropertyValue(`--color-${name}`).trim();
    return raw ? resolve(raw) : fallback;
  };
  /** rgb() of a colour at an alpha, for the contrast checker's data-ink */
  function inkOf(colour, alpha) {
    px ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    px.clearRect(0, 0, 1, 1);
    px.fillStyle = "#000";
    px.fillStyle = colour;
    px.fillRect(0, 0, 1, 1);
    const [r, g, b] = px.getImageData(0, 0, 1, 1).data;
    return `rgb(${r} ${g} ${b} / ${alpha})`;
  }

  /* ---------- canvases ---------- */

  function fit(item, w, h) {
    const c = item.canvas;
    const d = devicePixelRatio || 1;
    const W = Math.max(1, Math.round(w * d));
    const H = Math.max(1, Math.round(h * d));
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const ctx = c.getContext("2d");
    ctx.setTransform(d, 0, 0, d, 0, 0);
    item.w = w;
    item.h = h;
    item.ctx = ctx;
    return ctx;
  }
  const disc = (ctx, x, y, r, col, a = 1) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const nums = (s) =>
    String(s ?? "")
      .split(/[\s,]+/)
      .map(Number)
      .filter(Number.isFinite);
  const hash = (i) => {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  /* ---------- the knight, as dots or as a mask ---------- */

  const knightMasks = new Map();
  function knightMask(w, h, S) {
    const key = `${w}x${h}x${S}`;
    if (knightMasks.has(key)) return knightMasks.get(key);
    const oc = document.createElement("canvas");
    oc.width = Math.max(1, Math.round(w * S));
    oc.height = Math.max(1, Math.round(h * S));
    const o = oc.getContext("2d", { willReadFrequently: true });
    const k = Math.min(w / VB[2], h / VB[3]) * S;
    o.translate((oc.width - VB[2] * k) / 2, (oc.height - VB[3] * k) / 2);
    o.scale(k, k);
    o.translate(-VB[0], -VB[1]);
    o.fill(new Path2D(KNIGHT));
    const m = { w: oc.width, data: o.getImageData(0, 0, oc.width, oc.height).data };
    knightMasks.set(key, m);
    return m;
  }
  const knightDotCache = new Map();
  function knightDots(w, h) {
    const key = `${w}x${h}`;
    if (knightDotCache.has(key)) return knightDotCache.get(key);
    const S = 4;
    const m = knightMask(w, h, S);
    const out = [];
    const cell = PITCH * S;
    for (let j = 0; j < Math.floor(h / PITCH); j++)
      for (let i = 0; i < Math.floor(w / PITCH); i++) {
        let s = 0;
        let n = 0;
        for (let yy = 0; yy < cell; yy += 2)
          for (let xx = 0; xx < cell; xx += 2) {
            s += m.data[((j * cell + yy) * m.w + (i * cell + xx)) * 4 + 3] || 0;
            n++;
          }
        const cov = s / n / 255;
        if (cov > 0.04) out.push([(i + 0.5) * PITCH, (j + 0.5) * PITCH, 0.45 * PITCH * Math.sqrt(cov), hash(i * 31 + j)]);
      }
    knightDotCache.set(key, out);
    return out;
  }

  /* ---------- fingerprints ---------- */

  const sq = (u) => ({ f: u.charCodeAt(0) - 97, r: +u[1] - 1 });
  function weights(moves, upto = Infinity) {
    const w = new Float32Array(64);
    moves
      .split(/\s+/)
      .filter((m) => /^[a-h][1-8][a-h][1-8]/.test(m))
      .slice(0, upto)
      .forEach((m) => {
        const a = sq(m.slice(0, 2));
        const b = sq(m.slice(2, 4));
        w[(7 - a.r) * 8 + a.f] += 0.5;
        w[(7 - b.r) * 8 + b.f] += 1;
      });
    return w;
  }
  function drawFP(ctx, x0, y0, s, wt, col, alpha = 1) {
    let mx = 0;
    for (const v of wt) mx = Math.max(mx, v);
    mx ||= 1;
    for (let i = 0; i < 64; i++) {
      const f = i % 8;
      const r = (i / 8) | 0;
      const cx = x0 + f * s + s / 2;
      const cy = y0 + r * s + s / 2;
      if (col.board && (f + r) % 2) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = col.square;
        ctx.fillRect(x0 + f * s, y0 + r * s, s, s);
      }
      disc(ctx, cx, cy, 1, col.off);
      const v = wt[i] / mx;
      if (v > 0.002) disc(ctx, cx, cy, 0.45 * s * Math.sqrt(Math.min(1, v)), col.on, alpha);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- marching squares, for the contours ---------- */

  function march(ctx, g, cols, rows, step, L) {
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < cols - 1; i++) {
        const a = g[j * cols + i];
        const b = g[j * cols + i + 1];
        const c = g[(j + 1) * cols + i + 1];
        const d = g[(j + 1) * cols + i];
        const x = i * step;
        const y = j * step;
        const pts = [];
        const edge = (p, q, x1, y1, x2, y2) => {
          if ((p - L) * (q - L) < 0) {
            const t = (L - p) / (q - p);
            pts.push(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
          }
        };
        edge(a, b, x, y, x + step, y);
        edge(b, c, x + step, y, x + step, y + step);
        edge(c, d, x + step, y + step, x, y + step);
        edge(d, a, x, y + step, x, y);
        if (pts.length >= 4) {
          ctx.moveTo(pts[0], pts[1]);
          ctx.lineTo(pts[2], pts[3]);
        }
        if (pts.length === 8) {
          ctx.moveTo(pts[4], pts[5]);
          ctx.lineTo(pts[6], pts[7]);
        }
      }
  }

  /* ---------- items ---------- */

  const items = new Map(); // host -> item
  const clocks = new Map(); // appear key -> { since, gone }
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  function kindOf(host) {
    const d = host.dataset;
    if (d.loader && LOADERS.has(d.loader)) return { role: "loader", kind: d.loader };
    if (d.pattern && PATTERNS.has(d.pattern)) return { role: "pattern", kind: d.pattern };
    if (d.dotLoader) return { role: "loader", kind: d.dotLoader === "analysing" ? "bar" : "sweep", legacy: true };
    if (host.classList.contains("dots")) return { role: "loader", kind: "sweep", legacy: true };
    return null;
  }

  function readOpts(item) {
    const d = item.host.dataset;
    const o = {};
    if (item.legacy) {
      o.cols = 6;
      o.rows = 1;
      o.p = Math.max(0, Math.min(1, (parseFloat(d.progress) || 0) / 100));
    } else {
      const [c, r] = SIZES[d.size] || (item.kind === "coach" ? [6, 1] : SIZES.lg);
      o.cols = +d.cols > 0 ? Math.round(+d.cols) : c;
      o.rows = +d.rows > 0 ? Math.round(+d.rows) : r;
      const max = parseFloat(d.max) > 0 ? parseFloat(d.max) : 100;
      o.p = Math.max(0, Math.min(1, (parseFloat(d.value) || 0) / max));
    }
    o.label = d.label ?? null;
    o.evals = nums(d.evals);
    o.flip = d.flip !== undefined && d.flip !== "false";
    o.range = parseFloat(d.range) > 0 ? parseFloat(d.range) : null;
    o.base = d.base !== undefined && Number.isFinite(parseFloat(d.base)) ? parseFloat(d.base) : null;
    o.cursor = d.cursor !== undefined && d.cursor !== "" && Number.isFinite(+d.cursor) ? +d.cursor : null;
    o.marks = String(d.marks || "")
      .split(",")
      .map((s) => s.split(":"))
      .filter(([i, k]) => Number.isFinite(+i) && /^[a-z-]+$/.test(k || ""))
      .map(([i, k]) => [+i, k]);
    o.moves = d.moves || "";
    o.squares = nums(d.squares);
    o.board = d.board !== undefined && d.board !== "false";
    o.tone = d.tone === "neutral" ? "neutral" : "brand";
    item.o = o;
  }

  function colours(item) {
    const h = item.host;
    item.c = {
      fg: tok(h, "fg"),
      fg2: tok(h, "fg-secondary"),
      muted: tok(h, "fg-muted"),
      subtle: tok(h, "fg-subtle"),
      accent: tok(h, "accent"),
      line: tok(h, "line"),
      canvas: tok(h, "canvas"),
      square: tok(h, "surface-raised"),
      mark: (k) => tok(h, `mark-${k}`, tok(h, "accent"))
    };
    if (item.kind === "backdrop") item.canvas.dataset.ink = inkOf(item.c.fg, 0.14);
  }

  const appearKey = (item) => item.host.dataset.key || `${item.kind}|${(item.o.label || "").replace(/\d+/g, "#")}`;

  function mount(host, k) {
    const item = { host, ...k, canvas: null, label: null };
    readOpts(item);
    const c = document.createElement("canvas");
    c.className = `pt-c pt-${item.kind}`;
    c.setAttribute("aria-hidden", "true");
    item.canvas = c;
    host.classList.add("pt-host", item.role === "loader" ? "pt-ld" : "pt-pat");
    if (item.legacy) host.classList.add("pt-legacy");
    if (item.kind === "backdrop") {
      host.classList.add("pt-back");
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      host.prepend(c);
    } else if (item.role === "loader") host.prepend(c);
    else host.append(c);
    if (item.role === "loader") {
      const key = appearKey(item);
      const prev = clocks.get(key);
      item.since = prev && prev.gone && now() - prev.gone < 500 ? prev.since : now();
      clocks.set(key, { since: item.since, gone: 0 });
      item.key = key;
      setTimeout(() => draw(item), APPEAR + 10);
    } else {
      ro.observe(host);
    }
    items.set(host, item);
    syncLabel(item);
    colours(item);
    layout(item);
    draw(item);
    wake();
    return item;
  }

  function unmount(item) {
    items.delete(item.host);
    ro.unobserve(item.host);
    if (item.key) {
      const c = clocks.get(item.key);
      if (c) c.gone = now();
    }
    if (item.host.isConnected) {
      item.canvas.remove();
      item.label?.remove();
      item.host.classList.remove("pt-host", "pt-ld", "pt-pat", "pt-legacy", "pt-back", "pt-off", "pt-on");
    }
  }

  function syncLabel(item) {
    const t = item.o.label;
    if (t == null || t === "") {
      item.label?.remove();
      item.label = null;
      return;
    }
    if (!item.label || !item.label.isConnected) {
      item.label = Object.assign(document.createElement("span"), { className: "pt-label" });
      item.host.append(item.label);
    }
    if (item.label.textContent !== t) item.label.textContent = t;
  }

  /** the canvas's CSS size: fixed for loaders, the host's box for patterns */
  function layout(item) {
    const k = item.kind;
    let w;
    let h;
    if (item.role === "loader") {
      if (k === "knight") [w, h] = [136, 160];
      else if (k === "fingerprint") [w, h] = [64, 64];
      else [w, h] = [item.o.cols * PITCH, item.o.rows * PITCH];
      item.canvas.style.width = `${w}px`;
      item.canvas.style.height = `${h}px`;
    } else {
      w = item.host.clientWidth;
      h = item.host.clientHeight;
      if (k === "knight" || k === "fingerprint") {
        // whole dots: the square/grid snaps to the 8 px pitch (fingerprint) or keeps the knight's shape
        const s = Math.min(w, h);
        if (k === "fingerprint") {
          w = h = Math.max(32, Math.floor(s / 8) * 8);
          item.canvas.style.width = item.canvas.style.height = `${w}px`;
        }
      }
    }
    fit(item, Math.max(1, w), Math.max(1, h));
    off(item);
  }

  /** a switched-off kind: decorative pictures disappear; legacy loaders show the shell's CSS dots */
  function off(item) {
    const isOff = !!((DECOR.has(item.kind) && item.role === "pattern" && !cfg.halftone) || (item.legacy && !cfg.loaders));
    item.host.classList.toggle("pt-off", isOff);
    item.host.classList.toggle("pt-on", !isOff);
    item.isOff = isOff;
  }

  const animated = (item) => {
    if (item.isOff || reduced() || document.hidden) return false;
    if (item.role === "loader") return cfg.loaders && item.kind !== "done" && item.host.dataset.still === undefined;
    return item.kind === "backdrop";
  };

  /* ---------- drawing ---------- */

  function draw(item, t = now()) {
    if (!item.ctx || item.isOff) return;
    const { ctx, w, h } = item;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    if (item.role === "loader" && item.kind !== "done" && t - item.since < APPEAR) return;
    const s = t / 1000;
    const still = reduced() || !cfg.loaders || item.host.dataset.still !== undefined;
    switch (item.kind) {
      case "bar":
      case "sweep":
      case "done":
      case "coach":
        return dotGrid(item, s, still);
      case "knight":
        return item.role === "loader" ? knightLoader(item, s, still) : knightStill(item);
      case "fingerprint":
        return item.role === "loader" ? fpLoader(item, t, still) : fpStill(item);
      case "dither":
        return dither(item);
      case "contours":
        return contours(item);
      case "backdrop":
        return backdrop(item, reduced() ? 0 : s);
      case "engraving":
        return engraving(item);
    }
  }

  function dotGrid(item, t, still) {
    const { ctx, c, kind } = item;
    const cols = Math.round(item.w / PITCH);
    const rows = Math.round(item.h / PITCH);
    const filled = Math.round(item.o.p * cols);
    for (let col = 0; col < cols; col++)
      for (let row = 0; row < rows; row++) {
        let l = 0;
        if (kind === "done") l = 1;
        else if (kind === "bar") {
          if (col < filled) l = 1;
          else if (col === filled && !still) l = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin((t * 2 * Math.PI) / 0.9 + row * 0.9));
        } else if (kind === "sweep") {
          if (still) l = col % 3 === 0 ? 0.6 : 0;
          else {
            const ph = ((t % 1.6) / 1.6) * 1.5 - 0.25;
            const d = col / Math.max(1, cols - 1) - ph + row * 0.04;
            l = Math.exp(-(d * d) / 0.012);
          }
        } else if (kind === "coach") {
          if (still) l = 0.5;
          else {
            const ph = ((t % 1.4) / 1.4) * 1.8 - 0.4;
            const d = col / Math.max(1, cols - 1) - ph;
            l = Math.exp(-(d * d) / 0.05);
          }
        }
        const x = (col + 0.5) * PITCH;
        const y = (row + 0.5) * PITCH;
        disc(ctx, x, y, 2, c.line);
        if (l > 0.01) disc(ctx, x, y, 2, c.accent, l);
      }
    ctx.globalAlpha = 1;
  }

  function knightStill(item) {
    const { ctx, w, h } = item;
    // centre a whole-dot grid in the host
    const gw = Math.floor(w / PITCH) * PITCH;
    const gh = Math.floor(h / PITCH) * PITCH;
    ctx.save();
    ctx.translate(Math.round((w - gw) / 2), Math.round((h - gh) / 2));
    const col = item.o.tone === "neutral" ? item.c.subtle : item.c.accent;
    for (const [x, y, r] of knightDots(gw, gh)) disc(ctx, x, y, r, col);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function knightLoader(item, t, still) {
    const { ctx, w, h } = item;
    let shown = 1;
    let fade = 1;
    if (!still) {
      const c = t % 2.8;
      shown = Math.min(1, c / 1.6);
      fade = c < 2.4 ? 1 : 1 - (c - 2.4) / 0.4;
    }
    for (const [x, y, r, rank] of knightDots(w, h)) {
      if (rank > shown) continue;
      const grow = still ? 1 : Math.min(1, (shown - rank) / 0.12);
      disc(ctx, x, y, r * (0.4 + 0.6 * grow), item.c.accent, fade * (0.3 + 0.7 * grow));
    }
    ctx.globalAlpha = 1;
  }

  function fpStill(item) {
    const { ctx, w, h, o, c } = item;
    const s = Math.min(w, h) / 8;
    const wt = o.squares.length === 64 ? Float32Array.from(o.squares) : weights(o.moves || SAMPLE_GAMES[0]);
    drawFP(ctx, (w - s * 8) / 2, (h - s * 8) / 2, s, wt, { on: c.accent, off: c.line, square: c.square, board: o.board });
  }

  function fpLoader(item, tms, still) {
    const { ctx, c } = item;
    const games = item.o.moves ? item.o.moves.split("|").map((g) => g.trim()).filter(Boolean) : SAMPLE_GAMES;
    const col = { on: c.accent, off: c.line, square: c.square, board: false };
    if (still) return drawFP(ctx, 0, 0, 8, weights(games[0]), col);
    // one move every 90 ms, dots ease in, hold 800 ms, fade 400 ms, next game
    const st = (item.fp ??= { gi: 0, start: item.since + APPEAR, cur: new Float32Array(64), last: tms });
    const g = games[st.gi % games.length];
    const n = g.split(/\s+/).length;
    const t = tms - st.start;
    const ply = Math.min(n, Math.floor(t / 90));
    const target = weights(g, ply);
    let mx = 0;
    for (const v of weights(g)) mx = Math.max(mx, v);
    mx ||= 1;
    const k = 1 - Math.exp(-Math.min(64, tms - st.last) / 80);
    st.last = tms;
    for (let i = 0; i < 64; i++) st.cur[i] += (target[i] / mx - st.cur[i]) * k;
    const end = n * 90;
    const a = t > end + 800 ? Math.max(0, 1 - (t - end - 800) / 400) : 1;
    for (let i = 0; i < 64; i++) {
      const f = i % 8;
      const r = (i / 8) | 0;
      disc(ctx, f * 8 + 4, r * 8 + 4, 1, c.line);
      if (st.cur[i] > 0.002) disc(ctx, f * 8 + 4, r * 8 + 4, 3.6 * Math.sqrt(Math.min(1, st.cur[i])), c.accent, a);
    }
    ctx.globalAlpha = 1;
    if (t > end + 1200) {
      st.gi++;
      st.start = tms;
      st.cur = new Float32Array(64);
    }
  }

  /** the graph's geometry, shared by drawing and indexAt() */
  function graphScale(item) {
    const { o, w, h } = item;
    const sign = o.flip ? -1 : 1;
    const d = o.evals.map((v) => (v - (o.base ?? 0)) * sign);
    const pad = 4;
    let hi;
    let lo;
    if (o.base != null) {
      hi = Math.max(0, ...d);
      lo = Math.min(0, ...d);
      const m = (hi - lo || 1) * 0.08;
      hi += m;
      lo -= m;
    } else {
      const r = o.range ?? Math.max(1, ...d.map(Math.abs));
      hi = r;
      lo = -r;
    }
    const y = (v) => pad + ((hi - Math.max(lo, Math.min(hi, v))) / (hi - lo)) * (h - 2 * pad);
    const n = d.length;
    const xOf = (i) => (n < 2 ? w / 2 : (i / (n - 1)) * (w - 1));
    const at = (x) => {
      if (!n) return 0;
      if (n === 1) return d[0];
      const t = (x / Math.max(1, w - 1)) * (n - 1);
      const i = Math.floor(t);
      const f = t - i;
      return d[i] * (1 - f) + d[Math.min(i + 1, n - 1)] * f;
    };
    return { d, y, xOf, at, zero: y(0), n };
  }

  function dither(item) {
    const { ctx, w, h, c, o } = item;
    const g = graphScale(item);
    const P = 2;
    if (g.n) {
      for (let x = 0; x < w; x += P) {
        const y0 = g.y(g.at(x));
        const top = Math.min(y0, g.zero);
        const bot = Math.max(y0, g.zero);
        for (let y = top; y < bot; y += P) {
          const dist = Math.abs(y - y0) / (Math.abs(g.zero - y0) + 1);
          const dens = 0.85 - 0.75 * dist;
          const th = (BAYER[((y / P) | 0) & 3][((x / P) | 0) & 3] + 0.5) / 16;
          if (dens > th) {
            const above = y < g.zero;
            ctx.fillStyle = above ? c.fg : c.accent;
            ctx.globalAlpha = above ? 0.85 : 0.9;
            ctx.fillRect(x, y, P - 0.5, P - 0.5);
          }
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = c.line;
    ctx.fillRect(0, Math.round(g.zero) - 0.5, w, 1);
    if (!g.n) return;
    ctx.strokeStyle = c.fg;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let x = 0; x <= w; x++) {
      const y = g.y(g.at(x));
      x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    for (const [i, kind] of o.marks) {
      if (i < 0 || i >= g.n) continue;
      const x = g.xOf(i);
      const y = g.y(g.d[i]);
      disc(ctx, x, y, 4.5, c.canvas);
      disc(ctx, x, y, 3, c.mark(kind));
    }
    if (o.cursor != null && o.cursor >= 0 && o.cursor < g.n) {
      const x = Math.round(g.xOf(o.cursor)) + 0.5;
      ctx.globalAlpha = 1;
      ctx.fillStyle = c.muted;
      ctx.fillRect(x - 0.5, 0, 1, h);
      const y = g.y(g.d[o.cursor]);
      disc(ctx, x, y, 5, c.canvas);
      disc(ctx, x, y, 3.5, c.fg);
    }
    ctx.globalAlpha = 1;
  }

  function contours(item) {
    const { ctx, w, h, c, o } = item;
    const raw = o.evals.length ? o.evals.map((v) => (o.flip ? -v : v)) : [0];
    const e = raw.map((_, i) => {
      let s = 0;
      let n = 0;
      for (let j = i - 4; j <= i + 4; j++)
        if (raw[j] !== undefined) {
          s += raw[j];
          n++;
        }
      return s / n;
    });
    const mx = Math.max(1, ...e.map(Math.abs));
    const ex = (t) => {
      const x = t * (e.length - 1);
      const i = Math.floor(x);
      const f = x - i;
      return ((e[i] * (1 - f) + e[Math.min(i + 1, e.length - 1)] * f) / mx) * 3.5;
    };
    const F = (x, y) => {
      const u = x / w;
      const v = (y / h - 0.5) * 2;
      return ex(u) * Math.exp(-v * v * 1.6) + 0.35 * Math.sin(u * 9 + v * 3) * Math.exp(-v * v);
    };
    const step = 2;
    const cols = Math.ceil(w / step) + 1;
    const rows = Math.ceil(h / step) + 1;
    const g = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) g[j * cols + i] = F(i * step, j * step);
    ctx.lineWidth = 1;
    for (let L = -3.5; L <= 3.5; L += 0.5) {
      if (Math.abs(L) < 1e-6) continue;
      ctx.strokeStyle = L > 0 ? c.fg : c.accent;
      ctx.globalAlpha = 0.25 + 0.15 * Math.abs(L);
      ctx.beginPath();
      march(ctx, g, cols, rows, step, L);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const WAVES = [
    [0.6, 0.0104, 0.0046, 0.21, 0],
    [0.5, -0.0061, 0.0118, 0.17, 1.3],
    [0.4, 0.0142, -0.0083, -0.13, 2.1],
    [0.3, 0.0035, 0.0171, 0.25, 0.7]
  ];
  function backdrop(item, t) {
    const { ctx, w, h, c } = item;
    const step = 4;
    const cols = Math.ceil(w / step) + 1;
    const rows = Math.ceil(h / step) + 1;
    if (!item.grid || item.grid.length !== cols * rows) item.grid = new Float32Array(cols * rows);
    const g = item.grid;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const x = i * step;
        const y = j * step;
        let v = 0;
        for (const [a, kx, ky, om, ph] of WAVES) v += a * Math.sin(kx * x + ky * y + om * t + ph);
        g[j * cols + i] = v;
      }
    ctx.strokeStyle = c.fg;
    ctx.lineWidth = 1;
    for (let n = -6; n <= 6; n++) {
      ctx.globalAlpha = n % 4 === 0 ? 0.14 : 0.07;
      ctx.beginPath();
      march(ctx, g, cols, rows, step, n * 0.25);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function engraving(item) {
    const { ctx, w, h, c } = item;
    const S = 3;
    const m = knightMask(w, h, S);
    const inside = (x, y) => (m.data[(Math.round(y * S) * m.w + Math.round(x * S)) * 4 + 3] || 0) > 128;
    ctx.fillStyle = c.fg2;
    for (let y = 2; y < h; y += 4)
      for (let x = 0; x < w; x += 0.5) {
        if (!inside(x, y)) continue;
        const shade = Math.min(1, Math.max(0, (x / w - 0.2) * 1.1 + (y / h) * 0.35));
        const th = 0.4 + 2.6 * shade * shade;
        ctx.fillRect(x, y - th / 2, 0.6, th);
      }
  }

  /* ---------- the loop ---------- */

  let raf = 0;
  const lastBackdrop = new WeakMap();
  function frame(t) {
    raf = 0;
    let any = false;
    for (const item of items.values()) {
      if (!animated(item)) continue;
      any = true;
      if (!item.canvas.offsetWidth) continue; // folded away or display:none: nothing to paint
      if (item.kind === "backdrop") {
        // a slow map: 20 frames a second is plenty
        if (t - (lastBackdrop.get(item) || 0) < 50) continue;
        lastBackdrop.set(item, t);
      }
      draw(item, t);
    }
    if (any) raf = requestAnimationFrame(frame);
  }
  function wake() {
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      for (const item of items.values()) draw(item);
      wake();
    }
  });

  /* ---------- finding hosts ---------- */

  const SELECTOR = "[data-loader],[data-pattern],[data-dot-loader],.dots";
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) {
      const item = items.get(e.target);
      if (!item) continue;
      layout(item);
      draw(item);
    }
  });

  function scan() {
    scanT = 0;
    for (const item of [...items.values()]) {
      const k = item.host.isConnected ? kindOf(item.host) : null;
      if (!k) unmount(item);
      else if (k.kind !== item.kind || k.role !== item.role) {
        // bar → done keeps its clock; anything else starts over
        const loaderSwap = k.role === "loader" && item.role === "loader" && !["knight", "fingerprint"].includes(k.kind);
        if (loaderSwap) {
          item.kind = k.kind;
          item.canvas.className = `pt-c pt-${k.kind}`;
          readOpts(item);
          syncLabel(item);
          layout(item);
          draw(item);
        } else {
          unmount(item);
        }
      } else if (!item.canvas.isConnected) {
        // the page rewrote the host's children: put the canvas back
        item.role === "loader" || item.kind === "backdrop" ? item.host.prepend(item.canvas) : item.host.append(item.canvas);
        syncLabel(item);
      }
    }
    for (const host of document.querySelectorAll(SELECTOR)) {
      if (items.has(host)) continue;
      const k = kindOf(host);
      if (k) mount(host, k);
    }
    wake();
  }
  let scanT = 0;
  // not requestAnimationFrame: a background tab or a hidden lab frame still mounts its hosts
  const schedule = () => {
    if (!scanT) scanT = setTimeout(scan, 0);
  };
  function changed(host) {
    const item = items.get(host);
    if (!item) return schedule();
    const k = kindOf(host);
    if (!k || k.kind !== item.kind) return schedule();
    readOpts(item);
    syncLabel(item);
    layout(item);
    draw(item);
    wake();
  }

  const mo = new MutationObserver((records) => {
    let structural = false;
    for (const r of records) {
      if (r.type === "attributes") {
        if (r.target === document.documentElement) {
          if (r.attributeName === "style" || r.attributeName === "data-mode" || r.attributeName === "class") themeChanged();
          continue;
        }
        // style and class are watched for the theme on <html>; elsewhere only a new .dots span matters
        if (r.attributeName === "style" || r.attributeName === "class") {
          if (r.attributeName === "class" && !items.has(r.target) && r.target.classList?.contains("dots")) structural = true;
          continue;
        }
        changed(r.target);
      } else structural = true;
    }
    if (structural) schedule();
  });

  let themeT = 0;
  function themeChanged() {
    if (themeT) return;
    themeT = setTimeout(() => {
      themeT = 0;
      resolved.clear();
      for (const item of items.values()) {
        colours(item);
        draw(item);
      }
    }, 0);
  }

  function start() {
    mo.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [...ATTRS, "style", "class"]
    });
    scan();
  }
  addEventListener("ash:theme", (e) => {
    if (e.detail?.patterns) configure(e.detail.patterns);
    themeChanged();
  });
  reduceQ.addEventListener("change", () => {
    for (const item of items.values()) draw(item);
    wake();
  });

  /* ---------- the API ---------- */

  function configure(next = {}) {
    if (typeof next.halftone === "boolean") cfg.halftone = next.halftone;
    if (typeof next.loaders === "boolean") cfg.loaders = next.loaders;
    if (["system", "reduce", "full"].includes(next.motion)) cfg.motion = next.motion;
    for (const item of items.values()) {
      off(item);
      draw(item);
    }
    wake();
  }

  const set = (el, attrs) => {
    for (const [k, v] of Object.entries(attrs)) {
      const name = `data-${k}`;
      if (v === undefined || v === null || v === false) el.removeAttribute(name);
      else el.setAttribute(name, v === true ? "" : Array.isArray(v) ? v.join(k === "moves" ? "|" : ",") : String(v));
    }
    const item = items.get(el);
    const k = kindOf(el);
    if (item && k && k.kind === item.kind) changed(el);
    else {
      if (item) unmount(item);
      if (k) mount(el, k);
    }
    return el;
  };

  function finish(el) {
    const item = items.get(el);
    if (!item || item.role !== "loader") return Promise.resolve();
    // never appeared: the result replaces it at once; else "done" for 400 ms
    if (now() - item.since < APPEAR) return Promise.resolve();
    set(el, { loader: "done" });
    return new Promise((r) => setTimeout(r, HOLD));
  }

  function indexAt(el, clientX) {
    const item = items.get(el);
    if (!item || !item.o.evals.length) return -1;
    const g = graphScale(item);
    const x = clientX - item.canvas.getBoundingClientRect().left;
    return Math.max(0, Math.min(g.n - 1, Math.round((x / Math.max(1, item.w - 1)) * (g.n - 1))));
  }

  const api = {
    ditherGraph: (el, o = {}) =>
      set(el, { pattern: "dither", evals: o.evals, flip: !!o.flip, range: o.range, base: o.base, cursor: o.cursor, marks: o.marks?.map?.((m) => (Array.isArray(m) ? m.join(":") : m)) ?? o.marks }),
    fingerprint: (el, o = {}) => set(el, { pattern: "fingerprint", moves: o.moves, squares: o.squares, board: !!o.board }),
    fingerprintLoader: (el, o = {}) => set(el, { loader: "fingerprint", moves: o.games, label: o.label, key: o.key }),
    contours: (el, o = {}) => set(el, { pattern: "contours", evals: o.evals, flip: !!o.flip }),
    contourBackdrop: (el) => set(el, { pattern: "backdrop" }),
    engraving: (el) => set(el, { pattern: "engraving" }),
    halftoneKnight: (el, o = {}) =>
      o.loader ? set(el, { loader: "knight", label: o.label, key: o.key }) : set(el, { pattern: "knight", tone: o.tone }),
    dotBar: (el, o = {}) => set(el, { loader: "bar", value: o.value ?? 0, max: o.max ?? 100, label: o.label, size: o.size, key: o.key }),
    dotSweep: (el, o = {}) => set(el, { loader: "sweep", label: o.label, size: o.size, key: o.key }),
    dotDone: (el, o = {}) => set(el, { loader: "done", label: o.label, size: o.size }),
    coachDots: (el, o = {}) => set(el, { loader: "coach", label: o.label, key: o.key }),
    finish,
    indexAt,
    refresh: () => {
      resolved.clear();
      scan();
      for (const item of items.values()) {
        colours(item);
        layout(item);
        draw(item);
      }
    },
    configure,
    get config() {
      return { ...cfg };
    }
  };
  window.ASH_PATTERNS = api;
  if (window.SHELL) window.SHELL.patterns = api;
  if (window.__ashPatternsCfg) configure(window.__ashPatternsCfg);
  if (document.body) start();
  else addEventListener("DOMContentLoaded", start, { once: true });
})();
