import { beforeEach, describe, expect, it } from "vitest";
import type { EngineInfo } from "@chaturanga/shared/types/engine";
import { analysisResults, clearAnalysisResults } from "../../../stores/analysis-store";
import { COMPARE, useEngineTabsStore } from "./engine-tabs-store";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const position = { fen: START, nodeId: "root" };
const line = (searchId: string, depth: number, multipv = 1): EngineInfo => ({
  engineId: "x",
  searchId,
  multipv,
  depth,
  score: { type: "cp", value: 20 },
  pv: ["e2e4"],
  raw: "",
  receivedAt: 0
});
const store = () => useEngineTabsStore.getState();
const lane = (engineId: string) => store().lanes[engineId]!;

describe("engine tabs store", () => {
  beforeEach(() => {
    clearAnalysisResults();
    useEngineTabsStore.setState({
      lanes: {},
      paused: [],
      selected: null,
      boardEngineId: null,
      restarts: {},
      fresh: []
    });
  });

  it("keeps each engine's lines apart, by the search they belong to", () => {
    store().startLane("sf", { searchId: "s1", resultKey: "k-sf", position });
    store().startLane("lc0", { searchId: "l1", resultKey: "k-lc0", position });
    store().applyInfos([line("s1", 20), line("l1", 7), line("old", 30)]);
    expect(lane("sf").topLines.map((info) => info.depth)).toStrictEqual([20]);
    expect(lane("lc0").topLines.map((info) => info.depth)).toStrictEqual([7]);
    // Remembered under its key: the same position searched again starts from them.
    expect(analysisResults.get("k-sf")?.[0].depth).toBe(20);
    store().startLane("sf", { searchId: "s2", resultKey: "k-sf", position });
    expect(lane("sf").topLines.map((info) => info.depth)).toStrictEqual([20]);
  });

  it("a stopped (paused) engine keeps its lines; its later output is dropped", () => {
    store().startLane("sf", { searchId: "s1", resultKey: null, position });
    store().applyInfos([line("s1", 12)]);
    store().stopLane("sf");
    store().applyInfos([line("s1", 13)]);
    expect(lane("sf")).toMatchObject({ status: "idle", searchId: null });
    expect(lane("sf").topLines.map((info) => info.depth)).toStrictEqual([12]);
  });

  it("Restart clears an engine's lines and its next search forgets what it found", () => {
    store().startLane("sf", { searchId: "s1", resultKey: "k", position });
    store().applyInfos([line("s1", 18)]);
    store().setPaused(["sf"]);
    store().restart("sf");
    expect(store()).toMatchObject({ paused: [], fresh: ["sf"], restarts: { sf: 1 } });
    expect(lane("sf").topLines).toStrictEqual([]);
    store().startLane("sf", { searchId: "s2", resultKey: "k", position });
    expect(lane("sf").topLines).toStrictEqual([]);
    expect(store().fresh).toStrictEqual([]);
  });

  it("the board follows the last selected engine that evaluates, not Maia or Compare", () => {
    store().select("lc0", true);
    store().select("maia", false);
    expect(store()).toMatchObject({ selected: "maia", boardEngineId: "lc0" });
    store().select(COMPARE, false);
    expect(store()).toMatchObject({ selected: COMPARE, boardEngineId: "lc0" });
  });

  it("a closed engine's lane, pause and selection go", () => {
    store().startLane("lc0", { searchId: "l1", resultKey: null, position });
    store().setPaused(["lc0"]);
    store().select("lc0", true);
    store().dropLane("lc0");
    expect(store()).toMatchObject({ lanes: {}, paused: [], selected: null, boardEngineId: null });
  });

  it("an engine's failure ends its search with the reason", () => {
    store().startLane("sf", { searchId: "s1", resultKey: null, position });
    store().failLane("sf", "Stockfish quit during the search.");
    expect(lane("sf")).toMatchObject({
      status: "error",
      error: "Stockfish quit during the search.",
      searchId: null
    });
  });
});
