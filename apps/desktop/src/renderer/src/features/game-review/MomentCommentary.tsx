import { createContext, useCallback, useContext, useMemo } from "react";
import { RefreshCw } from "lucide-react";
import type { MoveReview } from "@chaturanga/shared/types/engine";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGameStore } from "../../stores/game-store";
import {
  withCommentaryLines,
  type CommentaryMoveContext,
  type MoveNavigationTarget
} from "./commentary-moves";
import { CommentaryProse } from "./CommentaryProse";
import { playCoachLine } from "./useReviewPanelAnchor";
import type { CommentaryDetail } from "./review-utils";
import { useGameReviewCommentary } from "./useGameReviewCommentary";
import { analysingLabel } from "../../ipc/move-analysis";

/**
 * What a key-insight card needs to show a move's AI commentary: the Commentary tab's own
 * request options. Null while AI commentary is off (switched off, or no OpenRouter key): cards
 * then show no commentary and don't expand.
 */
export type CardCommentaryOptions = {
  detail: CommentaryDetail;
  userRating: number;
  playerColor: "white" | "black";
  settingsReady: boolean;
};

export const CardCommentaryContext = createContext<CardCommentaryOptions | null>(null);

/** The cards' commentary options, or null while AI commentary is off. */
export function useCardCommentary(): CardCommentaryOptions | null {
  return useContext(CardCommentaryContext);
}

/**
 * A card's expanded body: the same commentary the Commentary tab shows for `move`, from the same
 * source and per-ply cache (asked for once when it isn't cached yet). Its links play their line
 * as the Commentary tab's do: a scratch line, the game staying on the moment's move.
 */
export function MomentCommentary({
  move,
  moves,
  options
}: {
  move: MoveReview;
  /** The review's moves (the prose's moves link into them). */
  moves: readonly MoveReview[];
  options: CardCommentaryOptions;
}) {
  const result = useGameReviewCommentary({ ...options, enabled: true, move, visible: true });
  const moveTree = useGameStore((state) => state.moveTree);
  const lines = result.commentary?.lines;
  const context = useMemo<CommentaryMoveContext>(
    () => ({ move: withCommentaryLines(move, lines), moves, moveTree }),
    [lines, move, moveTree, moves]
  );
  const onGoToLine = useCallback(
    (target: MoveNavigationTarget) => playCoachLine(move.nodeId, target),
    [move.nodeId]
  );

  if (result.status === "ready" && result.commentary) {
    const { headline, prose } = result.commentary;
    return (
      <div className="grid animate-fade-in gap-1.5" aria-label="Commentary" role="region">
        {headline ? (
          <p className="font-serif text-sm font-semibold leading-6 text-fg">
            <CommentaryProse prose={headline} context={context} onGoToLine={onGoToLine} />
          </p>
        ) : null}
        <p className="font-serif text-sm leading-6 text-fg-secondary">
          <CommentaryProse prose={prose} context={context} onGoToLine={onGoToLine} />
        </p>
      </div>
    );
  }
  if (result.status === "error") {
    return (
      <div
        className="flex items-center gap-2 text-xs text-fg-muted"
        aria-label="Commentary"
        role="region"
      >
        <span className="min-w-0 flex-1">{result.error}</span>
        <Button variant="outline" size="xs" onClick={result.retry}>
          <RefreshCw />
          Retry
        </Button>
      </div>
    );
  }
  if (result.status === "no-payload") {
    return (
      <p className="text-xs text-fg-muted" aria-label="Commentary" role="region">
        The engine didn't return enough data about this move to explain it.
      </p>
    );
  }
  const { progress } = result;
  return (
    <div className="grid gap-1.5" role="status" aria-label="Writing commentary">
      <p className="truncate text-2xs leading-4 text-fg-subtle">
        {progress?.stage === "writing"
          ? "Writing…"
          : analysingLabel(progress?.stage === "analysing" ? progress.analysis : null)}
      </p>
      <Skeleton className="h-3 w-3/5 rounded" />
      <Skeleton className="h-3 w-full rounded" />
      <Skeleton className="h-3 w-4/5 rounded" />
    </div>
  );
}
