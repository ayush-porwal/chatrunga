import { z } from "zod";
import { evalAssessmentSchema, sanTokenSchema, sideSchema } from "./review-insight";

/**
 * Grounded facts for commentating one move of a broadcast game followed live (the Commentary
 * tab). The renderer builds it from the streamed game, the board's live line and whatever engine
 * evaluations it has; the main process validates it before sending it to OpenRouter. Built per
 * request and never persisted.
 */

const moveNumberSanSchema = z.string().regex(/^\d+\.(\.\.)?$/);
const fenSchema = z.string().min(10).max(128);
/** Remaining time as `[%clk]` writes it ("1:02:03", "0:45"). */
const clockSchema = z.string().regex(/^\d{1,3}:\d{2}(?::\d{2})?(?:\.\d{1,3})?$/);

const broadcastPlayerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(6).optional(),
  rating: z.number().int().min(0).max(3500).optional()
});

/** A move of the line before the commentated one, oldest first. */
const lineMoveSchema = z.object({ moveNumberSan: moveNumberSanSchema, san: sanTokenSchema });

export const broadcastCommentaryPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  event: z
    .object({
      tournament: z.string().trim().min(1).max(120).optional(),
      round: z.string().trim().min(1).max(80).optional()
    })
    .optional(),
  players: z.object({ white: broadcastPlayerSchema, black: broadcastPlayerSchema }),
  move: z.object({
    /** "24." / "24..." */
    moveNumberSan: moveNumberSanSchema,
    san: sanTokenSchema,
    uci: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/),
    mover: sideSchema,
    fenBefore: fenSchema,
    fenAfter: fenSchema,
    /** The mover's remaining time after the move, and the opponent's, when the broadcast sends clocks. */
    moverClock: clockSchema.optional(),
    opponentClock: clockSchema.optional(),
    /** The game ended with this move. */
    result: z.enum(["1-0", "0-1", "½-½"]).optional()
  }),
  /** The game's moves before this one, oldest first (the last ten at most). */
  recentMoves: z.array(lineMoveSchema).max(10),
  /**
   * The engine's reading, when an evaluation is known (assessments are White's point of view):
   * of the position before and after the move, the best move and line before it, and the best
   * line after it (its first move is the opponent's best answer).
   */
  engine: z
    .object({
      before: evalAssessmentSchema.optional(),
      after: evalAssessmentSchema.optional(),
      bestMoveSan: sanTokenSchema.optional(),
      bestLineSan: z.array(sanTokenSchema).max(10).optional(),
      replyLineSan: z.array(sanTokenSchema).max(10).optional(),
      /** The played move is the engine's best move. */
      playedIsBest: z.boolean().optional()
    })
    .optional()
});

export type BroadcastCommentaryPayload = z.infer<typeof broadcastCommentaryPayloadSchema>;
