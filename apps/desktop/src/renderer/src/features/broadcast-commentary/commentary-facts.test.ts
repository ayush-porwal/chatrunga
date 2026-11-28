import { describe, expect, it } from "vitest";
import { createEmptyGame } from "@chaturanga/shared/chess/pgn";
import type { BroadcastMove, BroadcastPlayer } from "@chaturanga/shared/types/broadcast";
import type { MoveNode } from "@chaturanga/shared/types/chess";
import type { EngineInfo } from "@chaturanga/shared/types/engine";
import { useAnalysisStore } from "../../stores/analysis-store";
import { mergeLiveLine } from "../broadcasts/live-line";
import {
  buildCommentaryPayload,
  commentaryKey,
  liveLineTo,
  moveLabel,
  readingAt,
  watchPanelEngine,
  type PositionReading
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
  { uci: "a7a6", san: "a6", clock: "1:55:02" }
];

function live() {
  const merged = mergeLiveLine(createEmptyGame().moveTree, MOVES);
  if (!merged) throw new Error("the moves don't play");
  return merged;
}

/** The live line up to 3...a6, failing the test when it isn't one. */
function lineToA6() {
  const { moveTree, liveIds } = live();
  const line = liveLineTo(moveTree, liveIds, liveIds[6]);
  if (!line) throw new Error("not on the live line");
  return line;
}

/** Readings of the positions before and after the last move of `line`. */
function readingsAround(
  line: readonly MoveNode[],
  before: PositionReading,
  after: PositionReading
): (fen: string) => PositionReading | null {
  const readings = new Map([
    [line.at(-1)?.fenBefore, before],
    [line.at(-1)?.fenAfter, after]
  ]);
  return (fen) => readings.get(fen) ?? null;
}

describe("buildCommentaryPayload", () => {
  it("sends the move, its mover, the line before it and both clocks", () => {
    const line = lineToA6();
    expect(line.map((node) => node.san)).toStrictEqual(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"]);
    const payload = buildCommentaryPayload({
      players,
      event,
      line,
      result: "*",
      reading: () => null
    });
    expect(payload?.move).toMatchObject({
      moveNumberSan: "3...",
      san: "a6",
      uci: "a7a6",
      mover: "black",
      moverClock: "1:55:02",
      opponentClock: "1:57:40"
    });
    expect(payload?.move.result).toBeUndefined();
    expect(payload?.players.black).toStrictEqual({ name: "Gukesh D", title: "GM" });
    expect(payload?.recentMoves.at(-1)).toStrictEqual({ moveNumberSan: "3.", san: "Bb5" });
    expect(payload?.engine).toBeUndefined();
    expect(moveLabel(line[5])).toBe("3… a6");
  });

  it("reads the engine's evaluation and lines in words and SAN", () => {
    const line = lineToA6();
    const payload = buildCommentaryPayload({
      players,
      event,
      line,
      result: "1-0",
      reading: readingsAround(
        line,
        { score: { type: "cp", value: 20 }, pv: ["a7a6", "b5a4", "g8f6"] },
        { score: { type: "cp", value: 150 }, pv: ["b5a4"] }
      )
    });
    expect(payload?.engine).toStrictEqual({
      before: "equal",
      after: "white_clearly_better",
      bestMoveSan: "a6",
      bestLineSan: ["a6", "Ba4", "Nf6"],
      playedIsBest: true,
      replyLineSan: ["Ba4"]
    });
    expect(payload?.move.result).toBe("1-0");
  });

  it("explains only the game's own moves", () => {
    const { moveTree, liveIds } = live();
    expect(liveLineTo(moveTree, liveIds, "root")).toBeNull();
    expect(liveLineTo(moveTree, liveIds, "a move of your own")).toBeNull();
    expect(commentaryKey("g1", { ply: 6, uci: "a7a6" })).toBe("g1:6:a7a6");
  });
});

describe("readingAt", () => {
  it("prefers the analysis panel's deepest line, its score turned to White's side", () => {
    const fen = "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3";
    const line = (depth: number, value: number): EngineInfo => ({
      engineId: "sf",
      multipv: 1,
      depth,
      score: { type: "cp", value },
      pv: ["a7a6"],
      raw: "",
      receivedAt: 0
    });
    const stop = watchPanelEngine();
    useAnalysisStore.setState({ resultFen: fen, topLines: [line(24, 40)] });
    // A shallower line (a search starting over) doesn't replace it.
    useAnalysisStore.setState({ resultFen: fen, topLines: [line(3, -300)] });
    stop();
    useAnalysisStore.setState({ resultFen: fen, topLines: [line(30, 500)] });
    expect(readingAt(fen, { [fen]: { type: "cp", value: 999 } })).toMatchObject({
      score: { type: "cp", value: -40 },
      pv: ["a7a6"]
    });
  });

  it("falls back to the boards' quick evaluation, without a line", () => {
    expect(readingAt("fen-a", { "fen-a": { type: "mate", value: 3 } })).toStrictEqual({
      score: { type: "mate", value: 3 },
      pv: []
    });
    expect(readingAt("fen-b", { "fen-b": null })).toBeNull();
  });
});
