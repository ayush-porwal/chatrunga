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
  analysisFailure,
  type AnalysisProgress
} from "../../ipc/move-analysis";
import { analysisLines } from "../game-review/review-facts";

/**
 * The AI commentary of followed broadcast games while the app runs, by move (commentaryKey):
 * written once, then kept, so stepping through the game, switching tabs or boards and coming back
 * never asks again. Each move is first analysed in depth by the engines (its options, threat,
 * plans and a second opinion), then explained from those facts. With AI commentary on, each live
 * move is explained as it arrives (only the newest: a newer move cancels the analysis or
 * explanation still running for an older one); any move can be explained on request.
 */

type CommentaryPhase = "analysing" | "writing" | "ready" | "error";

const NO_LINES: CommentaryLines = { top: [], reply: [] };

export type CommentaryEntry = {
  gameId: string;
  /** "24… Nf6" */
  label: string;
  /** The player who made the move. */
  moverName: string;
  phase: CommentaryPhase;
  /** While analysing: the engines at work and how far they have got (null until they report). */
  progress: AnalysisProgress | null;
  /** Asked for by a live move arriving (a newer one replaces it while it runs), not by you. */
  auto: boolean;
  /** The running request's id, null once it ended. */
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
  label: string;
  moverName: string;
  auto: boolean;
  /** The move to analyse; null when it couldn't be read. */
  move: { fenBefore: string; playedUci: string } | null;
  /** The move's facts from its analysis; null when they don't fit together. */
  buildPayload: (analysis: CommentaryMoveAnalysis) => ReviewInsightPayload | null;
};

const NO_ANSWER_ERROR = "OpenRouter didn't return commentary for this move.";
const REQUEST_ERROR = "The commentary couldn't be requested. Try again in a moment.";
const FACTS_ERROR = "This move's details couldn't be put together for the commentator.";

/** The running requests' analyses, by request id (aborted to cancel them). */
const analyses = new Map<string, AbortController>();

function setEntry(key: string, entry: CommentaryEntry | null): void {
  useBroadcastCommentaryStore.setState((state) => {
    const entries = { ...state.entries };
    if (entry) entries[key] = entry;
    else delete entries[key];
    return { entries };
  });
}

function patchEntry(key: string, requestId: string, patch: Partial<CommentaryEntry>): void {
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

/**
 * Cancels and forgets the running requests of `gameId` (every game's with null); with `autoOnly`,
 * only those a live move asked for. Finished entries stay. A late answer of a cancelled request
 * finds no entry and is dropped.
 */
export function cancelCommentary(
  gameId: string | null,
  { autoOnly = false }: { autoOnly?: boolean } = {},
  deps: CommentaryDeps | null = desktopDeps()
): void {
  for (const [key, entry] of Object.entries(useBroadcastCommentaryStore.getState().entries)) {
    if (!entry?.requestId || (gameId !== null && entry.gameId !== gameId)) continue;
    if (autoOnly && !entry.auto) continue;
    analyses.get(entry.requestId)?.abort();
    deps?.cancel(entry.requestId);
    setEntry(key, null);
  }
}

/**
 * Explains a move once: a move already explained (or being analysed or written) isn't asked
 * again; one that failed is asked again (Retry). A live move's request (`auto`) first cancels the
 * game's older live-move requests still running, so only the newest is explained.
 */
export async function requestCommentary(
  request: CommentaryRequest,
  deps: CommentaryDeps | null = desktopDeps()
): Promise<void> {
  const { key } = request;
  const current = useBroadcastCommentaryStore.getState().entries[key];
  if (current && current.phase !== "error") return;
  if (request.auto) cancelCommentary(request.gameId, { autoOnly: true }, deps);
  const base: CommentaryEntry = {
    gameId: request.gameId,
    label: request.label,
    moverName: request.moverName,
    auto: request.auto,
    phase: "error",
    progress: null,
    requestId: null,
    commentary: null,
    error: null,
    lines: NO_LINES
  };
  if (!deps) {
    setEntry(key, { ...base, error: "Commentary needs the desktop app." });
    return;
  }
  if (!request.move) {
    setEntry(key, { ...base, error: FACTS_ERROR });
    return;
  }
  const requestId = deps.newId();
  const controller = new AbortController();
  analyses.set(requestId, controller);
  setEntry(key, { ...base, phase: "analysing", requestId });
  try {
    const analysis = await deps.analyse(request.move, {
      requestId,
      signal: controller.signal,
      onProgress: (progress) => patchEntry(key, requestId, { progress })
    });
    const payload = request.buildPayload(analysis);
    if (!payload) {
      patchEntry(key, requestId, { phase: "error", requestId: null, error: FACTS_ERROR });
      return;
    }
    patchEntry(key, requestId, {
      phase: "writing",
      progress: null,
      lines: analysisLines(analysis)
    });
    await explain(key, requestId, payload, deps);
  } catch (error) {
    // Cancelled: the entry is gone already.
    if (error instanceof AnalysisCancelled) return;
    patchEntry(key, requestId, { phase: "error", requestId: null, error: analysisFailure(error) });
  } finally {
    analyses.delete(requestId);
  }
}

/** The explanation of an analysed move, into its entry (when it is still the running request). */
async function explain(
  key: string,
  requestId: string,
  payload: ReviewInsightPayload,
  deps: CommentaryDeps
): Promise<void> {
  try {
    const answer = await deps.explain({ requestId, payload });
    if (answer.cancelled) return;
    patchEntry(
      key,
      requestId,
      answer.commentary
        ? { phase: "ready", requestId: null, commentary: answer.commentary }
        : { phase: "error", requestId: null, error: answer.error ?? NO_ANSWER_ERROR }
    );
  } catch {
    patchEntry(key, requestId, { phase: "error", requestId: null, error: REQUEST_ERROR });
  }
}
