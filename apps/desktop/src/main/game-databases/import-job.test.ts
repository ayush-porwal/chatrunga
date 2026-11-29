import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { zstdCompressSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { runImportJob, type ImportJob } from "./import-job";
import { positionHashOfFen } from "./position-hash";
import { gamePgn, openingPositionOf, readMeta, searchGames, storeReader } from "./store";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

const PGN = [
  `[Event "Open"]\r\n[White "Carlsen, Magnus"]\r\n[Black "Anand, Viswanathan"]\r\n[Result "1-0"]\r\n[WhiteElo "2850"]\r\n[BlackElo "2750"]\r\n[Date "2024.01.02"]\r\n\r\n1. e4 { [%eval 0.3] [%clk 1:30:00] } e5 2. Nf3 Nc6 3. Bb5 a6 1-0\r\n`,
  `[Event "Open"]\n[White "Anand, Viswanathan"]\n[Black "Carlsen, Magnus"]\n[Result "1/2-1/2"]\n[WhiteElo "2750"]\n[BlackElo "2850"]\n\n1. e4 c5 (1... e5) 2. Nf3 $1 d6 1/2-1/2\n`,
  `[Event "Open"]\n[White "Nakamura, Hikaru"]\n[Black "Carlsen, Magnus"]\n[Result "0-1"]\n\n1. d4 Nf6 0-1\n`,
  // Skipped: another variant, an illegal opening move, no moves.
  `[Event "960"]\n[Variant "Chess960"]\n[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 e5 1-0\n`,
  `[Event "Bad"]\n[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e5 e4 1-0\n`,
  `[Event "Empty"]\n[White "A"]\n[Black "B"]\n[Result "*"]\n\n*\n`,
  // Unfinished: stored, but not counted in the opening statistics.
  `[Event "Live"]\n[White "Ding, Liren"]\n[Black "Gukesh, D"]\n[Result "*"]\n\n1. e4 e6 *\n`
].join("\n");

let dir = "";
/** Removes the test's scratch folder (and anything else a test left running). */
function cleanup(): void {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
}

function keyOf(fen: string): number {
  const key = positionHashOfFen(fen);
  if (key === null) throw new Error(`unreadable FEN ${fen}`);
  return key;
}

function readerOf(db: DatabaseSync) {
  const meta = readMeta(db);
  if (!meta) throw new Error("no meta");
  return storeReader(db, meta);
}

function job(overrides: Partial<ImportJob> = {}): ImportJob {
  dir ||= mkdtempSync(join(tmpdir(), "game-db-"));
  const filePath = join(dir, "games.pgn.zst");
  writeFileSync(filePath, zstdCompressSync(Buffer.from(PGN)));
  return {
    dbPath: join(dir, "db.sqlite"),
    filePath,
    partKey: "2026-10",
    meta: {
      schemaVersion: 1,
      id: "test-db",
      name: "Test",
      description: "",
      origin: "monthly",
      version: "2026-10",
      sha256: null,
      credit: {
        sourceName: "Test",
        sourceUrl: "https://example.org",
        licenceName: "CC0",
        licenceUrl: "https://example.org/cc0",
        attribution: "Test games"
      },
      indexPlies: 30,
      installedAt: 1,
      updatedAt: 1
    },
    ...overrides
  };
}

describe("runImportJob", () => {
  afterEach(cleanup);

  it("stores the games, their players and the opening index, with the meta", async () => {
    const progress: number[] = [];
    const result = await runImportJob(job(), ({ games }) => progress.push(games));
    expect(result).toStrictEqual({ games: 4, players: 5 });
    expect(progress.at(-1)).toBe(4);

    const db = new DatabaseSync(job().dbPath, { readOnly: true });
    try {
      expect(readMeta(db)).toMatchObject({
        id: "test-db",
        games: 4,
        players: 5,
        parts: ["2026-10"]
      });
      const reader = readerOf(db);

      // Finished games only: 1. e4 twice (a win and a draw), 1. d4 once (a loss).
      const start = openingPositionOf(reader, keyOf(START));
      expect(start).toMatchObject({ white: 1, draws: 1, black: 1 });
      expect(start?.moves).toStrictEqual([
        { uci: "e2e4", white: 1, draws: 1, black: 0, averageRating: 2800, ratedGames: 2 },
        { uci: "d2d4", white: 0, draws: 0, black: 1, averageRating: null, ratedGames: 0 }
      ]);
      // Black's choices are rated by Black's rating.
      const afterE4 = openingPositionOf(reader, keyOf(AFTER_E4));
      expect(afterE4?.moves.map((move) => [move.uci, move.averageRating])).toStrictEqual(
        expect.arrayContaining([
          ["e7e5", 2750],
          ["c7c5", 2850]
        ])
      );
      expect(openingPositionOf(reader, 12345)).toBeNull();

      const search = searchGames(db, { player: "carlsen", offset: 0, limit: 2 });
      expect(search.games.map((game) => [game.white, game.black])).toStrictEqual([
        ["Carlsen, Magnus", "Anand, Viswanathan"],
        ["Nakamura, Hikaru", "Carlsen, Magnus"]
      ]);
      expect(search.hasMore).toBe(true);
      // LIKE's wildcards are taken literally.
      expect(searchGames(db, { player: "%", offset: 0, limit: 5 }).games).toStrictEqual([]);

      const first = search.games[0];
      const pgn = String(gamePgn(db, first.id));
      expect(pgn).toContain('[White "Carlsen, Magnus"]');
      expect(pgn).toContain('[WhiteElo "2850"]');
      // Comments are dropped; the moves are numbered again.
      expect(pgn).toContain("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0");
    } finally {
      db.close();
    }
  });

  it("adds a second file to the same database and keeps the first install date", async () => {
    await runImportJob(job(), () => undefined);
    const second = job({
      partKey: "2026-11",
      meta: { ...job().meta, version: "2026-11", installedAt: 99, updatedAt: 99 }
    });
    const result = await runImportJob(second, () => undefined);
    expect(result.games).toBe(8);
    const db = new DatabaseSync(second.dbPath, { readOnly: true });
    try {
      expect(readMeta(db)).toMatchObject({
        parts: ["2026-10", "2026-11"],
        version: "2026-11",
        installedAt: 1,
        updatedAt: 99,
        players: 5
      });
    } finally {
      db.close();
    }
  });

  it("leaves the database as it was when the file can't be read", async () => {
    await runImportJob(job(), () => undefined);
    const broken = job({ partKey: "broken" });
    writeFileSync(broken.filePath, Buffer.from("not zstd at all"));
    await expect(runImportJob(broken, () => undefined)).rejects.toThrow(/\w/);
    const db = new DatabaseSync(broken.dbPath, { readOnly: true });
    try {
      expect(readMeta(db)).toMatchObject({ games: 4, parts: ["2026-10"] });
    } finally {
      db.close();
    }
  });
});
