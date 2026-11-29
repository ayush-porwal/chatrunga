import { contextBridge, ipcRenderer, webFrame, type IpcRendererEvent } from "electron";
import type {
  ChaturangaApi,
  Unsubscribe,
  WindowGlassState
} from "@chaturanga/shared/ipc/chaturanga-api";
import type { BookProgressEvent } from "@chaturanga/shared/types/books";
import type { GamePuzzleGenerationEvent } from "@chaturanga/shared/types/game-puzzles";
import type { RepertoireHealthEvent } from "@chaturanga/shared/types/repertoire-health";
import type { InsightsComparerStatus } from "@chaturanga/shared/types/repertoire-insights";
import { isRecord } from "@chaturanga/shared/types/guards";
import {
  IMPORT_CANCELLED_MESSAGE,
  IMPORT_CANCELLED_REPLY,
  type ImportPreview,
  type ImportProgressEvent,
  type PreviewImportInput,
  type RepertoireChangedEvent
} from "@chaturanga/shared/types/repertoire";

// Runs sandboxed: only `electron`'s renderer modules are available here, no Node APIs.

/** Subscribes to a main → renderer event channel; returns the unsubscribe function. */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- T is the payload main sends on `channel`, per the ChaturangaApi contract
function subscribe<T>(channel: string) {
  return (callback: (payload: T) => void): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: T) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.off(channel, listener);
  };
}

/** The preview, or the marker main replies with when the import was cancelled. */
function invokePreviewImport(
  input: PreviewImportInput
): Promise<ImportPreview | typeof IMPORT_CANCELLED_REPLY> {
  return ipcRenderer.invoke("repertoires:previewImport", input);
}

type EventPayload<K extends keyof ChaturangaApi["events"]> = Parameters<
  Parameters<ChaturangaApi["events"][K]>[0]
>[0];

/** Main's glass state reply, checked; anything else reads as an opaque window. */
function readGlassState(reply: unknown): WindowGlassState {
  if (
    isRecord(reply) &&
    typeof reply.supported === "boolean" &&
    typeof reply.enabled === "boolean" &&
    typeof reply.reducedTransparency === "boolean" &&
    typeof reply.active === "boolean"
  ) {
    const { supported, enabled, reducedTransparency, active } = reply;
    return { supported, enabled, reducedTransparency, active };
  }
  return { supported: false, enabled: false, reducedTransparency: false, active: false };
}

// Read once, synchronously, so the renderer's first frame matches the native window (vibrancy or
// opaque); kept current by the change events below.
let glassState = readGlassState(ipcRenderer.sendSync("appearance:getGlassSync"));
const onGlassChanged = subscribe<WindowGlassState>("appearance:glassChanged");
onGlassChanged((state) => {
  glassState = state;
});

// Closing the window asks for pending saves first (the game autosave, a repertoire chapter draft):
// every registered flush runs, and it's saved only if all of them are. With none, it's done at once.
const flushHandlers = new Set<() => Promise<boolean>>();
ipcRenderer.on("games:flush", (_event, token: string) => {
  void Promise.all([...flushHandlers].map((handler) => handler().catch(() => false))).then(
    (results) => ipcRenderer.send("games:flushed", token, results.every(Boolean))
  );
});

const api: ChaturangaApi = {
  environment: {
    isElectron: true,
    platform: process.platform
  },
  system: {
    timeAsleepMs: () => Number(ipcRenderer.sendSync("system:timeAsleepMs")) || 0,
    onResumed: subscribe<void>("system:resumed"),
    totalMemoryMb: () => ipcRenderer.invoke("system:totalMemoryMb"),
    logicalCores: () => ipcRenderer.invoke("system:logicalCores")
  },
  appearance: {
    getGlass: () => glassState,
    getZoomFactor: () => webFrame.getZoomFactor(),
    onGlassChanged,
    onFullScreenChanged: subscribe<boolean>("appearance:fullScreen"),
    isFullScreen: () => ipcRenderer.invoke("appearance:isFullScreen"),
    rendererReady: () => ipcRenderer.send("appearance:rendererReady")
  },
  engines: {
    list: () => ipcRenderer.invoke("engines:list"),
    create: (input) => ipcRenderer.invoke("engines:create", input),
    update: (id, patch) => ipcRenderer.invoke("engines:update", id, patch),
    remove: (id) => ipcRenderer.invoke("engines:remove", id),
    test: (idOrInput) => ipcRenderer.invoke("engines:test", idOrInput),
    startGame: (input) => ipcRenderer.invoke("engines:startGame", input),
    startAnalysis: (input) => ipcRenderer.invoke("engines:startAnalysis", input),
    probeEval: (input) => ipcRenderer.invoke("engines:probeEval", input),
    reviewGame: (input) => ipcRenderer.invoke("engines:reviewGame", input),
    cancelReview: (reviewId) => ipcRenderer.invoke("engines:cancelReview", reviewId),
    analysePositions: (input) => ipcRenderer.invoke("engines:analysePositions", input),
    analyseMoveForCommentary: (input) =>
      ipcRenderer.invoke("engines:analyseMoveForCommentary", input),
    maiaCurve: (input) => ipcRenderer.invoke("engines:maiaCurve", input),
    maiaMoves: (input) => ipcRenderer.invoke("engines:maiaMoves", input),
    stop: (searchId) => ipcRenderer.invoke("engines:stop", searchId),
    close: (engineId) => ipcRenderer.invoke("engines:close", engineId)
  },
  games: {
    listPage: (query) => ipcRenderer.invoke("games:listPage", query),
    facets: (excludeId) => ipcRenderer.invoke("games:facets", excludeId),
    get: (id) => ipcRenderer.invoke("games:get", id),
    latestUnfinishedEngineGame: () => ipcRenderer.invoke("games:latestUnfinishedEngineGame"),
    getReview: (gameId, reviewId) => ipcRenderer.invoke("games:getReview", gameId, reviewId),
    removeReview: (gameId, reviewId) => ipcRenderer.invoke("games:removeReview", gameId, reviewId),
    removeReviews: (gameId) => ipcRenderer.invoke("games:removeReviews", gameId),
    save: (input) => ipcRenderer.invoke("games:save", input),
    remove: (id) => ipcRenderer.invoke("games:remove", id),
    importPgn: (input) => ipcRenderer.invoke("games:importPgn", input),
    onFlushRequest: (handler) => {
      flushHandlers.add(handler);
      return () => {
        flushHandlers.delete(handler);
      };
    }
  },
  databases: {
    list: () => ipcRenderer.invoke("databases:list"),
    download: (sourceId) => ipcRenderer.invoke("databases:download", sourceId),
    samplePuzzle: (input) => ipcRenderer.invoke("databases:samplePuzzle", input),
    puzzleOfTheDay: (input) => ipcRenderer.invoke("databases:puzzleOfTheDay", input),
    remove: (id) => ipcRenderer.invoke("databases:remove", id),
    cancelDownload: (sourceId) => ipcRenderer.invoke("databases:cancelDownload", sourceId),
    activeDownloads: () => ipcRenderer.invoke("databases:activeDownloads")
  },
  gameDatabases: {
    installed: () => ipcRenderer.invoke("gameDatabases:installed"),
    offers: (refresh) => ipcRenderer.invoke("gameDatabases:offers", refresh === true),
    install: (id) => ipcRenderer.invoke("gameDatabases:install", id),
    cancel: (id) => ipcRenderer.invoke("gameDatabases:cancel", id),
    remove: (id) => ipcRenderer.invoke("gameDatabases:remove", id),
    active: () => ipcRenderer.invoke("gameDatabases:active"),
    search: (input) => ipcRenderer.invoke("gameDatabases:search", input),
    gamePgn: (id, gameId) => ipcRenderer.invoke("gameDatabases:gamePgn", id, gameId)
  },
  puzzles: {
    recordAttempt: (input) => ipcRenderer.invoke("puzzles:recordAttempt", input),
    ratingSummary: () => ipcRenderer.invoke("puzzles:ratingSummary"),
    ratingHistory: (limit) => ipcRenderer.invoke("puzzles:ratingHistory", limit),
    themeStats: (limit) => ipcRenderer.invoke("puzzles:themeStats", limit),
    failedPuzzles: (sourceId, limit) => ipcRenderer.invoke("puzzles:failedPuzzles", sourceId, limit)
  },
  // Puzzles from the user's games (main/game-puzzles): the queue and the "From my games" set.
  gamePuzzles: {
    summary: () => ipcRenderer.invoke("gamePuzzles:summary"),
    countGames: (settings) => ipcRenderer.invoke("gamePuzzles:countGames", settings),
    start: (settings) => ipcRenderer.invoke("gamePuzzles:start", settings),
    pause: () => ipcRenderer.invoke("gamePuzzles:pause"),
    resume: () => ipcRenderer.invoke("gamePuzzles:resume"),
    cancel: () => ipcRenderer.invoke("gamePuzzles:cancel"),
    status: () => ipcRenderer.invoke("gamePuzzles:status"),
    list: (query) => ipcRenderer.invoke("gamePuzzles:list", query),
    next: (query) => ipcRenderer.invoke("gamePuzzles:next", query),
    recordAttempt: (input) => ipcRenderer.invoke("gamePuzzles:recordAttempt", input),
    lastSettings: () => ipcRenderer.invoke("gamePuzzles:lastSettings"),
    onGenerationProgress: subscribe<GamePuzzleGenerationEvent>("gamePuzzles:progress")
  },
  // Study's explorer and the repertoire health check.
  repertoireExplorer: {
    games: (input) => ipcRenderer.invoke("repertoireExplorer:games", input),
    maiaMoves: (input) => ipcRenderer.invoke("repertoireExplorer:maiaMoves", input),
    healthFlags: (repertoireId) =>
      ipcRenderer.invoke("repertoireExplorer:healthFlags", repertoireId),
    healthSummaries: () => ipcRenderer.invoke("repertoireExplorer:healthSummaries"),
    healthStatus: () => ipcRenderer.invoke("repertoireExplorer:healthStatus"),
    checkHealth: (repertoireIds) =>
      ipcRenderer.invoke("repertoireExplorer:checkHealth", repertoireIds),
    pauseHealth: () => ipcRenderer.invoke("repertoireExplorer:pauseHealth"),
    resumeHealth: () => ipcRenderer.invoke("repertoireExplorer:resumeHealth"),
    cancelHealth: () => ipcRenderer.invoke("repertoireExplorer:cancelHealth"),
    onHealthProgress: subscribe<RepertoireHealthEvent>("repertoireExplorer:healthProgress")
  },
  // Repertoire Insights.
  repertoireInsights: {
    report: (query) => ipcRenderer.invoke("repertoireInsights:report", query),
    games: (query) => ipcRenderer.invoke("repertoireInsights:games", query),
    filters: () => ipcRenderer.invoke("repertoireInsights:filters"),
    setFilters: (filters) => ipcRenderer.invoke("repertoireInsights:setFilters", filters),
    status: () => ipcRenderer.invoke("repertoireInsights:status"),
    weakSpots: () => ipcRenderer.invoke("repertoireInsights:weakSpots"),
    onProgress: subscribe<InsightsComparerStatus>("repertoireInsights:progress")
  },
  files: {
    openPgnFile: () => ipcRenderer.invoke("files:openPgnFile"),
    savePgnFile: (defaultName, contents) =>
      ipcRenderer.invoke("files:savePgnFile", defaultName, contents),
    selectExecutable: () => ipcRenderer.invoke("files:selectExecutable"),
    selectOpenFile: (filters) => ipcRenderer.invoke("files:selectOpenFile", filters)
  },
  settings: {
    getAll: () => ipcRenderer.invoke("settings:getAll"),
    set: (key, value) => ipcRenderer.invoke("settings:set", key, value),
    patch: (patch) => ipcRenderer.invoke("settings:patch", patch)
  },
  commentary: {
    getOpenRouterConfig: () => ipcRenderer.invoke("commentary:getOpenRouterConfig"),
    setOpenRouterConfig: (input) => ipcRenderer.invoke("commentary:setOpenRouterConfig", input),
    generate: (input) => ipcRenderer.invoke("commentary:generate", input),
    cancelGenerate: (requestId) => ipcRenderer.invoke("commentary:cancelGenerate", requestId),
    explainPuzzle: (input) => ipcRenderer.invoke("commentary:explainPuzzle", input),
    cancelPuzzleExplanation: (requestId) =>
      ipcRenderer.invoke("commentary:cancelPuzzleExplanation", requestId),
    explainBroadcastMove: (input) => ipcRenderer.invoke("commentary:explainBroadcastMove", input),
    cancelBroadcastMove: (requestId) =>
      ipcRenderer.invoke("commentary:cancelBroadcastMove", requestId)
  },
  telemetry: {
    status: () => ipcRenderer.invoke("telemetry:status"),
    track: (event) => ipcRenderer.invoke("telemetry:track", event)
  },
  events: {
    onEngineInfo: subscribe<EventPayload<"onEngineInfo">>("engine:info"),
    onEngineBestMove: subscribe<EventPayload<"onEngineBestMove">>("engine:bestmove"),
    onEngineError: subscribe<EventPayload<"onEngineError">>("engine:error"),
    onReviewProgress: subscribe<EventPayload<"onReviewProgress">>("review:progress"),
    onReviewMoveCompleted: subscribe<EventPayload<"onReviewMoveCompleted">>("review:moveCompleted"),
    onReviewCompleted: subscribe<EventPayload<"onReviewCompleted">>("review:completed"),
    onReviewFailed: subscribe<EventPayload<"onReviewFailed">>("review:failed"),
    onDatabaseDownloadProgress: subscribe<EventPayload<"onDatabaseDownloadProgress">>(
      "database:downloadProgress"
    ),
    onGameDatabaseProgress:
      subscribe<EventPayload<"onGameDatabaseProgress">>("gameDatabases:progress"),
    onUpdateState: subscribe<EventPayload<"onUpdateState">>("updates:state"),
    onLichessEvent: subscribe<EventPayload<"onLichessEvent">>("lichess:event"),
    onBroadcastEvent: subscribe<EventPayload<"onBroadcastEvent">>("broadcast:event"),
    onBroadcastPlayer: subscribe<EventPayload<"onBroadcastPlayer">>("broadcast:player"),
    onChesscomEvent: subscribe<EventPayload<"onChesscomEvent">>("chesscom:event"),
    onSettingsChanged: subscribe<EventPayload<"onSettingsChanged">>("settings:changed")
  },
  // Lichess broadcasts (main/broadcasts).
  broadcasts: {
    top: (page) => ipcRenderer.invoke("broadcasts:top", page),
    search: (query) => ipcRenderer.invoke("broadcasts:search", query),
    tournament: (tourId) => ipcRenderer.invoke("broadcasts:tournament", tourId),
    round: (roundId) => ipcRenderer.invoke("broadcasts:round", roundId),
    players: (tourId) => ipcRenderer.invoke("broadcasts:players", tourId),
    watchRound: (roundId) => ipcRenderer.invoke("broadcasts:watchRound", roundId),
    unwatchRound: (roundId) => ipcRenderer.invoke("broadcasts:unwatchRound", roundId),
    notify: (alert) => ipcRenderer.invoke("broadcasts:notify", alert),
    liveStreamers: () => ipcRenderer.invoke("broadcasts:liveStreamers"),
    playStream: (stream) => ipcRenderer.invoke("broadcasts:playStream", stream),
    placeStream: (placement) => ipcRenderer.invoke("broadcasts:placeStream", placement),
    popOutStream: () => ipcRenderer.invoke("broadcasts:popOutStream"),
    dockStream: () => ipcRenderer.invoke("broadcasts:dockStream"),
    closeStream: () => ipcRenderer.invoke("broadcasts:closeStream"),
    openStreamPage: (stream) => ipcRenderer.invoke("broadcasts:openStreamPage", stream)
  },
  profile: {
    picture: () => ipcRenderer.invoke("profile:picture"),
    openPicture: () => ipcRenderer.invoke("profile:openPicture"),
    originalPicture: () => ipcRenderer.invoke("profile:originalPicture"),
    savePicture: (input) => ipcRenderer.invoke("profile:savePicture", input),
    removePicture: () => ipcRenderer.invoke("profile:removePicture"),
    onPictureChanged: subscribe<void>("profile:pictureChanged")
  },
  // Chess book import (main/books): page bytes go to main, the OpenRouter key never comes back.
  books: {
    estimate: (input) => ipcRenderer.invoke("books:estimate", input),
    create: (input) => ipcRenderer.invoke("books:create", input),
    addPage: (input) => ipcRenderer.invoke("books:addPage", input),
    start: (bookId) => ipcRenderer.invoke("books:start", bookId),
    resume: (bookId) => ipcRenderer.invoke("books:resume", bookId),
    cancel: (bookId) => ipcRenderer.invoke("books:cancel", bookId),
    get: (bookId) => ipcRenderer.invoke("books:get", bookId),
    list: () => ipcRenderer.invoke("books:list"),
    remove: (bookId) => ipcRenderer.invoke("books:remove", bookId),
    getPages: (repertoireId) => ipcRenderer.invoke("books:getPages", repertoireId),
    onProgress: subscribe<BookProgressEvent>("books:progress")
  },
  // Chess.com account and import (main/chesscom).
  chesscom: {
    status: () => ipcRenderer.invoke("chesscom:status"),
    connect: (input) => ipcRenderer.invoke("chesscom:connect", input),
    disconnect: (options) => ipcRenderer.invoke("chesscom:disconnect", options),
    syncGames: () => ipcRenderer.invoke("chesscom:syncGames")
  },
  // Lichess account, play and import (main/lichess).
  lichess: {
    status: () => ipcRenderer.invoke("lichess:status"),
    connect: () => ipcRenderer.invoke("lichess:connect"),
    cancelConnect: () => ipcRenderer.invoke("lichess:cancelConnect"),
    disconnect: (options) => ipcRenderer.invoke("lichess:disconnect", options),
    syncGames: () => ipcRenderer.invoke("lichess:syncGames"),
    seek: (input) => ipcRenderer.invoke("lichess:seek", input),
    cancelSeek: () => ipcRenderer.invoke("lichess:cancelSeek"),
    challenge: (input) => ipcRenderer.invoke("lichess:challenge", input),
    challengeAi: (input) => ipcRenderer.invoke("lichess:challengeAi", input),
    acceptChallenge: (challengeId) => ipcRenderer.invoke("lichess:acceptChallenge", challengeId),
    declineChallenge: (challengeId) => ipcRenderer.invoke("lichess:declineChallenge", challengeId),
    cancelChallenge: (challengeId) => ipcRenderer.invoke("lichess:cancelChallenge", challengeId),
    challenges: () => ipcRenderer.invoke("lichess:challenges"),
    ongoingGames: () => ipcRenderer.invoke("lichess:ongoingGames"),
    playing: () => ipcRenderer.invoke("lichess:playing"),
    watchGame: (gameId) => ipcRenderer.invoke("lichess:watchGame", gameId),
    unwatchGame: (gameId) => ipcRenderer.invoke("lichess:unwatchGame", gameId),
    move: (gameId, uci) => ipcRenderer.invoke("lichess:move", gameId, uci),
    resign: (gameId) => ipcRenderer.invoke("lichess:resign", gameId),
    abort: (gameId) => ipcRenderer.invoke("lichess:abort", gameId),
    offerDraw: (gameId) => ipcRenderer.invoke("lichess:offerDraw", gameId),
    declineDraw: (gameId) => ipcRenderer.invoke("lichess:declineDraw", gameId)
  },
  // Repertoires (main/repertoire): study, decisions, import/export and graded practice.
  repertoires: {
    list: (filters) => ipcRenderer.invoke("repertoires:list", filters),
    get: (id) => ipcRenderer.invoke("repertoires:get", id),
    getChapter: (input) => ipcRenderer.invoke("repertoires:getChapter", input),
    getDecision: (input) => ipcRenderer.invoke("repertoires:getDecision", input),
    getPractisedElsewhere: (input) =>
      ipcRenderer.invoke("repertoires:getPractisedElsewhere", input),
    getPausedKeys: (id) => ipcRenderer.invoke("repertoires:getPausedKeys", id),
    getOccurrences: (input) => ipcRenderer.invoke("repertoires:getOccurrences", input),
    compareGame: (input) => ipcRenderer.invoke("repertoires:compareGame", input),
    previewAddFromGame: (input) => ipcRenderer.invoke("repertoires:previewAddFromGame", input),
    addFromGame: (input) => ipcRenderer.invoke("repertoires:addFromGame", input),
    listGameLinks: (input) => ipcRenderer.invoke("repertoires:listGameLinks", input),
    removeGameLink: (input) => ipcRenderer.invoke("repertoires:removeGameLink", input),
    linkGame: (input) => ipcRenderer.invoke("repertoires:linkGame", input),
    create: (input) => ipcRenderer.invoke("repertoires:create", input),
    updateMetadata: (input) => ipcRenderer.invoke("repertoires:updateMetadata", input),
    saveChapter: (input) => ipcRenderer.invoke("repertoires:saveChapter", input),
    updateDecision: (input) => ipcRenderer.invoke("repertoires:updateDecision", input),
    removeChapter: (input) => ipcRenderer.invoke("repertoires:removeChapter", input),
    updateChapters: (input) => ipcRenderer.invoke("repertoires:updateChapters", input),
    duplicate: (input) => ipcRenderer.invoke("repertoires:duplicate", input),
    archive: (input) => ipcRenderer.invoke("repertoires:archive", input),
    remove: (input) => ipcRenderer.invoke("repertoires:remove", input),
    // A cancelled preview arrives as a marker (see IMPORT_CANCELLED_REPLY); it still rejects here.
    previewImport: (input) =>
      invokePreviewImport(input).then((reply) => {
        if ("importCancelled" in reply) throw new Error(IMPORT_CANCELLED_MESSAGE);
        return reply;
      }),
    commitImport: (input) => ipcRenderer.invoke("repertoires:commitImport", input),
    cancelImport: (jobId) => ipcRenderer.invoke("repertoires:cancelImport", jobId),
    export: (input) => ipcRenderer.invoke("repertoires:export", input),
    exportBackup: (input) => ipcRenderer.invoke("repertoires:exportBackup", input),
    previewBackupImport: (input) => ipcRenderer.invoke("repertoires:previewBackupImport", input),
    restoreBackup: (input) => ipcRenderer.invoke("repertoires:restoreBackup", input),
    refreshBackupPreview: (jobId) => ipcRenderer.invoke("repertoires:refreshBackupPreview", jobId),
    cancelBackupImport: (jobId) => ipcRenderer.invoke("repertoires:cancelBackupImport", jobId),
    startPractice: (input) => ipcRenderer.invoke("repertoires:startPractice", input),
    resumePractice: (sessionId) => ipcRenderer.invoke("repertoires:resumePractice", sessionId),
    recordPracticeAction: (input) => ipcRenderer.invoke("repertoires:recordPracticeAction", input),
    recordAttempt: (input) => ipcRenderer.invoke("repertoires:recordAttempt", input),
    endPractice: (sessionId) => ipcRenderer.invoke("repertoires:endPractice", sessionId),
    saveWorkspace: (input) => ipcRenderer.invoke("repertoires:saveWorkspace", input),
    getDueSummary: () => ipcRenderer.invoke("repertoires:getDueSummary"),
    // Practice home.
    openingOf: (input) => ipcRenderer.invoke("repertoires:openingOf", input),
    bookOpenings: () => ipcRenderer.invoke("repertoires:bookOpenings"),
    practiceOverview: () => ipcRenderer.invoke("repertoires:practiceOverview"),
    onChanged: subscribe<RepertoireChangedEvent>("repertoires:changed"),
    onImportProgress: subscribe<ImportProgressEvent>("repertoires:importProgress")
  },
  updates: {
    getState: () => ipcRenderer.invoke("updates:getState"),
    check: () => ipcRenderer.invoke("updates:check"),
    download: () => ipcRenderer.invoke("updates:download"),
    install: () => ipcRenderer.invoke("updates:install"),
    openDownload: () => ipcRenderer.invoke("updates:openDownload")
  },
  // Engine, Lc0 network + Maia 3 model downloads (main/engine/asset-manager.ts).
  assets: {
    download: (assetId) => ipcRenderer.invoke("assets:download", assetId),
    downloadAll: () => ipcRenderer.invoke("assets:downloadAll"),
    remove: (assetId) => ipcRenderer.invoke("assets:remove", assetId),
    setCustomPath: (assetId, customPath) =>
      ipcRenderer.invoke("assets:setCustomPath", assetId, customPath),
    status: (options) => ipcRenderer.invoke("assets:status", options),
    checkForUpdates: () => ipcRenderer.invoke("assets:checkForUpdates"),
    update: (assetId) => ipcRenderer.invoke("assets:update", assetId)
  },
  onAssetProgress: subscribe("assets:progress"),
  onAssetStatusChanged: subscribe<void>("assets:statusChanged"),
  onEnginesChanged: subscribe<void>("engines:changed")
};

contextBridge.exposeInMainWorld("chaturanga", api);
