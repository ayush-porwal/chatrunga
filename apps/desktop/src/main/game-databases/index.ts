import { app } from "electron";
import { join } from "node:path";
import type {
  GameDatabaseSearchInput,
  GameDatabaseSearchPage
} from "@chaturanga/shared/types/game-databases";
import type { OpeningStatsSource } from "@chaturanga/shared/types/references";
import { workerImportRunner } from "./import-runner";
import { positionHashOfFen, plyOfFen } from "./position-hash";
import { closeAllReaders, installedIds, readerFor } from "./readers";
import { createGameDatabaseService, type GameDatabaseService } from "./service";
import { gamePgn, openingPositionOf, searchGames } from "./store";

let service: GameDatabaseService | null = null;

function gameDatabaseDir(): string {
  return join(app.getPath("userData"), "game-databases");
}

export function getGameDatabaseService(): GameDatabaseService {
  service ??= createGameDatabaseService({ dir: gameDatabaseDir(), runner: workerImportRunner });
  return service;
}

/** Quitting: installs stop (what they downloaded or imported stays), connections close. */
export async function shutdownGameDatabases(): Promise<void> {
  await service?.stopAll();
  closeAllReaders();
}

export function searchGameDatabase(input: GameDatabaseSearchInput): GameDatabaseSearchPage {
  const reader = readerFor(gameDatabaseDir(), input.databaseId);
  if (!reader) throw new Error("That game database isn't installed.");
  return searchGames(reader.db, input);
}

export function gameDatabasePgn(databaseId: string, gameId: number): string {
  const reader = readerFor(gameDatabaseDir(), databaseId);
  const pgn = reader ? gamePgn(reader.db, gameId) : null;
  if (!pgn) throw new Error("That game isn't in the database.");
  return pgn;
}

/**
 * The installed databases' records of `fen`'s position, for the commentary's opening statistics.
 * A database whose index doesn't reach that far into the game says nothing (rather than "never
 * reached"); one that reaches it but has no game there reports zero games.
 */
export async function localOpeningSources(fen: string): Promise<OpeningStatsSource[]> {
  const key = positionHashOfFen(fen);
  const ply = plyOfFen(fen);
  if (key === null || ply === null) return [];
  const dir = gameDatabaseDir();
  const sources: OpeningStatsSource[] = [];
  for (const id of await installedIds(dir)) {
    const reader = readerFor(dir, id);
    if (!reader || ply >= reader.meta.indexPlies) continue;
    sources.push({
      kind: "local",
      name: reader.meta.name,
      attribution: reader.meta.credit.attribution,
      position: openingPositionOf(reader, key) ?? {
        white: 0,
        draws: 0,
        black: 0,
        moves: [],
        topGames: [],
        opening: null
      }
    });
  }
  return sources;
}
