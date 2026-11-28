import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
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
import type { CommentaryMoveContext, MoveNavigationTarget } from "../game-review/commentary-moves";
import { CommentaryProse } from "../game-review/CommentaryProse";
import {
  buildCommentaryPayload,
  commentaryKey,
  liveLineTo,
  moveLabel,
  moverOf,
  readingAt,
  watchPanelEngine
} from "./commentary-facts";
import {
  cancelCommentary,
  isNewLiveMove,
  requestCommentary,
  useBroadcastCommentaryStore,
  type CommentaryEntry,
  type CommentaryLines,
  type LiveTip
} from "./commentary-store";

/**
 * The Moves tab's AI commentary of a broadcast game followed on the board: the commentator's note
 * on the move on the board (one of the game's own moves). With "Explain new moves" on (its own
 * setting, off by default) and an OpenRouter key, each live move is explained as it arrives
 * (turning it on explains the move on the board); off, nothing is explained.
 * Another board or game cancels what is still being written; leaving the tab doesn't, and what was
 * written stays.
 */
export function BroadcastCommentary() {
  const follow = useBroadcastStore((state) => state.follow);
  const board = useGameStore((state) => state.board);
  if (follow?.board !== board) return null;
  return <MoveCommentary follow={follow} />;
}

/** Asks for the commentary of the followed game's live move `nodeId` (`auto`: a live move arriving). */
function requestMove(nodeId: string, auto: boolean): void {
  const follow = useBroadcastStore.getState().follow;
  const { moveTree, board } = useGameStore.getState();
  if (follow?.board !== board) return;
  const { games, evals } = useBroadcastStore.getState();
  const game = games[follow.gameId];
  const line = liveLineTo(moveTree, follow.liveIds, nodeId);
  const node = line?.at(-1);
  if (!game || !line || !node) return;
  const reading = (fen: string) => readingAt(fen, evals);
  void requestCommentary({
    key: commentaryKey(follow.gameId, node),
    gameId: follow.gameId,
    label: moveLabel(node),
    moverName: moverOf(node, game).player.name,
    auto,
    payload: buildCommentaryPayload({
      players: game,
      event: { tournament: follow.tourName, round: follow.roundName },
      line,
      result: nodeId === follow.liveIds.at(-1) ? follow.result : null,
      reading
    }),
    lines: {
      best: reading(node.fenBefore)?.pv ?? [],
      reply: reading(node.fenAfter)?.pv ?? []
    }
  });
}

/**
 * With `autoOn`, explains each new live move as it arrives (only the newest of a burst; none of
 * the moves already there when the Moves tab opened). Cancels the game's running requests when the
 * game or board changes (not when the tab closes: their answers still land).
 */
function useLiveCommentary(follow: BroadcastFollow, autoOn: boolean): void {
  const { gameId, board } = follow;
  const tipId = follow.liveIds.at(-1) ?? "root";
  const length = follow.liveIds.length;
  const seen = useRef<LiveTip | null>(null);
  // Before paint, so a new move shows as being written rather than flashing "Explain" first.
  useLayoutEffect(() => {
    const tip: LiveTip = { gameId, board, tipId, length };
    const previous = seen.current;
    seen.current = tip;
    if (autoOn && isNewLiveMove(previous, tip)) requestMove(tipId, true);
  }, [autoOn, board, gameId, length, tipId]);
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
 * OpenRouter key is saved (`autoOn`: both, once known).
 */
function useCommentaryConfig() {
  const settingsQuery = useSettingsQuery();
  const openRouter = useOpenRouterConfigQuery();
  const configReady = settingsQuery.isSuccess && openRouter.isSuccess;
  const auto = { ...defaultSettings, ...settingsQuery.data }.broadcastCommentaryAuto;
  const hasKey = Boolean(openRouter.data?.hasApiKey);
  return { configReady, auto, hasKey, autoOn: configReady && auto && hasKey };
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
  const { configReady, auto, hasKey, autoOn } = useCommentaryConfig();
  useEffect(() => watchPanelEngine(), []);
  useLiveCommentary(follow, autoOn);
  const current = useCurrentLiveMove(follow);
  const entry = useBroadcastCommentaryStore((state) =>
    current ? state.entries[commentaryKey(follow.gameId, current)] : undefined
  );
  if (!configReady && !entry) return null;
  // Laid out as the engine's section above it: a heading row (tile, name, status, the switch), then
  // the move on the board's commentary as a line under it.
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
          <p className="truncate text-xs text-fg-subtle">
            {hasKey ? (auto ? "Explaining new moves" : "Off") : "Needs your OpenRouter API key"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {hasKey ? (
            <AutoSwitch
              on={auto}
              onTurnOn={() => {
                if (current && !entry) requestMove(current.id, false);
              }}
            />
          ) : (
            <AddKeyButton />
          )}
        </div>
      </div>
      {current && entry ? <CommentaryLine entry={entry} node={current} /> : null}
    </section>
  );
}

/**
 * Each new move explained as it is played (its own setting, off by default). Turning it on also
 * explains the move on the board (`onTurnOn`), so it answers at once.
 */
function AutoSwitch({ on, onTurnOn }: { on: boolean; onTurnOn: () => void }) {
  const update = useUpdateSettingMutation();
  return (
    <Switch
      checked={on}
      aria-label="Explain new moves"
      title="Explain new moves"
      onCheckedChange={(value) => {
        update.mutate({ key: "broadcastCommentaryAuto", value });
        if (value) onTurnOn();
      }}
    />
  );
}

/** The move a line is about, in the engine lines' pill shape. */
function MovePill({ label }: { label: string }) {
  return (
    <span className="inline-flex h-6 min-w-14 items-center justify-center rounded-md bg-control px-2 font-mono text-[0.78125rem] font-semibold whitespace-nowrap text-fg">
      {label}
    </span>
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
 * The move's commentary as one of the engine's lines: the move in the pill, then its text (its
 * moves link to the board), the placeholder while it is written, or why it failed.
 */
function CommentaryLine({ entry, node }: { entry: CommentaryEntry; node: MoveNode }) {
  const moveTree = useGameStore((state) => state.moveTree);
  const goToLine = useGameStore((state) => state.goToLine);
  // The moves the prose names (the game's, the engine's best and reply lines) link to the board,
  // as in the review's commentary.
  const moveContext = useMemo(
    () => commentaryMoveContext(node, entry.lines, moveTree),
    [entry.lines, moveTree, node]
  );
  const onGoToLine = useCallback(
    (target: MoveNavigationTarget) => void goToLine(target.startNodeId, target.moves),
    [goToLine]
  );
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5 rounded-lg py-1 pr-1 pl-1.5 text-[0.8125rem] leading-6">
      <MovePill label={entry.label} />
      {entry.phase === "writing" ? (
        <div className="grid gap-1.5 pt-1.5" role="status" aria-label="Writing commentary">
          <Skeleton className="h-3 w-full rounded" />
          <Skeleton className="h-3 w-4/5 rounded" />
        </div>
      ) : entry.phase === "ready" && entry.commentary ? (
        <p className="min-w-0 animate-fade-in text-fg-secondary">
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
            onClick={() => requestMove(node.id, false)}
          >
            <RefreshCw />
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}

/** What links the prose's moves to the board: the move on the live line and its engine lines. */
function commentaryMoveContext(
  node: MoveNode | null,
  lines: CommentaryLines,
  moveTree: readonly MoveNode[]
): CommentaryMoveContext | null {
  if (!node?.uci) return null;
  return {
    move: {
      nodeId: node.id,
      ply: node.ply,
      fenBefore: node.fenBefore,
      fenAfter: node.fenAfter,
      playedMove: node.uci,
      bestMove: lines.best[0] ?? null,
      bestLine: [...lines.best],
      topLines: [],
      replyLines: lines.reply.length ? [{ multipv: 1, pv: [...lines.reply] }] : []
    },
    moves: [],
    moveTree
  };
}
