import { useEffect, useMemo, useRef } from "react";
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
import { withCommentaryLines, type CommentaryMoveContext } from "../game-review/commentary-moves";
import { CommentaryCredits } from "../game-review/CommentaryCredits";
import { CommentaryProse } from "../game-review/CommentaryProse";
import { PinnedMoveNote } from "../game-review/MoveLinks";
import type { CommentaryLines } from "@chaturanga/shared/types/engine";
import type { CommentaryDetail } from "../game-review/review-utils";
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
  setCommentaryFocus,
  useBroadcastCommentaryStore,
  type CommentaryEntry
} from "./commentary-store";

/**
 * The Moves tab's AI commentary of a broadcast game followed on the board: the commentator's note
 * on the move on the board (one of the game's own moves). With "Explain moves" on (its own
 * setting, off by default) and an OpenRouter key, every live move arriving while you follow the
 * game is explained in the background, and so is the move you step to; off, nothing is. Each move
 * is first analysed in depth by the engines of Settings → AI, then explained from those facts, the
 * same ones Game review's coach gets. The move on the board goes first.
 * Another board or game cancels what is still queued, analysed or written; leaving the tab doesn't,
 * and what was written stays.
 */
export function BroadcastCommentary() {
  const follow = useBroadcastStore((state) => state.follow);
  const board = useGameStore((state) => state.board);
  if (follow?.board !== board) return null;
  return <MoveCommentary follow={follow} />;
}

/**
 * Asks for the commentary of the followed game's live move `nodeId` (`again`: replacing what was
 * written): the move is analysed in depth, then explained at `detail` length.
 */
function requestMove(nodeId: string, detail: CommentaryDetail, again = false): void {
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
    ply: node.ply,
    san: node.san ?? "",
    label: moveLabel(node),
    moverName: moverOf(node, game).player.name,
    again,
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
 * With `autoOn`, every live move arriving while the game is followed is queued (not the moves it
 * already had), and so is the move on the board once it has stayed there a moment. The move on the
 * board (`focusKey`) is the queue's focus: it goes first. Cancels the game's queued and running
 * requests when the game or board changes (not when the tab closes: their answers still land).
 */
function useLiveCommentary(
  follow: BroadcastFollow,
  autoOn: boolean,
  current: { id: string; key: string } | null,
  detail: CommentaryDetail
) {
  const { gameId, board, liveIds } = follow;
  const currentId = current?.id ?? null;
  const focusKey = current?.key ?? null;
  useEffect(() => setCommentaryFocus(focusKey), [focusKey]);
  useEffect(() => () => setCommentaryFocus(null), []);
  // The game's last live move when last looked at (undefined: not yet, or with auto off).
  const seen = useRef<{ gameId: string; last: string | null } | undefined>(undefined);
  useEffect(() => {
    const from = seen.current?.gameId === gameId ? seen.current.last : undefined;
    seen.current = autoOn ? { gameId, last: liveIds.at(-1) ?? null } : undefined;
    if (!autoOn || from === undefined) return;
    const start = from === null ? 0 : liveIds.indexOf(from) + 1;
    // Its last move gone (the line was corrected): nothing new to tell apart.
    if (start === 0 && from !== null) return;
    for (const id of liveIds.slice(start)) requestMove(id, detail);
  }, [autoOn, detail, gameId, liveIds]);
  useEffect(() => {
    if (!autoOn || !currentId) return;
    const timer = window.setTimeout(() => requestMove(currentId, detail), SETTLE_MS);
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
  const key = current ? commentaryKey(follow.gameId, current) : null;
  const focus = useMemo(() => (current && key ? { id: current.id, key } : null), [current, key]);
  useLiveCommentary(follow, autoOn, focus, detail);
  const entry = useBroadcastCommentaryStore((state) => (key ? state.entries[key] : undefined));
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
          {current && entry?.phase === "ready" ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Explain this move again"
              title="Explain this move again"
              onClick={() => requestMove(current.id, detail, true)}
            >
              <RefreshCw />
            </Button>
          ) : null}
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
 * board), the loading bars while the move is analysed and explained, or why it failed.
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
  // The moves the prose names (the game's, the engines' lines) show on the board, as in the
  // review's commentary.
  const moveContext = useMemo(
    () => commentaryMoveContext(node, entry.lines, moveTree),
    [entry.lines, moveTree, node]
  );
  return (
    <div className="px-0.5 pb-0.5">
      {entry.phase === "loading" ? (
        <div className="grid gap-2 py-1" role="status" aria-label="Loading commentary">
          <Skeleton className="h-3 w-full rounded" />
          <Skeleton className="h-3 w-4/5 rounded" />
        </div>
      ) : entry.phase === "ready" && entry.commentary ? (
        <div className="grid animate-fade-in gap-1.5">
          <p className="text-sm leading-[1.65] text-pretty text-fg-secondary">
            <CommentaryProse prose={entry.commentary.prose} context={moveContext} />
          </p>
          <PinnedMoveNote />
          <CommentaryCredits credits={entry.commentary.credits} />
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-2 text-xs text-fg-muted">
          <span className="min-w-0 flex-1">{entry.error}</span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => requestMove(node.id, detail)}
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
