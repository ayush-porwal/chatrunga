import { describe, expect, it } from "vitest";
import { createEmptyGame } from "@chaturanga/shared/chess/pgn";
import { reviewInsightPayloadSchema } from "@chaturanga/shared/schemas";
import { validateProse } from "@chaturanga/shared/llm/commentary";
import type { BroadcastMove, BroadcastPlayer } from "@chaturanga/shared/types/broadcast";
import type {
  AnalysisLine,
  CommentaryMoveAnalysis,
  EngineScore
} from "@chaturanga/shared/types/engine";
import { mergeLiveLine } from "../broadcasts/live-line";
import {
  buildCommentaryPayload,
  commentaryKey,
  liveLineTo,
  liveMoveAfter,
  moveLabel
} from "./commentary-facts";

const player = (name: string, rating: number | null): BroadcastPlayer => ({
  name,
  title: "GM",
  rating,
  federation: null,
  fideId: null
});
const players = { white: player("Carlsen, Magnus", 2830), black: player("Gukesh D", null) };
const event = { tournament: "Norway Chess", round: "Round 3" };

const MOVES: BroadcastMove[] = [
  { uci: "e2e4", san: "e4", clock: "1:59:58" },
  { uci: "e7e5", san: "e5", clock: "1:59:50" },
  { uci: "g1f3", san: "Nf3", clock: "1:58:00" },
  { uci: "b8c6", san: "Nc6", clock: "1:57:10" },
  { uci: "f1b5", san: "Bb5", clock: "1:57:40" },
  { uci: "a7a6", san: "a6", clock: "1:55:02" },
  { uci: "b5a4", san: "Ba4", clock: "1:56:30" }
];

function live(moves: BroadcastMove[] = MOVES) {
  const merged = mergeLiveLine(createEmptyGame().moveTree, moves);
  if (!merged) throw new Error("the moves don't play");
  return merged;
}

/** The live line up to 3...a6, failing the test when it isn't one. */
function lineToA6() {
  const { moveTree, liveIds } = live();
  const line = liveLineTo(moveTree, liveIds, liveIds[6]);
  if (!line) throw new Error("not on the live line");
  return { line, next: liveMoveAfter(moveTree, liveIds, liveIds[6]) };
}

function line(turn: "white" | "black", multipv: number, cp: number, pv: string): AnalysisLine {
  const score: EngineScore = { type: "cp", value: cp };
  const scoreWhite: EngineScore = { type: "cp", value: turn === "white" ? cp : -cp };
  return { multipv, depth: 30, score, scoreWhite, pv: pv.split(" ") };
}

/** 3...a6's deep analysis, as main returns it. */
function analysis(fenBefore: string, fenAfter: string): CommentaryMoveAnalysis {
  const topLines = [line("black", 1, -20, "a7a6 b5a4 g8f6"), line("black", 2, -25, "g8f6 e1g1")];
  const replyLines = [line("white", 1, 20, "b5a4 g8f6 e1g1"), line("white", 2, 10, "b5c6 d7c6")];
  return {
    move: {
      nodeId: "",
      ply: 6,
      san: "a6",
      playedMove: "a7a6",
      fenBefore,
      fenAfter,
      evalBefore: topLines[0].scoreWhite,
      evalAfter: { type: "cp", value: 20 },
      bestEvalAfter: topLines[0].scoreWhite,
      evalLoss: 0,
      bestMove: "a7a6",
      bestLine: topLines[0].pv,
      topLines,
      replyLines,
      playedRank: 1,
      motifs: [],
      assessment: {
        policy: 3,
        winBefore: 48,
        winAfter: 48,
        winLoss: 0,
        alternativeGap: 1,
        severity: null,
        annotation: "book",
        tags: ["book", "engine_top"]
      }
    },
    engineName: "Stockfish 17.1",
    search: { depth: 30, moveTimeMs: 10_000 },
    moverCandidateLines: [],
    replyCandidateLines: [line("white", 1, -40, "b5c6 d7c6")],
    threat: null,
    maia: { rating: 2600, before: [{ uci: "a7a6", prob: 0.7 }], after: [] },
    second: null
  };
}

describe("buildCommentaryPayload", () => {
  it("builds the coach's payload in the commentator's voice from the move's analysis", () => {
    const { line: moves, next } = lineToA6();
    const a6 = moves.at(-1)!;
    expect(moves.map((node) => node.san)).toStrictEqual(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"]);
    const payload = buildCommentaryPayload({
      players,
      event,
      line: moves,
      next,
      result: null,
      analysis: analysis(a6.fenBefore, a6.fenAfter),
      detail: "concise"
    });
    expect(reviewInsightPayloadSchema.parse(payload)).toStrictEqual(payload);
    expect(payload).toMatchObject({
      voice: "commentator",
      game: { ply: 6, moveNumberSan: "3...", san: "a6", mover: "black" },
      annotation: "book",
      commentaryDetail: "concise",
      clock: { moverRemainingSec: 6902, opponentRemainingSec: 7060 },
      context: {
        players: { white: "Carlsen, Magnus", black: "Gukesh D" },
        ratings: { white: 2830 },
        event: "Norway Chess, Round 3",
        actualReply: { moveNumberSan: "4.", san: "Ba4", matchesEngine: true }
      },
      engines: { stockfish: { engineName: "Stockfish 17.1", bestMoveSan: "a6" } },
      analysis: { engineName: "Stockfish 17.1", maiaRating: 2600 }
    });
    expect(payload?.player).toBeUndefined();
    expect(payload?.context?.result).toBeUndefined();
    expect(payload?.context?.recentMoves?.at(-1)).toStrictEqual({
      moveNumberSan: "3.",
      san: "Bb5",
      mover: "white"
    });
    // Each reply once, though the checked moves repeat one of the engine's lines.
    expect(payload?.analysis?.replyOptions.map((option) => option.san)).toStrictEqual([
      "Ba4",
      "Bxc6"
    ]);
    // The commentator may name the reply the analysis checked, and nothing it didn't.
    const prose =
      '{"body": "Gukesh asks the bishop where it is going; Ba4 keeps it, Bxc6 gives it up."}';
    expect(validateProse(prose, payload!).ok).toBe(true);
    expect(validateProse('{"body": "Now Bc4 was better."}', payload!).ok).toBe(false);
    expect(moveLabel(a6)).toBe("3… a6");
  });

  it("matches a castling reply with the engine's, however the broadcast writes it", () => {
    const { moveTree, liveIds } = live([
      ...MOVES,
      { uci: "g8f6", san: "Nf6", clock: null },
      { uci: "e1h1", san: "O-O", clock: null }
    ]);
    const moves = liveLineTo(moveTree, liveIds, liveIds[8])!;
    const nf6 = moves.at(-1)!;
    const next = liveMoveAfter(moveTree, liveIds, liveIds[8]);
    expect(next?.uci).toBe("e1h1");
    const nf6Analysis = analysis(nf6.fenBefore, nf6.fenAfter);
    nf6Analysis.move = {
      ...nf6Analysis.move,
      ply: 8,
      san: "Nf6",
      playedMove: "g8f6",
      bestMove: "g8f6",
      bestLine: ["g8f6", "e1g1"],
      topLines: [line("black", 1, -20, "g8f6 e1g1 f8e7")],
      replyLines: [line("white", 1, 20, "e1g1 f8e7 f1e1")]
    };
    nf6Analysis.replyCandidateLines = [];
    nf6Analysis.maia = null;
    const payload = buildCommentaryPayload({
      players,
      event,
      line: moves,
      next,
      result: null,
      analysis: nf6Analysis,
      detail: "balanced"
    });
    expect(payload?.context?.actualReply).toStrictEqual({
      moveNumberSan: "5.",
      san: "O-O",
      matchesEngine: true
    });
  });

  it("says how the game ended with its last move", () => {
    const { line: moves } = lineToA6();
    const a6 = moves.at(-1)!;
    const payload = buildCommentaryPayload({
      players,
      event: { tournament: "", round: "" },
      line: moves,
      next: null,
      result: "½-½",
      analysis: analysis(a6.fenBefore, a6.fenAfter),
      detail: "balanced"
    });
    expect(payload?.context?.result).toBe("1/2-1/2");
    expect(payload?.context?.event).toBeUndefined();
    expect(payload?.context?.actualReply).toBeUndefined();
  });

  it("refuses an analysis of another move", () => {
    const { line: moves, next } = lineToA6();
    const bb5 = moves.at(-2)!;
    expect(
      buildCommentaryPayload({
        players,
        event,
        line: moves,
        next,
        result: null,
        analysis: analysis(bb5.fenBefore, bb5.fenAfter),
        detail: "balanced"
      })
    ).toBeNull();
  });

  it("explains only the game's own moves", () => {
    const { moveTree, liveIds } = live();
    expect(liveLineTo(moveTree, liveIds, "root")).toBeNull();
    expect(liveLineTo(moveTree, liveIds, "a move of your own")).toBeNull();
    expect(liveMoveAfter(moveTree, liveIds, liveIds.at(-1)!)).toBeNull();
    expect(commentaryKey("g1", { ply: 6, uci: "a7a6" })).toBe("g1:6:a7a6");
  });
});
