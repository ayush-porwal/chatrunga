/** The `gameDatabases.*` IPC inputs, checked (they come from the renderer). */
import { catalogIdSchema } from "@chaturanga/shared/schemas/database-catalog";
import type { GameDatabaseSearchInput } from "@chaturanga/shared/types/game-databases";
import { CONTROL_CHARS, MAX_NAME, asIntegerInRange, asObject, asString, fail } from "./fields";

/** A game database's id (it also names its file, so only the catalogue's id characters). */
export function parseGameDatabaseId(value: unknown): string {
  const id = asString(value, "game database id", 64);
  if (!catalogIdSchema.safeParse(id).success) fail("game database id", "unexpected characters");
  return id;
}

export function parseGameDatabaseSearch(value: unknown): GameDatabaseSearchInput {
  const input = asObject(value, "game database search");
  const player = asString(input.player, "player", MAX_NAME);
  if (CONTROL_CHARS.test(player)) fail("player", "unexpected characters");
  return {
    databaseId: parseGameDatabaseId(input.databaseId),
    player,
    offset: asIntegerInRange(input.offset, "offset", 0, 10_000_000),
    limit: asIntegerInRange(input.limit, "limit", 1, 200)
  };
}

/** A game's row id in a game database. */
export function parseGameDatabaseGameId(value: unknown): number {
  return asIntegerInRange(value, "game id", 1, Number.MAX_SAFE_INTEGER);
}
