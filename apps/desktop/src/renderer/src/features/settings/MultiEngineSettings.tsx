import { useQuery } from "@tanstack/react-query";
import { isGpuEngine } from "@chaturanga/shared/engine/engine-shares";
import {
  resolveEngineThreads,
  type AppSettings,
  type MultiEngineMode
} from "@chaturanga/shared/types/settings";
import { SettingRow } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { SectionHeader } from "@/components/ui/page";
import { useEnginesQuery } from "../../queries/api";
import { engineTabs, isMaiaTab } from "../analysis/engine-tabs/engine-tabs";
import { useSetSetting } from "./use-set-setting";

/** Logical cores the renderer can see (main resolves Threads with its own count). */
function logicalCores(): number {
  const cores = typeof navigator === "undefined" ? 0 : navigator.hardwareConcurrency;
  return Number.isFinite(cores) && cores > 0 ? cores : 4;
}

function formatMemory(mb: number): string {
  return mb >= 1024 ? `${Math.round((mb / 1024) * 10) / 10} GB` : `${mb} MB`;
}

const THREAD_MODES: ReadonlyArray<{ value: MultiEngineMode; label: string }> = [
  { value: "split", label: "Split across running engines" },
  { value: "own", label: "Each engine uses its own setting" }
];
const HASH_MODES: ReadonlyArray<{ value: MultiEngineMode; label: string }> = [
  { value: "own", label: "Each engine uses its own setting" },
  { value: "split", label: "Split a memory budget" }
];

/**
 * Settings → Engines, "Running several engines": how engines analysing at once share threads and
 * memory (engine-shares.ts). A note says when their hash together would take more than half of
 * this computer's memory; nothing is changed by itself.
 */
export function MultiEngineSettings({ appearance }: { appearance: AppSettings }) {
  const setSetting = useSetSetting();
  const engines = useEnginesQuery();
  const memory = useQuery({
    queryKey: ["system", "totalMemoryMb"],
    queryFn: () => window.chaturanga?.system.totalMemoryMb() ?? null,
    staleTime: Number.POSITIVE_INFINITY
  });
  const cores = logicalCores();
  const ownThreads = resolveEngineThreads(appearance.engineThreads, cores);
  const shared = resolveEngineThreads(appearance.multiEngineSharedThreads ?? ownThreads, cores);
  // The engines that would run together next time (CPU ones: the ones whose hash counts).
  const cpuEngines = engineTabs(engines.data, appearance).filter(
    (engine) => !isMaiaTab(engine) && !isGpuEngine(engine)
  ).length;
  const combinedHash =
    appearance.multiEngineHash === "own"
      ? appearance.engineHashMb * cpuEngines
      : appearance.engineHashMb;
  const totalMb = memory.data ?? null;
  const crowded = cpuEngines > 1 && totalMb !== null && combinedHash > totalMb / 2;
  return (
    <div className="grid gap-1">
      <SectionHeader
        as="h3"
        title="Running several engines"
        description="For live analysis with more than one engine. One engine always uses its own Threads and Hash."
      />
      <div className="grid divide-y divide-line-subtle">
        <SettingRow
          label="Threads"
          htmlFor="setting-multi-engine-threads"
          description="Engines on a GPU, such as Lc0, aren't counted in the split."
          control={
            <Select
              id="setting-multi-engine-threads"
              className="w-60"
              value={appearance.multiEngineThreads}
              onChange={(event) =>
                setSetting("multiEngineThreads", event.target.value === "own" ? "own" : "split")
              }
            >
              {THREAD_MODES.map((mode) => (
                <option key={mode.value} value={mode.value}>
                  {mode.label}
                </option>
              ))}
            </Select>
          }
        />
        {appearance.multiEngineThreads === "split" ? (
          <SettingRow
            label="Threads to share"
            htmlFor="setting-multi-engine-shared-threads"
            description={`With ${shared} threads and two engines running, each gets ${Math.max(1, Math.floor(shared / 2))}.`}
            control={
              <Select
                id="setting-multi-engine-shared-threads"
                className="w-60"
                value={appearance.multiEngineSharedThreads === null ? "threads" : String(shared)}
                onChange={(event) =>
                  setSetting(
                    "multiEngineSharedThreads",
                    event.target.value === "threads" ? null : Number(event.target.value)
                  )
                }
              >
                <option value="threads">As the Threads setting · {ownThreads}</option>
                {Array.from({ length: cores }, (_, index) => index + 1).map((count) => (
                  <option key={count} value={count}>
                    {count} of {cores}
                  </option>
                ))}
              </Select>
            }
          />
        ) : null}
        <SettingRow
          label="Memory (hash)"
          htmlFor="setting-multi-engine-hash"
          description={
            appearance.multiEngineHash === "split"
              ? `The Hash setting (${formatMemory(appearance.engineHashMb)}) is shared out among the running engines.`
              : `Each engine keeps the Hash setting (${formatMemory(appearance.engineHashMb)}).`
          }
          control={
            <Select
              id="setting-multi-engine-hash"
              className="w-60"
              value={appearance.multiEngineHash}
              onChange={(event) =>
                setSetting("multiEngineHash", event.target.value === "split" ? "split" : "own")
              }
            >
              {HASH_MODES.map((mode) => (
                <option key={mode.value} value={mode.value}>
                  {mode.label}
                </option>
              ))}
            </Select>
          }
        />
      </div>
      {crowded ? (
        <p role="note" className="text-xs leading-5 text-warn">
          Together the engines&apos; hash ({formatMemory(combinedHash)}) is more than half of this
          computer&apos;s memory ({formatMemory(totalMb)}). Splitting a memory budget keeps it
          lower.
        </p>
      ) : null}
    </div>
  );
}
