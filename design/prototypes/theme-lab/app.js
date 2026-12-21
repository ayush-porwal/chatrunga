import { Chessground } from "./vendor/chessground/chessground.min.js";
import { FAMILIES, TOKENS } from "./themes.js";
import { PIECE_SETS } from "./pieces/sets.js";
import { MARKS, markDisc } from "./marks.js";
import { BOARD_THEMES, boardTheme, paintBoard } from "./boards.js";
import { createDecisions } from "./decisions.js";
import { createPreview, fillScreenPicker, probeScreens, screenUrl } from "../shell/app-preview.js";
import { mountContrastPanel } from "../shell/contrast-panel.js";

/* ------------------------------------------------------------------ data */

const MODES = ["dark", "light"];
/**
 * Colour names a theme may set: the app's tokens plus any extra a built-in theme defines
 * (Ashwamat's side-black-fg), so the Apply check accepts whatever Copy produces.
 */
const TOKEN_KEYS = new Set([
  ...TOKENS.map((t) => t.key),
  ...FAMILIES.flatMap((f) => MODES.flatMap((m) => Object.keys(f[m] ?? {})))
]);
const RAMP = ["accent", "accent-strong", "accent-soft", "accent-fg"];

/** Tarrasch Defence, then the Greek gift. Ply = index + 1. */
const GAME = [
  ["d4", "book"], ["d5", "book"], ["c4", "book"], ["e6", "book"], ["Nc3", "book"], ["c5", "book"],
  ["cxd5", "book"], ["exd5", "book"], ["Nf3", "book"], ["Nc6", "book"], ["e3", "good"], ["Nf6", "good"],
  ["Bd3", "excellent"], ["cxd4", "inaccuracy"], ["exd4", "best"], ["Be7", "good"], ["O-O", "good"],
  ["O-O", "good"], ["Be3", "excellent"], ["Be6", "mistake"], ["Bxh7+", "brilliant"], ["Kxh7", "good"],
  ["Ng5+", "great"], ["Kg8", "best"], ["Qh5", "good"], ["Bxg5", "good"], ["Bxg5", "good"],
  ["Qd6", "inaccuracy"], ["Bxf6", "best"], ["gxf6", "blunder"], ["Qg4+", "best"], ["Kh8", "good"],
  ["Qh4", "miss"]
];
const EVALS = [0.2, 0.3, 0.3, 0.35, 0.4, 0.35, 0.5, 0.45, 0.5, 0.4, 0.4, 0.3, 0.3, 0.4, 0.7, 0.6, 0.6, 0.5,
  0.5, 0.4, 1.4, 1.6, 1.6, 1.7, 1.7, 1.8, 1.9, 1.9, 3.1, 3.0, 7.5, 7.4, 7.6, 2.9];

const sq = (s) => `<span class="square-ref" data-sq="${s}">${s}</span>`;
const mv = (s) => `<span class="move-link">${s}</span>`;

const STATES = {
  a: {
    ply: 20,
    eval: 1.4,
    board: {
      fen: "r2q1rk1/pp2bppp/2n1bn2/3p4/3P4/2NBBN2/PP3PPP/R2Q1RK1 w - - 4 11",
      turnColor: "white",
      lastMove: ["c8", "e6"],
      check: false,
      movable: { color: "white", dests: new Map([["f3", ["e5", "g5", "h4", "d2", "e1"]]]) },
      drawable: {
        autoShapes: [
          { orig: "d3", dest: "h7", brush: "red" },
          { orig: "f3", dest: "g5", brush: "green" },
          { orig: "d1", dest: "h5", brush: "blue" },
          { orig: "h7", brush: "red" },
          { orig: "g5", brush: "green" }
        ]
      }
    },
    select: "f3",
    markSquare: "e6",
    mark: "mistake",
    heading: { num: "10…", san: "Be6?", label: "Mistake" },
    title: "The bishop leaves h7 to fend for itself",
    body: `${mv("Be6")} develops, but it takes the last defender away from the kingside. The pawn on ${sq("h7")} now has only the king behind it, and the knight on ${sq("f3")} can jump to ${sq("g5")} with check after ${mv("Bxh7+")}. Keeping an eye on ${sq("g5")} with ${mv("Bg4")} was the calmer way.`,
    facts: [["Played", "Be6", "move"], ["Best", "Bg4", "best"], ["Eval", "+1.4", "mono"], ["Loss", "92cp", "mono"]],
    footnote: "Players around 1500 choose Be6 here 41% of the time (Maia 3 estimate)."
  },
  b: {
    ply: 21,
    eval: 1.6,
    board: {
      fen: "r2q1rk1/pp2bppB/2n1bn2/3p4/3P4/2N1BN2/PP3PPP/R2Q1RK1 b - - 0 11",
      turnColor: "black",
      lastMove: ["d3", "h7"],
      check: true,
      movable: { color: "black", dests: new Map([["g8", ["h7", "h8"]]]) },
      drawable: {
        autoShapes: [
          { orig: "f3", dest: "g5", brush: "green" },
          { orig: "d1", dest: "h5", brush: "green" },
          { orig: "f6", brush: "yellow" }
        ]
      }
    },
    select: null,
    markSquare: "h7",
    mark: "brilliant",
    heading: { num: "11.", san: "Bxh7+!!", label: "Brilliant" },
    title: "The Greek gift, played for real",
    body: `White gives the bishop on ${sq("h7")} to drag the king into the open. After ${mv("Kxh7")} the knight lands on ${sq("g5")} with check and the queen swings to ${sq("h5")}; the knight on ${sq("f6")} is the only piece that can help, and it is already busy.`,
    facts: [["Played", "Bxh7+", "best"], ["Best", "Bxh7+", "best"], ["Eval", "+1.6", "mono"], ["Loss", "0cp", "mono"]],
    footnote: "Strong engine choice: lower-rated Maia models rarely play it."
  }
};

/* ------------------------------------------------------------------ persistence */

const STORE_KEY = "theme-lab:v2";
/** v1 stored one preset per mode ("Paper" was the light one); read once to carry choices over. */
const OLD_STORE_KEY = "theme-lab:v1";
/** Lab toggles: each pref's choices, first is the default. Type and density apply as data-* attributes; view picks the page. */
const TYPE_PREFS = {
  density: ["compact", "comfortable"],
  radius: ["6", "8"],
  view: ["app", "review", "decisions"]
};
/**
 * Font candidates for the Type pickers; the first of each list is the default. `features` is the
 * identifier feature set (Inter's disambiguation set); `weight` is the heading weight that suits it.
 */
const FONTS = {
  display: [
    { id: "same", label: "Same as interface" },
    { id: "satoshi", label: "Satoshi", stack: '"Satoshi"', weight: 900 },
    { id: "general-sans", label: "General Sans", stack: '"General Sans"', weight: 700 },
    { id: "cabinet", label: "Cabinet Grotesk", stack: '"Cabinet Grotesk"', weight: 800 },
    { id: "clash", label: "Clash Display", stack: '"Clash Display"', weight: 600 },
    { id: "switzer", label: "Switzer", stack: '"Switzer"', weight: 700 },
    { id: "geist", label: "Geist", stack: '"Geist"', weight: 700 },
    { id: "inter", label: "Inter", stack: '"Inter"', weight: 700 },
    { id: "space-grotesk", label: "Space Grotesk", stack: '"Space Grotesk"', weight: 700 },
    { id: "albert", label: "Albert Sans", stack: '"Albert Sans"', weight: 800 }
  ],
  sans: [
    { id: "geist", label: "Geist", stack: '"Geist"' },
    { id: "inter", label: "Inter", stack: '"Inter"', features: '"ss02"' },
    { id: "satoshi", label: "Satoshi", stack: '"Satoshi"' },
    { id: "general-sans", label: "General Sans", stack: '"General Sans"' },
    { id: "switzer", label: "Switzer", stack: '"Switzer"' },
    { id: "albert", label: "Albert Sans", stack: '"Albert Sans"' },
    { id: "instrument", label: "Instrument Sans", stack: '"Instrument Sans"' },
    { id: "ibm-plex", label: "IBM Plex Sans", stack: '"IBM Plex Sans"' },
    { id: "dm-sans", label: "DM Sans", stack: '"DM Sans"' },
    { id: "manrope", label: "Manrope", stack: '"Manrope"' },
    { id: "system", label: "System font", stack: "" }
  ],
  mono: [
    { id: "geist", label: "Geist Mono", stack: '"Geist Mono"' },
    { id: "jetbrains", label: "JetBrains Mono", stack: '"JetBrains Mono"' },
    { id: "ibm-plex", label: "IBM Plex Mono", stack: '"IBM Plex Mono"' },
    { id: "dm-mono", label: "DM Mono", stack: '"DM Mono"' },
    { id: "system", label: "System mono", stack: "" }
  ]
};

/** Stylesheets for the font picks (the same faces index.html loads), so app screens can load them too. */
const GOOGLE = "https://fonts.googleapis.com/css2?display=swap&family=";
const FONTSHARE = "https://api.fontshare.com/v2/css?display=swap&f[]=";
const FONT_CSS = {
  Inter: `${GOOGLE}Inter:ital,opsz,wght@0,14..32,400..900;1,14..32,400..600`,
  Geist: `${GOOGLE}Geist:wght@400..900`,
  "Geist Mono": `${GOOGLE}Geist+Mono:wght@400..600`,
  "JetBrains Mono": `${GOOGLE}JetBrains+Mono:wght@400..600`,
  "Albert Sans": `${GOOGLE}Albert+Sans:wght@400..900`,
  "IBM Plex Sans": `${GOOGLE}IBM+Plex+Sans:wght@400;500;600;700`,
  "IBM Plex Mono": `${GOOGLE}IBM+Plex+Mono:wght@400;500;600`,
  "DM Sans": `${GOOGLE}DM+Sans:opsz,wght@9..40,400..900`,
  "DM Mono": `${GOOGLE}DM+Mono:wght@400;500`,
  Manrope: `${GOOGLE}Manrope:wght@400..800`,
  "Space Grotesk": `${GOOGLE}Space+Grotesk:wght@400..700`,
  "Instrument Sans": `${GOOGLE}Instrument+Sans:wght@400..700`,
  Satoshi: `${FONTSHARE}satoshi@400,500,700,900`,
  "General Sans": `${FONTSHARE}general-sans@400,500,600,700`,
  "Cabinet Grotesk": `${FONTSHARE}cabinet-grotesk@400,500,700,800,900`,
  Switzer: `${FONTSHARE}switzer@400,500,600,700,900`,
  "Clash Display": `${FONTSHARE}clash-display@500,600,700`
};
/** What the app is built with today; Reset to app defaults returns the lab here. */
const APP_DEFAULTS = { family: "Ashwamat", mode: "dark", board: "brown", pieces: "staunty" };

function readStored(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function savePrefs() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable: choices last for this page only */
  }
}

/* ------------------------------------------------------------------ the app's copy (shell/theme-bridge.js reads it) */

const SNAPSHOT_KEY = "ashwamat:theme";

/**
 * The shell's colour names the theme families don't have, made from the ones they do, so a family
 * colours every screen. Each follows its source (brand changes included); Ashwamat Dark gives the
 * shell's own values.
 */
function shellColors(c, mode) {
  const dark = mode === "dark";
  const P = (k) => parseOklch(c[k] ?? "");
  const acc = P("accent");
  const strong = P("accent-strong");
  const soft = P("accent-soft");
  const canvas = P("canvas");
  const fg = P("fg");
  const danger = P("danger");
  const goodH = P("mark-good")?.H ?? 160;
  const mix = (a, b, pct) => `color-mix(in oklch, ${a} ${pct}%, ${b})`;
  const lineL = acc && canvas ? (acc.L + canvas.L) / 2 : null;
  const out = { ...c };
  out["accent-solid"] = c["accent-strong"];
  out["accent-solid-hover"] = strong ? fmt(strong.L + (dark ? 0.05 : -0.05), strong.C * 0.82, strong.H) : mix(c["accent-strong"], c.fg, 85);
  out["accent-soft-hover"] = soft ? fmt(soft.L + (dark ? 0.04 : -0.04), soft.C * 1.24, soft.H) : mix(c["accent-soft"], c.accent, 85);
  out["accent-line"] = lineL != null ? fmt(lineL, acc.C * 0.97, acc.H) : mix(c.accent, c.canvas, 50);
  out["solid-fg"] =
    strong && canvas && fg ? (Math.abs(canvas.L - strong.L) >= Math.abs(fg.L - strong.L) ? c.canvas : c.fg) : (c["mark-fg"] ?? c.canvas);
  // light: 0.38 keeps 4.5:1 on success-soft as well as on the canvas
  out.success = fmt(dark ? 0.81 : 0.38, dark ? 0.105 : 0.12, goodH);
  out["success-soft"] = soft ? fmt(soft.L, soft.C, goodH) : mix(out.success, c.canvas, 18);
  out["success-line"] = lineL != null ? fmt(lineL, acc.C * 0.97, goodH) : mix(out.success, c.canvas, 50);
  out["danger-line"] = lineL != null && danger ? fmt(lineL, acc.C * 0.97, danger.H) : mix(c.danger, c.canvas, 50);
  out["danger-solid"] = c["mark-blunder"] ?? c.danger;
  return out;
}

function snapshot() {
  const family = activeFamily();
  const mode = activeMode(family);
  const pick = (k) => FONTS[k].find((f) => f.id === prefs.fonts[k]) ?? FONTS[k][0];
  const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';
  const stack = (font, fallback) => (font.stack ? `${font.stack}, ${fallback}` : fallback);
  const sans = pick("sans");
  const mono = pick("mono");
  const display = pick("display");
  const css = [sans, mono, display].map((f) => FONT_CSS[f.stack?.replaceAll('"', "")]).filter(Boolean);
  const board = boardTheme(prefs.board);
  return {
    v: 1,
    family: family.name,
    mode,
    colors: shellColors(effectiveColors(family[mode]), mode),
    fonts: {
      sans: stack(sans, SANS),
      mono: stack(mono, MONO),
      display: display.stack ? stack(display, SANS) : stack(sans, SANS),
      displayWeight: display.weight ?? 600,
      features: sans.features ?? "normal",
      css: [...new Set(css)]
    },
    density: prefs.density,
    radius: prefs.radius,
    board: { light: board.light, dark: board.dark, at: prefs.boardAt },
    pieces: prefs.pieces
  };
}

const appFollows = () => {
  try {
    return localStorage.getItem(SNAPSHOT_KEY) != null;
  } catch {
    return false;
  }
};

function renderAppStatus() {
  const on = appFollows();
  $("appStatus").textContent = on
    ? "App screens use these choices."
    : "App screens show their built-in look. Change any control to use your choices there.";
  $("appReset").disabled = !on;
}

/** Save, and hand the result to the app screens. Only the user's own changes call this. */
function commit() {
  savePrefs();
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot()));
  } catch {
    /* storage unavailable: the app keeps its own look */
  }
  renderAppStatus();
  contrast?.changed();
}

/** Forget the app's copy, and put the lab back where the app is. */
function resetToApp() {
  try {
    localStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    /* nothing to clear */
  }
  const keep = { view: prefs.view, screen: prefs.screen, state: prefs.state, advancedOpen: prefs.advancedOpen, custom: prefs.custom };
  Object.assign(prefs, sanitizePrefs({ ...keep, screen: prefs.screen }), keep);
  savePrefs();
  fillThemeSelect();
  for (const [k] of Object.entries(FONTS)) document.querySelector(`select[data-font="${k}"]`).value = prefs.fonts[k];
  $("boardSelect").value = prefs.board;
  $("pieceSelect").value = prefs.pieces;
  $("sysAccent").checked = false;
  applyTypePrefs();
  applyTheme();
  applyBoardTheme();
  applyPieceSet();
  renderAppStatus();
  contrast?.changed();
}

function migrateV1(old) {
  if (!old || typeof old !== "object") return null;
  const presets = {
    "Chaturanga (current)": ["Current", "dark"],
    "Warm draft": ["Warm", "dark"],
    Paper: ["Warm", "light"],
    Midnight: ["Midnight", "dark"]
  };
  const [family, mode] = presets[old.theme] ?? [];
  const brand = old.hueOn && old.hue != null ? { hue: old.hue, chroma: old.chroma } : null;
  return { family, mode, board: old.board, pieces: old.pieces, state: old.state, sysAccent: old.sysAccent, brand };
}

const clampTo = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Stored prefs are untrusted (older versions, hand edits): keep only values that still make sense. */
function sanitizePrefs(raw) {
  const p = {
    ...APP_DEFAULTS,
    screen: "home",
    boardAt: 0,
    state: "a",
    brand: null,
    sysAccent: false,
    custom: null,
    advancedOpen: false,
    ...Object.fromEntries(Object.entries(TYPE_PREFS).map(([k, choices]) => [k, choices[0]])),
    fonts: Object.fromEntries(Object.entries(FONTS).map(([k, list]) => [k, list[0].id]))
  };
  if (!raw || typeof raw !== "object") return p;
  for (const [k, choices] of Object.entries(TYPE_PREFS)) if (choices.includes(raw[k])) p[k] = raw[k];
  for (const [k, list] of Object.entries(FONTS)) {
    const id = raw.fonts?.[k];
    if (list.some((f) => f.id === id)) p.fonts[k] = id;
  }
  const custom = raw.custom ? checkFamily(raw.custom) : null;
  if (custom && !custom.errors.length) p.custom = custom.family;
  const names = [...FAMILIES, ...(p.custom ? [p.custom] : [])].map((f) => f.name);
  if (names.includes(raw.family)) p.family = raw.family;
  if (MODES.includes(raw.mode)) p.mode = raw.mode;
  if (BOARD_THEMES.some((b) => b.id === raw.board)) p.board = raw.board;
  if (PIECE_SETS.some((s) => s.id === raw.pieces)) p.pieces = raw.pieces;
  if (Object.hasOwn(STATES, raw.state ?? "")) p.state = raw.state;
  const { hue, chroma } = raw.brand ?? {};
  if (Number.isFinite(hue) && Number.isFinite(chroma)) p.brand = { hue: clampTo(hue, 0, 360), chroma: clampTo(chroma, 0, 0.3) };
  p.sysAccent = raw.sysAccent === true;
  p.advancedOpen = raw.advancedOpen === true;
  if (typeof raw.screen === "string" && /^[a-z]{1,24}$/.test(raw.screen)) p.screen = raw.screen;
  // Saved before the app screens existed here: show them once; the view picked after that sticks.
  else p.view = "app";
  if (Number.isFinite(raw.boardAt)) p.boardAt = raw.boardAt;
  return p;
}

/* ------------------------------------------------------------------ OKLCH helpers */

const OKLCH_RE = /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+%?))?\s*\)$/i;
function parseOklch(value) {
  const m = OKLCH_RE.exec(String(value).trim());
  if (!m) return null;
  const L = m[1].endsWith("%") ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
  return { L, C: parseFloat(m[2]), H: parseFloat(m[3]), a: m[4] ?? null };
}
const fmt = (L, C, H) => `oklch(${+L.toFixed(4)} ${+C.toFixed(4)} ${+H.toFixed(2)})`;
/** Short form for people: oklch(0.73 0.106 132). */
const fmtShort = ({ L, C, H }) => `oklch(${+L.toFixed(2)} ${+C.toFixed(3)} ${Math.round(H)})`;
const isOklch = (v) => typeof v === "string" && /^oklch\(/i.test(v.trim()) && CSS.supports("color", v);

const supportsAccentColor = typeof CSS !== "undefined" && CSS.supports("color", "AccentColor");
const supportsRelative = typeof CSS !== "undefined" && CSS.supports("color", "oklch(from red l c h)");
const sysAccentWorks = supportsAccentColor && supportsRelative;

/* ------------------------------------------------------------------ theme families */

/**
 * Validate a family ({ name, description, dark, light }) or the older single-mode shape
 * ({ name, mode, colors }). Missing tokens are filled from the first built-in family with that mode.
 */
function checkFamily(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["The theme must be a JSON object."] };
  const errors = [];
  const missing = [];
  if (typeof raw.name !== "string" || !raw.name.trim()) errors.push('"name" must be some text.');
  const modes = "colors" in raw && MODES.includes(raw.mode) ? { [raw.mode]: raw.colors } : raw;
  const family = {
    name: String(raw.name ?? "").trim(),
    description: typeof raw.description === "string" && raw.description.trim() ? raw.description.trim() : "A theme pasted as JSON.",
    dark: null,
    light: null
  };
  for (const mode of MODES) {
    const colors = modes[mode];
    if (colors == null) continue;
    if (typeof colors !== "object" || Array.isArray(colors)) {
      errors.push(`"${mode}" must be an object of colours, or null.`);
      continue;
    }
    const unknown = Object.keys(colors).filter((k) => !TOKEN_KEYS.has(k));
    if (unknown.length) errors.push(`${mode}: unknown colour names: ${unknown.join(", ")}`);
    const picked = {};
    for (const [k, v] of Object.entries(colors)) {
      if (!TOKEN_KEYS.has(k)) continue;
      if (isOklch(v)) picked[k] = v.trim();
      else errors.push(`${mode} › ${k}: "${v}" is not a valid oklch(…) colour.`);
    }
    const fallback = FAMILIES.find((f) => f[mode]);
    const gaps = TOKENS.filter((t) => !(t.key in picked));
    if (gaps.length) missing.push(`${gaps.length} ${mode} colour(s) taken from ${fallback.name}`);
    family[mode] = { ...fallback[mode], ...picked };
  }
  if (!family.dark && !family.light) errors.push('Give at least one of "dark" or "light".');
  return { errors, missing, family };
}

const allFamilies = () => (prefs.custom ? [...FAMILIES, prefs.custom] : FAMILIES);
const activeFamily = () => allFamilies().find((f) => f.name === prefs.family) ?? FAMILIES[0];
/** The mode shown: the one picked if this family has it, otherwise the one it has. */
const activeMode = (family = activeFamily()) => (family[prefs.mode] ? prefs.mode : MODES.find((m) => family[m]));
const themeColors = () => activeFamily()[activeMode()];
/** The Decisions view is always drawn in Fable's family (design/colour-system.md), in the mode picked. */
const DECISION_FAMILY = FAMILIES.find((f) => f.name === "Ashwamat");
const decisionMode = () => (DECISION_FAMILY[prefs.mode] ? prefs.mode : "dark");
const decisionsOn = () => prefs.view === "decisions";

/** The colours actually shown: the theme, then the brand change (sliders or system accent). */
function effectiveColors(base) {
  const colors = { ...base };
  const ramp = Object.fromEntries(RAMP.map((k) => [k, parseOklch(base[k])]));
  if (!ramp.accent) return colors;
  const ratio = (k) => (ramp.accent.C ? ramp[k].C / ramp.accent.C : 1);
  for (const k of RAMP) {
    if (!ramp[k]) continue;
    if (prefs.sysAccent && sysAccentWorks) {
      colors[k] = `oklch(from AccentColor ${+ramp[k].L.toFixed(4)} calc(c * ${+ratio(k).toFixed(3)}) h)`;
    } else if (prefs.brand) {
      colors[k] = fmt(ramp[k].L, prefs.brand.chroma * ratio(k), prefs.brand.hue);
    }
  }
  return colors;
}

const brandEdited = () => (prefs.sysAccent && sysAccentWorks) || prefs.brand != null;

let shown = {};

function applyTheme() {
  const family = activeFamily();
  const mode = activeMode(family);
  shown = effectiveColors(family[mode]);
  const root = document.documentElement;
  root.style.removeProperty("--color-side-black-fg"); // only some themes define it
  for (const [key, value] of Object.entries(shown)) root.style.setProperty(`--color-${key}`, value);
  root.dataset.mode = mode;
  root.style.colorScheme = mode;
  $("themeSelect").value = family.name;
  $("themeDesc").textContent = family.description;
  if (decisionsOn()) renderModeSwitch(DECISION_FAMILY, decisionMode());
  else renderModeSwitch(family, mode);
  decisions?.setTheme(decisionMode(), DECISION_FAMILY[decisionMode()]);
  renderBrand();
  renderColours();
  renderJson();
}

/* ------------------------------------------------------------------ DOM helpers */

const $ = (id) => document.getElementById(id);
const option = (value, label) => Object.assign(document.createElement("option"), { value, textContent: label });

/* ------------------------------------------------------------------ board */

const boardEl = $("board");
let cg;
let decisions;

function applyBoardTheme() {
  paintBoard(boardEl, boardTheme(prefs.board));
}

function applyPieceSet() {
  for (const c of [...boardEl.classList]) if (c.startsWith("piece-set-")) boardEl.classList.remove(c);
  boardEl.classList.add(`piece-set-${prefs.pieces}`);
  decisions?.setPieces(prefs.pieces);
}

/** Review screen or Decisions: one shows in the stage; the mode switch follows the shown page's family. */
function applyView() {
  const on = decisionsOn();
  const app = prefs.view === "app";
  document.querySelector(".app").hidden = on || app;
  $("decisions").hidden = !on;
  $("viewNote").hidden = !on;
  $("appPick").hidden = !app;
  history.replaceState(null, "", on ? "#decisions" : location.pathname + location.search);
  applyTheme();
  if (app) preview.show(prefs.screen);
  else preview.hide();
  if (on) {
    decisions.show();
  } else if (!app) {
    sizeBoard();
    cg.redrawAll();
    applyBoardTheme();
  }
}

/** Board size in whole squares that fits the column (players above and below, eval bar beside). */
function sizeBoard() {
  const col = $("boardCol").getBoundingClientRect();
  const evalbar = 22 + 8; // --evalbar-w plus its gap to the board
  const fit = Math.min(col.height - 2 * 36 - 2 * 8, col.width - 2 * evalbar);
  const size = Math.max(240, Math.floor(fit / 8) * 8);
  document.documentElement.style.setProperty("--board", `${size}px`);
}

function showState() {
  const state = STATES[prefs.state] ?? STATES.a;
  cg.set({
    ...state.board,
    selected: undefined,
    highlight: { lastMove: true, check: true, custom: new Map() },
    drawable: { ...state.board.drawable, shapes: [] }
  });
  cg.selectSquare(null);
  if (state.select) cg.selectSquare(state.select);
  renderBoardMark(state);
  renderEval(state);
  renderCommentary(state);
  renderMoves(state);
  renderChart(state);
  $("plyLabel").textContent = `${state.ply} / ${GAME.length}`;
}

function renderBoardMark(state) {
  const file = state.markSquare.charCodeAt(0) - 97;
  const rank = Number(state.markSquare[1]) - 1;
  $("markLayer").innerHTML =
    `<div class="sq" style="left:${file * 12.5}%;top:${(7 - rank) * 12.5}%">${markDisc(state.mark, "board-mark")}</div>`;
}

function renderEval(state) {
  const share = 50 + 50 * Math.tanh(state.eval / 4);
  $("evalFill").style.height = `${share}%`;
  // No sign: the label sits at the leading side's end, and "+1.4" would not fit the bar at 11 px.
  $("evalLabel").textContent = state.eval.toFixed(1);
}

/* ------------------------------------------------------------------ review panel */

function renderCommentary(state) {
  const tone = state.mark;
  $("commentary").innerHTML = `
    <header>
      ${markDisc(tone, "mark-disc lg")}
      <h2><span class="num mono">${state.heading.num}</span>${state.heading.san}</h2>
      <span class="badge" style="background:color-mix(in oklch,var(--color-mark-${tone}) 18%,transparent);color:var(--color-mark-${tone})">${state.heading.label}</span>
      <span class="model"><svg class="ic ic-sm"><use href="#i-bot"/></svg>claude-sonnet-4.6</span>
    </header>
    <h3>${state.title}</h3>
    <p>${state.body}</p>
    <div class="footnote">${state.footnote}</div>
    <div class="facts">${state.facts
      .map(([k, v, kind]) => `<div><span class="eyebrow">${k}</span><b class="${kind}">${v}</b></div>`)
      .join("")}</div>`;
}

function renderMoves(state) {
  let html = "";
  for (let i = 0; i < GAME.length; i += 2) {
    html += `<span class="n mono">${i / 2 + 1}.</span>`;
    for (const j of [i, i + 1]) {
      const move = GAME[j];
      if (!move) {
        html += "<span></span>";
        continue;
      }
      const [san, mark] = move;
      const current = j + 1 === state.ply ? " is-current" : "";
      const disc = mark === "book" || mark === "good" ? "" : markDisc(mark);
      html += `<span class="mv${current}"><span class="san ${mark === "book" ? "book" : ""}">${san}</span>${disc}</span>`;
    }
  }
  $("moves").innerHTML = html;
}

function renderChart(state) {
  const W = 360;
  const H = 132;
  const left = 28;
  const right = 6;
  const top = 6;
  const bottom = 18;
  const n = EVALS.length - 1;
  const x = (p) => left + (p / n) * (W - left - right);
  const clamp = (e) => Math.max(-10, Math.min(10, e));
  const y = (e) => top + ((10 - clamp(e)) / 20) * (H - top - bottom);
  const line = EVALS.map((e, p) => `${p ? "L" : "M"}${x(p).toFixed(1)} ${y(e).toFixed(1)}`).join("");
  const base = H - bottom;
  const area = `${line}L${x(n)} ${base}L${x(0)} ${base}Z`;
  const ticks = [0, 9, 18, 27, n];
  const dots = GAME.map(([, mark], i) => {
    if (["book", "good", "best", "excellent"].includes(mark)) return "";
    const p = i + 1;
    return `<circle cx="${x(p)}" cy="${y(EVALS[p])}" r="3.6" fill="var(--color-mark-${mark})" stroke="var(--color-canvas)" stroke-width="1.2"/>`;
  }).join("");
  const cx = x(state.ply);
  const cy = y(EVALS[state.ply]);
  $("chart").innerHTML = `
    <rect x="${left}" y="${top}" width="${W - left - right}" height="${base - top}" fill="var(--color-eval-black)" rx="2"/>
    <path d="${area}" fill="var(--color-eval-white)"/>
    <line x1="${left}" x2="${W - right}" y1="${y(0)}" y2="${y(0)}" stroke="var(--color-fg-subtle)" stroke-dasharray="2 3" stroke-width="0.8"/>
    <text x="${left - 4}" y="${top + 8}" text-anchor="end">+10</text>
    <text x="${left - 4}" y="${y(0) + 4}" text-anchor="end">0</text>
    <text x="${left - 4}" y="${base}" text-anchor="end">−10</text>
    ${ticks.map((t) => `<text x="${x(t)}" y="${H - 3}" text-anchor="middle">${t}</text>`).join("")}
    ${dots}
    <line x1="${cx}" x2="${cx}" y1="${top}" y2="${base}" stroke="var(--color-accent)" stroke-dasharray="3 3" stroke-width="1.2"/>
    <circle cx="${cx}" cy="${cy}" r="5" fill="var(--color-accent)" stroke="var(--color-fg)" stroke-width="1.5"/>`;
}

function renderLegend() {
  $("markLegend").innerHTML = MARKS.map(({ kind, label, glyph }) => {
    const fill = kind === "best" ? "var(--color-accent-strong)" : `var(--color-mark-${kind})`;
    const gap = kind === "best" ? " gap" : "";
    const title = kind === "best" ? "No mark-best token in the app: drawn on accent-strong" : `--color-mark-${kind}`;
    return `<div class="item${gap}" title="${title}">${markDisc(kind)}${label}<span class="chip" style="background:${fill}">${glyph || "&nbsp;"}</span></div>`;
  }).join("");
}


/* ------------------------------------------------------------------ lab controls */

/** Brand candidates (hue only): each is drawn at the theme's own brand lightness and intensity. */
const BRAND_SWATCHES = [
  { name: "Sage", hue: 132, note: "the current app brand" },
  { name: "Teal", hue: 195 },
  { name: "Indigo", hue: 277, note: "Ashwamat's brand" },
  { name: "Gold", hue: 85, note: "amber-gold" },
  { name: "Coral", hue: 35 },
  { name: "Magenta", hue: 340 }
];

/** The Colours section: every token, grouped and named for people. */
const COLOUR_GROUPS = [
  {
    title: "Backgrounds",
    items: [
      ["chrome", "Window frame"],
      ["canvas", "Page"],
      ["surface", "Cards"],
      ["surface-sunken", "Inputs and wells"],
      ["surface-raised", "Menus and pop-ups"],
      ["control", "Buttons"],
      ["control-hover", "Button hover"]
    ]
  },
  {
    title: "Text",
    items: [
      ["fg", "Main text"],
      ["fg-secondary", "Body text"],
      ["fg-muted", "Muted text"],
      ["fg-subtle", "Faint text"]
    ]
  },
  {
    title: "Lines",
    items: [
      ["line-subtle", "Faint line"],
      ["line", "Line"],
      ["line-strong", "Strong line"]
    ]
  },
  {
    title: "Brand",
    items: [
      ["accent", "Brand"],
      ["accent-strong", "Brand, solid"],
      ["accent-soft", "Brand, tint"],
      ["accent-fg", "Text on tint"]
    ]
  },
  {
    title: "Status",
    items: [
      ["info", "Info"],
      ["info-soft", "Info tint"],
      ["warn", "Warning"],
      ["warn-soft", "Warning tint"],
      ["caution", "Caution"],
      ["danger", "Error"],
      ["danger-soft", "Error tint"]
    ]
  },
  {
    title: "Chess",
    items: [
      ["mark-brilliant", "Brilliant"],
      ["mark-great", "Great"],
      ["mark-excellent", "Excellent"],
      ["mark-good", "Good"],
      ["mark-book", "Book"],
      ["mark-book-text", "Book move text"],
      ["mark-inaccuracy", "Inaccuracy"],
      ["mark-mistake", "Mistake"],
      ["mark-blunder", "Blunder"],
      ["mark-miss", "Miss"],
      ["mark-fg", "Symbol on a mark"],
      ["eval-white", "Eval bar, White"],
      ["eval-black", "Eval bar, Black"],
      ["side-white", "Clock, White"],
      ["side-white-fg", "Clock text, White"],
      ["side-black", "Clock, Black"],
      ["piece-white", "White player dot"],
      ["piece-black", "Black player dot"],
      ["square-ref", "Named square"]
    ]
  },
  {
    title: "See-through window (macOS)",
    items: [
      ["chrome-glass", "Window frame"],
      ["control-glass", "Buttons"],
      ["control-hover-glass", "Button hover"],
      ["line-subtle-glass", "Faint line"],
      ["line-glass", "Line"],
      ["line-strong-glass", "Strong line"],
      ["danger-soft-glass", "Error tint"],
      ["fg-muted-glass", "Muted text"],
      ["fg-subtle-glass", "Faint text"]
    ]
  }
];
const TOKEN_INFO = new Map(TOKENS.map((t) => [t.key, t.description]));

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

let toastTimer = 0;
function toast(...parts) {
  const t = $("toast");
  t.replaceChildren(...parts);
  t.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("is-on"), 2200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function fillThemeSelect() {
  const group = (label, families) => {
    const el = Object.assign(document.createElement("optgroup"), { label });
    el.append(...families.map((f) => option(f.name, f.name)));
    return el;
  };
  $("themeSelect").replaceChildren(
    group("Chaturanga", FAMILIES.filter((f) => !f.group)),
    group("Community", FAMILIES.filter((f) => f.group === "Community")),
    ...(prefs.custom ? [option(prefs.custom.name, `${prefs.custom.name} (pasted)`)] : [])
  );
  $("themeSelect").value = activeFamily().name;
}

function renderModeSwitch(family, mode) {
  for (const button of document.querySelectorAll(".lab-seg [data-mode]")) {
    const m = button.dataset.mode;
    button.disabled = !family[m];
    button.setAttribute("aria-checked", String(m === mode));
  }
  const gap = MODES.find((m) => !family[m]);
  $("modeNote").hidden = !gap;
  $("modeNote").textContent = gap ? `No ${gap} version today.` : "";
}

const hueGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/** Hue and intensity shown on the sliders: the change, else the theme's own brand. */
function brandNow() {
  const own = parseOklch(themeColors().accent) ?? { L: 0.7, C: 0.1, H: 132 };
  return { own, hue: prefs.brand?.hue ?? own.H, chroma: prefs.brand?.chroma ?? own.C };
}

function renderBrand() {
  const { own, hue, chroma } = brandNow();
  const paused = prefs.sysAccent && sysAccentWorks;
  $("hue").value = hue;
  $("chroma").value = chroma;
  $("hueOut").textContent = Math.round(hue);
  $("chromaOut").textContent = Number(chroma).toFixed(3);
  // Tracks drawn at the theme's brand lightness so the slider shows what you'd get.
  const L = own.L.toFixed(3);
  const rainbow = [0, 60, 120, 180, 240, 300, 360].map((h) => `oklch(${L} ${Math.max(chroma, 0.09).toFixed(3)} ${h})`);
  $("hue").style.setProperty("--track", `linear-gradient(90deg, ${rainbow.join(", ")})`);
  $("chroma").style.setProperty("--track", `linear-gradient(90deg, oklch(${L} 0 ${hue}), oklch(${L} 0.3 ${hue}))`);

  $("brandSwatches").replaceChildren(
    ...BRAND_SWATCHES.map((s) => {
      const button = el(
        "button",
        {
          type: "button",
          title: `${s.name}${s.note ? ` (${s.note})` : ""}: hue ${s.hue}`,
          disabled: paused
        },
        el("span", { className: "dot" }),
        s.name
      );
      // A swatch within a few degrees of the theme's own brand IS the theme's brand: it shows and restores
      // the exact theme colours (picking Indigo at 275 on a 277 theme used to shift every accent shade).
      const isOwn = hueGap(own.H, s.hue) <= 4;
      button.firstChild.style.background = isOwn ? themeColors().accent : fmt(own.L, own.C, s.hue);
      button.setAttribute("aria-pressed", String(isOwn ? !prefs.brand : hueGap(hue, s.hue) <= 4 && prefs.brand != null));
      button.addEventListener("click", () => setBrand(isOwn ? null : { hue: s.hue, chroma: +own.C.toFixed(3) }));
      return button;
    })
  );

  for (const id of ["hue", "chroma"]) $(id).disabled = paused;
  $("brandSysNote").hidden = !paused;
  $("brandReset").disabled = !prefs.brand;
  $("brandChip").style.background = "var(--color-accent)";
  const accent = parseOklch(shown.accent);
  $("brandValue").textContent = paused ? "From your system" : accent ? fmtShort(accent) : shown.accent;
  $("brandTag").textContent = brandEdited() ? "Changed" : "Theme's own";
  $("brandTag").classList.toggle("is-edited", brandEdited());
}

/** Type and density live on data-* attributes; styles.css does the rest. */
function applyTypePrefs() {
  const root = document.documentElement;
  const pick = (k) => FONTS[k].find((f) => f.id === prefs.fonts[k]) ?? FONTS[k][0];
  const stack = (font, fallback) => (font.stack ? `${font.stack}, var(${fallback})` : `var(${fallback})`);
  const sans = pick("sans");
  const display = pick("display");
  root.style.setProperty("--font-sans", stack(sans, "--font-sans-fallback"));
  root.style.setProperty("--ident-features", sans.features ?? "normal");
  root.style.setProperty("--font-mono", stack(pick("mono"), "--font-mono-fallback"));
  root.style.setProperty("--font-display", display.stack ? stack(display, "--font-sans-fallback") : "var(--font-sans)");
  root.style.setProperty("--display-weight", String(display.weight ?? 600));
  for (const k of Object.keys(FONTS)) document.querySelector(`select[data-font="${k}"]`).value = pick(k).id;
  root.dataset.radius = prefs.radius;
  document.querySelector(".app").dataset.density = prefs.density;
  for (const button of document.querySelectorAll(".lab-seg[data-pref] [data-value]")) {
    const pref = button.parentElement.dataset.pref;
    button.setAttribute("aria-checked", String(button.dataset.value === prefs[pref]));
  }
}

function setBrand(brand) {
  prefs.brand = brand;
  applyTheme();
  commit();
}

function renderColours() {
  $("colourGroups").replaceChildren(
    ...COLOUR_GROUPS.map(({ title, items }) =>
      el(
        "div",
        { className: "colour-group" },
        el("h3", { textContent: title }),
        el(
          "div",
          { className: "colour-grid" },
          ...items.map(([key, label]) => {
            const value = shown[key];
            const chip = el("span", { className: "chip" }, el("i"));
            chip.firstChild.style.background = value;
            const button = el(
              "button",
              { type: "button", className: "colour", title: `${label}\n${TOKEN_INFO.get(key) ?? ""}\n--color-${key}: ${value}` },
              chip,
              el("span", { className: "name", textContent: label })
            );
            button.addEventListener("click", async () => {
              const ok = await copyText(value);
              toast(
                el("b", { textContent: ok ? `Copied ${label}: ` : `Couldn't copy ${label}: ` }),
                el("code", { textContent: value })
              );
            });
            return button;
          })
        )
      )
    )
  );
}

function renderJson() {
  const family = activeFamily();
  const json = {
    name: brandEdited() ? `${family.name} (brand edited)` : family.name,
    description: family.description
  };
  for (const mode of MODES) json[mode] = family[mode] ? effectiveColors(family[mode]) : null;
  if (document.activeElement !== $("themeJson")) $("themeJson").value = JSON.stringify(json, null, 2);
}

function applyJson() {
  const error = $("jsonError");
  error.hidden = true;
  $("jsonStatus").textContent = "";
  let raw;
  try {
    raw = JSON.parse($("themeJson").value);
  } catch (e) {
    error.textContent = `Not valid JSON: ${e.message}`;
    error.hidden = false;
    return;
  }
  const { errors, missing, family } = checkFamily(raw);
  if (errors.length) {
    error.textContent = errors.join("\n");
    error.hidden = false;
    return;
  }
  family.name = family.name.replace(/ \(brand edited\)$/, "");
  if (FAMILIES.some((f) => f.name === family.name)) family.name = `${family.name} (custom)`;
  prefs.custom = family;
  prefs.family = family.name;
  prefs.brand = null;
  commit();
  fillThemeSelect();
  applyTheme();
  $("jsonStatus").textContent = missing.length ? `Applied; ${missing.join(", ")}.` : "Applied.";
}

function wireLab() {
  fillThemeSelect();
  for (const [k, list] of Object.entries(FONTS)) {
    const select = document.querySelector(`select[data-font="${k}"]`);
    select.replaceChildren(...list.map((f) => option(f.id, f.label)));
    select.value = prefs.fonts[k];
    select.addEventListener("change", (e) => {
      prefs.fonts[k] = e.target.value;
      applyTypePrefs();
      commit();
    });
  }
  $("boardSelect").replaceChildren(...BOARD_THEMES.map((b) => option(b.id, b.label)));
  $("pieceSelect").replaceChildren(...PIECE_SETS.map((p) => option(p.id, p.label)));
  $("boardSelect").value = prefs.board;
  $("pieceSelect").value = prefs.pieces;
  $("stateSelect").value = prefs.state;
  $("advanced").open = prefs.advancedOpen;
  $("sysAccent").checked = prefs.sysAccent && sysAccentWorks;
  $("sysAccent").disabled = !sysAccentWorks;
  $("sysNote").textContent = !supportsAccentColor
    ? "This browser can't read the system accent colour (Safari and Firefox can; Chrome only behind a flag). The desktop app could read it through Electron instead."
    : !supportsRelative
      ? "This browser knows the system accent colour but can't build the brand shades from it."
      : "Only the colour comes from your system; this theme's light and dark steps stay.";

  $("themeSelect").addEventListener("change", (e) => {
    prefs.family = e.target.value;
    applyTheme();
    commit();
  });
  for (const button of document.querySelectorAll(".lab-seg [data-mode]")) {
    button.addEventListener("click", () => {
      prefs.mode = button.dataset.mode;
      applyTheme();
      commit();
    });
  }
  for (const button of document.querySelectorAll(".lab-seg[data-pref] [data-value]")) {
    button.addEventListener("click", () => {
      const pref = button.parentElement.dataset.pref;
      prefs[pref] = button.dataset.value;
      applyTypePrefs();
      if (pref === "view") {
        applyView();
        savePrefs();
      } else commit();
    });
  }
  const onSlide = () => setBrand({ hue: Number($("hue").value), chroma: Number($("chroma").value) });
  $("hue").addEventListener("input", onSlide);
  $("chroma").addEventListener("input", onSlide);
  $("brandReset").addEventListener("click", () => setBrand(null));
  $("boardSelect").addEventListener("change", (e) => {
    prefs.board = e.target.value;
    prefs.boardAt = Date.now();
    applyBoardTheme();
    commit();
  });
  $("pieceSelect").addEventListener("change", (e) => {
    prefs.pieces = e.target.value;
    applyPieceSet();
    commit();
  });
  $("stateSelect").addEventListener("change", (e) => {
    prefs.state = e.target.value;
    showState();
    savePrefs();
  });
  $("advanced").addEventListener("toggle", () => {
    prefs.advancedOpen = $("advanced").open;
    savePrefs();
  });
  $("sysAccent").addEventListener("change", (e) => {
    prefs.sysAccent = e.target.checked;
    applyTheme();
    commit();
  });
  $("jsonApply").addEventListener("click", applyJson);
  $("appReset").addEventListener("click", resetToApp);
  $("appScreen").addEventListener("change", (e) => {
    prefs.screen = e.target.value;
    $("appOpen").href = screenUrl(prefs.screen);
    preview.show(prefs.screen);
    savePrefs();
  });
  $("jsonCopy").addEventListener("click", async () => {
    if (await copyText($("themeJson").value)) {
      $("jsonStatus").textContent = "Copied.";
    } else {
      $("themeJson").select();
      $("jsonStatus").textContent = "Selected: press ⌘C to copy.";
    }
  });

  // Mock interactions: switches toggle, commentary squares light up on the board.
  for (const node of document.querySelectorAll("[data-toggle]")) {
    node.addEventListener("click", () => {
      const on = !node.classList.contains("is-on");
      node.classList.toggle("is-on", on);
      node.setAttribute("aria-checked", String(on));
    });
  }
  $("commentary").addEventListener("mouseover", (e) => {
    const ref = e.target.closest?.(".square-ref");
    if (ref) cg.set({ highlight: { custom: new Map([[ref.dataset.sq, "square-ref"]]) } });
  });
  $("commentary").addEventListener("mouseout", (e) => {
    if (e.target.closest?.(".square-ref")) cg.set({ highlight: { custom: new Map() } });
  });
}

/* ------------------------------------------------------------------ boot */

const prefs = sanitizePrefs(readStored(STORE_KEY) ?? migrateV1(readStored(OLD_STORE_KEY)));
/* The preview is the whole app: when it navigates (sidebar, links), the screen picker follows. */
const preview = createPreview(document.querySelector(".stage"), "App screen preview", (id) => {
  if (id === prefs.screen && $("appScreen").value === id) return;
  prefs.screen = id;
  $("appScreen").value = id;
  $("appOpen").href = screenUrl(id);
  savePrefs();
});
const screenList = await probeScreens();
prefs.screen = fillScreenPicker($("appScreen"), $("appOpen"), screenList, prefs.screen);
const contrast = mountContrastPanel($("contrastSec"), {
  preview,
  screens: () => screenList,
  isActive: () => prefs.view === "app",
  labelOf: (id) => screenList.find((x) => x.id === id)?.label ?? id
});
/* Hide controls: the preview takes the whole window. */
function foldLab(min) {
  document.body.classList.toggle("lab-min", min);
  $("labShow").hidden = !min;
  $("labHide").setAttribute("aria-expanded", String(!min));
  (min ? $("labShow") : $("labHide")).focus();
}
$("labHide").addEventListener("click", () => foldLab(true));
$("labShow").addEventListener("click", () => foldLab(false));
if (location.hash === "#decisions") prefs.view = "decisions";

applyTypePrefs();
sizeBoard();
applyPieceSet();
cg = Chessground(boardEl, {
  orientation: "white",
  coordinates: true,
  ranksPosition: "left",
  animation: { enabled: true, duration: 200 },
  highlight: { lastMove: true, check: true },
  movable: { free: false, showDests: true },
  draggable: { showGhost: true },
  drawable: { enabled: true, visible: true },
  events: { insert: () => requestAnimationFrame(applyBoardTheme) }
});
applyBoardTheme();
decisions = createDecisions($("decisions"), {
  Chessground,
  position: {
    fen: STATES.a.board.fen,
    lastMove: STATES.a.board.lastMove,
    dests: STATES.a.board.movable.dests,
    select: STATES.a.select
  },
  pieces: prefs.pieces,
  onFlip: (mode) => {
    prefs.mode = mode;
    applyTheme();
    commit();
  }
});
wireLab();
applyTheme();
renderAppStatus();
// The background lab or another tab may reset the app's copy.
window.addEventListener("storage", (e) => {
  if (e.key === SNAPSHOT_KEY || e.key === null) renderAppStatus();
});
renderLegend();
showState();
applyView();

let resizeFrame = 0;
window.addEventListener("resize", () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    if (decisionsOn()) return; // the Decisions boards fit themselves
    sizeBoard();
    cg.redrawAll();
    applyBoardTheme();
  });
});
