import { Chess } from "chessops/chess";
import { makeFen, parseFen } from "chessops/fen";
import { opposite } from "chessops/util";

/** A pass in a line of moves: UCI's null move, and how a move list writes it. */
export const NULL_MOVE_UCI = "0000";
export const NULL_MOVE_SAN = "--";

/**
 * The position after a move with the side that just moved to move again, as if its opponent had
 * passed (a "null move"): what the mover would play next if allowed, which is what the move
 * threatens. Null when passing isn't possible or tells nothing: the opponent is in check (passing
 * would leave its king in check), the game is over, the FEN can't be read, or the mover would have
 * no legal move. En passant is cleared (it was the opponent's right only).
 */
export function nullMoveFen(fenAfter: string): string | null {
  const setup = parseFen(fenAfter);
  if (setup.isErr) return null;
  const current = Chess.fromSetup(setup.value);
  if (current.isErr || current.value.isCheck() || current.value.isEnd()) return null;
  const passed = Chess.fromSetup({
    ...setup.value,
    turn: opposite(setup.value.turn),
    epSquare: undefined
  });
  if (passed.isErr || passed.value.isEnd()) return null;
  return makeFen(passed.value.toSetup());
}
