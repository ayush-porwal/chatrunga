import type {
  CommentaryRequestContext,
  TelemetryRendererEvent,
  TelemetryStatus
} from "../types/telemetry";
import type {
  AddBookPageInput,
  BookEstimate,
  BookEstimateInput,
  BookPages,
  BookProgressEvent,
  BookSummary,
  CreateBookInput
} from "../types/books";
import type {
  GameLibraryFacets,
  GameListPage,
  GameListQuery,
  ImportedGame,
  ImportPgnInput,
  SavedGame,
  SaveGameInput
} from "../types/chess";
import type {
  AnalyseMoveForCommentaryInput,
  AnalysePositionsInput,
  AnalysePositionsResult,
  BroadcastMoveCommentary,
  CommentaryMoveAnalysis,
  CreateEngineInput,
  EngineBestMove,
  EngineConfig,
  EngineError,
  EngineInfo,
  EngineScore,
  EngineTestResult,
  GameReview,
  MaiaCurveInput,
  MaiaMoveProb,
  MaiaMovesInput,
  ProbeEvalInput,
  PuzzleExplanation,
  RatingPrediction,
  ReviewCompleted,
  ReviewFailed,
  ReviewGameInput,
  ReviewCommentary,
  ReviewMoveCompleted,
  ReviewProgress,
  StartLiveAnalysisInput,
  StartEngineGameInput,
  UpdateEngineInput
} from "../types/engine";
import type { PictureFile, SavePictureInput } from "../types/pictures";
import type { AppSettings } from "../types/settings";
import type {
  BroadcastAlert,
  BroadcastEvent,
  BroadcastListing,
  BroadcastStreamPlayer,
  BroadcastStreamPlacement,
  BroadcastRoundDetail,
  BroadcastStanding,
  BroadcastStream,
  BroadcastStreamer,
  BroadcastTopPage,
  BroadcastTourDetail
} from "../types/broadcast";
import type { PuzzleInsightPayload } from "../schemas/puzzle-insight";
import type { UpdateState } from "../types/updates";
import type {
  LichessAiChallengeInput,
  LichessChallenge,
  LichessChallengeInput,
  LichessEvent,
  LichessPlayingGame,
  LichessSeekInput,
  LichessStatus,
  LichessSyncResult
} from "../types/lichess";
import type {
  ChesscomConnectInput,
  ChesscomEvent,
  ChesscomStatus,
  ChesscomSyncResult
} from "../types/chesscom";
import type { ReviewInsightPayload } from "../schemas/review-insight";
import type {
  DatabaseDownloadProgress,
  InstalledDatabase,
  PuzzleOfTheDayInput,
  PuzzleSample,
  PuzzleSampleInput
} from "../types/database";
import type {
  GameDatabaseOffers,
  GameDatabaseProgress,
  GameDatabaseSearchInput,
  GameDatabaseSearchPage,
  InstalledGameDatabase
} from "../types/game-databases";
import type {
  GamePuzzle,
  GamePuzzleAttemptInput,
  GamePuzzleGameCount,
  GamePuzzleGenerationEvent,
  GamePuzzleList,
  GamePuzzleProgress,
  GamePuzzleQuery,
  GamePuzzleQueueStatus,
  GamePuzzleSettings,
  GamePuzzleSummary
} from "../types/game-puzzles";
// Study's explorer and the health check.
import type {
  ExplorerGames,
  ExplorerMaiaInput,
  ExplorerMaiaMoves,
  ExplorerPositionInput
} from "../types/repertoire-explorer";
import type {
  RepertoireHealthEvent,
  RepertoireHealthFlag,
  RepertoireHealthQueueStatus,
  RepertoireHealthSummary
} from "../types/repertoire-health";
import type {
  FailedPuzzle,
  PuzzleAttemptResult,
  PuzzleRatingPoint,
  PuzzleRatingSummary,
  PuzzleThemeStat,
  RecordPuzzleAttemptInput
} from "../types/puzzle-rating";

import type {
  AddFromGameInput,
  AddFromGamePreview,
  AddFromGameResult,
  ArchiveRepertoireInput,
  BackupImportPreview,
  AttemptResult,
  ChapterSaveResult,
  CompareGameInput,
  CreateRepertoireInput,
  DecisionSaveResult,
  DuplicateRepertoireInput,
  ExportBackupInput,
  ExportBackupResult,
  ExportInput,
  ExportResult,
  ImportCommitInput,
  ImportPreview,
  ImportProgressEvent,
  ImportResult,
  LinkGameInput,
  PracticeActionInput,
  PracticeActionResult,
  PracticeSessionSnapshot,
  PracticeSummary,
  PreviewBackupImportInput,
  PreviewImportInput,
  RecordAttemptInput,
  RemoveChapterInput,
  RemoveRepertoireInput,
  RepertoireChangedEvent,
  RepertoireChangeResult,
  RepertoireChapter,
  RepertoireComparison,
  RepertoireGameLink,
  PractisedElsewhereInput,
  RepertoireDecision,
  RepertoireDetail,
  RepertoireOccurrence,
  RepertoireDueSummary,
  RepertoireListFilters,
  RepertoireSummary,
  RestoreBackupInput,
  RestoreBackupResult,
  SaveChapterInput,
  SaveWorkspaceInput,
  StartPracticeInput,
  UpdateChaptersInput,
  UpdateChaptersResult,
  UpdateDecisionInput,
  UpdateRepertoireMetadataInput
} from "../types/repertoire";
import type { BookOpening, OpeningOfInput, PracticeOverview } from "../types/repertoire-practice";
// Repertoire Insights.
import type {
  InsightsComparerStatus,
  InsightsFilters,
  InsightsGamesPage,
  InsightsGamesQuery,
  InsightsReport,
  InsightsReportQuery,
  InsightsWeakSpotSummary
} from "../types/repertoire-insights";

export type Unsubscribe = () => void;

/** Electron `dialog.showOpenDialog` filter shape */
export type DialogFileFilter = { name: string; extensions: string[] };

export type OpenRouterConfigSummary = {
  model: string;
  /** The model that reads book pages (book import); the default when none was chosen. */
  bookOcrModel: string;
  /** The renderer can display configuration state, but never receives the key. */
  hasApiKey: boolean;
};

export type SetOpenRouterConfigInput = {
  model?: string;
  /** Blank or the default: follow the default. */
  bookOcrModel?: string;
  /** `undefined` keeps the current key; `null` removes it. */
  apiKey?: string | null;
};

export type GenerateCommentaryInput = {
  payloads: ReviewInsightPayload[];
  /** Usage analytics correlation (which review, and whether Retry asked); optional. */
  context?: CommentaryRequestContext;
  /** Cancels it through `commentary.cancelGenerate` (the user moved on); optional. */
  requestId?: string;
};

export type GenerateCommentaryResult = {
  commentary: ReviewCommentary[];
  error: string | null;
  /** It was cancelled before an answer was accepted. */
  cancelled?: boolean;
};

export type ExplainPuzzleInput = {
  /** Cancels it through `commentary.cancelPuzzleExplanation`. */
  requestId: string;
  payload: PuzzleInsightPayload;
};

export type ExplainPuzzleResult = {
  explanation: PuzzleExplanation | null;
  /** A safe, user-facing reason when there is no explanation (null when it was cancelled). */
  error: string | null;
  cancelled?: boolean;
};

export type ExplainBroadcastMoveInput = {
  /** Cancels it through `commentary.cancelBroadcastMove`. */
  requestId: string;
  /** The move's facts in the commentator's voice (the same payload Game review's coach gets). */
  payload: ReviewInsightPayload;
  /** The move on the board: its engine searches go before other comments'. */
  focus?: boolean;
};

export type ExplainBroadcastMoveResult = {
  commentary: BroadcastMoveCommentary | null;
  /** A safe, user-facing reason when there is no commentary (null when it was cancelled). */
  error: string | null;
  cancelled?: boolean;
};

/**
 * Window translucency ("glass"): macOS vibrancy behind the sidebar and titlebar. The renderer
 * mirrors `active` as the `glass` class on <html>, which makes the chrome surfaces translucent.
 */
export type WindowGlassState = {
  /** The platform can show it (macOS). */
  supported: boolean;
  /** Always on (there's no setting any more); kept for the state's shape. */
  enabled: boolean;
  /** macOS System Settings → Accessibility → Display → Reduce transparency is on. */
  reducedTransparency: boolean;
  /** Vibrancy is on right now: supported, enabled and not reduced. */
  active: boolean;
};

/**
 * Your picture (main/profile-picture), as every "You" shows it: the photo chosen in Settings, else
 * the connected Chess.com account's picture, else the connected Lichess account's flair. `src` is
 * the app's own copy (a `chaturanga-image:` URL); both null when there is none (the side's colour
 * shows instead).
 */
export type YourPicture = {
  src: string | null;
  source: "upload" | "chesscom" | "lichess" | null;
  /** Your photo's original is kept: it can be cropped again (Adjust). */
  adjustable: boolean;
};

/** `process.platform`, spelled out so the renderer (which has no Node types) can use it. */
export type Platform =
  | "aix"
  | "android"
  | "darwin"
  | "freebsd"
  | "haiku"
  | "linux"
  | "openbsd"
  | "sunos"
  | "win32"
  | "cygwin"
  | "netbsd";

export type ChaturangaApi = {
  environment: {
    isElectron: true;
    platform: Platform;
  };
  system: {
    /**
     * Total time the computer slept that a monotonic clock didn't count (synchronous; match
     * clocks add it, see clockNow).
     */
    timeAsleepMs(): number;
    /** The computer woke up (the time asleep changed). */
    onResumed(callback: () => void): Unsubscribe;
    /** This machine's memory in MB (Settings → Engines notes when engines' hash would crowd it). */
    totalMemoryMb(): Promise<number>;
    /**
     * The logical cores main works engines' Threads out from (Node's availableParallelism, which
     * a CPU affinity mask can make fewer than the renderer's count).
     */
    logicalCores(): Promise<number>;
  };
  appearance: {
    /** Current glass state (synchronous: read before the first render so the first frame is right). */
    getGlass(): WindowGlassState;
    /** Page zoom factor (Cmd +/−; persisted per origin by Chromium). 1 = 100%. */
    getZoomFactor(): number;
    /** Fired when the setting or the system Reduce transparency preference changes. */
    onGlassChanged(callback: (state: WindowGlassState) => void): Unsubscribe;
    /**
     * The window entered (true) or left (false) full screen. On macOS the traffic lights then move
     * to the menu bar that slides in, so the titlebar stops reserving room for them.
     */
    onFullScreenChanged(callback: (fullScreen: boolean) => void): Unsubscribe;
    /** Whether the window is full screen now (read on mount; changes come by onFullScreenChanged). */
    isFullScreen(): Promise<boolean>;
    /** The first frame with real content has been committed: the main process may show the window. */
    rendererReady(): void;
  };
  engines: {
    list(): Promise<EngineConfig[]>;
    create(input: CreateEngineInput): Promise<EngineConfig>;
    update(id: string, patch: UpdateEngineInput): Promise<EngineConfig>;
    remove(id: string): Promise<void>;
    test(idOrInput: string | CreateEngineInput): Promise<EngineTestResult>;
    startGame(input: StartEngineGameInput): Promise<void>;
    startAnalysis(input: StartLiveAnalysisInput): Promise<void>;
    probeEval(input: ProbeEvalInput): Promise<EngineScore | null>;
    reviewGame(input: ReviewGameInput): Promise<GameReview>;
    cancelReview(reviewId: string): Promise<void>;
    /** Engine lines for a few single positions; `cancelReview(requestId)` stops it. */
    analysePositions(input: AnalysePositionsInput): Promise<AnalysePositionsResult>;
    /**
     * A move analysed in depth for its AI commentary, with the engines and search bound of
     * Settings → AI (kept for the session, so asking again is instant); `cancelReview(requestId)`
     * stops it.
     */
    analyseMoveForCommentary(input: AnalyseMoveForCommentaryInput): Promise<CommentaryMoveAnalysis>;
    /**
     * Maia 3's prediction for a move of a saved Maia 3 analysis at every rating 600–2600 (21
     * entries, ascending by rating), computed on first request and saved into the move's
     * `humanPredictions`. Rejects when Maia 3 isn't installed, the analysis isn't saved (yet) or
     * wasn't made with Maia 3, or it has no such move.
     */
    maiaCurve(input: MaiaCurveInput): Promise<RatingPrediction[]>;
    /**
     * Maia 3's likeliest moves in a position (live analysis's Maia tab), at most eight, likeliest
     * first. Rejects when Maia 3 isn't installed or can't run.
     */
    maiaMoves(input: MaiaMovesInput): Promise<MaiaMoveProb[]>;
    /** Ends `searchId`'s search if it is still its engine's latest; without one, every search. */
    stop(searchId?: string): Promise<void>;
    /** Shuts an engine's process down (its tab closed in live analysis). */
    close(engineId: string): Promise<void>;
  };
  games: {
    /** One page of the library, newest first (filtered and searched in the database). */
    listPage(query: GameListQuery): Promise<GameListPage>;
    /** Which filters the library has games for, leaving out `excludeId`. */
    facets(excludeId: string | null): Promise<GameLibraryFacets>;
    get(id: string): Promise<SavedGame>;
    /**
     * The newest saved engine game still in progress (Play's In progress card): no result, at least
     * one main-line move, not a puzzle played on. Null when there is none.
     */
    latestUnfinishedEngineGame(): Promise<SavedGame | null>;
    /** One saved analysis of a game (null when it's gone), to show instead of the newest. */
    getReview(gameId: string, reviewId: string): Promise<GameReview | null>;
    /** Deletes one saved analysis of a game (with its AI commentary); the game stays. */
    removeReview(gameId: string, reviewId: string): Promise<void>;
    /** Deletes every saved analysis of a game; the game stays. */
    removeReviews(gameId: string): Promise<void>;
    save(input: SaveGameInput): Promise<SavedGame>;
    remove(id: string): Promise<void>;
    importPgn(input: ImportPgnInput): Promise<ImportedGame>;
    /**
     * Registers a pending-save flush (the game autosave, a repertoire chapter draft). The window
     * runs every registered one before it closes (quit, or the close button) and waits for them —
     * a bounded time — so the last edits are stored. Each resolves with whether its edits are saved
     * (any false: closing asks first).
     */
    onFlushRequest(handler: () => Promise<boolean>): Unsubscribe;
  };
  databases: {
    list(): Promise<InstalledDatabase[]>;
    download(sourceId: string): Promise<InstalledDatabase>;
    samplePuzzle(input: PuzzleSampleInput): Promise<PuzzleSample>;
    /**
     * One puzzle for the day from the installed puzzle databases (the Lichess set first), the same
     * for every call with that date; null when no puzzle database is installed. Local only.
     */
    puzzleOfTheDay(input: PuzzleOfTheDayInput): Promise<PuzzleSample | null>;
    remove(id: string): Promise<void>;
    /** Stops a running download (its partial file stays, so downloading again resumes). */
    cancelDownload(sourceId: string): Promise<void>;
    /** The latest progress of every running download. */
    activeDownloads(): Promise<DatabaseDownloadProgress[]>;
  };
  /**
   * Game databases (types/game-databases.ts): installed from the catalogue or a monthly source,
   * searchable, and read by the commentary's opening statistics.
   */
  gameDatabases: {
    /** The databases on disk (local only, quick). */
    installed(): Promise<InstalledGameDatabase[]>;
    /** What the sources offer now (online; `refresh` reads them again instead of a recent copy). */
    offers(refresh?: boolean): Promise<GameDatabaseOffers>;
    /** Installs or updates one (progress on `onGameDatabaseProgress`); null when it was stopped. */
    install(id: string): Promise<InstalledGameDatabase | null>;
    /** Stops an install; what it downloaded or imported stays for the next try. */
    cancel(id: string): Promise<void>;
    remove(id: string): Promise<void>;
    /** The latest progress of every running install. */
    active(): Promise<GameDatabaseProgress[]>;
    search(input: GameDatabaseSearchInput): Promise<GameDatabaseSearchPage>;
    /** One game as PGN. */
    gamePgn(id: string, gameId: number): Promise<string>;
  };
  /** The local puzzle rating: first tries at Lichess puzzles rate the solver (types/puzzle-rating.ts). */
  puzzles: {
    /** Stores a decided attempt (rating it when it counts); the same attempt again changes nothing. */
    recordAttempt(input: RecordPuzzleAttemptInput): Promise<PuzzleAttemptResult>;
    ratingSummary(): Promise<PuzzleRatingSummary>;
    /** The rating after each of the latest rated attempts, oldest first. */
    ratingHistory(limit?: number): Promise<PuzzleRatingPoint[]>;
    themeStats(limit?: number): Promise<PuzzleThemeStat[]>;
    /** Puzzles whose latest try failed (of one database source, or all), most recent first. */
    failedPuzzles(sourceId: string | null, limit?: number): Promise<FailedPuzzle[]>;
  };
  /**
   * Puzzles from the user's own games (main/game-puzzles, types/game-puzzles.ts): a background
   * queue finds them, Puzzles trains them as the "From my games" set. Attempts never touch the
   * puzzle rating.
   */
  gamePuzzles: {
    /** The "My games" card: games per source, processed, puzzles found and due. */
    summary(): Promise<GamePuzzleSummary>;
    /** How many games `settings` would queue (the dialog shows it before starting). */
    countGames(settings: GamePuzzleSettings): Promise<GamePuzzleGameCount>;
    /** Queues the matching games (newest first) and remembers `settings` as the last used. */
    start(settings: GamePuzzleSettings): Promise<GamePuzzleQueueStatus>;
    /** Stops after the current search; the paused state survives a restart. */
    pause(): Promise<GamePuzzleQueueStatus>;
    resume(): Promise<GamePuzzleQueueStatus>;
    /** Empties the queue (the game being processed is dropped; puzzles already found stay). */
    cancel(): Promise<GamePuzzleQueueStatus>;
    status(): Promise<GamePuzzleQueueStatus>;
    /** The "From my games" set in queue order, filtered. */
    list(query: GamePuzzleQuery): Promise<GamePuzzleList>;
    /** The set's next puzzle (leaving out `excludeIds`); null when none is left. */
    next(query: GamePuzzleQuery): Promise<GamePuzzle | null>;
    /** Schedules the puzzle after a finished attempt and returns its new progress. */
    recordAttempt(input: GamePuzzleAttemptInput): Promise<GamePuzzleProgress>;
    /** The dialog's last-used settings (the defaults when it was never used). */
    lastSettings(): Promise<GamePuzzleSettings>;
    /** Every change of the queue: progress, pause / resume, and each game it finishes. */
    onGenerationProgress(callback: (event: GamePuzzleGenerationEvent) => void): Unsubscribe;
  };
  /**
   * Study's explorer and the repertoire health check (main/repertoire-explorer,
   * docs/repertoire-games-and-practice.md §6): the user's games and Maia 3 at a position, and the
   * health queue with its flags.
   */
  repertoireExplorer: {
    /** The moves of the user's games at a position, under the Insights filters. */
    games(input: ExplorerPositionInput): Promise<ExplorerGames>;
    /** Maia 3's likely moves at a position (`installed: false` without the model). */
    maiaMoves(input: ExplorerMaiaInput): Promise<ExplorerMaiaMoves>;
    /** A repertoire's latest health flags, at positions it still has. */
    healthFlags(repertoireId: string): Promise<RepertoireHealthFlag[]>;
    /** Insights' Repertoire health card: each repertoire's flag counts and last check. */
    healthSummaries(): Promise<RepertoireHealthSummary[]>;
    healthStatus(): Promise<RepertoireHealthQueueStatus>;
    /** Run check: the no-answer flags now, the engine pass queued (a paused queue resumes). */
    checkHealth(repertoireIds: string[]): Promise<RepertoireHealthQueueStatus>;
    /** Stops after the current search; the paused state survives a restart. */
    pauseHealth(): Promise<RepertoireHealthQueueStatus>;
    resumeHealth(): Promise<RepertoireHealthQueueStatus>;
    /** Empties the queue (flags already found stay). */
    cancelHealth(): Promise<RepertoireHealthQueueStatus>;
    /** Every change of the queue, and each repertoire whose flags were rewritten. */
    onHealthProgress(callback: (event: RepertoireHealthEvent) => void): Unsubscribe;
  };
  /**
   * Repertoire Insights (main/repertoire-insights, docs/repertoire-games-and-practice.md §5): the
   * user's games compared with their repertoires in the background, under the saved filters.
   */
  repertoireInsights: {
    /** The report, with score by line at `lineMove`. */
    report(query: InsightsReportQuery): Promise<InsightsReport>;
    /** A page of the games list (newest first). */
    games(query: InsightsGamesQuery): Promise<InsightsGamesPage>;
    filters(): Promise<InsightsFilters>;
    /** Saves the filters (the report, weak-spots practice and the Study explorer use them). */
    setFilters(filters: InsightsFilters): Promise<InsightsFilters>;
    status(): Promise<InsightsComparerStatus>;
    /** The Practice tab's banner: forgotten positions under the filters. */
    weakSpots(): Promise<InsightsWeakSpotSummary>;
    /** The comparer's progress through a pass (and its end). */
    onProgress(callback: (status: InsightsComparerStatus) => void): Unsubscribe;
  };
  files: {
    openPgnFile(): Promise<{ path: string; contents: string } | null>;
    savePgnFile(defaultName: string, contents: string): Promise<string | null>;
    selectExecutable(): Promise<string | null>;
    selectOpenFile(filters?: DialogFileFilter[]): Promise<string | null>;
  };
  settings: {
    getAll(): Promise<AppSettings>;
    set(key: keyof AppSettings, value: unknown): Promise<void>;
    /** Several settings in one write (stored together, or not at all). */
    patch(patch: Partial<AppSettings>): Promise<void>;
  };
  commentary: {
    getOpenRouterConfig(): Promise<OpenRouterConfigSummary>;
    setOpenRouterConfig(input: SetOpenRouterConfigInput): Promise<OpenRouterConfigSummary>;
    generate(input: GenerateCommentaryInput): Promise<GenerateCommentaryResult>;
    cancelGenerate(requestId: string): Promise<void>;
    /** Explains a finished puzzle (one grounded answer; never saved). */
    explainPuzzle(input: ExplainPuzzleInput): Promise<ExplainPuzzleResult>;
    cancelPuzzleExplanation(requestId: string): Promise<void>;
    /** Commentates one move of a followed broadcast game (one grounded answer; never saved). */
    explainBroadcastMove(input: ExplainBroadcastMoveInput): Promise<ExplainBroadcastMoveResult>;
    cancelBroadcastMove(requestId: string): Promise<void>;
  };
  /** Optional usage analytics (docs/telemetry.md); the renderer only reports a few interactions. */
  telemetry: {
    status(): Promise<TelemetryStatus>;
    /**
     * Fire-and-forget: main validates and may ignore it (a repeat). Resolves whether collection is
     * on, so the renderer doesn't spend its throttles on reports nobody records.
     */
    track(event: TelemetryRendererEvent): Promise<boolean>;
  };
  events: {
    onEngineInfo(callback: (info: EngineInfo) => void): Unsubscribe;
    onEngineBestMove(callback: (move: EngineBestMove) => void): Unsubscribe;
    onEngineError(callback: (error: EngineError) => void): Unsubscribe;
    onReviewProgress(callback: (progress: ReviewProgress) => void): Unsubscribe;
    onReviewMoveCompleted(callback: (event: ReviewMoveCompleted) => void): Unsubscribe;
    onReviewCompleted(callback: (event: ReviewCompleted) => void): Unsubscribe;
    onReviewFailed(callback: (event: ReviewFailed) => void): Unsubscribe;
    onDatabaseDownloadProgress(callback: (progress: DatabaseDownloadProgress) => void): Unsubscribe;
    onGameDatabaseProgress(callback: (progress: GameDatabaseProgress) => void): Unsubscribe;
    /** Every change of the in-app update state (checks, progress, errors, settings). */
    onUpdateState(callback: (state: UpdateState) => void): Unsubscribe;
    /** Lichess account, seek, challenge, game and import events (main/lichess). */
    onLichessEvent(callback: (event: LichessEvent) => void): Unsubscribe;
    /** Live games of the watched broadcast rounds (main/broadcasts). */
    onBroadcastEvent(callback: (event: BroadcastEvent) => void): Unsubscribe;
    /** The broadcast stream player's changes (started, popped out, failed, closed). */
    onBroadcastPlayer(callback: (player: BroadcastStreamPlayer) => void): Unsubscribe;
    /** Chess.com account and import events (main/chesscom). */
    onChesscomEvent(callback: (event: ChesscomEvent) => void): Unsubscribe;
    /** Settings the main process changed itself (the accounts' ratings sync): read them again. */
    onSettingsChanged(callback: (keys: (keyof AppSettings)[]) => void): Unsubscribe;
  };

  /**
   * Lichess account, play and game import (main/lichess). The token never crosses IPC. Actions
   * reject with a readable message when Lichess refuses them (rate limit, not your turn, …).
   */
  lichess: {
    status(): Promise<LichessStatus>;
    /** Opens lichess.org in the browser to sign in; resolves once approved, cancelled or timed out. */
    connect(): Promise<LichessStatus>;
    cancelConnect(): Promise<void>;
    /** Revokes the token on lichess.org and forgets it; optionally deletes the imported games. */
    disconnect(options: { removeGames: boolean }): Promise<LichessStatus>;
    /** Imports new finished games (the last year on the first import); progress arrives as `sync` events. */
    syncGames(): Promise<LichessSyncResult>;
    /** Starts a lobby seek; pairing arrives as a `gameStart` event. Replaces a running seek. */
    seek(input: LichessSeekInput): Promise<void>;
    cancelSeek(): Promise<void>;
    challenge(input: LichessChallengeInput): Promise<LichessChallenge>;
    challengeAi(input: LichessAiChallengeInput): Promise<{ gameId: string }>;
    acceptChallenge(challengeId: string): Promise<void>;
    declineChallenge(challengeId: string): Promise<void>;
    cancelChallenge(challengeId: string): Promise<void>;
    /** Challenges waiting for an answer (incoming and your own), e.g. after a restart. */
    challenges(): Promise<LichessChallenge[]>;
    /** Ids of your games in progress (to resume one after a restart). */
    ongoingGames(): Promise<string[]>;
    /** Your games in progress with their positions (Play's In progress card). */
    playing(): Promise<LichessPlayingGame[]>;
    /** Streams a game (`gameFull`, then `gameState` events) until it ends or `unwatchGame`. */
    watchGame(gameId: string): Promise<void>;
    unwatchGame(gameId: string): Promise<void>;
    move(gameId: string, uci: string): Promise<void>;
    resign(gameId: string): Promise<void>;
    abort(gameId: string): Promise<void>;
    /** Offers a draw, or accepts the opponent's offer. */
    offerDraw(gameId: string): Promise<void>;
    declineDraw(gameId: string): Promise<void>;
  };

  /**
   * Lichess broadcasts of over-the-board events (main/broadcasts). Public data: no account needed.
   * Requests reject with a readable message when Lichess refuses them (rate limit, not found, …).
   */
  broadcasts: {
    /** Tournaments in progress, and a page of finished ones (`page` 1 also has the active ones). */
    top(page?: number): Promise<BroadcastTopPage>;
    /** Tournaments whose name matches `query`. */
    search(query: string): Promise<BroadcastListing[]>;
    tournament(tourId: string): Promise<BroadcastTourDetail>;
    /** A round with every board as it stands now. */
    round(roundId: string): Promise<BroadcastRoundDetail>;
    /** The tournament's standings. */
    players(tourId: string): Promise<BroadcastStanding[]>;
    /**
     * Streams a round's games (`game` events: every game once, then each change) until its last
     * watcher calls `unwatchRound`; its stream's trouble arrives as `connection` events.
     */
    watchRound(roundId: string): Promise<void>;
    unwatchRound(roundId: string): Promise<void>;
    /**
     * A desktop notification about a game you asked to hear about (it ended); clicking it brings
     * the app to the front. Nothing where the system has no notifications.
     */
    notify(alert: BroadcastAlert): Promise<void>;
    /** The Lichess streamers live now (kept a minute or two: Lichess limits anonymous requests). */
    liveStreamers(): Promise<BroadcastStreamer[]>;
    /**
     * Plays `stream` in the panel (replacing one already playing), hidden until `placeStream` gives
     * it an area. Changes arrive as `onBroadcastPlayer` events.
     */
    playStream(stream: BroadcastStream): Promise<void>;
    placeStream(placement: BroadcastStreamPlacement): Promise<void>;
    /** Moves the playing stream into a small window kept above the others. */
    popOutStream(): Promise<void>;
    /**
     * Moves the popped-out stream back into the panel, still playing (closing its window does the
     * same); it stops when no panel places it soon after.
     */
    dockStream(): Promise<void>;
    closeStream(): Promise<void>;
    /** Opens the stream's page (YouTube or Twitch) in the browser. */
    openStreamPage(stream: BroadcastStream): Promise<void>;
  };

  /**
   * Chess.com account and game import (main/chesscom). Chess.com's API is public and read-only:
   * the account is a username (no password), and its games can't be played from the app. Actions
   * reject with a readable message when chess.com refuses them (no such player, rate limit, …).
   */
  chesscom: {
    status(): Promise<ChesscomStatus>;
    /** Looks the username up on chess.com and saves it; the first import then starts on its own. */
    connect(input: ChesscomConnectInput): Promise<ChesscomStatus>;
    /** Forgets the account; optionally deletes its imported games. Nothing changes on chess.com. */
    disconnect(options: { removeGames: boolean }): Promise<ChesscomStatus>;
    /** Imports new finished games; progress arrives as `sync` events. */
    syncGames(): Promise<ChesscomSyncResult>;
  };

  /** Your picture (see YourPicture). */
  profile: {
    picture(): Promise<YourPicture>;
    /**
     * Opens a picture file dialog: the chosen file's bytes, to crop (null when cancelled). Rejects
     * when the file can't be used (not a PNG, JPG, WebP or GIF, or over 5 MB).
     */
    openPicture(): Promise<PictureFile | null>;
    /** Your photo's original and its crop, to crop again; null when none is kept. */
    originalPicture(): Promise<PictureFile | null>;
    /** The cropped square becomes your picture, its original kept beside it for Adjust. */
    savePicture(input: SavePictureInput): Promise<YourPicture>;
    /** Forgets the chosen photo: an account's picture, if any, shows again. */
    removePicture(): Promise<YourPicture>;
    /** Your picture changed (chosen, removed, or an account's picture came or went). */
    onPictureChanged(callback: () => void): Unsubscribe;
  };

  /**
   * Chess book import (main/books, types/books.ts). The renderer renders the PDF's pages and sends
   * them (`create`, then `addPage` for each, then `start`); main reads them with OpenRouter (the
   * key never crosses IPC) and writes a repertoire named after the book. Failures reject with a
   * message to show.
   */
  books: {
    /** Expected cost and time for a book of `pageCount` pages with the models in Settings. */
    estimate(input: BookEstimateInput): Promise<BookEstimate>;
    /** A new book waiting for its pages, or the unfinished import of the same PDF. */
    create(input: CreateBookInput): Promise<BookSummary>;
    /** Stores one rendered page (WebP, PNG or JPEG); the book is `ready` once all are in. */
    addPage(input: AddBookPageInput): Promise<BookSummary>;
    /** Starts reading a `ready` book; progress follows on `onProgress`. */
    start(bookId: string): Promise<BookSummary>;
    /** Continues a paused or failed import where it stopped (nothing read is paid for again). */
    resume(bookId: string): Promise<BookSummary>;
    /** Stops a running import (it pauses); resolves once it has stopped. */
    cancel(bookId: string): Promise<BookSummary>;
    get(bookId: string): Promise<BookSummary | null>;
    /** Every book, newest first. */
    list(): Promise<BookSummary[]>;
    /** Deletes a book and its page images (its repertoire stays). */
    remove(bookId: string): Promise<void>;
    /** The book pages behind a repertoire imported from a book; null for any other. */
    getPages(repertoireId: string): Promise<BookPages | null>;
    onProgress(callback: (event: BookProgressEvent) => void): Unsubscribe;
  };

  /**
   * Repertoires (main/repertoire): study chapters, repertoire-wide decisions, and practice graded
   * by the main process. Mutations carrying `expectedRevision` reject when the repertoire changed
   * since the caller's draft. Practice calls submit moves/actions, never a success flag.
   */
  repertoires: {
    list(filters?: RepertoireListFilters): Promise<RepertoireSummary[]>;
    get(id: string): Promise<RepertoireDetail>;
    /** One chapter's full content (tree, node metadata, headers); details carry only summaries. */
    getChapter(input: { repertoireId: string; chapterId: string }): Promise<RepertoireChapter>;
    /** The stored decision at a position, or null when the repertoire has none there yet. */
    getDecision(input: {
      repertoireId: string;
      positionKey: string;
    }): Promise<RepertoireDecision | null>;
    /**
     * The moves the repertoire's other chapters practise at positions of a chapter (by position
     * key; empty where none does), for "Include in practice".
     */
    getPractisedElsewhere(input: PractisedElsewhereInput): Promise<Record<string, string[]>>;
    /** Position keys of the repertoire's paused decisions (left out of practice everywhere). */
    getPausedKeys(id: string): Promise<string[]>;
    /** Every chapter/node reaching a position (transpositions), in chapter then ply order. */
    getOccurrences(input: {
      repertoireId: string;
      positionKey: string;
    }): Promise<RepertoireOccurrence[]>;
    /** A finished game's mainline against one repertoire (§6.3); local, no engine needed. */
    compareGame(input: CompareGameInput): Promise<RepertoireComparison>;
    /** What adding part of a game would change (§6.2); nothing is written. */
    previewAddFromGame(input: AddFromGameInput): Promise<AddFromGamePreview>;
    /** Copies the selected material into a chapter with the confirmed policy and records provenance. */
    addFromGame(input: AddFromGameInput): Promise<AddFromGameResult>;
    /** Provenance links of a repertoire, optionally one chapter's. */
    listGameLinks(input: {
      repertoireId: string;
      chapterId?: string;
    }): Promise<RepertoireGameLink[]>;
    removeGameLink(input: { repertoireId: string; linkId: string }): Promise<void>;
    /** Attaches a library game to a repertoire/chapter (model game, or one played from it); idempotent per (repertoire, game, kind). */
    linkGame(input: LinkGameInput): Promise<RepertoireGameLink>;
    /** Writes a versioned native backup through the save dialog (§10); never takes a path from the renderer. */
    exportBackup(input: ExportBackupInput): Promise<ExportBackupResult>;
    /** Validates a backup and shows what restoring would do; null when the open dialog was cancelled. */
    previewBackupImport(input: PreviewBackupImportInput): Promise<BackupImportPreview | null>;
    restoreBackup(input: RestoreBackupInput): Promise<RestoreBackupResult>;
    /** Recomputes a pending backup preview's revisions and diffs against the library now. */
    refreshBackupPreview(jobId: string): Promise<BackupImportPreview>;
    cancelBackupImport(jobId: string): Promise<void>;
    create(input: CreateRepertoireInput): Promise<RepertoireDetail>;
    updateMetadata(input: UpdateRepertoireMetadataInput): Promise<RepertoireDetail>;
    /** Saves one chapter and reconciles decisions/index/progress in the same transaction. */
    saveChapter(input: SaveChapterInput): Promise<ChapterSaveResult>;
    updateDecision(input: UpdateDecisionInput): Promise<DecisionSaveResult>;
    removeChapter(input: RemoveChapterInput): Promise<RepertoireChangeResult>;
    /** Sets enabled and/or kind on several chapters in one transaction (bulk chapter actions). */
    updateChapters(input: UpdateChaptersInput): Promise<UpdateChaptersResult>;
    /** Copies content and decisions; progress starts fresh. */
    duplicate(input: DuplicateRepertoireInput): Promise<RepertoireDetail>;
    /** Reversible: archived repertoires contribute no due cards. */
    archive(input: ArchiveRepertoireInput): Promise<RepertoireChangeResult>;
    remove(input: RemoveRepertoireInput): Promise<void>;
    /** Parses every game of the PGN (pasted text, or a file the user picked) into a pending job. */
    previewImport(input: PreviewImportInput): Promise<ImportPreview>;
    /** Commits the selected games of a previewed job as chapters, atomically. */
    commitImport(input: ImportCommitInput): Promise<ImportResult>;
    cancelImport(jobId: string): Promise<void>;
    /** Multi-game PGN; the main process offers a save dialog and also returns the text. */
    export(input: ExportInput): Promise<ExportResult>;
    startPractice(input: StartPracticeInput): Promise<PracticeSessionSnapshot>;
    resumePractice(sessionId: string): Promise<PracticeSessionSnapshot>;
    /** Hint, reveal or skip; persisted before the result is shown. */
    recordPracticeAction(input: PracticeActionInput): Promise<PracticeActionResult>;
    /** A submitted move; deduplicated by `attemptId`. */
    recordAttempt(input: RecordAttemptInput): Promise<AttemptResult>;
    endPractice(sessionId: string): Promise<PracticeSummary>;
    saveWorkspace(input: SaveWorkspaceInput): Promise<void>;
    /** Due decisions across active repertoires, and where to continue studying (Home card). */
    getDueSummary(): Promise<RepertoireDueSummary>;
    /* Practice home (docs/repertoire-games-and-practice.md §2, §4). */
    /** The opening the bundled book names at the deepest position of a line; null: none. */
    openingOf(input: OpeningOfInput): Promise<BookOpening | null>;
    /** Every named opening of the bundled book, by name (Opening fields' suggestions). */
    bookOpenings(): Promise<BookOpening[]>;
    /** The Practice tab's numbers: each active repertoire's standing and today's new positions. */
    practiceOverview(): Promise<PracticeOverview>;
    onChanged(callback: (event: RepertoireChangedEvent) => void): Unsubscribe;
    /** Progress of `previewImport` jobs; the preview itself still resolves with the result. */
    onImportProgress(callback: (event: ImportProgressEvent) => void): Unsubscribe;
  };

  /** In-app updates of Chaturanga itself (main/updater.ts). */
  updates: {
    getState(): Promise<UpdateState>;
    /** Checks now (no-op while a check or download runs, or an update waits for a restart). */
    check(): Promise<UpdateState>;
    /** Downloads the available update (automatic-update builds with background downloads off). */
    download(): Promise<UpdateState>;
    /** Restarts into the downloaded update. False when none is ready. */
    install(): Promise<boolean>;
    /** Manual-download builds: opens the installer (or release page) in the browser. */
    openDownload(): Promise<boolean>;
  };

  /** Asset manager bridge — engine, Lc0 network + Maia 3 model downloads (main/engine/asset-manager.ts). */
  assets: {
    /** Installs the latest release of one asset. */
    download(assetId: EngineAssetId): Promise<EngineAssetActionResult>;
    /** Installs every asset that is missing and downloadable on this platform. */
    downloadAll(): Promise<EngineAssetDownloadSummary>;
    remove(assetId: EngineAssetId): Promise<void>;
    /** The user's own file for an asset (`lc0-network` must be a `.pb` / `.pb.gz` network). */
    setCustomPath(assetId: EngineAssetId, customPath: string): Promise<void>;
    /**
     * Installed state plus the latest upstream version and download size per asset. Makes no
     * network request unless `refresh` is set (then GitHub is asked, at most once a minute).
     */
    status(options?: { refresh?: boolean }): Promise<EngineAssetStatusMap>;
    /** Explicit "Check for updates": refreshes the latest GitHub releases and returns the status. */
    checkForUpdates(): Promise<EngineAssetStatusMap>;
    /** Replaces an installed asset with the latest release (user-triggered; never automatic). */
    update(assetId: EngineAssetId): Promise<EngineAssetActionResult>;
  };

  /** Per-asset download / verify / install / ready / error steps of a running install. */
  onAssetProgress(callback: (event: AssetProgressEvent) => void): Unsubscribe;
  /**
   * Fired when asset status may have changed without a progress event: the background release
   * check at startup finished, a check for updates ran, or an asset was installed/removed.
   * Re-read `assets.status()`.
   */
  onAssetStatusChanged(callback: () => void): Unsubscribe;
  /**
   * The engine list changed in the main process (assets installed/removed, startup registry
   * sync). Re-fetch `engines.list()`.
   */
  onEnginesChanged(callback: () => void): Unsubscribe;
};

export type EngineAssetId =
  | "stockfish"
  | "lc0"
  /** The network the "Lc0 (managed)" engine plays with (downloaded, or the user's own file). */
  | "lc0-network"
  /** Maia 3's ONNX model, run in a hidden host window (engine/maia3.ts). */
  | "maia3";

export type EngineAssetActionResult = { ok: true } | { ok: false; error: string };

export type EngineAssetDownloadSummary = {
  succeeded: EngineAssetId[];
  failed: { id: EngineAssetId; reason: string }[];
};

/** One entry of `assets.status()`. */
export type EngineAssetStatus = {
  id: EngineAssetId;
  /** "custom": the user pointed the asset at their own file. */
  state: "missing" | "installed" | "custom";
  installedPath: string | null;
  customPath: string | null;
  /** Bytes on disk (0 when missing). */
  sizeBytes: number;
  installedAt: string | null;
  /**
   * Installed version: release tag (`sf_19`, `v0.32.1`), `v1.0` for Maia, the network's name for
   * Lc0's network; older installs may show a bare version (`17.1`).
   */
  installedVersion: string | null;
  /** Newest known version (release tag); null when this platform needs a manual install. */
  latestVersion: string | null;
  /** A managed install whose version differs from the latest GitHub release. */
  updateAvailable: boolean;
  /** Size of what a download/update would fetch, from the GitHub release (or fallback list). */
  downloadSizeBytes: number | null;
  /** "github": live/cached release lookup; "fallback": bundled last known-good; "fixed": Maia 3's model and Lc0's network. */
  latestSource: "github" | "fallback" | "fixed" | null;
  /** False when the platform has no download (Lc0 on macOS / Linux): show `installInstructions`. */
  autoDownload: boolean;
  installInstructions: string | null;
  /** When the release was last fetched from GitHub (ISO). */
  checkedAt: string | null;
  /** Why the latest lookup failed (e.g. rate limited) while a cached or fallback answer is shown. */
  checkError: string | null;
};

export type EngineAssetStatusMap = Record<EngineAssetId, EngineAssetStatus>;

export type AssetProgressEvent =
  | { type: "download"; assetId: EngineAssetId; bytesReceived: number; bytesTotal: number }
  | { type: "verify"; assetId: EngineAssetId }
  | { type: "install"; assetId: EngineAssetId }
  | { type: "ready"; assetId: EngineAssetId }
  | { type: "error"; assetId: EngineAssetId; message: string };

declare global {
  interface Window {
    chaturanga?: ChaturangaApi;
  }
}
