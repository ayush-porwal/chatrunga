import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EngineConfig } from "@chaturanga/shared/types/engine";

// The hook runs outside React: each render walks its hooks in order, keeping each ref and
// re-running an effect only when its dependencies change, as React would (see
// useEngineDriver.target.test.ts). The engine calls go to the fakes below.
type EffectSlot = { deps: readonly unknown[] | undefined; cleanup: (() => void) | void };
const hooks = { slots: [] as unknown[], index: 0 };
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useEffect: (effect: () => (() => void) | void, deps?: readonly unknown[]) => {
    const index = hooks.index++;
    const previous = hooks.slots[index] as EffectSlot | undefined;
    const same =
      previous?.deps && deps?.every((value, at) => Object.is(value, previous.deps?.[at]));
    if (same) return;
    previous?.cleanup?.();
    hooks.slots[index] = { deps, cleanup: effect() } satisfies EffectSlot;
  },
  useRef: (current: unknown) => (hooks.slots[hooks.index++] ??= { current })
}));
function render(hook: () => void) {
  hooks.index = 0;
  hook();
}
/** Unmounts the hook: every effect's cleanup runs. */
function unmount() {
  for (const slot of hooks.slots.splice(0)) {
    if (slot && typeof slot === "object" && "deps" in slot) (slot as EffectSlot).cleanup?.();
  }
}

const engines = {
  startAnalysis: vi.fn<(request: { engineId: string; together?: boolean }) => Promise<void>>(
    async () => {}
  ),
  stop: vi.fn(async () => {}),
  close: vi.fn<(engineId: string) => Promise<void>>(async () => {})
};
vi.stubGlobal("window", globalThis);
vi.stubGlobal("chaturanga", {
  engines,
  system: { timeAsleepMs: () => 0, onResumed: () => () => {} },
  events: {
    onEngineInfo: () => () => {},
    onEngineBestMove: () => () => {},
    onEngineError: () => () => {}
  }
});

const { useMultiEngineSearches } = await import("./MultiEngineDriver");
const { useGameStore } = await import("../../../stores/game-store");

const engine = (id: string) =>
  ({ id, name: id, runtime: "custom-uci", isAvailable: true, isDefault: false }) as EngineConfig;
const stockfish = engine("sf");
const leela = engine("lc0");
const searches: Parameters<typeof useMultiEngineSearches>[0] = {
  tabs: [stockfish, leela],
  multipv: 3,
  depth: null,
  moveTimeMs: null,
  resources: "",
  maia: { white: 1500, black: 1500 }
};

/** Lets the driver's batched sync run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("useMultiEngineSearches", () => {
  beforeEach(() => {
    useGameStore.getState().reset();
    useGameStore.getState().setMode("analysis");
    vi.clearAllMocks();
  });

  it("shuts down the engines left without a tab as it unmounts, not the one analysing on", async () => {
    let tabs: readonly EngineConfig[] = searches.tabs;
    render(() => useMultiEngineSearches(searches, () => tabs));
    await settle();
    expect(engines.startAnalysis.mock.calls.map(([request]) => request)).toMatchObject([
      { engineId: "sf", together: true },
      { engineId: "lc0", together: true }
    ]);

    // Lc0's tab closes: the settings keep Stockfish alone, so the driver unmounts.
    tabs = [stockfish];
    unmount();
    expect(engines.stop).toHaveBeenCalledTimes(2);
    expect(engines.close.mock.calls).toStrictEqual([["lc0"]]);
  });
});
