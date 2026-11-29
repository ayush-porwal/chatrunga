import { Chess } from "chessops/chess";
import { makeFen, parseFen } from "chessops/fen";
import { makeSanAndPlay } from "chessops/san";
import { makeSquare, opposite, parseUci, squareFile, squareRank } from "chessops/util";
import type { Color, Role, Square } from "chessops/types";
import { moveLineIdea } from "./move-ideas";
import { positionFromFen } from "./position";
import {
  PIECE_POINTS,
  attackersOf,
  positionSnapshot,
  sideName,
  snapshotChanges,
  type SnapshotResult
} from "./position-features";

/**
 * The mechanism of a line, in words, for the AI commentator: what each move does on the way
 * (its captures, checks, attacks and threats, from move-ideas) and what decides the line between
 * its start and its end (a mate, the back rank, material won, a pawn falling, a passed pawn, a
 * promotion, a king losing its cover, a piece trapped). Computed from legal positions only, never
 * from a score, so the commentary can be required to show WHY a line wins and the claim checker
 * can verify the reason it gives.
 */

/** What can decide a line (a claim's `because` names one). */
export const DECISIVE_FEATURES = [
  "mate",
  "back_rank",
  "material",
  "pawn_falls",
  "passed_pawn",
  "promotion",
  "king_exposed",
  "piece_trapped"
] as const;
export type DecisiveFeature = (typeof DECISIVE_FEATURES)[number];

export type Decider = { feature: DecisiveFeature; text: string };

export type LineStory = {
  /** Each move with what it does ("34. Ra8+: checks the king on e8"). */
  steps: string[];
  /** What decides the line, most decisive first. */
  decides: Decider[];
  /** How the structure changed between the start and the end (passed pawns, king cover, files). */
  changes: string[];
};

/** Moves of a line read (the rest adds little), and steps given in words. */
const MAX_PLIES = 16;
const MAX_STEPS = 12;
const STEP_FACTS = 2;
/** The facts that carry a line's mechanism come first (then what the move does otherwise). */
const KEY_FACT =
  /\b(?:forks?|checks?|check|mates?|pins?|skewers?|captures?|takes|threatens|promot|trap|discover)/i;

/** A move's facts, the mechanism first, at most {@link STEP_FACTS}. */
function stepFacts(facts: readonly string[]): string[] {
  return [
    ...facts.filter((fact) => KEY_FACT.test(fact)),
    ...facts.filter((fact) => !KEY_FACT.test(fact))
  ].slice(0, STEP_FACTS);
}

function fenOf(pos: Chess): string {
  return makeFen(pos.toSetup());
}

/** "34." for White's move, "34..." for Black's. */
function moveNumber(pos: Chess): string {
  return `${pos.fullmoves}${pos.turn === "white" ? "." : "..."}`;
}

/** A check from a rook or queen along the checked king's own back rank. */
function backRankCheck(pos: Chess): boolean {
  const king = pos.board.kingOf(pos.turn);
  if (king === undefined || squareRank(king) !== (pos.turn === "white" ? 0 : 7)) return false;
  for (const checker of pos.ctx().checkers) {
    const role = pos.board.getRole(checker);
    if ((role === "rook" || role === "queen") && squareRank(checker) === squareRank(king))
      return true;
  }
  return false;
}

function material(pos: Chess, color: Color): number {
  let balance = 0;
  for (const [, piece] of pos.board)
    balance += (piece.color === color ? 1 : -1) * PIECE_POINTS[piece.role];
  return balance;
}

/** `color` to move in `fen` (the other side passing), or null when that isn't a legal position. */
function withTurn(fen: string, color: Color): Chess | null {
  const setup = parseFen(fen);
  if (setup.isErr) return null;
  const pos = Chess.fromSetup({ ...setup.value, turn: color, epSquare: undefined });
  return pos.isErr ? null : pos.value;
}

const TRAPPABLE: readonly Role[] = ["knight", "bishop", "rook", "queen"];

/**
 * Pieces attacked with nowhere safe to go ("white rook h8"): every square they can move to is
 * attacked, and they are attacked by something cheaper or not defended.
 */
function trappedPieces(fen: string): Map<string, string> {
  const trapped = new Map<string, string>();
  for (const color of ["white", "black"] as const) {
    const pos = withTurn(fen, color);
    // In check, its pieces' moves are about the check, not about being trapped.
    if (!pos || pos.isCheck()) continue;
    const enemy = opposite(color);
    for (const role of TRAPPABLE) {
      for (const sq of pos.board.pieces(color, role)) {
        if (!isTrapped(pos, sq, role, enemy)) continue;
        trapped.set(
          `${color} ${role} ${makeSquare(sq)}`,
          `${sideName(color)}'s ${role} on ${makeSquare(sq)} is trapped`
        );
      }
    }
  }
  return trapped;
}

function isTrapped(pos: Chess, sq: Square, role: Role, enemy: Color): boolean {
  const attackers = attackersOf(pos, sq, enemy);
  if (attackers.isEmpty()) return false;
  const cheaper = Array.from(attackers).some(
    (attacker) => PIECE_POINTS[pos.board.getRole(attacker) ?? "queen"] < PIECE_POINTS[role]
  );
  if (!cheaper && attackersOf(pos, sq, opposite(enemy)).nonEmpty()) return false;
  for (const dest of pos.dests(sq)) {
    if (attackersOf(pos, dest, enemy).isEmpty()) return false;
    // Taking something at least as valuable is a way out too.
    const taken = pos.board.getRole(dest);
    if (taken && PIECE_POINTS[taken] >= PIECE_POINTS[role]) return false;
  }
  return true;
}

/** The passed pawns a snapshot's tags name, by side. */
function passedPawns(snapshot: SnapshotResult, color: Color): string[] {
  return [...snapshot.tags[color]].flatMap((tag) =>
    tag.startsWith("passed pawn ") ? [tag.slice("passed pawn ".length)] : []
  );
}

function kingCover(snapshot: SnapshotResult, color: Color): string[] {
  return [...snapshot.tags[color]].filter(
    (tag) => tag === "no pawn shield" || tag.endsWith("-file by the king")
  );
}

type Found = Map<DecisiveFeature, string>;

/** A mate at the end of the line, on the back rank or not. */
function mateDeciders(end: Chess, found: Found): void {
  if (!end.isCheckmate()) return;
  found.set("mate", `${sideName(end.turn)} is checkmated`);
  if (backRankCheck(end))
    found.set("back_rank", `the mate comes on ${sideName(end.turn)}'s back rank`);
}

/** Material won over the line: a pawn, or more. */
function materialDeciders(start: Chess, end: Chess, found: Found): void {
  const swing = material(end, "white") - material(start, "white");
  if (swing === 0) return;
  const winner = swing > 0 ? "White" : "Black";
  const points = Math.abs(swing);
  if (points === 1) found.set("pawn_falls", `a pawn falls: ${winner} comes out a pawn ahead`);
  else found.set("material", `${winner} comes out ${points} pawns' worth of material ahead`);
}

/** A side's new passed pawns, a pawn one step from promoting, a king losing its cover. */
function structureDeciders(
  snapshots: { before: SnapshotResult; after: SnapshotResult },
  color: Color,
  found: Found
): void {
  const { before, after } = snapshots;
  // By file: a passed pawn that only advanced is not a new one.
  const files = new Set(passedPawns(before, color).map((sq) => sq[0]));
  const fresh = passedPawns(after, color).filter((sq) => !files.has(sq[0]));
  if (fresh.length)
    found.set("passed_pawn", `${sideName(color)} gets a passed pawn on ${fresh.join(" and ")}`);
  const near = passedPawns(after, color).find((sq) => sq[1] === (color === "white" ? "7" : "2"));
  if (near && !found.has("promotion"))
    found.set("promotion", `the ${near[0]}-pawn reaches ${near}, one step from promoting`);
  const exposed = kingCover(after, color).filter((tag) => !kingCover(before, color).includes(tag));
  if (exposed.length) {
    const where = exposed.slice(0, 2).join(", ").replaceAll("by the king", "next to the king");
    found.set("king_exposed", `${sideName(color)}'s king loses its cover (${where})`);
  }
}

/** What decides the line from its start to its end (`onTheWay`: found while it was played). */
function deciders(
  start: { fen: string; pos: Chess },
  end: { fen: string; pos: Chess },
  onTheWay: Found
): Decider[] {
  const found: Found = new Map(onTheWay);
  mateDeciders(end.pos, found);
  materialDeciders(start.pos, end.pos, found);
  const before = positionSnapshot(start.fen, false);
  const after = positionSnapshot(end.fen, false);
  if (before && after)
    for (const color of ["white", "black"] as const)
      structureDeciders({ before, after }, color, found);
  const trappedBefore = trappedPieces(start.fen);
  for (const [key, text] of trappedPieces(end.fen))
    if (!trappedBefore.has(key) && !found.has("piece_trapped")) found.set("piece_trapped", text);
  return DECISIVE_FEATURES.flatMap((feature) => {
    const text = found.get(feature);
    return text ? [{ feature, text }] : [];
  });
}

/** Plays `ucis` on `pos` (in place), telling each move and noting what decides on the way. */
function walk(pos: Chess, fen: string, ucis: readonly string[]) {
  const steps: string[] = [];
  const onTheWay: Found = new Map();
  let current = fen;
  for (const uci of ucis.slice(0, MAX_PLIES)) {
    const move = parseUci(uci);
    if (!move || !("from" in move) || !pos.isLegal(move)) break;
    const label = moveNumber(pos);
    const facts = stepFacts(moveLineIdea(current, uci, undefined)?.facts ?? []);
    const san = makeSanAndPlay(pos, move);
    current = fenOf(pos);
    if (move.promotion) {
      const file = "abcdefgh"[squareFile(move.to)];
      onTheWay.set("promotion", `the ${file}-pawn promotes on ${makeSquare(move.to)}`);
    }
    if (!onTheWay.has("back_rank") && pos.isCheck() && backRankCheck(pos))
      onTheWay.set("back_rank", `${san} checks along ${sideName(pos.turn)}'s back rank`);
    steps.push(`${label} ${san}${facts.length ? `: ${facts.join("; ")}` : ""}`);
    if (pos.isEnd()) break;
  }
  return { steps, onTheWay, current };
}

/**
 * The story of `ucis` played from `fen` (up to 16 moves, stopping at one that can't be played or
 * the game's end). Null when nothing can be played.
 */
export function lineStory(fen: string, ucis: readonly string[]): LineStory | null {
  let pos: Chess;
  try {
    pos = positionFromFen(fen);
  } catch {
    return null;
  }
  const start = { fen, pos: pos.clone() };
  const { steps, onTheWay, current } = walk(pos, fen, ucis);
  if (!steps.length) return null;
  const before = positionSnapshot(fen, false);
  const after = positionSnapshot(current, false);
  return {
    steps: steps.slice(0, MAX_STEPS),
    decides: deciders(start, { fen: current, pos }, onTheWay),
    changes: before && after ? snapshotChanges(before, after) : []
  };
}
