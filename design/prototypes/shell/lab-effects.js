/*
 * The background lab's dot effects on the real app screens. theme-bridge.js imports this only when the
 * background lab has saved them, and calls applyEffects() again whenever the saved choices or the theme
 * change. Screens opt in with data attributes; nothing here restyles a screen beyond its hosts.
 *
 *   [data-halftone="banner"|"empty"]  a quiet halftone picture behind the host's content
 *   [data-eval-field]                 the evaluation dot field behind the host's panels; reads data-eval
 *                                     (pawns, White's view) and skips [data-field-exclude] (the board)
 *   [data-eval-field="ripple"]        the same host with the move ripple only (Play: a live game shows no
 *                                     evaluation)
 *   window "ash:move" event           { sq: "e4", side: "w"|"b", mine?: boolean } ripples from that square
 *                                     of the board when it was the user's move
 *   [data-dot-loader="starting"|"analysing"]  drawn by patterns.js (the house loaders), on by default;
 *                                     the lab's loader switch reaches it through theme-bridge.js
 *   [data-avatar="me"]                the user's picture as dots, from the background lab's photo
 */
import {
  drawCover,
  drawDots,
  drawKnight,
  drawPosition,
  inkTable,
  layoutDots,
  loadImage,
  loadSvg,
  makeMask
} from "../background-lab/halftone.js";
import { EvalField, fitCanvas, motion, wakeAll } from "../background-lab/dots.js";
import { mixRgb, parseColor, rgbCss } from "../background-lab/color.js";

const ROOT_URL = new URL("../", import.meta.url).href;
const KNIGHT = `${ROOT_URL}background-lab/assets/knight-mark.svg`;
const PIECE_KEYS = ["wP", "wN", "wB", "wR", "wQ", "wK", "bP", "bN", "bB", "bR", "bQ", "bK"];
const OPERA_FINAL_FEN = "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17";

const STYLE = `
.ash-ht,.ash-fx{isolation:isolate}
canvas.ash-ht-c,canvas.ash-field-c{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
[data-halftone=empty]>canvas.ash-ht-c{-webkit-mask-image:linear-gradient(90deg,transparent 45%,#000 85%);mask-image:linear-gradient(90deg,transparent 45%,#000 85%)}
.ash-av{position:relative;overflow:hidden;color:transparent!important;background:var(--color-surface)!important}
.ash-av>img{visibility:hidden}
canvas.ash-av-c{position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;pointer-events:none}
`;

let cfg = null;
let avatarImg = null;
let avatarSrc = null;
let styleEl = null;
let observer = null;
let scanFrame = 0;
const resize = new ResizeObserver((entries) => entries.forEach((e) => renderHost(e.target)));
const fields = new Map(); // host -> EvalField
const reduceQuery = matchMedia("(prefers-reduced-motion: reduce)");

/** A token as painted on `el` (screens may scope tokens, as Home's banner does). */
const tok = (el, name) =>
  parseColor(getComputedStyle(el).getPropertyValue(`--color-${name}`).trim() || "#808080").rgb;
const mode = () => (document.documentElement.dataset.mode === "light" ? "light" : "dark");

function setMotion() {
  const m = cfg?.motion ?? "system";
  motion.reduced = m === "reduce" || (m === "system" && reduceQuery.matches);
  const was = motion.paused;
  motion.paused = document.hidden;
  if (was && !motion.paused) wakeAll();
}
reduceQuery.addEventListener("change", setMotion);
document.addEventListener("visibilitychange", setMotion);

const ensurePositioned = (host) => {
  if (getComputedStyle(host).position === "static") host.style.position = "relative";
};
const ownCanvas = (host, cls, prepend = true) => {
  let c = host.querySelector(`:scope > canvas.${cls}`);
  if (!c) {
    c = document.createElement("canvas");
    c.className = cls;
    c.setAttribute("aria-hidden", "true");
    if (prepend) host.prepend(c);
    else host.append(c);
  }
  return c;
};

/* ---------- halftone picture ---------- */

const ht = { knight: null, pieces: {} };
const masks = new WeakMap();

async function htAssets(h) {
  if (h.subject === "knight") {
    ht.knight ??= await loadSvg(KNIGHT, 1024);
    return;
  }
  if (ht.pieces[h.pieces]) return;
  const entries = await Promise.all(
    PIECE_KEYS.map((k) =>
      loadSvg(`${ROOT_URL}theme-lab/pieces/${h.pieces}/${k}.svg`, 256).then((img) => [k, img])
    )
  );
  ht.pieces[h.pieces] = Object.fromEntries(entries);
}

/** Banner: the picture fills the right of the banner. Empty states: a smaller one at the right. */
function subjectRect(kind, subject, W, H) {
  const aspect = 480 / 573;
  if (kind === "banner") {
    if (subject === "knight") {
      const h = H * 0.96;
      const w = h * aspect;
      return { x: Math.max(W - w * 0.95, W * 0.42), y: H * 0.07, w, h };
    }
    const s = Math.min(H * 0.84, W * 0.5);
    return { x: W - s - Math.max(24, W * 0.05), y: (H - s) / 2, w: s, h: s };
  }
  const s = Math.min(H * 0.92, W * 0.42);
  const w = subject === "knight" ? s * aspect : s;
  return { x: W - w - Math.max(8, W * 0.03), y: (H - s) / 2, w, h: s };
}

function htColours(host) {
  const canvas = tok(host, "canvas");
  const lo = tok(host, "line-subtle");
  const hi = tok(host, "line");
  const strong = tok(host, "line-strong");
  const st = cfg.halftone.strength;
  return Array.from({ length: 6 }, (_, b) => {
    const c = mixRgb(lo, hi, (b + 0.5) / 6);
    return rgbCss(st <= 1 ? mixRgb(canvas, c, st) : mixRgb(c, strong, Math.min(1, (st - 1) * 1.2)));
  });
}

async function renderHalftone(host) {
  const h = cfg?.halftone;
  if (!h?.on) return;
  const token = (host.ashHtToken = (host.ashHtToken ?? 0) + 1);
  try {
    await htAssets(h);
  } catch (err) {
    console.warn("Halftone picture failed to load", err);
    return;
  }
  if (token !== host.ashHtToken || !cfg?.halftone?.on) return;
  const canvas = ownCanvas(host, "ash-ht-c");
  const { ctx, width: W, height: H } = fitCanvas(canvas);
  if (W < 2 || H < 2) return;
  const kind = host.dataset.halftone === "banner" ? "banner" : "empty";
  const key = [kind, h.subject, h.pieces, Math.round(W), Math.round(H)].join("|");
  let m = masks.get(host);
  if (m?.key !== key) {
    const scale = Math.min(1, 1400 / Math.max(W, H));
    const { canvas: mask, ctx: mctx } = makeMask(W * scale, H * scale);
    mctx.scale(scale, scale);
    const rect = subjectRect(kind, h.subject, W, H);
    if (h.subject === "knight") drawKnight(mctx, ht.knight, rect);
    else drawPosition(mctx, OPERA_FINAL_FEN, ht.pieces[h.pieces], rect);
    m = { key, table: inkTable(mask), scale };
    masks.set(host, m);
  }
  const dots = layoutDots(m.table, {
    width: W,
    height: H,
    spacing: h.spacing,
    angle: h.angle,
    minSize: Math.min(h.min, h.max),
    maxSize: h.max,
    scale: m.scale
  });
  const colours = htColours(host);
  canvas.dataset.ink = colours.at(-1); // the strongest dot, for the labs' contrast checker
  ctx.clearRect(0, 0, W, H);
  drawDots(ctx, dots, colours);
}

/* ---------- evaluation field and ripple ---------- */

function fieldFor(host) {
  let f = fields.get(host);
  if (!f) {
    f = new EvalField(ownCanvas(host, "ash-field-c"));
    fields.set(host, f);
  }
  return f;
}

function layoutField(host) {
  const f = fieldFor(host);
  const rippleOnly = host.dataset.evalField === "ripple"; // a live game: no evaluation to show
  f.enabled = cfg.field.on && !rippleOnly;
  f.strength = cfg.field.strength;
  f.rippleEnabled = cfg.ripple.on;
  const muted = tok(host, "fg-muted");
  const strong = rgbCss(mixRgb(tok(host, "line-strong"), muted, 0.3));
  if (rippleOnly) delete f.canvas.dataset.ink;
  else f.canvas.dataset.ink = strong; // the strongest dot, for the labs' contrast checker
  f.setColors({
    faint: rgbCss(tok(host, "line-subtle")),
    mid: rgbCss(tok(host, "line")),
    strong,
    ripple: rgbCss(tok(host, "accent"), 0.85)
  });
  f.resize();
  const ex = host.querySelector("[data-field-exclude]");
  if (ex) {
    const p = host.getBoundingClientRect();
    const r = ex.getBoundingClientRect();
    const m = 14;
    f.exclude = {
      x: r.left - p.left - m,
      y: r.top - p.top - m,
      w: r.width + 2 * m,
      h: r.height + 2 * m
    };
  } else f.exclude = null;
  const ev = parseFloat(host.dataset.eval);
  f.setEval(Number.isFinite(ev) ? ev : 0);
}

addEventListener("ash:move", (e) => {
  if (!cfg?.ripple?.on) return;
  const { sq, side, mine } = e.detail ?? {};
  if (typeof sq !== "string" || (side !== "w" && side !== "b")) return;
  // a screen that knows whose move it was says so; otherwise the lab's "You play" decides
  if (!(typeof mine === "boolean" ? mine : (side === "w" ? "white" : "black") === cfg.ripple.you))
    return;
  for (const [host, f] of fields) {
    const el = host.querySelector(`[data-field-exclude] [data-sq="${CSS.escape(sq)}"]`);
    if (!el) continue;
    const p = host.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    f.ripple(r.left - p.left + r.width / 2, r.top - p.top + r.height / 2);
  }
});

/* ---------- avatar ---------- */

function renderAvatar(host) {
  const a = cfg.avatar;
  const canvas = ownCanvas(host, "ash-av-c", true);
  const { ctx, width } = fitCanvas(canvas);
  if (width < 4 || !avatarImg) return;
  const across = Math.max(7, Math.min(a.dots, Math.floor(width / 2.4)));
  const M = across * 6;
  const { canvas: mask, ctx: mctx } = makeMask(M, M);
  drawCover(mctx, avatarImg, M, M);
  const table = inkTable(mask, { invert: mode() === "light", contrast: a.contrast });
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
  ctx.clearRect(0, 0, width, width);
  drawDots(ctx, dots, [
    rgbCss(a.color === "brand" ? tok(host, "accent") : tok(host, "fg-secondary"))
  ]);
}

/* ---------- hosts ---------- */

const SELECTOR = "[data-halftone],[data-eval-field],[data-avatar=me]";

function renderHost(host) {
  if (!cfg || !host.isConnected) return;
  if (host.matches("[data-halftone]") && host.classList.contains("ash-ht")) renderHalftone(host);
  if (host.matches("[data-eval-field]") && host.classList.contains("ash-fx")) layoutField(host);
  if (host.matches("[data-avatar=me]") && host.classList.contains("ash-av")) renderAvatar(host);
}

function release(host) {
  host.classList.remove("ash-ht", "ash-fx", "ash-av");
  host
    .querySelectorAll(
      ":scope > canvas.ash-ht-c, :scope > canvas.ash-field-c, :scope > canvas.ash-av-c"
    )
    .forEach((c) => c.remove());
  fields.get(host)?.stop();
  fields.delete(host);
  resize.unobserve(host);
}

function scan() {
  scanFrame = 0;
  for (const host of fields.keys()) if (!host.isConnected) release(host);
  for (const host of document.querySelectorAll(SELECTOR)) {
    const want = {
      "ash-ht": host.matches("[data-halftone]") && !!cfg?.halftone?.on,
      "ash-fx":
        host.matches("[data-eval-field]") &&
        !!(host.dataset.evalField === "ripple"
          ? cfg?.ripple?.on
          : cfg?.field?.on || cfg?.ripple?.on),
      "ash-av": host.matches("[data-avatar=me]") && !!cfg?.avatar?.on && !!avatarImg
    };
    const any = Object.values(want).some(Boolean);
    if (!any) {
      if ([...host.classList].some((c) => c in want)) release(host);
      continue;
    }
    for (const [cls, on] of Object.entries(want)) {
      if (on === host.classList.contains(cls)) continue;
      if (!on) {
        release(host);
        break;
      }
      host.classList.add(cls);
      if (cls !== "ash-av") ensurePositioned(host);
    }
    resize.observe(host);
    renderHost(host);
  }
}
const scheduleScan = () => {
  if (!scanFrame) scanFrame = requestAnimationFrame(scan);
};

const attrObserver = new MutationObserver((records) => {
  for (const r of records) {
    const host = r.target;
    if (r.attributeName === "data-eval" && fields.has(host))
      fields.get(host).setEval(parseFloat(host.dataset.eval) || 0);
  }
});

/**
 * Apply the saved effects (null removes them). `avatar` is the photo as a data URL, or null.
 * Called again after every theme change, so the dots pick up the new colours.
 */
export async function applyEffects(effects, avatar) {
  cfg = effects;
  setMotion();
  if (avatar !== avatarSrc) {
    avatarSrc = avatar;
    avatarImg = null;
    if (avatar) {
      try {
        avatarImg = await loadImage(avatar);
      } catch {
        avatarImg = null;
      }
    }
  }
  if (cfg && !styleEl) {
    styleEl = Object.assign(document.createElement("style"), { textContent: STYLE });
    styleEl.id = "ash-fx-style";
    document.head.append(styleEl);
    observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true });
    attrObserver.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-eval"]
    });
  }
  if (!cfg) {
    document.querySelectorAll(".ash-ht,.ash-fx,.ash-av").forEach(release);
    observer?.disconnect();
    attrObserver.disconnect();
    styleEl?.remove();
    styleEl = observer = null;
    return;
  }
  // a theme or setting change: drop cached masks' colours by re-rendering every host
  for (const host of document.querySelectorAll(".ash-ht,.ash-fx,.ash-av")) renderHost(host);
  scan();
}
