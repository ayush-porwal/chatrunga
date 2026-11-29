import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import type { AnalysisLine } from "@chaturanga/shared/types/engine";
import { applySan, statusForFen } from "@chaturanga/shared/chess/position";
import { SEVERITY_THRESHOLDS } from "@chaturanga/shared/chess/move-assessment";
import { nearestMaia3Rating } from "@chaturanga/shared/engine/maia3";
import { deepVerdict } from "@chaturanga/shared/llm/commentary-view";
import { sanOfUci } from "@chaturanga/shared/llm/reference-facts";
import { likelihoodWords, type Toolbox } from "./commentary-tools";
import { lineWin, otherSide, sanLine, turnOf, verdictFor } from "./line-reading";

/**
 * The lines the commentator gets up front (the user message's LINES), each with its mechanism
 * (chess/line-story.ts): the best line before the move, the refutation of the move played when the
 * deep search calls it a mistake or a blunder, and the natural moves that lose: Maia's moves at the
 * player's strength with at least {@link NATURAL_PROB} whose deep verdict drops at least a
 * mistake, for the side to move after the move (and, after an error, for the mover before it).
 * Every search is the tools' (depth 30, kept), so the tools re-read them for free.
 */

/** A natural move is chosen at least this often at the player's strength. */
const NATURAL_PROB = 0.1;
/** Natural moves listed per position. */
const NATURAL_MOVES = 4;
const DEFAULT_RATING = 2600;

/** Whether the deep search calls the move played a mistake or a blunder. */
export function playedIsError(payload: ReviewInsightPayload): boolean {
  const verdict = deepVerdict(payload) ?? payload.severity;
  return verdict === "mistake" || verdict === "blunder";
}

/** The rating Maia reads `side` at: the coach's player's, a broadcast player's, else the top. */
function ratingOf(payload: ReviewInsightPayload, side: "white" | "black"): number {
  return nearestMaia3Rating(
    payload.player?.rating ?? payload.context?.ratings?.[side] ?? DEFAULT_RATING
  );
}

function ranked(lines: readonly AnalysisLine[]): AnalysisLine[] {
  return [...lines].sort((a, b) => a.multipv - b.multipv);
}

async function naturalLosers(toolbox: Toolbox, fen: string, rating: number) {
  const likely = await toolbox.oracle.likelyMoves(fen, rating).catch(() => null);
  const natural = (likely ?? [])
    .filter((move) => move.prob >= NATURAL_PROB)
    .slice(0, NATURAL_MOVES);
  if (!natural.length) return [];
  const top = ranked(await toolbox.oracle.lines(fen));
  const best = top.at(0);
  if (!best) return [];
  const missing = natural
    .map((move) => move.uci)
    .filter((uci) => !top.some((line) => line.pv[0] === uci));
  const checked = missing.length ? await toolbox.oracle.lines(fen, missing) : [];
  return natural.flatMap((move) => {
    const line = [...top, ...checked].find((item) => item.pv[0] === move.uci);
    const san = sanOfUci(fen, move.uci);
    const loss = line ? lineWin(best) - lineWin(line) : 0;
    if (!line || !san || loss < SEVERITY_THRESHOLDS.mistake) return [];
    return [
      {
        move: san,
        likelihood: likelihoodWords(move.prob),
        verdict: verdictFor(loss, false),
        refutation: sanLine(fen, line.pv, 12).slice(1),
        story: toolbox.story(fen, line.pv)
      }
    ];
  });
}

/** The LINES block for the payload's move (undefined when nothing could be worked out). */
export async function buildLineFacts(
  toolbox: Toolbox,
  payload: ReviewInsightPayload
): Promise<Record<string, unknown> | undefined> {
  const { fenBefore, fenAfter, san } = payload.game;
  const mover = turnOf(fenBefore);
  const error = playedIsError(payload);
  const played = applySan(fenBefore, san);
  const lines: Record<string, unknown> = {};
  const best = ranked(await toolbox.oracle.lines(fenBefore)).at(0);
  if (best)
    lines.best = {
      line: sanLine(fenBefore, best.pv, 12),
      story: toolbox.story(fenBefore, best.pv)
    };
  const over = statusForFen(fenAfter).isEnd;
  if (error && played && !over) {
    const punish = ranked(await toolbox.oracle.lines(fenAfter)).at(0);
    if (punish)
      lines.refutation = {
        line: [played.san, ...sanLine(fenAfter, punish.pv, 12)],
        story: toolbox.story(fenBefore, [played.uci, ...punish.pv])
      };
  }
  const after = over
    ? []
    : await naturalLosers(toolbox, fenAfter, ratingOf(payload, otherSide(mover)));
  const before = error ? await naturalLosers(toolbox, fenBefore, ratingOf(payload, mover)) : [];
  if (after.length || before.length)
    lines.naturalLosers = {
      ...(after.length ? { after } : {}),
      ...(before.length ? { before } : {})
    };
  return Object.keys(lines).length ? lines : undefined;
}
