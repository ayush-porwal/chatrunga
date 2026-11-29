import { describe, expect, it, vi } from "vitest";
import type { Maia3Evaluator } from "@chaturanga/shared/engine/maia3";
import { maiaMoves } from "./analysis-moves";

/** White to move, able to castle short: Maia's policy writes it as the king taking its rook. */
const CASTLE_READY = "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";

describe("maiaMoves", () => {
  it("asks Maia at the side to move's rating against its opponent's, likeliest moves first", async () => {
    const evaluate = vi.fn<Maia3Evaluator["evaluate"]>(async () => [
      { policy: { d2d3: 0.2, e1h1: 0.5, b1c3: 0.3 }, value: 0.5 }
    ]);
    const moves = await maiaMoves(
      { evaluate },
      { fen: CASTLE_READY, rating: 1800, opponentRating: 1400 }
    );
    expect(evaluate).toHaveBeenCalledWith([{ fen: CASTLE_READY, eloSelf: 1800, eloOppo: 1400 }], {
      priority: "game"
    });
    expect(moves).toStrictEqual([
      { uci: "e1g1", prob: 0.5 },
      { uci: "b1c3", prob: 0.3 },
      { uci: "d2d3", prob: 0.2 }
    ]);
  });

  it("keeps at most eight moves", async () => {
    const policy = Object.fromEntries(
      ["a2a3", "a2a4", "b2b3", "b2b4", "c2c3", "c2c4", "d2d3", "d2d4", "e2e3", "e2e4"].map(
        (uci, index) => [uci, (10 - index) / 55]
      )
    );
    const moves = await maiaMoves(
      { evaluate: async () => [{ policy, value: 0.5 }] },
      {
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        rating: 1500,
        opponentRating: 1500
      }
    );
    expect(moves.map((move) => move.uci)).toStrictEqual([
      "a2a3",
      "a2a4",
      "b2b3",
      "b2b4",
      "c2c3",
      "c2c4",
      "d2d3",
      "d2d4"
    ]);
  });
});
