import { Chessground } from "../theme-lab/vendor/chessground/chessground.min.js";
import { FAMILIES } from "../theme-lab/themes.js";
import { PIECE_SETS } from "../theme-lab/pieces/sets.js";
import { hexToRgb, mixRgb, oklchToRgb, parseColor, resolveAccentColor, rgbCss, rgbToHex, rgbToOklch, oklchCss, systemBoard, GREY_BELOW } from "./color.js";
import { drawCover, drawDots, drawKnight, drawPlaceholderPortrait, drawPosition, inkTable, layoutDots, loadImage, loadSvg, makeMask } from "./halftone.js";
import { DotLoader, EvalField, fitCanvas, motion, wakeAll } from "./dots.js";
import { WALLPAPER_LIST, analysePhoto, overlayFor, paintWallpaper, renderMica, shrinkToDataUrl, wallpaperThumb } from "./wallpapers.js";
import { createPreview, fillScreenPicker, probeScreens, screenUrl } from "../shell/app-preview.js";
import { mountContrastPanel } from "../shell/contrast-panel.js";

const $ = (id) => document.getElementById(id);

/* ------------------------------------------------------------------ data */

const FAMILY = FAMILIES.find((f) => f.name === "Ashwamat");
const BROWN = { light: "#f0d9b5", dark: "#b58863" };
const BRAND_INDIGO = rgbToHex(oklchToRgb({ L: 0.52, C: 0.19, H: 277 }));

/** macOS accent colours (System Settings > Appearance), light-appearance values. */
const MAC_ACCENTS = [
  ["Blue", "#007aff"],
  ["Purple", "#a550a7"],
  ["Pink", "#f74f9e"],
  ["Red", "#ff5257"],
  ["Orange", "#f7821b"],
  ["Yellow", "#ffc600"],
  ["Green", "#62ba46"],
  ["Graphite", "#8c8c8c"]
];

/** The Opera Game, Paris 1858. [from, to, SAN, eval after the move (White's view) or a mate label]. */
const OPERA = [
  ["e2", "e4", "e4", 0.3], ["e7", "e5", "e5", 0.3], ["g1", "f3", "Nf3", 0.3], ["d7", "d6", "d6", 0.6],
  ["d2", "d4", "d4", 0.5], ["c8", "g4", "Bg4", 1.0], ["d4", "e5", "dxe5", 1.1], ["g4", "f3", "Bxf3", 1.2],
  ["d1", "f3", "Qxf3", 1.1], ["d6", "e5", "dxe5", 1.1], ["f1", "c4", "Bc4", 1.3], ["g8", "f6", "Nf6", 2.3],
  ["f3", "b3", "Qb3", 2.2], ["d8", "e7", "Qe7", 2.4], ["b1", "c3", "Nc3", 2.3], ["c7", "c6", "c6", 2.6],
  ["c1", "g5", "Bg5", 2.5], ["b7", "b5", "b5", 3.4], ["c3", "b5", "Nxb5", 3.3], ["c6", "b5", "cxb5", 3.2],
  ["c4", "b5", "Bxb5+", 3.3], ["b8", "d7", "Nbd7", 3.4], ["e1", "c1", "O-O-O", 3.4], ["a8", "d8", "Rd8", 4.3],
  ["d1", "d7", "Rxd7", 4.4], ["d8", "d7", "Rxd7", 4.5], ["h1", "d1", "Rd1", 4.5], ["e7", "e6", "Qe6", "#3"],
  ["b5", "d7", "Bxd7+", "#2"], ["f6", "d7", "Nxd7", "#2"], ["b3", "b8", "Qb8+", "#1"], ["d7", "b8", "Nxb8", "#1"],
  ["d1", "d8", "Rd8#", "1-0"]
];
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const OPERA_FINAL_FEN = "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17";
const PIECE_KEYS = ["wP", "wN", "wB", "wR", "wQ", "wK", "bP", "bN", "bB", "bR", "bQ", "bK"];
const SCENES = {
  home: { title: "Home", meta: "" },
  empty: { title: "Databases", meta: "My games" },
  analyze: { title: "Analyze", meta: "Morphy vs Duke Karl / Count Isouard, Paris 1858" },
  player: { title: "You", meta: "" }
};

/* ------------------------------------------------------------------ prefs */

const STORE_KEY = "background-lab:v1";
const IMAGE_KEY = (slot) => `${STORE_KEY}:image:${slot}`;

const DEFAULTS = {
  preview: "app",
  screen: "home",
  scene: "home",
  mode: "dark",
  motion: "system",
  ht: { on: true, subject: "knight", pieces: "cburnett", spacing: 7, min: 0, max: 0.95, angle: 45, strength: 1 },
  field: { on: true, strength: 0.6, eval: 0.2 },
  ripple: { on: true, you: "white" },
  loader: { on: true, state: "analysing", progress: 34 },
  avatar: { on: true, color: "brand", dots: 34, contrast: 1.3 },
  board: { system: true, accent: "", at: 0 },
  win: { wallpaper: "dusk", material: "vibrancy", tint: 0.74 },
  photo: { on: false, blur: 8, overlay: "auto" }
};

const ENUMS = {
  preview: ["app", "mock"],
  scene: Object.keys(SCENES),
  mode: ["dark", "light"],
  motion: ["system", "reduce", "full"],
  "ht.subject": ["knight", "opera"],
  "ht.pieces": PIECE_SETS.map((p) => p.id),
  "ripple.you": ["white", "black"],
  "loader.state": ["starting", "analysing"],
  "avatar.color": ["brand", "neutral"],
  "win.wallpaper": [...WALLPAPER_LIST.map((w) => w.id), "custom"],
  "win.material": ["solid", "vibrancy", "mica"],
  "photo.overlay": ["auto", "0", "0.25", "0.5", "0.8"]
};

/** Stored prefs are untrusted: keep a value only when its type matches the default (and its enum, if any). */
function merge(defaults, raw, path = "") {
  const out = {};
  for (const [key, def] of Object.entries(defaults)) {
    const value = raw && typeof raw === "object" ? raw[key] : undefined;
    const p = path ? `${path}.${key}` : key;
    if (def && typeof def === "object") out[key] = merge(def, value, p);
    else if (typeof value !== typeof def || (typeof value === "number" && !Number.isFinite(value))) out[key] = def;
    else if (ENUMS[p] && !ENUMS[p].includes(value)) out[key] = def;
    else out[key] = value;
  }
  return out;
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable: choices last for this page only */
    }
  }, 150);
}

function readImage(slot) {
  try {
    const v = localStorage.getItem(IMAGE_KEY(slot));
    return v && v.startsWith("data:image/") ? v : null;
  } catch {
    return null;
  }
}

/** Returns false when the image was too big to keep. */
function storeImage(slot, dataUrl) {
  try {
    if (dataUrl) localStorage.setItem(IMAGE_KEY(slot), dataUrl);
    else localStorage.removeItem(IMAGE_KEY(slot));
    return true;
  } catch {
    return false;
  }
}

const prefs = merge(DEFAULTS, readJson(STORE_KEY));

/* ------------------------------------------------------------------ the app's copy (shell/theme-bridge.js reads it) */

const APP_KEYS = {
  bg: "ashwamat:background",
  wallpaper: "ashwamat:background:wallpaper",
  photo: "ashwamat:background:photo",
  avatar: "ashwamat:background:avatar"
};

const appFollows = () => readItem(APP_KEYS.bg) != null;

function renderAppStatus() {
  const on = appFollows();
  $("appStatus").textContent = on
    ? "App screens use the controls below."
    : "App screens show their built-in look. Change any control below to use it there.";
  $("appReset").disabled = !on;
}

const readItem = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const setItem = (key, value) => {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

/** The wallpaper as a picture the app pages can show behind themselves (built-ins are drawn on a canvas). */
function wallpaperData() {
  const id = prefs.win.wallpaper;
  if (id === "none" || (id === "custom" && !wallpaperImg)) return null;
  const c = document.createElement("canvas");
  c.width = 1600;
  c.height = 1000;
  const ctx = c.getContext("2d");
  if (id === "custom") drawCover(ctx, wallpaperImg, c.width, c.height);
  else paintWallpaper(ctx, id, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

let wallpaperSent = null;
/**
 * Hand the app-facing controls to the app screens. Only the user's own changes call this; `images`
 * re-sends the wallpaper and photo, which are large, so sliders don't copy them on every step.
 */
function publish({ images = false } = {}) {
  const wallKey = prefs.win.wallpaper === "custom" ? `custom:${wallpaperImg?.src.length ?? 0}` : prefs.win.wallpaper;
  if (images || wallKey !== wallpaperSent) {
    setItem(APP_KEYS.wallpaper, wallpaperData());
    wallpaperSent = wallKey;
  }
  const photoOn = prefs.photo.on && photoImg != null;
  let photoKept = true;
  const photoMissing = photoOn && !readItem(APP_KEYS.photo);
  const avatarOn = prefs.avatar.on && avatarImg != null;
  if (images || (avatarOn && !readItem(APP_KEYS.avatar))) setItem(APP_KEYS.avatar, avatarOn && avatarImg.src.startsWith("data:image/") ? avatarImg.src : null);
  if (images || photoMissing) photoKept = setItem(APP_KEYS.photo, photoOn && photoImg.src.startsWith("data:image/") ? photoImg.src : null);
  const overlay = (mode) => (prefs.photo.overlay === "auto" ? (photoInfo ? overlayFor(photoInfo.meanL, mode) : 0.5) : +prefs.photo.overlay);
  const sys = (mode) => {
    const sb = systemBoard(hexToRgb(accentHex()), mode);
    return { light: sb.light.hex, dark: sb.dark.hex };
  };
  setItem(
    APP_KEYS.bg,
    JSON.stringify({
      v: 1,
      material: prefs.win.material,
      tint: prefs.win.tint,
      wallpaper: prefs.win.wallpaper === "none" ? "none" : "image",
      photo: { on: photoOn && photoKept, blur: prefs.photo.blur, overlay: { dark: overlay("dark"), light: overlay("light") } },
      systemBoard: prefs.board.system ? { at: prefs.board.at, dark: sys("dark"), light: sys("light") } : null,
      effects: {
        motion: prefs.motion,
        halftone: { ...prefs.ht },
        field: { on: prefs.field.on, strength: prefs.field.strength },
        ripple: { ...prefs.ripple },
        loader: { on: prefs.loader.on },
        avatar: { on: avatarOn, color: prefs.avatar.color, dots: prefs.avatar.dots, contrast: prefs.avatar.contrast }
      }
    })
  );
  renderAppStatus();
  contrast?.changed();
}

/** Board controls changed: the newer of this and the theme lab's board wins in the app. */
function publishBoard() {
  prefs.board.at = Date.now();
  save();
  publish();
}

/** Forget the app's copy, and set the app-facing controls to what the app shows on its own. */
function resetToApp() {
  for (const key of Object.values(APP_KEYS)) setItem(key, null);
  wallpaperSent = null;
  prefs.win.material = "solid";
  prefs.photo.on = false;
  prefs.board.system = false;
  prefs.ht.on = false;
  prefs.field.on = false;
  prefs.ripple.on = false;
  prefs.loader.on = false;
  prefs.avatar.on = false;
  save();
  syncControls();
  applyAll();
  renderAppStatus();
}

/* ------------------------------------------------------------------ real app screens or the mock */

/* The preview is the whole app: when it navigates (sidebar, links), the screen picker follows. */
const preview = createPreview($("stage"), "App screen preview", (id) => {
  if (id === prefs.screen && $("appScreen").value === id) return;
  prefs.screen = id;
  $("appScreen").value = id;
  $("appOpen").href = screenUrl(id);
  save();
});
let contrast = null;

function applyPreview() {
  const app = prefs.preview === "app";
  setSeg("previewSeg", prefs.preview);
  $("stage").classList.toggle("is-app", app);
  $("appPick").hidden = !app;
  $("mockPick").hidden = app;
  if (app) preview.show(prefs.screen);
  else {
    preview.hide();
    scheduleLayout();
  }
}

/* ------------------------------------------------------------------ theme */

let tokens = {};
/** Token as sRGB 0..1 (alpha dropped: the canvases want the opaque colour). */
const tok = (key) => parseColor(tokens[key] ?? "#808080").rgb;

function applyTheme() {
  tokens = FAMILY[prefs.mode] ?? FAMILY.dark;
  const root = document.documentElement;
  for (const [key, value] of Object.entries(tokens)) root.style.setProperty(`--color-${key}`, value);
  root.dataset.mode = prefs.mode;
  root.style.colorScheme = prefs.mode;
  field.setColors({
    faint: rgbCss(tok("line-subtle")),
    mid: rgbCss(tok("line")),
    strong: rgbCss(mixRgb(tok("line-strong"), tok("fg-muted"), 0.3)),
    ripple: rgbCss(tok("accent"), 0.85)
  });
  loader.setColors({ on: rgbCss(tok("accent")), off: rgbCss(tok("fg-subtle")) });
}

/* ------------------------------------------------------------------ motion */

const reduceQuery = matchMedia("(prefers-reduced-motion: reduce)");
let windowBlurred = false;

function applyMotion() {
  motion.reduced = prefs.motion === "reduce" || (prefs.motion === "system" && reduceQuery.matches);
  const wasPaused = motion.paused;
  motion.paused = document.hidden || windowBlurred;
  if (cg) cg.set({ animation: { enabled: !motion.reduced, duration: 220 } });
  const sys = reduceQuery.matches ? "reduced" : "full";
  $("motionNote").textContent =
    (motion.reduced
      ? `Motion is reduced${prefs.motion === "system" ? " (your system asks for it)" : ""}: no ripple, the field jumps to each evaluation, the loader holds still.`
      : `Motion is full${prefs.motion === "system" ? ` (your system setting is ${sys})` : ""}.`) +
    " Animations pause while this tab is hidden or the window is in the background.";
  if (wasPaused && !motion.paused) wakeAll();
  loader.draw();
}

reduceQuery.addEventListener("change", applyMotion);
document.addEventListener("visibilitychange", applyMotion);
window.addEventListener("blur", () => {
  windowBlurred = true;
  applyMotion();
});
window.addEventListener("focus", () => {
  windowBlurred = false;
  applyMotion();
});

/* ------------------------------------------------------------------ scenes */

const panel = $("panel");

function applyScene() {
  const scene = prefs.scene;
  panel.dataset.scene = scene;
  for (const s of document.querySelectorAll(".scene")) s.classList.toggle("is-on", s.dataset.scene === scene);
  for (const n of document.querySelectorAll(".nav-item[data-go]")) n.classList.toggle("is-active", n.dataset.go === scene);
  $("sceneTitle").textContent = SCENES[scene].title;
  $("sceneMeta").textContent = SCENES[scene].meta;
  setSeg("sceneSeg", scene);
  loader.setVisible(scene === "analyze");
  scheduleLayout();
}

function goScene(scene) {
  if (prefs.preview === "app") {
    prefs.preview = "mock";
    save();
    applyPreview();
  }
  if (prefs.scene === scene) return;
  prefs.scene = scene;
  save();
  applyScene();
}

let layoutFrame = 0;
function scheduleLayout() {
  cancelAnimationFrame(layoutFrame);
  layoutFrame = requestAnimationFrame(layout);
}

function layout() {
  const scene = prefs.scene;
  if (scene === "analyze") {
    sizeBoard();
    cg.redrawAll();
    applyBoardColours();
    field.resize();
    updateFieldExclusion();
    loader.resize();
  } else if (scene === "home" || scene === "empty") {
    renderHalftone();
  } else if (scene === "player") {
    renderAvatars();
  }
}

/* ------------------------------------------------------------------ 1. halftone picture */

const ht = { knight: null, pieces: {}, cacheKey: "", table: null, scale: 1 };
let htToken = 0;

async function loadHalftoneAssets() {
  if (prefs.ht.subject === "knight") {
    ht.knight ??= await loadSvg("assets/knight-mark.svg", 1024);
    return;
  }
  const set = prefs.ht.pieces;
  if (ht.pieces[set]) return;
  const entries = await Promise.all(
    PIECE_KEYS.map((k) => loadSvg(`../theme-lab/pieces/${set}/${k}.svg`, 256).then((img) => [k, img]))
  );
  ht.pieces[set] = Object.fromEntries(entries);
}

/** Where the picture sits: right of the copy on Home, above the message on the empty screen. */
function subjectRect(scene, subject, W, H) {
  const aspect = 480 / 573;
  if (scene === "home") {
    if (subject === "knight") {
      const h = H * 0.96;
      const w = h * aspect;
      return { x: Math.max(W - w * 0.95, W * 0.42), y: H * 0.07, w, h };
    }
    const s = Math.min(H * 0.84, W * 0.5);
    return { x: W - s - Math.max(24, W * 0.05), y: (H - s) / 2, w: s, h: s };
  }
  const s = Math.min(H * 0.48, W * 0.6);
  if (subject === "knight") {
    const w = s * aspect;
    return { x: (W - w) / 2, y: H * 0.08, w, h: s };
  }
  return { x: (W - s) / 2, y: H * 0.07, w: s, h: s };
}

/** Six colour steps from line-subtle (light ink) to line (full ink); strength fades toward canvas or pushes to line-strong. */
function halftoneColours() {
  const canvas = tok("canvas");
  const lo = tok("line-subtle");
  const hi = tok("line");
  const strong = tok("line-strong");
  const st = prefs.ht.strength;
  return Array.from({ length: 6 }, (_, b) => {
    const c = mixRgb(lo, hi, (b + 0.5) / 6);
    return rgbCss(st <= 1 ? mixRgb(canvas, c, st) : mixRgb(c, strong, Math.min(1, (st - 1) * 1.2)));
  });
}

async function renderHalftone() {
  const scene = prefs.scene;
  if (scene !== "home" && scene !== "empty") return;
  const token = ++htToken;
  try {
    await loadHalftoneAssets();
  } catch (err) {
    console.warn("Halftone picture failed to load", err);
    return;
  }
  if (token !== htToken) return;
  const { ctx, width: W, height: H } = fitCanvas($("halftone"));
  if (W < 2 || H < 2) return;
  if (!prefs.ht.on) return ctx.clearRect(0, 0, W, H);
  const { subject, pieces } = prefs.ht;
  const key = [scene, subject, pieces, Math.round(W), Math.round(H)].join("|");
  if (key !== ht.cacheKey) {
    const scale = Math.min(1, 1400 / Math.max(W, H));
    const { canvas: mask, ctx: mctx } = makeMask(W * scale, H * scale);
    mctx.scale(scale, scale);
    const rect = subjectRect(scene, subject, W, H);
    if (subject === "knight") drawKnight(mctx, ht.knight, rect);
    else drawPosition(mctx, OPERA_FINAL_FEN, ht.pieces[pieces], rect);
    ht.table = inkTable(mask);
    ht.scale = scale;
    ht.cacheKey = key;
  }
  const { spacing, min, max, angle } = prefs.ht;
  const dots = layoutDots(ht.table, {
    width: W,
    height: H,
    spacing,
    angle,
    minSize: Math.min(min, max),
    maxSize: max,
    scale: ht.scale
  });
  ctx.clearRect(0, 0, W, H);
  drawDots(ctx, dots, halftoneColours());
}

/* ------------------------------------------------------------------ board (Analyze) */

const boardEl = $("board");
let cg = null;
let ply = 0;
let boardColours = BROWN;

function sizeBoard() {
  const col = $("boardCol").getBoundingClientRect();
  const fit = Math.min(col.height - 2 * 28 - 2 * 8, col.width - 26 - 8);
  const size = Math.max(200, Math.floor(fit / 8) * 8);
  document.documentElement.style.setProperty("--board", `${size}px`);
}

function applyBoardColours() {
  const board = boardEl.querySelector("cg-board");
  const { light, dark } = boardColours;
  boardEl.style.setProperty("--cg-sq-light", light);
  boardEl.style.setProperty("--cg-sq-dark", dark);
  if (board) {
    board.style.backgroundImage = `conic-gradient(${dark} 25%, ${light} 0 50%, ${dark} 0 75%, ${light} 0)`;
    board.style.backgroundSize = "25% 25%";
  }
}

const sideOf = (i) => (i % 2 === 0 ? "white" : "black");

function evalAt(p) {
  if (p === 0) return { value: 0.2, label: "+0.2" };
  const e = OPERA[p - 1][3];
  if (typeof e === "string") return { value: 5, label: e };
  return { value: e, label: `${e > 0 ? "+" : e < 0 ? "−" : ""}${Math.abs(e).toFixed(1)}` };
}

function sanLine(from, n) {
  const parts = [];
  for (let i = from; i < Math.min(OPERA.length, from + n); i++) {
    const num = Math.floor(i / 2) + 1;
    if (i % 2 === 0) parts.push(`${num}. ${OPERA[i][2]}`);
    else parts.push(i === from ? `${num}… ${OPERA[i][2]}` : OPERA[i][2]);
  }
  return parts.join(" ");
}

function renderMoves() {
  const out = [];
  for (let i = 0; i < OPERA.length; i += 2) {
    out.push(`<span class="num">${i / 2 + 1}.</span>`);
    for (const j of [i, i + 1]) {
      out.push(j < OPERA.length ? `<span class="mv${j === ply - 1 ? " is-current" : ""}">${OPERA[j][2]}</span>` : "<span></span>");
    }
  }
  $("moves").innerHTML = out.join("");
  $("moves").querySelector(".is-current")?.scrollIntoView({ block: "nearest" });
  $("plyLabel").textContent = `${ply} / ${OPERA.length}`;
}

function renderLines() {
  const lines = $("lines");
  if (ply >= OPERA.length) {
    lines.innerHTML = `<li><span class="score">1-0</span><span>Checkmate. Rd8 ends it.</span></li>`;
    return;
  }
  const { label } = evalAt(ply);
  const alt = [
    ["Qe2 Nbd7 O-O-O", 0.4],
    ["h3 Nf6 Nc3", 0.7]
  ];
  lines.innerHTML = [
    `<li><span class="score mono">${label}</span><span>${sanLine(ply, 6)}</span></li>`,
    ...alt.map(([l, d]) => {
      const v = evalAt(ply).value - d;
      return `<li><span class="score mono">${typeof OPERA[Math.max(0, ply - 1)][3] === "string" ? "+5.0" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}`}</span><span>${l}</span></li>`;
    })
  ].join("");
}

function showEval(value, label) {
  const e = Math.max(-5, Math.min(5, value));
  const share = 50 + 50 * Math.tanh(e / 2.6);
  $("evalFill").style.height = `${share}%`;
  $("evalLabel").textContent = label;
  document.querySelector(".evalbar").classList.toggle("black-better", e < 0);
  field.setEval(e);
}

function fmtEval(v) {
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;
}

function resetGame() {
  stopGame();
  ply = 0;
  cg.set({ fen: START_FEN, lastMove: undefined, check: false, turnColor: "white" });
  afterPly(false);
}

/** Centre of a square in panel coordinates (board shown from White's side). */
function squareCentre(key) {
  const frame = $("boardFrame").getBoundingClientRect();
  const p = panel.getBoundingClientRect();
  const sq = frame.width / 8;
  const file = key.charCodeAt(0) - 97;
  const rank = +key[1] - 1;
  return { x: frame.left - p.left + (file + 0.5) * sq, y: frame.top - p.top + (7 - rank + 0.5) * sq };
}

function playNext() {
  if (ply >= OPERA.length) {
    resetGame();
    return;
  }
  const [from, to, san] = OPERA[ply];
  const mover = sideOf(ply);
  cg.move(from, to);
  ply += 1;
  cg.set({
    turnColor: sideOf(ply),
    lastMove: [from, to],
    check: /[+#]/.test(san) ? sideOf(ply) : false
  });
  if (prefs.ripple.on && mover === prefs.ripple.you && prefs.scene === "analyze") {
    const { x, y } = squareCentre(to);
    field.ripple(x, y);
  }
  afterPly(true);
}

function afterPly(fromGame) {
  const { value, label } = evalAt(ply);
  if (fromGame || ply === 0) {
    prefs.field.eval = value;
    $("evalSlider").value = String(value);
    $("evalOut").textContent = label;
    save();
  }
  showEval(value, label);
  renderMoves();
  renderLines();
  renderNextNote();
}

function renderNextNote() {
  if (ply >= OPERA.length) {
    $("nextMoveNote").textContent = "Game over. The next press starts again.";
    return;
  }
  const san = OPERA[ply][2];
  const num = Math.floor(ply / 2) + 1;
  const yours = sideOf(ply) === prefs.ripple.you;
  $("nextMoveNote").textContent = `Next: ${num}${ply % 2 ? "…" : "."} ${san}, ${yours ? "your move, ripples" : "opponent's move, no ripple"}`;
}

let gameTimer = 0;
function stopGame() {
  clearInterval(gameTimer);
  gameTimer = 0;
  $("playGame").textContent = "Play the Opera Game";
}

function toggleGame() {
  if (gameTimer) {
    stopGame();
    return;
  }
  goScene("analyze");
  if (ply >= OPERA.length) resetGame();
  $("playGame").textContent = "Pause";
  gameTimer = setInterval(() => {
    if (motion.paused) return;
    playNext();
    if (ply >= OPERA.length) stopGame();
  }, 950);
}

/* ------------------------------------------------------------------ 2 + 3. eval field and ripple */

const field = new EvalField($("field"));

function updateFieldExclusion() {
  const p = panel.getBoundingClientRect();
  const row = $("boardRow").getBoundingClientRect();
  const m = 14;
  field.exclude = { x: row.left - p.left - m, y: row.top - p.top - m, w: row.width + 2 * m, h: row.height + 2 * m };
  field.draw();
}

/* ------------------------------------------------------------------ 5. loader */

const loader = new DotLoader($("loader"));
let loaderRun = 0;

function applyLoader() {
  const { state, progress } = prefs.loader;
  loader.set(state, progress / 100);
  $("loaderText").textContent = state === "starting" ? "Engine starting" : `Analysing ${progress}%`;
  $("engineDepth").textContent = state === "starting" ? "" : `depth ${Math.round(8 + progress * 0.14)}`;
}

function runLoader() {
  cancelAnimationFrame(loaderRun);
  goScene("analyze");
  const t0 = performance.now();
  const startMs = 1800;
  const runMs = 5200;
  const step = (now) => {
    const t = now - t0;
    if (t < startMs) {
      loader.set("starting");
      $("loaderText").textContent = "Engine starting";
      $("engineDepth").textContent = "";
    } else if (t < startMs + runMs) {
      const p = Math.round(((t - startMs) / runMs) * 100);
      loader.set("analysing", p / 100);
      $("loaderText").textContent = `Analysing ${p}%`;
      $("engineDepth").textContent = `depth ${Math.round(8 + p * 0.14)}`;
    } else {
      loader.set("done");
      $("loaderText").textContent = "Analysis done";
      $("engineDepth").textContent = "depth 22";
      loaderRun = 0;
      setTimeout(() => {
        if (!loaderRun) applyLoader();
      }, 1600);
      return;
    }
    loaderRun = requestAnimationFrame(step);
  };
  loaderRun = requestAnimationFrame(step);
}

/* ------------------------------------------------------------------ 4. halftone avatar */

let avatarImg = null;

function renderAvatar(canvas) {
  const { ctx, width } = fitCanvas(canvas);
  if (width < 4) return;
  const across = Math.max(7, Math.min(prefs.avatar.dots, Math.floor(width / 2.4)));
  const M = across * 6;
  const { canvas: mask, ctx: mctx } = makeMask(M, M);
  if (avatarImg) drawCover(mctx, avatarImg, M, M);
  else drawPlaceholderPortrait(mctx, M, M, prefs.mode === "dark");
  /* Dots carry ink on a light background and light on a dark one, so the picture never turns negative. */
  const table = inkTable(mask, { invert: prefs.mode === "light", contrast: prefs.avatar.contrast });
  const spacing = width / across;
  const R = width / 2;
  const dots = layoutDots(table, {
    width,
    height: width,
    spacing,
    angle: 45,
    minSize: 0,
    maxSize: 1.15,
    scale: M / width,
    skip: (x, y) => Math.hypot(x - R, y - R) > R - spacing * 0.45
  });
  const colour = rgbCss(prefs.avatar.color === "brand" ? tok("accent") : tok("fg-secondary"));
  ctx.clearRect(0, 0, width, width);
  drawDots(ctx, dots, [colour]);
}

function renderAvatars() {
  renderAvatar($("navAvatar"));
  if (prefs.scene === "player") {
    renderAvatar($("avatarXl"));
    for (const c of document.querySelectorAll("[data-avatar]")) renderAvatar(c);
  }
}

/* ------------------------------------------------------------------ 6. system board colour */

const systemAccent = resolveAccentColor();

function accentHex() {
  return hexToRgb(prefs.board.accent) ? prefs.board.accent : systemAccent ? rgbToHex(systemAccent) : BRAND_INDIGO;
}

function applySystemBoard() {
  const hex = accentHex();
  const sb = systemBoard(hexToRgb(hex), prefs.mode);
  $("accentInput").value = hex;
  $("accentValue").textContent = `${hex}  ${oklchCss(sb.accent)}`;
  $("sqLight").style.background = sb.light.hex;
  $("sqDark").style.background = sb.dark.hex;
  $("sqLightVal").textContent = oklchCss(sb.light);
  $("sqDarkVal").textContent = oklchCss(sb.dark);
  $("deltaL").innerHTML = `${sb.deltaL.toFixed(2)}<small>${sb.deltaL >= 0.27 ? "meets 0.27" : "under 0.27"}</small>`;
  $("contrast").innerHTML = `${sb.contrast.toFixed(2)}:1<small>Lichess ≈ 2.8</small>`;
  for (const b of $("accentPresets").children) b.setAttribute("aria-pressed", String(b.dataset.hex === hex.toLowerCase()));
  const notes = [];
  if (sb.grey) notes.push(`The accent is nearly grey (chroma ${sb.accent.C.toFixed(3)}, under ${GREY_BELOW}), so the board is grey.`);
  if (sb.light.mapped || sb.dark.mapped) notes.push("Chroma was lowered to fit sRGB; lightness is untouched.");
  notes.push(
    systemAccent
      ? `This browser reports the system accent as ${rgbToHex(systemAccent)}.`
      : "This browser does not resolve CSS AccentColor, so the default is the Ashwamat indigo."
  );
  notes.push(`${prefs.mode === "dark" ? "Dark" : "Light"} mode squares: L ${sb.light.L} and ${sb.dark.L}.`);
  $("boardNote").textContent = notes.join(" ");
  const boardStyle = boardEl.style;
  if (prefs.board.system) {
    boardColours = { light: sb.light.hex, dark: sb.dark.hex };
    boardStyle.setProperty("--cg-last-move", sb.lastMove);
    boardStyle.setProperty("--cg-selected", sb.selected);
  } else {
    boardColours = BROWN;
    boardStyle.removeProperty("--cg-last-move");
    boardStyle.removeProperty("--cg-selected");
  }
  applyBoardColours();
}

/* ------------------------------------------------------------------ 7. window material + wallpaper */

const desk = $("desk");
let wallpaperImg = null;

function paintDesk() {
  const stage = $("stage").getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  desk.width = Math.max(1, Math.round(stage.width * dpr));
  desk.height = Math.max(1, Math.round(stage.height * dpr));
  const ctx = desk.getContext("2d");
  const id = prefs.win.wallpaper;
  if (id === "custom" && wallpaperImg) drawCover(ctx, wallpaperImg, desk.width, desk.height);
  else if (id === "none" || id === "custom") {
    ctx.fillStyle = prefs.mode === "dark" ? "#2b2c31" : "#c9cace";
    ctx.fillRect(0, 0, desk.width, desk.height);
  } else paintWallpaper(ctx, id, desk.width, desk.height);
  renderMicaLayer();
}

/** Mica samples the wallpaper under the window once, like Windows (no live updates as things move). */
function renderMicaLayer() {
  if (prefs.win.material !== "mica") return;
  const stage = $("stage").getBoundingClientRect();
  const win = $("win").getBoundingClientRect();
  const sx = desk.width / stage.width;
  const crop = { x: (win.left - stage.left) * sx, y: (win.top - stage.top) * sx, w: win.width * sx, h: win.height * sx };
  const alpha = 0.5 + 0.45 * prefs.win.tint;
  renderMica(desk, crop, rgbCss(tok("chrome")), alpha, $("micaCanvas"));
}

const MATERIAL_NOTES = {
  solid: "Today's look: the chrome colour, opaque.",
  vibrancy:
    "macOS vibrancy: live blur and saturation of whatever is behind the window. In Electron, BrowserWindow vibrancy: 'sidebar' with a transparent page background.",
  mica:
    "Windows 11 Mica: the desktop wallpaper, blurred and heavily tinted, sampled once. In Electron, backgroundMaterial: 'mica'. It ignores windows behind it."
};

function applyMaterial() {
  const m = prefs.win.material;
  $("chromeBg").dataset.material = m;
  setSeg("materialSeg", m);
  $("materialNote").textContent = MATERIAL_NOTES[m];
  $("tintField").hidden = m === "solid";
  document.documentElement.style.setProperty("--tint", String(prefs.win.tint));
  $("tintOut").textContent = `${Math.round(prefs.win.tint * 100)}%`;
  renderMicaLayer();
}

function renderWallpaperButtons() {
  const wrap = $("wallpapers");
  wrap.replaceChildren();
  const items = [...WALLPAPER_LIST];
  if (wallpaperImg) items.splice(items.length - 1, 0, { id: "custom", label: "Mine" });
  for (const { id, label } of items) {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "radio");
    b.dataset.value = id;
    b.setAttribute("aria-checked", String(prefs.win.wallpaper === id));
    const thumb = document.createElement("span");
    thumb.className = "thumb";
    if (id === "custom") thumb.style.backgroundImage = `url("${wallpaperImg.src}")`;
    else if (id !== "none") thumb.style.backgroundImage = `url("${wallpaperThumb(id)}")`;
    b.append(thumb, label);
    b.addEventListener("click", () => {
      prefs.win.wallpaper = id;
      save();
      renderWallpaperButtons();
      paintDesk();
      publish();
    });
    wrap.append(b);
  }
}

/* ------------------------------------------------------------------ 8. photo background */

let photoImg = null;
let photoInfo = null;

function applyPhoto() {
  const win = $("win");
  const on = prefs.photo.on && photoImg != null;
  win.classList.toggle("has-photo", on);
  $("winPhoto").hidden = !on;
  $("winOverlay").hidden = !on;
  const root = document.documentElement.style;
  root.setProperty("--photo-blur", `${prefs.photo.blur}px`);
  $("photoBlurOut").textContent = `${prefs.photo.blur}px`;
  if (!photoImg) {
    $("photoNote").textContent = prefs.photo.on ? "Choose a photo first." : "No photo yet.";
    $("photoSwatches").replaceChildren();
    return;
  }
  const auto = overlayFor(photoInfo.meanL, prefs.mode);
  const overlay = prefs.photo.overlay === "auto" ? auto : +prefs.photo.overlay;
  root.setProperty("--overlay", String(overlay));
  $("photoNote").textContent =
    `Mean lightness ${photoInfo.meanL.toFixed(2)}, so automatic dimming is ${Math.round(auto * 100)}% in ${prefs.mode} mode.` +
    " Pick a colour above to use it as the board accent.";
}

function renderPhotoSwatches() {
  const wrap = $("photoSwatches");
  wrap.replaceChildren();
  if (!photoInfo) return;
  photoInfo.swatches.forEach((s, i) => {
    const hex = rgbToHex(s.rgb);
    const b = document.createElement("button");
    b.type = "button";
    b.title = `Use ${hex} as the board accent`;
    const chip = document.createElement("i");
    chip.style.background = hex;
    b.append(chip, i === 0 ? `${hex} (main)` : hex);
    b.addEventListener("click", () => {
      prefs.board.accent = hex;
      prefs.board.system = true;
      $("sysBoardOn").checked = true;
      applySystemBoard();
      publishBoard();
    });
    wrap.append(b);
  });
}

async function setPhoto(img) {
  photoImg = img;
  if (img) {
    $("winPhoto").src = img.src;
    photoInfo = analysePhoto(img);
  } else photoInfo = null;
  renderPhotoSwatches();
  applyPhoto();
}

/* ------------------------------------------------------------------ image picking (local only) */

/** Read a picked file in the page, shrink it, keep a copy in localStorage so it survives reloads. */
async function pickImage(input, slot, max) {
  const file = input.files?.[0];
  input.value = "";
  if (!file) return null;
  const url = URL.createObjectURL(file);
  try {
    const original = await loadImage(url);
    const data = shrinkToDataUrl(original, max);
    const kept = storeImage(slot, data);
    const img = await loadImage(data);
    return { img, kept };
  } catch {
    return { img: null, kept: false, error: `That file couldn't be read as an image (${file.type || "unknown type"}).` };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ------------------------------------------------------------------ lab wiring */

function setSeg(id, value) {
  for (const b of $(id).querySelectorAll("button")) b.setAttribute("aria-checked", String(b.dataset.value === value));
}

function wireSeg(id, onPick) {
  $(id).addEventListener("click", (e) => {
    const b = e.target.closest("button[data-value]");
    if (!b) return;
    setSeg(id, b.dataset.value);
    onPick(b.dataset.value);
    save();
  });
}

function wireRange(id, outId, get, set, fmt) {
  const input = $(id);
  input.value = String(get());
  $(outId).textContent = fmt(get());
  input.addEventListener("input", () => {
    set(+input.value);
    $(outId).textContent = fmt(+input.value);
    save();
  });
}

function wireLab() {
  wireSeg("sceneSeg", (v) => goScene(v));
  for (const n of document.querySelectorAll(".nav-item[data-go]")) n.addEventListener("click", () => goScene(n.dataset.go));

  wireSeg("modeSeg", (v) => {
    prefs.mode = v;
    applyAll();
  });

  $("motionSelect").addEventListener("change", (e) => {
    prefs.motion = e.target.value;
    save();
    applyMotion();
    publish();
  });

  /* halftone */
  const piecesSelect = $("htPieces");
  for (const p of PIECE_SETS) piecesSelect.append(new Option(p.label, p.id));
  piecesSelect.addEventListener("change", () => {
    prefs.ht.pieces = piecesSelect.value;
    save();
    renderHalftone();
    publish();
  });
  wireSeg("htSubjectSeg", (v) => {
    prefs.ht.subject = v;
    $("htPiecesField").hidden = v !== "opera";
    renderHalftone();
    publish();
  });
  const pct = (v) => `${Math.round(v * 100)}%`;
  wireRange("htSpacing", "htSpacingOut", () => prefs.ht.spacing, (v) => ((prefs.ht.spacing = v), renderHalftone(), publish()), (v) => `${v}px`);
  wireRange("htMin", "htMinOut", () => prefs.ht.min, (v) => ((prefs.ht.min = v), renderHalftone(), publish()), pct);
  wireRange("htMax", "htMaxOut", () => prefs.ht.max, (v) => ((prefs.ht.max = v), renderHalftone(), publish()), pct);
  wireRange("htAngle", "htAngleOut", () => prefs.ht.angle, (v) => ((prefs.ht.angle = v), renderHalftone(), publish()), (v) => `${v}°`);
  wireRange("htStrength", "htStrengthOut", () => prefs.ht.strength, (v) => ((prefs.ht.strength = v), renderHalftone(), publish()), pct);

  $("htOn").addEventListener("change", (e) => {
    prefs.ht.on = e.target.checked;
    save();
    renderHalftone();
    publish();
  });

  /* eval field */
  $("fieldOn").addEventListener("change", (e) => {
    prefs.field.on = e.target.checked;
    field.enabled = prefs.field.on;
    field.draw();
    save();
    publish();
  });
  wireRange(
    "evalSlider",
    "evalOut",
    () => prefs.field.eval,
    (v) => {
      prefs.field.eval = v;
      stopGame();
      showEval(v, fmtEval(v));
    },
    fmtEval
  );
  wireRange("fieldStrength", "fieldStrengthOut", () => prefs.field.strength, (v) => ((prefs.field.strength = v), (field.strength = v), field.draw(), publish()), pct);
  $("playGame").addEventListener("click", toggleGame);
  $("resetGame").addEventListener("click", resetGame);

  /* ripple */
  $("rippleOn").addEventListener("change", (e) => {
    prefs.ripple.on = e.target.checked;
    field.rippleEnabled = prefs.ripple.on;
    save();
    publish();
  });
  wireSeg("youSeg", (v) => {
    prefs.ripple.you = v;
    renderNextNote();
    publish();
  });
  $("playMove").addEventListener("click", () => {
    stopGame();
    goScene("analyze");
    /* Let the scene lay out first so the ripple starts from the right square. */
    requestAnimationFrame(() => requestAnimationFrame(playNext));
  });

  /* loader */
  $("loaderOn").addEventListener("change", (e) => {
    prefs.loader.on = e.target.checked;
    save();
    publish();
  });
  wireSeg("loaderSeg", (v) => {
    prefs.loader.state = v;
    cancelAnimationFrame(loaderRun);
    loaderRun = 0;
    applyLoader();
  });
  wireRange(
    "progress",
    "progressOut",
    () => prefs.loader.progress,
    (v) => {
      prefs.loader.progress = v;
      prefs.loader.state = "analysing";
      setSeg("loaderSeg", "analysing");
      cancelAnimationFrame(loaderRun);
      loaderRun = 0;
      applyLoader();
    },
    (v) => `${v}%`
  );
  $("runLoader").addEventListener("click", runLoader);

  /* avatar */
  $("avatarFile").addEventListener("change", async (e) => {
    const res = await pickImage(e.target, "avatar", 512);
    if (!res) return;
    if (res.img) {
      avatarImg = res.img;
      if (prefs.preview !== "app") goScene("player");
      renderAvatars();
      publish({ images: true });
    }
    $("avatarClear").disabled = !avatarImg;
  });
  $("avatarClear").addEventListener("click", () => {
    avatarImg = null;
    storeImage("avatar", null);
    $("avatarClear").disabled = true;
    renderAvatars();
    publish({ images: true });
  });
  $("avatarOn").addEventListener("change", (e) => {
    prefs.avatar.on = e.target.checked;
    save();
    publish({ images: true });
  });
  wireSeg("avatarColorSeg", (v) => ((prefs.avatar.color = v), renderAvatars(), publish()));
  wireRange("avatarDots", "avatarDotsOut", () => prefs.avatar.dots, (v) => ((prefs.avatar.dots = v), renderAvatars(), publish()), String);
  wireRange("avatarContrast", "avatarContrastOut", () => prefs.avatar.contrast, (v) => ((prefs.avatar.contrast = v), renderAvatars(), publish()), (v) => `${v.toFixed(2)}×`);

  /* system board */
  $("sysBoardOn").addEventListener("change", (e) => {
    prefs.board.system = e.target.checked;
    applySystemBoard();
    publishBoard();
  });
  $("accentInput").addEventListener("input", (e) => {
    prefs.board.accent = e.target.value;
    applySystemBoard();
    publishBoard();
  });
  $("accentSystem").addEventListener("click", () => {
    prefs.board.accent = "";
    applySystemBoard();
    publishBoard();
  });
  $("accentSystem").disabled = !systemAccent;
  if (!systemAccent) $("accentSystem").title = "This browser doesn't resolve CSS AccentColor";
  for (const [name, hex] of MAC_ACCENTS) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.hex = hex;
    b.title = name;
    b.setAttribute("aria-label", name);
    b.style.background = hex;
    b.addEventListener("click", () => {
      prefs.board.accent = hex;
      applySystemBoard();
      publishBoard();
    });
    $("accentPresets").append(b);
  }

  /* window */
  wireSeg("materialSeg", (v) => {
    prefs.win.material = v;
    applyMaterial();
    publish();
  });
  wireRange("tint", "tintOut", () => prefs.win.tint, (v) => ((prefs.win.tint = v), applyMaterial(), publish()), pct);
  $("wallpaperFile").addEventListener("change", async (e) => {
    const res = await pickImage(e.target, "wallpaper", 2048);
    if (!res?.img) return;
    wallpaperImg = res.img;
    prefs.win.wallpaper = "custom";
    save();
    renderWallpaperButtons();
    paintDesk();
    publish({ images: true });
  });

  /* photo */
  $("photoOn").addEventListener("change", (e) => {
    prefs.photo.on = e.target.checked;
    save();
    applyPhoto();
    publish({ images: true });
  });
  $("photoFile").addEventListener("change", async (e) => {
    const res = await pickImage(e.target, "photo", 1600);
    if (!res) return;
    if (!res.img) {
      $("photoNote").textContent = res.error;
      return;
    }
    prefs.photo.on = true;
    $("photoOn").checked = true;
    save();
    await setPhoto(res.img);
    if (!res.kept) $("photoNote").textContent += " (Too large to keep after a reload.)";
    publish({ images: true });
  });
  wireRange("photoBlur", "photoBlurOut", () => prefs.photo.blur, (v) => ((prefs.photo.blur = v), applyPhoto(), publish()), (v) => `${v}px`);
  $("overlaySelect").addEventListener("change", (e) => {
    prefs.photo.overlay = e.target.value;
    save();
    applyPhoto();
    publish();
  });

  $("resetAll").addEventListener("click", () => {
    const { scene, preview: view, screen } = prefs;
    Object.assign(prefs, merge(DEFAULTS, {}), { scene, preview: view, screen });
    prefs.board.at = Date.now();
    save();
    syncControls();
    applyAll();
    publish({ images: true });
  });
  $("appReset").addEventListener("click", resetToApp);
  wireSeg("previewSeg", (v) => {
    prefs.preview = v;
    applyPreview();
  });
  $("appScreen").addEventListener("change", (e) => {
    prefs.screen = e.target.value;
    $("appOpen").href = screenUrl(prefs.screen);
    save();
    applyPreview();
  });
}

/** Put every control in line with prefs (after load or reset). */
function syncControls() {
  setSeg("modeSeg", prefs.mode);
  $("motionSelect").value = prefs.motion;
  setSeg("htSubjectSeg", prefs.ht.subject);
  $("htPieces").value = prefs.ht.pieces;
  $("htPiecesField").hidden = prefs.ht.subject !== "opera";
  const pct = (v) => `${Math.round(v * 100)}%`;
  const ranges = [
    ["htSpacing", "htSpacingOut", prefs.ht.spacing, (v) => `${v}px`],
    ["htMin", "htMinOut", prefs.ht.min, pct],
    ["htMax", "htMaxOut", prefs.ht.max, pct],
    ["htAngle", "htAngleOut", prefs.ht.angle, (v) => `${v}°`],
    ["htStrength", "htStrengthOut", prefs.ht.strength, pct],
    ["evalSlider", "evalOut", prefs.field.eval, fmtEval],
    ["fieldStrength", "fieldStrengthOut", prefs.field.strength, pct],
    ["progress", "progressOut", prefs.loader.progress, (v) => `${v}%`],
    ["avatarDots", "avatarDotsOut", prefs.avatar.dots, String],
    ["avatarContrast", "avatarContrastOut", prefs.avatar.contrast, (v) => `${v.toFixed(2)}×`],
    ["tint", "tintOut", prefs.win.tint, pct],
    ["photoBlur", "photoBlurOut", prefs.photo.blur, (v) => `${v}px`]
  ];
  for (const [id, out, v, fmt] of ranges) {
    $(id).value = String(v);
    $(out).textContent = fmt(v);
  }
  $("fieldOn").checked = prefs.field.on;
  $("htOn").checked = prefs.ht.on;
  $("loaderOn").checked = prefs.loader.on;
  $("avatarOn").checked = prefs.avatar.on;
  $("rippleOn").checked = prefs.ripple.on;
  setSeg("youSeg", prefs.ripple.you);
  setSeg("loaderSeg", prefs.loader.state);
  setSeg("avatarColorSeg", prefs.avatar.color);
  $("sysBoardOn").checked = prefs.board.system;
  $("photoOn").checked = prefs.photo.on;
  $("overlaySelect").value = prefs.photo.overlay;
  field.enabled = prefs.field.on;
  field.strength = prefs.field.strength;
  field.rippleEnabled = prefs.ripple.on;
  $("avatarClear").disabled = !avatarImg;
}

function applyAll() {
  save();
  setSeg("modeSeg", prefs.mode);
  applyTheme();
  applyMotion();
  applyMaterial();
  applySystemBoard();
  applyLoader();
  applyPhoto();
  renderWallpaperButtons();
  paintDesk();
  applyScene();
  renderAvatars();
  renderNextNote();
  ht.cacheKey = "";
  renderHalftone();
}

/* ------------------------------------------------------------------ boot */

async function restoreImages() {
  const load = async (slot) => {
    const data = readImage(slot);
    if (!data) return null;
    try {
      return await loadImage(data);
    } catch {
      return null;
    }
  };
  const [w, p, a] = await Promise.all([load("wallpaper"), load("photo"), load("avatar")]);
  wallpaperImg = w;
  avatarImg = a;
  if (p) await setPhoto(p);
  if (!wallpaperImg && prefs.win.wallpaper === "custom") prefs.win.wallpaper = DEFAULTS.win.wallpaper;
}

cg = Chessground(boardEl, {
  fen: START_FEN,
  orientation: "white",
  coordinates: true,
  ranksPosition: "left",
  viewOnly: false,
  animation: { enabled: true, duration: 220 },
  highlight: { lastMove: true, check: true },
  movable: { free: false, color: undefined },
  draggable: { enabled: false },
  drawable: { enabled: false },
  events: { insert: () => requestAnimationFrame(applyBoardColours) }
});

const screenList = await probeScreens();
prefs.screen = fillScreenPicker($("appScreen"), $("appOpen"), screenList, prefs.screen);
contrast = mountContrastPanel($("contrastSec"), {
  preview,
  screens: () => screenList,
  isActive: () => prefs.preview === "app",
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
wireLab();
syncControls();
await restoreImages();
syncControls();
applyAll();
applyPreview();
renderAppStatus();
window.addEventListener("storage", (e) => {
  if (e.key === APP_KEYS.bg || e.key === null) renderAppStatus();
});
const storedEval = prefs.field.eval;
resetGame();
prefs.field.eval = storedEval;
$("evalSlider").value = String(storedEval);
$("evalOut").textContent = fmtEval(storedEval);
showEval(storedEval, fmtEval(storedEval));

new ResizeObserver(scheduleLayout).observe(panel);
let deskFrame = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(deskFrame);
  deskFrame = requestAnimationFrame(paintDesk);
}).observe($("stage"));
