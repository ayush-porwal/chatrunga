/**
 * Game databases (the Databases page's game collections): big sets of games installed from the
 * catalogue (`schemas/database-catalog.ts`, one file replaced on update) or straight from a remote
 * source that publishes monthly files (Lichess's broadcasts, months appended on update). Either
 * kind is stored the same way (main/game-databases): its games, searchable by player, and an index
 * of the opening positions for the opening statistics. Types only, so the renderer can use them.
 */

/** Where a database's games come from and under what terms; shown with its games and statistics. */
export type GameDatabaseCredit = {
  sourceName: string;
  sourceUrl: string;
  licenceName: string;
  licenceUrl: string;
  attribution: string;
};

/**
 * How a database is fetched: `catalog`, one file from the databases release (an update replaces
 * the whole database); `monthly`, a remote source's monthly files (an update adds the new months).
 */
export type GameDatabaseOrigin = "catalog" | "monthly";

/** A database that can be installed, as its source describes it now. */
export type GameDatabaseOffer = {
  id: string;
  name: string;
  description: string;
  origin: GameDatabaseOrigin;
  /** The newest version available (a catalogue version, or the newest month: "2026-10"). */
  version: string;
  /** When that version was published (ISO date), when known. */
  updatedAt: string | null;
  /** The catalogue file's checksum (catalogue databases): a new file means an update. */
  sha256: string | null;
  /** The bytes a full install downloads, when known. */
  downloadBytes: number | null;
  games: number | null;
  players: number | null;
  credit: GameDatabaseCredit;
};

/** A database on disk. */
export type InstalledGameDatabase = {
  id: string;
  name: string;
  description: string;
  origin: GameDatabaseOrigin;
  /** The installed version (for monthly sources, the newest installed month). */
  version: string;
  /** The catalogue file's checksum it was installed from (catalogue databases). */
  sha256: string | null;
  games: number;
  players: number;
  fileSizeBytes: number;
  installedAt: number;
  updatedAt: number;
  credit: GameDatabaseCredit;
};

/** What the sources offer now. */
export type GameDatabaseOffers = {
  offers: GameDatabaseOffer[];
  /** Why a source couldn't be read (offline, a source down); the others still list. */
  error: string | null;
};

export type GameDatabaseProgress = {
  databaseId: string;
  state: "downloading" | "importing" | "completed" | "failed" | "cancelled";
  /** Bytes of the current file downloaded or read so far. */
  doneBytes: number;
  totalBytes: number | null;
  /** 0–100 over the whole install (all files), when it can be told. */
  percent: number | null;
  /** Games imported so far. */
  games: number;
  /** Which file of how many (a monthly source's months), when there are several. */
  step: { index: number; count: number } | null;
  message?: string;
};

export type GameDatabaseSearchInput = {
  databaseId: string;
  /** A player's name, matched from its start ("Carlsen" finds "Carlsen, Magnus"). */
  player: string;
  offset: number;
  limit: number;
};

export type GameDatabaseGame = {
  id: number;
  white: string;
  black: string;
  whiteElo: number | null;
  blackElo: number | null;
  result: string;
  date: string | null;
  event: string | null;
};

export type GameDatabaseSearchPage = {
  games: GameDatabaseGame[];
  /** Whether more games match after this page. */
  hasMore: boolean;
};
