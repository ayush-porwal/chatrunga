#!/usr/bin/env node
/**
 * Writes the colour tokens in packages/tokens/tokens.json (the one source) out for each consumer:
 * - theme.css: a Tailwind v4 `@theme` block (Ashwamat Dark, the default), then one
 *   `[data-theme="<id>"]` block per theme and the glass chrome overrides; imported by the desktop
 *   renderer's app.css;
 * - tokens.css: the same as plain custom properties (`:root` is Ashwamat Dark), for sites without
 *   Tailwind;
 * - themes.json: the theme list (`{ id, name, mode, group, source, licence }`), for a theme picker;
 * - doop.json: Doop design tokens (`{ name, type, value, description }`, Ashwamat Dark), pushed
 *   into the canvas.
 *
 * tokens.json has four parts:
 * - ramps: Ashwamat's authored OKLCH ramps, 12 steps per mode;
 * - semantic: the theme contract, each token a ramp step per mode (Ashwamat's own values);
 * - fixed: tokens no theme changes (move marks, side boxes, board marks, arrows): a ramp step per
 *   mode, or one OKLCH value for both modes;
 * - themes: Ashwamat Dark and Light (from the ramps) and the community presets, each from seeds:
 *   upstream colours (by palette name) for the backgrounds, the text tiers, the brand and the
 *   status hues. Every other semantic token is derived from the seeds (see `deriveTheme`).
 *
 * The outputs are committed; generate-tokens.test.mjs fails when one is stale.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const tokensDir = join(__dirname, "..", "packages/tokens");

const HEADER = "Generated from packages/tokens/tokens.json by `pnpm generate:tokens`. Do not edit.";

/** A colour literal: hex, rgb(), hsl() or oklch(). App CSS never gives a `--color-*` token one. */
export const COLOR_LITERAL = String.raw`#[\da-f]{3,8}\b|(?:rgba?|hsla?|oklch)\([^()]*\)`;

/* ------------------------------------------------------------------ colour maths */

/** "L C H" (tokens.json's OKLCH notation) to [L, C, H]. */
function parseOklch(text) {
  const parts = text.trim().split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    throw new Error(`${text}: not "L C H"`);
  }
  return parts;
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function oklchToLinearRgb([L, C, H]) {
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

const inGamut = (rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

/** The colour with its chroma lowered until it is inside sRGB (hue and lightness kept). */
export function toGamut([L, C, H]) {
  if (inGamut(oklchToLinearRgb([L, C, H]))) return [L, C, H];
  let low = 0;
  let high = C;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (inGamut(oklchToLinearRgb([L, mid, H]))) low = mid;
    else high = mid;
  }
  return [L, low, H];
}

/** Linear sRGB channels in [0, 1] of an OKLCH colour, gamut-mapped first. */
function linearRgb(lch) {
  return oklchToLinearRgb(toGamut(lch)).map((c) => Math.min(1, Math.max(0, c)));
}

export function toHex(lch) {
  return `#${linearRgb(lch)
    .map((c) =>
      Math.round(toGamma(c) * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;
}

function hexToOklch(hex) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error(`${hex}: not #rrggbb`);
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = C < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return [L, C, H];
}

/** WCAG 2.x relative luminance. */
function luminance(lch) {
  const [r, g, b] = linearRgb(lch);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio of two opaque OKLCH colours. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Below this chroma a colour's hue is "powerless" (as in CSS colour mixing): it takes the other's. */
const ACHROMATIC = 0.02;

/**
 * Mixes two colours in OKLCH: t = 0 gives a, t = 1 gives b. Lightness and chroma move linearly;
 * the hue takes the shorter arc, except that a near-grey end (chroma under 0.02) adopts the other
 * end's hue, so a tint of the brand over a grey background stays the brand's hue instead of
 * drifting through the background's faint one. The result is gamut-mapped.
 */
export function mixOklch([L1, C1, H1], [L2, C2, H2], t) {
  let hue;
  if (C1 < ACHROMATIC && C2 >= ACHROMATIC) hue = H2;
  else if (C2 < ACHROMATIC && C1 >= ACHROMATIC) hue = H1;
  else {
    const delta = ((((H2 - H1) % 360) + 540) % 360) - 180;
    hue = (H1 + delta * t + 360) % 360;
  }
  return toGamut([L1 + (L2 - L1) * t, C1 + (C2 - C1) * t, hue]);
}

const round = (n, digits) => +n.toFixed(digits);

/** An OKLCH colour as CSS; with alpha < 1, translucent. */
export function css([L, C, H], alpha = 1) {
  const value = `${round(L, 4)} ${round(C, 4)} ${C < 1e-4 ? 0 : round(H, 2)}`;
  return alpha < 1 ? `oklch(${value} / ${alpha})` : `oklch(${value})`;
}

/* ------------------------------------------------------------------ tokens.json */

const MODES = ["dark", "light"];
const STEPS = 12;

/** Semantic tokens a community theme must seed: backgrounds, lines, text tiers and the brand. */
const REQUIRED_SEEDS = [
  "canvas",
  "surface-sunken",
  "surface",
  "surface-raised",
  "chrome",
  "control",
  "control-hover",
  "line-subtle",
  "line",
  "line-strong",
  "fg",
  "fg-secondary",
  "fg-muted",
  "fg-subtle",
  "accent"
];

/** Seeds a theme may add: its own tinted backgrounds and status hues (else derived or Ashwamat's). */
const OPTIONAL_SEEDS = [
  "accent-soft",
  "success",
  "success-soft",
  "warn",
  "warn-soft",
  "danger",
  "danger-soft"
];

/** Tokens whose value is a step of the mode's ramps: "<ramp>.<step>". */
function resolveStep(ramps, ref, mode, where) {
  const match = /^([a-z\d-]+)\.(\d+)$/.exec(ref ?? "");
  const step = match && ramps[match[1]]?.[mode]?.[Number(match[2]) - 1];
  if (!step) throw new Error(`${where}: ${ref} is not a ramp step`);
  return step;
}

/**
 * tokens.json parsed and checked: every ramp has 12 OKLCH steps per mode, every semantic and fixed
 * token resolves in both modes and has a description, names are unique, every theme's seeds name
 * colours of its palette.
 */
export function loadTokens(source = readFileSync(join(tokensDir, "tokens.json"), "utf8")) {
  const raw = JSON.parse(source);
  const ramps = {};
  for (const [name, modes] of Object.entries(raw.ramps ?? {})) {
    ramps[name] = {};
    for (const mode of MODES) {
      const steps = modes[mode];
      if (!Array.isArray(steps) || steps.length !== STEPS) {
        throw new Error(`ramp ${name}.${mode}: needs ${STEPS} steps`);
      }
      ramps[name][mode] = steps.map(parseOklch);
    }
  }

  const seen = new Set();
  const checkName = (name, description) => {
    if (!/^[a-z][a-z\d-]*$/.test(name)) throw new Error(`${name}: not a token name`);
    if (seen.has(name)) throw new Error(`${name}: declared twice`);
    if (!description) throw new Error(`${name}: no description`);
    seen.add(name);
  };

  const semantic = (raw.semantic ?? []).map(({ title, tokens }) => ({
    title,
    tokens: tokens.map(({ name, dark, light, description }) => {
      checkName(name, description);
      return {
        name,
        description,
        dark: resolveStep(ramps, dark, "dark", name),
        light: resolveStep(ramps, light, "light", name)
      };
    })
  }));

  const fixed = (raw.fixed ?? []).map(({ title, tokens }) => ({
    title,
    tokens: tokens.map(({ name, value, dark, light, description }) => {
      checkName(name, description);
      if (value) return { name, description, value: parseOklch(value) };
      return {
        name,
        description,
        dark: resolveStep(ramps, dark, "dark", name),
        light: resolveStep(ramps, light, "light", name)
      };
    })
  }));

  const semanticNames = semantic.flatMap(({ tokens }) => tokens.map(({ name }) => name));
  const themeIds = new Set();
  const themes = (raw.themes ?? []).map((theme) => {
    if (!/^[a-z][a-z\d-]*$/.test(theme.id) || themeIds.has(theme.id)) {
      throw new Error(`theme ${theme.id}: bad id`);
    }
    themeIds.add(theme.id);
    return parseTheme(theme, raw.palettes);
  });
  if (!themes.some(({ id }) => id === DEFAULT_THEME)) throw new Error(`no ${DEFAULT_THEME} theme`);

  return { ramps, semantic, fixed, semanticNames, themes };
}

/** A theme's metadata, and its seeds resolved to OKLCH from its palette. */
function parseTheme({ id, name, mode, group, source: url, licence, palette, seeds }, palettes) {
  if (!MODES.includes(mode)) throw new Error(`theme ${id}: mode must be dark or light`);
  if (!name || !group || !licence) throw new Error(`theme ${id}: needs name, group, licence`);
  const meta = { id, name, mode, group, source: url ?? null, licence };
  return seeds ? { ...meta, seeds: resolveSeeds(id, palettes?.[palette], palette, seeds) } : meta;
}

function resolveSeeds(id, colors, palette, seeds) {
  if (!colors) throw new Error(`theme ${id}: unknown palette ${palette}`);
  const color = (key) => {
    if (!colors[key]) throw new Error(`theme ${id}: ${key} is not in palette ${palette}`);
    return hexToOklch(colors[key]);
  };
  const resolved = {};
  for (const [token, value] of Object.entries(seeds)) {
    if (![...REQUIRED_SEEDS, ...OPTIONAL_SEEDS].includes(token)) {
      throw new Error(`theme ${id}: ${token} cannot be seeded`);
    }
    resolved[token] =
      typeof value === "string"
        ? color(value)
        : mixOklch(color(value.mix[0]), color(value.mix[1]), value.mix[2]);
  }
  for (const token of REQUIRED_SEEDS) {
    if (!resolved[token]) throw new Error(`theme ${id}: no ${token} seed`);
  }
  return resolved;
}

/** The app's default theme: tokens.css's `:root` and theme.css's `@theme`. */
export const DEFAULT_THEME = "ashwamat-dark";

/* ------------------------------------------------------------------ themes */

/** How far a tint moves from the canvas towards its colour, per mode. */
const SOFT = { dark: 0.18, light: 0.12 };
const LINE = { dark: 0.45, light: 0.4 };

/** Solids a `solid-fg` label sits on: the theme's own and the fixed move-mark fills. */
const SOLIDS = [
  "accent-solid",
  "accent-solid-hover",
  "success-solid",
  "warn-solid",
  "danger-solid"
];
const MARK_SOLIDS = [
  "mark-good",
  "mark-dubious",
  "mark-poor",
  "mark-bad",
  "mark-special",
  "mark-special-2"
];

/**
 * A community theme's semantic tokens from its seeds:
 * - backgrounds, lines, text tiers and the brand (`accent`, also `accent-solid`) are the seeds;
 * - status hues are the theme's own when seeded, else Ashwamat's for the mode (text step 11,
 *   solid step 9); `info` is the accent;
 * - soft tints (unless the theme has its own), `-line` borders and hover steps are OKLCH mixes;
 * - `solid-fg` is whichever of the theme's background and text colours reads best (highest worst
 *   contrast) on every solid fill, the move marks' included.
 */
function deriveTheme(theme, tokens) {
  const { mode, seeds } = theme;
  const { ramps } = tokens;
  const s = seeds;
  const v = {};
  for (const token of REQUIRED_SEEDS) v[token] = s[token];

  const soft = (color) => mixOklch(s.canvas, color, SOFT[mode]);
  const line = (color) => mixOklch(s.canvas, color, LINE[mode]);

  v["accent-solid"] = s.accent;
  v["accent-solid-hover"] = mixOklch(s.accent, s.fg, 0.15);
  v["accent-soft"] = s["accent-soft"] ?? soft(s.accent);
  v["accent-soft-hover"] = mixOklch(v["accent-soft"], s.accent, 0.1);
  v["accent-line"] = line(s.accent);
  v["accent-fg"] = mixOklch(s.accent, s.fg, 0.5);
  v.info = v.accent;
  v["info-soft"] = v["accent-soft"];
  v["info-line"] = v["accent-line"];

  const fallback = { success: "success", warn: "warn", danger: "danger" };
  for (const [status, ramp] of Object.entries(fallback)) {
    const text = s[status] ?? ramps[ramp][mode][10];
    const solid = s[status] ?? ramps[ramp][mode][8];
    v[status] = text;
    v[`${status}-solid`] = solid;
    v[`${status}-soft`] = s[`${status}-soft`] ?? soft(solid);
    v[`${status}-line`] = line(solid);
  }

  const fills = [
    ...SOLIDS.map((name) => v[name]),
    ...MARK_SOLIDS.map((name) => fixedValue(tokens, name, mode))
  ];
  const candidates = REQUIRED_SEEDS.filter((name) => name !== "accent").map((name) => s[name]);
  v["solid-fg"] = candidates.reduce((best, candidate) => {
    const worst = (color) => Math.min(...fills.map((fill) => contrast(color, fill)));
    return worst(candidate) > worst(best) ? candidate : best;
  });
  return v;
}

function fixedValue(tokens, name, mode) {
  const token = tokens.fixed.flatMap((group) => group.tokens).find((t) => t.name === name);
  if (!token) throw new Error(`no fixed token ${name}`);
  return token.value ?? token[mode];
}

/** Every semantic token of a theme, as OKLCH triples, in contract order. */
export function themeValues(theme, tokens = loadTokens()) {
  if (!theme.seeds) {
    return Object.fromEntries(
      tokens.semantic.flatMap(({ tokens: list }) =>
        list.map(({ name, ...modes }) => [name, modes[theme.mode]])
      )
    );
  }
  const derived = deriveTheme(theme, tokens);
  return Object.fromEntries(tokens.semanticNames.map((name) => [name, derived[name]]));
}

/** Fixed tokens that differ by mode (move marks): repeated in every theme block of that mode. */
function modalFixed(tokens, mode) {
  return tokens.fixed.flatMap(({ tokens: list }) =>
    list.filter((t) => !t.value).map(({ name, ...modes }) => [name, modes[mode]])
  );
}

/* ------------------------------------------------------------------ contrast checks */

const BACKGROUNDS = [
  "canvas",
  "surface-sunken",
  "surface",
  "surface-raised",
  "chrome",
  "control",
  "control-hover"
];
const TEXTS = [
  "fg",
  "fg-secondary",
  "fg-muted",
  "fg-subtle",
  "accent",
  "success",
  "warn",
  "danger"
];
const MARK_TEXTS = [
  "mark-good-text",
  "mark-dubious-text",
  "mark-poor-text",
  "mark-bad-text",
  "mark-special-text",
  "mark-special-2-text",
  "mark-neutral-text"
];

/**
 * Every text pair and solid label of a theme with its WCAG ratio, `min` the bar it must reach:
 * text tiers, status and mark text on every background; `X` and `X-fg` on `X-soft`; `solid-fg`
 * on every solid fill (the move marks' included); `fg` on `mark-neutral`.
 */
export function contrastPairs(theme, tokens = loadTokens()) {
  const values = themeValues(theme, tokens);
  const color = (name) => values[name] ?? fixedValue(tokens, name, theme.mode);
  const pairs = [];
  const add = (fg, bg, kind) =>
    pairs.push({ fg, bg, kind, ratio: contrast(color(fg), color(bg)), min: 4.5 });
  for (const bg of BACKGROUNDS) for (const fg of [...TEXTS, ...MARK_TEXTS]) add(fg, bg, "text");
  for (const family of ["accent", "success", "warn", "danger"])
    add(family, `${family}-soft`, "text");
  add("accent-fg", "accent-soft", "text");
  add("accent-fg", "accent-soft-hover", "text");
  for (const fill of [...SOLIDS, ...MARK_SOLIDS]) add("solid-fg", fill, "solid");
  add("fg", "mark-neutral", "solid");
  return pairs;
}

/** The pairs of a theme under their bar. */
export function contrastFailures(theme, tokens = loadTokens()) {
  return contrastPairs(theme, tokens).filter(({ ratio, min }) => ratio < min);
}

/* ------------------------------------------------------------------ outputs */

/** Glass chrome (macOS vibrancy): neutral fills and lines become the text colour at these alphas. */
const GLASS_ALPHA = {
  control: 0.09,
  "control-hover": 0.13,
  "line-subtle": 0.07,
  line: 0.1,
  "line-strong": 0.16
};

function glassDeclarations(values) {
  return [
    `--color-chrome: ${css(values.chrome, 0.94)};`,
    ...Object.entries(GLASS_ALPHA).map(
      ([name, alpha]) => `--color-${name}: ${css(values.fg, alpha)};`
    ),
    `--color-danger-soft: ${css(values["danger-solid"], 0.14)};`
  ];
}

const indent = (lines, depth) =>
  lines.map((line) => (line ? `${"  ".repeat(depth)}${line}` : line)).join("\n");

function contractDeclarations(tokens, values) {
  const groups = [
    ...tokens.semantic.map(({ title, tokens: list }) => ({
      title,
      lines: list.map(({ name }) => `--color-${name}: ${css(values[name])};`)
    })),
    ...tokens.fixed.map(({ title, tokens: list }) => ({
      title,
      lines: list.map((t) => `--color-${t.name}: ${css(t.value ?? t.dark)};`)
    }))
  ];
  return groups.map(({ title, lines }) => `  /* ${title} */\n${indent(lines, 1)}`).join("\n\n");
}

function themeBlock(selector, theme, tokens) {
  const values = themeValues(theme, tokens);
  const lines = [
    `color-scheme: ${theme.mode};`,
    ...tokens.semanticNames.map((name) => `--color-${name}: ${css(values[name])};`),
    ...modalFixed(tokens, theme.mode).map(([name, value]) => `--color-${name}: ${css(value)};`)
  ];
  return `/* ${theme.name} */\n${selector} {\n${indent(lines, 1)}\n}`;
}

/**
 * The glass chrome overrides: inside `html.glass [data-chrome]` (the app's titlebar and sidebar
 * while the window is translucent) or any `[data-glass]` element (the site's glass panels).
 */
function glassBlock(tokens) {
  const rules = tokens.themes.map((theme) => {
    const values = themeValues(theme, tokens);
    const scoped = `[data-theme="${theme.id}"]`;
    const selectors = [
      `html.glass${scoped} [data-chrome]`,
      `html.glass ${scoped} [data-chrome]`,
      `${scoped} [data-glass]`,
      `${scoped}[data-glass]`
    ];
    if (theme.id === DEFAULT_THEME) selectors.unshift("html.glass [data-chrome]", "[data-glass]");
    return `${selectors.join(",\n")} {\n${indent(glassDeclarations(values), 1)}\n}`;
  });
  return `@media (prefers-reduced-transparency: no-preference) {\n${indent(rules.join("\n\n").split("\n"), 1)}\n}`;
}

const defaultTheme = (tokens) => tokens.themes.find(({ id }) => id === DEFAULT_THEME);

export function themeCss(tokens = loadTokens()) {
  const values = themeValues(defaultTheme(tokens), tokens);
  const blocks = tokens.themes.map((theme) =>
    themeBlock(`[data-theme="${theme.id}"]`, theme, tokens)
  );
  return `/* ${HEADER} */\n@theme {\n${contractDeclarations(tokens, values)}\n}\n\n${blocks.join("\n\n")}\n\n${glassBlock(tokens)}\n`;
}

export function tokensCss(tokens = loadTokens()) {
  const values = themeValues(defaultTheme(tokens), tokens);
  const blocks = tokens.themes
    .filter(({ id }) => id !== DEFAULT_THEME)
    .map((theme) => themeBlock(`[data-theme="${theme.id}"]`, theme, tokens));
  const root = `:root,\n[data-theme="${DEFAULT_THEME}"] {\n  color-scheme: dark;\n${contractDeclarations(tokens, values)}\n}`;
  return `/* ${HEADER} */\n${root}\n\n${blocks.join("\n\n")}\n\n${glassBlock(tokens)}\n`;
}

export function themesJson(tokens = loadTokens()) {
  const list = tokens.themes.map(({ id, name, mode, group, source, licence }) => ({
    id,
    name,
    mode,
    group,
    source,
    licence
  }));
  return `${JSON.stringify(list, null, 2)}\n`;
}

export function doopJson(tokens = loadTokens()) {
  const values = themeValues(defaultTheme(tokens), tokens);
  const list = [
    ...tokens.semantic.flatMap(({ tokens: group }) =>
      group.map(({ name, description }) => ({
        name: `--color-${name}`,
        value: css(values[name]),
        description
      }))
    ),
    ...tokens.fixed.flatMap(({ tokens: group }) =>
      group.map((t) => ({
        name: `--color-${t.name}`,
        value: css(t.value ?? t.dark),
        description: t.description
      }))
    )
  ].map(({ name, value, description }) => ({ name, type: "color", value, description }));
  return `${JSON.stringify(list, null, 2)}\n`;
}

/** Each generated file, by its path, with the text it should hold. */
export function outputs(tokens = loadTokens()) {
  return {
    [join(tokensDir, "theme.css")]: themeCss(tokens),
    [join(tokensDir, "tokens.css")]: tokensCss(tokens),
    [join(tokensDir, "themes.json")]: themesJson(tokens),
    [join(tokensDir, "doop.json")]: doopJson(tokens)
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const tokens = loadTokens();
  for (const [path, text] of Object.entries(outputs(tokens))) {
    writeFileSync(path, text);
    console.log(`Wrote ${path}`);
  }
}
