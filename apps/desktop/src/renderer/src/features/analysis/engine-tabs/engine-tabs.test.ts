import { describe, expect, it } from "vitest";
import type { EngineConfig, EngineInfo } from "@chaturanga/shared/types/engine";
import {
  addableEngines,
  addTab,
  agreement,
  bestMoveOf,
  closeTab,
  engineTabs,
  nodesLabel,
  scoreForMove,
  tabName
} from "./engine-tabs";

const engine = (id: string, patch: Partial<EngineConfig> = {}) =>
  ({
    id,
    name: id,
    runtime: "custom-uci",
    isAvailable: true,
    isDefault: false,
    ...patch
  }) as EngineConfig;

const sf = engine("sf", { name: "Stockfish (managed)", isDefault: true });
const lc0 = engine("lc0", { name: "Lc0" });
const maia = engine("maia", { name: "Maia (managed)", runtime: "maia3", isHumanPrediction: true });
const maia1 = engine("maia-1900", { isHumanPrediction: true });
const broken = engine("broken", { isAvailable: false });
const engines = [sf, lc0, maia, maia1, broken];

/** After 9… Nf6 10. Qe2: Black to move (Sindarov–Gukesh, the mock's position). */
const FEN = "r1bq1rk1/pp2bppp/2nppn2/8/2BNP3/2N5/PPP1QPPP/R1B2RK1 b - - 0 10";
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("engineTabs", () => {
  it("leads with the analysis engine, then the engines added beside it that can run", () => {
    const tabs = engineTabs(engines, {
      analysisEngineId: null,
      analysisExtraEngineIds: ["lc0", "removed", "broken", "maia-1900", "sf", "maia"]
    });
    expect(tabs.map((tab) => tab.id)).toStrictEqual(["sf", "lc0", "maia"]);
  });

  it("is empty with no engine that analyses (Maia never runs alone)", () => {
    expect(
      engineTabs([maia], { analysisEngineId: null, analysisExtraEngineIds: ["maia"] })
    ).toStrictEqual([]);
    expect(
      engineTabs(undefined, { analysisEngineId: null, analysisExtraEngineIds: [] })
    ).toStrictEqual([]);
  });

  it("offers the installed engines without a tab, Maia 3 included, never Maia 1's networks", () => {
    expect(addableEngines(engines, [sf]).map((tab) => tab.id)).toStrictEqual([
      "lc0",
      "maia",
      "broken"
    ]);
  });
});

describe("adding and closing tabs", () => {
  const tabs = [sf, lc0, maia];

  it("adds a tab after the others, remembered in settings", () => {
    expect(addTab([sf], "maia")).toStrictEqual({ analysisExtraEngineIds: ["maia"] });
    expect(addTab([sf, maia], "lc0")).toStrictEqual({ analysisExtraEngineIds: ["maia", "lc0"] });
  });

  it("closes a tab beside the first by forgetting it", () => {
    expect(closeTab(tabs, "lc0")).toStrictEqual({ analysisExtraEngineIds: ["maia"] });
  });

  it("closing the first makes the next engine that analyses the first", () => {
    expect(closeTab([sf, maia, lc0], "sf")).toStrictEqual({
      analysisEngineId: "lc0",
      analysisExtraEngineIds: ["maia"]
    });
  });

  it("turns analysis off when no engine that analyses would be left", () => {
    expect(closeTab([sf], "sf")).toBeNull();
    expect(closeTab([sf, maia], "sf")).toBeNull();
  });
});

describe("Compare and Maia's tab", () => {
  const stockfish = { id: "sf", name: "Stockfish" };
  const leela = { id: "lc0", name: "Lc0" };

  it("says the engines agree, with each engine's move and Maia's likeliest, in SAN", () => {
    const picks = [
      { ...stockfish, uci: "e6e5" },
      { ...leela, uci: "e6e5" }
    ];
    expect(
      agreement(FEN, picks, { id: "maia", name: "Maia 2600", move: { uci: "e6e5", prob: 0.41 } })
    ).toStrictEqual({
      agree: true,
      picks: [
        { ...stockfish, san: "e5" },
        { ...leela, san: "e5" }
      ],
      maia: { id: "maia", name: "Maia 2600", san: "e5", prob: 0.41 }
    });
  });

  it("says when the engines disagree", () => {
    const verdict = agreement(
      FEN,
      [
        { ...stockfish, uci: "e6e5" },
        { ...leela, uci: "f6d7" }
      ],
      null
    );
    expect(verdict?.agree).toBe(false);
    expect(verdict?.picks.map((pick) => pick.san)).toStrictEqual(["e5", "Nd7"]);
  });

  it("says nothing before any engine has a best move", () => {
    expect(agreement(START, [], null)).toBeNull();
  });

  it("takes an engine's best move from its principal line, else from the bestmove it answered", () => {
    const line = (multipv: number, pv?: string[]) => ({ engineId: "x", multipv, pv }) as EngineInfo;
    expect(bestMoveOf({ topLines: [line(2, ["f6d7"]), line(1, ["e6e5"])], bestMove: "a7a6" })).toBe(
      "e6e5"
    );
    // A search that ended with no line's moves (only scores, or none at all).
    expect(bestMoveOf({ topLines: [line(1)], bestMove: "a7a6" })).toBe("a7a6");
    expect(bestMoveOf({ topLines: [], bestMove: null })).toBeUndefined();
  });

  it("scores Maia's move with the first engine that searched it, from White's side", () => {
    const line = (pv: string[], cp: number) =>
      ({ engineId: "x", multipv: 1, score: { type: "cp", value: cp }, pv }) as EngineInfo;
    const others = [
      { name: "Stockfish", lines: [line(["e6e5", "d4f5"], -9)] },
      { name: "Lc0", lines: [line(["f6d7"], 18), line(["e6e5"], 21)] }
    ];
    expect(scoreForMove("e6e5", FEN, others)).toStrictEqual({ name: "Stockfish", score: "+0.09" });
    expect(scoreForMove("f6d7", FEN, others)).toStrictEqual({ name: "Lc0", score: "-0.18" });
    expect(scoreForMove("h7h6", FEN, others)).toBeNull();
  });

  it("names tabs as the app does, Maia with its rating", () => {
    expect(tabName(sf, null)).toBe("Stockfish");
    expect(tabName(maia, 1800)).toBe("Maia 1800");
    expect(nodesLabel(38_400)).toBe("38k nodes");
    expect(nodesLabel(1_250_000)).toBe("1.3M nodes");
  });
});
