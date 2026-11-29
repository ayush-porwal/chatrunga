import { describe, expect, it } from "vitest";
import type { AnalysisLine, CommentaryMoveAnalysis, EngineScore, Wdl } from "../types/engine";
import { nullMoveFen } from "../chess/null-move";
import { buildAnalysisFacts, threatSignal, wdlOutlook } from "./analysis-facts";

/** 1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6, and White's 4. Ng5 (hitting f7). */
const BEFORE = "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
const AFTER = "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4";

/** A line searched from a position with `turn` to move: its score from that side's view. */
function line(turn: "white" | "black", multipv: number, cp: number, pv: string): AnalysisLine {
  const score: EngineScore = { type: "cp", value: cp };
  const scoreWhite: EngineScore = { type: "cp", value: turn === "white" ? cp : -cp };
  return { multipv, depth: 30, score, scoreWhite, pv: pv.split(" ") };
}

const withWdl = (searched: AnalysisLine, wdl: Wdl): AnalysisLine => ({ ...searched, wdl });

function analysis(overrides: Partial<CommentaryMoveAnalysis> = {}): CommentaryMoveAnalysis {
  const topLines = [
    withWdl(line("white", 1, 35, "e1g1 f8c5 d2d3"), { win: 200, draw: 700, loss: 100 }),
    line("white", 2, 30, "d2d3 f8c5 c2c3"),
    line("white", 3, 25, "f3g5 d7d5 e4d5 c6a5"),
    line("white", 4, -150, "c4f7 e8f7 f3g5 f7g8")
  ];
  const replyLines = [
    withWdl(line("black", 1, -25, "d7d5 e4d5 c6a5 c4b5 c7c6"), { win: 150, draw: 600, loss: 250 }),
    line("black", 2, -60, "f8c5 g5f7 c5f2")
  ];
  return {
    move: {
      nodeId: "",
      ply: 7,
      san: "Ng5",
      playedMove: "f3g5",
      fenBefore: BEFORE,
      fenAfter: AFTER,
      evalBefore: topLines[0].scoreWhite,
      evalAfter: { type: "cp", value: 25 },
      bestEvalAfter: topLines[0].scoreWhite,
      evalLoss: 10,
      bestMove: "e1g1",
      bestLine: topLines[0].pv,
      topLines,
      replyLines,
      playedRank: 3,
      wdlBefore: topLines[0].wdl,
      wdlAfter: replyLines[0].wdl,
      motifs: []
    },
    engineName: "Stockfish 17.1",
    search: { depth: 30, moveTimeMs: 10_000 },
    moverCandidateLines: [line("white", 1, 15, "c2c3 g8f6")],
    replyCandidateLines: [line("black", 1, -250, "h7h6 g5f7 d8e7 f7h8")],
    threat: { fen: nullMoveFen(AFTER)!, line: line("white", 1, 450, "g5f7 d8e7 f7h8 d7d5") },
    maia: {
      rating: 2600,
      before: [
        { uci: "f3g5", prob: 0.351 },
        { uci: "d2d3", prob: 0.3 },
        { uci: "e1g1", prob: 0.2 },
        { uci: "c2c3", prob: 0.06 }
      ],
      after: [
        { uci: "d7d5", prob: 0.5 },
        { uci: "f8c5", prob: 0.15 },
        { uci: "h7h6", prob: 0.1 }
      ]
    },
    second: { engineName: "Lc0 v0.31", lines: [line("white", 1, 28, "d2d3 f8c5")] },
    ...overrides
  };
}

describe("buildAnalysisFacts", () => {
  it("lists the mover's options with exact verdicts, the played move and Maia's moves", () => {
    const facts = buildAnalysisFacts(analysis());
    expect(facts.engineName).toBe("Stockfish 17.1");
    expect(facts.depth).toBe(30);
    expect(facts.maiaRating).toBe(2600);
    expect(
      facts.moverOptions.map(({ san, verdict, engineRank, humanProb, played }) => ({
        san,
        verdict,
        engineRank,
        humanProb,
        played
      }))
    ).toStrictEqual([
      { san: "O-O", verdict: "best", engineRank: 1, humanProb: 0.2, played: undefined },
      { san: "d3", verdict: "near_best", engineRank: 2, humanProb: 0.3, played: undefined },
      { san: "Ng5", verdict: "near_best", engineRank: 3, humanProb: 0.35, played: true },
      { san: "Bxf7+", verdict: "blunder", engineRank: 4, humanProb: undefined, played: undefined },
      { san: "c3", verdict: "near_best", engineRank: undefined, humanProb: 0.06, played: undefined }
    ]);
    const ng5 = facts.moverOptions[2];
    expect(ng5.lineSan).toStrictEqual(["Ng5", "d5", "exd5", "Na5"]);
    expect(ng5.assessment).toBe("equal");
    expect(ng5.facts.length).toBeGreaterThan(0);
  });

  it("flags a forcing sideline: check, capture and the material it gives up", () => {
    const bxf7 = buildAnalysisFacts(analysis()).moverOptions.find((o) => o.san === "Bxf7+");
    expect(bxf7?.forcing).toStrictEqual(expect.arrayContaining(["check", "capture", "sacrifice"]));
    expect(bxf7?.facts.some((fact) => fact.includes("f7"))).toBe(true);
  });

  it("gives the opponent's replies their verdicts against its best reply", () => {
    const replies = buildAnalysisFacts(analysis()).replyOptions;
    expect(replies.map(({ san, verdict, humanProb }) => [san, verdict, humanProb])).toStrictEqual([
      ["d5", "best", 0.5],
      ["Bc5", "good", 0.15],
      ["h6", "blunder", 0.1]
    ]);
    expect(replies.every((reply) => reply.facts.length <= 4)).toBe(true);
  });

  it("says what the move threatens and how strongly", () => {
    const { threat } = buildAnalysisFacts(analysis());
    expect(threat).toMatchObject({
      san: "Nxf7",
      lineSan: ["Nxf7", "Qe7", "Nxh8", "d5"],
      strength: "decisive",
      assessment: "white_winning"
    });
    expect(threat?.facts.some((fact) => fact.includes("forks"))).toBe(true);
    // A free move that gains little is a plan, not a threat.
    const quiet = analysis({
      threat: { fen: nullMoveFen(AFTER)!, line: line("white", 1, 40, "d2d3 d7d5") }
    });
    expect(buildAnalysisFacts(quiet).threat?.strength).toBe("none");
  });

  it("reads plans from the main line after the move", () => {
    expect(buildAnalysisFacts(analysis()).plans).toStrictEqual({
      black: ["pawn break …d5", "pawn break …c6"]
    });
  });

  it("gives the second engine's opinion and whether it agrees", () => {
    expect(buildAnalysisFacts(analysis()).secondOpinion).toStrictEqual({
      engineName: "Lc0 v0.31",
      bestMoveSan: "d3",
      lineSan: ["d3", "Bc5"],
      assessment: "equal",
      agreesWithBest: false,
      playedIsItsBest: false
    });
    const agreeing = analysis({
      second: { engineName: "Lc0", lines: [line("white", 1, 30, "e1h1 f8c5")] }
    });
    // Lc0 writes castling as the king taking its rook: still the same move.
    expect(buildAnalysisFacts(agreeing).secondOpinion?.agreesWithBest).toBe(true);
  });

  it("puts the win/draw/loss chances in words", () => {
    expect(buildAnalysisFacts(analysis()).outlook).toStrictEqual({
      before: "drawish",
      after: "balanced"
    });
  });

  it("leaves out what the analysis doesn't have", () => {
    const thin = analysis({
      threat: null,
      maia: null,
      second: null,
      moverCandidateLines: [],
      replyCandidateLines: []
    });
    thin.move = { ...thin.move, replyLines: [], wdlBefore: null, wdlAfter: null };
    const facts = buildAnalysisFacts(thin);
    expect(facts.threat).toBeUndefined();
    expect(facts.secondOpinion).toBeUndefined();
    expect(facts.outlook).toBeUndefined();
    expect(facts.plans).toBeUndefined();
    expect(facts.maiaRating).toBeUndefined();
    expect(facts.replyOptions).toStrictEqual([]);
    expect(facts.moverOptions).toHaveLength(4);
  });

  it("keeps line 1 the only best when a searched candidate scores above it", () => {
    const options = buildAnalysisFacts(
      analysis({ moverCandidateLines: [line("white", 1, 80, "c2c3 g8f6")] })
    ).moverOptions;
    expect(
      options.filter((option) => option.verdict === "best").map(({ san }) => san)
    ).toStrictEqual(["O-O"]);
    expect(options.find((option) => option.san === "c3")?.verdict).toBe("near_best");
  });

  it("keeps the played move when the options are capped", () => {
    const many = analysis({
      maia: null,
      moverCandidateLines: [
        line("white", 1, 0, "a2a3"),
        line("white", 2, 0, "a2a4"),
        line("white", 3, 0, "h2h3"),
        line("white", 4, 0, "h2h4"),
        line("white", 5, 0, "b2b3")
      ]
    });
    many.move = {
      ...many.move,
      topLines: many.move.topLines.filter((item) => item.pv[0] !== "f3g5")
    };
    many.moverCandidateLines.push(line("white", 6, 25, "f3g5 d7d5"));
    const options = buildAnalysisFacts(many).moverOptions;
    expect(options).toHaveLength(8);
    expect(options.at(-1)).toMatchObject({ san: "Ng5", played: true });
  });
});

describe("threatSignal", () => {
  it("signals a serious threat worth at least two pawns", () => {
    expect(threatSignal(analysis())).toStrictEqual({
      kind: "quiet_threat",
      threatSan: "Nxf7",
      threatMaterialCp: 425
    });
  });

  it("stays quiet without a real threat", () => {
    expect(threatSignal(analysis({ threat: null }))).toBeNull();
    const small = analysis({
      threat: { fen: nullMoveFen(AFTER)!, line: line("white", 1, 60, "d2d3 d7d5") }
    });
    expect(threatSignal(small)).toBeNull();
  });
});

describe("wdlOutlook", () => {
  it("reads chances from White's point of view whoever is to move", () => {
    expect(wdlOutlook({ win: 950, draw: 50, loss: 0 }, "white")).toBe("white_winning");
    expect(wdlOutlook({ win: 950, draw: 50, loss: 0 }, "black")).toBe("black_winning");
    expect(wdlOutlook({ win: 10, draw: 980, loss: 10 }, "white")).toBe("dead_draw");
    expect(wdlOutlook({ win: 600, draw: 350, loss: 50 }, "white")).toBe("white_close_to_winning");
    expect(wdlOutlook({ win: 600, draw: 350, loss: 50 }, "black")).toBe("black_close_to_winning");
    expect(wdlOutlook({ win: 300, draw: 600, loss: 100 }, "white")).toBe("white_pressing");
    expect(wdlOutlook({ win: 300, draw: 600, loss: 100 }, "black")).toBe("black_pressing");
    expect(wdlOutlook({ win: 300, draw: 400, loss: 300 }, "white")).toBe("balanced");
    expect(wdlOutlook({ win: 0, draw: 0, loss: 0 }, "white")).toBeUndefined();
    expect(wdlOutlook(null, "white")).toBeUndefined();
  });
});
