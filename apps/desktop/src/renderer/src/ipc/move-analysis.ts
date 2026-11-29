import type { CommentaryMoveAnalysis, MoveAnalysisProgress } from "@chaturanga/shared/types/engine";
import { ipcErrorMessage } from "@/lib/ipc-error";

/**
 * A move's deep analysis for its AI commentary (main's engines.analyseMoveForCommentary), shared by
 * Game review's coach and a broadcast's commentator. Progress is relayed as it comes; aborting
 * `signal` cancels the analysis in main and rejects with {@link AnalysisCancelled}.
 */

/** The analysis was cancelled (the user moved on): not a failure to show. */
export class AnalysisCancelled extends Error {
  constructor() {
    super("Analysis cancelled");
  }
}

/** The progress the UI shows: the engines at work and how far they have got. */
export type AnalysisProgress = Pick<MoveAnalysisProgress, "engines" | "done" | "total">;

export async function analyseMoveForCommentary(
  move: { fenBefore: string; playedUci: string },
  {
    requestId,
    signal,
    onProgress
  }: {
    requestId: string;
    signal?: AbortSignal;
    onProgress?: (progress: AnalysisProgress) => void;
  }
): Promise<CommentaryMoveAnalysis> {
  const api = window.chaturanga;
  if (!api) throw new Error("Commentary needs the desktop app.");
  if (signal?.aborted) throw new AnalysisCancelled();
  const unsubscribe = api.events.onMoveAnalysisProgress((progress) => {
    if (progress.requestId !== requestId) return;
    onProgress?.({ engines: progress.engines, done: progress.done, total: progress.total });
  });
  const cancel = () => void api.engines.cancelReview(requestId).catch(() => undefined);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const analysis = await api.engines.analyseMoveForCommentary({ requestId, ...move });
    if (signal?.aborted) throw new AnalysisCancelled();
    return analysis;
  } catch (error) {
    if (signal?.aborted) throw new AnalysisCancelled();
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
    unsubscribe();
  }
}

/** "Analysing with Stockfish 17.1, Maia 3 and Lc0…" (just "Analysing…" before the engines are known). */
export function analysingLabel(progress: AnalysisProgress | null): string {
  const names = progress?.engines ?? [];
  if (!names.length) return "Analysing…";
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `Analysing with ${list}…`;
}

const ANALYSIS_FAILED = "The engines couldn't analyse this move. Try again in a moment.";

/**
 * Why the analysis failed, safe to show: that no engine is installed, else a general message
 * (main's other messages can name paths and processes).
 */
export function analysisFailure(error: unknown): string {
  const message = ipcErrorMessage(error);
  return message.startsWith("No engine is installed") ? message : ANALYSIS_FAILED;
}
