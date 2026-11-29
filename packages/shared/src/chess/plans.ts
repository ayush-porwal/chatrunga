import type { Chess } from "chessops/chess";
import { pawnAttacks } from "chessops/attacks";
import { makeSquare, parseUci, squareFile } from "chessops/util";
import type { Color, NormalMove, Role, Square } from "chessops/types";
import { positionFromFen } from "./position";

/**
 * Plans read from an engine line: what each side's pieces and pawns set out to do over its first
 * plies, in words a coach would use. Only quiet moves make a plan (a capture or a check is tactics,
 * which the idea facts cover):
 * - a piece manoeuvre, one piece moving at least twice ("knight f3–d2–f1–g3");
 * - a rook taking an open or half-open file ("rook to the open d-file");
 * - a pawn break, a pawn moving up to touch an enemy pawn ("pawn break c5", "pawn break …c5"
 *   for Black);
 * - castling ("castling kingside").
 */

/** Plans per side, most significant first. */
export type LinePlans = Record<Color, string[]>;

/** Plies of a line read for plans (beyond that the engine's line is speculation). */
const PLAN_PLIES = 12;
/** Plans kept per side. */
const MAX_PLANS = 4;

/** One piece's quiet moves in the line, from its first square on; `order`: its last move's ply. */
type Route = { color: Color; role: Role; squares: Square[]; order: number };

/** A plan with its ply, so plans keep the line's order. */
type Found = { color: Color; text: string; order: number };

const FILES = "abcdefgh";

export function extractPlans(fen: string, pv: readonly string[], maxPlies = PLAN_PLIES): LinePlans {
  let pos: Chess;
  try {
    pos = positionFromFen(fen);
  } catch {
    return { white: [], black: [] };
  }
  const found: Found[] = [];
  const routes = new Routes();
  for (const [ply, uci] of pv.slice(0, maxPlies).entries()) {
    const move = parseUci(uci);
    // A move that doesn't fit ends the line there.
    if (!move || !("from" in move) || !pos.isLegal(move)) break;
    const read = readMove(pos, move);
    const text = planOf(pos, move, read);
    if (text) found.push({ color: read.color, text, order: ply });
    routes.move(move, read, ply);
    pos.play(move);
  }
  found.push(...routes.plans());
  return keptPlans(found);
}

/** What a move of the line is, for its plan and its piece's route. */
type ReadMove = { color: Color; role: Role; castles: boolean; quiet: boolean };

function readMove(pos: Chess, move: NormalMove): ReadMove {
  const piece = pos.board.get(move.from)!;
  const target = pos.board.get(move.to);
  const twoFiles = Math.abs(squareFile(move.to) - squareFile(move.from)) > 1;
  const captures =
    (target !== undefined && target.color !== piece.color) ||
    (piece.role === "pawn" && pos.epSquare === move.to);
  return {
    color: piece.color,
    role: piece.role,
    // Castling is the king taking its rook (chessops) or moving two files (UCI's e1g1).
    castles: piece.role === "king" && (target?.color === piece.color || twoFiles),
    quiet: !captures && !move.promotion
  };
}

/** The plan a single move makes: castling, a pawn break, a rook to an open file (or none). */
function planOf(pos: Chess, move: NormalMove, read: ReadMove): string | null {
  if (read.castles)
    return `castling ${squareFile(move.to) > squareFile(move.from) ? "kingside" : "queenside"}`;
  if (!read.quiet) return null;
  if (read.role === "pawn") return pawnBreak(pos, move.to, read.color);
  if (read.role !== "rook") return null;
  const file = fileWord(pos, move.to, read.color, move.from);
  return file ? `rook to the ${file}` : null;
}

/** Each piece's quiet route through the line, by the square it stands on now. */
class Routes {
  private readonly current = new Map<Square, Route>();
  private readonly finished: Route[] = [];

  /** Follows a move (before it is played): its piece's route goes on, or ends. */
  move(move: NormalMove, read: ReadMove, ply: number): void {
    // A captured piece's route ends where it stood.
    this.end(move.to);
    const route = this.current.get(move.from);
    this.current.delete(move.from);
    // A capture ends the piece's manoeuvre as tactics (dropped); castling, king and pawn moves
    // aren't manoeuvres.
    if (!read.quiet) return;
    if (read.castles || read.role === "pawn" || read.role === "king") {
      if (route) this.finished.push(route);
      return;
    }
    const next = route ?? { color: read.color, role: read.role, squares: [move.from], order: ply };
    next.squares.push(move.to);
    next.order = ply;
    this.current.set(move.to, next);
  }

  /** The manoeuvres: routes of at least two moves ("knight f3–d2–f1"). */
  plans(): Found[] {
    return [...this.finished, ...this.current.values()]
      .filter((route) => route.squares.length >= 3)
      .map((route) => ({
        color: route.color,
        text: `${route.role} ${route.squares.map((square) => makeSquare(square)).join("–")}`,
        order: route.order
      }));
  }

  private end(square: Square): void {
    const route = this.current.get(square);
    if (route) this.finished.push(route);
    this.current.delete(square);
  }
}

/** The plans in the line's order, without repeats, at most {@link MAX_PLANS} a side. */
function keptPlans(found: Found[]): LinePlans {
  const plans: LinePlans = { white: [], black: [] };
  // A stable sort: plans of the same ply keep the order they were found in.
  for (const item of [...found].sort((a, b) => a.order - b.order)) {
    const list = plans[item.color];
    if (list.length < MAX_PLANS && !list.includes(item.text)) list.push(item.text);
  }
  return plans;
}

/** "pawn break c5" ("…c5" for Black) when a pawn arriving on `to` attacks an enemy pawn. */
function pawnBreak(pos: Chess, to: Square, color: Color): string | null {
  const enemyPawns = pos.board.pawn.intersect(pos.board[color === "white" ? "black" : "white"]);
  if (pawnAttacks(color, to).intersect(enemyPawns).isEmpty()) return null;
  return `pawn break ${color === "black" ? "…" : ""}${makeSquare(to)}`;
}

/**
 * "open d-file" (no pawns on it) or "half-open c-file" (none of the rook's own pawns) for a rook
 * moving onto `to`'s file from another file; null for a closed file or a move along the file.
 */
function fileWord(pos: Chess, to: Square, color: Color, from: Square): string | null {
  const file = squareFile(to);
  if (squareFile(from) === file) return null;
  const pawnsOnFile = Array.from(pos.board.pawn).filter((square) => squareFile(square) === file);
  const name = `${FILES[file]}-file`;
  if (!pawnsOnFile.length) return `open ${name}`;
  return pawnsOnFile.some((square) => pos.board.getColor(square) === color)
    ? null
    : `half-open ${name}`;
}

/**
 * Plans of several lines merged per side, in the order given (the first line's plans lead),
 * without repeats, at most {@link MAX_PLANS} each.
 */
export function mergePlans(...lines: readonly LinePlans[]): LinePlans {
  const merged: LinePlans = { white: [], black: [] };
  for (const color of ["white", "black"] as const) {
    for (const line of lines) {
      for (const text of line[color]) {
        if (merged[color].length < MAX_PLANS && !merged[color].includes(text))
          merged[color].push(text);
      }
    }
  }
  return merged;
}
