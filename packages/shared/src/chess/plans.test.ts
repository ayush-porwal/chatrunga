import { describe, expect, it } from "vitest";
import { START_FEN } from "./position";
import { extractPlans, mergePlans } from "./plans";

const FRENCH = "rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3";

describe("extractPlans", () => {
  it("names a piece manoeuvre by its squares once the piece moves twice", () => {
    expect(extractPlans(START_FEN, ["g1f3", "a7a6", "f3h4", "a6a5", "h4f5"])).toStrictEqual({
      white: ["knight g1–f3–h4–f5"],
      black: []
    });
  });

  it("leaves out a single move and a manoeuvre broken by a capture", () => {
    // 1. Nf3 d5 2. Ne5 a6 3. Nxf7: the knight's capture is tactics, not a plan.
    const plans = extractPlans(START_FEN, ["g1f3", "d7d5", "f3e5", "a7a6", "e5f7"]);
    expect(plans.white).toStrictEqual([]);
  });

  it("finds a pawn break, with Black's written …c5", () => {
    expect(extractPlans(FRENCH, ["e4e5", "c7c5", "c2c3"])).toStrictEqual({
      white: [],
      black: ["pawn break …c5"]
    });
    expect(extractPlans(FRENCH, ["c2c4"]).white).toStrictEqual(["pawn break c4"]);
  });

  it("names a rook's open and half-open files, and its route", () => {
    const fen = "4k3/ppp2ppp/8/8/8/8/PP3PPP/R3K3 w - - 0 1";
    expect(extractPlans(fen, ["a1c1", "e8d7", "c1d1"]).white).toStrictEqual([
      "rook to the half-open c-file",
      "rook to the open d-file",
      "rook a1–c1–d1"
    ]);
    // A file with the rook's own pawn is no plan; nor is moving along a file.
    expect(extractPlans(fen, ["a1b1", "e8d7", "b1b2"]).white).toStrictEqual([]);
  });

  it("reads castling in both notations", () => {
    const fen = "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1";
    expect(extractPlans(fen, ["e1g1", "e8a8"])).toStrictEqual({
      white: ["castling kingside"],
      black: ["castling queenside"]
    });
  });

  it("stops at a move that doesn't fit and reads nothing from a bad FEN", () => {
    expect(extractPlans(START_FEN, ["g1f3", "e2e4", "f3g5"])).toStrictEqual({
      white: [],
      black: []
    });
    expect(extractPlans("bad", ["e2e4"])).toStrictEqual({ white: [], black: [] });
  });

  it("keeps at most four plans a side, in the line's order", () => {
    const line = ["a1b1", "e8e7", "b1c1", "e7e8", "c1d1", "e8e7", "d1e1", "e7e8", "e1f1"];
    expect(extractPlans("4k3/8/8/8/8/8/8/R6K w - - 0 1", line).white).toStrictEqual([
      "rook to the open b-file",
      "rook to the open c-file",
      "rook to the open d-file",
      "rook to the open e-file"
    ]);
  });
});

describe("mergePlans", () => {
  it("joins lines' plans per side without repeats, the first line first", () => {
    expect(
      mergePlans(
        { white: ["pawn break c4"], black: ["castling kingside"] },
        { white: ["pawn break c4", "rook to the open d-file"], black: [] }
      )
    ).toStrictEqual({
      white: ["pawn break c4", "rook to the open d-file"],
      black: ["castling kingside"]
    });
  });
});
