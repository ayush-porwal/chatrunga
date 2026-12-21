/*
 * Halftone engine: draw a subject into an off-screen "ink" mask, build a summed-area table,
 * then place dots on a rotated grid with radius from the local ink coverage.
 * Dots are drawn in a handful of colour buckets, one canvas path per bucket.
 */

const svgCache = new Map();

/** Load an SVG with only a viewBox as an <img> with a fixed pixel size (canvas needs an intrinsic size). */
export function loadSvg(url, size = 512) {
  const key = `${url}@${size}`;
  if (!svgCache.has(key)) {
    svgCache.set(
      key,
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`${url}: ${r.status}`);
          return r.text();
        })
        .then((text) => {
          const sized = text
            .replace(/currentColor/g, "#000")
            .replace(/<svg\b/, `<svg width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"`);
          return loadImage(URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" })));
        })
    );
  }
  return svgCache.get(key);
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image ${String(src).slice(0, 60)}`));
    img.src = src;
  });
}

/* ------------------------------------------------------------------ ink mask */

/** A canvas filled white; callers draw dark shapes on it. Ink = 1 − luminance, times alpha. */
export function makeMask(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

/** Summed-area table of ink so any box average costs four reads. */
export function inkTable(canvas, { invert = true, gamma = 1, contrast = 1 } = {}) {
  const w = canvas.width;
  const h = canvas.height;
  const data = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3] / 255;
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      let v = invert ? (1 - lum) * a : lum * a;
      if (contrast !== 1) v = Math.min(1, Math.max(0, (v - 0.5) * contrast + 0.5));
      if (gamma !== 1) v = v ** gamma;
      row += v;
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  return { sat, w, h };
}

function boxMean({ sat, w, h }, x0, y0, x1, y1) {
  const ax = Math.max(0, Math.min(w, Math.floor(x0)));
  const ay = Math.max(0, Math.min(h, Math.floor(y0)));
  const bx = Math.max(0, Math.min(w, Math.ceil(x1)));
  const by = Math.max(0, Math.min(h, Math.ceil(y1)));
  const area = (bx - ax) * (by - ay);
  if (area <= 0) return 0;
  const W = w + 1;
  return (sat[by * W + bx] - sat[ay * W + bx] - sat[by * W + ax] + sat[ay * W + ax]) / area;
}

/**
 * Dots on a grid rotated by `angle` degrees, covering width × height.
 * Radius = spacing/2 · lerp(minSize, maxSize, √coverage) — area grows with ink, as in print.
 * `scale` maps output pixels to mask pixels (mask may be smaller than the output).
 * Returns a flat Float32Array of [x, y, r, coverage] quads.
 */
export function layoutDots(table, { width, height, spacing, angle = 45, minSize = 0, maxSize = 0.95, scale = 1, skip }) {
  const s = Math.max(2, spacing);
  const th = (angle * Math.PI) / 180;
  const ux = Math.cos(th);
  const uy = Math.sin(th);
  const cx = width / 2;
  const cy = height / 2;
  const reach = Math.ceil(Math.hypot(width, height) / 2 / s) + 1;
  const half = (s / 2) * scale;
  const out = [];
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      const x = cx + (i * ux - j * uy) * s;
      const y = cy + (i * uy + j * ux) * s;
      if (x < -s || y < -s || x > width + s || y > height + s) continue;
      if (skip && skip(x, y)) continue;
      const mx = x * scale;
      const my = y * scale;
      const cov = boxMean(table, mx - half, my - half, mx + half, my + half);
      const r = (s / 2) * (minSize + (maxSize - minSize) * Math.sqrt(cov));
      if (r < 0.35) continue;
      out.push(x, y, r, cov);
    }
  }
  return new Float32Array(out);
}

/** Draw dots, bucketed by coverage into `colors.length` fills (one path each). */
export function drawDots(ctx, dots, colors) {
  const n = colors.length;
  const paths = colors.map(() => new Path2D());
  for (let k = 0; k < dots.length; k += 4) {
    const b = Math.max(0, Math.min(n - 1, Math.floor(dots[k + 3] * n) || 0));
    const p = paths[b];
    p.moveTo(dots[k] + dots[k + 2], dots[k + 1]);
    p.arc(dots[k], dots[k + 1], dots[k + 2], 0, Math.PI * 2);
  }
  paths.forEach((p, b) => {
    ctx.fillStyle = colors[b];
    ctx.fill(p);
  });
}

/* ------------------------------------------------------------------ subjects */

/** The knight mark, fitted inside rect {x, y, w, h} keeping its 480:573 aspect. */
export function drawKnight(ctx, img, rect) {
  const aspect = 480 / 573;
  let w = rect.w;
  let h = w / aspect;
  if (h > rect.h) {
    h = rect.h;
    w = h * aspect;
  }
  /* The SVG was rasterised square: the mark sits centred inside it. */
  const side = Math.max(w, h);
  ctx.drawImage(img, rect.x + (rect.w - side) / 2, rect.y + (rect.h - side) / 2, side, side);
}

const ROLE = { p: "P", n: "N", b: "B", r: "R", q: "Q", k: "K" };
const silhouettes = new WeakMap();

/** The piece's shape filled with one grey (outlines and inner detail would vanish at dot resolution). */
function silhouette(img, grey) {
  let byGrey = silhouettes.get(img);
  if (!byGrey) silhouettes.set(img, (byGrey = new Map()));
  if (!byGrey.has(grey)) {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, c.width, c.height);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = grey;
    ctx.fillRect(0, 0, c.width, c.height);
    byGrey.set(grey, c);
  }
  return byGrey.get(grey);
}

/**
 * A board for halftoning: light squares carry no ink, dark squares a little, black pieces full ink
 * and white pieces about half. Each piece gets a no-ink halo so its shape separates from the squares.
 */
export function drawPosition(ctx, fen, pieces, rect) {
  const sq = Math.min(rect.w, rect.h) / 8;
  const ox = rect.x + (rect.w - sq * 8) / 2;
  const oy = rect.y + (rect.h - sq * 8) / 2;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      ctx.fillStyle = (r + f) % 2 ? "#c4c4c4" : "#ffffff";
      ctx.fillRect(ox + f * sq, oy + r * sq, sq, sq);
    }
  }
  const placed = [];
  fen.split(" ")[0].split("/").forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        f += +ch;
        continue;
      }
      const white = ch === ch.toUpperCase();
      const img = pieces[`${white ? "w" : "b"}${ROLE[ch.toLowerCase()]}`];
      if (img) placed.push({ img, white, x: ox + f * sq, y: oy + r * sq });
      f += 1;
    }
  });
  const halo = sq * 0.07;
  for (const p of placed) {
    ctx.drawImage(silhouette(p.img, "#ffffff"), p.x - halo, p.y - halo, sq + 2 * halo, sq + 2 * halo);
  }
  for (const p of placed) ctx.drawImage(silhouette(p.img, p.white ? "#8a8a8a" : "#000000"), p.x, p.y, sq, sq);
  return { x: ox, y: oy, size: sq * 8 };
}

/**
 * A soft head-and-shoulders silhouette, used until the person picks a photo. Drawn dark on light;
 * `negative` flips it so it still reads when dots carry light (dark mode).
 */
export function drawPlaceholderPortrait(ctx, w, h, negative = false) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(1, "#e6e6e6");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const head = ctx.createRadialGradient(w * 0.46, h * 0.36, w * 0.02, w * 0.5, h * 0.4, w * 0.24);
  head.addColorStop(0, "#9a9a9a");
  head.addColorStop(0.75, "#4a4a4a");
  head.addColorStop(1, "#3a3a3a");
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.4, w * 0.19, h * 0.23, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createLinearGradient(0, h * 0.62, 0, h);
  body.addColorStop(0, "#5a5a5a");
  body.addColorStop(1, "#262626");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 1.02, w * 0.42, h * 0.36, 0, Math.PI, 0);
  ctx.fill();
  if (negative) {
    ctx.globalCompositeOperation = "difference";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }
}

/** Draw `img` into a w×h box, cropped to cover it (like object-fit: cover). */
export function drawCover(ctx, img, w, h, dx = 0, dy = 0) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, dx, dy, w, h);
}
