import type {
  CommentaryEngineSetting,
  CommentaryMoveAnalysis
} from "@chaturanga/shared/types/engine";
import { ipcErrorMessage } from "@/lib/ipc-error";

/**
 * A move's deep analysis for its AI commentary (main's engines.analyseMoveForCommentary), shared by
 * Game review's coach and a broadcast's commentator. Aborting `signal` cancels the analysis in main
 * and rejects with {@link AnalysisCancelled}.
 */

/** The analysis was cancelled (the user moved on): not a failure to show. */
export class AnalysisCancelled extends Error {
  constructor() {
    super("Analysis cancelled");
  }
}

export async function analyseMoveForCommentary(
  move: { fenBefore: string; playedUci: string },
  {
    requestId,
    signal,
    engine
  }: {
    requestId: string;
    signal?: AbortSignal;
    /** Whose engine setting evaluates: Game review's (default) or Analysis's (broadcasts). */
    engine?: CommentaryEngineSetting;
  }
): Promise<CommentaryMoveAnalysis> {
  const api = window.chaturanga;
  if (!api) throw new Error("Commentary needs the desktop app.");
  if (signal?.aborted) throw new AnalysisCancelled();
  const cancel = () => void api.engines.cancelReview(requestId).catch(() => undefined);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const analysis = await api.engines.analyseMoveForCommentary({
      requestId,
      ...move,
      ...(engine ? { engine } : {})
    });
    if (signal?.aborted) throw new AnalysisCancelled();
    return analysis;
  } catch (error) {
    if (signal?.aborted) throw new AnalysisCancelled();
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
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
