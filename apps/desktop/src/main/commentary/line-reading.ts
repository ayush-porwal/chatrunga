import type { AnalysisLine, Wdl } from "@chaturanga/shared/types/engine";
import type { Color } from "@chaturanga/shared/types/chess";
import { applySan, fenAfterUci, positionFromFen } from "@chaturanga/shared/chess/position";
import {
  materialBalance,
  severityForLoss,
  sideToMoveWin
} from "@chaturanga/shared/chess/move-assessment";
import { assessScore, scoreToCentipawns } from "@chaturanga/shared/chess/review";
import { wdlOutlook } from "@chaturanga/shared/llm/analysis-facts";
import { sanOfUci } from "@chaturanga/shared/llm/reference-facts";
import type { WdlOutlook } from "@chaturanga/shared/schemas/review-insight";

/**
 * Reading engine lines in words for the commentator's tools and claim checks: lines in SAN, who
 * stands how ("White is close to winning"), win/draw/loss chances and an option's verdict against
 * the best move. Every position is checked for legality; nothing here evaluates a position itself.
 */

/** Within this many points of the best move's winning chances, a move is near best. */
export const NEAR_BEST_POINTS = 3;

export function turnOf(fen: string): Color {
  return fen.split(" ")[1] === "b" ? "black" : "white";
}

export function otherSide(color: Color): Color {
  return color === "white" ? "black" : "white";
}

/** A position's identity for linking lines: placement, side, castling and en passant. */
export function fenKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(" ");
}

/** Whether `fen` is a legal position chessops reads. */
export function isLegalFen(fen: string): boolean {
  try {
    positionFromFen(fen);
    return true;
  } catch {
    return false;
  }
}

export type PlayedLine = { fen: string; sans: string[]; ucis: string[] };

/**
 * `sans` played one after another from `fen` (SAN as the model wrote it; the result is written
 * the canonical way). An error names the first move that can't be played.
 */
export function playSans(fen: string, sans: readonly string[]): PlayedLine | { error: string } {
  const line: PlayedLine = { fen, sans: [], ucis: [] };
  for (const [index, san] of sans.entries()) {
    let next: ReturnType<typeof applySan> = null;
    try {
      next = applySan(line.fen, san.trim());
    } catch {
      next = null;
    }
    if (!next) {
      return {
        error: `${san} is not a legal move at step ${index + 1} of the line (after ${line.sans.join(" ") || "no moves"}).`
      };
    }
    line.fen = next.fen;
    line.sans.push(next.san);
    line.ucis.push(next.uci);
  }
  return line;
}

/** The position after `ucis` from `fen`; null when one can't be played (or the FEN can't be read). */
export function fenAfterUcis(fen: string, ucis: readonly string[]): string | null {
  let current: string | null = fen;
  for (const uci of ucis) {
    try {
      current = current ? fenAfterUci(current, uci) : null;
    } catch {
      return null;
    }
    if (!current) return null;
  }
  return current;
}

/** The first `max` moves of a UCI line in SAN (stops at the first that can't be played). */
export function sanLine(fen: string, pv: readonly string[], max = 10): string[] {
  const sans: string[] = [];
  let current = fen;
  for (const uci of pv.slice(0, max)) {
    const san = sanOfUci(current, uci);
    if (!san) break;
    let next: ReturnType<typeof applySan> = null;
    try {
      next = applySan(current, san);
    } catch {
      next = null;
    }
    if (!next) break;
    sans.push(san);
    current = next.fen;
  }
  return sans;
}

/** The side to move's winning chances (0–100, a draw counting half) in a line. */
export function lineWin(line: Pick<AnalysisLine, "score">): number {
  return sideToMoveWin(line.score);
}

/** The line's score in centipawns for the side to move (mates far beyond any material). */
export function lineCp(line: Pick<AnalysisLine, "score">): number {
  return scoreToCentipawns(line.score);
}

const OUTLOOK_WORDS: Record<WdlOutlook, string> = {
  white_winning: "White is winning",
  white_close_to_winning: "White is close to winning",
  white_pressing: "White is pressing",
  balanced: "balanced",
  drawish: "very drawish",
  dead_draw: "a dead draw",
  black_pressing: "Black is pressing",
  black_close_to_winning: "Black is close to winning",
  black_winning: "Black is winning"
};

/** Where a line leads, in words (a forced mate, else the win/draw/loss outlook or the score's label). */
export function resultWords(
  line: Pick<AnalysisLine, "score" | "scoreWhite" | "wdl">,
  turn: Color
): string {
  if (line.score.type === "mate" && line.score.value !== 0) {
    const winner = line.score.value > 0 ? turn : otherSide(turn);
    const moves = Math.abs(line.score.value);
    return `${capitalize(winner)} mates in ${moves}`;
  }
  const outlook = wdlOutlook(line.wdl, turn);
  if (outlook) return OUTLOOK_WORDS[outlook];
  const label = assessScore(line.scoreWhite);
  if (!label) return "unclear";
  if (label === "equal") return "equal";
  // "white_clearly_better" → "White is clearly better", "black_has_forced_mate" → "Black has …".
  const [side, ...rest] = label.split("_");
  const words = rest.join(" ");
  return `${capitalize(side)} ${words.startsWith("has ") ? "" : "is "}${words}`;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Win/draw/loss for the side to move in whole percent (null without WDL). */
export function chancesOf(
  wdl: Wdl | undefined
): { win: number; draw: number; loss: number } | null {
  if (!wdl) return null;
  const total = wdl.win + wdl.draw + wdl.loss;
  if (!(total > 0)) return null;
  const win = Math.round((wdl.win / total) * 100);
  const loss = Math.round((wdl.loss / total) * 100);
  return { win, draw: Math.max(0, 100 - win - loss), loss };
}

export type Verdict = "best" | "near_best" | "good" | "inaccuracy" | "mistake" | "blunder";

/** A move's verdict from the winning chances it gives up against the best move. */
export function verdictFor(loss: number, best: boolean): Verdict {
  if (best) return "best";
  if (loss <= NEAR_BEST_POINTS) return "near_best";
  return severityForLoss(loss) ?? "good";
}

/** `color`'s material lead in pawns (negative: behind), or null for a FEN that can't be read. */
export function materialLead(fen: string, color: Color): number | null {
  try {
    return materialBalance(positionFromFen(fen), color);
  } catch {
    return null;
  }
}

/** The material situation in words ("material is level", "White is up 3 pawns' worth"). */
export function materialWords(fen: string): string {
  const lead = materialLead(fen, "white");
  if (lead === null || lead === 0) return "material is level";
  const side = lead > 0 ? "White" : "Black";
  const points = Math.abs(lead);
  return `${side} is up ${points} ${points === 1 ? "pawn's" : "pawns'"} worth of material`;
}
