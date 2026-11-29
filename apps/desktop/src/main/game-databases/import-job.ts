/**
 * One import of a downloaded `.pgn.zst` file into a game database, as the import worker runs it
 * (import-worker.ts): the file's games go in one transaction together with the database's new
 * meta, so a stopped or failed import leaves the database as it was.
 */
import { DatabaseSync } from "node:sqlite";
import { decompressedChunks } from "../databases/puzzle-scan";
import { importPgn, type ImportProgress } from "./importer";
import { countRows, prepareForWriting, readMeta, writeMeta, type StoreMeta } from "./store";

export type ImportJob = {
  dbPath: string;
  /** The downloaded file (zstd-compressed PGN). */
  filePath: string;
  /** The file's name in `meta.parts` once imported. */
  partKey: string;
  /** The database's meta after this import; games, players and parts are filled in here. */
  meta: Omit<StoreMeta, "games" | "players" | "parts">;
};

export type ImportResult = { games: number; players: number };

/** Runs one import; `onProgress` hears how many games and bytes were read. */
export async function runImportJob(
  job: ImportJob,
  onProgress: (progress: ImportProgress) => void
): Promise<ImportResult> {
  const db = new DatabaseSync(job.dbPath);
  try {
    prepareForWriting(db);
    const previous = readMeta(db);
    db.exec("BEGIN IMMEDIATE");
    try {
      await importPgn(db, decompressedChunks(job.filePath, true), {
        indexPlies: job.meta.indexPlies,
        onProgress
      });
      const counts = countRows(db);
      writeMeta(db, {
        ...job.meta,
        installedAt: previous?.installedAt ?? job.meta.installedAt,
        parts: [...new Set([...(previous?.parts ?? []), job.partKey])],
        ...counts
      });
      db.exec("COMMIT");
      // Folded into the file, so the database is one file again (it may be renamed next).
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      return counts;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
}
