import { fenAfterUci, statusForFen } from "@chaturanga/shared/chess/position";
import { analyzeTacticsForPosition } from "@chaturanga/shared/chess/tactics";
import { buildIdeaFacts } from "@chaturanga/shared/chess/move-ideas";
import { buildRatingCurve, nearestRating } from "@chaturanga/shared/chess/rating-curve";
import { assessScore, formatEngineScore, scoreToCentipawns } from "@chaturanga/shared/chess/review";
import { MAIA3_RATINGS } from "@chaturanga/shared/engine/maia3";
import { MAIA_BUCKETS, REVIEW_INSIGHT_PAYLOAD_VERSION } from "@chaturanga/shared/schemas/constants";
import type {
  CuratorReason,
  EngineSignal,
  EvalAssessment,
  RatingCurve,
  ReviewInsightPayload,
  TacticalFact
} from "@chaturanga/shared/schemas";
import { buildAnalysisFacts, threatSignal } from "@chaturanga/shared/llm/analysis-facts";
import {
  GAME_REVIEW_SCHEMA_VERSION,
  type AnalysisLine,
  type CommentaryLines,
  type CommentaryMoveAnalysis,
  type EngineScore,
  type GameReview,
  type MoveAnnotation,
  type MoveReview,
  type RatingPrediction,
  type Wdl
} from "@chaturanga/shared/types/engine";
import type { GameHeaders } from "@chaturanga/shared/types/chess";
import { isOneOf } from "@chaturanga/shared/types/guards";
import { uciLineToSan, uciToSan, type CommentaryDetail } from "./review-utils";

/**
 * The facts of a reviewed move: its Maia rating curve, tactical patterns and engine signals, and
 * the AI commentary's payload built from them (Game review's coach and a broadcast's commentator
 * share it). Loaded with the pages that explain moves, not at startup.
 */

/** A Maia 3 move: read at the mover's rating, or at a rating that isn't one of Maia 1's levels. */
function isMaia3Move(move: MoveReview): boolean {
  return (
    Boolean(move.moverPrediction) ||
    (move.humanPredictions ?? []).some((prediction) => !isOneOf(MAIA_BUCKETS, prediction.rating))
  );
}

/**
 * The move's complete Maia rating curve, ascending by rating: Maia 3's 21 ratings (computed when
 * the move is first opened) or a Maia 1 review's five levels. Null while any rating is missing (a
 * curve with holes would read zero-filled ratings as real probabilities).
 */
function curvePredictions(move: MoveReview): RatingPrediction[] | null {
  const byRating = new Map((move.humanPredictions ?? []).map((item) => [item.rating, item]));
  const ratings: readonly number[] = isMaia3Move(move) ? MAIA3_RATINGS : MAIA_BUCKETS;
  const points = ratings.flatMap((rating) => byRating.get(rating) ?? []);
  return points.length === ratings.length ? points : null;
}

/**
 * The move's Maia rating curve, read for the player at `userRating` — on a Maia 3 move at the
 * mover's rating its assessment used. Null without a complete curve ({@link curvePredictions}).
 */
export function buildRatingCurveForMove(move: MoveReview, userRating: number) {
  const points = curvePredictions(move);
  if (!points) return null;
  const bestMove = move.bestMove;
  return buildRatingCurve({
    ratings: points.map((point) => point.rating),
    playedProb: points.map((point) => probOf(point, move.playedMove, point.playedProb) ?? 0),
    bestProb: points.map((point) =>
      bestMove ? (probOf(point, bestMove, point.bestProb) ?? 0) : 0
    ),
    playedIsBest: Boolean(bestMove && move.playedMove === bestMove),
    userRating: move.moverPrediction?.rating ?? userRating
  });
}

export function buildTacticalFacts(move: MoveReview): TacticalFact[] {
  const facts: TacticalFact[] = [];
  const add = (fen: string, mover: "white" | "black") => {
    try {
      // Only what the move created or left behind, not pre-existing geometry.
      facts.push(...analyzeTacticsForPosition(fen, mover, { fenBefore: move.fenBefore }));
    } catch {
      // Invalid/custom positions should not prevent the rest of the review.
    }
  };
  const mover = statusForFen(move.fenBefore).turn;
  if (move.bestMove) {
    const bestAfter = fenAfterUci(move.fenBefore, move.bestMove);
    if (bestAfter) add(bestAfter, mover);
  }
  add(move.fenAfter, mover);
  return facts.filter((fact, index, all) => {
    const key = JSON.stringify(fact);
    return all.findIndex((candidate) => JSON.stringify(candidate) === key) === index;
  });
}

export function buildEngineSignals(move: MoveReview): EngineSignal[] {
  const lines = [...move.topLines].sort((a, b) => a.multipv - b.multipv);
  const best = lines.at(0);
  const second = lines.at(1);
  if (!best || !second) return [];
  const gap = Math.abs(scoreToCentipawns(best.score) - scoreToCentipawns(second.score));
  const signals: EngineSignal[] = [];
  if (best.pv.length >= 5 && gap >= 200) {
    signals.push({
      kind: "forced_sequence",
      lineLengthPly: best.pv.length,
      secondBestLossCp: -Math.round(gap)
    });
  }
  if (gap >= 400) {
    signals.push({ kind: "only_move", nextBestLossCp: -Math.round(gap) });
  }
  return signals;
}

/** Marks of a verified find: the coach is told the move was hard to find. */
const VERIFIED_FINDS: ReadonlySet<MoveAnnotation> = new Set(["brilliant", "great", "excellent"]);
const SAN_TOKEN = /^(O-O(-O)?[+#]?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?)$/;
const RECENT_PLIES = 6;
const PIECE_VALUES: Record<string, number> = { q: 9, r: 5, b: 3, n: 3 };

type Side = "white" | "black";
type TerminalState = NonNullable<ReviewInsightPayload["game"]["terminal"]>;
type PayloadContextFields = NonNullable<ReviewInsightPayload["context"]>;

/** PGN header subset the coach payload can use. Accepts `GameHeaders` directly. */
type InsightPayloadHeaders = Partial<
  Pick<GameHeaders, "white" | "black" | "event" | "opening" | "eco" | "result" | "timeControl">
>;

/** Review-level metadata the coach payload can use (engine identity, Maia trust). */
type InsightReviewMeta = Partial<
  Pick<GameReview, "schemaVersion" | "engineName" | "engineSettings" | "depth" | "moveTimeMs">
>;

/** Whole-game context for one payload; `moves` is the review's full mainline. */
type InsightPayloadContext = {
  moves: readonly MoveReview[];
  headers?: InsightPayloadHeaders | null;
  /**
   * The saved review's metadata. Maia probabilities are only sent when
   * `schemaVersion >= 2` (older reviews carry fake uniform policies).
   */
  review?: InsightReviewMeta | null;
};

function moveNumberSanForPly(ply: number): string {
  return ply % 2 === 1 ? `${Math.ceil(ply / 2)}.` : `${Math.ceil(ply / 2)}...`;
}

function otherSide(side: Side): Side {
  return side === "white" ? "black" : "white";
}

/** Material-aware phase: trades matter more than the move number. */
function phaseFor(ply: number, fen: string): "opening" | "middlegame" | "endgame" {
  const board = fen.split(" ")[0] ?? "";
  let nonPawnMaterial = 0;
  for (const char of board.toLowerCase()) nonPawnMaterial += PIECE_VALUES[char] ?? 0;
  if (nonPawnMaterial <= 26) return "endgame";
  if (ply <= 24 && nonPawnMaterial >= 52) return "opening";
  return "middlegame";
}

function safeStatus(fen: string): ReturnType<typeof statusForFen> | null {
  try {
    return statusForFen(fen);
  } catch {
    return null;
  }
}

/** Newer reviews record the terminal state; "draw" there is insufficient material. */
function storedTerminal(move: MoveReview): TerminalState | undefined {
  if (!move.terminal) return undefined;
  return move.terminal === "draw" ? "insufficient_material" : move.terminal;
}

function terminalFor(fen: string | null | undefined): TerminalState | undefined {
  const status = fen ? safeStatus(fen) : null;
  if (!status?.isEnd) return undefined;
  if (status.isCheckmate) return "checkmate";
  if (status.isStalemate) return "stalemate";
  return "insufficient_material";
}

/** Mover-perspective centipawns, clamped so mate scores stay comparable. */
function moverCp(score: EngineScore, mover: Side): number {
  const cp = Math.max(-1000, Math.min(1000, scoreToCentipawns(score)));
  return mover === "white" ? cp : -cp;
}

function whiteCp(score: EngineScore): number {
  return Math.max(-1000, Math.min(1000, scoreToCentipawns(score)));
}

function terminalAssessment(terminal: TerminalState, mover: Side): EvalAssessment {
  return terminal === "checkmate" ? `${mover}_won` : "draw";
}

function isSanToken(value: string | null | undefined): value is string {
  return Boolean(value && value.length >= 2 && value.length <= 10 && SAN_TOKEN.test(value));
}

function cleanHeader(value: string | null | undefined, max: number): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "?" || trimmed === "-" || trimmed === "*") return undefined;
  return trimmed.slice(0, max);
}

/** Drops undefined keys so optional fields are absent (not `undefined`) on the wire. */
function defined<T extends Record<string, unknown>>(value: T): T {
  const copy = { ...value };
  for (const key of Object.keys(copy)) if (copy[key] === undefined) delete copy[key];
  return copy;
}

function resolveEvalLoss(
  move: MoveReview,
  evalAfter: EngineScore,
  terminal: TerminalState | undefined,
  mover: Side
): number | null {
  if (terminal === "checkmate") return 0;
  if (move.evalLoss !== null && move.evalAfter) return move.evalLoss;
  const reference = move.bestEvalAfter ?? move.evalBefore;
  if (!reference) return null;
  return Math.max(0, Math.min(1000, moverCp(reference, mover) - moverCp(evalAfter, mover)));
}

function buildAlternatives(move: MoveReview) {
  const lines = [...move.topLines].sort((a, b) => a.multipv - b.multipv).slice(0, 3);
  const alternatives: NonNullable<ReviewInsightPayload["engines"]["stockfish"]["alternatives"]> =
    [];
  lines.forEach((line, index) => {
    const san = uciToSan(move.fenBefore, line.pv[0]);
    if (!isSanToken(san)) return;
    alternatives.push(
      defined({
        rank: index + 1,
        san,
        eval: formatEngineScore(line.scoreWhite),
        lineSan: uciLineToSan(move.fenBefore, line.pv).slice(0, 6),
        isPlayed: line.pv[0] === move.playedMove ? true : undefined
      })
    );
  });
  const playedIndex = lines.findIndex((line) => line.pv[0] === move.playedMove);
  return {
    alternatives: alternatives.length >= 2 ? alternatives : undefined,
    playedMoveRank: playedIndex >= 0 ? playedIndex + 1 : undefined
  };
}

/** Maia's three likeliest moves in SAN; undefined when they are flat (no signal to read into). */
function humanTopMoves(move: MoveReview, prediction: RatingPrediction) {
  const moves = prediction.topMoves
    .slice(0, 3)
    .map((item) => ({ san: uciToSan(move.fenBefore, item.uci), prob: round2(item.prob) }))
    .filter((item): item is { san: string; prob: number } => isSanToken(item.san));
  const probs = moves.map((item) => item.prob);
  if (!moves.length || Math.max(...probs) - Math.min(...probs) < 0.02) return undefined;
  return moves;
}

function findPly(moves: readonly MoveReview[], ply: number): MoveReview | undefined {
  return moves.find((item) => item.ply === ply);
}

function buildClock(move: MoveReview, context: InsightPayloadContext | undefined) {
  if (move.clockRemainingMs === undefined) return undefined;
  const toSec = (ms: number) => Math.max(0, Math.min(86_400, Math.round(ms / 1000)));
  const previousOwn = context ? findPly(context.moves, move.ply - 2) : undefined;
  const opponent = context ? findPly(context.moves, move.ply - 1) : undefined;
  // Time spent = own clock after the previous own move − own clock now + increment.
  const increment = Number(context?.headers?.timeControl?.match(/^\d+\+(\d+)$/)?.[1] ?? 0);
  const spentMs =
    previousOwn?.clockRemainingMs !== undefined
      ? previousOwn.clockRemainingMs - move.clockRemainingMs + increment * 1000
      : undefined;
  return defined({
    moverRemainingSec: toSec(move.clockRemainingMs),
    moverSpentSec: spentMs === undefined ? undefined : toSec(spentMs),
    opponentRemainingSec:
      opponent?.clockRemainingMs === undefined ? undefined : toSec(opponent.clockRemainingMs)
  });
}

function evalTrend(points: readonly number[]): PayloadContextFields["trend"] {
  if (points.length < 3) return undefined;
  const first = points[0] ?? 0;
  const last = points[points.length - 1] ?? 0;
  const delta = last - first;
  const range = Math.max(...points) - Math.min(...points);
  if (Math.abs(delta) >= 100) return delta > 0 ? "white_improving" : "black_improving";
  if (range >= 250) return "swinging";
  return "stable";
}

/** The errors each side made before the move, by severity. */
function mistakesBefore(previous: readonly MoveReview[], sideForPly: (ply: number) => Side) {
  const emptyCount = () => ({ inaccuracies: 0, mistakes: 0, blunders: 0 });
  const mistakesSoFar = { white: emptyCount(), black: emptyCount() };
  for (const item of previous) {
    const bucket = mistakesSoFar[sideForPly(item.ply)];
    switch (item.assessment?.severity ?? null) {
      case "inaccuracy":
        bucket.inaccuracies += 1;
        break;
      case "mistake":
        bucket.mistakes += 1;
        break;
      case "blunder":
        bucket.blunders += 1;
        break;
      case null:
        break;
    }
  }
  return mistakesSoFar;
}

/** What was actually played after the move (in the game, from its position), if anything. */
function actualReplyTo(move: MoveReview, ordered: readonly MoveReview[]) {
  const next = findPly(ordered, move.ply + 1);
  if (!next || next.fenBefore !== move.fenAfter || !isSanToken(next.san)) return undefined;
  return defined({
    moveNumberSan: moveNumberSanForPly(next.ply),
    san: next.san,
    annotation: next.assessment?.annotation ?? undefined,
    matchesEngine: Boolean(next.bestMove && next.playedMove === next.bestMove)
  });
}

/**
 * The game's metadata from its PGN headers; the result is the headers', else the final position's.
 */
function gameHeaderFields(
  input: InsightPayloadHeaders | null | undefined,
  ordered: readonly MoveReview[]
) {
  const headers = input ?? {};
  const white = cleanHeader(headers.white, 60);
  const black = cleanHeader(headers.black, 60);
  const eco = cleanHeader(headers.eco, 10);
  const openingName = cleanHeader(headers.opening, 90);
  const last = ordered.at(-1);
  const finalResult = last ? safeStatus(last.fenAfter)?.result : undefined;
  const result = [cleanHeader(headers.result, 10), finalResult].find(
    (value): value is "1-0" | "0-1" | "1/2-1/2" =>
      value === "1-0" || value === "0-1" || value === "1/2-1/2"
  );
  return {
    players: white || black ? defined({ white, black }) : undefined,
    event: cleanHeader(headers.event, 80),
    opening: [eco, openingName].filter(Boolean).join(" ").slice(0, 100) || undefined,
    timeControl: cleanHeader(headers.timeControl, 20),
    result
  };
}

function buildGameContext(
  move: MoveReview,
  mover: Side,
  context: InsightPayloadContext
): PayloadContextFields {
  const ordered = [...context.moves].sort((a, b) => a.ply - b.ply);
  const previous = ordered.filter((item) => item.ply < move.ply);
  const recent = previous.slice(-RECENT_PLIES);
  const sideForPly = (ply: number): Side => ((move.ply - ply) % 2 === 0 ? mover : otherSide(mover));

  const recentMoves = recent
    .filter((item) => isSanToken(item.san))
    .map((item) =>
      defined({
        moveNumberSan: moveNumberSanForPly(item.ply),
        san: item.san,
        mover: sideForPly(item.ply),
        annotation: item.assessment?.annotation ?? undefined,
        evalAfter: item.evalAfter ? formatEngineScore(item.evalAfter) : undefined
      })
    );

  const trendPoints = [
    ...(recent[0]?.evalBefore ? [whiteCp(recent[0].evalBefore)] : []),
    ...recent.flatMap((item) => (item.evalAfter ? [whiteCp(item.evalAfter)] : []))
  ];

  return defined({
    ...gameHeaderFields(context.headers, ordered),
    totalPlies: ordered.length > 0 ? Math.min(1200, ordered.length) : undefined,
    recentMoves: recentMoves.length ? recentMoves : undefined,
    trend: evalTrend(trendPoints),
    mistakesSoFar: mistakesBefore(previous, sideForPly),
    actualReply: actualReplyTo(move, ordered)
  });
}

/**
 * Engine's best continuation after the played move. Newer reviews store the
 * fenAfter search as `replyLines`; older ones only have it as the next ply's
 * best line.
 */
function replyUciFor(
  move: MoveReview,
  context: InsightPayloadContext | undefined
): string[] | undefined {
  const stored = move.replyLines?.find((line) => line.multipv === 1) ?? move.replyLines?.[0];
  if (stored?.pv.length) return stored.pv;
  if (!context) return undefined;
  const next = findPly(context.moves, move.ply + 1);
  if (!next || next.fenBefore !== move.fenAfter || next.bestLine.length === 0) return undefined;
  return next.bestLine;
}

function replyLineFor(
  move: MoveReview,
  context: InsightPayloadContext | undefined
): string[] | undefined {
  const uci = replyUciFor(move, context);
  if (!uci?.length) return undefined;
  const line = uciLineToSan(move.fenAfter, uci).slice(0, 8);
  return line.length ? line : undefined;
}

type WinChance = { win: number; draw: number; loss: number };

/** Permille WDL -> whole percent, optionally flipped to the other side's view. */
function toWinChance(wdl: Wdl | null | undefined, flip: boolean): WinChance | undefined {
  if (!wdl) return undefined;
  const total = wdl.win + wdl.draw + wdl.loss;
  if (!(total > 0)) return undefined;
  const pct = (value: number) => Math.max(0, Math.min(100, Math.round((value / total) * 100)));
  const win = pct(flip ? wdl.loss : wdl.win);
  const loss = pct(flip ? wdl.win : wdl.loss);
  return { win, draw: Math.max(0, 100 - win - loss), loss };
}

/** The engine and its search: its name, the depth the best line reached, the time per move. */
function searchMeta(
  bestLine: AnalysisLine | undefined,
  review: InsightReviewMeta | null | undefined
) {
  const depth =
    bestLine?.depth && bestLine.depth > 0 ? Math.min(250, Math.round(bestLine.depth)) : undefined;
  const moveTimeMs = review?.engineSettings?.moveTimeMs ?? review?.moveTimeMs ?? undefined;
  return {
    engineName: review?.engineName?.trim().slice(0, 60) || undefined,
    depth,
    moveTimeMs: moveTimeMs && moveTimeMs > 0 ? Math.round(moveTimeMs) : undefined
  };
}

/** The mover's winning chances before the move (best play) and after it. */
function winChanceAround(move: MoveReview, bestLine: AnalysisLine | undefined) {
  const before = toWinChance(move.wdlBefore ?? bestLine?.wdl, false);
  // wdlAfter is from the opponent's side (to move after the played move).
  const after = toWinChance(move.wdlAfter, true);
  return before || after ? defined({ before, after }) : undefined;
}

function engineMeta(move: MoveReview, review: InsightReviewMeta | null | undefined) {
  const bestLine = [...move.topLines].sort((a, b) => a.multipv - b.multipv).at(0);
  return { ...searchMeta(bestLine, review), winChance: winChanceAround(move, bestLine) };
}

type HumanLikelihood = "most_likely" | "common" | "plausible" | "unusual" | "rare";

function likelihood(
  prob: number | undefined,
  rank: number | undefined
): HumanLikelihood | undefined {
  if (prob === undefined && rank === undefined) return undefined;
  if (rank === 1) return "most_likely";
  const p = prob ?? 0;
  if (p >= 0.15) return "common";
  if (p >= 0.05) return "plausible";
  if (p >= 0.01) return "unusual";
  return "rare";
}

function probOf(
  prediction: RatingPrediction,
  uci: string | null | undefined,
  stored: number | undefined
): number | undefined {
  if (stored !== undefined && Number.isFinite(stored)) return Math.max(0, Math.min(1, stored));
  if (!uci) return undefined;
  return prediction.topMoves.find((item) => item.uci === uci)?.prob;
}

function rankOf(
  prediction: RatingPrediction,
  uci: string | null | undefined,
  stored: number | undefined
): number | undefined {
  if (stored !== undefined && stored >= 1) return Math.min(300, Math.round(stored));
  if (!uci) return undefined;
  const index = prediction.topMoves.findIndex((item) => item.uci === uci);
  return index >= 0 ? index + 1 : undefined;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Maia's reading of the move at one rating: Maia 3's prediction at the mover's rating, or on a
 * Maia 1 review the level nearest the player's (`userRating`).
 */
function buildMaiaEvidence(
  move: MoveReview,
  userRating: number
): ReviewInsightPayload["engines"]["maia"] {
  const prediction = move.moverPrediction ?? nearestLevel(move, userRating);
  if (!prediction) return undefined;
  const playedProb = probOf(prediction, move.playedMove, prediction.playedProb);
  const playedRank = rankOf(prediction, move.playedMove, prediction.playedRank);
  const best = move.bestMove && move.bestMove !== move.playedMove ? move.bestMove : null;
  const bestProb = best ? probOf(prediction, best, prediction.bestProb) : undefined;
  const bestRank = best ? rankOf(prediction, best, prediction.bestRank) : undefined;
  const whiteWin = move.moverPrediction?.whiteWinProb;
  return defined({
    model: move.moverPrediction ? ("maia3" as const) : ("maia1" as const),
    rating: prediction.rating,
    playedProb: playedProb === undefined ? undefined : round2(playedProb),
    playedRank,
    playedLikelihood: likelihood(playedProb, playedRank),
    bestProb: bestProb === undefined ? undefined : round2(bestProb),
    bestRank,
    bestLikelihood: best ? likelihood(bestProb, bestRank) : undefined,
    topMoves: humanTopMoves(move, prediction),
    whiteWinPct:
      whiteWin !== undefined && Number.isFinite(whiteWin)
        ? Math.round(Math.max(0, Math.min(1, whiteWin)) * 100)
        : undefined
  });
}

/** A Maia 1 review's level nearest the player's rating (ties to the lower level). */
function nearestLevel(move: MoveReview, userRating: number): RatingPrediction | undefined {
  const levels = (move.humanPredictions ?? []).filter((prediction) =>
    isOneOf(MAIA_BUCKETS, prediction.rating)
  );
  const rating = nearestRating(
    levels.map((prediction) => prediction.rating).sort((a, b) => a - b),
    userRating
  );
  return levels.find((prediction) => prediction.rating === rating);
}

/** The curve as the coach gets it: probabilities to two decimals. */
function payloadCurve(curve: RatingCurve): RatingCurve {
  return {
    ...curve,
    playedProb: curve.playedProb.map(round2),
    bestProb: curve.bestProb.map(round2)
  };
}

/**
 * What the coach payload is grounded on: the engine's best move and line, the scores before and
 * after the move, and what it lost. Null when the engine produced no usable best move / evaluation
 * for the position.
 */
function insightGrounds(move: MoveReview) {
  const bestMoveSan = uciToSan(move.fenBefore, move.bestMove);
  const bestLineSan = uciLineToSan(move.fenBefore, move.bestLine).slice(0, 8);
  const evalBefore = move.evalBefore;
  if (!bestMoveSan || bestLineSan.length === 0 || !evalBefore || !isSanToken(move.san)) return null;
  const mover = statusForFen(move.fenBefore).turn;
  const terminal = storedTerminal(move) ?? terminalFor(move.fenAfter);
  const evalAfter = move.evalAfter ?? terminalEval(terminal);
  if (!evalAfter) return null;
  const evalLoss = resolveEvalLoss(move, evalAfter, terminal, mover);
  if (evalLoss === null) return null;
  return { bestMoveSan, bestLineSan, evalBefore, evalAfter, evalLoss, mover, terminal };
}

type InsightGrounds = NonNullable<ReturnType<typeof insightGrounds>>;

/**
 * A finished game has no engine search after the move (no PV), so the review stores no evalAfter.
 * Synthesize it from the terminal state instead of dropping the move: M0 = side to move is mated,
 * 0.00 = drawn.
 */
function terminalEval(terminal: TerminalState | undefined): EngineScore | null {
  if (terminal === "checkmate") return { type: "mate", value: 0 };
  return terminal ? { type: "cp", value: 0 } : null;
}

/**
 * The review's own verdict on the move, which the coach explains and never invents: an unmarked
 * move is sent with no mark, an error with its severity, a verified find as one.
 */
function insightVerdict(assessment: MoveReview["assessment"]) {
  const annotation = assessment?.annotation ?? null;
  const severity = assessment?.severity ?? undefined;
  const curatorReason: CuratorReason = severity
    ? "mistake"
    : annotation && VERIFIED_FINDS.has(annotation)
      ? "difficult_find"
      : "move_review";
  return {
    annotation,
    severity,
    assessmentTags: assessment?.tags.length ? assessment.tags : undefined,
    curatorReason
  };
}

/** The game facts about the move: where it was played, by whom, and how the game stands after. */
function insightGame(
  move: MoveReview,
  grounds: InsightGrounds,
  phase: ReturnType<typeof phaseFor>
): ReviewInsightPayload["game"] {
  return defined({
    ply: move.ply,
    moveNumberSan: moveNumberSanForPly(move.ply),
    san: move.san,
    mover: grounds.mover,
    fenBefore: move.fenBefore,
    fenAfter: move.fenAfter,
    phase,
    givesCheck: safeStatus(move.fenAfter)?.isCheck ? true : undefined,
    terminal: grounds.terminal
  });
}

/** Stockfish's evidence: the evals around the move, its best line, the alternatives and reply. */
function stockfishEvidence(
  move: MoveReview,
  grounds: InsightGrounds,
  replyLineSan: string[] | undefined,
  review: InsightReviewMeta | null | undefined
): ReviewInsightPayload["engines"]["stockfish"] {
  const { mover, terminal, evalAfter } = grounds;
  const bestTerminal = move.bestMove
    ? terminalFor(fenAfterUci(move.fenBefore, move.bestMove))
    : undefined;
  const assessmentBefore = assessScore(grounds.evalBefore);
  const assessmentAfter = terminal ? terminalAssessment(terminal, mover) : assessScore(evalAfter);
  const assessmentAfterBest = bestTerminal
    ? terminalAssessment(bestTerminal, mover)
    : assessScore(move.bestEvalAfter);
  const { alternatives, playedMoveRank } = buildAlternatives(move);
  return defined({
    evalBefore: formatEngineScore(grounds.evalBefore),
    evalAfter: formatEngineScore(evalAfter),
    evalLossCp: Math.max(0, Math.round(grounds.evalLoss)),
    bestMoveSan: grounds.bestMoveSan,
    bestLineSan: grounds.bestLineSan,
    evalPerspective: "white" as const,
    bestEvalAfter: move.bestEvalAfter ? formatEngineScore(move.bestEvalAfter) : undefined,
    assessment:
      assessmentBefore && assessmentAfter
        ? defined({
            before: assessmentBefore,
            after: assessmentAfter,
            afterBest: assessmentAfterBest
          })
        : undefined,
    alternatives,
    playedMoveRank: move.playedRank ?? playedMoveRank,
    replyLineSan,
    ...engineMeta(move, review)
  });
}

/**
 * Maia's evidence: its reading of the move at one rating, and the rating curve when the move has a
 * complete one. Maia probabilities are only trusted for reviews with `schemaVersion >= 2` (older
 * reviews carry fake uniform policies); without a review, the move's own analysis read Maia 3.
 */
function maiaEvidence(
  move: MoveReview,
  userRating: number,
  review: InsightReviewMeta | null | undefined,
  analysed: boolean
): Pick<ReviewInsightPayload["engines"], "maia" | "maiaCurve"> {
  if ((review?.schemaVersion ?? (analysed ? GAME_REVIEW_SCHEMA_VERSION : 0)) < 2) return {};
  const curve = buildRatingCurveForMove(move, userRating);
  return {
    maia: buildMaiaEvidence(move, userRating),
    maiaCurve: curve ? payloadCurve(curve) : undefined
  };
}

/**
 * The payload for a reviewed move explained from its own deep analysis: the analysis supplies the
 * evaluations and lines (so a saved move too thin for a payload of its own can still be explained),
 * and the review's facts stand in when the analysis's can't brief a model. Null when neither can.
 */
export function analysedInsightPayload(
  move: MoveReview,
  analysis: CommentaryMoveAnalysis,
  options: Omit<InsightPayloadOptions, "analysis">
): ReviewInsightPayload | null {
  return (
    buildInsightPayload(withMoveAnalysis(move, analysis), { ...options, analysis }) ??
    buildInsightPayload(move, options)
  );
}

/**
 * A reviewed move with its own deep analysis's evaluations, lines and motifs in place of the
 * review's (engines.analyseMoveForCommentary). The review's verdict on it (the mark the board
 * shows), its Maia reading at the player's level and its clock stay. Maia's odds of the review's
 * best move are dropped when the analysis found another one (they are read from Maia's moves then).
 */
export function withMoveAnalysis(move: MoveReview, analysis: CommentaryMoveAnalysis): MoveReview {
  const deep = analysis.move;
  const sameBest = deep.bestMove === move.bestMove;
  const withoutBestOdds = (prediction: RatingPrediction): RatingPrediction => {
    if (sameBest) return prediction;
    const { bestProb, bestRank, ...rest } = prediction;
    void bestProb;
    void bestRank;
    return rest;
  };
  return {
    ...move,
    evalBefore: deep.evalBefore,
    evalAfter: deep.evalAfter,
    bestEvalAfter: deep.bestEvalAfter,
    evalLoss: deep.evalLoss,
    bestMove: deep.bestMove,
    bestLine: deep.bestLine,
    topLines: deep.topLines,
    replyLines: deep.replyLines,
    playedRank: deep.playedRank,
    playedLineScore: deep.playedLineScore,
    wdlBefore: deep.wdlBefore,
    wdlAfter: deep.wdlAfter,
    terminal: deep.terminal,
    motifs: deep.motifs,
    verification: deep.verification,
    ...(move.moverPrediction ? { moverPrediction: withoutBestOdds(move.moverPrediction) } : {}),
    ...(move.humanPredictions
      ? { humanPredictions: move.humanPredictions.map(withoutBestOdds) }
      : {})
  };
}

/**
 * The lines of a move's analysis that its commentary's moves link to (saved with the explanation):
 * the mover's options (the engine's lines in order, the checked human moves, the second engine's
 * line), the opponent's, and the threat.
 */
export function analysisLines(analysis: CommentaryMoveAnalysis): CommentaryLines {
  const { move } = analysis;
  const ranked = (lines: readonly AnalysisLine[]) =>
    [...lines].sort((a, b) => a.multipv - b.multipv);
  const numbered = (...groups: (readonly AnalysisLine[])[]) =>
    groups.flat().map((line, index) => ({ multipv: index + 1, pv: [...line.pv] }));
  return {
    top: numbered(
      ranked(move.topLines),
      analysis.moverCandidateLines,
      ranked(analysis.second?.lines ?? []).slice(0, 1)
    ),
    reply: numbered(ranked(move.replyLines ?? []), analysis.replyCandidateLines),
    ...(analysis.threat ? { threat: [...analysis.threat.line.pv] } : {})
  };
}

/**
 * `lines` with the lines the commentator's tools looked at from the move (`extra`, from main) after
 * them, numbered on, so the moves the prose names from them link too.
 */
export function withToolLines(
  lines: CommentaryLines,
  extra: Pick<CommentaryLines, "top" | "reply"> | undefined
): CommentaryLines {
  if (!extra) return lines;
  const after = (first: CommentaryLines["top"], more: CommentaryLines["top"]) => [
    ...first,
    ...more.map((line, index) => ({ multipv: first.length + index + 1, pv: [...line.pv] }))
  ];
  return { ...lines, top: after(lines.top, extra.top), reply: after(lines.reply, extra.reply) };
}

/** Comments sent with a move so a new one carries the story on (the payload keeps three). */
const PREVIOUS_COMMENTS = 3;

/** An earlier comment of the same game: the move it was about (by its ply) and its text. */
export type PreviousComment = { ply: number; san: string; text: string };

/**
 * `payload` with the last comments written before its move (oldest first), so the commentary
 * builds a narrative and doesn't repeat itself. Moves that aren't SAN are skipped.
 */
export function withPreviousComments(
  payload: ReviewInsightPayload,
  comments: readonly PreviousComment[]
): ReviewInsightPayload {
  const previous = comments
    .filter((comment) => comment.ply < payload.game.ply && isSanToken(comment.san))
    .sort((a, b) => a.ply - b.ply)
    .slice(-PREVIOUS_COMMENTS)
    .map((comment) => ({
      moveNumberSan: moveNumberSanForPly(comment.ply),
      san: comment.san,
      text: comment.text.slice(0, 1600)
    }))
    .filter((comment) => comment.text.trim().length > 0);
  return previous.length ? { ...payload, previousComments: previous } : payload;
}

/**
 * A broadcast's commentator: the game's context as the broadcast gives it (players, event, recent
 * moves, what came next) and the clocks, in place of a review's.
 */
export type CommentatorFacts = {
  context: PayloadContextFields;
  clock?: NonNullable<ReviewInsightPayload["clock"]>;
};

/** Who the coach writes for, how long, and (optionally) the whole game around the move. */
type InsightPayloadOptions = {
  userRating: number;
  commentaryDetail?: CommentaryDetail;
  playerColor?: Side;
  context?: InsightPayloadContext;
  /**
   * The move's own deep analysis: its facts (options, threat, plans, second opinion) join the
   * payload, and its search is the evidence (the move should already carry its evaluations; see
   * {@link withMoveAnalysis}).
   */
  analysis?: CommentaryMoveAnalysis;
  /** Written by a broadcast's commentator, about the players, instead of the coach to the player. */
  commentator?: CommentatorFacts;
};

/**
 * Build the grounded payload for one move: Game review's coach (to the player) or a broadcast's
 * commentator (to viewers, `commentator`), from the same facts.
 *
 * Pass `context` (the whole review's moves + PGN headers) so the coach also
 * sees recent history, the engine's reply to the played move, what was actually
 * played next, and game metadata. Returns null only when the engine produced no
 * usable best move / evaluation for the position.
 */
export function buildInsightPayload(
  move: MoveReview,
  options: InsightPayloadOptions
): ReviewInsightPayload | null {
  const { userRating, commentaryDetail = "balanced", context, analysis, commentator } = options;
  const grounds = insightGrounds(move);
  if (!grounds) return null;
  const replyLineSan =
    move.playedMove !== move.bestMove && !grounds.terminal
      ? replyLineFor(move, context)
      : undefined;
  const phase = phaseFor(move.ply, move.fenBefore);
  const threat = analysis ? threatSignal(analysis) : null;

  return defined({
    schemaVersion: REVIEW_INSIGHT_PAYLOAD_VERSION,
    ...speaker(options),
    game: insightGame(move, grounds, phase),
    engines: defined({
      stockfish: stockfishEvidence(move, grounds, replyLineSan, evidenceMeta(options)),
      ...maiaEvidence(move, userRating, context?.review, Boolean(analysis))
    }),
    ...insightVerdict(move.assessment),
    tacticalFacts: buildTacticalFacts(move),
    engineSignals: [...buildEngineSignals(move), ...(threat ? [threat] : [])],
    ...boardFacts(move, { replyLineSan, phase, options }),
    context: commentator?.context ?? (context && buildGameContext(move, grounds.mover, context)),
    analysis: analysis ? buildAnalysisFacts(analysis) : undefined,
    commentaryDetail
  });
}

/** The move's board facts: its ideas, the best move's motifs and the clocks. */
function boardFacts(
  move: MoveReview,
  {
    replyLineSan,
    phase,
    options
  }: {
    replyLineSan: string[] | undefined;
    phase: ReturnType<typeof phaseFor>;
    options: InsightPayloadOptions;
  }
): Pick<ReviewInsightPayload, "bestMoveMotifs" | "clock" | "ideas"> {
  const motifs = move.motifs.filter((motif) => motif.length > 0 && motif.length <= 30).slice(0, 6);
  const clock = options.commentator ? options.commentator.clock : buildClock(move, options.context);
  const ideas = buildIdeaFacts({
    fenBefore: move.fenBefore,
    playedUci: move.playedMove,
    bestUci: move.bestMove,
    bestLine: move.bestLine,
    replyLine: replyLineSan ? replyUciFor(move, options.context) : undefined,
    early: phase === "opening" || move.ply <= 30
  });
  return {
    bestMoveMotifs: motifs.length ? motifs : undefined,
    clock: clock && Object.keys(clock).length ? clock : undefined,
    ideas: ideas ?? undefined
  };
}

/** Who speaks: the coach to the player (and who that is), or the commentator to viewers. */
function speaker({
  commentator,
  userRating,
  playerColor = "white"
}: InsightPayloadOptions): Pick<ReviewInsightPayload, "voice" | "player"> {
  return commentator
    ? { voice: "commentator" }
    : { player: { rating: userRating, color: playerColor } };
}

/** The engine and search the evidence is from: the move's own analysis's, else the review's. */
function evidenceMeta({
  analysis,
  context
}: InsightPayloadOptions): InsightReviewMeta | null | undefined {
  if (!analysis) return context?.review;
  return {
    schemaVersion: context?.review?.schemaVersion,
    engineName: analysis.engineName,
    moveTimeMs: analysis.search.moveTimeMs
  };
}

/**
 * The move has Maia data to show: Maia 3's prediction at the mover's rating (every move of a Maia 3
 * review), or a complete rating curve (Maia 3's 21 ratings, a Maia 1 review's five levels).
 */
export function hasUsableMaiaData(move: MoveReview): boolean {
  return Boolean(move.moverPrediction) || curvePredictions(move) !== null;
}
