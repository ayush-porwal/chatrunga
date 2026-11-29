import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { EngineConfig } from "@chaturanga/shared/types/engine";
import type { Maia3Evaluator, Maia3Query } from "@chaturanga/shared/engine/maia3";
import {
  CommentaryCancelledError,
  createEngineOracle,
  createSearchSlot,
  type SearchSlot
} from "./engine-oracle";
import { createToolbox } from "./commentary-tools";
import { AFTER, BEFORE } from "./__fixtures__/fake-oracle";

const FIXTURE = join(__dirname, "..", "engine", "__fixtures__", "fake-commentary-uci.mjs");

function engine(log: string, updatedAt = 0): EngineConfig {
  return {
    id: "sf",
    name: "sf",
    executablePath: process.execPath,
    workingDirectory: null,
    weightsPath: null,
    imagePath: null,
    args: [FIXTURE, log, "Stockfish 17.1"],
    protocol: "uci",
    runtime: "custom-uci",
    isAvailable: true,
    isDefault: true,
    createdAt: 0,
    updatedAt
  };
}

function logFile(): string {
  const path = join(mkdtempSync(join(tmpdir(), "commentary-oracle-")), "uci.log");
  writeFileSync(path, "");
  return path;
}

const commands = (log: string) => readFileSync(log, "utf8").split("\n").filter(Boolean);

function fakeMaia(): { evaluator: Maia3Evaluator; calls: Maia3Query[][] } {
  const calls: Maia3Query[][] = [];
  return {
    calls,
    evaluator: {
      isInstalled: () => true,
      dispose: () => undefined,
      evaluate: async (queries) => {
        calls.push([...queries]);
        return queries.map(() => ({ policy: { h7h6: 0.4, d7d5: 0.3, e8h8: 0.1 }, value: 0.5 }));
      }
    }
  };
}

const NO_REFERENCES = { tablebase: null, openings: async () => [] };

describe("createEngineOracle (scripted engine)", () => {
  it("searches at least depth 30 for Settings' time per position, MultiPV 3, and keeps what it searched", async () => {
    const log = logFile();
    const controller = new AbortController();
    const oracle = createEngineOracle({
      engine: engine(log),
      maia: null,
      references: NO_REFERENCES,
      search: { depth: 18, moveTimeMs: 5_000 },
      resources: { threads: 2, hashMb: 64 },
      signal: controller.signal
    });
    const lines = await oracle.lines(BEFORE);
    expect(lines.map((line) => line.pv[0])).toStrictEqual(["e1g1", "d2d3", "b1c3"]);
    expect(lines[0].wdl).toStrictEqual({ win: 200, draw: 700, loss: 100 });
    const only = await oracle.lines(BEFORE, ["c4f7"]);
    expect(only.map((line) => line.pv)).toStrictEqual([["c4f7", "e8f7", "f3g5", "f7g8"]]);
    // Asked again (a tool, then a claim's check): answered from what was kept.
    await oracle.lines(BEFORE);
    oracle.dispose();

    const sent = commands(log);
    expect(sent).toContain("setoption name Threads value 2");
    expect(sent).toContain("setoption name Hash value 64");
    expect(sent).toContain("setoption name MultiPV value 3");
    // The depth is raised to the floor; the time is Settings → AI's, not a fixed cutoff.
    expect(sent.filter((line) => line.startsWith("go"))).toStrictEqual([
      "go depth 30 movetime 5000",
      "go depth 30 movetime 5000 searchmoves c4f7"
    ]);
  });

  it("goes deeper when Settings ask for more, and searches again for another engine build", async () => {
    const log = logFile();
    const oracle = createEngineOracle({
      engine: engine(log, 1),
      maia: null,
      references: NO_REFERENCES,
      search: { depth: 40, moveTimeMs: 10_000 },
      signal: new AbortController().signal
    });
    await oracle.lines(AFTER);
    oracle.dispose();
    expect(commands(log).filter((line) => line.startsWith("go"))).toStrictEqual([
      "go depth 40 movetime 10000"
    ]);
  });

  it("reads Maia at the rating asked for both sides, with castling in standard UCI", async () => {
    const maia = fakeMaia();
    const oracle = createEngineOracle({
      engine: engine(logFile()),
      maia: maia.evaluator,
      references: NO_REFERENCES,
      signal: new AbortController().signal
    });
    const moves = await oracle.likelyMoves(AFTER, 1800);
    expect(maia.calls).toStrictEqual([[{ fen: AFTER, eloSelf: 1800, eloOppo: 1800 }]]);
    expect(moves).toStrictEqual([
      { uci: "h7h6", prob: 0.4 },
      { uci: "d7d5", prob: 0.3 },
      { uci: "e8g8", prob: 0.1 }
    ]);
    const without = createEngineOracle({
      engine: engine(logFile()),
      maia: null,
      references: NO_REFERENCES,
      signal: new AbortController().signal
    });
    expect(await without.likelyMoves(AFTER, 1800)).toBeNull();
    oracle.dispose();
    without.dispose();
  });

  it("stops when its signal aborts: a cancelled search is no answer, and nothing more starts", async () => {
    const controller = new AbortController();
    const oracle = createEngineOracle({
      engine: engine(logFile(), 2),
      maia: null,
      references: NO_REFERENCES,
      signal: controller.signal
    });
    controller.abort();
    await expect(oracle.lines(AFTER)).rejects.toBeInstanceOf(CommentaryCancelledError);
    oracle.dispose();
  });

  it("waits for its turn to search, and a cancel while it waits starts no engine", async () => {
    const shared = createSearchSlot();
    const hold = deferred();
    const holding = shared.run(() => hold.promise, idle(false));
    // Another comment's search runs; this one asks for its turn and waits.
    const asked = deferred();
    const searches: SearchSlot = {
      run: (task, turn) => {
        asked.resolve();
        return shared.run(task, turn);
      }
    };
    const log = logFile();
    const controller = new AbortController();
    const oracle = createEngineOracle({
      engine: engine(log, 4),
      maia: null,
      references: NO_REFERENCES,
      signal: controller.signal,
      searches
    });
    const waiting = oracle.lines(AFTER);
    await asked.promise;
    controller.abort();
    await expect(waiting).rejects.toBeInstanceOf(CommentaryCancelledError);
    hold.resolve();
    await holding;
    oracle.dispose();
    expect(commands(log)).toStrictEqual([]);
  });

  it("runs the tools against the real process: a line, its verdicts and its ideas", async () => {
    const oracle = createEngineOracle({
      engine: engine(logFile(), 3),
      maia: null,
      references: NO_REFERENCES,
      signal: new AbortController().signal
    });
    const toolbox = createToolbox(oracle, {
      fenBefore: BEFORE,
      fenAfter: AFTER,
      defaultRating: 2600
    });
    const result = JSON.parse(await toolbox.run("analyse", '{"fen": "after"}')) as {
      lines: { moves: string[]; verdict: string; result: string }[];
    };
    oracle.dispose();
    expect(result.lines[0]).toMatchObject({
      moves: ["d5", "exd5", "Na5", "Bb5+", "c6"],
      verdict: "best",
      result: "balanced"
    });
    expect(result.lines.map((line) => line.verdict)).toStrictEqual(["best", "good", "good"]);
  });
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const idle = (focus: boolean, signal = new AbortController().signal) => ({ signal, focus });

describe("createSearchSlot", () => {
  /** A search that runs until finished, recording when it started. */
  function search(searches: SearchSlot, name: string, started: string[], turn = idle(false)) {
    const done = deferred();
    const result = searches.run(async () => {
      started.push(name);
      await done.promise;
      return name;
    }, turn);
    return { result, finish: done.resolve };
  }

  it("runs one search at a time: the move on the board's next, then the others in order", async () => {
    const searches = createSearchSlot();
    const started: string[] = [];
    const first = search(searches, "first", started);
    const older = search(searches, "older", started);
    const newer = search(searches, "newer", started);
    const focus = search(searches, "focus", started, idle(true));
    await vi.waitFor(() => expect(started).toStrictEqual(["first"]));
    first.finish();
    await expect(first.result).resolves.toBe("first");
    await vi.waitFor(() => expect(started).toStrictEqual(["first", "focus"]));
    focus.finish();
    await focus.result;
    await vi.waitFor(() => expect(started).toStrictEqual(["first", "focus", "older"]));
    older.finish();
    await older.result;
    await vi.waitFor(() => expect(started).toStrictEqual(["first", "focus", "older", "newer"]));
    newer.finish();
    await expect(newer.result).resolves.toBe("newer");
  });

  it("drops a waiting search when its comment is cancelled, and passes the turn on", async () => {
    const searches = createSearchSlot();
    const started: string[] = [];
    const running = search(searches, "running", started);
    const controller = new AbortController();
    const cancelled = search(searches, "cancelled", started, idle(true, controller.signal));
    const next = search(searches, "next", started);
    controller.abort();
    await expect(cancelled.result).rejects.toBeInstanceOf(CommentaryCancelledError);
    running.finish();
    await running.result;
    await vi.waitFor(() => expect(started).toStrictEqual(["running", "next"]));
    next.finish();
    await next.result;
    // A failed search frees the turn too.
    await expect(
      searches.run(() => Promise.reject(new Error("engine died")), idle(false))
    ).rejects.toThrow("engine died");
    await expect(searches.run(async () => "free", idle(false))).resolves.toBe("free");
  });
});
