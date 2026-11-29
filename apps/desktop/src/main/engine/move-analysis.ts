import type {
  AnalysisLine,
  CommentaryEngineSetting,
  CommentaryMoveAnalysis,
  EngineConfig,
  MaiaMoveProb,
  RatingPrediction
} from "@chaturanga/shared/types/engine";
import type { AppSettings } from "@chaturanga/shared/types/settings";
import { makeSanAndPlay } from "chessops/san";
import { parseUci } from "chessops/util";
import { fenAfterUci, positionFromFen, statusForFen } from "@chaturanga/shared/chess/position";
import { standardCastlingUci, terminalStateForFen } from "@chaturanga/shared/chess/review";
import { nullMoveFen } from "@chaturanga/shared/chess/null-move";
import { assessMove } from "@chaturanga/shared/chess/move-assessment";
import { classifyOpening } from "@chaturanga/shared/chess/opening-book";
import { linesOfMoves, movesToVerify } from "@chaturanga/shared/engine/commentary-search";
import { engineDisplayName } from "@chaturanga/shared/engine/managed";
import {
  MAIA3_RATING_RANGE,
  maia3Prediction,
  rankedMoves,
  type Maia3Evaluator
} from "@chaturanga/shared/engine/maia3";
import { logger } from "../logger";
import { openingBook } from "./opening-book";
import { buildMoveReview } from "./review";
import { fileStamp } from "./review-cache";
import type { ResolvedReviewSearch } from "./review-search";
import { UciReviewSession } from "./uci-review-session";

/**
 * A move analysed in depth for its AI commentary (Game review and broadcasts alike): a dedicated
 * search of that one move, not a game review. In order, in one process of the evaluation engine:
 * 1. the position before the move, MultiPV {@link COMMENTARY_MULTIPV};
 * 2. Maia 3's likely moves there (at its top rating, both sides) and the played move, when the
 *    MultiPV doesn't cover them, with `go searchmoves` so each has an exact verdict;
 * 3. the position after the move, MultiPV, and the opponent's likely replies the same way;
 * 4. the threat: the mover to move again after the move (a null move, chess/null-move.ts).
 * Maia reads both positions meanwhile; then the second engine (Settings → AI), if one is set,
 * searches the position before the move in its own process. Every search stops at the depth or
 * after the time per position of Settings → AI (30 / 10 s by default), so a move takes at most
 * five positions of the evaluation engine plus one of the second engine (about a minute at the
 * defaults; the searchmoves passes reuse the hash and usually finish early).
 *
 * The engines run in processes of their own, as a review's do: live analysis and a running review
 * carry on beside it (sharing the machine), so asking for commentary never stops what is on screen.
 * Results are kept for the session (see {@link MoveAnalysisRuns}).
 */

/** Lines searched in the positions before and after the move. */
const COMMENTARY_MULTIPV = 4;
/** Maia 3 reads both sides at its top rating: what strong players would consider. */
const MAIA_RATING = MAIA3_RATING_RANGE.max;
/** Maia's moves kept per position (the likeliest). */
const MAIA_MOVES = 8;

/** The engines a commentary analysis runs with. */
export type CommentaryEngines = {
  primary: EngineConfig;
  /** Maia 3, when installed. */
  maia: Maia3Evaluator | null;
  /** The second engine of Settings → AI, when set and usable. */
  secondary: EngineConfig | null;
};

export type MoveAnalysisOptions = {
  /** Each search stops at this depth… */
  depth: number;
  /** …or after this long (ms), whichever comes first. */
  moveTimeMs: number;
  /** UCI Threads / Hash for the engines (Settings → Engines). */
  threads?: number;
  hashMb?: number;
  shouldCancel?: () => boolean;
};

/** The analysis, and whether every engine answered (only then is it kept). */
type Analysed = { analysis: CommentaryMoveAnalysis; complete: boolean };

/** How often an analysis checks whether it was cancelled, to abort its queued Maia request. */
const CANCEL_POLL_MS = 100;

function throwIfCancelled(shouldCancel?: () => boolean): void {
  if (shouldCancel?.()) throw new Error("Analysis cancelled");
}

export async function analyseMoveForCommentary(
  input: { fenBefore: string; playedUci: string },
  engines: CommentaryEngines,
  options: MoveAnalysisOptions
): Promise<Analysed> {
  const { fenBefore } = input;
  const playedUci = standardCastlingUci(fenBefore, input.playedUci);
  const fenAfter = fenAfterUci(fenBefore, playedUci);
  if (!fenAfter) throw new Error("The move can't be played in that position.");
  const terminal = terminalStateForFen(fenAfter) !== null;
  const threatFen = terminal ? null : nullMoveFen(fenAfter);
  const search: ResolvedReviewSearch = {
    nodes: null,
    moveTimeMs: options.moveTimeMs,
    depth: options.depth,
    recordMoveTimeMs: options.moveTimeMs,
    recordDepth: options.depth,
    stopAtDepth: true
  };
  // Aborted when the analysis is cancelled or ends, so a Maia request still queued is dropped.
  const aborter = new AbortController();
  const cancelWatch = setInterval(() => {
    if (options.shouldCancel?.()) aborter.abort(new Error("Analysis cancelled"));
  }, CANCEL_POLL_MS);
  let searched: Awaited<ReturnType<typeof searchMove>>;
  let engineName: string;
  let maia: MaiaReading | null;
  try {
    const maiaPromise = maiaMoves(
      engines.maia,
      terminal ? [fenBefore] : [fenBefore, fenAfter],
      aborter.signal
    );
    ({ searched, engineName } = await primaryAnalysis(engines.primary, options, (session) =>
      searchMove(session, {
        fenBefore,
        fenAfter,
        playedUci,
        terminal,
        threatFen,
        search,
        maia: maiaPromise,
        shouldCancel: options.shouldCancel
      })
    ));
    maia = await maiaPromise;
  } finally {
    clearInterval(cancelWatch);
    aborter.abort(new Error("Analysis ended"));
  }
  const second = engines.secondary
    ? await secondOpinion(engines.secondary, fenBefore, search, options)
    : null;
  throwIfCancelled(options.shouldCancel);

  const moverPrediction = maia
    ? maia3Prediction({
        output: maia.outputs[0],
        fen: fenBefore,
        rating: MAIA_RATING,
        playedUci,
        bestUci: searched.topLines[0]?.pv[0] ?? null
      })
    : undefined;
  return {
    analysis: {
      move: analysedMove({ fenBefore, fenAfter, playedUci, searched, moverPrediction }),
      engineName,
      search: { depth: options.depth, moveTimeMs: options.moveTimeMs },
      moverCandidateLines: searched.moverCandidateLines,
      replyCandidateLines: searched.replyCandidateLines,
      threat: searched.threat,
      maia: maia
        ? { rating: MAIA_RATING, before: maia.moves[0], after: maia.moves[1] ?? [] }
        : null,
      second
    },
    complete: (engines.maia === null || maia !== null) && (engines.secondary === null || !!second)
  };
}

/** `work` with a process of the evaluation engine (stopped after), and the engine's name. */
async function primaryAnalysis<T>(
  config: EngineConfig,
  options: MoveAnalysisOptions,
  work: (session: UciReviewSession) => Promise<T>
): Promise<{ searched: T; engineName: string }> {
  const session = new UciReviewSession(config, options.shouldCancel);
  try {
    await session.start({
      multipv: COMMENTARY_MULTIPV,
      threads: options.threads,
      hashMb: options.hashMb
    });
    const searched = await work(session);
    return { searched, engineName: engineDisplayName(session.engineName ?? config.name) };
  } finally {
    session.stop();
  }
}

/** The evaluation engine's searches of the move (see the module comment), in one process. */
async function searchMove(
  session: UciReviewSession,
  input: {
    fenBefore: string;
    fenAfter: string;
    playedUci: string;
    terminal: boolean;
    threatFen: string | null;
    search: ResolvedReviewSearch;
    maia: Promise<MaiaReading | null>;
    shouldCancel?: () => boolean;
  }
) {
  const { search, shouldCancel } = input;
  const analyse = async (fen: string, multipv: number, searchMoves?: string[]) => {
    throwIfCancelled(shouldCancel);
    const lines = await session.analyze({ fen, multipv, search, searchMoves, shouldCancel });
    // A search stopped by the cancel ends with bestmove too: its partial lines are not an answer.
    throwIfCancelled(shouldCancel);
    return lines;
  };
  /** The lines of only `moves` (none to check: no search). */
  const verify = async (fen: string, moves: string[]) => {
    if (!moves.length) return [];
    return linesOfMoves(await analyse(fen, moves.length, moves), moves);
  };

  const topLines = await analyse(input.fenBefore, COMMENTARY_MULTIPV);
  const maia = await input.maia;
  const moverCandidateLines = await verify(
    input.fenBefore,
    movesToVerify(maia?.moves[0], topLines, [input.playedUci])
  );
  let replyLines: AnalysisLine[] = [];
  let replyCandidateLines: AnalysisLine[] = [];
  if (!input.terminal) {
    replyLines = await analyse(input.fenAfter, COMMENTARY_MULTIPV);
    replyCandidateLines = await verify(input.fenAfter, movesToVerify(maia?.moves[1], replyLines));
  }
  let threat: CommentaryMoveAnalysis["threat"] = null;
  if (input.threatFen) {
    const line = (await analyse(input.threatFen, 1)).at(0);
    if (line) threat = { fen: input.threatFen, line };
  }
  return { topLines, moverCandidateLines, replyLines, replyCandidateLines, threat };
}

/**
 * The move review-shaped (review.ts builds it as a review's), with the played move's own line
 * when it was searched alone (its exact value), assessed on its own: no previous move, a book move
 * when its position is in the opening book, and the deep search counts as the check a Great or
 * Brilliant mark needs.
 */
function analysedMove(input: {
  fenBefore: string;
  fenAfter: string;
  playedUci: string;
  searched: Awaited<ReturnType<typeof searchMove>>;
  moverPrediction: RatingPrediction | undefined;
}) {
  const { fenBefore, fenAfter, playedUci, searched } = input;
  const status = statusForFen(fenBefore);
  const fullMove = Number(fenBefore.split(" ")[5]) || 1;
  const ply = (fullMove - 1) * 2 + (status.turn === "white" ? 1 : 2);
  const san = sanOf(fenBefore, playedUci);
  const core = buildMoveReview({
    move: { nodeId: "", ply, san, uci: playedUci, fenBefore, fenAfter },
    playedUci,
    topLines: searched.topLines,
    replyLines: searched.replyLines,
    terminal: terminalStateForFen(fenAfter),
    moverPrediction: input.moverPrediction,
    previousMove: null
  });
  const playedLine = searched.moverCandidateLines.find((line) => line.pv[0] === playedUci);
  core.verification = {
    deeperLines: searched.topLines,
    ...(core.playedRank === null && playedLine ? { playedLine } : {})
  };
  const book = classifyOpening(openingBook(), [{ ply, san, fenAfter }]).book[0] ?? false;
  return { ...core, assessment: assessMove(core, { book }) };
}

/** The move in SAN (the renderer replaces it with the game's own notation). */
function sanOf(fen: string, uci: string): string {
  const pos = positionFromFen(fen);
  const move = parseUci(uci);
  return move && pos.isLegal(move) ? makeSanAndPlay(pos, move) : uci;
}

/** Maia 3's answers for the positions, in order: its likeliest moves and its raw outputs. */
type MaiaReading = {
  moves: MaiaMoveProb[][];
  outputs: Awaited<ReturnType<Maia3Evaluator["evaluate"]>>;
};

/**
 * Maia 3 at its top rating (eloSelf = eloOppo) for `fens`. Null without Maia, when it fails (the
 * analysis goes on without it) or when `signal` drops the request. Never rejects.
 */
async function maiaMoves(
  maia: Maia3Evaluator | null,
  fens: readonly string[],
  signal: AbortSignal
): Promise<MaiaReading | null> {
  if (!maia) return null;
  try {
    const outputs = await maia.evaluate(
      fens.map((fen) => ({ fen, eloSelf: MAIA_RATING, eloOppo: MAIA_RATING })),
      { priority: "review", signal }
    );
    if (outputs.length !== fens.length) throw new Error("Maia 3 gave too few answers");
    const moves = outputs.map((output, index) =>
      rankedMoves(output.policy)
        .slice(0, MAIA_MOVES)
        .map((move) => ({ uci: standardCastlingUci(fens[index], move.uci), prob: move.prob }))
    );
    return { moves, outputs };
  } catch (error) {
    if (!signal.aborted) {
      logger.warn(
        "commentary",
        "Maia 3 failed; the commentary analysis goes on without it:",
        error
      );
    }
    return null;
  }
}

/**
 * The second engine's search of the position before the move, in its own process. Null when it
 * fails (an Lc0 without its network, a crash): the commentary goes on without it. Cancelling
 * still stops it.
 */
async function secondOpinion(
  config: EngineConfig,
  fen: string,
  search: ResolvedReviewSearch,
  options: MoveAnalysisOptions
): Promise<CommentaryMoveAnalysis["second"]> {
  const session = new UciReviewSession(config, options.shouldCancel);
  try {
    await session.start({ multipv: 1, threads: options.threads, hashMb: options.hashMb });
    const lines = await session.analyze({
      fen,
      multipv: 1,
      search,
      shouldCancel: options.shouldCancel
    });
    throwIfCancelled(options.shouldCancel);
    if (!lines.length) return null;
    return { engineName: engineDisplayName(session.engineName ?? config.name), lines };
  } catch (error) {
    throwIfCancelled(options.shouldCancel);
    logger.warn("commentary", `${config.name} failed; the commentary goes on without it:`, error);
    return null;
  } finally {
    session.stop();
  }
}

/**
 * The engines of a commentary analysis from Settings: the evaluation engine (`setting`'s engine:
 * Game review's, or Analysis's for a broadcast, while it can run, else the default engine, unless
 * that is a network engine: then Stockfish, else another searching engine), Maia 3 when installed,
 * and Settings → AI's
 * second engine when it is set, can run and isn't the evaluation engine. Null without an
 * evaluation engine. Maia's row is never an evaluation engine.
 */
export function commentaryEnginesFor(
  installed: readonly EngineConfig[],
  settings: Pick<AppSettings, "defaultEngineId" | "analysisEngineId" | "commentarySecondEngineId">,
  maia: Maia3Evaluator | null,
  setting: CommentaryEngineSetting = "review"
): CommentaryEngines | null {
  const usable = installed.filter(
    (engine) => engine.isAvailable && engine.runtime !== "maia3" && !engine.isHumanPrediction
  );
  // The verdicts, refutations and claim checks need an exact tactical search: a network engine
  // (Lc0) a few seconds per position misses refutations Stockfish finds at once, so it evaluates
  // only when nothing else can.
  const searching = usable.filter((engine) => !engine.weightsPath);
  const chosenId = setting === "analysis" ? settings.analysisEngineId : settings.defaultEngineId;
  const chosen =
    usable.find((engine) => engine.id === chosenId) ?? usable.find((engine) => engine.isDefault);
  const primary =
    (chosen && !chosen.weightsPath ? chosen : undefined) ??
    searching.find((engine) => /stockfish/i.test(engine.name)) ??
    searching.at(0) ??
    chosen ??
    usable.at(0);
  if (!primary) return null;
  const secondary =
    usable.find(
      (engine) => engine.id === settings.commentarySecondEngineId && engine.id !== primary.id
    ) ?? null;
  return { primary, maia: maia?.isInstalled() ? maia : null, secondary };
}

/** Finished analyses kept for the session (re-asking is instant): the newest this many. */
const MAX_KEPT = 200;

/**
 * Commentary analyses for the session: a finished complete one is kept (by the move, the engines
 * as they are on disk, and the search bound), and a request for a move already being analysed
 * joins that run instead of starting another (the Commentary tab and a key moment's card can ask
 * for the same move). A joined run stops only once every request waiting for it was cancelled.
 */
export class MoveAnalysisRuns {
  private readonly kept = new Map<string, CommentaryMoveAnalysis>();
  private readonly running = new Map<
    string,
    { result: Promise<CommentaryMoveAnalysis>; waiting: Set<string> }
  >();

  constructor(
    private readonly analyse: typeof analyseMoveForCommentary = analyseMoveForCommentary
  ) {}

  async run(input: {
    requestId: string;
    fenBefore: string;
    playedUci: string;
    engines: CommentaryEngines;
    options: Omit<MoveAnalysisOptions, "shouldCancel">;
    /** Whether a request has been cancelled. */
    isCancelled: (requestId: string) => boolean;
  }): Promise<CommentaryMoveAnalysis> {
    const key = analysisKey(input);
    const kept = this.kept.get(key);
    if (kept) {
      this.kept.delete(key);
      this.kept.set(key, kept);
      return kept;
    }
    const joined = this.running.get(key);
    if (joined) {
      joined.waiting.add(input.requestId);
      return joined.result;
    }
    const waiting = new Set([input.requestId]);
    const result = this.analyse(
      { fenBefore: input.fenBefore, playedUci: input.playedUci },
      input.engines,
      {
        ...input.options,
        shouldCancel: () => [...waiting].every((id) => input.isCancelled(id))
      }
    ).then(({ analysis, complete }) => {
      if (complete) this.keep(key, analysis);
      return analysis;
    });
    this.running.set(key, { result, waiting });
    try {
      return await result;
    } finally {
      this.running.delete(key);
    }
  }

  private keep(key: string, analysis: CommentaryMoveAnalysis): void {
    this.kept.set(key, analysis);
    while (this.kept.size > MAX_KEPT) this.kept.delete(this.kept.keys().next().value!);
  }
}

/** What an analysis depends on: the move, each engine as loaded from disk, and the search bound. */
function analysisKey(input: {
  fenBefore: string;
  playedUci: string;
  engines: CommentaryEngines;
  options: Omit<MoveAnalysisOptions, "shouldCancel">;
}): string {
  const engine = (config: EngineConfig | null) =>
    config && [
      config.id,
      config.executablePath,
      config.args,
      config.weightsPath,
      config.updatedAt,
      fileStamp(config.executablePath),
      fileStamp(config.weightsPath)
    ];
  const { depth, moveTimeMs, threads, hashMb } = input.options;
  return JSON.stringify([
    input.fenBefore,
    standardCastlingUci(input.fenBefore, input.playedUci),
    engine(input.engines.primary),
    engine(input.engines.secondary),
    input.engines.maia !== null,
    depth,
    moveTimeMs,
    threads ?? null,
    hashMb ?? null
  ]);
}
