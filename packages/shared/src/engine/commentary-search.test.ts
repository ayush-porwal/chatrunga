import { describe, expect, it } from "vitest";
import type { AnalysisLine } from "../types/engine";
import { linesOfMoves, movesToVerify } from "./commentary-search";

function line(pv: string[], multipv = 1): AnalysisLine {
  const score = { type: "cp" as const, value: 0 };
  return { multipv, depth: 20, score, scoreWhite: score, pv };
}

describe("movesToVerify", () => {
  const maia = [
    { uci: "e2e4", prob: 0.4 },
    { uci: "d2d4", prob: 0.3 },
    { uci: "g1f3", prob: 0.12 },
    { uci: "c2c4", prob: 0.08 },
    { uci: "b2b3", prob: 0.06 },
    { uci: "h2h4", prob: 0.01 }
  ];

  it("checks Maia's likeliest moves the MultiPV lines don't already cover", () => {
    expect(movesToVerify(maia, [line(["e2e4", "e7e5"]), line(["d2d4"], 2)])).toStrictEqual([
      "g1f3",
      "c2c4"
    ]);
  });

  it("adds the extra moves (the played one) once, and skips unlikely moves", () => {
    expect(movesToVerify(maia, [], ["h2h4", "e2e4"])).toStrictEqual([
      "e2e4",
      "d2d4",
      "g1f3",
      "c2c4",
      "h2h4"
    ]);
  });

  it("checks only the extra moves without Maia, and nothing already searched", () => {
    expect(movesToVerify(null, [line(["e2e4"])], ["a2a3"])).toStrictEqual(["a2a3"]);
    expect(movesToVerify(undefined, [line(["a2a3"])], ["a2a3"])).toStrictEqual([]);
  });
});

describe("linesOfMoves", () => {
  it("keeps one line per move asked for", () => {
    const lines = [line(["g1f3", "d7d5"]), line(["e2e4"], 2), line(["g1f3"], 3), line([], 4)];
    expect(linesOfMoves(lines, ["g1f3", "c2c4"])).toStrictEqual([lines[0]]);
  });
});
