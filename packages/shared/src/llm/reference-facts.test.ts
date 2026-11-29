import { describe, expect, it } from "vitest";
import type { OpeningPosition, TablebasePosition } from "../types/references";
import {
  buildOpeningFacts,
  buildTablebaseFacts,
  mergePositions,
  sanOfUci
} from "./reference-facts";

/** King and rook against king, White to move. */
const KRK = "8/8/8/8/8/1k6/8/1K5R w - - 0 1";
/** King and pawn: the king must step in front of the pawn to win. */
const KPK = "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1";

describe("buildTablebaseFacts", () => {
  const winning: TablebasePosition = {
    category: "win",
    dtm: 21,
    moves: [
      // After the move, Black (to move) loses: the mover keeps the win.
      { uci: "h1h3", category: "loss", dtm: -20 },
      { uci: "h1h8", category: "loss", dtm: -24 },
      // A draw for Black to move (a made-up answer: only the mapping is under test).
      { uci: "h1c1", category: "draw", dtm: null }
    ]
  };

  it("reports the mover's result before and after, and whether the move keeps it", () => {
    const kept = buildTablebaseFacts({ fenBefore: KRK, playedSan: "Rh3+", position: winning });
    expect(kept).toStrictEqual({
      pieces: 3,
      before: "win",
      after: "win",
      verdict: "keeps_result",
      onlyMove: false,
      mateInBefore: 11,
      bestMoves: [
        { san: "Rh3+", result: "win", mateIn: 11 },
        { san: "Rh8", result: "win", mateIn: 13 }
      ]
    });

    const thrown = buildTablebaseFacts({ fenBefore: KRK, playedSan: "Rc1", position: winning });
    expect(thrown).toMatchObject({ before: "win", after: "draw", verdict: "throws_away_result" });
  });

  it("marks the only move that keeps the result", () => {
    const facts = buildTablebaseFacts({
      fenBefore: KPK,
      playedSan: "Kd2",
      position: {
        category: "win",
        dtm: null,
        moves: [
          { uci: "e1d2", category: "loss", dtm: null },
          { uci: "e1f2", category: "draw", dtm: null },
          { uci: "e2e4", category: "draw", dtm: null }
        ]
      }
    });
    expect(facts).toMatchObject({ verdict: "keeps_result", onlyMove: true });
    expect(facts?.bestMoves).toStrictEqual([{ san: "Kd2", result: "win" }]);
    expect(facts).not.toHaveProperty("mateInBefore");
  });

  it("builds nothing when the answer says the move improved on the position's result", () => {
    // A lost position whose move leaves the opponent only a cursed win: the answer contradicts
    // itself, so it can't say whether the move kept or changed the result.
    const contradictory: TablebasePosition = {
      category: "loss",
      dtm: -20,
      moves: [{ uci: "h1h3", category: "cursed-win", dtm: 30 }]
    };
    expect(
      buildTablebaseFacts({ fenBefore: KRK, playedSan: "Rh3+", position: contradictory })
    ).toBeUndefined();
  });

  it("builds nothing for results that aren't exact, big positions or a move it doesn't list", () => {
    const unsure: TablebasePosition = { ...winning, category: "maybe-win" };
    expect(
      buildTablebaseFacts({ fenBefore: KRK, playedSan: "Rh3+", position: unsure })
    ).toBeUndefined();
    expect(
      buildTablebaseFacts({
        fenBefore: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        playedSan: "e4",
        position: winning
      })
    ).toBeUndefined();
    expect(
      buildTablebaseFacts({ fenBefore: KRK, playedSan: "Kc1", position: winning })
    ).toBeUndefined();
  });
});

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function position(overrides: Partial<OpeningPosition> = {}): OpeningPosition {
  return {
    white: 400,
    draws: 400,
    black: 200,
    moves: [
      { uci: "e2e4", white: 200, draws: 200, black: 100, averageRating: 2550 },
      { uci: "d2d4", white: 150, draws: 150, black: 100, averageRating: 2560 },
      { uci: "g1f3", white: 40, draws: 40, black: 0, averageRating: 2580 },
      { uci: "b2b3", white: 10, draws: 10, black: 0, averageRating: null }
    ],
    topGames: [
      { white: "Carlsen, M.", black: "Anand, V.", year: 2014, winner: "white", uci: "e2e4" },
      { white: "Kasparov, G.", black: "Karpov, A.", year: 1985, winner: null, uci: "d2d4" }
    ],
    opening: null,
    ...overrides
  };
}

describe("buildOpeningFacts", () => {
  it("gives each source's record of the position and the played move, in SAN", () => {
    const facts = buildOpeningFacts({
      fenBefore: START,
      playedSan: "e4",
      sources: [
        { kind: "masters", name: "Lichess masters", attribution: "", position: position() },
        {
          kind: "local",
          name: "Local",
          attribution: "",
          position: position({
            white: 10,
            draws: 5,
            black: 5,
            moves: [{ uci: "d2d4", white: 10, draws: 5, black: 5, averageRating: 2450 }],
            topGames: [],
            opening: "Start"
          })
        }
      ]
    });
    expect(facts?.theory).toBe("main_line");
    expect(facts?.name).toBe("Start");
    expect(facts?.sources[0]).toStrictEqual({
      source: "masters",
      games: 1000,
      played: {
        games: 500,
        sharePct: 50,
        whitePct: 40,
        drawPct: 40,
        blackPct: 20,
        averageRating: 2550
      },
      topMoves: [
        {
          san: "e4",
          games: 500,
          sharePct: 50,
          whitePct: 40,
          drawPct: 40,
          blackPct: 20,
          averageRating: 2550
        },
        {
          san: "d4",
          games: 400,
          sharePct: 40,
          whitePct: 38,
          drawPct: 38,
          blackPct: 25,
          averageRating: 2560
        },
        {
          san: "Nf3",
          games: 80,
          sharePct: 8,
          whitePct: 50,
          drawPct: 50,
          blackPct: 0,
          averageRating: 2580
        },
        { san: "b3", games: 20, sharePct: 2, whitePct: 50, drawPct: 50, blackPct: 0 }
      ]
    });
    expect(facts?.sources[1]).toMatchObject({ source: "local", games: 20, played: { games: 0 } });
    expect(facts?.topGame).toStrictEqual({
      white: "Carlsen, M.",
      black: "Anand, V.",
      year: 2014,
      result: "1-0"
    });
  });

  it("tells theory, rare moves and novelties apart, and says nothing beyond the known games", () => {
    const theory = (playedSan: string, overrides: Partial<OpeningPosition> = {}) =>
      buildOpeningFacts({
        fenBefore: START,
        playedSan,
        sources: [{ kind: "masters", name: "", attribution: "", position: position(overrides) }]
      })?.theory;
    expect(theory("d4")).toBe("theory");
    expect(theory("b3")).toBe("theory");
    expect(
      theory("b3", {
        moves: [
          { uci: "e2e4", white: 400, draws: 400, black: 190, averageRating: null },
          { uci: "b2b3", white: 5, draws: 5, black: 0, averageRating: null }
        ]
      })
    ).toBe("rare");
    expect(theory("a4")).toBe("novelty");
    expect(theory("e4", { white: 3, draws: 2, black: 1 })).toBeUndefined();
  });

  it("calls a move missing from a source's shortened list rare, with no count for it", () => {
    // Only the most played moves are listed: 100 of the 1000 games went to moves not shown.
    const shortened = position({ moves: position().moves.slice(0, 2), white: 450, draws: 450 });
    const facts = buildOpeningFacts({
      fenBefore: START,
      playedSan: "a4",
      sources: [{ kind: "masters", name: "", attribution: "", position: shortened }]
    });
    expect(facts?.theory).toBe("rare");
    expect(facts?.sources[0]).not.toHaveProperty("played");
  });

  it("names a top game only when it played the same move, and nothing without sources", () => {
    const facts = buildOpeningFacts({
      fenBefore: START,
      playedSan: "Nf3",
      sources: [{ kind: "masters", name: "", attribution: "", position: position() }]
    });
    expect(facts).not.toHaveProperty("topGame");
    expect(buildOpeningFacts({ fenBefore: START, playedSan: "e4", sources: [] })).toBeUndefined();
  });
});

describe("mergePositions", () => {
  it("adds the installed databases up per move, weighting average ratings by games", () => {
    const merged = mergePositions([
      position({ moves: [{ uci: "e2e4", white: 1, draws: 0, black: 0, averageRating: 2400 }] }),
      position({ moves: [{ uci: "e2e4", white: 0, draws: 2, black: 1, averageRating: 2600 }] })
    ]);
    expect(merged?.white).toBe(800);
    expect(merged?.moves).toStrictEqual([
      { uci: "e2e4", white: 1, draws: 2, black: 1, averageRating: 2550 }
    ]);
  });

  it("weights each database's average by the rated games it covers", () => {
    const merged = mergePositions([
      // Ten games, one of them rated: its average speaks for that one game only.
      position({
        moves: [{ uci: "e2e4", white: 10, draws: 0, black: 0, averageRating: 1000, ratedGames: 1 }]
      }),
      position({
        moves: [{ uci: "e2e4", white: 3, draws: 0, black: 0, averageRating: 2000, ratedGames: 3 }]
      })
    ]);
    expect(merged?.moves[0]?.averageRating).toBe(1750);
  });
});

describe("sanOfUci", () => {
  it("writes castling either way and refuses illegal moves", () => {
    const fen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    expect(sanOfUci(fen, "e1g1")).toBe("O-O");
    expect(sanOfUci(fen, "e1h1")).toBe("O-O");
    expect(sanOfUci(fen, "e1e3")).toBeNull();
  });
});
