/**
 * How engines analysing at once share the machine (Settings → Engines, "Running several engines"):
 * each running engine's UCI Threads and Hash. A single engine always uses its own settings.
 */
import type { EngineConfig } from "../types/engine";

/** What the shares are worked out from (settings, already resolved to numbers). */
export type EngineShareSettings = {
  /** Each engine's own Threads (the analysis Threads setting, resolved). */
  threads: number;
  /** Each engine's own Hash (MB). */
  hashMb: number;
  /** Split `sharedThreads` across the running CPU engines, or each keeps its own. */
  threadMode: "split" | "own";
  /** The threads split across the running CPU engines. */
  sharedThreads: number;
  /** Each keeps its own Hash, or `hashMb` is split across the running CPU engines. */
  hashMode: "own" | "split";
};

/** A running engine: whether it searches on a GPU (Lc0 and other network engines). */
export type ShareEngine = { id: string; gpu: boolean };

export type EngineShare = { threads: number; hashMb: number };

/**
 * An engine that searches on a GPU and barely uses CPU threads: Lc0 (by name or binary) or any
 * engine run with a network file. It isn't counted in the thread or memory split.
 */
export function isGpuEngine(
  engine: Pick<EngineConfig, "name" | "executablePath" | "weightsPath">
): boolean {
  const binary = engine.executablePath.split(/[\\/]/).pop() ?? "";
  return (
    Boolean(engine.weightsPath) ||
    /\blc0\b|leela/i.test(engine.name) ||
    /^lc0(\.exe)?$/i.test(binary)
  );
}

/** `total` split into `count` whole parts, at least `min` each, the remainder to the first ones. */
function splitEvenly(total: number, count: number, min: number): number[] {
  const base = Math.floor(total / count);
  return Array.from({ length: count }, (_, index) =>
    Math.max(min, base + (index < total - base * count ? 1 : 0))
  );
}

/**
 * Each running engine's Threads and Hash. With one engine running (or none) it is that engine's
 * own settings. With several: in "split" mode the shared threads (and in "split" memory mode the
 * Hash) are divided among the CPU engines, at least 1 thread and 1 MB each; GPU engines always
 * keep their own settings.
 */
export function engineShares(
  engines: readonly ShareEngine[],
  settings: EngineShareSettings
): Map<string, EngineShare> {
  const own: EngineShare = { threads: settings.threads, hashMb: settings.hashMb };
  const shares = new Map(engines.map((engine) => [engine.id, own]));
  if (engines.length < 2) return shares;
  const cpu = engines.filter((engine) => !engine.gpu);
  if (!cpu.length) return shares;
  const threads =
    settings.threadMode === "split" ? splitEvenly(settings.sharedThreads, cpu.length, 1) : null;
  const hash = settings.hashMode === "split" ? splitEvenly(settings.hashMb, cpu.length, 1) : null;
  cpu.forEach((engine, index) =>
    shares.set(engine.id, {
      threads: threads?.[index] ?? own.threads,
      hashMb: hash?.[index] ?? own.hashMb
    })
  );
  return shares;
}
