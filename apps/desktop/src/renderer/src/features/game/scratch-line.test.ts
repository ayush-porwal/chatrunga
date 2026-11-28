import { describe, expect, it } from "vitest";
import { scratchLineNavigation, type ScratchLine } from "./scratch-line";

const line = (index: number): ScratchLine => ({
  originNodeId: "n4",
  anchorNodeId: "n4",
  moves: [
    { san: "Nf3", uci: "g1f3", fenAfter: "f1" },
    { san: "Nc6", uci: "b8c6", fenAfter: "f2" },
    { san: "Bb5", uci: "f1b5", fenAfter: "f3" }
  ],
  index
});

describe("scratch line navigation", () => {
  it("steps on until the line's last move and back to the game move it hangs off", () => {
    // Started from the game's last move or its start, the buttons still follow the line.
    expect(scratchLineNavigation(line(0))).toMatchObject({ canPrevious: true, canNext: true });
    expect(scratchLineNavigation(line(1)).canNext).toBe(true);
    expect(scratchLineNavigation(line(2)).canNext).toBe(false);
    expect(scratchLineNavigation(line(0)).last).toStrictEqual(line(2));
  });
});
