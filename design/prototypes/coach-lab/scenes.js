// Pixel welcome banners, drawn in code at 3 screen pixels per art pixel.
// Pieces are silhouettes of our own piece set (PIECE_SVG in pieces.js).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const PIECE_IMG = {};
const piecesReady = Promise.all(Object.entries(PIECE_SVG).map(([k, svg]) => new Promise((done) => {
  const im = new Image();
  im.onload = () => { PIECE_IMG[k] = im; done(); };
  im.onerror = done;
  im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", '<svg width="200" height="200" '));
})));

// A piece as a cropped pixel mask `h` art pixels tall, keeping the source's lightness per pixel.
const MASKS = {};
function mask(name, h, flip) {
  const key = `${name}${h}${flip ? "f" : ""}`;
  if (MASKS[key]) return MASKS[key];
  const im = PIECE_IMG[name];
  if (!im) return null;
  const S = Math.round(h * 1.3), c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  if (flip) { g.translate(S, 0); g.scale(-1, 1); }
  g.drawImage(im, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data;
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (d[(y * S + x) * 4 + 3] > 110) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0 + 1, hh = y1 - y0 + 1, on = new Uint8Array(w * hh), lum = new Uint8Array(w * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * S + x + x0) * 4;
    if (d[i + 3] > 110) { on[y * w + x] = 1; lum[y * w + x] = (d[i] + d[i + 1] + d[i + 2]) / 3; }
  }
  return (MASKS[key] = { w, h: hh, on, lum });
}

const SCENES = {
  lake: {
    name: "Knight cliff over the lake",
    sky: ["#15142c", "#1a1934", "#211f42", "#2a2753", "#353168", "#433f82", "#544fa0", "#6a62bd", "#8577d0", "#a28ed8", "#c0a6dc", "#d9bfd9"],
    hz: 0.6, body: { kind: "moon", x: 0.66, y: 0.42, r: 0.12 },
    layers: [["#4b4590", 0.06, 0.18, 2.2], ["#312d6a", 0.03, 0.12, 5.6], ["#1c1a42", 0, 0.07, 9.1]],
    sprites: [["bR", 0.53, 1, 0.26, { flip: true }], ["bN", 0.8, 2, 0.39]],
    ground: "lake", pines: true, stars: true,
    // Narrow banners (the coach column open, small windows): moon and pieces move right so the
    // greeting and the quick game on the left never sit on top of them.
    compact: { below: 3.1, body: { kind: "moon", x: 0.72, y: 0.4, r: 0.1 }, sprites: [["bN", 0.87, 2, 0.36]] }
  }
};

function drawScene(cv, cfg) {
  const r = cv.getBoundingClientRect(), PX = 3;
  const W = Math.max(60, Math.ceil(r.width / PX)), H = Math.max(40, Math.ceil(r.height / PX));
  if (cfg.compact && W / H < cfg.compact.below) cfg = { ...cfg, ...cfg.compact };
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), d = img.data, rnd = mulberry(11);
  const sky = new Uint8Array(W * H);
  const SKY = cfg.sky.map(hex);
  const put = (x, y, c, isSky) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; sky[i] = isSky ? 1 : 0; };
  const get = (x, y) => { const i = ((y | 0) * W + (x | 0)) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const hz = Math.round(H * cfg.hz), b = cfg.body;
  const mx = Math.round(W * b.x), my = Math.round(hz * b.y), mr = Math.max(8, Math.round(H * b.r));
  const sun = b.kind === "sun";
  const skyAt = (y) => SKY[Math.min(SKY.length - 1, Math.floor(Math.pow(Math.max(0, y) / hz, 1.5) * (SKY.length - 1)))];

  // sky in dithered bands, brighter around the moon or sun
  for (let y = 0; y < hz; y++) for (let x = 0; x < W; x++) {
    let f = Math.pow(y / hz, 1.5) * (SKY.length - 1);
    const dm = Math.hypot(x - mx, (y - my) * 1.1) / (mr * (sun ? 4 : 3.2));
    if (dm < 1) f += (1 - dm) * (sun ? 4 : 3.2);
    f = Math.min(SKY.length - 1, f);
    const i = Math.floor(f), th = BAYER[(y & 3) * 4 + (x & 3)] / 16;
    put(x, y, SKY[Math.min(SKY.length - 1, f - i > th ? i + 1 : i)], true);
  }

  // moon or sun, flat shaded in three tones
  const BODY = sun ? [hex("#fff4dc"), hex("#fbe3bb"), hex("#f3cf9c")] : [hex("#f6ead0"), hex("#e7d3ac"), hex("#d6bf95")];
  for (let y = my - mr; y <= Math.min(my + mr, hz); y++) for (let x = mx - mr; x <= mx + mr; x++) {
    if (Math.hypot(x - mx, y - my) > mr) continue;
    const shade = (x - mx + (y - my)) / (mr * 2);
    put(x, y, BODY[shade > 0.42 ? 2 : shade > 0.05 ? 1 : 0]);
  }
  if (!sun) [[-0.3, -0.2, 0.2], [0.28, 0.18, 0.15], [-0.08, 0.4, 0.11]].forEach(([ox, oy, rr]) => {
    const cx = mx + ox * mr, cy = my + oy * mr, R = rr * mr;
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if (Math.hypot(x - cx, y - cy) <= R) put(x, y, BODY[2]);
  });
  if (sun) for (let k = 0; k < 4; k++) { const y = hz - 3 - k * 4; for (let x = mx - mr; x <= mx + mr; x++) if (Math.hypot(x - mx, y - my) < mr) put(x, y, SKY[SKY.length - 2]); }

  // birds
  [[-2.2, -0.9], [-1.7, -1.4], [-2.9, -0.4]].forEach(([ox, oy]) => {
    const bx = Math.round(mx + ox * mr), by = Math.round(my + oy * mr), c = hex(sun ? "#3c3880" : "#1d1b3b");
    [[0, 0], [1, 1], [2, 0], [-1, -1], [3, -1]].forEach(([dx, dy]) => put(bx + dx, by + dy, c));
  });

  // hills, flat on the left where the greeting sits
  const ramp = (x) => Math.min(1, Math.max(0, (x / W - 0.3) / 0.28));
  const L = cfg.layers.map(([c, base, amp, s]) => ({ c: hex(c), base: hz - H * base, amp: H * amp, s }));
  const ridge = (l, x) => Math.round(l.base - l.amp * ramp(x) * (0.55 + 0.3 * Math.sin(x * 0.03 + l.s) + 0.15 * Math.sin(x * 0.09 + l.s * 2)));
  const rimC = hex(sun ? "#f3d2b0" : "#8f8df0");
  // Pieces stand on their own ridge: each is drawn right after its hill and before the hills in
  // front, so nearer ground overlaps its base instead of the piece floating over it.
  const windows = [];
  const drawPiece = ([name, at, li, hf, o = {}]) => {
    const m = mask(name, Math.round(H * hf), o.flip);
    if (!m) return;
    const l = L[Math.min(li, L.length - 1)], x0 = Math.round(W * at - m.w / 2);
    // sit on the lowest ground under the base, so no edge hangs in the air
    let bottom = 0;
    for (let x = x0; x < x0 + m.w; x++) bottom = Math.max(bottom, ridge(l, x));
    bottom += 1;
    const top = bottom - m.h;
    const body = mix(l.c, hex("#0e0d1f"), 0.32), shade = mix(body, hex("#07060f"), 0.4);
    const lit = mix(body, rimC, 0.32), rim = mix(l.c, rimC, 0.62);
    const lightLeft = x0 + m.w / 2 > mx;
    const on = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && m.on[y * m.w + x];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      if (!on(x, y)) continue;
      const edge = (lightLeft ? !on(x - 1, y) : !on(x + 1, y)) || !on(x, y - 1);
      const lum = m.lum[y * m.w + x];
      // the piece art's own shading: highlights (~130), fill (~90), shade (~74), strokes (<55)
      const tone = edge ? rim : lum > 112 ? lit : lum < 56 ? shade : lum < 82 ? mix(body, shade, 0.6) : body;
      put(x0 + x, top + y, tone);
    }
    // contact shadow where the base meets the ground
    for (let x = x0 - 2; x < x0 + m.w + 2; x++) for (let k = 0; k < 2; k++) {
      const y = Math.max(bottom, ridge(l, x)) + k;
      if (y < hz) put(x, y, mix(get(x, y), hex("#07060f"), 0.45 - k * 0.2));
    }
    if (o.lit) {
      const ww = Math.max(2, Math.round(m.w / 7)), wh = Math.max(3, Math.round(m.h / 7)), wx = x0 + (m.w >> 1) - (ww >> 1), wy = top + Math.round(m.h * 0.42);
      for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) { put(wx + x, wy + y, hex("#f0d9b5")); windows.push([wx + x, wy + y]); }
    }
  };
  L.forEach((l, li) => {
    for (let x = 0; x < W; x++) { const top = ridge(l, x); for (let y = top; y <= hz; y++) put(x, y, l.c); if (li < L.length - 1 && Math.abs(x - mx) < mr * 4) put(x, top, mix(l.c, rimC, 0.4)); }
    if (cfg.pines && li === L.length - 1) {
      const pc = mix(l.c, hex("#0c0b1c"), 0.35);
      for (let x = Math.round(W * 0.4); x < W; x += 3 + Math.floor(rnd() * 3)) {
        const h = 3 + Math.floor(rnd() * 8 * ramp(x)), t = ridge(l, x);
        for (let k = 0; k < h; k++) { const w = Math.floor((k / h) * 2.4); for (let dx = -w; dx <= w; dx++) put(x + dx, t - h + k, pc); }
      }
    }
    cfg.sprites.filter((sp) => Math.min(sp[2], L.length - 1) === li).forEach(drawPiece);
  });

  const rows = H - hz;
  {
    // a shallow lake over a chessboard: squares show through the water, the scene mirrors on top,
    // and the mirror wins near the horizon where water reflects more
    const water = hex("#15142c"), cream = hex("#f0d9b5"), brown = hex("#b58863"), A = 90, F = 1.7;
    for (let y = hz + 1; y < H; y++) {
      const dz = y - hz, t = dz / rows, sy = Math.round(hz - dz * 1.1);
      const shift = dz > 2 ? Math.round(Math.sin(y * 1.3) * (0.6 + t * 1.4)) : 0;
      for (let x = 0; x < W; x++) {
        const bx = x + (shift >> 1);
        let sq = ((Math.floor(((bx - mx) * F) / dz) + Math.floor(A / dz)) & 1) ? brown : cream;
        sq = mix(sq, mix(cream, brown, 0.5), Math.min(1, Math.max(0, (Math.sqrt(2 * A) + 3 - dz) / 6)));
        const floor = mix(sq, water, 0.74 - t * 0.12);
        const sx = Math.min(W - 1, Math.max(0, x + shift));
        const refl = mix(sy < 0 ? SKY[0] : sky[sy * W + sx] ? skyAt(sy) : get(sx, sy), water, 0.35);
        put(x, y, mix(floor, refl, 0.74 - t * 0.36));
      }
    }
    // Moon path on rippled water. Each wave facet tilted toward both the moon and the eye flashes,
    // so the light centres on the moon's mirror point, reaches further toward the horizon (shallow
    // grazing angles need little tilt) than toward the viewer, and breaks into crests whose spacing
    // shrinks with distance like the board's ranks (phase ~ 1/depth).
    const dm = (hz - my) / 1.1, K = 2700;
    for (let y = hz + 2; y < H; y++) {
      const dz = y - hz, far = dz < dm;
      const g = Math.exp(-Math.pow((dz - dm) / (far ? dm * 0.75 : mr * 1.3), 2));
      if (g < 0.06) continue;
      const crest = Math.sin(K / dz + 0.6);
      const w = mr * (0.45 + 0.45 * g) * (0.75 + (dz / rows) * 0.5) * (0.7 + 0.3 * Math.abs(crest));
      const cx = mx + Math.round(Math.sin(dz * 2.3) * mr * 0.12);
      for (let x = Math.floor(cx - w); x <= cx + w; x++) {
        const edge = Math.min(1, (1 - Math.abs(x - cx) / w) * 2);
        if (edge <= 0) continue;
        // troughs face the dark sky behind the viewer, so they cut the mirrored moon into slivers
        put(x, y, crest < -0.2 ? mix(get(x, y), water, 0.165 * g * edge) : mix(get(x, y), BODY[0], 0.55 * g * edge * (0.6 + 0.4 * crest)));
      }
    }
  }

  const stars = [];
  if (cfg.stars) for (let i = 0; i < (W * hz) / 120; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * hz * 0.7);
    if (!sky[y * W + x] || Math.hypot(x - mx, y - my) < mr * 2.4) continue;
    const c = rnd() < 0.3 ? hex("#f3f1ff") : hex("#8f8df0");
    put(x, y, c, true); stars.push([x, y, c, rnd()]);
  }

  ctx.putImageData(img, 0, 0);
  return { ctx, base: img, W, H, stars, windows, SKY };
}

function animateScene(cv, cfg) {
  let st, tick = 0;
  const go = () => { st = drawScene(cv, cfg); };
  piecesReady.then(() => new ResizeObserver(go).observe(cv));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // the stars twinkle until the canvas leaves the page (Home repaints its banner)
  const twinkle = setInterval(() => {
    if (!cv.isConnected) return clearInterval(twinkle);
    if (!st) return;
    tick++;
    const img = new ImageData(new Uint8ClampedArray(st.base.data), st.W, st.H), d = img.data;
    const put = (x, y, c) => { const i = (y * st.W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; };
    st.stars.forEach(([x, y, c, p]) => { if (Math.sin(tick * 0.9 + p * 40) > 0.6) put(x, y, mix(c, st.SKY[2], 0.7)); });
    st.ctx.putImageData(img, 0, 0);
  }, 700);
}
