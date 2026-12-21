/**
 * The hero's game: Gukesh's moves from this middlegame, with both clocks and White's winning chance
 * after each move, played one move a second. Captured pieces line up beside the capturing side's
 * clock; at the end every piece glides back to its start square and the game plays again.
 *
 * Positions are in squares (`--x`, `--y` on each piece), so the board follows `--square` at any size.
 */

const FILES = "abcdefgh";

export const START: readonly (readonly [square: string, piece: string])[] = [
  ["h8", "bR"],
  ["f8", "bB"],
  ["e8", "bK"],
  ["a8", "bR"],
  ["h7", "bP"],
  ["g7", "bP"],
  ["f7", "bP"],
  ["e7", "bP"],
  ["d7", "bN"],
  ["c7", "bQ"],
  ["b7", "bP"],
  ["c5", "bN"],
  ["b5", "wP"],
  ["a5", "bP"],
  ["d4", "bP"],
  ["c4", "wP"],
  ["h3", "wP"],
  ["g3", "wP"],
  ["f3", "wQ"],
  ["d3", "wP"],
  ["a3", "wP"],
  ["g2", "wB"],
  ["f2", "wP"],
  ["h1", "wR"],
  ["e1", "wK"],
  ["c1", "wB"],
  ["b1", "wN"],
  ["a1", "wR"]
];

/** One move per ply; a castling ply moves king and rook ("e1g1:h1f1"). */
const MOVES =
  "e1g1:h1f1 d7e5 f3f4 a8d8 f1d1 g7g6 a3a4 h7h5 b5b6 c7d6 c1a3 f8h6 a3c5 d6c5 f4e4 e5c6 b1a3 d8d7 a3c2 c5b6 a1b1 b6c7 b1b5 e8g8:h8f8 c2a1 f8b8 a1b3 e7e6 b3c5 d7e7 d1b1 c7c8 e4c6".split(
    " "
  );
/** The mover's clock (seconds) after each ply. */
const CLOCKS = [
  2522, 2647, 2253, 2541, 2178, 2386, 1397, 1893, 1308, 1173, 1307, 1168, 1265, 1165, 1261, 1111,
  1202, 926, 1159, 857, 1055, 852, 954, 848, 888, 470, 882, 462, 812, 461, 792, 434, 777
];
/** White's winning chance (%) before the first ply and after each one. */
const WIN = [
  48.9, 48.5, 48.2, 47.5, 48.0, 40.5, 51.5, 51.5, 52.0, 51.1, 51.4, 52.1, 51.9, 51.6, 51.3, 51.6,
  51.7, 51.1, 58.0, 54.6, 53.9, 53.1, 52.9, 53.9, 53.7, 50.6, 53.9, 52.5, 63.5, 63.7, 63.6, 56.0,
  92.4, 92.4
];
const WHITE_START = 2729;
const BLACK_START = 2650;

const MOVE_EVERY = 1100;
const FIRST_MOVE = 900;
const PAUSE_AT_END = 3500;
const GLIDE = 1200;
const GLIDE_STAGGER = 55;
const PAUSE_AFTER_RESET = 1600;
const CAPTURE_FADE = 320;
/** Longer than the glide (0.5 s) and the fade (0.3 s) in hero.css. */
const SETTLE = 600;

function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Board coordinates in squares from a8: [file, rank from the top]. */
export function squareXY(square: string): [number, number] {
  return [FILES.indexOf(square[0] ?? "a"), 8 - Number(square[1])];
}

export const START_VIEW = {
  white: formatClock(WHITE_START),
  black: formatClock(BLACK_START),
  win: WIN[0] ?? 50
};

export type GameUi = {
  board: HTMLElement;
  white: HTMLElement;
  black: HTMLElement;
  whiteClock: HTMLElement;
  blackClock: HTMLElement;
  win: HTMLElement;
};

type Side = "w" | "b";

function place(piece: HTMLElement, x: number, y: number, scale = 1): void {
  piece.style.setProperty("--x", String(x));
  piece.style.setProperty("--y", String(y));
  if (scale === 1) piece.style.removeProperty("--k");
  else piece.style.setProperty("--k", String(scale));
}

function position(piece: HTMLElement): [number, number] {
  return [Number(piece.style.getPropertyValue("--x")), Number(piece.style.getPropertyValue("--y"))];
}

/** Where a side's nth captured piece sits: half size, in a row leftwards from beside its clock. */
function slot(side: Side, index: number): [number, number] {
  return [5.675 - index * 0.375, side === "w" ? 8 : -1];
}

/** Plays the game on the rendered start position; returns a function that stops it. */
export function playGame(ui: GameUi): () => void {
  const timers = new Set<number>();
  const animations: Animation[] = [];
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  const pieces = [...ui.board.querySelectorAll<HTMLElement>("[data-sq]")];
  let at = new Map<string, HTMLElement>();
  const home = () => {
    at = new Map(pieces.map((p) => [p.dataset.sq ?? "", p]));
  };
  home();
  let ply = 0;
  let taken = { w: 0, b: 0 };

  const render = () => {
    let white = WHITE_START;
    let black = BLACK_START;
    for (let j = 0; j < ply; j++) {
      if (j % 2 === 0) white = CLOCKS[j] ?? white;
      else black = CLOCKS[j] ?? black;
    }
    ui.whiteClock.textContent = formatClock(white);
    ui.blackClock.textContent = formatClock(black);
    ui.win.style.width = `${WIN[ply] ?? 50}%`;
    const whiteToMove = ply % 2 === 0;
    ui.white.classList.toggle("is-on", whiteToMove);
    ui.black.classList.toggle("is-on", !whiteToMove);
  };

  // Transitions run only while the game moves a piece (see .is-moving in hero.css).
  const animate = (piece: HTMLElement, change: () => void) => {
    piece.classList.add("is-moving");
    change();
    later(() => piece.classList.remove("is-moving"), SETTLE);
  };

  // A captured piece fades out on its square and fades back in beside the capturing side's clock.
  const take = (piece: HTMLElement, side: Side) => {
    const index = taken[side]++;
    piece.classList.add("is-moving");
    piece.style.opacity = "0";
    later(() => {
      piece.dataset.captured = "";
      piece.classList.remove("is-moving");
      place(piece, ...slot(side, index), 0.5);
      void piece.offsetWidth;
      animate(piece, () => {
        piece.style.opacity = "1";
      });
    }, CAPTURE_FADE);
  };

  const move = (from: string, to: string, side: Side) => {
    const piece = at.get(from);
    if (!piece) return;
    const captured = at.get(to);
    if (captured) take(captured, side);
    animate(piece, () => place(piece, ...squareXY(to)));
    at.set(to, piece);
    at.delete(from);
  };

  const playPly = () => {
    const side: Side = ply % 2 === 0 ? "w" : "b";
    for (const part of (MOVES[ply] ?? "").split(":")) move(part.slice(0, 2), part.slice(2), side);
    ply++;
    render();
  };

  // Back to the start in one movement: moved pieces glide home (short trips first), then the
  // captured ones come back from beside the clocks the same way.
  const reset = () => {
    const size = ui.board.clientWidth / 8;
    const moved: { piece: HTMLElement; from: string; to: string; distance: number }[] = [];
    const pulled: { piece: HTMLElement; from: string; to: string }[] = [];
    for (const piece of pieces) {
      const [hx, hy] = squareXY(piece.dataset.sq ?? "");
      const [x, y] = position(piece);
      const from = getComputedStyle(piece).transform;
      const to = `translate(${hx * size}px, ${hy * size}px) scale(1)`;
      const wasCaptured = piece.dataset.captured !== undefined;
      if (wasCaptured) pulled.push({ piece, from, to });
      else if (x !== hx || y !== hy)
        moved.push({ piece, from, to, distance: Math.hypot(x - hx, y - hy) });
      delete piece.dataset.captured;
      piece.classList.remove("is-moving");
      piece.style.opacity = "1";
      place(piece, hx, hy);
    }
    moved.sort((a, b) => a.distance - b.distance);
    const trips = [...moved, ...pulled];
    trips.forEach(({ piece, from, to }, i) => {
      animations.push(
        piece.animate([{ transform: from }, { transform: to }], {
          duration: GLIDE,
          delay: i * GLIDE_STAGGER,
          easing: "cubic-bezier(.45,0,.2,1)",
          fill: "backwards"
        })
      );
    });
    home();
    ply = 0;
    taken = { w: 0, b: 0 };
    render();
    later(
      () => {
        animations.length = 0;
        later(step, PAUSE_AFTER_RESET);
      },
      trips.length * GLIDE_STAGGER + GLIDE
    );
  };

  const step = () => {
    if (ply >= MOVES.length) {
      later(reset, PAUSE_AT_END);
      return;
    }
    playPly();
    later(step, MOVE_EVERY);
  };

  const stop = () => {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    for (const animation of animations) animation.finish();
    animations.length = 0;
  };

  // Reduced motion: a still position, also when the setting changes while the game plays.
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const onMotionChange = () => {
    stop();
    if (!reducedMotion.matches) later(step, FIRST_MOVE);
  };
  reducedMotion.addEventListener("change", onMotionChange);

  render();
  if (!reducedMotion.matches) later(step, FIRST_MOVE);

  return () => {
    reducedMotion.removeEventListener("change", onMotionChange);
    stop();
  };
}
