import { create } from "zustand";
import type {
  ExplainBroadcastMoveInput,
  ExplainBroadcastMoveResult
} from "@chaturanga/shared/ipc/chaturanga-api";
import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import type {
  BroadcastMoveCommentary,
  CommentaryLines,
  CommentaryMoveAnalysis
} from "@chaturanga/shared/types/engine";
import {
  AnalysisCancelled,
  analyseMoveForCommentary,
  analysisFailure
} from "../../ipc/move-analysis";
import {
  analysisLines,
  withPreviousComments,
  withToolLines,
  type PreviousComment
} from "../game-review/review-facts";

/**
 * The AI commentary of followed broadcast games while the app runs, by move (commentaryKey):
 * written once, then kept, so stepping through the game, switching tabs or boards and coming back
 * never asks again. Each move is first analysed in depth by the engines (its options, threat,
 * plans and a second opinion), then explained from those facts. Requests are queued, never dropped
 * for a newer one: the move on the board (the focus) goes first, then the newest queued move (the
 * live edge), then older ones. One queued move is analysed at a time, and the focus may start
 * alongside it. Explaining holds no slot: main runs one engine search at a time across comments
 * (commentary/engine-oracle.ts), the focus's first, so explanations wait for the engine there.
 */

/** `loading`: the move is queued, being analysed, or being explained. */
type CommentaryPhase = "loading" | "ready" | "error";

const NO_LINES: CommentaryLines = { top: [], reply: [] };

export type CommentaryEntry = {
  gameId: string;
  /** The move's ply and SAN (the game's earlier comments go with a later move's request). */
  ply: number;
  san: string;
  /** "24… Nf6" */
  label: string;
  /** The player who made the move. */
  moverName: string;
  phase: CommentaryPhase;
  /** The running request's id; null while queued and once it ended. */
  requestId: string | null;
  commentary: BroadcastMoveCommentary | null;
  error: string | null;
  /** The lines the move was explained with (its prose's moves link to them). */
  lines: CommentaryLines;
};

export const useBroadcastCommentaryStore = create<{
  entries: Partial<Record<string, CommentaryEntry>>;
}>(() => ({ entries: {} }));

/** What a request talks to: the desktop bridge, or a test double. */
export type CommentaryDeps = {
  analyse: typeof analyseMoveForCommentary;
  explain: (input: ExplainBroadcastMoveInput) => Promise<ExplainBroadcastMoveResult>;
  /** Cancels a running explanation (the analysis is cancelled through its signal). */
  cancel: (requestId: string) => void;
  newId: () => string;
};

export type CommentaryRequest = {
  key: string;
  gameId: string;
  ply: number;
  san: string;
  label: string;
  moverName: string;
  /** Asks again for a move already explained (Explain again), replacing its commentary. */
  again?: boolean;
  /** The move to analyse; null when it couldn't be read. */
  move: { fenBefore: string; playedUci: string } | null;
  /** The move's facts from its analysis; null when they don't fit together. */
  buildPayload: (analysis: CommentaryMoveAnalysis) => ReviewInsightPayload | null;
};

const NO_ANSWER_ERROR = "OpenRouter didn't return commentary for this move.";
const REQUEST_ERROR = "The commentary couldn't be requested. Try again in a moment.";
const FACTS_ERROR = "This move's details couldn't be put together for the commentator.";

/** A request in the queue, then running; `settle` ends its requestCommentary promise. */
type Job = {
  key: string;
  request: CommentaryRequest;
  move: NonNullable<CommentaryRequest["move"]>;
  deps: CommentaryDeps;
  /** Order of arrival (the newer of two moves at one ply goes first). */
  seq: number;
  settle: () => void;
};

/** At most this many analyses run at once: one queued move's, and the focus's beside it. */
const MAX_ANALYSES = 2;

/** Waiting for an analysis slot, by key. */
const queue = new Map<string, Job>();
/** Being analysed. */
const analysing = new Set<Job>();
/** Started and not yet ended (analysed or explained), by request id: aborted to cancel them. */
const running = new Map<string, { job: Job; controller: AbortController }>();
/** The move on the board's key: its request goes first. */
let focusKey: string | null = null;
let arrivals = 0;

function setEntry(key: string, entry: CommentaryEntry | null): void {
  useBroadcastCommentaryStore.setState((state) => {
    const entries = { ...state.entries };
    if (entry) entries[key] = entry;
    else delete entries[key];
    return { entries };
  });
}

function patchEntry(key: string, requestId: string | null, patch: Partial<CommentaryEntry>): void {
  const current = useBroadcastCommentaryStore.getState().entries[key];
  if (current?.requestId === requestId) setEntry(key, { ...current, ...patch });
}

function desktopDeps(): CommentaryDeps | null {
  const api = window.chaturanga;
  if (!api) return null;
  return {
    analyse: analyseMoveForCommentary,
    explain: (input) => api.commentary.explainBroadcastMove(input),
    cancel: (requestId) =>
      void api.commentary.cancelBroadcastMove(requestId).catch(() => undefined),
    newId: () => crypto.randomUUID()
  };
}

/** The move on the board (null: none): its request starts first, beside a running one. */
export function setCommentaryFocus(key: string | null): void {
  focusKey = key;
  pump();
}

/**
 * Cancels and forgets the queued and running requests of `gameId`. Finished entries stay. A late
 * answer of a cancelled request finds no entry and is dropped.
 */
export function cancelCommentary(gameId: string): void {
  for (const job of [...queue.values()]) {
    if (job.request.gameId !== gameId) continue;
    queue.delete(job.key);
    setEntry(job.key, null);
    job.settle();
  }
  for (const [requestId, { job, controller }] of [...running]) {
    if (job.request.gameId !== gameId) continue;
    running.delete(requestId);
    controller.abort();
    job.deps.cancel(requestId);
    if (useBroadcastCommentaryStore.getState().entries[job.key]?.requestId === requestId)
      setEntry(job.key, null);
  }
}

/**
 * Explains a move once: a move already explained (or queued, analysed or written) isn't asked
 * again unless `again` asks to replace its commentary; one that failed is asked again (Retry). The
 * request waits in the queue for its analysis (see {@link nextJob}); the promise ends with it.
 */
export function requestCommentary(
  request: CommentaryRequest,
  deps: CommentaryDeps | null = desktopDeps()
): Promise<void> {
  const { key, move } = request;
  const current = useBroadcastCommentaryStore.getState().entries[key];
  if (current?.phase === "loading" || (current?.phase === "ready" && !request.again))
    return Promise.resolve();
  const base: CommentaryEntry = {
    gameId: request.gameId,
    ply: request.ply,
    san: request.san,
    label: request.label,
    moverName: request.moverName,
    phase: "error",
    requestId: null,
    commentary: null,
    error: null,
    lines: NO_LINES
  };
  if (!deps) {
    setEntry(key, { ...base, error: "Commentary needs the desktop app." });
    return Promise.resolve();
  }
  if (!move) {
    setEntry(key, { ...base, error: FACTS_ERROR });
    return Promise.resolve();
  }
  setEntry(key, { ...base, phase: "loading" });
  return new Promise((settle) => {
    queue.set(key, { key, request, move, deps, seq: ++arrivals, settle });
    pump();
  });
}

/**
 * The next request to analyse, if a slot is free: the focus while fewer than two analyses run
 * (never behind the queue), else the newest queued move (the highest ply) while no other queued
 * move is being analysed.
 */
function nextJob(): Job | null {
  if (analysing.size >= MAX_ANALYSES) return null;
  const focus = focusKey === null ? undefined : queue.get(focusKey);
  if (focus) return focus;
  for (const job of analysing) if (job.key !== focusKey) return null;
  let next: Job | null = null;
  for (const job of queue.values()) {
    if (!next || job.request.ply > next.request.ply) next = job;
    else if (job.request.ply === next.request.ply && job.seq > next.seq) next = job;
  }
  return next;
}

/** Starts what the free slots allow. */
function pump(): void {
  for (let job = nextJob(); job; job = nextJob()) {
    queue.delete(job.key);
    analysing.add(job);
    void run(job);
  }
}

async function run(job: Job): Promise<void> {
  const { key, request, deps } = job;
  const requestId = deps.newId();
  const controller = new AbortController();
  running.set(requestId, { job, controller });
  patchEntry(key, null, { requestId });
  try {
    const analysis = await analyse(job, requestId, controller.signal);
    if (!analysis) return;
    const built = request.buildPayload(analysis);
    if (!built) {
      patchEntry(key, requestId, { phase: "error", requestId: null, error: FACTS_ERROR });
      return;
    }
    const lines = analysisLines(analysis);
    patchEntry(key, requestId, { lines });
    const payload = withPreviousComments(built, previousComments(request.gameId));
    await explain(key, requestId, payload, { deps, lines });
  } catch (error) {
    patchEntry(key, requestId, { phase: "error", requestId: null, error: analysisFailure(error) });
  } finally {
    running.delete(requestId);
    job.settle();
  }
}

/**
 * The move's analysis (null when it failed, its entry saying why, or was cancelled), holding an
 * analysis slot until it ends.
 */
async function analyse(
  job: Job,
  requestId: string,
  signal: AbortSignal
): Promise<CommentaryMoveAnalysis | null> {
  try {
    // Broadcast moves are evaluated with the Analysis engine (not Game review's).
    return await job.deps.analyse(job.move, { requestId, signal, engine: "analysis" });
  } catch (error) {
    // Cancelled: the entry is gone already.
    if (!(error instanceof AnalysisCancelled))
      patchEntry(job.key, requestId, {
        phase: "error",
        requestId: null,
        error: analysisFailure(error)
      });
    return null;
  } finally {
    analysing.delete(job);
    pump();
  }
}

/** The game's written comments, for a later move's request. */
function previousComments(gameId: string): PreviousComment[] {
  return Object.values(useBroadcastCommentaryStore.getState().entries).flatMap((entry) =>
    entry?.gameId === gameId && entry.commentary
      ? [{ ply: entry.ply, san: entry.san, text: entry.commentary.prose }]
      : []
  );
}

/**
 * The explanation of an analysed move, into its entry (when it is still the running request), with
 * the lines its tools looked at after the analysis's (`lines`).
 */
async function explain(
  key: string,
  requestId: string,
  payload: ReviewInsightPayload,
  { deps, lines }: { deps: CommentaryDeps; lines: CommentaryLines }
): Promise<void> {
  try {
    const answer = await deps.explain({ requestId, payload, focus: key === focusKey });
    if (answer.cancelled) return;
    patchEntry(
      key,
      requestId,
      answer.commentary
        ? {
            phase: "ready",
            requestId: null,
            commentary: answer.commentary,
            lines: withToolLines(lines, answer.commentary.lines)
          }
        : { phase: "error", requestId: null, error: answer.error ?? NO_ANSWER_ERROR }
    );
  } catch {
    patchEntry(key, requestId, { phase: "error", requestId: null, error: REQUEST_ERROR });
  }
}
