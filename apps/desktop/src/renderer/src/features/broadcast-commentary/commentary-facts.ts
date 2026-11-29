import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import { parseClock } from "@chaturanga/shared/chess/move-times";
import { standardCastlingUci } from "@chaturanga/shared/chess/review";
import type { BroadcastPlayer, BroadcastResult } from "@chaturanga/shared/types/broadcast";
import type { Color, MoveNode } from "@chaturanga/shared/types/chess";
import type { CommentaryMoveAnalysis } from "@chaturanga/shared/types/engine";
import type { CommentaryDetail } from "../game-review/review-utils";
import { buildInsightPayload, type CommentatorFacts } from "../game-review/review-facts";

/**
 * The facts the AI commentator gets for one move of a followed broadcast game: the same payload
 * Game review's coach gets (review-facts.ts), from the move's own deep analysis
 * (engines.analyseMoveForCommentary) and the broadcast's game — the players, the event, the line
 * so far, what came next and the clocks — in the commentator's voice.
 */

/** Moves of the line before the commentated one that are sent. */
const RECENT_MOVES = 8;
const SAN_TOKEN = /^(O-O(-O)?[+#]?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?)$/;

/** The commentary entry of a live move: the game, and the move by its ply and UCI. */
export function commentaryKey(gameId: string, node: Pick<MoveNode, "ply" | "uci">): string {
  return `${gameId}:${node.ply}:${node.uci ?? ""}`;
}

function turnOf(fen: string): Color {
  return fen.split(" ")[1] === "b" ? "black" : "white";
}

function fullMove(fen: string): number {
  return Number(fen.split(" ")[5]) || 1;
}

/** "24." / "24..." for the move played from `fenBefore` (the prompt's notation). */
function moveNumberSan(fenBefore: string): string {
  return `${fullMove(fenBefore)}${turnOf(fenBefore) === "white" ? "." : "..."}`;
}

/** A move as the move list numbers it ("19. Nf3", "19… h6"). */
export function moveLabel(node: Pick<MoveNode, "fenBefore" | "san">): string {
  const white = turnOf(node.fenBefore) === "white";
  return `${fullMove(node.fenBefore)}${white ? "." : "…"} ${node.san ?? ""}`;
}

/** Who played the move: its side and that player. */
export function moverOf(
  node: Pick<MoveNode, "fenBefore">,
  players: { white: BroadcastPlayer; black: BroadcastPlayer }
): { side: Color; player: BroadcastPlayer } {
  const side = turnOf(node.fenBefore);
  return { side, player: players[side] };
}

/**
 * The live line's moves up to `nodeId` (the first move first), when `nodeId` is a move of it;
 * null for the start or a move of your own.
 */
export function liveLineTo(
  moveTree: readonly MoveNode[],
  liveIds: readonly string[],
  nodeId: string
): MoveNode[] | null {
  const index = liveIds.indexOf(nodeId);
  if (index < 1) return null;
  const byId = new Map(moveTree.map((node) => [node.id, node]));
  const line: MoveNode[] = [];
  for (const id of liveIds.slice(1, index + 1)) {
    const node = byId.get(id);
    if (!node?.san || !node.uci) return null;
    line.push(node);
  }
  return line;
}

/** The live move after `nodeId`, when the game went on from it. */
export function liveMoveAfter(
  moveTree: readonly MoveNode[],
  liveIds: readonly string[],
  nodeId: string
): MoveNode | null {
  const index = liveIds.indexOf(nodeId);
  const nextId = index >= 0 ? liveIds[index + 1] : undefined;
  return (nextId && moveTree.find((node) => node.id === nextId)) || null;
}

/** Remaining time in whole seconds from a `[%clk]` reading. */
function clockSeconds(clock: string | null | undefined): number | undefined {
  const ms = parseClock(clock);
  return ms === null ? undefined : Math.max(0, Math.min(86_400, Math.round(ms / 1000)));
}

const RESULTS: Partial<Record<BroadcastResult, "1-0" | "0-1" | "1/2-1/2">> = {
  "1-0": "1-0",
  "0-1": "0-1",
  "½-½": "1/2-1/2"
};

/** The broadcast's side of the facts: the game around the move and the clocks. */
function commentatorFacts(input: {
  players: { white: BroadcastPlayer; black: BroadcastPlayer };
  event: { tournament: string; round: string };
  line: readonly MoveNode[];
  next: MoveNode | null;
  result: BroadcastResult | null;
  analysis: CommentaryMoveAnalysis;
}): CommentatorFacts {
  const node = input.line.at(-1);
  const previous = input.line.at(-2);
  const name = (player: BroadcastPlayer) => player.name.trim().slice(0, 60) || undefined;
  const rating = (player: BroadcastPlayer) =>
    player.rating !== null && player.rating >= 0 && player.rating <= 3500
      ? Math.round(player.rating)
      : undefined;
  const event = [input.event.tournament.trim(), input.event.round.trim()]
    .filter(Boolean)
    .join(", ")
    .slice(0, 80);
  const recentMoves = input.line
    .slice(-RECENT_MOVES - 1, -1)
    .filter((move) => move.san && SAN_TOKEN.test(move.san))
    .map((move) => ({
      moveNumberSan: moveNumberSan(move.fenBefore),
      san: move.san!,
      mover: turnOf(move.fenBefore)
    }));
  const actualReply = actualReplyFacts(node, input.next, input.analysis);
  const result = input.result ? RESULTS[input.result] : undefined;
  const clock = defined({
    moverRemainingSec: clockSeconds(node?.clockAfter),
    opponentRemainingSec: clockSeconds(previous?.clockAfter)
  });
  return {
    context: defined({
      players: defined({ white: name(input.players.white), black: name(input.players.black) }),
      ratings: emptyToUndefined(
        defined({ white: rating(input.players.white), black: rating(input.players.black) })
      ),
      event: event || undefined,
      recentMoves: recentMoves.length ? recentMoves : undefined,
      result,
      actualReply
    }),
    ...(Object.keys(clock).length ? { clock } : {})
  };
}

/** The move the game went on with after `node`, and whether it was the engine's best reply. */
function actualReplyFacts(
  node: MoveNode | undefined,
  next: MoveNode | null,
  analysis: CommentaryMoveAnalysis
) {
  if (!node || !next?.san || next.fenBefore !== node.fenAfter || !SAN_TOKEN.test(next.san)) {
    return undefined;
  }
  const bestReply = analysis.move.replyLines?.[0]?.pv[0];
  return {
    moveNumberSan: moveNumberSan(next.fenBefore),
    san: next.san,
    // The broadcast's castling may be king-takes-rook (e1h1); the engine's is e1g1.
    matchesEngine: Boolean(
      bestReply && next.uci && standardCastlingUci(next.fenBefore, next.uci) === bestReply
    )
  };
}

/**
 * The commentator's facts for the last move of `line` (the live line from its first move), from
 * the move's deep analysis. Null when the analysis isn't of that move, or the engine found nothing
 * to ground an explanation on.
 */
export function buildCommentaryPayload(input: {
  players: { white: BroadcastPlayer; black: BroadcastPlayer };
  event: { tournament: string; round: string };
  line: readonly MoveNode[];
  /** The live move after it, when the game went on. */
  next: MoveNode | null;
  /** The game's result, when the move is its last one. */
  result: BroadcastResult | null;
  analysis: CommentaryMoveAnalysis;
  detail: CommentaryDetail;
}): ReviewInsightPayload | null {
  const node = input.line.at(-1);
  const deep = input.analysis.move;
  if (!node?.san || !node.uci || deep.fenBefore !== node.fenBefore) return null;
  if (deep.playedMove !== standardCastlingUci(node.fenBefore, node.uci)) return null;
  return buildInsightPayload(
    { ...deep, nodeId: node.id, ply: node.ply, san: node.san },
    {
      userRating: input.analysis.maia?.rating ?? 2600,
      commentaryDetail: input.detail,
      analysis: input.analysis,
      commentator: commentatorFacts(input)
    }
  );
}

/** Drops undefined keys so optional fields are absent on the wire. */
function defined<T extends Record<string, unknown>>(value: T): T {
  const copy = { ...value };
  for (const key of Object.keys(copy)) if (copy[key] === undefined) delete copy[key];
  return copy;
}

function emptyToUndefined<T extends object>(value: T): T | undefined {
  return Object.keys(value).length ? value : undefined;
}
