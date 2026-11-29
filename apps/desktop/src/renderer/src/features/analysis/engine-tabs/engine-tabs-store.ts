import { create } from "zustand";
import type { EngineInfo, EngineStatus, MaiaMoveProb } from "@chaturanga/shared/types/engine";
import { analysisResults, mergeInfos, rememberResult } from "../../../stores/analysis-store";

/** The position an engine's lines were found in: they read from there (paused, after the board moved). */
export type LanePosition = { fen: string; nodeId: string };

/** One engine analysing beside others: its search and what it found. */
export type EngineLane = {
  /** The search (or Maia request) whose output is wanted; null while none runs. */
  searchId: string | null;
  status: EngineStatus;
  error: string | null;
  topLines: EngineInfo[];
  bestMove: string | null;
  /** The key its lines are remembered under (shared with the one-engine analysis's cache). */
  resultKey: string | null;
  position: LanePosition | null;
  /** Maia's likely moves (its tab), null for an engine that searches. */
  maia: MaiaMoveProb[] | null;
};

/** The Compare tab, beside the engines' tabs. */
export const COMPARE = "compare";

const EMPTY_LANE: EngineLane = {
  searchId: null,
  status: "idle",
  error: null,
  topLines: [],
  bestMove: null,
  resultKey: null,
  position: null,
  maia: null
};

/** Each engine's lane, by engine id (an engine without one hasn't searched yet). */
export type EngineLanes = Readonly<Partial<Record<string, EngineLane>>>;

type EngineTabsState = {
  lanes: EngineLanes;
  /** Engines switched off one by one (paused: their lines stay as they were). */
  paused: readonly string[];
  /** The selected tab: an engine's id or COMPARE (null: the first tab). */
  selected: string | null;
  /** The engine the board's evaluation bar and arrows follow: the last engine tab selected that searches. */
  boardEngineId: string | null;
  /** Restarts asked for per engine (a search from scratch, see restart). */
  restarts: Record<string, number>;
  /** Engines whose next search starts from scratch (their hash cleared). */
  fresh: readonly string[];
  /** Selects a tab; `searches`: an engine with an evaluation, which the board then follows. */
  select: (tab: string, searches: boolean) => void;
  setPaused: (paused: readonly string[]) => void;
  /** `engineId` searches its position again from scratch: its lines go now. */
  restart: (engineId: string) => void;
  /** A search starts: its lines are the ones remembered for `resultKey` until it gets as deep. */
  startLane: (
    engineId: string,
    search: { searchId: string; resultKey: string | null; position: LanePosition }
  ) => void;
  /** The search stopped (paused, or nothing to search): its lines stay. */
  stopLane: (engineId: string) => void;
  /** A throttled batch of engine lines, each applied to the lane whose search it belongs to. */
  applyInfos: (infos: readonly EngineInfo[]) => void;
  updateLane: (engineId: string, patch: Partial<EngineLane>) => void;
  /** The engine's search failed. */
  failLane: (engineId: string, message: string) => void;
  /** The engine's tab is gone. */
  dropLane: (engineId: string) => void;
  /** Every lane's lines go (a new board). */
  clearLanes: () => void;
};

export const useEngineTabsStore = create<EngineTabsState>((set) => {
  const patchLane = (engineId: string, patch: (lane: EngineLane) => Partial<EngineLane>) =>
    set((state) => {
      const lane = state.lanes[engineId] ?? EMPTY_LANE;
      return { lanes: { ...state.lanes, [engineId]: { ...lane, ...patch(lane) } } };
    });
  return {
    lanes: {},
    paused: [],
    selected: null,
    boardEngineId: null,
    restarts: {},
    fresh: [],
    select: (selected, searches) =>
      set((state) => ({ selected, boardEngineId: searches ? selected : state.boardEngineId })),
    setPaused: (paused) => set({ paused }),
    restart: (engineId) =>
      set((state) => ({
        restarts: { ...state.restarts, [engineId]: (state.restarts[engineId] ?? 0) + 1 },
        fresh: [...state.fresh.filter((id) => id !== engineId), engineId],
        paused: state.paused.filter((id) => id !== engineId),
        lanes: {
          ...state.lanes,
          [engineId]: { ...(state.lanes[engineId] ?? EMPTY_LANE), topLines: [], bestMove: null }
        }
      })),
    startLane: (engineId, { searchId, resultKey, position }) =>
      set((state) => {
        const fresh = state.fresh.includes(engineId);
        if (fresh && resultKey) analysisResults.delete(resultKey);
        const lane = state.lanes[engineId] ?? EMPTY_LANE;
        return {
          fresh: fresh ? state.fresh.filter((id) => id !== engineId) : state.fresh,
          lanes: {
            ...state.lanes,
            [engineId]: {
              ...EMPTY_LANE,
              searchId,
              status: "thinking",
              resultKey,
              position,
              topLines: resultKey ? (analysisResults.get(resultKey) ?? []) : [],
              // Maia's moves for the same position stay until its answer replaces them.
              maia: lane.position?.fen === position.fen ? lane.maia : null
            }
          }
        };
      }),
    stopLane: (engineId) =>
      patchLane(engineId, (lane) => ({
        searchId: null,
        status: lane.status === "thinking" ? "idle" : lane.status
      })),
    applyInfos: (infos) =>
      set((state) => {
        const lanes = { ...state.lanes };
        let changed = false;
        for (const [engineId, lane] of Object.entries(state.lanes)) {
          const searchId = lane?.searchId;
          const own = infos.filter((info) => searchId && info.searchId === searchId);
          if (!lane || !own.length) continue;
          const { topLines } = mergeInfos(lane.topLines, own);
          rememberResult(lane.resultKey, topLines);
          lanes[engineId] = { ...lane, topLines, status: "thinking" };
          changed = true;
        }
        return changed ? { lanes } : state;
      }),
    updateLane: (engineId, patch) => patchLane(engineId, () => patch),
    failLane: (engineId, message) =>
      patchLane(engineId, () => ({ status: "error", error: message, searchId: null })),
    dropLane: (engineId) =>
      set((state) => {
        const { [engineId]: _dropped, ...lanes } = state.lanes;
        return {
          lanes,
          paused: state.paused.filter((id) => id !== engineId),
          selected: state.selected === engineId ? null : state.selected,
          boardEngineId: state.boardEngineId === engineId ? null : state.boardEngineId
        };
      }),
    clearLanes: () => set({ lanes: {} })
  };
});
