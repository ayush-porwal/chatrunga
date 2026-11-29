/**
 * Runs the engines analysing the board together (mounted while engines are added beside the
 * analysis engine; the one-engine analysis is useEngineDriver's): a search per engine that
 * searches, Maia's likely moves for Maia's tab, and the selected engine's lines mirrored into the
 * analysis store, so the evaluation bar, the board's arrows and the commentator follow its tab.
 * Engine games, targets (Study, a review's scratch line) and Lichess games stay useEngineDriver's:
 * while one holds the engines, nothing searches here.
 */
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { defaultSettings, type AppSettings } from "@chaturanga/shared/types/settings";
import type { EngineConfig, MaiaMoveProb } from "@chaturanga/shared/types/engine";
import { ipcErrorMessage } from "@/lib/ipc-error";
import { queryKeys, useEnginesQuery, useSettingsQuery } from "../../../queries/api";
import { useAnalysisStore } from "../../../stores/analysis-store";
import { useGameStore } from "../../../stores/game-store";
import { selectLiveGameInProgress, useLichessStore } from "../../../stores/lichess-store";
import { createEngineInfoBuffer } from "../../../app/useEngineDriver";
import { useReviewSideRatings } from "../../game-review/use-review-rating";
import { liveAnalysisSubject, type AnalysisSubject } from "../live-analysis";
import { mirrorBoardEngine } from "./board-mirror";
import { engineTabs, isMaiaTab } from "./engine-tabs";
import { useEngineTabsStore, type LanePosition } from "./engine-tabs-store";

/** What the searches are run with (read when one starts; a change searches again). */
type Searches = {
  tabs: EngineConfig[];
  multipv: number;
  depth: number | null;
  moveTimeMs: number | null;
  /** Threads, Hash and how engines share them: main applies them as a search starts. */
  resources: string;
  /** Maia's ratings: the side to move's, and its opponent's. */
  maia: { white: number; black: number };
};

/** Maia's moves already read, by position and ratings (stepping back shows them at once). */
const maiaCache = new Map<string, MaiaMoveProb[]>();
const MAIA_CACHE_LIMIT = 200;

function rememberMaia(key: string, moves: MaiaMoveProb[]): void {
  maiaCache.delete(key);
  maiaCache.set(key, moves);
  if (maiaCache.size > MAIA_CACHE_LIMIT) maiaCache.delete(maiaCache.keys().next().value!);
}

export default function MultiEngineDriver() {
  const engines = useEnginesQuery();
  const settingsQuery = useSettingsQuery();
  const settings: AppSettings = useMemo(
    () => ({ ...defaultSettings, ...settingsQuery.data }),
    [settingsQuery.data]
  );
  const sides = useReviewSideRatings(settings);
  const searches = useMemo<Searches>(
    () => ({
      tabs: engineTabs(engines.data, settings),
      multipv: settings.analysisLines,
      depth: settings.analysisLimit === "depth" ? settings.analysisDepth : null,
      moveTimeMs: settings.analysisLimit === "time" ? settings.analysisTimeSec * 1000 : null,
      resources: [
        settings.engineThreads,
        settings.engineHashMb,
        settings.multiEngineThreads,
        settings.multiEngineSharedThreads,
        settings.multiEngineHash
      ].join("|"),
      maia: { white: sides.white.rating, black: sides.black.rating }
    }),
    [engines.data, settings, sides.white.rating, sides.black.rating]
  );
  const queryClient = useQueryClient();
  // The tabs as the settings say now (as it unmounts, this driver no longer renders them).
  const retained = useCallback(
    () =>
      engineTabs(queryClient.getQueryData<EngineConfig[]>(queryKeys.engines), {
        ...defaultSettings,
        ...queryClient.getQueryData<AppSettings>(queryKeys.settings)
      }),
    [queryClient]
  );
  useMultiEngineSearches(searches, retained);
  return null;
}

/** One engine's search (or Maia request) about to start. */
type Run = { engineId: string; searchId: string; subject: AnalysisSubject; position: LanePosition };

/** The searches' state between syncs: each engine's search key and id, and whose search an id is. */
type Running = {
  keys: Map<string, string>;
  searchIds: Map<string, string>;
  engineOf: Map<string, string>;
};

/**
 * The searches of `searches.tabs`, kept in step with the board. `retained` (read as it unmounts)
 * says which engines still have a tab then: the others' processes shut down.
 */
export function useMultiEngineSearches(
  searches: Searches,
  retained: () => readonly EngineConfig[]
): void {
  const searchesRef = useRef(searches);
  const retainedRef = useRef(retained);
  const syncRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    searchesRef.current = searches;
    syncRef.current?.();
  }, [searches]);
  useEffect(() => {
    retainedRef.current = retained;
  }, [retained]);

  useEffect(() => {
    const api = window.chaturanga;
    if (!api) return;
    const running: Running = { keys: new Map(), searchIds: new Map(), engineOf: new Map() };
    const store = useEngineTabsStore.getState;
    const infos = createEngineInfoBuffer((batch) => store().applyInfos(batch));
    let scheduled = false;

    const forget = (engineId: string) => {
      running.keys.delete(engineId);
      const searchId = running.searchIds.get(engineId);
      running.searchIds.delete(engineId);
      if (searchId) running.engineOf.delete(searchId);
      return searchId;
    };
    const stop = (engineId: string) => {
      if (!running.keys.has(engineId)) return;
      const searchId = forget(engineId);
      if (searchId) void api.engines.stop(searchId);
      store().stopLane(engineId);
    };
    const begin = (engineId: string, key: string) => {
      forget(engineId);
      const searchId = crypto.randomUUID();
      running.keys.set(engineId, key);
      running.searchIds.set(engineId, searchId);
      running.engineOf.set(searchId, engineId);
      return searchId;
    };
    const current = (engineId: string, searchId: string) =>
      running.searchIds.get(engineId) === searchId;

    /** Engines whose tab closed: their search stops, their process shuts down, their lane goes. */
    const dropClosed = (tabs: readonly EngineConfig[]) => {
      const known = new Set([...Object.keys(store().lanes), ...running.keys.keys()]);
      for (const engineId of known) {
        if (tabs.some((engine) => engine.id === engineId)) continue;
        stop(engineId);
        void api.engines.close(engineId);
        store().dropLane(engineId);
      }
    };

    const sync = () => {
      scheduled = false;
      const game = useGameStore.getState();
      const { target, searchEpoch } = useAnalysisStore.getState();
      const onlineGame = selectLiveGameInProgress(useLichessStore.getState());
      const subject = target || onlineGame ? null : liveAnalysisSubject(game);
      const config = searchesRef.current;
      dropClosed(config.tabs);
      const { paused, restarts } = store();
      const position: LanePosition = { fen: game.currentFen, nodeId: game.currentNodeId };
      for (const engine of config.tabs) {
        if (!subject || paused.includes(engine.id)) {
          stop(engine.id);
          continue;
        }
        const maia = isMaiaTab(engine) ? maiaRatings(config, subject.fen) : null;
        const key = searchKey(subject, engine.id, config, [
          maia?.join("/"),
          searchEpoch,
          restarts[engine.id]
        ]);
        if (running.keys.get(engine.id) === key) continue;
        const run = { engineId: engine.id, searchId: begin(engine.id, key), subject, position };
        if (maia) askMaia(run, maia);
        else search(run, config);
      }
      mirrorBoardEngine(config.tabs);
    };

    const askMaia = (
      { engineId, searchId, subject, position }: Run,
      [rating, opponentRating]: readonly [number, number]
    ) => {
      store().startLane(engineId, { searchId, resultKey: null, position });
      const cacheKey = `${subject.fen}|${rating}|${opponentRating}`;
      const known = maiaCache.get(cacheKey);
      if (known) {
        store().updateLane(engineId, { maia: known, status: "ready" });
        return;
      }
      api.engines
        .maiaMoves({ fen: subject.fen, rating, opponentRating })
        .then((moves) => {
          rememberMaia(cacheKey, moves);
          if (current(engineId, searchId))
            store().updateLane(engineId, { maia: moves, status: "ready" });
        })
        .catch((error: unknown) => {
          if (current(engineId, searchId))
            store().failLane(engineId, ipcErrorMessage(error) || String(error));
        });
    };

    const search = ({ engineId, searchId, subject, position }: Run, config: Searches) => {
      const fresh = store().fresh.includes(engineId);
      store().startLane(engineId, {
        searchId,
        resultKey: `${subject.fen}|${engineId}|${config.multipv}|${config.depth ?? ""}|${config.moveTimeMs ?? ""}`,
        position
      });
      api.engines
        .startAnalysis({
          engineId,
          searchId,
          fen: subject.rootFen,
          moves: subject.moves(),
          multipv: config.multipv,
          depth: config.depth,
          moveTimeMs: config.moveTimeMs,
          fresh,
          together: true
        })
        .catch((error: unknown) => {
          if (current(engineId, searchId))
            store().failLane(engineId, ipcErrorMessage(error) || String(error));
        });
    };

    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(sync);
    };
    syncRef.current = schedule;

    const unsubscribers = [
      api.events.onEngineInfo((info) => {
        if (info.searchId && running.engineOf.has(info.searchId)) infos.push(info);
      }),
      api.events.onEngineBestMove((bestMove) => {
        const engineId = bestMove.searchId && running.engineOf.get(bestMove.searchId);
        if (!engineId) return;
        infos.flushNow();
        store().updateLane(engineId, { bestMove: bestMove.move, status: "ready" });
      }),
      api.events.onEngineError((error) => {
        const engineId = error.searchId && running.engineOf.get(error.searchId);
        if (!engineId || !error.searchId) return;
        // The lines it sent before it failed go first (after the error they'd show it running).
        infos.flushNow();
        // Its key stays: the same position isn't searched again by itself (Restart does).
        running.engineOf.delete(error.searchId);
        store().failLane(engineId, error.message);
      }),
      useGameStore.subscribe((state, previous) => {
        // A new board: the lanes' lines were the old one's.
        if (state.headers !== previous.headers && state.moveTree !== previous.moveTree)
          store().clearLanes();
        if (
          state.currentNodeId !== previous.currentNodeId ||
          state.currentFen !== previous.currentFen ||
          state.mode !== previous.mode ||
          state.moveTree !== previous.moveTree
        )
          schedule();
      }),
      useAnalysisStore.subscribe((state, previous) => {
        if (state.target !== previous.target || state.searchEpoch !== previous.searchEpoch)
          schedule();
      }),
      useEngineTabsStore.subscribe(schedule),
      useLichessStore.subscribe(schedule)
    ];
    schedule();
    return () => {
      syncRef.current = null;
      infos.discard();
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      // Unmounted as the last engine added was closed (or the analysis engine, the one added
      // taking its place): its process shuts down now rather than when it has idled a while
      // (Lc0's network and GPU memory). The engine left goes to the one-engine analysis.
      dropClosed(retainedRef.current());
      for (const engineId of [...running.keys.keys()]) stop(engineId);
      // Back to one engine: its own search takes the board over (or, analysis off, nothing
      // shows), with no engine left switched off on its own.
      useEngineTabsStore.getState().clearLanes();
      useEngineTabsStore.getState().setPaused([]);
      if (!useAnalysisStore.getState().target && useGameStore.getState().mode === "freeplay")
        useAnalysisStore.getState().reset();
    };
  }, []);
}

/**
 * What a search is of: the position, the engine, how far and with what (and, for Maia, its
 * ratings; a restart asked for): the same key is the same search, never started again.
 */
function searchKey(
  subject: AnalysisSubject,
  engineId: string,
  config: Searches,
  extra: readonly unknown[]
): string {
  return [
    subject.key,
    engineId,
    config.multipv,
    config.depth,
    config.moveTimeMs,
    config.resources,
    ...extra
  ].join("|");
}

/** Maia's ratings for the side to move in `fen` and its opponent. */
function maiaRatings(config: Searches, fen: string): readonly [number, number] {
  const white = fen.split(" ")[1] !== "b";
  return white ? [config.maia.white, config.maia.black] : [config.maia.black, config.maia.white];
}
