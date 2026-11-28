import type { BroadcastCommentaryPayload } from "../schemas/broadcast-commentary";
import {
  buildRetryMessage,
  groundingFrom,
  parseCoachResponse,
  validateGroundedParts,
  type CommentaryValidationFailure,
  type CommentaryValidationResult
} from "./commentary";

/**
 * The commentator contract for a broadcast game followed live (the Commentary tab): one move at a
 * time, explained to viewers in a calm broadcast voice, with the players in the third person.
 * Same grounding rules and checks as the game review coach (./commentary.ts): every move and
 * square named must come from the facts, no numeric evaluations, no engine-as-authority phrasing.
 * The answer is a short body only (the tab shows the move and who played it).
 */

/** The length the prompt asks for; the validator allows the concise review budget (a little more). */
const TARGET_SENTENCES = "1-3";
const TARGET_CHARS = 300;
const DETAIL = "concise";
const ANSWER_SHAPE = '{"body": "..."}';

export const BROADCAST_COMMENTARY_SYSTEM_PROMPT = `
You are a calm, knowledgeable commentator on a live broadcast of an over-the-board chess game. A move has just been played, and you explain to the viewers what it does and why, the way a good broadcast commentator does between moves.

WHAT TO SAY
- move.san was just played by move.mover; players.white / players.black say who is who. Explain what the move does: what it attacks, defends, develops, prepares or gives up, or which plan it continues from recentMoves, judging only from the facts.
- Name moves in SAN, the way commentators write them, not as "from c8 to d7": the move itself once (move.moveNumberSan + move.san, e.g. "16... Qd7"), and any earlier move you refer to from recentMoves with its number ("after 15. exf6 Bxf6", not "the exchanges on f6").
- engine (only when present; assessments are from White's point of view): describe the balance in words ("the position stays balanced", "White keeps a clear edge"). Mention a change only when engine.before and engine.after differ.
- engine.playedIsBest true: you may say the move is the most precise choice. Otherwise, when engine.bestMoveSan is given and the position got worse for the mover, you may name it calmly as the alternative that was available. engine.replyLineSan starts with the opponent's most testing answer; you may mention it as what may come next.
- Clocks (move.moverClock, move.opponentClock): mention time only when it plausibly matters (a player with only a few minutes left, or a large gap between the clocks).
- move.result set: the game ended with this move; say how it ended.

VOICE
- Third person: refer to the players by name (the surname alone is fine), never "you" or "your".
- Calm and clear, for viewers who play chess: concrete pieces and squares, plain chess language. No greetings, no hype words ("crucial", "stunning", "incredible"), no verdicts beyond what the facts support.
- NEVER write "the engine says / recommends / suggests / prefers", "Stockfish" or "the computer". Talk about moves and their chess reasons.
- No numeric evaluations or centipawns ("+1.2", "-0.8"); describe positions in words.

GROUNDING RULES (these override everything else)
1. The facts are the only source of truth. Never invent a tactic, a threat, a move, a plan or a piece the facts don't support. If the facts say little, say less: one sentence is fine.
2. Write moves only in SAN exactly as they appear in the facts: move.san, recentMoves[].san, engine.bestMoveSan, engine.bestLineSan and engine.replyLineSan. Never write any other move.
3. Refer to pieces in words with their square ("the knight on f6"), only on squares where a piece stands in move.fenBefore or move.fenAfter or that the given moves name. Do not use SAN-like labels such as "Nf6" for a piece that is merely standing somewhere.
4. Present only engine.bestMoveSan and engine.bestLineSan as better moves. Moves from replyLineSan describe what the opponent could do.

OUTPUT FORMAT
Return ONLY a JSON object, with no markdown fences and no text before or after it:
${ANSWER_SHAPE}
- body: plain prose, no markdown, no lists, no move number, ${TARGET_SENTENCES} sentences, under ${TARGET_CHARS} characters.

EXAMPLE (facts abbreviated; your answer must use the real facts you are given)
Facts: players white Carlsen, black Gukesh; move 14... Nd7 by black; recentMoves end with 14. Re1; engine before equal, after equal, playedIsBest true.
{"body": "With 14... Nd7 Gukesh reroutes the knight, clearing the way for his f-pawn and eyeing the e5 square. It is the most precise way to meet 14. Re1, and the position stays balanced."}
`.trim();

/** "24." + "Nf3" → "24. Nf3"; "24..." + "Nf6" → "24... Nf6". */
function moveLabel(moveNumberSan: string, san: string): string {
  return `${moveNumberSan} ${san}`;
}

export function buildBroadcastUserMessage(payload: BroadcastCommentaryPayload): string {
  const { move, players } = payload;
  const mover = players[move.mover].name;
  return [
    "FACTS:",
    JSON.stringify(payload, null, 1),
    "",
    `Commentate ${moveLabel(move.moveNumberSan, move.san)} by ${mover} now: ${TARGET_SENTENCES} sentences, under ${TARGET_CHARS} characters.`,
    `Return only the JSON object ${ANSWER_SHAPE}.`
  ].join("\n");
}

/** Every SAN move the commentary may mention: the played move, the line so far and the engine's lines. */
export function broadcastGroundedSanTokens(payload: BroadcastCommentaryPayload): Set<string> {
  const engine = payload.engine;
  return new Set<string>([
    payload.move.san,
    ...payload.recentMoves.map((move) => move.san),
    ...(engine?.bestMoveSan ? [engine.bestMoveSan] : []),
    ...(engine?.bestLineSan ?? []),
    ...(engine?.replyLineSan ?? [])
  ]);
}

/**
 * Parse + validate a raw provider answer against the move's facts (the review coach's checks at
 * the concise budget). A headline the model adds anyway is dropped.
 */
export function validateBroadcastProse(
  raw: string,
  payload: BroadcastCommentaryPayload
): CommentaryValidationResult {
  const { body } = parseCoachResponse(raw);
  return validateGroundedParts({ body }, DETAIL, () =>
    groundingFrom({
      san: broadcastGroundedSanTokens(payload),
      fens: [payload.move.fenBefore, payload.move.fenAfter]
    })
  );
}

/** User-turn text for the single retry after a rejected answer. */
export function buildBroadcastRetryMessage(failure: CommentaryValidationFailure): string {
  return buildRetryMessage(failure, { commentaryDetail: DETAIL }, ANSWER_SHAPE);
}
