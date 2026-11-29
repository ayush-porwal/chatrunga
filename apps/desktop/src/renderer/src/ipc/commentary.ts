import type {
  GenerateCommentaryInput,
  GenerateCommentaryResult
} from "@chaturanga/shared/ipc/chaturanga-api";

/**
 * Asks main for commentary. With `signal`, aborting it cancels the request in main (its tools'
 * engine searches and its provider calls) and resolves it as cancelled.
 */
export async function requestRendererCommentary(
  input: Omit<GenerateCommentaryInput, "requestId">,
  signal?: AbortSignal
): Promise<GenerateCommentaryResult> {
  const bridge = window.chaturanga?.commentary;
  if (!bridge?.generate) throw new Error("Desktop commentary bridge unavailable");
  if (!signal) return bridge.generate(input);
  if (signal.aborted) return { commentary: [], error: null, cancelled: true };
  const requestId = crypto.randomUUID();
  const cancel = () => void bridge.cancelGenerate(requestId).catch(() => undefined);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    return await bridge.generate({ ...input, requestId });
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/** Keep provider/IPC details out of the UI; error text must never echo secrets. */
export function rendererCommentaryError(error: unknown): string {
  void error;
  return "Commentary couldn't be requested. Try again in a moment.";
}
