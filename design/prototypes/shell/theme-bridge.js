// Theme bridge: applies what the theme lab and the background lab saved to whichever app screen is
// open. shell.js loads it. The labs write resolved snapshots to localStorage; this file reads them,
// keeps only known keys and well-formed values (storage is untrusted), and sets CSS variables and a
// few layers. With nothing saved it changes nothing, so every screen keeps its built-in look.
// A `storage` event (another tab, or a lab around this page in an iframe) re-applies live.
//
// Storage contract (written by theme-lab/app.js and background-lab/app.js):
//   ashwamat:theme       { v: 1, mode: "dark"|"light", colors: { <token>: <css colour> },
//                          fonts: { sans, mono, display: <font-family stack>, displayWeight, features, css: [<url>] },
//                          density: "compact"|"comfortable", radius: "6"|"8",
//                          board: { light, dark, at }, pieces: <set id> }
//   ashwamat:background  { v: 1, material: "solid"|"vibrancy"|"mica", tint: 0.2–0.95, wallpaper: <id>|"none",
//                          photo: { on, blur: 0–24, overlay: { dark, light } },
//                          systemBoard: { at, dark: { light, dark }, light: { light, dark } } | null,
//                          effects: { motion: "system"|"reduce"|"full",
//                            halftone: { on, subject: "knight"|"opera", pieces, spacing, min, max, angle, strength },
//                            field: { on, strength }, ripple: { on, you: "white"|"black" }, loader: { on },
//                            avatar: { on, color: "brand"|"neutral", dots, contrast } } | null }
//   ashwamat:background:wallpaper   the wallpaper as a data:image URL
//   ashwamat:background:photo       the photo as a data:image URL
//   ashwamat:background:avatar      the user's photo for the halftone picture, as a data:image URL
// The effects are drawn by lab-effects.js, loaded only when some are on; screens host them with data
// attributes (see that file). The house patterns and loaders are patterns.js: on by default, the saved
// loader / halftone / motion switches override them; every refresh fires "ash:theme" so they repaint.
(() => {
  const KEYS = {
    theme: "ashwamat:theme",
    bg: "ashwamat:background",
    wallpaper: "ashwamat:background:wallpaper",
    photo: "ashwamat:background:photo",
    avatar: "ashwamat:background:avatar"
  };
  const ROOT = document.documentElement;
  const SCRIPT_URL = document.currentScript?.src || location.href;
  const PIECES_URL = new URL("../theme-lab/pieces/", SCRIPT_URL).href;
  /** The piece set the screens draw from ../home/pieces/ (Staunty); picking it means no swap. */
  const BUILT_IN_PIECES = "staunty";

  /** Colour tokens a snapshot may set: the shell's, plus the theme lab's extras for screens that use them. */
  const COLOR_KEYS = new Set([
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
    "solid-fg",
    "success",
    "success-soft",
    "success-line",
    "danger",
    "danger-soft",
    "danger-line",
    "danger-solid",
    "warn",
    "accent",
    "accent-solid",
    "accent-solid-hover",
    "accent-soft",
    "accent-soft-hover",
    "accent-line",
    "accent-fg",
    "side-white",
    "side-white-fg",
    "side-black",
    "side-black-fg",
    "accent-strong",
    "info",
    "info-soft",
    "warn-soft",
    "caution",
    "chrome-glass",
    "control-glass",
    "control-hover-glass",
    "line-subtle-glass",
    "line-glass",
    "line-strong-glass",
    "danger-soft-glass",
    "fg-muted-glass",
    "fg-subtle-glass",
    "mark-book",
    "mark-book-text",
    "mark-brilliant",
    "mark-great",
    "mark-excellent",
    "mark-good",
    "mark-inaccuracy",
    "mark-mistake",
    "mark-blunder",
    "mark-miss",
    "mark-fg",
    "square-ref",
    "piece-white",
    "piece-black",
    "eval-white",
    "eval-black"
  ]);
  const MATERIALS = ["solid", "vibrancy", "mica"];
  const FONT_ORIGINS = ["https://fonts.googleapis.com/css2", "https://api.fontshare.com/v2/css"];

  /* ---------- reading and checking ---------- */

  const read = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const readJson = (key) => {
    const raw = read(key);
    if (!raw) return null;
    try {
      const v = JSON.parse(raw);
      return v && typeof v === "object" && !Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  };
  const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
  /** A colour CSS accepts, with nothing that could reach outside the value. */
  const isColor = (v) =>
    typeof v === "string" &&
    v.length <= 160 &&
    !/[;{}<>\\]|url\(|var\(/i.test(v) &&
    CSS.supports("color", v);
  /** A font-family list: names, quotes, commas, spaces and hyphens only. */
  const isStack = (v) => typeof v === "string" && v.length <= 240 && /^[\w\s"',.-]+$/.test(v);
  const isFeatures = (v) =>
    typeof v === "string" &&
    v.length <= 80 &&
    /^(normal|("[a-z0-9]{4}"( \d)?)(,\s*"[a-z0-9]{4}"( \d)?)*)$/.test(v);
  const isFontCss = (v) => {
    if (typeof v !== "string" || v.length > 600) return false;
    try {
      const u = new URL(v);
      return FONT_ORIGINS.includes(u.origin + u.pathname);
    } catch {
      return false;
    }
  };
  const isImageData = (v) =>
    typeof v === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
  const num = (v, lo, hi) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
  const pair = (b) =>
    isObj(b) && isColor(b.light) && isColor(b.dark) ? { light: b.light, dark: b.dark } : null;

  function checkTheme(raw) {
    if (!isObj(raw)) return null;
    const t = {
      mode: raw.mode === "light" ? "light" : "dark",
      colors: {},
      fonts: null,
      density: null,
      radius: null,
      board: null,
      pieces: null
    };
    if (isObj(raw.colors))
      for (const [k, v] of Object.entries(raw.colors))
        if (COLOR_KEYS.has(k) && isColor(v)) t.colors[k] = v;
    const f = raw.fonts;
    if (isObj(f)) {
      t.fonts = {
        sans: isStack(f.sans) ? f.sans : null,
        mono: isStack(f.mono) ? f.mono : null,
        display: isStack(f.display) ? f.display : null,
        displayWeight: num(f.displayWeight, 100, 900),
        features: isFeatures(f.features) ? f.features : null,
        css: Array.isArray(f.css) ? f.css.filter(isFontCss).slice(0, 4) : []
      };
    }
    if (raw.density === "compact" || raw.density === "comfortable") t.density = raw.density;
    if (raw.radius === "6" || raw.radius === "8") t.radius = raw.radius;
    const b = pair(raw.board);
    if (b) t.board = { ...b, at: num(raw.board.at, 0, 8.64e15) ?? 0 };
    if (typeof raw.pieces === "string" && /^[a-z0-9-]{1,32}$/.test(raw.pieces))
      t.pieces = raw.pieces;
    return t;
  }

  const bool = (v) => v === true;
  const pick = (v, list) => (list.includes(v) ? v : list[0]);
  function checkEffects(raw) {
    if (!isObj(raw)) return null;
    const o = (k) => (isObj(raw[k]) ? raw[k] : {});
    const h = o("halftone"),
      f = o("field"),
      r = o("ripple"),
      l = o("loader"),
      a = o("avatar");
    const e = {
      motion: pick(raw.motion, ["system", "reduce", "full"]),
      halftone: {
        on: bool(h.on),
        subject: pick(h.subject, ["knight", "opera"]),
        pieces:
          typeof h.pieces === "string" && /^[a-z0-9-]{1,32}$/.test(h.pieces)
            ? h.pieces
            : "cburnett",
        spacing: num(h.spacing, 4, 24) ?? 7,
        min: num(h.min, 0, 0.5) ?? 0,
        max: num(h.max, 0.3, 1.3) ?? 0.95,
        angle: num(h.angle, 0, 90) ?? 45,
        strength: num(h.strength, 0.2, 1.6) ?? 1
      },
      field: { on: bool(f.on), strength: num(f.strength, 0, 1) ?? 0.6 },
      ripple: { on: bool(r.on), you: pick(r.you, ["white", "black"]) },
      loader: { on: bool(l.on) },
      avatar: {
        on: bool(a.on),
        color: pick(a.color, ["brand", "neutral"]),
        dots: num(a.dots, 14, 60) ?? 34,
        contrast: num(a.contrast, 0.6, 2.4) ?? 1.3
      }
    };
    return e.halftone.on || e.field.on || e.ripple.on || e.loader.on || e.avatar.on ? e : null;
  }

  function checkBackground(raw) {
    if (!isObj(raw)) return null;
    const p = isObj(raw.photo) ? raw.photo : {};
    const o = isObj(p.overlay) ? p.overlay : {};
    const sb = isObj(raw.systemBoard) ? raw.systemBoard : null;
    return {
      material: MATERIALS.includes(raw.material) ? raw.material : "solid",
      tint: num(raw.tint, 0.2, 0.95) ?? 0.74,
      wallpaper: raw.wallpaper === "none" ? "none" : "image",
      photo: {
        on: p.on === true,
        blur: num(p.blur, 0, 24) ?? 0,
        overlay: { dark: num(o.dark, 0, 0.95) ?? 0.5, light: num(o.light, 0, 0.95) ?? 0.5 }
      },
      systemBoard:
        sb && pair(sb.dark) && pair(sb.light)
          ? { at: num(sb.at, 0, 8.64e15) ?? 0, dark: pair(sb.dark), light: pair(sb.light) }
          : null,
      effects: checkEffects(raw.effects),
      patterns: checkPatterns(raw.effects)
    };
  }

  /* The house patterns and loaders (patterns.js) are on by default; the background lab's saved switches
     override them: loader off → still dots, halftone off → no decorative pictures, and its motion setting. */
  function checkPatterns(raw) {
    if (!isObj(raw)) return null;
    const h = isObj(raw.halftone) ? raw.halftone : {};
    const l = isObj(raw.loader) ? raw.loader : {};
    return { halftone: h.on !== false, loaders: l.on !== false, motion: pick(raw.motion, ["system", "reduce", "full"]) };
  }
  const PATTERN_DEFAULTS = { halftone: true, loaders: true, motion: "system" };

  /* ---------- theme: tokens, fonts, density, corners, board, pieces ---------- */

  let setProps = new Set();
  const setProp = (name, value, next) => {
    ROOT.style.setProperty(name, value);
    next.add(name);
  };

  function loadFontCss(urls) {
    const want = new Set(urls);
    for (const link of document.querySelectorAll("link[data-ash-font]"))
      if (!want.has(link.href)) link.remove();
    const have = new Set(
      [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href)
    );
    for (const href of want) {
      if (have.has(href)) continue;
      const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href });
      link.dataset.ashFont = "";
      document.head.append(link);
    }
  }

  let pieceSet = null;
  const PIECE_RE = /\/home\/pieces\/([wb][KQRBNP])\.svg$/;
  function swapPiece(img) {
    const original = img.dataset.ashSrc || (PIECE_RE.test(img.src) ? img.src : null);
    if (!original) return;
    const code = PIECE_RE.exec(original)[1];
    const want = pieceSet ? `${PIECES_URL}${pieceSet}/${code}.svg` : original;
    if (pieceSet) img.dataset.ashSrc = original;
    else delete img.dataset.ashSrc;
    if (img.src !== want) img.src = want;
  }
  const swapAll = (root) => {
    if (root.tagName === "IMG") swapPiece(root);
    root.querySelectorAll?.("img").forEach(swapPiece);
  };
  let pieceObserver = null;
  function applyPieces(set) {
    pieceSet = set && set !== BUILT_IN_PIECES ? set : null;
    if (pieceSet && !pieceObserver) {
      pieceObserver = new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === "attributes") swapPiece(r.target);
          else r.addedNodes.forEach((n) => n.nodeType === 1 && swapAll(n));
        }
      });
      pieceObserver.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["src"]
      });
    } else if (!pieceSet && pieceObserver) {
      pieceObserver.disconnect();
      pieceObserver = null;
    }
    swapAll(document.body);
  }

  /* Board coordinates: on each square colour, that colour darkened until it reads at 4.5:1, or lightened
     when even near-black can't (a dark blue square). Measured through a 1×1 canvas, so any CSS colour works. */
  let probe = null;
  function srgb(css) {
    probe ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext(
      "2d",
      { willReadFrequently: true }
    );
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000";
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v / 255);
  }
  const lum = (c) =>
    c
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  function coordOn(square) {
    const sq = srgb(square);
    for (const toward of [0, 1]) {
      for (let t = 0.5; t <= 1.0001; t += 0.05) {
        const c = sq.map((v) => v + (toward - v) * t);
        if (ratio(c, sq) >= 4.6) return `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`;
      }
    }
    return lum(sq) > 0.18 ? "#000" : "#fff";
  }

  function applyTheme(t, bg) {
    const next = new Set();
    if (t) {
      for (const [k, v] of Object.entries(t.colors)) setProp(`--color-${k}`, v, next);
      ROOT.style.colorScheme = t.mode;
      ROOT.dataset.mode = t.mode;
      const f = t.fonts;
      if (f) {
        if (f.sans) setProp("--font-sans", f.sans, next);
        if (f.mono) setProp("--font-mono", f.mono, next);
        if (f.display) setProp("--font-display", f.display, next);
        if (f.displayWeight) setProp("--display-weight", String(f.displayWeight), next);
        if (f.features) setProp("--ident-features", f.features, next);
      }
      loadFontCss(f?.css ?? []);
      // The shell's controls use --radius-md; "8" rounds them like cards. Compact is the shell as drawn.
      if (t.radius === "8") setProp("--radius-md", "8px", next);
      if (t.density === "comfortable") setProp("--spacing-row-data", "36px", next);
      if (t.density) ROOT.dataset.density = t.density;
      else delete ROOT.dataset.density;
    } else {
      ROOT.style.removeProperty("color-scheme");
      delete ROOT.dataset.mode;
      delete ROOT.dataset.density;
      loadFontCss([]);
    }
    // Board squares: the theme lab's board, or the background lab's system board, whichever changed last.
    const mode = t?.mode ?? "dark";
    const sys = bg?.systemBoard;
    const board = sys && (!t?.board || sys.at > t.board.at) ? sys[mode] : t?.board;
    if (board) {
      setProp("--color-board-light", board.light, next);
      setProp("--color-board-dark", board.dark, next);
      setProp("--color-board-coord-l", coordOn(board.light), next);
      setProp("--color-board-coord-d", coordOn(board.dark), next);
    }
    for (const name of setProps) if (!next.has(name)) ROOT.style.removeProperty(name);
    setProps = next;
    applyPieces(t?.pieces ?? null);
  }

  /* ---------- background: window material, wallpaper, photo ---------- */

  const STYLE = `
html[data-ash-bg] .app{background:var(--ash-chrome-bg)}
html[data-ash-bg] #ash-desk,html[data-ash-bg] #ash-dim{position:fixed;pointer-events:none;z-index:-1}
#ash-desk{inset:calc(var(--ash-blur) * -2);background:var(--ash-desk-fill) center/cover no-repeat;filter:blur(var(--ash-blur)) saturate(var(--ash-sat))}
#ash-dim{inset:0;background:var(--color-canvas);opacity:var(--ash-dim)}
html[data-ash-bg~=glass] .app>.sb,html[data-ash-bg~=glass] .app>.tb{--color-control:color-mix(in oklch,var(--color-fg) 9%,transparent);--color-control-hover:color-mix(in oklch,var(--color-fg) 13%,transparent);--color-line-subtle:color-mix(in oklch,var(--color-fg) 7%,transparent);--color-line:color-mix(in oklch,var(--color-fg) 10%,transparent)}
html[data-ash-bg~=photo] .app>.mw,html[data-ash-bg~=photo] .coachcol>div{background:color-mix(in oklch,var(--color-canvas) 40%,transparent)}
html[data-ash-bg~=photo] .app.coach-over .coachcol>div{background:var(--color-canvas)}
`;
  let styleEl = null,
    desk = null,
    dim = null;

  function clearBackground() {
    delete ROOT.dataset.ashBg;
    for (const name of [
      "--ash-desk-fill",
      "--ash-blur",
      "--ash-sat",
      "--ash-dim",
      "--ash-chrome-bg"
    ])
      ROOT.style.removeProperty(name);
    styleEl?.remove();
    desk?.remove();
    dim?.remove();
    styleEl = desk = dim = null;
  }

  function applyBackground(bg, mode) {
    const photoData = bg?.photo.on ? read(KEYS.photo) : null;
    const photo = isImageData(photoData) ? photoData : null;
    if (!bg || (bg.material === "solid" && !photo)) return clearBackground();
    const wall = bg.wallpaper === "image" ? read(KEYS.wallpaper) : null;
    const fill = photo
      ? `url("${photo}")`
      : isImageData(wall)
        ? `url("${wall}")`
        : mode === "light"
          ? "#c9cace"
          : "#2b2c31";
    if (!styleEl) {
      styleEl = Object.assign(document.createElement("style"), { textContent: STYLE });
      styleEl.id = "ash-bg-style";
      document.head.append(styleEl);
    }
    if (!desk) {
      desk = Object.assign(document.createElement("div"), { id: "ash-desk" });
      dim = Object.assign(document.createElement("div"), { id: "ash-dim" });
      desk.setAttribute("aria-hidden", "true");
      dim.setAttribute("aria-hidden", "true");
      document.body.prepend(desk, dim);
    }
    const s = ROOT.style;
    const m = bg.material;
    // Vibrancy: live blur of what's behind the window, which here is a still picture, so a blurred copy
    // looks the same. Mica: the wallpaper blurred much harder and tinted more. Solid over a photo: see-through.
    const blur = m === "vibrancy" ? 30 : m === "mica" ? 80 : bg.photo.blur;
    const alpha = m === "vibrancy" ? bg.tint : m === "mica" ? 0.5 + 0.45 * bg.tint : 0.4;
    s.setProperty("--ash-desk-fill", fill);
    s.setProperty(
      "--ash-blur",
      `${photo && m === "solid" ? bg.photo.blur : photo ? Math.max(blur, bg.photo.blur) : blur}px`
    );
    s.setProperty("--ash-sat", m === "vibrancy" ? "1.8" : m === "mica" ? "1.3" : "1");
    s.setProperty("--ash-dim", String(photo ? bg.photo.overlay[mode] : 0));
    s.setProperty(
      "--ash-chrome-bg",
      `color-mix(in oklch, var(--color-chrome) ${Math.round(alpha * 100)}%, transparent)`
    );
    ROOT.dataset.ashBg =
      [m === "solid" ? "" : "glass", photo ? "photo" : ""].filter(Boolean).join(" ") || "on";
  }

  /* ---------- run ---------- */

  /* ---------- dot effects (lab-effects.js) ---------- */

  let effects = null;
  function applyEffects(e) {
    if (!e && !effects) return;
    const avatar = e?.avatar.on ? read(KEYS.avatar) : null;
    effects ??= import(new URL("lab-effects.js", SCRIPT_URL).href);
    effects
      .then((m) => m.applyEffects(e, isImageData(avatar) ? avatar : null))
      .catch((err) => console.warn("Lab effects failed to load", err));
  }

  function refresh() {
    const theme = checkTheme(readJson(KEYS.theme));
    const bg = checkBackground(readJson(KEYS.bg));
    applyTheme(theme, bg);
    applyBackground(bg, theme?.mode ?? "dark");
    applyEffects(bg?.effects ?? null);
    if (ROOT.getAttribute("style") === "") ROOT.removeAttribute("style");
    // patterns.js re-reads its colours and switches (it may load after this: it reads __ashPatternsCfg then)
    const patterns = bg?.patterns ?? PATTERN_DEFAULTS;
    window.__ashPatternsCfg = patterns;
    dispatchEvent(new CustomEvent("ash:theme", { detail: { patterns } }));
  }

  const start = () => {
    refresh();
    addEventListener("storage", (e) => {
      if (e.key === null || Object.values(KEYS).includes(e.key)) refresh();
    });
  };
  if (document.body) start();
  else addEventListener("DOMContentLoaded", start, { once: true });
  window.ashThemeBridge = { refresh, keys: KEYS };
})();
