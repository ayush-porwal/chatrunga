import type { AnalysisLine, MaiaMoveProb, Wdl } from "@chaturanga/shared/types/engine";
import type { OpeningStatsSource, TablebasePosition } from "@chaturanga/shared/types/references";
import type { EngineOracle } from "../engine-oracle";

/** 1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6, before 4. Ng5 (White to move). */
export const BEFORE = "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
/** After 4. Ng5 (Black to move). */
export const AFTER = "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4";
/** After 4. Ng5 with White to move again (the threat). */
export const THREAT = "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 5 4";
/** After 4. Ng5 h6 5. Nxf7 (Black to move). */
export const AFTER_NXF7 = "r1bqkb1r/pppp1Np1/2n2n1p/4p3/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 0 5";

/** A scripted line: [centipawns (or "M3" / "M-2"), its UCI moves, WDL]. */
type ScriptedLine = [score: number | string, pv: string, wdl?: [number, number, number]];

/** Per position (its first four FEN fields): its MultiPV lines, then lines only searchmoves reports. */
export type Script = Record<string, { lines: ScriptedLine[]; extra?: ScriptedLine[] }>;

const key = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

function analysisLine(fen: string, [score, pv, wdl]: ScriptedLine, multipv: number): AnalysisLine {
  const white = fen.split(" ")[1] !== "b";
  const parsed =
    typeof score === "string"
      ? { type: "mate" as const, value: Number(score.slice(1)) }
      : { type: "cp" as const, value: score };
  const flip = { ...parsed, value: white ? parsed.value : -parsed.value };
  const wdlValue: Wdl | undefined = wdl ? { win: wdl[0], draw: wdl[1], loss: wdl[2] } : undefined;
  return {
    multipv,
    depth: 30,
    score: parsed,
    scoreWhite: flip,
    ...(wdlValue ? { wdl: wdlValue } : {}),
    pv: pv.split(" ")
  };
}

/**
 * An engine oracle answering from `script` (positions it doesn't know have no lines), Maia from
 * `maia` (by position; absent: no Maia) and the references from `references`. Every search is
 * recorded in `searches`.
 */
export function fakeOracle(
  script: Script,
  options: {
    maia?: Record<string, MaiaMoveProb[]>;
    tablebase?: ((fen: string) => Promise<TablebasePosition | null>) | null;
    openings?: (fen: string) => Promise<OpeningStatsSource[]>;
    /** Runs before each search (to hold or fail it). */
    beforeSearch?: (fen: string) => Promise<void>;
  } = {}
): EngineOracle & {
  searches: { fen: string; searchMoves?: readonly string[] }[];
  disposed: boolean;
} {
  const searches: { fen: string; searchMoves?: readonly string[] }[] = [];
  const oracle = {
    searches,
    disposed: false,
    async lines(fen: string, searchMoves?: readonly string[]) {
      searches.push(searchMoves ? { fen, searchMoves } : { fen });
      await options.beforeSearch?.(fen);
      const scripted = script[key(fen)] ?? { lines: [] };
      if (!searchMoves?.length)
        return scripted.lines.map((line, index) => analysisLine(fen, line, index + 1));
      return searchMoves.flatMap((move, index) => {
        const found = [...scripted.lines, ...(scripted.extra ?? [])].find(
          ([, pv]) => pv.split(" ")[0] === move
        );
        return found ? [analysisLine(fen, found, index + 1)] : [];
      });
    },
    async likelyMoves(fen: string) {
      if (!options.maia) return null;
      return options.maia[key(fen)] ?? [];
    },
    tablebase: options.tablebase ?? null,
    openingStats: (fen: string) => options.openings?.(fen) ?? Promise.resolve([]),
    dispose() {
      oracle.disposed = true;
    }
  };
  return oracle;
}

/** The Italian positions above, scripted as the engine tests' fake engine answers them. */
export const ITALIAN: Script = {
  [key(BEFORE)]: {
    lines: [
      [35, "e1g1 f8c5 d2d3", [200, 700, 100]],
      [30, "d2d3 f8c5 c2c3"],
      [20, "b1c3 f8b4"]
    ],
    extra: [
      [25, "f3g5 d7d5 e4d5 c6a5"],
      [-150, "c4f7 e8f7 f3g5 f7g8"]
    ]
  },
  [key(AFTER)]: {
    lines: [
      [-25, "d7d5 e4d5 c6a5 c4b5 c7c6", [150, 600, 250]],
      [-60, "f8c5 g5f7 c5f2"],
      [-70, "c6d4 c2c3"]
    ],
    extra: [[-250, "h7h6 g5f7 d8e7 f7h8"]]
  },
  [key(THREAT)]: { lines: [[450, "g5f7 d8e7 f7h8 d7d5"]] },
  [key(AFTER_NXF7)]: { lines: [[-400, "d8e7 f7h8 d7d5"]] }
};
