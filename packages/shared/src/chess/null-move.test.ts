import { describe, expect, it } from "vitest";
import { nullMoveFen } from "./null-move";

describe("nullMoveFen", () => {
  it("gives the side that just moved the move again, without the opponent's en passant", () => {
    // 1. e4: Black to move, en passant square e3.
    const afterE4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
    expect(nullMoveFen(afterE4)).toBe("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1");
  });

  it("works for Black's moves too", () => {
    const afterE5 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
    expect(nullMoveFen(afterE5)).toBe(
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2"
    );
  });

  it("skips a position where the opponent is in check (passing would be illegal)", () => {
    // 1. e4 f5 2. Qh5+: Black is in check.
    expect(nullMoveFen("rnbqkbnr/ppppp1pp/8/5p1Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2")).toBeNull();
  });

  it("skips a finished game and an unreadable FEN", () => {
    // Fool's mate: White is checkmated.
    expect(nullMoveFen("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3")).toBeNull();
    // Stalemate: Black to move has no legal move.
    expect(nullMoveFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).toBeNull();
    expect(nullMoveFen("not a fen")).toBeNull();
  });

  it("skips a pass that would leave the mover without a legal move", () => {
    // White to move after Black's king went to a8: passing back would stalemate Black (b8 and b7
    // are covered, a7 is defended), so there is nothing Black could threaten.
    expect(nullMoveFen("k7/P7/1K6/8/8/8/8/8 w - - 0 1")).toBeNull();
  });
});
