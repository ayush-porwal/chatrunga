import type { Position } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { positionFromFen } from "@chaturanga/shared/chess/position";

/**
 * A position's key in a game database's opening index: a 53-bit hash (a safe integer, stored as
 * an SQLite INTEGER) of its placement, side to move, castling rights and en-passant square (only
 * when a capture there is legal, as chessops' `toSetup` keeps it). Move counters are left out, so
 * transpositions meet. With tens of millions of positions a collision is about as likely as not to
 * happen once, which statistics shrug off.
 */
export function positionHash(position: Position): number {
  return hash53(makeFen(position.toSetup(), { epd: true }));
}

/** The key of a FEN's position; null when the FEN can't be read. */
export function positionHashOfFen(fen: string): number | null {
  try {
    return positionHash(positionFromFen(fen));
  } catch {
    return null;
  }
}

/** cyrb53: a fast, well-mixed 53-bit string hash. */
function hash53(text: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ char, 2654435761);
    h2 = Math.imul(h2 ^ char, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** The ply a FEN's position is at (0 = White's first move), from its move counters. */
export function plyOfFen(fen: string): number | null {
  const [, turn, , , , fullmove] = fen.trim().split(/\s+/);
  const move = Number(fullmove);
  if (!Number.isInteger(move) || move < 1 || (turn !== "w" && turn !== "b")) return null;
  return (move - 1) * 2 + (turn === "b" ? 1 : 0);
}
