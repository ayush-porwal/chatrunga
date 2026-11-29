import type { EngineConfig, EngineInfo } from "@chaturanga/shared/types/engine";
import { useAnalysisStore } from "../../../stores/analysis-store";
import { useGameStore } from "../../../stores/game-store";
import { pausedAnalysisAt } from "../live-analysis";
import { isMaiaTab } from "./engine-tabs";
import { useEngineTabsStore, type EngineLane } from "./engine-tabs-store";

const NO_LINES: EngineInfo[] = [];

type AnalysisState = ReturnType<typeof useAnalysisStore.getState>;
type GameState = ReturnType<typeof useGameStore.getState>;
type Readout = Pick<
  AnalysisState,
  "activeEngineId" | "status" | "error" | "bestMove" | "topLines" | "resultFen" | "paused"
>;

/** The engine the board follows: the last selected tab that searches, else the first one. */
function boardEngine(tabs: readonly EngineConfig[], chosen: string | null): string | null {
  const searching = tabs.filter((engine) => !isMaiaTab(engine));
  const engine = searching.find((candidate) => candidate.id === chosen) ?? searching.at(0);
  return engine ? engine.id : null;
}

/**
 * What the board reads of `lane`: its lines on the position they were found in (none elsewhere
 * while analysis runs), paused there when `stopped` with lines to keep.
 */
function laneReadout(
  lane: EngineLane,
  game: GameState,
  stopped: boolean
): Omit<Readout, "activeEngineId"> {
  const { position } = lane;
  if (!position)
    return {
      status: lane.status,
      error: lane.error,
      bestMove: null,
      topLines: NO_LINES,
      resultFen: null,
      paused: null
    };
  const here = position.nodeId === game.currentNodeId && position.fen === game.currentFen;
  const keep = stopped && lane.topLines.length > 0;
  return {
    status: lane.status,
    error: lane.error,
    bestMove: here ? lane.bestMove : null,
    topLines: here || game.mode !== "analysis" ? lane.topLines : NO_LINES,
    resultFen: position.fen,
    paused: keep ? pausedAnalysisAt(game.moveTree, position.nodeId, position.fen) : null
  };
}

/** Whether the analysis store shows something other than `next`. */
function differs(next: Readout, current: AnalysisState): boolean {
  const keys = ["activeEngineId", "status", "error", "bestMove", "topLines", "resultFen"] as const;
  if (keys.some((key) => next[key] !== current[key])) return true;
  return next.paused?.nodeId !== current.paused?.nodeId || next.paused?.fen !== current.paused?.fen;
}

/**
 * The board's engine (the last selected tab that searches, else the first) as the analysis store's
 * own: what the evaluation bar, the board's arrows and the commentator read. Its lines show only on
 * the position they were found in; switched off (or analysis off), they are paused there.
 * Left alone while a target or a game holds the analysis store.
 */
export function mirrorBoardEngine(tabs: readonly EngineConfig[]): void {
  const game = useGameStore.getState();
  const analysis = useAnalysisStore.getState();
  if (analysis.target || (game.mode !== "analysis" && game.mode !== "freeplay")) return;
  const { lanes, paused, boardEngineId } = useEngineTabsStore.getState();
  const engineId = boardEngine(tabs, boardEngineId);
  const lane = engineId ? lanes[engineId] : undefined;
  if (!engineId || !lane) return;
  const stopped = game.mode !== "analysis" || paused.includes(engineId);
  const next: Readout = { activeEngineId: engineId, ...laneReadout(lane, game, stopped) };
  if (differs(next, analysis)) useAnalysisStore.setState({ ...next, latestInfo: null });
}
