import type { AnalyseMoveForCommentaryInput } from "@chaturanga/shared/types/engine";
import { fenAfterUci } from "@chaturanga/shared/chess/position";
import { asFen, asId, asObject, asString, fail, UCI_MOVE } from "./fields";

/**
 * A move to analyse for its commentary: a legal move of a readable position (the engines and the
 * search bound are main's, from Settings).
 */
export function parseAnalyseMoveForCommentaryInput(value: unknown): AnalyseMoveForCommentaryInput {
  const input = asObject(value, "commentary analysis");
  const fenBefore = asFen(input.fenBefore, "commentary analysis FEN");
  const playedUci = asString(input.playedUci, "commentary analysis move", 5);
  if (!UCI_MOVE.test(playedUci) || !fenAfterUci(fenBefore, playedUci))
    fail("commentary analysis", `"${playedUci}" is not a legal move there`);
  if (input.engine !== undefined && input.engine !== "review" && input.engine !== "analysis")
    fail("commentary analysis", "unknown engine setting");
  return {
    requestId: asId(input.requestId, "request id"),
    fenBefore,
    playedUci,
    ...(input.engine ? { engine: input.engine } : {})
  };
}
