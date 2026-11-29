/**
 * `engines.maiaMoves`: Maia 3's likeliest moves in a position, for live analysis's Maia tab.
 * Loaded with the first request (register.ts), so the main bundle doesn't carry it until then.
 */
import { standardCastlingUci } from "@chaturanga/shared/chess/review";
import { rankedMoves, type Maia3Evaluator } from "@chaturanga/shared/engine/maia3";
import type { MaiaMoveProb, MaiaMovesInput } from "@chaturanga/shared/types/engine";

/** The most moves returned (the panel shows as many as its lines setting asks for, up to 5). */
const MAX_MOVES = 8;

/** The likeliest moves first, castling as the king's two-square move (as the board plays it). */
export async function maiaMoves(
  maia: Pick<Maia3Evaluator, "evaluate">,
  input: MaiaMovesInput
): Promise<MaiaMoveProb[]> {
  // The user is waiting on it, as on an engine game's move.
  const [output] = await maia.evaluate(
    [{ fen: input.fen, eloSelf: input.rating, eloOppo: input.opponentRating }],
    { priority: "game" }
  );
  return rankedMoves(output.policy)
    .slice(0, MAX_MOVES)
    .map(({ uci, prob }) => ({ uci: standardCastlingUci(input.fen, uci), prob }));
}
