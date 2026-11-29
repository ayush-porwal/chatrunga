/**
 * Live analysis with several engines (the Moves tab's engine strip): which engines run, adding
 * and closing them, and what Compare and Maia's tab say. Pure, so it is tested on its own.
 */
import { engineDisplayName } from "@chaturanga/shared/engine/managed";
import { uciLineSteps } from "../../game-review/review-utils";
import { formatScore } from "../../game-review/review-score";
import { scoreFromWhitePerspective } from "@chaturanga/shared/chess/review";
import type {
  EngineConfig,
  EngineInfo,
  EngineScore,
  MaiaMoveProb
} from "@chaturanga/shared/types/engine";
import type { AppSettings } from "@chaturanga/shared/types/settings";
import { analysisEngineFor, canAnalyse, isAnalysisEngine } from "../analysis-engine";

type TabSettings = Pick<AppSettings, "analysisEngineId" | "analysisExtraEngineIds">;

/** Maia 3: its tab shows the moves humans would play, not an evaluation. */
export function isMaiaTab(engine: Pick<EngineConfig, "runtime">): boolean {
  return engine.runtime === "maia3";
}

/** An engine that can have a tab: one that analyses, or Maia 3. */
function tabbable(engine: EngineConfig): boolean {
  return isAnalysisEngine(engine) || isMaiaTab(engine);
}

/**
 * The engines analysing, in tab order: the analysis engine (Analysis settings', else the default)
 * and the ones added beside it that are still installed and can run. Empty with no engine to
 * analyse with (Maia never runs alone).
 */
export function engineTabs(
  engines: readonly EngineConfig[] | undefined,
  settings: TabSettings
): EngineConfig[] {
  const firstId = analysisEngineFor(engines, settings.analysisEngineId);
  const first = engines?.find((engine) => engine.id === firstId);
  if (!engines || !first) return [];
  const tabs = [first];
  for (const id of settings.analysisExtraEngineIds) {
    const engine = engines.find((candidate) => candidate.id === id);
    if (engine?.isAvailable && tabbable(engine) && !tabs.includes(engine)) tabs.push(engine);
  }
  return tabs;
}

/** The engines + offers: installed ones that can have a tab and have none (listed, disabled, when they can't run). */
export function addableEngines(
  engines: readonly EngineConfig[] | undefined,
  tabs: readonly EngineConfig[]
): EngineConfig[] {
  return (engines ?? []).filter((engine) => tabbable(engine) && !tabs.includes(engine));
}

/** The settings patch that adds `engineId`'s tab after the others (remembered for next time). */
export function addTab(tabs: readonly EngineConfig[], engineId: string): Partial<AppSettings> {
  return { analysisExtraEngineIds: [...tabs.slice(1).map((engine) => engine.id), engineId] };
}

/**
 * Closing `engineId`'s tab: the settings patch that removes it (the next engine that analyses
 * becomes the first when it was the first), or null when no engine that analyses would be left
 * (analysis then goes off, the engines added beside it remembered).
 */
export function closeTab(
  tabs: readonly EngineConfig[],
  engineId: string
): Partial<AppSettings> | null {
  const rest = tabs.filter((engine) => engine.id !== engineId);
  if (tabs[0]?.id !== engineId)
    return { analysisExtraEngineIds: rest.slice(1).map((engine) => engine.id) };
  const next = rest.find(canAnalyse);
  if (!next) return null;
  return {
    analysisEngineId: next.id,
    analysisExtraEngineIds: rest.filter((engine) => engine !== next).map((engine) => engine.id)
  };
}

/** A line's score from White's side (the pill's colours and sign), from the side to move's. */
export function whiteScore(score: EngineScore, fen: string): EngineScore {
  return scoreFromWhitePerspective(score, fen.split(" ")[1] === "b" ? "black" : "white");
}

/** The principal line of a set of lines. */
export function principalLine(lines: readonly EngineInfo[]): EngineInfo | undefined {
  return lines.find((line) => (line.multipv ?? 1) === 1);
}

/**
 * An engine's best move (UCI): its principal line's first move, else the `bestmove` it answered
 * (an engine may end a search without ever sending a line's moves).
 */
export function bestMoveOf(lane: {
  topLines: readonly EngineInfo[];
  bestMove: string | null;
}): string | undefined {
  return principalLine(lane.topLines)?.pv?.at(0) ?? lane.bestMove ?? undefined;
}

/** A move in SAN ("e5"), or as UCI when it isn't legal there. */
export function sanOf(fen: string, uci: string): string {
  return uciLineSteps(fen, [uci])[0]?.san ?? uci;
}

/** "41%" for a probability. */
export function percent(probability: number): string {
  return `${Math.round(probability * 100)}%`;
}

/** "38k nodes", "1.2M nodes". */
export function nodesLabel(nodes: number): string {
  if (nodes >= 1_000_000) return `${(nodes / 1_000_000).toFixed(1)}M nodes`;
  if (nodes >= 1_000) return `${Math.round(nodes / 1_000)}k nodes`;
  return `${nodes} nodes`;
}

/** One engine's best move for Compare: the engine and its move (UCI). */
export type BestPick = { id: string; name: string; uci: string };

/** Compare's verdict: the engines' best moves (SAN) and whether they agree, and Maia's move. */
export type Verdict = {
  agree: boolean;
  picks: Array<{ id: string; name: string; san: string }>;
  maia: { id: string; name: string; san: string; prob: number } | null;
};

/**
 * Whether the engines' best moves agree (each engine's choice for the banner), and Maia's
 * likeliest move with its chance. Null before any engine has a best move.
 */
export function agreement(
  fen: string,
  picks: readonly BestPick[],
  maia: { id: string; name: string; move: MaiaMoveProb } | null
): Verdict | null {
  if (!picks.length) return null;
  return {
    agree: new Set(picks.map((pick) => pick.uci)).size === 1,
    picks: picks.map(({ id, name, uci }) => ({ id, name, san: sanOf(fen, uci) })),
    maia: maia
      ? { id: maia.id, name: maia.name, san: sanOf(fen, maia.move.uci), prob: maia.move.prob }
      : null
  };
}

/** `12.` before White's moves, `12…` before Black's first one, nothing before Black's others. */
export function moveNumberBefore(fen: string, index: number): string | null {
  const [, turn = "w", , , , fullmove = "1"] = fen.split(" ");
  const whiteFirst = turn === "w";
  const whiteMoves = whiteFirst ? index % 2 === 0 : index % 2 === 1;
  const number = (Number(fullmove) || 1) + Math.floor((index + (whiteFirst ? 0 : 1)) / 2);
  if (whiteMoves) return `${number}.`;
  return index === 0 ? `${number}…` : null;
}

/**
 * Another engine's score for a move Maia expects: the first of `engines` with a line starting with
 * it (White's side), named. Null when none has searched that move.
 */
export function scoreForMove(
  uci: string,
  fen: string,
  engines: readonly { name: string; lines: readonly EngineInfo[] }[]
): { name: string; score: string } | null {
  for (const engine of engines) {
    const line = engine.lines.find((candidate) => candidate.pv?.[0] === uci && candidate.score);
    if (line?.score)
      return {
        name: engine.name,
        score: formatScore(whiteScore(line.score, fen), 2)
      };
  }
  return null;
}

/** An engine's name in the strip: Maia's with the rating it reads at ("Maia 1800"). */
export function tabName(engine: EngineConfig, maiaRating: number | null): string {
  if (isMaiaTab(engine)) return maiaRating ? `Maia ${maiaRating}` : "Maia";
  return engineDisplayName(engine.name);
}
