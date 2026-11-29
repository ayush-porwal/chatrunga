import { makeFen } from "chessops/fen";
import { makeSanAndPlay } from "chessops/san";
import { parseUci } from "chessops/util";
import { positionFromFen } from "@chaturanga/shared/chess/position";
import type { GameReview, MoveReview, ReviewGameInput } from "@chaturanga/shared/types/engine";
import type { MoveNode } from "@chaturanga/shared/types/chess";

type ReviewMoveInput = ReviewGameInput["moves"][number];
export type ReviewTab = "summary" | "commentary" | "moves" | "engine";

/**
 * The display name of the engine a finished review's evaluations are from (null: none recorded, or
 * no finished review: a running one may use another engine than the review still shown).
 */
export function reviewEngineName(review: Pick<GameReview, "engineName"> | null): string | null {
  return review?.engineName?.trim() || null;
}

export function mainlineReviewInput(moveTree: MoveNode[]): ReviewMoveInput[] {
  const moves: ReviewMoveInput[] = [];
  // One index for the walk (a find per step would be quadratic on long games).
  const byId = new Map(moveTree.map((item) => [item.id, item]));
  let node = byId.get("root");
  while (node?.children[0]) {
    const next = byId.get(node.children[0]);
    if (!next?.uci || !next.san) break;
    moves.push({
      nodeId: next.id,
      ply: next.ply,
      san: next.san,
      uci: next.uci,
      fenBefore: next.fenBefore,
      fenAfter: next.fenAfter,
      clockAfter: next.clockAfter ?? null
    });
    node = next;
  }
  return moves;
}

export function uciToSan(fen: string, uci: string | null | undefined): string | null {
  if (!uci) return null;
  try {
    const position = positionFromFen(fen);
    const parsed = parseUci(uci);
    if (!parsed || !position.isLegal(parsed)) return null;
    return makeSanAndPlay(position, parsed);
  } catch {
    return null;
  }
}

export function uciLineToSan(fen: string, line: readonly string[]): string[] {
  const position = positionFromFen(fen);
  const sans: string[] = [];
  for (const uci of line) {
    try {
      const parsed = parseUci(uci);
      if (!parsed || !position.isLegal(parsed)) break;
      sans.push(makeSanAndPlay(position, parsed));
    } catch {
      break;
    }
  }
  return sans;
}

/** One move of an engine line: its SAN, its UCI and the position after it. */
export type LineStep = { san: string; uci: string; fenAfter: string };

/**
 * The positions along an engine line from `fen` (stops at the first move that doesn't fit, like
 * {@link uciLineToSan}).
 */
export function uciLineSteps(fen: string, line: readonly string[]): LineStep[] {
  const position = positionFromFen(fen);
  const steps: LineStep[] = [];
  for (const uci of line) {
    try {
      const parsed = parseUci(uci);
      if (!parsed || !position.isLegal(parsed)) break;
      const san = makeSanAndPlay(position, parsed);
      steps.push({ san, uci, fenAfter: makeFen(position.toSetup()) });
    } catch {
      break;
    }
  }
  return steps;
}

/** `12. Nf3 d5 13. c4` (or `12… d5 13. c4` with Black to move first) for SAN moves played from `fen`. */
export function numberedLine(fen: string, sans: readonly string[]): string {
  const [, turn = "w", , , , fullmove = "1"] = fen.split(" ");
  let number = Number(fullmove) || 1;
  let white = turn === "w";
  const parts: string[] = [];
  sans.forEach((san, index) => {
    if (white) parts.push(`${number}. ${san}`);
    else parts.push(index === 0 ? `${number}… ${san}` : san);
    if (!white) number += 1;
    white = !white;
  });
  return parts.join(" ");
}

export function uciSquares(uci: string | null | undefined): { orig: string; dest: string } | null {
  // Not a move between squares: none, or a pass ("0000").
  if (!uci || !/^[a-h][1-8][a-h][1-8]/.test(uci)) return null;
  return { orig: uci.slice(0, 2), dest: uci.slice(2, 4) };
}

export function moveLabel(move: MoveReview): string {
  const number = Math.ceil(move.ply / 2);
  return move.ply % 2 === 1 ? `${number}. ${move.san}` : `${number}… ${move.san}`;
}

export type CommentaryDetail = "concise" | "balanced" | "detailed";
