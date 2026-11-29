import { afterEach, describe, expect, it, vi } from "vitest";
import { AnalysisCancelled, analyseMoveForCommentary, analysisFailure } from "./move-analysis";

const MOVE = { fenBefore: "start", playedUci: "e2e4" };

/** The desktop bridge's engines. */
function stubBridge(analyse: () => Promise<unknown>) {
  const cancelReview = vi.fn().mockResolvedValue(undefined);
  const analyseMoveForCommentary = vi.fn(analyse);
  vi.stubGlobal("window", { chaturanga: { engines: { analyseMoveForCommentary, cancelReview } } });
  return { cancelReview, analyseMoveForCommentary };
}

describe("analyseMoveForCommentary (renderer)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks main for the move's analysis", async () => {
    const bridge = stubBridge(async () => ({ engineName: "sf" }));
    await expect(analyseMoveForCommentary(MOVE, { requestId: "r1" })).resolves.toStrictEqual({
      engineName: "sf"
    });
    expect(bridge.analyseMoveForCommentary).toHaveBeenCalledWith({ requestId: "r1", ...MOVE });
    expect(bridge.cancelReview).not.toHaveBeenCalled();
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
