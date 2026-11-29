/**
 * One game database on disk: an SQLite file of its own (userData/game-databases/<id>.sqlite),
 * apart from the app's database so a million games never weigh on it and deleting the file
 * removes everything. It holds
 * - `games`: each game's main headers and its moves in SAN (comments and variations dropped),
 *   searchable by player;
 * - `players`: every distinct player name;
 * - `positions`: the opening index: for the first `index_plies` plies of every finished game, the
 *   position's key (position-hash.ts) and the move played, with how those games ended and the
 *   ratings of the players who chose the move;
 * - `meta`: what the database is (id, name, version, credit, the files it was built from).
 * Pure node:sqlite: the import worker and the main process both use it.
 */
import type { DatabaseSync, StatementSync } from "node:sqlite";
import type {
  GameDatabaseCredit,
  GameDatabaseGame,
  GameDatabaseOrigin,
  GameDatabaseSearchPage
} from "@chaturanga/shared/types/game-databases";
import type { OpeningPosition } from "@chaturanga/shared/types/references";
import { isRecord } from "@chaturanga/shared/types/guards";

/** The file layout this build writes and reads; a file of another layout isn't listed. */
const STORE_SCHEMA_VERSION = 1;

/** Plies of each game the opening index covers (both sides' first 15 moves). */
export const INDEX_PLIES = 30;

const DDL = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY,
    white TEXT NOT NULL,
    black TEXT NOT NULL,
    white_elo INTEGER,
    black_elo INTEGER,
    result TEXT NOT NULL,
    date TEXT,
    event TEXT,
    site TEXT,
    round TEXT,
    eco TEXT,
    fen TEXT,
    moves TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS games_white_idx ON games(white COLLATE NOCASE)`,
  `CREATE INDEX IF NOT EXISTS games_black_idx ON games(black COLLATE NOCASE)`,
  `CREATE TABLE IF NOT EXISTS players (name TEXT PRIMARY KEY) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS positions (
    key INTEGER NOT NULL,
    move TEXT NOT NULL,
    white INTEGER NOT NULL,
    draws INTEGER NOT NULL,
    black INTEGER NOT NULL,
    rating_sum INTEGER NOT NULL,
    rated INTEGER NOT NULL,
    PRIMARY KEY (key, move)
  ) WITHOUT ROWID`
];

/** Creates the tables (a new file) and tunes the connection for one big writer. */
export function prepareForWriting(db: DatabaseSync): void {
  db.exec("PRAGMA journal_mode = WAL");
  // An update writes into the installed copy: a crash or power loss may roll back the import in
  // progress (it runs again) but never corrupts the file. With WAL this syncs only at checkpoints,
  // and an import is one transaction.
  db.exec("PRAGMA synchronous = NORMAL");
  db.exec("PRAGMA cache_size = -131072");
  db.exec("PRAGMA temp_store = MEMORY");
  for (const statement of DDL) db.exec(statement);
}

/** What `meta` says about the database. */
export type StoreMeta = {
  schemaVersion: number;
  id: string;
  name: string;
  description: string;
  origin: GameDatabaseOrigin;
  version: string;
  sha256: string | null;
  credit: GameDatabaseCredit;
  /** The files imported so far (a catalogue asset's version, or months: "2026-10"). */
  parts: string[];
  games: number;
  players: number;
  indexPlies: number;
  installedAt: number;
  updatedAt: number;
};

export function writeMeta(db: DatabaseSync, meta: StoreMeta): void {
  const upsert = db.prepare(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  upsert.run("store", JSON.stringify(meta));
}

/** The database's meta; null when the file isn't a complete game database of this layout. */
export function readMeta(db: DatabaseSync): StoreMeta | null {
  try {
    const row = db.prepare("SELECT value FROM meta WHERE key = 'store'").get();
    if (typeof row?.value !== "string") return null;
    const value: unknown = JSON.parse(row.value);
    return parseMeta(value);
  } catch {
    return null;
  }
}

function parseMeta(value: unknown): StoreMeta | null {
  if (!isRecord(value) || value.schemaVersion !== STORE_SCHEMA_VERSION) return null;
  const text = (key: string) => (typeof value[key] === "string" ? value[key] : null);
  const origin = value.origin === "catalog" || value.origin === "monthly" ? value.origin : null;
  const parts = Array.isArray(value.parts)
    ? value.parts.filter((part): part is string => typeof part === "string")
    : null;
  const id = text("id");
  const name = text("name");
  const version = text("version");
  const counts = countsOf(value);
  if (!id || !name || !origin || !parts || version === null || !counts) return null;
  return {
    schemaVersion: STORE_SCHEMA_VERSION,
    id,
    name,
    description: text("description") ?? "",
    origin,
    version,
    sha256: text("sha256"),
    credit: creditOf(value.credit),
    parts,
    ...counts
  };
}

type Counts = Pick<StoreMeta, "games" | "players" | "indexPlies" | "installedAt" | "updatedAt">;

function countsOf(value: Record<string, unknown>): Counts | null {
  const count = (field: unknown) =>
    typeof field === "number" && Number.isSafeInteger(field) && field >= 0 ? field : null;
  const games = count(value.games);
  const players = count(value.players);
  const indexPlies = count(value.indexPlies);
  const installedAt = count(value.installedAt);
  const updatedAt = count(value.updatedAt);
  if (
    games === null ||
    players === null ||
    indexPlies === null ||
    installedAt === null ||
    updatedAt === null
  )
    return null;
  return { games, players, indexPlies, installedAt, updatedAt };
}

function creditOf(value: unknown): GameDatabaseCredit {
  const credit = isRecord(value) ? value : {};
  const text = (key: keyof GameDatabaseCredit) =>
    typeof credit[key] === "string" ? credit[key] : "";
  return {
    sourceName: text("sourceName"),
    sourceUrl: text("sourceUrl"),
    licenceName: text("licenceName"),
    licenceUrl: text("licenceUrl"),
    attribution: text("attribution")
  };
}

/** The games and players a database holds (after an import). */
export function countRows(db: DatabaseSync): { games: number; players: number } {
  const number = (sql: string) => {
    const value = db.prepare(sql).get()?.count;
    return typeof value === "number" ? value : 0;
  };
  return {
    games: number("SELECT count(*) AS count FROM games"),
    players: number("SELECT count(*) AS count FROM players")
  };
}

/** Statements a reader keeps (one per open database). */
export type StoreReader = {
  db: DatabaseSync;
  meta: StoreMeta;
  position: StatementSync;
};

export function storeReader(db: DatabaseSync, meta: StoreMeta): StoreReader {
  return {
    db,
    meta,
    position: db.prepare(
      "SELECT move, white, draws, black, rating_sum, rated FROM positions WHERE key = ?"
    )
  };
}

/** The opening index's record of a position; null when no indexed game reached it. */
export function openingPositionOf(reader: StoreReader, key: number): OpeningPosition | null {
  const moves = reader.position.all(key).flatMap((row) => {
    const move = row.move;
    const white = row.white;
    const draws = row.draws;
    const black = row.black;
    const ratingSum = row.rating_sum;
    const rated = row.rated;
    if (
      typeof move !== "string" ||
      typeof white !== "number" ||
      typeof draws !== "number" ||
      typeof black !== "number" ||
      typeof ratingSum !== "number" ||
      typeof rated !== "number"
    )
      return [];
    return [
      {
        uci: move,
        white,
        draws,
        black,
        averageRating: rated > 0 ? ratingSum / rated : null,
        ratedGames: rated
      }
    ];
  });
  if (!moves.length) return null;
  moves.sort((a, b) => b.white + b.draws + b.black - (a.white + a.draws + a.black));
  return {
    white: moves.reduce((sum, move) => sum + move.white, 0),
    draws: moves.reduce((sum, move) => sum + move.draws, 0),
    black: moves.reduce((sum, move) => sum + move.black, 0),
    moves,
    topGames: [],
    opening: null
  };
}

/** Escapes LIKE's wildcards so a name is matched literally (the escape character is `\`). */
function likePrefix(text: string): string {
  return `${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const GAME_COLUMNS = "id, white, black, white_elo, black_elo, result, date, event";

/** Games with a player whose name starts with `player` (case-insensitive), newest first. */
export function searchGames(
  db: DatabaseSync,
  input: { player: string; offset: number; limit: number }
): GameDatabaseSearchPage {
  const player = input.player.trim();
  const rows = player
    ? db
        .prepare(
          `SELECT ${GAME_COLUMNS} FROM games
           WHERE white LIKE ?1 ESCAPE '\\' OR black LIKE ?1 ESCAPE '\\'
           ORDER BY date DESC, id DESC LIMIT ?2 OFFSET ?3`
        )
        .all(likePrefix(player), input.limit + 1, input.offset)
    : db
        .prepare(`SELECT ${GAME_COLUMNS} FROM games ORDER BY id DESC LIMIT ? OFFSET ?`)
        .all(input.limit + 1, input.offset);
  const games = rows.flatMap((row) => {
    const game = gameOf(row);
    return game ? [game] : [];
  });
  return { games: games.slice(0, input.limit), hasMore: games.length > input.limit };
}

function gameOf(row: Record<string, unknown>): GameDatabaseGame | null {
  const id = row.id;
  if (typeof id !== "number" || typeof row.white !== "string" || typeof row.black !== "string")
    return null;
  const elo = (value: unknown) => (typeof value === "number" ? value : null);
  const text = (value: unknown) => (typeof value === "string" && value ? value : null);
  return {
    id,
    white: row.white,
    black: row.black,
    whiteElo: elo(row.white_elo),
    blackElo: elo(row.black_elo),
    result: typeof row.result === "string" ? row.result : "*",
    date: text(row.date),
    event: text(row.event)
  };
}

/** One game as PGN (its stored headers and numbered moves); null when there is no such game. */
export function gamePgn(db: DatabaseSync, id: number): string | null {
  const row = db.prepare("SELECT * FROM games WHERE id = ?").get(id);
  if (!row || typeof row.moves !== "string") return null;
  const headers: [string, unknown][] = [
    ["Event", row.event ?? "?"],
    ["Site", row.site ?? "?"],
    ["Date", row.date ?? "????.??.??"],
    ["Round", row.round ?? "?"],
    ["White", row.white],
    ["Black", row.black],
    ["Result", row.result],
    ["WhiteElo", row.white_elo],
    ["BlackElo", row.black_elo],
    ["ECO", row.eco],
    ...(row.fen
      ? ([
          ["SetUp", "1"],
          ["FEN", row.fen]
        ] satisfies [string, unknown][])
      : [])
  ];
  const tags = headers
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(
      ([name, value]) => `[${name} "${String(value).replace(/[\\"]/g, (char) => `\\${char}`)}"]`
    );
  const fen = typeof row.fen === "string" ? row.fen : null;
  return `${tags.join("\n")}\n\n${numberedMoves(row.moves, fen)} ${String(row.result)}\n`;
}

/** "e4 e5 Nf3" → "1. e4 e5 2. Nf3", starting at the FEN's move when there is one. */
function numberedMoves(moves: string, fen: string | null): string {
  const fields = fen?.split(/\s+/) ?? [];
  let blackToMove = fields[1] === "b";
  let number = Number(fields[5]) || 1;
  const out: string[] = [];
  for (const san of moves.split(" ").filter(Boolean)) {
    if (!blackToMove) out.push(`${number}.`);
    else if (!out.length) out.push(`${number}...`);
    out.push(san);
    if (blackToMove) number += 1;
    blackToMove = !blackToMove;
  }
  return out.join(" ");
}
