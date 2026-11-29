import { availableParallelism } from "node:os";
import type { EngineConfig } from "@chaturanga/shared/types/engine";
import type { EngineShareSettings } from "@chaturanga/shared/engine/engine-shares";
import { resolveEngineThreads, type AppSettings } from "@chaturanga/shared/types/settings";
import { engineRepository, settingsRepository } from "../db/repositories";

export function engineConfigForId(id: string): EngineConfig | null {
  return engineRepository.get(id);
}

/** Every spawnable engine: managed downloads and user-added UCI engines, all in the engines table. */
export function listAllEngines(): EngineConfig[] {
  return engineRepository.list();
}

/** UCI Threads / Hash for evaluation engines, from settings (null threads = auto). */
export function engineResourceOptions(
  settings: Pick<AppSettings, "engineThreads" | "engineHashMb"> = settingsRepository.getAll()
): { threads: number; hashMb: number } {
  return {
    threads: resolveEngineThreads(settings.engineThreads, availableParallelism()),
    hashMb: settings.engineHashMb
  };
}

/** How engines analysing at once share threads and memory, from settings (see engine-shares.ts). */
export function analysisShareSettings(
  settings: AppSettings = settingsRepository.getAll()
): EngineShareSettings {
  const own = engineResourceOptions(settings);
  return {
    ...own,
    threadMode: settings.multiEngineThreads,
    sharedThreads: resolveEngineThreads(
      settings.multiEngineSharedThreads ?? own.threads,
      availableParallelism()
    ),
    hashMode: settings.multiEngineHash
  };
}
