import { useCallback, useEffect, useMemo } from "react";
import { GraduationCap, KeyRound, RefreshCw } from "lucide-react";
import { defaultSettings } from "@chaturanga/shared/types/settings";
import type { MoveNode } from "@chaturanga/shared/types/chess";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { avatarSlotClass } from "../analysis/EngineAvatar";
import {
  useOpenRouterConfigQuery,
  useSettingsQuery,
  useUpdateSettingMutation
} from "../../queries/api";
import { useBroadcastStore, type BroadcastFollow } from "../../stores/broadcast-store";
import { useGameStore } from "../../stores/game-store";
import { useOpenSettings } from "../settings/settings-link";
import {
  withCommentaryLines,
  type CommentaryMoveContext,
  type MoveNavigationTarget
} from "../game-review/commentary-moves";
import { CommentaryProse } from "../game-review/CommentaryProse";
import type { CommentaryLines } from "@chaturanga/shared/types/engine";
import type { CommentaryDetail } from "../game-review/review-utils";
import { analysingLabel } from "../../ipc/move-analysis";
import {
  buildCommentaryPayload,
  commentaryKey,
  liveLineTo,
  liveMoveAfter,
  moveLabel,
  moverOf
} from "./commentary-facts";
import {
  cancelCommentary,
  requestCommentary,
  useBroadcastCommentaryStore,
  type CommentaryEntry
} from "./commentary-store";

/**
 * The Moves tab's AI commentary of a broadcast game followed on the board: the commentator's note
 * on the move on the board (one of the game's own moves). With "Explain new moves" on (its own
 * setting, off by default) and an OpenRouter key, the commentary follows the board: the move on
 * it is explained (a new live move as it arrives, or one you step to); off, nothing is. Each move
 * is first analysed in depth by the engines of Settings → AI (the progress shows), then explained
 * from those facts, the same ones Game review's coach gets.
 * Another board or game cancels what is still being analysed or written; leaving the tab doesn't,
 * and what was written stays.
 */
export function BroadcastCommentary() {
  const follow = useBroadcastStore((state) => state.follow);
  const board = useGameStore((state) => state.board);
  if (follow?.board !== board) return null;
  return <MoveCommentary follow={follow} />;
}

/**
 * Asks for the commentary of the followed game's live move `nodeId` (`auto`: a live move
 * arriving): the move is analysed in depth, then explained at `detail` length.
 */
function requestMove(nodeId: string, auto: boolean, detail: CommentaryDetail): void {
  const follow = useBroadcastStore.getState().follow;
  const { moveTree, board } = useGameStore.getState();
  if (follow?.board !== board) return;
  const game = useBroadcastStore.getState().games[follow.gameId];
  const line = liveLineTo(moveTree, follow.liveIds, nodeId);
  const node = line?.at(-1);
  if (!game || !line || !node) return;
  const result = nodeId === follow.liveIds.at(-1) ? follow.result : null;
  void requestCommentary({
    key: commentaryKey(follow.gameId, node),
    gameId: follow.gameId,
    label: moveLabel(node),
    moverName: moverOf(node, game).player.name,
    auto,
    move: node.uci ? { fenBefore: node.fenBefore, playedUci: node.uci } : null,
    buildPayload: (analysis) =>
      buildCommentaryPayload({
        players: game,
        event: { tournament: follow.tourName, round: follow.roundName },
        line,
        next: liveMoveAfter(moveTree, follow.liveIds, nodeId),
        result,
        analysis,
        detail
      })
  });
}

/** How long a move stays on the board before it is explained (stepping through skips the rest). */
const SETTLE_MS = 400;

/**
 * With `autoOn`, the commentary follows the board: the live move on it is explained once it has
 * stayed there a moment (a new live move the board follows, or one you stepped to). A newer one
 * cancels the explanation still running for the last. Cancels the game's running requests when the
 * game or board changes (not when the tab closes: their answers still land).
 */
function useLiveCommentary(
  follow: BroadcastFollow,
  autoOn: boolean,
  currentId: string | null,
  detail: CommentaryDetail
) {
  const { gameId, board } = follow;
  useEffect(() => {
    if (!autoOn || !currentId) return;
    const timer = window.setTimeout(() => requestMove(currentId, true, detail), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [autoOn, currentId, detail]);
  // Another game or board cancels what is still being written. Only closing the tab doesn't: the
  // answer lands in the store and shows when you come back.
  useEffect(
    () => () => {
      const now = useBroadcastStore.getState().follow;
      const sameGame =
        now?.gameId === gameId && now.board === board && useGameStore.getState().board === board;
      if (!sameGame) cancelCommentary(gameId);
    },
    [board, gameId]
  );
}

/**
 * Whether new moves are explained as they arrive (`broadcastCommentaryAuto`, off by default) and an
 * OpenRouter key is saved (`autoOn`: both, once known), and how long the commentary is (the
 * commentary length every AI explanation uses).
 */
function useCommentaryConfig() {
  const settingsQuery = useSettingsQuery();
  const openRouter = useOpenRouterConfigQuery();
  const configReady = settingsQuery.isSuccess && openRouter.isSuccess;
  const settings = { ...defaultSettings, ...settingsQuery.data };
  const auto = settings.broadcastCommentaryAuto;
  const hasKey = Boolean(openRouter.data?.hasApiKey);
  return {
    configReady,
    auto,
    hasKey,
    autoOn: configReady && auto && hasKey,
    detail: settings.reviewCommentaryDetail
  };
}

/** The move on the board, when it is one of the followed game's live moves (not one of yours). */
function useCurrentLiveMove(follow: BroadcastFollow): MoveNode | null {
  const moveTree = useGameStore((state) => state.moveTree);
  const currentNodeId = useGameStore((state) => state.currentNodeId);
  return useMemo(
    () => liveLineTo(moveTree, follow.liveIds, currentNodeId)?.at(-1) ?? null,
    [currentNodeId, follow.liveIds, moveTree]
  );
}

function MoveCommentary({ follow }: { follow: BroadcastFollow }) {
  const { configReady, auto, hasKey, autoOn, detail } = useCommentaryConfig();
  const current = useCurrentLiveMove(follow);
  useLiveCommentary(follow, autoOn, current?.id ?? null, detail);
  const entry = useBroadcastCommentaryStore((state) =>
    current ? state.entries[commentaryKey(follow.gameId, current)] : undefined
  );
  if (!configReady && !entry) return null;
  // Laid out as the engine's section above it: a heading row (tile, name, status, the switch), then
  // the move on the board's commentary under it.
  return (
    <section
      aria-label="Commentary"
      className="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-2.5 border-b border-line-subtle px-3 pt-3 pb-2.5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className={cn(avatarSlotClass("lg"), "text-fg-muted")}>
          <GraduationCap className="size-5" strokeWidth={1.75} />
        </span>
        <div className="grid min-w-0 flex-1 gap-px">
          <h3 className="truncate text-[0.9375rem] font-semibold text-fg">Commentary</h3>
          {/* The switch says whether it's on; only a missing key needs saying. */}
          {hasKey ? null : (
            <p className="truncate text-xs text-fg-subtle">Needs your OpenRouter API key</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {hasKey ? <AutoSwitch on={auto} /> : <AddKeyButton />}
        </div>
      </div>
      {current && entry ? <CommentaryLine entry={entry} node={current} detail={detail} /> : null}
    </section>
  );
}

/**
 * The commentary follows the board's moves (its own setting, off by default). It shows the saved
 * value: a write that fails leaves it as it was.
 */
function AutoSwitch({ on }: { on: boolean }) {
  const update = useUpdateSettingMutation();
  return (
    <Switch
      checked={on}
      disabled={update.isPending}
      aria-label="Explain moves"
      title="Explain moves"
      onCheckedChange={(value) => update.mutate({ key: "broadcastCommentaryAuto", value })}
    />
  );
}

/** Add API key: the OpenRouter key lives in app Settings → AI (every AI feature shares it). */
function AddKeyButton() {
  const openAppSettings = useOpenSettings();
  if (!openAppSettings) return null;
  return (
    <Button type="button" variant="outline" size="xs" onClick={() => openAppSettings("ai")}>
      <KeyRound />
      Add API key
    </Button>
  );
}

/**
 * The move on the board's commentary, as plain text under the heading (its moves link to the
 * board), the progress while the engines analyse the move and the model writes, or why it failed.
 */
function CommentaryLine({
  entry,
  node,
  detail
}: {
  entry: CommentaryEntry;
  node: MoveNode;
  detail: CommentaryDetail;
}) {
  const moveTree = useGameStore((state) => state.moveTree);
  const goToLine = useGameStore((state) => state.goToLine);
  // The moves the prose names (the game's, the engines' lines) link to the board, as in the
  // review's commentary.
  const moveContext = useMemo(
    () => commentaryMoveContext(node, entry.lines, moveTree),
    [entry.lines, moveTree, node]
  );
  const onGoToLine = useCallback(
    (target: MoveNavigationTarget) => void goToLine(target.startNodeId, target.moves),
    [goToLine]
  );
  return (
    <div className="px-0.5 pb-0.5">
      {entry.phase === "analysing" || entry.phase === "writing" ? (
        <div className="grid gap-2 py-1" role="status" aria-label="Writing commentary">
          <p className="truncate text-xs text-fg-muted">
            {entry.phase === "writing"
              ? "Writing…"
              : `${analysingLabel(entry.progress)}${
                  entry.progress && entry.progress.total > 0
                    ? ` ${entry.progress.done} of ${entry.progress.total}`
                    : ""
                }`}
          </p>
          <Skeleton className="h-3 w-full rounded" />
          <Skeleton className="h-3 w-4/5 rounded" />
        </div>
      ) : entry.phase === "ready" && entry.commentary ? (
        <p className="animate-fade-in text-sm leading-[1.65] text-pretty text-fg-secondary">
          <CommentaryProse
            prose={entry.commentary.prose}
            context={moveContext}
            onGoToLine={onGoToLine}
          />
        </p>
      ) : (
        <div className="flex min-w-0 items-center gap-2 text-xs text-fg-muted">
          <span className="min-w-0 flex-1">{entry.error}</span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => requestMove(node.id, false, detail)}
          >
            <RefreshCw />
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}

/** What links the prose's moves to the board: the move on the live line and its analysis's lines. */
function commentaryMoveContext(
  node: MoveNode | null,
  lines: CommentaryLines,
  moveTree: readonly MoveNode[]
): CommentaryMoveContext | null {
  if (!node?.uci) return null;
  const best = lines.top[0]?.pv ?? [];
  return {
    move: withCommentaryLines(
      {
        nodeId: node.id,
        ply: node.ply,
        fenBefore: node.fenBefore,
        fenAfter: node.fenAfter,
        playedMove: node.uci,
        bestMove: best[0] ?? null,
        bestLine: [...best],
        topLines: []
      },
      lines
    ),
    moves: [],
    moveTree
  };
}
