import { useCallback, useDeferredValue, useMemo } from "react";
import type { MoveNode } from "@chaturanga/shared/types/chess";
import type { MoveReview } from "@chaturanga/shared/types/engine";
import { useGameStore } from "../../stores/game-store";
import { activeScratchLine } from "../game/scratch-line";
import { useReviewStore } from "../../stores/review-store";
import {
  reviewAnchorFor,
  withCommentaryLines,
  type CommentaryMoveContext,
  type MoveNavigationTarget
} from "./commentary-moves";
import type { VariationAnchor } from "./MoveLinks";
import { moveLabel, numberedLine } from "./review-utils";
import { playScratchLine } from "./scratch-moves";

/** "6… Nf6" for the game move a scratch line hangs off ("the start" before the first move). */
function scratchAnchorLabel(moveTree: readonly MoveNode[], anchorNodeId: string): string {
  const node = moveTree.find((item) => item.id === anchorNodeId);
  return node?.san ? numberedLine(node.fenBefore, [node.san]) : "the start";
}

/**
 * The reviewed move the text panels (commentary, engine evidence) explain, and the links from
 * them. On an unreviewed variation they stay on the nearest reviewed ancestor; on a scratch line,
 * on the move it was started from. An engine line's move clicked (`goToLine`) plays its line as a
 * scratch line, never saved, the panels staying on that move (the commentary's moves only show on
 * the board).
 */
export function useReviewPanelAnchor({
  moveTree,
  selectedNodeId,
  moves,
  reviewByNodeId,
  selectNode
}: {
  moveTree: readonly MoveNode[];
  selectedNodeId: string;
  moves: readonly MoveReview[];
  reviewByNodeId: ReadonlyMap<string, MoveReview>;
  selectNode: (nodeId: string) => void;
}) {
  const currentAnchor = useMemo(
    () => reviewAnchorFor(moveTree, selectedNodeId, reviewByNodeId),
    [moveTree, reviewByNodeId, selectedNodeId]
  );
  // The board, graph and move list follow the selection at once; the text panels (commentary with
  // its move links, engine evidence) follow as an interruptible low-priority render, so scrubbing
  // through moves never waits for them.
  const anchor = useDeferredValue(currentAnchor);
  const panelMove = anchor?.move ?? null;
  const panelParentId = useMemo(
    () =>
      panelMove ? (moveTree.find((node) => node.id === panelMove.nodeId)?.parentId ?? null) : null,
    [moveTree, panelMove]
  );
  const scratch = useGameStore(activeScratchLine);
  const scratchOrigin = scratch?.originNodeId ?? null;
  const scratchAnchor = scratch?.anchorNodeId ?? null;
  const variationAnchor = useMemo<VariationAnchor | null>(() => {
    if (scratchOrigin && scratchAnchor)
      return {
        label: scratchAnchorLabel(moveTree, scratchAnchor),
        scratch: true,
        onBack: () => selectNode(scratchOrigin)
      };
    return anchor?.variation
      ? { label: moveLabel(anchor.move), onBack: () => selectNode(anchor.move.nodeId) }
      : null;
  }, [anchor, moveTree, scratchAnchor, scratchOrigin, selectNode]);
  // The lines the move's explanation was written from: every move it names links to the board.
  const commentaryLines = useReviewStore((state) =>
    panelMove
      ? state.review?.commentary?.find((item) => item.ply === panelMove.ply)?.lines
      : undefined
  );
  const moveContext = useMemo<CommentaryMoveContext | null>(
    () =>
      panelMove ? { move: withCommentaryLines(panelMove, commentaryLines), moves, moveTree } : null,
    [commentaryLines, moveTree, moves, panelMove]
  );
  const panelNodeId = panelMove?.nodeId ?? null;
  const goToLine = useCallback(
    (target: MoveNavigationTarget) =>
      playScratchLine(panelNodeId ?? target.startNodeId, target.startNodeId, target.moves),
    [panelNodeId]
  );
  return { panelMove, panelParentId, variationAnchor, moveContext, goToLine };
}
