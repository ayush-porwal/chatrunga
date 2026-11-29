import { makeFen } from "chessops/fen";
import { makeSanAndPlay } from "chessops/san";
import { parseUci } from "chessops/util";
import type { Color } from "chessops/types";
import type { AnalysisFactsPayload, WdlOutlook } from "../schemas/review-insight";
import type { EngineSignal } from "../schemas/engine-signal";
import type { AnalysisLine, CommentaryMoveAnalysis, MaiaMoveProb, Wdl } from "../types/engine";
import { positionFromFen } from "../chess/position";
import { moveLineIdea } from "../chess/move-ideas";
import { extractPlans, mergePlans, type LinePlans } from "../chess/plans";
import { sacrificedMaterial, severityForLoss, sideToMoveWin } from "../chess/move-assessment";
import { assessScore, scoreToCentipawns, standardCastlingUci } from "../chess/review";
import { analyzeTacticsForPosition } from "../chess/tactics";

/**
 * The commentary payload's `analysis` facts from a move's deep analysis (CommentaryMoveAnalysis):
 * every option a side has with its exact verdict and ideas, what the move threatens, the plans in
 * the engine's lines, the second engine's opinion and the win/draw/loss outlook. Everything is
 * read from the engines' lines on legal positions; nothing is evaluated here.
 *
 * The endgame tablebase's verdict and the opening statistics are separate facts
 * (llm/reference-facts.ts), which the main process adds.
 */

type MoveOption = AnalysisFactsPayload["moverOptions"][number];
type Forcing = NonNullable<MoveOption["forcing"]>[number];
type Threat = NonNullable<AnalysisFactsPayload["threat"]>;

/** Within this many points of the best move's winning chances, an option is near best. */
const NEAR_BEST_POINTS = 3;
/** Points of winning chances the mover would gain with a free move: how strong the threat is. */
const THREAT_STRENGTH: readonly [Threat["strength"], number][] = [
  ["decisive", 30],
  ["serious", 12],
  ["minor", 5]
];
/** Options listed per side, and fact sentences per reply option. */
const MOVER_OPTIONS = 8;
const REPLY_OPTIONS = 6;
const REPLY_FACTS = 4;
/** Moves of a line given in SAN. */
const LINE_MOVES = 10;
/** A sacrifice gives up at least this much material (the exchange, or a piece for a pawn). */
const SACRIFICE_POINTS = 2;

/** The analysis's facts for the payload. */
export function buildAnalysisFacts(analysis: CommentaryMoveAnalysis): AnalysisFactsPayload {
  const { move, maia } = analysis;
  const mover = turnOf(move.fenBefore);
  const threat = threatFacts(analysis);
  const plans = planFacts(analysis);
  const second = secondOpinion(analysis);
  const outlook = defined({
    before: wdlOutlook(move.wdlBefore, mover),
    after: wdlOutlook(move.wdlAfter, other(mover))
  });
  const depth = move.topLines.find((line) => line.multipv === 1)?.depth;
  return defined({
    engineName: analysis.engineName.trim().slice(0, 60) || undefined,
    depth: depth && depth > 0 ? Math.min(250, Math.round(depth)) : undefined,
    maiaRating: maia?.rating,
    outlook: Object.keys(outlook).length ? outlook : undefined,
    moverOptions: optionsOf({
      fen: move.fenBefore,
      top: move.topLines,
      candidates: analysis.moverCandidateLines,
      maia: maia?.before ?? [],
      played: move.playedMove,
      max: MOVER_OPTIONS,
      facts: Infinity
    }),
    replyOptions: optionsOf({
      fen: move.fenAfter,
      top: move.replyLines ?? [],
      candidates: analysis.replyCandidateLines,
      maia: maia?.after ?? [],
      played: null,
      max: REPLY_OPTIONS,
      facts: REPLY_FACTS
    }),
    threat: threat?.facts,
    plans,
    secondOpinion: second
  });
}

/**
 * The quiet threat a move makes, as an engine signal: a serious or decisive threat (what the mover
 * would play with a free move) worth at least two pawns. Null otherwise.
 */
export function threatSignal(analysis: CommentaryMoveAnalysis): EngineSignal | null {
  const threat = threatFacts(analysis);
  if (!threat || threat.cpGain < 200) return null;
  if (threat.facts.strength !== "decisive" && threat.facts.strength !== "serious") return null;
  return { kind: "quiet_threat", threatSan: threat.facts.san, threatMaterialCp: threat.cpGain };
}

/**
 * Win/draw/loss (side to move's permille, `turn` to move) in words from White's point of view:
 * a near-certain result first, then who wins most games, then how drawish it is.
 */
export function wdlOutlook(wdl: Wdl | null | undefined, turn: Color): WdlOutlook | undefined {
  if (!wdl) return undefined;
  const total = wdl.win + wdl.draw + wdl.loss;
  if (!(total > 0)) return undefined;
  const scale = (value: number) => (value / total) * 1000;
  const white = scale(turn === "white" ? wdl.win : wdl.loss);
  const black = scale(turn === "white" ? wdl.loss : wdl.win);
  const draw = scale(wdl.draw);
  if (white >= 900) return "white_winning";
  if (black >= 900) return "black_winning";
  if (draw >= 900) return "dead_draw";
  if (white >= 500) return "white_close_to_winning";
  if (black >= 500) return "black_close_to_winning";
  if (draw >= 700) return "drawish";
  if (white - black >= 150) return "white_pressing";
  if (black - white >= 150) return "black_pressing";
  return "balanced";
}

/** The options of the side to move in `fen`: its engine top lines, then the checked human moves. */
function optionsOf(input: {
  fen: string;
  top: readonly AnalysisLine[];
  candidates: readonly AnalysisLine[];
  maia: readonly MaiaMoveProb[];
  /** The move played (marked), kept whatever the cap. */
  played: string | null;
  max: number;
  /** Fact sentences per option. */
  facts: number;
}): MoveOption[] {
  const top = [...input.top].sort((a, b) => a.multipv - b.multipv);
  const best = top.at(0);
  if (!best?.pv.length) return [];
  const probOf = (uci: string) => input.maia.find((move) => move.uci === uci)?.prob;
  const candidates = [...input.candidates].sort(
    (a, b) => (probOf(b.pv[0] ?? "") ?? 0) - (probOf(a.pv[0] ?? "") ?? 0)
  );
  const seen = new Set<string>();
  const lines = [
    ...top.map((line) => ({ line, rank: line.multipv })),
    ...candidates.map((line) => ({ line, rank: undefined }))
  ].filter(({ line }) => {
    const first = line.pv[0];
    if (!first || seen.has(first)) return false;
    seen.add(first);
    return true;
  });
  const bestWin = sideToMoveWin(best.score);
  const others = lines.map(({ line }) => line.pv);
  const options = lines.flatMap(({ line, rank }) => {
    const option = optionOf(input.fen, line, {
      bestWin,
      rank: rank !== undefined && rank <= 5 ? rank : undefined,
      humanProb: probOf(line.pv[0]),
      played: line.pv[0] === input.played,
      others: others.filter((pv) => pv !== line.pv),
      facts: input.facts
    });
    return option ? [option] : [];
  });
  return capped(options, input.max);
}

/** The first `max` options, keeping the played one in when it would fall off the end. */
function capped(options: MoveOption[], max: number): MoveOption[] {
  if (options.length <= max) return options;
  const kept = options.slice(0, max);
  const played = options.find((option) => option.played);
  if (played && !kept.includes(played)) kept[max - 1] = played;
  return kept;
}

function optionOf(
  fen: string,
  line: AnalysisLine,
  context: {
    bestWin: number;
    rank: number | undefined;
    humanProb: number | undefined;
    played: boolean;
    others: readonly (readonly string[])[];
    facts: number;
  }
): MoveOption | null {
  const lineSan = sanLine(fen, line.pv, LINE_MOVES);
  const san = lineSan[0];
  if (!san) return null;
  const turn = turnOf(fen);
  const forcing = forcingOf(fen, line, context.others);
  return defined({
    san,
    lineSan,
    verdict: verdictFor(
      Math.max(0, context.bestWin - sideToMoveWin(line.score)),
      context.rank === 1
    ),
    assessment: assessScore(line.scoreWhite),
    outlook: wdlOutlook(line.wdl, turn),
    engineRank: context.rank,
    humanProb: context.humanProb === undefined ? undefined : round2(context.humanProb),
    played: context.played ? (true as const) : undefined,
    forcing: forcing.length ? forcing : undefined,
    facts: (moveLineIdea(fen, line.pv[0], line.pv)?.facts ?? []).slice(0, context.facts)
  });
}

/**
 * An option's verdict from the winning chances it gives up against the best move (never below 0).
 * Only MultiPV line 1 is best: a candidate scored by its own narrower `searchmoves` pass can score
 * above it, but that pass is the less reliable comparison, so it reads as near_best at most and
 * exactly one option is ever best.
 */
function verdictFor(loss: number, best: boolean): MoveOption["verdict"] {
  if (best) return "best";
  if (loss <= NEAR_BEST_POINTS) return "near_best";
  return severityForLoss(loss) ?? "good";
}

/**
 * What makes a line forcing or tactical: its first move's check, capture or tactic (a fork, pin
 * or skewer it creates), a forced mate, or material its line gives up that the other options
 * don't (a sacrifice).
 */
function forcingOf(
  fen: string,
  line: AnalysisLine,
  others: readonly (readonly string[])[]
): Forcing[] {
  const first = firstMoveForcing(fen, line.pv[0] ?? "");
  if (!first) return [];
  return [
    ...first,
    ...(sacrificedMaterial(fen, line.pv, others) >= SACRIFICE_POINTS ? ["sacrifice" as const] : []),
    ...(line.score.type === "mate" && line.score.value > 0 ? ["mate" as const] : [])
  ];
}

/** A move's check, capture and the fork, pin or skewer it creates (null: it can't be played). */
function firstMoveForcing(fen: string, uci: string): Forcing[] | null {
  try {
    const pos = positionFromFen(fen);
    const move = parseUci(uci);
    if (!move || !("from" in move) || !pos.isLegal(move)) return null;
    const mover = pos.turn;
    const target = pos.board.get(move.to);
    const captures =
      (target !== undefined && target.color !== mover) ||
      (pos.board.getRole(move.from) === "pawn" && pos.epSquare === move.to);
    pos.play(move);
    const kinds = new Set(
      analyzeTacticsForPosition(makeFen(pos.toSetup()), mover, { fenBefore: fen }).map(
        (fact) => fact.kind
      )
    );
    return [
      ...(pos.isCheck() ? ["check" as const] : []),
      ...(captures ? ["capture" as const] : []),
      ...(["fork", "pin", "skewer"] as const).filter((kind) => kinds.has(kind))
    ];
  } catch {
    return null;
  }
}

/** The threat facts, with the centipawns the free move would gain (for the engine signal). */
function threatFacts(analysis: CommentaryMoveAnalysis): { facts: Threat; cpGain: number } | null {
  const { threat, move } = analysis;
  const reply = [...(move.replyLines ?? [])].sort((a, b) => a.multipv - b.multipv).at(0);
  if (!threat || !reply) return null;
  const lineSan = sanLine(threat.fen, threat.line.pv, LINE_MOVES);
  const san = lineSan[0];
  if (!san) return null;
  // The mover's chances with a free move, against its chances after the move as it is.
  const gain = sideToMoveWin(threat.line.score) - (100 - sideToMoveWin(reply.score));
  const strength = THREAT_STRENGTH.find(([, points]) => gain >= points)?.[0] ?? "none";
  const clampCp = (cp: number) => Math.max(-1000, Math.min(1000, cp));
  const cpGain = Math.round(
    clampCp(scoreToCentipawns(threat.line.score)) + clampCp(scoreToCentipawns(reply.score))
  );
  return {
    facts: defined({
      san,
      lineSan,
      strength,
      assessment: assessScore(threat.line.scoreWhite),
      facts: moveLineIdea(threat.fen, threat.line.pv[0], threat.line.pv)?.facts ?? []
    }),
    cpGain
  };
}

/**
 * Each side's plans after the move: both sides' from the engine's main line after it, then the
 * mover's from its threat line (the opponent's moves there answer a pass that never happened).
 */
function planFacts(analysis: CommentaryMoveAnalysis): AnalysisFactsPayload["plans"] {
  const { move, threat } = analysis;
  const reply = [...(move.replyLines ?? [])].sort((a, b) => a.multipv - b.multipv).at(0);
  const mover = turnOf(move.fenBefore);
  const main = reply ? extractPlans(move.fenAfter, reply.pv) : null;
  const threatPlans = threat ? extractPlans(threat.fen, threat.line.pv) : null;
  const ofMover: LinePlans = { white: [], black: [] };
  if (threatPlans) ofMover[mover] = threatPlans[mover];
  const plans = mergePlans(main ?? { white: [], black: [] }, ofMover);
  const result = defined({
    white: plans.white.length ? plans.white : undefined,
    black: plans.black.length ? plans.black : undefined
  });
  return Object.keys(result).length ? result : undefined;
}

/** The second engine's best line before the move, and whether it agrees. */
function secondOpinion(analysis: CommentaryMoveAnalysis): AnalysisFactsPayload["secondOpinion"] {
  const { second, move } = analysis;
  const line = [...(second?.lines ?? [])].sort((a, b) => a.multipv - b.multipv).at(0);
  if (!second || !line?.pv.length) return undefined;
  const lineSan = sanLine(move.fenBefore, line.pv, LINE_MOVES);
  const engineName = second.engineName.trim().slice(0, 60);
  if (!lineSan[0] || !engineName) return undefined;
  const best = standardCastlingUci(move.fenBefore, line.pv[0]);
  return defined({
    engineName,
    bestMoveSan: lineSan[0],
    lineSan,
    assessment: assessScore(line.scoreWhite),
    outlook: wdlOutlook(line.wdl, turnOf(move.fenBefore)),
    agreesWithBest: best === move.bestMove,
    playedIsItsBest: best === move.playedMove
  });
}

/** `pv` in SAN from `fen`, up to `max` moves, stopping at the first move that doesn't fit. */
function sanLine(fen: string, pv: readonly string[], max: number): string[] {
  const sans: string[] = [];
  try {
    const pos = positionFromFen(fen);
    for (const uci of pv.slice(0, max)) {
      const move = parseUci(uci);
      if (!move || !pos.isLegal(move)) break;
      sans.push(makeSanAndPlay(pos, move));
    }
  } catch {
    // An unreadable position has no line.
  }
  return sans;
}

function turnOf(fen: string): Color {
  return fen.split(" ")[1] === "b" ? "black" : "white";
}

function other(color: Color): Color {
  return color === "white" ? "black" : "white";
}

function round2(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
}

/** Drops undefined keys so optional fields are absent on the wire. */
function defined<T extends Record<string, unknown>>(value: T): T {
  const copy = { ...value };
  for (const key of Object.keys(copy)) if (copy[key] === undefined) delete copy[key];
  return copy;
}
