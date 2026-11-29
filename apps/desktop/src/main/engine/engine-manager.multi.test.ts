import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EngineConfig, EngineError, EngineInfo } from "@chaturanga/shared/types/engine";
import type { EngineShareSettings } from "@chaturanga/shared/engine/engine-shares";

// Several engines analysing together (live analysis's engine tabs): each its own process, with
// the threads and memory shared out as Settings say. Real processes of the scripted engine.
const FAKE = join(__dirname, "__fixtures__", "fake-live-uci.mjs");
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const engines = new Map<string, EngineConfig>();

/** Settings → Engines' "Running several engines", as the next search reads them. */
let shareSettings: EngineShareSettings;
vi.mock("./engine-config", () => ({
  engineConfigForId: (id: string) => engines.get(id) ?? null,
  analysisShareSettings: () => shareSettings
}));

const { EngineManager } = await import("./engine-manager");

/** A scripted engine logging the commands it receives to `log` (`mode`: see the fake's modes). */
function fakeEngine(id: string, log: string, mode?: string): void {
  engines.set(id, {
    id,
    name: id,
    executablePath: process.execPath,
    workingDirectory: null,
    weightsPath: null,
    imagePath: null,
    args: mode ? [FAKE, log, mode] : [FAKE, log],
    protocol: "uci",
    runtime: "custom-uci",
    isAvailable: true,
    isDefault: false,
    createdAt: 0,
    updatedAt: 0
  });
}

function collect(manager: InstanceType<typeof EngineManager>) {
  const infos: EngineInfo[] = [];
  const errors: EngineError[] = [];
  manager.on("info", (info) => infos.push(info));
  manager.on("error", (error) => errors.push(error));
  return { infos, errors };
}

/** The deepest line relayed. */
const deepest = (infos: readonly EngineInfo[]) => Math.max(0, ...infos.map(depthOf));
const depthOf = (info: EngineInfo) => info.depth ?? 0;
/** Infos of one search. */
const of = (infos: readonly EngineInfo[], searchId: string) =>
  infos.filter((info) => info.searchId === searchId);

const expectEventually = (check: () => boolean) =>
  vi.waitFor(() => expect(check()).toBe(true), { timeout: 3_000, interval: 10 });

describe("EngineManager with several engines analysing together", () => {
  let manager: InstanceType<typeof EngineManager>;
  let logDir = "";
  /** The commands engine `id` received, in order. */
  const received = (id: string) =>
    readFileSync(join(logDir, `${id}.txt`), "utf8")
      .split("\n")
      .filter(Boolean);
  const threadsSent = (id: string) =>
    received(id).filter((line) => line.startsWith("setoption name Threads"));
  const count = (id: string, command: string) =>
    received(id).filter((line) => line === command).length;
  const analyse = (engineId: string, searchId: string, together = true) =>
    manager.startAnalysis({ engineId, searchId, fen: START, moves: [], multipv: 1, together });

  beforeEach(() => {
    shareSettings = {
      threads: 2,
      hashMb: 64,
      threadMode: "split",
      sharedThreads: 6,
      hashMode: "own"
    };
    logDir = mkdtempSync(join(tmpdir(), "chaturanga-engines-test-"));
    manager = new EngineManager();
    fakeEngine("a", join(logDir, "a.txt"));
    fakeEngine("b", join(logDir, "b.txt"));
  });

  afterEach(async () => {
    await manager.dispose();
    rmSync(logDir, { recursive: true, force: true });
  });

  it("runs each engine in its own process; stopping one search leaves the other searching", async () => {
    const events = collect(manager);
    await analyse("a", "a1");
    await analyse("b", "b1");
    await expectEventually(() => of(events.infos, "a1").length > 0);
    await expectEventually(() => of(events.infos, "b1").length > 0);
    expect(count("a", "uci")).toBe(1);
    expect(count("b", "uci")).toBe(1);

    await manager.stop("a1");
    expect(received("a").at(-1)).toBe("stop");
    const seen = events.infos.length;
    await expectEventually(() => of(events.infos.slice(seen), "b1").length > 0);
    expect(of(events.infos.slice(seen), "a1")).toStrictEqual([]);
    expect(manager.userEngineIdleMs()).toBe(0);
    expect(events.errors).toStrictEqual([]);
  });

  it("closing an engine shuts its process down; the others take its share", async () => {
    // It takes 300 ms to exit after quit: a SIGTERM sent with the quit would arrive first (and on
    // Windows, kill() ends it before it reads quit at all). It gets the time to quit by itself.
    fakeEngine("b", join(logDir, "b.txt"), "slow-exit");
    await analyse("a", "a1");
    await analyse("b", "b1");
    await expectEventually(() => threadsSent("a").includes("setoption name Threads value 3"));
    await manager.close("b");
    expect(received("b").slice(-3)).toStrictEqual(["stop", "quit", "exit"]);
    await expectEventually(() => threadsSent("a").at(-1) === "setoption name Threads value 2");
  });

  it("an engine added again just after it closed starts once its last process has exited", async () => {
    // Its process takes a while to exit (a network being freed).
    fakeEngine("b", join(logDir, "b.txt"), "slow-exit");
    await analyse("a", "a1");
    await analyse("b", "b1");
    await expectEventually(() => received("b").includes("go infinite"));
    void manager.close("b");
    await analyse("b", "b2");
    await expectEventually(() => count("b", "go infinite") === 2);
    const log = received("b");
    expect(log.indexOf("exit")).toBeGreaterThan(-1);
    expect(log.indexOf("exit")).toBeLessThan(log.lastIndexOf("spawn"));
  });

  it("a search whose engine never answers the stop for its new share goes on in a new process", async () => {
    fakeEngine("a", join(logDir, "a.txt"), "deaf-stop");
    const events = collect(manager);
    await analyse("a", "a1");
    await expectEventually(() => of(events.infos, "a1").length > 0);
    // "b" joins: "a" is stopped to take its share, never answers, and its process is replaced.
    await analyse("b", "b1");
    await vi.waitFor(() => expect(count("a", "spawn")).toBe(2), { timeout: 8_000, interval: 20 });
    await expectEventually(() => count("a", "go infinite") === 2);
    expect(threadsSent("a").at(-1)).toBe("setoption name Threads value 3");
    const seen = events.infos.length;
    await expectEventually(() => of(events.infos.slice(seen), "a1").length > 0);
    expect(events.errors).toStrictEqual([]);
  }, 10_000);

  it("ignores a stop for a search its engine has already moved on from", async () => {
    const events = collect(manager);
    await analyse("a", "old");
    await analyse("a", "new");
    await manager.stop("old");
    const seen = events.infos.length;
    await expectEventually(() => of(events.infos.slice(seen), "new").length > 0);
    expect(count("a", "stop")).toBe(1);
  });

  it("splits the shared threads across the engines, applying a new split as one joins or leaves", async () => {
    const events = collect(manager);
    await analyse("a", "a1");
    await expectEventually(() => received("a").includes("go infinite"));
    // Alone, an engine uses its own Threads.
    expect(threadsSent("a")).toStrictEqual(["setoption name Threads value 2"]);
    await expectEventually(() => deepest(events.infos) >= 8);

    await analyse("b", "b1");
    await expectEventually(() => received("b").includes("go infinite"));
    expect(threadsSent("b")).toStrictEqual(["setoption name Threads value 3"]);
    // The running search took its share between searches: stopped, set, searching again.
    await expectEventually(() => threadsSent("a").length === 2);
    const joined = received("a").indexOf("setoption name Threads value 3");
    expect(received("a").slice(joined - 1, joined + 4)).toStrictEqual([
      "stop",
      "setoption name Threads value 3",
      "isready",
      `position fen ${START}`,
      "go infinite"
    ]);
    // Memory stays each engine's own (Settings' default): set once, never again.
    expect(received("a").filter((line) => line.startsWith("setoption name Hash"))).toStrictEqual([
      "setoption name Hash value 64"
    ]);

    // "b" leaves: "a" goes back to its own Threads.
    await manager.stop("b1");
    await expectEventually(() => threadsSent("a").length === 3);
    expect(threadsSent("a").at(-1)).toBe("setoption name Threads value 2");
    expect(events.errors).toStrictEqual([]);
  });

  it("a search restarted with its new share is relayed again only from the depth it reached", async () => {
    const events = collect(manager);
    await analyse("a", "a1");
    await expectEventually(() => deepest(events.infos) >= 10);
    const reached = deepest(events.infos);
    const seen = events.infos.length;
    await analyse("b", "b1");
    await expectEventually(() => threadsSent("a").length === 2);
    await expectEventually(() => deepest(of(events.infos.slice(seen), "a1")) > reached + 2);
    const restarted = of(events.infos.slice(seen), "a1").map(depthOf);
    expect(Math.min(...restarted)).toBeGreaterThanOrEqual(reached);
  });

  it("splits a memory budget when Settings say so, each keeping its own threads", async () => {
    shareSettings = { ...shareSettings, threadMode: "own", hashMode: "split" };
    await analyse("a", "a1");
    await analyse("b", "b1");
    await expectEventually(() => received("b").includes("go infinite"));
    expect(received("b")).toContain("setoption name Hash value 32");
    expect(threadsSent("b")).toStrictEqual(["setoption name Threads value 2"]);
    await expectEventually(() => received("a").includes("setoption name Hash value 32"));
  });

  it("an engine game, or analysis started alone, has the engines to itself", async () => {
    await analyse("a", "a1");
    await analyse("b", "b1");
    await expectEventually(() => received("b").includes("go infinite"));
    // "b" joining restarts "a"'s search with its new share: wait for that restart, so "b" taking
    // the engines next never races it.
    await expectEventually(() => count("a", "go infinite") === 2);
    await analyse("b", "b2", false);
    await expectEventually(() => received("a").includes("quit"));

    // A new process of "a" (the last one quit), beside "b".
    await analyse("a", "a2");
    await expectEventually(() => count("a", "go infinite") === 3);
    await manager.start({
      engineId: "a",
      searchId: "g1",
      side: "black",
      fen: START,
      moves: ["e2e4"],
      moveTimeMs: 10
    });
    await expectEventually(() => count("b", "quit") === 1);
  });
});
