import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EngineConfig } from "@chaturanga/shared/types/engine";
import type { AppNavigation } from "../../app/app-navigation";
// Not a React hook (it calls none; see board-commands.ts): built here as the shell builds it.
import { useBoardCommands as boardCommands } from "../../app/board-commands";
import { runGameReview } from "../../app/useReviewRunner";
import { useBroadcastStore } from "../../stores/broadcast-store";
import { useGameStore } from "../../stores/game-store";
import { useReviewStore } from "../../stores/review-store";
import { offersCurrentGame } from "../game-review/game-review-picker";
import { chooseReviewSide } from "../game-review/review-side";
import { followBoard } from "./broadcast-follow";

/**
 * A followed broadcast game is watched, not reviewed: Choose a game never offers it, and neither a
 * review run nor Review the current game starts on its board. Each check has its control: the
 * same moves on a board of their own (as a library copy opens) are offered and reviewed.
 */

const reviewGame = vi.fn(async () => undefined);
vi.stubGlobal("window", { chaturanga: { engines: { reviewGame } } });

const ENGINE = {
  id: "sf",
  name: "Stockfish",
  isAvailable: true,
  isHumanPrediction: false
} as EngineConfig;

/**
 * A fresh board with a few main-line moves (each reset is a new board), reviewed as White: nothing
 * but the broadcast gate stands in a review's way.
 */
function boardWithMoves(): void {
  useGameStore.getState().reset();
  for (const uci of ["e2e4", "e7e5", "g1f3"]) useGameStore.getState().makeUciMove(uci);
  chooseReviewSide("white");
}

/** The board as the tournament page leaves it: its moves, followed. */
function followedBoard(): void {
  boardWithMoves();
  followBoard(
    {
      tourId: "Tour0001",
      tourName: "Knight Invitational",
      roundId: "Round001",
      roundName: "Round 1",
      gameId: "Game0001"
    },
    []
  );
}

function review(): Promise<void> {
  return runGameReview({
    engines: [ENGINE],
    settings: {
      defaultEngineId: "sf",
      reviewUseMaia: false,
      reviewSearchTimeMs: 1000,
      reviewPlayerColor: "white"
    },
    gameLoading: false,
    onEngineMissing: () => undefined,
    onSideNeeded: () => undefined
  });
}

/** The shell's navigation as the board commands use it; what they did is recorded. */
function navigation() {
  const setView = vi.fn();
  const commitCurrent = vi.fn();
  const nav = {
    latestNavigation: { current: 0 },
    navigate: vi.fn(),
    commitCurrent,
    record: vi.fn(),
    historyEntry: vi.fn(),
    stopEngineWork: vi.fn(),
    endBoardActivity: vi.fn(),
    clearPuzzleSession: vi.fn(),
    puzzleSession: { release: vi.fn() },
    setFocusMode: vi.fn(),
    showGame: vi.fn(),
    setView
  } as unknown as AppNavigation;
  const commands = boardCommands(nav, {
    engines: [ENGINE],
    setReviewTab: vi.fn(),
    setImportOpen: vi.fn(),
    setGameReviewPickerOpen: vi.fn(),
    startReview: vi.fn(async () => undefined)
  });
  return { commands, setView, commitCurrent };
}

describe("a followed broadcast game is watched, not reviewed", () => {
  beforeEach(() => {
    reviewGame.mockClear();
  });

  afterEach(() => {
    useBroadcastStore.setState({ games: {}, connections: {}, follow: null, cleared: null });
    useReviewStore.getState().reset();
    useGameStore.getState().reset();
  });

  it("is never offered as the current game in Choose a game, even with moves", () => {
    followedBoard();
    expect(offersCurrentGame(useGameStore.getState())).toBe(false);
    boardWithMoves();
    expect(offersCurrentGame(useGameStore.getState())).toBe(true);
  });

  it("starts no engine review on its board", async () => {
    followedBoard();
    await review();
    expect(reviewGame).not.toHaveBeenCalled();
    expect(useReviewStore.getState().reviewId).toBeNull();
    boardWithMoves();
    await review();
    expect(reviewGame).toHaveBeenCalledTimes(1);
  });

  it("doesn't open Game review for the current game on its board", async () => {
    followedBoard();
    const followed = navigation();
    await followed.commands.openSelectedGameReview("current");
    expect(followed.setView).not.toHaveBeenCalled();
    expect(followed.commitCurrent).not.toHaveBeenCalled();
    boardWithMoves();
    const own = navigation();
    await own.commands.openSelectedGameReview("current");
    expect(own.setView).toHaveBeenCalledWith("game-review", expect.any(Function));
  });
});
