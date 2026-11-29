/**
 * The installed game databases, opened read-only on the main thread: their opening index for the
 * commentary's statistics, and their games for searching. A connection stays open between uses
 * (lookups are a few microseconds) and is closed before its file is replaced or deleted.
 */
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { catalogIdSchema } from "@chaturanga/shared/schemas/database-catalog";
import { readMeta, storeReader, type StoreMeta, type StoreReader } from "./store";

const SUFFIX = ".sqlite";
const BUILDING_SUFFIX = ".building.sqlite";

/** Where database `id` lives in `dir` (ids are checked, so a path can't leave the folder). */
export function databaseFile(dir: string, id: string): string {
  if (!catalogIdSchema.safeParse(id).success) throw new Error("Invalid game database id");
  return join(dir, `${id}${SUFFIX}`);
}

/** Where an install builds a new copy of `id` before it takes the installed one's place. */
export function buildingFile(dir: string, id: string): string {
  if (!catalogIdSchema.safeParse(id).success) throw new Error("Invalid game database id");
  return join(dir, `${id}${BUILDING_SUFFIX}`);
}

/** The meta of the database file at `path`; null when there is none or it isn't one. */
export function metaAt(path: string): StoreMeta | null {
  if (!existsSync(path)) return null;
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(path, { readOnly: true });
    return readMeta(db);
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

const open = new Map<string, StoreReader>();

/** The ids of the database files in `dir` (not copies being built). */
export async function installedIds(dir: string): Promise<string[]> {
  const names = await readdir(dir).catch(() => [] as string[]);
  return names
    .filter((name) => name.endsWith(SUFFIX) && !name.endsWith(BUILDING_SUFFIX))
    .map((name) => name.slice(0, -SUFFIX.length))
    .filter((id) => catalogIdSchema.safeParse(id).success);
}

/** Database `id`'s reader (opened on first use); null when it isn't installed or can't be read. */
export function readerFor(dir: string, id: string): StoreReader | null {
  const cached = open.get(id);
  if (cached) return cached;
  const path = databaseFile(dir, id);
  if (!existsSync(path)) return null;
  try {
    const db = new DatabaseSync(path, { readOnly: true });
    const meta = readMeta(db);
    if (!meta || meta.id !== id) {
      db.close();
      return null;
    }
    const reader = storeReader(db, meta);
    open.set(id, reader);
    return reader;
  } catch {
    return null;
  }
}

/** Closes `id`'s connection (before its file is replaced or deleted, or its meta changed). */
export function closeReader(id: string): void {
  const reader = open.get(id);
  if (!reader) return;
  open.delete(id);
  try {
    reader.db.close();
  } catch {
    // Already closed.
  }
}

/** Closes every connection (quitting). */
export function closeAllReaders(): void {
  for (const id of [...open.keys()]) closeReader(id);
}
