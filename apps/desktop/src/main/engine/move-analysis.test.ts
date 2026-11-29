import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CommentaryMoveAnalysis, EngineConfig } from "@chaturanga/shared/types/engine";
import type { Maia3Evaluator, Maia3Query } from "@chaturanga/shared/engine/maia3";
import {
  analyseMoveForCommentary,
  commentaryEnginesFor,
  MoveAnalysisRuns,
  type CommentaryEngines
} from "./move-analysis";

const FIXTURE = join(__dirname, "__fixtures__", "fake-commentary-uci.mjs");
/** 1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6, before 4. Ng5. */
const BEFORE = "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
const AFTER = "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4";
const OPTIONS = { depth: 12, moveTimeMs: 200 };

function engine(id: string, log: string, extra: string[] = [], overrides = {}): EngineConfig {
  return {
    id,
    name: id,
    executablePath: process.execPath,
    workingDirectory: null,
    weightsPath: null,
    imagePath: null,
    args: [FIXTURE, log, ...extra],
    protocol: "uci",
    runtime: "custom-uci",
    isAvailable: true,
    isDefault: false,
    createdAt: 0,
    updatedAt: 0,
    ...overrides
  };
}

function logFile(): string {
  const path = join(mkdtempSync(join(tmpdir(), "commentary-analysis-")), "uci.log");
  writeFileSync(path, "");
  return path;
}

/** Maia 3 with fixed policies for the two positions; every call is recorded. */
function fakeMaia(fail = false): { evaluator: Maia3Evaluator; calls: Maia3Query[][] } {
  const calls: Maia3Query[][] = [];
  const policies: Record<string, Record<string, number>> = {
    [BEFORE]: { f3g5: 0.35, d2d3: 0.3, e1g1: 0.2, c2c3: 0.06, h2h3: 0.01 },
    [AFTER]: { d7d5: 0.5, f8c5: 0.15, h7h6: 0.1, a7a6: 0.02 }
  };
  return {
    calls,
    evaluator: {
      isInstalled: () => true,
      dispose: () => undefined,
      evaluate: async (queries) => {
        calls.push([...queries]);
        if (fail) throw new Error("Maia host crashed");
        return queries.map((query) => ({ policy: policies[query.fen] ?? {}, value: 0.55 }));
      }
    }
  };
}

const goCommands = (log: string) =>
  readFileSync(log, "utf8")
    .split("\n")
    .filter((line) => line.startsWith("go"));

describe("analyseMoveForCommentary (scripted engines)", () => {
  it("searches the move, Maia's likely moves, the replies and the threat, then asks the second engine", async () => {
    const log = logFile();
    const secondLog = logFile();
    const maia = fakeMaia();
    const { analysis, complete } = await analyseMoveForCommentary(
      { fenBefore: BEFORE, playedUci: "f3g5" },
      {
        primary: engine("sf", log, ["Stockfish 17.1"]),
        maia: maia.evaluator,
        secondary: engine("lc0", secondLog, ["Lc0 v0.31"])
      },
      { ...OPTIONS, threads: 2, hashMb: 64 }
    );

    expect(complete).toBe(true);
    // Before, the human-likely moves outside the MultiPV (the played one among them), after, the
    // likely reply outside it, and the threat; every search stops at the depth or the time.
    expect(goCommands(log)).toStrictEqual([
      "go depth 12 movetime 200",
      "go depth 12 movetime 200 searchmoves f3g5 c2c3",
      "go depth 12 movetime 200",
      "go depth 12 movetime 200 searchmoves h7h6",
      "go depth 12 movetime 200"
    ]);
    expect(goCommands(secondLog)).toStrictEqual(["go depth 12 movetime 200"]);
    expect(readFileSync(log, "utf8")).toContain("setoption name Threads value 2");
    // Maia reads both positions at its top rating, for both sides.
    expect(maia.calls).toStrictEqual([
      [
        { fen: BEFORE, eloSelf: 2600, eloOppo: 2600 },
        { fen: AFTER, eloSelf: 2600, eloOppo: 2600 }
      ]
    ]);

    expect(analysis.engineName).toBe("Stockfish 17.1");
    expect(analysis.search).toStrictEqual(OPTIONS);
    expect(analysis.move.topLines.map((line) => line.pv[0])).toStrictEqual([
      "e1g1",
      "d2d3",
      "b1c3",
      "c4f7"
    ]);
    expect(analysis.moverCandidateLines.map((line) => line.pv[0])).toStrictEqual(["f3g5", "c2c3"]);
    expect(analysis.move.replyLines?.map((line) => line.pv[0])).toStrictEqual([
      "d7d5",
      "f8c5",
      "c6d4"
    ]);
    expect(analysis.replyCandidateLines.map((line) => line.pv[0])).toStrictEqual(["h7h6"]);
    expect(analysis.threat?.fen).toBe(
      "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 5 4"
    );
    expect(analysis.threat?.line.pv).toStrictEqual(["g5f7", "d8e7", "f7h8", "d7d5"]);
    expect(analysis.second).toMatchObject({ engineName: "Lc0 v0.31" });
    expect(analysis.second?.lines[0].pv[0]).toBe("e1g1");
    expect(analysis.maia?.rating).toBe(2600);
    expect(analysis.maia?.before.slice(0, 2)).toStrictEqual([
      { uci: "f3g5", prob: 0.35 },
      { uci: "d2d3", prob: 0.3 }
    ]);

    // The move, review-shaped: outside the MultiPV, so its own line is its exact value.
    const { move } = analysis;
    expect(move).toMatchObject({
      nodeId: "",
      ply: 7,
      san: "Ng5",
      playedMove: "f3g5",
      fenAfter: AFTER,
      bestMove: "e1g1",
      playedRank: null
    });
    expect(move.verification?.playedLine?.pv[0]).toBe("f3g5");
    expect(move.moverPrediction).toMatchObject({ rating: 2600, playedRank: 1 });
    expect(move.wdlBefore).toStrictEqual({ win: 200, draw: 700, loss: 100 });
    expect(move.assessment?.policy).toBeTypeOf("number");
  });

  it("goes on without Maia or a second engine that fails, and says it is incomplete", async () => {
    const log = logFile();
    const maia = fakeMaia(true);
    const { analysis, complete } = await analyseMoveForCommentary(
      { fenBefore: BEFORE, playedUci: "f3g5" },
      {
        primary: engine("sf", log),
        maia: maia.evaluator,
        secondary: engine("lc0", logFile(), ["Lc0", "crash"])
      },
      OPTIONS
    );
    expect(complete).toBe(false);
    expect(analysis.maia).toBeNull();
    expect(analysis.second).toBeNull();
    expect(analysis.move.moverPrediction).toBeUndefined();
    // Without Maia only the played move needs its own search.
    expect(goCommands(log)[1]).toBe("go depth 12 movetime 200 searchmoves f3g5");
  });

  it("stops when cancelled", async () => {
    const log = logFile();
    const analysis = analyseMoveForCommentary(
      { fenBefore: BEFORE, playedUci: "f3g5" },
      { primary: engine("sf", log), maia: null, secondary: null },
      // Cancelled once the engine has been asked to search.
      { ...OPTIONS, shouldCancel: () => goCommands(log).length > 0 }
    );
    await expect(analysis).rejects.toThrow(/cancelled/);
    expect(goCommands(log)).toHaveLength(1);
  });

  it("drops Maia's queued request when cancelled", async () => {
    const log = logFile();
    const signals: (AbortSignal | undefined)[] = [];
    const maia: Maia3Evaluator = {
      isInstalled: () => true,
      dispose: () => undefined,
      // Queued behind other work: answers only when its request is aborted.
      evaluate: (_queries, options) =>
        new Promise((_resolve, reject) => {
          signals.push(options?.signal);
          options?.signal?.addEventListener("abort", () => reject(options.signal?.reason));
        })
    };
    const analysis = analyseMoveForCommentary(
      { fenBefore: BEFORE, playedUci: "f3g5" },
      { primary: engine("sf", log), maia, secondary: null },
      { ...OPTIONS, shouldCancel: () => goCommands(log).length > 0 }
    );
    await expect(analysis).rejects.toThrow(/cancelled/);
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(true);
  });

  it("refuses a move that can't be played", async () => {
    await expect(
      analyseMoveForCommentary(
        { fenBefore: BEFORE, playedUci: "e1e3" },
        { primary: engine("sf", logFile()), maia: null, secondary: null },
        OPTIONS
      )
    ).rejects.toThrow(/can't be played/);
  });
});

describe("MoveAnalysisRuns", () => {
  const engines: CommentaryEngines = {
    primary: engine("sf", "unused"),
    maia: null,
    secondary: null
  };
  const result = { engineName: "sf" } as CommentaryMoveAnalysis;
  const request = (requestId: string, cancelled: Set<string> = new Set()) => ({
    requestId,
    fenBefore: BEFORE,
    playedUci: "f3g5",
    engines,
    options: OPTIONS,
    isCancelled: (id: string) => cancelled.has(id)
  });

  it("joins a request for a move being analysed and keeps a complete analysis", async () => {
    let calls = 0;
    let finish: () => void = () => undefined;
    const runs = new MoveAnalysisRuns(async () => {
      calls += 1;
      await new Promise<void>((resolve) => (finish = resolve));
      return { analysis: result, complete: true };
    });
    const first = runs.run(request("a"));
    const second = runs.run(request("b"));
    finish();
    await expect(first).resolves.toBe(result);
    await expect(second).resolves.toBe(result);
    await expect(runs.run(request("c"))).resolves.toBe(result);
    expect(calls).toBe(1);
  });

  it("runs an incomplete analysis again next time", async () => {
    let calls = 0;
    const runs = new MoveAnalysisRuns(async () => {
      calls += 1;
      return { analysis: result, complete: false };
    });
    await runs.run(request("a"));
    await runs.run(request("b"));
    expect(calls).toBe(2);
  });

  it("stops a joined run only once every request waiting for it is cancelled", async () => {
    const cancelled = new Set<string>();
    const checks: boolean[] = [];
    let finish: () => void = () => undefined;
    const runs = new MoveAnalysisRuns(async (_input, _engines, options) => {
      await new Promise<void>((resolve) => (finish = resolve));
      checks.push(options.shouldCancel?.() === true);
      cancelled.add("b");
      checks.push(options.shouldCancel?.() === true);
      return { analysis: result, complete: false };
    });
    const first = runs.run(request("a", cancelled));
    const second = runs.run(request("b", cancelled));
    cancelled.add("a");
    finish();
    await Promise.all([first, second]);
    expect(checks).toStrictEqual([false, true]);
  });
});

describe("commentaryEnginesFor", () => {
  const maia = fakeMaia().evaluator;
  const sf = engine("sf", "x", [], { isDefault: true });
  const lc0 = engine("lc0", "x", [], { weightsPath: "/nets/t3.pb.gz" });
  const maiaRow = engine("maia", "x", [], { runtime: "maia3", isHumanPrediction: true });

  it("takes the review engine, Maia when installed and the second engine of Settings", () => {
    expect(
      commentaryEnginesFor(
        [maiaRow, lc0, sf],
        { defaultEngineId: null, analysisEngineId: null, commentarySecondEngineId: "lc0" },
        maia
      )
    ).toStrictEqual({ primary: sf, maia, secondary: lc0 });
    const reckless = engine("reckless", "x");
    expect(
      commentaryEnginesFor(
        [sf, reckless],
        { defaultEngineId: "reckless", analysisEngineId: null, commentarySecondEngineId: null },
        null
      )
    ).toStrictEqual({ primary: reckless, maia: null, secondary: null });
  });

  it("evaluates with Stockfish, not a network engine set as the default", () => {
    const stockfish = engine("sf-managed", "x", [], { name: "Stockfish (managed)" });
    const reckless = engine("reckless", "x");
    expect(
      commentaryEnginesFor(
        [lc0, reckless, stockfish],
        { defaultEngineId: "lc0", analysisEngineId: null, commentarySecondEngineId: null },
        null
      )?.primary
    ).toBe(stockfish);
    expect(
      commentaryEnginesFor(
        [lc0, reckless],
        { defaultEngineId: "lc0", analysisEngineId: null, commentarySecondEngineId: null },
        null
      )?.primary
    ).toBe(reckless);
    expect(
      commentaryEnginesFor(
        [lc0],
        { defaultEngineId: "lc0", analysisEngineId: null, commentarySecondEngineId: null },
        null
      )?.primary
    ).toBe(lc0);
  });

  it("takes Analysis's engine for a broadcast, Game review's otherwise", () => {
    const reckless = engine("reckless", "x");
    const settings = {
      defaultEngineId: "reckless",
      analysisEngineId: "sf",
      commentarySecondEngineId: null
    };
    expect(commentaryEnginesFor([sf, reckless], settings, null, "analysis")?.primary).toBe(sf);
    expect(commentaryEnginesFor([sf, reckless], settings, null)?.primary).toBe(reckless);
  });

  it("never uses Maia's row, an engine that can't run, or the evaluation engine twice", () => {
    const missing = { ...lc0, isAvailable: false };
    expect(
      commentaryEnginesFor(
        [sf, missing, maiaRow],
        { defaultEngineId: "maia", analysisEngineId: null, commentarySecondEngineId: "maia" },
        { ...maia, isInstalled: () => false }
      )
    ).toStrictEqual({ primary: sf, maia: null, secondary: null });
    expect(
      commentaryEnginesFor(
        [sf],
        { defaultEngineId: "sf", analysisEngineId: null, commentarySecondEngineId: "sf" },
        null
      )?.secondary
    ).toBeNull();
    expect(
      commentaryEnginesFor(
        [maiaRow],
        { defaultEngineId: null, analysisEngineId: null, commentarySecondEngineId: null },
        null
      )
    ).toBeNull();
  });
});
