import { highlightVariables, type BoardHighlightVariables, type Tint } from "./board-highlights";

/**
 * The highlight rule for custom square colours (design/colour-system.md §5), loaded on demand by
 * useBoardHighlights: the presets use the spec's table (board-highlights.ts).
 */

type SquareColors = { light: string; dark: string };

/** The highlight variables the rule picks for these squares. */
export function ruleHighlights(colors: SquareColors): BoardHighlightVariables {
  return highlightVariables(pickTints(colors));
}

type Rgb = readonly [number, number, number];

/** Builds an RGB triple channel by channel. */
const rgb = (channel: (index: 0 | 1 | 2) => number): Rgb => [channel(0), channel(1), channel(2)];

const SCORE_CAP = 12;
const range = (from: number, to: number, step: number) =>
  Array.from(
    { length: Math.round((to - from) / step) + 1 },
    (_, i) => +(from + i * step).toFixed(3)
  );

const LAST_MOVE = {
  hues: [100, 110],
  lightness: range(0.7, 0.9, 0.02),
  alphas: range(0.45, 0.6, 0.05)
};
const SELECTED = { hues: [277], lightness: range(0.56, 0.84, 0.02), alphas: range(0.5, 0.6, 0.05) };

/**
 * The rule for custom squares: every candidate tint is composited over both squares and scored by
 * its smallest OKLab distance (ΔE ×100) to the plain square, across normal vision, protanopia and
 * deuteranopia. The best score wins, any score over 12 counting as equal; then the lowest alpha;
 * then the higher raw score.
 */
export function pickTints(colors: SquareColors): [lastMove: Tint, selected: Tint] {
  const squares = [parseHex(colors.light), parseHex(colors.dark)];
  return [best(LAST_MOVE, squares), best(SELECTED, squares)];
}

/** A tint's score on these squares: the smallest ΔE it makes in any of the three visions. */
export function tintScore(tint: Tint, squares: readonly Rgb[]): number {
  return Math.min(
    ...squares.flatMap((square) => {
      const over = composite(tint, square);
      return VISIONS.map((vision) => deltaE(vision(square), vision(over)));
    })
  );
}

function best(
  family: { hues: number[]; lightness: number[]; alphas: number[] },
  squares: readonly Rgb[]
): Tint {
  const candidates = family.hues.flatMap((hue) =>
    family.lightness.flatMap((lightness) => {
      const [r, g, b] = oklchToRgb(
        lightness,
        Math.min(0.19, 0.96 * maxChroma(lightness, hue)),
        hue
      );
      return family.alphas.map((alpha) => {
        const tint: Tint = [r, g, b, alpha];
        return { tint, score: tintScore(tint, squares) };
      });
    })
  );
  return candidates.reduce((winner, candidate) => (better(candidate, winner) ? candidate : winner))
    .tint;
}

function better(a: { tint: Tint; score: number }, b: { tint: Tint; score: number }): boolean {
  const capA = Math.min(a.score, SCORE_CAP);
  const capB = Math.min(b.score, SCORE_CAP);
  if (capA !== capB) return capA > capB;
  if (a.tint[3] !== b.tint[3]) return a.tint[3] < b.tint[3];
  return a.score > b.score;
}

/* ------------------------------------------------------------------ colour maths */

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function parseHex(hex: string): Rgb {
  const value = /^#([\da-f]{6})$/i.exec(hex.trim())?.[1] ?? "808080";
  return rgb((i) => parseInt(value.slice(i * 2, i * 2 + 2), 16));
}

/** The tint painted over the square with its alpha, as the browser blends (in sRGB). */
function composite([r, g, b, alpha]: Tint, square: Rgb): Rgb {
  const tint = [r, g, b] as const;
  return rgb((i) => tint[i] * alpha + square[i] * (1 - alpha));
}

function linearFromOklch(L: number, C: number, H: number): Rgb {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ];
}

const inGamut = (rgb: Rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

/** The largest chroma at this lightness and hue that sRGB can show. */
function maxChroma(L: number, H: number): number {
  let low = 0;
  let high = 0.4;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (inGamut(linearFromOklch(L, mid, H))) low = mid;
    else high = mid;
  }
  return low;
}

function oklchToRgb(L: number, C: number, H: number): Rgb {
  const linear = linearFromOklch(L, C, H);
  return rgb((i) => Math.round(toGamma(Math.min(1, Math.max(0, linear[i]))) * 255));
}

function oklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

/** OKLab distance ×100 of two linear-RGB colours. */
function deltaE(a: Rgb, b: Rgb): number {
  const [p, q] = [oklab(a), oklab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100;
}

const linearRgb = (color: Rgb): Rgb => rgb((i) => toLinear(color[i] / 255));

/** Machado et al. 2009 at full severity, applied to linear RGB. */
const PROTANOPIA = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998]
] as const;
const DEUTERANOPIA = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881]
] as const;

const simulate =
  (matrix: typeof PROTANOPIA | typeof DEUTERANOPIA) =>
  (color: Rgb): Rgb => {
    const linear = linearRgb(color);
    return rgb((i) => {
      const row = matrix[i];
      return Math.min(1, Math.max(0, row[0] * linear[0] + row[1] * linear[1] + row[2] * linear[2]));
    });
  };

const VISIONS: ReadonlyArray<(color: Rgb) => Rgb> = [
  linearRgb,
  simulate(PROTANOPIA),
  simulate(DEUTERANOPIA)
];
