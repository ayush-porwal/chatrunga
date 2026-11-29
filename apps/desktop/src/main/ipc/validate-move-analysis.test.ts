import { describe, expect, it } from "vitest";
import { parseAnalyseMoveForCommentaryInput } from "./validate-move-analysis";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("parseAnalyseMoveForCommentaryInput", () => {
  it("parses a move to analyse for its commentary: a legal move of a readable position", () => {
    expect(
      parseAnalyseMoveForCommentaryInput({
        requestId: "c1",
        fenBefore: START,
        playedUci: "e2e4",
        engineId: "ignored"
      })
    ).toStrictEqual({ requestId: "c1", fenBefore: START, playedUci: "e2e4" });
    expect(() =>
      parseAnalyseMoveForCommentaryInput({ requestId: "c1", fenBefore: START, playedUci: "e2e5" })
    ).toThrow(/not a legal move/);
    expect(() =>
      parseAnalyseMoveForCommentaryInput({ requestId: "c1", fenBefore: START, playedUci: "e4" })
    ).toThrow(/not a legal move/);
    expect(() =>
      parseAnalyseMoveForCommentaryInput({ requestId: "c1", fenBefore: "x", playedUci: "e2e4" })
    ).toThrow(/FEN/);
    expect(() =>
      parseAnalyseMoveForCommentaryInput({ fenBefore: START, playedUci: "e2e4" })
    ).toThrow(/request id/);
    const move = { requestId: "c1", fenBefore: START, playedUci: "e2e4" };
    expect(parseAnalyseMoveForCommentaryInput({ ...move, engine: "analysis" })).toStrictEqual({
      ...move,
      engine: "analysis"
    });
    expect(() => parseAnalyseMoveForCommentaryInput({ ...move, engine: "lc0" })).toThrow(
      /unknown engine setting/
    );
  });
});
