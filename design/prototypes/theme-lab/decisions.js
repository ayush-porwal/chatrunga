/*
 * Decisions view: the open calls in design/colour-system.md (section 9's open questions, section 0
 * point 1, section 5 and the Slate delta), each drawn as option A (Fable's proposal) beside option B.
 * B changes only the one thing named; everything else on it is the proposal. Every colour is copied
 * from the doc. Where the doc gives no value, the comment beside it says what stands in.
 * The page is always drawn in the Ashwamat family (the Slate delta), in the lab's Dark or Light mode.
 */

import { BOARD_THEMES, boardTheme, paintBoard } from "./boards.js";
import { markDisc } from "./marks.js";

/* ------------------------------------------------------------------ colour maths
 * The doc's method: OKLCH gamut-mapped to sRGB by lowering chroma, Machado 2009 at full severity
 * (applied to linear RGB), ΔE = OKLab distance × 100. It reproduces the doc's section 7 numbers.
 */

function oklchToLinear(L, C, H) {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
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
const clamp01 = (c) => Math.min(1, Math.max(0, c));

/** OKLCH to linear sRGB, lowering chroma until it fits. */
function mapToGamut(L, C, H) {
  if (inGamut(oklchToLinear(L, C, H))) return oklchToLinear(L, C, H).map(clamp01);
  let lo = 0;
  let hi = C;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinear(L, mid, H))) lo = mid;
    else hi = mid;
  }
  return oklchToLinear(L, lo, H).map(clamp01);
}

const encode = (c) => {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(clamp01(v) * 255).toString(16).padStart(2, "0");
};
const toHex = (rgb) => `#${rgb.map(encode).join("")}`;
const decode = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const hexToLinear = (hex) => [1, 3, 5].map((i) => decode(parseInt(hex.slice(i, i + 2), 16) / 255));

/** Machado, Oliveira and Fernandes 2009, severity 1.0. Also written into index.html's SVG filters. */
const MACHADO = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998]
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881]
  ]
};
const simulate = (rgb, kind) =>
  kind === "normal" ? rgb : MACHADO[kind].map((r) => clamp01(r[0] * rgb[0] + r[1] * rgb[1] + r[2] * rgb[2]));

function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

function deltaE(hexA, hexB, kind = "normal") {
  const a = oklab(simulate(hexToLinear(hexA), kind));
  const b = oklab(simulate(hexToLinear(hexB), kind));
  return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const hexOf = ([L, C], H) => toHex(mapToGamut(L, C, H));

/* ------------------------------------------------------------------ the doc's values */

/** Two-tone board marks (Slate delta: ink #0f0f12, white #f3f3f6, which replaces ivory). */
const INK = "15 15 18";
const WHITE = "243 243 246";

/** Section 5's tint table: last-move and selected tints per board theme. */
const TINTS = {
  brown: { last: "rgb(214 191 32 / 0.6)", selected: "rgb(93 97 224 / 0.5)" },
  green: { last: "rgb(204 205 34 / 0.6)", selected: "rgb(93 97 224 / 0.5)" },
  blue: { last: "rgb(179 159 25 / 0.45)", selected: "rgb(93 97 224 / 0.6)" },
  purple: { last: "rgb(179 159 25 / 0.45)", selected: "rgb(150 162 252 / 0.6)" },
  gray: { last: "rgb(250 223 40 / 0.55)", selected: "rgb(93 97 224 / 0.6)" },
  rose: { last: "rgb(200 178 30 / 0.6)", selected: "rgb(93 97 224 / 0.6)" },
  newspaper: { last: "rgb(214 191 32 / 0.6)", selected: "rgb(93 97 224 / 0.5)" },
  wood: { last: "rgb(179 159 25 / 0.6)", selected: "rgb(93 97 224 / 0.5)" },
  walnut: { last: "rgb(250 223 40 / 0.6)", selected: "rgb(93 97 224 / 0.5)" },
  slate: { last: "rgb(179 159 25 / 0.5)", selected: "rgb(122 131 251 / 0.55)" },
  sapphire: { last: "rgb(179 159 25 / 0.45)", selected: "rgb(189 199 253 / 0.6)" }
};

/**
 * The fallback's selection ring (section 5, the coach's square reference): 2px white inside 1px ink.
 * The fallback names "the sun family for both tints" but no separate sun value for selection, so the
 * selected square takes the theme's last-move tint and the ring tells them apart.
 */
const RING = `inset 0 0 0 1px rgb(${INK}), inset 0 0 0 3px rgb(${WHITE})`;

/**
 * Legal-move dots. Two-tone: ink core at α 0.66, white rim at α 0.75 (section 5). The doc gives no rim
 * width; 5% of the gradient's radius (about 1.6px on a 45px square) stands in. Today's: the app's dot.
 */
const DOTS = {
  twoTone: {
    dot: `radial-gradient(rgb(${INK} / 0.66) 19%, rgb(${WHITE} / 0.75) calc(19% + 1px) 24%, rgb(${WHITE} / 0) calc(24% + 1px))`,
    capture: `radial-gradient(transparent 72%, rgb(${WHITE} / 0.75) calc(72% + 1px) 77%, rgb(${INK} / 0.66) calc(77% + 1px))`
  },
  today: {
    dot: "radial-gradient(rgb(22 26 20 / 0.26) 19%, rgb(22 26 20 / 0) calc(19% + 1px))",
    capture: "radial-gradient(transparent 0%, transparent 77%, rgb(22 26 20 / 0.26) calc(77% + 1px))"
  }
};

/** Status ramps, steps 9 (solid), 11 (text) and 3 (soft), as [L, C] per mode (section 2). */
const HUES = { success: 160, warn: 80, poor: 52, danger: 25 };
const STATUS = {
  dark: {
    solid: { success: [0.73, 0.135], warn: [0.8, 0.135], poor: [0.67, 0.135], danger: [0.61, 0.15] },
    text: { success: [0.81, 0.105], warn: [0.88, 0.105], poor: [0.77, 0.105], danger: [0.72, 0.105] },
    soft: { success: [0.285, 0.05], warn: [0.285, 0.05], danger: [0.285, 0.05] }
  },
  light: {
    solid: { success: [0.52, 0.113], warn: [0.535, 0.106], poor: [0.465, 0.115], danger: [0.4, 0.15] },
    text: { success: [0.45, 0.098], warn: [0.47, 0.093], poor: [0.4, 0.099], danger: [0.34, 0.132] },
    soft: { success: [0.94, 0.035], warn: [0.94, 0.035], danger: [0.94, 0.029] }
  }
};

/**
 * Hex per status for one mode. "equal": the doc gives no values for equal lightness, so every hue takes
 * success's lightness and chroma at each step (its "distance 3.1" for success vs danger under
 * deuteranopia comes out at 3.2 this way).
 */
function statusHexes(mode, equal) {
  const ramp = STATUS[mode];
  const pick = (step, k) => (equal && step !== "soft" ? ramp[step].success : ramp[step][k]);
  const out = {};
  for (const step of ["solid", "text", "soft"]) {
    out[step] = Object.fromEntries(Object.keys(ramp[step]).map((k) => [k, hexOf(pick(step, k), HUES[k])]));
  }
  return out;
}

function statusVars(mode, equal) {
  const { solid, text, soft } = statusHexes(mode, equal);
  return {
    "--color-mark-good": solid.success,
    "--color-mark-excellent": solid.success,
    "--color-mark-inaccuracy": solid.warn,
    "--color-mark-mistake": solid.poor,
    "--color-mark-blunder": solid.danger,
    "--color-mark-miss": solid.danger,
    "--dec-text-good": text.success,
    "--dec-text-inaccuracy": text.warn,
    "--dec-text-mistake": text.poor,
    "--dec-text-blunder": text.danger,
    "--color-success": text.success,
    "--color-warn": text.warn,
    "--color-danger": text.danger,
    "--color-success-soft": soft.success,
    "--color-warn-soft": soft.warn,
    "--color-danger-soft": soft.danger
  };
}

/** The ordinal pairs section 7 measures, plus success vs warn text. */
const PAIRS = [
  ["Good", "Inaccuracy", "solid", "success", "warn"],
  ["Good", "Mistake", "solid", "success", "poor"],
  ["Good", "Blunder", "solid", "success", "danger"],
  ["Inaccuracy", "Mistake", "solid", "warn", "poor"],
  ["Mistake", "Blunder", "solid", "poor", "danger"],
  ["Success text", "Warning text", "text", "success", "warn"]
];
/** Section 4: "8 is visible at a glance". */
const GLANCE = 8;
const VIEWS = [
  ["normal", "Normal"],
  ["deutan", "Deuteranopia"],
  ["protan", "Protanopia"]
];

/**
 * App icon grounds. The owner chose indigo; the doc names no step for the icon, so the light-mode
 * accent-solid (step 9, oklch 0.52 0.19 277) stands in: the deepest indigo that is still the brand.
 */
const ICON = {
  indigo: { ground: "#5354d3", label: "Indigo, accent step 9 (oklch 0.52 0.19 277)" },
  ink: { ground: "#0f0f12", label: "Ink, today (#0f0f12)" },
  knight: `rgb(${WHITE})`
};

/** Scholar's trap after 3…Nf6: the queen on h5 has quiet moves on both square colours and three captures. */
const SCHOLAR = {
  fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
  lastMove: ["g8", "f6"],
  select: "h5",
  dests: new Map([["h5", ["h6", "h7", "h4", "h3", "g5", "f5", "e5", "g6", "f7", "g4", "f3", "e2", "d1"]]])
};

/* ------------------------------------------------------------------ markup */

const option = (key, label, body, attrs = "") =>
  `<div class="dec-opt" data-opt="${key}" ${attrs}>
    <div class="dec-opt-head"><span class="dec-key">${key}</span>${label}</div>
    ${body}
  </div>`;

function question({ n, id, title, caption, tools = "", body }) {
  return `<section class="dec-q" id="dec-${id}" aria-labelledby="dec-${id}-t">
    <header class="dec-q-head">
      <span class="dec-n mono">${n}</span>
      <div class="dec-q-text"><h2 id="dec-${id}-t">${title}</h2><p>${caption}</p></div>
      ${tools}
    </header>
    ${body}
  </section>`;
}

const boardSlot = (id, label) =>
  `<figure class="dec-fig"><div class="dec-board" data-board="${id}"></div>${label ? `<figcaption>${label}</figcaption>` : ""}</figure>`;

/** A broadcast player line (broadcast-parts.tsx PlayerLine) and its clock box. */
const playerLine = ({ side, title, name, rating, clock, active }) =>
  `<span class="bc-row">
    <span class="bc-player">
      <span class="bc-dot ${side}"></span>
      <span class="bc-title">${title}</span>
      <span class="bc-name">${name}</span>
      <span class="bc-rating">${rating}</span>
    </span>
    <span class="bc-clock mono${active ? " is-active" : ""}">${clock}</span>
  </span>`;

const broadcastCard = (id) =>
  `<div class="bc-card">
    ${playerLine({ side: "black", title: "IM", name: "Lena Petrova", rating: "2488", clock: "1:12:40" })}
    <div class="dec-board dec-board-sm" data-board="${id}"></div>
    ${playerLine({ side: "white", title: "GM", name: "Arjun Rao", rating: "2741", clock: "0:58:03", active: true })}
    <span class="bc-foot"><span>Board 1</span><span class="mono">+1.4</span></span>
  </div>`;

/** The podium over a finished event's banner (BroadcastsPage.tsx): always on a dark scrim. */
const podium = () =>
  `<div class="bc-podium">
    <span class="bc-podium-row"><svg class="ic bc-trophy"><use href="#i-trophy"/></svg><b>Arjun Rao</b><span class="mono">7½</span></span>
    <span class="bc-podium-row"><span class="bc-rank">2</span><b>Lena Petrova</b><span class="mono">7</span></span>
    <span class="bc-podium-row"><span class="bc-rank">3</span><b>Sofia Mendes</b><span class="mono">6½</span></span>
  </div>`;

const STATUS_MOVES = [
  ["7.", ["Bd3", "excellent"], ["cxd4", "inaccuracy"]],
  ["10.", ["Be3", null], ["Be6", "mistake"]],
  ["15.", ["Bxf6", null], ["gxf6", "blunder"]]
];

function statusPanel() {
  const marks = [
    ["good", "Good"],
    ["inaccuracy", "Inaccuracy"],
    ["mistake", "Mistake"],
    ["blunder", "Blunder"]
  ];
  const moves = STATUS_MOVES.map(
    ([n, ...pair]) =>
      `<span class="n mono">${n}</span>${pair
        .map(([san, mark]) => `<span class="mv"><span class="san">${san}</span>${mark ? markDisc(mark) : ""}</span>`)
        .join("")}`
  ).join("");
  return `<div class="dec-status">
    <div class="dec-marks">${marks
      .map(([k, label]) => `<span class="dec-mark">${markDisc(k, "mark-disc lg")}${label}</span>`)
      .join("")}</div>
    <div class="dec-chips">${marks
      .map(([k, label]) => `<span class="badge dec-chip" style="--chip:var(--dec-text-${k})">${label}</span>`)
      .join("")}</div>
    <div class="moves dec-moves">${moves}</div>
    <div class="badges">
      <span class="badge badge-success">Installed</span>
      <span class="badge badge-warn">Depth 18</span>
      <span class="badge badge-danger">Key rejected</span>
    </div>
    <div class="dec-notices">
      <div class="notice notice-success"><svg class="ic"><use href="#i-check"/></svg><div>Review saved with the game.</div></div>
      <div class="notice notice-warn"><svg class="ic"><use href="#i-alert"/></svg><div>Lc0 isn't installed, so the review used Stockfish only.</div></div>
      <div class="notice notice-danger"><svg class="ic"><use href="#i-circle-alert"/></svg><div><strong>Commentary failed</strong>OpenRouter rejected the key (401).</div></div>
    </div>
    <dl class="dec-de" data-de></dl>
  </div>`;
}

const iconSvg = (ground, size, label) =>
  `<svg class="dec-icon" width="${size}" height="${size}" viewBox="0 0 1024 1024" role="img" aria-label="${label}">
    <rect x="100" y="100" width="824" height="824" rx="185" fill="${ground}"/>
    <use href="#dec-knight" x="277" y="210" width="480" height="573" style="color:${ICON.knight}"/>
  </svg>`;

const iconSet = ({ ground, label }) =>
  `<div class="dec-icons">
    <figure>${iconSvg(ground, 256, `${label}, 1024 px`)}<figcaption>1024 px, shown at 256</figcaption></figure>
    <figure>${iconSvg(ground, 128, `${label}, 128 px`)}<figcaption>128 px</figcaption></figure>
    <figure>${iconSvg(ground, 32, `${label}, 32 px`)}<figcaption>32 px</figcaption></figure>
  </div>
  <p class="dec-fine">${label}</p>`;

function markup(otherBoard) {
  const boardOptions = BOARD_THEMES.filter((b) => b.id !== "brown")
    .map((b) => `<option value="${b.id}"${b.id === otherBoard ? " selected" : ""}>${b.label}</option>`)
    .join("");
  const cvd = `<div class="segmented dec-seg" role="radiogroup" aria-label="Colour vision" data-cvd>${VIEWS.map(
    ([v, label]) => `<button type="button" role="radio" data-value="${v}">${label}</button>`
  ).join("")}</div>`;
  return `
    <header class="dec-top">
      <h1>Decisions</h1>
      <p>Open calls from the colour system (design/colour-system.md). A is Fable's proposal. B changes only the one thing named; the rest of B is the proposal too. Colours are the Ashwamat family; the Dark and Light switch in the lab flips the whole page.</p>
      <nav class="dec-toc" aria-label="Questions">
        <a href="#dec-selection">1 Selection</a><a href="#dec-dots">2 Legal-move dots</a><a href="#dec-status">3 Status colours</a>
        <a href="#dec-titles">4 Titles</a><a href="#dec-light">5 Light mode</a><a href="#dec-icon">6 App icon</a>
      </nav>
    </header>

    ${question({
      n: 1,
      id: "selection",
      title: "Selected square on the brown board",
      caption:
        "A tints the selected square lavender (the brand hue). B tints it the same yellow as the last move and marks it with a white and black ring. Knight on f3 selected, last move …Be6.",
      body: `<div class="dec-opts">
        ${option("A", "Fable's proposal: lavender", boardSlot("q1a"))}
        ${option("B", "Fallback: yellow and a ring", boardSlot("q1b"))}
      </div>`
    })}

    ${question({
      n: 2,
      id: "dots",
      title: "Legal-move dots",
      caption:
        "A draws dots and capture corners in near-black with a white rim, so they reach 3:1 on every square. B keeps today's faint dark dots. Queen on h5 selected: quiet moves on both square colours, captures on e5, f7 and h7.",
      tools: `<label class="dec-pick">Second board<select data-other>${boardOptions}</select></label>`,
      body: `<div class="dec-opts">
        ${option("A", "Fable's proposal: two-tone, heavier", boardSlot("q2a1", "Brown") + boardSlot("q2a2", ""))}
        ${option("B", "Today: subtle", boardSlot("q2b1", "Brown") + boardSlot("q2b2", ""))}
      </div>`
    })}

    ${question({
      n: 3,
      id: "status",
      title: "Status colours: staggered or equal lightness",
      caption:
        "A steps lightness so worse is darker (warning lightest, error darkest) and the steps survive colour blindness. B gives every status the same lightness and leaves hue and glyph to tell them apart.",
      body: `${cvd}<div class="dec-opts" data-cvd-target>
        ${option("A", "Fable's proposal: staggered", statusPanel(), 'data-status="staggered"')}
        ${option("B", "Equal lightness", statusPanel(), 'data-status="equal"')}
      </div>`
    })}

    ${question({
      n: 4,
      id: "titles",
      title: "Player titles and the trophy",
      caption:
        "A shows titles (GM, IM) and the winner's trophy in grey. B shows them in gold, as today, which gives amber a second meaning beside warnings and inaccuracies.",
      body: `<div class="dec-opts">
        ${option("A", "Fable's proposal: neutral", `<div class="dec-titles">${broadcastCard("q4a")}${podium()}</div>`, 'data-title="neutral"')}
        ${option("B", "Today: gold", `<div class="dec-titles">${broadcastCard("q4b")}${podium()}</div>`, 'data-title="gold"')}
      </div>`
    })}

    ${question({
      n: 5,
      id: "light",
      title: "Light mode",
      caption:
        "Nobody has looked at light mode yet. Switch to it to see 1 to 4 on light surfaces; the boards stay the same. The pairs below are the ones that sit under 8 for colour-blind users with A's light values.",
      tools: `<button type="button" class="btn btn-default" data-flip></button>`,
      body: `<p class="dec-note" data-weak-note></p><div class="dec-pairs" data-pairs></div>`
    })}

    ${question({
      n: 6,
      id: "icon",
      title: "App icon",
      caption:
        "The owner chose indigo; this checks it at real sizes. Both use the traced knight from design/brand/knight-mark.svg, without the current icon's outline and shading.",
      body: `<div class="dec-opts">
        ${option("A", "Chosen: indigo ground", iconSet(ICON.indigo))}
        ${option("B", "Today: ink ground", iconSet(ICON.ink))}
      </div>`
    })}`;
}

/* ------------------------------------------------------------------ boards */

function boardLook(themeId, { selection = "tint", dots = "twoTone" } = {}) {
  const tint = TINTS[themeId] ?? TINTS.brown;
  return {
    "--dec-last": tint.last,
    "--dec-sel": selection === "tint" ? tint.selected : tint.last,
    "--dec-sel-ring": selection === "tint" ? "none" : RING,
    "--dec-dot": DOTS[dots].dot,
    "--dec-cap": DOTS[dots].capture
  };
}

/* ------------------------------------------------------------------ view */

/**
 * Build the Decisions view into `root` on first show. Boards are made then, because Chessground
 * measures its element and a hidden one has no size.
 */
export function createDecisions(root, { Chessground, position, pieces, otherBoard = "walnut", onFlip }) {
  const boards = new Map();
  let built = false;
  let mode = "dark";
  let cvd = "normal";
  let other = BOARD_THEMES.some((b) => b.id === otherBoard && b.id !== "brown") ? otherBoard : "walnut";
  let pieceSet = pieces;

  const specs = () => ({
    q1a: { theme: "brown", pos: position, look: {} },
    q1b: { theme: "brown", pos: position, look: { selection: "ring" } },
    q2a1: { theme: "brown", pos: SCHOLAR, look: {} },
    q2a2: { theme: other, pos: SCHOLAR, look: {} },
    q2b1: { theme: "brown", pos: SCHOLAR, look: { dots: "today" } },
    q2b2: { theme: other, pos: SCHOLAR, look: { dots: "today" } },
    q4a: { theme: "brown", pos: { ...position, select: null }, look: {} },
    q4b: { theme: "brown", pos: { ...position, select: null }, look: {} }
  });

  function styleBoard(id) {
    const { host, wrap } = boards.get(id);
    const spec = specs()[id];
    for (const [k, v] of Object.entries(boardLook(spec.theme, spec.look))) host.style.setProperty(k, v);
    paintBoard(wrap, boardTheme(spec.theme));
    const label = host.parentElement.querySelector("figcaption");
    if (label && id.endsWith("2")) label.textContent = boardTheme(spec.theme).label;
  }

  function mountBoards() {
    for (const [id, spec] of Object.entries(specs())) {
      const host = root.querySelector(`[data-board="${id}"]`);
      const wrap = document.createElement("div");
      wrap.className = `cg-wrap piece-set-${pieceSet}`;
      host.append(wrap);
      const { fen, lastMove, dests, select } = spec.pos;
      const cg = Chessground(wrap, {
        fen,
        orientation: "white",
        coordinates: !host.classList.contains("dec-board-sm"),
        ranksPosition: "left",
        turnColor: "white",
        lastMove,
        animation: { enabled: false },
        highlight: { lastMove: true, check: true },
        movable: { free: false, color: "white", dests, showDests: true },
        draggable: { enabled: false },
        drawable: { enabled: false, visible: false },
        events: { insert: () => requestAnimationFrame(() => styleBoard(id)) }
      });
      if (select) cg.selectSquare(select);
      boards.set(id, { host, wrap, cg });
      styleBoard(id);
    }
  }

  /**
   * Boards in whole pixels per square (Chessground draws seams otherwise), as big as the narrowest
   * column allows, so A and B are always the same size.
   */
  function fit(force = false) {
    const small = (host) => host.classList.contains("dec-board-sm");
    const room = { true: 208, false: 416 };
    for (const { host } of boards.values()) {
      room[small(host)] = Math.min(room[small(host)], host.parentElement.clientWidth);
    }
    for (const { host, cg } of boards.values()) {
      const size = Math.max(160, Math.floor(room[small(host)] / 8) * 8);
      if (force || host.style.width !== `${size}px`) {
        host.style.width = `${size}px`;
        host.style.height = `${size}px`;
        cg.redrawAll();
      }
    }
  }

  function renderStatus() {
    for (const opt of root.querySelectorAll("[data-status]")) {
      const equal = opt.dataset.status === "equal";
      for (const [k, v] of Object.entries(statusVars(mode, equal))) opt.style.setProperty(k, v);
      const hex = statusHexes(mode, equal);
      const view = VIEWS.find(([v]) => v === cvd)[1];
      opt.querySelector("[data-de]").innerHTML =
        `<dt>Closest pairs, ${view.toLowerCase()} (ΔE; under ${GLANCE} is hard to tell apart at a glance)</dt>` +
        PAIRS.map(([a, b, step, ka, kb]) => {
          const d = deltaE(hex[step][ka], hex[step][kb], cvd);
          return `<dd class="${d < GLANCE ? "is-weak" : ""}"><span>${a} – ${b}</span><b class="mono">${d < GLANCE ? "under 8: " : ""}${d.toFixed(1)}</b></dd>`;
        }).join("");
    }
    root.querySelector("[data-cvd-target]").dataset.cvd = cvd;
    for (const button of root.querySelectorAll("[data-cvd] button")) {
      button.classList.toggle("is-on", button.dataset.value === cvd);
      button.setAttribute("aria-checked", String(button.dataset.value === cvd));
    }
  }

  /** Question 5: the light pairs under 8 with A's values, computed with the doc's method. */
  function renderLight() {
    const hex = statusHexes("light", false);
    const weak = PAIRS.map(([a, b, step, ka, kb]) => {
      const pair = [hex[step][ka], hex[step][kb]];
      const views = VIEWS.map(([v, label]) => ({ v, label, d: deltaE(...pair, v) }));
      return { a, b, pair, views, worst: Math.min(...views.map((x) => x.d)) };
    }).filter((p) => p.worst < GLANCE);
    const ordinal = weak.filter((p) => !p.a.endsWith("text"));
    root.querySelector("[data-weak-note]").textContent =
      `The doc says ${ordinal.length === 4 ? "four" : ordinal.length} ordinal pairs sit at 6.7 to 7.9 in light mode without naming them; ` +
      `they are ${ordinal.map((p) => `${p.a.toLowerCase()} and ${p.b.toLowerCase()}`).join(", ")}. ` +
      "Success and warning text is the weakest at 5.6 under protanopia. Glyphs and words carry these.";
    root.querySelector("[data-pairs]").innerHTML = weak
      .map(
        (p) => `<div class="dec-pair">
          <span class="dec-pair-name">${p.a} – ${p.b}</span>
          ${p.views
            .map(({ v, label, d }) => {
              const sw = p.pair.map((h) => toHex(simulate(hexToLinear(h), v)));
              return `<span class="dec-pair-view${d < GLANCE ? " is-weak" : ""}" title="${label}">
                <i style="background:${sw[0]}"></i><i style="background:${sw[1]}"></i>
                <small>${label}</small><b class="mono">${d.toFixed(1)}</b></span>`;
            })
            .join("")}
        </div>`
      )
      .join("");
    root.querySelector("[data-flip]").textContent = mode === "light" ? "Show dark" : "Show light";
  }

  async function loadKnight() {
    try {
      const text = await (await fetch("assets/knight-mark.svg")).text();
      const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
      const paths = [...svg.querySelectorAll("path")].map((p) => {
        p.setAttribute("fill", "currentColor");
        return p.outerHTML;
      });
      root.querySelector("#dec-knight").innerHTML = paths.join("");
      root.querySelector("#dec-knight").setAttribute("viewBox", svg.getAttribute("viewBox"));
    } catch {
      for (const icon of root.querySelectorAll(".dec-icons")) icon.insertAdjacentHTML("beforeend", "<p class=\"dec-fine\">Couldn't load assets/knight-mark.svg.</p>");
    }
  }

  function build() {
    root.innerHTML =
      `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><symbol id="dec-knight"></symbol></defs></svg>` +
      markup(other);
    root.querySelector("[data-cvd]").addEventListener("click", (e) => {
      const button = e.target.closest("button[data-value]");
      if (!button) return;
      cvd = button.dataset.value;
      renderStatus();
    });
    root.querySelector("[data-other]").addEventListener("change", (e) => {
      other = e.target.value;
      for (const id of ["q2a2", "q2b2"]) styleBoard(id);
    });
    root.querySelector("[data-flip]").addEventListener("click", () => onFlip(mode === "light" ? "dark" : "light"));
    root.querySelector(".dec-toc").addEventListener("click", (e) => {
      const link = e.target.closest("a[href^='#dec-']");
      if (!link) return;
      e.preventDefault();
      root.querySelector(link.getAttribute("href"))?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    mountBoards();
    loadKnight();
    new ResizeObserver(() => requestAnimationFrame(() => fit())).observe(root);
    built = true;
  }

  return {
    /** Draw the page in the Ashwamat family's colours for `nextMode`. */
    setTheme(nextMode, colors) {
      mode = nextMode;
      for (const [key, value] of Object.entries(colors)) root.style.setProperty(`--color-${key}`, value);
      root.dataset.mode = mode;
      root.style.colorScheme = mode;
      if (built) {
        renderStatus();
        renderLight();
      }
    },
    show() {
      if (!built) {
        build();
        renderStatus();
        renderLight();
      }
      // Redraw every time: while the page was hidden its boards measured zero and lost their layout.
      requestAnimationFrame(() => fit(true));
    },
    setPieces(id) {
      pieceSet = id;
      for (const { wrap } of boards.values()) {
        for (const c of [...wrap.classList]) if (c.startsWith("piece-set-")) wrap.classList.remove(c);
        wrap.classList.add(`piece-set-${id}`);
      }
    }
  };
}
