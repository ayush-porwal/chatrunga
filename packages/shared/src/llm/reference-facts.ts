import { normalizeMove } from "chessops/chess";
import { makeSan } from "chessops/san";
import { parseUci } from "chessops/util";
import type { OpeningFactsPayload, TablebaseFactsPayload } from "../schemas/review-insight";
import type {
  OpeningMoveCounts,
  OpeningPosition,
  OpeningStatsSource,
  TablebaseCategory,
  TablebasePosition
} from "../types/references";
import { positionFromFen } from "../chess/position";

/**
 * The commentary payload's reference facts: the endgame tablebase's exact verdict on a move, and
 * opening statistics for the position it was played from (masters and installed databases). Every
 * move is turned into SAN on the position itself, so the facts only name legal moves, written the
 * way the rest of the payload writes them.
 */

type TablebaseResult = TablebaseFactsPayload["before"];
type MoveStat = OpeningFactsPayload["sources"][number]["topMoves"][number];
type SourceFacts = OpeningFactsPayload["sources"][number];

/** Most pieces a tablebase covers (Lichess serves up to seven). */
export const TABLEBASE_MAX_PIECES = 7;
/** A position reached in fewer games than this has left the known games: no statistics. */
const BOOK_MIN_GAMES = 10;
/** A move chosen in at least this share of the games (or these many) is regular theory. */
const THEORY_SHARE_PCT = 5;
const THEORY_MIN_GAMES = 20;
const TOP_MOVES = 5;
const BEST_TABLEBASE_MOVES = 3;

/** The pieces on the board of a FEN (0 when unreadable). */
export function pieceCount(fen: string): number {
  const placement = fen.split(" ")[0] ?? "";
  return (placement.match(/[pnbrqk]/gi) ?? []).length;
}

/** The mover's result from Lichess's category for the side to move (null: not exact). */
function resultOf(category: TablebaseCategory): TablebaseResult | null {
  switch (category) {
    case "win":
      return "win";
    case "cursed-win":
      return "cursed_win";
    case "draw":
      return "draw";
    case "blessed-loss":
      return "blessed_loss";
    case "loss":
      return "loss";
    default:
      return null;
  }
}

const OPPOSITE: Record<TablebaseResult, TablebaseResult> = {
  win: "loss",
  cursed_win: "blessed_loss",
  draw: "draw",
  blessed_loss: "cursed_win",
  loss: "win"
};

const RANK: Record<TablebaseResult, number> = {
  win: 4,
  cursed_win: 3,
  draw: 2,
  blessed_loss: 1,
  loss: 0
};

/** `uci` in SAN on `fen` (castling written either way); null when it isn't legal there. */
export function sanOfUci(fen: string, uci: string): string | null {
  try {
    const pos = positionFromFen(fen);
    const parsed = parseUci(uci);
    if (!parsed) return null;
    const move = normalizeMove(pos, parsed);
    return pos.isLegal(move) ? makeSan(pos, move) : null;
  } catch {
    return null;
  }
}

/** Check and mate marks don't change which move is meant. */
function sameMove(a: string, b: string): boolean {
  return a.replace(/[+#]+$/, "") === b.replace(/[+#]+$/, "");
}

/**
 * The tablebase's verdict on `playedSan` from `fenBefore` (seven pieces or fewer), from the
 * tablebase's answer for that position. Undefined when the position isn't covered, a result isn't
 * exact, the played move isn't among its moves, or the answer says the move improved the result.
 */
export function buildTablebaseFacts(input: {
  fenBefore: string;
  playedSan: string;
  position: TablebasePosition;
}): TablebaseFactsPayload | undefined {
  const pieces = pieceCount(input.fenBefore);
  if (pieces < 2 || pieces > TABLEBASE_MAX_PIECES) return undefined;
  const before = resultOf(input.position.category);
  if (!before) return undefined;
  const moves = input.position.moves.flatMap((move) => {
    const result = resultOf(move.category);
    const san = sanOfUci(input.fenBefore, move.uci);
    return result && san ? [{ san, result: OPPOSITE[result], dtm: move.dtm }] : [];
  });
  const played = moves.find((move) => sameMove(move.san, input.playedSan));
  // With perfect play no move does better than the position's result: an answer saying otherwise
  // (its categories computed apart) can't say whether the move kept or changed it.
  if (!played || RANK[played.result] > RANK[before]) return undefined;
  const keepers = moves.filter((move) => RANK[move.result] === RANK[before]);
  const winning = before === "win";
  return defined<TablebaseFactsPayload>({
    pieces,
    before,
    after: played.result,
    verdict: RANK[played.result] === RANK[before] ? "keeps_result" : "throws_away_result",
    // "The only move" means something when there was a result to keep and other moves to try.
    onlyMove: before !== "loss" && moves.length > 1 ? keepers.length === 1 : undefined,
    mateInBefore: winning ? mateMoves(input.position.dtm, 0) : undefined,
    bestMoves: keepers.slice(0, BEST_TABLEBASE_MOVES).map((move) =>
      defined({
        san: move.san,
        result: move.result,
        // The opponent moves first after it: one more ply to the mate.
        mateIn: winning ? mateMoves(move.dtm, 1) : undefined
      })
    )
  });
}

/** Moves to mate from a depth in plies (`extraPlies` before it starts); undefined when unknown. */
function mateMoves(dtm: number | null, extraPlies: number): number | undefined {
  if (dtm === null || dtm === 0) return undefined;
  const moves = Math.ceil((Math.abs(dtm) + extraPlies) / 2);
  return moves >= 1 && moves <= 300 ? moves : undefined;
}

/**
 * Opening statistics for `playedSan` from `fenBefore`: each source's record of the position (the
 * installed databases count as one source), the played move's status in the source with the most
 * games, the opening's name and a strong masters game in which the move was played. Undefined
 * without any source, or when the position was (almost) never reached: the game has left the
 * known games, and saying so for every later move would be noise.
 */
export function buildOpeningFacts(input: {
  fenBefore: string;
  playedSan: string;
  sources: readonly OpeningStatsSource[];
}): OpeningFactsPayload | undefined {
  const masters = input.sources.find((source) => source.kind === "masters")?.position;
  const local = mergePositions(
    input.sources.filter((source) => source.kind === "local").map((source) => source.position)
  );
  const positions = [
    ...(masters ? [{ source: "masters" as const, position: masters }] : []),
    ...(local ? [{ source: "local" as const, position: local }] : [])
  ];
  const facts = positions.map(({ source, position }) =>
    sourceFacts(input.fenBefore, input.playedSan, source, position)
  );
  const primary = facts.reduce<(typeof facts)[number] | undefined>(
    (best, next) => (!best || next.facts.games > best.facts.games ? next : best),
    undefined
  );
  if (!primary || primary.facts.games < BOOK_MIN_GAMES) return undefined;
  const name = [masters?.opening, local?.opening]
    .find((value) => value?.trim())
    ?.trim()
    .slice(0, 100);
  return defined({
    name: name || undefined,
    theory: theoryOf(primary.facts, primary.playedIsTop),
    sources: facts.map((item) => item.facts),
    topGame: masters ? topGameOf(input.fenBefore, input.playedSan, masters) : undefined
  });
}

function theoryOf(facts: SourceFacts, playedIsTop: boolean): OpeningFactsPayload["theory"] {
  // Not among the moves the source lists, though some games went elsewhere: seldom played.
  if (!facts.played) return "rare";
  if (facts.played.games === 0) return "novelty";
  if (playedIsTop) return "main_line";
  if (facts.played.sharePct >= THEORY_SHARE_PCT || facts.played.games >= THEORY_MIN_GAMES)
    return "theory";
  return "rare";
}

function sourceFacts(
  fen: string,
  playedSan: string,
  source: SourceFacts["source"],
  position: OpeningPosition
): { facts: SourceFacts; playedIsTop: boolean } {
  const total = position.white + position.draws + position.black;
  const moves = position.moves
    .flatMap((move) => {
      const san = sanOfUci(fen, move.uci);
      return san ? [moveStat(san, move, total)] : [];
    })
    .sort((a, b) => b.games - a.games);
  const played = moves.find((move) => sameMove(move.san, playedSan));
  // A source lists only its most played moves (the masters database): games it doesn't list went
  // to other moves, so a move missing from the list may still have been played, if seldom.
  const unlisted = total - moves.reduce((sum, move) => sum + move.games, 0);
  const stat = played ?? (unlisted > 0 ? null : moveStat(playedSan, emptyCounts, total));
  const playedStat: SourceFacts["played"] = stat
    ? defined({
        games: stat.games,
        sharePct: stat.sharePct,
        whitePct: stat.whitePct,
        drawPct: stat.drawPct,
        blackPct: stat.blackPct,
        averageRating: stat.averageRating
      })
    : undefined;
  return {
    facts: defined({
      source,
      games: total,
      played: playedStat,
      topMoves: moves.slice(0, TOP_MOVES)
    }),
    playedIsTop: played !== undefined && played === moves[0] && played.games > 0
  };
}

const emptyCounts: OpeningMoveCounts = {
  uci: "",
  white: 0,
  draws: 0,
  black: 0,
  averageRating: null
};

function moveStat(san: string, counts: OpeningMoveCounts, total: number): MoveStat {
  const games = counts.white + counts.draws + counts.black;
  const pct = (part: number, whole: number) =>
    whole > 0 ? Math.min(100, Math.max(0, Math.round((part / whole) * 100))) : 0;
  const rating = counts.averageRating;
  return defined({
    san,
    games,
    sharePct: pct(games, total),
    whitePct: pct(counts.white, games),
    drawPct: pct(counts.draws, games),
    blackPct: pct(counts.black, games),
    averageRating:
      rating !== null && Number.isFinite(rating) && rating > 0 && rating <= 3500
        ? Math.round(rating)
        : undefined
  });
}

/**
 * The installed databases as one: counts added up per move, average ratings weighted by the rated
 * games each average covers. Null without any.
 */
export function mergePositions(positions: readonly OpeningPosition[]): OpeningPosition | null {
  if (!positions.length) return null;
  if (positions.length === 1) return positions[0];
  const moves = new Map<string, OpeningMoveCounts & { ratedGames: number; ratingSum: number }>();
  for (const position of positions) {
    for (const move of position.moves) {
      const entry = moves.get(move.uci) ?? {
        ...emptyCounts,
        uci: move.uci,
        ratedGames: 0,
        ratingSum: 0
      };
      const games = move.white + move.draws + move.black;
      entry.white += move.white;
      entry.draws += move.draws;
      entry.black += move.black;
      if (move.averageRating !== null) {
        const rated = move.ratedGames ?? games;
        entry.ratedGames += rated;
        entry.ratingSum += move.averageRating * rated;
      }
      moves.set(move.uci, entry);
    }
  }
  return {
    white: positions.reduce((sum, position) => sum + position.white, 0),
    draws: positions.reduce((sum, position) => sum + position.draws, 0),
    black: positions.reduce((sum, position) => sum + position.black, 0),
    moves: [...moves.values()].map(({ ratedGames, ratingSum, ...move }) => ({
      ...move,
      averageRating: ratedGames > 0 ? ratingSum / ratedGames : null
    })),
    topGames: positions.flatMap((position) => position.topGames),
    opening: positions.find((position) => position.opening)?.opening ?? null
  };
}

/** The strongest listed masters game in which the played move was chosen (names kept short). */
function topGameOf(
  fen: string,
  playedSan: string,
  position: OpeningPosition
): OpeningFactsPayload["topGame"] {
  const game = position.topGames.find((candidate) => {
    const san = candidate.uci ? sanOfUci(fen, candidate.uci) : null;
    return san !== null && sameMove(san, playedSan);
  });
  if (!game) return undefined;
  const white = game.white.trim().slice(0, 60);
  const black = game.black.trim().slice(0, 60);
  if (!white || !black) return undefined;
  return defined<NonNullable<OpeningFactsPayload["topGame"]>>({
    white,
    black,
    year: game.year !== null && game.year >= 1400 && game.year <= 2100 ? game.year : undefined,
    result: game.winner === "white" ? "1-0" : game.winner === "black" ? "0-1" : "1/2-1/2"
  });
}

/** Drops undefined keys so optional fields are absent on the wire. */
function defined<T extends Record<string, unknown>>(value: T): T {
  const copy = { ...value };
  for (const key of Object.keys(copy)) if (copy[key] === undefined) delete copy[key];
  return copy;
}
