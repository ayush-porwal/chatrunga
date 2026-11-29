import { afterEach, describe, expect, it, vi } from "vitest";
import type { MoveAnalysisProgress } from "@chaturanga/shared/types/engine";
import {
  AnalysisCancelled,
  analyseMoveForCommentary,
  analysingLabel,
  analysisFailure
} from "./move-analysis";

const MOVE = { fenBefore: "start", playedUci: "e2e4" };

/** The desktop bridge's engines and events, with the progress listener kept for the test. */
function stubBridge(analyse: () => Promise<unknown>) {
  let listener: ((progress: MoveAnalysisProgress) => void) | null = null;
  const unsubscribe = vi.fn();
  const cancelReview = vi.fn().mockResolvedValue(undefined);
  const analyseMoveForCommentary = vi.fn(analyse);
  vi.stubGlobal("window", {
    chaturanga: {
      engines: { analyseMoveForCommentary, cancelReview },
      events: {
        onMoveAnalysisProgress: (callback: (progress: MoveAnalysisProgress) => void) => {
          listener = callback;
          return unsubscribe;
        }
      }
    }
  });
  return {
    emit: (progress: MoveAnalysisProgress) => listener?.(progress),
    unsubscribe,
    cancelReview,
    analyseMoveForCommentary
  };
}

describe("analyseMoveForCommentary (renderer)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks main, relays this request's progress only, and stops listening", async () => {
    let finish: (value: unknown) => void = () => undefined;
    const bridge = stubBridge(() => new Promise((resolve) => (finish = resolve)));
    const seen: number[] = [];
    const result = analyseMoveForCommentary(MOVE, {
      requestId: "r1",
      onProgress: (progress) => seen.push(progress.done)
    });
    bridge.emit({ requestId: "other", engines: ["sf"], done: 9, total: 9 });
    bridge.emit({ requestId: "r1", engines: ["sf"], done: 1, total: 3 });
    finish({ engineName: "sf" });
    await expect(result).resolves.toStrictEqual({ engineName: "sf" });
    expect(bridge.analyseMoveForCommentary).toHaveBeenCalledWith({ requestId: "r1", ...MOVE });
    expect(seen).toStrictEqual([1]);
    expect(bridge.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("cancels in main when aborted, and reports the cancel rather than a failure", async () => {
    let fail: (error: Error) => void = () => undefined;
    const bridge = stubBridge(() => new Promise((_resolve, reject) => (fail = reject)));
    const controller = new AbortController();
    const result = analyseMoveForCommentary(MOVE, { requestId: "r2", signal: controller.signal });
    controller.abort();
    fail(new Error("Analysis cancelled"));
    await expect(result).rejects.toBeInstanceOf(AnalysisCancelled);
    expect(bridge.cancelReview).toHaveBeenCalledWith("r2");
    await expect(
      analyseMoveForCommentary(MOVE, { requestId: "r3", signal: controller.signal })
    ).rejects.toBeInstanceOf(AnalysisCancelled);
  });

  it("needs the desktop app", async () => {
    vi.stubGlobal("window", {});
    await expect(analyseMoveForCommentary(MOVE, { requestId: "r4" })).rejects.toThrow(
      /desktop app/
    );
  });
});

describe("analysingLabel", () => {
  it("names the engines at work", () => {
    expect(analysingLabel(null)).toBe("Analysing…");
    expect(analysingLabel({ engines: ["Stockfish 17.1"], done: 0, total: 3 })).toBe(
      "Analysing with Stockfish 17.1…"
    );
    expect(
      analysingLabel({ engines: ["Stockfish 17.1", "Maia 3", "Lc0"], done: 0, total: 6 })
    ).toBe("Analysing with Stockfish 17.1, Maia 3 and Lc0…");
  });
});

describe("analysisFailure", () => {
  it("says when no engine is installed, and nothing more specific otherwise", () => {
    expect(
      analysisFailure(
        new Error(
          "Error invoking remote method 'engines:analyseMoveForCommentary': Error: No engine is installed to analyse the move."
        )
      )
    ).toBe("No engine is installed to analyse the move.");
    expect(analysisFailure(new Error("spawn /Users/me/stockfish ENOENT"))).toBe(
      "The engines couldn't analyse this move. Try again in a moment."
    );
  });
});
