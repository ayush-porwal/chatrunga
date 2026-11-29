import { describe, expect, it } from "vitest";
import { engineShares, isGpuEngine, type EngineShareSettings } from "./engine-shares";

const settings: EngineShareSettings = {
  threads: 6,
  hashMb: 256,
  threadMode: "split",
  sharedThreads: 8,
  hashMode: "own"
};

const cpu = (id: string) => ({ id, gpu: false });
const share = (shares: Map<string, unknown>) => Object.fromEntries(shares);

describe("engineShares", () => {
  it("gives a single engine its own settings, whatever the modes", () => {
    expect(share(engineShares([cpu("sf")], { ...settings, hashMode: "split" }))).toStrictEqual({
      sf: { threads: 6, hashMb: 256 }
    });
  });

  it("splits the shared threads across the CPU engines, the remainder to the first", () => {
    expect(share(engineShares([cpu("a"), cpu("b"), cpu("c")], settings))).toStrictEqual({
      a: { threads: 3, hashMb: 256 },
      b: { threads: 3, hashMb: 256 },
      c: { threads: 2, hashMb: 256 }
    });
  });

  it("never gives an engine fewer than one thread", () => {
    const shares = engineShares([cpu("a"), cpu("b"), cpu("c")], { ...settings, sharedThreads: 2 });
    expect([...shares.values()].map((value) => value.threads)).toStrictEqual([1, 1, 1]);
  });

  it("leaves GPU engines out of the split: they keep their own settings", () => {
    const shares = engineShares([cpu("sf"), { id: "lc0", gpu: true }], {
      ...settings,
      hashMode: "split"
    });
    expect(share(shares)).toStrictEqual({
      sf: { threads: 8, hashMb: 256 },
      lc0: { threads: 6, hashMb: 256 }
    });
  });

  it("keeps each engine's own threads in 'own' mode, and splits a memory budget when asked", () => {
    const shares = engineShares([cpu("a"), cpu("b")], {
      ...settings,
      threadMode: "own",
      hashMode: "split"
    });
    expect(share(shares)).toStrictEqual({
      a: { threads: 6, hashMb: 128 },
      b: { threads: 6, hashMb: 128 }
    });
  });
});

describe("isGpuEngine", () => {
  const engine = (name: string, executablePath: string, weightsPath: string | null = null) => ({
    name,
    executablePath,
    weightsPath
  });

  it("is Lc0 by name or binary, or any engine run with a network file", () => {
    expect(isGpuEngine(engine("Lc0 0.31", "/opt/bin/engine"))).toBe(true);
    expect(isGpuEngine(engine("My net", "C:\\engines\\lc0.exe"))).toBe(true);
    expect(isGpuEngine(engine("Ceres", "/opt/ceres", "/nets/big.pb.gz"))).toBe(true);
    expect(isGpuEngine(engine("Stockfish 17", "/opt/bin/stockfish"))).toBe(false);
  });
});
