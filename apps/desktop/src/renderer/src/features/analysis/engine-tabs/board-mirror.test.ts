import { beforeEach, describe, expect, it } from "vitest";
import type { EngineConfig, EngineInfo } from "@chaturanga/shared/types/engine";
import { useAnalysisStore } from "../../../stores/analysis-store";
import { useGameStore } from "../../../stores/game-store";
import { boardShowsLiveAnalysis, liveTopLine } from "../live-analysis";
import { mirrorBoardEngine } from "./board-mirror";
import { useEngineTabsStore } from "./engine-tabs-store";

const engine = (id: string, runtime: EngineConfig["runtime"] = "custom-uci") =>
  ({ id, name: id, runtime, isAvailable: true }) as EngineConfig;
const tabs = [engine("sf"), engine("lc0"), engine("maia", "maia3")];

const line = (searchId: string, move: string, cp: number): EngineInfo => ({
  engineId: "x",
  searchId,
  multipv: 1,
  depth: 20,
  score: { type: "cp", value: cp },
  pv: [move],
  raw: "",
  receivedAt: 0
});

/** What the evaluation bar and the board's arrows read (EvalBar, BoardView). */
function boardReading() {
  const game = useGameStore.getState();
  const analysis = useAnalysisStore.getState();
  if (!boardShowsLiveAnalysis(game, analysis.paused)) return null;
  return {
    engine: analysis.activeEngineId,
    arrow: liveTopLine(analysis, 0),
    score: analysis.topLines[0]?.score?.value ?? null
  };
}

describe("the board follows the selected engine's tab", () => {
  beforeEach(() => {
    useGameStore.getState().reset();
    useGameStore.getState().setMode("analysis");
    useAnalysisStore.setState({ target: null });
    useAnalysisStore.getState().reset();
    const { currentFen: fen, currentNodeId: nodeId } = useGameStore.getState();
    useEngineTabsStore.setState({
      lanes: {},
      paused: [],
      selected: null,
      boardEngineId: null,
      restarts: {},
      fresh: []
    });
    const tabsStore = useEngineTabsStore.getState();
    tabsStore.startLane("sf", { searchId: "s1", resultKey: null, position: { fen, nodeId } });
    tabsStore.startLane("lc0", { searchId: "l1", resultKey: null, position: { fen, nodeId } });
    tabsStore.applyInfos([line("s1", "e2e4", 30), line("l1", "d2d4", 18)]);
  });

  it("shows the first engine's lines, then the selected engine's", () => {
    mirrorBoardEngine(tabs);
    expect(boardReading()).toStrictEqual({ engine: "sf", arrow: "e2e4", score: 30 });
    useEngineTabsStore.getState().select("lc0", true);
    mirrorBoardEngine(tabs);
    expect(boardReading()).toStrictEqual({ engine: "lc0", arrow: "d2d4", score: 18 });
  });

  it("keeps the last engine that evaluates while Maia's tab or Compare is selected", () => {
    useEngineTabsStore.getState().select("lc0", true);
    useEngineTabsStore.getState().select("maia", false);
    mirrorBoardEngine(tabs);
    expect(boardReading()?.engine).toBe("lc0");
  });

  it("a paused engine's lines show only on the position they were found in", () => {
    useEngineTabsStore.getState().setPaused(["sf"]);
    useEngineTabsStore.getState().stopLane("sf");
    mirrorBoardEngine(tabs);
    expect(boardReading()).toMatchObject({ engine: "sf", arrow: "e2e4" });
    expect(useAnalysisStore.getState().paused).toMatchObject({ nodeId: "root" });

    useGameStore.getState().makeUciMove("e2e4");
    mirrorBoardEngine(tabs);
    expect(boardReading()).toMatchObject({ engine: "sf", arrow: "", score: null });
  });

  it("leaves the analysis store alone while a study's target holds it", () => {
    useAnalysisStore.setState({
      target: { owner: "study", nodeId: "n", rootFen: "", moves: [], fen: "" }
    });
    mirrorBoardEngine(tabs);
    expect(useAnalysisStore.getState().activeEngineId).toBeNull();
  });
});
