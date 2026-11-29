import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExplainBroadcastMoveResult } from "@chaturanga/shared/ipc/chaturanga-api";
import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import type { CommentaryMoveAnalysis } from "@chaturanga/shared/types/engine";
import { AnalysisCancelled } from "../../ipc/move-analysis";
import {
  cancelCommentary,
  requestCommentary,
  setCommentaryFocus,
  useBroadcastCommentaryStore,
  type CommentaryDeps,
  type CommentaryRequest
} from "./commentary-store";

// The store only passes the payload through (adding the game's earlier comments); its shape is
// the schema's concern.
const payloadFor = (ply: number) =>
  ({ schemaVersion: 4, game: { ply } }) as unknown as ReviewInsightPayload;
const analysis = {
  move: { bestLine: ["e2e4"], topLines: [{ multipv: 1, pv: ["e2e4"] }], replyLines: [] },
  moverCandidateLines: [],
  replyCandidateLines: []
} as unknown as CommentaryMoveAnalysis;

function move(ply: number, overrides: Partial<CommentaryRequest> = {}): CommentaryRequest {
  return {
    key: `g1:${ply}`,
    gameId: "g1",
    ply,
    san: "Nf3",
    label: `${ply}`,
    moverName: "Carlsen",
    move: { fenBefore: "fen", playedUci: "e2e4" },
    buildPayload: () => payloadFor(ply),
    ...overrides
  };
}

/** Once the analyses have answered and `times` explanations have been asked for. */
const explained = (deps: CommentaryDeps, times: number) =>
  vi.waitFor(() => expect(deps.explain).toHaveBeenCalledTimes(times));

/**
 * Each analysis answers at once (or, with `holdAnalysis`, when the test releases it by request id,
 * or rejects once aborted), and each explanation's answer is released by the test (a cancelled one
 * answers `cancelled`, as main does), so the running phases can be observed.
 */
function provider({ holdAnalysis = false } = {}) {
  const answers: Array<(result: ExplainBroadcastMoveResult) => void> = [];
  const answersById = new Map<string, (result: ExplainBroadcastMoveResult) => void>();
  const heldAnalyses = new Map<string, () => void>();
  let ids = 0;
  const deps = {
    analyse: vi.fn<CommentaryDeps["analyse"]>(async (_move, { requestId, signal }) => {
      if (holdAnalysis)
        await new Promise<void>((resolve, reject) => {
          heldAnalyses.set(requestId, resolve);
          signal?.addEventListener("abort", () => {
            heldAnalyses.delete(requestId);
            reject(new AnalysisCancelled());
          });
        });
      return analysis;
    }),
    explain: vi.fn(
      ({ requestId }: { requestId: string }) =>
        new Promise<ExplainBroadcastMoveResult>((resolve) => {
          answers.push(resolve);
          answersById.set(requestId, resolve);
        })
    ),
    cancel: vi.fn((requestId: string) =>
      answersById.get(requestId)?.({ commentary: null, error: null, cancelled: true })
    ),
    newId: () => `r${++ids}`
  } satisfies CommentaryDeps;
  const answer = (index: number, prose: string) =>
    answers[index]({ commentary: { prose, providerModel: "m/x", generatedAt: 1 }, error: null });
  /** The request ids whose analyses are running (held), in the order they started. */
  const analysing = () => [...heldAnalyses.keys()];
  /** Lets the held analysis of `requestId` answer. */
  const finishAnalysis = (requestId: string) => {
    heldAnalyses.get(requestId)?.();
    heldAnalyses.delete(requestId);
  };
  return { deps, answers, answer, analysing, finishAnalysis };
}

const entries = () => useBroadcastCommentaryStore.getState().entries;
/** The move whose request `requestId` is. */
const keyRunning = (requestId: string) =>
  Object.keys(entries()).find((key) => entries()[key]?.requestId === requestId);

/** Every request a test made: each ends (cancelled at the latest) before the next test. */
const asked: Array<Promise<void>> = [];
const ask = (...args: Parameters<typeof requestCommentary>) => {
  const done = requestCommentary(...args);
  asked.push(done);
  return done;
};

describe("broadcast commentary store", () => {
  beforeEach(() => {
    useBroadcastCommentaryStore.setState({ entries: {} });
  });

  afterEach(async () => {
    setCommentaryFocus(null);
    cancelCommentary("g1");
    cancelCommentary("g2");
    await Promise.all(asked.splice(0));
  });

  describe("requestCommentary", () => {
    it("analyses a move, writes its commentary once and keeps it", async () => {
      const { deps, answer } = provider();
      const done = ask(move(41), deps);
      expect(entries()["g1:41"]).toMatchObject({ phase: "loading", requestId: "r1" });
      await explained(deps, 1);
      expect(entries()["g1:41"]).toMatchObject({
        phase: "loading",
        requestId: "r1",
        lines: { top: [{ multipv: 1, pv: ["e2e4"] }], reply: [] }
      });
      expect(deps.analyse).toHaveBeenCalledWith(
        { fenBefore: "fen", playedUci: "e2e4" },
        expect.objectContaining({ requestId: "r1", engine: "analysis" })
      );
      expect(deps.explain).toHaveBeenCalledWith({
        requestId: "r1",
        payload: payloadFor(41),
        focus: false
      });
      answer(0, "Carlsen takes space.");
      await done;
      expect(entries()["g1:41"]).toMatchObject({
        phase: "ready",
        requestId: null,
        commentary: { prose: "Carlsen takes space." }
      });
      // Coming back to it (the tab, the board, Explain again) never asks again.
      await ask(move(41), deps);
      expect(deps.explain).toHaveBeenCalledTimes(1);
    });

    it("sends the game's last comments with a later move, and links the lines its tools looked at", async () => {
      const { deps, answers } = provider();
      for (const [index, ply] of [37, 39, 41, 43].entries()) {
        const done = ask(move(ply), deps);
        await explained(deps, index + 1);
        answers[index]({
          commentary: { prose: `Comment ${ply}.`, providerModel: "m/x", generatedAt: 1 },
          error: null
        });
        await done;
      }
      void ask(move(5, { key: "g2:5", gameId: "g2" }), deps);
      const later = ask(move(45), deps);
      await explained(deps, 6);
      // The game's three latest comments before the move, oldest first; another game's aren't sent.
      expect(deps.explain).toHaveBeenLastCalledWith({
        requestId: "r6",
        focus: false,
        payload: {
          ...payloadFor(45),
          previousComments: [39, 41, 43].map((ply) => ({
            moveNumberSan: `${Math.ceil(ply / 2)}.`,
            san: "Nf3",
            text: `Comment ${ply}.`
          }))
        }
      });
      answers[5]({
        commentary: {
          prose: "Nf3 again.",
          providerModel: "m/x",
          generatedAt: 1,
          lines: { top: [], reply: [{ multipv: 1, pv: ["d7d5", "c2c4"] }] }
        },
        error: null
      });
      await later;
      expect(entries()["g1:45"]?.lines).toStrictEqual({
        top: [{ multipv: 1, pv: ["e2e4"] }],
        reply: [{ multipv: 1, pv: ["d7d5", "c2c4"] }]
      });
    });

    it("doesn't ask twice while a move is being written, and retries a failed one", async () => {
      const { deps, answers } = provider();
      const first = ask(move(41), deps);
      void ask(move(41), deps);
      await explained(deps, 1);
      expect(deps.analyse).toHaveBeenCalledTimes(1);
      answers[0]({ commentary: null, error: "OpenRouter couldn't be reached." });
      await first;
      expect(entries()["g1:41"]).toMatchObject({
        phase: "error",
        error: "OpenRouter couldn't be reached."
      });
      void ask(move(41), deps);
      await explained(deps, 2);
      expect(entries()["g1:41"]?.phase).toBe("loading");
    });

    it("queues a blitz of live moves: none is cancelled, and every one is explained", async () => {
      const { deps, answers, analysing, finishAnalysis } = provider({ holdAnalysis: true });
      const blitz = [41, 42, 43, 44].map((ply) => ask(move(ply), deps));
      // One queued move is analysed at a time; the rest wait, shown as loading.
      expect(analysing()).toStrictEqual(["r1"]);
      expect(entries()["g1:42"]).toMatchObject({ phase: "loading", requestId: null });
      // Then the newest (the live edge) before the older ones.
      const order: Array<string | undefined> = [];
      for (const requestId of ["r1", "r2", "r3", "r4"]) {
        await vi.waitFor(() => expect(analysing()).toStrictEqual([requestId]));
        order.push(keyRunning(requestId));
        finishAnalysis(requestId);
      }
      expect(order).toStrictEqual(["g1:41", "g1:44", "g1:43", "g1:42"]);
      await explained(deps, 4);
      for (const [index, resolve] of answers.entries())
        resolve({
          commentary: { prose: `Comment ${index}.`, providerModel: "m/x", generatedAt: 1 },
          error: null
        });
      await Promise.all(blitz);
      expect(deps.cancel).not.toHaveBeenCalled();
      for (const ply of [41, 42, 43, 44]) expect(entries()[`g1:${ply}`]?.phase).toBe("ready");
    });

    it("analyses the move on the board first, beside the running analysis, and one queued move at a time", async () => {
      const { deps, analysing, finishAnalysis } = provider({ holdAnalysis: true });
      void ask(move(41), deps);
      void ask(move(42), deps);
      void ask(move(43), deps);
      expect(analysing()).toStrictEqual(["r1"]);
      // Stepping to an older queued move: it starts at once, not behind the queue or the running one.
      setCommentaryFocus("g1:42");
      expect(analysing()).toStrictEqual(["r1", "r2"]);
      expect(entries()["g1:42"]?.requestId).toBe("r2");
      // The running analysis isn't preempted, and no third one starts.
      expect(entries()["g1:41"]?.requestId).toBe("r1");
      expect(entries()["g1:43"]).toMatchObject({ phase: "loading", requestId: null });
      // Another move asked for on the board waits for a slot, then goes first.
      void ask(move(30), deps);
      void ask(move(31), deps);
      setCommentaryFocus("g1:30");
      expect(analysing()).toHaveLength(2);
      finishAnalysis("r2");
      await vi.waitFor(() => expect(entries()["g1:30"]?.requestId).toBe("r3"));
      // The focus's analysis runs beside the queued move's, never a second queued one.
      expect(analysing()).toStrictEqual(["r1", "r3"]);
      // Explaining holds no slot: the queue moves on while r2 is being explained (no longer the
      // move on the board, so its engine searches don't go first in main).
      await explained(deps, 1);
      expect(deps.explain).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: "r2", focus: false })
      );
      finishAnalysis("r1");
      await vi.waitFor(() => expect(entries()["g1:43"]?.requestId).toBe("r4"));
      expect(analysing()).toStrictEqual(["r3", "r4"]);
      expect(entries()["g1:31"]).toMatchObject({ phase: "loading", requestId: null });
      // The move on the board's explanation asks for the engine's first turn.
      finishAnalysis("r3");
      await vi.waitFor(() =>
        expect(deps.explain).toHaveBeenCalledWith(
          expect.objectContaining({ requestId: "r3", focus: true })
        )
      );
    });

    it("explains a move again on request, replacing what was written", async () => {
      const { deps, answer } = provider();
      const first = ask(move(41), deps);
      await explained(deps, 1);
      answer(0, "First take.");
      await first;
      const again = ask(move(41, { again: true }), deps);
      expect(entries()["g1:41"]).toMatchObject({ phase: "loading", commentary: null });
      // Asking again while it runs doesn't start another.
      void ask(move(41, { again: true }), deps);
      await explained(deps, 2);
      expect(deps.analyse).toHaveBeenCalledTimes(2);
      answer(1, "Second take.");
      await again;
      expect(entries()["g1:41"]?.commentary?.prose).toBe("Second take.");
    });

    it("says so without asking when the move's facts couldn't be put together", async () => {
      const { deps } = provider();
      await ask(move(41, { move: null }), deps);
      expect(deps.analyse).not.toHaveBeenCalled();
      expect(entries()["g1:41"]).toMatchObject({ phase: "error", error: expect.any(String) });
      await ask(move(42, { buildPayload: () => null }), deps);
      expect(deps.explain).not.toHaveBeenCalled();
      expect(entries()["g1:42"]).toMatchObject({ phase: "error", requestId: null });
    });

    it("ends on an error with Retry when the analysis or the bridge call fails", async () => {
      const { deps } = provider();
      await ask(move(41), {
        ...deps,
        analyse: () => Promise.reject(new Error("spawn ENOENT"))
      });
      expect(entries()["g1:41"]).toMatchObject({
        phase: "error",
        requestId: null,
        error: "The engines couldn't analyse this move. Try again in a moment."
      });
      await ask(move(42), {
        ...deps,
        explain: () => Promise.reject(new Error("IPC down"))
      });
      expect(entries()["g1:42"]).toMatchObject({ phase: "error", requestId: null });
    });
  });

  describe("cancelCommentary", () => {
    it("cancels and forgets the game's running requests and keeps what was written", async () => {
      const { deps, answer } = provider();
      const written = ask(move(40), deps);
      await explained(deps, 1);
      answer(0, "Written.");
      await written;
      void ask(move(41), deps);
      void ask(move(5, { key: "g2:5", gameId: "g2" }), deps);
      await explained(deps, 3);

      cancelCommentary("g1");
      expect(deps.cancel).toHaveBeenCalledTimes(1);
      expect(deps.cancel).toHaveBeenCalledWith("r2");
      expect(Object.keys(entries()).sort()).toStrictEqual(["g1:40", "g2:5"]);
    });

    it("cancels the game's queued requests too: they never start", async () => {
      const { deps, analysing } = provider({ holdAnalysis: true });
      const requests = [41, 42, 43].map((ply) => ask(move(ply), deps));
      expect(analysing()).toStrictEqual(["r1"]);
      cancelCommentary("g1");
      await Promise.all(requests);
      expect(deps.cancel).toHaveBeenCalledTimes(1);
      expect(deps.analyse).toHaveBeenCalledTimes(1);
      expect(entries()).toStrictEqual({});
      // The slot is free again.
      void ask(move(5, { key: "g2:5", gameId: "g2" }), deps);
      expect(analysing()).toStrictEqual(["r2"]);
    });
  });
});
