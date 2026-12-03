import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { EventEmitter } from "node:events";
import type {
  EngineBestMove,
  EngineConfig,
  EngineError,
  EngineInfo,
  EngineTestResult,
  ReviewCompleted,
  ReviewFailed,
  ReviewMoveCompleted,
  ReviewProgress,
  StartLiveAnalysisInput,
  StartEngineGameInput
} from "@chaturanga/shared/types/engine";
import { parseBestMove, parseInfoLine } from "@chaturanga/shared/engine/uci";
import { engineDisplayName } from "@chaturanga/shared/engine/managed";
import {
  engineShares,
  isGpuEngine,
  type EngineShare
} from "@chaturanga/shared/engine/engine-shares";
import {
  MAIA3_DEFAULT_RATING,
  Maia3UnavailableError,
  type Maia3Evaluator
} from "@chaturanga/shared/engine/maia3";
import { START_FEN } from "@chaturanga/shared/chess/position";
import { logger, errorMessage } from "../logger";
import { analysisShareSettings, engineConfigForId } from "./engine-config";
import {
  createLineSplitter,
  LOG_UCI,
  spawnUciProcess,
  stopUciProcess,
  writeUci
} from "./uci-process";
import {
  createUciIdentity,
  isHumanPredictionEngine,
  readHandshakeLine,
  READYOK_TIMEOUT_MS,
  TEST_UCIOK_TIMEOUT_MS,
  UCIOK_TIMEOUT_MESSAGE,
  UCIOK_TIMEOUT_MS
} from "./uci-handshake";

export type EngineEvents = {
  info: [EngineInfo];
  bestmove: [EngineBestMove];
  error: [EngineError];
  reviewProgress: [ReviewProgress];
  reviewMoveCompleted: [ReviewMoveCompleted];
  reviewCompleted: [ReviewCompleted];
  reviewFailed: [ReviewFailed];
};

type LineWaiter = {
  predicate: (line: string) => boolean;
  resolve: () => void;
  reject: (error: Error) => void;
};

/**
 * Throws for the Maia row: Maia 3 predicts human moves (engine games, reviews' human-move
 * odds) and gives no engine evaluation, so it can't `use` (live analysis, a draw probe, a
 * review's or position analysis's evaluation).
 */
export function assertUciEngine(config: EngineConfig, use: string): void {
  if (config.runtime === "maia3")
    throw new Error(
      `Maia can't be used for ${use}: it predicts human moves. Choose an engine such as Stockfish.`
    );
}

/** Throws when `config` can't be spawned as a native UCI process. */
function assertSpawnable(config: EngineConfig | null): asserts config is EngineConfig {
  if (!config) throw new Error("Engine not found");
  assertUciEngine(config, "analysis");
  if (!config.isAvailable) throw new Error("Engine binary is not available.");
}

/** What the engine test reports for the Maia row once Maia 3 has answered. */
const MAIA3_IDENTITY = { name: "Maia 3", author: "CSSLab" } as const;

export type EngineManagerOptions = {
  /** Maia 3, for games against the Maia row and its engine test (maia/index.ts). */
  maia3?: () => Maia3Evaluator;
  /** Draws in [0, 1) for Maia's moves and thinking time (Math.random by default). */
  random?: () => number;
};

const noMaia3 = (): Maia3Evaluator => {
  throw new Maia3UnavailableError("Maia 3 isn't available.");
};

/** How long an engine told to quit gets to exit by itself before it's sent SIGTERM. */
const QUIT_WAIT_MS = 1_000;
/** How long it then gets (after SIGTERM) before it's killed. */
const EXIT_WAIT_MS = 2_000;
/** After SIGKILL, only a process stuck in the kernel (uninterruptible I/O) is still there this late. */
const KILL_WAIT_MS = 2_000;

/**
 * Tells `proc` to quit and resolves once it has exited. SIGTERM follows only if it is still
 * running after QUIT_WAIT_MS: sent at once, it could end the process before it read `quit` (on
 * Windows kill() terminates it outright, every time), so the engine never shut down by itself.
 * One that ignores both is killed outright after EXIT_WAIT_MS more. The wait after that is bounded
 * as well: a process the kernel can't reap yet would otherwise hold up every later search for good.
 */
function quitProcess(proc: ChildProcessWithoutNullStreams): Promise<void> {
  writeUci(proc, "quit");
  // No pid: it never started (its spawn failed), so there is no exit to wait for.
  if (proc.pid === undefined || proc.exitCode !== null || proc.signalCode !== null)
    return Promise.resolve();
  return new Promise((resolve) => {
    const escalate = (signal: NodeJS.Signals, wait: number, next: () => void) => () => {
      proc.kill(signal);
      timer = setTimeout(next, wait);
    };
    const gaveUp = () => {
      logger.warn("engine", `Engine process ${proc.pid} still running after SIGKILL`);
      resolve();
    };
    let timer = setTimeout(
      escalate("SIGTERM", EXIT_WAIT_MS, escalate("SIGKILL", KILL_WAIT_MS, gaveUp)),
      QUIT_WAIT_MS
    );
    proc.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * What an engine's error message says went wrong: Stockfish's `Reason:` (`Illegal move: e1h1`
 * from "CRITICAL ERROR: Command `position …` failed. Reason: Illegal move: e1h1"), else the
 * message without its "ERROR:" label.
 */
function errorReason(line: string): string {
  const message = line.slice("info string ".length).trim();
  return /\bReason: (.+)$/.exec(message)?.[1] ?? message.replace(/^(?:CRITICAL )?ERROR:\s*/, "");
}

/** Windows' STATUS_DLL_NOT_FOUND: the executable needs a library that isn't beside it. */
const STATUS_DLL_NOT_FOUND = 0xc0000135;

/**
 * Why an engine that exited with `code` (as Node reports it) can't run, when its code says so:
 * on Windows, a DLL it loads is missing (Lc0's builds need theirs beside lc0.exe).
 */
function exitCodeReason(code: number | null): string | null {
  // Node reports it unsigned (3221225781); `>>> 0` reads a signed report (-1073741515) the same.
  if (code === null || code >>> 0 !== STATUS_DLL_NOT_FOUND) return null;
  return "a DLL it needs is missing from its folder. Reinstall it in Settings → Engines, or put its DLLs next to it";
}

function positionCommand(fen: string, moves: readonly string[]): string {
  return `position fen ${fen}${moves.length ? ` moves ${moves.join(" ")}` : ""}`;
}

/** An idle warm engine is shut down after this long (lc0 holds its network in memory). */
const IDLE_ENGINE_MS = 5 * 60_000;
/** How long a stopped search may take to report its bestmove before the process is replaced. */
const STOP_BESTMOVE_MS = 3_000;
/** Engine lines reach the renderer at most this often (~10 Hz); a bestmove flushes them first. */
const ENGINE_INFO_INTERVAL_MS = 100;

type SearchKind = "game" | "analysis";

/** A running engine process that stays up between searches of the same kind and configuration. */
type EngineSession = {
  proc: ChildProcessWithoutNullStreams;
  config: EngineConfig;
  /** Reuse key: executable, args, weights, working directory and kind. */
  key: string;
  kind: SearchKind;
  supportedOptions: Set<string>;
  /** The search whose output is being relayed, or null between searches. */
  searchId: string | null;
  /** The last engine-game position searched: a continuation of it isn't a new game. */
  lastGame: GamePosition | null;
  multipv: number | null;
  /** The Threads and Hash last sent (analysis; null before any): see `applyShare`. */
  share: EngineShare | null;
  /** The UCI handshake (`uci` … `uciok`); searches wait for it. */
  ready: Promise<void>;
  /** The search this process was started for (its handshake errors belong to it). */
  owner: string;
  /**
   * The engine's first error message of the search (an `info string` saying ERROR): why it quit,
   * if it does. The first says what went wrong; Stockfish's last only says that it is quitting.
   */
  error: string | null;
};

type GamePosition = { gameKey?: string; fen: string; moves: readonly string[] };

class SupersededError extends Error {
  constructor() {
    super("Search superseded");
  }
}

/** True when `next` continues `previous`: the same game, same start, earlier moves unchanged. */
export function continuesGame(previous: GamePosition | null, next: GamePosition): boolean {
  if (!previous || previous.gameKey !== next.gameKey) return false;
  if (previous.fen !== next.fen || previous.moves.length > next.moves.length) return false;
  return previous.moves.every((move, index) => next.moves[index] === move);
}

/** Cancels kept for review jobs that aren't running (see `cancelReview`). */
const MAX_EARLY_REVIEW_CANCELS = 16;

/** A search asked of a lane: its kind, engine and id. */
type SearchRequest = { kind: SearchKind; engineId: string; searchId: string };

/** What a lane needs from the manager that owns it. */
type LaneHost = {
  emit: EngineManager["emit"];
  /** The Threads and Hash an engine's analysis runs with now (see `EngineManager.shareFor`). */
  shareFor(engineId: string): EngineShare;
  maia3: () => Maia3Evaluator;
  random: () => number;
};

const ignore = () => undefined;

/**
 * One engine's interactive process (an engine game's moves or live analysis), relaying its output
 * as typed events tagged with the search they belong to. The process stays warm between searches
 * (no respawn and handshake — for lc0, no network reload — on every move or position); it is
 * replaced when the engine's configuration or the kind of search changes, and shut down after a
 * quiet spell. Searches run one at a time, in order; one superseded by a newer request is dropped.
 */
class EngineLane {
  private session: EngineSession | null = null;
  private lineWaiter: LineWaiter | null = null;
  /** The newest requested search; older ones still queued are skipped, running ones stopped. */
  latestSearchId: string | null = null;
  private queue: Promise<void> = Promise.resolve();
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingInfos = new Map<number, EngineInfo>();
  private infoTimer: ReturnType<typeof setTimeout> | null = null;
  /** Waits of the running search that a newer request (or a stop) interrupts. */
  private supersedeListeners = new Set<() => void>();
  /** The exit of the last process shut down: a replacement starts only after it (lc0's network). */
  private lastExit: Promise<void> = Promise.resolve();
  /** Starts the running search again (its position and `go`): see `reshare`. */
  private begin: (() => void) | null = null;
  /** Runs the running search again from the start, in a new process if its own is gone. */
  private rerun: (() => Promise<void>) | null = null;
  /** The deepest line of the running search, and the depth a restarted one is relayed from. */
  private deepest = 0;
  private depthFloor = 0;

  constructor(private readonly host: LaneHost) {}

  /** The process is searching (live analysis, or an engine game's move). */
  get searching(): boolean {
    return Boolean(this.session?.searchId);
  }

  /** Queues a search: it starts after `gate` (a draw probe, other engines' processes exiting). */
  search(
    { kind, engineId, searchId }: SearchRequest,
    prepare: (session: EngineSession) => () => void,
    gate: Promise<unknown>
  ): Promise<void> {
    this.latestSearchId = searchId;
    this.supersede();
    this.clearIdleTimer();
    const job = this.queue
      .then(() => gate)
      .then(() => this.runSearch(kind, engineId, searchId, prepare));
    this.queue = job.catch(ignore);
    return job;
  }

  /**
   * Maia's move in an engine game, in turn with this lane's searches. Reported as a UCI engine's
   * is: a `bestmove` event for the search, or an `error` event and a rejection. A newer request, a
   * stop or a dispose cancels it (no event).
   */
  playMaia(input: StartEngineGameInput, gate: Promise<unknown>): Promise<void> {
    this.latestSearchId = input.searchId;
    this.supersede();
    this.clearIdleTimer();
    const job = this.queue.then(() => gate).then(() => this.runMaiaMove(input));
    this.queue = job.catch(ignore);
    return job;
  }

  private async runMaiaMove(input: StartEngineGameInput): Promise<void> {
    const { engineId, searchId } = input;
    const current = () => this.latestSearchId === searchId;
    if (!current()) return;
    await this.stopSearch();
    const controller = new AbortController();
    const cancel = () => controller.abort(new SupersededError());
    this.supersedeListeners.add(cancel);
    try {
      if (!current()) return;
      // Loaded with Maia's first move: the main bundle doesn't carry it until Maia is played.
      const { playMaiaMove } = await import("../maia/game-move");
      const move = await playMaiaMove(this.host.maia3(), input, {
        signal: controller.signal,
        random: this.host.random
      });
      if (current()) this.host.emit("bestmove", { engineId, searchId, move });
    } catch (error) {
      if (controller.signal.aborted || !current()) return;
      this.host.emit("error", { engineId, searchId, message: errorMessage(error) });
      throw error;
    } finally {
      this.supersedeListeners.delete(cancel);
    }
  }

  /** Ends the running search (the process stays warm for the next one). */
  stop(): Promise<void> {
    this.latestSearchId = null;
    this.supersede();
    this.discardInfos();
    const job = this.queue.then(() => this.stopSearch());
    this.queue = job.catch(ignore);
    return job;
  }

  /** Ends any search and shuts the process down; resolves once it exited. */
  dispose(): Promise<void> {
    this.latestSearchId = null;
    this.supersede();
    return this.killSession();
  }

  /**
   * The engine's Threads or Hash changed (engines started or stopped beside it): a running
   * analysis search stops, takes them, and goes on as the same search, its lines relayed again
   * from the depth it had reached. A search between moves takes them when it starts.
   */
  reshare(): void {
    const session = this.session;
    const searchId = session?.searchId;
    if (!session || !searchId || session.kind !== "analysis") return;
    if (sameShare(session.share, this.host.shareFor(session.config.id))) return;
    const job = this.queue.then(async () => {
      const { begin, rerun } = this;
      if (this.session !== session || session.searchId !== searchId || !begin) return;
      await this.stopSearch();
      if (this.latestSearchId !== searchId) return;
      if (this.session !== session) {
        // The engine never answered the stop (its process was killed) or quit meanwhile: the
        // search starts again in a new process, with its share, rather than seeming to run on.
        await rerun?.();
        return;
      }
      this.applyShare(session);
      await this.untilSuperseded(this.waitForReady());
      if (this.session !== session || this.latestSearchId !== searchId) return;
      this.depthFloor = this.deepest;
      session.searchId = searchId;
      begin();
    });
    this.queue = job.catch(ignore);
  }

  /** The running search is no longer wanted: its waits (startup, isready) end now. */
  private supersede(): void {
    for (const listener of [...this.supersedeListeners]) listener();
  }

  /** `work`, unless a newer request arrives first (then SupersededError; `work` carries on). */
  private untilSuperseded<T>(work: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const onSuperseded = () => reject(new SupersededError());
      this.supersedeListeners.add(onSuperseded);
      work.then(resolve, reject).finally(() => this.supersedeListeners.delete(onSuperseded));
    });
  }

  /**
   * Shuts the process down; resolves once it exited (or, with none running, once the last one
   * shut down has). A queued search still starts a fresh one, after that exit. Never rejects, so a
   * caller that needn't wait discards it (`void`): the next session waits on `lastExit` itself.
   */
  private killSession(): Promise<void> {
    this.discardInfos();
    this.clearIdleTimer();
    this.rejectLineWaiter("Engine stopped");
    const session = this.session;
    this.session = null;
    if (!session) return this.lastExit;
    writeUci(session.proc, "stop");
    const exited = quitProcess(session.proc);
    this.lastExit = exited;
    return exited;
  }

  private async runSearch(
    kind: SearchKind,
    engineId: string,
    searchId: string,
    prepare: (session: EngineSession) => () => void
  ): Promise<void> {
    const current = () => {
      if (this.latestSearchId !== searchId) throw new SupersededError();
    };
    try {
      current();
      const config = engineConfigForId(engineId);
      assertSpawnable(config);
      await this.stopSearch();
      current();
      const session = await this.ensureSession(config, kind, searchId);
      // A slow startup (lc0 loading its network) doesn't hold up a newer request: it keeps
      // going in the background, and a newer search of the same engine picks it up.
      await this.untilSuperseded(session.ready);
      current();
      if (kind === "analysis") this.applyShare(session);
      const begin = prepare(session);
      await this.untilSuperseded(this.waitForReady());
      current();
      this.discardInfos();
      session.error = null;
      session.searchId = searchId;
      this.begin = begin;
      this.rerun = () => this.runSearch(kind, engineId, searchId, prepare);
      this.deepest = 0;
      this.depthFloor = 0;
      begin();
    } catch (error) {
      // A newer search (or a stop) replaced this one: expected, not an error to report.
      if (error instanceof SupersededError || this.latestSearchId !== searchId) return;
      this.host.emit("error", { engineId, searchId, message: errorMessage(error) });
      void this.killSession();
      throw error;
    }
  }

  /** Sends the engine's Threads and Hash when they changed (only those it advertises). */
  private applyShare(session: EngineSession): void {
    const share = this.host.shareFor(session.config.id);
    if (session.share?.threads !== share.threads && session.supportedOptions.has("Threads"))
      this.write(`setoption name Threads value ${share.threads}`);
    if (session.share?.hashMb !== share.hashMb && session.supportedOptions.has("Hash"))
      this.write(`setoption name Hash value ${share.hashMb}`);
    session.share = share;
  }

  /**
   * The warm process if it fits `config` and `kind`, else a fresh one (its handshake in `ready`),
   * started once the process it replaces has exited.
   */
  private async ensureSession(
    config: EngineConfig,
    kind: SearchKind,
    searchId: string
  ): Promise<EngineSession> {
    const key = JSON.stringify([
      config.id,
      config.executablePath,
      config.args,
      config.weightsPath,
      config.workingDirectory,
      kind
    ]);
    const existing = this.session;
    if (
      existing &&
      existing.key === key &&
      existing.proc.exitCode === null &&
      !existing.proc.killed
    )
      return existing;
    await this.killSession();
    // A newer request (or a stop) came in while the old process was exiting: don't start this one.
    if (this.latestSearchId !== searchId) throw new SupersededError();

    const proc = spawnUciProcess(config);
    const session: EngineSession = {
      proc,
      config,
      key,
      kind,
      supportedOptions: new Set(),
      searchId: null,
      lastGame: null,
      multipv: null,
      share: null,
      ready: Promise.resolve(),
      owner: searchId,
      error: null
    };
    this.session = session;
    proc.stdout.on(
      "data",
      createLineSplitter((line) => this.handleLine(session, line))
    );
    proc.stderr.on("data", (chunk: Buffer) => {
      if (LOG_UCI) logger.trace(`uci:${config.name}`, "[stderr]", chunk.toString("utf8").trim());
    });
    proc.on("error", (error) => {
      if (this.session !== session) return;
      // Tagged with the search it hurts: the running one, else the one this process was started for.
      this.host.emit("error", {
        engineId: config.id,
        searchId: session.searchId ?? session.owner,
        message: error.message
      });
    });
    // `close`, not `exit`: the process can be reported gone before its last output (its error
    // message) has been read, and it would be lost. `close` comes once its output has all been read.
    proc.on("close", (code) => {
      if (this.session !== session) return;
      this.session = null;
      // The engine quit during a search (Stockfish 19 quits on an illegal move): the search ends
      // with an error, with the engine's reason if it gave one. Its lines would never come.
      const searchId = session.searchId;
      if (searchId) {
        session.searchId = null;
        this.flushInfos();
        const exit = code !== null ? ` (exit ${code})` : "";
        const reason = session.error ? `: ${session.error}` : ".";
        this.host.emit("error", {
          engineId: config.id,
          searchId,
          message: `${engineDisplayName(config.name)} quit during the search${exit}${reason}`
        });
      }
      const exit = code !== null ? ` (exit ${code})` : "";
      const knownReason = exitCodeReason(code);
      this.rejectLineWaiter(
        knownReason
          ? `Engine couldn't start${exit}: ${knownReason}.`
          : `Engine exited${exit}. For lc0 set the weights file in settings or add --weights=/path/to/net.pb.gz in args.`
      );
    });

    session.ready = (async () => {
      const identity = createUciIdentity();
      identity.options = session.supportedOptions;
      const uciOk = this.waitForLine(
        (line) => readHandshakeLine(identity, line),
        UCIOK_TIMEOUT_MS,
        UCIOK_TIMEOUT_MESSAGE
      );
      this.write("uci");
      await uciOk;
    })();
    // A failed startup nobody waits for any more (superseded) still ends that process.
    session.ready.catch(() => {
      if (this.session === session) void this.killSession();
    });
    return session;
  }

  /** Stops the running search and waits for its (discarded) bestmove, so the next one starts clean. */
  private async stopSearch(): Promise<void> {
    const session = this.session;
    if (!session?.searchId) {
      this.scheduleIdleShutdown();
      return;
    }
    session.searchId = null;
    const stopped = this.waitForLine(
      (line) => line.startsWith("bestmove"),
      STOP_BESTMOVE_MS,
      "stop timed out"
    );
    this.write("stop");
    try {
      await stopped;
    } catch {
      // No bestmove: the engine is stuck (or it had just sent one). Start over with a new process.
      if (this.session === session) void this.killSession();
    }
    this.scheduleIdleShutdown();
  }

  private async waitForReady(): Promise<void> {
    const readyOk = this.waitForLine(
      (line) => line === "readyok",
      READYOK_TIMEOUT_MS,
      "Timed out waiting for readyok after isready."
    );
    this.write("isready");
    await readyOk;
  }

  private scheduleIdleShutdown(): void {
    this.clearIdleTimer();
    if (!this.session) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (!this.session?.searchId) void this.killSession();
    }, IDLE_ENGINE_MS);
    this.idleTimer.unref();
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  write(command: string): void {
    const session = this.session;
    if (!session) return;
    if (LOG_UCI) logger.trace(`uci:${session.config.name}`, "→", command);
    writeUci(session.proc, command);
  }

  private waitForLine(
    predicate: (line: string) => boolean,
    timeoutMs: number,
    timeoutMessage: string
  ): Promise<void> {
    this.rejectLineWaiter("Superseded");
    return new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => settle(new Error(timeoutMessage)), timeoutMs);
      const settle = (error?: Error) => {
        clearTimeout(timeout);
        if (this.lineWaiter === waiter) this.lineWaiter = null;
        if (error) reject(error);
        else resolve();
      };
      const waiter: LineWaiter = { predicate, resolve: () => settle(), reject: settle };
      this.lineWaiter = waiter;
    });
  }

  private rejectLineWaiter(reason: string): void {
    this.lineWaiter?.reject(new Error(reason));
  }

  private handleLine(session: EngineSession, line: string): void {
    if (this.session !== session) return;
    const engine = session.config;
    if (LOG_UCI) logger.trace(`uci:${engine.name}`, "←", line);

    if (this.lineWaiter?.predicate(line)) {
      this.lineWaiter.resolve();
      return;
    }
    // A message, not search output (Stockfish's processors, threads and network, or an error).
    if (line.startsWith("info string ")) {
      if (line.includes("ERROR")) session.error ??= errorReason(line);
      return;
    }
    const searchId = session.searchId;
    if (!searchId) return;
    const bestMove = parseBestMove(engine.id, line);
    if (bestMove) {
      session.searchId = null;
      this.flushInfos();
      this.host.emit("bestmove", { ...bestMove, searchId });
      this.scheduleIdleShutdown();
      return;
    }
    const info = parseInfoLine(engine.id, line);
    // A search restarted with new Threads or Hash isn't relayed until it is as deep as it was.
    if (info && (info.depth ?? 0) >= this.depthFloor) this.queueInfo({ ...info, searchId });
  }

  /**
   * Keeps the newest line per MultiPV slot and relays them together, ~10 times a second. A
   * progress report (`info depth 31 currmove e2e4 currmovenumber 1`, no score or moves) doesn't
   * take the place of a line waiting in its slot (its score, or its moves when an engine sends
   * them apart): it would hide that line from the panel.
   */
  private queueInfo(info: EngineInfo): void {
    const slot = info.multipv ?? 1;
    const isLine = (entry: EngineInfo | undefined) => Boolean(entry?.score || entry?.pv?.length);
    if (isLine(info)) this.deepest = Math.max(this.deepest, info.depth ?? 0);
    if (isLine(info) || !isLine(this.pendingInfos.get(slot))) this.pendingInfos.set(slot, info);
    if (this.infoTimer) return;
    this.infoTimer = setTimeout(() => this.flushInfos(), ENGINE_INFO_INTERVAL_MS);
  }

  private flushInfos(): void {
    if (this.infoTimer) clearTimeout(this.infoTimer);
    this.infoTimer = null;
    const infos = [...this.pendingInfos.values()];
    this.pendingInfos.clear();
    for (const info of infos) this.host.emit("info", info);
  }

  private discardInfos(): void {
    if (this.infoTimer) clearTimeout(this.infoTimer);
    this.infoTimer = null;
    this.pendingInfos.clear();
  }
}

function sameShare(left: EngineShare | null, right: EngineShare): boolean {
  return left?.threads === right.threads && left.hashMb === right.hashMb;
}

/**
 * Owns the interactive engines — an engine game's opponent, and live analysis with one engine or
 * several at once — one process each (see EngineLane), and relays their output as typed events
 * tagged with the engine and search they belong to. An engine game, or analysis with one engine,
 * has the engines to itself: other engines' processes are shut down first (lc0 can't hold its
 * network in memory twice). Analysis searches started `together` run side by side, splitting
 * threads and memory as Settings say (engine-shares.ts). Game review and draw probes run their own
 * short-lived processes.
 */
export class EngineManager extends EventEmitter<EngineEvents> {
  /** Each engine's process, by engine id. */
  private lanes = new Map<string, EngineLane>();
  /** Engines whose latest request is a live analysis not stopped since, and whether on a GPU. */
  private analysing = new Map<string, boolean>();
  /** A draw probe running alone: searches requested meanwhile start after it. */
  private exclusive: Promise<unknown> = Promise.resolve();
  /** Cancels of running review jobs (cleared when each finishes). */
  private cancelledReviewIds = new Set<string>();
  /**
   * Cancels of jobs that aren't running: kept for one about to start (its cancel can reach main
   * before its request), but a cancel sent after its job finished is never cleared — so only the
   * latest few are kept, the oldest dropped first.
   */
  private earlyCancelledReviewIds = new Set<string>();
  private activeReviewIds = new Set<string>();
  private readonly host: LaneHost;
  /** When the user's engine work was last seen (see `userEngineIdleMs`). */
  private userWorkSeenAt = Number.NEGATIVE_INFINITY;

  constructor(options: EngineManagerOptions = {}) {
    super();
    this.host = {
      emit: (...args) => this.emit(...args),
      shareFor: (engineId) => this.shareFor(engineId),
      maia3: options.maia3 ?? noMaia3,
      random: options.random ?? Math.random
    };
  }

  cancelReview(reviewId: string): void {
    if (this.activeReviewIds.has(reviewId)) {
      this.cancelledReviewIds.add(reviewId);
      return;
    }
    this.earlyCancelledReviewIds.delete(reviewId);
    this.earlyCancelledReviewIds.add(reviewId);
    for (const stale of this.earlyCancelledReviewIds) {
      if (this.earlyCancelledReviewIds.size <= MAX_EARLY_REVIEW_CANCELS) break;
      this.earlyCancelledReviewIds.delete(stale);
    }
  }

  isReviewCancelled(reviewId: string): boolean {
    return this.cancelledReviewIds.has(reviewId) || this.earlyCancelledReviewIds.has(reviewId);
  }

  clearReviewCancellation(reviewId: string): void {
    this.cancelledReviewIds.delete(reviewId);
    this.earlyCancelledReviewIds.delete(reviewId);
  }

  /** A review job started / finished (so closing the window can cancel what's running). */
  trackReview(reviewId: string, active: boolean): void {
    this.userWorkSeenAt = Date.now();
    if (active) this.activeReviewIds.add(reviewId);
    else this.activeReviewIds.delete(reviewId);
  }

  /**
   * How long (ms) the user's engine work has been idle: 0 while a review or position analysis runs
   * or an interactive engine searches (live analysis, an engine game's move); since the last one
   * was requested or seen otherwise (Infinity before any). Read only, for background work that
   * yields to the user (the puzzle generation queue, which asks about once a second).
   */
  userEngineIdleMs(now: number = Date.now()): number {
    if (this.activeReviewIds.size > 0 || [...this.lanes.values()].some((lane) => lane.searching)) {
      this.userWorkSeenAt = now;
      return 0;
    }
    return Math.max(0, now - this.userWorkSeenAt);
  }

  cancelAllReviews(): void {
    for (const reviewId of this.activeReviewIds) this.cancelReview(reviewId);
  }

  /** Spawns the engine, waits for `uciok` and reports its id (Maia: loads it and asks it once). */
  async testEngine(idOrConfig: string | EngineConfig): Promise<EngineTestResult> {
    const config = typeof idOrConfig === "string" ? engineConfigForId(idOrConfig) : idOrConfig;
    if (config?.runtime === "maia3") return this.testMaia3();
    try {
      assertSpawnable(config);
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }

    return new Promise((resolve) => {
      const proc = spawnUciProcess(config);
      const identity = createUciIdentity();
      let settled = false;
      const finish = (result: EngineTestResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        stopUciProcess(proc);
        resolve(result);
      };
      const timeout = setTimeout(
        () =>
          finish({
            ok: false,
            error: "Timed out waiting for uciok (NN engines such as lc0 may need --weights)"
          }),
        TEST_UCIOK_TIMEOUT_MS
      );

      proc.stdout.on(
        "data",
        createLineSplitter((line) => {
          if (!readHandshakeLine(identity, line)) return;
          finish({
            ok: true,
            name: identity.name,
            author: identity.author,
            isHumanPrediction: isHumanPredictionEngine(identity)
          });
        })
      );
      proc.on("exit", (code, signal) => {
        const knownReason = exitCodeReason(code);
        finish({
          ok: false,
          error: signal
            ? "Engine exited during handshake (terminated)."
            : knownReason
              ? `Engine couldn't start (code ${code}): ${knownReason}.`
              : `Engine exited during handshake (code ${code ?? 0}). Check args and weights path.`
        });
      });
      proc.on("error", (error) => finish({ ok: false, error: error.message }));
      writeUci(proc, "uci");
    });
  }

  /**
   * Warms Maia 3 (opens its host and loads the model, ~4 s the first time) with one position;
   * its identity is CSSLab's model, not a UCI handshake.
   */
  private async testMaia3(): Promise<EngineTestResult> {
    try {
      await this.host
        .maia3()
        .evaluate(
          [{ fen: START_FEN, eloSelf: MAIA3_DEFAULT_RATING, eloOppo: MAIA3_DEFAULT_RATING }],
          { priority: "game" }
        );
      return { ok: true, ...MAIA3_IDENTITY, isHumanPrediction: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }

  private lane(engineId: string): EngineLane {
    let lane = this.lanes.get(engineId);
    if (!lane) {
      lane = new EngineLane(this.host);
      this.lanes.set(engineId, lane);
    }
    return lane;
  }

  /**
   * `engineId` gets the engines to itself: every other engine's process shuts down (and stops
   * counting in the analysis split). Resolves once they exited, with what a search there waits for.
   */
  private alone(engineId: string): Promise<unknown> {
    for (const id of this.analysing.keys()) if (id !== engineId) this.analysing.delete(id);
    const others = [...this.lanes].filter(([id]) => id !== engineId);
    return Promise.all([this.exclusive, ...others.map(([, lane]) => lane.dispose())]);
  }

  /** Searches for the engine's move in an engine game (Maia's: see `EngineLane.playMaia`). */
  start(input: StartEngineGameInput): Promise<void> {
    this.userWorkSeenAt = Date.now();
    const gate = this.alone(input.engineId);
    this.analysing.delete(input.engineId);
    const lane = this.lane(input.engineId);
    if (engineConfigForId(input.engineId)?.runtime === "maia3") return lane.playMaia(input, gate);
    return lane.search(
      { kind: "game", engineId: input.engineId, searchId: input.searchId },
      (session) => {
        // A new game (or a position that doesn't continue the last one) resets the engine's state.
        if (!continuesGame(session.lastGame, input)) lane.write("ucinewgame");
        session.lastGame = { gameKey: input.gameKey, fen: input.fen, moves: [...input.moves] };
        return () => {
          lane.write(positionCommand(input.fen, input.moves));
          if (input.clock) {
            const { wtime, btime, winc, binc } = input.clock;
            lane.write(
              `go wtime ${Math.max(1, Math.round(wtime))} btime ${Math.max(1, Math.round(btime))} ` +
                `winc ${Math.max(0, Math.round(winc))} binc ${Math.max(0, Math.round(binc))}`
            );
          } else if (input.depth) lane.write(`go depth ${input.depth}`);
          else lane.write(`go movetime ${input.moveTimeMs ?? 1000}`);
        };
      },
      gate
    );
  }

  /**
   * Starts a MultiPV search for the live analysis panel: until stopped, or to the depth / for the
   * time asked for (its best move then ends it). `fresh` (Restart) clears the engine's hash first
   * (`ucinewgame`, then the `isready` every search waits for); otherwise what it found earlier in
   * this process carries over. `together`: other engines analysing go on beside it (their threads
   * and memory shared out again); otherwise it has the engines to itself.
   */
  startAnalysis(input: StartLiveAnalysisInput): Promise<void> {
    this.userWorkSeenAt = Date.now();
    const { engineId } = input;
    const multipv = Math.max(1, Math.min(Math.round(input.multipv ?? 3), 5));
    const gate = input.together ? this.exclusive : this.alone(engineId);
    const config = engineConfigForId(engineId);
    const joined = !this.analysing.has(engineId);
    this.analysing.set(engineId, config ? isGpuEngine(config) : false);
    const lane = this.lane(engineId);
    const search = lane.search(
      { kind: "analysis", engineId, searchId: input.searchId },
      (session) => {
        if (session.multipv !== multipv && session.supportedOptions.has("MultiPV")) {
          lane.write(`setoption name MultiPV value ${multipv}`);
          session.multipv = multipv;
        }
        if (input.fresh) lane.write("ucinewgame");
        return () => {
          lane.write(positionCommand(input.fen, input.moves));
          if (input.depth) lane.write(`go depth ${input.depth}`);
          else if (input.moveTimeMs) lane.write(`go movetime ${input.moveTimeMs}`);
          else lane.write("go infinite");
        };
      },
      gate
    );
    if (joined) this.reshare(engineId);
    return search;
  }

  /**
   * Ends a search (the process stays warm for the next one): `searchId`'s, if it is still its
   * engine's latest request, else every engine's.
   */
  stop(searchId?: string): Promise<void> {
    if (searchId === undefined) {
      this.analysing.clear();
      return Promise.all([...this.lanes.values()].map((lane) => lane.stop())).then(ignore);
    }
    const found = [...this.lanes].find(([, lane]) => lane.latestSearchId === searchId);
    if (!found) return Promise.resolve();
    const [engineId, lane] = found;
    if (this.analysing.delete(engineId)) this.reshare(engineId);
    return lane.stop();
  }

  /**
   * Shuts `engineId`'s process down (its tab closed); engines analysing beside it take its share.
   * Its lane stays: added again at once, the engine's next process waits for this one's exit.
   */
  close(engineId: string): Promise<void> {
    const lane = this.lanes.get(engineId);
    if (this.analysing.delete(engineId)) this.reshare(engineId);
    return lane?.dispose() ?? Promise.resolve();
  }

  /**
   * Ends every search and shuts the engine processes down (window closed, quit, or before another
   * process of an engine runs: lc0 can't hold its network in memory twice). Resolves once they exited.
   */
  dispose(): Promise<void> {
    this.analysing.clear();
    return Promise.all([...this.lanes.values()].map((lane) => lane.dispose())).then(ignore);
  }

  /**
   * Runs `work` (a draw probe's own engine process) with the engines to itself: it starts once the
   * warm processes have exited, and searches requested meanwhile start after it finished.
   */
  runExclusive<T>(work: () => Promise<T>): Promise<T> {
    this.userWorkSeenAt = Date.now();
    const exited = this.dispose();
    const job = this.exclusive.then(() => exited).then(work);
    this.exclusive = job.catch(ignore);
    return job;
  }

  /**
   * The Threads and Hash `engineId`'s analysis runs with: its own settings while it analyses alone,
   * a share of them beside other engines (engine-shares.ts).
   */
  private shareFor(engineId: string): EngineShare {
    const running = [...this.analysing].map(([id, gpu]) => ({ id, gpu }));
    if (!this.analysing.has(engineId)) running.push({ id: engineId, gpu: false });
    const settings = analysisShareSettings();
    return (
      engineShares(running, settings).get(engineId) ?? {
        threads: settings.threads,
        hashMb: settings.hashMb
      }
    );
  }

  /** Engines analysing beside `changed` (started or stopped) take their new share. */
  private reshare(changed: string): void {
    for (const id of this.analysing.keys()) if (id !== changed) this.lanes.get(id)?.reshare();
  }
}
