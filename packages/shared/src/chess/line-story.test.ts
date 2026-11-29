import { describe, expect, it } from "vitest";
import { lineStory } from "./line-story";

describe("lineStory", () => {
  it("tells a rook raid in words: the back-rank check, the pawn that falls, the passed pawn", () => {
    const story = lineStory("4k3/5p1p/8/8/7P/6P1/5PK1/R7 w - - 0 1", [
      "a1a8",
      "e8e7",
      "a8h8",
      "e7f6",
      "h8h7"
    ]);
    expect(story?.steps[0]).toMatch(/^1\. Ra8\+/);
    expect(story?.steps.map((step) => step.split(":")[0])).toStrictEqual([
      "1. Ra8+",
      "1... Ke7",
      "2. Rh8",
      "2... Kf6",
      "3. Rxh7"
    ]);
    expect(story?.decides).toStrictEqual([
      { feature: "back_rank", text: "Ra8+ checks along Black's back rank" },
      { feature: "pawn_falls", text: "a pawn falls: White comes out a pawn ahead" },
      { feature: "passed_pawn", text: "White gets a passed pawn on h4" }
    ]);
    // Words only: no scores, no plies.
    expect(JSON.stringify(story)).not.toMatch(/\bpl(?:y|ies)\b|cp|eval/);
  });

  it("names a mate, material won and a trapped piece", () => {
    expect(
      lineStory("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4", ["h5f7"])
        ?.decides
    ).toStrictEqual([
      { feature: "mate", text: "Black is checkmated" },
      { feature: "pawn_falls", text: "a pawn falls: White comes out a pawn ahead" },
      {
        feature: "king_exposed",
        text: "Black's king loses its cover (half-open f-file next to the king)"
      }
    ]);
    expect(
      lineStory("r3k3/ppp5/8/8/8/4B3/8/4K3 w - - 0 1", ["e3a7", "b7b6"])?.decides
    ).toStrictEqual([
      { feature: "pawn_falls", text: "a pawn falls: White comes out a pawn ahead" },
      { feature: "piece_trapped", text: "White's bishop on a7 is trapped" }
    ]);
    expect(
      lineStory("4k3/8/8/8/8/8/2r5/R3K3 w - - 0 1", ["a1a8", "e8d7", "a8a7", "c2a2"])?.decides
    ).toMatchObject([{ feature: "back_rank" }]);
  });

  it("names a promotion, and a pawn one step from it", () => {
    expect(lineStory("8/1P2k3/8/8/8/8/8/4K3 w - - 0 1", ["b7b8q"])?.decides).toMatchObject([
      { feature: "material", text: "White comes out 8 pawns' worth of material ahead" },
      { feature: "promotion", text: "the b-pawn promotes on b8" },
      { feature: "king_exposed" }
    ]);
    expect(lineStory("8/4k3/1P6/8/8/8/8/4K3 w - - 0 1", ["b6b7"])?.decides).toStrictEqual([
      { feature: "promotion", text: "the b-pawn reaches b7, one step from promoting" }
    ]);
  });

  it("stops at a move that can't be played, and has nothing to tell without one", () => {
    const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    expect(lineStory(start, ["e2e4", "e2e4"])?.steps).toHaveLength(1);
    expect(lineStory(start, ["e1e5"])).toBeNull();
    expect(lineStory("not a fen", ["e2e4"])).toBeNull();
  });
});
