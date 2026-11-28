import {
  broadcastCommentaryPayloadSchema,
  type BroadcastCommentaryPayload
} from "@chaturanga/shared/schemas/broadcast-commentary";
import { scoreFromWhitePerspective } from "@chaturanga/shared/chess/review";
import type { BroadcastPlayer, BroadcastResult } from "@chaturanga/shared/types/broadcast";
import type { Color, MoveNode } from "@chaturanga/shared/types/chess";
import type { EngineScore } from "@chaturanga/shared/types/engine";
import { useAnalysisStore } from "../../stores/analysis-store";
import { assessScore, uciLineToSan } from "../game-review/review-utils";

/**
 * The facts the AI commentator gets for one move of a followed broadcast game: who played it,
 * where it stands in the game, the line before it, the clocks and whatever engine evaluations are
 * known (the analysis panel's search, else the boards' quick evaluations).
 */

/** An engine's reading of a position: its score (White's point of view) and best line (UCI). */
export type PositionReading = { score: EngineScore | null; pv: readonly string[] };

/** Moves of the line before the commentated one that are sent, and engine line length. */
const RECENT_MOVES = 10;
const LINE_MOVES = 8;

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

function player(value: BroadcastPlayer) {
  return {
    name: value.name.trim().slice(0, 80),
    ...(value.title ? { title: value.title } : {}),
    ...(value.rating !== null ? { rating: value.rating } : {})
  };
}

function engineFacts(node: MoveNode, reading: (fen: string) => PositionReading | null) {
  const before = reading(node.fenBefore);
  const after = reading(node.fenAfter);
  const bestLineSan = uciLineToSan(node.fenBefore, before?.pv.slice(0, LINE_MOVES) ?? []);
  const replyLineSan = uciLineToSan(node.fenAfter, after?.pv.slice(0, LINE_MOVES) ?? []);
  const facts = {
    ...(assessScore(before?.score) ? { before: assessScore(before?.score) } : {}),
    ...(assessScore(after?.score) ? { after: assessScore(after?.score) } : {}),
    ...(bestLineSan.length
      ? {
          bestMoveSan: bestLineSan[0],
          bestLineSan,
          playedIsBest: before?.pv[0] === node.uci
        }
      : {}),
    ...(replyLineSan.length ? { replyLineSan } : {})
  };
  return Object.keys(facts).length ? facts : undefined;
}

/**
 * The commentator's facts for the last move of `line` (the live line from its first move), checked
 * with the schema main validates with. Null when they don't fit it.
 */
export function buildCommentaryPayload(input: {
  players: { white: BroadcastPlayer; black: BroadcastPlayer };
  event: { tournament: string; round: string };
  line: readonly MoveNode[];
  /** The game's result, when the move is its last one. */
  result: BroadcastResult | null;
  reading: (fen: string) => PositionReading | null;
}): BroadcastCommentaryPayload | null {
  const node = input.line.at(-1);
  if (!node?.san || !node.uci) return null;
  const previous = input.line.at(-2);
  const engine = engineFacts(node, input.reading);
  const parsed = broadcastCommentaryPayloadSchema.safeParse({
    schemaVersion: 1,
    event: {
      ...(input.event.tournament.trim()
        ? { tournament: input.event.tournament.slice(0, 120) }
        : {}),
      ...(input.event.round.trim() ? { round: input.event.round.slice(0, 80) } : {})
    },
    players: { white: player(input.players.white), black: player(input.players.black) },
    move: {
      moveNumberSan: moveNumberSan(node.fenBefore),
      san: node.san,
      uci: node.uci,
      mover: turnOf(node.fenBefore),
      fenBefore: node.fenBefore,
      fenAfter: node.fenAfter,
      ...(node.clockAfter ? { moverClock: node.clockAfter } : {}),
      ...(previous?.clockAfter ? { opponentClock: previous.clockAfter } : {}),
      ...(input.result && input.result !== "*" ? { result: input.result } : {})
    },
    recentMoves: input.line.slice(-RECENT_MOVES - 1, -1).map((move) => ({
      moveNumberSan: moveNumberSan(move.fenBefore),
      san: move.san
    })),
    ...(engine ? { engine } : {})
  });
  return parsed.success ? parsed.data : null;
}

/** The analysis panel's deepest principal line per position seen this session (White's score). */
const panelReadings = new Map<string, PositionReading & { depth: number }>();
const PANEL_READINGS_LIMIT = 300;

function recordPanelLine(state: ReturnType<typeof useAnalysisStore.getState>): void {
  const fen = state.resultFen;
  const line = state.topLines.find((info) => (info.multipv ?? 1) === 1);
  if (!fen || !line?.score || !line.pv?.length) return;
  const depth = line.depth ?? 0;
  const known = panelReadings.get(fen);
  if (known && known.depth > depth) return;
  panelReadings.delete(fen);
  panelReadings.set(fen, {
    score: scoreFromWhitePerspective(line.score, turnOf(fen)),
    pv: line.pv,
    depth
  });
  if (panelReadings.size > PANEL_READINGS_LIMIT)
    panelReadings.delete(panelReadings.keys().next().value!);
}

/** Keeps the analysis panel's lines for the commentator while the tab is open; returns the stop. */
export function watchPanelEngine(): () => void {
  recordPanelLine(useAnalysisStore.getState());
  return useAnalysisStore.subscribe(recordPanelLine);
}

/** The best reading known for `fen`: the panel's search (with its line), else a board evaluation. */
export function readingAt(
  fen: string,
  boardEvals: Partial<Record<string, EngineScore | null>>
): PositionReading | null {
  const panel = panelReadings.get(fen);
  if (panel) return panel;
  const board = boardEvals[fen];
  return board ? { score: board, pv: [] } : null;
}
