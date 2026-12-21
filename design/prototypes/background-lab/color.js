/*
 * Colour maths for the background lab: OKLab/OKLCH <-> sRGB, chroma-only gamut mapping,
 * WCAG contrast, and the "System" board theme built from one accent colour.
 * Everything works on sRGB channels in 0..1.
 */

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** sRGB (0..1) -> OKLab. */
export function rgbToOklab([r, g, b]) {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

/** OKLab -> sRGB (0..1), unclamped so callers can test the gamut. */
export function oklabToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ];
}

export function rgbToOklch(rgb) {
  const [L, a, b] = rgbToOklab(rgb);
  const C = Math.hypot(a, b);
  let H = (Math.atan2(b, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

export function oklchToRgb({ L, C, H }) {
  const h = (H * Math.PI) / 180;
  return oklabToRgb([L, C * Math.cos(h), C * Math.sin(h)]);
}

const EPS = 1e-4;
const inGamut = (rgb) => rgb.every((v) => Number.isFinite(v) && v >= -EPS && v <= 1 + EPS);

/** Keep L and H, lower C until the colour fits sRGB. Returns the mapped colour and whether it moved. */
export function gamutMapChroma({ L, C, H }) {
  if (inGamut(oklchToRgb({ L, C, H }))) return { L, C, H, mapped: false };
  let lo = 0;
  let hi = C;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToRgb({ L, C: mid, H }))) lo = mid;
    else hi = mid;
  }
  return { L, C: lo, H, mapped: true };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function rgbToHex(rgb) {
  return `#${rgb.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0")).join("")}`;
}

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const rgbCss = (rgb, alpha = 1) =>
  `rgb(${rgb.map((v) => Math.round(clamp01(v) * 255)).join(" ")}${alpha < 1 ? ` / ${+alpha.toFixed(3)}` : ""})`;

export const oklchCss = ({ L, C, H }) => `oklch(${+L.toFixed(3)} ${+C.toFixed(4)} ${+H.toFixed(1)})`;

/** WCAG 2 relative luminance and contrast ratio. */
export function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => toLinear(clamp01(v)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Parse a token value ("oklch(L C H)", "oklch(L C H / a)", "#rrggbb", "rgb(...)") into sRGB + alpha.
 * Unknown syntaxes fall back to the browser's parser through a 1x1 canvas.
 */
let probe;
export function parseColor(value) {
  const str = String(value).trim();
  const ok = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%?))?\s*\)$/i.exec(str);
  if (ok) {
    const L = ok[2] ? +ok[1] / 100 : +ok[1];
    const alpha = ok[5] == null ? 1 : ok[6] ? +ok[5] / 100 : +ok[5];
    return { rgb: oklchToRgb({ L, C: +ok[3], H: +ok[4] }).map(clamp01), alpha };
  }
  const hex = hexToRgb(str);
  if (hex) return { rgb: hex, alpha: 1 };
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = str;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return { rgb: [r / 255, g / 255, b / 255], alpha: a / 255 };
}

export const mixRgb = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* ------------------------------------------------------------------ system board theme */

/** Fixed lightness per mode; only the hue (and a capped share of the chroma) comes from the accent. */
const SQUARE_L = {
  light: { light: 0.93, dark: 0.64 },
  dark: { light: 0.8, dark: 0.52 }
};
export const GREY_BELOW = 0.02;

/**
 * Build the two square colours from an accent (sRGB 0..1).
 * light: L fixed, C = min(0.035, 0.30·Ca); dark: L fixed, C = min(0.075, 0.55·Ca); hue = accent hue.
 * Grey when the accent's chroma is under 0.02. Gamut-mapped by lowering chroma only.
 */
export function systemBoard(accentRgb, mode) {
  const accent = rgbToOklch(accentRgb);
  const grey = accent.C < GREY_BELOW;
  const Ls = SQUARE_L[mode] ?? SQUARE_L.light;
  const H = grey ? 0 : accent.H;
  const light = gamutMapChroma({ L: Ls.light, C: grey ? 0 : Math.min(0.035, 0.3 * accent.C), H });
  const dark = gamutMapChroma({ L: Ls.dark, C: grey ? 0 : Math.min(0.075, 0.55 * accent.C), H });
  const lightRgb = oklchToRgb(light).map(clamp01);
  const darkRgb = oklchToRgb(dark).map(clamp01);
  /* Highlights as the research note sketches: last move 90° round the hue at L 0.80, selection neutral. */
  const lastMove = gamutMapChroma({ L: 0.8, C: grey ? 0.1 : 0.12, H: ((grey ? 100 : accent.H) + 90) % 360 });
  return {
    accent,
    grey,
    light: { ...light, rgb: lightRgb, hex: rgbToHex(lightRgb) },
    dark: { ...dark, rgb: darkRgb, hex: rgbToHex(darkRgb) },
    deltaL: light.L - dark.L,
    contrast: contrastRatio(lightRgb, darkRgb),
    lastMove: rgbCss(oklchToRgb(lastMove).map(clamp01), 0.55),
    selected: rgbCss(oklchToRgb({ L: 0.4, C: 0, H: 0 }).map(clamp01), 0.45)
  };
}

/** Resolve CSS AccentColor, if the browser knows it. Returns sRGB or null. */
export function resolveAccentColor() {
  try {
    if (!CSS.supports("color", "AccentColor")) return null;
    const el = document.createElement("span");
    el.style.color = "AccentColor";
    el.style.display = "none";
    document.body.append(el);
    const value = getComputedStyle(el).color;
    el.remove();
    const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(value);
    return m ? [+m[1] / 255, +m[2] / 255, +m[3] / 255] : null;
  } catch {
    return null;
  }
}
