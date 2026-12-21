import { memo, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { engineDisplayName } from "@chaturanga/shared/engine/managed";
import { useShallow } from "zustand/react/shallow";
import type { EngineConfig } from "@chaturanga/shared/types/engine";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { positionStatus } from "@/lib/position-status";
import { titlebarIconButton } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { PlayersTitle, WorkspaceTitlebar } from "../features/board/BoardWorkspace";
import { MatchActions } from "../features/analysis/MatchActions";
import {
  BackToInsightsAction,
  RepertoireHandoffActions
} from "../features/repertoire/RepertoireHandoffActions";
import { useAnalysisStore } from "../stores/analysis-store";
import { useGameStore } from "../stores/game-store";
import { useLichessStore } from "../stores/lichess-store";
import { lichessGameLabel } from "../features/lichess/lichess-game";
import { AnalysisSwitcher } from "../features/game-review/AnalysisSwitcher";
import { selectCanGoBack, selectCanGoForward, useHistoryStore } from "../stores/history-store";
import { usePuzzleStore } from "../stores/puzzle-store";
import { useReviewStore } from "../stores/review-store";
import { useSaveStatusStore } from "../stores/save-status-store";
import { SidebarToggle } from "./AppSidebar";
import { historyShortcutLabels } from "./useHistoryShortcuts";
import { gameModeLabel, gamePlayerNames, resultBadgeLabel } from "./game-title";
import { isMaiaEngine } from "../features/play/engine-game";

/**
 * The one titlebar row across the full window width (window drag region, chrome colour):
 *
 *   [traffic-light reserve][sidebar toggle] │ title ……………………………… actions
 *
 * - macOS: the native traffic lights sit at x 18–78, y 20–34 (trafficLightPosition + Tahoe-size
 *   buttons). The 54px row centres its controls on them (y 27) and the toggle starts at 90px —
 *   the same breathing room the macOS reference apps use. Both are divided by the page zoom so they
 *   stay on the (unzoomed) traffic lights. Elsewhere (web preview, Windows/Linux frames) the toggle
 *   sits right over the sidebar's icons.
 * - Sidebar expanded: the title starts exactly at the content panel's left edge (the lead is as
 *   wide as the sidebar column), so title and panel line up; the divider is not needed there.
 *   Collapsed: toggle │ title stay grouped right after the traffic lights (the macOS toolbar
 *   pattern). The lead's width eases with the sidebar column (same duration and curve), so the
 *   title glides between the two positions and never passes the panel edge.
 * - The title is the section name for page views and the game title (players · result) for board
 *   views — never the mode name, which the sidebar's active item already shows. Pages do not
 *   repeat it as a big heading.
 */
export function AppTitlebar({
  windowControlsInset,
  sidebarExpanded,
  onToggleSidebar,
  onBack,
  onForward,
  children
}: {
  /** Reserve room for the macOS traffic lights. */
  windowControlsInset: boolean;
  sidebarExpanded: boolean;
  onToggleSidebar: () => void;
  onBack: () => void;
  onForward: () => void;
  children: ReactNode;
}) {
  return (
    <header
      className="col-[1/-1] row-start-1 flex h-[var(--titlebar-height)] min-w-0 items-center pr-3 text-sm text-fg-muted [-webkit-app-region:drag]"
      aria-label="Titlebar"
      data-chrome
    >
      {/* Lead = inset + toggle (1.75rem) + divider (0.75rem · 1px · 0.75rem), or the sidebar width if
          wider. In rem like the toggle, so it still fits when the type steps up on big monitors
          (53px at the base size). `--sidebar-width` comes from the app frame and switches with the
          sidebar state. */}
      <div
        className={cn(
          "flex h-full shrink-0 items-center transition-[width] duration-emphasis ease-standard",
          windowControlsInset
            ? "w-[max(calc(90px/var(--window-zoom,1)_+_7rem_+_1px),var(--sidebar-width))] pl-[calc(90px/var(--window-zoom,1))]"
            : "w-[max(calc(7.75rem_+_1px),var(--sidebar-width))] pl-3"
        )}
      >
        <SidebarToggle expanded={sidebarExpanded} onClick={onToggleSidebar} />
        {/* Without the traffic lights (full screen, Windows/Linux) the toggle sits over the sidebar's
            icons and Back / Forward stay by the title, at the lead's right end. */}
        <HistoryButtons
          onBack={onBack}
          onForward={onForward}
          className={windowControlsInset ? "ml-2" : "ml-auto pl-2"}
        />
        <span
          aria-hidden="true"
          className={cn(
            "mx-3 h-4 w-px shrink-0 bg-line transition-opacity duration-micro ease-standard",
            sidebarExpanded ? "opacity-0" : "opacity-100"
          )}
        />
      </div>
      {/* Named for the view transition: the title cross-fades when the view changes (app.css). */}
      <div
        className="flex min-w-0 flex-1 items-center gap-2 [view-transition-name:app-title]"
        data-titlebar-title
      >
        {children}
      </div>
      <SaveFailedButton />
    </header>
  );
}

/** On a page while a Lichess game is on: the way back to the board (the clock keeps running there). */
export function LiveGameButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      className="ml-auto [-webkit-app-region:no-drag]"
      onClick={onClick}
    >
      <span
        className="size-1.5 rounded-full bg-danger-solid motion-safe:animate-pulse"
        aria-hidden="true"
      />
      Lichess game in progress
    </Button>
  );
}

/**
 * A game's last save failed: says so on every screen (with the latest error) until every such game
 * saves; click to retry them all.
 */
const SaveFailedButton = memo(function SaveFailedButton() {
  const error = useSaveStatusStore((state) => state.error);
  const retry = useSaveStatusStore((state) => state.retry);
  if (!error) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="ml-2 shrink-0 text-danger [-webkit-app-region:no-drag]"
          onClick={retry}
        >
          Not saved · Retry
        </Button>
      </TooltipTrigger>
      <TooltipContent>{error}</TooltipContent>
    </Tooltip>
  );
});

/** Back / Forward between screens (like a browser's), right of the sidebar toggle. */
const HistoryButtons = memo(function HistoryButtons({
  onBack,
  onForward,
  className
}: {
  onBack: () => void;
  onForward: () => void;
  className: string;
}) {
  const canGoBack = useHistoryStore(selectCanGoBack);
  const canGoForward = useHistoryStore(selectCanGoForward);
  const keys = historyShortcutLabels();
  return (
    <div className={cn("flex items-center gap-0.5", className)}>
      <IconButton
        label={`Back (${keys.back})`}
        icon={<ChevronLeft />}
        className={titlebarIconButton}
        disabled={!canGoBack}
        onClick={onBack}
      />
      <IconButton
        label={`Forward (${keys.forward})`}
        icon={<ChevronRight />}
        className={titlebarIconButton}
        disabled={!canGoForward}
        onClick={onForward}
      />
    </div>
  );
});

/** Titlebar title for page views (Play, Settings, …). */
export function PageTitle({ children }: { children: ReactNode }) {
  return <span className="truncate font-medium text-fg">{children}</span>;
}

/**
 * Titlebar for the game view: players (or the puzzle, or the mode name while both sides are
 * unnamed) · result · transient status … match actions (Offer draw, Resign; once the game ends,
 * Review game / Analyze / Next puzzle). Live analysis starts and stops with the Moves tab's switch;
 * Export PGN is on the Moves tab's bar.
 */
export const GameTitlebar = memo(function GameTitlebar({
  engines,
  showAnalysisError,
  onAnalyze,
  onReviewGame,
  onPlayAgain,
  onReviewEngineGame,
  onNextPuzzle,
  nextPuzzlePending,
  onReviewOpening,
  onReturnToRepertoire
}: {
  engines: readonly EngineConfig[] | undefined;
  /** Engine errors show here unless the Moves tab's engine (which shows them itself) is visible. */
  showAnalysisError: boolean;
  /** A finished engine game's Analyze (its post-game row); live analysis is the Moves tab's switch. */
  onAnalyze: () => void;
  /** A finished online game: open it in Game review / find another game. */
  onReviewGame: () => void;
  onPlayAgain: () => void;
  /** A finished engine game: Game review, its review started unless it has one. */
  onReviewEngineGame: () => void;
  /** A finished engine game played on from a puzzle: the set's next puzzle (null otherwise). */
  onNextPuzzle: (() => void) | null;
  nextPuzzlePending: boolean;
  /** A finished game played from a repertoire: its Opening review / the chapter it came from. */
  onReviewOpening: () => void;
  onReturnToRepertoire: () => void;
}) {
  // Only what the title shows: stepping through moves must not re-render the titlebar.
  const game = useGameStore(
    useShallow((state) => {
      const position = positionStatus(state.currentFen);
      return {
        mode: state.mode,
        source: state.source,
        analysisBoard: state.analysisBoard,
        headers: state.headers,
        engineSide: state.engineSide,
        lastError: state.lastError,
        matchFeedback: state.matchFeedback,
        outcomeResult: state.gameOutcome?.result ?? null,
        outcomeTermination: state.gameOutcome?.termination ?? null,
        positionResult: position.isEnd ? position.result : null,
        positionTermination: position.isCheckmate
          ? "checkmate"
          : position.isStalemate
            ? "stalemate"
            : null
      };
    })
  );
  const analysisError = useAnalysisStore((state) => state.error);
  // The Lichess game on the board (a string, so moves don't re-render the titlebar).
  const lichessLabel = useLichessStore((state) =>
    state.live ? lichessGameLabel(state.live.full) : null
  );
  const activeEngineId = useAnalysisStore((state) => state.activeEngineId);
  const activePuzzle = usePuzzleStore((state) => state.activePuzzle);
  const engine = engines?.find((item) => item.id === activeEngineId);
  // Maia goes by the game's name for it, with its rating ("Maia 1500").
  const engineName = engine && !isMaiaEngine(engine) ? engineDisplayName(engine.name) : null;

  const error = game.lastError || (showAnalysisError ? analysisError : null);
  const players = gamePlayerNames(game, engineName);
  const title =
    game.mode === "puzzle" && activePuzzle ? (
      <span className="truncate font-medium text-fg">Puzzle #{activePuzzle.id}</span>
    ) : players ? (
      <PlayersTitle white={players.white} black={players.black} />
    ) : (
      // Nothing more specific to show (a fresh board): the mode name keeps the titlebar from going blank.
      <span className="truncate font-medium text-fg">{gameModeLabel(game)}</span>
    );

  return (
    <WorkspaceTitlebar
      title={title}
      meta={game.mode === "online" ? lichessLabel : null}
      // How the game ended comes with the result that says it: the match's outcome, the final
      // position's, else the game's Termination tag.
      result={
        game.outcomeResult
          ? resultBadgeLabel(game.outcomeResult, game.outcomeTermination)
          : game.positionResult
            ? resultBadgeLabel(game.positionResult, game.positionTermination)
            : resultBadgeLabel(game.headers.result, game.headers.termination)
      }
      status={game.matchFeedback || error || null}
      statusIsError={!game.matchFeedback && Boolean(error)}
      actions={
        <>
          <MatchActions
            onReview={onReviewGame}
            onPlayAgain={onPlayAgain}
            postGame={{
              onReviewGame: onReviewEngineGame,
              onAnalyze,
              onNextPuzzle,
              nextPuzzlePending
            }}
          />
          <RepertoireHandoffActions
            onReviewOpening={onReviewOpening}
            onReturnToRepertoire={onReturnToRepertoire}
          />
        </>
      }
    />
  );
});

/**
 * Titlebar for Game review: players · result (with how the game ended, as on Analyze) … the saved
 * analyses, Analyze / Stop / Analyze again. Export PGN is on the review panel's tab bar.
 */
export const ReviewTitlebar = memo(function ReviewTitlebar({
  gameLoading,
  hasMoves,
  onAnalyze,
  onStop,
  onBackToInsights
}: {
  gameLoading: boolean;
  /** The game has main-line moves to review. */
  hasMoves: boolean;
  onAnalyze: () => void;
  onStop: () => void;
  /** Shown while the game Insights opened is reviewed. */
  onBackToInsights: () => void;
}) {
  const headers = useGameStore((state) => state.headers);
  const running = useReviewStore((state) => state.status === "running");
  const hasReview = useReviewStore((state) => Boolean(state.review));

  return (
    <WorkspaceTitlebar
      title={
        <PlayersTitle
          white={engineDisplayName(headers.white ?? "") || "White"}
          black={engineDisplayName(headers.black ?? "") || "Black"}
        />
      }
      result={resultBadgeLabel(headers.result, headers.termination)}
      actions={
        <>
          <BackToInsightsAction onBack={onBackToInsights} />
          <AnalysisSwitcher onAnalyzeAgain={gameLoading ? undefined : onAnalyze} />
          {running || hasMoves ? (
            <Button
              type="button"
              variant={running ? "outline" : "primary"}
              size="sm"
              disabled={!running && gameLoading}
              onClick={running ? onStop : onAnalyze}
            >
              {running || hasReview ? null : <Sparkles />}
              {running ? "Stop" : hasReview ? "Analyze again" : "Analyze"}
            </Button>
          ) : (
            // A disabled button gets no pointer events, so the tooltip hangs off a focusable wrapper.
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a disabled button can't take focus, so its wrapper does, to show why it's disabled
                  tabIndex={0}
                  className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Button type="button" variant="primary" size="sm" disabled>
                    <Sparkles />
                    Analyze
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">Add or import moves to review</TooltipContent>
            </Tooltip>
          )}
        </>
      }
    />
  );
});
