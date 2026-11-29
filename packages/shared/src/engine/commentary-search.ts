import type { AnalysisLine, MaiaMoveProb } from "../types/engine";

/**
 * Planning the searches of a move's commentary analysis (main/engine/move-analysis.ts): which
 * human-likely moves still need an exact engine verdict.
 */

/** Maia's moves below this probability aren't moves a human is likely to play. */
const MIN_HUMAN_PROB = 0.05;
/** Maia's likeliest moves checked per position. */
const HUMAN_CANDIDATES = 4;

/**
 * The moves to search with `go searchmoves` so that each has an exact verdict: Maia's likeliest
 * moves (at least {@link MIN_HUMAN_PROB}, the first {@link HUMAN_CANDIDATES}) and the `extra` moves
 * (the played move), less those already first moves of the MultiPV `lines`. In that order, each
 * once.
 */
export function movesToVerify(
  maia: readonly MaiaMoveProb[] | null | undefined,
  lines: readonly AnalysisLine[],
  extra: readonly string[] = []
): string[] {
  const known = new Set(lines.flatMap((line) => line.pv.slice(0, 1)));
  const human = (maia ?? [])
    .filter((move) => move.prob >= MIN_HUMAN_PROB)
    .slice(0, HUMAN_CANDIDATES)
    .map((move) => move.uci);
  return [...new Set([...human, ...extra])].filter((uci) => !known.has(uci));
}

/** The lines of a `searchmoves` search that are of the moves it was restricted to. */
export function linesOfMoves(
  lines: readonly AnalysisLine[],
  moves: readonly string[]
): AnalysisLine[] {
  const wanted = new Set(moves);
  const seen = new Set<string>();
  return lines.filter((line) => {
    const first = line.pv[0];
    if (!first || !wanted.has(first) || seen.has(first)) return false;
    seen.add(first);
    return true;
  });
}
