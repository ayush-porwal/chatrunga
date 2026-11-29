import { create } from "zustand";
import type { EngineInfo, EngineStatus } from "@chaturanga/shared/types/engine";
import type { AnalysisTarget, PausedAnalysis } from "../features/analysis/live-analysis";

type AnalysisStore = {
  /** The engine running now (live analysis, or the opponent in an engine game). */
  activeEngineId: string | null;
  status: EngineStatus;
  latestInfo: EngineInfo | null;
  topLines: EngineInfo[];
  bestMove: string | null;
  error: string | null;
  setActiveEngine: (engineId: string | null) => void;
  setStatus: (status: EngineStatus) => void;
  /**
   * A search begins: the previous position's lines no longer apply. With `resultKey` (position,
   * engine and line count), the deepest lines already found for it show at once, and the new
   * search replaces each one only when it gets as deep (stopping and starting again, or coming back
   * to a position, carries on from there instead of counting up from depth 1).
   */
  startSearch: (resultKey?: string | null, searchId?: string | null, fen?: string | null) => void;
  /** The key the running search's lines are remembered under (see startSearch). */
  resultKey: string | null;
  /** The position (FEN) the running search's lines belong to; null when not known. */
  resultFen: string | null;
  /** The analysis search whose lines are remembered (an engine game's never are). */
  resultSearchId: string | null;
  /**
   * Search the current position again from scratch: its lines go now, and the next search
   * forgets what was found for its position and has the engine clear its hash (see freshSearch).
   */
  restartFresh: () => void;
  /** The next search starts from scratch (Restart; see restartFresh), until one starts. */
  freshSearch: boolean;
  /**
   * Live analysis switched off with lines to keep (null otherwise): the position they belong to.
   * Its lines, best move and score stay as they were (its search was stopped and its late output
   * is dropped) until a search starts again (the switch on, Restart), the board's engine work
   * ends (reset) or the engine reports an error.
   */
  paused: PausedAnalysis | null;
  /**
   * The Analysis switch turned off on `position`: no search runs now. Paused (see paused) when
   * the lines shown are that position's.
   */
  pause: (position: PausedAnalysis) => void;
  /** The pause ends with its lines left as they are (its board replaced, its move gone, no engine). */
  endPause: () => void;
  /** A Restart no search followed (analysis off, or no engine to search with) is dropped. */
  cancelFreshSearch: () => void;
  /**
   * Bumped to make live analysis search again even though the position didn't change (the
   * search was stopped while away, e.g. Back to an analysis board, or Analyze on the same position).
   */
  searchEpoch: number;
  restartSearch: () => void;
  /**
   * The searchEpoch of the last request to analyse the game board itself (Back to an analysis
   * board, Analyze on it). A study engine panel's target cleared after such a request hands the
   * engine back to the board's search (see useEngineDriver); one cleared without it doesn't.
   */
  boardSearchEpoch: number;
  /** restartSearch for the game board's own analysis, shown again (see boardSearchEpoch). */
  restartBoardSearch: () => void;
  setInfo: (info: EngineInfo) => void;
  /** Apply a throttled batch of engine infos in one update (one render per batch). */
  setInfos: (infos: readonly EngineInfo[]) => void;
  setBestMove: (bestMove: string | null) => void;
  setError: (error: string | null) => void;
  /**
   * A position off the game board for live analysis to search instead of the board's (see
   * AnalysisTarget). Only its owner sets and clears it: `reset` (the board's engine work ending)
   * leaves it.
   */
  target: AnalysisTarget | null;
  setTarget: (target: AnalysisTarget | null) => void;
  reset: () => void;
};

/**
 * Deepest lines found per result key this session; the oldest go past the limit. Shared with the
 * engines analysing together (engine-tabs), so a tab picked up by either search shows them at once.
 */
const RESULT_CACHE_LIMIT = 300;
export const analysisResults = new Map<string, EngineInfo[]>();

export function rememberResult(key: string | null, lines: EngineInfo[]): void {
  if (!key || !lines.length) return;
  analysisResults.delete(key);
  analysisResults.set(key, lines);
  if (analysisResults.size > RESULT_CACHE_LIMIT)
    analysisResults.delete(analysisResults.keys().next().value!);
}

/** Only the remembered analysis search's own lines are kept (not an engine game's, under its key). */
function rememberable(
  state: Pick<AnalysisStore, "resultKey" | "resultSearchId">,
  infos: readonly EngineInfo[]
): boolean {
  return Boolean(state.resultKey) && infos.every((info) => info.searchId === state.resultSearchId);
}

/** Test-only: forget every remembered result. */
export function clearAnalysisResults(): void {
  analysisResults.clear();
}

/** Lines with a batch of engine infos merged in (see setInfos), and the search running. */
export function mergeInfos(
  topLines: readonly EngineInfo[],
  infos: readonly EngineInfo[]
): Pick<AnalysisStore, "latestInfo" | "topLines" | "status"> {
  const byLine = new Map(topLines.map((line) => [line.multipv ?? 1, line]));
  // Only a scored line replaces a line: progress reports (`info depth 33 currmove …`, `info nodes … nps …`)
  // carry no score or moves, and the last one before a stop used to blank line 1, Score and Best.
  for (const info of infos) {
    if (!info.score && !info.pv?.length) continue;
    const key = info.multipv ?? 1;
    // Some engines send the score and the moves of a line in separate infos: an update keeps what
    // it doesn't carry (the parser only sets the fields an info has).
    const previous = byLine.get(key);
    // A line remembered from an earlier search stays until this search gets as deep.
    const earlier = previous && previous.searchId !== info.searchId;
    if (earlier && (info.depth ?? 0) < (previous.depth ?? 0)) continue;
    byLine.set(key, previous ? { ...previous, ...info } : info);
  }
  const next = [...byLine.values()].sort(
    (left, right) => (left.multipv ?? 1) - (right.multipv ?? 1)
  );
  return { latestInfo: infos[infos.length - 1] ?? null, topLines: next, status: "thinking" };
}

export const useAnalysisStore = create<AnalysisStore>((set) => ({
  activeEngineId: null,
  status: "idle",
  latestInfo: null,
  topLines: [],
  bestMove: null,
  error: null,
  setActiveEngine: (activeEngineId) => set({ activeEngineId }),
  setStatus: (status) => set({ status }),
  startSearch: (resultKey = null, searchId = null, fen = null) =>
    set((state) => {
      if (state.freshSearch && resultKey) analysisResults.delete(resultKey);
      return {
        status: "thinking",
        latestInfo: null,
        topLines: resultKey ? (analysisResults.get(resultKey) ?? []) : [],
        bestMove: null,
        resultKey,
        resultFen: fen,
        resultSearchId: searchId,
        freshSearch: false,
        paused: null
      };
    }),
  resultKey: null,
  resultFen: null,
  resultSearchId: null,
  searchEpoch: 0,
  restartSearch: () => set((state) => ({ searchEpoch: state.searchEpoch + 1 })),
  boardSearchEpoch: 0,
  restartBoardSearch: () =>
    set((state) => ({
      searchEpoch: state.searchEpoch + 1,
      boardSearchEpoch: state.searchEpoch + 1
    })),
  restartFresh: () =>
    set((state) => ({
      topLines: [],
      latestInfo: null,
      bestMove: null,
      paused: null,
      freshSearch: true,
      searchEpoch: state.searchEpoch + 1
    })),
  freshSearch: false,
  paused: null,
  pause: (position) =>
    set((state) => ({
      status: "idle",
      // Only lines of that position are kept: not ones left over from another position (a
      // finished position isn't searched).
      paused:
        state.topLines.length && state.status !== "error" && state.resultFen === position.fen
          ? position
          : null
    })),
  endPause: () => set({ paused: null }),
  cancelFreshSearch: () => set({ freshSearch: false }),
  setInfo: (latestInfo) =>
    set((state) => {
      const next = mergeInfos(state.topLines, [latestInfo]);
      if (rememberable(state, [latestInfo])) rememberResult(state.resultKey, next.topLines);
      return next;
    }),
  setInfos: (infos) => {
    if (!infos.length) return;
    set((state) => {
      const next = mergeInfos(state.topLines, infos);
      if (rememberable(state, infos)) rememberResult(state.resultKey, next.topLines);
      return next;
    });
  },
  setBestMove: (bestMove) => set({ bestMove, status: "ready" }),
  // An error ends a pause; clearing one (a search starting) leaves that to startSearch.
  setError: (error) => set({ error, status: "error", ...(error ? { paused: null } : {}) }),
  target: null,
  setTarget: (target) => set({ target }),
  reset: () =>
    set({
      activeEngineId: null,
      status: "idle",
      latestInfo: null,
      topLines: [],
      bestMove: null,
      error: null,
      resultKey: null,
      resultFen: null,
      resultSearchId: null,
      freshSearch: false,
      paused: null
    })
}));
