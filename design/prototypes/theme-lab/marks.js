/*
 * Move-quality marks: the app's badge glyphs (features/board/MoveMarkGlyph.tsx) as SVG strings,
 * drawn in a 0–100 circle filled with var(--color-mark-<kind>).
 * "best" has no token or glyph in the app (it shows a "Best" badge instead); the lab draws it as a
 * star on the accent so it can sit in the legend — flagged as a gap, not a proposal.
 */

const WEIGHT = 14;
const TOP = 21;
const DOT_Y = 76;
const DOT_R = 7.5;
const round = (v) => Math.round(v * 100) / 100;
const dot = (cx) =>
  `M${cx - DOT_R} ${DOT_Y}a${DOT_R} ${DOT_R} 0 1 0 ${2 * DOT_R} 0a${DOT_R} ${DOT_R} 0 1 0 ${-2 * DOT_R} 0Z`;

function bang(cx) {
  const bar = [
    `M${cx - 7.5} ${TOP + 4}`,
    `Q${cx - 7.5} ${TOP} ${cx - 3.5} ${TOP}`,
    `H${cx + 3.5}`,
    `Q${cx + 7.5} ${TOP} ${cx + 7.5} ${TOP + 4}`,
    `L${cx + 5} 61`,
    `Q${cx + 4.7} 64 ${cx + 1.7} 64`,
    `H${cx - 1.7}`,
    `Q${cx - 4.7} 64 ${cx - 5} 61`,
    "Z"
  ].join("");
  return `<path d="${bar}${dot(cx)}"/>`;
}

function query(cx, r) {
  const cy = TOP + WEIGHT / 2 + r;
  const angle = (50 * Math.PI) / 180;
  const endX = round(cx + r * Math.cos(angle));
  const endY = round(cy + r * Math.sin(angle));
  const t = { x: -Math.sin(angle), y: Math.cos(angle) };
  const c = { x: round(endX + t.x * 5), y: round(endY + t.y * 5) };
  const hook = `M${cx - r} ${cy}A${r} ${r} 0 1 1 ${endX} ${endY}C${c.x} ${c.y} ${cx} ${round(endY + 4)} ${cx} 57`;
  return `<path d="${hook}" fill="none" stroke="currentColor" stroke-width="${WEIGHT}" stroke-linecap="round" stroke-linejoin="round"/><path d="${dot(cx)}"/>`;
}

function star() {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 13.5 : 30;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${round(50 + r * Math.cos(a))} ${round(54 + r * Math.sin(a))}`;
  });
  return `<path d="M${pts.join("L")}Z" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>`;
}

function book() {
  const page = (spine, edge) => {
    const mid = (spine + edge) / 2;
    return `M${spine} 35Q${mid} 26 ${edge} 30V70Q${mid} 66 ${spine} 76Z`;
  };
  return `<path d="${page(45, 21)}${page(55, 79)}" stroke="currentColor" stroke-width="7" stroke-linejoin="round"/>`;
}

const stroked = `fill="none" stroke="currentColor" stroke-width="${WEIGHT}" stroke-linecap="round" stroke-linejoin="round"`;

const GLYPHS = {
  book: book(),
  brilliant: bang(39) + bang(61),
  great: bang(50),
  best: star(),
  excellent: star(),
  good: `<path d="M26 51L42 67L75 33" ${stroked}/>`,
  miss: `<path d="M32 32L68 68M68 32L32 68" ${stroked}/>`,
  inaccuracy: query(40, 10) + bang(70),
  mistake: query(50, 12.5),
  blunder: query(31.5, 10) + query(68.5, 10)
};

export const MARKS = [
  { kind: "brilliant", label: "Brilliant", glyph: "!!" },
  { kind: "great", label: "Great", glyph: "!" },
  { kind: "best", label: "Best", glyph: "★" },
  { kind: "excellent", label: "Excellent", glyph: "" },
  { kind: "good", label: "Good", glyph: "" },
  { kind: "book", label: "Book", glyph: "" },
  { kind: "inaccuracy", label: "Inaccuracy", glyph: "?!" },
  { kind: "mistake", label: "Mistake", glyph: "?" },
  { kind: "blunder", label: "Blunder", glyph: "??" },
  { kind: "miss", label: "Miss", glyph: "" }
];

/** Fill for a mark: its token, or the accent for "best" (no token exists). */
export const markFill = (kind) => (kind === "best" ? "var(--color-accent-strong)" : `var(--color-mark-${kind})`);

/** A mark disc as an SVG string. */
export function markDisc(kind, cls = "mark-disc") {
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="${markFill(kind)}"/><g fill="currentColor">${GLYPHS[kind]}</g></svg>`;
}
