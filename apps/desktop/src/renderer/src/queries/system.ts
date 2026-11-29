import { useQuery } from "@tanstack/react-query";

/** Logical cores the renderer sees: stands in until main has given its own count. */
function rendererCores(): number {
  const cores = typeof navigator === "undefined" ? 0 : navigator.hardwareConcurrency;
  return Number.isFinite(cores) && cores > 0 ? cores : 4;
}

/**
 * The logical cores main works engines' Threads out from, so the thread counts the app shows are
 * the ones engines are sent.
 */
export function useLogicalCores(): number {
  const { data } = useQuery({
    queryKey: ["system", "logicalCores"],
    queryFn: async () => (await window.chaturanga?.system.logicalCores()) ?? null,
    staleTime: Number.POSITIVE_INFINITY
  });
  return typeof data === "number" && Number.isInteger(data) && data > 0 ? data : rendererCores();
}
