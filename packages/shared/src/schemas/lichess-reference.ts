import { z } from "zod";
import type { OpeningPosition, TablebaseCategory, TablebasePosition } from "../types/references";

/**
 * Lichess's endgame tablebase (tablebase.lichess.org/standard) and masters database
 * (explorer.lichess.org/masters) answers, read strictly into types/references.ts: anything
 * malformed throws, unknown result names read as "unknown", and lists are capped. Lichess's
 * `syzygy-win` / `syzygy-loss` (a win or cursed win, a loss or blessed loss: DTZ rounding leaves the
 * 50-move rule's verdict open) also read as "unknown" on purpose: like `maybe-*`, they aren't an
 * exact result, so they never become a tablebase fact.
 */

const CATEGORIES: readonly TablebaseCategory[] = [
  "win",
  "cursed-win",
  "maybe-win",
  "draw",
  "maybe-loss",
  "blessed-loss",
  "loss"
];

function category(value: string): TablebaseCategory {
  return CATEGORIES.find((known) => known === value) ?? "unknown";
}

const uciSchema = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
const depthSchema = z.number().int().min(-10_000).max(10_000).nullable().optional();

const tablebaseSchema = z.object({
  category: z.string().max(40),
  dtm: depthSchema,
  moves: z
    .array(z.object({ uci: uciSchema, category: z.string().max(40), dtm: depthSchema }))
    .max(256)
});

export function parseTablebaseResponse(input: unknown): TablebasePosition {
  const parsed = tablebaseSchema.parse(input);
  return {
    category: category(parsed.category),
    dtm: parsed.dtm ?? null,
    moves: parsed.moves.map((move) => ({
      uci: move.uci,
      category: category(move.category),
      dtm: move.dtm ?? null
    }))
  };
}

const countSchema = z.number().int().min(0).max(1_000_000_000);
const playerSchema = z.object({
  name: z.string().max(200),
  rating: z.number().int().min(0).max(4000).nullable().optional()
});

const mastersSchema = z.object({
  white: countSchema,
  draws: countSchema,
  black: countSchema,
  moves: z
    .array(
      z.object({
        uci: uciSchema,
        white: countSchema,
        draws: countSchema,
        black: countSchema,
        averageRating: z.number().min(0).max(4000).nullable().optional()
      })
    )
    .max(256),
  topGames: z
    .array(
      z.object({
        uci: uciSchema.nullable().optional(),
        winner: z.enum(["white", "black"]).nullable().optional(),
        white: playerSchema,
        black: playerSchema,
        year: z.number().int().min(1000).max(3000).nullable().optional()
      })
    )
    .max(30)
    .default([]),
  opening: z
    .object({ name: z.string().max(200) })
    .nullable()
    .optional()
});

export function parseMastersResponse(input: unknown): OpeningPosition {
  const parsed = mastersSchema.parse(input);
  return {
    white: parsed.white,
    draws: parsed.draws,
    black: parsed.black,
    moves: parsed.moves.map((move) => ({
      uci: move.uci,
      white: move.white,
      draws: move.draws,
      black: move.black,
      averageRating: move.averageRating ?? null
    })),
    topGames: parsed.topGames.map((game) => ({
      white: game.white.name,
      black: game.black.name,
      year: game.year ?? null,
      winner: game.winner ?? null,
      uci: game.uci ?? null
    })),
    opening: parsed.opening?.name.trim() || null
  };
}
