import { describe, expect, it } from "vitest";
import { mainlineReviewInput, numberedLine, uciLineSteps } from "./review-utils";

describe("the review's main line", () => {
  it("extracts the first-child review line, not a variation", () => {
    const tree = [
      {
        id: "root",
        parentId: null,
        san: null,
        uci: null,
        fenBefore: "",
        fenAfter: "start",
        ply: 0,
        nags: [],
        comment: null,
        arrows: [],
        highlights: [],
        children: ["n1", "v1"]
      },
      {
        id: "n1",
        parentId: "root",
        san: "e4",
        uci: "e2e4",
        fenBefore: "start",
        fenAfter: "after",
        ply: 1,
        nags: [],
        comment: null,
        arrows: [],
        highlights: [],
        children: ["n2"]
      },
      {
        id: "v1",
        parentId: "root",
        san: "d4",
        uci: "d2d4",
        fenBefore: "start",
        fenAfter: "after-d4",
        ply: 1,
        nags: [],
        comment: null,
        arrows: [],
        highlights: [],
        children: []
      },
      {
        id: "n2",
        parentId: "n1",
        san: "e5",
        uci: "e7e5",
        fenBefore: "after",
        fenAfter: "after-e5",
        ply: 2,
        nags: [],
        comment: null,
        arrows: [],
        highlights: [],
        children: []
      }
    ];
    expect(mainlineReviewInput(tree).map((move) => move.uci)).toStrictEqual(["e2e4", "e7e5"]);
  });
});

describe("engine line steps", () => {
  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  it("gives the position after each move, stopping at one that doesn't fit", () => {
    const steps = uciLineSteps(START, ["e2e4", "e7e5", "e1e5", "g1f3"]);
    expect(steps.map((step) => step.san)).toStrictEqual(["e4", "e5"]);
    expect(steps[1].fenAfter).toBe("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2");
  });

  it("numbers a line from either side to move", () => {
    expect(numberedLine(START, ["e4", "e5", "Nf3"])).toBe("1. e4 e5 2. Nf3");
    expect(
      numberedLine("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 12", ["e5", "Nf3"])
    ).toBe("12… e5 13. Nf3");
  });
});
