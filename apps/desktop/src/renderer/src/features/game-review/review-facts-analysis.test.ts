import { describe, expect, it } from "vitest";
import { reviewInsightPayloadSchema } from "@chaturanga/shared/schemas";
import { validateProse } from "@chaturanga/shared/llm/commentary";
import type {
  CommentaryMoveAnalysis,
  EngineScore,
  ErrorSeverity,
  MoveAnnotation,
  MoveAssessment,
  MoveReview
} from "@chaturanga/shared/types/engine";
import {
  analysedInsightPayload,
  analysisLines,
  buildInsightPayload,
  withMoveAnalysis,
  withPreviousComments,
  withToolLines
} from "./review-facts";

const cp = (value: number): EngineScore => ({ type: "cp", value });

/** An assessment with the given verdict (the payload reads only these fields' meaning). */
function assessed(
  severity: ErrorSeverity | null,
  annotation: MoveAnnotation | null
): MoveAssessment {
  return {
    policy: 1,
    winBefore: 50,
    winAfter: 50,
    winLoss: 0,
    alternativeGap: null,
    severity,
    annotation,
    tags: []
  };
}

function move(overrides: Partial<MoveReview> = {}): MoveReview {
  return {
    nodeId: "n1",
    ply: 1,
    san: "e4",
    playedMove: "e2e4",
    fenBefore: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    fenAfter: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    evalBefore: cp(20),
    evalAfter: cp(15),
    evalLoss: 10,
    bestMove: "e2e4",
    bestLine: ["e2e4", "e7e5"],
    topLines: [],
    motifs: [],
    ...overrides
  };
}

describe("the payload from a move's own deep analysis", () => {
  const BEFORE = "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
  const AFTER = "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4";
  const THREAT = "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 5 4";
  const line = (turn: "white" | "black", multipv: number, value: number, pv: string) => ({
    multipv,
    depth: 30,
    score: cp(value),
    scoreWhite: cp(turn === "white" ? value : -value),
    pv: pv.split(" ")
  });

  /** 4. Ng5 as the review saw it: a quick search that liked d3, and Maia at the player's level. */
  const reviewed = move({
    nodeId: "n7",
    ply: 7,
    san: "Ng5",
    playedMove: "f3g5",
    fenBefore: BEFORE,
    fenAfter: AFTER,
    evalBefore: cp(40),
    evalAfter: cp(-20),
    bestEvalAfter: cp(40),
    evalLoss: 60,
    bestMove: "d2d3",
    bestLine: ["d2d3", "f8c5"],
    topLines: [line("white", 1, 40, "d2d3 f8c5")],
    assessment: assessed("inaccuracy", "inaccuracy"),
    moverPrediction: {
      rating: 1500,
      topMoves: [
        { uci: "f3g5", prob: 0.4 },
        { uci: "e1g1", prob: 0.3 }
      ],
      playedProb: 0.4,
      playedRank: 1,
      bestProb: 0.1,
      bestRank: 3
    },
    clockRemainingMs: 300_000
  });

  /** Its deep analysis: castling is best, Ng5 threatens Nxf7. */
  const analysis: CommentaryMoveAnalysis = {
    move: {
      ...move({
        nodeId: "",
        ply: 7,
        san: "Ng5",
        playedMove: "f3g5",
        fenBefore: BEFORE,
        fenAfter: AFTER,
        evalBefore: cp(35),
        evalAfter: cp(25),
        bestEvalAfter: cp(35),
        evalLoss: 10,
        bestMove: "e1g1",
        bestLine: ["e1g1", "f8c5", "d2d3"],
        topLines: [
          line("white", 1, 35, "e1g1 f8c5 d2d3"),
          line("white", 2, 25, "f3g5 d7d5 e4d5 c6a5")
        ]
      }),
      replyLines: [line("black", 1, -25, "d7d5 e4d5 c6a5")],
      playedRank: 2,
      moverPrediction: {
        rating: 2600,
        topMoves: [
          { uci: "e1g1", prob: 0.5 },
          { uci: "f3g5", prob: 0.2 }
        ],
        playedProb: 0.2,
        playedRank: 2
      },
      wdlBefore: { win: 200, draw: 700, loss: 100 },
      motifs: ["threat"]
    },
    engineName: "Stockfish 17.1",
    search: { depth: 30, moveTimeMs: 10_000 },
    moverCandidateLines: [],
    replyCandidateLines: [],
    threat: { fen: THREAT, line: line("white", 1, 450, "g5f7 d8e7 f7h8") },
    maia: { rating: 2600, before: [{ uci: "e1g1", prob: 0.5 }], after: [] },
    second: { engineName: "Lc0", lines: [line("white", 1, 30, "e1g1 f8c5")] }
  };

  it("takes the analysis's evaluations and lines, keeping the review's mark, Maia reading and clock", () => {
    const merged = withMoveAnalysis(reviewed, analysis);
    expect(merged).toMatchObject({
      nodeId: "n7",
      bestMove: "e1g1",
      evalLoss: 10,
      playedRank: 2,
      motifs: ["threat"],
      assessment: reviewed.assessment,
      clockRemainingMs: 300_000
    });
    // Maia's odds of the review's best move no longer name the best move.
    expect(merged.moverPrediction).not.toHaveProperty("bestProb");
    expect(merged.moverPrediction?.playedProb).toBe(0.4);
    const same = withMoveAnalysis({ ...reviewed, bestMove: "e1g1" }, analysis);
    expect(same.moverPrediction?.bestProb).toBe(0.1);
  });

  it("adds the analysis's facts, its engine and the move's threat", () => {
    const payload = buildInsightPayload(withMoveAnalysis(reviewed, analysis), {
      userRating: 1500,
      playerColor: "white",
      analysis,
      context: { moves: [reviewed], review: { schemaVersion: 4, engineName: "Stockfish 16" } }
    })!;
    expect(() => reviewInsightPayloadSchema.parse(payload)).not.toThrow();
    expect(payload).toMatchObject({
      player: { rating: 1500, color: "white" },
      annotation: "inaccuracy",
      engines: {
        stockfish: { engineName: "Stockfish 17.1", moveTimeMs: 10_000, bestMoveSan: "O-O" },
        maia: { model: "maia3", rating: 1500 }
      },
      analysis: {
        engineName: "Stockfish 17.1",
        threat: { san: "Nxf7", strength: "decisive" },
        secondOpinion: { bestMoveSan: "O-O", agreesWithBest: true }
      }
    });
    expect(payload.voice).toBeUndefined();
    expect(payload.engineSignals).toContainEqual({
      kind: "quiet_threat",
      threatSan: "Nxf7",
      threatMaterialCp: 425
    });
    // The threat and the options may be named; a move nobody found may not.
    const prose =
      "Ng5 eyes f7: Nxf7 would fork the queen and the rook. Castling with O-O was a touch more solid.";
    expect(validateProse(prose, payload)).toMatchObject({ ok: true });
    expect(validateProse("Bb5 was better.", payload)).toMatchObject({ ok: false });
  });

  it("explains a saved move too thin for a payload of its own from its analysis", () => {
    const options = { userRating: 1500, playerColor: "white" as const };
    const thin = { ...reviewed, evalBefore: null, evalAfter: null, bestLine: [] };
    expect(buildInsightPayload(thin, options)).toBeNull();
    const payload = analysedInsightPayload(thin, analysis, options);
    expect(payload).toMatchObject({
      engines: { stockfish: { bestMoveSan: "O-O" } },
      analysis: { engineName: "Stockfish 17.1" }
    });
    // An analysis that can't brief a model either: the review's own facts, then nothing.
    const empty = { ...analysis, move: { ...analysis.move, bestLine: [] } };
    expect(analysedInsightPayload(reviewed, empty, options)?.analysis).toBeUndefined();
    expect(analysedInsightPayload(thin, empty, options)).toBeNull();
  });

  it("is written by the commentator, about the players, with the broadcast's context", () => {
    const payload = buildInsightPayload(analysis.move, {
      userRating: 2600,
      analysis,
      commentator: {
        context: { players: { white: "Carlsen", black: "Gukesh" } },
        clock: { moverRemainingSec: 120 }
      }
    })!;
    expect(() => reviewInsightPayloadSchema.parse(payload)).not.toThrow();
    expect(payload).toMatchObject({
      voice: "commentator",
      context: { players: { white: "Carlsen", black: "Gukesh" } },
      clock: { moverRemainingSec: 120 },
      // Without a review, the analysis's own Maia 3 reading is the evidence.
      engines: { maia: { model: "maia3", rating: 2600 } }
    });
    expect(payload.player).toBeUndefined();
  });

  it("keeps the lines the commentary's moves link to: both sides' options and the threat", () => {
    const withMore: CommentaryMoveAnalysis = {
      ...analysis,
      moverCandidateLines: [line("white", 1, 15, "c2c3 g8f6")],
      replyCandidateLines: [line("black", 1, -250, "h7h6 g5f7")]
    };
    expect(analysisLines(withMore)).toStrictEqual({
      top: [
        { multipv: 1, pv: ["e1g1", "f8c5", "d2d3"] },
        { multipv: 2, pv: ["f3g5", "d7d5", "e4d5", "c6a5"] },
        { multipv: 3, pv: ["c2c3", "g8f6"] },
        { multipv: 4, pv: ["e1g1", "f8c5"] }
      ],
      reply: [
        { multipv: 1, pv: ["d7d5", "e4d5", "c6a5"] },
        { multipv: 2, pv: ["h7h6", "g5f7"] }
      ],
      threat: ["g5f7", "d8e7", "f7h8"]
    });
  });

  it("adds the lines the commentator's tools looked at after the analysis's, numbered on", () => {
    const lines = analysisLines(analysis);
    expect(withToolLines(lines, undefined)).toBe(lines);
    const merged = withToolLines(lines, {
      top: [{ multipv: 1, pv: ["c4f7", "e8f7"] }],
      reply: [{ multipv: 1, pv: ["h7h6", "g5f7", "d8e7"] }]
    });
    expect(merged.top.at(-1)).toStrictEqual({
      multipv: lines.top.length + 1,
      pv: ["c4f7", "e8f7"]
    });
    expect(merged.reply.at(-1)).toStrictEqual({
      multipv: lines.reply.length + 1,
      pv: ["h7h6", "g5f7", "d8e7"]
    });
    expect(merged.threat).toStrictEqual(lines.threat);
  });
});

describe("the story so far", () => {
  const base = reviewInsightPayloadSchema.parse(
    buildInsightPayload(move({ ply: 9, san: "Nf3" }), { userRating: 1500 })
  );

  it("sends the game's last three comments before the move, oldest first", () => {
    const sent = withPreviousComments(base, [
      { ply: 5, san: "Bc4", text: "Five." },
      { ply: 10, san: "d4", text: "After the move: not sent." },
      { ply: 4, san: "Nc6", text: "Four." },
      { ply: 6, san: "Nf6", text: "Six." },
      { ply: 2, san: "e5", text: "Two." },
      { ply: 3, san: "--", text: "Not a move." }
    ]);
    expect(sent.previousComments).toStrictEqual([
      { moveNumberSan: "2...", san: "Nc6", text: "Four." },
      { moveNumberSan: "3.", san: "Bc4", text: "Five." },
      { moveNumberSan: "3...", san: "Nf6", text: "Six." }
    ]);
    // The main process accepts it as sent.
    expect(reviewInsightPayloadSchema.parse(sent).previousComments).toHaveLength(3);
    expect(withPreviousComments(base, [])).toBe(base);
  });
});
