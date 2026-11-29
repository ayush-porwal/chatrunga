import type {
  AnalyseMoveForCommentaryInput,
  AnalysePositionsInput,
  AnalysePositionsResult,
  CommentaryEngineSetting,
  CommentaryMoveAnalysis,
  EngineConfig,
  GameReview,
  ReviewGameInput
} from "@chaturanga/shared/types/engine";
import {
  resolveReviewRating,
  resolveReviewSideRatings,
  type ReviewRating
} from "@chaturanga/shared/chess/review-rating";
import type { AppSettings } from "@chaturanga/shared/types/settings";
import { settingsRepository } from "../db/repositories";
import { errorMessage } from "../logger";
import { engineConfigForId, engineResourceOptions, listAllEngines } from "../engine/engine-config";
import type { EngineManager } from "../engine/engine-manager";
import { getAssetManager } from "../engine/asset-manager";
import { ENGINE_MANIFEST } from "../engine/engine-manifest";
import {
  analysePositionsWithEngine,
  reviewGameWithEngine,
  type ReviewMaia,
  type ReviewProgressSink
} from "../engine/review";
import { getMaia3Evaluator } from "../maia";
import { getTelemetry } from "../telemetry";
import {
  engineFamily,
  maiaProperties,
  plyBucket,
  reviewFailureCode
} from "../telemetry/properties";

/** The installed Maia 3 model's version (the pinned one when the install didn't record it). */
function maia3ModelVersion(): string {
  const record = getAssetManager().getInstalled().maia3;
  return record.version ?? record.manifestVersion ?? ENGINE_MANIFEST.maia3.version;
}

/**
 * Maia 3 for a review, when it runs (`useMaia`, else the `reviewUseMaia` setting) and is installed:
 * each side is read at its game rating, else the Settings rating for the game's mode, or both at
 * the `reviewMaiaRating` override (see resolveReviewSideRatings).
 */
function reviewMaiaFor(input: ReviewGameInput, settings: AppSettings): ReviewMaia | null {
  if (!(input.useMaia ?? settings.reviewUseMaia)) return null;
  const evaluator = getMaia3Evaluator();
  if (!evaluator.isInstalled()) return null;
  const context = input.rating;
  return {
    evaluator,
    modelVersion: maia3ModelVersion(),
    ratings: resolveReviewSideRatings({
      gameRatings: context ? { white: context.whiteElo, black: context.blackElo } : null,
      timeControl: input.timeControl,
      speed: context?.speed ?? null,
      ratings: settings.playerRatings,
      override: settings.reviewMaiaRating
    })
  };
}

/**
 * The rating a review is made for (chess/review-rating.ts): the game's own for the reviewed side,
 * else the Settings one for its mode. Never asks Lichess. `maiaRating`: the rating Maia 3 read that
 * side at (null when the review has no Maia), recorded as the review's Maia model.
 */
export function reviewRatingFor(
  input: Pick<ReviewGameInput, "rating" | "timeControl">,
  settings: Pick<AppSettings, "playerRatings" | "reviewPlayerColor">,
  maiaRating: number | null
): ReviewRating {
  const context = input.rating;
  return resolveReviewRating({
    side: context?.side ?? settings.reviewPlayerColor,
    gameRatings: context ? { white: context.whiteElo, black: context.blackElo } : null,
    timeControl: input.timeControl,
    speed: context?.speed ?? null,
    ratings: settings.playerRatings,
    installedMaiaModels: maiaRating === null ? [] : [maiaRating]
  });
}

/** What a review operation is, for usage analytics: its size and the search it runs. */
function reviewShape(
  input: ReviewGameInput,
  config: EngineConfig,
  multipv: number,
  maia: ReviewMaia | null
) {
  return {
    ply_count: input.moves.length,
    ply_bucket: plyBucket(input.moves.length),
    engine_family: engineFamily(config),
    search_ms: input.moveTimeMs ?? undefined,
    multipv,
    ...maiaProperties(maia !== null)
  };
}

/** Review knobs come from settings; an explicit `multipv` in the input wins. */
function reviewMultipv(input: ReviewGameInput, settings: AppSettings): number {
  return input.multipv && input.multipv > 0 ? input.multipv : settings.reviewMultiPv;
}

/** A review's progress relayed through EngineManager events (to the renderer). */
function relayedProgress(
  engineManager: EngineManager,
  input: ReviewGameInput,
  onMoveDone: () => void
): ReviewProgressSink {
  const { reviewId } = input;
  const totalMoves = input.moves.length;
  return {
    onPhaseProgress: (progress) =>
      engineManager.emit("reviewProgress", {
        reviewId,
        totalMoves,
        playedUci: input.moves[progress.moveIndex]?.uci ?? "",
        ...progress
      }),
    onMoveCompleted: ({ moveIndex, move, opening }) => {
      onMoveDone();
      engineManager.emit("reviewMoveCompleted", { reviewId, moveIndex, totalMoves, move, opening });
    },
    shouldCancel: () => engineManager.isReviewCancelled(reviewId)
  };
}

/**
 * A finished review with what it was made for. The operation id travels with the saved review, so
 * opening it later is attributable; the rating it was made for, so it shows where that came from;
 * and the side it was made for.
 */
function withReviewFacts(
  review: GameReview,
  input: ReviewGameInput,
  settings: AppSettings
): GameReview {
  const side = input.rating?.side ?? settings.reviewPlayerColor;
  return {
    ...review,
    reviewId: input.reviewId,
    rating: reviewRatingFor(input, settings, review.maia?.[side].rating ?? null),
    side
  };
}

/**
 * Runs a full game review, streaming progress through EngineManager events
 * (relayed to the renderer) and resolving with the finished review.
 *
 * Usage analytics: one `review_started` and exactly one terminal event per operation (completed,
 * cancelled or failed), keyed by the operation's `reviewId`. Re-reviewing a game is a new
 * operation on the same `game_ref`; opening a saved review is never a completion.
 */
export async function runGameReview(
  engineManager: EngineManager,
  input: ReviewGameInput
): Promise<GameReview> {
  const config = engineConfigForId(input.engineId);
  if (!config) throw new Error("Engine not found");
  const settings = settingsRepository.getAll();
  const multipv = reviewMultipv(input, settings);
  const { reviewId } = input;
  const maia = reviewMaiaFor(input, settings);

  const telemetry = getTelemetry();
  const startedAt = performance.now();
  const operation = {
    review_id: reviewId,
    game_ref: telemetry?.gameRef(input.gameId) ?? undefined,
    ...reviewShape(input, config, multipv, maia)
  };
  // Starting a review is a user action (Analyze).
  telemetry?.markActive("study");
  telemetry?.record("review_started", operation);

  engineManager.clearReviewCancellation(reviewId);
  engineManager.trackReview(reviewId, true);
  let movesDone = 0;
  try {
    const review = await reviewGameWithEngine(
      config,
      { ...input, multipv },
      relayedProgress(engineManager, input, () => (movesDone += 1)),
      { ...engineResourceOptions(settings), maia }
    );
    const finished = withReviewFacts(review, input, settings);
    telemetry?.record("review_completed", {
      ...operation,
      duration_ms: Math.round(performance.now() - startedAt)
    });
    telemetry?.milestone("review_completed");
    engineManager.emit("reviewCompleted", { reviewId, review: finished });
    return finished;
  } catch (error) {
    const duration_ms = Math.round(performance.now() - startedAt);
    if (engineManager.isReviewCancelled(reviewId)) {
      telemetry?.record("review_cancelled", { ...operation, duration_ms, moves_done: movesDone });
    } else {
      telemetry?.record("review_failed", {
        ...operation,
        duration_ms,
        moves_done: movesDone,
        error_code: reviewFailureCode(error)
      });
    }
    engineManager.emit("reviewFailed", { reviewId, message: errorMessage(error) });
    throw error;
  } finally {
    engineManager.trackReview(reviewId, false);
    engineManager.clearReviewCancellation(reviewId);
  }
}

/**
 * Engine lines for a few single positions (the puzzle explanation), with the Game review engine
 * settings. Its own engine process, like a review, so live analysis and a running review carry on;
 * `cancelReview(requestId)` stops it (and quitting cancels it with the reviews).
 */
export async function runPositionAnalysis(
  engineManager: EngineManager,
  input: AnalysePositionsInput
): Promise<AnalysePositionsResult> {
  const config = engineConfigForId(input.engineId);
  if (!config) throw new Error("Engine not found");
  const { requestId } = input;
  // Unlike a review's, a cancel may come before the request reaches main (the user moved on at
  // once): it is kept, and only cleared once this request has finished.
  engineManager.trackReview(requestId, true);
  try {
    return await analysePositionsWithEngine(
      config,
      { positions: input.positions, moveTimeMs: input.moveTimeMs },
      { ...engineResourceOptions(), shouldCancel: () => engineManager.isReviewCancelled(requestId) }
    );
  } finally {
    engineManager.trackReview(requestId, false);
    engineManager.clearReviewCancellation(requestId);
  }
}

/** The session's commentary analyses (loaded with the first request; see move-analysis.ts). */
let moveAnalysisRuns: Promise<import("../engine/move-analysis").MoveAnalysisRuns> | null = null;

/**
 * A move analysed in depth for its AI commentary (engine/move-analysis.ts), with the engines and
 * search bound of Settings → AI and the Threads / Hash of Settings → Engines. Its own engine
 * processes, like a review's, so live analysis and a running review carry on. `cancelReview(requestId)`
 * stops it (and quitting cancels it with the reviews). Its code loads with the first request.
 */
export async function runCommentaryAnalysis(
  engineManager: EngineManager,
  input: AnalyseMoveForCommentaryInput
): Promise<CommentaryMoveAnalysis> {
  const { requestId } = input;
  // A cancel may come before the request reaches main: it is kept until this request finishes.
  engineManager.trackReview(requestId, true);
  try {
    const module = await import("../engine/move-analysis");
    moveAnalysisRuns ??= Promise.resolve(new module.MoveAnalysisRuns());
    const runs = await moveAnalysisRuns;
    const settings = settingsRepository.getAll();
    const engines = module.commentaryEnginesFor(
      listAllEngines(),
      settings,
      getMaia3Evaluator(),
      input.engine
    );
    if (!engines) throw new Error("No engine is installed to analyse the move.");
    return await runs.run({
      ...input,
      engines,
      options: {
        depth: settings.commentaryDepth,
        moveTimeMs: settings.commentaryTimeSec * 1000,
        ...engineResourceOptions(settings)
      },
      isCancelled: (id) => engineManager.isReviewCancelled(id)
    });
  } finally {
    engineManager.trackReview(requestId, false);
    engineManager.clearReviewCancellation(requestId);
  }
}

/**
 * The app's engines for one AI comment's tools and claim checks (commentary/engine-oracle.ts):
 * the commentary analysis's engines (Settings → AI, and `setting`'s engine: Game review's or
 * Analysis's), every search at least depth 30 and stopping at Settings → AI's time per position,
 * Threads / Hash of Settings → Engines, and the reference lookups (online ones only when
 * Settings → AI allows them). One search runs at a time across comments; `focus` (the move on the
 * board) goes first. Null without an evaluation engine. `signal` stops it (a cancel or the
 * comment's time cap). Its code loads with the first comment.
 */
async function commentaryEngineOracle(
  signal: AbortSignal,
  setting: CommentaryEngineSetting,
  focus: boolean
): Promise<import("../commentary/engine-oracle").EngineOracle | null> {
  const [{ createEngineOracle }, { commentaryEnginesFor }, { referenceLookups }] =
    await Promise.all([
      import("../commentary/engine-oracle"),
      import("../engine/move-analysis"),
      import("../references")
    ]);
  const settings = settingsRepository.getAll();
  const engines = commentaryEnginesFor(listAllEngines(), settings, getMaia3Evaluator(), setting);
  if (!engines) return null;
  const { threads, hashMb } = engineResourceOptions(settings);
  return createEngineOracle({
    engine: engines.primary,
    maia: engines.maia,
    references: await referenceLookups(),
    search: { depth: settings.commentaryDepth, moveTimeMs: settings.commentaryTimeSec * 1000 },
    resources: { threads, hashMb },
    signal,
    focus
  });
}

/** Game review's coach's commentary engines (Game review's evaluation engine). */
export const reviewOracle = (signal: AbortSignal) =>
  commentaryEngineOracle(signal, "review", false);

/**
 * A broadcast commentator's engines (watched on the analysis board: Analysis's evaluation
 * engine); `focus`: the comment is the move on the board's, whose searches go first.
 */
export const broadcastOracle = (focus: boolean) => (signal: AbortSignal) =>
  commentaryEngineOracle(signal, "analysis", focus);
