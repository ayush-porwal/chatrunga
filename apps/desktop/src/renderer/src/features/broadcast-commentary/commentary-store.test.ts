import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExplainBroadcastMoveResult } from "@chaturanga/shared/ipc/chaturanga-api";
import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import type { CommentaryMoveAnalysis } from "@chaturanga/shared/types/engine";
import { AnalysisCancelled } from "../../ipc/move-analysis";
import {
  cancelCommentary,
  requestCommentary,
  useBroadcastCommentaryStore,
  type CommentaryDeps,
  type CommentaryRequest
} from "./commentary-store";

// The store only passes the payload through; its shape is the schema's concern.
const payload = { schemaVersion: 4 } as unknown as ReviewInsightPayload;
const analysis = {
  move: { bestLine: ["e2e4"], topLines: [{ multipv: 1, pv: ["e2e4"] }], replyLines: [] },
  moverCandidateLines: [],
  replyCandidateLines: []
} as unknown as CommentaryMoveAnalysis;

function move(ply: number, overrides: Partial<CommentaryRequest> = {}): CommentaryRequest {
  return {
    key: `g1:${ply}`,
    gameId: "g1",
    label: `${ply}`,
    moverName: "Carlsen",
    auto: true,
    move: { fenBefore: "fen", playedUci: "e2e4" },
    buildPayload: () => payload,
    ...overrides
  };
}

/** Once the analyses have answered and `times` explanations have been asked for. */
const explained = (deps: CommentaryDeps, times: number) =>
  vi.waitFor(() => expect(deps.explain).toHaveBeenCalledTimes(times));

/**
 * Each analysis answers at once (or is held until aborted with `holdAnalysis`), and each
 * explanation's answer is released by the test, so the running phases can be observed.
 */
function provider({ holdAnalysis = false } = {}) {
  const answers: Array<(result: ExplainBroadcastMoveResult) => void> = [];
  let ids = 0;
  const deps = {
    analyse: vi.fn<CommentaryDeps["analyse"]>(async (_move, { signal, onProgress }) => {
      onProgress?.({ engines: ["Stockfish"], done: 1, total: 4 });
      if (holdAnalysis)
        await new Promise((_resolve, reject) =>
          signal?.addEventListener("abort", () => reject(new AnalysisCancelled()))
        );
      return analysis;
    }),
    explain: vi.fn(
      () =>
        new Promise<ExplainBroadcastMoveResult>((resolve) => {
          answers.push(resolve);
        })
    ),
    cancel: vi.fn<(requestId: string) => void>(),
    newId: () => `r${++ids}`
  } satisfies CommentaryDeps;
  const answer = (index: number, prose: string) =>
    answers[index]({ commentary: { prose, providerModel: "m/x", generatedAt: 1 }, error: null });
  return { deps, answers, answer };
}

const entries = () => useBroadcastCommentaryStore.getState().entries;

describe("broadcast commentary store", () => {
  beforeEach(() => {
    useBroadcastCommentaryStore.setState({ entries: {} });
  });

  describe("requestCommentary", () => {
    it("analyses a move, writes its commentary once and keeps it", async () => {
      const { deps, answer } = provider();
      const done = requestCommentary(move(41), deps);
      expect(entries()["g1:41"]).toMatchObject({
        phase: "analysing",
        requestId: "r1",
        progress: { engines: ["Stockfish"], done: 1, total: 4 }
      });
      await explained(deps, 1);
      expect(entries()["g1:41"]).toMatchObject({
        phase: "writing",
        requestId: "r1",
        progress: null,
        lines: { top: [{ multipv: 1, pv: ["e2e4"] }], reply: [] }
      });
      expect(deps.analyse).toHaveBeenCalledWith(
        { fenBefore: "fen", playedUci: "e2e4" },
        expect.objectContaining({ requestId: "r1" })
      );
      expect(deps.explain).toHaveBeenCalledWith({ requestId: "r1", payload });
      answer(0, "Carlsen takes space.");
      await done;
      expect(entries()["g1:41"]).toMatchObject({
        phase: "ready",
        requestId: null,
        commentary: { prose: "Carlsen takes space." }
      });
      // Coming back to it (the tab, the board, Explain again) never asks again.
      await requestCommentary(move(41, { auto: false }), deps);
      expect(deps.explain).toHaveBeenCalledTimes(1);
    });

    it("doesn't ask twice while a move is being written, and retries a failed one", async () => {
      const { deps, answers } = provider();
      const first = requestCommentary(move(41, { auto: false }), deps);
      void requestCommentary(move(41, { auto: false }), deps);
      await explained(deps, 1);
      expect(deps.analyse).toHaveBeenCalledTimes(1);
      answers[0]({ commentary: null, error: "OpenRouter couldn't be reached." });
      await first;
      expect(entries()["g1:41"]).toMatchObject({
        phase: "error",
        error: "OpenRouter couldn't be reached."
      });
      void requestCommentary(move(41, { auto: false }), deps);
      await explained(deps, 2);
      expect(entries()["g1:41"]?.phase).toBe("writing");
    });

    it("explains only the newest live move: a newer one cancels the older one still running", async () => {
      const { deps, answer } = provider();
      const older = requestCommentary(move(41), deps);
      await explained(deps, 1);
      const newer = requestCommentary(move(42), deps);
      await explained(deps, 2);
      expect(deps.cancel).toHaveBeenCalledWith("r1");
      expect(entries()["g1:41"]).toBeUndefined();
      // The cancelled request's late answer is dropped.
      answer(0, "Too late.");
      answer(1, "Gukesh hits back.");
      await Promise.all([older, newer]);
      expect(Object.keys(entries())).toStrictEqual(["g1:42"]);
      expect(entries()["g1:42"]?.commentary?.prose).toBe("Gukesh hits back.");
    });

    it("cancels a live move's analysis still running when a newer live move arrives", async () => {
      const { deps } = provider({ holdAnalysis: true });
      const older = requestCommentary(move(41), deps);
      void requestCommentary(move(42), deps);
      await older;
      expect(entries()["g1:41"]).toBeUndefined();
      expect(entries()["g1:42"]?.phase).toBe("analysing");
      expect(deps.explain).not.toHaveBeenCalled();
    });

    it("leaves a move you asked for running when a live move arrives", async () => {
      const { deps } = provider();
      void requestCommentary(move(30, { auto: false }), deps);
      void requestCommentary(move(42), deps);
      await explained(deps, 2);
      expect(deps.cancel).not.toHaveBeenCalled();
      expect(entries()["g1:30"]?.phase).toBe("writing");
    });

    it("says so without asking when the move's facts couldn't be put together", async () => {
      const { deps } = provider();
      await requestCommentary(move(41, { move: null }), deps);
      expect(deps.analyse).not.toHaveBeenCalled();
      expect(entries()["g1:41"]).toMatchObject({ phase: "error", error: expect.any(String) });
      await requestCommentary(move(42, { buildPayload: () => null }), deps);
      expect(deps.explain).not.toHaveBeenCalled();
      expect(entries()["g1:42"]).toMatchObject({ phase: "error", requestId: null });
    });

    it("ends on an error with Retry when the analysis or the bridge call fails", async () => {
      const { deps } = provider();
      await requestCommentary(move(41), {
        ...deps,
        analyse: () => Promise.reject(new Error("spawn ENOENT"))
      });
      expect(entries()["g1:41"]).toMatchObject({
        phase: "error",
        requestId: null,
        error: "The engines couldn't analyse this move. Try again in a moment."
      });
      await requestCommentary(move(42), {
        ...deps,
        explain: () => Promise.reject(new Error("IPC down"))
      });
      expect(entries()["g1:42"]).toMatchObject({ phase: "error", requestId: null });
    });
  });

  describe("cancelCommentary", () => {
    it("cancels and forgets the game's running requests and keeps what was written", async () => {
      const { deps, answer } = provider();
      const written = requestCommentary(move(40, { auto: false }), deps);
      await explained(deps, 1);
      answer(0, "Written.");
      await written;
      void requestCommentary(move(41, { auto: false }), deps);
      void requestCommentary(move(5, { key: "g2:5", gameId: "g2", auto: false }), deps);
      await explained(deps, 3);

      cancelCommentary("g1", {}, deps);
      expect(deps.cancel).toHaveBeenCalledTimes(1);
      expect(deps.cancel).toHaveBeenCalledWith("r2");
      expect(Object.keys(entries()).sort()).toStrictEqual(["g1:40", "g2:5"]);
    });
  });
});
