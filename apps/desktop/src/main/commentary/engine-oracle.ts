import type { AnalysisLine, EngineConfig, MaiaMoveProb } from "@chaturanga/shared/types/engine";
import type { OpeningStatsSource, TablebasePosition } from "@chaturanga/shared/types/references";
import { rankedMoves, type Maia3Evaluator } from "@chaturanga/shared/engine/maia3";
import { standardCastlingUci } from "@chaturanga/shared/chess/review";
import { defaultSettings } from "@chaturanga/shared/types/settings";
import { fileStamp } from "../engine/review-cache";
import type { ResolvedReviewSearch } from "../engine/review-search";
import { UciReviewSession } from "../engine/uci-review-session";

/**
 * What the AI commentator's tools and claim checks ask the app's engines and references
 * (commentary-tools.ts, claim-check.ts), for one comment: deep MultiPV searches of the evaluation
 * engine, Maia 3's likely moves, the endgame tablebase and opening statistics.
 *
 * Every search goes at least {@link TOOL_SEARCH_DEPTH_FLOOR} deep (Settings → AI's depth when it
 * asks for more) and stops at Settings → AI's time per position, whichever comes first, in one
 * engine process started on the first search and stopped by `dispose`; searches queue one at a
 * time. Across comments, one search runs at a time ({@link SearchSlot}): a busy broadcast or a
 * review's batch never runs several deep searches at once. Finished searches are kept for the
 * session by position, engine and settings, so the checks of a claim re-read what the tools
 * already searched.
 */

/** Every engine look goes at least this deep (the user's requirement). */
const TOOL_SEARCH_DEPTH_FLOOR = 30;
/** Lines a tool search reports. */
const TOOL_MULTIPV = 3;
/** Likely moves kept per Maia reading. */
const MAIA_MOVES = 8;
/** Searches kept for the session (the newest). */
const MAX_KEPT = 400;

export type EngineOracle = {
  /**
   * The position's best lines (MultiPV {@link TOOL_MULTIPV}; side to move's point of view), or only
   * those of `searchMoves` (one line each).
   */
  lines(fen: string, searchMoves?: readonly string[]): Promise<AnalysisLine[]>;
  /** Maia 3's likeliest moves for the side to move, both sides at `rating`; null without Maia. */
  likelyMoves(fen: string, rating: number): Promise<MaiaMoveProb[] | null>;
  /** The tablebase's answer (seven pieces or fewer); null when online sources are off. */
  tablebase: ((fen: string) => Promise<TablebasePosition | null>) | null;
  /** Opening statistics: the masters database (when online) and the installed databases. */
  openingStats(fen: string): Promise<OpeningStatsSource[]>;
  /** Stops the engine process (searches kept stay kept). */
  dispose(): void;
};

export type EngineOracleInput = {
  engine: EngineConfig;
  maia: Maia3Evaluator | null;
  references: {
    tablebase: ((fen: string) => Promise<TablebasePosition | null>) | null;
    openings: (fen: string) => Promise<OpeningStatsSource[]>;
  };
  /**
   * Settings → AI's bound: the depth raised to {@link TOOL_SEARCH_DEPTH_FLOOR}, the time per
   * position as set (absent: the settings' defaults).
   */
  search?: { depth: number; moveTimeMs: number };
  resources?: { threads?: number; hashMb?: number };
  /** Aborted when the comment is cancelled or out of time: searches stop, Maia requests drop. */
  signal: AbortSignal;
  /** The move on the board's comment (a followed broadcast's): its searches go before others'. */
  focus?: boolean;
  /** Whose turn it is to search, across comments (default: the app's, shared by every comment). */
  searches?: SearchSlot;
};

const kept = new Map<string, AnalysisLine[]>();

function keep(key: string, lines: AnalysisLine[]): void {
  kept.delete(key);
  kept.set(key, lines);
  while (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
}

/** The engine as loaded from disk: a changed binary or network searches again. */
function engineKey(config: EngineConfig): unknown[] {
  return [
    config.id,
    config.executablePath,
    config.args,
    config.weightsPath,
    config.updatedAt,
    fileStamp(config.executablePath),
    fileStamp(config.weightsPath)
  ];
}

/** The comment was cancelled or ran out of time: it stops whole, not just the search. */
export class CommentaryCancelledError extends Error {
  constructor() {
    super("Commentary cancelled");
  }
}

/**
 * Engine searches' turns across comments: one runs at a time; the move on the board's comment goes
 * first, the others in the order they asked. A waiting search whose comment is cancelled (or out
 * of time) leaves the line at once; a running one is stopped by its own cancel.
 */
export type SearchSlot = {
  run<T>(task: () => Promise<T>, turn: { signal: AbortSignal; focus: boolean }): Promise<T>;
};

export function createSearchSlot(): SearchSlot {
  type Waiter = { focus: boolean; start: () => void };
  const waiting: Waiter[] = [];
  let busy = false;
  // The turn passes straight to the next waiter (busy stays set), or the slot frees.
  const next = () => {
    const focused = waiting.findIndex((item) => item.focus);
    const waiter = waiting.splice(focused < 0 ? 0 : focused, 1).at(0);
    if (waiter) waiter.start();
    else busy = false;
  };
  const wait = (signal: AbortSignal, focus: boolean) =>
    new Promise<void>((resolve, reject) => {
      const leave = () => {
        waiting.splice(waiting.indexOf(waiter), 1);
        reject(new CommentaryCancelledError());
      };
      const waiter: Waiter = {
        focus,
        start: () => {
          signal.removeEventListener("abort", leave);
          resolve();
        }
      };
      signal.addEventListener("abort", leave, { once: true });
      waiting.push(waiter);
    });
  return {
    async run(task, { signal, focus }) {
      if (signal.aborted) throw new CommentaryCancelledError();
      if (busy) await wait(signal, focus);
      busy = true;
      try {
        return await task();
      } finally {
        next();
      }
    }
  };
}

/** The app's search turns: every comment's oracle searches through it. */
const sharedSearches = createSearchSlot();

export function createEngineOracle(input: EngineOracleInput): EngineOracle {
  const { signal } = input;
  const searches = input.searches ?? sharedSearches;
  const turn = { signal, focus: input.focus ?? false };
  const depth = Math.max(TOOL_SEARCH_DEPTH_FLOOR, input.search?.depth ?? 0);
  const moveTimeMs = input.search?.moveTimeMs ?? defaultSettings.commentaryTimeSec * 1000;
  const search: ResolvedReviewSearch = {
    nodes: null,
    depth,
    moveTimeMs,
    recordDepth: depth,
    recordMoveTimeMs: moveTimeMs,
    stopAtDepth: true
  };
  const settingsKey = JSON.stringify([
    engineKey(input.engine),
    depth,
    moveTimeMs,
    input.resources?.threads ?? null,
    input.resources?.hashMb ?? null
  ]);
  const shouldCancel = () => signal.aborted;
  let session: Promise<UciReviewSession> | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let disposed = false;

  const started = () => {
    session ??= (async () => {
      const started = new UciReviewSession(input.engine, shouldCancel);
      try {
        await started.start({ multipv: TOOL_MULTIPV, ...input.resources });
      } catch (error) {
        started.stop();
        session = null;
        throw error;
      }
      if (disposed) started.stop();
      return started;
    })();
    return session;
  };

  const searchNow = async (fen: string, searchMoves: readonly string[] | undefined) => {
    if (shouldCancel()) throw new CommentaryCancelledError();
    const engine = await started();
    const lines = await engine.analyze({
      fen,
      multipv: searchMoves?.length ? searchMoves.length : TOOL_MULTIPV,
      search,
      searchMoves,
      shouldCancel
    });
    // A search stopped by the cancel ends with bestmove too: its partial lines are no answer.
    if (shouldCancel()) throw new CommentaryCancelledError();
    return lines;
  };

  return {
    lines(fen, searchMoves) {
      const moves = searchMoves?.length ? [...searchMoves] : undefined;
      const key = JSON.stringify([settingsKey, fen, moves ?? null]);
      const known = kept.get(key);
      if (known) return Promise.resolve(known);
      // Kept meanwhile (by this comment or, while it waited its turn, another): not searched again.
      const result = queue.then(
        () =>
          kept.get(key) ??
          searches.run(async () => kept.get(key) ?? (await searchNow(fen, moves)), turn)
      );
      queue = result.catch(() => undefined);
      return result.then((lines) => {
        keep(key, lines);
        return lines;
      });
    },
    async likelyMoves(fen, rating) {
      if (!input.maia) return null;
      const outputs = await input.maia.evaluate([{ fen, eloSelf: rating, eloOppo: rating }], {
        priority: "review",
        signal
      });
      const output = outputs.at(0);
      if (!output) return null;
      return rankedMoves(output.policy)
        .slice(0, MAIA_MOVES)
        .map((move) => ({ uci: standardCastlingUci(fen, move.uci), prob: move.prob }));
    },
    tablebase: input.references.tablebase,
    openingStats: (fen) => input.references.openings(fen),
    dispose() {
      disposed = true;
      void session?.then(
        (engine) => engine.stop(),
        () => undefined
      );
    }
  };
}
