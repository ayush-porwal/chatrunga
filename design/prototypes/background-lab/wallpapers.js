/*
 * Desktop wallpapers (generated on a canvas so Mica can sample them), the Mica material
 * (wallpaper under the window, blurred and tinted once), and photo analysis for the
 * Lichess-style photo background (dominant colours + mean lightness).
 */

import { rgbToOklab, rgbToOklch } from "./color.js";

/** Soft blobs over a base: [x, y, radius] are fractions of the canvas. */
const WALLPAPERS = [
  {
    id: "dusk",
    label: "Dusk",
    base: ["#1b1638", "#2c1f4f"],
    blobs: [
      [0.15, 0.85, 0.7, "#e0607e"],
      [0.75, 0.95, 0.6, "#f2a65a"],
      [0.85, 0.2, 0.55, "#5b4bd1"],
      [0.35, 0.25, 0.45, "#7f3d9e"]
    ]
  },
  {
    id: "lagoon",
    label: "Lagoon",
    base: ["#062a35", "#0b3d4f"],
    blobs: [
      [0.2, 0.3, 0.6, "#1fa5a0"],
      [0.8, 0.75, 0.65, "#2e6fd8"],
      [0.6, 0.15, 0.4, "#7fe0c4"],
      [0.1, 0.95, 0.45, "#163e8c"]
    ]
  },
  {
    id: "dunes",
    label: "Dunes",
    bands: ["#f6e3c4", "#eac08f", "#d99a63", "#b8734a", "#7d4a35", "#4a2c25"]
  },
  {
    id: "meadow",
    label: "Meadow",
    base: ["#e9f0d8", "#cfe0b4"],
    blobs: [
      [0.2, 0.2, 0.55, "#f5e58a"],
      [0.85, 0.35, 0.55, "#8cc38a"],
      [0.5, 0.95, 0.7, "#3f8f6a"],
      [0.05, 0.8, 0.4, "#b9d97a"]
    ]
  },
  {
    id: "graphite",
    label: "Graphite",
    base: ["#2a2b30", "#151619"],
    blobs: [
      [0.8, 0.15, 0.6, "#4a4c55"],
      [0.1, 0.9, 0.5, "#0d0e10"]
    ]
  }
];

export const WALLPAPER_LIST = [...WALLPAPERS.map(({ id, label }) => ({ id, label })), { id: "none", label: "None" }];

function hexAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${a})`;
}

/** Paint a generated wallpaper into ctx at w×h. */
export function paintWallpaper(ctx, id, w, h) {
  const wp = WALLPAPERS.find((p) => p.id === id);
  if (!wp) {
    ctx.fillStyle = "#3a3b40";
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (wp.bands) {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, "#fbeedd");
    sky.addColorStop(1, wp.bands[0]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    wp.bands.forEach((color, i) => {
      const y0 = h * (0.32 + i * 0.12);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += w / 48) {
        const y = y0 + Math.sin(x / w * Math.PI * (1.4 + i * 0.35) + i * 1.7) * h * 0.06 + Math.sin(x / w * 9 + i) * h * 0.01;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    });
    return;
  }
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, wp.base[0]);
  g.addColorStop(1, wp.base[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const m = Math.max(w, h);
  for (const [x, y, r, color] of wp.blobs) {
    const rg = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * m);
    rg.addColorStop(0, hexAlpha(color, 0.9));
    rg.addColorStop(0.55, hexAlpha(color, 0.35));
    rg.addColorStop(1, hexAlpha(color, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }
}

/** Swatch preview as a data URL (small). */
export function wallpaperThumb(id, w = 56, h = 36) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paintWallpaper(c.getContext("2d"), id, w, h);
  return c.toDataURL();
}

/**
 * Mica: the wallpaper area under the window, blurred hard and tinted mostly opaque with the chrome
 * colour. Sampled once per wallpaper/size/theme change, like Windows does (it does not track what
 * is behind the window, only the desktop wallpaper).
 */
export function renderMica(source, crop, tint, tintAlpha, out) {
  const tiny = document.createElement("canvas");
  tiny.width = Math.max(8, Math.round(crop.w / 24));
  tiny.height = Math.max(8, Math.round(crop.h / 24));
  const tctx = tiny.getContext("2d");
  tctx.imageSmoothingQuality = "high";
  tctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, tiny.width, tiny.height);
  out.width = Math.max(16, Math.round(crop.w / 4));
  out.height = Math.max(16, Math.round(crop.h / 4));
  const ctx = out.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  if ("filter" in ctx) ctx.filter = "blur(6px) saturate(1.4)";
  ctx.drawImage(tiny, -4, -4, out.width + 8, out.height + 8);
  if ("filter" in ctx) ctx.filter = "none";
  ctx.fillStyle = tint;
  ctx.globalAlpha = tintAlpha;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ photo analysis */

/**
 * Dominant colours by quantising a 64×64 copy to 4 bits per channel and counting.
 * Near-greys count for less so a grey sky doesn't win over the subject. Also returns the
 * mean OKLab lightness, used to pick the readability overlay.
 */
export function analysePhoto(img) {
  const N = 64;
  const c = document.createElement("canvas");
  c.width = N;
  c.height = N;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, N, N);
  const data = ctx.getImageData(0, 0, N, N).data;
  const bins = new Map();
  let sumL = 0;
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const [L] = rgbToOklab(rgb);
    sumL += L;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    let bin = bins.get(key);
    if (!bin) bins.set(key, (bin = { n: 0, r: 0, g: 0, b: 0 }));
    bin.n += 1;
    bin.r += rgb[0];
    bin.g += rgb[1];
    bin.b += rgb[2];
  }
  const swatches = [...bins.values()]
    .map((b) => {
      const rgb = [b.r / b.n, b.g / b.n, b.b / b.n];
      const { C } = rgbToOklch(rgb);
      return { rgb, count: b.n, score: b.n * (0.35 + Math.min(1, C / 0.08)) };
    })
    .sort((a, b) => b.score - a.score);
  /* Keep distinct swatches only (OKLab distance > 0.08). */
  const picked = [];
  for (const s of swatches) {
    const lab = rgbToOklab(s.rgb);
    if (picked.every((p) => Math.hypot(...lab.map((v, i) => v - p.lab[i])) > 0.08)) picked.push({ ...s, lab });
    if (picked.length === 5) break;
  }
  return { swatches: picked, meanL: sumL / (N * N) };
}

/**
 * Overlay opacity for readable text, from the photo's mean lightness, as Lichess does with four
 * steps. Dark mode darkens bright photos; light mode lightens dark ones.
 */
export function overlayFor(meanL, mode) {
  if (mode === "dark") {
    if (meanL < 0.32) return 0;
    if (meanL < 0.48) return 0.25;
    if (meanL < 0.64) return 0.5;
    return 0.8;
  }
  if (meanL > 0.86) return 0;
  if (meanL > 0.72) return 0.25;
  if (meanL > 0.56) return 0.5;
  return 0.8;
}

/** Downscale a picked image to a JPEG data URL small enough for localStorage. */
export function shrinkToDataUrl(img, max = 1280, quality = 0.82) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.min(1, max / Math.max(iw, ih));
  const c = document.createElement("canvas");
  c.width = Math.round(iw * s);
  c.height = Math.round(ih * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality);
}
