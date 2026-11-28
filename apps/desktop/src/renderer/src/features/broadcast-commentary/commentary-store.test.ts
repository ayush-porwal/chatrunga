import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExplainBroadcastMoveResult } from "@chaturanga/shared/ipc/chaturanga-api";
import type { BroadcastCommentaryPayload } from "@chaturanga/shared/schemas/broadcast-commentary";
import {
  cancelCommentary,
  isNewLiveMove,
  requestCommentary,
  useBroadcastCommentaryStore,
  type CommentaryDeps,
  type CommentaryRequest,
  type LiveTip
} from "./commentary-store";

// The store only passes the payload through; its shape is the schema's concern.
const payload = { schemaVersion: 1 } as unknown as BroadcastCommentaryPayload;

function move(ply: number, overrides: Partial<CommentaryRequest> = {}): CommentaryRequest {
  return {
    key: `g1:${ply}`,
    gameId: "g1",
    label: `${ply}`,
    moverName: "Carlsen",
    auto: true,
    payload,
    ...overrides
  };
}

/** Each call's answer is released by the test, so the running phase can be observed. */
function provider() {
  const answers: Array<(result: ExplainBroadcastMoveResult) => void> = [];
  let ids = 0;
  const deps = {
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

  describe("isNewLiveMove", () => {
    const tip = (tipId: string, length: number, overrides: Partial<LiveTip> = {}): LiveTip => ({
      gameId: "g1",
      board: 1,
      tipId,
      length,
      ...overrides
    });

    it("explains a move that arrives while watching, never the moves already there", () => {
      expect(isNewLiveMove(null, tip("n40", 41))).toBe(false);
      expect(isNewLiveMove(tip("n40", 41), tip("n40", 41))).toBe(false);
      expect(isNewLiveMove(tip("n40", 41), tip("n41", 42))).toBe(true);
    });

    it("explains only the newest of a burst, and nothing for a move taken back or another game", () => {
      // Catching up three moves at once: the caller explains the tip only.
      expect(isNewLiveMove(tip("n40", 41), tip("n43", 44))).toBe(true);
      expect(isNewLiveMove(tip("n41", 42), tip("n40", 41))).toBe(false);
      expect(isNewLiveMove(tip("n40", 41), tip("m2", 3, { gameId: "g2" }))).toBe(false);
      expect(isNewLiveMove(tip("n40", 41), tip("n41", 42, { board: 2 }))).toBe(false);
      expect(isNewLiveMove(tip("root", 1), tip("root", 1))).toBe(false);
    });
  });

  describe("requestCommentary", () => {
    it("writes a move's commentary once and keeps it", async () => {
      const { deps, answer } = provider();
      const done = requestCommentary(move(41), deps);
      expect(entries()["g1:41"]).toMatchObject({ phase: "writing", requestId: "r1" });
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
      expect(deps.explain).toHaveBeenCalledTimes(1);
      answers[0]({ commentary: null, error: "OpenRouter couldn't be reached." });
      await first;
      expect(entries()["g1:41"]).toMatchObject({
        phase: "error",
        error: "OpenRouter couldn't be reached."
      });
      void requestCommentary(move(41, { auto: false }), deps);
      expect(deps.explain).toHaveBeenCalledTimes(2);
      expect(entries()["g1:41"]?.phase).toBe("writing");
    });

    it("explains only the newest live move: a newer one cancels the older one still running", async () => {
      const { deps, answer } = provider();
      const older = requestCommentary(move(41), deps);
      const newer = requestCommentary(move(42), deps);
      expect(deps.cancel).toHaveBeenCalledWith("r1");
      expect(entries()["g1:41"]).toBeUndefined();
      // The cancelled request's late answer is dropped.
      answer(0, "Too late.");
      answer(1, "Gukesh hits back.");
      await Promise.all([older, newer]);
      expect(Object.keys(entries())).toStrictEqual(["g1:42"]);
      expect(entries()["g1:42"]?.commentary?.prose).toBe("Gukesh hits back.");
    });

    it("leaves a move you asked for running when a live move arrives", () => {
      const { deps } = provider();
      void requestCommentary(move(30, { auto: false }), deps);
      void requestCommentary(move(42), deps);
      expect(deps.cancel).not.toHaveBeenCalled();
      expect(entries()["g1:30"]?.phase).toBe("writing");
    });

    it("says so without asking when the move's facts couldn't be put together", async () => {
      const { deps } = provider();
      await requestCommentary(move(41, { payload: null }), deps);
      expect(deps.explain).not.toHaveBeenCalled();
      expect(entries()["g1:41"]).toMatchObject({ phase: "error", error: expect.any(String) });
    });

    it("ends on an error with Retry when the bridge call fails", async () => {
      const deps: CommentaryDeps = {
        explain: () => Promise.reject(new Error("IPC down")),
        cancel: vi.fn(),
        newId: () => "r1"
      };
      await requestCommentary(move(41), deps);
      expect(entries()["g1:41"]).toMatchObject({ phase: "error", requestId: null });
    });
  });

  describe("cancelCommentary", () => {
    it("cancels and forgets the game's running requests and keeps what was written", async () => {
      const { deps, answer } = provider();
      const written = requestCommentary(move(40, { auto: false }), deps);
      answer(0, "Written.");
      await written;
      void requestCommentary(move(41, { auto: false }), deps);
      void requestCommentary(move(5, { key: "g2:5", gameId: "g2", auto: false }), deps);

      cancelCommentary("g1", {}, deps);
      expect(deps.cancel).toHaveBeenCalledTimes(1);
      expect(deps.cancel).toHaveBeenCalledWith("r2");
      expect(Object.keys(entries()).sort()).toStrictEqual(["g1:40", "g2:5"]);
    });
  });
});
