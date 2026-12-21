import { describe, expect, it } from "vitest";
import { boardThemeSquareColors } from "@chaturanga/shared/types/settings";
import { pickTints, ruleHighlights, tintScore } from "./board-highlight-rule";
import { presetHighlights } from "./board-highlights";

const squares = (light: string, dark: string) =>
  [light, dark].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))) as [
    number,
    number,
    number
  ][];

describe("board highlights", () => {
  it("uses the spec's tints for a preset board, matched by its square colours", () => {
    expect(presetHighlights(boardThemeSquareColors.brown)).toStrictEqual({
      "--cg-last-move": "rgb(214 191 32 / 0.6)",
      "--cg-selected": "rgb(93 97 224 / 0.5)",
      "--cg-premove": "rgb(93 97 224 / 0.35)",
      "--cg-selected-soft": "rgb(93 97 224 / 0.35)"
    });
    expect(presetHighlights({ light: "#D0A56F", dark: "#6F452C" })?.["--cg-last-move"]).toBe(
      "rgb(250 223 40 / 0.6)"
    );
    expect(presetHighlights({ light: "#e0e0e0", dark: "#4a6b8c" })).toBeNull();
  });

  it("picks tints for custom squares that stay visible on both, in every vision", () => {
    const custom = { light: "#e0e0e0", dark: "#4a6b8c" };
    const [lastMove, selected] = pickTints(custom);
    // The spec's worst preset results are 8.3 (last move) and 8.8 (selected).
    expect(tintScore(lastMove, squares(custom.light, custom.dark))).toBeGreaterThan(8);
    expect(tintScore(selected, squares(custom.light, custom.dark))).toBeGreaterThan(8);
    expect(ruleHighlights(custom)["--cg-last-move"]).toMatch(/^rgb\(\d+ \d+ \d+ \/ 0\.\d+\)$/);
  });

  it("clears the spec's floor on every preset when run as the runtime rule", () => {
    for (const { light, dark } of Object.values(boardThemeSquareColors)) {
      const [lastMove, selected] = pickTints({ light, dark });
      const board = squares(light, dark);
      expect(Math.min(tintScore(lastMove, board), 12)).toBeGreaterThan(8);
      expect(Math.min(tintScore(selected, board), 12)).toBeGreaterThan(8);
    }
  });
});
