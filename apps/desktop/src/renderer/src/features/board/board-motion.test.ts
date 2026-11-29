import { describe, expect, it } from "vitest";
import type { AnimCurrent } from "@lichess-org/chessground/anim";
import type { Key, NumberQuad, Piece } from "@lichess-org/chessground/types";
import { retargetAnimation } from "./board-motion";

function slide(anims: Array<[Key, NumberQuad]>, fadings: Array<[Key, Piece]> = []): AnimCurrent {
  return {
    start: 0,
    frequency: 1 / 380,
    plan: { anims: new Map(anims), fadings: new Map(fadings) }
  };
}

describe("retargetAnimation", () => {
  it("slides a piece on from where it is mid-slide, not from the square it was heading to", () => {
    // The knight was going g1 → f3 and is a third of the way (an offset of (1, -1.33) left).
    const running = slide([["f3", [1, -2, 1, -1.33]]]);
    // The next preview sends it f3 → e5 (its plan starts from f3: an offset of (1, -2)).
    const next = slide([["e5", [1, -2, 1, -2]]]);
    retargetAnimation(running, next);
    // It starts where it is now (e5 + (2, -3.33): a third of the way from g1), not from f3.
    expect(next.plan.anims.get("e5")).toStrictEqual([2, -3.33, 2, -3.33]);
  });

  it("lets a piece still sliding that stays put glide the rest of the way, and leaves the rest", () => {
    const pawn: Piece = { role: "pawn", color: "white" };
    const running = slide([
      ["e4", [0, -2, 0, -0.5]],
      ["d4", [0, -2, 0, -1]]
    ]);
    // e4 stays; d4's pawn is captured (it fades); a bishop slides c1 → f4 from rest.
    const next = slide([["f4", [-3, -3, -3, -3]]], [["d4", pawn]]);
    retargetAnimation(running, next);
    expect([...next.plan.anims]).toStrictEqual([
      ["f4", [-3, -3, -3, -3]],
      ["e4", [0, -0.5, 0, -0.5]]
    ]);
  });

  it("changes nothing without a slide running, or for the same one", () => {
    const next = slide([["e4", [0, -2, 0, -2]]]);
    retargetAnimation(undefined, next);
    retargetAnimation(next, next);
    expect(next.plan.anims.get("e4")).toStrictEqual([0, -2, 0, -2]);
  });
});
