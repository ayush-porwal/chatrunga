import { useCallback } from "react";
import { reviewRatingContext } from "@chaturanga/shared/chess/review-rating";
import type { EngineConfig } from "@chaturanga/shared/types/engine";
import type { AppSettings } from "@chaturanga/shared/types/settings";
import { mainlineReviewInput } from "../features/game-review/review-utils";
import { reviewEngineFor } from "../features/analysis/analysis-engine";
import { isBroadcastBoard } from "../features/broadcasts/broadcast-follow";
import { currentReviewSide } from "../features/game-review/review-side";
import { useGameStore } from "../stores/game-store";
import { useReviewStore } from "../stores/review-store";
import { ipcErrorMessage } from "@/lib/ipc-error";

const REVIEW_CANCELLED = "Review cancelled";

/** Stops the running engine review, if any. Safe to call when none is running. */
export async function cancelActiveReview(): Promise<void> {
  const reviewId = useReviewStore.getState().reviewId;
  if (!reviewId) return;
  try {
    await window.chaturanga?.engines.cancelReview(reviewId);
  } catch {
    // Navigation/reset should still succeed if the old review already ended.
  }
}

type ReviewRunnerOptions = {
  engines: readonly EngineConfig[] | undefined;
  settings: AppSettings;
  /** The review route's game is still loading: reviewing now would analyse the previous game. */
  gameLoading: boolean;
  /** No usable evaluation engine: the user has to pick one in Review settings. */
  onEngineMissing: () => void;
  /** The game's side isn't known (an imported game): the user picks it before the review starts. */
  onSideNeeded: () => void;
  /** A run has started (its progress streams into the review store from now on). */
  onStarted?: () => void;
};

/** What a review run reads from Review settings. */
type ReviewSettings = Pick<
  AppSettings,
  "defaultEngineId" | "reviewUseMaia" | "reviewSearchTimeMs" | "reviewPlayerColor"
>;

/**
 * Starts an engine review of the loaded game's main line. Progress and results stream into the
 * review store through useReviewEventSubscription.
 */
export function useReviewRunner({
  engines,
  settings,
  gameLoading,
  onEngineMissing,
  onSideNeeded,
  onStarted
}: ReviewRunnerOptions): { startReview: () => Promise<void>; hasMoves: boolean } {
  // Only "is there a main line?" is rendered; the game itself is read when a review starts, so the
  // app shell does not re-render on every move.
  const hasMoves = useGameStore((state) => hasMainlineMove(state.moveTree));
  const { defaultEngineId, reviewUseMaia, reviewSearchTimeMs, reviewPlayerColor } = settings;

  const startReview = useCallback(
    () =>
      runGameReview({
        engines,
        settings: { defaultEngineId, reviewUseMaia, reviewSearchTimeMs, reviewPlayerColor },
        gameLoading,
        onEngineMissing,
        onSideNeeded,
        onStarted
      }),
    [
      defaultEngineId,
      engines,
      gameLoading,
      onEngineMissing,
      onSideNeeded,
      onStarted,
      reviewPlayerColor,
      reviewSearchTimeMs,
      reviewUseMaia
    ]
  );

  return { startReview, hasMoves };
}

/** One review run of the loaded game's main line, as {@link useReviewRunner}'s `startReview`. */
export async function runGameReview({
  engines,
  settings,
  gameLoading,
  onEngineMissing,
  onSideNeeded,
  onStarted
}: Omit<ReviewRunnerOptions, "settings"> & { settings: ReviewSettings }): Promise<void> {
  const { defaultEngineId, reviewUseMaia, reviewSearchTimeMs, reviewPlayerColor } = settings;
  const review = useReviewStore.getState();
  if (!window.chaturanga) {
    review.setError("Game Review needs the desktop app to run the engine.");
    return;
  }
  const { moveTree, rootFen, headers, board } = useGameStore.getState();
  // A broadcast game is watched, not reviewed (a copy saved to the library can be).
  if (isBroadcastBoard(board)) return;
  const reviewInput = mainlineReviewInput(moveTree);
  // Nothing to review: the UI offers import / new game instead of Analyze.
  if (!reviewInput.length) return;
  if (gameLoading) {
    review.setError("Loading the selected game…");
    return;
  }
  // Review as: reviewed for a known side only (the Summary asks for an imported game's).
  const side = currentReviewSide(reviewPlayerColor);
  if (side.status === "ask") {
    onSideNeeded();
    return;
  }
  const engine = reviewEngineFor(engines, defaultEngineId);
  if (!engine) {
    review.setError("Choose an available evaluation engine in Review settings first.");
    onEngineMissing();
    return;
  }
  const reviewId = crypto.randomUUID();
  const game = useGameStore.getState();
  const gameId = libraryIdForReview(game);
  // The line analysed: an edit that takes any of it off the main line stops this run.
  review.startReview(
    reviewId,
    reviewInput.map((move) => ({ nodeId: move.nodeId, uci: move.uci }))
  );
  onStarted?.();
  try {
    await window.chaturanga.engines.reviewGame({
      reviewId,
      gameId,
      engineId: engine.id,
      // Main reads Maia 3 at each side's rating (or Review settings' `reviewMaiaRating`).
      useMaia: reviewUseMaia,
      rootFen,
      moves: reviewInput,
      moveTimeMs: reviewSearchTimeMs,
      timeControl: headers.timeControl ?? null,
      // Main rates the review from the game's own rating for this side, else Settings.
      rating: reviewRatingContext(headers, game.source, side.side)
    });
  } catch (error) {
    // The invoke error wraps main's message; a cancelled review (or one replaced by another
    // game's) is not an error to show.
    const message = ipcErrorMessage(error) || String(error);
    if (message !== REVIEW_CANCELLED && useReviewStore.getState().reviewId === reviewId) {
      useReviewStore.getState().setError(message);
    }
  }
}

/**
 * The library id the review is stored under. A game reviewed before its first save gets its
 * library id now (autosave keeps it), so the review and the saved game it belongs to share one id.
 * Never a puzzle: it isn't saved.
 */
function libraryIdForReview(
  game: Pick<ReturnType<typeof useGameStore.getState>, "gameId" | "mode" | "source">
): string | null {
  if (game.gameId || game.mode === "puzzle" || game.source === "puzzle") return game.gameId;
  const gameId = crypto.randomUUID();
  useGameStore.getState().setGameId(gameId);
  return gameId;
}

/** Whether the game has at least one main-line move (the root has a child). */
function hasMainlineMove(
  moveTree: readonly { parentId: string | null; children: string[] }[]
): boolean {
  const root = moveTree.find((node) => node.parentId === null);
  return Boolean(root?.children.length);
}
