import type { AnalysisLine, EngineConfig, MaiaMoveProb } from "@chaturanga/shared/types/engine";
import type { OpeningStatsSource, TablebasePosition } from "@chaturanga/shared/types/references";
import { rankedMoves, type Maia3Evaluator } from "@chaturanga/shared/engine/maia3";
import { standardCastlingUci } from "@chaturanga/shared/chess/review";
import { fileStamp } from "../engine/review-cache";
import type { ResolvedReviewSearch } from "../engine/review-search";
import { UciReviewSession } from "../engine/uci-review-session";

/**
 * What the AI commentator's tools and claim checks ask the app's engines and references
 * (commentary-tools.ts, claim-check.ts), for one comment: deep MultiPV searches of the evaluation
 * engine, Maia 3's likely moves, the endgame tablebase and opening statistics.
 *
 * Every search goes at least {@link TOOL_SEARCH_FLOOR} deep (depth 30, a 30 s cutoff: Settings →
 * AI's depth when it asks for more), in one engine process started on the first search and
 * stopped by `dispose`; searches queue one at a time. Finished searches are kept for the session by
 * position, engine and settings, so the checks of a claim re-read what the tools already searched.
 */

/** Every engine look goes at least this deep, with this cutoff (the user's requirement). */
const TOOL_SEARCH_FLOOR = { depth: 30, moveTimeMs: 30_000 } as const;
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
  /** Settings → AI's bound; raised to {@link TOOL_SEARCH_FLOOR}. */
  search?: { depth: number; moveTimeMs: number };
  resources?: { threads?: number; hashMb?: number };
  /** Aborted when the comment is cancelled or out of time: searches stop, Maia requests drop. */
  signal: AbortSignal;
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

export function createEngineOracle(input: EngineOracleInput): EngineOracle {
  const { signal } = input;
  const depth = Math.max(TOOL_SEARCH_FLOOR.depth, input.search?.depth ?? 0);
  const search: ResolvedReviewSearch = {
    nodes: null,
    depth,
    moveTimeMs: TOOL_SEARCH_FLOOR.moveTimeMs,
    recordDepth: depth,
    recordMoveTimeMs: TOOL_SEARCH_FLOOR.moveTimeMs,
    stopAtDepth: true
  };
  const settingsKey = JSON.stringify([
    engineKey(input.engine),
    depth,
    TOOL_SEARCH_FLOOR.moveTimeMs,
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
      const result = queue.then(() => {
        const again = kept.get(key);
        return again ?? searchNow(fen, moves);
      });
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
