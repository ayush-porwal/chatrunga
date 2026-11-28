import { create } from "zustand";
import type {
  ExplainBroadcastMoveInput,
  ExplainBroadcastMoveResult
} from "@chaturanga/shared/ipc/chaturanga-api";
import type { BroadcastCommentaryPayload } from "@chaturanga/shared/schemas/broadcast-commentary";
import type { BroadcastMoveCommentary } from "@chaturanga/shared/types/engine";

/**
 * The AI commentary of followed broadcast games while the app runs, by move (commentaryKey):
 * written once, then kept, so stepping through the game, switching tabs or boards and coming back
 * never asks again. With AI
 * commentary on, each live move is explained as it arrives (only the newest: a newer move cancels
 * the explanation still running for an older one); any move can be explained on request.
 */

type CommentaryPhase = "writing" | "ready" | "error";

/**
 * The engine's lines a move was explained with (UCI): the best from before it, the reply after it.
 * The prose may name their moves; they become links (CommentaryProse).
 */
export type CommentaryLines = { best: readonly string[]; reply: readonly string[] };

const NO_LINES: CommentaryLines = { best: [], reply: [] };

export type CommentaryEntry = {
  gameId: string;
  /** "24… Nf6" */
  label: string;
  /** The player who made the move. */
  moverName: string;
  phase: CommentaryPhase;
  /** Asked for by a live move arriving (a newer one replaces it while it runs), not by you. */
  auto: boolean;
  /** The running request's id, null once it ended. */
  requestId: string | null;
  commentary: BroadcastMoveCommentary | null;
  error: string | null;
  lines: CommentaryLines;
};

export const useBroadcastCommentaryStore = create<{
  entries: Partial<Record<string, CommentaryEntry>>;
}>(() => ({ entries: {} }));

/** What a request talks to: the desktop bridge, or a test double. */
export type CommentaryDeps = {
  explain: (input: ExplainBroadcastMoveInput) => Promise<ExplainBroadcastMoveResult>;
  cancel: (requestId: string) => void;
  newId: () => string;
};

export type CommentaryRequest = {
  key: string;
  gameId: string;
  label: string;
  moverName: string;
  auto: boolean;
  /** The move's facts; null when they couldn't be put together. */
  payload: BroadcastCommentaryPayload | null;
  /** The engine's lines in those facts, when it had any. */
  lines?: CommentaryLines;
};

const NO_ANSWER_ERROR = "OpenRouter didn't return commentary for this move.";
const REQUEST_ERROR = "The commentary couldn't be requested. Try again in a moment.";
const FACTS_ERROR = "This move's details couldn't be put together for the commentator.";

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
    deps?.cancel(entry.requestId);
    setEntry(key, null);
  }
}

/**
 * Explains a move once: a move already written (or being written) isn't asked again; one that
 * failed is asked again (Retry). A live move's request (`auto`) first cancels the game's older
 * live-move requests still running, so only the newest is explained.
 */
export async function requestCommentary(
  request: CommentaryRequest,
  deps: CommentaryDeps | null = desktopDeps()
): Promise<void> {
  const { key, payload } = request;
  const current = useBroadcastCommentaryStore.getState().entries[key];
  if (current?.phase === "writing" || current?.phase === "ready") return;
  if (request.auto) cancelCommentary(request.gameId, { autoOnly: true }, deps);
  const base: CommentaryEntry = {
    gameId: request.gameId,
    label: request.label,
    moverName: request.moverName,
    auto: request.auto,
    phase: "error",
    requestId: null,
    commentary: null,
    error: null,
    lines: request.lines ?? NO_LINES
  };
  if (!deps) {
    setEntry(key, { ...base, error: "Commentary needs the desktop app." });
    return;
  }
  if (!payload) {
    setEntry(key, { ...base, error: FACTS_ERROR });
    return;
  }
  const requestId = deps.newId();
  setEntry(key, { ...base, phase: "writing", requestId });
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

/** The followed game's live position, as the Moves tab's commentary last saw it. */
export type LiveTip = { gameId: string; board: number; tipId: string; length: number };

/**
 * Whether the live line moved on by a move since `previous` was seen on the same board and game:
 * then its newest move is the one to explain. The first sight of a game (joining it mid-way, the
 * Moves tab opening) and a move taken back explain nothing; a burst of moves explains only its last.
 */
export function isNewLiveMove(previous: LiveTip | null, next: LiveTip): boolean {
  if (!previous || previous.gameId !== next.gameId || previous.board !== next.board) return false;
  return next.tipId !== previous.tipId && next.length > 1 && next.length >= previous.length;
}
