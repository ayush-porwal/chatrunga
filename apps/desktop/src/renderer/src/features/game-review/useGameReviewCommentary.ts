import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import type {
  CommentaryLines,
  CommentaryMoveAnalysis,
  GameReview,
  MoveReview,
  ReviewCommentary
} from "@chaturanga/shared/types/engine";
import { useGameStore } from "../../stores/game-store";
import { useReviewStore } from "../../stores/review-store";
import { compatibleReviewMoves } from "../../stores/review-validity";
import { useOpenRouterConfigQuery } from "../../queries/api";
import { rendererCommentaryError, requestRendererCommentary } from "../../ipc/commentary";
import {
  AnalysisCancelled,
  analyseMoveForCommentary,
  analysisFailure
} from "../../ipc/move-analysis";
import type { CommentaryDetail } from "./review-utils";
import {
  analysedInsightPayload,
  analysisLines,
  withPreviousComments,
  withToolLines,
  type PreviousComment
} from "./review-facts";
import {
  COMMENTARY_VIEW_QUALIFY_MS,
  type CommentaryTrigger
} from "@chaturanga/shared/types/telemetry";
import {
  analyticsGameId,
  analyticsReviewId,
  isForeground,
  trackUsage,
  ViewQualifier
} from "@/lib/usage-telemetry";
import {
  CommentaryScheduler,
  commentarySettingsKey,
  canRequestCommentary,
  decideCommentary,
  isCurrentCommentary,
  writtenForEarlierMarks,
  type CommentaryDecision,
  type CommentaryJob
} from "./commentary-scheduler";

const PROVIDER_FAILED = "OpenRouter didn't return commentary for this move.";

/**
 * What the Commentary panel shows for the selected move:
 * - `loading`: waiting for the debounce, the configuration, the move's analysis or the provider;
 * - `ready`: `commentary` holds the AI explanation;
 * - `error`: the request failed (`error` says why); `retry` asks again for this move only;
 * - `no-key`: no OpenRouter key is saved; `off`: AI commentary is switched off;
 * - `no-payload`: even the move's own analysis left too little to explain it;
 * - `idle`: nothing to show (review running, no move, tab hidden).
 */
export type CommentaryStatus =
  | "idle"
  | "loading"
  | "ready"
  | "error"
  | "no-key"
  | "off"
  | "no-payload";

/** Commentary for the move currently in view. */
export type SelectedMoveCommentary = {
  status: CommentaryStatus;
  commentary: ReviewCommentary | undefined;
  error: string | null;
  retry: () => void;
  /**
   * Set when the explanation shown was written before the current move marks: asking for a new
   * one (never automatic — explanations are paid for; null while a request can't be made: AI
   * commentary off, no key, configuration loading), whether that is under way, and why the last
   * request failed.
   */
  rewrite: { run: (() => void) | null; pending: boolean; error: string | null } | null;
};

type Options = {
  enabled: boolean;
  detail: CommentaryDetail;
  userRating: number;
  playerColor: "white" | "black";
  /** Saved settings have loaded; nothing is requested with placeholder defaults. */
  settingsReady: boolean;
  /** The reviewed move the user has selected. */
  move: MoveReview | null;
  /** The Commentary tab is visible. */
  visible: boolean;
};

/**
 * On-demand AI commentary for the Game Review workspace. Nothing is sent to a provider while the
 * engine pass runs or when it completes: once the review is ready, the move the user settles on
 * (Commentary tab visible) is requested alone after a debounce, and the result is cached per ply
 * in the review store — which the autosave persists with the game — so revisits never re-query.
 * Each request first analyses the move in depth (engines.analyseMoveForCommentary: its options,
 * threat, plans and a second opinion) and explains it from those facts; the analysis of a move the
 * user left is cancelled when another one starts, or when the page closes.
 */
export function useGameReviewCommentary({
  enabled,
  detail,
  userRating,
  playerColor,
  settingsReady,
  move,
  visible
}: Options): SelectedMoveCommentary {
  const review = useReviewStore((state) => state.review);
  const reviewStatus = useReviewStore((state) => state.status);
  const openRouterConfig = useOpenRouterConfigQuery();
  const model = openRouterConfig.data?.model ?? "";
  const settingsKey = commentarySettingsKey({ model, detail, userRating, playerColor });
  const [failures, setFailures] = useState<Record<string, string>>({});
  /** Requests (job keys) whose move was too thin to explain even after its own analysis. */
  const [thin, setThin] = useState<Record<string, true>>({});
  const [scheduler] = useState(() => new CommentaryScheduler());
  const settingsKeyRef = useRef(settingsKey);
  /** The move analysis under way (one at a time: a newer request cancels it). */
  const analysing = useRef<AbortController | null>(null);

  useEffect(() => {
    settingsKeyRef.current = settingsKey;
  }, [settingsKey]);

  useEffect(
    () => () => {
      scheduler.dispose();
      analysing.current?.abort();
    },
    [scheduler]
  );

  const payloadContext = usePayloadContext(review);
  const reviewedMove = stillReviewed(move, payloadContext?.moves);
  // Not while a pass runs; otherwise the review shown is explained, also after a stopped or failed
  // run (which leaves the earlier review on screen).
  const active = visible && reviewStatus !== "running" && Boolean(reviewedMove);
  // What the move's payload is built with. Its facts come from its own analysis (which supplies
  // the evaluations and lines a thin saved move lacks), so whether it can be explained is known
  // only once that analysis ran.
  const prepared = useMemo(() => {
    if (!active || !reviewedMove || !payloadContext) return null;
    const payloadOptions = {
      userRating,
      commentaryDetail: detail,
      playerColor,
      context: payloadContext
    };
    return { move: reviewedMove, payloadOptions };
  }, [active, detail, payloadContext, playerColor, reviewedMove, userRating]);
  const cached = cachedCommentary(review, reviewedMove);
  const jobKey = commentaryJobKey(review, reviewedMove, settingsKey);
  const prerequisites = {
    enabled,
    configLoading: !settingsReady || openRouterConfig.isLoading,
    hasApiKey: Boolean(openRouterConfig.data?.hasApiKey),
    hasPayload: Boolean(prepared) && !(jobKey && thin[jobKey])
  };
  const decision = decideCommentary({
    active,
    ...prerequisites,
    cached,
    settingsKey,
    failed: Boolean(jobKey && failures[jobKey])
  });
  const canRequest = canRequestCommentary(prerequisites);

  const requestOne = useCallback(
    async (input: {
      move: MoveReview;
      payloadOptions: Parameters<typeof analysedInsightPayload>[2];
      target: GameReview;
      key: string;
      settingsKey: string;
      trigger: CommentaryTrigger;
    }) => {
      const stale = () =>
        !isCurrentReview(input.target) || settingsKeyRef.current !== input.settingsKey;
      const fail = (message: string) => {
        if (stale()) return;
        setFailures((current) => ({ ...current, [input.key]: message }));
      };
      const store = (
        item: ReviewCommentary | undefined,
        error: string | null,
        lines: CommentaryLines,
        payload: ReviewInsightPayload
      ) => {
        if (stale()) return;
        if (item) {
          freshCommentary.add(viewKey(input.target, item.ply));
          useReviewStore.getState().addCommentary({
            ...item,
            settingsKey: input.settingsKey,
            payloadVersion: payload.schemaVersion,
            lines
          });
          return;
        }
        fail(error ?? PROVIDER_FAILED);
      };

      analysing.current?.abort();
      const controller = new AbortController();
      analysing.current = controller;
      try {
        let analysis: CommentaryMoveAnalysis;
        try {
          analysis = await analyseMoveForCommentary(
            { fenBefore: input.move.fenBefore, playedUci: input.move.playedMove },
            { requestId: crypto.randomUUID(), signal: controller.signal }
          );
        } catch (error) {
          // The user moved on (another move's request, the page closed): nothing to show or keep.
          if (!(error instanceof AnalysisCancelled)) fail(analysisFailure(error));
          return;
        }
        const built = analysedInsightPayload(input.move, analysis, input.payloadOptions);
        if (!built) {
          if (!stale()) setThin((current) => ({ ...current, [input.key]: true }));
          return;
        }
        const payload = withPreviousComments(
          built,
          previousComments(useReviewStore.getState().review, input.payloadOptions.context?.moves)
        );
        // Cancelled with the analysis when the user moves on (its engine searches stop in main).
        const result = await requestRendererCommentary(
          {
            payloads: [payload],
            context: {
              reviewId: analyticsReviewId(input.target.reviewId),
              gameId: analyticsGameId(useGameStore.getState().gameId),
              trigger: input.trigger
            }
          },
          controller.signal
        );
        if (result.cancelled) return;
        const item = result.commentary.find((answer) => answer.ply === payload.game.ply);
        store(item, result.error, withToolLines(analysisLines(analysis), item?.lines), payload);
      } catch (error) {
        fail(rendererCommentaryError(error));
      } finally {
        if (analysing.current === controller) analysing.current = null;
      }
    },
    []
  );

  const jobInput = useMemo(() => {
    if (!prepared || !review || !jobKey) return null;
    return { ...prepared, target: review, key: jobKey, settingsKey };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `review` changes whenever commentary is cached; the job needs only the review's identity (the settings are in `jobKey`)
  }, [jobKey, prepared]);
  const job = useMemo<CommentaryJob | null>(
    () =>
      jobInput
        ? { key: jobInput.key, run: () => requestOne({ ...jobInput, trigger: "auto" }) }
        : null,
    [jobInput, requestOne]
  );

  useEffect(() => {
    scheduler.schedule(decision === "request" ? job : null);
  }, [decision, job, scheduler]);

  const retry = useCallback(() => {
    if (!jobInput) return;
    setFailures((current) => {
      const next = { ...current };
      delete next[jobInput.key];
      return next;
    });
    // The user asked again: counted apart from the automatic request (and its validation retry).
    scheduler.runNow({
      key: jobInput.key,
      run: () => requestOne({ ...jobInput, trigger: "user_retry" })
    });
  }, [jobInput, requestOne, scheduler]);

  // An explanation from before the current marks: rewritten only when the user asks.
  const [rewriting, setRewriting] = useState<string | null>(null);
  const earlier = writtenForEarlierMarks(cached);
  const rewrite = useMemo(
    () =>
      earlier && jobKey
        ? {
            run: canRequest
              ? () => {
                  setRewriting(jobKey);
                  retry();
                }
              : null,
            pending: rewriting === jobKey && !failures[jobKey],
            error: rewriting === jobKey ? (failures[jobKey] ?? null) : null
          }
        : null,
    [canRequest, earlier, failures, jobKey, retry, rewriting]
  );

  const status = statusFor(decision, isCurrentCommentary(cached, settingsKey));
  useCommentaryViewTracking({
    review,
    // The explanation on screen: the move's, once it shows.
    ply: status === "ready" && cached ? cached.ply : null,
    visible: active
  });

  return {
    status,
    commentary: cached,
    error: decision === "failed" ? (failures[jobKey] ?? PROVIDER_FAILED) : null,
    retry,
    rewrite
  };
}

/**
 * The game around the move, sent with it: the analysed moves the game still has (a deleted or
 * replaced move is neither explained nor sent as context for another), the PGN's players and event,
 * the opening (the one the opening book names for the game, else the PGN's own Opening tag), and
 * the review's engine and search. Undefined without a review.
 */
function usePayloadContext(review: GameReview | null) {
  const headers = useGameStore((state) => state.headers);
  const moveTree = useGameStore((state) => state.moveTree);
  const reviewMoves = useMemo(
    () => (review ? compatibleReviewMoves(review.moves, moveTree) : undefined),
    [moveTree, review]
  );
  const white = headers.white ?? undefined;
  const black = headers.black ?? undefined;
  const event = headers.event ?? undefined;
  const eco = review?.opening?.eco;
  const opening = review?.opening?.name ?? headers.opening ?? undefined;
  const schemaVersion = review?.schemaVersion;
  const engineName = review?.engineName;
  const engineSettings = review?.engineSettings;
  const reviewDepth = review?.depth;
  const reviewMoveTimeMs = review?.moveTimeMs;
  return useMemo(
    () =>
      reviewMoves
        ? {
            moves: reviewMoves,
            headers: { white, black, event, eco, opening },
            review: {
              schemaVersion,
              engineName,
              engineSettings,
              depth: reviewDepth,
              moveTimeMs: reviewMoveTimeMs
            }
          }
        : undefined,
    [
      black,
      eco,
      engineName,
      engineSettings,
      event,
      opening,
      reviewDepth,
      reviewMoveTimeMs,
      reviewMoves,
      schemaVersion,
      white
    ]
  );
}

/** `move`, while the game still has it among the analysed moves (null otherwise). */
function stillReviewed(
  move: MoveReview | null,
  reviewMoves: readonly MoveReview[] | undefined
): MoveReview | null {
  if (!move || !reviewMoves) return null;
  return reviewMoves.some((item) => item.nodeId === move.nodeId) ? move : null;
}

/** The review's explanations as earlier comments of the game, by the moves they were about. */
function previousComments(
  review: GameReview | null,
  moves: readonly Pick<MoveReview, "ply" | "san">[] | undefined
): PreviousComment[] {
  if (!review?.commentary || !moves) return [];
  const sans = new Map(moves.map((move) => [move.ply, move.san]));
  return review.commentary.flatMap((item) => {
    const san = sans.get(item.ply);
    return san ? [{ ply: item.ply, san, text: item.prose }] : [];
  });
}

/** The explanation the review has cached for the move (saved with the game). */
function cachedCommentary(
  review: GameReview | null,
  move: MoveReview | null
): ReviewCommentary | undefined {
  return move ? review?.commentary?.find((item) => item.ply === move.ply) : undefined;
}

/** One request per review, move and commentary settings ("" with no move to explain). */
function commentaryJobKey(
  review: GameReview | null,
  move: MoveReview | null,
  settingsKey: string
): string {
  return review && move ? `${review.createdAt}:${move.ply}:${settingsKey}` : "";
}

function statusFor(decision: CommentaryDecision, hasCurrent: boolean): CommentaryStatus {
  switch (decision) {
    case "idle":
      return "idle";
    case "request":
    case "waiting":
      return "loading";
    case "cached":
      return "ready";
    case "failed":
      return "error";
    // Commentary saved earlier still shows when it is switched off or the key was removed.
    case "off":
    case "no-key":
    case "no-payload":
      return hasCurrent ? "ready" : decision;
  }
}

/** Explanations written in this session (`reviewKey:ply`); any other shown one is from the cache. */
const freshCommentary = new Set<string>();

function viewKey(review: GameReview, ply: number): string {
  return `${review.reviewId ?? review.createdAt}:${ply}`;
}

/**
 * `commentary_viewed`: the selected move's explanation stays on screen (Commentary tab visible,
 * window focused) for {@link COMMENTARY_VIEW_QUALIFY_MS}. Moving to another move, hiding the tab
 * or leaving the window before that cancels it, so an answer arriving after the user moved on is
 * generated but not viewed. Once per review and move per session.
 */
function useCommentaryViewTracking({
  review,
  ply,
  visible
}: {
  review: GameReview | null;
  ply: number | null;
  visible: boolean;
}) {
  // The review's identity, not the object: caching another move's explanation mustn't restart it.
  const key = review && ply !== null ? viewKey(review, ply) : null;
  const reviewId = analyticsReviewId(review?.reviewId);
  const [qualifier] = useState(
    () =>
      new ViewQualifier(COMMENTARY_VIEW_QUALIFY_MS, (qualified) => {
        const target = viewTargets.get(qualified);
        if (target)
          void trackUsage({
            type: "commentary_viewed",
            ...target,
            source: freshCommentary.has(qualified) ? "fresh" : "cached"
          });
      })
  );
  useEffect(() => () => qualifier.dispose(), [qualifier]);

  useEffect(() => {
    if (key && ply !== null) {
      viewTargets.set(key, {
        reviewId,
        gameId: analyticsGameId(useGameStore.getState().gameId),
        ply
      });
    }
    const check = () => qualifier.update(key, visible && isForeground());
    check();
    window.addEventListener("focus", check);
    window.addEventListener("blur", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      window.removeEventListener("blur", check);
      document.removeEventListener("visibilitychange", check);
      qualifier.update(null, false);
    };
  }, [key, ply, qualifier, reviewId, visible]);
}

const viewTargets = new Map<
  string,
  { reviewId: string | null; gameId: string | null; ply: number }
>();

function isCurrentReview(target: GameReview): boolean {
  return useReviewStore.getState().review?.createdAt === target.createdAt;
}
